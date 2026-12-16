import { generateMeetCode, createInitialRoom } from '../src/shared/roomLogic.ts';
import { ApiRequest, readJsonBody, sendJson } from './_lib/http.ts';
import { getRedis } from './_lib/redis.ts';
import { roomKey, ROOM_TTL_SECONDS } from './_lib/roomStore.ts';
import type { ServerResponse } from 'node:http';

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
  try {
    const redis = await getRedis();

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 64) : 'کلاس مجازی';

      for (let attempt = 0; attempt < 8; attempt += 1) {
        const roomId = generateMeetCode();
        const room = createInitialRoom(roomId, title || 'کلاس مجازی');
        const created = await redis.set(roomKey(roomId), JSON.stringify(room), {
          NX: true,
          EX: ROOM_TTL_SECONDS,
        });
        if (created === 'OK') {
          sendJson(res, 201, { roomId, title: room.title });
          return;
        }
      }

      sendJson(res, 503, { error: 'ساخت کلاس انجام نشد. دوباره تلاش کنید.' });
      return;
    }

    if (req.method === 'GET') {
      sendJson(res, 200, { ok: true, service: 'virtual-classroom-api' });
      return;
    }

    res.setHeader('Allow', 'GET, POST');
    sendJson(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    console.error('[api/rooms] request failed:', error);
    sendJson(res, 503, {
      error: 'سرویس کلاس موقتاً در دسترس نیست. اتصال Redis را در Vercel بررسی کنید.',
    });
  }
}
