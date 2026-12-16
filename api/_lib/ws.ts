import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import {
  addOrUpdateParticipant,
  addWhiteboardStroke,
  appendChatMessage,
  canParticipantToggleMic,
  createInitialRoom,
  removeParticipantById,
  sanitizeRoomCode,
  toggleQuestionUpvote,
  voteInPoll,
} from '../src/shared/roomLogic.ts';
import type {
  ClassroomPoll,
  ParticipantRole,
  QuestionItem,
  RoomSettings,
  RoomSnapshot,
  WhiteboardStroke,
} from '../src/shared/types.ts';
import { createRedisSubscriber, getRedis } from './_lib/redis.ts';
import {
  isConnectionOwner,
  markParticipantOnline,
  presenceKey,
  pruneStaleParticipants,
  readRoom,
  refreshParticipantLease,
  removeParticipantLease,
  roomKey,
  withRoomLock,
  writeRoom,
} from './_lib/roomStore.ts';

const BUS_CHANNEL = 'vc:room-events:v1';
const MAX_PAYLOAD_BYTES = 1024 * 1024;

interface ClientMeta {
  socket: WebSocket;
  roomId: string | null;
  participantId: string | null;
  connectionId: string;
  queue: Promise<void>;
}

interface BusEvent {
  roomId: string;
  payload: Record<string, unknown>;
  targetId?: string;
  excludeParticipantId?: string;
}

const server = createServer();
const wss = new WebSocketServer({ server, path: '/api/ws', maxPayload: MAX_PAYLOAD_BYTES });

// This map is intentionally local: it only contains sockets connected to this Function instance.
// Room state and cross-instance message delivery live in Redis.
const roomClients = new Map<string, Set<ClientMeta>>();
let busReady: Promise<void> | null = null;

function sendJson(socket: WebSocket, payload: unknown): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function addLocalClient(meta: ClientMeta): void {
  if (!meta.roomId) return;
  let clients = roomClients.get(meta.roomId);
  if (!clients) {
    clients = new Set<ClientMeta>();
    roomClients.set(meta.roomId, clients);
  }
  clients.add(meta);
}

function removeLocalClient(meta: ClientMeta): void {
  if (!meta.roomId) return;
  const clients = roomClients.get(meta.roomId);
  if (!clients) return;
  clients.delete(meta);
  if (clients.size === 0) roomClients.delete(meta.roomId);
}

async function ensureEventBus(): Promise<void> {
  if (busReady) return busReady;
  busReady = (async () => {
    const subscriber = await createRedisSubscriber();
    await subscriber.subscribe(BUS_CHANNEL, (raw) => {
      let event: BusEvent;
      try {
        event = JSON.parse(raw) as BusEvent;
      } catch {
        return;
      }
      if (!event?.roomId || !event.payload) return;
      const clients = roomClients.get(event.roomId);
      if (!clients) return;

      for (const meta of Array.from(clients)) {
        if (event.targetId && meta.participantId !== event.targetId) continue;
        if (event.excludeParticipantId && meta.participantId === event.excludeParticipantId) continue;
        sendJson(meta.socket, event.payload);

        const payloadType = String(event.payload.type || '');
        if (
          (payloadType === 'participant:left' &&
            event.payload.reason === 'removed' &&
            event.payload.participantId === meta.participantId) ||
          payloadType === 'meeting:ended'
        ) {
          removeLocalClient(meta);
          meta.roomId = null;
          meta.participantId = null;
        }
      }
    });
  })().catch((error) => {
    busReady = null;
    throw error;
  });
  return busReady;
}

async function publishEvent(event: BusEvent): Promise<void> {
  const redis = await getRedis();
  await redis.publish(BUS_CHANNEL, JSON.stringify(event));
}

async function publishEvents(events: BusEvent[]): Promise<void> {
  for (const event of events) await publishEvent(event);
}

