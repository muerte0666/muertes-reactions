// Trigger text helpers shared by the catalog, the engine and the tests. Pure functions, no Foundry globals.

// "ally", "allies", "allied"
export const ALLY = /\ball(?:y|ies|ied)\b/;

const GENERIC = new Set(['giant', 'greater', 'lesser', 'elder', 'young', 'ancient', 'great', 'dire', 'royal', 'chief', 'captain']);
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Monster reactions name the creature in their trigger ("A creature Chafkhem can see makes a melee Strike against
 * Chafkhem", "targets the swarm"), while the matching rules are written for "you". Rewrite references to the
 * owner as "you"/"your" so a monster's trigger is matched like a character's.
 */
export function normalizeTrigger(text, actorName) {
  let out = String(text ?? '');
  const name = String(actorName ?? '').replace(/\s*\([^)]*\)/g, '').replace(/\s*#?\d+$/, '').replace(/\s+/g, ' ').trim();
  if (!out || name.length < 3) return out;
  const words = name.split(' ');
  const last = words.at(-1);
  const steps = [];
  const full = escapeRe(name);
  steps.push([new RegExp(`\\b(?:the )?${full}['’]s\\b`, 'gi'), 'your'], [new RegExp(`\\b(?:the )?${full}\\b`, 'gi'), 'you']);
  if (words.length > 1 && last.length >= 4) {
    steps.push([new RegExp(`\\bthe ${escapeRe(last)}['’]s\\b`, 'gi'), 'your'], [new RegExp(`\\bthe ${escapeRe(last)}\\b`, 'gi'), 'you']);
  }
  if (/[a-z]dragon$/i.test(last)) steps.push([/\bthe dragon['’]s\b/gi, 'your'], [/\bthe dragon\b/gi, 'you']);
  // "The amalgamite is hit by a Strike", on a creature with a name of its own: the subject of the sentence is the owner.
  const subject = /^the ((?!(?:target|triggering|creature|ally|enemy|spell|attack|effect)\b)(?:[a-z-]+ ){0,2}?[a-z-]+) (?:is (?:critically )?(?:hit|targeted|reduced|the target)|reduces|critically hits)\b/i.exec(out)?.[1];
  if (subject) steps.push([new RegExp(`\\bthe ${escapeRe(subject)}['’]s\\b`, 'gi'), 'your'], [new RegExp(`\\bthe ${escapeRe(subject)}\\b`, 'gi'), 'you']);
  // Proper names ("Chafkhem") appear capitalised and without "the"; require the capital so common words are safe.
  for (const word of words) {
    if (word.length < 4 || GENERIC.has(word.toLowerCase()) || !/^[A-Z]/.test(word)) continue;
    steps.push([new RegExp(`\\b${escapeRe(word)}['’]s\\b`, 'g'), 'your'], [new RegExp(`\\b${escapeRe(word)}\\b`, 'g'), 'you']);
  }
  for (const [re, to] of steps) out = out.replace(re, to);
  // "A creature adjacent to the turtle targets it", "makes a melee Strike against them": without an ally in the sentence that is the owner.
  if (/^an? (?:creature|enemy|foe|opponent|attacker)\b/i.test(out) && !ALLY.test(out)) out = out.replace(/\b(against|targets|hits|misses|attacks) (?:it|him|her|them)\b(?! \w+(?:'s)? (?:strike|attack))/gi, '$1 you');
  return out;
}

/** Radius in feet of the largest aura on an actor, or `fallback` when the actor has none. */
export function auraRadius(actor, fallback = 30) {
  const radii = [...(actor?.auras?.values?.() ?? [])].map(a => Number(a?.radius)).filter(Number.isFinite);
  return radii.length ? Math.max(...radii) : fallback;
}

// PF2e condition slugs a trigger can mention ("You become Grabbed", "gives you the Grabbed or Restrained condition").
export const CONDITIONS = ['blinded', 'clumsy', 'concealed', 'confused', 'controlled', 'dazzled', 'deafened', 'doomed', 'drained', 'dying', 'enfeebled', 'fascinated', 'fatigued', 'fleeing', 'frightened', 'grabbed', 'hidden', 'immobilized', 'off-guard', 'paralyzed', 'petrified', 'prone', 'restrained', 'sickened', 'slowed', 'stunned', 'stupefied', 'unconscious', 'undetected', 'wounded'];
export const conditionsIn = t => CONDITIONS.filter(c => new RegExp('\\b' + c.replace('-', '[- ]') + '\\b').test(t));
// The trigger is about a creature receiving a condition (not merely mentioning one).
export const isConditionTrigger = t => /gains? the .*condition|condition .*increases?/.test(t) || (/\b(?:become|becomes|would become|gives? you|gains?)\b/.test(t) && conditionsIn(t).length > 0);
// "You become / A foe gives you ...": the owner is the creature that receives the condition.
export const youReceive = t => /\byou (?:would )?(?:become|gain|receive|get)\b|\bgives? you\b|\byou (?:gain|are)\b|\byou['’]re\b/.test(t);

// "An ally [within 30 feet] makes an attack": the ally is the one acting, not the one targeted.
export const allyActs = t => /^(?:an?|any|another) (?:adjacent )?all(?:y|ied)(?: creature)?(?: within (?:\d+ (?:feet|ft)(?: of you)?|your (?:melee )?reach|its reach|range))? (?:critically )?(?:makes?|attempts?|uses?|attacks?|strikes?|casts?|rolls?|moves?|begins?|starts?|fails?|succeeds?|hits?|misses?)\b/.test(String(t).trim());

// "you or an ally", "you or one of her allies"
export const YOU_OR_ALLY = /\byou or (?:one of )?(?:(?:an?|your|their|his|her|its|another) )?(?:[a-z]+ )?all(?:y|ies)\b|\bally or you\b/;
/**
 * Whose roll a trigger is about: 'self', 'either' (you or an ally), 'ally', 'enemy' or 'creature'.
 * "You fail a save" may stand anywhere; the other subjects open the sentence.
 */
export function rollSubject(text) {
  const t = String(text).trim();
  if (YOU_OR_ALLY.test(t)) return 'either';
  if (/(?:^|[,;.] |\b(?:or|and|when|if|while) )you(?:['’]re| are| is)? (?:about to )?(?:would )?(?:critically )?(?:fail|attempt|roll|succeed|make|score)s?\b/.test(t)) return 'self';
  if (/^(?:(?:an?|any) (?:[a-z-]+ (?:and [a-z-]+ )?)?all(?:y|ied)|one of (?:your|their|his|her|its) allies)\b/.test(t)) return 'ally';
  if (/^(?:an?|any) (?:[a-z-]+ )?(?:enemy|foe|opponent)\b/.test(t)) return 'enemy';
  return /^(?:an?|any|another) (?:[a-z-]+ ){0,3}(?:creature|demon|pc)\b/.test(t) ? 'creature' : 'self';
}

// Which degrees of success a trigger accepts. Handles "fails or critically fails", "fails, but doesn't critically fail",
// "succeeds (but not critically) or fails" and a single required critical result.
export function outcomeAllowed(text, outcome) {
  const t = String(text).replace(/hit points?/g, 'hp');
  const negated = /(?:does ?n't|doesn't|but not|\bnot)\s+critically\s+(\w+)/.exec(t)?.[1] ?? '';
  if (/doe(?:sn['’]t|s not) get a critical success/.test(t)) return outcome !== 'criticalSuccess';
  const tn = t.replace(/\(?\s*(?:but )?(?:does ?n't|doesn't|not)\s+critically\s+\w+(?:\s+at)?\s*\)?/g, ' ');
  const critFail = /critical(?:ly)? (?:miss|fail)/.test(tn) && !/\bor critical(?:ly)? (?:miss|fail)|(?:fails?|misses?) (?:or|and) critical/.test(tn);
  const critSucc = /critical(?:ly)? (?:hit|succe)|critical strike/.test(tn) && !/\bor critical(?:ly)? (?:hit|succe)|(?:hits?|succeeds?) (?:or|and) critical/.test(tn);
  const wantsSucc = /\bhits?\b|successfully|\bsucceeds?\b|\bsuccess\b/.test(tn), wantsFail = /\bmiss(?:es|ed)?\b|\bfails?\b|\bfailure\b/.test(tn);
  if (critFail && outcome !== 'criticalFailure') return false;
  if (critSucc && outcome !== 'criticalSuccess') return false;
  if (/^(?:fail|miss)/.test(negated) && outcome === 'criticalFailure') return false;
  if (/^(?:succe|hit)/.test(negated) && outcome === 'criticalSuccess') return false;
  if (wantsFail && !wantsSucc && !['failure', 'criticalFailure'].includes(outcome)) return false;
  if (wantsSucc && !wantsFail && !['success', 'criticalSuccess'].includes(outcome)) return false;
  return true;
}
// True when the creature a trigger measures its range against is the target of the event, not the actor.
// "You bring a foe to 0 Hit Points" / "you reduce ... to 0": the owner is the one dealing the final blow.
// "You make/hit/fail ...": the owner is the one acting ("targeting you fails", "within 30 feet of you critically fails" are not).
export const youActs = t => /(?:^|[,;.]\s*|\b(?:and|or|if|when|while|but)\s+)you (?:make|attempt|miss|hit|fail|critically|succeed|successfully|roll|use|strike)/.test(t);
export const youCauseZero = t => /\byou (?:(?:bring|reduce|knock|kill)s?|slays?|destroy(?:s)?|drops?(?! to))\b/.test(t);
export const subjectIsTarget = t => !allyActs(t) && (ALLY.test(t) || /\bcompanion\b/.test(t) || /\b(?:creature|object|enemy)\b[^.]*?\b(?:is|are) (?:targeted|attacked)\b/.test(t));

// The subject of "targeted": the owner ("you are targeted", "targets you") or somebody else
// ("an ally ... is targeted", "a creature or object within your reach is targeted").
export function attackSubject(t) {
  const self = /\b(?:against|targets?|targeting|hits?|strikes?|miss(?:es|ed)?|attacks?|critical hit on) you\b|\byou (?:is|are|would be|will be) (?:about to be )?(?:critically )?(?:targeted|hit|attacked|the target|reduced)|\byou['’]re (?:critically )?(?:targeted|hit|attacked|the target|reduced)|targeted (?:by|with)[^.]* against you\b/.test(t);
  if (self) return 'self';
  if (/\b(?:ally|allies|allied|creature|object|companion|another|enemy)\b[^.]*?\b(?:is|are) (?:targeted|attacked)\b/.test(t)) return 'other';
  return /targeted/.test(t) ? 'self' : 'any';
}
