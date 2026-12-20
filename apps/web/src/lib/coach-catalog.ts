import { hasCoachLabel } from './coach-names.ts';
import { catalogMuscles } from './catalog-muscles.ts';
import type { EquipmentItem, Exercise, MuscleGroup } from '@forja/core';
import { allowsCoachRole, movementIdentity } from '../../../../packages/core/src/coach-movements.ts';
import { isCoachWorkingExercise } from '../../../../packages/core/src/coach-exercises.ts';
import type { PlanFocus, PlanVenue } from './coach-plan.ts';
import { equipmentKey, exerciseRequirements, hasDumbbellPair, inventoryKeys, supportsEquipment } from './equipment.ts';
import { normalizeExName } from './normalize.ts';
import { movementFamily, resistance } from './coach-movements.ts';
import { canPlanAtHome, homeMovements, needsDumbbellPair } from './home-exercises.ts';

export type PlanDayRole = 'upper' | 'lower' | 'full' | 'push' | 'pull' | 'legs' | 'cardio';
export const matchesPlanRole = (exercise: Exercise, role: PlanDayRole) => allowsCoachRole(exercise, role);

const lower = new Set<MuscleGroup>(['quads', 'hamstrings', 'glutes', 'calves']);
const upper = new Set<MuscleGroup>(['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'traps', 'lats']);

export function eligiblePlanExercises(catalog: readonly Exercise[], equipment: readonly EquipmentItem[], focus: PlanFocus, _useInventory: boolean, venue: PlanVenue, level?: string) {
  const available = inventoryKeys(equipment.map(({ name }) => name));
  const dumbbellPair = hasDumbbellPair(equipment);
  const list = venue === 'home' ? new Map([...homeMovements, ...catalog.map((exercise) => [exercise.id, exercise] as const)]) : catalog;
  const eligible = [...list.values()].map(catalogMuscles).filter((exercise) => {
    if(venue==='gym'&&homeMovements.has(exercise.id))return false;
    // Partner-assisted drills cannot be inferred from a gym membership.
    if (!exercise.custom && ['ds-0012','ds-0014','ds-0018'].includes(exercise.id)) return false;
    const muscle = exercise.primaryMuscle;
    if (exercise.mode !== 'reps' || muscle === 'other' || muscle === 'cardio') return false;
    if (!isCoachWorkingExercise(exercise, level)) return false;
    if (focus === 'lower' && !lower.has(muscle)) return false;
    if (focus === 'upper' && !upper.has(muscle)) return false;
    if (venue==='gym') return true;
    const requirements = exerciseRequirements(exercise);
    return canPlanAtHome(exercise, requirements, available) && supportsEquipment(requirements, available)
      && (dumbbellPair || !needsDumbbellPair(exercise, requirements));
  });
  if (venue !== 'home' || !level || level === 'beginner') return eligible;
  // Past beginner, unloaded regressions only fill a pattern when no loaded variant of it is available.
  const loadedFamilies = new Set(eligible.filter((exercise) => resistance(exercise) !== 'peso corporal')
    .map(movementFamily).filter(Boolean));
  // A held plate caps the load at one plate; a dumbbell or bar version of the same pattern supersedes it.
  const heavyFamilies = new Set(eligible.filter((exercise) => !lightResistance.has(resistance(exercise)))
    .map(movementFamily).filter(Boolean));
  return eligible.filter((exercise) => {
    if (easierVariant(exercise)) return false;
    const family = movementFamily(exercise);
    if (unloadedRegressions.has(exercise.id) && family && loadedFamilies.has(family)) return false;
    return !(heldPlateVariants.has(exercise.id) && family && heavyFamilies.has(family));
  });
}

const unloadedRegressions = new Set(['home-air-squat', 'home-reverse-lunge', 'home-glute-bridge']);
const heldPlateVariants = new Set(['home-plate-squat']);
const lightResistance = new Set(['peso corporal', 'anilha', 'elastica']);
/** Wall and kneeling push-ups are regressions of the floor push-up that is always available. */
function easierVariant(exercise: Exercise) {
  const name = normalizeExName(exercise.name);
  return exercise.id === 'home-wall-pushup' || (/\b(pushups?|push ups?|flexao)\b/.test(name)
    && /\b(wall|parede|on knees?|kneeling|ajoelhad[oa]|joelhos)\b/.test(name));
}

export function planCandidates(eligible: readonly Exercise[], equipment: string[], previousNames: string[], retainIds: ReadonlySet<string> = new Set(), preferHome = false) {
  const previous = new Set(previousNames.map(normalizeExName));
  const rank = (exercise: Exercise) => 4 * Number(previous.has(normalizeExName(exercise.name)))
    // At home, loaded variants of registered equipment lead; vetted unloaded drills come next.
    + (preferHome ? (resistance(exercise) !== 'peso corporal' ? 3 : homeMovements.has(exercise.id) ? 1 : 0) : 0)
    + 2 * Number(Boolean(movementFamily(exercise))) + Number(exercise.demo.kind === 'asset');
  const sorted = eligible.filter(hasCoachLabel).sort((a, b) => rank(b) - rank(a));
  const picked = new Map<string, Exercise>(eligible.filter(({ id }) => retainIds.has(id)).map((exercise) => [exercise.id, exercise]));
  const identities = new Set([...picked.values()].map(exercise => movementIdentity({ ...exercise, family: movementFamily(exercise), resistance: resistance(exercise) })));
  function add(exercise: Exercise) {
    const key = movementIdentity({ ...exercise, family: movementFamily(exercise), resistance: resistance(exercise) });
    if (identities.has(key)) return false;
    picked.set(exercise.id, exercise);
    identities.add(key);
    return true;
  }
  // Reserve standard presses before the catalog caps. Deduplication merges aliases.
  if(!preferHome){
    for(const id of ['ds-0577','ds-0576','supino-reto-barra','ds-0025','supino-halter','ds-0289']){
      const item=eligible.find(e=>e.id===id);
      if(item)add(item);
    }
  }
  for (const key of new Set(equipment.map(equipmentKey))) {
    const item = sorted.find((exercise) => exerciseRequirements(exercise).includes(key));
    if (item) add(item);
  }
  // Keep both wrist directions in the limited candidate set, including an
  // actual change of implement for a third gym day.
  if (!preferHome) {
    for (const id of ['ds-0126', 'ds-0082', 'ds-0247', 'ds-0210', 'ds-0401', 'ds-0385']) {
      const exercise = eligible.find(item => item.id === id);
      if (exercise && picked.size < 50) add(exercise);
    }
  }
  const groups = new Set<string>();
  for (const exercise of sorted) {
    const family = movementFamily(exercise);
    if (!family || groups.has(family)) continue;
    add(exercise);
    groups.add(family);
  }
  if(!preferHome){
    for(const family of ['row','overhead-press','vertical-pull','squat','triceps-extension','biceps-curl']){
      for(const tool of ['maquina','barra reta','halter','polia']){
        const ex=sorted.find(e=>movementFamily(e)===family&&resistance(e)===tool);
        if(ex&&picked.size<52)add(ex);
      }
    }
  }
  const counts = new Map<MuscleGroup, number>();
  for (const exercise of sorted) {
    const count = counts.get(exercise.primaryMuscle) ?? 0;
    if (count >= 8 || picked.has(exercise.id)) continue;
    if (!add(exercise)) continue;
    counts.set(exercise.primaryMuscle, count + 1);
  }
  return [...picked.values()].slice(0, 60).map((exercise) => ({
    id: exercise.id, name: exercise.name, muscle: exercise.primaryMuscle, family: movementFamily(exercise),
    resistance: resistance(exercise),
  }));
}