async function detachClientFromRoom(meta: ClientMeta, reason: 'left' | 'removed' = 'left'): Promise<void> {
  if (!meta.roomId || !meta.participantId) return;
  const roomId = meta.roomId;
  const participantId = meta.participantId;
  const connectionId = meta.connectionId;

  // Remove from this instance immediately; the Redis lease check prevents an old socket
  // from removing a participant who has already reconnected on another instance.
  removeLocalClient(meta);
  meta.roomId = null;
  meta.participantId = null;

  try {
    const redis = await getRedis();
    await withRoomLock(redis, roomId, async () => {
      const wasOwner = await removeParticipantLease(redis, roomId, participantId, connectionId);
      if (!wasOwner) return;
      const room = await readRoom(redis, roomId);
      if (!room) return;
      const removed = removeParticipantById(room, participantId);
      await writeRoom(redis, room);
      if (removed) {
        await publishEvent({
          roomId,
          excludeParticipantId: participantId,
          payload: { type: 'participant:left', participantId, reason },
        });
      }
    });
  } catch (error) {
    console.error(`[room:${roomId}] detach failed:`, error);
  }
}

async function joinRoom(meta: ClientMeta, msg: Record<string, unknown>): Promise<void> {
  const roomId = sanitizeRoomCode(String(msg.roomId || ''));
  const participantId = String(msg.participantId || '').trim().slice(0, 64);
  const name = String(msg.name || '').trim();
  const role: ParticipantRole = msg.role === 'host' ? 'host' : 'student';
  const micOn = Boolean(msg.micOn);
  const camOn = Boolean(msg.camOn);
  const roomTitle = typeof msg.title === 'string' ? msg.title : undefined;

  if (!roomId || !participantId || !name) {
    sendJson(meta.socket, { type: 'error', message: 'کد کلاس و نام شرکت‌کننده الزامی است.' });
    return;
  }

  if (meta.roomId && (meta.roomId !== roomId || meta.participantId !== participantId)) {
    await detachClientFromRoom(meta, 'left');
  }

  const redis = await getRedis();
  const events: BusEvent[] = [];
  let joinedRoom: RoomSnapshot | null = null;
  let rejection: string | null = null;

  await withRoomLock(redis, roomId, async () => {
    const room = (await readRoom(redis, roomId)) ??
      createInitialRoom(roomId, roomTitle?.trim().slice(0, 64) || 'کلاس مجازی');

    if (roomTitle && roomTitle.trim() && room.title === 'کلاس مجازی') {
      room.title = roomTitle.trim().slice(0, 64);
    }

    const staleIds = await pruneStaleParticipants(redis, room);
    for (const staleId of staleIds) {
      events.push({ roomId, payload: { type: 'participant:left', participantId: staleId, reason: 'left' } });
    }

    const result = addOrUpdateParticipant(room, { id: participantId, name, role, micOn, camOn });
    if (!result.ok) {
      rejection = result.reason;
      return;
    }

    const connectionId = meta.connectionId;
    await markParticipantOnline(redis, roomId, participantId, connectionId);
    await writeRoom(redis, room);

    meta.roomId = roomId;
    meta.participantId = participantId;
    addLocalClient(meta);
    joinedRoom = room;

    events.push({
      roomId,
      excludeParticipantId: participantId,
      payload: result.created
        ? { type: 'participant:joined', participant: result.participant }
        : { type: 'participant:updated', participant: result.participant },
    });

    // Keep room mutation and event publication in the same distributed critical section.
    // This prevents a second join/update from publishing ahead of this join notification.
    await publishEvents(events);
  });

  if (rejection) {
    sendJson(meta.socket, { type: 'error', message: rejection });
    return;
  }
  if (!joinedRoom) {
    sendJson(meta.socket, { type: 'error', message: 'ورود به کلاس انجام نشد. دوباره تلاش کنید.' });
    return;
  }

  sendJson(meta.socket, { type: 'room:state', room: joinedRoom });
}

