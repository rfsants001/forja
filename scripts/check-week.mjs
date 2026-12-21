import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {createForjaServer} from '../apps/server/src/index.mjs';
const directory=await mkdtemp(join(tmpdir(),'forja-week-'));
const origin='http://127.0.0.1:18991';
const preset=process.env.FORJA_PRESET==='1';
const abs=process.env.FORJA_ABS==='1';
const artifacts=process.env.FORJA_QA_ARTIFACTS;
let calls=0;
const server=createForjaServer({directory,origin,desktopToken:'test-only',coachProvider:{id:'ollama',
  async listModels(){return {models:['fixture'],available:true}},
  async generate(_,system,input){
    if(input.choices)return {index:input.choices.indexOf('Barras para montar halteres')};
    if(process.env.FORJA_TEST_EXTRAS==='1'){
      const mode=process.env.FORJA_FREQUENCY||'daily';
      const muscles=['biceps','triceps','forearms','abs','calves'];
      assert.equal(input.emphasis.frequency,mode);
      assert.deepEqual(input.emphasis.requested,muscles);
    }
    if(preset){
      assert.equal(input.minutes,60);
      assert.equal(input.goal,'muscle');
      assert.equal(input.emphasis.frequency,'daily');
      assert.deepEqual(input.emphasis.requested,['biceps','triceps','forearms',...(abs?['abs']:[])]);
    }
    calls++;
    assert.equal(input.week.days,6);
    assert.equal(input.venue,'home');
    assert.equal(input.cycleWeeks,6);
    assert.deepEqual(input.schedule.map(day=>day.block),['A','B','C','A','B','C']);
    return {blocks:['A','B','C'].map((block,i)=>({block,exercises:[
      {exerciseId:['home-goblet-squat','home-sumo-squat','home-goblet-squat'][i],reps:6+i*3},
      {exerciseId:['home-ez-curl','home-hammer-curl','home-dumbbell-curl'][i],reps:10},
      {exerciseId:'invalid-id',reps:50},
    ]}))};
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
  server.listen(18991,'127.0.0.1');await once(server,'listening');
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH||undefined});
  page=await (await browser.newContext({extraHTTPHeaders:{'X-Forja-Desktop':'test-only'},viewport:{width:390,height:844}})).newPage();
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // The fixture schedules Monday through Saturday. Freeze only the browser clock.
  await page.clock.setFixedTime(new Date('2026-12-16T15:00:00Z'));
  await open(page);
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.accent),'rust');
  const motion=page.getByRole('checkbox',{name:'Reduzir movimento neste dispositivo'});
  await motion.check();
  await page.goto(origin+'/');
  const panel=page.locator('.journal-session');
  await panel.waitFor();
  assert.equal(await panel.evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.goto(origin+'/perfil');
  await motion.uncheck();
  await page.goto(origin+'/');
  await panel.waitFor();
  assert.match(await panel.evaluate(el=>getComputedStyle(el).animationName),/forge-enter/);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await panel.evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  console.log('Rust theme, animated panels, local and system reduced motion: OK');
  await page.goto(origin+'/perfil/equipamentos');
  const field=page.locator('#inventory-name');
  await field.fill('barras curtas pra montar halteres');
  await page.locator('.inventory-assistant').getByText(/peso de cada barra vazia/).waitFor({timeout:8000});
  await page.locator('.inventory-fields input').first().fill('2');
  await page.getByText('Sugerir com IA',{exact:true}).click();
  await page.getByText(/Sugestão da IA · Barras para montar halteres/).waitFor({timeout:8000});
  await page.getByRole('button',{name:'Barras para montar halteres',exact:true}).click();
  assert.equal(await page.locator('.inventory-fields input').first().inputValue(),'2');
  console.log('Inventory suggestions and quantity OK');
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
  const extras=process.env.FORJA_TEST_EXTRAS==='1';
  await page.locator('label:has(input[value=reference])').click();
  await page.locator('button[aria-labelledby], #montar-treino button').first().waitFor();
  await page.getByRole('button',{name:'Segunda',exact:true}).click();
  assert.equal(await page.locator('.coach-day-card').count(),0);
  await page.locator('select[aria-labelledby=coach-level-label]').selectOption('advanced');
  for(const width of [1920,1024,390,320]){
    await page.setViewportSize({width,height:1080});
    await page.waitForTimeout(300);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
    assert(await page.locator('.planner-grid input[type=checkbox]').first().evaluate(el=>el.parentElement.getBoundingClientRect().height<90));
    if(process.env.FORJA_LAYOUT)await page.locator('#montar-treino form').screenshot({path:join(process.env.FORJA_LAYOUT,'layout-'+width+'.png')});
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByText('Personalizar cada dia',{exact:true}).click();
  await page.locator('.coach-day-card').first().waitFor();
  await page.locator('label:has(input[value=split])').click();
  const choose=(id,value)=>page.locator('select[aria-labelledby=coach-'+id+'-label]').selectOption(value);
  await choose('split','full-body');
  assert.equal(await page.locator('.coach-split-preview').count(),0);
  await choose('goal','muscle');
  await page.locator('#coach-cycle').selectOption('6');
  await choose('level','advanced');
  await page.locator('input[aria-labelledby=coach-duration-label]').fill('75');
  await page.getByRole('button',{name:'Sábado',exact:true}).click();
  let custom;
  if(extras){
    for(const group of ['biceps','triceps','forearms','abs','calves']){
      await page.locator('.muscle-picks input[value='+group+']').check();
    }
    await page.locator('#extra-frequency').selectOption(process.env.FORJA_FREQUENCY||'daily');
    await page.getByText('Cardio todo dia',{exact:true}).click();
    await page.locator('.coach-cardio-fields input').fill('10');
    custom=(await page.locator('#custom-extra').selectOption({index:1}))[0];
  }
  if(preset){
    await page.getByRole('button',{name:'Usar modelo',exact:true}).click();
    if(abs)await page.locator('.muscle-picks input[value=abs]').check();
    await page.locator('.cycle-preview').waitFor();
    assert.equal(await page.locator('.cycle-preview li').count(),6);
    assert.equal(await page.locator('#cardio-budget').inputValue(),'after');
    assert.match(await page.locator('.budget-line').innerText(),/90 min/);
  }
  await page.locator('#montar-treino form .self-host-actions button').last().click();
  if(preset){
    await page.locator('.volume-panel>summary').click();
    await page.locator('.coach-proposal [data-muscle=forearms]').waitFor();
    await page.locator('.coach-proposal .self-host-actions button:enabled').last().waitFor({timeout:15000});
    for(const group of ['biceps','triceps','forearms']){
      const row=page.locator('.coach-proposal [data-muscle='+group+']');
      assert.equal(await row.locator('td').first().textContent(),'12');
      assert.equal(await row.locator('td').last().textContent(),'6/6');
    }
    assert.equal(await page.locator('.review-block').count(),3);
    for(const summary of await page.locator('.review-block>summary').all())await summary.click();
    assert(!/dumbbell|chin-up|v\. 2/i.test(await page.locator('.coach-proposal').innerText()));
    console.log('Daily estimates', (await page.locator('.coach-proposal').innerText()).split('\n').filter(line=>line.includes('min de musculação')));
    const volumes=await page.locator('.coach-proposal .dose-total').allTextContents();
    const [heavy,medium,easy]=volumes.map(n=>parseInt(n,10));
    assert(heavy>medium&&medium>easy,JSON.stringify(volumes));
    assert.equal(await page.locator('.dose-alert').count(),1);
    if(abs){
      assert.equal(await page.locator('[data-muscle=abs] td').first().textContent(),'12');
      assert.equal(await page.getByText('Prancha lateral',{exact:true}).count(),1);
      assert.equal(await page.locator('[data-muscle=calves] td').first().textContent(),'10');
      assert.match(await page.locator('.coach-proposal').innerText(),/15 s por lado/);
    }
    await page.locator('.load-choices').first().locator('summary').click();
    assert.match(await page.locator('.load-choices[open]').innerText(),/Por lado/);
    for(const width of [320,390,1024,1920]){
      await page.setViewportSize({width,height:940});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'preview overflow at '+width);
    }
    await page.setViewportSize({width:390,height:844});
    if(artifacts){
      await page.setViewportSize({width:1440,height:1024});
      await page.waitForTimeout(400);
      await page.locator('.cycle-preview').screenshot({path:join(artifacts,'cycle.png')});
      await page.locator('.weekly-volume').screenshot({path:join(artifacts,'weekly-volume.png')});
      await page.setViewportSize({width:390,height:844});
    }
  }
  await page.locator('.coach-proposal .self-host-actions button').last().click();
  const stable=preset||!extras||(process.env.FORJA_FREQUENCY||'daily')==='daily';
  await until(async()=>(await rows(page,'weekPlan')).filter(d=>d.routineId).length===6,'missing scheduled days');
  const routines=await rows(page,'routines');
  assert.equal(calls,1);
  assert.equal((await rows(page,'settings')).find(r=>r.id==='app').cycleWeeks,6);
  const days=(await rows(page,'weekPlan')).filter(d=>d.routineId);
  assert.deepEqual(days.map(d=>d.weekday).sort(),[1,2,3,4,5,6]);
  if(stable){
    assert.equal(routines.length,3);
    for(const d of [1,2,3])assert.equal(days.find(r=>r.weekday===d).routineId,days.find(r=>r.weekday===d+3).routineId);
  }
  if(preset){
    assert.equal((await rows(page,'settings')).find(r=>r.id==='app').cycleRoutineIds.length,3);
    assert.deepEqual(routines.map(r=>r.trainingPhase).sort(),[0,1,2]);
    const catalog=await rows(page,'exercises');
    const moves=catalog.filter(e=>routines.some(r=>r.exercises.some(s=>s.exerciseId===e.id)));
    for(const r of routines){
      assert.equal(r.categoryId,'gym');
      const sets=r.exercises.filter(s=>!s.targetSec);
      assert(sets.every(s=>s.sets>=2&&s.note.includes('RIR')));
      assert.equal(r.exercises.at(-1).targetSec,1800);
      assert.equal(r.exercises.at(-1).exerciseId,'coach-walk');
      for(const g of ['biceps','triceps','forearms'])
        assert.equal(sets.filter(s=>moves.find(e=>e.id===s.exerciseId).primaryMuscle===g).reduce((n,e)=>n+e.sets,0),2);
    }
    if(abs){
      assert.equal(routines.find(r=>r.trainingPhase===1).exercises.find(e=>e.exerciseId==='home-plank')?.targetSec,30);
      assert.equal(routines.find(r=>r.trainingPhase===2).exercises.find(e=>e.exerciseId==='home-side-plank')?.targetSec,30);
    }
    if(artifacts)await writeFile(join(artifacts,'home-abc.json'),JSON.stringify({
      _meta:{app:'forja',kind:'plan',version:2,exportedAt:new Date().toISOString()},routines,
      categories:(await rows(page,'categories')).filter(c=>routines.some(r=>r.categoryId===c.id)),
      weekPlan:days,exercises:moves},null,2));
  }
  else if(extras)assert(routines.every(r=>r.exercises.some(e=>e.exerciseId===custom)&&r.exercises.some(e=>e.targetSec===600)));
  else assert(routines.every(r=>r.exercises.length===8&&r.exercises.some(e=>e.progression==='double'&&e.homeLoad)));
  if(extras&&(!process.env.FORJA_FREQUENCY||process.env.FORJA_FREQUENCY==='daily')){
    const catalog=new Map((await rows(page,'exercises')).map(e=>[e.id,e.primaryMuscle]));
    for(const routine of routines){
      const ids=routine.exercises.map(e=>e.exerciseId);
      assert.equal(new Set(ids).size,ids.length);
      for(const group of ['biceps','triceps','forearms','abs','calves'])
        assert(ids.some(id=>catalog.get(id)===group),routine.name+' missing '+group);
    }
    console.log('All five direct targets in six saved workouts with unique IDs: OK');
  }
  console.log('Strength week:',routines.map(r=>[r.name,r.exercises.filter(e=>!e.exerciseId.startsWith('coach-')).reduce((n,e)=>n+e.sets,0)]));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.goto(origin+'/');
  await page.locator('.forge-stamp').waitFor();
  const captures=process.env.FORJA_QA_ARTIFACTS;
  if(captures){
    for(const width of [390,1440]){
      await page.setViewportSize({width,height:940});
      await page.waitForTimeout(660);
      await page.screenshot({path:join(captures,'Forja-semana-'+width+'.png')});
    }
    await page.setViewportSize({width:390,height:844});
  }
  const switcher=page.getByRole('combobox',{name:'Perfil de treino',exact:true});
  if(preset&&abs) {
    await page.goto(origin+'/perfil/assistente');
  await page.locator('.wizard-advanced>summary').click();
    await page.locator('.plan-policy summary').last().click();
    await page.getByRole('checkbox',{name:/nomes, pesos/}).click();
    await until(async()=>(await rows(page,'settings')).find(s=>s.id==='app')?.shareInventory,'inventory flag missing');
    await page.goto(origin+'/');
  }
  const other=await page.context().newPage();
  await other.goto(origin+'/');await other.locator('.forge-stamp').waitFor();
  await page.locator('.profile-switch a').click();
  await page.getByLabel('Nome do perfil',{exact:true}).fill('Academia');
  await page.getByRole('button',{name:'Criar e usar',exact:true}).click();
  await page.waitForURL(origin+'/');
  await page.locator('.journal-session').waitFor();
  const gym=await switcher.inputValue();
  assert.match(gym,/^[0-9a-f]{32}$/);
  assert.equal(await page.locator('.startup-intro,.release-note').count(),0);
  assert.equal(await page.locator('.forge-stamp').count(),0);
  await page.reload();
  await page.locator('.journal-session').waitFor();
  assert.equal(await switcher.inputValue(),gym);
  await page.goto(origin+'/perfil/assistente');
  await page.locator('.wizard-advanced>summary').click();
  assert.equal(await page.locator('select[aria-labelledby=coach-venue-label]').inputValue(),'gym');
  assert.equal(await page.locator('[data-topic=venue]').count(),0);
  if(preset&&abs) {
    await page.locator('.plan-policy summary').last().click();
    assert.equal(await page.getByRole('checkbox',{name:/nomes, pesos/}).isChecked(),false);
  }
  await page.goto(origin+'/perfil#training-profiles');
  await page.getByRole('button',{name:'Editar Academia',exact:true}).click();
  await page.getByLabel('Nome do perfil',{exact:true}).fill('Academia Centro');
  await page.getByRole('button',{name:'Salvar perfil',exact:true}).click();
  await page.getByText('Academia Centro',{exact:true}).first().waitFor();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(captures){
    await page.waitForTimeout(450);
    await page.locator('#training-profiles').screenshot({path:join(captures,'Perfis-Forja.png')});
  }
  await page.getByRole('button',{name:'Editar Casa',exact:true}).click();
  await page.locator('#training-profiles form select').selectOption('gym');
  await page.getByRole('button',{name:'Salvar perfil',exact:true}).click();
  await other.getByRole('link',{name:'Criar com IA',exact:true}).click();
  assert.equal(await other.locator('select[aria-labelledby=coach-venue-label]').inputValue(),'gym');
  await other.locator('.app-nav-link').first().click();
  await other.locator('.journal-start').click();
  await other.locator('.tg-set-row').first().waitFor();
  await other.close();
  await page.getByLabel('Nome do perfil',{exact:true}).fill('Viagem');
  await page.getByRole('button',{name:'Criar e usar',exact:true}).click();
  assert.equal(await page.getByText('Viagem',{exact:true}).count(),0);
  await page.goto(origin+'/');
  await page.getByText('Retomar treino em Casa',{exact:true}).click();
  await page.waitForFunction(()=>localStorage.getItem('forja.selected')==='main');
  await page.locator('.journal-session').waitFor();
  assert.equal(await switcher.inputValue(),'main');
  assert(await switcher.isDisabled());
  console.log('Multi-tab venue, blocked creation and draft recovery OK');
  await page.evaluate(()=>localStorage.removeItem('forja-session'));
  await page.reload();
  await page.locator('.forge-stamp').waitFor();
  assert.equal((await rows(page,'routines')).length,routines.length);
  await page.locator('.profile-switch a').click();
  await page.getByRole('button',{name:'Arquivar Academia Centro'}).click();
  await page.getByRole('button',{name:'Restaurar',exact:true}).first().click();
  await page.getByRole('button',{name:'Arquivar Academia Centro'}).waitFor();
  assert.equal(await page.locator('.startup-intro,.release-note').count(),0);
  console.log('Training profiles: creation, reload, gym venue, rename, switching, archive, restore: OK');
  await page.goto(origin+'/treino?routineId='+encodeURIComponent(routines[0].id));
  await page.locator('.tg-set-row').first().waitFor();
  await page.goto(origin+'/');
  await page.locator('.journal-session').waitFor();
  assert(await switcher.isDisabled());
  if(preset&&abs){
    const heavy=routines.find(r=>r.trainingPhase===0);
    const first=heavy.exercises[0];
    assert.equal(first.exerciseId,'home-goblet-squat');
    // Only the temporary test profile is used. Shift the cycle start rather than
    // touching the operating system clock. The original plan stays unchanged.
    for(const week of [2,6,7]){
      await page.evaluate(({week,first,heavy})=>new Promise((resolve,reject)=>{
        localStorage.removeItem('forja-session');
        const req=indexedDB.open('forja');
        req.onsuccess=()=>{
          const db=req.result;
          const tx=db.transaction(['settings','workouts'],'readwrite');
          const date=days=>{const d=new Date();d.setDate(d.getDate()-days);
            return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
          const app=tx.objectStore('settings').get('app');
          app.onsuccess=()=>tx.objectStore('settings').put({...app.result,cycleStart:date(7*(week-1))});
          const set={done:true,weightKg:10,reps:8,effort:{rir:3}};
          tx.objectStore('workouts').put({id:'fixture',dateISO:date(1),createdAt:Date.now()-86400000,routineId:heavy.id,
            entries:[{exerciseId:first.exerciseId,target:{weightKg:10,reps:'8',sets:2,policy:'double'},sets:[set,set]}]});
          tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
        };
      }),{week,first,heavy});
      await page.goto(origin+'/treino?routineId='+encodeURIComponent(heavy.id));
      await page.locator('.tg-set-row').first().waitFor();
      const actual=await page.evaluate(()=>JSON.parse(localStorage.getItem('forja-session')).state.active.exercises);
      assert.equal(actual[0].sets.length,week===6?1:2);
      assert.equal(actual[0].target.weightKg,week===6?8:12);
      assert.equal(actual[0].target.recovery,week===6?true:undefined);
      assert.equal(actual.at(-1).target.sec,1800);
      assert.equal((await rows(page,'routines')).find(r=>r.id===heavy.id).exercises[0].sets,2);
      assert.equal((await rows(page,'workouts')).length,1);
    }
    console.log('Guided cycle progression, temporary recovery and restored dose: OK');
  }
  assert.deepEqual(errors,[]);
  console.log('6 days, double progression, inventory, mobile, guided workout: OK');
}catch(e){
  console.error('Calls',calls,await page?.locator('body').innerText().then(t=>t.slice(-510)).catch(()=>null));
  throw e;
}finally{
  await browser?.close();server.closeAllConnections();server.close();
  await rm(directory,{recursive:true,force:true});
}
