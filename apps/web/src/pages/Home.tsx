import { useContext } from 'react';
import { ReleaseNote } from '../components/Learning';
import { GuideContext } from '../components/AppStartup';
import { TrainingBadge } from '../components/TrainingChoice';
import { buildActiveExercise, completedPlan, progressionHistory } from '../lib/session-target';
import { cycleStatus, recentWork, stageText, sessionStage } from '../lib/training-cycle';
import { TrainingProfiles } from '../components/TrainingProfiles';
import { OfflinePanel } from '../components/OfflinePanel';
import { LoadTrend } from '../components/LoadTrend';
import { useT } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDownToLine, ArrowRight, ArrowUpRight, CalendarDays, Check, Compass, ChevronRight, Dumbbell, Play, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { muscleLabelI18n } from '../lib/labels';
import { addDays, compareWorkouts, computeStreak, effectiveRoutine, fromISO, startOfWeek, toISO } from '@forja/core';
import { db } from '../db/db';
import { getWeekPlan, listOverrides } from '../db/repo';
import { useSessionStore } from '../store/session';


export function Home() {
  const t = useT();
  const today = toISO(new Date());
  const dashboard = useLiveQuery(async () => {
    const [routines, plan, overrides, workouts, settings, latestWeight] = await Promise.all([
      db.routines.toArray(), getWeekPlan(), listOverrides(), db.workouts.toArray(),
      db.settings.get('app'), db.bodyweight.orderBy('dateISO').last(),
    ]);
    const recent=workouts.filter(w=>w.dateISO>=addDays(today,-13)&&w.dateISO<=today);
    const ids=[...new Set(recent.flatMap(w=>w.entries.map(e=>e.exerciseId)))];
    const catalog=new Map((await db.exercises.bulkGet(ids)).flatMap(e=>e?[[e.id,e] as const]:[]));
    const load=recentWork(recent,catalog,today);
    const cycle=cycleStatus(settings,today,recent,catalog);
    const routineById = new Map(routines.map((routine) => [routine.id, routine]));
    const routineOn = (date: string) => {
      const id = effectiveRoutine(date, plan, overrides);
      return id === null ? undefined : routineById.get(id);
    };
    const todayRoutine = routineOn(today);
    const preview = todayRoutine?.exercises.slice(0, 3) ?? [];
    const exerciseNames = await db.exercises.bulkGet(preview.map(({ exerciseId }) => exerciseId));
    const history=progressionHistory(workouts);
    const stage=todayRoutine&&settings?sessionStage(todayRoutine,settings,today,recent,catalog):undefined;
    const start = startOfWeek(today, settings?.weekStartsOn ?? 1);
    const completedDates = new Set(workouts.map((workout) => workout.dateISO));
    const next = Array.from({ length: 14 }, (_, offset) => {
      const date = addDays(today, offset + 1);
      return { date, routine: routineOn(date) };
    }).find((day) => day.routine?.exercises.length);
    const week = Array.from({ length: 7 }, (_, offset) => {
      const date = addDays(start, offset);
      const routine=routineOn(date);
      const logged=workouts.filter(w=>w.dateISO===date);
      const completed=!!routine&&logged.some(w=>w.routineId===routine.id&&completedPlan(w));
      return {date,routine,completed,trained:logged.length>0,substituted:!!routine&&logged.some(w=>w.routineId!==routine.id)};
    });
    return {
      settings,load:[...load],cycle,lang: settings?.lang, todayRoutine, next, week, routineById, total: workouts.length, latestWeight,
      todayExercises: preview.flatMap((item, index) => {
        const exercise = exerciseNames[index];
        if(!exercise||!todayRoutine||!settings)return [];
        const muscle=exercise.primaryMuscle==='lats'?'back':exercise.primaryMuscle;
        const target=buildActiveExercise(item,exercise,history,todayRoutine.id,settings,todayRoutine.trainingPhase,stage,(load.get(muscle)?.difficult.size??0)>=2);
        return [{name:target.name,sets:target.sets.length,reps:target.target.reps??item.targetReps}];
      }),
      streak: computeStreak([...completedDates], today),
      ready: routines.some((routine) => routine.exercises.length > 0),
      recent: workouts.sort((a, b) => compareWorkouts(b, a)).slice(0, 3),
    };
  }, [today]);
  const locale = dashboard?.lang === 'en' ? 'en-US' : 'pt-BR';
  const dateLong = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const dateShort = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const active = useSessionStore((state) => state.active);
  const routine = dashboard?.todayRoutine;
  const hasToday = !!routine?.exercises.length;
  const firstVisit = dashboard !== undefined && !dashboard.ready;
  const title = active !== null ? active.routineName ?? t('home.ongoing')
    : hasToday ? routine.name : firstVisit ? t('home.buildFirst')
    : dashboard ? t('home.freeDay') : t('home.today');
  const completedDays = dashboard?.week.filter((day) => day.trained).length ?? 0;
  const date = fromISO(today);
  const planned=dashboard?.week.filter(day=>day.routine?.exercises.length)??[];
  const hit=planned.filter(day=>day.completed).length;
  const en=dashboard?.lang==='en';
  const { openGuide, touring } = useContext(GuideContext);

  return (
    <div className="journal">
      <header className="journal-heading">
        <div>
          <p className="journal-date"><CalendarDays size={15} aria-hidden /> <time dateTime={today}>{dateLong.format(date)}</time></p>
          <h1>{t('locale.home')}</h1>
        </div>
        <div className="journal-tools">
          <button className="guide-trigger" onClick={openGuide}><Compass size={17} aria-hidden />{en ? 'Forja guide' : 'Guia do Forja'}</button>
          <Link className="btn ghost journal-plan" to="/treinos">{t("ui.planWorkout")} <ArrowUpRight size={17} aria-hidden /></Link>
        </div>
      </header>

      {!active && !touring && dashboard && <ReleaseNote en={en} />}
      <TrainingProfiles compact settings={dashboard?.settings}/>
      {dashboard?.cycle&&<div className="forge-strip">
        <strong>{dashboard.cycle.stage==='complete'?(en?'Cycle complete':'Ciclo concluído'):(en?'Week ':'Semana ')+dashboard.cycle.week+' / '+dashboard.cycle.weeks}</strong>
        <progress aria-label={en?'Cycle':'Ciclo'} max={dashboard.cycle.weeks} value={Math.min(dashboard.cycle.week,dashboard.cycle.weeks)}/>
        {dashboard.cycle.adaptive&&<span>{stageText(dashboard.cycle.stage,en)}
          {dashboard.cycle.stage==='early'&&' · '+dashboard.cycle.difficult.map(m=>muscleLabelI18n(m,en?'en':'pt')).join(', ')}</span>}
        <Link to="/perfil/assistente?aba=revisao">{en?'Review':'Revisar'}</Link></div>}
      <div className="journal-grid">
        <section className="journal-panel journal-session" aria-labelledby="today-workout">
          <p className="journal-session-label"><Dumbbell size={16} aria-hidden />{active ? t("ui.activeSession") : t("home.today")}</p>
          <TrainingBadge entry={active??routine}/><div className="forge-title"><h2 id="today-workout">{title}</h2>
          {hasToday&&<div className="forge-stamp" aria-hidden="true">{en?'DAY':'DIA'}<b>{String((date.getDay()+6)%7+1).padStart(2,'0')}</b>{en?'OF 07':'DE 07'}</div>}</div>
          {active ? (
            <p>{t('ui.sessionExercisesCount', [active.exercises.length])}</p>
          ) : hasToday ? (
            <p>{t('ui.sessionExercisesCount', [routine.exercises.length])}</p>
          ) : firstVisit ? (
            <p>{t("ui.chooseFirst")}</p>
          ) : dashboard ? (
            <p>{dashboard.next?.routine
              ? t('home.nextWorkout', [dashboard.next.routine.name, dateShort.format(fromISO(dashboard.next.date))])
              : t("ui.noScheduled")}</p>
          ) : (
            <p role="status">{t("ui.agendaLoading")}</p>
          )}
          {!active && !!dashboard?.todayExercises.length && (
            <ul className="journal-routine-preview">
              {dashboard.todayExercises.map(({ name, sets, reps }, index) => (
                <li key={index}>
                  <span>{name}</span>
                  <strong>{reps ? `${sets} × ${reps}` : t('ui.sessionSetsCount', [sets])}</strong>
                </li>
              ))}
            </ul>
          )}
          {active || hasToday ? (
            <Link className="btn journal-start" to="/treino"><Play size={17} fill="currentColor" aria-hidden />{active?.pausedAt?(en?'Resume partial':'Retomar treino parcial'):active ? t("home.continue") : t("home.start")}</Link>
          ) : firstVisit ? (
            <Link className="btn journal-start" to="/treinos?planos=1">{t("ui.startWithPlan")} <ArrowRight size={18} aria-hidden /></Link>
          ) : dashboard ? (
            <Link className="btn journal-start" to="/treinos">{t("ui.chooseRoutine")} <ArrowRight size={18} aria-hidden /></Link>
          ) : null}
          <div className="forge-strip"><Link to="/perfil/assistente">{en?'Create with AI':'Criar com IA'}</Link>
            <Link to="/perfil/assistente?aba=revisao">{en?'Weekly review':'Revisão semanal'}</Link></div>
        </section>

        <LoadTrend />
        <section className="journal-panel journal-week" aria-labelledby="journal-week">
          <header className="journal-panel-heading">
            <h2 id="journal-week">{t("home.yourWeek")}</h2>
            <Link to="/treinos#agenda" className="journal-panel-link">{t("ui.agenda")} <ArrowUpRight size={15} aria-hidden /></Link>
          </header>
          {!!planned.length&&<div className="forge-strip"><progress aria-label={en?'Scheduled days completed':'Dias planejados concluídos'} value={hit} max={planned.length}/><strong>{hit} / {planned.length}</strong></div>}
          {dashboard && (
            <ol className="journal-days">
              {dashboard.week.map((day) => (
                <li key={day.date}>
                  <Link to={`/treinos?data=${day.date}#agenda`} aria-current={day.date === today ? 'date' : undefined}>
                    <time dateTime={day.date}><span>{weekday.format(fromISO(day.date))}</span><strong>{fromISO(day.date).getDate()}</strong></time>
                    <span className="journal-day-routine">{day.routine?.name ?? t('home.freeDay')}
                      {day.trained&&!day.completed&&<small className="review-badge">{day.substituted?(en?'Other routine':'Outra rotina'):day.routine?(en?'Partial':'Parcial'):(en?'Trained':'Treinou')}</small>}</span>
                    {day.completed ? <Check size={17} className="journal-day-done" aria-label={t("ui.workoutLogged")} /> : <ChevronRight size={15} aria-hidden />}
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>

        {!!dashboard?.load.length&&<section className="journal-panel forge-load"><h2>{en?'Last 7 days':'Últimos 7 dias'}</h2>
          <p className="hint">{en?'Completed sets · direct / indirect. Highlighted groups missed reps or reached maximum effort on two or more days.':'Séries concluídas · diretas / indiretas. O destaque indica repetições abaixo da meta ou esforço máximo em dois ou mais dias.'}</p>
          <div className="forge-strip">{dashboard.load.map(([name,item])=><div key={name}>
            <strong>{muscleLabelI18n(name,en?'en':'pt')} · {item.direct} / {item.indirect}</strong>
            {item.difficult.size>=2&&<p className="dose-total">{en?'Review recovery':'Reveja a recuperação'} · {item.difficult.size} {en?'days':'dias'}</p>}
            {item.last&&<><br/><time dateTime={item.last}>{dateShort.format(fromISO(item.last))}</time></>}
          </div>)}</div></section>}
        <section className="journal-panel journal-recent" aria-labelledby="journal-recent">
          <header className="journal-panel-heading">
            <h2 id="journal-recent">{t("ui.lastWorkouts")}</h2>
            <Link className="journal-panel-link" to="/historico">{t("nav.history")} <ArrowUpRight size={15} aria-hidden /></Link>
          </header>
          {dashboard?.recent.length ? (
            <ul className="journal-log">
              {dashboard.recent.map((workout) => (
                <li key={workout.id}>
                  <Dumbbell size={17} aria-hidden />
                  <Link to={`/historico?treino=${encodeURIComponent(workout.id)}`}>{dashboard.routineById.get(workout.routineId ?? '')?.name ?? workout.routineName ?? workout.note ?? t('home.freeSession')}</Link>
                  <time dateTime={workout.dateISO}>{dateShort.format(fromISO(workout.dateISO))}</time>
                </li>
              ))}
            </ul>
          ) : dashboard ? (
            <div className="journal-empty"><Dumbbell size={21} aria-hidden /><p>{t("ui.logsAppear")}</p></div>
          ) : null}
          {firstVisit && (
            <div className="journal-quick-actions">
              <Link className="btn ghost" to="/treinos/rotina/nova"><Plus size={17} aria-hidden />{t("ui.newRoutine")}</Link>
              <Link className="btn ghost" to="/perfil#importar-historico"><ArrowDownToLine size={17} aria-hidden />{t("ui.importHistory")}</Link>
            </div>
          )}
        </section>

        <section className="journal-panel journal-stats" aria-labelledby="journal-stats">
          <header className="journal-panel-heading">
            <h2 id="journal-stats">{t("ui.dashboardNumbers")}</h2>
            <Link className="journal-panel-link" to="/progresso">{t("nav.progress")} <ArrowUpRight size={15} aria-hidden /></Link>
          </header>
          <dl>
            <div><dt>{t("ui.trainingDays")}</dt><dd>{dashboard ? completedDays : '—'}</dd></div>
            <div><dt>{t("ui.loggedWorkouts")}</dt><dd>{dashboard?.total ?? '—'}</dd></div>
            {!!dashboard?.streak.current && <div><dt>{t("ui.streakDays")}</dt><dd>{dashboard.streak.current}</dd></div>}
            {dashboard?.latestWeight && <div><dt>{t("ui.latestWeight")}</dt><dd>{number.format(dashboard.latestWeight.kg)} <small>kg</small></dd></div>}
          </dl>
        </section>
      </div>
      <OfflinePanel compact />
    </div>
  );
}
