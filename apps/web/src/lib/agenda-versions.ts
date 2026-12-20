import { db, uid, type AgendaVersion } from '../db/db';
import { getSettings, setWeekday, updateSettings, upsertRoutine } from '../db/repo';
import { syncWrite } from '../db/sync-write';
import { anyWorkout } from './training-profiles';
import { weekdayOrder } from './weekdays';

export const agendaTables=['routines','categories','exercises','settings','weekPlan','agendaVersions'] as const;

export async function readAgenda(){
  const days=await db.weekPlan.toArray();
  const ids=[...new Set(days.flatMap(d=>d.routineId?[d.routineId]:[]))];
  const routines=(await db.routines.bulkGet(ids)).flatMap(r=>r?[r]:[]);
  const {cycleStart,cycleWeeks,cycleRoutineIds}=await getSettings();
  return {days,routines,cycle:{cycleStart,cycleWeeks,cycleRoutineIds}};
}

export async function checkpoint(){
  const agenda=await readAgenda();
  // Keep undo/redo deterministic even if two saves share a timestamp.
  const previous=await db.agendaVersions.orderBy('at').last();
  const at=Math.max(Date.now(),(previous?.at??0)+1);
  await db.agendaVersions.add({...agenda,id:uid('week_'),at});
  const stale=await db.agendaVersions.orderBy('at').reverse().offset(10).primaryKeys();
  await db.agendaVersions.bulkDelete(stale);
}

export function restoreAgenda(version:AgendaVersion){
  return syncWrite(agendaTables,async()=>{
    if(anyWorkout()||!(await db.agendaVersions.get(version.id)))throw new Error('STALE_AGENDA');
    await checkpoint();
    const ids=new Map<string,string>();
    for(const routine of version.routines){
      const existing=await db.routines.get(routine.id);
      if(!await db.categories.get(routine.categoryId)||
        (await db.exercises.bulkGet(routine.exercises.map(ex=>ex.exerciseId))).some(e=>!e))throw new Error('MISSING_ITEMS');
      // A later edit to an old routine must survive the restoration.
      const next=existing&&JSON.stringify(existing)===JSON.stringify(routine)?existing:
        await upsertRoutine({...routine,id:undefined,createdAt:undefined});
      ids.set(routine.id,next.id);
    }
    for(const day of weekdayOrder){
      const old=version.days.find(d=>d.weekday===day)?.routineId;
      if(old&&!ids.has(old))throw new Error('MISSING_ROUTINE');
      await setWeekday(day,old?ids.get(old)!:null);
    }
    await updateSettings({...version.cycle,cycleRoutineIds:version.cycle.cycleRoutineIds?.flatMap(id=>ids.get(id)??[])});
  });
}
