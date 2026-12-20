import { coachName } from './coach-names';
import { t } from './i18n';
import { UiError } from './ui-error';
import { syncWrite } from '../db/sync-write';
/**
 * plan-share.ts — G6: Exportar, importar e imprimir o plano semanal.
 *
 * Plano com categorias, rotinas, agenda e ciclo opcional desde a versão 2.
 * Inclui definições mínimas dos exercícios referenciados, sem mídia ou notas pessoais.
 *
 * Formato do arquivo:
 * { _meta: { app:'forja', kind:'plan', version:2, exportedAt:ISO },
 *   categories: Category[], routines: Routine[], weekPlan: WeekPlanRow[] }
 */

import type { Category, Exercise, Routine } from '@forja/core';
import type { WeekPlanRow } from '../db/db';
import { db } from '../db/db';
import { updateSettings, upsertCategory, upsertExercise, upsertRoutine, setWeekday } from '../db/repo';
import { isBackupCategory, isBackupExercise, isBackupRoutine, isBackupWeekday } from './backup';

// ---------------------------------------------------------------------------
// Formato do arquivo de plano
// ---------------------------------------------------------------------------

const PLAN_APP = 'forja';
const PLAN_KIND = 'plan';
const PLAN_VERSION = 2;

interface PlanMeta {
  app: typeof PLAN_APP;
  kind: typeof PLAN_KIND;
  version: typeof PLAN_VERSION;
  exportedAt: string;
}

interface SharedCycle {
  cycleStart: string;
  cycleWeeks: number;
  cycleRoutineIds: string[];
}

function readCycle(value: unknown, routines: Routine[]): SharedCycle | undefined {
  if (value === undefined) return;
  const { cycleStart, cycleWeeks, cycleRoutineIds } = (value ?? {}) as Partial<SharedCycle>;
  const ids = new Set(routines.filter(r => r.trainingPhase !== undefined).map(r => r.id));
  const start = typeof cycleStart === 'string' ? new Date(cycleStart + 'T00:00:00Z') : undefined;
  if (typeof cycleStart !== 'string' || !start || !Number.isFinite(start.getTime()) ||
      start.toISOString().slice(0,10) !== cycleStart ||
      typeof cycleWeeks !== 'number' || ![4,5,6,7,8,10,12].includes(cycleWeeks) ||
      !Array.isArray(cycleRoutineIds) || !cycleRoutineIds.length ||
      new Set(cycleRoutineIds).size !== cycleRoutineIds.length ||
      cycleRoutineIds.some(id => !ids.has(id))) throw new UiError('file.planRows');
  // Never pass arbitrary fields from a file into settings.
  return { cycleStart, cycleWeeks, cycleRoutineIds };
}

interface PlanFile {
  cycle?: SharedCycle;
  _meta: PlanMeta;
  categories: Category[];
  routines: Routine[];
  weekPlan: WeekPlanRow[];
  exercises: Exercise[];
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export interface ShareOptions { notes?:boolean; all?:boolean }

export function shareSelection(options:ShareOptions={}){
  return db.transaction('r',[db.categories,db.routines,db.weekPlan,db.settings],async()=>{
    const [categories,routines,weekPlan]=await Promise.all([
      db.categories.orderBy('order').toArray(),db.routines.orderBy('order').toArray(),db.weekPlan.toArray()
    ]);
    const scheduled=new Set(weekPlan.map(row=>row.routineId));
    const selected=routines.filter(r=>options.all||scheduled.has(r.id)).map(r=>options.notes?r:{
      ...r,note:undefined,exercises:r.exercises.map(ex=>({...ex,note:undefined}))
    });
    const used=new Set(selected.map(r=>r.categoryId));
    const settings = await db.settings.get('app');
    const included = new Set(selected.filter(r => r.trainingPhase !== undefined).map(r => r.id));
    const cycleRoutineIds = settings?.cycleRoutineIds?.filter(id => included.has(id));
    const cycle = settings?.cycleStart && settings.cycleWeeks && cycleRoutineIds?.length
      ? readCycle({cycleStart:settings.cycleStart,cycleWeeks:settings.cycleWeeks,cycleRoutineIds},selected)
      : undefined;
    return {categories:categories.filter(c=>used.has(c.id)),routines:selected,weekPlan,cycle};
  });
}

export async function exportPlan(options:ShareOptions={}): Promise<string> {
  const {categories,routines,weekPlan,cycle}=await shareSelection(options);
  const exerciseIds = [...new Set(routines.flatMap((routine) => routine.exercises.map((entry) => entry.exerciseId)))];
  const exercises = (await db.exercises.bulkGet(exerciseIds)).flatMap((exercise) => exercise === undefined ? [] : [{
    id: exercise.id,
    name: exercise.name,
    mode: exercise.mode,
    primaryMuscle: exercise.primaryMuscle,
    secondaryMuscles: exercise.secondaryMuscles,
    equipment: exercise.equipment,
    demo: { kind: 'none' } as const,
    custom: exercise.custom,
  }]);
  if (exercises.length !== exerciseIds.length) {
    throw new UiError('file.planMissingExercises');
  }

  const plan: PlanFile = {
    _meta: {
      app: PLAN_APP,
      kind: PLAN_KIND,
      version: PLAN_VERSION,
      exportedAt: new Date().toISOString(),
    },
    categories,
    routines,
    weekPlan,
    exercises,
    cycle,
  };

  return JSON.stringify(plan, null, 2);
}

/** Dispara download de `forja-plano-AAAA-MM-DD.json`. */
export async function downloadPlan(options:ShareOptions={}): Promise<void> {
  const json = await exportPlan(options);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `forja-plano-${dateStr}.json`;

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export interface PlanImportCounts {
  categories: number;
  routines: number;
  weekPlan: number;
  preservedDays: number;
  cycleStatus: 'none' | 'restored' | 'preserved';
}

export function parsePlan(json: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json) as unknown;
  } catch {
    throw new UiError('file.planJson');
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('_meta' in parsed)
  ) {
    throw new UiError('file.planShape');
  }

