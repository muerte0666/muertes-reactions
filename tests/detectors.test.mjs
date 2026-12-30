import test from 'node:test';
import assert from 'node:assert/strict';
import {table, creature, reaction, item, fight, start, chat, attack, damage, applied, cast, move, strikeItem, spellItem, prompts, offered, use, left, noErrors, player, clear, settings} from './foundry.mjs';

// The triggers are written as in pf2e 8.7.2.
/** A creature with one reaction, an ally of it, and two foes that stand next to both. */
async function scene(it, {pc = false, auras, items = []} = {}) {
  await table({baseReactions: 3});
  const me = creature({name: 'Owner', pc, owner: pc ? player : undefined, x: 0, items: [it, ...items], auras}), ally = creature({name: 'Friend', pc, x: 0, y: 1});
  const foe = creature({name: 'Foe', pc: !pc, x: 1}), foe2 = creature({name: 'Second Foe', pc: !pc, x: 1, y: 1});
  const combat = fight(me, ally, foe, foe2); await start(combat);
  return {me, ally, foe, foe2, combat, claw: strikeItem(foe), mine: strikeItem(me), friends: strikeItem(ally)};
}
const save = (who, spell, outcome, statistic = 'will') => chat({actor: who.actor, token: who, item: spell, context: {type: 'saving-throw', outcome, domains: [statistic, 'saving-throw'], options: [`check:statistic:${statistic}`]}, flags: {origin: {uuid: spell.uuid, actor: spell.actor.uuid, type: 'spell'}}});

test('reactions of characters that worked before', async () => {
  let s = await scene(reaction('opportune-riposte', 'A foe within your reach critically fails a Strike against you.', {type: 'feat'}), {pc: true});
  await attack(s.foe, s.me, s.claw, 'failure'); assert.deepEqual(offered(s.me), []);
  await attack(s.foe, s.me, s.claw, 'criticalFailure'); assert.deepEqual(offered(s.me), ['opportune-riposte']);
  s = await scene(reaction('rapid-response', 'An ally is reduced to 0 Hit Points.', {type: 'feat'}), {pc: true});
  await applied(s.foe, s.ally, s.claw, 3); assert.deepEqual(offered(s.me), []);
  await applied(s.foe, s.ally, s.claw, 0); assert.deepEqual(offered(s.me), ['rapid-response']);
  s = await scene(reaction('opportune-backstab', 'A creature within your melee reach is hit by a melee attack from one of your allies.', {type: 'feat'}), {pc: true});
  await damage(s.me, s.foe, s.mine); assert.deepEqual(offered(s.me), []);
  await damage(s.ally, s.foe, s.friends); assert.deepEqual(offered(s.me), ['opportune-backstab']);
  noErrors();
});

test('monsters have the reactions of feats as actions, and characters those of actions as feats', async () => {
  const hit = s => attack(s.foe, s.me, s.claw, 'success'), crit = s => attack(s.foe, s.me, s.claw, 'criticalSuccess'), miss = s => attack(s.foe, s.me, s.claw, 'criticalFailure');
  for (const [slug, trigger, event, more = {}] of [
    ['orc-ferocity', 'Owner would be reduced to 0 Hit Points but not immediately killed', s => applied(s.foe, s.me, s.claw, 0)],
    ['reactive-shield', 'An enemy hits the owner with a melee Strike.', s => { s.me.actor.heldShield = {}; return hit(s); }],
    ['cringe', 'A creature Owner is aware of critically succeeds on a Strike against her and would deal damage to her', crit],
    ['dueling-riposte', 'A creature critically fails a Strike against Owner', miss, {items: [{type: 'effect', slug: 'effect-dueling-parry'}]}],
    ['twin-riposte', 'A creature within Owner\'s reach critically fails a melee Strike against her', miss, {items: [{type: 'effect', slug: 'effect-twin-parry'}]}],
    ['sacrifice-armor', 'The owner is damaged by an attack dealing physical damage', s => damage(s.foe, s.me, s.claw)],
    ['sense-the-unseen', 'Owner fails a Perception check to Seek', s => chat({actor: s.me.actor, token: s.me, context: {type: 'perception-check', outcome: 'failure', options: ['action:seek']}, rolls: [{total: 5}]})],
    ['youre-next', 'The owner reduces a creature to 0 hit points.', s => applied(s.me, s.foe, s.mine, 0)]
  ]) {
    const s = await scene(reaction(slug, trigger), more); await event(s);
    assert.deepEqual(offered(s.me), [slug]);
  }
  const s = await scene(reaction('denier-of-destruction', 'Any ally within 30 feet that you can heal with your heal spell would take damage from an attack or effect from a source you can observe.', {type: 'feat'}), {pc: true});
  await damage(s.foe, s.ally, s.claw); assert.deepEqual(offered(s.me), ['denier-of-destruction']);
  noErrors();
});

