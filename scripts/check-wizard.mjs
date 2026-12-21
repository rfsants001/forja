import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {createForjaServer} from '../apps/server/src/index.mjs';
const directory=await mkdtemp(join(tmpdir(),'forja-wizard-'));
const origin='http://127.0.0.1:18999';
const artifacts=process.env.FORJA_QA_ARTIFACTS||directory;
const calls=[];
const server=createForjaServer({directory,origin,desktopToken:'test-only',coachProvider:{id:'ollama',
  async listModels(){return {models:['fixture'],available:true}},
  async generate(_,system,input){
    if(input.choices){
      calls.push('advice');
      assert.equal(input.venue,'gym');
      assert.deepEqual(input.days,[1,2,3,4,5,6]);
      return {split:'full-body',cycle:6,reason:'Os blocos A, B e C alternam as variações de cada movimento.'};
    }
    assert.equal(input.inventory,undefined);
    assert.equal(input.venue,'gym');
    assert(input.exercises.every(e=>!e.id.startsWith('home-')));
    if(input.schedule){
      calls.push('rotation');
      return {blocks:['A','B','C'].map(block=>({block,exercises:[{exerciseId:'supino-reto-barra',reps:6}]}))};
    }
    calls.push({role:input.week.role,goal:input.goal,performance:input.performance});
    return {name:'Plano QA',exercises:[{exerciseId:'supino-reto-barra',sets:3,reps:6,restSec:180}]};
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
  server.listen(18999,'127.0.0.1');await once(server,'listening');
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
      q.onsuccess=()=>store.put({...q.result,equipmentInventory:items,shareInventory:true});
      tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
    }
  }),inventory.map(item=>item.id==='dumbbells'?{...item,unitWeightKg:2}:item));
  await page.goto(origin+'/perfil/assistente');
  const modal=page.locator('.forge-wizard[open]');
  const next=async()=>modal.locator('.wizard-next').click();
  const capture=async(stage,all=false)=>{
    await modal.waitFor();
    for(const width of (all?[320,390,1366]:[1366])){
      await page.setViewportSize({width,height:width===320?640:850});
      await page.waitForTimeout(300);
      const overflow=await modal.evaluate(el=>[el,el.querySelector('.wizard-scroll')].map(d=>d.scrollWidth-d.clientWidth));
      await page.screenshot({path:join(artifacts,'wizard-'+stage+'-'+width+'.png')});
      assert(overflow.every(px=>px<=1),stage+' '+width+'px '+JSON.stringify(overflow));
    }
  };
  await page.locator('.wizard-launch button').last().click();
  await modal.locator('[data-topic=venue]').waitFor();
  await modal.locator('.forge-venues button').last().click();
  await modal.locator('[aria-labelledby=coach-level-label]').selectOption('advanced');
  await modal.getByRole('checkbox',{name:/Piloto/}).check();
  await capture('local',true);
  await next();
  await modal.locator('.wizard-objectives button[value=muscle]').click();
  await capture('objective',true);
  await next();
  for(let i=0;i<6;i++)await modal.locator('.coach-day-toggle').nth(i).click();
  await modal.locator('[data-topic=days]').waitFor();
  await capture('dates',true);
  await page.keyboard.press('Escape');
  await modal.waitFor({state:'detached'});
  await page.reload();
  await page.getByRole('button',{name:'Retomar rascunho'}).click();
  assert.equal(await modal.locator('.coach-day-toggle[aria-pressed=true]').count(),6);
  assert.equal(await modal.locator('[data-topic=days]').count(),0);
  await until(async()=>await modal.locator('.wizard-next').innerText().then(t=>/sugestão/i.test(t)),'AI offline after restore');
  await next();
  await modal.locator('.training-divisions').waitFor();
  assert.equal(await modal.locator('.coach-day-card').count(),0);
  await capture('split',true);
  await next();
  await modal.locator('[data-topic=priorities]').waitFor();
  await modal.locator('.plan-policy summary').last().click();
  const inventoryBox=modal.getByRole('checkbox',{name:/nomes, pesos/});
  assert(await inventoryBox.isDisabled());
  assert(!await inventoryBox.isChecked());
  await capture('extras',true);
  await next();
  assert.equal(await modal.locator('#coach-cycle').inputValue(),'6');
  await capture('cycle',true);
  await next();
  await capture('confirm',true);
  assert.deepEqual(calls,['advice']);
  await next();
  const save=page.locator('.coach-proposal .self-host-actions button:enabled').last();
  await save.waitFor();
  await page.locator('.coach-proposal [data-topic=review]').waitFor();
  assert.deepEqual(calls,['advice','rotation']);
  await save.click();
  await until(async()=>(await rows(page,'weekPlan')).filter(d=>d.routineId).length===6,'plan was not saved');
  const saved=(await rows(page,'routines')).filter(r=>r.trainingGoal==='muscle').sort((a,b)=>a.trainingPhase-b.trainingPhase);
  assert.equal(saved.length,3);
  assert(saved.every(r=>r.trainingVenue==='gym'&&r.exercises.every(e=>!e.homeLoad)));
  assert(saved[0].exercises.some(e=>['ds-0577','ds-0576'].includes(e.exerciseId)));
  assert(saved[1].exercises.some(e=>e.exerciseId==='supino-reto-barra'));
  assert(saved[2].exercises.some(e=>e.exerciseId==='supino-halter'));
  await until(async()=>!await page.evaluate(()=>localStorage.getItem('forja.planner.v1.main')),'draft still present');
  await page.reload();
  await page.locator('.wizard-launch button').last().click();
  assert.equal(await modal.locator('.forge-venues button').first().getAttribute('aria-pressed'),'true');
  await modal.locator('.forge-venues button').last().click();
  await next();await next();await next();
  await modal.locator('.training-divisions button').nth(3).click();
  await next();await next();await next();await next();
  const swap=page.getByRole('combobox',{name:/Trocar variação de Supino na máquina/}).first();
  await swap.waitFor();
  const bar=swap.locator('option[value="supino-reto-barra"]');
  await bar.waitFor({state:'attached'});
  await swap.selectOption('supino-reto-barra');
  await page.locator('.coach-proposal li strong').filter({hasText:/Supino Reto com Barra/i}).first().waitFor();
  // Exercise the actual download and import UI, including conflicts and malformed cycles.
  await page.goto(origin+'/perfil#profile-plan');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Exportar plano',exact:true}).click();
  const file=await download;
  const plan=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.equal(plan.cycle.cycleWeeks,6);
  assert.deepEqual(new Set(plan.cycle.cycleRoutineIds),new Set(saved.map(r=>r.id)));
  assert(!plan.settings && !plan.equipmentInventory);
  assert(plan.routines.every(r=>r.categoryId==='gym'));
  const client=await browser.newContext({extraHTTPHeaders:{'X-Forja-Desktop':'test-only'}});
  const target=await client.newPage();
  await open(target,'/perfil#profile-plan');
  const section=target.locator('section[aria-labelledby=profile-plan]');
  const load=async data=>section.locator('input[type=file]').setInputFiles({
    name:'plan.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
  });
  const settings=async()=>(await rows(target,'settings')).find(item=>item.id==='app');
  await load({...plan,cycle:{...plan.cycle,cycleRoutineIds:['unknown']}});
  await section.locator('p[style*="--danger"]').waitFor();
  assert.equal((await rows(target,'routines')).length,0);
  await load(plan);
  await until(async()=> (await settings()).cycleWeeks===6,'cycle import failed');
  assert.equal((await settings()).cycleStart,plan.cycle.cycleStart);
  assert.deepEqual((await settings()).cycleRoutineIds,plan.cycle.cycleRoutineIds);
  const conflict=structuredClone(plan);
  conflict.cycle.cycleWeeks=4;
  conflict.routines[0].name+=' (copy)';
  await load(conflict);
  await waitRows(target,'routines',4);
  assert.equal((await settings()).cycleWeeks,6);
  await section.locator('.starter-replace input').check();
  await load(conflict);
  await until(async()=> (await settings()).cycleWeeks===4,'replacement failed');
  const linked=(await settings()).cycleRoutineIds;
  assert(!linked.includes(plan.routines[0].id));
  assert.deepEqual(new Set((await rows(target,'weekPlan')).map(d=>d.routineId).filter(Boolean)),new Set(linked));
  assert.equal((await rows(target,'routines')).length,4);
  await client.close();
  console.log('Verified cycle export, invalid ID rejection, protected days and replacement with remapped IDs');
  assert.deepEqual(errors,[]);
  console.log('Seven steps, six days, AI split, gym inventory isolation, save, rotation and draft recovery OK');
}catch(e){
  await page?.screenshot({path:join(artifacts,'wizard-failure.png')}).catch(()=>null);
  console.error('Calls',calls,await page?.locator('body').innerText().then(t=>t.slice(-510)).catch(()=>null));
  throw e;
}finally{
  await browser?.close();server.closeAllConnections();server.close();
  await rm(directory,{recursive:true,force:true});
}
