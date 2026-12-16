import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  ClassroomPoll,
  FloatingReaction,
  Participant,
  ParticipantRole,
  QuestionItem,
  RoomSettings,
  RoomSnapshot,
  WhiteboardStroke,
} from '../shared/types.ts';
import { meetSounds } from '../utils/meetSounds.ts';
import { apiUrl, wsUrl } from '../utils/backend.ts';

interface JoinPayload {
  roomId: string;
  participantId: string;
  name: string;
  role: ParticipantRole;
  micOn: boolean;
  camOn: boolean;
  title?: string;
}

interface UseClassroomSocketOptions {
  localStream: MediaStream | null;
  onForceMuted?: (byHostName: string) => void;
  onMicGranted?: (byHostName: string) => void;
  onRemovedFromRoom?: (reason: 'removed' | 'ended', byName?: string) => void;
  onToast?: (msg: string) => void;
}

// پیش‌فرض بدون وابستگی به گوگل. تنظیم واقعی (STUN/TURN) از سرور و متغیرهای محیطی گرفته می‌شود.
const DEFAULT_RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
};

async function fetchRtcConfig(): Promise<RTCConfiguration> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    const res = await fetch(apiUrl('/api/ice'), { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return DEFAULT_RTC_CONFIG;
    const data = (await res.json()) as { iceServers?: RTCIceServer[] };
    return data.iceServers?.length ? { iceServers: data.iceServers } : DEFAULT_RTC_CONFIG;
  } catch {
    return DEFAULT_RTC_CONFIG;
  }
}

