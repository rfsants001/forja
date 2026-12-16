import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { adminKey } from '../src/devices.mjs';
import { createStore } from '../src/storage.mjs';
import { createForjaServer } from '../src/index.mjs';

const origin = 'http://127.0.0.1';
const directory = await mkdtemp(join(tmpdir(), 'forja-integration-'));
const fakeOllama = createServer(async (incoming, response) => {
  response.setHeader('Content-Type', 'application/json');
  if (incoming.url === '/api/tags') {
    response.end(JSON.stringify({ models: [{ name: 'fixture:1' }, { name: 'x:cloud', remote_host: 'https://example.com' }] }));
    return;
  }
  let input = '';
  for await (const chunk of incoming) input += chunk;
  const { messages } = JSON.parse(input);
  assert(!input.includes('nota da sessão'));
  const { candidates, exercises } = JSON.parse(messages[1].content);
  if (exercises) {
    response.end(JSON.stringify({ message: { content: JSON.stringify({
      name: 'Treino de teste', summary: 'Três exercícios',
      exercises: exercises.slice(0, 3).map(({ id }) => ({ exerciseId: id, sets: 3, reps: 8, restSec: 75 })),
    }) } }));
    return;
  }
  const suggestions = candidates?.length ? [
    { ...candidates[0], kind: 'replaceExercise', reason: 'Fixture' },
    { ...candidates[0], toId: 'invalid', kind: 'replaceExercise', reason: 'Fixture invalid' },
  ] : [];
  response.end(JSON.stringify({ message: { content: JSON.stringify({ summary: 'Revisão de teste.', suggestions }) } }));
});
fakeOllama.listen(0, '127.0.0.1');
await once(fakeOllama, 'listening');
const server = createForjaServer({ directory, origin, desktopToken:'test-only', ollama: origin + ':' + fakeOllama.address().port });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = origin + ':' + server.address().port + '/api/v1';

after(async () => {
  await Promise.all([server, fakeOllama].map((item) => new Promise((resolve) => item.close(resolve))));
  await rm(directory, { recursive: true, force: true });
});

