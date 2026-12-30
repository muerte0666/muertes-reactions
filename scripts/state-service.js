import {grantBelchSmoke} from './eat-fire.js';
import {ID,chatPill,initialState,refreshTurn,refreshEnemyTurn,poolDefinitions,eligiblePools,spend,reactionData,restriction,clone,items,slug,escape,frequencyAvailable,frequencyRenewed,frequencyWindow,reconcileState,incapacitated,deathReaction} from './core.js';
import {profile,isReaction,strip} from './catalog.js';
import {SHARE_LIFE,createShareLifeLink,shareLifeInRange,shareLifeLink} from './share-life.js';
export const activeGM=()=>game.user?.id===game.users.activeGM?.id;
export const enabled=()=>Boolean(game.mrx?.enabled&&game.settings.get(ID,'enabled'));
export const settings=()=>({base:game.settings.get(ID,'baseReactions'),initial:game.settings.get(ID,'initialReactions'),pools:game.settings.get(ID,'customPools'),now:game.time.worldTime});
export const epoch=combat=>`${combat?.id}:${combat?.flags?.[ID]?.epoch??'initial'}`;
// Identity of a creature's turn. The turn index is deliberately not part of it: it shifts when combatants are
// added, removed or re-rolled mid-turn, which used to refresh reactions again and expire open prompts.
export const turnKey=combat=>`${epoch(combat)}:${combat.round}:${combat.combatant?.id}`;
let chain=Promise.resolve();
export function serialize(task){const operation=chain.then(task);chain=operation.catch(e=>console.error("Muerte's Reactions",e));return operation;}
export function stateOf(c){const stored=c?.flags?.[ID]?.state;return stored?.epoch===epoch(c.parent??game.combat)?reconcileState(stored,c.actor,settings()):initialState(c.actor,settings(),epoch(c.parent??game.combat));}
export function reactionOf(item){return {...reactionData(item),mentalOnly:!reactionData(item).traits.some(t=>['manipulate','move','attack'].includes(t))&&reactionData(item).traits.includes('mental')};}
export function promptsMuted(c,item){
  const combat=c.parent??game.combat;
  const mute=c.flags?.[ID]?.promptMutes?.[item.id];
  return mute?.epoch===epoch(combat)&&combat.round<mute.untilRound;
}
export function cannotReact(c,item){
  const token=c?.token,doc=token?.document??token,object=doc?.object??token;
  if(c?.hidden||doc?.hidden||object?.isVisible===false||object?.visible===false)return true;
  if(item&&deathReaction(c?.actor,{slug:slug(item)}))return false;
  return Boolean(c?.defeated||c?.isDefeated||
    doc?.isDead||object?.isDead||doc?.isDefeated||object?.isDefeated||
    incapacitated(c?.actor,doc)||incapacitated(c?.actor,object));
}
export function available(c,item){
  if(!c?.actor||!item||cannotReact(c,item))return false;
  if(slug(item)===SHARE_LIFE&&!shareLifeLink(c.actor))return false;
  return frequencyAvailable(item,game.time.worldTime,c.actor.flags?.[ID]?.uses??{})&&eligiblePools(stateOf(c),c.actor,reactionOf(item)).length>0&&(!profile(item).mythicCost||Number(c.actor.system?.resources?.mythicPoints?.value)>0);
}
// The combat tracker shows nothing of this, so it is not redrawn.
export async function saveState(c,state){await c.update({flags:{[ID]:{state}}},{render:false});await syncIndicator(c);Hooks.callAll('muertes-reactions.stateChanged',c,state);}
export async function initializeCombat(combat){
  if(!activeGM()||!enabled())return;
  if(!combat.flags?.[ID]?.epoch)await combat.setFlag(ID,'epoch',foundry.utils.randomID());
  for(const c of combat.combatants)if(c.actor&&c.flags?.[ID]?.state?.epoch!==epoch(combat))await saveState(c,initialState(c.actor,settings(),epoch(combat)));
}
// The turn each combat was last advanced to. Kept in memory: writing it to the combat made pf2e re-prepare every
// actor of the fight on every client, once per turn. After a reload, or when another GM takes over, the state of the
// creature whose turn it is still knows it.
const advanced=new Map();
export const lastAdvanced=combat=>advanced.get(combat?.id)??combat?.combatant?.flags?.[ID]?.state?.lastTurn;
// Turns that began and were not worked on yet. By the time the queue gets to a turn, the fight can be one or more turns further.
const begun=new Map();
export const noteTurn=combat=>{if(combat?.combatant)begun.set(combat.id,[...(begun.get(combat.id)??[]),{id:combat.combatant.id,key:turnKey(combat)}]);};
export const forgetCombat=combat=>{advanced.delete(combat?.id);begun.delete(combat?.id);};
export async function advanceTurn(combat){
  if(!activeGM()||!enabled()||!combat.started)return;
  const passed=new Map((begun.get(combat.id)??[]).map(t=>[t.id,t.key]));begun.delete(combat.id);
  if(advanced.get(combat.id)===turnKey(combat)&&!passed.size)return;
  await initializeCombat(combat);
  const key=turnKey(combat);
  for(const c of combat.combatants){
    if(!c.actor)continue;
    let state=stateOf(c);
    if(c.id===combat.combatant?.id)state=refreshTurn(state,c.actor,settings(),key);
    else if(passed.has(c.id))state=refreshTurn(state,c.actor,settings(),passed.get(c.id));
    state=refreshEnemyTurn(state,c.actor,combat.combatant?.actor,key);
    if(JSON.stringify(c.flags?.[ID]?.state)!==JSON.stringify(state))await saveState(c,state);
  }
  advanced.set(combat.id,key);
}
// A stale synthetic-actor Item can fail on the server even while it remains in
// the client's collection. Do not send the same failing write every turn.
const failedIndicators=new Set();
export async function syncIndicator(c){
  if(!c.actor||failedIndicators.has(c.uuid))return;
  try{await writeIndicator(c);}catch(error){
    failedIndicators.add(c.uuid);
    console.warn("Muerte's Reactions — indicator disabled for this combatant until reload; reaction tracking remains active",c.uuid,error);
    ui.notifications.warn(`Muerte's Reactions: the reaction indicator for ${c.actor?.name??'a combatant'} could not be updated and is paused until reload. Reaction counts remain available in the Reaction Manager.`);
  }
}
async function writeIndicator(c){
  if(!game.settings.get(ID,'showIndicators')){await removeIndicator(c);return;}
  const state=stateOf(c),count=state.pools.reduce((n,p)=>n+p.remaining,0);
  const total=state.pools.reduce((n,p)=>n+p.count,0),status=count===0?'spent':count<total?'partial':'ready';
  const existing=items(c.actor).filter(i=>i.flags?.[ID]?.indicator===c.uuid);
  const description=`<p>${state.pools.map(p=>`${escape(p.label)}: ${p.remaining}/${p.count}`).join('<br>')}</p><p>Restricted pools are usable only for their listed reactions. Conditions can prevent use.</p>`;
  const system={slug:'muertes-available-reactions',description:{value:description},duration:{value:-1,unit:'encounter',expiry:null},start:{value:game.time.worldTime,initiative:null},level:{value:1},tokenIcon:{show:true},traits:{value:[]},rules:[],badge:{type:'counter',value:count,min:0,labels:null},unidentified:false};
  const data={name:count?`Available Reactions (${count})`:'Reaction Used — None Remaining',type:'effect',img:game.settings.get(ID,'reactionIcon')||`modules/${ID}/icons/reaction-${status}.webp`,flags:{[ID]:{indicator:c.uuid}},system};
  const indicator=existing[0];
  if(!indicator){
    await c.actor.createEmbeddedDocuments('Item',[data]);
  }else if(indicator.name!==data.name||indicator.img!==data.img||indicator.system?.description?.value!==description||indicator.system?.badge?.value!==count){
    if(c.actor.isToken)await c.actor.updateEmbeddedDocuments('Item',[{_id:indicator.id,name:data.name,img:data.img,'system.description.value':description,'system.badge.value':count}]);
    else await indicator.update(data);
  }
  for(const i of existing.slice(1))await i.delete();
}
export async function removeIndicator(c){
  if(!activeGM()||!c?.actor)return;
  for(const i of items(c.actor).filter(i=>i.flags?.[ID]?.indicator===c.uuid))await i.delete();
}
export async function refreshIndicators(){
  if(!activeGM()||!enabled())return;
  for(const combat of game.combats)if(combat.started)for(const c of combat.combatants)await syncIndicator(c);
}
export async function clearIndicators(combat){
  if(!activeGM())return;
  for(const c of combat.combatants??[])await removeIndicator(c);
}
const effectUnitSeconds={days:86400,hours:3600,minutes:60,rounds:6};
function effectDuration(seconds){
  const [unit, size]=Object.entries(effectUnitSeconds).find(([, size])=>seconds%size===0);
  return {value:seconds/size,unit,expiry:'turn-start'};
}
export async function consume(c,item,options={}){
  if(!activeGM())throw Error('The active GM must resolve reaction use.');
  if(cannotReact(c,item))throw Error('Dead or unconscious creatures cannot react; hidden, non-visible, or defeated tokens cannot react either.');
  if(slug(item)===SHARE_LIFE){
    const link=shareLifeLink(c.actor,undefined,options.shareLifeId);
    if(!link)throw Error('This Share Life link has expired or ended.');
    if(!shareLifeInRange(c.token,link.partnerToken))throw Error('The linked creature is outside 60 feet.');
  }
  const noResource=options.nativeFrequencySpent?eligiblePools(stateOf(c),c.actor,reactionOf(item)).length===0:!available(c,item);
  if(!options.free&&noResource)throw Error(restriction(c.actor,reactionOf(item))??'No eligible reaction or required resource remains.');
  if(options.free&&(restriction(c.actor,reactionOf(item))||!frequencyAvailable(item,game.time.worldTime)))throw Error('This free action is unavailable.');
  const state=stateOf(c);
  const data=reactionOf(item);
  const next=options.free?clone(state):spend(state,c.actor,data,{triggerId:options.triggerId,poolId:options.poolId,now:game.time.worldTime});
  if(options.free){if(options.triggerId&&state.usedTriggers.includes(options.triggerId))throw Error('This trigger was already used.');if(options.triggerId)next.usedTriggers.push(options.triggerId);next.revision++;}
  const p=profile(item),actor=c.actor;
  // PF2e's self effect supplies the Constitution-based THP and native expiry.
  let selfEffect;
  if(item.system?.selfEffect?.uuid||p.id==='victorious-vigor'){
    const uuid=item.system?.selfEffect?.uuid??'Compendium.pf2e.feat-effects.Item.Effect: Victorious Vigor';
    const effect=await fromUuid(uuid);
    if(!effect)throw Error('Unable to load the reaction self effect.');
    selfEffect=effect.toObject();delete selfEffect._id;
    selfEffect.system??={};selfEffect.system.start={value:game.time.worldTime,initiative:c.initiative??null};
  }
  const mythic=Number(actor.system?.resources?.mythicPoints?.value??0);
  if(p.mythicCost&&mythic<p.mythicCost)throw Error('Not enough Mythic Points.');
  const frequency=clone(item.system?.frequency);
  const actorPatch={};
  const oldUses=clone(actor.flags?.[ID]?.uses??{}),uses=clone(oldUses);
  // Keyed by id: Foundry splits keys that contain dots, such as a UUID, when it saves them.
  const previous=uses[item.id],renewed=frequencyRenewed(item,game.time.worldTime,oldUses);
  const seconds=frequencyWindow(item)?.seconds??86400;
  const within=previous&&game.time.worldTime-previous.at<seconds;
  const count=within?previous.count+1:1;
  uses[item.id]={at:within?previous.at:game.time.worldTime,count};
  actorPatch[`flags.${ID}.uses`]=_replace(uses);
  if(p.mythicCost)actorPatch['system.resources.mythicPoints.value']=mythic-p.mythicCost;
  let actorChanged=false,itemChanged=false,createdEffects=[];
  try{
    await actor.update(actorPatch);actorChanged=true;
    if(typeof frequency?.value==='number'&&!options.nativeFrequencySpent){await item.update({'system.frequency.value':(renewed?frequency.max??1:frequency.value)-1});itemChanged=true;}
    if(selfEffect)createdEffects=await actor.createEmbeddedDocuments('Item',[selfEffect]);
    const window=frequencyWindow(item);
    if(window&&count>=window.max&&actor.createEmbeddedDocuments){
      const [cooldown]=await actor.createEmbeddedDocuments('Item',[{name:`Cooldown: ${item.name}`,type:'effect',img:item.img,flags:{[ID]:{cooldown:item.uuid}},system:{slug:`effect-mrx-cooldown-${slug(item)}`,duration:effectDuration(window.seconds),start:{value:uses[item.id].at,initiative:c.initiative??null},rules:[],description:{value:'<p>This reaction is unavailable until its frequency resets.</p>'}}}]);
      if(cooldown)createdEffects.push(cooldown);
    }

    // Apply only unconditional immunity statements. Save-dependent immunity must
    // be granted when that save resolves, rather than guessed at reaction use.
    const description=strip((item.system?.description?.value??'').replace(/<\/p>/gi,'. '));
    const immunity=/(?:^|[.!?]\s+)(You|The target|The triggering creature) (?:is|are|becomes?|become) temporarily immune[^.!?]*?for (\d+|one|an?|24) (round|minute|hour|day)s?\b/i.exec(description);
    if(immunity){
      const recipient=immunity[1].toLowerCase()==='you'?actor:globalThis.fromUuidSync?.(immunity[1].toLowerCase()==='the triggering creature'?options.sourceUuid:options.targetUuid);
      const immuneActor=recipient?.actor??recipient;
      const value=/^\d+$/.test(immunity[2])?Number(immunity[2]):1;
      const unit=`${immunity[3].toLowerCase()}s`;
      const seconds=value*effectUnitSeconds[unit];
      if(immuneActor?.createEmbeddedDocuments){
        const effects=await immuneActor.createEmbeddedDocuments('Item',[{name:`Temporary Immunity: ${item.name}`,type:'effect',img:item.img,flags:{[ID]:{temporaryImmunity:{source:item.uuid,until:game.time.worldTime+seconds}}},system:{slug:`effect-mrx-immunity-${slug(item)}`,duration:{value,unit,expiry:'turn-start'},start:{value:game.time.worldTime,initiative:c.initiative??null},rules:[],description:{value:`<p>Temporarily immune to ${escape(item.name)} from ${escape(actor.name)}.</p>`}}}]);
        createdEffects.push(...effects);
      }
    }
    if(p.id==='eat-fire')await grantBelchSmoke(c,item);
    await saveState(c,next);
    await armDisorientingOpening(c,item,options);
  }catch(error){
    for(const effect of createdEffects)await effect.delete();
    if(actorChanged)await actor.update({[`flags.${ID}.uses`]:_replace(oldUses),...(p.mythicCost?{'system.resources.mythicPoints.value':mythic}:{})});
    if(itemChanged)await item.update({'system.frequency.value':frequency.value});
    throw error;
  }
  if(!options.fromPrompt&&game.settings.get(ID,'postUsedMessages')){
    const {content,receipt}=usageResult(c,item,next,options);
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor,token:c.token}),content:`<section class="mrx-chat">${chatPill()}${content}</section>`,whisper:recipients(actor),flags:{[ID]:{resolved:true,receipt}}});
  }
  return next;
}
function usageResult(c,item,state,{free,targetName}={}){
  const spent=free?null:state.history.at(-1);
  const receipt=spent?{combatId:c.parent.id,combatantId:c.id,itemId:item.id,turn:turnKey(c.parent),epoch:state.epoch,revision:spent.revision,undone:false}:null;
  const p=profile(item);
  const content=`<p class="mrx-resolved"><strong>${escape(c.actor.name)}</strong> used @UUID[${item.uuid}]{${escape(item.name)}}.${p.mythicCost?' Spent 1 Mythic Point.':''}</p>${targetName?`<p>Target: <strong>${escape(targetName)}</strong></p>`:''}<p>${p.id==='nimble-dodge'?'Nimble Dodge grants +2 circumstance AC against the next incoming attack.':'Resolve the reaction’s effects and any reroll using its rules.'}</p>${receipt?'<button type="button" class="mrx-undo" data-mrx-undo title="Restore this spent reaction and its limited use; other costs are unchanged"><i class="fas fa-rotate-left" aria-hidden="true"></i> Undo</button>':''}`;
  return {content,receipt};
}
function promptResult(prompt,result,finished=false){
  const content=finished?prompt.content.replace(/<header>Reaction[^<]*<\/header>/,'<header>Reaction</header>'):prompt.content;
  const closingTag=content.lastIndexOf('</section>');
  return closingTag<0?content+result:content.slice(0,closingTag)+result+content.slice(closingTag);
}
export function recipients(actor){
  const ids=game.users.filter(u=>u.isGM||actor.testUserPermission(u,'OWNER')).map(u=>u.id);
  return [...new Set(ids)];
}
export async function requestUse(promptId,index=0,pass=false,muteRounds){
  if(!game.users.activeGM)throw Error('A GM must be connected to resolve reaction use.');
  return ChatMessage.create({content:'<p>Reaction request sent to the GM.</p>',whisper:[...new Set([...game.users.filter(u=>u.isGM).map(u=>u.id),game.user.id])],flags:{[ID]:{request:{promptId,index,pass,...(muteRounds===undefined?{}:{muteRounds})}}}});
}
// Ability cards this module posted itself: they show a reaction whose use is already counted.
export const ownCards=new Set();
export async function resolveRequest(message){
  if(!activeGM()||!enabled())return;
  const request=message.flags?.[ID]?.request;if(!request||message.flags?.[ID]?.resolved)return;
  let confirmedUse=false;
  try{
    if(request.shareLife){
      const content=await createShareLifeLink(request.shareLife,message.author);
      await message.update({content,[`flags.${ID}.resolved`]:true});
      return;
    }
    if(request.undoId){await undoReaction(request.undoId,message.author);await message.update({content:`<p>Reaction restored.</p>${chatPill()}`,[`flags.${ID}.resolved`]:true});return;}
    if(request.manual){
      const c=game.combats.get(request.combatId)?.combatants.get(request.combatantId);
      if(!c?.parent?.started||request.turn!==turnKey(c.parent))throw Error('This manual request has expired.');
      if(!message.author?.isGM&&!c.actor.testUserPermission(message.author,'OWNER'))throw Error('You do not own the reacting actor.');
      if(request.manual==='restore'){
        if(!message.author?.isGM)throw Error('Only a GM can restore reactions.');
        await restoreReaction(c,undefined,{allowBaseCorrection:true});
      }else if(request.manual==='spend'){
        const item=c.actor.items.get(request.itemId);
        if(!item||!isReaction(item))throw Error('Select a reaction owned by this actor.');
        await consume(c,item,{triggerId:`manual:${message.id}`});
      }else throw Error('Invalid manual request.');
      await message.update({content:`<p>Reaction ${request.manual==='restore'?'restored':'spent'} for ${escape(c.actor.name)}.</p>`,[`flags.${ID}.resolved`]:true});return;
    }
    const prompt=game.messages.get(request.promptId),card=prompt?.flags?.[ID]?.prompt;
    if(!card||!prompt.author?.isGM)throw Error('This reaction prompt is invalid.');
    const combat=game.combats.get(card.combatId),c=combat?.combatants.get(card.combatantId);
    if(!combat?.started||!c?.actor)throw Error('The encounter or reacting actor is no longer available.');
    if(!message.author?.isGM&&!c.actor.testUserPermission(message.author,'OWNER'))throw Error('You do not own the reacting actor.');
    if(card.turn!==turnKey(combat))throw Error('This reaction opportunity has expired.');
    if(card.used||card.passed)throw Error('This trigger has already been resolved.');
    if(request.pass){
      await prompt.update({[`flags.${ID}.prompt.passed`]:true,content:promptResult(prompt,'<p class="mrx-passed">Passed. GM may proceed.</p>',true)});
      await message.delete();
      return;
    }
    const entry=card.entries[request.index];if(!entry)throw Error('Invalid reaction selection.');
    const item=c.actor.items.get(entry.itemId);if(!item)throw Error('This actor no longer has that reaction.');
    if(card.mutedEntries?.[request.index])throw Error(game.i18n.localize('MRX.AlreadyMuted'));
    if(Object.hasOwn(request,'muteRounds')){
      const rounds=request.muteRounds;
      if(!Number.isInteger(rounds)||rounds<1||rounds>99)throw Error(game.i18n.localize('MRX.InvalidMuteRounds'));
      const untilRound=combat.round+rounds;
      await c.setFlag(ID,'promptMutes',{
        ...c.flags?.[ID]?.promptMutes,[item.id]:{epoch:epoch(combat),untilRound}
      });
      const mutedEntries={...card.mutedEntries,[request.index]:true};
      const passed=card.entries.every((_entry,index)=>mutedEntries[index]);
      const status=escape(game.i18n.format('MRX.MutedUntil',{ability:item.name,round:untilRound}));
      await prompt.update({
        [`flags.${ID}.prompt.mutedEntries`]:mutedEntries,
        [`flags.${ID}.prompt.passed`]:passed,
        content:promptResult(prompt,`<p class="mrx-passed">${status}${passed?' GM may proceed.':''}</p>`,passed)
      });
      await message.delete();
      return;
    }
    if(cannotReact(c,item))throw Error('Dead or unconscious creatures cannot react; hidden, non-visible, or defeated tokens cannot react either.');
    let dodge;
    if(slug(item)==='nimble-dodge'){
      if(items(c.actor).some(i=>slug(i)==='encumbered'))throw Error('Nimble Dodge requires you to be unencumbered.');
      const targetUuid=c.token?.uuid;
      const alreadyRolled=targetUuid&&prompt.timestamp&&Array.from(game.messages.values()).some(attack=>
        attack.timestamp>=prompt.timestamp&&['attack-roll','spell-attack-roll'].includes(attack.flags?.pf2e?.context?.type)&&
        (attack.target?.token?.uuid??attack.flags.pf2e.context.target?.token)===targetUuid);
      if(alreadyRolled)throw Error('The attack has already been rolled.');
      [dodge]=await c.actor.createEmbeddedDocuments('Item',[{
        name:'Nimble Dodge',type:'effect',img:item.img,
        system:{
          slug:'effect-mrx-nimble-dodge',duration:{value:1,unit:'rounds',expiry:'turn-start'},
          start:{value:game.time.worldTime,initiative:combat.combatant?.initiative??null},
          rules:[{key:'FlatModifier',selector:'ac',type:'circumstance',value:2}]
        },
        flags:{[ID]:{nimbleDodge:true,targetUuid,activatedAt:Date.now()}}
      }]);
      if(!dodge)throw Error('Foundry did not apply the Nimble Dodge effect.');
      await c.actor.update({'flags.pf2e.rollOptions.ac.nimble-dodge':true});
    }
    if(slug(item)===SHARE_LIFE&&!entry.shareLifeId)throw Error('This Share Life opportunity has expired.');
    let state;
    try{state=await consume(c,item,{fromPrompt:true,triggerId:card.eventId,free:entry.free,shareLifeId:entry.shareLifeId,sourceUuid:card.sourceUuid,targetUuid:card.targetUuid});}catch(error){if(dodge){await dodge.delete();await c.actor.update({'flags.pf2e.rollOptions.ac.nimble-dodge':false});}throw error;}
    confirmedUse=true;
    const result=game.settings.get(ID,'postUsedMessages')?usageResult(c,item,state,{free:entry.free}):{content:'<p class="mrx-resolved">Reaction used.</p>',receipt:null};
    await prompt.update({[`flags.${ID}.prompt.used`]:true,[`flags.${ID}.receipt`]:result.receipt,content:promptResult(prompt,result.content,true)});
    if(game.settings.get(ID,'postAbilityCard')){const posted=await item.toMessage(null,{mode:'gm'});if(posted?.id)ownCards.add(posted.id);}

  }catch(error){
    const status=confirmedUse?'Reaction used. Chat update failed':'Reaction not used';
    await message.update({content:`<section class="mrx-chat">${chatPill()}<p>${status}. ${escape(error.message)}</p></section>`,[`flags.${ID}.resolved`]:true});
    return;
  }
  if(confirmedUse)await message.delete();
}
export async function correctPool(c,poolId,value){
  if(!game.user.isGM)throw Error('Only the GM can correct reaction pools.');
  const state=clone(stateOf(c)),p=state.pools.find(p=>p.id===poolId);
  if(!p||!Number.isInteger(value)||value<0||value>p.count)throw Error('Invalid remaining reaction count.');
  p.remaining=value;state.revision++;await saveState(c,state);
}

