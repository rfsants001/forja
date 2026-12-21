import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { Updates } from './updates.mjs';
import { compare, discover, download, github, installer, IntegrityError, manifest, project,
  readManifest, releases, validVersion } from './update-feed.mjs';

const { privateKey, publicKey: key } = generateKeyPairSync('ed25519');
const payload = Buffer.from('Forja test package');
const digest = createHash('sha256').update(payload).digest('hex');
function signed(version = '0.7.1', fields = {}, signer = privateKey) {
  const body = Buffer.from(JSON.stringify({ format: 1, project, file: installer, version, bytes: payload.length,
    sha256: digest, notes: 'Test notes', ...fields }));
  return { payload: body.toString('base64'), signature: sign(null, body, signer).toString('base64') };
}
function feed(stable = signed(), beta = signed('0.8.0-beta.1')) {
  return async url => {
    if (url.endsWith('/' + installer)) return Readable.from([payload.subarray(0, 6), payload.subarray(6)]);
    const result = url.endsWith('/latest/download/' + manifest) ? stable :
      url.startsWith('https://api.github.com/') ? [
        { prerelease: true, tag_name: 'v0.8.0-beta.1' }, { draft: true, prerelease: true, tag_name: 'v2.0.0-beta.3' }
      ] : beta;
    return Readable.from([Buffer.from(JSON.stringify(result))]);
  };
}
async function harness(t, get = feed()) {
  const dir = await mkdtemp(join(tmpdir(), 'forja-update-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const events = [], launches = [];
  const boot = async (version = '0.7.0', fetcher = get) => {
    const updater = new Updates({ dir, version, get: fetcher, key,
      notify: state => events.push(state), launch: (...args) => launches.push(args) });
    await updater.act('init');
    return updater;
  };
  return { dir, boot, events, launches, u: await boot() };
}
test('semver separates stable versions, beta numbers and unsupported versions', () => {
  assert.ok(compare('0.10.0', '0.9.9') > 0);
  assert.ok(compare('1.0.0', '1.0.0-beta.1') > 0);
  assert.ok(compare('1.0.0-beta.12', '1.0.0-beta.2') > 0);
  assert.equal(compare('0.7.0', '0.7.0'), 0);
  for (const bad of ['0.7.1/abc', 'v0.7.2', '0.7.3-rc.2', '00.7.3', '0.7.0-beta.0', 'latest', 2])
    assert.equal(validVersion(bad), false);
});
test('only trusted detached Ed25519 signatures, this product and bounded x64 payloads', () => {
  const original = signed();
  assert.equal(readManifest(original, key).sha256, digest);
  assert.throws(() => readManifest(original), IntegrityError);
  for (const wrong of [null, { ...original, payload: signed('0.8.0').payload }, signed('1.0.0', { project: 'other' }),
    signed('1.0.0', { bytes: 1000000000 }), signed('1.0.0', { file: '../Other.exe' }),
    signed('1.1.0', {}, generateKeyPairSync('ed25519').privateKey)]) {
    assert.throws(() => readManifest(wrong, key), IntegrityError);
  }
});
test('redirects are restricted to HTTPS GitHub hosts', async () => {
  for (const bad of ['https://github.com.evil.invalid', 'http://github.com', 'https://u@github.com',
    'https://github.com:7777', 'file:///example', 'https://127.0.0.1']) {
    let calls = 0;
    await assert.rejects(github(releases, 1000, async () => {
      calls++;
      return Response.redirect(bad, 302);
    }), IntegrityError);
    assert.equal(calls, 1);
  }
});
test('a stable channel rejects previews; beta uses the highest signed non-draft build', async () => {
  assert.equal(readManifest(await discover(true, feed(), key), key).version, '0.8.0-beta.1');
  await assert.rejects(discover(false, feed(signed('1.0.0-beta.4')), key), IntegrityError);
  await assert.rejects(discover(true, feed(signed(), signed('0.8.0-beta.2')), key), IntegrityError);
});
test('truncated, altered and oversized downloads never leave a runnable file', async t => {
  const { dir, u } = await harness(t);
  for (const data of [payload.subarray(0, 2), Buffer.alloc(payload.length), Buffer.alloc(payload.length + 1)]) {
    await assert.rejects(download(readManifest(signed(), key), u.path, () => {}, async () => Readable.from([data])),
      IntegrityError);
    assert.deepEqual(await readdir(dir), []);
  }
});
test('scheduled download → postpone → offline restart → idle close → successful upgrade', async t => {
  const { u, events, launches, boot } = await harness(t);
  assert.equal(await u.act('scheduled'), true);
  assert.ok(events.some(e => e.phase === 'downloading' && e.progress > 0 && e.progress < 100));
  assert.ok(u.onClose);
  await u.act('later');
  assert.equal(u.onClose, false);
  const next = await boot('0.7.0', async () => { throw new Error('offline'); });
  assert.ok(next.onClose);
  await next.act('scheduled');
  assert.equal(next.state.error, 'network');
  assert.equal(await next.install(false, () => false), false);
  assert.equal(next.state.error, 'blocked');
  assert.equal(launches.length, 0);
  assert.equal(await next.install(false, () => true), true);
  assert.equal(launches.length, 1);
  assert.equal(launches[0][1], false);
  const updated = await boot('0.7.1');
  assert.equal(updated.state.offer, null);
  await updated.act('check');
  assert.equal(updated.state.phase, 'current');
});
test('failed installation is not repeated automatically', async t => {
  const { u, boot } = await harness(t);
  await u.act('check');
  await u.install(false, () => true);
  const same = await boot();
  await same.act('scheduled');
  assert.equal(same.state.error, 'install');
  assert.equal(same.onClose, false);
  assert.equal((await boot()).onClose, false);
  await same.act('download');
  assert.ok(same.ready);
});
test('persist manual mode; immediate restart still works; reject unrecognized options', async t => {
  const { u, boot, launches } = await harness(t);
  for (const name of ['auto', 'download', 'onClose']) assert.ok(await u.act('option', name, false));
  assert.equal(await u.act('option', 'url', true), false);
  const next = await boot();
  await next.act('scheduled');
  assert.equal(next.state.checked, 0);
  await next.act('check');
  assert.equal(next.state.phase, 'available');
  await next.act('download');
  assert.ok(next.ready);
  assert.equal(next.onClose, false);
  assert.ok(await next.install(true, () => true));
  assert.equal(launches[0][1], true);
});
test('leaving beta removes queued preview and cannot downgrade', async t => {
  const { u, boot } = await harness(t);
  await u.act('option', 'beta', true);
  assert.equal(u.state.offer.version, '0.8.0-beta.1');
  await u.act('option', 'beta', false);
  assert.equal(u.state.offer.version, '0.7.1');
  const newer = await boot('0.8.0-beta.1');
  await newer.act('check');
  assert.equal(newer.state.phase, 'current');
});
test('installer integrity is checked again before handoff', async t => {
  const { u, launches } = await harness(t);
  await u.act('scheduled');
  await writeFile(u.path, 'modified');
  assert.equal(await u.install(true, () => true), false);
  assert.equal(u.state.error, 'invalid');
  assert.equal(launches.length, 0);
});
test('reject a changed signature even with a queued installer', async t => {
  const { u } = await harness(t);
  await u.act('scheduled');
  assert.ok(u.onClose);
  u.get = feed({ ...signed(), signature: 'invalid' });
  await u.act('check');
  assert.equal(u.state.error, 'invalid');
  assert.equal(u.onClose, false);
});
test('concurrent requests are serialized and a failed request is retryable', async t => {
  let fails = true;
  const { u } = await harness(t, url => {
    if (fails) throw new Error('temporary failure');
    return feed()(url);
  });
  const request = u.act('check');
  assert.equal(await u.act('check'), false);
  await request;
  assert.equal(u.state.error, 'network');
  fails = false;
  assert.ok(await u.act('check'));
  assert.ok(u.ready);
});
