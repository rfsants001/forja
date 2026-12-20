import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { agendaTables, checkpoint, readAgenda, restoreAgenda } from '../lib/agenda-versions';
import { syncWrite } from '../db/sync-write';
import { anyWorkout } from '../lib/training-profiles';
import { weekdayOrder } from '../lib/weekdays';
import { useT } from '../lib/i18n';

export function AgendaHistory({en}:{en:boolean}){
  const t=useT();
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const [chosen,choose]=useState('');
  const versions=useLiveQuery(()=>db.agendaVersions.orderBy('at').reverse().toArray(),[]);
  const current=useLiveQuery(()=>readAgenda(),[]);
  const selected=versions?.find(v=>v.id===chosen)??versions?.[0];
  function describe(data:Pick<NonNullable<typeof current>,'days'|'routines'>,day:number){
    const routine=data.routines.find(r=>r.id===data.days.find(d=>d.weekday===day)?.routineId);
    if(!routine)return t('tg.rest');
    return routine.name+' · '+routine.exercises.reduce((n,e)=>n+e.sets,0)+(en?' sets':' séries');
  }
  async function execute(restore:boolean){
    if(busy)return;
    if(restore&&anyWorkout()){setStatus(en?'Finish the workout first.':'Finalize o treino antes de restaurar.');return}
    if(restore&&(!selected||!confirm(en?'Restore these seven days and cycle? A copy of the current week will be kept.':'Restaurar os sete dias e o ciclo? Uma cópia da semana atual ficará salva.')))return;
    setBusy(true);
    try{
      if(restore&&selected)await restoreAgenda(selected);
      else await syncWrite(agendaTables,checkpoint);
      choose('');
      setStatus(restore?(en?'Schedule restored.':'Agenda restaurada.'):(en?'Snapshot saved.':'Versão salva.'));
    }catch{setStatus(en?'Review missing items or active workouts.':'Confira se há treino ativo, categoria ou exercício removido.')}
    finally{setBusy(false)}
  }
  return <details className="review-panel">
    <summary>{en?'Schedule history':'Versões da agenda'} · {versions?.length??0}</summary>
    <p className="hint">{en?'Latest 10 copies on this device for this profile. History and date overrides stay unchanged.':'Últimas 10 versões deste perfil no aparelho. Histórico e remarcações por data são preservados.'}</p>
    {selected&&current&&<>
      <select aria-label={en?'Saved week':'Semana salva'} value={selected.id} onChange={event=>choose(event.target.value)}>
        {versions?.map((v,i)=><option key={v.id} value={v.id}>{i+1} · {new Date(v.at).toLocaleString(en?'en-US':'pt-BR')}</option>)}
      </select>
      <p className="hint">{en?'Current → saved':'Atual → salva'}</p>
      {weekdayOrder.map(day=><div key={day} className="review-line"><b>{t('wd.short.'+day)}</b><span>{describe(current,day)} → {describe(selected,day)}</span></div>)}
      <button className="btn" disabled={busy} onClick={()=>void execute(true)}>{en?'Restore this version':'Restaurar esta versão'}</button>
    </>}
    <button className="btn ghost" disabled={busy} onClick={()=>void execute(false)}>{en?'Save current week':'Guardar semana atual'}</button>
    <p role="status">{status}</p>
  </details>
}
