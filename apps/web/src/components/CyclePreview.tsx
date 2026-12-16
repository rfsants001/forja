import { stageText } from '../lib/training-cycle';

export function CyclePreview({weeks,en}:{weeks:number;en:boolean}){
  return <section className="cycle-preview" aria-label={en?'Cycle preview':'Prévia do ciclo'}>
    <header><strong>{en?'Cycle plan':'Plano do ciclo'}</strong><span>{weeks} {en?'weeks':'semanas'}</span></header>
    <ol>{Array.from({length:weeks},(_,i)=>{
      const stage=i===0?'base':i===weeks-1?'recovery':'build';
      return <li key={i} data-stage={stage} title={stageText(stage,en)}>
        <span>{String(i+1).padStart(2,'0')}</span></li>;
    })}</ol>
    <div>{(['base','build','recovery'] as const).map((stage,i)=>
      <p key={stage}><b>{i===0?'01':i===1?'02–'+String(weeks-1).padStart(2,'0'):String(weeks).padStart(2,'0')}</b> {stageText(stage,en)}</p>)}</div>
    <p className="hint">{en?'The next week uses one set if at least two groups each show missed reps or maximum effort on two different days. Only these new routines change.':
      'Se dois ou mais grupos tiverem repetições abaixo da meta ou esforço máximo em pelo menos dois dias cada, a semana seguinte cai para uma série por exercício. Só vale para as novas rotinas deste ciclo.'}</p>
  </section>;
}
