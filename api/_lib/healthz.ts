import type { ServerResponse } from 'node:http';
import type { ApiRequest } from './_lib/http.ts';
import { sendJson } from './_lib/http.ts';
import { getRedis } from './_lib/redis.ts';

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  try {
    const redis = await getRedis();
    await redis.ping();
    sendJson(res, 200, { ok: true, redis: 'ok' });
  } catch (error) {
    console.error('[api/healthz] Redis health check failed:', error);
    sendJson(res, 503, { ok: false, redis: 'unavailable' });
  }
}