test('two monsters of one kind are allies of each other', async () => {
  await table();
  const glimpse = reaction('glimpse-of-redemption', 'An enemy damages your ally, and both are in your champion\'s aura');
  const hero = creature({name: 'Hero', pc: true, x: 1}), guard = creature({name: 'Guard', x: 0, items: [glimpse], auras: [{slug: 'champions-aura', radius: 15}]});
  const twin = creature({name: 'Guard', base: guard, x: 0, y: 1, items: [glimpse], auras: [{slug: 'champions-aura', radius: 15}]});
  assert.equal(guard.actor.id, twin.actor.id, 'unlinked tokens share the id of their actor');
  await start(fight(hero, guard, twin));
  await damage(hero, twin, strikeItem(hero));
  assert.deepEqual([offered(guard), offered(twin)], [['glimpse-of-redemption'], []]);
  noErrors();
});

test('Shield Warden protects an ally, not its owner', async () => {
  const s = await scene(reaction('shield-warden-fighter', '', {type: 'feat', system: {actionType: {value: 'passive'}}}), {pc: true, items: [{type: 'effect', slug: 'effect-raise-a-shield'}]});
  await damage(s.foe, s.me, s.claw); assert.deepEqual(offered(s.me), []);
  await damage(s.foe, s.ally, s.claw); assert.deepEqual(offered(s.me), ['shield-warden-fighter']);
});

test('monsters are offered the reactions that only looked at the party', async () => {
  for (const [slug, trigger, event] of [
    ['stand-still', 'A creature within Owner\'s reach uses a move action or leaves a square during a move action it\'s using', s => move(s.foe, 5, 0)],
    ['no-escape', 'An enemy within reach of the owner attempts to move away', s => move(s.foe, 5, 0)],
    ['opportune-backstab', 'A creature within Owner\'s melee reach is hit by a melee attack from one of his allies.', s => damage(s.ally, s.foe, s.friends)],
    ['intercept-attack', 'An ally within 10 feet of you takes physical damage.', s => damage(s.foe, s.ally, s.claw)]
  ]) {
    let s = await scene(reaction(slug, trigger)); await event(s);
    assert.deepEqual(offered(s.me), [slug]);
    s = await scene(reaction(slug, trigger)); await damage(s.foe2, s.foe, s.claw); await move(s.ally, 0, 3);
    assert.deepEqual(offered(s.me), [], `${slug}: foes among themselves, and an ally that moves`);
  }
  noErrors();
});

test('a creature that passes through the reach leaves a square in it', async () => {
  for (const slug of ['stand-still', 'shoving-sweep', 'reflexive-courage', 'implements-interruption']) {
    const s = await scene(reaction(slug, {'shoving-sweep': 'An enemy within your reach leaves a square during a move action it\'s using.', 'implements-interruption': 'The target of your Exploit Vulnerability uses a concentrate, manipulate, or move action, or leaves a square during a move action it\'s using.'}[slug] ?? 'A creature within your reach uses a move action or leaves a square during a move action it\'s using.', {type: 'feat'}),
      {pc: true, items: [{type: 'effect', slug: 'spell-effect-courageous-anthem'}]});
    s.foe.actor.items.push(item({type: 'effect', slug: 'effect-exploit-vulnerability'}, s.foe.actor));
    // The squares between two points are only known on a square grid.
    canvas.grid.isGridless = false;
    canvas.grid.getDirectPath = ([a, b]) => { const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) / 100; return Array.from({length: n + 1}, (_, i) => ({i: a.y / 100 + (b.y - a.y) / 100 * i / n, j: a.x / 100 + (b.x - a.x) / 100 * i / n})); };
    canvas.grid.getTopLeftPoint = p => 'j' in p ? {x: p.j * 100, y: p.i * 100} : {x: p.x, y: p.y};
    try {
      await move(s.foe, 5, 5, 'step'); await move(s.foe, 5, 9);
      assert.deepEqual(offered(s.me), [], `${slug}: far away`);
      await move(s.foe, 1, -5, 'step'); await move(s.foe, 1, 5);
      assert.deepEqual(offered(s.me), [slug]);
    } finally { canvas.grid.isGridless = true; }
  }
  noErrors();
});