export async function restoreReaction(c,revision,{allowBaseCorrection=false}={}){
  if(!activeGM())throw Error('The active GM must restore reactions.');
  const state=clone(stateOf(c));
  // Restore the most recently spent pool, preserving restricted pool eligibility.
  const history=[...state.history].reverse().find(h=>!h.restored&&(revision===undefined||h.revision===revision)&&state.pools.some(p=>p.id===h.poolId&&p.remaining<p.count));
  const pool=state.pools.find(p=>p.id===(history?.poolId??(allowBaseCorrection?'base':null))&&p.remaining<p.count);
  if(!pool)throw Error('No spent reaction in the current history. Use Manager counts for other corrections.');
  pool.remaining++;
  if(history){
    state.history.find(h=>h.revision===history.revision).restored=true;
    state.usedTriggers=state.usedTriggers.filter(id=>id!==history.triggerId);
  }
  state.revision++;await saveState(c,state);return state;
}
export async function requestManual(action,c,item){
  if(!game.users.activeGM)throw Error('A GM must be connected.');
  if(!c?.parent?.started)throw Error('Select an actor in an active encounter.');
  if(!game.user.isGM&&!c.actor.testUserPermission(game.user,'OWNER'))throw Error('You do not own this actor.');
  if(action==='restore'&&!game.user.isGM)throw Error('Only a GM can restore reactions.');
  return ChatMessage.create({content:'<p>Manual reaction request sent.</p>',whisper:[...new Set([...game.users.filter(u=>u.isGM).map(u=>u.id),game.user.id])],flags:{[ID]:{request:{manual:action,combatId:c.parent.id,combatantId:c.id,turn:turnKey(c.parent),itemId:item?.id}}}});
}

