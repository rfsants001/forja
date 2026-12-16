import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { House, Dumbbell, ArrowRightLeft, Check, Pencil, Archive } from 'lucide-react';
import type { Settings } from '@forja/core';
import { hasWorkout, addAndOpen, activeProfile, profiles, saveProfile, switchProfile, type TrainingProfile, type Venue } from '../lib/training-profiles';
import { useSessionStore } from '../store/session';
import { api } from '../lib/sync-client';

export function TrainingProfiles({settings,compact=false}:{settings?:Settings;compact?:boolean}){
  const en=settings?.lang==='en';
  const text=(pt:string,eng:string)=>en?eng:pt;
  const [list,setList]=useState(profiles);
  const [remote,setRemote]=useState<TrainingProfile[]>([]);
  const [editing,setEditing]=useState('');
  const [name,setName]=useState('');
  const [venue,setVenue]=useState<Venue>('gym');
  const [issue,setIssue]=useState('');
  const training=useSessionStore(s=>!!s.active);
  const current=list.find(p=>p.id===activeProfile.id)??activeProfile;
  const options=list.filter(p=>!p.archived||p.id===current.id);
  const prefs={theme:settings?.theme,accent:settings?.accent,lang:settings?.lang,unit:settings?.unit};
  useEffect(()=>{
    const refresh=()=>setList(profiles());
    window.addEventListener('storage',refresh);
    return ()=>window.removeEventListener('storage',refresh);
  },[]);
  function perform(operation:()=>void){
    setIssue('');
    try{operation();setList(profiles())}
    catch(error){
      const code=error instanceof Error?error.message:'';
      setIssue(code==='duplicate'?text('Esse nome já existe. Escolha outro.','Choose a different name.')
        :code==='active'?text('Finalize o treino aberto antes de trocar.','Finish the active workout first.')
        :text('Não foi possível salvar. Confira o armazenamento local.','Could not save. Check local storage.'));
    }
  }
  function open(p:TrainingProfile){perform(()=>switchProfile(p,prefs))}
  const label=text('Perfil de treino','Training profile');
  const resume=list.filter(p=>p.id!==current.id&&hasWorkout(p)).map(p=>
    <button key={p.id} className="btn ghost" onClick={()=>open(p)}>{text('Retomar treino em ','Resume workout in ')+p.name}</button>);
  if(compact)return <div className="profile-switch">
    {current.venue==='home'?<House size={18}/>:<Dumbbell size={18}/>}
    <select aria-label={label} value={current.id} disabled={training||!settings}
      onChange={e=>{const item=list.find(p=>p.id===e.target.value);if(item)open(item)}}>
      {options.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
    <Link to="/perfil#training-profiles">{options.length===1?text('Criar perfil','New profile'):text('Gerenciar','Manage')}</Link>
    {resume}{issue&&<p role="alert">{issue}</p>}
  </div>;
  function clear(){setEditing('');setName('');setVenue('gym')}
  return <section id="training-profiles" className="card training-profiles">
    <h2>{text('Perfis de treino','Training profiles')}</h2>
    <p className="hint">{text('Cada perfil tem sua agenda, equipamentos, treinos, medidas e histórico. Backup e sincronização valem para o perfil aberto.','Each profile has its own schedule, equipment, workouts, measurements and history. Backup and sync apply to the open profile.')}</p>
    <p className="hint">{text('O servidor aceita 64 perfis adicionais ativos. O proprietário gerencia as vagas em Dispositivos.','The server supports 64 additional active profiles. Owners manage them in Devices.')}</p>
    {training&&<p role="status">{text('Termine a sessão para trocar de perfil.','Finish the session to switch profiles.')}</p>}
    {list.map(p=><div className="profile-entry" key={p.id}>
      {p.venue==='home'?<House size={21}/>:<Dumbbell size={21}/>}
      <div><strong>{p.name}</strong><small>{p.venue==='home'?text('Em casa','At home'):text('Academia','Gym')}</small></div>
      {p.id===current.id?<span><Check size={16}/> {text('Ativo','Active')}</span>
        :p.archived?<button className="btn ghost" onClick={()=>perform(()=>saveProfile({...p,archived:false}))}>{text('Restaurar','Restore')}</button>
        :<button className="btn ghost" disabled={training} onClick={()=>open(p)}><ArrowRightLeft size={16}/>{text('Usar','Use')}</button>}
      <button className="btn ghost" aria-label={text('Editar ','Edit ')+p.name} onClick={()=>{setName(p.name);setEditing(p.id);setVenue(p.venue)}}><Pencil size={16}/></button>
      {p.id!==current.id&&!p.archived&&<button className="btn ghost" aria-label={text('Arquivar ','Archive ')+p.name}
        onClick={()=>perform(()=>saveProfile({...p,archived:true}))}><Archive size={16}/></button>}
    </div>)}
    <form onSubmit={e=>{e.preventDefault();perform(()=>{
      const p={id:editing||crypto.randomUUID().replaceAll('-',''),name:name.trim(),venue,archived:list.find(v=>v.id===editing)?.archived??false};
      if(!editing)return addAndOpen(p,prefs);
      saveProfile(p);
      if(p.id===current.id)Object.assign(activeProfile,p);
      clear();

    })}}>
      <label>{text('Nome do perfil','Profile name')}<input value={name} required maxLength={40} placeholder={text('Academia do bairro','Local gym')} onChange={e=>setName(e.target.value)}/></label>
      <label>{text('Local padrão da IA','Default AI venue')}<select value={venue} onChange={e=>setVenue(e.target.value as Venue)}>
        <option value="home">{text('Em casa','At home')}</option><option value="gym">{text('Academia','Gym')}</option></select></label>
      <button className="btn" disabled={!name.trim()||training||!settings}>{editing?text('Salvar perfil','Save profile'):text('Criar e usar','Create and use')}</button>
      {editing&&<button type="button" className="btn ghost" onClick={clear}>{text('Cancelar','Cancel')}</button>}
    </form>
    <button className="btn ghost" onClick={async()=>{
      try{const data=await api<TrainingProfile[]>('/profiles');const fresh=data.filter(p=>!list.some(v=>v.id===p.id));
        setRemote(fresh);setIssue(fresh.length?'':text('Nenhum perfil novo.','No new profiles.'))}
      catch{setIssue(text('Conecte este dispositivo à instalação em Dispositivos.','Pair this device first.'))}
    }}>{text('Buscar perfis sincronizados','Find synced profiles')}</button>
    {remote.map(p=><button key={p.id} className="btn ghost" disabled={training} onClick={()=>perform(()=>{addAndOpen(p,prefs)})}>{text('Adicionar ','Add ')+p.name}</button>)}
    {resume}{issue&&<p role="status">{issue}</p>}
  </section>
}
