import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

const steps = [
  { route: '/', target: '.profile-switch',
    pt: ['Separe casa e academia', 'Troque de perfil aqui. Cada um tem sua agenda, seus equipamentos e seu histórico. Cadastre o que tem em casa em Perfil → Equipamentos.'],
    en: ['Keep home and gym separate', 'Switch profiles here. Each has its own schedule, equipment and history. Add your home gear under Profile → Equipment.'] },
  { route: '/treinos', target: '.workout-tools',
    pt: ['Monte sua rotina', 'Uma rotina reúne os exercícios de uma sessão. Use um plano pronto, crie com IA, importe um plano ou monte o seu do zero.'],
    en: ['Build a routine', 'A routine groups the exercises for one session. Choose a starter plan, use AI, import a plan or build your own.'] },
  { route: '/treinos', target: '#agenda .week-row, #agenda .card:first-child:not(:has(.week-row))',
    pt: ['Organize a semana', 'Depois de criar uma rotina, escolha em quais dias ela se repete. Para mudar apenas um dia, use o ajuste por data.'],
    en: ['Plan your week', 'Once you have a routine, choose which days it repeats on. To change a single day, use a date override.'] },
  { route: '/', target: '.journal-start',
    pt: ['Treine pela tela Hoje', 'Com uma rotina marcada, este botão inicia ou retoma a sessão. Registre as séries conforme avança e finalize para guardar o resultado.'],
    en: ['Train from Today', 'With a routine scheduled, this button starts or resumes a session. Log each set as you go, then finish to save the result.'] },
  { route: '/', target: '.journal-stats .journal-panel-link',
    pt: ['Acompanhe sua evolução', 'Abra Progresso para comparar suas cargas. Em Histórico, confira cada sessão. Reveja o tour em Hoje ou Perfil pelo Guia do Forja.'],
    en: ['Track your progress', 'Open Progress to compare weights and History to review each session. Replay the tour from Forja guide on Today or Profile.'] },
];

export function ProductTour({ en, onClose }: { en: boolean; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const highlight = useRef<HTMLDivElement>(null);
  const step = steps[index]!;
  const last = index === steps.length - 1;
  const [title, description] = en ? step.en : step.pt;

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  useLayoutEffect(() => {
    const panel = card.current!;
    const ring = highlight.current!;
    ring.hidden = true;
    panel.style.removeProperty('top');
    panel.style.removeProperty('left');
    panel.querySelector('h2')?.focus({ preventScroll: true });
    panel.scrollTop = 0;
    if (pathname !== step.route) {
      navigate(step.route, { replace: true });
      return;
    }

    // Keep the dialog usable even while a lazy route loads or if a target is unavailable.
    let frame = 0;
    let target: HTMLElement | null = null;
    function position() {
      const element = document.querySelector<HTMLElement>(step.target);
      if (!element || !element.offsetHeight) {
        ring.hidden = true;
        return;
      }
      if (element !== target) {
        if (target) sizes.unobserve(target);
        target = element;
        sizes.observe(element);
      }
      const gap = 16;
      const height = innerHeight;
      const width = document.documentElement.clientWidth;
      const room = height - panel.offsetHeight - 3 * gap;
      let rect = element.getBoundingClientRect();
      // Scroll only as far as necessary, then measure again after clamping at page edges.
      if (rect.top < gap || rect.bottom > height - gap ||
          (rect.top < panel.offsetHeight + gap * 2 && rect.bottom > height - panel.offsetHeight - gap * 2)) {
        window.scrollBy({ top: rect.top - gap - Math.max(0, (room - rect.height) / 2), behavior: 'instant' });
        rect = element.getBoundingClientRect();
      }
      const below = height - rect.bottom >= rect.top;
      const top = below ? rect.bottom + gap : rect.top - panel.offsetHeight - gap;
      const left = rect.left + (rect.width - panel.offsetWidth) / 2;
      const y = Math.max(10, Math.min(height - panel.offsetHeight - 10, top));
      panel.style.top = y + 'px';
      panel.style.left = Math.max(10, Math.min(width - panel.offsetWidth - 10, left)) + 'px';
      ring.hidden = rect.bottom > y - 5 && rect.top < y + panel.offsetHeight + 5;
      Object.assign(ring.style, { left: rect.left - 4 + 'px', top: rect.top - 4 + 'px',
        width: rect.width + 8 + 'px', height: rect.height + 8 + 'px' });
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(position);
    }
    const sizes = new ResizeObserver(schedule);
    sizes.observe(panel);
    sizes.observe(document.body);
    const changes = new MutationObserver(schedule);
    changes.observe(document.getElementById('conteudo')!, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule);
    document.addEventListener('animationend', schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      changes.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule);
      document.removeEventListener('animationend', schedule);
    };
  }, [step, pathname, navigate]);

  return (
    <dialog ref={dialog} className="product-tour" aria-labelledby="tour-title" aria-describedby="tour-body"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowLeft' && index > 0) setIndex(index - 1);
        if (event.key === 'ArrowRight' && !last) setIndex(index + 1);
      }}>
      <div ref={highlight} className="tour-ring" aria-hidden="true" hidden />
      <div className="tour-card" ref={card}>
        <header>
          <span>{en ? 'Forja guide' : 'Guia do Forja'} · {index + 1} / {steps.length}</span>
          <button aria-label={en ? 'Close tour' : 'Fechar tour'} onClick={onClose}><X size={20} aria-hidden /></button>
        </header>
        <div className="tour-progress" aria-hidden="true">{steps.map((item, i) =>
          <span key={item.target} className={i <= index ? 'filled' : ''} />)}</div>
        <div key={index} className="tour-copy">
          <h2 id="tour-title" tabIndex={-1} aria-describedby="tour-body">{title}</h2>
          <p id="tour-body">{description}</p>
        </div>
        <footer>
          {index > 0 ? <button className="intro-button quiet" onClick={() => setIndex(index - 1)}>
            <ArrowLeft size={16} aria-hidden />{en ? 'Back' : 'Voltar'}</button>
            : <button className="intro-button quiet" onClick={onClose}>{en ? 'Skip tour' : 'Pular tour'}</button>}
          <button className="intro-button primary" onClick={last ? onClose : () => setIndex(index + 1)}>
            {last ? (en ? 'Finish' : 'Concluir') : (en ? 'Next' : 'Avançar')}
            {last ? <Check size={16} aria-hidden /> : <ArrowRight size={16} aria-hidden />}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