  const file = parsed as { _meta: { app?: unknown; kind?: unknown; version?: unknown }; categories?: unknown;
    routines?: unknown; weekPlan?: unknown; exercises?: unknown; cycle?: unknown };
  const meta = file._meta;
  if (meta?.app !== PLAN_APP || meta.kind !== PLAN_KIND || (meta.version !== 1 && meta.version !== PLAN_VERSION)) {
    throw new UiError('file.planApp');
  }
  const rawExercises = meta.version === 1 ? [] : file.exercises;
  if (!Array.isArray(file.categories) || !file.categories.every(isBackupCategory)
    || !Array.isArray(file.routines) || !file.routines.every(isBackupRoutine)
    || !Array.isArray(file.weekPlan) || !file.weekPlan.every(isBackupWeekday)
    || !Array.isArray(rawExercises) || !rawExercises.every(isBackupExercise)) {
    throw new UiError('file.planRows');
  }

  const categories = file.categories as Category[];
  const routines = file.routines as Routine[];
  const weekPlanRows = file.weekPlan as WeekPlanRow[];
  const exercises = rawExercises as Exercise[];
  if (new Set(routines.map(r => r.id)).size !== routines.length ||
      new Set(weekPlanRows.map(row => row.weekday)).size !== weekPlanRows.length) throw new UiError('file.planRows');
  const cycle = meta.version === PLAN_VERSION ? readCycle(file.cycle,routines) : undefined;
  return { categories, routines, weekPlanRows, exercises, cycle };
}

