import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, CalendarDays, Compass, Dumbbell, LockKeyhole, Sparkles } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Settings } from '@forja/core';
import { updateSettings } from '../db/repo';
import { t as translate, type Lang } from '../lib/i18n';
import { useSessionStore } from '../store/session';
import { ProductTour } from './ProductTour';
import '../styles/startup.css';

export const OpenGuide = createContext(() => {});

const starts = [
  { Icon: CalendarDays, to: '/treinos?planos=1', pt: ['Planos prontos', 'Veja a semana antes de aplicar.'], en: ['Starter plans', 'Preview a week before applying it.'] },
  { Icon: Sparkles, to: '/perfil/assistente#montar-treino', pt: ['Criar com IA', 'Escolha local, objetivo e dias.'], en: ['Create with AI', 'Choose a location, goal and days.'] },
  { Icon: Dumbbell, to: '/treinos/rotina/nova', pt: ['Criar do zero', 'Escolha exercícios, séries e cargas.'], en: ['Start from scratch', 'Pick exercises, sets and weights.'] },
] as const;

/** Mounted before local initialization, so startup never waits on a blank root. */
export function AppStartup({ initialization, children }: { initialization: Promise<Settings>; children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [phase, setPhase] = useState<'boot' | 'intro' | 'ready' | 'tour' | 'error'>('boot');
  const [lang, setLang] = useState<Lang>('pt');
  const [hideIntro, setHideIntro] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const replay = useRef(false);
  const entry = useRef(location);
  const t = (key: string) => translate(key, lang);
  const en = lang === 'en';

  useEffect(() => {
    let cancelled = false;
    void initialization.then((settings) => {
      if (cancelled) return;
      setLang(settings.lang ?? 'pt');
      setPhase(settings.hideIntro || useSessionStore.getState().active || entry.current.pathname === '/conectar'
        ? 'ready' : 'intro');
    }).catch(() => { if (!cancelled) setPhase('error'); });
    return () => { cancelled = true; };
  }, [initialization]);

  useEffect(() => {
    if (phase !== 'ready' && phase !== 'intro') return;
    const selector = phase === 'intro' ? '#intro-title' : replay.current ? '.guide-trigger' : '#conteudo';
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  function openGuide() {
    entry.current = location;
    replay.current = true;
    setLang(document.documentElement.lang === 'en' ? 'en' : 'pt');
    window.scrollTo(0, 0);
    setPhase('intro');
  }

  async function finish(to?: string) {
    if (saving) return;
    setSaving(true);
    setError(false);
    try {
      if (hideIntro && !replay.current) await updateSettings({ hideIntro: true });
      if (to && to !== 'tour') {
        replay.current = false;
        navigate(to);
      }
      setPhase(to === 'tour' ? 'tour' : 'ready');
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  if (phase === 'ready' || phase === 'tour') return (
    <OpenGuide.Provider value={openGuide}>
      {children}
      {phase === 'tour' && <ProductTour en={en} onClose={() => {
        window.scrollTo(0, 0);
        navigate(entry.current, { replace: true, state: entry.current.state });
        setPhase('ready');
      }} />}
    </OpenGuide.Provider>
  );

  if (phase === 'boot' || phase === 'error') return (
    <main className="startup-boot" aria-labelledby="startup-title">
      <div className={'startup-mark' + (phase === 'boot' ? ' is-loading' : '')}>
        <img src="/favicon.svg" width="64" height="64" alt="" />
      </div>
      <p className="startup-eyebrow">FORJA</p>
      <h1 id="startup-title">{t('startup.title')}</h1>
      <p role={phase === 'error' ? 'alert' : 'status'}>{t(phase === 'error' ? 'startup.error' : 'startup.loading')}</p>
      {phase === 'boot' ? <div className="startup-loader" aria-hidden="true"><span /></div>
        : <button className="intro-button primary" onClick={() => window.location.reload()}>{t('startup.retry')}</button>}
    </main>
  );

  return (
    <main className="startup-intro" aria-label={t('intro.label')}>
      <div className="intro-shell">
        <header className="intro-header">
          <div className="intro-brand"><img src="/favicon.svg" width="30" height="30" alt="" />FORJA</div>
          <button className="intro-button quiet" disabled={saving} onClick={() => void finish()}>
            {replay.current ? (en ? 'Back to Today' : 'Voltar para Hoje') : t('intro.skip')} <ArrowRight size={16} aria-hidden />
          </button>
        </header>
        <div className="intro-body">
          <section className="intro-copy">
            <p className="startup-eyebrow">{en ? 'Welcome to Forja' : 'Boas-vindas ao Forja'}</p>
            <h1 id="intro-title" tabIndex={-1}>{en ? 'Your workout,' : 'Seu treino,'}<br/><em>{en ? 'day by day.' : 'dia a dia.'}</em></h1>
            <p>{en ? 'Plan your week. Open Today to log sets, reps and weights as you train. Follow your progress over time.'
              : 'Monte sua semana. Em Hoje, registre séries, repetições e cargas durante o treino. Acompanhe sua evolução em Progresso.'}</p>
            <button className="intro-button primary" disabled={saving} onClick={() => void finish('tour')}>
              <Compass size={19} aria-hidden />{en ? 'Take the tour' : 'Fazer tour guiado'}<span>{en ? '5 steps' : '5 etapas'}</span>
            </button>
          </section>
          <section className="intro-choices">
            <h2>{en ? 'Or go straight to a workout' : 'Ou vá direto ao treino'}</h2>
            {starts.map(({ Icon, to, ...copy }) => (
              <button key={to} disabled={saving} onClick={() => void finish(to)}>
                <Icon size={22} aria-hidden /><span><strong>{copy[lang][0]}</strong>{copy[lang][1]}</span><ArrowRight size={18} aria-hidden />
              </button>
            ))}
          </section>
        </div>
        <footer className="intro-footer">
          <p><LockKeyhole size={17} aria-hidden />{en
            ? 'Saved on this device by default. AI is optional and sends workout details to your chosen provider.'
            : 'Por padrão, os dados ficam neste aparelho. A IA é opcional e envia dados do treino ao provedor escolhido.'}</p>
          {replay.current ? <span>{en ? 'Today → Forja guide' : 'Hoje → Guia do Forja'}</span> :
            <label className="intro-hide"><input type="checkbox" checked={hideIntro} disabled={saving}
              onChange={(event) => setHideIntro(event.target.checked)} />{t('intro.hide')}</label>}
          {error && <p className="intro-error" role="alert">{t('intro.saveError')}</p>}
        </footer>
      </div>
    </main>
  );
}
