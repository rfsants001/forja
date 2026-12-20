import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Dumbbell, House, Sparkles, X } from 'lucide-react';
import type { PlanVenue } from '../lib/coach-plan';
import '../styles/plan-wizard.css';

const questions=[
  ['Onde você vai treinar?','Where will you train?'],
  ['Qual é o seu objetivo?','What is your goal?'],
  ['Quando você pode treinar?','When can you train?'],
  ['Como dividir os treinos?','How should we split your workouts?'],
  ['O que você quer priorizar?','What should we prioritise?'],
  ['Como progredir?','How will you progress?'],
  ['Tudo pronto para gerar?','Ready to generate?'],
];

export function VenueTiles({value,choose,en}:{value:PlanVenue;choose:(value:PlanVenue)=>void;en:boolean}){
  return <div className="forge-venues" role="group" aria-label={en?'Training location':'Local de treino'}>
    {(['home','gym'] as const).map(venue=>{
      const home=venue==='home';
      const Icon=home?House:Dumbbell;
      return <button key={venue} type="button" aria-pressed={value===venue} onClick={()=>choose(venue)}>
        <Icon size={24} aria-hidden/>
        <strong>{home?(en?'Home':'Em casa'):(en?'Gym':'Academia')}</strong>
        <span>{home?(en?'Body weight and your own equipment.':'Peso corporal e equipamentos cadastrados.'):(en?'Rotate machines, bars and dumbbells. Home equipment is excluded.':'Alterne máquinas, barras e halteres. O inventário de casa fica de fora.')}</span>
      </button>;
    })}
  </div>;
}

interface Props {
  step:number;en:boolean;change:(step:number)=>void;next:()=>void;busy:boolean;disabled:boolean;label:string;
  children:ReactNode;status?:string;cancel?:()=>void;draft:boolean;
}
export function PlanWizard({step,en,change,next,busy,disabled,label,children,status,cancel,draft}:Props){
  const ref=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const content=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    dialog.showModal();
    return ()=>{dialog.close();document.body.style.overflow=previous};
  },[]);
  useEffect(()=>{
    content.current?.scrollTo(0,0);
    heading.current?.focus({preventScroll:true});
  },[step]);
  return <dialog className="forge-wizard" ref={ref} aria-labelledby="forge-wizard-title"
    onCancel={event=>{event.preventDefault();if(!busy)change(0)}}>
    <header>
      <div><Sparkles size={17} aria-hidden/> FORJA {en?'AI':'IA'}</div>
      <span>{en?'Step':'Etapa'} {String(step).padStart(2,'0')} / 07</span>
      <button type="button" className="icon-btn" disabled={busy} onClick={()=>change(0)} aria-label={en?'Close':'Fechar'}><X size={21}/></button>
      <progress value={step} max={7} aria-label={en?'Plan setup':'Criação do plano'}/>
    </header>
    <div className="wizard-scroll" ref={content}>
      <fieldset disabled={busy} key={step}>
        <h2 id="forge-wizard-title" ref={heading} tabIndex={-1}>{questions[step-1]![en?1:0]}</h2>
        {children}
      </fieldset>
    </div>
    <footer>
      {status&&<p role="status">{status}</p>}
      <div>
        {step>1?<button type="button" className="btn ghost" disabled={busy} onClick={()=>change(step-1)}><ArrowLeft size={16}/>{en?'Back':'Voltar'}</button>:
          <span className="hint">{draft?(en?'Draft on this device':'Rascunho local'):(en?'Draft unavailable':'Rascunho indisponível')}</span>}
        {busy&&cancel?<button className="btn ghost" type="button" onClick={cancel}>{en?'Cancel':'Cancelar'}</button>:
          <button type="button" className="btn wizard-next" disabled={busy||disabled} onClick={next}>{label}<ArrowRight size={16}/></button>}
      </div>
    </footer>
  </dialog>;
}
