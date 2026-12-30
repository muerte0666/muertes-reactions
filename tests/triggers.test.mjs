import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTrigger, attackSubject, allyActs, subjectIsTarget} from '../scripts/trigger-text.js';
import {triggerMatches, triggerFamily} from '../scripts/catalog.js';

const actor = (name, alliance, id = name) => ({name, alliance, uuid: `Actor.${id}`, flags: {}});
const party = actor('Hero', 'party'), foe = actor('Goblin', 'opposition'), friend = actor('Cleric', 'party');
const melee = {isMelee: true, isRanged: false, type: 'melee'};
const ranged = {isRanged: true, isMelee: false, type: 'weapon'};

// Builds the candidate the engine passes to triggerMatches for a monster item.
function candidate(id, raw, owner) {
  return {id, trigger: raw, matchTrigger: normalizeTrigger(raw, owner.name)};
}
const matches = (id, raw, owner, event, distance) => triggerMatches(candidate(id, raw, owner), event, owner, distance);

test('normalizeTrigger rewrites references to the monster as "you"', () => {
  assert.equal(normalizeTrigger('A creature Chafkhem can see makes a melee Strike against Chafkhem', 'Chafkhem'), 'A creature you can see makes a melee Strike against you');
  assert.equal(normalizeTrigger('An ally within Dulac\'s reach is targeted', 'Dulac'), 'An ally within your reach is targeted');
  assert.equal(normalizeTrigger('A creature that the gibtas spawn swarm can see targets the swarm with an attack', 'Gibtas Spawn Swarm'), 'A creature that you can see targets you with an attack');
  assert.equal(normalizeTrigger('The glass golem is targeted by a spell', 'Glass Golem'), 'you is targeted by a spell');
  assert.equal(normalizeTrigger('A creature ends its turn adjacent to the medusa.', 'Medusa'), 'A creature ends its turn adjacent to you.');
  assert.equal(normalizeTrigger('An enemy is about to damage the cavern seer with bludgeoning damage', 'Cavern Seer (2)'), 'An enemy is about to damage you with bludgeoning damage');
  assert.equal(normalizeTrigger('A creature attacks a swarm of bees', 'Hero'), 'A creature attacks a swarm of bees', 'unrelated names are untouched');
  assert.equal(normalizeTrigger('You are hit', ''), 'You are hit');
});

test('attack subject distinguishes you, somebody else and unknown', () => {
  assert.equal(attackSubject('a creature makes a melee strike against you'), 'self');
  assert.equal(attackSubject('you are targeted with a ranged attack'), 'self');
  assert.equal(attackSubject('an ally within your reach is targeted with a ranged or melee attack'), 'other');
  assert.equal(attackSubject('a creature or object within your reach is targeted by an attack'), 'other');
  assert.equal(attackSubject('an enemy makes a ranged attack'), 'any');
  assert.ok(allyActs('an ally makes an attack'));
  assert.ok(!allyActs('an ally within your reach is targeted with a ranged or melee attack'));
  assert.ok(subjectIsTarget('an allied creature within 30 feet reaches 0 hp'));
  assert.ok(!subjectIsTarget('an ally makes an attack'));
});

test('families: new AV families and "allied"', () => {
  assert.equal(triggerFamily('A creature ends its turn adjacent to you.'), 'creature-turn-end');
  assert.equal(triggerFamily('you is targeted by a spell'), 'spell-target');
  assert.equal(triggerFamily('An allied creature within 30 feet reaches 0 HP'), 'zero-hp');
  assert.equal(triggerFamily('An enemy uses an action with the auditory trait.'), 'action');
});

test('Warding Script (named monster, melee Strike against it)', () => {
  const owner = actor('Chafkhem', 'opposition');
  const raw = 'A creature Chafkhem can see makes a melee Strike against Chafkhem';
  assert.ok(matches('warding-script', raw, owner, {kind: 'attack', actor: party, target: owner, item: melee, outcome: 'success'}));
  assert.ok(!matches('warding-script', raw, owner, {kind: 'attack', actor: party, target: friend, item: melee, outcome: 'success'}), 'attack on somebody else');
  assert.ok(!matches('warding-script', raw, owner, {kind: 'attack', actor: party, target: owner, item: ranged, outcome: 'success'}), 'ranged attack');
});

test('Defensive Needle (critical failure against the owner only)', () => {
  const owner = actor('Dreshkan', 'opposition');
  const raw = 'A creature critically fails a melee Strike against the dreshkan';
  assert.ok(matches('defensive-needle', raw, owner, {kind: 'attack', actor: party, target: owner, item: melee, outcome: 'criticalFailure'}));
  assert.ok(!matches('defensive-needle', raw, owner, {kind: 'attack', actor: party, target: friend, item: melee, outcome: 'criticalFailure'}), 'must be against the dreshkan');
  assert.ok(!matches('defensive-needle', raw, owner, {kind: 'attack', actor: party, target: owner, item: melee, outcome: 'failure'}));
});

