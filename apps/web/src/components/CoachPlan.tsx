import { FirstTip } from './Learning';
import { dismissTips } from '../lib/onboarding';
import { PlanWizard, VenueTiles } from './PlanWizard';
import { readDraft, type PlanDraft } from '../lib/plan-draft';
import { TrainingChoice, TrainingBadge } from './TrainingChoice';
import { trainingStats, sharedStats, adaptDraft } from '../lib/training-memory';
import { goalRanges, type TrainingRole, roleFocus } from '@forja/core';
import { targetRange } from '../lib/coach-plan';
import { WeekDiff } from './WeekDiff';
import { PlateOrder } from './PlateOrder';
import { groupDays, reviewWeek, editedPlan, type Day as PlanDayEntry } from '../lib/week-review';
import { PlanPreferences } from './PlanPreferences';
import { agendaTables, checkpoint } from '../lib/agenda-versions';
import { WeeklyVolume } from './WeeklyVolume';
import { groups, exposure, targets, type Group, type Frequency } from '../lib/weekly-extras';
import { currentProfile } from '../lib/training-profiles';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Exercise, Settings, Weekday, WorkoutLog } from '@forja/core';
import { db } from '../db/db';
import { setWeekday } from '../db/repo';
import { syncWrite } from '../db/sync-write';
import { PortablePlanImport } from './PortablePlanImport';
import { weekdayOrder as WEEKDAY_ORDER } from '../lib/weekdays';
import { eligiblePlanExercises, planCandidates, saveCoachPlan, usesExternalLoad, trainingLevelCounts, type TrainingLevel, type CoachPlanResult, type PlanFocus, type PlanGoal, type PlanVenue } from '../lib/coach-plan';
import { updateSettings } from '../db/repo';
import { toISO } from '@forja/core';
import { movementFamily, planAlternatives, gymAlternatives } from '../lib/coach-movements';
import { cardioExercises } from '../lib/coach-cardio';
import { equipmentItems, inventoryKeys, supportsEquipment } from '../lib/equipment';
import type { CoachReference } from '../lib/coach-reference';
import { matchesPlanRole, type PlanDayRole } from '../lib/coach-catalog';
import { CoachReferencePicker } from './CoachReferencePicker';
import { WeekdayPicker } from './WeekdayPicker';
import { useT } from '../lib/i18n';
import { muscleLabelI18n } from '../lib/labels';
import { post, SyncError } from '../lib/sync-client';
import { syncMessage } from '../pages/Dispositivos';

interface Props {
  exercises: Exercise[] | undefined;
  workouts: WorkoutLog[] | undefined;
  settings: Settings | undefined;
  model: string;
  destination?: string;
  provider?: string;
  /** Display name of an external subscription engine (Codex, Claude); absent for local engines. */
  external?: string;
}

type PlanMode = 'reference' | 'split' | 'port';
type SplitKind = 'upper-lower' | 'upper-lower-cardio' | 'full-body' | 'push-pull-legs' | 'ppl-upper-lower';
type DayRole = PlanDayRole;

const SPLIT_ROLES: Record<SplitKind, DayRole[]> = {
  'upper-lower': ['upper', 'lower'],
  'upper-lower-cardio': ['upper', 'lower', 'cardio'],
  'full-body': ['full'],
  'ppl-upper-lower': ['push','pull','legs','upper','lower'],
  'push-pull-legs': ['push', 'pull', 'legs'],
};

const dayRoles: DayRole[] = ['full', 'upper', 'lower', 'push', 'pull', 'legs', 'cardio'];

// Which backend focus to send per role.
const ROLE_FOCUS: Record<DayRole, PlanFocus> = {
  upper: 'upper',
  lower: 'lower',
  full:  'full',
  push:  'upper',
  pull:  'upper',
  legs:  'lower',
  cardio: 'full', // unused for cardio days
};

import { coachName, hasCoachLabel } from '../lib/coach-names';
import { lastLoad } from '../lib/home-load';
import { homeMovements } from '../lib/home-exercises';
import { effortNote } from '../lib/training-cycle';
import { LoadChoices } from './LoadChoices';
import { CyclePreview } from './CyclePreview';