test('every alternative of a trigger counts', async () => {
  const feat = {type: 'feat'}, pc = {pc: true}, fear = s => spellItem(s.foe);
  const cases = [
    ['impossible-technique', 'An enemy\'s attack hits you or you fail a saving throw against an enemy\'s ability.', [s => attack(s.foe, s.me, s.claw), s => save(s.me, fear(s), 'failure')], [s => attack(s.foe, s.me, s.claw, 'failure'), s => save(s.me, fear(s), 'success'), s => attack(s.foe, s.ally, s.claw)]],
    ['emergency-targe', 'An enemy you\'re aware of hits you with a Strike or a spell attack, or you fail a save against an enemy\'s spell.', [s => attack(s.foe, s.me, s.claw), s => attack(s.foe, s.me, fear(s)), s => save(s.me, fear(s), 'failure')], [s => attack(s.foe, s.me, s.claw, 'failure')]],
    ['perfect-clarity', 'You fail or critically fail an attack roll or Will save.', [s => attack(s.me, s.foe, s.mine, 'failure'), s => save(s.me, fear(s), 'failure')], [s => save(s.me, fear(s), 'failure', 'reflex'), s => save(s.ally, fear(s), 'failure')]],
    ['verdant-presence', 'You take damage or cast a primal spell.', [s => damage(s.foe, s.me, s.claw), s => cast(s.me, spellItem(s.me, {system: {traits: {value: [], traditions: ['primal']}}}), {flags: {casting: {tradition: 'primal'}}})], [s => cast(s.me, spellItem(s.me)), s => damage(s.foe, s.ally, s.claw)]],
    ['all-in-my-head', 'You would take damage from a Strike or spell that doesn\'t have the death trait or otherwise cause instant death.', [s => damage(s.foe, s.me, s.claw)], [s => damage(s.foe, s.me, spellItem(s.foe, {traits: ['death']}))]],
    ['cleave', 'Your melee Strike reduces an enemy to 0 Hit Points, and another enemy is adjacent to that creature.', [s => applied(s.me, s.foe, s.mine, 0)], [s => applied(s.me, s.foe, s.mine, 1), s => applied(s.ally, s.foe, s.friends, 0), async s => { await applied(s.me, s.foe2, s.mine, 3); s.foe.actor.system.attributes.hp.value = 0; return applied(s.me, s.foe2, s.mine, 0); }]]
  ];
  for (const [slug, trigger, yes, no] of cases) {
    for (const event of yes) { const s = await scene(reaction(slug, trigger, feat), pc); await event(s); assert.deepEqual(offered(s.me), [slug], String(event)); }
    for (const event of no) { const s = await scene(reaction(slug, trigger, feat), pc); await event(s); assert.deepEqual(offered(s.me), [], String(event)); }
  }
  const spite = () => scene(reaction('vengeful-spite', 'A foe critically hits the owner, or the owner critically fails their save against a foe\'s damaging effect'));
  let s = await spite(); await attack(s.foe, s.me, s.claw, 'criticalSuccess'); assert.deepEqual(offered(s.me), ['vengeful-spite']);
  s = await spite(); await save(s.me, spellItem(s.foe, {system: {damage: {a: {type: 'fire'}}}}), 'criticalFailure'); assert.deepEqual(offered(s.me), ['vengeful-spite']);
  s = await spite(); await attack(s.foe, s.me, s.claw); await save(s.me, spellItem(s.foe), 'criticalFailure'); assert.deepEqual(offered(s.me), [], 'a hit, and an effect without damage');
  noErrors();
});

test('Schadenfreude is offered to a spontaneous caster with a slot left', async () => {
  const spell = {slug: 'schadenfreude', name: 'Schadenfreude', type: 'spell', system: {time: {value: 'reaction'}, description: {value: '<p><strong>Trigger</strong> You critically fail a saving throw against a foe\'s effect.</p>'}}};
  for (const [entry, expected] of [
    [{isSpontaneous: true, system: {slots: {slot1: {value: 1, max: 3}}}}, ['schadenfreude']], [{isSpontaneous: true, system: {slots: {slot1: {value: 0, max: 3}}}}, []],
    [{isPrepared: true, system: {slots: {slot1: {prepared: [{id: null}]}}}}, []], [{isInnate: true, system: {slots: {}}}, ['schadenfreude']]
  ]) {
    const s = await scene(spell, {pc: true}); s.me.actor.items[0].spellcasting = entry;
    await save(s.me, spellItem(s.foe), 'criticalFailure');
    assert.deepEqual(offered(s.me), expected);
  }
});