test('Stygian Guardian and Warding Shove (attack on somebody else)', () => {
  const owner = actor('Sarglagon', 'opposition'), ally = actor('Ghoul', 'opposition');
  const raw = 'A creature or object within the sarglagon\'s reach is targeted by an attack';
  assert.ok(matches('stygian-guardian', raw, owner, {kind: 'attack', actor: party, target: ally, item: melee, outcome: 'success'}));
  assert.ok(!matches('stygian-guardian', raw, owner, {kind: 'attack', actor: party, target: owner, item: melee, outcome: 'success'}), 'not about the owner itself');
  const shove = actor('Dulac', 'opposition');
  const raw2 = 'An ally within Dulac\'s reach is targeted with a ranged or melee attack by an attacker she can see';
  assert.ok(matches('warding-shove', raw2, shove, {kind: 'attack', actor: party, target: ally, item: ranged, outcome: 'success'}));
  assert.ok(!matches('warding-shove', raw2, shove, {kind: 'attack', actor: party, target: party, item: ranged, outcome: 'success'}), 'target must be an ally');
});

test('Biting Snakes (creature ends its turn adjacent)', () => {
  const owner = actor('Medusa', 'opposition');
  const raw = 'A creature ends its turn adjacent to the medusa.';
  assert.ok(matches('biting-snakes', raw, owner, {kind: 'turn-end', actor: party}));
  assert.ok(!matches('biting-snakes', raw, owner, {kind: 'turn-end', actor: owner}), 'the owner ending its own turn');
  assert.ok(!matches('biting-snakes', raw, owner, {kind: 'turn-start', actor: party}));
});

test('Spell Reflection (owner targeted by a spell)', () => {
  const owner = actor('Glass Golem', 'opposition');
  const raw = 'The glass golem is targeted by a spell';
  assert.ok(matches('spell-reflection', raw, owner, {kind: 'spell', actor: party, targets: [owner], traits: ['spell']}));
  assert.ok(!matches('spell-reflection', raw, owner, {kind: 'spell', actor: party, targets: [friend], traits: ['spell']}));
  assert.ok(!matches('spell-reflection', raw, owner, {kind: 'spell', actor: foe, targets: [owner], traits: ['spell']}), 'an ally of the golem casting');
  assert.ok(matches('spell-reflection', raw, owner, {kind: 'attack', actor: party, target: owner, item: {type: 'spell'}, traits: ['spell'], outcome: 'success'}));
});

test('Stay in the Fight ("allied creature" reaches 0 HP)', () => {
  const owner = actor('Ghoul Boss', 'opposition'), ally = actor('Ghoul', 'opposition');
  const raw = 'An allied creature within 30 feet reaches 0 HP';
  assert.ok(matches('stay-in-the-fight', raw, owner, {kind: 'damage', zeroHP: true, actor: party, target: ally}));
  assert.ok(!matches('stay-in-the-fight', raw, owner, {kind: 'damage', zeroHP: true, actor: party, target: party}));
  assert.ok(!matches('stay-in-the-fight', raw, owner, {kind: 'damage', zeroHP: true, actor: party, target: owner}), 'the owner itself');
});

test('Command Confusion (save failed inside the aura)', () => {
  const owner = actor('Jafaki', 'opposition');
  const raw = 'A creature fails its save against Jafaki\'s mindfog aura';
  const event = {kind: 'save', actor: party, outcome: 'failure'};
  assert.ok(matches('command-confusion', raw, owner, event, () => 10));
  assert.ok(!matches('command-confusion', raw, owner, event, () => 500), 'far outside the aura');
  assert.ok(!matches('command-confusion', raw, owner, {...event, outcome: 'success'}, () => 10));
});

test('Opportune Step (ends its move adjacent) and Shootist\'s Luck / Occult Ward saves', () => {
  const dulac = actor('Dulac', 'opposition');
  assert.ok(matches('opportune-step', 'A creature ends its move adjacent to Dulac', dulac, {kind: 'move', actor: party, voluntary: true}));
  const shootist = actor('Shootist', 'opposition');
  assert.ok(matches('shootists-luck', 'The shootist fails a save', shootist, {kind: 'save', actor: shootist, outcome: 'failure'}));
  assert.ok(!matches('shootists-luck', 'The shootist fails a save', shootist, {kind: 'save', actor: party, outcome: 'failure'}));
  const padli = actor('Padli', 'opposition');
  const raw = 'Padli attempts a saving throw against a spell cast by a creature he can see';
  assert.ok(matches('occult-ward', raw, padli, {kind: 'save', actor: padli, item: {type: 'spell'}, outcome: 'success'}));
  assert.ok(!matches('occult-ward', raw, padli, {kind: 'save', actor: padli, item: {type: 'action'}, outcome: 'success'}));
});

