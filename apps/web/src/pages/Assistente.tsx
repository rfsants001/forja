import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PlugZap } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { toISO, type Routine } from '@forja/core';
import { db } from '../db/db';
import { getSettings } from '../db/repo';
import { api, post, sessionInfo, syncNow, syncRuntime, SyncError } from '../lib/sync-client';
import { offlineSnapshot, subscribeOffline } from '../lib/offline';
import { useT } from '../lib/i18n';
import { applySuggestion, undoSuggestion, weeklyReview } from '../lib/coach-review';
import type { ReviewResult, Suggestion } from '../lib/coach-review';
import { CoachPlan } from '../components/CoachPlan';
import { equipmentItems } from '../lib/equipment';
import { syncMessage } from './Dispositivos';

interface Providers { id: 'ollama' | 'codex-cli' | 'claude-code' | 'compatible'; destination: string; models: string[]; available: boolean; reason?: string; selectedModel?: string }

export function Assistente() {
  const t = useT();
  const { online } = useSyncExternalStore(subscribeOffline, offlineSnapshot);
  const [params] = useSearchParams();
  const reviewMode = params.get('aba') === 'revisao';
  const importing = !reviewMode && params.get('modo') === 'port';
  const [end, setEnd] = useState(toISO(new Date()));
  const [providers, setProviders] = useState<Providers>();
  const [connectionError, setConnectionError] = useState<SyncError>();
  const [model, setModel] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReviewResult>();
  const [baseline, setBaseline] = useState<Routine[]>([]);
  const [selected, setSelected] = useState<Suggestion>();
  const call = useRef<AbortController>(null);
  const workouts = useLiveQuery(() => db.workouts.toArray(), []);
  const routines = useLiveQuery(() => db.routines.toArray(), []);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const settings = useLiveQuery(getSettings, []);
  const edits = useLiveQuery(() => db.coachEdits.toArray(), []);
  const pending = useLiveQuery(() => db.syncOutbox.count(), []);
  const preview = end && workouts && routines && exercises
    ? weeklyReview(end, workouts, routines, exercises, equipmentItems(settings), settings) : undefined;

  const refreshProvider = useCallback(async (initializeDate = false) => {
    try {
      const session = await sessionInfo();
      if (initializeDate) {
        const parts = new Intl.DateTimeFormat('en-CA', {
          year: 'numeric', month: '2-digit', day: '2-digit', timeZone: session.timeZone,
        }).formatToParts(new Date());
        setEnd(['year', 'month', 'day'].map((part) => parts.find((item) => item.type === part)?.value).join('-'));
      }
      const next = await api<Providers>('/coach/providers');
      setProviders(next);
      setModel(next.models.includes(next.selectedModel ?? '') ? next.selectedModel! : next.selectedModel ? '' : next.models[0] ?? '');
      setConnectionError(undefined);
    } catch (error) {
      setProviders(undefined);
      setModel('');
      setConnectionError(error instanceof SyncError ? error : new SyncError('SERVER_ERROR'));
    }
  }, []);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await work(); }
    catch (error) { setError(error instanceof SyncError && error.code === 'STALE_PROPOSAL' ? t('coach.stale') : syncMessage(error, t)); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (!importing && online) void refreshProvider(true);
    return () => call.current?.abort();
  }, [refreshProvider, importing, online]);

  const noServer = connectionError?.code === 'NO_SERVER';
  const claude = providers?.id === 'claude-code';
  const external = providers?.id === 'codex-cli' || claude;
  const externalName = claude ? 'Claude' : 'Codex';
  const unavailableKey = !external ? 'coach.unavailable'
    : claude ? (providers.reason === 'CLAUDE_LOGIN_REQUIRED' ? 'coach.claudeLoginRequired' : 'coach.claudeUnavailable')
    : providers.reason === 'CODEX_LOGIN_REQUIRED' ? 'coach.codexLoginRequired' : 'coach.codexUnavailable';
  const providerStatus = !online ? t('offline.aiNeedsConnection') : noServer ? t('coach.serverRequired')
    : connectionError ? syncMessage(connectionError, t)
    : !providers ? t('coach.checking')
    : !providers.available ? t(unavailableKey)
    : !providers.models.length ? t('coach.modelUnavailable')
    : !model ? t('coach.modelMissing') : claude ? 'Claude Code · Claude' : external ? 'Codex CLI · ChatGPT' : providers.id === 'compatible' ? t('engines.compatTitle') : 'Ollama';

  function generate() {
    if (!online || !preview || !routines) return;
    setResult(undefined);
    setSelected(undefined);
    setBaseline(routines);
    call.current = new AbortController();
    const controller = call.current;
    void run(async () => {
      try {
        const response = await post<ReviewResult>('/coach/reviews', { ...preview, model, provider: providers?.id, lang: settings?.lang }, controller.signal);
        if (!controller.signal.aborted) setResult(response);
      } catch (error) {
        if (!controller.signal.aborted) throw error;
        setNotice(t('coach.canceled'));
      } finally { call.current = null; }
    });
  }

  return (
    <div className="coach-workspace">
      <header className="coach-page-header">
        <div><h1>{t('coach.title')}</h1><p className="hint">{t('coach.workspaceIntro')}</p></div>
        <Link className="btn ghost" to="/perfil/ia"><PlugZap size={16} aria-hidden />{t('engines.title')}</Link>
      </header>
      {!importing && <div className="coach-engine-status">
        <div><strong>{t('engines.current')}</strong><p role="status">{providerStatus}</p></div>
        {providers?.available && model && <span>{external && !claude && model === 'default' ? t('coach.codexDefaultModel') : model}</span>}
      </div>}
      <nav className="coach-modes" aria-label={t('coach.title')}>
        <Link to="/perfil/assistente" aria-current={!reviewMode ? 'page' : undefined}>{t('port.planTab')}</Link>
        <Link to="/perfil/assistente?aba=revisao" aria-current={reviewMode ? 'page' : undefined}>{t('coach.weekly')}</Link>
      </nav>
      {!reviewMode ? (
        <CoachPlan exercises={exercises} workouts={workouts} settings={settings} model={online ? model : ''} destination={providers?.destination}
          provider={providers?.id} external={external ? externalName : undefined} />
      ) : (
          <section className="card self-host-card">
            <h2>{t('coach.weekly')}</h2>
            <label>{t('coach.lastDate')}<input type="date" required disabled={busy} value={end} onChange={(event) => {
              setEnd(event.target.value);
              setResult(undefined);
              setSelected(undefined);
            }} /></label>
            <h3>{t('coach.preview')}</h3>
            {preview && (
              <>
                <p className="hint">{preview.start} – {preview.end}</p>
                <dl className="coach-metrics">
                  <div><dt>{t('sync.kind.workouts')}</dt><dd>{preview.workouts}</dd></div>
                  <div><dt>{t('hist.workSets')}</dt><dd>{preview.sets}</dd></div>
                  <div><dt>{t('hist.volume')}</dt><dd>{new Intl.NumberFormat(document.documentElement.lang).format(preview.volume)} kg</dd></div>
                </dl>
                {pending ? <p className="hint">{t('coach.pending')}</p> : null}
                {preview.performance?.map(s=><p className="hint" key={s.goal+s.role}>{t('coach.goal.'+s.goal)} · {t('coach.role.'+s.role)} · {s.sessions} {settings?.lang==='en'?'sessions over 42 days':'sessões em 42 dias'} · {s.doneSets}/{s.plannedSets} {t('hist.workSets')} · {s.completed} {settings?.lang==='en'?'complete':'completas'} · {s.difficult} {settings?.lang==='en'?'difficult':'difíceis'} · {s.comfortable} {settings?.lang==='en'?'comfortable':'confortáveis'}</p>)}
                <details><summary>{t('coach.candidates', [preview.candidates.length])}</summary>
                  <ul className="self-host-list">{preview.candidates.map((item) => (
                    <li key={item.routineId + ':' + item.index + ':' + item.toId}>{item.fromName} → {item.toName}</li>
                  ))}</ul>
                </details>
                {providers && <p>{t('coach.destination', [providers.destination])}</p>}
                <div className="self-host-actions">
                  <button className="btn" type="button" disabled={busy || !online || !model || !preview.workouts} onClick={generate}>{external ? t('coach.sendReview', [externalName]) : t('coach.generate')}</button>
                  {call.current && <button className="btn ghost" type="button" onClick={() => call.current?.abort()}>{t('tg.cancel')}</button>}
                </div>
              </>
            )}
            {notice && <p className="feedback" role="status">{notice}</p>}
            {error && <p className="feedback error" role="alert">{error}</p>}
            {result && (
              <div className="self-host-card">
                <h3>{t('coach.review')}</h3>
                <p>{result.summary}</p>
                {result.suggestions.map((suggestion) => {
                  const key = suggestion.routineId + ':' + suggestion.index + ':' + suggestion.toId;
                  const isSelected = selected === suggestion;
                  return <div className="coach-proposal" key={key}>
                    <p>{baseline.find((routine) => routine.id === suggestion.routineId)?.name}</p>
                    <p><strong>{t('coach.current')}</strong> {suggestion.fromName}</p>
                    <p><strong>{t('coach.suggested')}</strong> {suggestion.toName}</p>
                    <p className="hint">{suggestion.reason}</p>
                    <div className="self-host-actions">
                      {!isSelected ? <button type="button" className="btn ghost" onClick={() => setSelected(suggestion)}>{t('coach.reviewChange')}</button>
                        : <><button type="button" className="btn ghost" onClick={() => setSelected(undefined)}>{t('tg.cancel')}</button>
                          <button className="btn" disabled={busy || !settings} type="button" onClick={() => void run(async () => {
                            const original = baseline.find((routine) => routine.id === suggestion.routineId);
                            if (!original || !settings) throw new SyncError('STALE_PROPOSAL');
                            if (await db.syncState.get('installation')) {
                              await syncNow();
                              if (syncRuntime().status !== 'updated') throw new SyncError('STALE_PROPOSAL');
                            }
                            await applySuggestion(suggestion, original);
                            setSelected(undefined);
                            setResult(undefined);
                            setNotice(t('coach.applied'));
                          })}>{t('coach.apply')}</button></>}
                    </div>
                  </div>;
                })}
              </div>
            )}
            {edits?.map((edit) => <div className="self-host-actions" key={edit.id}>
              <span>{edit.after.name}</span>
              <button className="btn ghost" type="button" disabled={busy} onClick={() => void run(async () => {
                await undoSuggestion(edit.id);
                setNotice(t('coach.undone'));
              })}>{t('coach.undo')}</button>
            </div>)}
          </section>
      )}
    </div>
  );
}
