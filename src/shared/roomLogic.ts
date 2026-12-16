import type {
  ChatMessage,
  ClassroomPoll,
  Participant,
  ParticipantRole,
  QuestionItem,
  RoomSettings,
  RoomSnapshot,
  WhiteboardStroke,
} from './types.ts';

export const MAX_ROOM_PARTICIPANTS = 100;

export const MEET_AVATAR_COLORS = [
  '#1a73e8',
  '#ea4335',
  '#34a853',
  '#e37400',
  '#9334e6',
  '#00897b',
  '#d81b60',
  '#3949ab',
  '#039be5',
  '#7cb342',
];

export function sanitizeRoomCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  // Support pasting full URLs like https://.../room/kls-abc-def or ?room=kls-abc-def
  const queryMatch = trimmed.match(/[?&]room=([a-zA-Z0-9_-]+)/i);
  if (queryMatch?.[1]) {
    return queryMatch[1].toLowerCase().slice(0, 32);
  }

  const slashParts = trimmed.split('/').filter(Boolean);
  const candidate = slashParts[slashParts.length - 1] ?? trimmed;
  return candidate
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function generateMeetCode(seedRandom: () => number = Math.random): string {
  const chars = 'abcdefghijkmnpqrstuvwxyz';
  const pick = (len: number) => {
    let out = '';
    for (let i = 0; i < len; i += 1) {
      out += chars[Math.floor(seedRandom() * chars.length)] ?? 'a';
    }
    return out;
  };
  return `${pick(3)}-${pick(4)}-${pick(3)}`;
}

export function pickAvatarColor(name: string, indexHint = 0): string {
  let hash = indexHint;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return MEET_AVATAR_COLORS[hash % MEET_AVATAR_COLORS.length] ?? '#1a73e8';
}

export function canParticipantToggleMic(
  room: Pick<RoomSnapshot, 'settings'>,
  participant: Pick<Participant, 'role' | 'canSpeak'>,
): boolean {
  return participant.role === 'host' || room.settings.allowMicToggle || participant.canSpeak;
}

export function createInitialRoom(roomId: string, title = 'کلاس مجازی'): RoomSnapshot {
  const now = Date.now();
  const defaultSettings: RoomSettings = {
    allowChat: true,
    allowScreenShare: true,
    allowMicToggle: false,
    isLocked: false,
    hostName: '',
  };
  return {
    roomId,
    title,
    participants: [],
    chatMessages: [],
    polls: [],
    questions: [],
    whiteboardStrokes: [],
    whiteboardActive: false,
    settings: defaultSettings,
    createdAt: now,
  };
}

export function addOrUpdateParticipant(
  room: RoomSnapshot,
  input: {
    id: string;
    name: string;
    role: ParticipantRole;
    micOn: boolean;
    camOn: boolean;
  },
  now: number = Date.now(),
): { ok: true; participant: Participant; created: boolean } | { ok: false; reason: string } {
  const cleanName = input.name.trim().slice(0, 48);
  if (!cleanName) {
    return { ok: false, reason: 'نام شرکت‌کننده نمی‌تواند خالی باشد.' };
  }

  const existingIndex = room.participants.findIndex((p) => p.id === input.id);
  if (existingIndex >= 0) {
    const existing = room.participants[existingIndex];
    const canSpeak = input.role === 'host' ? true : existing.canSpeak;
    const allowedMic = canParticipantToggleMic(room, { role: input.role, canSpeak });
    const updated: Participant = {
      ...existing,
      name: cleanName,
      role: input.role,
      canSpeak,
      micOn: allowedMic ? input.micOn : false,
      camOn: input.camOn,
    };
    room.participants[existingIndex] = updated;
    if (updated.role === 'host') {
      room.settings.hostName = updated.name;
    }
    return { ok: true, participant: updated, created: false };
  }

  if (room.settings.isLocked && input.role !== 'host') {
    return { ok: false, reason: 'ورود به این کلاس توسط میزبان قفل شده است.' };
  }

  if (room.participants.length >= MAX_ROOM_PARTICIPANTS) {
    return { ok: false, reason: 'ظرفیت کلاس تکمیل شده است.' };
  }

  const hasHostAlready = room.participants.some((p) => p.role === 'host');
  const effectiveRole: ParticipantRole =
    input.role === 'host' || (!hasHostAlready && room.participants.length === 0)
      ? 'host'
      : 'student';
  const canSpeak = effectiveRole === 'host';
  const allowedMic = canParticipantToggleMic(room, { role: effectiveRole, canSpeak });

  const participant: Participant = {
    id: input.id,
    name: cleanName,
    role: effectiveRole,
    micOn: allowedMic ? input.micOn : false,
    canSpeak,
    camOn: input.camOn,
    handRaised: false,
    handRaisedAt: null,
    isPresenting: false,
    isSpeaking: false,
    avatarColor: pickAvatarColor(cleanName, room.participants.length),
    joinedAt: now,
  };

  room.participants.push(participant);
  if (effectiveRole === 'host') {
    room.settings.hostName = participant.name;
  }

  return { ok: true, participant, created: true };
}

export function removeParticipantById(room: RoomSnapshot, participantId: string): boolean {
  const idx = room.participants.findIndex((p) => p.id === participantId);
  if (idx === -1) return false;
  room.participants.splice(idx, 1);
  return true;
}

export function appendChatMessage(
  room: RoomSnapshot,
  msg: ChatMessage,
): { ok: true; message: ChatMessage } | { ok: false; reason: string } {
  const trimmed = msg.text.trim().slice(0, 1000);
  if (!trimmed) {
    return { ok: false, reason: 'متن پیام خالی است.' };
  }
  if (!room.settings.allowChat && msg.senderRole !== 'host') {
    return { ok: false, reason: 'ارسال پیام توسط میزبان غیرفعال شده است.' };
  }
  if (room.chatMessages.some((m) => m.id === msg.id)) {
    return { ok: true, message: msg };
  }
  const cleanMessage: ChatMessage = { ...msg, text: trimmed };
  room.chatMessages.push(cleanMessage);
  if (room.chatMessages.length > 250) {
    room.chatMessages.shift();
  }
  return { ok: true, message: cleanMessage };
}

export function voteInPoll(
  poll: ClassroomPoll,
  optionId: string,
  voterId: string,
): ClassroomPoll | null {
  if (!poll.isOpen) return null;
  const targetOption = poll.options.find((o) => o.id === optionId);
  if (!targetOption) return null;

  for (const option of poll.options) {
    option.voterIds = option.voterIds.filter((id) => id !== voterId);
  }
  targetOption.voterIds.push(voterId);
  return poll;
}

export function toggleQuestionUpvote(question: QuestionItem, voterId: string): QuestionItem {
  const hasVoted = question.upvoterIds.includes(voterId);
  if (hasVoted) {
    question.upvoterIds = question.upvoterIds.filter((id) => id !== voterId);
  } else {
    question.upvoterIds.push(voterId);
  }
  return question;
}

export function addWhiteboardStroke(room: RoomSnapshot, stroke: WhiteboardStroke): boolean {
  if (room.whiteboardStrokes.some((s) => s.id === stroke.id)) {
    return false;
  }
  room.whiteboardStrokes.push(stroke);
  if (room.whiteboardStrokes.length > 600) {
    room.whiteboardStrokes.shift();
  }
  return true;
}
