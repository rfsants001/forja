import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowDownToLine, CheckCircle2, ExternalLink, RefreshCw } from 'lucide-react';
import { useSessionStore } from '../store/session';
import { sessionStorageFailed } from '../lib/session-storage';
import { anyWorkout } from '../lib/training-profiles';
import '../styles/desktop-updates.css';

type Option = 'auto' | 'download' | 'onClose' | 'beta';
type State = {
  version: string;
  phase: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'current' | 'installing';
  prefs: Record<Option, boolean>;
  offer: null | { version: string; bytes: number; notes: string };
  progress: number;
  checked: number;
  later: boolean;
  error: null | 'invalid' | 'network' | 'blocked' | 'storage' | 'install';
};
declare global {
  interface Window {
    forjaUpdates?: {
      state: () => Promise<State>;
      watch: (fn: (state: State) => void) => () => void;
      guard: (fn: () => boolean) => void;
      option: (name: Option, value: boolean) => Promise<boolean>;
      check: () => Promise<boolean>;
      download: () => Promise<boolean>;
      install: () => Promise<boolean>;
      later: () => Promise<boolean>;
      history: () => Promise<void>;
    };
  }
}
const api = window.forjaUpdates;
function useUpdates() {
  const [state, set] = useState<State>();
  useEffect(() => {
    if (!api) return;
    let waiting = true;
    const stop = api.watch(value => { waiting = false; set(value); });
    void api.state().then(value => { if (waiting) set(value); });
    return () => { waiting = false; stop(); };
  }, []);
  return state;
}

function canInstall() {
  try {
    return !useSessionStore.getState().active && !anyWorkout() && !sessionStorageFailed()
      && !document.querySelector('dialog[open], [aria-modal="true"], .startup-intro')
      && !/^\/(treino$|treinos\/rotina\/|perfil\/assistente)/.test(location.pathname);
  } catch { return false; }
}

const options = [
  ['auto', 'Verificar ao abrir e a cada 24 horas', 'Check at startup and every 24 hours'],
  ['download', 'Baixar em segundo plano', 'Download in the background'],
  ['onClose', 'Instalar ao fechar o Forja', 'Install when closing Forja'],
  ['beta', 'Receber versões beta', 'Include beta releases'],
] as const;
const errors = {
  invalid: ['Falha de integridade. Instalação bloqueada.', 'Integrity check failed. Installation blocked.'],
  network: ['Falha ao acessar a versão. Verifique sua conexão e tente de novo.', 'Release unavailable. Check your connection and try again.'],
  blocked: ['Finalize o treino e feche editores e janelas de diálogo antes de atualizar.', 'Finish your workout and close editors and dialogs before updating.'],
  storage: ['Não foi possível acessar os arquivos de atualização.', 'Could not access update files.'],
  install: ['A instalação falhou. A versão anterior foi mantida. Tente novamente.', 'Installation failed. The previous version was kept. Please retry.']
};

