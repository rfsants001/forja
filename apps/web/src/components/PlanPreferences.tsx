import { useState } from 'react';
import type { Exercise, Settings } from '@forja/core';
import { updateSettings } from '../db/repo';
import { currentProfile } from '../lib/training-profiles';
import { coachName } from '../lib/coach-names';

interface Props {
  settings?:Settings;
  options:Exercise[];
  catalog:Exercise[];
  disabled:boolean;
  en:boolean;
  reset:()=>void;
  model:string;
  destination?:string;
  gym:boolean;
  context:string;
  inventory:string[];
  references:string[];
  weight?:string;
}

export function PlanPreferences({gym,settings,options,catalog,en,disabled,reset,model,destination,context,inventory,references,weight}:Props){
  const [query,setQuery]=useState('');
  const [error,setError]=useState(false);
  const [pending,setPending]=useState(false);
  const [local,setLocal]=useState<Partial<Settings>>({});
  const prefs={...settings,...local};
  const pins=settings?.pinnedExercises??[];
  const avoid=settings?.avoidedExercises??[];
  const name=(id:string)=>{
    const item=catalog.find(e=>e.id===id);
    return item?coachName(item,en):id;
  };
  const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const matches=query.trim()?options.filter(e=>!pins.includes(e.id)&&!avoid.includes(e.id)
    &&normalize(coachName(e,en)).includes(normalize(query.trim()))).slice(0,8):[];
  async function save(patch:Partial<Settings>){
    setPending(true);setError(false);setLocal(patch);reset();
    try{await updateSettings(patch);setQuery('')}
    catch{setError(true)}
    finally{setLocal({});setPending(false)}
  }
  return <div className="plan-policy">
    <details className="review-panel">
      <summary>{en?'Pin or avoid movements':'Fixar ou evitar exercícios'} · {gym?(en?'Gym':'Academia'):(en?'Home':'Em casa')} ({pins.length+avoid.length})</summary>
      <fieldset className="review-choice" disabled={disabled||pending}>
        <p className="hint">{en?'Profile':'Perfil'} · {currentProfile().name}</p>
        <p className="hint">{en?'Pins must appear at least once. Avoided movements leave the candidate list.':'Os fixados precisam aparecer ao menos uma vez. Os evitados ficam fora da seleção.'}</p>
        {[...pins,...avoid].map(id=><div key={id} className="review-line"><span>{pins.includes(id)?(en?'Pinned':'Fixado'):(en?'Avoid':'Evitar')} · {name(id)}</span>
          <button type="button" className="btn ghost" onClick={()=>void save({pinnedExercises:pins.filter(k=>k!==id),avoidedExercises:avoid.filter(k=>k!==id)})}>{en?'Remove':'Remover'}</button></div>)}
        <label>{en?'Search compatible movements':'Buscar exercícios compatíveis'}
          <input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder={en?'E.g. squat':'Ex. agachamento'}/></label>
        {query.trim()&&!matches.length&&<p className="hint">{en?'No matches with this equipment and level.':'Nenhum resultado para este nível e equipamento.'}</p>}
        {matches.map(ex=><div className="review-line" key={ex.id}><span>{coachName(ex,en)}</span>
          <button type="button" className="btn ghost" disabled={pins.length>=8} onClick={()=>void save({pinnedExercises:[...pins,ex.id]})}>{en?'Pin':'Fixar'}</button>
          <button type="button" className="btn ghost" onClick={()=>void save({avoidedExercises:[...avoid,ex.id]})}>{en?'Avoid':'Evitar'}</button>
        </div>)}
      </fieldset>
    </details>
    <details className="review-panel">
      <summary>{en?'AI privacy':'Privacidade da IA'} · {model||'—'}</summary>
      <p><strong>{destination||'—'} · {model||'—'}</strong></p>
      <p className="hint">{context}</p>
      <p className="hint">{prefs.shareTrainingSummary&&prefs.adaptTraining!==false?
        (en?'Training memory totals are included when available. See Training memory for details.':'Os totais da memória serão enviados quando disponíveis. Confira os valores em Memória do treino.'):
        (en?'Training memory stays on this device.':'O resumo da memória fica no aparelho.')}</p>
      <p className="hint">{en?'Includes matching exercise IDs, names, muscles, equipment types, cycle, priorities, recovery and earlier proposals for this week. Optional fields below are saved per profile.':'Inclui IDs, nomes, músculos e tipos de resistência dos candidatos, ciclo, prioridades, recuperação e propostas desta semana. Preferências de envio são salvas por perfil.'}</p>
      <fieldset className="review-choice" disabled={disabled||pending}>
        <label><input type="checkbox" disabled={gym} checked={!gym&&prefs.shareInventory===true} onChange={e=>void save({shareInventory:e.target.checked})}/>
          {en?'Include item names, weights and quantities':'Enviar nomes, pesos e quantidades do inventário'}</label>
        <p className="hint">{gym?(en?'Home inventory excluded at the gym':'O inventário de casa fica de fora na academia'):prefs.shareInventory&&inventory.length?inventory.join(' · '):(en?'Equipment filtered locally':'Filtro de equipamento local')}</p>
        <label><input type="checkbox" checked={prefs.shareReference!==false} onChange={e=>void save({shareReference:e.target.checked})}/>
          {en?'Include attached references and loads':'Enviar referências anexadas e suas cargas'}</label>
        {prefs.shareReference!==false&&references.length>0&&<p className="hint">{references.join(' · ')}</p>}
        <label><input type="checkbox" checked={prefs.shareWeight===true} onChange={e=>void save({shareWeight:e.target.checked})}/>
          {en?'Include body weight and target for weight loss':'Enviar peso corporal e meta no emagrecimento'}</label>
        {prefs.shareWeight&&weight&&<p className="hint">{weight}</p>}
      </fieldset>
    </details>
    {error&&<p role="alert">{en?'Could not save preferences.':'Não foi possível salvar as preferências.'}</p>}
  </div>;
}