async function handleRoomMessage(meta: ClientMeta, msg: Record<string, unknown>): Promise<void> {
  const roomId = meta.roomId;
  const participantId = meta.participantId;
  if (!roomId || !participantId) return;

  const redis = await getRedis();
  await withRoomLock(redis, roomId, async () => {
    const ownsConnection = await isConnectionOwner(redis, roomId, participantId, meta.connectionId);
    if (!ownsConnection) return;
    const room = await readRoom(redis, roomId);
    if (!room) {
      sendJson(meta.socket, { type: 'error', message: 'کلاس پیدا نشد؛ اتصال را دوباره برقرار کنید.' });
      return;
    }
    const actor = room.participants.find((participant) => participant.id === participantId);
    if (!actor) {
      sendJson(meta.socket, { type: 'error', message: 'حضور شما در کلاس تأیید نشد. دوباره وارد شوید.' });
      return;
    }

    const type = String(msg.type || '');
    const events: BusEvent[] = [];
    let changed = false;
    const broadcast = (payload: Record<string, unknown>, excludeParticipantId?: string) => {
      events.push({ roomId, payload, excludeParticipantId });
    };
    const sendToParticipant = (targetId: string, payload: Record<string, unknown>) => {
      events.push({ roomId, targetId, payload });
    };

    if (type === 'participant:update') {
      if (typeof msg.micOn === 'boolean') {
        if (msg.micOn && !canParticipantToggleMic(room, actor)) {
          actor.micOn = false;
          sendJson(meta.socket, {
            type: 'error',
            message: 'ابتدا دست خود را بلند کنید تا استاد اجازه صحبت بدهد.',
          });
        } else {
          actor.micOn = msg.micOn;
        }
        changed = true;
      }
      if (typeof msg.camOn === 'boolean') {
        actor.camOn = msg.camOn;
        changed = true;
      }
      if (typeof msg.handRaised === 'boolean') {
        actor.handRaised = msg.handRaised;
        actor.handRaisedAt = msg.handRaised ? Date.now() : null;
        changed = true;
      }
      if (typeof msg.isPresenting === 'boolean') {
        if (msg.isPresenting && !room.settings.allowScreenShare && actor.role !== 'host') {
          sendJson(meta.socket, {
            type: 'error',
            message: 'اشتراک صفحه نمایش توسط میزبان محدود شده است.',
          });
        } else {
          actor.isPresenting = msg.isPresenting;
          changed = true;
        }
      }
      if (typeof msg.isSpeaking === 'boolean') {
        actor.isSpeaking = msg.isSpeaking;
        changed = true;
      }
      broadcast({ type: 'participant:updated', participant: actor });
    } else if (type === 'chat:send') {
      const messageId = String(msg.id || `${actor.id}-${Date.now()}`);
      const result = appendChatMessage(room, {
        id: messageId,
        senderId: actor.id,
        senderName: actor.name,
        senderRole: actor.role,
        text: String(msg.text || ''),
        timestamp: Date.now(),
      });
      if (!result.ok) {
        sendJson(meta.socket, { type: 'error', message: result.reason });
        return;
      }
      changed = true;
      broadcast({ type: 'chat:message', message: result.message });
    } else if (type === 'chat:pin') {
      if (actor.role !== 'host') return;
      const messageId = typeof msg.messageId === 'string' ? msg.messageId : null;
      for (const message of room.chatMessages) {
        message.pinned = messageId !== null && message.id === messageId ? !message.pinned : false;
      }
      const pinnedMessage = room.chatMessages.find((message) => message.pinned);
      changed = true;
      broadcast({ type: 'chat:pinned', messageId: pinnedMessage?.id ?? null });
    } else if (type === 'reaction:send') {
      const emoji = String(msg.emoji || '').slice(0, 8);
      if (!emoji) return;
      broadcast({
        type: 'reaction:received',
        id: String(msg.id || `${actor.id}-${Date.now()}`),
        senderId: actor.id,
        senderName: actor.name,
        emoji,
        timestamp: Date.now(),
      });
    } else if (type === 'poll:create') {
      if (actor.role !== 'host') return;
      const question = String(msg.question || '').trim().slice(0, 200);
      const rawOptions = Array.isArray(msg.options) ? msg.options : [];
      const options = rawOptions
        .map((option, index) => ({
          id: `opt-${index}-${Date.now()}`,
          text: String(option || '').trim().slice(0, 120),
          voterIds: [] as string[],
        }))
        .filter((option) => option.text.length > 0);
      if (!question || options.length < 2) return;
      const poll: ClassroomPoll = {
        id: String(msg.id || `poll-${Date.now()}`),
        question,
        options,
        createdBy: actor.name,
        createdAt: Date.now(),
        isOpen: true,
      };
      room.polls.unshift(poll);
      changed = true;
      broadcast({ type: 'poll:updated', poll });
    } else if (type === 'poll:vote') {
      const poll = room.polls.find((item) => item.id === String(msg.pollId || ''));
      if (!poll) return;
      const updated = voteInPoll(poll, String(msg.optionId || ''), actor.id);
      if (updated) {
        changed = true;
        broadcast({ type: 'poll:updated', poll: updated });
      }
    } else if (type === 'poll:close') {
      if (actor.role !== 'host') return;
      const poll = room.polls.find((item) => item.id === String(msg.pollId || ''));
      if (!poll) return;
      poll.isOpen = false;
      changed = true;
      broadcast({ type: 'poll:updated', poll });
    } else if (type === 'qa:ask') {
      const text = String(msg.text || '').trim().slice(0, 300);
      if (!text) return;
      const questionId = String(msg.id || `qa-${Date.now()}`);
      if (room.questions.some((question) => question.id === questionId)) return;
      const item: QuestionItem = {
        id: questionId,
        authorId: actor.id,
        authorName: actor.name,
        text,
        upvoterIds: [actor.id],
        answered: false,
        createdAt: Date.now(),
      };
      room.questions.unshift(item);
      changed = true;
      broadcast({ type: 'qa:updated', question: item });
    } else if (type === 'qa:upvote') {
      const question = room.questions.find((item) => item.id === String(msg.questionId || ''));
      if (!question) return;
      toggleQuestionUpvote(question, actor.id);
      changed = true;
      broadcast({ type: 'qa:updated', question });
    } else if (type === 'qa:toggle-answered') {
      if (actor.role !== 'host') return;
      const question = room.questions.find((item) => item.id === String(msg.questionId || ''));
      if (!question) return;
      question.answered = !question.answered;
      changed = true;
      broadcast({ type: 'qa:updated', question });
    } else if (type === 'whiteboard:toggle') {
      if (actor.role !== 'host') {
        sendJson(meta.socket, {
          type: 'error',
          message: 'تخته سفید فقط توسط استاد کلاس قابل کنترل است.',
        });
        return;
      }
      room.whiteboardActive = Boolean(msg.active);
      changed = true;
      broadcast({ type: 'whiteboard:toggled', active: room.whiteboardActive, byName: actor.name });
    } else if (type === 'whiteboard:stroke') {
      if (actor.role !== 'host') return;
      const stroke = msg.stroke as WhiteboardStroke | undefined;
      if (!stroke || !stroke.id || !Array.isArray(stroke.points)) return;
      if (stroke.points.length > 5000) {
        sendJson(meta.socket, { type: 'error', message: 'اندازه طراحی بیش از حد مجاز است.' });
        return;
      }
      if (addWhiteboardStroke(room, stroke)) {
        changed = true;
        broadcast({ type: 'whiteboard:stroke-added', stroke }, actor.id);
      }
    } else if (type === 'whiteboard:clear') {
      if (actor.role !== 'host') return;
      room.whiteboardStrokes = [];
      changed = true;
      broadcast({ type: 'whiteboard:cleared' });
    } else if (type === 'host:grant-mic') {
      if (actor.role !== 'host') return;
      const target = room.participants.find((participant) => participant.id === String(msg.targetId || ''));
      if (!target) return;
      target.canSpeak = true;
      target.handRaised = false;
      target.handRaisedAt = null;
      changed = true;
      broadcast({ type: 'participant:updated', participant: target });
      sendToParticipant(target.id, { type: 'host:mic-granted', byHostName: actor.name });
    } else if (type === 'host:revoke-mic') {
      if (actor.role !== 'host') return;
      const target = room.participants.find((participant) => participant.id === String(msg.targetId || ''));
      if (!target || target.role === 'host') return;
      target.canSpeak = false;
      target.micOn = false;
      target.isSpeaking = false;
      changed = true;
      broadcast({ type: 'participant:updated', participant: target });
      sendToParticipant(target.id, { type: 'host:force-mute', byHostName: actor.name });
    } else if (type === 'host:mute-all') {
      if (actor.role !== 'host') return;
      for (const participant of room.participants) {
        if (participant.id !== actor.id && (participant.micOn || participant.canSpeak)) {
          participant.micOn = false;
          participant.canSpeak = false;
          participant.isSpeaking = false;
          changed = true;
          broadcast({ type: 'participant:updated', participant });
        }
      }
      broadcast({ type: 'host:force-mute', byHostName: actor.name }, actor.id);
    } else if (type === 'host:mute-participant') {
      if (actor.role !== 'host') return;
      const target = room.participants.find((participant) => participant.id === String(msg.targetId || ''));
      if (!target) return;
      target.micOn = false;
      if (target.role !== 'host') target.canSpeak = false;
      target.isSpeaking = false;
      changed = true;
      broadcast({ type: 'participant:updated', participant: target });
      sendToParticipant(target.id, { type: 'host:force-mute', byHostName: actor.name });
    } else if (type === 'host:lower-hand') {
      if (actor.role !== 'host') return;
      const target = room.participants.find((participant) => participant.id === String(msg.targetId || ''));
      if (!target) return;
      target.handRaised = false;
      target.handRaisedAt = null;
      changed = true;
      broadcast({ type: 'participant:updated', participant: target });
    } else if (type === 'host:lower-all-hands') {
      if (actor.role !== 'host') return;
      for (const participant of room.participants) {
        if (participant.handRaised) {
          participant.handRaised = false;
          participant.handRaisedAt = null;
          changed = true;
          broadcast({ type: 'participant:updated', participant });
        }
      }
    } else if (type === 'host:remove-participant') {
      if (actor.role !== 'host') return;
      const targetId = String(msg.targetId || '');
      const target = room.participants.find((participant) => participant.id === targetId);
      if (!target || targetId === actor.id || target.role === 'host') return;
      removeParticipantById(room, targetId);
      await removeParticipantLease(redis, roomId, targetId);
      changed = true;
      broadcast({ type: 'participant:left', participantId: targetId, reason: 'removed' });
    } else if (type === 'host:update-settings') {
      if (actor.role !== 'host') return;
      const next = (msg.settings as Partial<RoomSettings>) || {};
      if (typeof next.allowChat === 'boolean') room.settings.allowChat = next.allowChat;
      if (typeof next.allowScreenShare === 'boolean') room.settings.allowScreenShare = next.allowScreenShare;
      if (typeof next.allowMicToggle === 'boolean') room.settings.allowMicToggle = next.allowMicToggle;
      if (typeof next.isLocked === 'boolean') room.settings.isLocked = next.isLocked;
      changed = true;
      broadcast({ type: 'settings:updated', settings: room.settings });
    } else if (type === 'host:end-meeting') {
      if (actor.role !== 'host') return;
      const participants = [...room.participants];
      broadcast({ type: 'meeting:ended', byHostName: actor.name });
      for (const participant of participants) {
        await removeParticipantLease(redis, roomId, participant.id);
      }
      await redis.del([roomKey(roomId), presenceKey(roomId)]);
      await publishEvents(events);
      return;
    } else if (type === 'webrtc:signal') {
      const targetId = String(msg.targetId || '');
      const signalType = msg.signalType;
      if (!targetId || (signalType !== 'offer' && signalType !== 'answer' && signalType !== 'ice')) return;
      if (!room.participants.some((participant) => participant.id === targetId)) return;
      sendToParticipant(targetId, {
        type: 'webrtc:signal',
        fromId: actor.id,
        signalType,
        payload: msg.payload,
      });
    }

    if (changed) await writeRoom(redis, room);
    await publishEvents(events);
  });
}