function Offer({ state: s, en, notice = false }: { state: State; en: boolean; notice?: boolean }) {
  const [open, setOpen] = useState(false);
  const active = useSessionStore(store => !!store.active);
  const m = s.offer;
  if (!m || !api) return null;
  const ready = s.phase === 'ready';
  const blocked = active || anyWorkout() || sessionStorageFailed();
  const details = en ? 'What’s new' : 'Ver novidades';
  return <div className="update-offer">
    <div aria-live="polite">
      <strong>Forja {m.version} {ready ? (en ? 'ready' : 'pronto para instalar') : (en ? 'available' : 'disponível')}</strong>
      {s.phase === 'downloading' ? <>
        <p>{en ? 'Downloading' : 'Baixando'} · {s.progress}%</p>
        <progress max="100" value={s.progress} aria-label={en ? 'Download progress' : 'Progresso do download'} />
      </> : ready ? <p>{blocked || s.error === 'blocked' ? errors.blocked[en ? 1 : 0]
        : s.prefs.onClose && !s.later ? (en ? 'Installs when you close Forja.' : 'Instala ao fechar o Forja.')
        : (en ? 'Restart when you’re ready.' : 'Reinicie quando quiser atualizar.')}</p>
        : <p>{Math.ceil(m.bytes / 1048576)} MB · Windows x64</p>}
    </div>
    <div className="update-actions">
      {ready && <button className="btn primary" disabled={blocked} onClick={() => void api.install()}>
        <RefreshCw size={15} aria-hidden />{en ? 'Update and restart' : 'Atualizar e reiniciar'}</button>}
      {s.phase === 'available' && <button className="btn primary" onClick={() => void api.download()}>
        <ArrowDownToLine size={16} aria-hidden />{en ? 'Download' : 'Baixar agora'}</button>}
      <button className="update-link" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? (en ? 'Hide notes' : 'Ocultar novidades') : details}</button>
      {notice && s.phase !== 'downloading' && <button className="update-link" onClick={() => void api.later()}>
        {en ? 'Later' : 'Mais tarde'}</button>}
    </div>
    {open && <p className="update-notes">{m.notes.replace(/^#{1,4} +/gm, '').replace(/^- /gm, '• ')}</p>}
  </div>;
}

export function UpdateNotice({ en }: { en: boolean }) {
  const s = useUpdates();
  const { pathname } = useLocation();
  const active = useSessionStore(store => !!store.active);
  useEffect(() => {
    api?.guard(canInstall);
    return () => api?.guard(() => false);
  }, []);
  if (!s?.offer || active || s.later || !['/', '/treinos'].includes(pathname)
      || !['ready', 'available', 'downloading'].includes(s.phase)) return null;
  return <aside className="desktop-notice" aria-label={en ? 'Forja update' : 'Atualização do Forja'}>
    <Offer state={s} en={en} notice />
  </aside>;
}

export function UpdatePanel({ en }: { en: boolean }) {
  const s = useUpdates();
  if (!s || !api) return null;
  const busy = ['checking', 'downloading', 'installing'].includes(s.phase);
  const latest = s.phase === 'current' && !s.error;
  return <section className="card desktop-updates" id="profile-updates" aria-labelledby="updates-heading">
    <header>
      <div><h2 id="updates-heading">{en ? 'Updates' : 'Atualizações'}</h2>
        <p>Forja {s.version} · {s.prefs.beta ? 'Beta' : en ? 'Stable' : 'Estável'}</p>
      </div>
      <RefreshCw size={20} aria-hidden className={busy ? 'update-busy' : ''} />
    </header>
    <div role="status">
      {s.error && <p className="update-error">{errors[s.error][en ? 1 : 0]}</p>}
      {latest && <p className="update-success"><CheckCircle2 size={16} aria-hidden />
        {en ? 'You’re up to date' : 'Você está na versão mais recente'}</p>}
      {s.phase === 'checking' && <p>{en ? 'Checking…' : 'Verificando…'}</p>}
      {s.phase === 'installing' && <p>{en ? 'Verifying installer…' : 'Validando instalador…'}</p>}
      {!!s.checked && <p>{en ? 'Last checked' : 'Última verificação'} · {new Date(s.checked).toLocaleString(en ? 'en-US' : 'pt-BR', { dateStyle:'short', timeStyle:'short' })}</p>}
    </div>
    {s.offer && <Offer state={s} en={en} />}
    <div>{options.map(([key, pt, eng]) => <label className="update-option" key={key}>
      <span>{en ? eng : pt}</span>
      <input type="checkbox" role="switch" checked={s.prefs[key]} disabled={busy}
        onChange={e => void api.option(key, e.target.checked)} />
    </label>)}</div>
    {s.prefs.beta && <p>{en ? 'Beta builds may be unstable. Leaving beta waits for the next newer stable release.'
      : 'Versões beta podem ser instáveis. Ao sair, aguarde uma versão estável mais recente.'}</p>}
    {s.later && s.offer && <p>{en ? 'Postponed until the next launch.' : 'Adiada até a próxima abertura do Forja.'}</p>}
    <div className="update-actions">
      <button className="btn ghost" disabled={busy} onClick={() => void api.check()}>{en ? 'Check now' : 'Verificar agora'}</button>
      <button className="update-link" onClick={() => void api.history()}>
        {en ? 'Release history' : 'Histórico de novidades'}<ExternalLink size={14} aria-hidden /></button>
    </div>
  </section>;
}