export async function importPlan(json: string, replaceDays = false): Promise<PlanImportCounts> {
  const { categories, routines, weekPlanRows, exercises, cycle } = parsePlan(json);
  return syncWrite(['categories', 'exercises', 'routines', 'weekPlan', 'settings'], async () => {
    const allExerciseIds = new Set<string>([...await db.exercises.toCollection().primaryKeys(), ...exercises.map((ex) => ex.id)]);
    const categoryIds = new Set<string>([...await db.categories.toCollection().primaryKeys(), ...categories.map((cat) => cat.id)]);
    const routineIds = new Set<string>([...await db.routines.toCollection().primaryKeys(), ...routines.map((routine) => routine.id)]);
    if (routines.some((routine) => !categoryIds.has(routine.categoryId)
      || routine.exercises.some((entry) => !allExerciseIds.has(entry.exerciseId)))
      || weekPlanRows.some((row) => row.routineId !== null && !routineIds.has(row.routineId))) {
      throw new UiError('file.planReference');
    }

    for (const ex of exercises) {
      if (await db.exercises.get(ex.id) === undefined) await upsertExercise({ ...ex, demo: { kind: 'none' }, note: undefined });
    }
    for (const cat of categories) {
      if (await db.categories.get(cat.id) === undefined) await upsertCategory(cat);
    }
    const remapped = new Map<string, string>();
    for (const routine of routines) {
      const existing = await db.routines.get(routine.id);
      if (existing === undefined) {
        await upsertRoutine(routine);
      } else if (existing.trainingVenue!==routine.trainingVenue||existing.trainingGoal!==routine.trainingGoal||existing.trainingRole!==routine.trainingRole||existing.trainingPhase!==routine.trainingPhase
        || existing.name !== routine.name || existing.categoryId !== routine.categoryId
        || existing.note !== routine.note || JSON.stringify(existing.exercises) !== JSON.stringify(routine.exercises)) {
        const copies = await db.routines.where('categoryId').equals(routine.categoryId).toArray();
        const copy = copies.find((item) => item.trainingVenue===routine.trainingVenue&&item.trainingGoal===routine.trainingGoal&&item.trainingRole===routine.trainingRole
          && item.trainingPhase===routine.trainingPhase&&item.name === routine.name && item.note === routine.note
          && JSON.stringify(item.exercises) === JSON.stringify(routine.exercises))
          ?? await upsertRoutine({ ...routine, id: undefined });
        remapped.set(routine.id, copy.id);
      }
    }
    let preservedDays = 0;
    for (const row of weekPlanRows) {
      const routineId = row.routineId === null ? null : remapped.get(row.routineId) ?? row.routineId;
      const existing = await db.weekPlan.get(row.weekday);
      if (existing?.routineId && existing.routineId !== routineId && !replaceDays) {
        preservedDays++;
        continue;
      }
      await setWeekday(row.weekday, routineId);
    }
    let cycleStatus: PlanImportCounts['cycleStatus'] = 'none';
    if (cycle) {
      const settings = await db.settings.get('app');
      const cycleRoutineIds = cycle.cycleRoutineIds.map(id => remapped.get(id) ?? id);
      const existingCycle = settings?.cycleStart && settings.cycleWeeks;
      if (!replaceDays && (preservedDays > 0 || existingCycle)) {
        cycleStatus = 'preserved';
      } else {
        await updateSettings({ ...cycle, cycleRoutineIds });
        cycleStatus = 'restored';
      }
    }
    return { categories: categories.length, routines: routines.length, weekPlan: weekPlanRows.length - preservedDays, preservedDays, cycleStatus };
  });
}

// ---------------------------------------------------------------------------
// Print → PDF
// ---------------------------------------------------------------------------

const DAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Print the same selection in place. Desktop blocks child windows. */
export async function printPlan(options:ShareOptions={}): Promise<void> {
  const {categories,routines,weekPlan:weekPlanRows}=await shareSelection(options);
  const settings=await db.settings.get('app');

  // Busca exercícios referenciados nas rotinas
  const exIds = new Set<string>();
  for (const rot of routines) {
    for (const re of rot.exercises) {
      exIds.add(re.exerciseId);
    }
  }
  const exercises = await db.exercises
    .where('id')
    .anyOf(Array.from(exIds))
    .toArray();
  const exMap = new Map(exercises.map((e) => [e.id, e]));

  // Mapa weekday → routineId
  const weekMap = new Map<number, string | null>();
  for (const row of weekPlanRows) {
    weekMap.set(row.weekday, row.routineId ?? null);
  }

  // Mapa routineId → Routine
  const routineMap = new Map(routines.map((r) => [r.id, r]));

  // Monta o HTML do plano
  const lang = settings?.lang ?? 'pt';
  const label = (key: string, values?: (string | number)[]) => escHtml(t(key, lang, values));
  const locale = lang === 'en' ? 'en' : 'pt-BR';
  const semana = DAY_LABELS.map((_, i) => {
    const dayLabel = label('wd.full.' + i);
    const routineId = weekMap.get(i) ?? null;
    if (routineId === null) {
      return `<tr><td class="day">${dayLabel}</td><td class="routine-name muted">${label('tg.rest')}</td></tr>`;
    }
    const rot = routineMap.get(routineId);
    if (rot === undefined) {
      return `<tr><td class="day">${dayLabel}</td><td class="routine-name muted">—</td></tr>`;
    }
    return `<tr><td class="day">${dayLabel}</td><td class="routine-name">${escHtml(rot.name)}</td></tr>`;
  }).join('\n');

  const catSections = categories.map((cat) => {
    const catRoutines = routines.filter((r) => r.categoryId === cat.id);
    if (catRoutines.length === 0) return '';

    const rotHtml = catRoutines.map((rot) => {
      const exRows = rot.exercises.map((re) => {
        const ex = exMap.get(re.exerciseId);
        const exName = ex ? coachName(ex,settings?.lang==='en') : re.exerciseId;
        const repsLabel = re.targetReps !== undefined
          ? re.targetReps
          : re.targetSec !== undefined
          ? `${re.targetSec}s`
          : '—';
        return `<tr>
          <td class="ex-name">${escHtml(exName)}${re.note?' · '+escHtml(re.note):''}</td>
          <td class="ex-sets">${re.sets}×</td>
          <td class="ex-reps">${escHtml(repsLabel)}</td>
        </tr>`;
      }).join('\n');

      return `<div class="routine-block">
        <h3 class="routine-title">${escHtml(rot.name)}</h3>
        ${rot.note ? `<p class="routine-note">${escHtml(rot.note)}</p>` : ''}
        <table class="ex-table">
          <thead><tr><th>${label('ui.exercise')}</th><th>${label('hist.workSets')}</th><th>${label('file.printReps')}</th></tr></thead>
          <tbody>${exRows}</tbody>
        </table>
      </div>`;
    }).join('\n');

    return `<section class="cat-section">
      <h2 class="cat-title" style="border-left: 4px solid ${/^#[a-f0-9]{3,8}$/i.test(cat.color)?cat.color:"#333"}">
        ${cat.icon ? escHtml(cat.icon) + ' ' : ''}${escHtml(cat.name)}
      </h2>
      ${rotHtml}
    </section>`;
  }).join('\n');

  const dateStr = new Date().toLocaleDateString(locale);

  const html = `<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
  :host {
    font-family: system-ui, -apple-system, sans-serif;
    font-size: 13px;
    color: #111;
    background: #fff;
    padding: 24px;
  }
  .header { margin-bottom: 20px; border-bottom: 2px solid #111; padding-bottom: 10px; }
  .header h1 { font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
  .header .subtitle { font-size: 12px; color: #666; margin-top: 4px; }
  .week-section { margin-bottom: 24px; }
  .week-section h2 { font-size: 14px; font-weight: 700; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.05em; color: #444; }
  .week-table { width: 100%; border-collapse: collapse; }
  .week-table td { padding: 6px 8px; border-bottom: 1px solid #e5e5e5; }
  .week-table .day { font-weight: 700; width: 60px; }
  .week-table .routine-name { }
  .week-table .muted { color: #999; }
  .cat-section { margin-bottom: 24px; break-inside: avoid; }
  .cat-title { font-size: 15px; font-weight: 700; padding-left: 10px; margin-bottom: 12px; }
  .routine-block { margin-bottom: 16px; padding-left: 14px; break-inside: avoid; }
  .routine-title { font-size: 13px; font-weight: 700; margin-bottom: 4px; color: #333; }
  .routine-note { font-size: 11px; color: #777; margin-bottom: 6px; font-style: italic; }
  .ex-table { width: 100%; border-collapse: collapse; font-size: 12px; }
  .ex-table th { text-align: left; font-weight: 600; color: #666; padding: 3px 6px 3px 0; border-bottom: 1px solid #ddd; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
  .ex-table td { padding: 4px 6px 4px 0; border-bottom: 1px solid #f0f0f0; }
  .ex-table .ex-sets, .ex-table .ex-reps { text-align: right; width: 70px; color: #444; }
</style>
<div class="header">
  <h1>Forja · ${label('file.printTitle')}</h1>
  <div class="subtitle">${label('file.printDate', [dateStr])}</div>
</div>

<div class="week-section">
  <h2>${label('home.yourWeek')}</h2>
  <table class="week-table"><tbody>${semana}</tbody></table>
</div>

${catSections}`;
  document.getElementById('forja-print')?.remove();
  const sheet=document.createElement('section');
  sheet.id='forja-print';
  sheet.attachShadow({mode:'closed'}).innerHTML=html;
  document.body.appendChild(sheet);
  window.addEventListener('afterprint',()=>sheet.remove(),{once:true});
  try { window.print(); } catch {sheet.remove();throw new UiError('file.printWindow')}
}

// ---------------------------------------------------------------------------
// Utilitário
// ---------------------------------------------------------------------------

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
