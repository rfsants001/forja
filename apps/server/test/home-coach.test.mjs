import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEED_EXERCISES } from '../../web/src/db/seed-exercises.ts';
import { eligiblePlanExercises, matchesPlanRole, planCandidates } from '../../web/src/lib/coach-catalog.ts';
import { equipmentNames, suggestEquipment, recognizedEquipment, equipmentKey, exerciseRequirements, hasDumbbellPair, inventoryKeys, supportsEquipment } from '../../web/src/lib/equipment.ts';
import { isCoachWorkingExercise } from '../../../packages/core/src/coach-exercises.ts';
import { availableLoads,lastLoad } from '../../web/src/lib/home-load.ts';
import { homeMovements, pairedDumbbellExercises } from '../../web/src/lib/home-exercises.ts';
import { createCoach } from '../src/coach.mjs';
import { exerciseIdentity } from '../src/week-programming.mjs';

test('movement families preserve genuine grip, support and exercise variants', () => {
  const key = (name, family = 'biceps-curl') => exerciseIdentity({ name, family, resistance: 'halter' });
  const curls = ['Rosca direta', 'Rosca martelo', 'Rosca inversa', 'Rosca concentrada', 'Rosca Scott'];
  assert.equal(new Set(curls.map(name => key(name))).size, curls.length);
  assert.equal(key('Rosca martelo'), key('Hammer curl'));
  assert.equal(key('Rosca martelo'), key('Rosca martelo pesada com pausa no topo'));
  assert.equal(key('Rosca direta'), key('Dumbbell biceps curl'));
  assert.notEqual(key('Pull-up pegada larga', 'vertical-pull'), key('Chin-up pegada supinada', 'vertical-pull'));
  assert.notEqual(key('Desenvolvimento Arnold', 'overhead-press'), key('Desenvolvimento com halteres', 'overhead-press'));
  assert.notEqual(key('Afundo lateral', 'lunge'), key('Afundo reverso', 'lunge'));
  assert.equal(key('Supino com halter', 'chest-press'), key('Dumbbell bench press', 'chest-press'));
});

const inventory = [
  { id: 'dumbbells', name: 'barra de haltere (haltere customizado com anilhas)', quantity: 2 },
  { id: 'ez', name: 'Barra W', quantity: 1 },
  { id: 'pullup', name: 'Barra fixa', quantity: 1 },
  { id: 'plates-3', name: 'Anilhas', quantity: 4, unitWeightKg: 3 },
  { id: 'plates-4', name: 'Anilhas', quantity: 4, unitWeightKg: 4 },
  { id: 'plates-5', name: 'Anilhas', quantity: 4, unitWeightKg: 5 },
  { id: 'plates-10', name: 'Anilhas', quantity: 2, unitWeightKg: 10 },
  { id: 'handles', name: 'suporte para flexão', quantity: 2 },
];
const names = inventory.map(({ name }) => name);
const available = inventoryKeys(names);
const catalog = SEED_EXERCISES.map(exercise => ({ ...exercise, createdAt: 0, updatedAt: 0 }));
const candidates = (role) => {
  const focus = role === 'legs' ? 'lower' : 'upper';
  const eligible = eligiblePlanExercises(catalog, inventory, focus, true, 'home', 'advanced').filter(exercise => matchesPlanRole(exercise, role));
  assert(eligible.every(exercise => supportsEquipment(exerciseRequirements(exercise), available)));
  return planCandidates(eligible, names, [], undefined, true);
};

