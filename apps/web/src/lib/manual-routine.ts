import type { Weekday } from '@forja/core';
import { db } from '../db/db';
import { setWeekday, upsertRoutine } from '../db/repo';
import { syncWrite } from '../db/sync-write';
import { agendaTables, checkpoint } from './agenda-versions';
import { UiError } from './ui-error';

// Recheck inside the same transaction. Another tab or a sync may have used a free day.
export function saveManualRoutine(draft: Parameters<typeof upsertRoutine>[0], days: ReadonlySet<Weekday>) {
  return syncWrite(agendaTables, async () => {
    if (!await db.categories.get(draft.categoryId)) throw new UiError('ui.chooseCategory');
    const exercises = await db.exercises.bulkGet(draft.exercises.map(e => e.exerciseId));
    if (!exercises.length || exercises.some(exercise => !exercise)) throw new UiError('ui.checkRoutine');
    if (days.size) {
      const rows = await db.weekPlan.bulkGet([...days]);
      if (rows.some(row => row?.routineId)) throw new UiError('manual.dayTaken');
      await checkpoint();
    }
    const routine = await upsertRoutine(draft, { mustExist: draft.id !== undefined });
    for (const day of days) await setWeekday(day, routine.id);
    return routine;
  });
}