function client() {
  let cookie = '';
  return async (path, method = 'GET', body, from = origin) => {
    const response = await fetch(base + path, {
      method, headers: { Cookie: cookie, Origin: from, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const received = response.headers.get('Set-Cookie');
    if (received) cookie = received.split(';')[0];
    return { status: response.status, ...await response.json() };
  };
}

test('local engine management works without pairing while sync and foreign origins stay protected', async () => {
  function call(path, method = 'GET', originHeader = origin) {
    return new Promise((resolve, reject) => {
      const payload = method === 'POST' ? JSON.stringify({ id: 'ollama', model: 'fixture:1' }) : undefined;
      const req = request(base + path, {
        method, headers: { Host: '127.0.0.1', 'X-Forja-Desktop':'test-only', Origin: originHeader, 'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}) },
      }, (res) => {
        let body = '';
        res.setEncoding('utf8').on('data', (part) => { body += part; });
        res.on('end', () => resolve({ status: res.statusCode, ...JSON.parse(body) }));
      });
      req.on('error', reject);
      req.end(payload);
    });
  }
  assert.equal((await call('/coach/engines')).canManage, true);
  assert.equal((await call('/sync/changes')).status, 401);
  assert.equal((await call('/coach/engines/selection', 'POST', 'https://other.invalid')).status, 403);
  assert.equal((await call('/coach/engines/selection', 'POST')).model, 'fixture:1');
  assert.equal((await call('/coach/providers')).selectedModel, 'fixture:1');
});

const category = { id: 'cat', name: 'Força', slug: 'forca', color: '#123456', order: 0, createdAt: 0, updatedAt: 0 };
const routine = { id: 'rot', name: 'Superior', categoryId: 'cat', exercises: [], createdAt: 0, updatedAt: 0 };
const workout = {
  id: 'treino', dateISO: '2026-11-15', routineId: routine.id, createdAt: 0, note: 'nota da sessão',
  entries: [{ exerciseId: 'supino', target: { sets: 1 }, sets: [{ done: true, weightKg: 50, reps: 8 }] }],
};
const mutation = (kind, key, value, baseVersion = 0) => ({ kind, key, value, baseVersion });

test('pair, retry an offline workout, handle concurrent edits and deletes, and revoke', async () => {
  const desktop = client();
  const mobile = client();
  assert.equal((await mobile('/session')).device, null);
  assert.equal((await mobile('/sync/changes')).status, 401);
  assert.equal((await desktop('/session/bootstrap', 'POST', { name: 'PC', key: adminKey(directory) }, 'https://other.invalid')).status, 403);
  assert.equal((await desktop('/session/bootstrap', 'POST', { name: 'PC', key: adminKey(directory) })).owner, true);

  const abandoned = await desktop('/pairings', 'POST');
  await desktop('/pairings/' + abandoned.id, 'DELETE');
  assert.equal((await mobile('/pairings/claim', 'POST', { name: 'Celular', code: abandoned.code })).status, 410);

  const invite = await desktop('/pairings', 'POST');
  assert.match(invite.qr, /^data:image\/svg\+xml;base64,/);
  assert.match(invite.url, /\/conectar#pair=[\w-]+$/);
  const claim = await mobile('/pairings/claim', 'POST', { name: 'Celular', token: new URL(invite.url).hash.slice(6) });
  assert.equal((await mobile('/pairings/exchange', 'POST', claim)).pending, true);
  assert.equal((await desktop('/pairings/' + invite.id, 'GET')).name, 'Celular');
  await desktop('/pairings/' + invite.id + '/approve', 'POST');
  const linked = await mobile('/pairings/exchange', 'POST', claim);
  assert.equal((await mobile('/pairings/exchange', 'POST', claim)).device.id, linked.device.id);
  assert.equal((await mobile('/devices')).status, 403);

  const batch = (changes, id = randomUUID()) => ({ protocol: 1, id, mutations: changes });
  const setup = await desktop('/sync/push', 'POST', batch([
    mutation('categories', 'cat', category), mutation('routines', 'rot', routine),
    mutation('weekPlan', '1', { weekday: 1, routineId: 'rot' }),
  ]));
  const profile = {id:randomUUID().replaceAll('-',''),name:'Academia',venue:'gym'};
  const prefix='/profiles/'+profile.id;
  assert.equal((await client()('/profiles')).status,401);
  assert.equal((await desktop('/profiles','POST',profile)).ok,true);
  assert.equal((await mobile('/sync/summary')).status,403);
  assert.equal((await mobile(prefix+'/sync/summary')).status,403);
  assert.equal((await mobile('/coach/providers')).status,403);
  const grant='/devices/'+linked.device.id+'/access';
  assert.equal((await mobile('/coach/engines/direct','POST',{})).status,403);
  const rights={profiles:['main',profile.id],daily:3};
  assert.equal((await mobile(grant,'POST',rights)).status,403);
  assert.equal((await desktop(grant,'POST',rights)).ok,true);
  assert.deepEqual((await mobile('/profiles'))[0],profile);
  assert.deepEqual(await mobile(prefix+'/sync/summary'),{status:200});
  await desktop(prefix+'/sync/push','POST',batch([
    mutation('categories','cat',category), mutation('routines','rot',{...routine,name:'Sala de pesos'}),
    mutation('weekPlan','1',{weekday:1,routineId:'rot'}),
  ]));
  const fromPhone=await mobile(prefix+'/sync/changes?after=0');
  assert.equal(fromPhone.changes.find(c=>c.kind==='routines').value.name,'Sala de pesos');
  assert.equal((await mobile('/sync/changes?after=0')).changes.find(c=>c.kind==='routines').value.name,routine.name);
  const version = setup.changes.find((row) => row.kind === 'routines').version;
  const offline = batch([mutation('workouts', 'treino', workout)]);
  const accepted = await mobile('/sync/push', 'POST', offline);
  assert.deepEqual(await mobile('/sync/push', 'POST', offline), accepted);
  const retryWithOtherContent = { ...offline, mutations: [mutation('workouts', 'treino', { ...workout, note: 'changed' })] };
  assert.equal((await mobile('/sync/push', 'POST', retryWithOtherContent)).error, 'REUSED_OPERATION');
  const feed = await desktop('/sync/changes?after=0');
  assert.equal(feed.changes.filter((row) => row.kind === 'workouts').length, 1);

  const modified = { ...routine, name: 'Superior A' };
  const acceptedEdit = await desktop('/sync/push', 'POST', batch([mutation('routines', 'rot', modified, version)]));
  const conflict = await mobile('/sync/push', 'POST', batch([mutation('routines', 'rot', { ...routine, name: 'Superior B' }, version)]));
  assert.equal(conflict.status, 'conflict');
  assert.equal(conflict.conflicts[0].value.name, 'Superior A');
  const deleted = await desktop('/sync/push', 'POST', batch([
    mutation('routines', 'rot', null, acceptedEdit.changes[0].version),
  ]));
  assert.equal(deleted.changes.find((row) => row.kind === 'weekPlan').value.routineId, null);
  assert.equal(deleted.changes.find((row) => row.kind === 'workouts').value.routineName, 'Superior A');
  assert.equal((await mobile('/sync/push', 'POST', batch([
    mutation('routines', 'rot', routine, deleted.changes[0].version),
  ]))).status, 'conflict');

  assert.equal((await mobile('/coach/engines/direct','POST',{})).status,403);
  const providers = await mobile('/coach/providers');
  assert.deepEqual(providers.models, ['fixture:1']);
  assert.equal((await mobile('/coach/test', 'POST', { model: 'fixture:1' })).ok, true);
  const review = await mobile('/coach/reviews', 'POST', {
    model: 'fixture:1', start: '2026-11-09', end: '2026-11-15', workouts: 1, sets: 1, volume: 400,
    note: 'nota da sessão',
    candidates: [{ routineId: 'rot', index: 0, fromId: 'supino', toId: 'supino-halter', fromName: 'Supino', toName: 'Supino halter' }],
  });
  assert.equal(review.suggestions.length, 1);
  const plan = await mobile('/coach/plans', 'POST', {
    model: 'fixture:1', goal: 'general', focus: 'full', minutes: 40,
    exercises: ['a', 'b', 'c'].map((id) => ({ id, name: 'Exercício ' + id, muscle: 'quads' })),
  });
  assert.equal(plan.status, 200);
  assert.deepEqual(plan.exercises.map(({ exerciseId }) => exerciseId), ['a', 'b', 'c']);
  assert.equal(review.suggestions[0].toId, 'supino-halter');
  assert.equal((await mobile('/coach/test','POST',{model:'fixture:1'})).status,429);
  assert.equal((await desktop('/devices/archive','POST',{id:profile.id,archived:true})).ok,true);
  assert.equal((await mobile(prefix+'/sync/summary')).status,409);
  assert.equal((await desktop('/devices/archive','POST',{id:profile.id,archived:false})).ok,true);
  assert.equal((await desktop(grant,'POST',{profiles:[],daily:0})).ok,true);
  assert.equal((await mobile(prefix+'/sync/changes')).status,403);
  await desktop('/devices/' + linked.device.id, 'DELETE');
  assert.equal((await mobile('/sync/changes')).error, 'DEVICE_REVOKED');
  assert.equal((await mobile('/coach/providers')).error, 'DEVICE_REVOKED');
});


test('keeps whole transactions in the feed and retains receipts across restarts', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'forja-restart-'));
  const file = join(temp, 'forja.db');
  let database = createStore(file);
  const owner = { id: 'test-owner' };
  const bulk = {
    protocol: 1,
    id: randomUUID(),
    mutations: Array.from({ length: 151 }, (_, i) => mutation('workouts', 'workout-' + i, {
      ...workout, id: 'workout-' + i,
    })),
  };
  try {
    const reply = database.push(owner, bulk);
    const installation = database.installation;
    database.close();
    database = createStore(file);
    assert.equal(database.installation, installation);
    assert.deepEqual(database.push(owner, bulk), reply);
    const feed = database.feed(0);
    assert.equal(feed.changes.length, 151);
    assert.equal(feed.more, false);
    assert.throws(() => database.feed(feed.cursor + 1), { code: 'CURSOR_RESET' });
  } finally {
    database.close();
    await rm(temp, { recursive: true, force: true });
  }
});