for (const id of ['ollama', 'codex-cli', 'compatible']) {
  test(id + ': advanced home Pull/Push/Legs A/B retains eight exercises with dumbbells, EZ bar, pull-up bar and plates', async () => {
    const coach = createCoach({ id,
      async listModels() { return { available: true, models: ['fixture'] }; },
      async generate(_model, _system, input) {
        assert(input.exercises.every(exercise => isCoachWorkingExercise(exercise, 'advanced')));
        return { name: 'Home workout', summary: 'A stale model explanation of the initial order',
          exercises: input.exercises.slice(0, 3).map(({ id }) => ({ exerciseId: id, sets: 3, reps: 8, restSec: 90 })) };
      },
    });
    const prior = new Map();
    for (const role of ['pull', 'push', 'legs', 'pull', 'push', 'legs']) {
      const previous = prior.get(role) ?? [];
      const exercises = candidates(role);
      const plan = await coach.plan({ model: 'fixture', goal: 'muscle', venue: 'home', trainingLevel: 'advanced',
        focus: role === 'legs' ? 'lower' : 'upper', minutes: 75, exercises,
        week: { role, variant: previous.length, previous } });
      assert.equal(plan.exercises.length, 8);
      const first = exercises.find(({ id }) => id === plan.exercises[0].exerciseId);
      assert(plan.summary.startsWith('Comece por ' + first.name + '.'));
      assert(!plan.summary.includes('stale model explanation'));
      if (role === 'pull') {
        const families = plan.exercises.map(({ exerciseId }) => exercises.find(({ id }) => id === exerciseId).family);
        assert(families.includes('row') && families.includes('vertical-pull'));
      }
      if(previous.length)assert.notDeepEqual(plan.exercises.map(e=>e.exerciseId).sort(),previous[0].exercises.map(e=>e.exerciseId).sort());
      assert.equal(new Set(plan.exercises.map(({ exerciseId }) => exerciseIdentity(exercises.find(({ id }) => id === exerciseId)))).size, 8);
      assert(plan.estimatedMinutes <= 75);
      prior.set(role, [...previous, { exercises: plan.exercises }]);
    }
  });
}

test('pull admits rear delts without admitting shoulder presses', async () => {
  const coach = createCoach({ id: 'fixture', async listModels() { throw new Error('must not call model'); } });
  await assert.rejects(coach.plan({ model: 'fixture', goal: 'muscle', venue: 'home', trainingLevel: 'advanced',
    focus: 'upper', minutes: 75, exercises: [...candidates('pull'), candidates('push').find(({ family }) => family === 'overhead-press')],
    week: { role: 'pull', variant: 0, previous: [] } }), { code: 'INVALID_DATA' });
});

test('the user’s adjustable dumbbell handles and push-up supports are recognized without renaming', () => {
  assert.equal(equipmentKey(inventory[0].name), 'halter');
  assert.equal(equipmentKey('barra de haltere'), 'halter');
  assert.equal(equipmentKey('suporte para flexão'), 'apoio de flexao');
  assert(hasDumbbellPair(inventory));
  assert(available.has('halter') && available.has('apoio de flexao'));
  assert.equal(equipmentKey('barra W'), 'barra ez');
  const customCurl = { ...homeMovements.get('home-dumbbell-curl'), name: 'Rosca com barra de haltere', equipment: ['barra de haltere'] };
  assert.deepEqual(exerciseRequirements(customCurl), ['halter']);
  const noPlates = inventory.filter(item => equipmentKey(item.name) !== 'anilha');
  assert(!inventoryKeys(noPlates.map(({ name }) => name)).has('halter'));
  assert(!hasDumbbellPair(noPlates));
});

test('unassisted pull-up aliases do not become extra exercises by switching equipment labels', () => {
  assert.equal(exerciseIdentity({ name: 'Barra Fixa (Puxada)', family: 'vertical-pull', resistance: 'barra fixa' }),
    exerciseIdentity({ name: 'pull-up', family: 'vertical-pull', resistance: 'peso corporal' }));
});

test('the real home catalog filter respects inventory quantities and absent fixtures', () => {
  const single = inventory.map(item => item.id === 'dumbbells' ? { ...item, quantity: 1 } : item);
  assert.equal(hasDumbbellPair(single), false);
  const eligible = eligiblePlanExercises(catalog, single, 'full', true, 'home');
  assert(eligible.length > 0);
  assert(eligible.every(exercise => !pairedDumbbellExercises.has(exercise.id)));
  assert(eligible.every(exercise => !exerciseRequirements(exercise).some(key => ['banco', 'banco inclinado', 'rack', 'barra reta', 'polia', 'maquina'].includes(key))));
  const withoutBar = single.filter(item => item.id !== 'pullup');
  assert(eligiblePlanExercises(catalog, withoutBar, 'upper', true, 'home').every(exercise => !exerciseRequirements(exercise).includes('barra fixa')));
  assert(matchesPlanRole(homeMovements.get('home-rear-delt-fly'), 'pull'));
  assert(!matchesPlanRole(homeMovements.get('home-dumbbell-press'), 'pull'));
});