async function processMessage(meta: ClientMeta, raw: WebSocket.RawData): Promise<void> {
  await ensureEventBus();
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(raw.toString()) as Record<string, unknown>;
  } catch {
    sendJson(meta.socket, { type: 'error', message: 'فرمت پیام نامعتبر است.' });
    return;
  }

  const type = String(msg.type || '');
  if (type === 'ping') {
    if (meta.roomId && meta.participantId) {
      const roomId = meta.roomId;
      const participantId = meta.participantId;
      const redis = await getRedis();
      let lostOwnership = false;

      await withRoomLock(redis, roomId, async () => {
        const stillOwner = await refreshParticipantLease(
          redis,
          roomId,
          participantId,
          meta.connectionId,
        );
        if (!stillOwner) {
          lostOwnership = true;
          return;
        }

        const room = await readRoom(redis, roomId);
        if (!room) return;
        const staleIds = await pruneStaleParticipants(redis, room);
        if (staleIds.length) {
          await writeRoom(redis, room);
          await publishEvents(
            staleIds.map((staleId) => ({
              roomId,
              payload: { type: 'participant:left', participantId: staleId, reason: 'left' },
            })),
          );
        }
      });

      if (lostOwnership) {
        removeLocalClient(meta);
        meta.roomId = null;
        meta.participantId = null;
      }
    }
    sendJson(meta.socket, { type: 'pong', timestamp: Date.now() });
    return;
  }

  if (type === 'room:join') {
    await joinRoom(meta, msg);
    return;
  }
  if (type === 'room:leave') {
    await detachClientFromRoom(meta, 'left');
    return;
  }
  await handleRoomMessage(meta, msg);
}

