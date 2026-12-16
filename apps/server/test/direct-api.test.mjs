import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoachEngines } from '../src/coach-engines.mjs';

test('direct APIs use fixed origins, validate the model and forget secrets on disconnect',async t=>{
  const store={get:()=>undefined,run:()=>assert.fail('unexpected persistence')};
  const engine=createCoachEngines(store,{coachProvider:{id:'ollama',listModels:async()=>({available:true,models:['local']})}});
  const requests=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    requests.push(url.origin);
    assert.equal(init.redirect,'error');
    assert.equal(JSON.parse(init.body).model,'fixture');
    return Response.json({choices:[{message:{content:JSON.stringify({summary:'ok',suggestions:[]})}}]});
  });
  for(const service of ['openai','anthropic']){
    const key=service==='openai'?'sk-test-fixture':'sk-ant-test-fixture';
    await engine.connect({service,key,model:'fixture'},()=>{});
    const info=await engine.providers();
    assert.equal(info.selectedModel,'fixture');
    assert(!JSON.stringify(info).includes(key));
    await engine.connect(null);
    assert.equal((await engine.providers()).id,'ollama');
  }
  await assert.rejects(engine.connect({service:'openai',key:'sk-ant-test-fixture',model:'fixture'},()=>{}));
  assert.deepEqual(requests,['https://api.openai.com','https://api.anthropic.com']);
});
