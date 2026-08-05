import "dotenv/config";
import Redis from "ioredis";

export const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6379";

let client: Redis | null = null;

export function getRedis(): Redis {
  if (client) return client;

  client = new Redis(REDIS_URL, {
    maxRetriesPerRequest: 1,
    lazyConnect: true,
    connectTimeout: 1500,
    retryStrategy: (times) => (times > 2 ? null : times * 100),
  });

  client.on("error", (err) => {
    console.error("[redis]", err instanceof Error ? err.message : String(err));
  });

  return client;
}

export async function connectRedis(): Promise<Redis> {
  const redis = getRedis();
  if (redis.status === "wait" || redis.status === "end") {
    await redis.connect();
  }
  return redis;
}
