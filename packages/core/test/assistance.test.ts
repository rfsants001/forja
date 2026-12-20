import { describe, expect, it } from 'vitest';
import { detectPRs, isCounterweight, nextPrescription, readSession } from '../src/index.js';
import type { RoutineExercise, WorkoutEntry, WorkoutLog } from '../src/index.js';

function trial(id: string, weights: number[], reps: number[], target?: number) {
  const config: RoutineExercise = { exerciseId: id, progression: 'double', targetReps: '7–9', sets: 2, restSec: 120 };
  const entry: WorkoutEntry = {
    exerciseId: id, target: { sets: 2, policy: 'double', reps: '7', weightKg: target },
    sets: weights.map((weightKg, i) => ({ done: true, weightKg, reps: reps[i] })),
  };
  const log: WorkoutLog = { id: 'log', routineId: 'A', dateISO: '2026-12-16', createdAt: 1, entries: [entry] };
  const next = nextPrescription({ config, workouts: [log], routineId: 'A' });
  return { next, entry, log };
}

describe('manual first session and assisted machines', () => {
  it('uses consistent work without altering the original target', () => {
    const { next, entry } = trial('home-supine-floor-press', [10,10], [7,7]);
    expect(next.reps).toBe(8);
    expect(entry.target.weightKg).toBeUndefined();
    expect(trial('bench', [10,10], [9,9]).next.weightKg).toBe(12.5);
    expect(trial('bench', [10,11], [9,9]).next.kind).toBe('prefill');
    expect(trial('bench', [10], [9]).next.kind).toBe('prefill');
  });
  it('reduces assistance only when all sets hit the top at the same weight', () => {
    for (const id of ['ds-0015','ds-0017','ds-0572','ds-1432','ds-0019','ds-1431','ds-0009','ds-2364']) {
      expect(isCounterweight(id)).toBe(true);
      expect(trial(id,[10,10],[9,9],10).next.weightKg).toBe(7.5);
      expect(trial(id,[1,1],[9,9],1).next.weightKg).toBe(0);
      expect(trial(id,[0,0],[9,9],0).next.weightKg).toBe(0);
      expect(trial(id,[10,10],[7,9],10).next.weightKg).toBe(10);
      expect(readSession(trial(id,[10,12],[9,9],10).entry).hit).toBe(false);
      expect(readSession(trial(id,[8,8],[9,9],10).entry).hit).toBe(true);
      expect(detectPRs(trial(id,[12,12],[9,9]).entry,[trial(id,[8,8],[7,7]).log])).toEqual([]);
    }
    expect(isCounterweight('ds-0970')).toBe(false);
  });
});
