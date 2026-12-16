import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import {
  addOrUpdateParticipant,
  addWhiteboardStroke,
  appendChatMessage,
  canParticipantToggleMic,
  createInitialRoom,
  generateMeetCode,
  removeParticipantById,
  sanitizeRoomCode,
  toggleQuestionUpvote,
  voteInPoll,
} from './src/shared/roomLogic.ts';
import type {
  ClassroomPoll,
  ParticipantRole,
  QuestionItem,
  RoomPreviewInfo,
  RoomSettings,
  RoomSnapshot,
  WhiteboardStroke,
} from './src/shared/types.ts';

interface ClientMeta {
  socket: WebSocket;
  roomId: string | null;
  participantId: string | null;
}

const PORT = Number(process.env.PORT || 3000);
const rooms = new Map<string, RoomSnapshot>();
const roomClients = new Map<string, Set<ClientMeta>>();
const clientBySocket = new Map<WebSocket, ClientMeta>();

function getOrCreateRoom(roomId: string, title?: string): RoomSnapshot {
  const existing = rooms.get(roomId);
  if (existing) {
    if (title && title.trim() && existing.title === 'کلاس مجازی') {
      existing.title = title.trim().slice(0, 64);
    }
    return existing;
  }
  const created = createInitialRoom(roomId, title?.trim().slice(0, 64) || 'کلاس مجازی');
  rooms.set(roomId, created);
  return created;
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastToRoom(roomId: string, payload: unknown, excludeId?: string): void {
  const clients = roomClients.get(roomId);
  if (!clients) return;
  const serialized = JSON.stringify(payload);
  for (const client of clients) {
    if (excludeId && client.participantId === excludeId) continue;
    if (client.socket.readyState === WebSocket.OPEN) {
      client.socket.send(serialized);
    }
  }
}

function findClientInRoom(roomId: string, participantId: string): ClientMeta | undefined {
  const clients = roomClients.get(roomId);
  if (!clients) return undefined;
  for (const client of clients) {
    if (client.participantId === participantId) return client;
  }
  return undefined;
}

function detachClientFromRoom(meta: ClientMeta, reason: 'left' | 'removed' = 'left'): void {
  if (!meta.roomId || !meta.participantId) return;
  const { roomId, participantId } = meta;

  const clients = roomClients.get(roomId);
  if (clients) {
    clients.delete(meta);
    if (clients.size === 0) {
      roomClients.delete(roomId);
    }
  }

  const room = rooms.get(roomId);
  if (room) {
    const removed = removeParticipantById(room, participantId);
    if (removed) {
      broadcastToRoom(roomId, {
        type: 'participant:left',
        participantId,
        reason,
      });
    }
    if (room.participants.length === 0 && (!clients || clients.size === 0)) {
      // Keep room metadata for 30 minutes or clean immediately if empty of messages/polls
      if (room.chatMessages.length === 0 && room.polls.length === 0) {
        rooms.delete(roomId);
      }
    }
  }

  meta.roomId = null;
  meta.participantId = null;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  // اگر فرانت روی دامنه‌ی دیگری باشد (مثلاً Vercel)، CORS_ORIGIN را روی آدرس آن بگذارید.
  const corsOrigin = process.env.CORS_ORIGIN?.trim();
  if (corsOrigin) {
    app.use('/api', (req, res, next) => {
      res.setHeader('Access-Control-Allow-Origin', corsOrigin);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  }

  // برای UptimeRobot و پایش سلامت سرور
  app.get(['/healthz', '/api/health'], (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  // تنظیمات STUN/TURN برای WebRTC؛ رمز TURN داخل کد فرانت نمی‌ماند
  app.get('/api/ice', (_req, res) => {
    const split = (v?: string) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const stunUrls = split(process.env.STUN_URLS);
    const turnUrls = split(process.env.TURN_URLS);
    const iceServers: Array<{ urls: string[]; username?: string; credential?: string }> = [
      { urls: stunUrls.length ? stunUrls : ['stun:stun.cloudflare.com:3478'] },
    ];
    if (turnUrls.length && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
      iceServers.push({
        urls: turnUrls,
        username: process.env.TURN_USERNAME,
        credential: process.env.TURN_CREDENTIAL,
      });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ iceServers });
  });

  app.post('/api/rooms', (req, res) => {
    const requestedCode = typeof req.body?.roomId === 'string' ? sanitizeRoomCode(req.body.roomId) : '';
    const roomId = requestedCode || generateMeetCode();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 64) : 'کلاس مجازی';
    const room = getOrCreateRoom(roomId, title);
    res.json({ roomId: room.roomId, title: room.title });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const roomId = sanitizeRoomCode(req.params.roomId);
    if (!roomId) {
      res.status(400).json({ error: 'کد کلاس نامعتبر است.' });
      return;
    }
    const room = rooms.get(roomId);
    const preview: RoomPreviewInfo = {
      roomId,
      title: room?.title ?? 'کلاس مجازی',
      participantCount: room?.participants.length ?? 0,
      participantsPreview: (room?.participants ?? []).slice(0, 5).map((p) => ({
        id: p.id,
        name: p.name,
        avatarColor: p.avatarColor,
      })),
      isLocked: room?.settings.isLocked ?? false,
    };
    res.json(preview);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    const meta: ClientMeta = {
      socket,
      roomId: null,
      participantId: null,
    };
    clientBySocket.set(socket, meta);

    socket.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        sendJson(socket, { type: 'error', message: 'فرمت پیام نامعتبر است.' });
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        sendJson(socket, { type: 'pong' });
        return;
      }

      if (type === 'room:join') {
        const roomId = sanitizeRoomCode(String(msg.roomId || ''));
        const participantId = String(msg.participantId || '').trim().slice(0, 64);
        const name = String(msg.name || '').trim();
        const role: ParticipantRole = msg.role === 'host' ? 'host' : 'student';
        const micOn = Boolean(msg.micOn);
        const camOn = Boolean(msg.camOn);
        const roomTitle = typeof msg.title === 'string' ? msg.title : undefined;

        if (!roomId || !participantId || !name) {
          sendJson(socket, { type: 'error', message: 'کد کلاس و نام شرکت‌کننده الزامی است.' });
          return;
        }

        if (meta.roomId && (meta.roomId !== roomId || meta.participantId !== participantId)) {
          detachClientFromRoom(meta, 'left');
        }

        const room = getOrCreateRoom(roomId, roomTitle);
        const result = addOrUpdateParticipant(room, {
          id: participantId,
          name,
          role,
          micOn,
          camOn,
        });

        if (!result.ok) {
          sendJson(socket, { type: 'error', message: result.reason });
          return;
        }

        meta.roomId = roomId;
        meta.participantId = participantId;

        let clients = roomClients.get(roomId);
        if (!clients) {
          clients = new Set();
          roomClients.set(roomId, clients);
        }
        clients.add(meta);

        sendJson(socket, { type: 'room:state', room });

        if (result.created) {
          broadcastToRoom(
            roomId,
            { type: 'participant:joined', participant: result.participant },
            participantId,
          );
        } else {
          broadcastToRoom(
            roomId,
            { type: 'participant:updated', participant: result.participant },
            participantId,
          );
        }
        return;
      }

      if (type === 'room:leave') {
        detachClientFromRoom(meta, 'left');
        return;
      }

      if (!meta.roomId || !meta.participantId) {
        return;
      }

      const room = rooms.get(meta.roomId);
      if (!room) return;
      const actor = room.participants.find((p) => p.id === meta.participantId);
      if (!actor) return;

      if (type === 'participant:update') {
        if (typeof msg.micOn === 'boolean') {
          if (msg.micOn && !canParticipantToggleMic(room, actor)) {
            actor.micOn = false;
            sendJson(socket, {
              type: 'error',
              message: 'ابتدا دست خود را بلند کنید تا استاد اجازه صحبت بدهد.',
            });
          } else {
            actor.micOn = msg.micOn;
          }
        }
        if (typeof msg.camOn === 'boolean') actor.camOn = msg.camOn;
        if (typeof msg.handRaised === 'boolean') {
          actor.handRaised = msg.handRaised;
          actor.handRaisedAt = msg.handRaised ? Date.now() : null;
        }
        if (typeof msg.isPresenting === 'boolean') {
          if (msg.isPresenting && !room.settings.allowScreenShare && actor.role !== 'host') {
            sendJson(socket, {
              type: 'error',
              message: 'اشتراک صفحه نمایش توسط میزبان محدود شده است.',
            });
          } else {
            actor.isPresenting = msg.isPresenting;
          }
        }
        if (typeof msg.isSpeaking === 'boolean') {
          actor.isSpeaking = msg.isSpeaking;
        }
        broadcastToRoom(room.roomId, { type: 'participant:updated', participant: actor });
        return;
      }

      if (type === 'chat:send') {
        const messageId = String(msg.id || `${actor.id}-${Date.now()}`);
        const text = String(msg.text || '');
        const res = appendChatMessage(room, {
          id: messageId,
          senderId: actor.id,
          senderName: actor.name,
          senderRole: actor.role,
          text,
          timestamp: Date.now(),
        });
        if (!res.ok) {
          sendJson(socket, { type: 'error', message: res.reason });
          return;
        }
        broadcastToRoom(room.roomId, { type: 'chat:message', message: res.message });
        return;
      }

      if (type === 'chat:pin') {
        if (actor.role !== 'host') return;
        const messageId = typeof msg.messageId === 'string' ? msg.messageId : null;
        for (const m of room.chatMessages) {
          m.pinned = messageId !== null && m.id === messageId ? !m.pinned : false;
        }
        const pinnedMsg = room.chatMessages.find((m) => m.pinned);
        broadcastToRoom(room.roomId, {
          type: 'chat:pinned',
          messageId: pinnedMsg?.id ?? null,
        });
        return;
      }

      if (type === 'reaction:send') {
        const emoji = String(msg.emoji || '').slice(0, 8);
        if (!emoji) return;
        broadcastToRoom(room.roomId, {
          type: 'reaction:received',
          id: String(msg.id || `${actor.id}-${Date.now()}`),
          senderId: actor.id,
          senderName: actor.name,
          emoji,
          timestamp: Date.now(),
        });
        return;
      }

      if (type === 'poll:create') {
        if (actor.role !== 'host') return;
        const question = String(msg.question || '').trim().slice(0, 200);
        const rawOptions = Array.isArray(msg.options) ? msg.options : [];
        const options = rawOptions
          .map((opt, idx) => ({
            id: `opt-${idx}-${Date.now()}`,
            text: String(opt || '').trim().slice(0, 120),
            voterIds: [],
          }))
          .filter((o) => o.text.length > 0);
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
        broadcastToRoom(room.roomId, { type: 'poll:updated', poll });
        return;
      }

      if (type === 'poll:vote') {
        const poll = room.polls.find((p) => p.id === String(msg.pollId || ''));
        if (!poll) return;
        const updated = voteInPoll(poll, String(msg.optionId || ''), actor.id);
        if (updated) {
          broadcastToRoom(room.roomId, { type: 'poll:updated', poll: updated });
        }
        return;
      }

      if (type === 'poll:close') {
        if (actor.role !== 'host') return;
        const poll = room.polls.find((p) => p.id === String(msg.pollId || ''));
        if (!poll) return;
        poll.isOpen = false;
        broadcastToRoom(room.roomId, { type: 'poll:updated', poll });
        return;
      }

      if (type === 'qa:ask') {
        const text = String(msg.text || '').trim().slice(0, 300);
        if (!text) return;
        const qId = String(msg.id || `qa-${Date.now()}`);
        if (room.questions.some((q) => q.id === qId)) return;
        const item: QuestionItem = {
          id: qId,
          authorId: actor.id,
          authorName: actor.name,
          text,
          upvoterIds: [actor.id],
          answered: false,
          createdAt: Date.now(),
        };
        room.questions.unshift(item);
        broadcastToRoom(room.roomId, { type: 'qa:updated', question: item });
        return;
      }

      if (type === 'qa:upvote') {
        const q = room.questions.find((item) => item.id === String(msg.questionId || ''));
        if (!q) return;
        toggleQuestionUpvote(q, actor.id);
        broadcastToRoom(room.roomId, { type: 'qa:updated', question: q });
        return;
      }

      if (type === 'qa:toggle-answered') {
        if (actor.role !== 'host') return;
        const q = room.questions.find((item) => item.id === String(msg.questionId || ''));
        if (!q) return;
        q.answered = !q.answered;
        broadcastToRoom(room.roomId, { type: 'qa:updated', question: q });
        return;
      }

      if (type === 'whiteboard:toggle') {
        if (actor.role !== 'host') {
          sendJson(socket, {
            type: 'error',
            message: 'تخته سفید فقط توسط استاد کلاس قابل کنترل است.',
          });
          return;
        }
        room.whiteboardActive = Boolean(msg.active);
        broadcastToRoom(room.roomId, {
          type: 'whiteboard:toggled',
          active: room.whiteboardActive,
          byName: actor.name,
        });
        return;
      }

      if (type === 'whiteboard:stroke') {
        if (actor.role !== 'host') return;
        const stroke = msg.stroke as WhiteboardStroke | undefined;
        if (!stroke || !stroke.id || !Array.isArray(stroke.points)) return;
        if (addWhiteboardStroke(room, stroke)) {
          broadcastToRoom(room.roomId, { type: 'whiteboard:stroke-added', stroke }, actor.id);
        }
        return;
      }

      if (type === 'whiteboard:clear') {
        if (actor.role !== 'host') return;
        room.whiteboardStrokes = [];
        broadcastToRoom(room.roomId, { type: 'whiteboard:cleared' });
        return;
      }

      if (type === 'host:grant-mic') {
        if (actor.role !== 'host') return;
        const target = room.participants.find((p) => p.id === String(msg.targetId || ''));
        if (!target) return;
        target.canSpeak = true;
        target.handRaised = false;
        target.handRaisedAt = null;
        broadcastToRoom(room.roomId, { type: 'participant:updated', participant: target });
        const targetClient = findClientInRoom(room.roomId, target.id);
        if (targetClient) {
          sendJson(targetClient.socket, { type: 'host:mic-granted', byHostName: actor.name });
        }
        return;
      }

      if (type === 'host:revoke-mic') {
        if (actor.role !== 'host') return;
        const target = room.participants.find((p) => p.id === String(msg.targetId || ''));
        if (!target || target.role === 'host') return;
        target.canSpeak = false;
        target.micOn = false;
        target.isSpeaking = false;
        broadcastToRoom(room.roomId, { type: 'participant:updated', participant: target });
        const targetClient = findClientInRoom(room.roomId, target.id);
        if (targetClient) {
          sendJson(targetClient.socket, { type: 'host:force-mute', byHostName: actor.name });
        }
        return;
      }

      if (type === 'host:mute-all') {
        if (actor.role !== 'host') return;
        for (const p of room.participants) {
          if (p.id !== actor.id && (p.micOn || p.canSpeak)) {
            p.micOn = false;
            p.canSpeak = false;
            p.isSpeaking = false;
            broadcastToRoom(room.roomId, { type: 'participant:updated', participant: p });
          }
        }
        broadcastToRoom(room.roomId, { type: 'host:force-mute', byHostName: actor.name }, actor.id);
        return;
      }

      if (type === 'host:mute-participant') {
        if (actor.role !== 'host') return;
        const target = room.participants.find((p) => p.id === String(msg.targetId || ''));
        if (!target) return;
        target.micOn = false;
        if (target.role !== 'host') target.canSpeak = false;
        target.isSpeaking = false;
        broadcastToRoom(room.roomId, { type: 'participant:updated', participant: target });
        const targetClient = findClientInRoom(room.roomId, target.id);
        if (targetClient) {
          sendJson(targetClient.socket, { type: 'host:force-mute', byHostName: actor.name });
        }
        return;
      }

      if (type === 'host:lower-hand') {
        if (actor.role !== 'host') return;
        const target = room.participants.find((p) => p.id === String(msg.targetId || ''));
        if (!target) return;
        target.handRaised = false;
        target.handRaisedAt = null;
        broadcastToRoom(room.roomId, { type: 'participant:updated', participant: target });
        return;
      }

      if (type === 'host:lower-all-hands') {
        if (actor.role !== 'host') return;
        for (const p of room.participants) {
          if (p.handRaised) {
            p.handRaised = false;
            p.handRaisedAt = null;
            broadcastToRoom(room.roomId, { type: 'participant:updated', participant: p });
          }
        }
        return;
      }

      if (type === 'host:remove-participant') {
        if (actor.role !== 'host') return;
        const targetId = String(msg.targetId || '');
        if (!targetId || targetId === actor.id) return;
        const targetClient = findClientInRoom(room.roomId, targetId);
        if (targetClient) {
          sendJson(targetClient.socket, { type: 'participant:left', participantId: targetId, reason: 'removed' });
          detachClientFromRoom(targetClient, 'removed');
        } else {
          if (removeParticipantById(room, targetId)) {
            broadcastToRoom(room.roomId, { type: 'participant:left', participantId: targetId, reason: 'removed' });
          }
        }
        return;
      }

      if (type === 'host:update-settings') {
        if (actor.role !== 'host') return;
        const next: Partial<RoomSettings> = (msg.settings as Partial<RoomSettings>) || {};
        if (typeof next.allowChat === 'boolean') room.settings.allowChat = next.allowChat;
        if (typeof next.allowScreenShare === 'boolean') room.settings.allowScreenShare = next.allowScreenShare;
        if (typeof next.allowMicToggle === 'boolean') room.settings.allowMicToggle = next.allowMicToggle;
        if (typeof next.isLocked === 'boolean') room.settings.isLocked = next.isLocked;
        broadcastToRoom(room.roomId, { type: 'settings:updated', settings: room.settings });
        return;
      }

      if (type === 'host:end-meeting') {
        if (actor.role !== 'host') return;
        const roomId = room.roomId;
        broadcastToRoom(roomId, { type: 'meeting:ended', byHostName: actor.name });
        const clients = Array.from(roomClients.get(roomId) ?? []);
        for (const c of clients) {
          c.roomId = null;
          c.participantId = null;
        }
        roomClients.delete(roomId);
        rooms.delete(roomId);
        return;
      }

      if (type === 'webrtc:signal') {
        const targetId = String(msg.targetId || '');
        const signalType = msg.signalType;
        if (!targetId || (signalType !== 'offer' && signalType !== 'answer' && signalType !== 'ice')) {
          return;
        }
        const targetClient = findClientInRoom(room.roomId, targetId);
        if (targetClient) {
          sendJson(targetClient.socket, {
            type: 'webrtc:signal',
            fromId: actor.id,
            signalType,
            payload: msg.payload,
          });
        }
      }
    });

    socket.on('close', () => {
      detachClientFromRoom(meta, 'left');
      clientBySocket.delete(socket);
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`کلاس مجازی server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
