import {items,slug,traits,allied,enemies,frequencyAvailable} from './core.js';
let context=null;
export function beginDetectors(value){context=value;}
export function endDetectors(){context=null;}
export const hasEffect=(a,s)=>items(a).find(i=>i.type==='effect'&&slug(i)===s);
export const hasCondition=(a,s)=>items(a).find(i=>i.type==='condition'&&i.isActive!==false&&slug(i)===s);
export const hasEffectBySource=(a,s)=>items(a).find(i=>i.type==='effect'&&i.sourceId===s);
export const hasEffectStart=(a,s)=>items(a).find(i=>i.type==='effect'&&slug(i).startsWith(s));
// The same reaction is a feat on a character and an action on a monster. A passive feat of the same name only grants it.
export const actorAction=(a,s)=>{
  const found=items(a).filter(i=>['action','feat'].includes(i.type)&&slug(i)===s&&frequencyAvailable(i,game.time.worldTime));
  return found.find(i=>i.system?.actionType?.value==='reaction')??found[0];
};
export const actorFeat=actorAction;
export const actorSpell=(a,s)=>items(a).find(i=>i.type==='spell'&&slug(i)===s&&frequencyAvailable(i,game.time.worldTime));
export const actorFeats=(a,ss)=>items(a).filter(i=>i.type==='feat'&&ss.includes(slug(i)));
export const actorActionBySource=(a,s)=>items(a).find(i=>i.type==='action'&&i.sourceId===s);
export const actorSpellBySource=(a,s)=>items(a).find(i=>i.type==='spell'&&i.sourceId===s);
export const actorFeatBySource=(a,s)=>items(a).find(i=>i.type==='feat'&&i.sourceId===s);
export const messageType=(m,t)=>m?.flags?.pf2e?.context?.type===t;
export const failureMessageOutcome=m=>m?.flags?.pf2e?.context?.outcome==='failure';
export const criticalFailureMessageOutcome=m=>m?.flags?.pf2e?.context?.outcome==='criticalFailure';
export const successMessageOutcome=m=>m?.flags?.pf2e?.context?.outcome==='success';
export const criticalSuccessMessageOutcome=m=>m?.flags?.pf2e?.context?.outcome==='criticalSuccess';
export const anyFailureMessageOutcome=m=>failureMessageOutcome(m)||criticalFailureMessageOutcome(m);
export const anySuccessMessageOutcome=m=>successMessageOutcome(m)||criticalSuccessMessageOutcome(m);
export const hasOption=(m,s)=>(m?.flags?.pf2e?.context?.options??[]).includes(s);
export const isActorCharacter=a=>a?.alliance==='party';
export const isTargetCharacter=m=>isActorCharacter(m?.target?.actor);
export const isNPC=a=>a?.type==='npc';
// Damage types of a damage message: the rolled instances first, then the item's data (spells keep theirs in system.damage[id].type).
export function damageTypesOf(message){
  const out=new Set(),add=t=>{if(typeof t==='string'&&t)out.add(t);};
  for(const roll of message?.rolls??[])for(const i of roll?.instances??[])add(i?.type);
  for(const o of message?.flags?.pf2e?.context?.options??[]){const m=/^item:damage:type:([a-z-]+)$/.exec(o);if(m)add(m[1]);}
  const system=message?.item?.system??{};
  if(system.damageRolls)for(const d of Object.values(system.damageRolls))add(d?.damageType);
  else if(system.damage&&typeof system.damage==='object'){add(system.damage.damageType);for(const d of Object.values(system.damage))if(d&&typeof d==='object')add(d.damageType??d.type);}
  return [...out];
}
// PF2e degree of success (0 critical failure .. 3 critical success) from a DC, a roll total and the natural d20.
export function calculateDegreeOfSuccess(dc,total,natural){
  let degree=total-dc>=10?3:dc-total>=10?0:total>=dc?2:1;
  if(natural===20)degree++;else if(natural===1)degree--;
  return Math.min(3,Math.max(0,degree));
}
export const _uuid=i=>i?.uuid;
export function getEnemyDistance(a,b){
  if(!a||!b)return Infinity;
  if(a._mrxPosition||b._mrxPosition){
    const squares=t=>{const p=t._mrxPosition??t.document??t;const size=canvas.grid.size,result=[];for(let x=0;x<Math.max(1,p.width??1);x++)for(let y=0;y<Math.max(1,p.height??1);y++)result.push({x:p.x+(x+0.5)*size,y:p.y+(y+0.5)*size});return result;};
    const elevation=t=>(t._mrxPosition??t.document??t).elevation??0;
    return Math.max(Math.abs(elevation(a)-elevation(b)),Math.min(...squares(a).flatMap(start=>squares(b).map(end=>canvas.grid.measurePath([start,end]).distance))));
  }
  const first=a.object??a, second=b.object??b;
  if(first===second||a.uuid&&a.uuid===b.uuid)return 0;
  if(typeof first.distanceTo==='function')return first.distanceTo(second);
  return Infinity;
}
export const adjacentEnemy=(a,b)=>getEnemyDistance(a,b)<=5;
export const actorHeldWeapon=a=>(a?.system?.actions??[]).filter(s=>s.ready===true||s.item?.isEquipped===true||(s.item?.system?.equipped?.handsHeld??0)>0);
export const hasReachWeapon=a=>actorHeldWeapon(a).some(s=>[...(s.weaponTraits??[]),...(s.traits??[])].some(t=>(t.name??t).startsWith('reach')));
export const nonReach=a=>!a.some(t=>(t.name??t).startsWith('reach'));
export function canReachEnemy(target,source,actor,weapon){
  const held=items(actor).filter(i=>['weapon','melee'].includes(i.type)&&((i.handsHeld??i.system?.equipped?.handsHeld??0)>0)).map(item=>({item,label:item.name,traits:traits(item),reach:item.reach}));
  const attacks=[...actorHeldWeapon(actor),...held].filter(a=>!weapon||a.label?.toLowerCase()===weapon.toLowerCase()||a.item?.slug===weapon);
  const base=actor?.attributes?.reach?.base??actor?.system?.attributes?.reach?.base??5;
  let reach=base;
  for(const a of attacks){const measured=a.item?.reach??a.reach;if(Number.isFinite(measured))reach=Math.max(reach,measured);}
  for(const a of attacks)for(const t of [...(a.weaponTraits??[]),...(a.traits??[])]){
    const match=/^reach(?:-(\d+))?$/.exec(t.name??t);if(match)reach=Math.max(reach,match[1]?Number(match[1]):base+5);
  }
  return getEnemyDistance(target,source)<=reach;
}
/** The creature acts in the reach of the other one, or leaves a square in it during its move. */
export const passesReach=(m,c,weapon)=>(m.movementPath??[m.token]).some(position=>canReachEnemy(position,c.token,c.actor,weapon));
export const heldItems=(a,s,t)=>items(a).filter(i=>(i.handsHeld??i.system?.equipped?.handsHeld??0)>0&&(slug(i)===s||i.category===s)&&(!t||traits(i).includes(t)));
export function hasReaction(combatant,actionName){return Boolean(combatant&&context?.available(combatant,actionName??context?.ruleId));}
export const characterWithReaction=name=>(game.combat?.turns??[]).filter(c=>isActorCharacter(c.actor)&&hasReaction(c,name));
// Opposition only: neutral creatures and hazards (alliance null) are not the party's enemies, matching the generic matcher's enemies().
export const isOpposition=a=>a?.alliance==='opposition';
const withReaction=(relation,a,name)=>(game.combat?.turns??[]).filter(c=>c.actor&&c.actor.uuid!==a?.uuid&&relation(c.actor,a)&&hasReaction(c,name));
export const alliesWithReaction=(a,name)=>withReaction(allied,a,name);
export const foesWithReaction=(a,name)=>withReaction(enemies,a,name);
export const npcWithReaction=name=>(game.combat?.turns??[]).filter(c=>isOpposition(c.actor)&&hasReaction(c,name));
export function postInChatTemplate(uuid,combatant,actionName,skipDeath=false,needTarget=false,free=false){
  if(!context||!uuid||!combatant)return;
  const item=items(combatant.actor).find(i=>i.uuid===uuid);
  if(!item)return;
  context.collect({combatant,item,actionName,skipDeath,needTarget,free});
}
export const postTargetInChatTemplate=(uuid,c)=>postInChatTemplate(uuid,c,undefined,false,true);
export const spellWithTrait=(i,t)=>traits(i).includes(t)||i?.castingTraits?.includes(t);
export const messageWithTrait=(m,t)=>traits(m?.item).includes(t)||m?.item?.castingTraits?.includes(t)||hasOption(m,t)||hasOption(m,`item:trait:${t}`)||(m?.flags?.pf2e?.context?.traits??[]).some(v=>(v.name??v)===t);
export const messageWithAnyTrait=(m,ts)=>!['saving-throw','damage-roll','damage-taken'].includes(m?.flags?.pf2e?.context?.type)&&ts.some(t=>messageWithTrait(m,t));
export const hasLoadedFirearmOrCrossbow=a=>actorHeldWeapon(a).filter(v=>(v.item?.baseType?.includes('crossbow')||v.item?.group==='firearm')&&v.item?.ammo);
export const hasExploitVulnerabilityEffect=(a,thaum)=>Boolean(hasEffect(a,'effect-exploit-vulnerability')||items(a).some(i=>/^(mortal-weakness-target|personal-antithesis-target)/.test(slug(i))&&i.flags?.['pf2e-thaum-vuln']?.EffectOrigin===thaum?.uuid));
