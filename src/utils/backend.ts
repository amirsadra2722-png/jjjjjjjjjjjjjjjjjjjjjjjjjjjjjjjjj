// The production frontend and API are deployed on the same Vercel origin.
// Local development uses the Express/Vite server and its /ws endpoint.
export function apiUrl(path: string): string {
  return path.startsWith('/') ? path : `/${path}`;
}

export function wsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const path = import.meta.env.DEV ? '/ws' : '/api/ws';
  return `${protocol}//${window.location.host}${path}`;
}