export async function requestUndo(resultId){
  if(!game.user.isGM)throw Error('Only a GM can undo reaction use.');
  if(!game.users.activeGM)throw Error('A GM must be connected.');
  return ChatMessage.create({content:'<p>Reaction undo requested.</p>',whisper:game.users.filter(u=>u.isGM).map(u=>u.id),flags:{[ID]:{request:{undoId:resultId}}}});
}
async function restoreFrequency(actor,itemId){
  const uses=clone(actor.flags?.[ID]?.uses??{}),record=uses[itemId];if(!record)return;
  if(record.count>1)record.count--;else delete uses[itemId];
  await actor.update({[`flags.${ID}.uses`]:_replace(uses)});
  const item=items(actor).find(i=>i.id===itemId);if(!item)return;
  for(const effect of items(actor).filter(i=>i.flags?.[ID]?.cooldown===item.uuid))await effect.delete();
  const frequency=item.system?.frequency;
  if(typeof frequency?.value==='number'&&frequency.value<(frequency.max??1))await item.update({'system.frequency.value':frequency.value+1});
}
export async function undoReaction(resultId,user){
  if(!activeGM()||!user?.isGM)throw Error('Only a GM can undo reaction use.');
  const result=game.messages.get(resultId),receipt=result?.flags?.[ID]?.receipt;
  if(!result?.author?.isGM||!receipt||receipt.undone)throw Error('This result cannot be undone or was already restored.');
  const combat=game.combats.get(receipt.combatId),c=combat?.combatants.get(receipt.combatantId);
  if(!combat?.started||!c?.actor||receipt.turn!==turnKey(combat)||receipt.epoch!==stateOf(c).epoch)throw Error('This result has expired. Use the restore command or Manager for a later correction.');
  await restoreReaction(c,receipt.revision);
  await restoreFrequency(c.actor,receipt.itemId);
  await result.update({[`flags.${ID}.receipt.undone`]:true,content:result.content.replace(/<button\b[^>]*data-mrx-undo[^>]*>[\s\S]*?<\/button>/g,'<span class="mrx-resolved">Reaction restored.</span>')});
}
import {armDisorientingOpening} from './disorienting-opening.js';
