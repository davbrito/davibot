import { createStorage } from "unstorage";
import memoryDriver from "unstorage/drivers/memory";

import { DbContext } from "../src/infrastructure/kv/dbcontext.ts";
import { RaeCache } from "../src/infrastructure/kv/rae-cache.ts";
import { MemoryRedis } from "./memory-redis.ts";

export function createTestDatabase(redis = new MemoryRedis()) {
  const storage = createStorage({ driver: memoryDriver() });
  const db = new DbContext(storage, new RaeCache(redis));
  return { db, storage, redis, raeCache: db.raeCache };
}