test('reactions to a spell need the right spell, and need it to be cast', async () => {
  let s = await scene(reaction('banshee-cry', 'A creature within 30 feet Casts a Spell or Activates an Item using a concentrate Activation'), {pc: true});
  const quiet = spellItem(s.foe);
  await damage(s.foe, s.ally, quiet, ['fire']); assert.deepEqual(offered(s.me), [], 'the damage of a spell');
  await cast(s.foe, quiet); assert.deepEqual(offered(s.me), ['banshee-cry'], 'any spell, not only one with sound');
  s = await scene(reaction('mirror-shield', 'An opponent casting a spell that targets you critically fails a spell attack roll against your AC.', {type: 'feat'}), {pc: true});
  await attack(s.foe, s.me, s.claw, 'criticalFailure'); assert.deepEqual(offered(s.me), [], 'a claw');
  await attack(s.foe, s.me, spellItem(s.foe), 'criticalFailure'); assert.deepEqual(offered(s.me), ['mirror-shield']);
  s = await scene(reaction('align-qi', 'You Cast a Spell that has the monk trait.', {type: 'feat'}), {pc: true});
  await cast(s.me, spellItem(s.me)); assert.deepEqual(offered(s.me), [], 'a spell of another class');
  await cast(s.me, spellItem(s.me, {traits: ['monk', 'focus']})); assert.deepEqual(offered(s.me), ['align-qi']);
  noErrors();
});

test('Everdistant Defense and Shield Warden are found under their names in pf2e', async () => {
  const defense = () => scene(reaction('everdistant-defense', 'A creature within your aura is targeted by a ranged attack or a creature moves through your aura.', {type: 'feat'}), {pc: true, auras: [{slug: 'champions-aura', radius: 15}]});
  let s = await defense(), bow = strikeItem(s.foe, {isMelee: false, isRanged: true});
  await move(s.foe2, 12, 12, 'step'); await move(s.foe2, 12, 9); await attack(s.foe, s.ally, s.claw); assert.deepEqual(offered(s.me), [], 'far away; a melee attack');
  await attack(s.foe, s.ally, bow); assert.deepEqual(offered(s.me), ['everdistant-defense']);
  s = await defense(); await move(s.foe, 9, 0); assert.deepEqual(offered(s.me), ['everdistant-defense']);
  s = await scene({slug: 'shield-warden', name: 'Shield Warden', type: 'feat', system: {description: {value: '<p>When you have a shield raised, you can use your Shield Block reaction when an attack is made against an ally adjacent to you.</p>'}}},
    {pc: true, items: [{type: 'effect', slug: 'effect-raise-a-shield'}, {type: 'feat', slug: 'quick-shield-block'}]});
  await damage(s.foe, s.ally, s.claw); assert.deepEqual(offered(s.me), ['shield-warden']);
  assert.equal(await left(s.me), 4);
  await use(prompts(s.me)[0]);
  const {stateOf} = await import('../scripts/state-service.js');
  assert.equal(stateOf(s.me.combatant).pools.find(p => p.id === 'quick-shield-block').remaining, 0, 'it is a Shield Block');
  noErrors();
});

test('importing the old settings keeps a renamed reaction switched on', async () => {
  await table();
  const {migrateReferenceSettings} = await import('../scripts/settings.js');
  const storage = game.settings.storage; settings.migration = 0;
  game.settings.storage = {get: () => [{key: 'pf2e-reaction.builtinReactionsEnabled', value: ['align-ki', 'shield-warden-champion']}]};
  try { await migrateReferenceSettings(); } finally { game.settings.storage = storage; }
  for (const id of ['align-ki', 'align-qi', 'shield-warden']) assert.ok(!settings.disabledReactions.includes(id), id);
  assert.ok(settings.disabledReactions.includes('cleave'));
});

test('old homebrew reactions are found and wait for review, they are not switched on by themselves', async () => {
  await table();
  const {migrateReferenceSettings} = await import('../scripts/settings.js');
  const storage = game.settings.storage, old = [{uuid: 'Item.x', triggers: [{name: 'ActorTakeDamage'}]}]; settings.migration = 0;
  game.settings.storage = {get: () => [{key: 'pf2e-reaction.homebrewReactions', value: old}]};
  try { await migrateReferenceSettings(); } finally { game.settings.storage = storage; }
  assert.deepEqual(settings.packScan.legacyHomebrew, old); assert.equal(settings.homebrew, undefined);
});