const timedCore=['home-plank','home-side-plank'].map(id=>homeMovements.get(id)!);
export function CoachPlan({ exercises, workouts, settings, model, destination, provider, external }: Props) {
  const t = useT();
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []);

  // Shared fields
  const [goal, setGoal] = useState<PlanGoal>('strength');
  const [roleChoice,setRoleChoice]=useState<TrainingRole>('full');
  const focus=roleFocus[roleChoice];
  const structured=goal==='strength'||goal==='hybrid'||goal==='endurance';
  const [progress,setProgress]=useState(true);
  const [cycle,setCycle]=useState(0);
  const [light,setLight]=useState(false);
  const [checkIn,setCheckIn]=useState('normal');
  const repCeiling=goalRanges[goal][1];
  const [minutes, setMinutes] = useState(40);
  const [venue, setVenue] = useState<PlanVenue>(()=>currentProfile().venue);
  useEffect(()=>{
    let previous=currentProfile().venue;
    const update=()=>{
      const next=currentProfile().venue;
      if(next===previous)return;
      previous=next;
      request.current?.abort();
      setVenue(next);
      resetPreview();
      resetMultiPreview();
    };
    window.addEventListener('storage',update);
    return ()=>window.removeEventListener('storage',update);
  },[]);
  const [trainingLevel, setTrainingLevel] = useState<TrainingLevel>('beginner');
  const exerciseCount = trainingLevelCounts[trainingLevel];

  // Reference / import mode
  const [reference, setReference] = useState<CoachReference>();
  const [dayItems, setDayItems] = useState<CoachReference[]>([]);
  const [readingReference, setReadingReference] = useState(false);
  const [manualDays,setManualDays]=useState(false);
  const [memoryPending,setMemoryPending]=useState<Partial<Settings>>({});
  const [selectedGroups,setGroups]=useState<Group[]>([]);
  const [frequency,setFrequency]=useState<Frequency>('daily');
  const groupLabel=(g:Group)=>({biceps:english?'Biceps':'Bíceps',triceps:english?'Triceps':'Tríceps',forearms:english?'Forearms':'Antebraços',abs:english?'Abs':'Abdômen',calves:english?'Calves':'Panturrilhas'})[g];
  const [separateCardio,setSeparateCardio]=useState(true);
  const [dailyCardio,setDailyCardio]=useState(false);
  const [customId,setCustomId]=useState('');
  const automaticRole=!manualDays;
  const [sourceDays, setSourceDays] = useState<Partial<Record<Weekday, { key: string; role?: DayRole }>>>({});

  // Single-day generate result
  const [result, setResult] = useState<CoachPlanResult>();
  const [categoryId, setCategoryId] = useState('');
  const [savedId, setSavedId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Multi-day preview (shared between import and split modes)
  const [planDays, setPlanDays] = useState<PlanDayEntry[]>([]);
  const [generatingDay, setGeneratingDay] = useState<{ current: number; total: number } | undefined>();
  const [swap,setSwap]=useState<{key:number;from:string;to:string;plan:CoachPlanResult}>();
  const [undo,setUndo]=useState<PlanDayEntry[]>();
  const [tooShort,setTooShort]=useState(false);
  const [allSaved, setAllSaved] = useState(false);
  const [replaceDays, setReplaceDays] = useState(false);
  const occupied = useLiveQuery(async () => new Set((await db.weekPlan.toArray())
    .filter(({ routineId }) => routineId).map(({ weekday }) => weekday)), []);

  // Mode toggle
  const [params, setParams] = useSearchParams();
  const urlMode: PlanMode = params.get('modo') === 'port' ? 'port' : params.get('modo') === 'split' ? 'split' : 'reference';
  const [mode, setSelectedMode] = useState<PlanMode>(urlMode);
  const [portBusy, setPortBusy] = useState(false);
  useEffect(() => { setSelectedMode(urlMode); }, [urlMode]);
  function setMode(value: PlanMode) {
    // Confirm the native radio synchronously while React Router updates the URL.
    setSelectedMode(value);
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value === 'reference') next.delete('modo');
      else next.set('modo', value);
      return next;
    }, { replace: true });
  }

  // Split config
  const [split, setSplit] = useState<SplitKind>('upper-lower');
  const [trainingDays, setTrainingDays] = useState<Set<Weekday>>(new Set([1, 2, 3, 4, 5] as Weekday[]));
  const [cardioMinutes, setCardioMinutes] = useState(30);
  const [selectedCardioId, setSelectedCardioId] = useState('');

  const request = useRef<AbortController | null>(null);
  const saving = useRef(false);
  const restrictEquipment = venue === 'home';
  const weightLoss = goal === 'weight-loss';
  const latestWeight = useLiveQuery(() => weightLoss ? db.bodyweight.orderBy('dateISO').last() : undefined, [weightLoss]);
  const inventory = useMemo(() => restrictEquipment?equipmentItems(settings):[], [settings,restrictEquipment]);
  const names = useMemo(() => inventory.map(({ name }) => name), [inventory]);
  const pins=useMemo(()=>(settings?.pinnedExercises??[]).filter(id=>restrictEquipment||!homeMovements.has(id)),[restrictEquipment,settings?.pinnedExercises]);
  const avoided=useMemo(()=>new Set(settings?.avoidedExercises),[settings?.avoidedExercises]);
  const shareReference=settings?.shareReference!==false;
  const eligible = useMemo(() => eligiblePlanExercises(exercises ?? [], inventory, focus==='lower'?'full':focus, restrictEquipment, venue, trainingLevel).filter(e=>!avoided.has(e.id)&&matchesPlanRole(e,roleChoice)),
    [exercises, inventory, focus, roleChoice, restrictEquipment, venue, trainingLevel,avoided]);
  const options = useMemo(() => planCandidates(eligible, restrictEquipment ? names : [],
    shareReference?reference?.exercises.map(({ name }) => name) ?? []:[], new Set(pins), venue === 'home'),
    [eligible, restrictEquipment, names, reference, venue,shareReference,pins]);
  // Full-library eligible set for multi-day generation (focus forced to 'full')
  const availableCatalog = useMemo(() => eligiblePlanExercises(exercises ?? [], inventory, 'full', restrictEquipment, venue, trainingLevel),
    [exercises, inventory, restrictEquipment, venue, trainingLevel]);
  const eligibleFull=useMemo(()=>availableCatalog.filter(e=>!avoided.has(e.id)),[availableCatalog,avoided]);
  const weekCatalog=useMemo(()=>[...eligibleFull,...timedCore],[eligibleFull]);
  const lookup=(id:string)=>weekCatalog.find(e=>e.id===id)??exercises?.find(e=>e.id===id)??homeMovements.get(id);
  const pinName=(id:string)=>{const item=lookup(id);return item?display(item):id};
  const absentPins=pins.filter(id=>!(mode==='reference'&&!Object.keys(sourceDays).length?eligible:eligibleFull).some(e=>e.id===id));
  const preferenceConflict=absentPins.length>0 || pins.length>8;
  const pinWarning=(ids:string[])=>(english?'Review pinned movements for this schedule, equipment or duration':'Revise os exercícios fixados para estes dias, equipamentos ou duração')+' · '+ids.map(pinName).join(', ');
  const alternativesFor = (exerciseId: string) => {
    const exercise = eligible.find(({ id }) => id === exerciseId);
    return exercise ? planAlternatives(exercise, eligible) : [];
  };
  const alternativesForFull = (exerciseId: string) => {
    const exercise = eligibleFull.find(({ id }) => id === exerciseId);
    return exercise ? planAlternatives(exercise, eligibleFull).filter(e=>e.primaryMuscle===exercise.primaryMuscle) : [];
  };
  const english = settings?.lang === 'en';
  const display=(e:{id:string;name:string;custom?:boolean})=>coachName(e,english);
  const cardio = useMemo(() => {
    const available = inventoryKeys(names);
    return cardioExercises(english ? 'en' : 'pt').filter((exercise) => !restrictEquipment || supportsEquipment(exercise.equipment, available));
  }, [names, restrictEquipment, english]);
  const currentKg = latestWeight?.kg;
  const targetKg = settings?.bodyWeightGoalKg;
  const formatter = new Intl.NumberFormat(english ? 'en' : 'pt-BR', { maximumFractionDigits: 2 });
  const weightLabel = (value?: number) => value ? formatter.format(value) + ' kg' : t('coach.weightMissing');
  const selectedCategory = categories?.some((item) => item.id === categoryId) ? categoryId
    : categories?.find(item => item.id === 'gym' && item.slug === 'musculacao')?.id
      ?? categories?.find(item => item.slug === 'musculacao')?.id ?? categories?.[0]?.id ?? '';

  // Keep selectedCardioId in sync with cardio list
  useEffect(() => {
    const first = cardio[0];
    if (first && (!selectedCardioId || !cardio.some(({ id }) => id === selectedCardioId))) {
      setSelectedCardioId(first.id);
    }
  }, [cardio, selectedCardioId]);

  useEffect(() => () => request.current?.abort(), []);

  function resetPreview() {
    setTooShort(false);
    setResult(undefined);
    setSavedId('');
    setError('');
  }

  const resetMultiPreview = useCallback(() => {
    setPlanDays([]);
    setSwap(undefined);setUndo(undefined);setTooShort(false);
    setGeneratingDay(undefined);
    setAllSaved(false);
    setReplaceDays(false);
  }, []);

  const onFileItems = useCallback((items: CoachReference[]) => {
    setDayItems(items);
    // Attaching/replacing a reference must not erase the user's selected days and types.
    setSourceDays((previous) => Object.fromEntries(Object.entries(previous).map(([day, choice]) =>
      [day, choice && { ...choice, key: items.some(({ key }) => key === choice.key) ? choice.key : 'new' }])));
    resetMultiPreview();
  }, [resetMultiPreview]);

  const minimum=3;
  const todayISO=toISO(new Date());
  const localLogs=useMemo(()=>(workouts??[]).filter(w=>w.trainingVenue?w.trainingVenue===venue:currentProfile().venue===venue),[workouts,venue]);
  const statsFor=(role:TrainingRole)=>trainingStats(localLogs,settings,goal,role,todayISO);
  async function changeMemory(changes:Partial<Settings>){
    setMemoryPending(changes);setBusy(true);
    resetPreview();resetMultiPreview();
    try{await updateSettings(changes)}catch{setError(t('ui.saveRoutineFailed'))}finally{setMemoryPending({});setBusy(false)}
  }

  async function generate() {
    if (preferenceConflict)return;
    if (request.current || readingReference || !model || options.length < minimum || !validMinutes || multiMode) return;
    resetPreview();
    resetMultiPreview();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const draft = await post<CoachPlanResult>('/coach/plans', {
        model, provider, goal, focus, minutes, venue, trainingLevel, fitDuration: true, lang: english ? 'en' : 'pt', exercises: options,
        week:{role:roleChoice,variant:0,days:1,previous:[]},performance:sharedStats(statsFor(roleChoice),settings),
        pins:pins.filter(id=>options.some(e=>e.id===id)),
        reference: shareReference&&reference ? { kind: reference.kind, exercises: reference.exercises }:undefined,
        inventory: settings?.shareInventory&&restrictEquipment ? inventory.slice(0, 100).map(({ name, quantity, unitWeightKg }) => ({
          name: name.trim().slice(0, 80), quantity, unitWeightKg,
        })) : undefined,
        ...(weightLoss ? { cardioCandidates: cardio.map(({ id, name }) => ({ id, name })),
          weightGoal: settings?.shareWeight?{ currentKg, targetKg }:undefined } : {}),
      }, controller.signal);
      if (!controller.signal.aborted) {
        const absent=pins.filter(id=>!draft.exercises.some(e=>e.exerciseId===id));
        if(absent.length)setError(pinWarning(absent));
        else setResult({...adaptDraft(draft,statsFor(roleChoice),weekCatalog,minutes,english,progress),trainingVenue:venue,trainingGoal:goal,trainingRole:roleChoice,effortNote:structured?effortNote(draft.week?.phase,false,english):undefined});
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(syncMessage(failure, t));
        setTooShort(failure instanceof SyncError && failure.code === 'SESSION_DURATION_TOO_SHORT');
      }
    } finally {
      request.current = null;
      setBusy(false);
    }
  }

  const forSource = WEEKDAY_ORDER.flatMap((weekday) => {
    const choice = sourceDays[weekday];
    if(choice&&automaticRole){
      const index=WEEKDAY_ORDER.filter(d=>sourceDays[d]).indexOf(weekday);
      return [{weekday,role:roleChoice as DayRole,label:t('coach.role.'+roleChoice),reference:dayItems[index%dayItems.length]??reference}];
    }
    const day = choice?.key === 'new' ? (dayItems.length ? undefined : reference) : dayItems.find(({ key }) => key === choice?.key);
    if (!choice?.role || (choice.key !== 'new' && !day)) return [];
    return [{ weekday, role: choice.role, label: day?.label ?? t('coach.role.' + choice.role) + ' · ' + t('wd.full.' + weekday),
      reference: day }];
  });
  const multiMode = mode === 'reference' && (dayItems.length > 0 || Object.values(sourceDays).some(Boolean));
  const sourceWeekdays = new Set(WEEKDAY_ORDER.filter((day) => sourceDays[day]));
  const allSourceRowsComplete = automaticRole || Object.values(sourceDays).every((choice) => !choice || choice.role);
  const splitHasCardio = split === 'upper-lower-cardio';
  const usesDedicatedCardio = mode === 'split' ? splitHasCardio : forSource.some(({ role }) => role === 'cardio');
  const validMinutes = Number.isInteger(minutes) && minutes >= 15 && minutes <= 90;
  const validCardioMinutes = Number.isInteger(cardioMinutes) && cardioMinutes >= 10 && cardioMinutes <= 90;

  const strengthMinutes=minutes-(dailyCardio&&!separateCardio?cardioMinutes:0);
  const reducedWeek=light||checkIn==='tired';
  const directSets=reducedWeek?1:2;
  const daily=frequency==='daily'&&selectedGroups.length>0;

  function labelWeek(week: { weekday: Weekday; role: DayRole; reference?: CoachReference }[]) {
    const totals = new Map<DayRole, number>();
    const counts = new Map<DayRole, number>();
    for (const { role } of week) totals.set(role, (totals.get(role) ?? 0) + 1);
    return week.map((day) => {
      const variant = counts.get(day.role) ?? 0;
      counts.set(day.role, variant + 1);
      const suffix = day.role !== 'cardio' && totals.get(day.role)! > 1 ? ' ' + String.fromCharCode(65 + variant) : '';
      const total=totals.get(day.role)!;
      const stable=day.role!=='cardio'&&((day.role==='full'&&goal==='muscle')||structured)&&total>=4;
      const phase=variant%(total===4?2:3);
      const effort=goal==='endurance'?(english?['base','variation','shorter']:['base','variação','reduzido']):english?['heavier','moderate','lighter']:['mais pesado','moderado','mais leve'];
      const label = t('coach.role.' + day.role) + (stable?' '+String.fromCharCode(65+phase)+' · '+(reducedWeek?(english?'recovery':'recuperação'):effort[phase]):suffix);
      return { ...day, variant, label: day.reference ? label + ' · ' + day.reference.label : label };
    });
  }

  const splitDays = WEEKDAY_ORDER.filter((day) => trainingDays.has(day)).map((weekday, index) => ({
    weekday, role: SPLIT_ROLES[split][index % SPLIT_ROLES[split].length]!,
  }));
  const splitPreview = labelWeek(splitDays);
  const selectedWeek=mode==='split'?splitDays:forSource;
  const fullWeek=goal==='muscle'&&selectedWeek.filter(d=>d.role==='full').length>=4;
  const strengthDays=selectedWeek.filter(d=>d.role!=='cardio').length;

  function fullBodyPreset(){
    setMode('split');
    setCategoryId('gym');
    setSplit('full-body');
    setTrainingDays(new Set<Weekday>([1,2,3,4,5,6]));
    setRoleChoice('full');setManualDays(false);
    setGoal('muscle');
    setTrainingLevel('advanced');
    setGroups(['biceps','triceps','forearms']);
    setFrequency('daily');
    setMinutes(60);
    setDailyCardio(true);
    setSeparateCardio(true);
    setCardioMinutes(30);
    setSelectedCardioId('coach-walk');
    setCustomId('');
    setProgress(true);
    setCycle(current=>current||6);
    setReference(undefined);
    onFileItems([]);
    setSourceDays({});
    resetPreview();
    resetMultiPreview();
  }

  function generateSplit() {
    return generateWeek(splitDays);
  }

  async function generateWeek(week: { weekday: Weekday; role: DayRole; reference?: CoachReference }[]) {
    if(preferenceConflict)return;
    if(!shareReference)week=week.map(({weekday,role})=>({weekday,role}));
    if (request.current || !week.length || !validMinutes || ((usesDedicatedCardio||dailyCardio) && (!validCardioMinutes||!cardio.length))
      || (!model && week.some(({ role }) => role !== 'cardio'))) return;
    resetPreview();
    resetMultiPreview();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    const labeled = labelWeek(week);
    const custom=eligibleFull.find(e=>e.id===customId);
    const missing=selectedGroups.filter(group=>!eligibleFull.some(e=>e.primaryMuscle===group));
    const reduced=light||checkIn==='tired';
    const slots=frequency==='daily'?selectedGroups.length:frequency==='smart'&&reduced?0:Math.min(1,selectedGroups.length);
    const blockDays=week.filter(d=>d.role==='full').length;
    const rotation=goal==='muscle'&&blockDays>=4;
    const batch=rotation&&week.every(d=>d.role==='full'&&!d.reference);
    let rotationPlans:CoachPlanResult[]|undefined;
    const included=rotation&&daily&&week.every(d=>d.role==='full'||d.role==='cardio');
    const fixed=customId?3:0;
    const extraMinutes=daily&&directSets===2?5:3;
    const usable=strengthMinutes-fixed-(included?0:slots*extraMinutes);
    if(week.some(d=>d.role!=='cardio')&&(missing.length||(customId&&!custom)||usable<15)){
      request.current=null;setBusy(false);
      setError(missing.length?(english?'No compatible exercise for ':'Sem exercício compatível para ')+missing.map(groupLabel).join(', '):
        usable<15?(english?'Increase duration for extras.':'Aumente a duração para incluir os extras.'):(english?'Extra unavailable with this equipment.':'Extra indisponível com estes equipamentos.'));
      return;
    }
    const history:CoachPlanResult['exercises'][]=[];
    let lastDay=-1;
    const entries: PlanDayEntry[] = labeled.map(({ weekday, label }) => ({ weekday, label }));
    const previousByRole = new Map<DayRole, CoachPlanResult[]>();
    setPlanDays([...entries]);
    try {
      for (const [index, { weekday, label, role, variant, reference: source }] of labeled.entries()) {
        if (controller.signal.aborted) break;
        setGeneratingDay({ current: index + 1, total: week.length });
        try {
          let draft: CoachPlanResult;
          let requested:Group[]=[];
          let reserved=0;
          if (role === 'cardio') {
            if (!cardio.some(({ id }) => id === selectedCardioId)) throw new Error('NO_CARDIO');
            draft = { name: label, summary: t('coach.splitCardioSummary', [cardioMinutes]), exercises: [],
              estimatedMinutes: cardioMinutes, cardio: { exerciseId: selectedCardioId, seconds: cardioMinutes * 60 } };
          } else {
            requested=targets(selectedGroups,frequency,history.length,reduced,weekCatalog,history,lastDay>=0&&(weekday-lastDay+7)%7===1);
            const inBlock=rotation&&role==='full';
            reserved=batch?strengthMinutes-usable:fixed+(inBlock&&daily?0:requested.length*extraMinutes);
            if(rotationPlans)draft=rotationPlans[variant]!;
            else {
              const focus = ROLE_FOCUS[role];
              const available = eligiblePlanExercises(exercises ?? [], inventory, ['lower', 'legs'].includes(role) ? 'full' : focus, restrictEquipment, venue, trainingLevel)
                .filter((exercise) => !avoided.has(exercise.id)&&matchesPlanRole(exercise, role));
              const previous = previousByRole.get(role) ?? [];
              const retained = new Set(previous.flatMap(({ exercises }) => exercises.map(({ exerciseId }) => exerciseId)));
              pins.forEach(id=>retained.add(id));
              if(inBlock&&daily){
                for(const group of requested){
                  const first=available.find(e=>e.primaryMuscle===group&&hasCoachLabel(e));
                  if(first)retained.add(first.id);
                }
              }
              if(batch&&restrictEquipment){
                for(const core of timedCore){available.push(core); retained.add(core.id);}
                for(const id of ['home-reverse-crunch','home-weighted-glute-bridge','home-dumbbell-rdl','home-standing-calf']){
                  if(available.some(e=>e.id===id))retained.add(id);
                }
              }
              const candidates = planCandidates(available, restrictEquipment ? names : [], source?.exercises.map(({ name }) => name) ?? [], retained, venue === 'home');
              if (candidates.length < (inBlock?3:minimum)) throw new SyncError('PLAN_EXERCISE_COUNT_UNAVAILABLE');
              const roleDays=labeled.filter(day=>day.role===role).length;
              const repeat=(inBlock||(structured&&roleDays>=4))&&!source&&!week.some(d=>d.role===role&&d.reference)
                && (!selectedGroups.length||daily)?previous[variant-(roleDays===4?2:3)]:undefined;
              const payload={
                model, provider, goal, focus, minutes:strengthMinutes-reserved, venue, trainingLevel, fitDuration: true, lang: english ? 'en' : 'pt', exercises: candidates,
                pins:pins.filter(id=>candidates.some(e=>e.id===id)),
                emphasis:selectedGroups.length?{frequency,requested:batch?selectedGroups:requested,volume:selectedGroups.map(group=>({group,...exposure(weekCatalog,history.flat(),group)}))}:undefined,
                performance:sharedStats(statsFor(role),settings),
                gymPrevious:venue==='gym'?history.flat().map(e=>e.exerciseId).filter(id=>candidates.some(c=>c.id===id)).slice(-96):undefined,
                week: { role, variant, days:roleDays, recovery:light||checkIn==='tired'?'light':'normal', previous: previous.map(({ exercises }) => ({ exercises })) },
                reference: source && { kind: source.kind, exercises: source.exercises },
                inventory: settings?.shareInventory&&restrictEquipment ? inventory.slice(0, 100).map(({ name, quantity, unitWeightKg }) => ({
                  name: name.trim().slice(0, 80), quantity, unitWeightKg,
                })) : undefined,
                ...(weightLoss ? { weightGoal: settings?.shareWeight?{ currentKg, targetKg }:undefined, includeCardio: !usesDedicatedCardio&&!dailyCardio,
                  cardioCandidates: usesDedicatedCardio||dailyCardio ? undefined : cardio.map(({ id, name }) => ({ id, name })) } : {}),
              };
              if(batch){
                const response=await post<{plans:CoachPlanResult[]}>('/coach/plans',{
                  ...payload,rotation:{weekdays:labeled.map(day=>day.weekday),cycleWeeks:cycle},
                },controller.signal);
                if(!Array.isArray(response.plans)||response.plans.length!==blockDays)throw new SyncError('INVALID_PROVIDER_RESPONSE');
                rotationPlans=response.plans;
                draft=rotationPlans[variant]!;
              }else{
                draft=repeat?.week?{...repeat,week:{...repeat.week,variant,variation:'repeat'}}:
                  await post<CoachPlanResult>('/coach/plans',payload,controller.signal);
              }
            }
          }
          if (role !== 'cardio') {
            const previous = previousByRole.get(role) ?? [];
            previousByRole.set(role, [...previous, draft]);
            if(!reduced)draft=adaptDraft(draft,statsFor(role),weekCatalog,strengthMinutes-reserved,english,progress);
            const combined=[...draft.exercises];
            let spent=0;
            function addExtra(exerciseId:string,sets=1){
              if(combined.some(e=>e.exerciseId===exerciseId))return;
              spent+=sets===2?5:3;
              combined.push({exerciseId,sets,reps:goal==='endurance'?15:goal==='strength'?8:10,restSec:60});
            }
            if(custom)addExtra(custom.id);
            const added:Group[]=[];
            for(const group of requested){
              const today=exposure(weekCatalog,combined,group);
              if(daily&&today.direct>0&&today.direct<directSets){
                const existing=combined.findIndex(e=>weekCatalog.find(m=>m.id===e.exerciseId)?.primaryMuscle===group);
                combined[existing]={...combined[existing]!,sets:directSets};
                spent+=3;
                continue;
              }
              if(today.direct||(frequency==='smart'&&today.indirect>=3))continue;
              const choices=eligibleFull.filter(e=>e.primaryMuscle===group);
              const used=history.flat().filter(e=>choices.some(c=>c.id===e.exerciseId)).length;
              addExtra(choices[daily?0:used%choices.length]!.id,daily?directSets:1);
              added.push(group);
            }
            if(daily&&requested.some(g=>exposure(weekCatalog,combined,g).direct<directSets))
              throw new SyncError('PLAN_COMPOSITION_UNAVAILABLE');
            if((draft.estimatedMinutes??strengthMinutes-reserved)+spent>strengthMinutes)
              throw new SyncError('SESSION_DURATION_TOO_SHORT');
            history.push(combined);
            lastDay=weekday;
            const note=daily?(english?'Direct sets per group':'Séries diretas por grupo')+' · '+requested.map(g=>groupLabel(g)+' '+exposure(weekCatalog,combined,g).direct).join(', '):added.length?(english?'Extra set for ':'Série extra para ')+added.map(groupLabel).join(', ')+'.':
              (english?'No extra muscle sets needed.':'Sem séries adicionais por grupo nesta sessão.');
            draft={...draft,trainingVenue:venue,trainingGoal:goal,trainingRole:role,exercises:combined,summary:selectedGroups.length?draft.summary+' '+note:draft.summary,
              effortNote:(structured||goal==='muscle')?effortNote(draft.week?.phase,reducedWeek,english):undefined,
              estimatedMinutes:(draft.estimatedMinutes??strengthMinutes-reserved)+spent+(dailyCardio?cardioMinutes:0),
              cardio:dailyCardio?{exerciseId:selectedCardioId,seconds:cardioMinutes*60}:draft.cardio};
          }
          if (!controller.signal.aborted) entries[index] = { weekday, label, result: { ...draft, name: label } };
        } catch (failure) {
          if (controller.signal.aborted) break;
          const reason = failure instanceof Error ? failure.message : '';
          if(reason==='SESSION_DURATION_TOO_SHORT'||failure instanceof SyncError&&failure.code==='SESSION_DURATION_TOO_SHORT')setTooShort(true);
          entries[index] = { weekday, label, error: reason === 'FEW_EXERCISES' ? t('coach.planDayFew')
            : reason === 'NO_CARDIO' ? t('coach.splitNoCardio') : t('coach.planDayError', [syncMessage(failure, t)]) };
          setPlanDays([...entries]);
          break;
        }
        setPlanDays([...entries]);
      }
    } finally {
      request.current = null;
      setBusy(false);
      setGeneratingDay(undefined);
    }
  }

  function planNote(result: CoachPlanResult, pool: readonly Exercise[]) {
    const comparison = result.referenceComparison;
    const notes = comparison ? [t('coach.referenceTotals', [comparison.exercisesBefore, comparison.setsBefore,
      comparison.exercisesAfter, comparison.setsAfter])] : [];
    if (comparison?.unavailableExamples.length) notes.push(t('coach.referenceUnavailable', [comparison.unavailableExamples.join(', ')]));
    if (venue !== 'gym') return notes.join('\n') || undefined;
    const lines = result.exercises.flatMap(({ exerciseId }) => {
      const exercise = pool.find(({ id }) => id === exerciseId);
      if (!exercise) return [];
      const variants = planAlternatives(exercise, pool);
      return variants.length ? [display(exercise) + ' → ' + variants.map(display).join(' / ')] : [];
    });
    return [...notes, ...(lines.length ? [t('coach.variantsNote'), ...lines] : [])].join('\n') || undefined;
  }

  function comparisonNotice(result: CoachPlanResult) {
    const comparison = result.referenceComparison;
    return comparison && <div className="coach-reference-comparison">
      <p>{t('coach.referenceTotals', [comparison.exercisesBefore, comparison.setsBefore, comparison.exercisesAfter, comparison.setsAfter])}</p>
      <p className="hint">{t('coach.referenceTotalsHelp')}</p>
      {comparison.unavailableExamples.length > 0 && <p className="hint">{t('coach.referenceUnavailable', [comparison.unavailableExamples.join(', ')])}</p>}
    </div>;
  }

  async function save() {
    if (!result || !selectedCategory || saving.current || savedId) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      setSavedId((await saveCoachPlan(result, selectedCategory, restrictEquipment, planNote(result, eligible),progress,repCeiling)).id);
    } catch (failure) {
      setError(failure instanceof SyncError && failure.code === 'STALE_PROPOSAL' ? t('coach.planStale') : t('ui.saveRoutineFailed'));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const blocks=groupDays(planDays);
  const budget=strengthMinutes+(dailyCardio?cardioMinutes:0);
  const audit=reviewWeek(planDays,weekCatalog,pins,daily?selectedGroups:[],directSets,budget);
  const ready=planDays.every(day=>!!day.result);
  const allSets=planDays.reduce((n,d)=>n+(d.result?.exercises.reduce((m,e)=>m+e.sets,0)??0),0);
  const totalMinutes=planDays.reduce((n,d)=>n+(d.result?.estimatedMinutes??0),0);
  const dayLabel=(index:number)=>t('wd.short.'+planDays[index]!.weekday);
  function applyEdit(indices:number[],plan:CoachPlanResult){
    setUndo(planDays);
    setPlanDays(days=>days.map((d,i)=>indices.includes(i)&&d.result?{...d,result:{
      ...plan,week:plan.week&&d.result.week?{...plan.week,variant:d.result.week.variant}:undefined
    }}:d));
    setSwap(undefined);
  }
  const scheduleConflict = planDays.some(({ weekday }) => weekday !== undefined && occupied?.has(weekday));
  async function saveAll() {
    if (!audit.valid||swap||allSaved||!selectedCategory || saving.current || !planDays.length || planDays.some(({ result }) => !result)
      || (scheduleConflict && !replaceDays)) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const updated = await syncWrite(agendaTables, async () => {
        await checkpoint();
        const result = [];
        // Repeated blocks share a routine ID so double progression sees the previous session.
        const blocks=new Map<string,string>();
        for (const entry of planDays) {
          if (entry.weekday === undefined || !entry.result) throw new SyncError('STALE_PROPOSAL');
          if (!replaceDays && (await db.weekPlan.get(entry.weekday))?.routineId) throw new SyncError('DAY_OCCUPIED');
          const details = [planNote(entry.result, weekCatalog),
            light||checkIn==='tired'?(english?'Reduced volume. Review next week.':'Volume reduzido. Revise na próxima semana.'):undefined,
            entry.result.week?.variation === 'prescription' ? t('coach.weekLimited') : undefined].filter(Boolean).join('\n') || undefined;
          const key=entry.result.week?.phase===undefined?undefined:JSON.stringify([entry.label,entry.result.exercises,entry.result.cardio,entry.result.effortNote,details]);
          const savedId=(key?blocks.get(key):undefined)??(await saveCoachPlan(entry.result, selectedCategory, restrictEquipment, details,progress&&!light&&checkIn!=='tired',repCeiling)).id;
          if(key)blocks.set(key,savedId);
          await setWeekday(entry.weekday, savedId);
          result.push({ ...entry, savedId, scheduled: 'yes' as const });
        }
        if(cycle)await updateSettings({cycleStart:toISO(new Date()),cycleWeeks:cycle,
          cycleRoutineIds:[...new Set(result.filter(day=>day.result?.week?.phase!==undefined&&!reducedWeek).map(day=>day.savedId))]});
        else await updateSettings({cycleStart:undefined,cycleWeeks:undefined,cycleRoutineIds:undefined});
        return result;
      });
      setPlanDays(updated);
      setAllSaved(true);
    } catch (failure) {
      const code = failure instanceof SyncError ? failure.code : '';
      setError(t(code === 'DAY_OCCUPIED' ? 'coach.portOccupied' : code === 'STALE_PROPOSAL' ? 'coach.planStale' : 'ui.saveRoutineFailed'));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function toggleDay(wd: Weekday) {
    setTrainingDays((prev) => {
      const next = new Set(prev);
      if (next.has(wd)) { next.delete(wd); } else { next.add(wd); }
      return next;
    });
    resetMultiPreview();
  }

  const weeklyExtras = (multiMode||mode==='split')&&(<fieldset className="forge-options planner-extras" disabled={busy}>
              <legend>{english?'Strength day extras':'Extras nos dias de musculação'}</legend>
              <button className="btn ghost daily-arms" type="button" onClick={()=>{
                setGroups(['biceps','triceps','forearms']);setFrequency('daily');resetMultiPreview();setError('');
              }}>{english?'All arms every day':'Braços todo dia'}</button>
              <div className="muscle-picks" role="group" aria-label={english?'Extra muscle groups':'Grupos musculares extras'}>
                {groups.map(group=><label key={group}><input type="checkbox" value={group} checked={selectedGroups.includes(group)}
                  onChange={e=>{setGroups(e.target.checked?[...selectedGroups,group]:selectedGroups.filter(g=>g!==group));resetMultiPreview();setError('')}}/>{groupLabel(group)}</label>)}
              </div>
              <label>{english?'Frequency':'Frequência'}<select id="extra-frequency" disabled={!selectedGroups.length} value={frequency}
                onChange={e=>{setFrequency(e.target.value as Frequency);resetMultiPreview();setError('')}}>
                <option value="daily">{english?'Every strength day':'Todos os dias'}</option>
                <option value="alternate">{english?'Alternate':'Alternado'}</option>
                <option value="smart">{english?'Smart':'Inteligente'}</option>
              </select></label>
              <label><input type="checkbox" checked={dailyCardio} onChange={e=>{setDailyCardio(e.target.checked);resetMultiPreview()}}/> {english?'Cardio every day':'Cardio todo dia'}</label>
              <label>{english?'Custom exercise':'Exercício personalizado'}<select id="custom-extra" value={customId} onChange={e=>{setCustomId(e.target.value);resetMultiPreview()}}>
                <option value="">{english?'None':'Nenhum'}</option>
                {eligibleFull.map(ex=><option key={ex.id} value={ex.id}>{display(ex)}</option>)}
              </select></label>
              <p className="hint" aria-live="polite">{!selectedGroups.length?(english?'Select muscles to add emphasis.':'Marque os músculos que deseja priorizar.'):
                frequency==='daily'?(english?'Minimum direct sets per selected group each strength day':'Mínimo de séries diretas por grupo marcado em cada treino de musculação')+' · '+directSets+' × '+strengthDays+' = '+directSets*strengthDays+(english?' per week.':' por semana.'):
                frequency==='alternate'?(english?'One group per strength day, in order of selection.':'Um grupo por dia de musculação, na ordem de seleção.'):
                (english?'Up to one extra set based on direct and indirect work. No additions on light weeks or when tired.':'Até uma série extra conforme o trabalho direto e indireto. Sem extras por grupo em semana leve ou com cansaço.')}{selectedGroups.length>0&&' · '+selectedGroups.map(groupLabel).join(frequency==='alternate'?' → ':', ')}</p>
            </fieldset>);
  const cardioControls = (multiMode||mode==='split')&&(usesDedicatedCardio||dailyCardio) && (
              <div className="coach-plan-fields coach-cardio-fields">
                <label>
                  {t('coach.cardioMinutes')}
                  <input type="number" min={10} max={90} value={cardioMinutes || ''}
                    onChange={(event) => { setCardioMinutes(Number(event.target.value)); resetMultiPreview(); }} />
                </label>
                {dailyCardio&&<label>{english?'Cardio timing':'Tempo do cardio'}<select id="cardio-budget" value={separateCardio?'after':'included'}
                  onChange={e=>{setSeparateCardio(e.target.value==='after');resetMultiPreview();setError('')}}>
                  <option value="included">{english?'Within total duration':'Dentro do tempo total'}</option>
                  <option value="after">{english?'After strength training':'Somar à musculação'}</option>
                </select></label>}
                {cardio.length > 0 ? (
                  <label>
                    <span id="coach-cardio-ex-label">{t('coach.cardioExercise')}</span>
                    <select aria-labelledby="coach-cardio-ex-label" value={selectedCardioId}
                      onChange={(event) => { setSelectedCardioId(event.target.value); resetMultiPreview(); }}>
                      {cardio.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                    </select>
                  </label>
                ) : (
                  <p className="hint">{t('coach.splitNoCardio')}</p>
                )}
                {dailyCardio&&validMinutes&&validCardioMinutes&&<p className="budget-line" aria-live="polite">
                  {strengthMinutes<15?(english?'Keep at least 15 minutes for lifting. Increase the duration or add cardio separately.':'Reserve pelo menos 15 min para musculação. Aumente a duração ou some o cardio à parte.'):
                    <>{strengthMinutes} min {english?'strength':'de musculação'} + {cardioMinutes} min {english?'cardio':'de cardio'} · {strengthMinutes+cardioMinutes} min {english?'total budget':'no total'}</>}
                </p>}
              </div>
            );

  const [step,setStep]=useState(0);
  const [auto,setAuto]=useState(false);
  const [advising,setAdvising]=useState(false);
  const [advice,setAdvice]=useState<{split:SplitKind;cycle:number;reason:string;context:string}>();
  const [adviceError,setAdviceError]=useState('');
  const [draftOK,setDraftOK]=useState(true);
  const draftId='forja.planner.v1.'+currentProfile().id;
  const [savedDraft,setSavedDraft]=useState(()=>readDraft(draftId));
  const advanced=useRef<HTMLDetailsElement>(null);
  const days=[...sourceWeekdays];
  const context=JSON.stringify({venue,goal,trainingLevel,minutes,days});
  const suggestion=advice?.context===context?advice:undefined;
  const draft:PlanDraft={step,venue,goal,trainingLevel,roleChoice,auto,minutes,manualDays,
    days:days.map(day=>[day,sourceDays[day]?.role??null]),cycle,groups:selectedGroups,frequency,
    dailyCardio,separateCardio,cardioMinutes,selectedCardioId,progress,light,checkIn,customId};
  const serialized=JSON.stringify(draft);
  useEffect(()=>{
    if(!step)return;
    try{localStorage.setItem(draftId,serialized);setDraftOK(true)}catch{setDraftOK(false)}
  },[serialized,step,draftId]);
  useEffect(()=>{
    if(!savedId&&!allSaved)return;
    dismissTips('plan');
    setSavedDraft(undefined);
    try{localStorage.removeItem(draftId)}catch{/* Local storage may be disabled. */}
  },[savedId,allSaved,draftId]);
  useEffect(()=>{
    if(step!==7||busy||(!result&&!planDays.length))return;
    setSavedDraft(readDraft(draftId));setStep(0);
    requestAnimationFrame(()=>document.querySelector('.coach-proposal')?.scrollIntoView({block:'start'}));
  },[step,busy,result,planDays.length,draftId]);

  function openWizard(d?:PlanDraft){
    resetPreview();resetMultiPreview();setAdvice(undefined);setAdviceError('');
    setMode('reference');setReference(undefined);setDayItems([]);
    if(advanced.current)advanced.current.open=false;
    setAuto(d?.auto??false);setGoal(d?.goal??'strength');setVenue(d?.venue??currentProfile().venue);
    setTrainingLevel(d?.trainingLevel??'beginner');setRoleChoice(d?.roleChoice??'full');
    setMinutes(d?.minutes??60);setManualDays(d?.manualDays??false);
    setSourceDays(Object.fromEntries((d?.days??[]).map(([day,role])=>[day,{key:'new',role:role??undefined}])));
    setGroups(d?.groups??[]);setFrequency(d?.frequency??'daily');setLight(d?.light??false);setCheckIn(d?.checkIn??'normal');
    setProgress(d?.progress??true);setCycle(d?.cycle??0);setCustomId(d?.customId??'');
    setDailyCardio(d?.dailyCardio??false);setSeparateCardio(d?.separateCardio??true);
    setSelectedCardioId(d?.selectedCardioId??'coach-walk');setCardioMinutes(d?.cardioMinutes??30);
    setStep(d?.step??1);
  }

  function wizardStep(n:number){
    if(!n)setSavedDraft(draft);
    setError('');setAdviceError('');setStep(n);
  }
  function distribute(kind:SplitKind){
    const roles=SPLIT_ROLES[kind];
    setSourceDays(Object.fromEntries(days.map((day,i)=>[day,{key:'new',role:roles[i%roles.length]}])));
    setManualDays(kind!=='full-body');
    setRoleChoice('full');
  }
  function acceptAdvice(value:{split:SplitKind;cycle:number}){
    distribute(value.split);setCycle(value.cycle);
  }
  async function suggest(apply:boolean){
    if(request.current||!model||!days.length||!validMinutes)return;
    const controller=new AbortController();request.current=controller;setAdvising(true);setAdviceError('');
    try{
      const value=await post<{split:SplitKind;cycle:number;reason:string}>('/coach/advice',
        {provider,model,venue,goal,trainingLevel,minutes,days,lang:english?'en':'pt'},controller.signal);
      if(controller.signal.aborted)return;
      setAdvice({...value,context});
      if(apply){acceptAdvice(value);setStep(4)}
    }catch(failure){
      if(!controller.signal.aborted)setAdviceError(syncMessage(failure,t));
    }finally{request.current=null;setAdvising(false)}
  }
  const single=!days.length;
  const invalidTime=!validMinutes||(!single&&((dailyCardio||usesDedicatedCardio)&&(!validCardioMinutes||!cardio.length||strengthMinutes<15)));
  const invalidRole=single?!!dayItems.length:!allSourceRowsComplete;
  const wizardBusy=busy||advising||readingReference;
  const failWizard=step===3&&!validMinutes||step===4&&!single&&invalidRole||step===5&&(invalidTime||invalidRole)||
    step===7&&(preferenceConflict||invalidTime||invalidRole||(!model&&(single||strengthDays>0))||(single&&options.length<minimum));
  const ask=step===3&&auto&&!single&&!!model;
  const stepLabel=step===7?(single?t('coach.generatePlan'):t('coach.generateSplit')):
    ask?(english?'Ask AI':'Pedir sugestão à IA'):(english?'Continue':'Continuar');
  function nextWizard(){
    if(failWizard||wizardBusy)return;
    if(ask&&!suggestion){void suggest(true);return}
    if(step===3&&single){setManualDays(false);setDailyCardio(false);setLight(false);setCheckIn('normal');setCycle(0)}
    if(step!==7){wizardStep(step+1);return}
    if(single)void generate();else void generateWeek(forSource);
  }

  const preferences=(<>
    <PlanPreferences gym={venue==='gym'} settings={settings} en={english} options={availableCatalog}
        catalog={[...availableCatalog,...(exercises??[]),...homeMovements.values()]} model={model} destination={destination??provider}
        context={[t('coach.goal.'+goal),t('coach.level.'+trainingLevel,[exerciseCount]).split(' · ')[0],t('coach.venue.'+venue),mode==='split'?t('coach.split.'+split):t('coach.role.'+roleChoice),(multiMode||mode==='split'?strengthMinutes:minutes)+' min',...(multiMode||mode==='split'?selectedWeek.map(day=>t('wd.short.'+day.weekday)):[])].join(' · ')}
        inventory={restrictEquipment?inventory.slice(0,100).map(x=>[x.name,x.quantity&&x.quantity+' un.',x.unitWeightKg&&x.unitWeightKg+' kg'].filter(Boolean).join(' ')):[]}
        weight={weightLoss?weightLabel(currentKg)+' → '+weightLabel(targetKg):undefined}
        references={mode==='reference'?[...new Set((multiMode?forSource.flatMap(d=>d.reference?[d.reference]:[]):reference?[reference]:[]).flatMap(r=>r.exercises.map(ex=>ex.name)))]:[]}
        disabled={busy} reset={()=>{resetPreview();resetMultiPreview()}}/>
  </>);
  const training=(<>
    <TrainingChoice part={step===2?'type':step===4?'role':step===5?'memory':undefined} goal={goal} role={mode==='reference'?roleChoice:undefined}
            onType={g=>{setGoal(g);resetPreview();resetMultiPreview()}}
            onRole={r=>{setRoleChoice(r);setManualDays(false);resetPreview();resetMultiPreview()}}
            en={english} settings={settings?{...settings,...memoryPending}:settings} save={changeMemory}
            stats={(multiMode||mode==='split'?[...new Set(selectedWeek.flatMap(d=>d.role==='cardio'?[]:[d.role]))]:[roleChoice]).map(statsFor)}/>
  </>);
  const levelField=(<>
    <label><span id="coach-level-label">{t('coach.trainingLevel')}</span>
              <select aria-labelledby="coach-level-label" aria-describedby="coach-level-help" value={trainingLevel}
                onChange={(event) => { setTrainingLevel(event.target.value as TrainingLevel); resetPreview(); resetMultiPreview(); }}>
                {(['beginner', 'intermediate', 'advanced'] as const).map((value) => <option key={value} value={value}>
                  {t('coach.level.'+value,[trainingLevelCounts[value]]).split(' · ')[0]}
                </option>)}
              </select>
              <span className="hint" id="coach-level-help">{english ? 'Exercise count adapts to your time and daily priorities.' : 'A quantidade de exercícios se ajusta ao tempo e aos grupos diários.'}</span>
            </label>
  </>);
  const quickMinutes = weightLoss && (single || (!dailyCardio && !usesDedicatedCardio)) ? 30 : 20;
  const durationField=(<>
    <label><span id="coach-duration-label">{dailyCardio&&separateCardio?(english?'Strength training (min)':'Musculação (min)'):t('coach.minutes')}</span><input type="number" required min={15} max={90} value={minutes || ''}
              aria-labelledby="coach-duration-label" aria-describedby="coach-duration-help"
              onChange={(event) => { setMinutes(Number(event.target.value)); resetPreview(); resetMultiPreview(); }} />
              <button type="button" className="btn ghost" onClick={()=>{setMinutes(quickMinutes);resetPreview();resetMultiPreview()}}>
                {quickMinutes} min · {english?'Short session':'Treino curto'}</button>
              <span className="hint" id="coach-duration-help">{dailyCardio&&separateCardio?(english?'Strength only, including rest.':'Só musculação, incluindo descansos.'):t('coach.sessionDurationHelp')}</span></label>
  </>);
  const cycleSettings=(<>
    {(mode==='split'||multiMode)&&<label>{english?'Cycle from today':'Ciclo a partir de hoje'}
                <select id="coach-cycle" value={cycle} onChange={e=>{setCycle(Number(e.target.value));resetMultiPreview()}}>
                  <option value={0}>{english?'No cycle':'Sem ciclo'}</option>
                  {[4,5,6,7,8,10,12].map(n=><option key={n} value={n}>{n} {english?'weeks':'semanas'}</option>)}
                </select></label>}
              {(multiMode||mode==='split')&&<label>{english?'Recovery check-in':'Como está a recuperação?'}
                <select value={checkIn} onChange={e=>{setCheckIn(e.target.value);resetMultiPreview()}}>
                  <option value="normal">{english?'Normal':'Normal'}</option>
                  <option value="tired">{english?'Tired · reduce sets':'Cansaço · reduzir séries'}</option>
                </select></label>}
            <div className="forge-options">
              <div className="planner-progress"><label><input type="checkbox" checked={progress&&(!(multiMode||mode==='split')||(!light&&checkIn!=='tired'))} disabled={(multiMode||mode==='split')&&(light||checkIn==='tired')} onChange={e=>{setProgress(e.target.checked);resetPreview();resetMultiPreview()}} /> {english?'Double progression for weighted movements':'Progressão dupla com carga'}</label>
              <p className="hint">{english?'Reps first, then weight. Check the target before lifting.':'Primeiro repetições, depois carga. Confirme a meta antes de treinar.'}</p></div>
              {(multiMode||mode==="split")&&<label><input type="checkbox" checked={light} onChange={e=>{setLight(e.target.checked);resetMultiPreview()}} /> {english?'Lighter week · one set per movement':'Semana leve · uma série por exercício'}</label>}
            </div>
  </>);
  const cyclePreview=(<>
    {!!cycle&&(mode==='split'||multiMode)&&(fullWeek||structured)&&!reducedWeek&&<CyclePreview weeks={cycle} en={english}/>}
  </>);
  const venueInfo=(<>
    <div className="coach-inventory-choice">
            {venue === 'home' ? <span className="hint">{inventory.length
              ? t('coach.homeEquipmentList', [inventory.map(({ name, quantity, unitWeightKg }) =>
                [quantity === undefined ? name : t('coach.inventoryCount', [quantity, name]),
                  unitWeightKg === undefined ? '' : t('inventory.weightEach', [formatter.format(unitWeightKg)])].filter(Boolean).join(' · ')).join(' / ')])
              : t('coach.homeEquipment')}</span> :
              <span className="hint">{english?'Gym catalog · Home inventory is excluded. Rotate machines, barbells and dumbbells across workouts.':'Catálogo da academia · O inventário de casa fica de fora. O Forja alterna máquinas, barras e halteres entre os treinos.'}</span>}
            {restrictEquipment&&<Link to="/perfil/equipamentos" state={{ from: 'coach' }}>{t('inventory.manage')}</Link>}
          </div>
  </>);
  const weightInfo=(<>
    {weightLoss && <div className="coach-weight-context">
            <dl className="coach-metrics">
              <div><dt>{t('coach.currentWeight')}</dt><dd>{weightLabel(currentKg)}</dd></div>
              <div><dt>{t('coach.targetWeight')}</dt><dd>{weightLabel(targetKg)}</dd></div>
            </dl>
            <p className="hint">{t('coach.weightUse')}</p>
            <Link to="/perfil#profile-weight">{t('coach.editWeight')}</Link>
          </div>}
  </>);
  const dayPicker=(<>
    <fieldset className="coach-plan-inputs coach-schedule-card" disabled={busy}>
              <legend className="sr-only">{t('coach.sourceSchedule')}</legend>
              <div className="coach-schedule-heading">
                <div><span className="coach-step">01</span><h3 id="coach-source-days-title">{t('coach.trainingDays')}</h3></div>
                <span className="coach-day-count">{t(sourceWeekdays.size === 1 ? 'coach.oneDaySelected' : 'coach.daysSelected', [sourceWeekdays.size])}</span>
              </div>
              <p className="hint">{step?(english?'Leave all days blank for a single workout.':'Deixe os dias em branco para um treino avulso.'):automaticRole?(english?'Select the days for ':'Marque os dias para ')+t('coach.role.'+roleChoice).toLowerCase()+'.':t('coach.chooseDaysHelp')}</p>
              <WeekdayPicker labelledBy="coach-source-days-title" selected={sourceWeekdays} onToggle={(day) => {
                setSourceDays((previous) => ({ ...previous, [day]: previous[day] ? undefined : { key: 'new' } }));
                resetPreview(); resetMultiPreview();
              }} />
              {sourceWeekdays.size === 0 && <p className="coach-schedule-empty">{t(dayItems.length ? 'coach.selectOneDay' : 'coach.noDaysHelp')}</p>}
            </fieldset>
  </>);
  const referencePicker=(<>
    <CoachReferencePicker catalog={exercises ?? []} workouts={workouts ?? []} disabled={busy}
              reference={reference} onReading={setReadingReference}
              onChange={(value) => { setReference(value); resetPreview(); resetMultiPreview(); }}
              onItems={onFileItems} />
  </>);
  const individualDays=(<>
    {sourceWeekdays.size>0&&<label className="manual-days"><input type="checkbox" checked={manualDays} onChange={e=>{setManualDays(e.target.checked);resetMultiPreview()}}/> {english?'Customize each day':'Personalizar cada dia'}</label>}
            {sourceWeekdays.size > 0 && !automaticRole && <fieldset className="coach-plan-inputs coach-schedule-card" disabled={busy}>
              <legend className="sr-only">{t('coach.sourceSchedule')}</legend>
              <div className="coach-schedule-heading"><div><span className="coach-step">02</span>
                <h3>{t('coach.configureDays')}</h3></div></div>
              <p className="hint">{t('coach.configureDaysHelp')}</p>
              <div className="coach-day-cards">
                {WEEKDAY_ORDER.filter((day) => sourceDays[day]).map((weekday) => (
                  <div key={weekday} className="coach-day-card">
                    <h4>{t('wd.full.' + weekday)}</h4>
                    <label htmlFor={'coach-source-role-' + weekday}>{t('coach.dayRole')}
                      <select id={'coach-source-role-' + weekday} aria-label={t('coach.typeForDay', [t('wd.full.' + weekday)])}
                        value={sourceDays[weekday]?.role ?? ''} required
                        onChange={(event) => {
                          const role = (event.target.value || undefined) as DayRole | undefined;
                          setSourceDays((previous) => ({ ...previous, [weekday]: { ...previous[weekday]!, role } }));
                          resetMultiPreview();
                        }}>
                        <option value="">{t('coach.pickDayRole')}</option>
                        {dayRoles.map((role) => <option key={role} value={role}>{t('coach.role.' + role)}</option>)}
                      </select>
                    </label>
                    {dayItems.length > 0 && <label htmlFor={'coach-source-day-' + weekday}>{t('coach.dayReference')}
                      <select id={'coach-source-day-' + weekday} aria-label={t('coach.referenceForDay', [t('wd.full.' + weekday)])}
                        value={sourceDays[weekday]?.key ?? 'new'} onChange={(event) => {
                          const key = event.target.value;
                          setSourceDays((previous) => ({ ...previous, [weekday]: { ...previous[weekday]!, key } }));
                          resetMultiPreview();
                        }}>
                        <option value="new">{t('coach.newDay')}</option>
                        {dayItems.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                      </select>
                    </label>}
                  </div>
                ))}
              </div>
              {!allSourceRowsComplete && <p className="hint" role="status">{t('coach.completeDayTypes')}</p>}
            </fieldset>}
  </>);
  const timeline=labelWeek(forSource);
  const stepsReview=<dl className="wizard-check">
    <div><dt>{t('coach.venue')}</dt><dd>{t('coach.venue.'+venue)}</dd></div>
    <div><dt>{t('coach.goal')}</dt><dd>{t('coach.goal.'+goal)} · {t('coach.level.'+trainingLevel,[exerciseCount]).split(' · ')[0]}</dd></div>
    <div><dt>{english?'Duration':'Duração'}</dt><dd>{single?minutes:strengthMinutes} min {!single&&dailyCardio&&' + '+cardioMinutes+(english?' min cardio':' min de cardio')}</dd></div>
    {!single&&cycle>0&&<div><dt>{english?'Cycle':'Ciclo'}</dt><dd>{cycle} {english?'weeks':'semanas'}</dd></div>}
    {single?<div><dt>{english?'Session':'Sessão'}</dt><dd>{t('coach.role.'+roleChoice)}</dd></div>:
      timeline.map(d=><div key={d.weekday}><dt>{t('wd.full.'+d.weekday)}</dt><dd>{d.label}</dd></div>)}
    {!single&&!!selectedGroups.length&&<div><dt>Extras</dt><dd>{selectedGroups.map(groupLabel).join(' · ')}</dd></div>}
  </dl>;
  const extendTime = minutes < 90 && <button className="btn ghost" type="button"
    onClick={() => { setMinutes(Math.min(90, Math.max(30, minutes + 10))); resetPreview(); resetMultiPreview(); setError(''); }}>
    {english ? 'Increase to ' : 'Aumentar para '}{Math.min(90, Math.max(30, minutes + 10))} min</button>;
  const adviceInfo=<p className="hint">{english?'One request shares location, goal, level, days and duration with ':'Uma consulta envia local, objetivo, nível, dias e duração para '}{destination||provider} · {model}.</p>;

  return (
    <section className="card self-host-card" id="montar-treino">
      {mode!=='port'&&<div className="wizard-launch">
        <div><strong>{english?'Plan a workout with AI':'Montar treino com IA'}</strong>
          <p className="hint">{english?'Choose where you train, set your time and review the plan before saving.':'Escolha o local, defina os dias e revise a proposta antes de salvar.'}</p>
        </div>
        <div>
          {savedDraft&&<button type="button" className="btn" disabled={wizardBusy} onClick={()=>openWizard(savedDraft)}>{english?'Resume draft':'Retomar rascunho'}</button>}
          <button type="button" className={savedDraft?'btn ghost':'btn'} disabled={wizardBusy} onClick={()=>openWizard()}>{english?'Create plan':'Criar plano'}</button>
        </div>
      </div>}
      {step>0?<PlanWizard step={step} en={english} change={wizardStep} next={nextWizard} busy={wizardBusy}
        disabled={failWizard} label={stepLabel} draft={draftOK} cancel={request.current?()=>request.current?.abort():undefined}
        status={adviceError||error||(advising?(english?'Checking your schedule…':'Analisando sua semana…'):
          generatingDay?t('coach.generatingDay',[generatingDay.current,generatingDay.total]):busy?(english?'Working…':'Processando…'):undefined)}>
        {step===1&&<>
          <FirstTip topic="venue" en={english} />
          <VenueTiles en={english} value={venue} choose={v=>{if(v!==venue){setVenue(v);setCustomId('');setSelectedCardioId('')}}}/>
          {venue==='home'?venueInfo:<div className="wizard-advice"><strong>{english?'Example rotation':'Exemplo de rotação'}</strong>
            <span>{english?'Machine press → barbell bench press → dumbbell bench press':'Supino na máquina → supino reto com barra → supino reto com halteres'}</span>
            <p className="hint">{english?'One progression per variation. Exclude missing equipment in step 5.':'Cada variação tem sua própria progressão. Na etapa 5, marque os exercícios que quer evitar.'}</p>
          </div>}
          {levelField}
          <div className="forge-options">
            <label><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/>{english?'Autopilot · Ask AI to select my split and cycle':'Piloto automático · Pedir à IA que escolha a divisão e o ciclo'}</label>
            <p className="hint">{english?'You can change every choice. Otherwise we will guide you step by step.':'Você pode mudar qualquer escolha. Deixe desmarcado para definir cada etapa com ajuda opcional da IA.'}</p>
          </div>
        </>}
        {step===2&&<>{training}{weightInfo}</>}
        {step===3&&<>
          <FirstTip topic="days" en={english} />
          {dayPicker}{durationField}
          {ask&&adviceInfo}
          {auto&&!model&&<p className="hint">{english?'No model connected. Continue manually.':'Sem modelo conectado. Continue no modo guiado.'}</p>}
          {adviceError&&<button type="button" className="btn ghost" onClick={()=>{setAuto(false);wizardStep(4)}}>{english?'Continue manually':'Continuar sem sugestão'}</button>}
        </>}
        {step===4&&<>
          {!single&&model&&<div className="wizard-advice">
            {suggestion?<>
              <strong>{t('coach.split.'+suggestion.split)} · {suggestion.cycle} {english?'weeks':'semanas'}</strong>
              <p>{suggestion.reason}</p>
              <button className="btn ghost" type="button" onClick={()=>acceptAdvice(suggestion)}>{english?'Use suggestion':'Aplicar sugestão'}</button>
            </>:<>{adviceInfo}<button type="button" className="btn ghost" onClick={()=>void suggest(false)}>{english?'Ask AI for a split':'Sugerir divisão com IA'}</button></>}
          </div>}
          {!single&&<label>{english?'Weekly split':'Organizar a semana'}
            <select value={manualDays?'custom':'same'} onChange={e=>{
              const v=e.target.value;
              if(v==='same'||v==='custom')setManualDays(v==='custom');
              else distribute(v as SplitKind);
            }}>
              <option value="same">{english?'Same split on all days':'Mesma divisão nos dias marcados'}</option>
              <option value="custom">{english?'Custom days':'Personalizar cada dia'}</option>
              {(Object.keys(SPLIT_ROLES) as SplitKind[]).filter(k=>SPLIT_ROLES[k].length<=days.length).map(k=><option value={k} key={k}>{t('coach.split.'+k)}</option>)}
            </select>
          </label>}
          {(single||!manualDays)&&training}
          {!single&&manualDays&&individualDays}
          {!single&&!manualDays&&stepsReview}
        </>}
        {step===5&&<>
          {!single && strengthDays > 0 && <FirstTip topic="priorities" en={english} />}
          {venueInfo}{weeklyExtras}{cardioControls}{referencePicker}
          {single&&!!dayItems.length&&<p role="alert">{t('coach.selectOneDay')}</p>}
          {preferences}{training}
          {preferenceConflict&&<p role="alert">{pinWarning(absentPins)}</p>}
        </>}
        {step===6&&<>
          <div className="coach-plan-fields planner-grid">{cycleSettings}</div>{cyclePreview}
          {!single&&!!cycle&&(!structured&&!fullWeek||reducedWeek)&&<p className="hint">{english?'Calendar tracking only for this selection.':'Nesta configuração o ciclo acompanha o calendário sem ajuste automático do volume.'}</p>}
          {single&&<p className="hint">{english?'Select days in step 3 to schedule a cycle.':'Para programar um ciclo, marque os dias na etapa 3.'}</p>}
        </>}
        {step===7&&<>
          {stepsReview}
          <p className="hint">{english?'Review your draft before saving. Generating a week may use multiple requests.':'A geração pode usar várias consultas. Você revisa o treino antes de salvar na agenda.'}</p>
          <strong>{destination||provider} · {model||(english?'Connect an AI provider to generate':'Conecte a IA para gerar')}</strong>
          {preferences}
          {tooShort && single && extendTime}
          {invalidRole&&<p role="alert">{t('coach.completeDayTypes')}</p>}
          {invalidTime&&<p role="alert">{english?'Review duration and cardio.':'Confira a duração e o cardio.'}</p>}
          {preferenceConflict&&<p role="alert">{pinWarning(absentPins)}</p>}
          {single&&options.length<minimum&&<p role="alert">{t('coach.levelNeeds',[minimum])}</p>}
        </>}
      </PlanWizard>:<details className="wizard-advanced" ref={advanced} open={mode==='port'||undefined}>
        <summary>{english?'Full form, presets and import':'Formulário completo, modelos e importação'}</summary>
      {mode !== 'port' && <p className="hint">{t('coach.plansRest')}</p>}
          {mode!=='port'&&preferences}
      {mode!=='port'&&preferenceConflict&&<p role="alert" className="feedback error">{pinWarning(absentPins)}</p>}
      {/* Mode toggle */}
      <div className="coach-plan-mode" role="group" aria-label={t('coach.planTitle')}>
        {(['reference', 'split', 'port'] as const).map((m) => (
          <label key={m} className="choice-button">
            <input
              type="radio"
              name="coach-plan-mode"
              value={m}
              checked={mode === m} disabled={busy || readingReference || portBusy}
              onChange={() => { setMode(m); setManualDays(false); setReference(undefined); onFileItems([]); setSourceDays({}); resetPreview(); }}
            />
            <span>{t(m === 'reference' ? 'coach.planModeReference' : m === 'split' ? 'coach.planModeSplit' : 'coach.portTitle')}</span>
          </label>
        ))}
      </div>
      {mode === 'port' && <PortablePlanImport catalog={exercises ?? []} onBusyChange={setPortBusy} />}
      {mode!=='port'&&<section className="full-body-preset">
        <div><strong>{english?'Full body A/B/C · Mon–Sat':'Corpo inteiro A/B/C · Seg a sáb'}</strong>
          <p className="hint">{t('coach.venue.'+venue)} · {english?'Advanced · Muscle growth · 60 min lifting + 30 min walking · Biceps, triceps and forearms daily':'Avançado · Hipertrofia · 60 min de musculação + 30 min de caminhada · Bíceps, tríceps e antebraços todo dia'} · {cycle||6} {english?'weeks':'semanas'}</p>
        </div>
        <button type="button" className="btn ghost" disabled={busy||readingReference} onClick={fullBodyPreset}>{english?'Use preset':'Usar modelo'}</button>
      </section>}
      {mode !== 'port' && <form onSubmit={(event) => { event.preventDefault(); if (mode === 'reference') void generate(); }}>
        <fieldset className="coach-plan-inputs" disabled={busy}>
          <FirstTip topic="venue" en={english} />
          {training}
          <div className="coach-plan-fields planner-grid">
            <label><span id="coach-venue-label">{t('coach.venue')}</span><select aria-labelledby="coach-venue-label" value={venue}
              onChange={(event) => { setVenue(event.target.value as PlanVenue);setCustomId(''); resetPreview(); resetMultiPreview(); }}>
              <option value="home">{t('coach.venue.home')}</option>
              <option value="gym">{t('coach.venue.gym')}</option>
            </select></label>
          {levelField}
          {durationField}
          {cycleSettings}
          </div>
          {cyclePreview}
          {venueInfo}
          {weightInfo}
        </fieldset>
        {mode === 'reference' && (
          <>
          {dayPicker}
          {referencePicker}
          {individualDays}
            {weeklyExtras}
            {cardioControls}
            {!multiMode && <details>
              <summary>{t('coach.planInput', [options.length])}</summary>
              <p className="hint">{t('coach.planInputDetails')}</p>
              <ul className="self-host-list coach-plan-candidates">
                {options.map(item => <li key={item.id}>{display(item)}</li>)}
              </ul>
            </details>}
            {destination && <p className="hint">{t('coach.destination', [destination])}</p>}
            {!multiMode && exercises && options.length < minimum && <p className="hint">{t('coach.levelNeeds', [minimum])}</p>}
            <div className="self-host-actions">
              {!multiMode && <button className="btn" disabled={preferenceConflict || !model || busy || readingReference || options.length < minimum} type="submit">
                {external ? t('coach.sendPlan', [external]) : t('coach.generatePlan')}
              </button>}
              {multiMode && (
                <button className="btn" type="button"
                  disabled={preferenceConflict || busy || readingReference || !validMinutes || !allSourceRowsComplete || ((usesDedicatedCardio||dailyCardio) && (!validCardioMinutes||!cardio.length)) || !forSource.length || (!model && forSource.some(({ role }) => role !== 'cardio'))}
                  onClick={() => void generateWeek(forSource)}>
                  {t('coach.generateSplit')}
                </button>
              )}
              {request.current && <button className="btn ghost" type="button" onClick={() => request.current?.abort()}>{t('tg.cancel')}</button>}
            </div>
          </>
        )}
        {mode === 'split' && (
          <fieldset className="coach-plan-inputs" disabled={busy}>
            <div className="coach-plan-fields">
              <label>
                <span id="coach-split-label">{t('coach.splitLabel')}</span>
                <select aria-labelledby="coach-split-label" value={split}
                  onChange={(event) => { setSplit(event.target.value as SplitKind); resetMultiPreview(); }}>
                  {(['upper-lower', 'upper-lower-cardio', 'full-body', 'push-pull-legs','ppl-upper-lower'] as const).map((s) => (
                    <option key={s} value={s}>{t('coach.split.' + s)}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="coach-schedule-card">
              <div className="coach-schedule-heading">
                <h3 id="coach-split-days-title">{t('coach.trainingDays')}</h3>
                <span className="coach-day-count">{t(trainingDays.size === 1 ? 'coach.oneDaySelected' : 'coach.daysSelected', [trainingDays.size])}</span>
              </div>
              <p className="hint">{t('coach.splitDaysHelp')}</p>
              <WeekdayPicker labelledBy="coach-split-days-title" selected={trainingDays} onToggle={toggleDay} />
              {trainingDays.size === 0 && <p className="coach-schedule-empty" role="status">{t('coach.selectOneDay')}</p>}
            </div>
            {split!=='full-body'&&<ol className="self-host-list coach-split-preview" aria-label={t('coach.weekPreview')}>
              {splitPreview.map(({ weekday, label }) => <li key={weekday}>
                <span>{t('wd.full.' + weekday)}</span><strong>{label}</strong>
              </li>)}
            </ol>}
            <p className="hint">{fullWeek?(english?'Repeat the blocks to track load and repetitions.':'Repita os blocos para acompanhar as cargas e repetições.'):t('coach.weekVariationHelp')}</p>
            {weeklyExtras}
            {cardioControls}
            <div className="self-host-actions">
              <button className="btn" type="button"
                disabled={preferenceConflict || !model || busy || !validMinutes || ((usesDedicatedCardio||dailyCardio) && (!validCardioMinutes||!cardio.length)) || trainingDays.size === 0}
                onClick={() => void generateSplit()}>
                {t('coach.generateSplit')}
              </button>
            </div>
          </fieldset>
        )}
        {mode === 'split' && request.current && <button className="btn ghost" type="button" onClick={() => request.current?.abort()}>{t('tg.cancel')}</button>}
      </form>}
      </details>}

      {error && <p className="feedback error" role="alert">{error}</p>}
      {tooShort && !step && !planDays.length && extendTime}
      {generatingDay && (
        <p className="hint" role="status">{t('coach.generatingDay', [generatingDay.current, generatingDay.total])}</p>
      )}

      {result && (
        <div className="coach-proposal self-host-card">
          {!step && !savedId && <FirstTip topic="review" en={english} />}
          <TrainingBadge entry={result}/>
          <h3>{result.name}</h3>
          <p>{result.summary}</p>
          {comparisonNotice(result)}
          {result.estimatedMinutes !== undefined && <p className="hint">{t('coach.estimate', [result.estimatedMinutes])}</p>}
          <ul className="self-host-list">
            {result.exercises.map(({ exerciseId, sets, reps=0, restSec }) => {
              const move=eligible.find(e=>e.id===exerciseId);
              const variants=venue==='gym'&&move?gymAlternatives(move,eligible,result.exercises.map(e=>e.exerciseId)):alternativesFor(exerciseId);
              return <li key={exerciseId}>
                <strong>{display(eligible.find(({ id }) => id === exerciseId)??{id:exerciseId,name:exerciseId})}</strong>
                <span>{t('coach.planSet', [sets, reps, restSec])}</span>
                {progress&&move&&usesExternalLoad(move)&&<span className="hint">{english?'Target range':'Faixa alvo'} · {targetRange(reps,repCeiling)}</span>}
                {!!variants.length&&venue==='gym'&&!pins.includes(exerciseId)&&!savedId&&<select value="" disabled={busy}
                  aria-label={(english?'Change variation of ':'Trocar variação de ')+(move?display(move):exerciseId)}
                  onChange={event=>{
                    const id=event.target.value;
                    if(!id)return;
                    const items=result.exercises.map(e=>e.exerciseId===exerciseId?{...e,exerciseId:id}:e);
                    const updated=editedPlan(result,items,weekCatalog,english);
                    if(updated.estimatedMinutes>minutes){setError(english?'This variation exceeds your time.':'Essa variação excede o tempo selecionado.');return}
                    setError('');setResult(updated);
                  }}>
                  <option value="">{english?'Change variation':'Trocar variação'}</option>
                  {variants.map(item=><option key={item.id} value={item.id}>{display(item)}</option>)}
                </select>}
                {!!variants.length && <span className="coach-alternatives hint">
                  {t('coach.variants', [variants.map(display).join(' · ')])}
                </span>}
              </li>;
            })}
            {result.cardio && <li>
              <strong>{cardio.find(({ id }) => id === result.cardio?.exerciseId)?.name ?? t('coach.cardioTitle')}</strong>
              <span>{t('coach.cardioTime', [formatter.format(result.cardio.seconds / 60)])}</span>
              <span className="coach-alternatives hint">{t('coach.cardioIntensity')}</span>
            </li>}
          </ul>
          <details className="coach-evidence">
            <summary>{t('coach.evidence')}</summary>
            <p>{t('coach.evidence.goal.' + goal)}</p>
            <p>{t('coach.evidenceProgression')}</p>
            <p>{t('coach.evidenceRest')}</p>
            <a href="https://acsm.org/resistance-training-guidelines-update-2026/" target="_blank" rel="noreferrer">ACSM (2026)</a>
            {weightLoss && <> · <a href="https://www.cdc.gov/healthy-weight-growth/physical-activity/" target="_blank"
              rel="noreferrer">{t('coach.cardioSource')}</a></>}
          </details>
          {savedId ? <p role="status">{t('coach.planSaved')} <Link to={'/treinos/rotina/' + encodeURIComponent(savedId)}>{t('re.editRoutine')}</Link></p> : (
            <>
              <label>{t('ui.category')}<select value={selectedCategory} disabled={busy} onChange={(event) => setCategoryId(event.target.value)}>
                {categories?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select></label>
              <div className="self-host-actions">
                <button className="btn" type="button" disabled={busy || !selectedCategory} onClick={() => void save()}>{t('ui.saveRoutine')}</button>
              </div>
            </>
          )}
        </div>
      )}

      {planDays.length > 0 && (
        <div className="coach-proposal self-host-card week-review" aria-busy={busy}>
          {!step && ready && !allSaved && <FirstTip topic="review" en={english} />}
          <aside className="review-summary">
            <div className="review-heading">
              <strong>{english?'Review week':'Revisar semana'}</strong>
              <span>{planDays.length} {english?'days':'dias'} · {allSets} {english?'sets':'séries'} · {Math.floor(totalMinutes/60)>0?Math.floor(totalMinutes/60)+'h ':''}{totalMinutes%60} min</span>
            </div>
            {daily&&<p className="hint">{selectedGroups.map(groupLabel).join(' · ')} · {directSets} {english?'per day':'por dia'}</p>}
            {ready&&fullWeek&&!!audit.gaps.length&&<p className="review-warning" role="status">{english?'No direct sets':'Sem séries diretas'} · {audit.gaps.map(g=>muscleLabelI18n(g,english?'en':'pt')).join(', ')}. {english?'Adjust time or priorities.':'Revise o tempo ou as prioridades.'}</p>}
            {!busy&&!ready&&!tooShort&&<p role="alert" className="review-warning">{planDays.find(d=>d.error)?.error??(english?'Incomplete plan. Generate again.':'Plano incompleto. Gere novamente.')}</p>}
            {swap&&<p role="status" className="review-warning">{english?'A replacement is pending':'Troca pendente'} · {pinName(swap.to)}
              <button className="btn ghost" type="button" onClick={()=>setSwap(undefined)}>{t('tg.cancel')}</button></p>}
            {ready&&audit.missing.length>0&&<p role="alert" className="review-warning">{pinWarning(audit.missing)}</p>}
            {ready&&audit.invalid.size>0&&<p role="alert">{english?'Check equipment or daily goals':'Confira os equipamentos e as metas diárias'} · {[...audit.invalid].map(dayLabel).join(', ')}</p>}
            {ready&&audit.overtime.size>0&&<p role="alert">{english?'Over budget':'Tempo excedido'} · {[...audit.overtime].map(dayLabel).join(', ')}</p>}
            {ready&&audit.valid&&<p className="review-ok">{english?'✓ Time, equipment and priorities checked':'✓ Tempo, equipamentos e prioridades conferidos'}</p>}
            {tooShort&&<p className="review-warning" role="alert">{english?'Not enough time for this selection. Increase the duration or remove priorities.':'O tempo não comporta a seleção. Aumente a duração ou reduza as prioridades.'}
              {minutes<90&&<button type="button" className="btn ghost" onClick={()=>{setMinutes(Math.min(90,Math.max(30,minutes+10)));resetMultiPreview()}}>
                {english?'Try ':'Tentar com '}{Math.min(90,Math.max(30,minutes+10))} min</button>}</p>}
            {undo&&!allSaved&&<button type="button" className="btn ghost" onClick={()=>{setPlanDays(undo);setSwap(undefined);setUndo(undefined)}}>{english?'Undo last change':'Desfazer última alteração'}</button>}
          {allSaved
            ? <p role="status">{t('coach.allSaved')} <Link to="/treinos#agenda">{english?'View schedule':'Ver agenda'}</Link></p>
            : (
              <>
                <label>{t('ui.category')}<select value={selectedCategory} disabled={busy} onChange={(event) => setCategoryId(event.target.value)}>
                  {categories?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select></label>
                {scheduleConflict && <label className="coach-plan-inventory"><input type="checkbox" checked={replaceDays} disabled={busy}
                  onChange={(event) => setReplaceDays(event.target.checked)} /> {t('ui.replaceBusyDays')}</label>}
                <div className="self-host-actions">
                  <button className="btn" type="button"
                    disabled={!audit.valid || !!swap || busy || !selectedCategory || planDays.some(({ result }) => !result) || (scheduleConflict && !replaceDays)}
                    onClick={() => void saveAll()}>
                    {busy?(english?'Working…':'Processando…'):t('coach.saveAll')}
                  </button>
                </div>
              </>
            )}

          </aside>
          <div className="review-body">
            <details className="review-panel volume-panel">
              <summary>{english?'Weekly muscle volume':'Volume semanal por músculo'}</summary>
          <WeeklyVolume plans={planDays.flatMap(d=>d.result?[d.result]:[])} catalog={weekCatalog}
            daily={daily?selectedGroups:[]} minimum={directSets} english={english}
            complete={planDays.every(d=>!!d.result)} hypertrophy={fullWeek&&!reducedWeek}/>

            </details>
            {ready&&!allSaved&&<WeekDiff days={planDays} catalog={weekCatalog} en={english} progress={progress&&!reducedWeek} maxReps={repCeiling}/>}
            {blocks.some(ids=>ids.length>1)&&<p className="hint">{english?'Identical days share one routine. Open a block to adjust a specific day.':'Dias iguais usam a mesma rotina. Abra um bloco para ajustar um dia específico.'}</p>}
            {blocks.map(indices=>{
              const index=indices[0]!;
              const entry=planDays[index]!;
              const plan=entry.result;
              const cardioTime=(plan?.cardio?.seconds??0)/60;
              const sets=plan?.exercises.reduce((sum,e)=>sum+e.sets,0)??0;
              return <details className="review-block" key={entry.label+'-'+index}>
              <summary>
                <span className="review-days">{indices.map(dayLabel).join(' + ')}</span>
                <strong>{entry.label}</strong>
                <span>{entry.error?(english?'Review required':'Revisão necessária'):plan?
                  sets+' '+(english?'sets':'séries')+' · '+((plan.estimatedMinutes??0)-cardioTime)+' min '+(english?'strength':'força')+(cardioTime?' + '+cardioTime+' min cardio':''):'…'}</span>
              </summary>
              <div className="review-inside">
              {entry.error && !entry.result && (
                <p className="feedback error" role="alert">{entry.error}</p>
              )}
              {entry.result && (
                <>
                  <p>{entry.result.summary}</p>
                  <strong className="dose-total">{entry.result.exercises.reduce((n,e)=>n+e.sets,0)} {english?'working sets':'séries de musculação'}</strong>
                  {comparisonNotice(entry.result)}
                  {entry.result.week?.phase!==undefined&&entry.result.exercises.length<exerciseCount&&<p className="hint">{english?'Fewer movements to preserve sets and rests.':'Menos movimentos para preservar as séries e os descansos.'}</p>}
                  {entry.result.effortNote&&<p className="hint">{entry.result.effortNote}</p>}
                  {entry.result.week?.variation==='repeat'&&<p className="hint">{english?'Repeated block · Compare load and reps with the first session.':'Bloco repetido · Compare carga e repetições com a primeira sessão.'}</p>}
                  {entry.result.week && entry.result.week.accepted===undefined && entry.result.week.variation !== 'repeat' && entry.result.week.variation !== 'initial' && <p className="hint">
                    {t(entry.result.week.variation === 'exercises' ? 'coach.weekChanged' : 'coach.weekLimited')}
                  </p>}
                  {entry.result.estimatedMinutes !== undefined && (
                    <p className="hint">{t('coach.estimate', [entry.result.estimatedMinutes])}{entry.result.cardio&&entry.result.exercises.length>0&&' · '+(entry.result.estimatedMinutes-entry.result.cardio.seconds/60)+' min '+(english?'strength':'de musculação')+' + '+entry.result.cardio.seconds/60+' min '+(english?'cardio':'de cardio')}</p>
                  )}
                  {restrictEquipment&&!allSaved&&!busy&&<PlateOrder en={english} inventory={inventory} workouts={workouts??[]} catalog={weekCatalog} items={entry.result.exercises}
                    apply={items=>applyEdit(indices,editedPlan(entry.result!,items,weekCatalog,english))}/>}
                  <ul className="self-host-list">
                    {entry.result.exercises.map(({ exerciseId, sets, reps=0, restSec, seconds }) => {
                      const movement=weekCatalog.find(e=>e.id===exerciseId);
                      const variants=venue==='gym'&&movement?gymAlternatives(movement,eligibleFull,entry.result!.exercises.map(e=>e.exerciseId)):alternativesForFull(exerciseId);
                      const previous=lastLoad(localLogs,exerciseId);
                      const alternatives=venue==='gym'&&variants.length?variants:!seconds&&movement&&movementFamily(movement)?eligibleFull.filter(e=>
                        e.primaryMuscle===movement.primaryMuscle&&movementFamily(e)===movementFamily(movement)
                        && !entry.result?.exercises.some(item=>item.exerciseId===e.id)).slice(0,5):[];
                      return <li key={exerciseId}>
                        <strong>{movement?display(movement):exerciseId}</strong>
                        {movement&&entry.result?.week?.fromModel&&<span className="hint">
                          {entry.result.week.fromModel.includes(exerciseId)?(english?'AI':'IA'):'Forja'} · {muscleLabelI18n(movement.primaryMuscle,english?'en':'pt')}
                          {daily&&selectedGroups.some(g=>g===movement.primaryMuscle)&&(english?' · Daily priority':' · Prioridade diária')}
                        </span>}
                        {alternatives.length>0&&!allSaved&&!busy&&<select value="" aria-label={(english?'Replace ':'Trocar ')+(movement?display(movement):exerciseId)} onChange={e=>{
                          const replacement=e.currentTarget.value;
                          if(!replacement)return;
                          const draft=entry.result!;
                          const items=draft.exercises.map(item=>item.exerciseId===exerciseId?{...item,exerciseId:replacement}:item);
                          setSwap({key:index,from:exerciseId,to:replacement,plan:editedPlan(draft,items,weekCatalog,english)});
                        }}><option value="">{english?'Replace movement':'Trocar movimento'}</option>
                          {alternatives.map(item=><option key={item.id} value={item.id}>{display(item)}</option>)}</select>}
                        {swap?.key===index&&swap.from===exerciseId&&<div className="swap-preview" role="group" aria-label={english?'Review replacement':'Conferir troca'}>
                          <b>{pinName(exerciseId)} → {pinName(swap.to)}</b>
                          <p>{entry.result?.estimatedMinutes} → {swap.plan.estimatedMinutes} min · {sets} {english?'sets':'séries'}</p>
                          {swap.plan.estimatedMinutes!>budget&&<span role="alert">{english?'Exceeds time':'Excede o tempo escolhido'}</span>}
                          <div className="review-actions">
                            {indices.map(i=><button key={i} type="button" className="btn ghost" disabled={swap.plan.estimatedMinutes!>budget}
                              onClick={()=>applyEdit([i],swap.plan)}>{english?'Only ':'Só '}{dayLabel(i)}</button>)}
                            {indices.length>1&&<button type="button" className="btn" disabled={swap.plan.estimatedMinutes!>budget}
                              onClick={()=>applyEdit(indices,swap.plan)}>{english?'Whole block':'Bloco inteiro'}</button>}
                            <button type="button" className="btn ghost" onClick={()=>setSwap(undefined)}>{t('tg.cancel')}</button>
                          </div>
                        </div>}
                        {progress&&!light&&checkIn!=='tired'&&movement&&usesExternalLoad(movement)&&<span className="hint">{english?'Target range':'Faixa alvo'} · {targetRange(reps,repCeiling)}</span>}
                        {previous&&<span className="hint">{english?'Last session':'Última sessão'} · {previous.weightKg} kg × {previous.reps??'—'}</span>}
                        {movement&&restrictEquipment&&usesExternalLoad(movement)&&<LoadChoices exercise={movement} inventory={inventory} en={english}/>}
                        <span>{seconds?sets+' × '+seconds+' s'+(exerciseId==='home-side-plank'?(english?' · 15 s per side':' · 15 s por lado'):'')+' · '+restSec+(english?' s rest':' s de descanso'):t('coach.planSet', [sets, reps, restSec])}</span>
                        {!!variants.length && <span className="coach-alternatives hint">
                          {t('coach.variants', [variants.map(display).join(' · ')])}
                        </span>}
                      </li>;
                    })}
                    {entry.result.cardio && <li>
                      <strong>{cardio.find(({ id }) => id === entry.result?.cardio?.exerciseId)?.name ?? t('coach.cardioTitle')}</strong>
                      <span>{t('coach.cardioTime', [formatter.format((entry.result.cardio.seconds) / 60)])}</span>
                      <span className="coach-alternatives hint">{t('coach.cardioIntensity')}</span>
                    </li>}
                  </ul>
                  {entry.savedId
                    ? <p role="status">{t('coach.planSaved')} <Link to={'/treinos/rotina/' + encodeURIComponent(entry.savedId)}>{t('re.editRoutine')}</Link>
                      {entry.scheduled === 'yes' && <span className="hint"> · {t('coach.scheduled')}</span>}
                      {entry.scheduled === 'skipped' && <span className="hint"> · {t('coach.scheduleSkipped')}</span>}</p>
                    : entry.error
                      ? <p className="feedback error">{entry.error}</p>
                      : null}
                </>
              )}
              </div>
              </details>;
            })}
          </div>
        </div>
      )}
    </section>
  );
}
