import type { Exercise, MuscleGroup } from '@forja/core';
import { movementFamilyFor } from '../../../../packages/core/src/coach-movements.ts';

// Count the same movement the same way across venues. Limit corrections to
// built-in rows. Secondary participation is not another primary working set.
export function catalogMuscles(exercise: Exercise): Exercise {
  if (!exercise || exercise.custom) return exercise;
  let primary = exercise.primaryMuscle;
  let secondary: MuscleGroup[] | undefined;
  if (exercise.id === 'agachamento-summo' || exercise.id === 'home-sumo-squat') {
    primary = 'quads';
    secondary = ['glutes'];
  } else if (exercise.id === 'ds-0085' || exercise.id === 'ds-1459') {
    primary = 'hamstrings';
    secondary = ['glutes'];
  } else if (exercise.id === 'ds-1409') {
    secondary = ['hamstrings'];
  } else if (exercise.id.startsWith('ds-')) {
    const family = movementFamilyFor(exercise);
    if (family === 'calf-raise' || family === 'wrist-extension' || family === 'wrist-flexion'
        || family === 'triceps-extension') secondary = [];
    if (family === 'lateral-raise') secondary = exercise.secondaryMuscles.filter(group => group === 'traps');
  }
  if (!secondary || (primary === exercise.primaryMuscle && secondary.join() === exercise.secondaryMuscles.join())) return exercise;
  return { ...exercise, primaryMuscle: primary, secondaryMuscles: secondary };
}
