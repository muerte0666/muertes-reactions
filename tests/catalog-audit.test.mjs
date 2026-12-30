// Audit of every catalogued reaction trigger (official + AoN + reference, minus reactions with a dedicated detector).
// Each trigger is run against a grid of synthetic events (who acts, who is the target, every degree of success, item types,
// damage types, conditions, effect traits). The expectations are role invariants read from the trigger text, not copies of the
// matcher's rules, so they catch matcher regressions as well as wrong classifications.
import test from 'node:test';
import assert from 'node:assert/strict';
import {officialCatalog, aonCatalog, referenceCatalog, triggerFamily, triggerMatches} from '../scripts/catalog.js';
import {referenceDetectors} from '../scripts/reference-detectors.js';

const mk = (name, alliance) => ({name, alliance, uuid: `Actor.${name}`, flags: {}, type: 'npc', system: {traits: {size: {value: 'med'}}}});
const owner = mk('Owner', 'party'), ally = mk('Ally', 'party'), foe = mk('Foe', 'opposition'), foe2 = mk('Foe2', 'opposition');
const TR = ['manipulate', 'concentrate', 'auditory', 'visual', 'move', 'attack', 'fire', 'mental', 'spell', 'magical', 'emotion', 'fear', 'arcane', 'divine', 'occult', 'primal', 'death', 'negative', 'incapacitation', 'poison', 'disease'];
const DT = ['slashing', 'piercing', 'bludgeoning', 'fire', 'cold', 'electricity', 'acid', 'mental', 'force', 'poison', 'physical', 'sonic', 'bleed', 'void', 'vitality', 'spirit'];
const DTS = [DT, ...DT.map(x => [x])];
const CONDS = ['grabbed', 'restrained', 'immobilized', 'prone', 'off-guard', 'dying', 'doomed', 'unconscious', 'fatigued', 'fleeing', 'confused', 'controlled', 'frightened', 'hidden', 'paralyzed', 'stunned', 'slowed', 'blinded', 'dazzled', 'sickened', 'clumsy', 'enfeebled', 'stupefied', 'drained', 'wounded', 'invisible'];
const SAVES = ['fortitude', 'reflex', 'will'];
const items = [{isMelee: true, isRanged: false, type: 'melee', traits: TR}, {isRanged: true, isMelee: false, type: 'weapon', traits: TR}, {type: 'spell', traits: TR}];
const kinds = ['attack', 'damage', 'save', 'skill', 'spell', 'move', 'condition', 'zero-hp', 'turn-start', 'turn-end', 'initiative', 'action', 'reaction', 'death'];
const pairs = [['EoO', foe, owner], ['EoA', foe, ally], ['AoE', ally, foe], ['OoE', owner, foe], ['EoE', foe, foe2], ['Oself', owner, owner], ['FoeSelf', foe, foe]];

function accepted(p) {
  const acc = new Set();
  for (const kind of kinds) for (const [shape, actor, target] of pairs)
    for (const outcome of ['criticalSuccess', 'success', 'failure', 'criticalFailure']) for (const item of items)
      for (const condition of kind === 'condition' ? CONDS : ['frightened']) for (const damageTypes of kind === 'damage' ? DTS : [DT]) for (const saveType of kind === 'save' ? SAVES : [undefined]) for (const zeroHP of kind === 'damage' ? (damageTypes === DT ? [false, true] : [false]) : [kind === 'zero-hp']) {
        if (acc.has(`${shape}:${kind}`)) break; // already accepted: more variants add nothing
        const event = {kind, actor, target, outcome, item, traits: TR, damageTypes, zeroHP, saveType, damagingArea: true, voluntary: true, condition, applied: true, amount: 5, targets: [owner, ally]};
        if (triggerMatches(p, event, owner, () => 5)) acc.add(`${shape}:${kind}`);
      }
  return acc;
}

