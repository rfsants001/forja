import { eligiblePlanExercises } from "../lib/coach-catalog";
import { useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import type { EquipmentItem } from '@forja/core';
import { db, uid } from '../db/db';
import { getSettings, updateSettings } from '../db/repo';
import { api, post } from '../lib/sync-client';
import { equipmentNames, suggestEquipment, dumbbellHandle, equipmentItems, equipmentKey, recognizedEquipment, unitsPerItem } from '../lib/equipment';
import { useT } from '../lib/i18n';
import '../styles/self-host.css';

export function Equipamentos() {
  const t = useT();
  const settings = useLiveQuery(getSettings, []);
  const { state } = useLocation();
  const fromCoach = state?.from === 'coach';
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitWeight, setUnitWeight] = useState('');
  const [editing, setEditing] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const items = useMemo(()=>equipmentItems(settings),[settings]);
  const catalog = useLiveQuery(()=>db.exercises.toArray(),[]);
  const unlocked=useMemo(()=>eligiblePlanExercises(catalog??[],items,'full',true,'home'),[catalog,items]);
  const number = new Intl.NumberFormat(settings?.lang === 'en' ? 'en' : 'pt-BR', { maximumFractionDigits: 6 });

  const en=settings?.lang==='en';
  const [asking,setAsking]=useState(false);
  const [suggestion,setSuggestion]=useState('');
  const [hint,setHint]=useState('');
  const suggestions=[...new Set([suggestion,...suggestEquipment(name,en)].filter(label=>label&&label!==name))];
  function changeName(value:string){
    setName(value);setError('');setSuggestion('');setHint('');
  }
  async function askCoach(){
    const original=name;
    setAsking(true);setHint('');setSuggestion('');
    try{
      const info=await api<{id:string;selectedModel:string;models:string[]}>('/coach/providers');
      const model=info.selectedModel||info.models[0];
      if(!model)throw new Error();
      const choices=equipmentNames(en).map(x=>x.label);
      const {index}=await post<{index:number}>('/coach/equipment',{provider:info.id,model,name:original.trim(),choices});
      if(input.current?.value!==original)return;
      const label=choices[index];
      if(label){setSuggestion(label);setHint((en?'AI suggestion · ':'Sugestão da IA · ')+label)}
      else setHint(en?'Describe the equipment in more detail.':'Descreva o equipamento com mais detalhes.');
    }catch{
      if(input.current?.value===original)setHint(en?'Check your AI connection and quota.':'Confira a conexão e a cota de IA. As sugestões locais continuam disponíveis.');
    }finally{setAsking(false)}
  }

  function edit(item?: EquipmentItem) {
    setEditing(item?.id);
    changeName(item?.name ?? '');
    setQuantity(item ? String(item.quantity ?? '') : '1');
    setUnitWeight(item?.unitWeightKg === undefined ? '' : String(item.unitWeightKg));
    setError('');
    setNotice('');
    if (item !== undefined) input.current?.focus();
  }

  async function change(oldId: string | undefined, newItem?: Omit<EquipmentItem, 'id'>) {
    if (busy || !settings) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await db.transaction('rw', db.settings, async () => {
        const current = equipmentItems(await getSettings());
        const key = newItem && equipmentKey(newItem.name);
        if (key === 'barra') { setError(t('inventory.barType')); return; }
        if (newItem && (!key || current.some((item) => item.id !== oldId && equipmentKey(item.name) === key && dumbbellHandle(item.name)===dumbbellHandle(newItem.name)
          && item.unitWeightKg === newItem.unitWeightKg))) {
          setError(t(key ? 'inventory.duplicate' : 'inventory.invalid'));
          return;
        }
        if (oldId !== undefined && !current.some((item) => item.id === oldId)) throw new Error('Equipment was removed');
        const next = newItem === undefined ? current.filter((item) => item.id !== oldId)
          : oldId === undefined ? [...current, { id: uid('equip_'), ...newItem }]
          : current.map((item) => item.id === oldId ? { id: oldId, ...newItem } : item);
        const names = [...new Map(next.map((item) => [equipmentKey(item.name), item.name])).values()];
        await updateSettings({ equipmentInventory: next, gymEquipment: names });
        if (newItem !== undefined || oldId === editing) edit();
        setNotice(t(newItem === undefined ? 'inventory.removed' : 'inventory.saved'));
      });
    } catch {
      setError(t('ui.equipmentSaveError'));
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const count = Number(quantity);
    const weight = unitWeight.trim();
    const unitWeightKg = weight ? Number(weight.replace(',', '.')) : undefined;
    if (!Number.isInteger(count) || count < 1 || count > 999) { setError(t('inventory.badQuantity')); return; }
    if (unitWeightKg !== undefined && (!/^\d+(?:[.,]\d+)?$/.test(weight) || unitWeightKg <= 0 || unitWeightKg > 1000)) {
      setError(t('inventory.badWeight'));
      return;
    }
    void change(editing, { name: name.trim(), quantity: count, unitWeightKg });
  }

  return (
    <div className="coach-workspace inventory-page">
      <header className="coach-page-header">
        <div>
          <h1>{t('ui.myEquipment')}</h1>
          <p className="hint">{t('inventory.description')}</p>
        </div>
        <Link className="btn ghost" to={fromCoach ? '/perfil/assistente' : '/perfil'}>
          <ArrowLeft size={16} aria-hidden />{t(fromCoach ? 'coach.title' : 'nav.profile')}
        </Link>
      </header>
      <details className="card self-host-card"><summary>{unlocked.length} {settings?.lang==='en'?'compatible home exercises':'exercícios compatíveis em casa'}</summary>
        <p className="hint">{settings?.lang==='en'?'Includes bodyweight. Add empty bar weights and plate quantities for load suggestions.':'Inclui peso corporal. Informe o peso das barras vazias e a quantidade de anilhas para calcular as cargas.'}</p>
        <ul className="self-host-list">{unlocked.map(e=><li key={e.id}>{e.name}</li>)}</ul>
      </details>
      <section className="card self-host-card" aria-labelledby="inventory-list-title">
        <h2 id="inventory-list-title">{t('inventory.items')}</h2>
        {settings === undefined ? <p className="hint" role="status">{t('ui.loadingPreferences')}</p>
          : items.length === 0 ? <p className="hint">{t('inventory.empty')}</p>
          : <ul className="self-host-list">
              {items.map((item) => {
                const recognized = recognizedEquipment(item.name);
                const singleDumbbell = recognized?.terms[0] === 'halter' && item.quantity !== undefined
                  && item.quantity * unitsPerItem(item.name) < 2;
                const unit = item.unitWeightKg === undefined ? '' : t('inventory.weightEach', [number.format(item.unitWeightKg)]);
                const description = unit ? item.name + ' · ' + unit : item.name;
                return <li key={item.id}>
                  <span><strong>{item.name}</strong>
                    <small className="hint">{item.quantity === undefined ? t('inventory.quantityUnknown') : t('inventory.quantityValue', [item.quantity])}
                      {unit && ' · ' + unit}</small>
                    {dumbbellHandle(item.name)&&!items.some(i=>equipmentKey(i.name)==='anilha')&&<small className="hint">{en?'Add plates to use these handles.':'Cadastre anilhas para usar as barras como halteres.'}</small>}
                    {recognized && <small className="hint">{t('inventory.recognizedAs', [t(recognized.key)])}</small>}
                    {equipmentKey(item.name) === 'barra' ? <small className="hint">{t('inventory.barType')}</small>
                      : !recognized && <small className="feedback error">{t('inventory.unrecognized')}</small>}
                    {singleDumbbell && <small className="hint">{t('inventory.singleDumbbell')}</small>}</span>
                  <div className="self-host-actions">
                    <button className="btn ghost inventory-icon" type="button" disabled={busy} aria-label={t('inventory.rename', [description])}
                      onClick={() => edit(item)}><Pencil size={16} aria-hidden /></button>
                    <button className="btn ghost inventory-icon" type="button" disabled={busy} aria-label={t('inventory.remove', [description])}
                      onClick={() => void change(item.id)}><Trash2 size={16} aria-hidden /></button>
                  </div>
                </li>;
              })}
            </ul>}
      </section>
      <section className="card self-host-card">
        <form className="inventory-form" onSubmit={(event) => { event.preventDefault(); save(); }}>
          <label htmlFor="inventory-name">{t('inventory.name')}</label>
          <p className="hint" id="inventory-examples">{t('inventory.examples')}</p>
          <input ref={input} id="inventory-name" type="text" value={name} maxLength={80} required
            aria-describedby="inventory-examples" disabled={busy} onChange={(event) => changeName(event.target.value)} />
          {name.trim().length>=2&&<div className="inventory-assistant">
            <strong>{en?'Assistant':'Assistente'}</strong>
            <p className="hint" aria-live="polite">{hint||(dumbbellHandle(name)
              ?en?'Dumbbell handles · Enter the empty weight per handle.':'Barras para montar halteres · Informe o peso de cada barra vazia.'
              :recognizedEquipment(name)?(en?'Recognized · ':'Reconhecido · ')+t(recognizedEquipment(name)!.key)
              :en?'Choose a name or ask AI.':'Escolha um nome ou consulte a IA.')}</p>
            <div className="self-host-actions">
              {suggestions.map(label=><button type="button" className="btn ghost" key={label} disabled={busy} onClick={()=>{changeName(label);input.current?.focus()}}>{label}</button>)}
              <button type="button" className="btn" disabled={busy||asking} onClick={()=>void askCoach()}>{asking?'…':en?'Ask AI':'Sugerir com IA'}</button>
            </div>
            <small className="hint">{en?'AI sends the name and catalog to your provider and uses one request.':'A consulta envia o nome e as opções ao provedor configurado e usa uma solicitação.'}</small>
          </div>}
          <div className="inventory-fields">
            <label>{t('inventory.quantity')}
              <input type="number" min={1} max={999} step={1} value={quantity} required disabled={busy}
                onChange={(event) => { setQuantity(event.target.value); setError(''); }} />
            </label>
            <label>{t('inventory.unitWeight')}
              <input type="text" inputMode="decimal" maxLength={12} value={unitWeight} disabled={busy}
                aria-describedby="inventory-weight-hint" onChange={(event) => { setUnitWeight(event.target.value); setError(''); }} />
            </label>
          </div>
          <p className="hint" id="inventory-weight-hint">{t('inventory.weightHint')}</p>
          <div className="self-host-actions">
            <button className="btn" type="submit" disabled={!settings || busy || !name.trim()}>
              {editing ? <Pencil size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
              {t(editing ? 'inventory.save' : 'inventory.add')}
            </button>
            {editing && <button className="btn ghost" type="button" onClick={() => edit()} disabled={busy}>{t('tg.cancel')}</button>}
          </div>
          {error && <p className="feedback error" role="alert">{error}</p>}
          {notice && <p className="hint" role="status">{notice}</p>}
        </form>
      </section>
    </div>
  );
}
