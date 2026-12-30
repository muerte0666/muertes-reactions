import {eatFireNativeUse} from './eat-fire.js';
import {resolveDisorientingOpening} from './disorienting-opening.js';
import {ID,chatPill,slug,traits,items,escape,allied,enemies,eligiblePools,frequencyAvailable,incapacitated,restriction} from './core.js';
import {referenceDetectors} from './reference-detectors.js';
import {subjectIsTarget} from './trigger-text.js';
import {handledElsewhere} from './integrations.js';
import {aimAt,occasionOf,sameOccasion} from './occasions.js';
import {beginDetectors,endDetectors,getEnemyDistance,canReachEnemy} from './detector-context.js';
import {actorReactions,profile,triggerMatches,triggerFamily,triggerText,referenceCatalog,strip,validateHomebrew,triggerRejection} from './catalog.js';
import {available,stateOf,turnKey,recipients,enabled,activeGM,serialize,consume,reactionOf,promptsMuted,cannotReact,ownCards} from './state-service.js';
import {SHARE_LIFE,shareLifeInRange,shareLifeLink} from './share-life.js';
const processed=new Set();
export const diagnostics=[];
export function trace(stage,event,details={}){
  if(!game.settings.get(ID,'debugLogging'))return;
  const position=t=>{const d=t?._mrxPosition??t?.document??t;return d?{uuid:t.uuid,x:d.x,y:d.y,elevation:d.elevation}:null;};
  const row={sourcePosition:position(event?.token),targetPosition:position(event?.targetToken),at:new Date().toISOString(),stage,event:event?.id,kind:event?.kind,actor:event?.actor?.uuid,target:event?.target?.uuid,outcome:event?.outcome,traits:event?.traits,damageTypes:event?.damageTypes,...details};
  diagnostics.push(row);if(diagnostics.length>2000)diagnostics.shift();
  console.debug("Muerte's Reactions",row);
}
// Remove prompts whose timeout has passed. The per-message timer is lost on reload, so this also runs from ready and turn changes.
export async function sweepPrompts(){
  if(!activeGM())return;
  const now=Date.now();
  for(const m of game.messages.contents.filter(m=>{const at=m.flags?.[ID]?.prompt?.expiresAt;return at>0&&at<=now;}))try{await m.delete();}catch(error){console.warn("Muerte's Reactions — prompt sweep",error);}
}
export function exportDiagnostics(){foundry.utils.saveDataToFile(JSON.stringify({version:game.modules?.get(ID)?.version,entries:diagnostics},null,2),'application/json','muertes-reactions-debug.json');}

