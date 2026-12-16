import { randomUUID } from 'node:crypto';
import type { RedisClientType } from 'redis';
import type { RoomSnapshot } from '../../src/shared/types.ts';

export const ROOM_TTL_SECONDS = 30 * 24 * 60 * 60;
export const PRESENCE_TTL_SECONDS = 90;
export const STALE_AFTER_MS = PRESENCE_TTL_SECONDS * 1000;

export const roomKey = (roomId: string) => `vc:room:${roomId}`;
export const presenceKey = (roomId: string) => `vc:presence:${roomId}`;
export const leaseKey = (roomId: string, participantId: string) =>
  `vc:lease:${roomId}:${participantId}`;
export const lockKey = (roomId: string) => `vc:lock:${roomId}`;

export async function readRoom(redis: RedisClientType, roomId: string): Promise<RoomSnapshot | null> {
  const raw = await redis.get(roomKey(roomId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RoomSnapshot;
  } catch (error) {
    console.error(`[room:${roomId}] invalid JSON snapshot`, error);
    return null;
  }
}

export async function writeRoom(redis: RedisClientType, room: RoomSnapshot): Promise<void> {
  await redis.set(roomKey(room.roomId), JSON.stringify(room), { EX: ROOM_TTL_SECONDS });
}

export async function withRoomLock<T>(
  redis: RedisClientType,
  roomId: string,
  operation: () => Promise<T>,
): Promise<T> {
  const key = lockKey(roomId);
  const token = randomUUID();
  const lockTtlMs = 12_000;
  let acquired = false;

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const result = await redis.set(key, token, { NX: true, PX: lockTtlMs });
    if (result === 'OK') {
      acquired = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 20 + Math.min(attempt, 20) * 5));
  }

  if (!acquired) {
    throw new Error('Room is busy. Please retry the action.');
  }

  try {
    return await operation();
  } finally {
    // Compare-and-delete prevents one invocation from releasing another invocation's lock.
    await redis.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      { keys: [key], arguments: [token] },
    );
  }
}

export async function markParticipantOnline(
  redis: RedisClientType,
  roomId: string,
  participantId: string,
  connectionId: string,
): Promise<void> {
  await redis.set(leaseKey(roomId, participantId), connectionId, {
    EX: PRESENCE_TTL_SECONDS,
  });
  await redis.zAdd(presenceKey(roomId), { score: Date.now(), value: participantId });
  await redis.expire(presenceKey(roomId), PRESENCE_TTL_SECONDS * 2);
  await redis.expire(roomKey(roomId), ROOM_TTL_SECONDS);
}

export async function isConnectionOwner(
  redis: RedisClientType,
  roomId: string,
  participantId: string,
  connectionId: string,
): Promise<boolean> {
  const current = await redis.get(leaseKey(roomId, participantId));
  return current === connectionId;
}

export async function refreshParticipantLease(
  redis: RedisClientType,
  roomId: string,
  participantId: string,
  connectionId: string,
): Promise<boolean> {
  const key = leaseKey(roomId, participantId);
  const result = await redis.eval(
    `if redis.call('get', KEYS[1]) == ARGV[1] then
       redis.call('expire', KEYS[1], ARGV[2])
       redis.call('zadd', KEYS[2], ARGV[3], ARGV[4])
       redis.call('expire', KEYS[2], ARGV[5])
       redis.call('expire', KEYS[3], ARGV[6])
       return 1
     else
       return 0
     end`,
    {
      keys: [key, presenceKey(roomId), roomKey(roomId)],
      arguments: [
        connectionId,
        String(PRESENCE_TTL_SECONDS),
        String(Date.now()),
        participantId,
        String(PRESENCE_TTL_SECONDS * 2),
        String(ROOM_TTL_SECONDS),
      ],
    },
  );
  return Number(result) === 1;
}

export async function removeParticipantLease(
  redis: RedisClientType,
  roomId: string,
  participantId: string,
  connectionId?: string,
): Promise<boolean> {
  const key = leaseKey(roomId, participantId);
  if (connectionId) {
    const result = await redis.eval(
      `if redis.call('get', KEYS[1]) == ARGV[1] then
         redis.call('del', KEYS[1])
         redis.call('zrem', KEYS[2], ARGV[2])
         return 1
       else
         return 0
       end`,
      { keys: [key, presenceKey(roomId)], arguments: [connectionId, participantId] },
    );
    return Number(result) === 1;
  }
  await redis.del(key);
  await redis.zRem(presenceKey(roomId), participantId);
  return true;
}

export async function pruneStaleParticipants(
  redis: RedisClientType,
  room: RoomSnapshot,
): Promise<string[]> {
  const key = presenceKey(room.roomId);
  const cutoff = Date.now() - STALE_AFTER_MS;
  await redis.zRemRangeByScore(key, '-inf', cutoff);
  const onlineIds = new Set(await redis.zRange(key, 0, -1));
  const staleIds = room.participants.filter((participant) => !onlineIds.has(participant.id)).map((p) => p.id);
  if (staleIds.length) {
    room.participants = room.participants.filter((participant) => onlineIds.has(participant.id));
  }
  return staleIds;
}

export async function getOnlineParticipantIds(
  redis: RedisClientType,
  roomId: string,
): Promise<string[]> {
  const key = presenceKey(roomId);
  await redis.zRemRangeByScore(key, '-inf', Date.now() - STALE_AFTER_MS);
  return redis.zRange(key, 0, -1);
}
