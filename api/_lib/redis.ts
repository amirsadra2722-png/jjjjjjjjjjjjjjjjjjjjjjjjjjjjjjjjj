import { createClient, type RedisClientType } from 'redis';

let client: RedisClientType | null = null;
let connecting: Promise<RedisClientType> | null = null;

function getConnectionUrl(): string {
  // Redis Cloud / Upstash native TCP URL from the Vercel Marketplace integration.
  const value = process.env.REDIS_URL || process.env.KV_URL;
  if (!value) {
    throw new Error(
      'Redis is not configured. Add the Redis integration to this Vercel project and set REDIS_URL.',
    );
  }
  return value;
}

export async function getRedis(): Promise<RedisClientType> {
  if (client?.isOpen) return client;
  if (connecting) return connecting;

  connecting = (async () => {
    if (!client) {
      client = createClient({
        url: getConnectionUrl(),
        socket: {
          reconnectStrategy: (retries) => Math.min(250 * 2 ** Math.min(retries, 5), 5000),
          connectTimeout: 10_000,
          keepAlive: 5_000,
        },
      });
      client.on('error', (error) => {
        console.error('[redis] connection error:', error.message);
      });
    }

    if (!client.isOpen) await client.connect();
    return client;
  })();

  try {
    return await connecting;
  } finally {
    connecting = null;
  }
}

export async function createRedisSubscriber(): Promise<RedisClientType> {
  const publisher = await getRedis();
  const subscriber = publisher.duplicate();
  subscriber.on('error', (error) => {
    console.error('[redis] subscriber error:', error.message);
  });
  await subscriber.connect();
  return subscriber;
}