// Regressions from the 2026-12-01 home review: real inventory names, registered supports and loaded variants.
const { createRequire } = await import('node:module');
const dataset = createRequire(import.meta.url)('../../web/src/data/exercises.generated.json');
const fullCatalog = [...catalog, ...dataset];
const homeEligible = (items, level = 'intermediate', focus = 'full') => eligiblePlanExercises(fullCatalog, items, focus, true, 'home', level);
const inv = (...entries) => entries.map(([name, quantity, unitWeightKg], index) => ({ id: 'r' + index, name, quantity, unitWeightKg }));

test('common inventory names are recognized and a named pair counts as two dumbbells', () => {
  for (const name of ['Par de halteres', '2 halteres de 8kg', 'Halteres 10 kg cada', 'Pair of dumbbells']) assert.equal(equipmentKey(name), 'halter', name);
  for (const name of ['Elásticos de resistência', 'Mini band', 'Kit de elásticos']) assert.equal(equipmentKey(name), 'elastica', name);
  assert.equal(equipmentKey('Kettlebell de 16 kg'), 'kettlebell');
  assert(hasDumbbellPair(inv(['Par de halteres', 1])));
  assert(hasDumbbellPair(inv(['2 halteres de 8kg', 1])));
  assert(!hasDumbbellPair(inv(['Halteres', 1])));
  assert(!hasDumbbellPair(inv(['Paralelas', 1])));
});

test('registered bench, band and kettlebell open vetted catalog rows without assuming other supports', () => {
  const names = (items) => new Set(homeEligible(items).map(({ name }) => name.toLowerCase()));
  const dumbbells = names(inv(['Halteres', 2]));
  const bench = names(inv(['Halteres', 2], ['Banco regulável', 1]));
  for (const name of ['dumbbell incline bench press', 'dumbbell bench press']) {
    assert(bench.has(name), name);
    assert(!dumbbells.has(name), name);
  }
  for (const name of dumbbells) {
    assert(!/\b(seated|lying|incline|decline|preacher|bench|cable|machine)\b/.test(name) || /\b(floor|chao|standing)\b/.test(name), name);
  }
  const band = homeEligible(inv(['Elástico', 1]));
  assert(band.filter(({ equipment }) => equipment.some(key => equipmentKey(key) === 'elastica')).length >= 20);
  const kettlebell = homeEligible(inv(['Kettlebell', 1, 16]));
  assert(kettlebell.some(({ name }) => /kettlebell goblet squat/i.test(name)));
  assert(!kettlebell.some(({ name }) => /\b(snatch|clean|jerk|renegade|alternating|double)\b/i.test(name)));
  const single = homeEligible(inv(['Halteres', 1]));
  assert(!single.some(({ id, name }) => id.startsWith('ds-') && /^dumbbell (?!.*\b(one arm|single|goblet|concentration)\b)/i.test(name)
    && /\b(bench press|bent over row|shrug)\b/i.test(name)));
});

test('past beginner, loaded variants replace unloaded regressions and full-body keeps two lower patterns', async () => {
  const items = inv(['Par de halteres', 1, 10]);
  const eligible = homeEligible(items);
  for (const id of ['home-wall-pushup', 'home-air-squat', 'home-reverse-lunge']) assert(!eligible.some(exercise => exercise.id === id), id);
  assert(homeEligible(items, 'beginner').some(({ id }) => id === 'home-air-squat'));
  assert(homeEligible(inv(), 'intermediate').some(({ id }) => id === 'home-air-squat'));
  const options = planCandidates(eligible, items.map(({ name }) => name), [], undefined, true);
  const coach = createCoach({ id: 'fixture', async listModels() { return { available: true, models: ['m'] }; },
    async generate(_model, _system, input) {
      return { name: 'Casa', summary: 's', exercises: input.exercises.slice(0, 2).map(({ id }) => ({ exerciseId: id, sets: 3, reps: 10, restSec: 90 })) };
    } });
  const plan = await coach.plan({ model: 'm', goal: 'muscle', venue: 'home', trainingLevel: 'intermediate', focus: 'full', minutes: 60, exercises: options });
  const byId = new Map(options.map(option => [option.id, option]));
  const chosen = plan.exercises.map(({ exerciseId }) => byId.get(exerciseId));
  assert(chosen.filter(({ muscle }) => ['quads', 'glutes', 'hamstrings'].includes(muscle)).length >= 2);
  assert(chosen.every(({ resistance }) => resistance !== 'peso corporal'), chosen.map(({ name }) => name).join(', '));
});

