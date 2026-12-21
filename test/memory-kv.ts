/**
 * Minimal in-memory `Deno.Kv` implementation for running the existing KV tests
 * on Node before phase 2 replaces Deno KV with Upstash Redis.
 */
interface StoredEntry {
  key: Deno.KvKey;
  value: unknown;
  versionstamp: string;
  expiresAt?: number;
}

function serializeKey(key: Deno.KvKey): string {
  return JSON.stringify(
    key.map((part) => {
      if (part instanceof Uint8Array) return ["u", Array.from(part)];
      return [typeof part, String(part)];
    }),
  );
}

function compareKeys(a: Deno.KvKey, b: Deno.KvKey): number {
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index++) {
    const left = a[index]!;
    const right = b[index]!;
    if (left === right) continue;
    if (typeof left === "number" && typeof right === "number") {
      return left - right;
    }
    return String(left).localeCompare(String(right));
  }
  return a.length - b.length;
}

function startsWithPrefix(key: Deno.KvKey, prefix: Deno.KvKey): boolean {
  if (prefix.length > 0 && key.length < prefix.length) return false;
  return prefix.every((part, index) => key[index] === part);
}

class MemoryAtomicOperation implements Deno.AtomicOperation {
  readonly checks: Deno.KvEntryMaybe<unknown>[] = [];
  readonly mutations: Array<
    | { type: "set"; key: Deno.KvKey; value: unknown; options?: { expireIn?: number } }
    | { type: "delete"; key: Deno.KvKey }
  > = [];

  constructor(private readonly kv: MemoryKv) {}

  check(...entries: Deno.KvEntryMaybe<unknown>[]): this {
    this.checks.push(...entries);
    return this;
  }

  set(key: Deno.KvKey, value: unknown, options?: { expireIn?: number }): this {
    this.mutations.push({ type: "set", key, value, options });
    return this;
  }

  delete(key: Deno.KvKey): this {
    this.mutations.push({ type: "delete", key });
    return this;
  }

  async commit() {
    for (const check of this.checks) {
      const current = this.kv.getEntry(check.key);
      if (check.value === null) {
        if (current) return { ok: false as const };
      } else if (!current || current.versionstamp !== check.versionstamp) {
        return { ok: false as const };
      }
    }

    let versionstamp = "";
    for (const mutation of this.mutations) {
      if (mutation.type === "delete") {
        this.kv.deleteEntry(mutation.key);
      } else {
        versionstamp = this.kv.setEntry(mutation.key, mutation.value, mutation.options);
      }
    }

    return { ok: true as const, versionstamp };
  }
}

class MemoryKv implements Deno.Kv {
  readonly #entries = new Map<string, StoredEntry>();
  #version = 0;

  nextVersion() {
    this.#version++;
    return String(this.#version).padStart(20, "0");
  }

  getEntry(key: Deno.KvKey): StoredEntry | undefined {
    const id = serializeKey(key);
    const entry = this.#entries.get(id);
    if (!entry) return undefined;
    if (entry.expiresAt !== undefined && entry.expiresAt <= Date.now()) {
      this.#entries.delete(id);
      return undefined;
    }
    return entry;
  }

  setEntry(key: Deno.KvKey, value: unknown, options?: { expireIn?: number }) {
    const versionstamp = this.nextVersion();
    this.#entries.set(serializeKey(key), {
      key: [...key],
      value,
      versionstamp,
      expiresAt: options?.expireIn !== undefined ? Date.now() + options.expireIn : undefined,
    });
    return versionstamp;
  }

  deleteEntry(key: Deno.KvKey) {
    this.#entries.delete(serializeKey(key));
  }

  async get<T>(key: Deno.KvKey): Promise<Deno.KvEntryMaybe<T>> {
    const entry = this.getEntry(key);
    if (!entry) {
      return { key: [...key], value: null, versionstamp: null };
    }
    return {
      key: [...entry.key],
      value: entry.value as T,
      versionstamp: entry.versionstamp,
    };
  }

  async set<T>(key: Deno.KvKey, value: T, options?: { expireIn?: number }) {
    const versionstamp = this.setEntry(key, value, options);
    return { ok: true as const, versionstamp };
  }

  async delete(key: Deno.KvKey): Promise<void> {
    this.deleteEntry(key);
  }

  async *list<T>(selector: Deno.KvListSelector = {}): AsyncIterable<Deno.KvEntry<T>> {
    const prefix = selector.prefix ?? [];
    const entries = [...this.#entries.values()]
      .map((entry) => {
        this.getEntry(entry.key);
        return this.getEntry(entry.key);
      })
      .filter((entry): entry is StoredEntry => entry !== undefined)
      .filter((entry) => startsWithPrefix(entry.key, prefix))
      .sort((a, b) => compareKeys(a.key, b.key));

    for (const entry of entries) {
      yield {
        key: [...entry.key],
        value: entry.value as T,
        versionstamp: entry.versionstamp,
      };
    }
  }

  atomic(): Deno.AtomicOperation {
    return new MemoryAtomicOperation(this);
  }

  close(): void {
    // Nothing to close in memory.
  }
}

export function createMemoryKv(): Deno.Kv {
  return new MemoryKv();
}