test('champion reactions use the aura of the champion, or 15 feet without one', async () => {
  for (const slug of ['retributive-strike', 'liberating-step', 'glimpse-of-redemption', 'flash-of-grandeur', 'iron-command', 'selfish-shield', 'destructive-vengeance']) {
    const onAlly = !['iron-command', 'selfish-shield', 'destructive-vengeance'].includes(slug);
    for (const [auras, distance, expected] of [[[], 3, true], [[], 5, false], [[{slug: 'champions-aura', radius: 15}], 5, false], [[{slug: 'champions-aura', radius: 30}], 5, true]]) {
      const s = await scene(reaction(slug, onAlly ? 'An enemy damages your ally, and both are in your champion\'s aura' : 'An enemy in your champion\'s aura damages you'), {auras});
      s.foe.x = distance * 100;
      await damage(s.foe, onAlly ? s.ally : s.me, s.claw);
      assert.deepEqual(offered(s.me), expected ? [slug] : [], `${slug}, aura ${auras[0]?.radius ?? 'missing'}, foe at ${distance * 5} feet`);
    }
  }
  noErrors();
});

test('a free action costs no reaction, and an action is no reaction', async () => {
  const s = await scene(reaction('disarming-block', 'You Shield Block a melee Strike made with a held weapon.', {type: 'feat', system: {actionType: {value: 'free'}}}), {pc: true});
  const {stateOf, saveState} = await import('../scripts/state-service.js');
  const state = structuredClone(stateOf(s.me.combatant)); state.pools[0].remaining = 0; await saveState(s.me.combatant, state);
  await chat({actor: s.me.actor, token: s.me, item: s.claw, context: {type: 'damage-taken'}, flags: {origin: {uuid: s.claw.uuid, actor: s.foe.actor.uuid}, appliedDamage: {isHealing: false, shield: {damage: 3}, damage: {instances: [{type: 'slashing'}]}}}});
  assert.deepEqual(offered(s.me), ['disarming-block'], 'Shield Block has just spent the reaction');
  await use(prompts(s.me)[0], {by: player});
  assert.equal(prompts(s.me)[0].flags['muertes-reactions'].prompt.used, true);
  assert.equal(await left(s.me), 0);
  const {isReaction} = await import('../scripts/catalog.js');
  const hunter = {slug: 'mage-hunter', name: 'Mage Hunter', type: 'feat', system: {actionType: {value: 'action'}, actions: {value: 2}}};
  const h = await scene(hunter, {pc: true});
  await cast(h.foe, spellItem(h.foe)); assert.deepEqual(offered(h.me), [], 'two actions on your own turn');
  assert.equal(isReaction(h.me.actor.items[0]), false);
  noErrors();
});

test('the damage of a monster\'s claw, a vial of vitality and one\'s own roll', async () => {
  let s = await scene(reaction('reactive-gnaw', 'An adjacent creature deals the owner slashing damage.'));
  await damage(s.foe, s.me, s.claw, ['piercing']); assert.deepEqual(offered(s.me), []);
  await damage(s.foe, s.me, s.claw, ['slashing']); assert.deepEqual(offered(s.me), ['reactive-gnaw']);
  s = await scene(reaction('retaliatory-cleansing', 'You would take damage from an adjacent creature\'s Strike.', {type: 'feat'}), {pc: true});
  s.me.actor.system.actions = [{ready: true, slug: 'vitality-bomb', weaponTraits: [{name: 'bomb'}, {name: 'vitality'}]}];
  await damage(s.foe, s.me, s.claw); assert.deepEqual(offered(s.me), ['retaliatory-cleansing']);
  s = await scene(reaction('reflexive-courage', 'A creature within your reach uses an auditory effect, manipulate action, or move action; makes a ranged attack; or leaves a square during its move action.', {type: 'feat'}), {pc: true, items: [{type: 'effect', slug: 'spell-effect-courageous-anthem'}]});
  await save(s.me, spellItem(s.foe), 'failure'); await cast(s.ally, spellItem(s.ally)); assert.deepEqual(offered(s.me), [], 'a save of one\'s own, a spell of an ally');
  await cast(s.foe, spellItem(s.foe)); assert.deepEqual(offered(s.me), ['reflexive-courage']);
  noErrors();
});
