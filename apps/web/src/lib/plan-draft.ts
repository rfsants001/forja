import { trainingGoals, trainingRoles, type TrainingRole, type Weekday } from '@forja/core';
import type { PlanGoal,PlanVenue,TrainingLevel } from './coach-plan';
import { groups, type Group,type Frequency } from './weekly-extras';

export interface PlanDraft {
  step:number;venue:PlanVenue;goal:PlanGoal;trainingLevel:TrainingLevel;roleChoice:TrainingRole;
  auto:boolean;minutes:number;manualDays:boolean;days:[Weekday,TrainingRole|'cardio'|null][];
  cycle:number;groups:Group[];frequency:Frequency;dailyCardio:boolean;separateCardio:boolean;
  cardioMinutes:number;selectedCardioId:string;progress:boolean;light:boolean;checkIn:string;customId:string;
}
export function readDraft(key:string):PlanDraft|undefined{
  try{
    const d=JSON.parse(localStorage.getItem(key)??'null');
    if(!d||!['home','gym'].includes(d.venue)||!trainingGoals.includes(d.goal)||!trainingRoles.includes(d.roleChoice)
      ||!['beginner','intermediate','advanced'].includes(d.trainingLevel)||!Number.isInteger(d.step)||d.step<1||d.step>7
      ||![d.minutes,d.cardioMinutes].every(n=>Number.isInteger(n)&&n>=0&&n<=999)
      ||![0,4,5,6,7,8,10,12].includes(d.cycle)||!['normal','tired'].includes(d.checkIn)
      ||![d.auto,d.manualDays,d.dailyCardio,d.separateCardio,d.progress,d.light].every(b=>typeof b==='boolean')
      ||!Array.isArray(d.days)||d.days.length>7||!d.days.every((v:unknown)=>Array.isArray(v)&&v.length===2&&Number.isInteger(v[0])
        &&v[0]>=0&&v[0]<=6&&(v[1]===null||v[1]==='cardio'||trainingRoles.includes(v[1])))
      ||!Array.isArray(d.groups)||d.groups.length>5||!d.groups.every((g:Group)=>groups.includes(g))
      ||!['daily','alternate','smart'].includes(d.frequency)||typeof d.customId!=='string'||typeof d.selectedCardioId!=='string')return;
    return d;
  }catch{return}
}
