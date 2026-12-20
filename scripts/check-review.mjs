import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {createForjaServer} from '../apps/server/src/index.mjs';
const directory=await mkdtemp(join(tmpdir(),'forja-week-'));
const origin='http://127.0.0.1:18997';
const artifacts=process.env.FORJA_QA_ARTIFACTS||directory;
let calls=0;
const server=createForjaServer({directory,origin,desktopToken:'test-only',coachProvider:{id:'ollama',
  async listModels(){return {models:['fixture'],available:true}},
  async generate(_,system,input){
    if(input.choices)return {index:input.choices.indexOf('Barras para montar halteres')};
    assert.equal(input.minutes,60);
    assert.equal(input.goal,'muscle');
    assert.equal(input.emphasis.frequency,'daily');
    assert.deepEqual(input.emphasis.requested,['biceps','triceps','forearms','abs']);
    assert.equal(input.inventory,undefined);
    assert.equal(input.reference,undefined);
    assert.equal(input.exercises.some(e=>e.id==='home-ez-curl'),false);
    assert(input.pins.includes('home-supine-floor-press'));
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
  server.listen(18997,'127.0.0.1');await once(server,'listening');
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
  await page.getByRole('button',{name:'Usar modelo',exact:true}).click();
  await page.locator('.muscle-picks input[value=abs]').check();
  const preferences=page.locator('.plan-policy details').first();
  await preferences.locator('summary').click();
  const search=preferences.locator('input[type=search]');
  await search.fill('supino com halteres no chão');
  await preferences.getByRole('button',{name:'Fixar',exact:true}).first().click();
  await preferences.getByText(/Fixado ·/).waitFor();
  await search.fill('rosca');
  await preferences.locator('.review-line').filter({hasText:/barra W/i}).first().getByRole('button',{name:'Evitar'}).click();
  await preferences.getByText(/Evitar ·/).waitFor();
  assert.equal(await preferences.locator('.review-line').count(),2);
  await preferences.locator('summary').click();
  const privacy=page.locator('.plan-policy details').last();
  await privacy.locator('summary').click();
  await privacy.getByRole('checkbox',{name:/referências/}).click();
  await until(async()=>!(await privacy.getByRole('checkbox',{name:/referências/}).isChecked()),'privacy not persisted');
  await privacy.locator('summary').click();
  await page.locator('#montar-treino form .self-host-actions button').last().click();
  await page.locator('.coach-proposal .self-host-actions button:enabled').last().waitFor({timeout:20000});
  const {readFile}=await import('node:fs/promises');
  const report={};
  const save=async()=>writeFile(join(artifacts,'details.json'),JSON.stringify(report,null,2));
  const show=async(el,offset=100)=>{
    await el.evaluate((e,off)=>window.scrollTo({top:e.getBoundingClientRect().top+window.scrollY-off,behavior:'instant'}),offset);
    await page.waitForTimeout(400);
  };
  const preview=page.locator('.coach-proposal');
  const saveBtn=preview.locator('.self-host-actions button').last();
  report.ux=[];
  for(const [width,height] of [[320,710],[390,844],[1366,768]]){
    await page.setViewportSize({width,height});
    await show(preview,18);
    const sizes=await preview.evaluate(el=>{
      const btn=el.querySelector('.self-host-actions button');
      const dist=Math.round(btn.getBoundingClientRect().top-el.getBoundingClientRect().top);
      const sel=[...el.querySelectorAll('select')];
      return {width:innerWidth, height:innerHeight, overflow:document.documentElement.scrollWidth-innerWidth, distance:dist, screens:+(dist/innerHeight).toFixed(1),selects:sel.length, uniqueLabel:new Set(sel.map(s=>s.getAttribute('aria-label'))).size, options:el.querySelectorAll('details').length};
    });
    report.ux.push(sizes);
    if(width!==320)await page.screenshot({path:join(artifacts,'volume-'+width+'.png')});
    assert.equal(sizes.overflow,0);
    assert(sizes.screens<2);
    assert.equal(await preview.locator('.review-block').count(),3);
    await preview.locator('.review-block>summary').first().click();
    await show(preview,18);
    if(width!==320)await page.screenshot({path:join(artifacts,'preview-'+width+'.png')});
    await preview.locator('.review-block>summary').first().click();
  }
  await save();
  await preview.locator('.review-block>summary').first().click();
  const plates=preview.locator('.review-block').first().locator('.plate-order');
  await plates.locator('summary').click();
  assert(await plates.locator('select').count()>=2);
  for(const input of await plates.locator('select').all())await input.selectOption({index:1});
  await plates.getByText(/Trocas de montagem/).waitFor();
  await plates.locator('summary').click();
  const change=preview.locator('select[aria-label^=Trocar]').first();
  report.swap={original:await change.getAttribute('aria-label'),alternate:await change.locator('option').nth(1).textContent()};
  await change.selectOption({index:1});
  await preview.getByRole('button',{name:'Bloco inteiro'}).click();
  assert.equal(await preview.locator('.review-block').count(),3);
  await preview.getByRole('button',{name:'Desfazer última alteração'}).click();
  await change.selectOption({index:1});
  await preview.locator('.swap-preview button').first().click();
  await preview.getByText(/Alterado no aparelho/).first().waitFor();
  assert.equal(await preview.locator('.review-block').count(),4);
  report.swap.estimatesAfter=(await preview.textContent()).split('Estimativa com aquecimento').length-1;
  await saveBtn.click();
  await until(async()=>(await rows(page,'weekPlan')).filter(d=>d.routineId).length===6,'no days');
  const routines=await rows(page,'routines');
  const days=await rows(page,'weekPlan');
  const settings=(await rows(page,'settings')).find(s=>s.id==='app');
  report.swap.routines=routines.length;
  report.swap.days=days.filter(d=>d.routineId).map(d=>({day:d.weekday,phase:routines.find(r=>r.id===d.routineId).trainingPhase??'missing',adaptive:settings.cycleRoutineIds.includes(d.routineId)}));
  await save();
  assert.equal(report.swap.routines,4);
  assert(report.swap.days.every(day=>day.adaptive&&day.phase!=='missing'));
  const routine=d=>routines.find(r=>r.id===days.find(s=>s.weekday===d).routineId);
  const monday=routine(1);
  await page.evaluate(({settings,monday})=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('forja');
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction(['settings','routines'],'readwrite');
      tx.objectStore('settings').put({...settings,cycleStart:'2026-11-11'});
      tx.objectStore('routines').put({...monday,note:'marcador-nota-de-rotina',exercises:monday.exercises.map((e,i)=>i===0?{...e,note:'marcador-nota-de-item'}:e)});
      tx.objectStore('routines').put({...monday,id:'outra-rotina',name:'Rotina antiga fora da semana',note:'marcador-rotina-fora-da-semana'});
      tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
    }
  }),{settings,monday});
  await page.setViewportSize({width:390,height:844});
  await page.goto(origin+'/perfil#profile-plan');
  async function download(label) {
    const section=page.locator('#profile-'+label).locator('..');
    const btn=section.locator('button').first();
    await btn.waitFor();
    const [file]=await Promise.all([page.waitForEvent('download'),btn.click()]);
    const raw=await readFile(await file.path(),'utf8');
    return {info:(await section.innerText()).slice(0,350),json:JSON.parse(raw),raw};
  }
  const shared=await download('plan');
  const plan=page.locator('#profile-plan').locator('..');
  await plan.getByRole('checkbox',{name:/Incluir rotinas/}).check();
  await plan.getByRole('checkbox',{name:/Incluir notas/}).check();
  const complete=await download('plan');
  assert.equal(complete.json.routines.length,5);
  assert.match(complete.raw,/marcador-nota-de-item/);
  await plan.getByRole('checkbox',{name:/Incluir rotinas/}).uncheck();
  await plan.getByRole('checkbox',{name:/Incluir notas/}).uncheck();
  await page.evaluate(()=>{window.open=()=>null;window.print=()=>window.printRequested=!!document.querySelector('#forja-print')});
  await plan.getByRole('button',{name:/Imprimir/}).click();
  await page.waitForFunction(()=>window.printRequested);
  const pdf=await page.pdf({format:'A4',path:join(artifacts,'plan.pdf')});
  assert(pdf.length>5000);
  const panel=page.locator('#profile-backup').locator('..');
  await panel.getByLabel('Senha do backup').fill('test-only-strong-password');
  await panel.getByLabel('Repetir senha').fill('test-only-strong-password');
  const backup=await download('backup');
  assert(!backup.raw.includes('marcador-nota'));
  assert.equal(backup.json.format,'forja-backup-encrypted-v1');
  await panel.locator('input[type=file]').first().setInputFiles({name:'secret.json',mimeType:'application/json',buffer:Buffer.from(backup.raw)});
  const password=panel.getByLabel('Senha para restaurar');
  await password.fill('wrong-password');
  await panel.getByRole('button',{name:'Desbloquear backup'}).click();
  await panel.getByText(/Senha incorreta/).waitFor();
  assert.equal((await rows(page,'routines')).length,5);
  await password.fill('test-only-strong-password');
  await panel.getByRole('button',{name:'Desbloquear backup'}).click();
  await panel.locator('.restore-options').waitFor();
  console.log('Sharing, encryption, preview and print OK');
  report.share={notice:shared.info, routines:shared.json.routines.length,scheduled:new Set(shared.json.weekPlan.filter(d=>d.routineId).map(d=>d.routineId)).size,
    markers:['nota-de-rotina','nota-de-item','rotina-fora-da-semana'].filter(s=>shared.raw.includes('marcador-'+s)),fields:Object.keys(shared.json)};
  assert.equal(report.share.routines,4);
  assert.deepEqual(report.share.markers,[]);
  report.backup={encrypted:true};
  await save();
  await page.goto(origin+'/');
  await page.locator('.journal-routine-preview').waitFor();
  await page.waitForTimeout(500);
  report.home={detail:await page.locator('.journal-routine-preview').innerText(),status:await page.locator('.forge-strip').first().innerText()};
  await page.screenshot({path:join(artifacts,'recovery-home.png')});
  report.guided=[];
  for(const weekday of [3,1,2,5,6,4]){
    await page.evaluate(()=>localStorage.removeItem('forja-session'));
    await page.goto(origin+'/treino?routineId='+encodeURIComponent(routine(weekday).id));
    await page.locator('.tg-set-row').first().waitFor();
    await page.waitForTimeout(650);
    report.guided.push({day:weekday,sets:await page.locator('.tg-set-row').count(),display:await page.locator('.tg-ex-meta').innerText(),recovery:await page.locator('.training-session').getByText(/Semana de recuperação/).count(),first:await page.locator('.tg-ex-name').innerText()});
    if(weekday===3)await page.screenshot({path:join(artifacts,'recovery-live.png')});
  }
  assert(report.guided.every(d=>d.sets===1&&d.recovery===1));
  assert.match(report.home.detail,/1 × 12/);
  await page.locator('.tg-set-row .tg-done-btn').first().click();
  const skip=page.getByRole('button',{name:/Pular descanso/}).first();
  if(await skip.isVisible())await skip.click();
  const finish=page.getByRole('button',{name:'Finalizar treino agora'});
  await finish.click();
  await page.getByText('Pausar e retomar depois').click();
  await page.locator('.journal-start').waitFor();
  await page.reload();
  await page.getByText('Retomar treino parcial').click();
  await page.locator('.tg-set-row').first().waitFor();
  await finish.click();
  await page.getByText('Encerrar parcial').click();
  await waitRows(page,'workouts',1);
  await page.goto(origin+'/');
  const count=page.locator('progress[aria-label="Dias planejados concluídos"]');
  await count.waitFor();
  assert.equal(await count.getAttribute('value'),'0');
  await page.getByText('Outra rotina',{exact:true}).waitFor();
  console.log('Partial pause, resume after reload and schedule OK');
  await page.goto(origin+'/treinos#agenda');
  await page.locator('#agenda .review-panel>summary').click();
  page.on('dialog',d=>void d.accept());
  const restore=page.getByRole('button',{name:'Restaurar esta versão'});
  await restore.click();
  await until(async()=>!(await rows(page,'weekPlan')).some(d=>d.routineId),'undo');
  await until(async()=>await restore.isEnabled()&&await page.locator('#agenda .review-line').filter({hasText:'Corpo inteiro'}).count()===6,'restore pending');
  await restore.click();
  await until(async()=>(await rows(page,'weekPlan')).filter(d=>d.routineId).length===6,'redo');
  assert.equal((await rows(page,'workouts')).length,1);
  assert.equal((await rows(page,'routines')).length,5);
  assert.equal((await rows(page,'settings')).find(r=>r.id==='app').cycleRoutineIds.length,4);
  console.log('Version rollback and redo preserve history and cycle OK');
  assert.deepEqual(errors,[]);
  report.errors=errors;
  await save();
  console.log(JSON.stringify(report.ux));
}catch(e){
  await page?.screenshot({path:join(artifacts,'failure.png')}).catch(()=>null);
  console.error('Calls',calls,await page?.locator('body').innerText().then(t=>t.slice(-510)).catch(()=>null));
  throw e;
}finally{
  await browser?.close();server.closeAllConnections();server.close();
  await rm(directory,{recursive:true,force:true});
}