test('imperfect model output is repaired instead of failing the generation', async () => {
  const items = inv(['Halteres', 2]);
  const options = planCandidates(homeEligible(items), items.map(({ name }) => name), [], undefined, true);
  const outputs = [
    (list) => list.slice(0, 4).map(({ id }) => ({ exerciseId: id, sets: 7, reps: 30, restSec: 10 })),
    (list) => [{ exerciseId: 'not-in-the-list', sets: 3, reps: 10, restSec: 90 }, ...list.slice(0, 2).map(({ id }) => ({ exerciseId: id, sets: '3', reps: '12', restSec: 90 }))],
    (list) => [list[0], list[0], list[1]].map(({ id }) => ({ exerciseId: id, sets: 3, reps: 10, restSec: 90 })),
    (list) => list.slice(0, 12).map(({ id }) => ({ exerciseId: id, sets: 3, reps: 10, restSec: 90 })),
  ];
  for (const output of outputs) {
    const coach = createCoach({ id: 'fixture', async listModels() { return { available: true, models: ['m'] }; },
      async generate(_model, _system, input) { return { summary: 's', exercises: output(input.exercises) }; } });
    const plan = await coach.plan({ model: 'm', goal: 'muscle', venue: 'home', trainingLevel: 'intermediate', focus: 'full', minutes: 60, exercises: options });
    assert.equal(plan.exercises.length, 6);
    assert.equal(plan.name, 'Treino');
    assert(plan.exercises.every(({ exerciseId, sets, reps, restSec }) => options.some(({ id }) => id === exerciseId)
      && sets >= 2 && sets <= 4 && reps >= 6 && reps <= 20 && restSec >= 60 && restSec <= 240));
  }
  const empty = createCoach({ id: 'fixture', async listModels() { return { available: true, models: ['m'] }; },
    async generate() { return { name: 'x', summary: 's', exercises: [{ exerciseId: 'nope', sets: 3, reps: 10, restSec: 90 }] }; } });
  await assert.rejects(empty.plan({ model: 'm', goal: 'muscle', venue: 'home', trainingLevel: 'intermediate', focus: 'full', minutes: 60, exercises: options }),
    { code: 'INVALID_PROVIDER_RESPONSE' });
});

test('a held-plate squat gives way to dumbbell squats and completed exercises follow the model prescription', async () => {
  const handles = inv(['Barra de halter (rosca para anilhas)', 2], ['Anilhas', 4, 5], ['Anilhas', 2, 10]);
  assert(!homeEligible(handles, 'advanced').some(({ id }) => id === 'home-plate-squat'));
  assert(homeEligible(inv(['Anilhas', 2, 10]), 'advanced').some(({ id }) => id === 'home-plate-squat'));
  const eligible = homeEligible(handles, 'advanced', 'full').filter(exercise => matchesPlanRole(exercise, 'legs'));
  const options = planCandidates(eligible, handles.map(({ name }) => name), [], undefined, true);
  const coach = createCoach({ id: 'fixture', async listModels() { return { available: true, models: ['m'] }; },
    async generate(_model, _system, input) {
      const pick = input.exercises.filter(({ muscle }) => muscle !== 'calves').slice(0, 3);
      return { name: 'Pernas', summary: 's', exercises: pick.map(({ id }) => ({ exerciseId: id, sets: 4, reps: 10, restSec: 120 })) };
    } });
  const plan = await coach.plan({ model: 'm', goal: 'muscle', venue: 'home', trainingLevel: 'advanced', focus: 'lower', minutes: 90,
    exercises: options, week: { role: 'legs', variant: 0, previous: [] } });
  const byId = new Map(options.map(option => [option.id, option]));
  const calf = plan.exercises.find(({ exerciseId }) => byId.get(exerciseId).muscle === 'calves');
  assert(calf, 'legs keep a calf slot');
  assert(calf.reps >= 10 && calf.sets >= 3, JSON.stringify(calf));
  assert(plan.exercises.every(({ reps }) => reps > 6), JSON.stringify(plan.exercises));
});

