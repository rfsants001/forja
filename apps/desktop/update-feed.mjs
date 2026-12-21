import { createHash, verify } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

export const project = 'rfsants001/forja';
export const releases = 'https://github.com/' + project + '/releases';
export const installer = 'Forja-Windows-x64.exe';
export const manifest = 'forja-update.json';
export const publicKey = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAt7ppoSjZWQn2H2VjTydfUaXNnQfxLojXvWQxuVXwTcs=\n-----END PUBLIC KEY-----\n';
const versionPattern = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})(?:-beta\.([1-9]\d{0,7}))?$/;
export const validVersion = v => typeof v === 'string' && versionPattern.test(v);
export function compare(a, b) {
  const left = versionPattern.exec(a), right = versionPattern.exec(b);
  if (!left || !right) throw new Error('invalid version');
  for (let i = 1; i <= 4; i++) {
    const d = Number(left[i] ?? Infinity) - Number(right[i] ?? Infinity);
    if (d) return d;
  }
  return 0;
}

export class IntegrityError extends Error {}
function requireValid(condition) {
  if (!condition) throw new IntegrityError('invalid update');
}

// No release-provided URL, command, filename or HTML crosses the trust boundary.
export function readManifest(envelope, key = publicKey) {
  try {
    const body = Buffer.from(envelope.payload, 'base64');
    const signature = Buffer.from(envelope.signature, 'base64');
    requireValid(body.length <= 32768 && signature.length === 64 && verify(null, body, key, signature));
    const m = JSON.parse(body.toString('utf8'));
    requireValid(m.format === 1 && m.project === project && m.file === installer && validVersion(m.version)
      && Number.isSafeInteger(m.bytes) && m.bytes > 0 && m.bytes <= 512 * 1024 * 1024
      && typeof m.sha256 === 'string' && /^[0-9a-f]{64}$/.test(m.sha256)
      && typeof m.notes === 'string' && m.notes.length <= 6000);
    return m;
  } catch { throw new IntegrityError('invalid manifest'); }
}

const hosts = new Set(['github.com', 'api.github.com', 'release-assets.githubusercontent.com',
  'objects.githubusercontent.com', 'github-releases.githubusercontent.com']);
export async function github(url, timeout, request = fetch) {
  const signal = AbortSignal.timeout(timeout);
  for (let i = 0; i < 6; i++) {
    const target = new URL(url);
    requireValid(target.protocol === 'https:' && hosts.has(target.hostname)
      && !target.username && !target.password && !target.port);
    const response = await request(target.href, { signal, redirect: 'manual', headers: { 'User-Agent': 'Forja-Windows' } });
    if (response.status === 200) return response.body;
    await response.body?.cancel();
    const next = response.headers.get('location');
    if (response.status < 300 || response.status >= 400 || !next) throw new Error('release unavailable');
    url = new URL(next, target).href;
  }
  throw new Error('redirect limit');
}

async function json(url, limit, get) {
  const chunks = [];
  let size = 0;
  for await (const chunk of await get(url, 20000)) {
    size += chunk.length;
    requireValid(size <= limit);
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function discover(beta, get = github, key = publicKey) {
  const stable = await json(releases + '/latest/download/' + manifest, 65536, get);
  const latest = readManifest(stable, key);
  requireValid(!latest.version.includes('-'));
  if (!beta) return stable;
  const list = await json('https://api.github.com/repos/' + project + '/releases?per_page=30', 2_000_000, get);
  const candidate = list.filter(r => r.prerelease && !r.draft && r.tag_name?.startsWith('v'))
    .map(r => r.tag_name.slice(1)).filter(v => validVersion(v) && v.includes('-beta.') && compare(v, latest.version) > 0)
    .sort((a, b) => compare(b, a))[0];
  if (!candidate) return stable;
  const preview = await json(releases + '/download/v' + candidate + '/' + manifest, 65536, get);
  requireValid(readManifest(preview, key).version === candidate);
  return preview;
}

export async function fingerprint(path) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(path)) {
    hash.update(chunk);
    bytes += chunk.length;
  }
  return { sha256: hash.digest('hex'), bytes };
}

export async function download(m, path, progress, get = github) {
  const part = path + '.part';
  const hash = createHash('sha256');
  let bytes = 0, percent = 0;
  await rm(part, { force: true });
  try {
    const body = await get(releases + '/download/v' + m.version + '/' + installer, 15 * 60_000);
    await pipeline(body, async function* (source) {
      for await (const chunk of source) {
        bytes += chunk.length;
        requireValid(bytes <= m.bytes);
        hash.update(chunk);
        const next = Math.floor(bytes * 100 / m.bytes);
        if (next !== percent) progress(percent = next);
        yield chunk;
      }
    }, createWriteStream(part, { flags: 'wx', mode: 0o600 }));
    requireValid(bytes === m.bytes && hash.digest('hex') === m.sha256);
    await rename(part, path);
  } finally { await rm(part, { force: true }); }
}
