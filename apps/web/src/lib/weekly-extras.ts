export const groups=['biceps','triceps','forearms','abs','calves'] as const;
export type Group=typeof groups[number];
export type Frequency='daily'|'alternate'|'smart';
type Move={id:string;primaryMuscle:string;secondaryMuscles?:readonly string[]};
type SetInfo={exerciseId:string;sets:number};

export function exposure(movements:readonly Move[],entries:readonly SetInfo[],group:Group){
  let direct=0,indirect=0;
  for(const entry of entries){
    const ex=movements.find(e=>e.id===entry.exerciseId);
    if(ex?.primaryMuscle===group)direct+=entry.sets;
    else if(ex?.secondaryMuscles?.includes(group))indirect+=entry.sets;
  }
  return {direct,indirect};
}

// Only the accessory block is rotated. The base plan may still use these muscles.
export function targets(selected:Group[],frequency:Frequency,index:number,light:boolean,
  movements:readonly Move[],history:SetInfo[][],previousDay:boolean){
  if(!selected.length||frequency==='daily')return selected;
  if(frequency==='alternate')return [selected[index%selected.length]!];
  if(light)return [];
  const previous=previousDay?history.at(-1)??[]:[];
  const scores=selected.map(group=>{
    const total=exposure(movements,history.flat(),group);
    const recent=exposure(movements,previous,group);
    return {group,score:total.direct*2+total.indirect,rest:recent.direct>0||recent.indirect>=3};
  });
  return scores.filter(s=>!s.rest).sort((a,b)=>a.score-b.score).slice(0,1).map(s=>s.group);
}
