import type { ServerResponse } from 'node:http';
import { sanitizeRoomCode } from '../../src/shared/roomLogic.ts';
import type { RoomPreviewInfo } from '../../src/shared/types.ts';
import { ApiRequest, sendJson } from '../_lib/http.ts';
import { getRedis } from '../_lib/redis.ts';
import { getOnlineParticipantIds, readRoom } from '../_lib/roomStore.ts';

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const rawRoomId = req.query?.roomId;
    const roomId = sanitizeRoomCode(Array.isArray(rawRoomId) ? rawRoomId[0] || '' : rawRoomId || '');
    if (!roomId) {
      sendJson(res, 400, { error: 'کد کلاس نامعتبر است.' });
      return;
    }

    const redis = await getRedis();
    const room = await readRoom(redis, roomId);
    const onlineIds = new Set(await getOnlineParticipantIds(redis, roomId));
    const participants = (room?.participants || []).filter((participant) => onlineIds.has(participant.id));

    const preview: RoomPreviewInfo = {
      roomId,
      title: room?.title ?? 'کلاس مجازی',
      participantCount: participants.length,
      participantsPreview: participants.slice(0, 5).map((participant) => ({
        id: participant.id,
        name: participant.name,
        avatarColor: participant.avatarColor,
      })),
      isLocked: room?.settings.isLocked ?? false,
    };

    sendJson(res, 200, preview);
  } catch (error) {
    console.error('[api/rooms/:roomId] request failed:', error);
    sendJson(res, 503, { error: 'دریافت اطلاعات کلاس ناموفق بود.' });
  }
}
