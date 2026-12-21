import { adaptation, trainingGoals, trainingRoles } from '../../../packages/core/src/training.ts';
import { isUnilateralMovement } from '../../../packages/core/src/coach-movements.ts';
import { assert } from './storage.mjs';

const instructions={
  strength:'Força. Use movimentos principais estáveis para comparar a carga. Planeje 4–8 repetições nos principais, 8–12 nos acessórios e descansos longos nos principais. Não teste máximas.',
  hybrid:'Força e hipertrofia. Comece com um ou dois compostos de 4–8 repetições. Depois use 8–15 nos complementos. Separe o progresso de cada exercício.',
  endurance:'Resistência muscular. Priorize cargas controláveis para séries de 15–20 repetições com técnica estável. Não imponha séries longas em barras fixas sem assistência.',
  muscle:'Hipertrofia. Priorize séries de trabalho repetíveis, volume distribuído e comparação de repetições antes de aumentar a carga.',
  general:'Condicionamento geral. Combine padrões complementares com execução controlada e pausas adequadas.',
  'weight-loss':'Emagrecimento. Preserve os exercícios de força e respeite o tempo reservado para cardio.',
};
const roles={
  full:'Corpo inteiro. Inclua pernas, empurrar e puxar quando o catálogo permitir.',
  upper:'Superior. Equilibre empurrar e puxar. Só membros superiores.',
  lower:'Inferior. Combine movimentos de joelho, quadril e posteriores. Core é opcional.',
  push:'Empurrar. Peito, ombro anterior ou lateral e tríceps. Exclua puxadas e deltoide posterior.',
  pull:'Puxar. Costas, dorsais, bíceps, antebraços, trapézio e deltoide posterior. Exclua empurrões.',
  legs:'Pernas. Comece por um dominante de joelho sempre que disponível. Priorize quadríceps, posteriores, glúteos e panturrilhas.',
};
export function programPrompt(input){
  const venue=input.venue==='gym'?'Academia. Ignore totalmente o inventário doméstico. Use só os IDs candidatos. Alterne o equipamento de cada padrão entre sessões distintas antes de repetir. Para supino reto alterne máquina, barra e halteres. Não converta cargas entre aparelhos. Respeite exercícios fixados e mantenha cada bloco igual quando ele se repetir. ':'';
  return venue+instructions[input.goal]+' '+roles[input.week?.role??input.focus]+
    ' Quando houver performance use somente a tendência fornecida para este tipo e divisão. Em consolidate mantenha os movimentos e reduza a exigência. Em advance priorize repetições antes de alterar a carga. Omitir histórico significa que ele não está disponível. ';
}

// Only bounded counters go to the provider. Discard extra fields and derive the
// recommendation here so an external text cannot become an instruction.
export function checkedPerformance(raw,goal,role){
  if(raw===undefined)return undefined;
  assert(raw&&trainingGoals.includes(raw.goal)&&trainingRoles.includes(raw.role)
    &&(!goal||raw.goal===goal)&&(!role||raw.role===role));
  const {sessions,completed,difficult,comfortable,plannedSets,doneSets}=raw;
  assert([sessions,completed,difficult,comfortable,plannedSets,doneSets].every(n=>Number.isInteger(n)&&n>=0));
  assert(sessions>=1&&sessions<=6&&completed<=sessions&&comfortable<=completed&&difficult+comfortable<=sessions
    &&plannedSets<=10000&&doneSets<=plannedSets&&doneSets>=sessions);
  const summary={sessions,completed,difficult,comfortable,plannedSets,doneSets};
  return {goal:raw.goal,role:raw.role,...summary,trend:adaptation(summary)};
}

export const structuredGoal=goal=>['strength','hybrid','endurance'].includes(goal);
const mainFamilies=new Set(['squat','leg-press','lunge','hinge','hip-extension','chest-press','overhead-press','vertical-pull','row']);
const legFamilies=new Set(['squat','leg-press','lunge','hinge','hip-extension','leg-curl']);
const pushFamilies=new Set(['chest-press','overhead-press']);
const pullFamilies=new Set(['vertical-pull','row']);

export function sessionAnchors(result, role, family, pinned) {
  // Keep the essential patterns even if a short budget removes accessories.
  const keep=new Set(result.filter(pinned));
  const anchors=[];
  for(const pattern of ({full:[legFamilies,pushFamilies,pullFamilies],upper:[pushFamilies,pullFamilies],
    lower:[new Set(['hinge','hip-extension','leg-curl']),new Set(['squat','leg-press','lunge'])],
    legs:[new Set(['squat','leg-press','lunge']),new Set(['hinge','leg-curl','hip-extension'])],
    push:[pushFamilies],pull:[pullFamilies]})[role]){
    const found=result.find(e=>pattern.has(family(e)));
    if(found){keep.add(found);anchors.push(found)}
  }
  return {keep, anchors};
}

// Defaults are product presets. No absolute weights or maximal attempts are inferred.
export function prescribe(exercises,input,catalog,phase){
  const strength=input.goal==='strength',endurance=input.goal==='endurance';
  const light=input.week?.recovery==='light';
  const beginner=input.trainingLevel==='beginner';
  const role=input.week?.role??input.focus;
  const family=e=>catalog.get(e.exerciseId).family;
  const major=e=>mainFamilies.has(family(e));
  const pinned=e=>input.pins?.includes(e.exerciseId);
  const result=[...exercises].sort((a,b)=>Number(major(b))-Number(major(a))||Number(pinned(b))-Number(pinned(a)));
  const { keep, anchors } = sessionAnchors(result, role, family, pinned);
  if(phase===1)anchors.reverse();
  if(phase===2&&anchors.length>1)anchors.unshift(anchors.pop());
  const ordered=[...anchors,...result.filter(e=>!anchors.includes(e))];
  for(const [i,entry] of ordered.entries()){
    const main=major(entry)&&(strength||i<2);
    const bodyPull=family(entry)==='vertical-pull'&&catalog.get(entry.exerciseId).resistance==='peso corporal';
    entry.sets=light?1:(!beginner&&i<2&&phase!==2?3:2);
    if(endurance){
      entry.reps=bodyPull?[6,5,4][phase]:Math.min(18,Math.max(15,entry.reps,15+phase));
      entry.restSec=bodyPull?120:major(entry)?75:60;
    }else if(main){
      entry.reps=bodyPull?[6,5,4][phase]:beginner?6:[4,5,6][phase];
      entry.restSec=[180,150,120][phase];
    }else{
      entry.reps=bodyPull?5:Math.max(8,Math.min(strength?10:13,entry.reps));
      entry.restSec=major(entry)||bodyPull?120:strength?90:75;
    }
  }
  const seconds=()=>300+ordered.reduce((total,e,i)=>{
    const both=isUnilateralMovement(catalog.get(e.exerciseId))||family(e)==='lunge';
    return total+e.sets*((e.reps+2)*3*(both?2:1)+e.restSec)-(i===ordered.length-1?e.restSec:0);
  },0);
  while(seconds()>input.minutes*60){
    const third=ordered.findLast(e=>e.sets>2);
    if(third){third.sets=2;continue}
    // Short sessions may use the bottom of the rest range, never less.
    const longRest=ordered.findLast(e=>e.restSec>120);
    if(longRest){longRest.restSec-=30;continue}
    const index=ordered.findLastIndex(e=>!keep.has(e));
    assert(index>=0&&ordered.length>3,'SESSION_DURATION_TOO_SHORT',422);
    ordered.splice(index,1);
  }
  return {exercises:ordered,estimatedMinutes:Math.ceil(seconds()/60)};
}
