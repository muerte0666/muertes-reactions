// Conversion of PF2e Reaction Checker (pf2e-reaction) world data into Muerte's Reactions data.
import {slug} from './core.js';

// Old trigger name -> trigger text understood by catalog.triggerMatches (PF2e wording, "you" = the reaction owner).
export const LEGACY_TRIGGERS = {
  FailSavingThrow: 'You fail a saving throw.',
  CriticalFailSavingThrow: 'You critically fail a saving throw.',
  CriticalHitCreature: 'You critically hit a creature.',
  EnemyUseManipulateAction: 'An enemy uses a manipulate action.',
  EnemyUseMoveAction: 'An enemy moves.',
  EnemyUseRangedAttack: 'An enemy makes a ranged attack.',
  EnemyUseRangedAttackVsTarget: 'An enemy makes a ranged attack against you.',
  EnemyCastSpell: 'An enemy casts a spell.',
  EnemyHitsActor: 'An enemy hits you with an attack.',
  EnemyCriticalFailHitsActor: 'An enemy critically fails an attack against you.',
  EnemyCriticalHitsActor: 'An enemy critically hits you.',
  EnemyFailHitsActor: 'An enemy misses you.',
  ActorFailsHit: 'You fail an attack roll.',
  ActorFailsSkillCheck: 'You fail a skill check.',
  YouHPZero: 'You are reduced to 0 Hit Points.',
  AllyHPZero: 'An ally is reduced to 0 Hit Points.',
  EnemyHPZero: 'An enemy is reduced to 0 Hit Points.',
  AllyTakeDamage: 'An ally takes damage.',
  ActorTakeDamage: 'You take damage.',
  CreatureAttacksAlly: 'A creature attacks an ally.',
  AllyUseSkillCheck: 'An ally attempts a skill check.',
  AllyMakeAttack: 'An ally makes an attack.',
};

const REQUIREMENTS = {ActorHasEffect: 'effect', TargetHasEffect: 'effect', ActorHoldsItem: 'held', TargetHoldsItem: 'held'};

/** Convert one legacy requirement. `owner` marks requirements stored under ownerRequirements. */
export function convertRequirement(r, owner = false) {
  const kind = REQUIREMENTS[r?.name];
  if (!kind) return null;
  const target = /^Target/.test(r.name);
  // A "target" requirement on the owner cannot be expressed; leave it for review.
  if (owner && target) return null;
  const value = kind === 'effect' ? r.effect : r.item;
  if (kind === 'effect' && !value) return null;
  const out = {kind, subject: owner ? 'owner' : target ? 'target' : 'actor'};
  if (kind === 'effect') out.slug = slug({name: value});
  else {
    if (value) out.slug = slug({name: value});
    if (r.trait) out.trait = String(r.trait).toLowerCase();
  }
  return out;
}

/**
 * Convert legacy homebrewReactions into new homebrew rules.
 * `resolve(uuid)` returns the item (or null). Returns {rules, review} where review lists what could not be converted.
 */
export async function convertLegacyHomebrew(old, resolve = async () => null) {
  const rules = [], review = [];
  for (const [index, r] of (Array.isArray(old) ? old : []).entries()) {
    const item = r?.uuid ? await resolve(r.uuid) : null;
    const itemSlug = item ? slug(item) : null;
    const label = item?.name ?? r?.uuid ?? `#${index}`;
    if (!itemSlug) { review.push({reaction: label, reason: 'The item could not be found.'}); continue; }
    const requirements = [], ownerRequirements = [];
    let bad = false;
    for (const q of (r.requirements ?? []).filter(x => x?.name && x.name !== 'None')) {
      const c = convertRequirement(q); c ? requirements.push(c) : (bad = true, review.push({reaction: label, reason: `Requirement ${q.name} needs review.`}));
    }
    for (const q of (r.ownerRequirements ?? []).filter(x => x?.name && x.name !== 'None')) {
      const c = convertRequirement(q, true); c ? ownerRequirements.push(c) : (bad = true, review.push({reaction: label, reason: `Owner requirement ${q.name} needs review.`}));
    }
    if (bad) continue;
    let n = 0;
    for (const t of (r.triggers ?? []).filter(x => x?.name && x.name !== 'None')) {
      let text = LEGACY_TRIGGERS[t.name];
      if (t.name === 'EnemyUsesTrait') text = t.trait ? `An enemy uses an action with the ${String(t.trait).toLowerCase()} trait.` : null;
      if (!text) { review.push({reaction: label, reason: `Trigger ${t.name} needs review.`}); continue; }
      const rule = {id: `custom-import-${itemSlug}-${n++}`.slice(0, 80), itemSlug, uuid: r.uuid, trigger: text};
      const range = Number(t.reachValue);
      if (Number.isFinite(range) && range > 0) rule.range = range;
      if (t.reach) rule.reach = true;
      if (t.adjacent) rule.adjacent = true;
      if (requirements.length) rule.requirements = requirements;
      if (ownerRequirements.length) rule.ownerRequirements = ownerRequirements;
      rules.push(rule);
    }
  }
  // Rule IDs must be unique across the whole list (two legacy entries can share an item).
  const seen = new Set();
  for (const rule of rules) { let id = rule.id, k = 1; while (seen.has(id)) id = `${rule.id}-${k++}`; rule.id = id; seen.add(id); }
  return {rules, review};
}

/** Read a legacy world setting from the Setting collection. Returns undefined when absent. */
export function readLegacySetting(store, key, namespace = 'pf2e-reaction') {
  const full = `${namespace}.${key}`;
  const doc = store?.getSetting?.(full) ?? store?.find?.(s => s.key === full)
    ?? globalThis.game?.data?.settings?.find?.(s => s.key === full);
  if (!doc) return undefined;
  let value = doc.value;
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { /* already a plain string */ } }
  return value;
}

const bool = v => v === true || v === 'true';
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : undefined; };
const str = v => typeof v === 'string' ? v : undefined;
/** [old key, new key, converter]; a converter returning undefined skips the setting. */
export const SETTING_MAP = [
  ['show-to-players', 'showToPlayers', bool],
  ['on_notification', 'targetNotifications', bool],
  ['hide_ui_notifications', 'uiNotifications', v => typeof v === 'boolean' || v === 'true' || v === 'false' ? !bool(v) : undefined],
  ['postMessage', 'postAbilityCard', bool],
  ['timeoutDelete', 'promptTimeout', v => { const n = num(v); return n === undefined ? undefined : Math.min(3600, Math.max(0, n)); }],
  ['customReactionIcon', 'reactionIcon', str],
  ['recall-knowledge', 'recallKnowledge', bool],
  ['recall-knowledge-hide-def', 'recallHideDefault', bool],
  ['recall-knowledge-easyLore', 'recallEasyLore', bool],
  ['recall-knowledge-veryEasyLore', 'recallVeryEasyLore', bool],
  ['useHomebrew', 'useHomebrew', bool],
];
