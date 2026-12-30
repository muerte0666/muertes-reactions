import test from 'node:test';
import assert from 'node:assert/strict';
import {convertLegacyHomebrew, readLegacySetting, SETTING_MAP, convertRequirement} from '../scripts/legacy.js';

const item = name => ({name, slug: name.toLowerCase().replace(/\s+/g, '-')});

test('readLegacySetting finds settings by key and parses JSON strings', () => {
  const docs = [{key: 'pf2e-reaction.timeoutDelete', value: '15'}, {key: 'pf2e-reaction.customReactionIcon', value: '"icons/x.webp"'}, {key: 'pf2e-reaction.raw', value: 'plain'}];
  const store = {find: fn => docs.find(fn)};
  assert.equal(readLegacySetting(store, 'timeoutDelete'), 15);
  assert.equal(readLegacySetting(store, 'customReactionIcon'), 'icons/x.webp');
  assert.equal(readLegacySetting(store, 'raw'), 'plain');
  assert.equal(readLegacySetting(store, 'missing'), undefined);
});

test('readLegacySetting accepts an already parsed value', () => {
  const store = {getSetting: key => key === 'pf2e-reaction.homebrewReactions' ? {value: [{uuid: 'x'}]} : undefined};
  assert.deepEqual(readLegacySetting(store, 'homebrewReactions'), [{uuid: 'x'}]);
});

test('setting map converts types and inverts hide_ui_notifications', () => {
  const m = Object.fromEntries(SETTING_MAP.map(([o, n, c]) => [o, [n, c]]));
  assert.equal(m.hide_ui_notifications[1](true), false);
  assert.equal(m.hide_ui_notifications[1]('maybe'), undefined);
  assert.equal(m.timeoutDelete[1]('20'), 20);
  assert.equal(m.timeoutDelete[1]('abc'), undefined);
  assert.equal(m.timeoutDelete[1](99999), 3600);
  assert.equal(m.customReactionIcon[1](5), undefined);
  assert.equal(m['show-to-players'][1](true), true);
});

test('requirements convert, target requirements on the owner need review', () => {
  assert.deepEqual(convertRequirement({name: 'ActorHasEffect', effect: 'Effect: Rage'}), {kind: 'effect', subject: 'actor', slug: 'effect-rage'});
  assert.deepEqual(convertRequirement({name: 'TargetHoldsItem', item: 'shield', trait: 'Buckler'}), {kind: 'held', subject: 'target', slug: 'shield', trait: 'buckler'});
  assert.equal(convertRequirement({name: 'TargetHasEffect', effect: 'x'}, true), null);
  assert.equal(convertRequirement({name: 'None'}), null);
});

test('legacy homebrew converts triggers, reach, requirements and unique ids', async () => {
  const old = [
    {uuid: 'Item.a', triggers: [{name: 'EnemyUseRangedAttack', reachValue: 30}, {name: 'EnemyUsesTrait', trait: 'Auditory'}, {name: 'Nonsense'}], requirements: [{name: 'ActorHasEffect', effect: 'rage'}], ownerRequirements: []},
    {uuid: 'Item.b', triggers: [{name: 'YouHPZero', adjacent: true, reach: true}]},
    {uuid: 'Item.a', triggers: [{name: 'AllyMakeAttack'}]},
    {uuid: 'Item.gone', triggers: [{name: 'YouHPZero'}]},
    {uuid: 'Item.c', triggers: [{name: 'FailSavingThrow'}], ownerRequirements: [{name: 'TargetHasEffect', effect: 'x'}]},
  ];
  const items = {'Item.a': item('Spite'), 'Item.b': item('Second Wind'), 'Item.c': item('Charm')};
  const {rules, review} = await convertLegacyHomebrew(old, async uuid => items[uuid] ?? null);
  assert.equal(rules.length, 4);
  assert.equal(new Set(rules.map(r => r.id)).size, 4);
  assert.deepEqual(rules[0], {id: 'custom-import-spite-0', itemSlug: 'spite', uuid: 'Item.a', trigger: 'An enemy makes a ranged attack.', range: 30, requirements: [{kind: 'effect', subject: 'actor', slug: 'rage'}]});
  assert.equal(rules[1].trigger, 'An enemy uses an action with the auditory trait.');
  assert.equal(rules[2].reach, true); assert.equal(rules[2].adjacent, true);
  assert.equal(review.length, 3, JSON.stringify(review));
  for (const r of rules) assert.match(r.id, /^custom-[a-z0-9-]{1,80}$/);
});
