import {ID,VERSION,escape,slug,integer,validatePools,restriction,items,clone} from './core.js';
import {officialCatalog,aonCatalog,referenceCatalog,triggerFamily,actorReactions,scanPacks,validateHomebrew} from './catalog.js';
import {stateOf,correctPool,serialize,saveState,turnKey,settings,activeGM} from './state-service.js';
import {diagnostics,postPrompt,exportDiagnostics} from './engine.js';
const {ApplicationV2,HandlebarsApplicationMixin,DialogV2}=foundry.applications.api;
const base={classes:['mrx-app'],window:{resizable:true},position:{width:960,height:740}};
export const catalogRows=()=>{
  const rows=new Map();
  for(const r of [...officialCatalog,...aonCatalog,...referenceCatalog]){
    const prior=rows.get(r.id)??{};
    rows.set(r.id,{...r,...prior,id:r.id,name:prior.name??r.name,trigger:prior.trigger||r.trigger||'',reference:prior.reference||r.origin==='PF2e Reaction Checker 1.4.3'});
  }
  return [...rows.values()].sort((a,b)=>a.name.localeCompare(b.name));
};
export class ReactionHome extends HandlebarsApplicationMixin(ApplicationV2){
  static DEFAULT_OPTIONS={...base,id:'mrx-home',position:{width:820,height:650},window:{title:"Muerte's Reactions",resizable:true}};
  static PARTS={main:{template:`modules/${ID}/templates/home.hbs`}};
  async _prepareContext(){return {version:VERSION,isGM:game.user.isGM,referenceCount:referenceCatalog.length,officialCount:officialCatalog.length,aonCount:aonCatalog.length,catalogCount:catalogRows().length,status:game.mrx.enabled?'Ready':'Waiting for reload',combatants:game.combat?.combatants?.size??0};}
  _onRender(context,options){super._onRender?.(context,options);this.element.querySelector('[data-mrx-manager]')?.addEventListener('click',()=>new ReactionManager().render({force:true}));this.element.querySelector('[data-mrx-settings]')?.addEventListener('click',()=>game.settings.sheet.render({force:true}));this.element.querySelector('[data-mrx-close]')?.addEventListener('click',()=>this.close());}
}
export class ReactionManager extends HandlebarsApplicationMixin(ApplicationV2){
  static DEFAULT_OPTIONS={...base,id:'mrx-manager',window:{title:"Muerte's Reactions — Manager",resizable:true}};
  static PARTS={main:{template:`modules/${ID}/templates/manager.hbs`}};
  view='combat';search='';
  async _prepareContext(){
    if(!game.user.isGM)throw Error('The Reaction Manager is GM-only.');
    const disabled=game.settings.get(ID,'disabledReactions');
    const rows=catalogRows().filter(r=>`${r.name} ${r.traits??[]} ${r.trigger}`.toLowerCase().includes(this.search.toLowerCase())).map(r=>({...r,enabled:!disabled.includes(r.id),coverage:r.reference?'Reference detector + trigger checks':triggerFamily(r.trigger,r.id)==='review'?'Manual trigger review':'Trigger reminder — confirm requirements'}));
    const combatants=Array.from(game.combat?.combatants??[]).filter(c=>c.actor).map(c=>({id:c.id,name:c.actor.name,pools:stateOf(c).pools.map(p=>({...p,combatantId:c.id})),blocked:restriction(c.actor),reactions:actorReactions(c.actor).map(r=>({id:r.item.id,name:r.name,combatantId:c.id}))}));
    const packScan=game.settings.get(ID,'packScan');
    return {view:this.view,combatView:this.view==='combat',libraryView:this.view==='library',rulesView:this.view==='rules',scanView:this.view==='scan',search:this.search,rows,combatants,catalogCount:catalogRows().length,diagnostics:diagnostics.slice(-10),packCount:packScan.found?.length??0,packErrors:packScan.errors??[],legacyHomebrew:packScan.legacyHomebrew?.length??0,unmatched:(packScan.found??[]).filter(r=>!catalogRows().some(c=>c.id===r.slug)).map(r=>({...r,coverage:'Installed reaction — inspect trigger'}))};
  }
  _onRender(context,options){
    super._onRender?.(context,options);const root=this.element;
    root.querySelectorAll('[data-mrx-tab]').forEach(b=>b.addEventListener('click',()=>{this.view=b.dataset.mrxTab;this.render({force:true});}));
    root.querySelector('[data-mrx-search]')?.addEventListener('change',e=>{this.search=e.target.value;this.render({force:true});});
    root.querySelectorAll('[data-mrx-toggle]').forEach(b=>b.addEventListener('change',async()=>{const set=new Set(game.settings.get(ID,'disabledReactions'));if(b.checked)set.delete(b.dataset.mrxToggle);else set.add(b.dataset.mrxToggle);await game.settings.set(ID,'disabledReactions',[...set]);}));
    root.querySelectorAll('[data-mrx-count]').forEach(b=>b.addEventListener('change',()=>this.run(()=>serialize(()=>correctPool(game.combat.combatants.get(b.dataset.combatant),b.dataset.pool,integer(b.value))))));
    root.querySelectorAll('[data-mrx-actor]').forEach(b=>b.addEventListener('click',()=>this.run(()=>configureActor(game.combat.combatants.get(b.dataset.mrxActor)))));
    root.querySelectorAll('[data-mrx-grant]').forEach(b=>b.addEventListener('click',()=>this.run(()=>grantTemporary(game.combat.combatants.get(b.dataset.mrxGrant)))));
    root.querySelectorAll('[data-mrx-manual]').forEach(b=>b.addEventListener('click',()=>this.run(async()=>{const c=game.combat.combatants.get(b.dataset.combatant),item=c.actor.items.get(b.dataset.mrxManual);await postPrompt({combatant:c,entries:[{item}]},{id:`manual:${foundry.utils.randomID()}`,kind:'manual'});} )));
    root.querySelector('[data-mrx-debug-export]')?.addEventListener('click',exportDiagnostics);
    root.querySelector('[data-mrx-scan]')?.addEventListener('click',()=>this.run(async()=>{ui.notifications.info('Scanning installed item packs…');const result=await scanPacks(game.packs);await game.settings.set(ID,'packScan',{...game.settings.get(ID,'packScan'),...result});ui.notifications.info(`Found ${result.found.length} reactions in ${result.checked} item packs.`);}));
    root.querySelector('[data-mrx-pools]')?.addEventListener('click',()=>this.run(()=>editJSON('World custom reaction pools','customPools',validatePools)));
    root.querySelector('[data-mrx-homebrew]')?.addEventListener('click',()=>this.run(()=>editJSON('Homebrew reaction triggers','homebrew',validateHomebrew)));
    root.querySelector('[data-mrx-export]')?.addEventListener('click',()=>foundry.utils.saveDataToFile(JSON.stringify({version:1,pools:game.settings.get(ID,'customPools'),homebrew:game.settings.get(ID,'homebrew'),disabledReactions:game.settings.get(ID,'disabledReactions')},null,2),'application/json','muertes-reactions-rules.json'));
    root.querySelector('[data-mrx-import]')?.addEventListener('click',()=>this.run(importRules));
    root.querySelector('[data-mrx-migrate]')?.addEventListener('click',()=>this.run(migrateHomebrew));
  }
  async run(task){try{await task();this.render({force:true});}catch(error){ui.notifications.error(error.message);}}
}
async function editJSON(title,key,validator){
  const result=await DialogV2.wait({window:{title},content:`<p>Use the documented schema in the module README. Existing rules are replaced only after validation.</p><textarea name="json" rows="18">${escape(JSON.stringify(game.settings.get(ID,key),null,2))}</textarea>`,buttons:[{action:'save',label:'Save',callback:(_e,b)=>b.form.elements.json.value},{action:'cancel',label:'Cancel',callback:()=>null}],rejectClose:false});
  if(result!==null&&result!==undefined)await game.settings.set(ID,key,validator(JSON.parse(result)));
}
export async function configureActor(c){
  if(!game.user.isGM||!c?.actor)return;
  const config=c.actor.flags?.[ID]?.config??{};
  const result=await DialogV2.wait({window:{title:`Reaction settings — ${c.actor.name}`},content:`<p>Changes apply to the actor. New capacities take effect at the next refresh; use the manager to correct current counts.</p><label>Base general reactions (blank inherits world default)<input type="number" name="base" min="0" max="20" value="${escape(config.base??'')}"></label><label>Before first turn<select name="initial"><option value="inherit">World default</option><option value="allow">Allow general reactions at initiative</option><option value="deny">Wait until first turn</option></select></label><label><input type="checkbox" name="blocked" ${config.blocked?'checked':''}> Block all reactions</label><label>Boundless Reprisals class<select name="boundlessClass"><option value="fighter">Fighter</option><option value="guardian" ${config.boundlessClass==='guardian'?'selected':''}>Guardian</option></select></label><label>Currently ridden mount actor UUID (clear when dismounted)<input name="mount" value="${escape(config.mount??'')}"></label><label>Companion of actor UUID<input name="companionOf" value="${escape(config.companionOf??'')}"></label><label>Actor custom pools (JSON)<textarea name="pools" rows="9">${escape(JSON.stringify(config.pools??[],null,2))}</textarea></label>`,buttons:[{action:'save',label:'Save',callback:(_e,b)=>{const f=b.form.elements;return {base:f.base.value===''?null:integer(f.base.value),initial:f.initial.value,blocked:f.blocked.checked,pools:validatePools(JSON.parse(f.pools.value)),boundlessClass:f.boundlessClass.value,mount:f.mount.value.trim(),companionOf:f.companionOf.value.trim()};}},{action:'cancel',label:'Cancel',callback:()=>null}],rejectClose:false});
  if(result){if(result.initial==='inherit')delete result.initial;await c.actor.setFlag(ID,'config',result);}
}
export async function grantTemporary(c){
  if(!game.user.isGM||!c?.actor)return;
  const result=await DialogV2.wait({window:{title:`Grant a temporary reaction — ${c.actor.name}`},content:'<p>For Drilled Reactions, Preparation, Seasoned Command, and other situational grants. Confirm the source and eligible recipient. This grant expires at the actor’s next turn.</p><label>Source<input name="label" value="Temporary reaction"></label><label>Count<input type="number" min="1" max="20" name="count" value="1"></label><label>Allowed reaction slugs (comma separated)<input name="slugs" placeholder="aid"></label><label>Allowed traits (comma separated)<input name="traits" placeholder="rogue"></label>',buttons:[{action:'grant',label:'Grant',callback:(_e,b)=>{const f=b.form.elements;return {label:f.label.value,count:integer(f.count.value,1),slugs:f.slugs.value.split(',').map(s=>s.trim()).filter(Boolean),traits:f.traits.value.split(',').map(s=>s.trim()).filter(Boolean)};}},{action:'cancel',label:'Cancel',callback:()=>null}],rejectClose:false});
  if(result)await serialize(async()=>{const state=clone(stateOf(c));state.pools.push({...result,id:`temporary-${foundry.utils.randomID()}`,remaining:result.count,refresh:'temporary'});state.revision++;await saveState(c,state);});
}
async function importRules(){
  const text=await DialogV2.wait({window:{title:'Import reaction rules'},content:'<p>Paste an exported rules file. This replaces world custom pools, homebrew triggers and disabled reaction choices after validation.</p><textarea name="json" rows="16"></textarea>',buttons:[{action:'import',label:'Import',callback:(_e,b)=>b.form.elements.json.value},{action:'cancel',label:'Cancel',callback:()=>null}],rejectClose:false});
  if(!text)return;const data=JSON.parse(text),pools=validatePools(data.pools),homebrew=validateHomebrew(data.homebrew);
  if(!Array.isArray(data.disabledReactions)||data.disabledReactions.some(x=>typeof x!=='string'))throw Error('Invalid disabled reaction list.');
  await game.settings.set(ID,'customPools',pools);await game.settings.set(ID,'homebrew',homebrew);await game.settings.set(ID,'disabledReactions',data.disabledReactions);
}
async function migrateHomebrew(){
  const scan=game.settings.get(ID,'packScan');
  const old=scan.legacyHomebrew??[];
  const labels={FailSavingThrow:'You fail a saving throw.',CriticalFailSavingThrow:'You critically fail a saving throw.',EnemyUseManipulateAction:'An enemy uses a manipulate action.',EnemyUseMoveAction:'An enemy moves.',EnemyUseRangedAttack:'An enemy makes a ranged attack.',EnemyCastSpell:'An enemy casts a spell.',EnemyHitsActor:'An enemy hits you with an attack.',EnemyCriticalFailHitsActor:'An enemy critically fails an attack against you.',EnemyCriticalHitsActor:'An enemy critically hits you.',EnemyFailHitsActor:'An enemy misses you.',ActorFailsHit:'You fail an attack roll.',ActorFailsSkillCheck:'You fail a skill check.',YouHPZero:'You are reduced to 0 Hit Points.',AllyHPZero:'An ally is reduced to 0 Hit Points.',EnemyHPZero:'An enemy is reduced to 0 Hit Points.',AllyTakeDamage:'An ally takes damage.',ActorTakeDamage:'You take damage.'};
  const migrated=[];let review=0;
  for(const r of old){const item=await fromUuid(r.uuid);if(!item){review++;continue;}for(const trigger of r.triggers??[]){const text=labels[trigger.name];if(!text){review++;continue;}migrated.push({id:`custom-import-${migrated.length}`,itemSlug:slug(item),trigger:text,range:Number(trigger.reachValue)||undefined,legacyRequirements:r.requirements,legacyOwnerRequirements:r.ownerRequirements,reviewRequired:Boolean(r.requirements?.length||r.ownerRequirements?.length||trigger.reach||trigger.adjacent)});}}
  // Do not enable conversions whose requirements need review.
  const ready=migrated.filter(r=>!r.reviewRequired);
  const existing=game.settings.get(ID,'homebrew');
  await game.settings.set(ID,'homebrew',validateHomebrew([...existing,...ready.filter(r=>!existing.some(e=>e.id===r.id))]));
  await game.settings.set(ID,'packScan',{...scan,legacyConversions:migrated});ui.notifications.info(`Imported ${ready.length} simple legacy rules; ${review+migrated.length-ready.length} require review. Original definitions retained.`);
}