export function useClassroomSocket(options: UseClassroomSocketOptions) {
  const { localStream, onForceMuted, onMicGranted, onRemovedFromRoom, onToast } = options;

  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const rtcConfigRef = useRef<RTCConfiguration>(DEFAULT_RTC_CONFIG);
  const joinPayloadRef = useRef<JoinPayload | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const heartbeatTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(localStream);
  const callbacksRef = useRef({ onForceMuted, onMicGranted, onRemovedFromRoom, onToast });

  useEffect(() => {
    callbacksRef.current = { onForceMuted, onMicGranted, onRemovedFromRoom, onToast };
  }, [onForceMuted, onMicGranted, onRemovedFromRoom, onToast]);

  const sendRaw = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const cleanupPeerConnection = useCallback((peerId: string) => {
    const pc = peerConnectionsRef.current.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      peerConnectionsRef.current.delete(peerId);
    }
    setRemoteStreams((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const cleanupAllPeers = useCallback(() => {
    for (const peerId of Array.from(peerConnectionsRef.current.keys())) {
      cleanupPeerConnection(peerId);
    }
  }, [cleanupPeerConnection]);

  const ensurePeerConnection = useCallback(
    (peerId: string): RTCPeerConnection | null => {
      if (typeof RTCPeerConnection === 'undefined') return null;
      const existing = peerConnectionsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(rtcConfigRef.current);
      peerConnectionsRef.current.set(peerId, pc);

      const currentStream = localStreamRef.current;
      if (currentStream) {
        for (const track of currentStream.getTracks()) {
          pc.addTrack(track, currentStream);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendRaw({
            type: 'webrtc:signal',
            targetId: peerId,
            signalType: 'ice',
            payload: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) {
          setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          cleanupPeerConnection(peerId);
        }
      };

      return pc;
    },
    [cleanupPeerConnection, sendRaw],
  );

  useEffect(() => {
    localStreamRef.current = localStream;
    for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
      const senders = pc.getSenders();
      const tracks = localStream ? localStream.getTracks() : [];
      for (const track of tracks) {
        const matchingSender = senders.find((s) => s.track?.kind === track.kind);
        if (matchingSender) {
          matchingSender.replaceTrack(track).catch(() => {});
        } else if (localStream) {
          pc.addTrack(track, localStream);
        }
      }
      if (pc.signalingState === 'stable' && localStream) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            sendRaw({
              type: 'webrtc:signal',
              targetId: peerId,
              signalType: 'offer',
              payload: offer,
            });
          })
          .catch(() => {});
      }
    }
  }, [localStream, sendRaw]);

  const initiateOffer = useCallback(
    async (peerId: string) => {
      const pc = ensurePeerConnection(peerId);
      if (!pc) return;
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendRaw({
          type: 'webrtc:signal',
          targetId: peerId,
          signalType: 'offer',
          payload: offer,
        });
      } catch {
        // ignore negotiation failure in restricted environments
      }
    },
    [ensurePeerConnection, sendRaw],
  );

  const handleServerEvent = useCallback(
    async (data: Record<string, unknown>) => {
      const type = String(data.type || '');
      const localId = joinPayloadRef.current?.participantId;

      if (type === 'error') {
        const msg = String(data.message || 'خطا در ارتباط با کلاس');
        setErrorMessage(msg);
        callbacksRef.current.onToast?.(msg);
        return;
      }

      if (type === 'room:state') {
        const nextRoom = data.room as RoomSnapshot;
        setRoom(nextRoom);
        setErrorMessage(null);
        // Connect WebRTC politely to existing peers (if <= 12 active peers for mesh stability)
        if (localId && nextRoom.participants.length <= 16) {
          for (const p of nextRoom.participants) {
            if (p.id !== localId && localId < p.id) {
              void initiateOffer(p.id);
            }
          }
        }
        return;
      }

      if (type === 'participant:joined') {
        const joined = data.participant as Participant;
        meetSounds.play('join');
        setRoom((prev) => {
          if (!prev) return prev;
          if (prev.participants.some((p) => p.id === joined.id)) {
            return {
              ...prev,
              participants: prev.participants.map((p) => (p.id === joined.id ? joined : p)),
            };
          }
          return { ...prev, participants: [...prev.participants, joined] };
        });
        callbacksRef.current.onToast?.(`${joined.name} وارد کلاس شد`);
        if (localId && joined.id !== localId && localId < joined.id) {
          void initiateOffer(joined.id);
        }
        return;
      }

      if (type === 'participant:updated') {
        const updated = data.participant as Participant;
        setRoom((prev) => {
          if (!prev) return prev;
          const prevParticipant = prev.participants.find((p) => p.id === updated.id);
          if (prevParticipant && !prevParticipant.handRaised && updated.handRaised && updated.id !== localId) {
            meetSounds.play('handRaise');
            callbacksRef.current.onToast?.(`${updated.name} دست خود را بلند کرد`);
          }
          if (prevParticipant && !prevParticipant.isPresenting && updated.isPresenting && updated.id !== localId) {
            meetSounds.play('present');
            callbacksRef.current.onToast?.(`${updated.name} در حال اشتراک صفحه نمایش است`);
          }
          return {
            ...prev,
            participants: prev.participants.map((p) => (p.id === updated.id ? updated : p)),
          };
        });
        return;
      }

      if (type === 'participant:left') {
        const leftId = String(data.participantId || '');
        const reason = data.reason === 'removed' ? 'removed' : 'left';
        if (leftId === localId && reason === 'removed') {
          cleanupAllPeers();
          callbacksRef.current.onRemovedFromRoom?.('removed');
          return;
        }
        meetSounds.play('leave');
        cleanupPeerConnection(leftId);
        setRoom((prev) => {
          if (!prev) return prev;
          const leaving = prev.participants.find((p) => p.id === leftId);
          if (leaving) {
            callbacksRef.current.onToast?.(`${leaving.name} کلاس را ترک کرد`);
          }
          return {
            ...prev,
            participants: prev.participants.filter((p) => p.id !== leftId),
          };
        });
        return;
      }

      if (type === 'host:force-mute') {
        const byHostName = String(data.byHostName || 'میزبان');
        meetSounds.play('micOff');
        callbacksRef.current.onForceMuted?.(byHostName);
        return;
      }

      if (type === 'host:mic-granted') {
        const byHostName = String(data.byHostName || 'استاد');
        meetSounds.play('micGranted');
        callbacksRef.current.onMicGranted?.(byHostName);
        return;
      }

      if (type === 'meeting:ended') {
        const byHostName = String(data.byHostName || 'میزبان');
        meetSounds.play('leave');
        cleanupAllPeers();
        callbacksRef.current.onRemovedFromRoom?.('ended', byHostName);
        return;
      }

      if (type === 'settings:updated') {
        const settings = data.settings as RoomSettings;
        setRoom((prev) => (prev ? { ...prev, settings } : prev));
        return;
      }

      if (type === 'chat:message') {
        const message = data.message as ChatMessage;
        if (message.senderId !== localId) {
          meetSounds.play('chat');
        }
        setRoom((prev) => {
          if (!prev) return prev;
          if (prev.chatMessages.some((m) => m.id === message.id)) return prev;
          return { ...prev, chatMessages: [...prev.chatMessages, message] };
        });
        return;
      }

      if (type === 'chat:pinned') {
        const messageId = typeof data.messageId === 'string' ? data.messageId : null;
        setRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            chatMessages: prev.chatMessages.map((m) => ({
              ...m,
              pinned: messageId !== null && m.id === messageId,
            })),
          };
        });
        return;
      }

      if (type === 'reaction:received') {
        const item: FloatingReaction = {
          id: String(data.id || Date.now()),
          senderId: String(data.senderId || ''),
          senderName: String(data.senderName || ''),
          emoji: String(data.emoji || '👍'),
          timestamp: Number(data.timestamp || Date.now()),
          lane: 12 + Math.floor(Math.random() * 76),
        };
        if (item.senderId !== localId) {
          meetSounds.play('reaction');
        }
        setReactions((prev) => [...prev.slice(-24), item]);
        window.setTimeout(() => {
          setReactions((prev) => prev.filter((r) => r.id !== item.id));
        }, 2800);
        return;
      }

      if (type === 'poll:updated') {
        const poll = data.poll as ClassroomPoll;
        setRoom((prev) => {
          if (!prev) return prev;
          const exists = prev.polls.some((p) => p.id === poll.id);
          if (!exists) {
            meetSounds.play('poll');
            callbacksRef.current.onToast?.(`نظرسنجی جدید: ${poll.question}`);
          }
          return {
            ...prev,
            polls: exists
              ? prev.polls.map((p) => (p.id === poll.id ? poll : p))
              : [poll, ...prev.polls],
          };
        });
        return;
      }

      if (type === 'qa:updated') {
        const question = data.question as QuestionItem;
        setRoom((prev) => {
          if (!prev) return prev;
          const exists = prev.questions.some((q) => q.id === question.id);
          return {
            ...prev,
            questions: exists
              ? prev.questions.map((q) => (q.id === question.id ? question : q))
              : [question, ...prev.questions],
          };
        });
        return;
      }

      if (type === 'whiteboard:toggled') {
        const active = Boolean(data.active);
        const byName = String(data.byName || '');
        setRoom((prev) => (prev ? { ...prev, whiteboardActive: active } : prev));
        if (active) {
          meetSounds.play('present');
          callbacksRef.current.onToast?.(`${byName} تخته سفید کلاس را باز کرد`);
        }
        return;
      }

      if (type === 'whiteboard:stroke-added') {
        const stroke = data.stroke as WhiteboardStroke;
        setRoom((prev) => {
          if (!prev) return prev;
          if (prev.whiteboardStrokes.some((s) => s.id === stroke.id)) return prev;
          return { ...prev, whiteboardStrokes: [...prev.whiteboardStrokes, stroke] };
        });
        return;
      }

      if (type === 'whiteboard:cleared') {
        setRoom((prev) => (prev ? { ...prev, whiteboardStrokes: [] } : prev));
        return;
      }

      if (type === 'webrtc:signal') {
        const fromId = String(data.fromId || '');
        const signalType = String(data.signalType || '');
        const payload = data.payload;
        if (!fromId) return;

        const pc = ensurePeerConnection(fromId);
        if (!pc) return;

        try {
          if (signalType === 'offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendRaw({
              type: 'webrtc:signal',
              targetId: fromId,
              signalType: 'answer',
              payload: answer,
            });
          } else if (signalType === 'answer') {
            await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
          } else if (signalType === 'ice' && payload) {
            await pc.addIceCandidate(new RTCIceCandidate(payload as RTCIceCandidateInit));
          }
        } catch {
          // ignore race conditions in WebRTC signaling
        }
      }
    },
    [cleanupAllPeers, cleanupPeerConnection, ensurePeerConnection, initiateOffer, sendRaw],
  );

  const connectAndJoin = useCallback(
    (payload: JoinPayload) => {
      joinPayloadRef.current = payload;
      setErrorMessage(null);

      const openSocket = () => {
        if (wsRef.current) {
          const previous = wsRef.current;
          previous.onclose = null;
          previous.onerror = null;
          try {
            previous.close();
          } catch {
            // ignore
          }
        }

        const ws = new WebSocket(wsUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          reconnectAttemptsRef.current = 0;
          setConnected(true);
          if (heartbeatTimerRef.current) window.clearInterval(heartbeatTimerRef.current);
          heartbeatTimerRef.current = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 25_000);
          if (joinPayloadRef.current) {
            ws.send(JSON.stringify({ type: 'room:join', ...joinPayloadRef.current }));
          }
        };

        ws.onmessage = (event) => {
          try {
            const parsed = JSON.parse(String(event.data)) as Record<string, unknown>;
            void handleServerEvent(parsed);
          } catch {
            // ignore malformed JSON
          }
        };

        ws.onerror = () => {
          // The close handler owns reconnect scheduling so only one retry is created.
        };

        ws.onclose = () => {
          if (wsRef.current !== ws) return;
          setConnected(false);
          if (heartbeatTimerRef.current) {
            window.clearInterval(heartbeatTimerRef.current);
            heartbeatTimerRef.current = null;
          }
          if (joinPayloadRef.current) {
            reconnectAttemptsRef.current += 1;
            const backoff = Math.min(1_000 * 2 ** Math.min(reconnectAttemptsRef.current - 1, 5), 30_000);
            const jitter = Math.floor(Math.random() * 500);
            reconnectTimerRef.current = window.setTimeout(() => {
              if (joinPayloadRef.current) openSocket();
            }, backoff + jitter);
          }
        };
      };

      // ابتدا تنظیمات STUN/TURN را از سرور می‌گیریم، بعد وصل می‌شویم
      void fetchRtcConfig().then((cfg) => {
        rtcConfigRef.current = cfg;
        if (joinPayloadRef.current === payload) openSocket();
      });
    },
    [handleServerEvent],
  );

  const leaveRoom = useCallback(() => {
    joinPayloadRef.current = null;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (heartbeatTimerRef.current) {
      window.clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    sendRaw({ type: 'room:leave' });
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    cleanupAllPeers();
    setConnected(false);
    setRoom(null);
  }, [cleanupAllPeers, sendRaw]);

  useEffect(() => {
    return () => {
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (heartbeatTimerRef.current) window.clearInterval(heartbeatTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
      cleanupAllPeers();
    };
  }, [cleanupAllPeers]);

  const updateSelf = useCallback(
    (patch: Partial<Pick<Participant, 'micOn' | 'camOn' | 'handRaised' | 'isPresenting' | 'isSpeaking'>>) => {
      const localId = joinPayloadRef.current?.participantId;
      if (joinPayloadRef.current) {
        if (typeof patch.micOn === 'boolean') joinPayloadRef.current.micOn = patch.micOn;
        if (typeof patch.camOn === 'boolean') joinPayloadRef.current.camOn = patch.camOn;
      }
      setRoom((prev) => {
        if (!prev || !localId) return prev;
        return {
          ...prev,
          participants: prev.participants.map((p) => (p.id === localId ? { ...p, ...patch } : p)),
        };
      });
      sendRaw({ type: 'participant:update', ...patch });
    },
    [sendRaw],
  );

  const sendChat = useCallback(
    (text: string) => {
      const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      sendRaw({ type: 'chat:send', id, text });
    },
    [sendRaw],
  );

  const pinChat = useCallback((messageId: string | null) => {
    sendRaw({ type: 'chat:pin', messageId });
  }, [sendRaw]);

  const sendReaction = useCallback(
    (emoji: string) => {
      meetSounds.play('reaction');
      const id = `rx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      sendRaw({ type: 'reaction:send', id, emoji });
    },
    [sendRaw],
  );

  const createPoll = useCallback(
    (question: string, optionsList: string[]) => {
      const id = `poll-${Date.now()}`;
      sendRaw({ type: 'poll:create', id, question, options: optionsList });
    },
    [sendRaw],
  );

  const votePoll = useCallback((pollId: string, optionId: string) => {
    sendRaw({ type: 'poll:vote', pollId, optionId });
  }, [sendRaw]);

  const closePoll = useCallback((pollId: string) => {
    sendRaw({ type: 'poll:close', pollId });
  }, [sendRaw]);

  const askQuestion = useCallback((text: string) => {
    const id = `qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    sendRaw({ type: 'qa:ask', id, text });
  }, [sendRaw]);

  const upvoteQuestion = useCallback((questionId: string) => {
    sendRaw({ type: 'qa:upvote', questionId });
  }, [sendRaw]);

  const toggleQuestionAnswered = useCallback((questionId: string) => {
    sendRaw({ type: 'qa:toggle-answered', questionId });
  }, [sendRaw]);

  const toggleWhiteboard = useCallback((active: boolean) => {
    sendRaw({ type: 'whiteboard:toggle', active });
  }, [sendRaw]);

  const sendWhiteboardStroke = useCallback(
    (stroke: WhiteboardStroke) => {
      setRoom((prev) =>
        prev ? { ...prev, whiteboardStrokes: [...prev.whiteboardStrokes, stroke] } : prev,
      );
      sendRaw({ type: 'whiteboard:stroke', stroke });
    },
    [sendRaw],
  );

  const clearWhiteboard = useCallback(() => {
    setRoom((prev) => (prev ? { ...prev, whiteboardStrokes: [] } : prev));
    sendRaw({ type: 'whiteboard:clear' });
  }, [sendRaw]);

  const muteAll = useCallback(() => sendRaw({ type: 'host:mute-all' }), [sendRaw]);
  const grantMic = useCallback((targetId: string) => sendRaw({ type: 'host:grant-mic', targetId }), [sendRaw]);
  const revokeMic = useCallback((targetId: string) => sendRaw({ type: 'host:revoke-mic', targetId }), [sendRaw]);
  const muteParticipant = useCallback((targetId: string) => sendRaw({ type: 'host:mute-participant', targetId }), [sendRaw]);
  const lowerHand = useCallback((targetId: string) => sendRaw({ type: 'host:lower-hand', targetId }), [sendRaw]);
  const lowerAllHands = useCallback(() => sendRaw({ type: 'host:lower-all-hands' }), [sendRaw]);
  const removeParticipant = useCallback((targetId: string) => sendRaw({ type: 'host:remove-participant', targetId }), [sendRaw]);
  const updateSettings = useCallback((settings: Partial<RoomSettings>) => sendRaw({ type: 'host:update-settings', settings }), [sendRaw]);
  const endMeetingForAll = useCallback(() => sendRaw({ type: 'host:end-meeting' }), [sendRaw]);

  return {
    connected,
    room,
    reactions,
    remoteStreams,
    errorMessage,
    connectAndJoin,
    leaveRoom,
    updateSelf,
    sendChat,
    pinChat,
    sendReaction,
    createPoll,
    votePoll,
    closePoll,
    askQuestion,
    upvoteQuestion,
    toggleQuestionAnswered,
    toggleWhiteboard,
    sendWhiteboardStroke,
    clearWhiteboard,
    muteAll,
    grantMic,
    revokeMic,
    muteParticipant,
    lowerHand,
    lowerAllHands,
    removeParticipant,
    updateSettings,
    endMeetingForAll,
  };
}
