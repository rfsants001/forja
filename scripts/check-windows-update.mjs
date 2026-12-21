// Run on Windows against a built installer. Only the disposable source copy has
// a simulated version/key. The package being installed is not modified.
import { createRequire } from 'node:module';
import { copyFile, mkdtemp, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { randomUUID, sign, generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { fingerprint, installer, project, publicKey, releases, manifest } from '../apps/desktop/update-feed.mjs';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
assert.equal(process.platform, 'win32');
const file = resolve(process.argv[2] || 'dist/desktop/' + installer);
const folder = await mkdtemp(join(tmpdir(), 'Forja QA '));
const root = join(folder, 'Forja');
const profile = join(folder, 'profile');
const marker = join(root, 'forja-installed.txt');
const bundle = join(root, 'resources', 'app');
const pack = join(bundle, 'package.json');
const exe = join(root, 'Forja.exe');
const options = { windowsHide: true, timeout: 180000 };
const result = spawnSync(file, ['/S', '/ForjaStage', '/D=' + root], { ...options, windowsVerbatimArguments: true });
assert.equal(result.status, 0, String(result.error || result.stderr));
const version = (await readFile(marker, 'utf8')).trim();
const seed = '0.0.1';
const pkg = JSON.parse(await readFile(pack, 'utf8'));
assert.equal(pkg.version, version);
const qa = generateKeyPairSync('ed25519');
const newKey = qa.publicKey.export({type: 'spki', format:'pem'}).split('\n')[1];
const feedPath = join(bundle, 'update-feed.mjs');
const feed = await readFile(feedPath, 'utf8');
await writeFile(feedPath, feed.replace(publicKey.split('\n')[1], newKey));
await writeFile(pack, JSON.stringify({...pkg, version: seed}));
await writeFile(marker, seed);
const meta = {format:1, project, file:installer, version, ...await fingerprint(file), notes: 'Notas de teste · ' + randomUUID()};
const body = Buffer.from(JSON.stringify(meta));
const envelope = {payload:body.toString('base64'),signature:sign(null, body, qa.privateKey).toString('base64')};
const id = '7'.repeat(32);
const readRows = (page, table) => page.evaluate(t => new Promise((ok, fail) => {
  const op = indexedDB.open('forja');
  op.onerror = () => fail(op.error);
  op.onsuccess = () => {
    const db = op.result;
    const q = db.transaction(t).objectStore(t).getAll();
    q.onsuccess = () => { db.close(); ok(q.result); };
    q.onerror = () => fail(q.error);
  };
}), table);
async function open() {
  const env={...process.env};
  delete env.ELECTRON_RUN_AS_NODE;
  const app=await _electron.launch({executablePath:exe, args:['--user-data-dir='+profile,
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
    env, timeout:35000});
  try {
    await app.evaluate(({app}, data)=>{
      if (app.getPath('userData').toLowerCase() !== data.profile.toLowerCase()) throw new Error('isolation');
      const fs = process.getBuiltinModule('node:fs');
      // No IPC or production switch can set an alternate update URL/key.
      globalThis.fetch = async url => {
        if (url === data.list) return Response.json(data.envelope);
        if (url === data.download) return new Response(fs.createReadStream(data.file));
        throw Error('Unexpected network request');
      };
    },{envelope, file, profile, list:releases+'/latest/download/'+manifest, download:releases+'/download/v'+version+'/'+installer});
    const p=await app.firstWindow();
    await app.evaluate(({BrowserWindow})=>{
      const w=BrowserWindow.getAllWindows()[0];
      w.webContents.setBackgroundThrottling(false);
      w.hide();
    });
    p.setDefaultTimeout(30000);
    await p.waitForFunction(()=>!!window.forjaUpdates);
    return [app,p];
  } catch(e) { await app.close(); throw e; }
}
const click = async (p, selector) => {
  const el = p.locator(selector).first();
  await el.waitFor();
  await el.evaluate(b=>b.click());
};
async function closed(app) {
  const done = app.waitForEvent('close',{timeout:20000});
  await app.evaluate(({BrowserWindow}) => { BrowserWindow.getAllWindows()[0].close(); }).catch(()=>{});
  await done;
  await sleep(600);
}
const state = p => p.evaluate(()=>window.forjaUpdates.state());
const ready = async p => {
  try { await p.waitForFunction(async()=> (await window.forjaUpdates.state()).phase === 'ready', null, {timeout:45000}); }
  catch(e){ console.log(await state(p)); throw e; }
};
let [app,p] = await open();
let data;
try {
  await click(p,'.intro-header .quiet');
  await click(p,'.journal-start');
  await click(p,'.sp-plan-card');
  await click(p,'.starter-dialog .btn-row button:last-child');
  await p.locator('.starter-dialog .sp-feedback[role=status]').waitFor();
  data = await Promise.all(['routines','weekPlan','workouts'].map(table => readRows(p,table)));
  assert.ok(data[0].length && data[1].length);
  await p.goto('http://127.0.0.1:35577/');
  await p.locator('.guide-trigger').waitFor();
  await ready(p);
  console.log('Scheduled background download verified');
  await click(p,'.desktop-notice .update-link');
  assert.equal(await p.locator('.update-notes').textContent(), meta.notes);
  await p.getByRole('button',{name:'Mais tarde',exact:true}).evaluate(b=>b.click());
  await p.waitForFunction(async ()=>(await window.forjaUpdates.state()).later,null,{timeout:5000});
  await p.locator('.desktop-notice').waitFor({state:'detached'});
  await click(p,'.app-navigation a[href="/perfil"]');
  await p.locator('#profile-updates').waitFor();
  assert.equal(await p.locator('#profile-updates input:checked').count(), 3);
  assert.ok(await p.locator('#profile-updates input').first().evaluate(el=>el.offsetWidth>=38));
  if (process.env.FORJA_QA_ARTIFACTS) {
    await p.locator('#profile-updates').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
    await sleep(700);
    await app.evaluate(async ({BrowserWindow},path)=>{
      const win=BrowserWindow.getAllWindows()[0];
      const image=await win.webContents.capturePage();
      if (!image.isEmpty()) process.getBuiltinModule('node:fs').writeFileSync(path,image.toPNG());
    },join(process.env.FORJA_QA_ARTIFACTS,'panel.png'));
  }
  await closed(app);
  assert.equal((await readFile(marker,'utf8')).trim(),seed);
  [app,p] = await open();
  await p.locator('.guide-trigger').waitFor();
  await ready(p);
  await p.evaluate(id=>{
    localStorage.setItem('forja.profile.'+id,JSON.stringify({id,name:'Academia',venue:'gym'}));
    localStorage.setItem('forja-session-'+id,JSON.stringify({state:{active:{id:'active'}}}));
  },id);
  assert.equal(await p.evaluate(()=>window.forjaUpdates.install()), false);
  assert.equal((await state(p)).error, 'blocked');
  await closed(app);
  assert.equal((await readFile(marker,'utf8')).trim(), seed);
  console.log('Later and other-profile workout both prevented installation');
  [app,p] = await open();
  await p.locator('.guide-trigger').waitFor();
  await ready(p);
  await p.evaluate(id=>localStorage.removeItem('forja-session-'+id),id);
  assert.equal((await state(p)).prefs.onClose,true);
  await closed(app);
  const deadline = Date.now()+90000;
  while (Date.now()<deadline && (await readFile(marker,'utf8').catch(()=>'' )).trim()!==version) await sleep(300);
  assert.equal((await readFile(marker,'utf8')).trim(),version);
  await sleep(1600);
  assert.equal(await readFile(feedPath,'utf8'),feed);
  console.log('Verified native Windows installer on close →', version);
  [app,p] = await open();
  await p.locator('.guide-trigger').waitFor();
  assert.equal((await state(p)).version, version);
  assert.equal((await state(p)).offer, null);
  const after = await Promise.all(['routines','weekPlan','workouts'].map(table=>readRows(p,table)));
  assert.deepEqual(JSON.parse(JSON.stringify(after)),JSON.parse(JSON.stringify(data)));
  assert.equal(await p.evaluate(id=>!!localStorage.getItem('forja.profile.'+id),id),true);
  await closed(app);
  assert.deepEqual((await readdir(folder)).filter(n=>n.startsWith('Forja.')),[]);
  console.log('Preserved routines, schedule, workout table and profiles. No stale stages or backups.');
  const helper = join(folder,'ForjaUpdate.exe');
  await copyFile(join(root,'ForjaUpdate.exe'),helper);
  await copyFile(file,join(folder,installer));
  // A valid package carrying an unexpected version must not replace this installation.
  for (const hash of ['0'.repeat(64), meta.sha256]) {
    const test = spawnSync(helper,['2147483646',root,'999.0.0',hash,'close'],options);
    assert.equal(test.status,1);
    assert.equal((await readFile(marker,'utf8')).trim(),version);
    assert.equal(await readFile(feedPath,'utf8'),feed);
    assert.deepEqual((await readdir(folder)).filter(n=>n.startsWith('Forja.')),[]);
  }
  console.log('Rejected invalid digest and unexpected installer version. Existing installation intact.');
  await rm(folder,{recursive:true,force:true,maxRetries:5,retryDelay:350});
} catch(error) {
  console.error('QA artifacts:',folder);
  console.error('Last page',p.url(),await state(p).catch(()=>{}),(await p.locator('body').innerText({timeout:1000}).catch(()=>'' )).slice(0,250));
  await app.close().catch(()=>{});
  throw error;
}
