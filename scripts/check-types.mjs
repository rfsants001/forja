import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {createForjaServer} from '../apps/server/src/index.mjs';
const directory=await mkdtemp(join(tmpdir(),'forja-type-'));
const origin='http://127.0.0.1:18998';
const artifacts=process.env.FORJA_QA_ARTIFACTS||directory;
const calls=[];
const server=createForjaServer({directory,origin,desktopToken:'test-only',coachProvider:{id:'ollama',
  async listModels(){return {models:['fixture'],available:true}},
  async generate(_,system,input){
    if(input.choices)return {index:input.choices.indexOf('Barras para montar halteres')};
    calls.push({role:input.week.role,goal:input.goal,performance:input.performance});
    return {name:'Plano QA',exercises:input.exercises.slice(0,5).map(e=>({exerciseId:e.id,sets:5,reps:55,restSec:30}))};
  }
}});
const inventory = [
  { id: 'dumbbells', name: 'barras curtas pra montar halteres', quantity: 2 },
  { id: 'ez', name: 'Barra W', quantity: 1 },
  { id: 'pullup', name: 'Barra fixa', quantity: 1 },
  { id: 'plates-3', name: 'Anilhas', quantity: 4, unitWeightKg: 3 },
  { id: 'plates-4', name: 'Anilhas', quantity: 4, unitWeightKg: 4 },
  { id: 'plates-5', name: 'Anilhas', quantity: 4, unitWeightKg: 5 },
  { id: 'plates-10', name: 'Anilhas', quantity: 2, unitWeightKg: 10 },
  { id: 'handles', name: 'suporte para flexão', quantity: 2 },
];
async function open(page, path = '/perfil') {
  await page.goto(origin + path);
  const skip = page.getByRole('button', { name: 'Pular introdução', exact: true });
  await Promise.race([skip.waitFor(), page.locator('.app-navigation').waitFor()]);
  if (await skip.isVisible()) {
    await page.getByRole('checkbox', { name: 'Não mostrar a introdução novamente', exact: true }).check();
    await skip.click();
  }
  await page.locator('.app-navigation').waitFor();
}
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
async function waitRows(page, table, count) {
  await until(async () => (await rows(page, table)).length === count, `${table} did not reach ${count} records`);
}