// The reactions offered in each fight, by turn, creature and ability, with the occasion of each offer.
const offerScopes=new WeakMap();
const offerKey=(c,item)=>`${turnKey(c.parent??game.combat)}:${c.id}:${slug(item)}`;
const wasOffered=(c,item,occasion)=>(offerScopes.get(game.combat)?.get(offerKey(c,item))??[]).some(o=>sameOccasion(o,occasion));
function noteOffer(c,item,occasion){
  let scope=offerScopes.get(game.combat);if(!scope)offerScopes.set(game.combat,scope=new Map());
  const key=offerKey(c,item);scope.set(key,[...(scope.get(key)??[]),occasion]);
  while(scope.size>5000)scope.delete(scope.keys().next().value);
}
export function normalizeMessage(message){
  const f=message.flags?.pf2e??{},context=f.context??{},applied=f.appliedDamage;
  const resolve=uuid=>uuid&&globalThis.fromUuidSync?.(uuid);
  const originItem=resolve(f.origin?.uuid),originActor=originItem?.actor??resolve(f.origin?.actor);
  const activeTokens=originActor?.getActiveTokens?.()??[];
  const sourceToken=originActor?.token??(activeTokens.length===1?activeTokens[0]:undefined);
  const originMessage=f.origin?.messageId?game.messages?.get(f.origin.messageId):undefined;
  const effectItem=originItem??message.item;
  const targetToken=message.target?.token??resolve(context.target?.token)??resolve(f.target?.token);
  const targetActor=message.target?.actor??targetToken?.actor??resolve(context.target?.actor)??resolve(f.target?.actor);
  const actorToken=message.token??resolve(context.token)??message.actor?.getActiveTokens?.()[0]?.document;
  const effectTraits=[...new Set([...traits(effectItem),...(effectItem?.castingTraits??[]),...(effectItem?.system?.traits?.traditions??[]),...(context.traits??[]).map(t=>t.name??t),...(context.options??[]).filter(t=>t.startsWith('item:trait:')).map(t=>t.slice(11))])];
  const damageTypes=[...new Set([...(applied?.damage?.instances??[]).map(i=>i.type),...(originMessage?.rolls??message.rolls??[]).flatMap(r=>(r.instances??[]).map(i=>i.type)),...Object.values(effectItem?.system?.damageRolls??{}).map(i=>i.damageType),effectItem?.system?.damage?.damageType].filter(Boolean))];
  const kinds={'attack-roll':'attack','spell-attack-roll':'attack','saving-throw':'save','skill-check':'skill','perception-check':'perception','damage-roll':'damage','spell-cast':'spell'};
  const kind=applied?(applied.isReverted?'ignored':applied.isHealing?'healing':'damage'):kinds[context.type]??(!context.type&&message.item?.type==='spell'?'spell':'action');
  return {id:f.origin?.messageId?`ChatMessage.${f.origin.messageId}`:message.uuid??message.id,kind,actor:applied?originActor:message.actor,target:applied?message.actor:targetActor,item:applied?originItem:message.item,token:applied?(sourceToken?.document??sourceToken):actorToken,targetToken:applied?message.token:targetToken,outcome:context.outcome,saveType:context.statistic??context.saveType??(context.domains??[]).find(d=>['fortitude','reflex','will'].includes(d))??(context.options??[]).find(o=>/^check:statistic:(fortitude|reflex|will)$/.test(o))?.split(':').at(-1),damagingArea:Boolean(effectItem?.system?.area&&Object.keys(effectItem?.system?.damage??effectItem?.system?.damageRolls??{}).length),traits:effectTraits,damageTypes,message,applied:Boolean(applied),zeroHP:Boolean(applied&&!applied.isHealing&&message.actor?.system?.attributes?.hp?.value===0),amount:message.rolls?.[0]?.total??0,targets:kind==='spell'?[...(message.author?.targets??[])].map(t=>t.actor).filter(Boolean):undefined};
}
function enabledRule(id){return !(game.settings.get(ID,'disabledReactions')??[]).includes(id);}
export function withinTriggerRange(p,e,c){
  if(p.id===SHARE_LIFE)return shareLifeInRange(c.token,e.targetToken);
  const t=triggerText(p).toLowerCase().replace(/’/g,"'");
  const range=/within (\d+) (?:feet|ft)/.exec(t),source=c.token;
  // Measure against the creature the trigger is about: the target for "an ally ... is targeted/reduced to 0", otherwise the actor;
  // for "ends its move adjacent" the end position of the mover.
  const aboutTarget=(subjectIsTarget(t)||triggerFamily(triggerText(p),p.id)==='death')&&e.targetToken;
  let target=aboutTarget?e.targetToken:e.token;
  if(!aboutTarget&&e.kind==='move'&&/ends? (?:its|their) move/.test(t)){if(!e.endToken)return false;target=e.endToken;}
  if(range&&getEnemyDistance(source,target)>Number(range[1]))return false;
  if(/adjacent/.test(t)&&getEnemyDistance(source,target)>5)return false;
  if(/\b(?:within|in) (?:your|their|its|his|her|the [a-z -]+\'s) (?:melee )?reach|\bwithin reach(?! of (?!you))/.test(t)&&!canReachEnemy(target,source,c.actor))return false;
  return true;
}
function requirementsPass(requirements,event,owner){
  return (requirements??[]).every(r=>{
    const actor=r.subject==='owner'?owner:r.subject==='target'?event.target:event.actor;
    if(r.kind==='effect')return items(actor).some(i=>i.type==='effect'&&slug(i)===r.slug);
    if(r.kind==='held')return items(actor).some(i=>(i.handsHeld??i.system?.equipped?.handsHeld??0)>0&&(!r.slug||slug(i)===r.slug)&&(!r.trait||traits(i).includes(r.trait)));
    return false;
  });
}
export async function processEvent(event){
  if(!activeGM()||!enabled()||!game.combat?.started)return;
  if(event.kind==='ignored'||(event.message?.flags?.pf2e?.context?.options??[]).includes('ignore-reaction'))return;
  const key=`${event.id}:${event.movementSegment??''}:${event.kind}:${event.applied?'applied':'roll'}:${event.target?.uuid??''}:${event.outcome??''}:${(event.traits??[]).join(',')}:${(event.damageTypes??[]).join(',')}`;
  if(processed.has(key))return;
  processed.add(key);if(processed.size>5000)processed.delete(processed.values().next().value);
  event.occasion=occasionOf(event);
  trace('event',event);
  await resolveDisorientingOpening(event);
  const groups=new Map();
  // Read persisted prompts once per event, including prompts from before reload.
  const combat=game.combat,currentTurn=turnKey(combat),priorPrompts=new Map();
  for(const message of game.messages?.values?.()??[]){
    const p=message.flags?.[ID]?.prompt;
    if(p?.combatId!==combat.id||p.turn!==currentTurn)continue;
    const c=combat.combatants.get?.(p.combatantId)??[...combat.combatants].find(c=>c.id===p.combatantId);
    if(!c?.actor)continue;
    if(!sameOccasion(p.occasion,event.occasion))continue;
    let seen=priorPrompts.get(c.id);if(!seen)priorPrompts.set(c.id,seen=new Set());
    const owned=new Map(items(c.actor).map(i=>[i.id,i]));
    for(const entry of p.entries??[])if(owned.has(entry.itemId))seen.add(slug(owned.get(entry.itemId)));
  }
  const ownersBySlug=new Map();
  for(const c of combat.combatants)for(const item of items(c.actor)){
    const id=slug(item);let owners=ownersBySlug.get(id);
    if(!owners)ownersBySlug.set(id,owners=new Set());owners.add(c);
  }
  function collect({combatant:c,item,needTarget=false,free=false}){
    if(!c?.actor||!item||promptsMuted(c,item)||cannotReact(c,item))return;
    if(item.system?.actionType?.value==='action')return;
    free||=item.system?.actionType?.value==='free';
    const strikeReaction=['reactive-strike','attack-of-opportunity'].includes(slug(item));
    if(strikeReaction&&(incapacitated(event.actor,event.token)||incapacitated(event.target,event.targetToken)))return;
    if(strikeReaction&&event.kind==='action'&&event.traits?.includes('move')&&!event.traits.includes('manipulate'))return;
    if(event.actor?.uuid===c.actor.uuid&&event.token?.uuid&&c.token?.uuid&&event.token.uuid!==c.token.uuid)return;
    if(event.targetToken?.uuid&&c.token?.uuid&&event.target?.uuid===c.actor.uuid&&event.targetToken.uuid!==c.token.uuid)return;
    const candidate=profile(item);
    if(event.message&&!event.applied&&triggerFamily(triggerText(candidate),candidate.id)==='zero-hp'){trace('rejected',event,{owner:c.actor.uuid,reaction:slug(item),reason:'Waiting for damage application'});return;}
    const reason=triggerRejection(candidate,event,c.actor);
    if(reason){trace('rejected',event,{owner:c.actor.uuid,reaction:slug(item),reason});return;}
    if(!enabledRule(slug(item)))return;
    // Another active module (pf2e-thaum-vuln) already offers this reaction's own button: do not duplicate it.
    const elsewhere=handledElsewhere(slug(item));
    if(elsewhere){trace('rejected',event,{owner:c.actor.uuid,reaction:slug(item),reason:elsewhere});return;}
    if(wasOffered(c,item,event.occasion)||priorPrompts.get(c.id)?.has(slug(item))){trace('rejected',event,{owner:c.actor.uuid,reaction:slug(item),reason:'Duplicate prompt suppressed'});return;}
    if(slug(item)==='recall-spell'&&!enemies(c.actor,event.actor))return;
    if(items(event.target??event.actor).some(i=>i.flags?.[ID]?.temporaryImmunity?.source===item.uuid&&i.flags[ID].temporaryImmunity.until>game.time.worldTime))return;
    if(!free&&!available(c,item)){trace('rejected',event,{owner:c.actor.uuid,reaction:slug(item),reason:'No eligible reaction pool, frequency charge, or Mythic Point',pools:stateOf(c).pools.map(p=>({id:p.id,remaining:p.remaining})),frequency:item.system?.frequency,mythicPoints:c.actor.system?.resources?.mythicPoints?.value});return;}
    if(event.message?.flags?.pf2e?.appliedDamage?.isReverted)return;
    if(free&&(restriction(c.actor,reactionOf(item))||!frequencyAvailable(item,game.time.worldTime)))return;
    const group=groups.get(c.id)??{combatant:c,entries:[]};
    const shareLife=candidate.id===SHARE_LIFE ? shareLifeLink(c.actor,event.target?.uuid) : null;
    if(candidate.id===SHARE_LIFE&&(!shareLife||event.targetToken?.uuid!==shareLife.partnerToken.uuid||!withinTriggerRange(candidate,event,c)))return;
    if(!group.entries.some(e=>slug(e.item)===slug(item)))group.entries.push({item,needTarget,free,...(shareLife&&{shareLifeId:shareLife.id})});
    groups.set(c.id,group);
  }
  const adapter={ruleId:'',available:(c,name)=>{
    const item=items(c.actor).find(i=>slug(i)===name);
    if(item?.system?.actionType?.value==='free')return !cannotReact(c,item);
    return Boolean(item&&available(c,item));
  },collect};
  const message=event.message??{id:event.id,actor:event.actor,token:event.token,item:event.item,movementPath:event.movementPath,target:event.target?{actor:event.target,token:event.targetToken}:undefined,flags:{pf2e:{context:{type:event.kind==='move'?'action':event.kind,outcome:event.outcome,options:[]}}}};
  // Retain reference trigger coverage, but route every candidate through one new counter and prompt path.
  beginDetectors(adapter);
  try{
    for(const [id,detect] of Object.entries(referenceDetectors)){
      if(!ownersBySlug.has(id)||!enabledRule(id)||['shield-block','nimble-dodge'].includes(id))continue;
      for(const c of ownersBySlug.get(id))trace('reference-check',event,{owner:c.actor.uuid,reaction:id});
      adapter.ruleId=id;
      try{await detect(message);}catch(error){diagnostics.push({at:new Date().toISOString(),stage:'detector-error',id,event:key,error:error.message});if(diagnostics.length>2000)diagnostics.shift();}
    }
  }finally{endDetectors();}
  for(const c of game.combat.combatants){
    if(!c.actor)continue;
    if(event.kind==='condition'&&event.condition==='frightened'&&getEnemyDistance(c.token,event.token)<=60){const item=items(c.actor).find(i=>slug(i)==='invigorating-fear');if(item)collect({combatant:c,item});}
    if(event.kind==='effect'&&event.effect==='effect-raise-a-shield'&&allied(c.actor,event.actor)&&getEnemyDistance(c.token,event.token)<=5&&items(c.actor).some(i=>slug(i)==='effect-raise-a-shield')){const item=items(c.actor).find(i=>slug(i)==='shield-wall');if(item)collect({combatant:c,item});}
    for(const p of actorReactions(c.actor)){
      if(!enabledRule(p.id)||(referenceDetectors[p.id]&&p.id!=='shield-block'))continue;
      if(p.id==='shield-block'&&!(c.actor.system?.attributes?.shield?.raised||items(c.actor).some(i=>slug(i)==='effect-raise-a-shield')))continue;
      if(p.id==='shield-block'&&!(event.damageTypes??[]).some(t=>['physical','bludgeoning','piercing','slashing'].includes(t)))continue;
      trace('candidate',event,{owner:c.actor.uuid,reaction:p.id});
      if(p.id==='nimble-dodge')continue;
      if(!triggerMatches(p,event,c.actor,actor=>getEnemyDistance(c.token,actor.getActiveTokens?.()[0]))){trace('rejected',event,{owner:c.actor.uuid,reaction:p.id,reason:triggerRejection(p,event,c.actor)??'Trigger event, outcome, or actor relationship did not match'});continue;}
      if(p.id!==SHARE_LIFE&&!withinTriggerRange(p,event,c)){trace('rejected',event,{owner:c.actor.uuid,reaction:p.id,reason:'Outside trigger range or position unavailable'});continue;}
      collect({combatant:c,item:p.item});
    }
    if(game.settings.get(ID,'useHomebrew'))for(const rule of validateHomebrew(game.settings.get(ID,'homebrew'))){
      const item=items(c.actor).find(i=>slug(i)===rule.itemSlug||i.sourceId===rule.uuid);if(!item)continue;
      const p={id:rule.id,trigger:rule.trigger};
      if(triggerMatches(p,event,c.actor)&&requirementsPass([...(rule.requirements??[]),...(rule.ownerRequirements??[]).map(r=>({...r,subject:'owner'}))],event,c.actor)&&(!rule.range||getEnemyDistance(c.token,event.token)<=rule.range)&&(!rule.adjacent||getEnemyDistance(c.token,event.token)<=5)&&(!rule.reach||canReachEnemy(event.token,c.token,c.actor)))collect({combatant:c,item});
    }
  }
  for(const group of groups.values()){
    await postPrompt(group,event);
    for(const e of group.entries)noteOffer(group.combatant,e.item,event.occasion);
  }
}
export async function postPrompt({combatant:c,entries},event){
  const combat=c.parent??game.combat;
  const currentPrompts=[...(game.messages?.values?.()??[])].filter(m=>{const p=m.flags?.[ID]?.prompt;return p?.combatId===combat.id&&p.combatantId===c.id&&p.turn===turnKey(combat);});
  const occasion=event.occasion??{id:event.id};
  const priorItems=new Set(currentPrompts.filter(m=>sameOccasion(m.flags[ID].prompt.occasion,occasion)).flatMap(m=>(m.flags[ID].prompt.entries??[]).map(e=>e.itemId)));
  entries=entries.filter(e=>!priorItems.has(e.item.id));
  if(!entries.length)return;
  const existing=currentPrompts.find(message=>{
    const p=message.flags?.[ID]?.prompt;
    return p&&p.combatId===combat.id&&p.combatantId===c.id&&p.eventId===event.id&&p.turn===turnKey(combat);
  });
  if(existing){
    const previous=existing.flags[ID].prompt;
    if(previous.used||previous.passed)return existing;
    entries=[...previous.entries.map(e=>({...e,item:items(c.actor).find(i=>i.id===e.itemId)})).filter(e=>e.item),...entries];
  }
  entries=entries.filter((e,index,all)=>all.findIndex(other=>slug(other.item)===slug(e.item))===index);
  entries=entries.filter(e=>e.free?!cannotReact(c,e.item)&&!restriction(c.actor,reactionOf(e.item))&&frequencyAvailable(e.item,game.time.worldTime):available(c,e.item));
  if(!entries.length)return;
  // What players may know about the creature: a token hidden by the GM stays secret, and so does a name pf2e hides.
  const trigger=event.token?.uuid?globalThis.fromUuidSync?.(event.token.uuid)??event.token:null,named=event.targetToken??trigger;
  const unseen=!event.target&&trigger?.hidden===true,anonymous=Boolean(named)&&(named.hidden===true||game.pf2e?.settings?.tokens?.nameVisibility===true&&named.playersCanSeeName===false);
  const card={combatId:combat.id,combatantId:c.id,eventId:event.id,occasion,turn:turnKey(combat),used:false,expiresAt:game.settings.get(ID,'promptTimeout')>0?Date.now()+game.settings.get(ID,'promptTimeout')*1000:0,sourceUuid:event.token?.uuid??event.actor?.uuid,targetName:anonymous?'Unknown creature':event.targetToken?.name??event.target?.name??event.token?.name??event.actor?.name??c.actor.name,targetUuid:event.targetToken?.uuid??event.target?.uuid??event.token?.uuid??event.actor?.uuid,entries:entries.map(e=>({itemId:e.item.id,free:Boolean(e.free),needTarget:Boolean(e.needTarget),...(e.shareLifeId&&{shareLifeId:e.shareLifeId})}))};
  const content=`<section class="mrx-chat">${chatPill()}<header>Reaction — await player decision before proceeding</header><p>Target: <strong${anonymous?' data-mrx-name':''}>${escape(card.targetName)}</strong></p>${entries.map((e,index)=>`<div class="mrx-choice"><a class="mrx-ability" data-uuid="${escape(e.item.uuid)}">${escape(e.item.name)}</a><button type="button" data-mrx-use="${index}">${e.free?'Use free action':'Use'}</button><button type="button" data-mrx-mute="${index}">${escape(game.i18n.localize('MRX.MutePrompts'))}</button><details><summary>Trigger</summary><p>${escape(profile(e.item).trigger||'Check the ability’s trigger.')}${profile(e.item).mythicCost?' Costs 1 Mythic Point.':''}</p></details></div>`).join('')}<button type="button" data-mrx-pass>Pass</button></section>`;

  let whisper=recipients(c.actor);
  // Prompt content contains only the owner's ability, never private roll details.
  // Keep the triggering roll private while still notifying the reacting owner.
  if(unseen||!game.settings.get(ID,'showToPlayers'))whisper=whisper.filter(id=>game.users.get(id)?.isGM);
  trace('prompt',event,{owner:c.actor.uuid,reactions:entries.map(e=>slug(e.item)),ownerPosition:{x:c.token?.x,y:c.token?.y,elevation:c.token?.elevation},distance:getEnemyDistance(c.token,event.token),recipients:whisper});
  if(existing){await existing.update({content,[`flags.${ID}.prompt`]:card});return existing;}
  const message=await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:c.actor,token:c.token}),content,whisper,flags:{[ID]:{prompt:card}}});
  const timeout=game.settings.get(ID,'promptTimeout');
  if(timeout>0)setTimeout(()=>{if(activeGM()&&game.messages.has(message.id))void message.delete();},timeout*1000);
  if(game.settings.get(ID,'uiNotifications'))ui.notifications.info(`${c.actor.name}: ${entries.length} reaction opportunity(s).`);
  return message;
}
export function queueEvent(event){return serialize(()=>processEvent(event));}
const asking=new Set();
export async function targeted(user,token,isTargeted){
  if(!isTargeted||!activeGM()||!enabled()||!game.combat?.started)return;
  const c=token.combatant??token.document?.combatant;if(!c)return;
  const entries=referenceCatalog.filter(p=>p.detector==='target'||['nimble-dodge','reactive-shield','crane-flutter','hit-the-dirt'].includes(p.id)).map(p=>items(c.actor).find(i=>slug(i)===p.id)).filter(i=>i&&(slug(i)==='nimble-dodge'||game.settings.get(ID,'targetNotifications'))&&enabledRule(slug(i))&&!promptsMuted(c,i)&&available(c,i)).map(item=>({item}));
  const about=(token.document??token).uuid,occasion={id:aimAt(about),about};
  const id=`target:${user.id}:${token.id}:${turnKey(game.combat)}:${occasion.id}:${Date.now()}`;
  const combat=c.parent??game.combat,turn=turnKey(combat);
  const unprompted=e=>!wasOffered(c,e.item,occasion);
  const fresh=entries.filter(unprompted);
  if(fresh.some(e=>slug(e.item)==='nimble-dodge')){
    // The question waits for a person, so it is asked outside the queue: prompts, uses and turns go on meanwhile.
    if(asking.has(c.id))return;
    asking.add(c.id);
    let confirmed;
    try{confirmed=await foundry.applications.api.DialogV2.confirm({window:{title:'Nimble Dodge — attack declaration'},content:`<p>Is ${escape(c.actor.name)} being targeted by an attack? Wait for the player's reaction decision before rolling.</p>`});}finally{asking.delete(c.id);}
    if(!confirmed)return;
    if(items(c.actor).some(i=>slug(i)==='encumbered'))return;
  }
  if(fresh.length)await serialize(async()=>{
    if(!combat.started||turnKey(combat)!==turn)return;
    const open=fresh.filter(unprompted);if(!open.length)return;
    await postPrompt({combatant:c,entries:open},{id,kind:'target',occasion});
    for(const e of open)noteOffer(c,e.item,occasion);
  });
}
const contextType=message=>message.flags?.pf2e?.context?.type;
export async function noteNativeUse(message){
  await eatFireNativeUse(message);
  const actor=message.actor,c=message.token?.combatant??actor?.combatant,item=message.item;
  if(!c||!item||message.flags?.[ID]||ownCards.delete(message.id))return;
  const options=message.flags?.pf2e?.context?.options??[];
  const data=profile(item);
  // pf2e posts abilities flagged as death notes (Ferocity, ...) by itself when a combatant is marked defeated: a reminder, not a use.
  if(item.system?.deathNote&&(c.isDefeated||c.defeated))return;
  const activation=!message.flags?.pf2e?.appliedDamage&&(!contextType(message)||contextType(message)==='spell-cast');
  if(activation&&(item.system?.actionType?.value==='reaction'||item.system?.time?.value==='reaction')){
    if(!stateOf(c).history.some(h=>h.triggerId===`native:${message.id}`))await consume(c,item,{triggerId:`native:${message.id}`,nativeFrequencySpent:true});
  }
  const context=message.flags?.pf2e?.context;
  const modifiers=message.flags?.pf2e?.modifiers??[];
  let targetCombatant,reactionSlug;
  if(context?.type==='attack-roll'){
    targetCombatant=message.target?.token?.combatant;
    const actor=targetCombatant?.actor;
    if(options.includes('hit-the-dirt')&&options.includes('item:ranged'))reactionSlug='hit-the-dirt';
    else if(item.isMelee&&actor?.flags?.pf2e?.rollOptions?.all?.['crane-flutter'])reactionSlug='crane-flutter';
    else if(item.isRanged&&actor?.flags?.pf2e?.rollOptions?.ac?.['deflect-arrow'])reactionSlug='deflect-arrow';
  }
  if(modifiers.some(m=>m.enabled&&m.slug==='charmed-life')){targetCombatant=c;reactionSlug='charmed-life';}
  else if(modifiers.some(m=>m.enabled&&m.slug==='youre-next')){targetCombatant=c;reactionSlug='youre-next';}
  if(targetCombatant&&reactionSlug){const reaction=items(targetCombatant.actor).find(i=>slug(i)===reactionSlug);if(reaction)await consume(targetCombatant,reaction,{triggerId:`native:${message.id}`,nativeFrequencySpent:true,free:reactionSlug==='youre-next'&&targetCombatant.actor.skills?.intimidation?.rank===4});}
}
