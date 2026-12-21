import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, CalendarDays, Compass, Dumbbell, LockKeyhole, Sparkles } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Settings } from '@forja/core';
import { resetTips } from '../lib/onboarding';
import { updateSettings } from '../db/repo';
import { t as translate, type Lang } from '../lib/i18n';
import { useSessionStore } from '../store/session';
import { ProductTour } from './ProductTour';
import '../styles/startup.css';

export const GuideContext = createContext({ openGuide() {}, touring: false });

const starts = [
  { Icon: CalendarDays, to: '/treinos?planos=1', pt: ['Planos prontos', 'Veja a semana antes de aplicar.'], en: ['Starter plans', 'Preview a week before applying it.'] },
  { Icon: Sparkles, to: '/perfil/assistente#montar-treino', pt: ['Criar com IA', 'Escolha local, objetivo e dias.'], en: ['Create with AI', 'Choose a location, goal and days.'] },
  { Icon: Dumbbell, to: '/treinos/rotina/nova', pt: ['Criar do zero', 'Escolha exercícios, séries e cargas.'], en: ['Start from scratch', 'Pick exercises, sets and weights.'] },
] as const;

/** Mounted before local initialization, so startup never waits on a blank root. */
export function AppStartup({ initialization, children }: { initialization: Promise<{ settings: Settings; first: boolean }>; children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [phase, setPhase] = useState<'boot' | 'intro' | 'ready' | 'tour' | 'error'>('boot');
  const [lang, setLang] = useState<Lang>('pt');
  const [reset, setReset] = useState<'initial' | 'done' | 'temporary'>('initial');
  const [saving, setSaving] = useState(false);
  const replay = useRef(false);
  const entry = useRef(location);
  const t = (key: string) => translate(key, lang);
  const en = lang === 'en';

  useEffect(() => {
    let cancelled = false;
    void initialization.then(({ settings, first }) => {
      if (cancelled) return;
      setLang(settings.lang ?? 'pt');
      setPhase(!first || settings.hideIntro || useSessionStore.getState().active || entry.current.pathname === '/conectar'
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
    setReset('initial');
    setLang(document.documentElement.lang === 'en' ? 'en' : 'pt');
    window.scrollTo(0, 0);
    setPhase('intro');
  }

  async function finish(to?: string) {
    if (saving) return;
    setSaving(true);
    if (!replay.current) {
      // Preserve this preference in legacy backups. The installation also remembers
      // first use independently, so an unavailable write must not trap the user.
      await updateSettings({ hideIntro: true }).catch(() => undefined);
    }
    if (to && to !== 'tour') {
      replay.current = false;
      navigate(to);
    }
    setSaving(false);
    setPhase(to === 'tour' ? 'tour' : 'ready');
  }

  const app = (
    <GuideContext.Provider value={{ openGuide, touring: phase === 'tour' }}>
      {children}
      {phase === 'tour' && <ProductTour en={en} onClose={() => {
        window.scrollTo(0, 0);
        navigate(entry.current, { replace: true, state: entry.current.state });
        setPhase('ready');
      }} />}
    </GuideContext.Provider>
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

  const back = entry.current.pathname === '/perfil'
    ? (en ? 'Back to Profile' : 'Voltar ao Perfil') : (en ? 'Back to Today' : 'Voltar para Hoje');
  return <>
    <div className="guide-app" hidden={phase === 'intro'}>
      {(phase !== 'intro' || replay.current) && app}
    </div>
    {phase === 'intro' && <main className="startup-intro" aria-label={t('intro.label')}>
      <div className="intro-shell">
        <header className="intro-header">
          <div className="intro-brand"><img src="/favicon.svg" width="30" height="30" alt="" />FORJA</div>
          <button className="intro-button quiet" disabled={saving} onClick={() => void finish()}>
            {replay.current ? back : t('intro.skip')} <ArrowRight size={16} aria-hidden />
          </button>
        </header>
        <div className="intro-body">
          <section className="intro-copy">
            <p className="startup-eyebrow">{replay.current ? (en ? 'Forja guide' : 'Guia do Forja') : (en ? 'Welcome to Forja' : 'Boas-vindas ao Forja')}</p>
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
          {replay.current ? <div className="guide-reset">
            {reset === 'initial'
              ? <button className="intro-button quiet" onClick={() => setReset(resetTips() ? 'done' : 'temporary')}>
                {en ? 'Turn tips back on' : 'Reativar dicas'}
              </button>
              : <span role="status">{reset === 'done'
                ? (en ? 'Plan and workout tips are on.' : 'Dicas do plano e do treino reativadas.')
                : (en ? 'Tips enabled for this session only.' : 'Dicas reativadas só nesta sessão.')}</span>}
          </div> : <span>{en ? 'Replay anytime in Today → Forja guide' : 'Reveja quando quiser em Hoje → Guia do Forja'}</span>}
        </footer>
      </div>
    </main>}
  </>;
}
