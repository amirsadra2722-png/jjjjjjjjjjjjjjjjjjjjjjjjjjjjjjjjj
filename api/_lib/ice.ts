import type { ServerResponse } from 'node:http';
import type { ApiRequest } from './_lib/http.ts';
import { sendJson } from './_lib/http.ts';

function splitList(value?: string): string[] {
  return (value || '').split(',').map((item) => item.trim()).filter(Boolean);
}

export default function handler(req: ApiRequest, res: ServerResponse): void {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const stunUrls = splitList(process.env.STUN_URLS);
  const turnUrls = splitList(process.env.TURN_URLS);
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

  sendJson(res, 200, { iceServers });
}
