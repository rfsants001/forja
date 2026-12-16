import { useMemo } from 'react';
import type { EquipmentItem, Exercise } from '@forja/core';
import { availableLoads, loosePlates } from '../lib/home-load';
import { exerciseRequirements } from '../lib/equipment';

type Props={exercise:Exercise; inventory:readonly EquipmentItem[]; en:boolean};

export function LoadChoices({exercise,inventory,en}:Props) {
  const totals=useMemo(()=>availableLoads(exercise,inventory),[exercise,inventory]);
  const plates=useMemo(()=>loosePlates(exercise,inventory),[exercise,inventory]);
  const perHand=exerciseRequirements(exercise).includes('halter');
  const heading=perHand?(en?'Per dumbbell':'Por halter'):(en?'Available loads':'Cargas disponíveis');
  const options=totals.length?totals:plates;
  if(!options.length)return null;
  const fmt=new Intl.NumberFormat(en?'en-US':'pt-BR',{maximumFractionDigits:3});
  return <details className="load-choices">
    <summary>{heading} · {totals.length?'':(en?'plates only · ':'só anilhas · ')}
      {options.slice(0,4).map(([kg])=>fmt.format(kg)).join(' / ')} kg{options.length>4?'…':''}</summary>
    {!!plates.length&&<p className="hint">{en?'Record the empty bar weight in Equipment to calculate the total.':'Cadastre o peso da barra vazia em Equipamentos para calcular a carga total.'}</p>}
    {[totals,plates].map((list,i)=>list.length>0&&<div key={i}>
      <strong>{i?(en?'Added weight only':'Somente o peso adicionado'):(en?'Total weight':'Carga total')}</strong>
      <ul>{list.map(([kg,side])=><li key={kg}><b>{fmt.format(kg)} kg</b>
        {side&&<span>{en?'Each side':'Por lado'} · {side}</span>}</li>)}</ul>
    </div>)}
    {options.some(([,side])=>side)&&<p className="hint">{en?'Check fit, collars and rated capacity before loading.':'Confira o espaço, as travas e o limite da barra antes de montar.'}</p>}
  </details>;
}