test('six home full-body sessions rotate with a constant provider and adjust volume', async()=>{
  const eligible=eligiblePlanExercises(catalog,inventory,'full',true,'home','advanced').filter(e=>matchesPlanRole(e,'full'));
  const previous=[];
  const coach=createCoach({id:'fixture',async listModels(){return {models:['fixture'],available:true}},
    async generate(_model,_system,input){return {name:'Home',summary:'Full body',exercises:input.exercises.slice(0,3).map(({id})=>({exerciseId:id,sets:3,reps:8,restSec:90}))}}});
  for(let variant=0;variant<6;variant++){
    const exercises=planCandidates(eligible,names,[],new Set(previous.flatMap(p=>p.exercises.map(e=>e.exerciseId))),true);
    const result=await coach.plan({model:'fixture',goal:'muscle',venue:'home',trainingLevel:'advanced',minutes:75,focus:'full',inventory,exercises,week:{role:'full',variant,days:6,previous}});
    assert.equal(result.exercises.length,8);
    assert(result.estimatedMinutes<=75);
    const chosen=result.exercises.map(e=>eligible.find(x=>x.id===e.exerciseId));
    assert(chosen.every(e=>e&&supportsEquipment(exerciseRequirements(e),available)));
    assert(chosen.some(e=>['quads','glutes','hamstrings'].includes(e.primaryMuscle)));
    assert(chosen.some(e=>['back','chest','shoulders','lats'].includes(e.primaryMuscle)));
    assert(result.exercises.every(e=>e.sets<=2 && e.sets>=1));
    if(variant%3===2)assert(result.exercises.every(e=>e.sets===1));
    previous.push(result);
  }
  assert(new Set(previous.map(p=>p.exercises.map(e=>e.exerciseId).sort().join(','))).size>=4);
});

test('home loads allocate four matching plates per pair and include each handle',()=>{
  const pair=homeMovements.get('home-supine-floor-press');
  const single=homeMovements.get('home-single-arm-floor-press');
  const kit=[{name:'barra de haltere',quantity:2,unitWeightKg:1.5},{name:'Anilhas',quantity:2,unitWeightKg:1.25}];
  assert.deepEqual(availableLoads(pair,kit),[[1.5,'']]);
  assert.deepEqual(availableLoads(single,kit),[[1.5,''],[4,'1 × 1.25 kg']]);
  kit[1].quantity=4;
  assert.deepEqual(availableLoads(pair,kit),[[1.5,''],[4,'1 × 1.25 kg']]);
  assert.deepEqual(availableLoads(pair,inventory),[]);
  assert.deepEqual(availableLoads(pair,[{name:'Par de halteres',quantity:1,unitWeightKg:8}]),[[8,'']]);
});
test('history ignores unfinished sets and retains effort across all working sets',()=>{
  const previous=lastLoad([{dateISO:'2026-12-15',entries:[{exerciseId:'a',sets:[
    {done:true,weightKg:8,effort:{rir:1}},{done:true,weightKg:7},{done:false,weightKg:9}]}]}],'a');
  assert.equal(previous.weightKg,7);
  assert.equal(previous.highEffort,true);
});

test('short dumbbell handles require plates and registration suggestions are valid',()=>{
  const name='barras curtas pra montar halteres';
  const pair={id:'pair',name,quantity:2};
  assert.equal(equipmentKey(name),'halter');
  assert.equal(equipmentKey('2 barras curtas para montar halteres'),'halter');
  assert.equal(hasDumbbellPair([pair]),false);
  assert.equal(hasDumbbellPair([pair,{id:'plates',name:'Anilhas',quantity:4}]),true);
  assert.equal(suggestEquipment(name)[0],'Barras para montar halteres');
  assert(suggestEquipment('barras curt').includes('Barras para montar halteres'));
  for(const en of [true,false])for(const {label} of equipmentNames(en))assert(recognizedEquipment(label),label);
});