test('Stone Defense (damage type or an earth spell)', () => {
  const owner = actor('Cavern Seer', 'opposition');
  const raw = 'An enemy is about to damage the cavern seer with bludgeoning damage or with a spell that has the earth trait';
  const base = {kind: 'damage', actor: party, target: owner, outcome: 'success'};
  assert.ok(matches('stone-defense', raw, owner, {...base, damageTypes: ['bludgeoning']}));
  assert.ok(matches('stone-defense', raw, owner, {...base, damageTypes: ['acid'], item: {type: 'spell'}, traits: ['spell', 'earth']}));
  assert.ok(!matches('stone-defense', raw, owner, {...base, damageTypes: ['acid'], item: {type: 'spell'}, traits: ['spell', 'fire']}));
  assert.ok(!matches('stone-defense', raw, owner, {...base, damageTypes: ['piercing']}));
});

test('legacy homebrew trigger texts keep working', () => {
  const owner = actor('Hero', 'party');
  const t = text => ({id: 'custom', trigger: text});
  assert.ok(triggerMatches(t('An ally makes an attack.'), {kind: 'attack', actor: friend, target: foe, item: melee, outcome: 'success'}, owner));
  assert.ok(!triggerMatches(t('An ally makes an attack.'), {kind: 'attack', actor: foe, target: friend, item: melee, outcome: 'success'}, owner));
  assert.ok(triggerMatches(t('A creature attacks an ally.'), {kind: 'attack', actor: foe, target: friend, item: melee, outcome: 'success'}, owner));
  assert.ok(triggerMatches(t('An enemy uses an action with the auditory trait.'), {kind: 'action', actor: foe, traits: ['auditory']}, owner));
  assert.ok(!triggerMatches(t('An enemy uses an action with the auditory trait.'), {kind: 'action', actor: foe, traits: ['visual']}, owner));
  assert.ok(triggerMatches(t('You critically hit a creature.'), {kind: 'attack', actor: owner, target: foe, item: melee, outcome: 'criticalSuccess'}, owner));
  assert.ok(triggerMatches(t('An enemy hits you with an attack.'), {kind: 'attack', actor: foe, target: owner, item: melee, outcome: 'success'}, owner));
  assert.ok(!triggerMatches(t('An enemy hits you with an attack.'), {kind: 'attack', actor: foe, target: friend, item: melee, outcome: 'success'}, owner));
});

test('condition and own-spell triggers', () => {
  const owner = actor('Hero', 'party');
  const t = text => ({id: 'x', trigger: text});
  const grabbed = {kind: 'condition', actor: owner, condition: 'grabbed'};
  assert.equal(triggerFamily('You become Grabbed.'), 'condition');
  assert.equal(triggerFamily('A foe gives you the Grabbed or Restrained condition using a part of its body.'), 'condition');
  assert.ok(triggerMatches(t('You become Grabbed.'), grabbed, owner));
  assert.ok(triggerMatches(t('A foe gives you the Grabbed or Restrained condition.'), {...grabbed, condition: 'restrained'}, owner));
  assert.ok(!triggerMatches(t('You become Grabbed.'), {...grabbed, actor: friend}, owner), 'somebody else became grabbed');
  assert.ok(!triggerMatches(t('You become Grabbed.'), {...grabbed, condition: 'prone'}, owner));
  assert.ok(triggerMatches(t('An ally within 30 feet becomes frightened.'), {kind: 'condition', actor: friend, condition: 'frightened'}, owner, () => 10));
  assert.equal(triggerFamily('You cast a non-cantrip occult spell.'), 'own-spell');
  assert.ok(triggerMatches(t('You cast a non-cantrip occult spell.'), {kind: 'spell', actor: owner, traits: ['occult']}, owner));
  assert.ok(!triggerMatches(t('You cast a non-cantrip occult spell.'), {kind: 'spell', actor: foe, traits: ['occult']}, owner));
});

test('"Your turn starts" is a turn-start trigger', () => {
  const owner = actor('Hero', 'party');
  assert.equal(triggerFamily('Your turn starts or your oracular curse would advance.'), 'turn-start');
  assert.ok(triggerMatches({id: 'scapegoat-parallel-self', trigger: 'Your turn starts or your oracular curse would advance.'}, {kind: 'turn-start', actor: owner}, owner));
});

test('zero-hp: "you bring a foe to 0" is the attacker, "you are reduced to 0" is the victim', () => {
  const orc = actor('Orc', 'party'), goblin = actor('Goblin', 'opposition'), pal = actor('Pal', 'party');
  const vigor = {id: 'victorious-vigor', trigger: 'You bring a foe to 0 Hit Points'};
  const reduced = {id: 'x', trigger: 'You would be reduced to 0 Hit Points by damage'};
  const ev = (a, t) => ({kind: 'zero-hp', actor: a, target: t, zeroHP: true, applied: true});
  assert.ok(triggerMatches(vigor, ev(orc, goblin), orc, () => 5));
  assert.ok(!triggerMatches(vigor, ev(goblin, orc), orc, () => 5), 'being reduced is not bringing a foe down');
  assert.ok(!triggerMatches(vigor, ev(pal, goblin), orc, () => 5), 'an ally dropping the foe is not you');
  assert.ok(triggerMatches(reduced, ev(goblin, orc), orc, () => 5));
  assert.ok(!triggerMatches(reduced, ev(orc, goblin), orc, () => 5), 'killing a foe is not being reduced');
});
