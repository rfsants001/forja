import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {createForjaServer} from '../apps/server/src/index.mjs';
const directory=await mkdtemp(join(tmpdir(),'forja-onboarding-'));
const origin='http://127.0.0.1:18996';
const artifacts=process.env.FORJA_QA_ARTIFACTS||directory;
const server=createForjaServer({directory,origin,desktopToken:'test-only'});
async function rows(page, table) {
  return page.evaluate(table => new Promise((resolve, reject) => {
    const q = indexedDB.open('forja'); q.onerror = () => reject(q.error);
    q.onsuccess = () => { const db = q.result; const request = db.transaction(table).objectStore(table).getAll();
      request.onsuccess = () => { db.close(); resolve(request.result); }; request.onerror = () => { db.close(); reject(request.error); }; };
  }), table);
}
async function until(read, message) {
  const deadline = Date.now() + 15_000;
  while (!await read()) {
    if (Date.now() > deadline) throw new Error(message);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

let browser, page;
const errors = [];
const button = name => page.getByRole('button', { name, exact: true });
const shot = name => page.screenshot({ animations: 'disabled', path: join(artifacts, name + '.png') });
async function newUser(width, height, motion = 'reduce') {
  const tab = await browser.newPage({ extraHTTPHeaders: { 'X-Forja-Desktop': 'test-only' },
    viewport: { width, height }, reducedMotion: motion });
  tab.setDefaultTimeout(9000);
  tab.on('pageerror', e => errors.push(e.message));
  await tab.goto(origin);
  await tab.locator('#intro-title').waitFor();
  await tab.evaluate(() => document.fonts.ready);
  return tab;
}

async function step(index, width) {
  const targets = ['.profile-switch', '.workout-tools', '#agenda .week-row, #agenda .card:first-child:not(:has(.week-row))',
    '.journal-start', '.journal-stats .journal-panel-link'];
  const name = 'tour-' + width + '-' + index;
  await page.locator('.tour-card header').getByText(index + ' / 5', {exact:false}).waitFor();
  await page.locator(targets[index - 1]).first().waitFor();
  await page.waitForFunction(selector => {
    const ring = document.querySelector('.tour-ring').getBoundingClientRect();
    const card = document.querySelector('.tour-card').getBoundingClientRect();
    const rect = document.querySelector(selector)?.getBoundingClientRect();
    return rect && ring.width && Math.abs(ring.y - rect.y + 4) < 2 && Math.abs(ring.x - rect.x + 4) < 2 &&
      (ring.bottom < card.top || ring.top > card.bottom) && card.left >= 0 && card.right <= innerWidth &&
      card.top >= 0 && card.bottom <= innerHeight && ring.top >= 0 && ring.bottom <= innerHeight;
  }, targets[index - 1], {timeout:4500});
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('dialog.product-tour')), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shot(name);
}
async function tour(width) {
  await page.locator('.intro-copy button').click();
  for (let index = 1; index <= 5; index++) {
    await step(index, width);
    if (index === 2) {
      await button('Voltar').click();
      await step(1, width);
      await page.keyboard.press('ArrowRight');
      await step(2, width);
    }
    await page.locator('.tour-card .primary').click();
  }
  await page.locator('.guide-trigger').waitFor();
  assert.equal(new URL(page.url()).pathname, '/');
  assert.equal(await page.locator('dialog[open]').count(), 0);
}
async function addExercise(query) {
  await page.locator('.routine-editor-exercises > button').click();
  await page.locator('.ex-picker-dialog input[type=search]').fill(query);
  await page.locator('.ex-picker-list .selectable').first().click();
}
async function save() {
  await page.locator('[form="routine-form"]').click();
}
try {
  server.listen(18996,'127.0.0.1');
  await once(server,'listening');
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined});
  for (const [width, height] of [[1366,820],[390,844],[320,640],[768,900]]) {
    page = await newUser(width, height, width === 1366 ? 'no-preference' : 'reduce');
    await shot('intro-' + width);
    await page.locator('.intro-hide input').check();
    await tour(width);
    for (const table of ['routines','workouts','agendaVersions'])
      assert.equal((await rows(page,table)).length, 0);
    await page.reload();
    await page.locator('.guide-trigger').click();
    await page.locator('.intro-copy button').click();
    await button('Fechar tour').waitFor();
    await page.keyboard.press('Tab');
    assert(await page.evaluate(() => document.activeElement.closest('.tour-card') !== null));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement.matches('.guide-trigger'));
    console.log('Tour + Esc + replay OK',width);
    await page.close();
  }

  page = await newUser(390,844);
  assert.equal(await page.isChecked('.intro-hide input'), false);
  await page.goto(origin + '/treinos');
  await button('Pular introdução').click();
  await page.locator('.workout-tools').waitFor();
  assert.equal(new URL(page.url()).pathname, '/treinos');
  await page.reload();
  await page.locator('.intro-choices button').nth(1).click();
  await page.waitForURL('**/perfil/assistente#montar-treino');
  await page.locator('#montar-treino').waitFor();
  await page.goto(origin+'/conectar');
  await page.locator('.app-navigation').waitFor();
  assert.equal(await page.locator('.startup-intro').count(),0);
  await page.evaluate(() => new Promise(resolve => {
    const q = indexedDB.open('forja');
    q.onsuccess = () => {
      const db = q.result;
      const tx = db.transaction('settings','readwrite');
      const store = tx.objectStore('settings'), row = store.get('app');
      row.onsuccess = () => store.put({...row.result, lang:'en', theme:'light', hideIntro:false});
      tx.oncomplete = () => { db.close(); resolve(); };
    };
  }));
  await page.goto(origin);
  await button('Skip introduction').waitFor();
  await page.locator('.intro-copy button').click();
  await step(1,'light');
  await button('Next').click();
  await step(2,'light');
  await page.keyboard.press('Escape');
  await page.locator('.guide-trigger').waitFor();
  await page.close();

  page = await newUser(390,844);
  await page.locator('.intro-hide input').check();
  await page.locator('.intro-choices button').last().click();
  await page.waitForSelector('#routine-category option[value=gym]', { state:'attached' });
  assert.equal(await page.inputValue('#routine-category'),'gym');
  await save();
  await page.getByRole('alert').first().waitFor();
  assert.equal((await rows(page,'routines')).length,0);
  await page.fill('#routine-name','Treino A');
  await page.selectOption('#routine-goal','strength');
  await page.selectOption('#routine-role','push');
  await addExercise('Supino');
  await page.locator('[id^=rex-sets-]').first().fill('21');
  await save();
  assert.equal((await rows(page,'routines')).length,0);
  await page.locator('[id^=rex-sets-]').first().fill('4');
  await page.locator('[id^=rex-weight-]').first().fill('12.5');
  await page.locator('[id^=rex-rest-]').first().fill('120');
  await page.locator('.coach-day-toggle').first().click();
  await save();
  await page.locator('.routine-copy').waitFor();
  const [original] = await rows(page,'routines');
  assert.equal(original.name,'Treino A');
  assert.equal(original.exercises[0].targetWeightKg,12.5);
  assert.equal((await rows(page,'weekPlan')).find(row=>row.weekday===1).routineId,original.id);
  await page.locator('.routine-copy').click();
  await page.locator('#routine-name').waitFor();
  assert.equal(await page.inputValue('#routine-name'),'Cópia de Treino A');
  assert.equal(await page.inputValue('#routine-role'),'push');
  assert.equal(await page.inputValue('[id^=rex-weight-]'),'12.5');
  assert(await page.locator('.coach-day-toggle').first().isDisabled());
  await page.fill('#routine-name','Treino B');
  await page.locator('.coach-day-toggle').nth(2).click();
  await shot('copy-mobile');
  await save();
  await page.locator('.routine-copy').nth(1).waitFor();
  for (const width of [320, 430, 1024, 1366, 390]) {
    await page.setViewportSize({width,height:844});
    await page.locator('.routine-list-row').first().scrollIntoViewIfNeeded();
    const fits = await page.locator('.routine-list-row').first().evaluate(row => {
      const label = row.querySelector('.routine-item').getBoundingClientRect();
      return label.width >= Math.min(200, row.clientWidth) && row.scrollWidth <= row.clientWidth + 1;
    });
    assert(fits, 'Routine names and actions at '+width);
    if (width === 390) await shot('routines-mobile');
  }
  const saved = await rows(page,'routines');
  assert.equal(saved.length,2);
  assert.deepEqual(saved.find(r=>r.id===original.id),original);
  const copy = saved.find(r=>r.name==='Treino B');
  assert.deepEqual(copy.exercises,original.exercises);
  assert.equal((await rows(page,'weekPlan')).find(row=>row.weekday===3).routineId,copy.id);
  assert.equal((await rows(page,'agendaVersions')).length,2);
  await page.goto(origin);
  await page.locator('.guide-trigger').click();
  await tour('scheduled');
  assert.deepEqual(await rows(page,'routines'),saved);
  await page.goto(origin+'/treinos');
  await page.locator('.workout-tools a[href*="modo=port"]').click();
  await page.locator('.portable-import').waitFor();
  for (const width of [320,390,768,1366]) {
    await page.setViewportSize({ width, height:820 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true, 'Import overflow at '+width);
  }
  await page.locator('.shared-plan-link').click();
  await page.locator('#profile-plan').waitFor();
  // Simulate a day filled by another writer between the last render and commit.
  await page.goto(origin+'/treinos/rotina/nova?copiar='+encodeURIComponent(copy.id));
  await page.locator('#routine-name').waitFor();
  await page.locator('.coach-day-toggle').last().click();
  await page.evaluate(id => new Promise(resolve => {
    const q = indexedDB.open('forja');
    q.onsuccess = () => {
      const db = q.result, tx = db.transaction('weekPlan','readwrite');
      tx.objectStore('weekPlan').put({weekday:0,routineId:id});
      tx.oncomplete = () => { db.close(); resolve(); };
    };
  }), original.id);
  await save();
  await page.getByText(/Um dos dias foi ocupado/).first().waitFor();
  assert.equal((await rows(page,'weekPlan')).find(d => d.weekday===0).routineId,original.id);
  assert.equal((await rows(page,'agendaVersions')).length,2);
  assert.equal((await rows(page,'routines')).length,2);
  await page.goto(origin+'/treinos/rotina/nova?copiar=missing');
  await page.getByRole('alert').first().waitFor();
  assert.equal(await page.locator('#routine-form').count(),0);
  assert.equal((await rows(page,'routines')).length,2);
  await page.close();
  console.log('Shortcuts, manual validation, scheduling, duplication and missing source OK');

  page = await newUser(1366,820);
  await page.locator('.intro-hide input').check();
  await page.locator('.intro-choices button').first().click();
  const plans = page.locator('.sp-plan-card');
  await plans.first().waitFor();
  const count = await plans.count();
  assert(count > 0);
  for (let i=0;i<count;i++) {
    if(i) await page.goto(origin+'/treinos?planos=1');
    await plans.nth(i).click();
    await page.locator('.starter-dialog .btn-row button').last().click();
    await page.locator('.starter-dialog .sp-feedback[role=status]').waitFor();
    assert.equal(await page.locator('.sp-feedback.warn').count(),0);
    assert((await rows(page,'routines')).every(r=>r.exercises.length>0));
  }
  console.log(count,'starter templates applied OK');
  assert.deepEqual(errors,[]);
} catch(error) {
  console.error(page?.url(), errors);
  if (page && !page.isClosed()) await shot('failure').catch(()=>{});
  throw error;
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  await rm(directory,{recursive:true,force:true});
}
