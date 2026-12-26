import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const dataDirectory = process.env.XIAOYIN_DATA_DIR
  ? path.resolve(process.env.XIAOYIN_DATA_DIR)
  : fileURLToPath(new URL('./data/', import.meta.url));
const stateFile = path.join(dataDirectory, 'state.json');
const stateKeys = new Set(['cozy-companion-prototype-v1', 'xiaoyin-chat-api-v1', 'xiaoyin-chat-history-v1']);
let pendingWrite = Promise.resolve();

export async function writePrivateFile(file, contents) {
  await mkdir(path.dirname(file), { recursive: true });
  const staging = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(staging, contents, { flag: 'wx', mode: 0o600, flush: true });
    await rename(staging, file);
  } finally {
    await rm(staging, { force: true });
  }
}

export async function readState() {
  try {
    const state = JSON.parse(await readFile(stateFile, 'utf8'));
    return Object.fromEntries(Object.entries(state)
      .filter(([key]) => stateKeys.has(key))
      .map(([key, value]) => [key, JSON.stringify(value)]));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

export function saveState(entries) {
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
    throw new TypeError('Invalid state');
  }
  for (const [key, value] of Object.entries(entries)) {
    if (!stateKeys.has(key) || typeof value !== 'string') throw new TypeError('Invalid state field');
    JSON.parse(value);
  }
  const write = pendingWrite.then(async () => {
    const state = { ...await readState(), ...entries };
    const readable = Object.fromEntries(Object.entries(state).map(([key, value]) => [key, JSON.parse(value)]));
    await writePrivateFile(stateFile, JSON.stringify(readable, null, 2));
  });
  // Keep the queue available after a failed save.
  pendingWrite = write.catch(() => {});
  return write;
}
