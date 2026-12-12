import {officialCatalog} from './official-catalog.js';
import {referenceCatalog} from './reference-catalog.js';
import {aonCatalog} from './aon-catalog.js';
import {ID,slug,traits,items,enemies,allied} from './core.js';
import {SHARE_LIFE,shareLifeLink} from './share-life.js';
export {referenceCatalog,officialCatalog,aonCatalog};
// Catalogs are static; resolve them once instead of scanning thousands of rows
// for every owned item on every combat event. Preserve first-match precedence.
const catalogById=new Map();
for(const entry of [...officialCatalog,...aonCatalog])if(!catalogById.has(entry.id))catalogById.set(entry.id,entry);
const reactionIds=new Set([...catalogById.keys(),...referenceCatalog.map(p=>p.id)]);
export const strip=s=>String(s??'').replace(/@UUID\[[^\]]+\](?:\{([^}]+)\})?/g,(_m,label)=>label??_m.split('.').at(-1).replace(/]$/,'')).replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&rsquo;|&#39;/g,"'").replace(/\s+/g,' ').trim();
export function profile(item){
  const official=catalogById.get(slug(item));
  const description=item.system?.description?.value??'';
  const match=/<(?:strong|b)>Trigger\s*:?<\/(?:strong|b)>\s*:?(.*?)(?:<\/p>|<br\s*\/?>)/is.exec(description);
  const trigger=strip(match?.[1]??item.system?.trigger?.value??item.system?.trigger??official?.trigger??'');
  return {...official,id:slug(item),name:item.name,traits:traits(item),trigger,mythicCost:official?.mythicCost??(/(?:^|[.!?]\s+)(?:Before you [^.]+?,\s*)?(?:Spend|You spend|spend) (?:a|1|one) Mythic Point\b/i.test(strip(description))?1:0),item};
}
export function isReaction(item){
  return item?.system?.actionType?.value==='reaction'||item?.system?.time?.value==='reaction'||item?.actionCost?.type==='reaction'||reactionIds.has(slug(item));
}
export function actorReactions(actor){return items(actor).filter(isReaction).map(profile);}
export function triggerFamily(trigger,id=''){
  const t=trigger.toLowerCase();
  if(id==='correct-the-story')return 'enemy-critical';
  if(/\bdies\b/.test(t))return 'death';
  if(/turn begins|starts? (?:its|their|your) turn|start of .*turn/.test(t))return 'turn-start';
  if(/your turn ends|end of your turn/.test(t))return 'turn-end';
  if(/roll initiative|initiative is rolled/.test(t))return 'initiative';
  if(/begins? to use a reaction|uses? a reaction/.test(t))return 'reaction';
  if(/manipulate action|concentrate action/.test(t))return 'action';
  if(/gains? the .*condition|condition .*increases?/.test(t))return 'condition';
  if(/0 (?:hit points|hp)|reduced to 0|would (?:die|be killed)/.test(t))return 'zero-hp';
  if(/you (?:fail|critically fail).*skill check/.test(t))return 'own-skill-failure';
  if(/skill check|attempts? a check/.test(t))return 'skill';
  if(/saving throw|\bsave\b/.test(t))return 'save';
  if(/casts? a spell|casting a spell|spell is cast/.test(t))return 'spell';
  if(/damage|takes? .*damage/.test(t))return 'damage';
  if(/moves?|leaves? a square|move action/.test(t))return 'move';
  if(/attack|strike|hit|targets you/.test(t))return 'attack';
  return 'review';
}
export function triggerMatches(p,event,owner,distance=()=>Infinity){
  const t=p.trigger.toLowerCase().replace(/’/g,"'"), family=triggerFamily(p.trigger,p.id);
  if(triggerRejection(p,event,owner))return false;
  if(p.id===SHARE_LIFE)return true;
  if(['interposing-earth','wooden-double','eviscerating-thorns'].includes(p.id))return true;
  const self=event.actor?.uuid===owner.uuid, targeted=event.target?.uuid===owner.uuid;
  const enemy=enemies(owner,event.actor), ally=allied(owner,event.actor)&&!self;
  if(family==='review')return false;
  if(family==='death'){
    const dead=event.kind==='death'?event.actor:event.target;
    const size=dead?.system?.traits?.size?.value;
    return (event.kind==='death'||event.zeroHP&&dead?.type==='npc'&&!dead?.hasCondition?.('dying'))&&enemies(owner,dead)&&(!/small or medium/.test(t)||['sm','med'].includes(size));
  }
  if(family==='enemy-critical')return enemy&&['attack','save'].includes(event.kind)&&event.outcome==='criticalSuccess';
  if(family==='turn-start')return event.kind==='turn-start'&&(/your turn/.test(t)?self:!self);
  if(family==='turn-end')return event.kind==='turn-end'&&self;
  if(family==='initiative')return event.kind==='initiative'&&(/ally|another creature/.test(t)?ally:self);
  if(family==='reaction')return event.kind==='reaction'&&enemy;
  if(family==='action')return event.kind==='action'&&enemy&&(!/manipulate/.test(t)||event.traits?.includes('manipulate'))&&(!/concentrate/.test(t)||event.traits?.includes('concentrate'));
  if(family==='condition'){
    if(event.kind!=='condition')return false;
    if(/an ally/.test(t)&&(!allied(owner,event.actor)||self))return false;
    const mentioned=['dying','doomed','grabbed','restrained','frightened'].filter(c=>t.includes(c));
    return mentioned.length>0&&mentioned.includes(event.condition)&&(!/within (\d+) feet/.test(t)||distance(event.actor)<=Number(/within (\d+) feet/.exec(t)[1]));
  }
  if(family==='zero-hp')return (event.kind==='zero-hp'||event.zeroHP)&&(/\byou\b/.test(t)?targeted||self:/ally|companion/.test(t)?allied(owner,event.target??event.actor)&&!targeted:enemy);
  if(family==='own-skill-failure')return event.kind==='skill'&&self&&['failure','criticalFailure'].includes(event.outcome);
  if(family==='skill')return event.kind==='skill'&&(/ally|another creature/.test(t)?ally:/enemy/.test(t)?enemy:self);
  if(family==='save'){
    if(event.kind!=='save')return false;
    if(/your (?:animal )?companion|your pet/.test(t))return Boolean(event.actor?.flags?.[ID]?.config?.companionOf===owner.uuid)&&['failure','criticalFailure'].includes(event.outcome);
    if(/\byou\b|your .*save/.test(t)&&!self)return false;
    if(/critical(?:ly)? (?:fail(?:s|ure)?)/.test(t)&&event.outcome!=='criticalFailure')return false;
    if(/critical(?:ly)? (?:succeed(?:s)?|success)/.test(t)&&event.outcome!=='criticalSuccess')return false;
    if(/\bfail(?:s|ure)?\b/.test(t)&&!['failure','criticalFailure'].includes(event.outcome))return false;
    if(/spell/.test(t)&&event.item?.type!=='spell'&&!event.traits?.includes('spell'))return false;
    return self||/creature|ally|enemy/.test(t)&&Boolean(event.actor);
  }
  if(family==='spell')return event.kind==='spell'&&(/ally/.test(t)?ally:enemy);
  if(family==='move')return event.kind==='move'&&enemy&&event.voluntary!==false&&!event.nonTriggering;
  if(family==='damage'){
    if(event.kind!=='damage')return false;
    if(!/ally|companion|knight/.test(t)&&!targeted)return false;
    if(/ally|companion|knight/.test(t)&&(!event.target||!allied(owner,event.target)||targeted))return false;
    if(/critical/.test(t)&&event.outcome!=='criticalSuccess')return false;
    return Boolean(event.target);
  }
  if(family==='attack'){
    if(event.kind!=='attack')return false;
    if(/against you\b|targets you\b|targeted|hits you|hit you|strikes you/.test(t)&&!targeted)return false;
    if(/ally/.test(t)&&(!event.target||!allied(owner,event.target)||targeted))return false;
    if(/an? enemy|an? foe/.test(t)&&!enemy)return false;
    if(/critical(?:ly)? (?:hit|succeed)|critical strike/.test(t)&&event.outcome!=='criticalSuccess')return false;
    if(/critical(?:ly)? (?:miss|fail)/.test(t)&&event.outcome!=='criticalFailure')return false;
    if(/\bmiss(?:es)?\b|\bfails?\b/.test(t)&&!['failure','criticalFailure'].includes(event.outcome))return false;
    if(/\bhits?\b|successfully|\bsucceeds?\b/.test(t)&&!['success','criticalSuccess'].includes(event.outcome))return false;
    return /\byou (?:make|attempt|miss|hit|fail|critically)/.test(t)?self:targeted||enemy||ally;
  }
  return false;
}
export function validateHomebrew(rules){
  if(!Array.isArray(rules)||rules.length>500)throw Error('Homebrew must be an array of at most 500 rules.');
  return rules.map(r=>{
    if(!r||typeof r.id!=='string'||!/^custom-[a-z0-9-]{1,80}$/.test(r.id)||typeof r.itemSlug!=='string')throw Error('Each homebrew rule needs a custom- ID and itemSlug.');
    if(typeof r.trigger!=='string'||r.trigger.length>2000)throw Error('Each homebrew rule needs trigger text.');
    if(r.range!==undefined&&(!Number.isFinite(r.range)||r.range<0||r.range>10000))throw Error('Invalid homebrew range.');
    for(const field of ['requirements','ownerRequirements'])if(r[field]&&!Array.isArray(r[field]))throw Error(`Invalid ${field}.`);
    return {...r};
  });
}
export async function scanPacks(packs,onProgress=()=>{}){
  const found=[],errors=[];let checked=0;
  for(const pack of packs){
    if(pack.documentName!=='Item')continue;
    try{
      const index=await pack.getIndex({fields:['system.slug','system.actionType','system.time','system.traits']});
      for(const row of index)if(row.system?.actionType?.value==='reaction'||row.system?.time?.value==='reaction')found.push({uuid:`Compendium.${pack.collection}.Item.${row._id}`,name:row.name,slug:row.system?.slug??slug(row),traits:row.system?.traits?.value??[],source:pack.title});
    }catch(error){errors.push({pack:pack.collection,message:error.message});}
    onProgress(++checked,found.length);
  }
  return {found,errors,checked};
}

