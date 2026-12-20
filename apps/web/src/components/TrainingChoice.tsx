import { adaptation, trainingGoals, trainingRoles, type Settings, type TrainingGoal, type TrainingRole, type TrainingTags } from '@forja/core';
import { useT } from '../lib/i18n';
import type { Stats } from '../lib/training-memory';

export function TrainingBadge({entry}:{entry?:TrainingTags|null}){
  const t=useT();
  if(!entry?.trainingGoal)return null;
  return <span className="training-badge">{entry.trainingVenue&&t('coach.venue.'+entry.trainingVenue)+' · '}{t('coach.goal.'+entry.trainingGoal)}{entry.trainingRole&&' · '+t('coach.role.'+entry.trainingRole)}</span>;
}

export function TrainingChoice({goal,role,onType,onRole,en,settings,save,stats,part}:{
  part?:'type'|'role'|'memory';
  goal:TrainingGoal;role?:TrainingRole;onType:(value:TrainingGoal)=>void;onRole:(value:TrainingRole)=>void;
  en:boolean;settings?:Settings;save:(changes:Partial<Settings>)=>void;stats:Stats[];
}){
  const t=useT();
  const enabled=settings?.adaptTraining!==false;
  const help=en?['Legs, push and pull','Push and pull','Hips, knees and core','Chest, shoulders and triceps','Back and biceps','Thighs, glutes and calves']:
    ['Pernas, empurrar e puxar','Empurrar e puxar','Quadril, joelhos e core','Peito, ombros e tríceps','Costas e bíceps','Coxas, glúteos e panturrilhas'];
  const trend=en?{steady:'Keep the plan',advance:'Try an extra rep if possible',consolidate:'Reduce volume if possible'}:
    {steady:'Manter as metas',advance:'Tentar uma repetição a mais se couber',consolidate:'Reduzir volume quando possível'};
  return <section className="training-choice">
    {part==='type'&&<div className="training-divisions wizard-objectives" role="group" aria-label={t('coach.goal')}>
      {trainingGoals.map(g=><button key={g} type="button" value={g} aria-pressed={goal===g} onClick={()=>onType(g)}>
        <strong>{t('coach.goal.'+g)}</strong><span>{t('coach.evidence.goal.'+g)}</span>
      </button>)}
    </div>}
    {!part&&<div className="training-choice-title">
      <label><span id="coach-goal-label">{t('coach.goal')}</span><select aria-labelledby="coach-goal-label" value={goal}
        onChange={e=>onType(e.target.value as TrainingGoal)}>
        {trainingGoals.map(value=><option key={value} value={value}>{t('coach.goal.'+value)}</option>)}
      </select></label>
      <p key={goal} className="hint" aria-live="polite">{t('coach.evidence.goal.'+goal)}</p>
    </div>}
    {role&&(!part||part==='role')&&<div role="group" aria-labelledby="coach-focus-label">
      <span id="coach-focus-label">{t('coach.focus')}</span>
      <div className="training-divisions">{trainingRoles.map((value,i)=>
        <button key={value} type="button" aria-pressed={role===value} onClick={()=>onRole(value)}>
          <strong>{t('coach.role.'+value)}</strong><span>{help[i]}</span>
        </button>)}</div>
    </div>}
    {(!part||part==='memory')&&<details className="review-panel training-memory">
      <summary>{en?'Training memory':'Memória do treino'} · {enabled?(settings?.shareTrainingSummary?(en?'Summary shared':'Resumo para a IA'):(en?'On device':'No aparelho')):(en?'Off':'Desativada')}</summary>
      <p className="hint">{en?'Up to six completed or partial sessions over 42 days, matched by profile, type and split. The first two establish a baseline.':'Até seis sessões nos últimos 42 dias por perfil, tipo e divisão. A partir da segunda, o Forja usa séries, repetições e esforço para ajustar a proposta.'}</p>
      <label className="review-choice"><input type="checkbox" checked={enabled} onChange={e=>save({adaptTraining:e.target.checked,...(!e.target.checked?{shareTrainingSummary:false}:{})})}/>{en?'Adapt new plans locally':'Adaptar novas propostas neste aparelho'}</label>
      <label className="review-choice"><input type="checkbox" checked={enabled&&!!settings?.shareTrainingSummary} disabled={!enabled} onChange={e=>save({shareTrainingSummary:e.target.checked})}/>{en?'Share these counters with AI when planning and reviewing':'Enviar estes totais à IA ao gerar e revisar treinos'}</label>
      {enabled&&<>{stats.map(s=><div key={s.role} className="training-stats">
        <b>{t('coach.role.'+s.role)}</b> · {s.sessions} {en?'sessions':'sessões'} · {s.completed} {en?'complete':'completas'} · {s.difficult} {en?'difficult':'difíceis'} · {s.comfortable} {en?'comfortable':'confortáveis'} · {s.doneSets}/{s.plannedSets} {en?'sets':'séries'}
        <span className="hint">{s.sessions<2?(en?'Waiting for two comparable sessions':'Aguardando duas sessões comparáveis'):trend[adaptation(s)]}</span>
      </div>)}
      <button type="button" className="btn ghost" onClick={()=>save({trainingMemorySince:Date.now()})}>{en?'Start over without deleting history':'Reiniciar memória sem apagar histórico'}</button>
      {settings?.trainingMemorySince&&<span className="hint">{en?'Using sessions since ':'Usando sessões desde '}{new Date(settings.trainingMemorySince).toLocaleString(en?'en-US':'pt-BR')}</span>}</>}
    </details>}
  </section>;
}