wss.on('connection', (socket) => {
  const meta: ClientMeta = {
    socket,
    roomId: null,
    participantId: null,
    connectionId: randomUUID(),
    queue: Promise.resolve(),
  };

  void ensureEventBus().catch((error) => {
    console.error('[websocket] unable to initialize Redis event bus:', error);
    sendJson(socket, { type: 'error', message: 'سرویس کلاس موقتاً در دسترس نیست؛ تنظیمات Redis را بررسی کنید.' });
    socket.close(1013, 'Realtime service unavailable');
  });

  socket.on('message', (raw) => {
    meta.queue = meta.queue
      .then(async () => {
        if (socket.readyState !== WebSocket.OPEN) return;
        await processMessage(meta, raw);
      })
      .catch((error) => {
        console.error('[websocket] message processing failed:', error);
        sendJson(socket, { type: 'error', message: 'خطا در پردازش پیام؛ دوباره تلاش کنید.' });
      });
  });

  socket.on('close', () => {
    // A close can be a planned Vercel Function recycle or a short network flap.
    // Preserve the Redis presence lease briefly so the browser can reconnect without
    // forcing every peer to tear down a healthy WebRTC media connection.
    meta.queue = meta.queue
      .then(() => {
        removeLocalClient(meta);
        meta.roomId = null;
        meta.participantId = null;
      })
      .catch((error) => {
        console.error('[websocket] close cleanup failed:', error);
      });
  });

  socket.on('error', (error) => {
    console.error('[websocket] socket error:', error.message);
  });
});

// Export the HTTP server: Vercel upgrades /api/ws to this WebSocket server.
export default server;
