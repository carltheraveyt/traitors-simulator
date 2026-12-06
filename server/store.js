import { mkdir, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SAVE_BYTES = 18 * 1024 * 1024;

/** One process owns the store. Swap this adapter for database transactions for multi-instance hosting. */
export class SeasonStore {
  #queues = new Map();
  constructor(directory) { this.directory = resolve(directory); }
  path(id) {
    if (!ID.test(id)) throw Object.assign(new Error('Season not found.'), { statusCode: 404 });
    return join(this.directory, `${id}.json`);
  }
  async get(id) {
    try {
      const saved = JSON.parse(await readFile(this.path(id), 'utf8'));
      if (saved.schemaVersion !== 1 || saved.state?.id !== id) throw new Error('Invalid save format');
      return saved;
    } catch (error) {
      if (error.code === 'ENOENT') throw Object.assign(new Error('Season not found.'), { statusCode: 404 });
      throw error;
    }
  }
  async put(saved) {
    const destination = this.path(saved.state.id);
    const contents = JSON.stringify(saved);
    if (Buffer.byteLength(contents) > MAX_SAVE_BYTES) {
      throw Object.assign(new Error('This season exceeds the 18 MB save limit. Use smaller portraits.'), { statusCode: 400 });
    }
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const temporary = `${destination}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, contents, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
      await rename(temporary, destination);
    } finally {
      await unlink(temporary).catch(() => {});
    }
    return saved;
  }
  async update(id, operation) {
    const previous = this.#queues.get(id) ?? Promise.resolve();
    const current = previous.catch(() => {}).then(async () => {
      // Re-read after the preceding transaction, never mutate a shared in-memory object.
      const saved = await this.get(id);
      const result = await operation(saved);
      await this.put(saved);
      return result;
    });
    this.#queues.set(id, current);
    try { return await current; }
    finally { if (this.#queues.get(id) === current) this.#queues.delete(id); }
  }
}
