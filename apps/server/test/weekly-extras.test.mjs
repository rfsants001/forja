import test from 'node:test';
import assert from 'node:assert/strict';
import { targets,groups,exposure } from '../../web/src/lib/weekly-extras.ts';
const moves=[{id:'curl',primaryMuscle:'biceps',secondaryMuscles:['forearms']}];
const history=[[{exerciseId:'curl',sets:3}]];
test('daily uses only checked groups and alternation follows selection order',()=>{
  const selected=['triceps','forearms','biceps'];
  assert.deepEqual(targets(selected,'daily',2,false,moves,[],false),selected);
  assert.deepEqual(Array.from({length:6},(_,i)=>targets(selected,'alternate',i,false,moves,[],false)[0]),[...selected,...selected]);
  assert.deepEqual(targets([],'alternate',0,false,moves,[],false),[]);
});
test('smart accounts for indirect sets, consecutive days, rest and reduced recovery',()=>{
  assert.deepEqual(exposure(moves,history.flat(),'forearms'),{direct:0,indirect:3});
  assert.deepEqual(targets(['biceps','forearms'],'smart',1,false,moves,history,true),[]);
  assert.deepEqual(targets(['biceps','forearms'],'smart',1,false,moves,history,false),['forearms']);
  assert.deepEqual(targets(groups,'smart',1,false,moves,history,true),['triceps']);
  assert.deepEqual(targets(groups,'smart',1,true,moves,history,true),[]);
});
