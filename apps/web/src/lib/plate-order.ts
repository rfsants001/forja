// Only exchange accessories within one consecutive run. Never cross a
// compound, a timer or an exercise without a confirmed setup.
export function minimizeChanges(setups:readonly (string|undefined)[]){
  const order=setups.map((_,i)=>i);
  let before=0,after=0;
  for(let start=0;start<setups.length;){
    if(!setups[start]){start++;continue}
    const groups=new Map<string,number[]>();
    let end=start;
    while(end<setups.length&&setups[end]){
      const key=setups[end]!;
      const ids=groups.get(key)??[];
      if(end>start&&key!==setups[end-1])before++;
      ids.push(end);
      groups.set(key,ids);
      end++;
    }
    after+=groups.size-1;
    if(groups.size<end-start)order.splice(start,end-start,...[...groups.values()].flat());
    start=end;
  }
  return {before,after,order};
}
