import { db } from '../db/db';
import { isMain } from './training-profiles';

// One device can have multiple training profiles. Learning preferences belong to the
// installation and contain no workout details. Advance this key with new release copy.
export const newsVersion = '0.6.1';
export type TipGroup = 'plan' | 'workout';
export const topics = {
  plan: ['venue', 'days', 'priorities', 'review'],
  workout: ['sets', 'timer', 'rest', 'finish'],
} as const;
export type Topic = (typeof topics)[TipGroup][number];
const prefix = 'forja.guide.';
const fallback = new Map<string,string>();

function read(key: string) {
  if (fallback.has(key)) return fallback.get(key);
  try { return localStorage.getItem(prefix + key); } catch { return null; }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(prefix + key, value);
    fallback.delete(key);
    return true;
  } catch {
    // Learning preferences must never block the workout, even when storage is full.
    fallback.set(key, value);
    return false;
  }
}

export const newsPending = () => read('news') !== newsVersion;
export const acknowledgeNews = () => write('news', newsVersion);
export const hasSeen = (topic: Topic) => read(topic) === '1';
export const remember = (topic: Topic) => write(topic, '1');
export function dismissTips(group: TipGroup) {
  for (const topic of topics[group]) remember(topic);
}
export function resetTips() {
  return [...topics.plan, ...topics.workout].map(topic => write(topic, '0')).every(Boolean);
}

/** Read before seeding. Existing users may never have ticked the old opt-out checkbox. */
export async function firstLaunch() {
  const settings = await db.settings.get('app');
  const first = isMain && !settings && !read('installed');
  if (!read('installed')) {
    if (first) {
      acknowledgeNews();
    } else {
      // Avoid re-teaching features already used before the upgrade.
      if (await db.workouts.count()) dismissTips('workout');
      if (await db.routines.filter(r => !!r.trainingVenue).first()) dismissTips('plan');
    }
    write('installed', '1');
  }
  return first;
}