let browser,page;
try{
  server.listen(18998,'127.0.0.1');await once(server,'listening');
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH||undefined});
  page=await (await browser.newContext({extraHTTPHeaders:{'X-Forja-Desktop':'test-only'},viewport:{width:390,height:844}})).newPage();
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-16T15:00:00.000Z'));
  await open(page);
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.accent),'rust');
  await page.evaluate(items=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('forja');
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('settings','readwrite'),store=tx.objectStore('settings'),q=store.get('app');
      q.onsuccess=()=>store.put({...q.result,equipmentInventory:items});
      tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
    }
  }),inventory.map(item=>item.id==='dumbbells'?{...item,unitWeightKg:2}:item));
  await page.goto(origin+'/perfil/assistente');
  await page.locator('.wizard-advanced>summary').click();
  const choices=page.locator('.training-divisions button');
  const goal=page.locator('select[aria-labelledby=coach-goal-label]');
  const proposal=page.locator('.coach-proposal');
  const generate=page.locator('#montar-treino form .self-host-actions button').last();
  await choices.first().waitFor();
  assert.equal(await goal.inputValue(),'strength');
  assert.equal(await choices.count(),6);
  for(const width of [320,390,1366]){
    await page.setViewportSize({width,height:850});
    await page.locator('.training-choice').evaluate(e=>window.scrollTo({top:e.getBoundingClientRect().top+scrollY-40,behavior:'instant'}));
    await page.waitForTimeout(300);
    await page.screenshot({path:join(artifacts,'types-'+width+'.png')});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await page.locator('[aria-labelledby=coach-duration-label]').fill('60');
  await page.locator('[aria-labelledby=coach-level-label]').selectOption('advanced');
  const roles=['full','upper','lower','push','pull','legs'];
  const create=async()=>{
    await generate.click();
    await proposal.locator('h3').first().waitFor();
    assert.equal(calls.at(-1).goal,await goal.inputValue());
  };
  const duration=page.locator('[aria-labelledby=coach-duration-label]');
  await duration.fill('15');
  await generate.click();
  await page.getByRole('button',{name:'Aumentar para 30 min',exact:true}).click();
  assert.equal(await duration.inputValue(),'30');
  assert.equal(await proposal.count(),0);
  await goal.selectOption('muscle');
  await duration.fill('20');
  await create();
  assert.equal(await page.locator('[aria-labelledby=coach-level-label]').inputValue(),'advanced');
  await duration.fill('60');
  for(const g of ['muscle','general','weight-loss','hybrid','endurance','strength']){
    await goal.selectOption(g);
    for(let i=0;i<roles.length;i++){
      await choices.nth(i).click();
      await create();
      assert.equal(calls.at(-1).role,roles[i]);
      assert.equal(calls.at(-1).performance,undefined);
    }
  }
  const save=proposal.locator('.self-host-actions button').last();
  await save.click();
  const edit=proposal.locator('a[href*="/treinos/rotina/"]');
  await edit.waitFor();
  const routine=(await rows(page,'routines')).find(r=>r.name==='Plano QA');
  assert.equal(routine.trainingRole,'legs');
  assert.equal(routine.trainingGoal,'strength');
  await edit.click();
  await until(async()=>await page.locator('#routine-role').inputValue()==='legs','missing role in editor');
  assert.equal(await page.locator('#routine-goal').inputValue(),'strength');
  await page.goto(origin+'/treino?routineId='+encodeURIComponent(routine.id));
  await page.locator('.tg-set-row').first().waitFor();
  assert.match(await page.locator('.training-badge').first().innerText(),/Força · Pernas/);
  await page.locator('.tg-set-row .tg-done-btn').first().click();
  const skip=page.getByRole('button',{name:/Pular descanso/}).first();
  if(await skip.isVisible())await skip.click();
  await page.getByRole('button',{name:'Finalizar treino agora'}).click();
  await page.getByText('Encerrar parcial').click();
  await waitRows(page,'workouts',1);
  const [record]=await rows(page,'workouts');
  assert.equal(record.trainingRole,'legs');
  assert.equal(record.trainingGoal,'strength');
  await page.goto(origin+'/perfil/assistente');
  await page.locator('.wizard-advanced>summary').click();
  await choices.last().click();
  const memory=page.locator('.training-memory');
  await memory.locator('summary').click();
  await memory.locator('.training-stats').filter({hasText:/1 sess/}).waitFor();
  await create();
  assert.equal(calls.at(-1).performance,undefined);
  await memory.locator('input').last().click();
  await until(async()=>(await rows(page,'settings'))[0].shareTrainingSummary,'missing permission');
  await create();
  assert.equal(calls.at(-1).performance.sessions,1);
  assert.equal(calls.at(-1).performance.role,'legs');
  // Exercise the on-device adjustment independently from provider access.
  await memory.locator('input').last().click();
  await until(async()=>!(await rows(page,'settings'))[0].shareTrainingSummary,'summary sharing not disabled');
  for(const rir of [3,0]){
    await page.evaluate(({record,rir})=>new Promise((resolve,reject)=>{
      const request=indexedDB.open('forja');
      request.onsuccess=()=>{
        const db=request.result,tx=db.transaction('workouts','readwrite'),store=tx.objectStore('workouts');
        const entries=record.entries.map(e=>({...e,sets:Array.from({length:e.target.sets},()=>({done:true,reps:8,effort:{rir}}))}));
        store.put({...record,entries});
        store.put({...record,id:'previous',entries,dateISO:'2026-12-14',createdAt:record.createdAt-172800000});
        tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
      };
    }),{record,rir});
    await page.reload();
    await page.locator('.wizard-advanced>summary').click();
    await choices.last().click();
    await page.locator('[aria-labelledby=coach-level-label]').selectOption('advanced');
    await page.locator('[aria-labelledby=coach-duration-label]').fill('60');
    await create();
    assert.equal(calls.at(-1).performance,undefined);
    assert.match(await proposal.innerText(),rir?/Uma repetição a mais/:/Uma série a menos/);
  }
  await memory.locator('summary').click();
  await memory.getByRole('button',{name:/Reiniciar/}).click();
  await memory.locator('.training-stats').filter({hasText:/0 sess/}).waitFor();
  assert.equal((await rows(page,'workouts')).length,2);
  await choices.first().click();
  for(let i=0;i<6;i++)await page.locator('.coach-day-toggle').nth(i).click();
  assert.equal(await page.locator('[id^=coach-source-role]').count(),0);
  await generate.click();
  await proposal.locator('.self-host-actions button:enabled').last().waitFor();
  assert.equal(calls.at(-1).role,'full');
  await page.locator('.coach-plan-mode label').nth(1).click();
  await page.locator('[aria-labelledby=coach-split-label]').selectOption('ppl-upper-lower');
  await generate.click();
  await proposal.locator('.self-host-actions button:enabled').last().waitFor();
  assert.deepEqual(calls.slice(-5).map(c=>c.role),['push','pull','legs','upper','lower']);
  assert.deepEqual(errors,[]);
  console.log(calls.length,'requests OK, 36 type/role pairs, short session and explicit refusal, save, editor, guided, history, opt-in, local progression and consolidation, reset, 6x full body and 5-day split');
}catch(e){
  await page?.screenshot({path:join(artifacts,'types-failure.png')}).catch(()=>null);
  console.error('Calls',calls,await page?.locator('body').innerText().then(t=>t.slice(-510)).catch(()=>null));
  throw e;
}finally{
  await browser?.close();server.closeAllConnections();server.close();
  await rm(directory,{recursive:true,force:true});
}
