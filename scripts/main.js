import {expireEatFire,endEatFire} from './eat-fire.js';
import {manualReaction} from './manual.js';
import {ID,VERSION,slug,traits,items,has,clone,escape} from './core.js';
import {ReactionHome,ReactionManager,grantTemporary} from './apps.js';
import {registerSettings,migrateReferenceSettings} from './settings.js';
import {activeGM,enabled,requestUndo,serialize,initializeCombat,lastAdvanced,noteTurn,forgetCombat,advanceTurn,clearIndicators,removeIndicator,refreshIndicators,resolveRequest,requestUse,turnKey,stateOf,saveState,settings,syncIndicator} from './state-service.js';
import {normalizeMessage,processEvent,queueEvent,targeted,noteNativeUse,exportDiagnostics,diagnostics,sweepPrompts} from './engine.js';
import {actorReactions,profile} from './catalog.js';
import {renderRecall} from './recall.js';
import {findConflicts,resolveConflicts} from './conflicts.js';
import {noteThaumAbeyance} from './integrations.js';
import {consume} from './state-service.js';
import {requestShareLife} from './share-life.js';
import {tokenMovementEvent} from './movement.js';
const safe=fn=>(...args)=>Promise.resolve().then(()=>fn(...args)).catch(error=>{console.error("Muerte's Reactions",error);ui.notifications.error(error.message);});
// The creature acting in each fight, so that its turn can end when the next one starts.
const acting=new Map();
const noteActing=combat=>acting.set(combat.id,{key:turnKey(combat),actor:combat.combatant?.actor,token:combat.combatant?.token});
// Prompts are made for the fight this GM views; a turn in another one must not reach the creatures of this one.
const turnEvent=async(combat,event)=>{if(combat===game.combat)await processEvent(event);};
Hooks.once('init',()=>{
  // keyup is never delivered when the window loses focus while V is held, which left movement prompts suppressed.
  const releaseSkip=()=>{if(game.mrx)game.mrx.skipMovement=false;};
  window.addEventListener('blur',releaseSkip);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseSkip();});
  game.mrx={enabled:game.system.id==='pf2e'&&!findConflicts(game.modules).length,skipMovement:false,spend:()=>manualReaction('spend'),restore:()=>manualReaction('restore'),debug:{export:exportDiagnostics,clear:()=>diagnostics.splice(0),entries:diagnostics},home:()=>new ReactionHome().render({force:true}),manager:()=>new ReactionManager().render({force:true}),state:stateOf,reactions:actorReactions,request:requestUse,grantTemporary,notify:event=>queueEvent(event),indicators:()=>serialize(()=>refreshIndicators())};
  game.mrx.shareLife=requestShareLife;
  registerSettings(ReactionHome,ReactionManager);
});
Hooks.once('ready',safe(async()=>{
  if(findConflicts(game.modules).length){await resolveConflicts();return;}
  if(!game.mrx.enabled)return;
  await migrateReferenceSettings();
  await sweepPrompts();
  if(activeGM()&&game.combat?.started)await serialize(async()=>{await initializeCombat(game.combat);await advanceTurn(game.combat);for(const c of game.combat.combatants)await syncIndicator(c);noteActing(game.combat);});
  if(activeGM()){
    const name="Muerte's Reactions — Home";
    for(const [label,action,img] of [['Spend Reaction','spend','icons/svg/sword.svg'],['Restore Reaction','restore','icons/svg/regen.svg']]){
      const macroName=`Muerte's Reactions — ${label}`;
      if(!game.macros.some(m=>m.name===macroName))await Macro.create({name:macroName,type:'script',img,command:`game.mrx.${action}().catch(error=>ui.notifications.error(error.message));`,ownership:{default:action==='spend'?1:0}});
    }
    if(!game.macros.some(m=>m.name===name))await Macro.create({name,type:'script',img:'icons/svg/clockwork.svg',command:'game.mrx.home();',ownership:{default:1}});
    const shareLifeName="Muerte's Reactions — Link Share Life";
    if(!game.macros.some(m=>m.name===shareLifeName))await Macro.create({name:shareLifeName,type:'script',img:'icons/magic/life/crosses-trio-red.webp',command:'game.mrx.shareLife().catch(error=>ui.notifications.error(error.message));',ownership:{default:1}});
  }
  // Home opens by itself for the GM once per release; players only see it if they switch "Show Home every startup" on (default off).
  const newRelease=game.settings.get(ID,'lastSplash')!==VERSION;
  if(newRelease)await game.settings.set(ID,'lastSplash',VERSION);
  if(game.settings.get(ID,'showSplash')||(newRelease&&game.user.isGM))new ReactionHome().render({force:true});
}));
async function beginCombat(combat){
  await initializeCombat(combat);
  for(const c of combat.combatants)if(c.actor)await turnEvent(combat,{id:`initiative:${combat.id}:${c.id}`,kind:'initiative',actor:c.actor,token:c.token});
}
Hooks.on('combatStart',safe(combat=>serialize(async()=>{
  if(!activeGM()||!enabled())return;
  await beginCombat(combat);
  await advanceTurn(combat);
  if(combat.combatant?.actor){await turnEvent(combat,{id:`start:${turnKey(combat)}`,kind:'turn-start',actor:combat.combatant.actor,token:combat.combatant.token});noteActing(combat);}
})));
// Runs at once, before the queue: two quick presses of Next Turn must not hide the turn in between.
Hooks.on('updateCombat',(combat,change)=>{
  if(activeGM()&&enabled()&&combat.started&&['turn','round'].some(k=>Object.hasOwn(change,k)))noteTurn(combat);
});
Hooks.on('updateCombat',safe((combat,change)=>serialize(async()=>{
  if(!activeGM()||!enabled()||!combat.started||!['turn','round'].some(k=>Object.hasOwn(change,k)))return;
  // combatStart runs only for the user who starts the fight, who may not be the active GM.
  if(!combat.flags?.[ID]?.epoch)await beginCombat(combat);
  const previousTurn=acting.get(combat.id);
  if(previousTurn&&previousTurn.key!==turnKey(combat))await turnEvent(combat,{id:`end:${previousTurn.key}`,kind:'turn-end',actor:previousTurn.actor,token:previousTurn.token});
  void sweepPrompts();
  if(previousTurn&&previousTurn.key!==turnKey(combat))await expireEatFire(combat,previousTurn);
  await endNimbleDodge(combat);
  const priorKey=lastAdvanced(combat);
  await advanceTurn(combat);
  if(combat.combatant?.actor&&priorKey!==turnKey(combat))await turnEvent(combat,{id:`start:${turnKey(combat)}`,kind:'turn-start',actor:combat.combatant.actor,token:combat.combatant.token});
  noteActing(combat);
})));
// Every client tracks whose turn it is, so a GM who becomes the active GM mid-combat (the previous one disconnected)
// can still emit the turn-end event for the creature that was acting.
Hooks.on('updateCombat',(combat,change)=>{
  if(activeGM()||!game.mrx?.enabled||!combat.started||!['turn','round'].some(k=>Object.hasOwn(change,k)))return;
  noteActing(combat);
});
Hooks.on('createCombatant',safe(c=>serialize(async()=>{if(activeGM()&&enabled()&&c.parent.started)await initializeCombat(c.parent);} )));
Hooks.on('updateCombatant',safe((c,change)=>serialize(async()=>{
  if(activeGM()&&enabled()&&c.parent?.started&&change.defeated===true&&c.actor)await processEvent({id:`death:${c.uuid}:${game.time.worldTime}`,kind:'death',actor:c.actor,token:c.token});
  if(!activeGM()||!enabled()||!c.parent?.started||!Object.hasOwn(change,'initiative')||!c.actor)return;
  if(!stateOf(c).started&&!c.flags?.[ID]?.initiativeRolled){await c.setFlag(ID,'initiativeRolled',true);await initializeCombat(c.parent);}
})));
Hooks.on('deleteCombat',safe(combat=>serialize(async()=>{forgetCombat(combat);acting.delete(combat.id);await clearIndicators(combat);if(!activeGM())return;await endNimbleDodge(combat,true);await expireEatFire({combatants:combat.combatants,started:false});})));
// Removing a combatant (or its token) must not leave the availability effect on the actor.
Hooks.on('deleteCombatant',safe(c=>serialize(()=>removeIndicator(c))));
Hooks.on('createChatMessage',safe(message=>serialize(async()=>{
  if(!activeGM()||!enabled())return;
  if(message.flags?.[ID]?.request){await resolveRequest(message);return;}
  if(message.flags?.[ID]||!game.combat?.started)return;
  const event=normalizeMessage(message);
  await clearNimbleDodge(event);
  if((message.flags?.pf2e?.context?.options??[]).includes('ignore-reaction'))return;
  if(game.settings.get(ID,'trackNativeUse'))try{await noteNativeUse(message);}catch(error){ui.notifications.warn(`Reaction use needs review: ${error.message}`);}
  await processEvent(event);

})));
Hooks.on('updateChatMessage',safe((message,change)=>{
  if(!activeGM()||!enabled()||message.flags?.[ID]||!change.flags?.pf2e)return;
  return serialize(async()=>{
    const event=normalizeMessage(message);
    await clearNimbleDodge(event);
    await processEvent(event);
  });
}));
async function clearNimbleDodge(event){
  if(event.kind!=='attack'||!event.target)return;
  for(const effect of items(event.target)){
    const flags=effect.flags?.[ID];
    if(flags?.nimbleDodge&&(!flags.targetUuid||flags.targetUuid===event.targetToken?.uuid)&&
      (!flags.activatedAt||!event.message?.timestamp||event.message.timestamp>=flags.activatedAt))await effect.delete();
  }
}
// The attack may never come: the effect then ends with its duration or with the fight. deleteItem switches the AC option off.
async function endNimbleDodge(combat,every=false){
  for(const c of combat.combatants)for(const effect of items(c.actor))
    if(effect.flags?.[ID]?.nimbleDodge&&(every||effect.isExpired))await effect.delete();
}
// A prompt can only be answered in the turn it was made for. This changes the shown card, not the message.
function updateButtons(root,card){
  const combat=game.combats.get(card.combatId),stale=!combat?.started||card.turn!==turnKey(combat);
  const canMute=game.user.isGM||combat?.combatants.get(card.combatantId)?.actor?.isOwner;
  root.querySelectorAll('[data-mrx-use], [data-mrx-mute], [data-mrx-pass]').forEach(button=>{
    const {mrxUse,mrxMute}=button.dataset;
    button.disabled=Boolean(stale||card.mutedEntries?.[mrxUse??mrxMute]||mrxMute!==undefined&&!canMute);
    button.title=stale?'This reaction opportunity has expired.':'';
  });
}
function updateShownPrompts(){
  for(const pass of document.querySelectorAll('[data-mrx-pass]')){
    const root=pass.closest('[data-message-id]'),card=game.messages.get(root?.dataset.messageId)?.flags?.[ID]?.prompt;
    if(card)updateButtons(root,card);
  }
}
Hooks.on('updateCombat',(_combat,change)=>{if(game.mrx?.enabled&&['turn','round'].some(k=>Object.hasOwn(change,k)))updateShownPrompts();});
Hooks.on('deleteCombat',()=>{if(game.mrx?.enabled)updateShownPrompts();});
Hooks.on('renderChatMessageHTML',(message,html)=>{
  const root=html instanceof HTMLElement?html:html?.[0];if(!root)return;
  const request=message.flags?.[ID]?.request;
  if(request?.promptId&&!message.flags[ID].resolved){
    root.hidden=true;
    return;
  }
  root.querySelectorAll('[data-mrx-undo]').forEach(button=>{
    const receipt=message.flags?.[ID]?.receipt,combat=game.combats.get(receipt?.combatId);
    if(!game.user.isGM||!receipt||receipt.undone){button.remove();return;}
    button.disabled=!combat?.started||receipt.turn!==turnKey(combat);
    button.addEventListener('click',safe(async()=>{button.disabled=true;try{await requestUndo(message.id);}catch(error){button.disabled=false;throw error;}}));
  });
  const card=message.flags?.[ID]?.prompt;
  const name=game.user.isGM&&card?.targetUuid?fromUuidSync(card.targetUuid)?.name:null;
  if(name)root.querySelectorAll('[data-mrx-name]').forEach(e=>{e.textContent=name;});
  root.querySelectorAll('[data-mrx-use]').forEach(button=>button.addEventListener('click',safe(async()=>{
    if(!enabled())return;
    const c=game.combats.get(card?.combatId)?.combatants.get(card?.combatantId);
    if(!c?.actor?.isOwner&&!game.user.isGM)return;
    button.disabled=true;try{await requestUse(message.id,Number(button.dataset.mrxUse));}finally{button.disabled=false;}
  })));
  const combat=game.combats.get(card?.combatId);
  root.querySelectorAll('[data-mrx-mute]').forEach(button=>{
    const index=Number(button.dataset.mrxMute);
    if(card?.mutedEntries?.[index]){
      button.textContent=game.i18n.localize('MRX.Muted');
    }
    button.addEventListener('click',safe(async()=>{
      const rounds=await foundry.applications.api.DialogV2.wait({
        window:{title:game.i18n.localize('MRX.MutePrompts')},
        content:`<label>${escape(game.i18n.localize('MRX.MuteRounds'))} <input name="rounds" type="number" min="1" max="99" step="1" value="3" required></label>`,
        buttons:[{action:'mute',label:game.i18n.localize('MRX.MutePrompts'),callback:(_event,choice)=>{
          const input=choice.form.elements.rounds;
          if(!input.reportValidity())throw Error(game.i18n.localize('MRX.InvalidMuteRounds'));
          return input.valueAsNumber;
        }},{action:'cancel',label:game.i18n.localize('Cancel'),callback:()=>null}],
        rejectClose:false
      });
      if(Number.isInteger(rounds))await requestUse(message.id,index,false,rounds);
    }));
  });
  if(card?.used||card?.passed)root.querySelectorAll('[data-mrx-use], [data-mrx-mute], [data-mrx-pass]').forEach(b=>b.remove());
  const passButton=root.querySelector('[data-mrx-pass]');
  if(!card?.used&&!card?.passed)passButton?.addEventListener('click',safe(async()=>{await requestUse(message.id,0,true);}));
  if(card)updateButtons(root,card);
  root.querySelectorAll('[data-uuid]').forEach(a=>{if(a.classList.contains('content-link')||a.classList.contains('mrx-ability'))a.addEventListener('click',safe(async()=>{const item=await fromUuid(a.dataset.uuid);item?.sheet?.render({force:true});}));});
});
Hooks.on('targetToken',safe(targeted));
Hooks.on('preMoveToken',(_token,_movement,operation)=>{
  if(game.mrx?.enabled&&game.mrx.skipMovement)operation.mrxSkip=true;
});
Hooks.on('moveToken',safe((token,movement,operation)=>{
  if(!activeGM()||!enabled()||!game.combat?.started||token.parent?.id!==canvas.scene?.id)return;
  const event=tokenMovementEvent(token,movement,operation,canvas.grid);
  if(event)return queueEvent(event);
}));
Hooks.on('createItem',safe(async item=>{
  if(!activeGM()||!enabled()||!item.actor||item.flags?.[ID]?.indicator)return;
  // pf2e-thaum-vuln applies Amulet's Abeyance itself; this module only spends the thaumaturge's reaction.
  void serialize(()=>noteThaumAbeyance(item,{activeGM,consume,turnKey,setting:key=>game.settings.get(ID,key)}));
  if(item.type==='condition'&&['unconscious','dead'].includes(slug(item)))await endEatFire(item.actor);
  if(item.type==='condition'&&slug(item)==='dead')return queueEvent({id:`death:${item.uuid}`,kind:'death',actor:item.actor,token:item.actor.getActiveTokens?.()[0]?.document,item});
  if(item.type==='condition')return queueEvent({id:`condition:${item.uuid}:${item.value??item.system?.value?.value}`,kind:'condition',actor:item.actor,token:item.actor.getActiveTokens?.()[0]?.document,condition:slug(item),item});
  if(slug(item)==='effect-raise-a-shield')return queueEvent({id:`effect:${item.uuid}`,kind:'effect',actor:item.actor,token:item.actor.getActiveTokens?.()[0]?.document,effect:slug(item),item});
}));
Hooks.on('updateItem',safe((item,change)=>{
  if(!activeGM()||!enabled()||item.type!=='condition'||!item.actor)return;
  if(change['system.value.value']===undefined&&change.system?.value?.value===undefined)return;
  return queueEvent({id:`condition:${item.uuid}:${item.value??item.system?.value?.value}`,kind:'condition',actor:item.actor,token:item.actor.getActiveTokens?.()[0]?.document,condition:slug(item),item});
}));
Hooks.on('renderActorSheet',renderRecall);
Hooks.on('chatMessage',(chatData,message)=>{
  const content=typeof chatData?.content==='string'?chatData.content:message;
  if(typeof content!=='string')return;
  const text=new DOMParser().parseFromString(content,'text/html').body.textContent.trim();
  if(!/^!mr(?:\s|$)/i.test(text))return;
  const [,command='home',action='export']=text.toLowerCase().split(/\s+/);
  void safe(async()=>{
    if(['spend','restore'].includes(command))return manualReaction(command);
    if(command==='share-life')return requestShareLife();
    if(command==='debug'){
      if(!game.user.isGM)return;
      if(action==='export')exportDiagnostics();
      else if(action==='clear')diagnostics.splice(0);
      else if(['on','off'].includes(action))await game.settings.set(ID,'debugLogging',action==='on');
      return;
    }
    if(command==='manager'&&game.user.isGM)game.mrx.manager();else game.mrx.home();
  })();
  return false;
});

Hooks.on('deleteItem',safe(async item=>{if(activeGM()&&enabled()&&item.actor&&item.type==='effect'&&item.flags?.[ID]?.eatFire)await endEatFire(item.actor);}));
Hooks.on('deleteItem',safe(async item=>{if(activeGM()&&item.actor&&item.flags?.[ID]?.nimbleDodge)await item.actor.update({'flags.pf2e.rollOptions.ac.nimble-dodge':false});}));
Hooks.on('updateWorldTime',safe(async()=>{if(!activeGM()||!enabled()||game.combat?.started)return;for(const actor of game.actors??[])if(items(actor).some(i=>i.flags?.[ID]?.eatFire?.at<=game.time.worldTime))await endEatFire(actor);}));
