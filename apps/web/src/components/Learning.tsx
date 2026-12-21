import { useEffect, useRef, useState } from 'react';
import { Lightbulb, Sparkles, X } from 'lucide-react';
import { acknowledgeNews, dismissTips, hasSeen, newsPending, newsVersion, remember, topics, type Topic } from '../lib/onboarding';

const copy: Record<Topic, [string,string]> = {
  venue: [
    'O local vale para este plano. Para manter agendas separadas para casa e academia, crie outro perfil em Hoje.',
    'Location applies to this plan. For separate home and gym schedules, create another profile in Today.',
  ],
  days: [
    'Vai fazer corpo inteiro? Marque os dias aqui e escolha Corpo inteiro na próxima etapa.',
    'Training full body? Pick your days here and select Full body in the next step.',
  ],
  priorities: [
    'Para fazer 60 min de musculação e mais 30 de cardio, ative Cardio todo dia e escolha Somar à musculação.',
    'For 60 min of lifting plus 30 min of cardio, enable daily cardio and select After strength training.',
  ],
  review: [
    'Esta é uma prévia. Confira os exercícios, as séries e o tempo antes de salvar. A agenda só muda com sua confirmação.',
    'This is a preview. Check exercises, sets and time before saving. Your schedule only changes when you confirm.',
  ],
  sets: [
    'Cada linha é uma série. Ajuste as repetições e a carga que usou. Marque o ✓ ao terminar a série.',
    'Each row is a set. Enter the reps and weight you used. Select ✓ when the set is done.',
  ],
  timer: [
    'Use o cronômetro ou informe os segundos realizados. Marque o ✓ para registrar a série.',
    'Use the timer or enter the seconds you completed. Select ✓ to log the set.',
  ],
  rest: [
    'Ao marcar a série, o descanso começa. Aguarde o contador ou use Pular descanso para continuar.',
    'Rest started when you logged the set. Wait for the timer or skip the break to log another set.',
  ],
  finish: [
    'Todas as séries estão marcadas. Finalize o treino para salvar a sessão e consultá-la no Histórico.',
    'Every set is checked off. Finish the workout to save the session to History.',
  ],
};

export function FirstTip({ topic, en }: { topic: Topic; en: boolean }) {
  // Remount only on an actual change of task, never on timer ticks or set edits.
  return <LearningTip key={topic} topic={topic} en={en} />;
}

function LearningTip({ topic, en }: { topic: Topic; en: boolean }) {
  const [visible, setVisible] = useState(() => !hasSeen(topic));
  const ref = useRef<HTMLElement>(null);
  const plan = topics.plan.some(item => item === topic);
  const label = plan ? (en ? 'First plan' : 'Primeiro plano') : (en ? 'First workout' : 'Primeiro treino');
  const close = plan ? (en ? 'Dismiss plan tips' : 'Dispensar dicas do plano')
    : (en ? 'Dismiss workout tips' : 'Dispensar dicas do treino');
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    // A hint below the fold should remain eligible until the person sees it.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry && entry.intersectionRatio >= .5) {
        remember(topic);
        observer.disconnect();
      }
    }, { threshold: .5 });
    observer.observe(target);
    return () => observer.disconnect();
  }, [topic]);

  if (!visible) return null;
  return <aside className="learning-tip" ref={ref} data-topic={topic} aria-label={label}>
    <Lightbulb size={17} aria-hidden />
    <div><strong>{label}</strong><p>{copy[topic][en ? 1 : 0]}</p></div>
    <button type="button" aria-label={close} title={close} onClick={() => {
      dismissTips(plan ? 'plan' : 'workout');
      setVisible(false);
    }}><X size={17} aria-hidden /></button>
  </aside>;
}

export function ReleaseNote({ en }: { en: boolean }) {
  const [visible, setVisible] = useState(newsPending);
  useEffect(() => { if (visible) acknowledgeNews(); }, [visible]);
  if (!visible) return null;
  return <aside className="learning-tip release-note" aria-labelledby="release-note-title">
    <Sparkles size={18} aria-hidden />
    <div>
      <strong id="release-note-title">{en ? 'What’s new' : 'Novidades'} · {newsVersion}</strong>
      <p>{en ? 'Get tips as you plan and log a workout. Open Forja guide from Today or Profile to replay the tour or turn tips back on.'
        : 'Agora você recebe dicas ao montar e registrar o treino. Abra o Guia do Forja em Hoje ou Perfil para rever o tour ou reativar as dicas.'}</p>
    </div>
    <button type="button" aria-label={en ? 'Dismiss update' : 'Fechar novidades'} onClick={() => setVisible(false)}>
      <X size={18} aria-hidden />
    </button>
  </aside>;
}