// Shared qualifiers apply to generic and reference candidates. Missing evidence never
// establishes a damage type, effect trait, attack mode, or mounted relationship.
export function triggerRejection(p,event,owner){
  if((p.item ? slug(p.item) : p.id)===SHARE_LIFE){
    if(event.kind!=='damage'||!event.applied)return 'Waiting for damage application';
    if(!event.target?.uuid||!shareLifeLink(owner,event.target.uuid))return 'Damage recipient is outside the active Share Life link';
    return null;
  }
  const t=p.trigger.toLowerCase().replace(/[’]/g,"'"), ts=event.traits??[];
  const targeted=event.target?.uuid===owner.uuid,self=event.actor?.uuid===owner.uuid;
  if(event.kind==='damage'&&/\b(?:damages?|deals?[^.]*damage to) you\b/.test(t)&&!targeted)return 'Requires damage to the reacting creature';
  if(event.kind==='damage'&&/\b(?:takes?|dealt|suffers?)\b[^.]*damage/.test(t)&&/\b(?:it|the [a-z -]+)\b/.test(t)&&! /ally|companion|enemy/.test(t)&&!targeted)return 'Requires damage to the reacting creature';
  const options=event.message?.flags?.pf2e?.context?.options??[];
  const strike=event.kind==='attack'&&(['melee','weapon'].includes(event.item?.type)||options.includes('action:strike'));
  if(p.id==='interposing-earth'){
    if(strike&&targeted)return null;
    if(event.kind==='save'&&self&&event.saveType==='reflex'&&event.damagingArea)return null;
    return 'Requires a Strike targeting you or your Reflex save against a damaging area';
  }
  if(p.id==='wooden-double'){
    if(!targeted||!['attack','damage'].includes(event.kind)||event.outcome!=='criticalSuccess')return 'Requires a critical hit against the reacting creature';
    return null;
  }
  if(p.id==='eviscerating-thorns'){
    if(!targeted||!['success','criticalSuccess'].includes(event.outcome))return 'Requires a successful attack against this thrailorn';
    if(event.kind==='skill'&&options.includes('action:grapple'))return null;
    const unarmed=traits(event.item).includes('unarmed')||options.includes('item:trait:unarmed');
    const reach=traits(event.item).some(t=>/^reach(?:-|$)/.test(t))||Number(event.item?.system?.range?.reach)>0;
    if(strike&&(unarmed||event.item?.isMelee===true&&!reach))return null;
    return 'Requires a Grapple, unarmed Strike, or non-reach melee Strike';
  }
  if(event.kind==='save'){
    const saves=['fortitude','reflex','will'].filter(x=>new RegExp('\\b'+x+' (?:save|saving throw)').test(t));
    if(saves.length&&!saves.includes(event.saveType))return 'Requires the named saving throw';
  }
  if(/\byou(?: are| were|'re| would be)? (?:the target|targeted|hit|critically hit)|\b(?:hits?|strikes?) you\b/.test(t)&&event.kind==='attack'&&!targeted)return 'Requires the reacting creature to be the target';
  if(/\byou (?:make|attempt|miss|hit|fail|succeed|critically (?:hit|miss|fail|succeed))\b/.test(t)&&!/(?:or|and) (?:an? |your )?(?:ally|creature)/.test(t)&&['attack','save','skill'].includes(event.kind)&&!self)return 'Requires the reacting creature to make the roll';
  // Creature abilities often refer to their owner by species name or pronoun.
  if(/\b(?:hits?|strikes?) (?:it|the [a-z -]+) with\b/.test(t)&&event.kind==='attack'&&!targeted)return 'Requires the reacting creature to be the target';
  // Reference detectors must honor the same subject and event constraints as generic rules.
  if(/\byou (?:take|would take|are dealt|would be dealt|suffer|would suffer)\b[^.]*damage/.test(t)&&
      (event.kind!=='damage'||event.target?.uuid!==owner.uuid))return 'Requires damage to the reacting creature';
  if(/\byou (?:gain|gained)\b[^.]*condition/.test(t)){
    if(event.kind!=='condition'||event.actor?.uuid!==owner.uuid)return 'Requires the reacting creature to gain the condition';
    if(!t.includes(event.condition))return 'Requires the named condition';
  }
  const missedDefender=p.id==='battering-frill'||/\bmiss(?:es)? you\b|\bfails? (?:an? |the )?(?:attack|strike)[^.]* against you\b/.test(t);
  if(missedDefender){
    if(event.kind!=='attack'||!['failure','criticalFailure'].includes(event.outcome)||!enemies(owner,event.actor))return 'Requires an enemy attack that missed';
    if(event.target?.uuid!==owner.uuid)return 'Requires the reacting creature to be the target';
    if(p.id==='battering-frill'&&!['melee','weapon'].includes(event.item?.type)&&!options.includes('action:strike'))return 'Requires a Strike';
  }
  const damage=event.damageTypes??[];
  const types=['acid','bleed','bludgeoning','cold','electricity','fire','force','mental','piercing','poison','slashing','sonic','spirit','vitality','void'];
  const required=types.filter(x=>new RegExp('\\b'+x+' damage').test(t));
  if(/physical damage/.test(t)&&!damage.some(x=>['physical','bludgeoning','piercing','slashing'].includes(x)))return 'Requires physical damage';
  if(required.length&&!required.some(x=>damage.includes(x)))return 'Required damage type missing: '+required.join(' or ');
  const effectTraits=['emotion','fear','mental','auditory','visual','death','incapacitation','unholy','holy','magical','divine','arcane','occult','primal','poison','disease'];
  const qualifiers=effectTraits.filter(x=>new RegExp('\\b'+x+'(?: trait| effect| spell)|effect with (?:the )?'+x+'(?: or| trait)').test(t));
  if(qualifiers.length&&!(/\bor\b/.test(t)?qualifiers.some(x=>ts.includes(x)):qualifiers.every(x=>ts.includes(x))))return 'Required effect trait missing: '+qualifiers.join(' or ');
  if(/critical(?:ly)? fail(?:ure|s)?/.test(t)&&!/(?:or|and) (?:critically )?fail/.test(t)&&event.outcome!=='criticalFailure')return 'Requires a critical failure';
  if(/ranged (?:weapon )?(?:strike|attack)/.test(t)&&!/manipulate|move action/.test(t)&&!(event.item?.isRanged===true||options.includes('item:ranged')||event.message?.flags?.pf2e?.context?.domains?.includes('ranged-attack-roll')))return 'Requires a ranged attack';
  if(/melee (?:weapon )?(?:strike|attack)/.test(t)&&event.item?.isMelee!==true&&!options.includes('item:melee'))return 'Requires a melee attack';
  if(/your mount/.test(t)){
    const mount=owner.flags?.[ID]?.config?.mount;
    if(!mount||event.target?.uuid!==mount)return 'Target is not the configured ridden mount';
  }
  if(/against you\b|targets you\b/.test(t)&&event.kind==='attack'&&event.target?.uuid!==owner.uuid)return 'Attack does not target this actor';
  return null;
}