const unique = new Map();
for (const r of [...officialCatalog, ...aonCatalog, ...referenceCatalog]) {
  if (!r.trigger || referenceDetectors[r.id]) continue;
  const key = `${r.id}|${r.trigger.toLowerCase().replace(/[’]/g, "'")}`;
  if (!unique.has(key)) unique.set(key, r);
}
const rows = [...unique.values()].map(r => {
  const p = {id: r.id, name: r.name, trigger: r.trigger, matchTrigger: r.trigger, traits: r.traits ?? []};
  const family = r.id === 'share-life' ? 'review' : triggerFamily(r.trigger, r.id); // Share Life needs a live link
  return {id: r.id, trigger: r.trigger, family, acc: family === 'review' ? null : accepted(p)};
});

// Reactions that cannot fire from the synthetic grid: they need data the grid does not carry (a ridden mount, an overwatch
// field, a broken source text) or mix several event kinds in one sentence.
const KNOWN_SILENT = new Set(['hasty-celebration', 'storied-companion', 'ride-by-recovery', 'defend-mount', 'converge', 'frenzied-dance']);

test('every classified trigger can fire for at least one kind of event', () => {
  const silent = rows.filter(r => r.acc && !r.acc.size && !KNOWN_SILENT.has(r.id)).map(r => `${r.id}: ${r.trigger}`);
  assert.deepEqual(silent, []);
  const stale = [...KNOWN_SILENT].filter(id => !rows.some(r => r.id === id && r.acc && !r.acc.size));
  assert.deepEqual(stale, [], 'these now fire; remove them from KNOWN_SILENT');
});

const OTHERS = /\b(ally|allies|allied|companion|mount|eidolon|familiar|bonded|partner|pet|each creature|creatures|another|other)\b|\bor\b/i;

test('"damages / hits / targets you" never fires when somebody else is the target', () => {
  const victimYou = t => /\b(?:damages?|hits?|targets?|against|attacks?|strikes?|misses|deals? [a-z ]*damage to) you\b|\byou(?: are| would be| take| would take|['’]re) (?:hit|targeted|damaged|attacked|about to take|the target)/i.test(t);
  const bad = rows.filter(r => r.acc && ['attack', 'damage'].includes(r.family) && victimYou(r.trigger) && !OTHERS.test(r.trigger)
    && [...r.acc].some(a => /^(EoA|AoE|EoE):(attack|damage)$/.test(a))).map(r => `${r.id}: ${r.trigger}`);
  assert.deepEqual(bad, []);
});

test('"You gain/become <condition>" and "You make/hit/fail ..." fire for the owner only', () => {
  const KNOWN = new Set(['savor-the-hunt', 'guardian-ghosts']); // "You cause a creature to ..." and a compound damage + companion trigger
  const bad = rows.filter(r => r.acc && /^you(?:'re| |’re)/i.test(r.trigger) && !OTHERS.test(r.trigger) && !KNOWN.has(r.id)
    && ['condition', 'attack', 'damage', 'save', 'skill', 'spell', 'zero-hp'].includes(r.family)
    && [...r.acc].some(a => !/^(Oself|OoE|EoO)/.test(a) && a.endsWith(`:${{skill: 'skill', save: 'save', condition: 'condition', spell: 'spell', 'zero-hp': 'zero-hp', damage: 'damage', attack: 'attack'}[r.family]}`)))
    .map(r => `${r.id}: ${r.trigger}`);
  assert.deepEqual(bad, []);
});

test('"An ally ... makes/succeeds/fails ..." fires when the ally acts, not when a foe attacks the ally', () => {
  const bad = rows.filter(r => r.acc && r.family === 'attack' && /^an? (?:adjacent )?ally(?: within [^,.]*?)? (?:critically )?(?:makes|succeeds|fails|misses|hits)\b/i.test(r.trigger)
    && r.acc.has('EoA:attack')).map(r => `${r.id}: ${r.trigger}`);
  assert.deepEqual(bad, []);
});

test('audit size does not silently shrink', () => {
  assert.ok(rows.length > 700, `only ${rows.length} unique triggers audited`);
  assert.ok(rows.filter(r => r.acc).length > 600);
});
