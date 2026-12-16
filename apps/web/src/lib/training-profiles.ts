export type Venue = 'home' | 'gym';
export type TrainingProfile = { id: string; name: string; venue: Venue; archived?: boolean };
const prefix = 'forja.profile.';
const selection = 'forja.selected';
const first: TrainingProfile = {id:'main', name:'Casa', venue:'home'};
const validId = /^(main|[0-9a-f]{32})$/;

export function profiles(): TrainingProfile[] {
  const entries = new Map([[first.id, first]]);
  try {
    for (let i=0;i<localStorage.length;i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const item = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (item && validId.test(item.id) && key===prefix+item.id && typeof item.name==='string'
          && item.name.trim() && ['home','gym'].includes(item.venue)) entries.set(item.id,item);
      } catch { /* A broken entry must not hide the other profiles. */ }
    }
  } catch { /* Storage access is reported by the normal draft checks. */ }
  return [...entries.values()];
}
function initial() {
  try {
    const selected = localStorage.getItem(selection);
    const entries = profiles();
    return entries.find(p=>p.id===selected&&(!p.archived||hasWorkout(p))) ?? entries.find(p=>!p.archived) ?? first;
  } catch { return first; }
}
// Keep every open tab bound to the same database, draft and sync URL for its lifetime.
export const activeProfile = initial();
export const isMain = activeProfile.id === 'main';
export const databaseName = isMain?'forja':'forja-profile-'+activeProfile.id;
export const draftKey = isMain?'forja-session':'forja-session-'+activeProfile.id;
export const syncPrefix = isMain?'':'/profiles/'+activeProfile.id;
export function anyWorkout() {
  return profiles().some(hasWorkout);
}
export function hasWorkout(p: TrainingProfile) {
  try { return !!JSON.parse(localStorage.getItem(p.id==='main'?'forja-session':'forja-session-'+p.id)??'{}')?.state?.active }
  catch { return false }
}
export function currentProfile(){
  return profiles().find(p=>p.id===activeProfile.id) ?? activeProfile;
}
export function addAndOpen(p:TrainingProfile,prefs:object){
  if(anyWorkout())throw new Error('active');
  if(profiles().some(item=>item.id===p.id))throw new Error('duplicate');
  saveProfile(p);
  try{switchProfile(p,prefs)}catch(error){localStorage.removeItem(prefix+p.id);throw error}
}
export function saveProfile(profile:TrainingProfile) {
  if(profile.archived && hasWorkout(profile))throw new Error('active');
  if (!validId.test(profile.id) || !profile.name.trim() || profile.name.trim().length>40) throw new Error('invalid');
  if (profiles().some(p=>p.id!==profile.id && p.name.trim().toLocaleLowerCase()===profile.name.trim().toLocaleLowerCase()))
    throw new Error('duplicate');
  localStorage.setItem(prefix+profile.id,JSON.stringify({...profile,name:profile.name.trim()}));
}
export function switchProfile(profile:TrainingProfile, preferences:object) {
  if (anyWorkout()&&!hasWorkout(profile)) throw new Error('active');
  if (!profiles().some(p=>p.id===profile.id&&(!p.archived||hasWorkout(p)))) throw new Error('invalid');
  localStorage.setItem('forja.appearance',JSON.stringify(preferences));
  localStorage.setItem(selection,profile.id);
  location.replace('/');
}
export function initialAppearance() {
  if(isMain)return {};
  try {
    const {theme,accent,lang,unit}=JSON.parse(localStorage.getItem('forja.appearance') || '{}');
    return {hideIntro:true,...(theme?{theme}:{}),...(accent?{accent}:{}),...(lang?{lang}:{}),...(unit?{unit}:{})};
  } catch {return {hideIntro:true}}
}
