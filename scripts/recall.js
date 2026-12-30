import {ID,escape} from './core.js';
const skills={aberration:['occultism'],animal:['nature'],astral:['occultism'],beast:['arcana','nature'],celestial:['religion'],construct:['arcana','crafting'],dragon:['arcana'],dream:['occultism'],elemental:['arcana','nature'],ethereal:['occultism'],fey:['nature'],fiend:['religion'],fungus:['nature'],humanoid:['society'],monitor:['religion'],ooze:['occultism'],plant:['nature'],shade:['religion'],spirit:['occultism'],time:['occultism'],undead:['religion']};
const levelDC=[14,15,16,18,19,20,22,23,24,26,27,28,30,31,32,34,35,36,38,39,40,42,44,46,48,50];
export function recallOptions(actor,{easy=true,veryEasy=true}={}){
  const level=Number(actor.level??actor.system?.details?.level?.value??0),rarity=actor.system?.traits?.rarity;
  const native=actor.identificationDCs;
  const dc=native?.standard?.dc??(level<0?13:levelDC[Math.min(25,level)])+({uncommon:2,rare:5,unique:10}[rarity]??0);
  const ts=actor.system?.traits?.value??[];
  // Prefer the system's own list (it knows about e.g. robots/computers); fall back to the local trait table.
  const known=Array.isArray(native?.skills)&&native.skills.length?native.skills:ts.flatMap(t=>skills[t]??[]);
  const choices=[...new Set(known)].map(skill=>({label:skill,skill,dc}));
  if(easy)choices.push({label:'Applicable broad Lore (confirm applicability)',skill:'lore',dc:native?.lore?.[0]?.dc??dc-2});
  if(veryEasy)choices.push({label:'Applicable specific Lore (confirm applicability)',skill:'lore',dc:native?.lore?.[1]?.dc??dc-5});
  return choices;
}
let warned=false;
export function renderRecall(sheet,html){
  if(!game.user.isGM||!game.settings.get(ID,'recallKnowledge')||sheet.actor?.type!=='npc')return;
  const root=html instanceof HTMLElement?html:html?.[0];if(!root||root.querySelector('.mrx-recall'))return;
  const section=root.querySelector('.recall-knowledge .section-body')??root.querySelector('.recall-knowledge');if(!section){if(!warned){warned=true;console.warn("Muerte's Reactions: the NPC sheet has no Recall Knowledge section; the helpers were not added.");ui.notifications.warn("Muerte's Reactions: Recall Knowledge helpers could not find the NPC sheet section (the sheet layout changed).");}return;}
  if(game.settings.get(ID,'recallHideDefault'))section.querySelectorAll('.identification-skills').forEach(e=>e.hidden=true);
  const wrapper=document.createElement('div');wrapper.className='mrx-recall';
  for(const option of recallOptions(sheet.actor,{easy:game.settings.get(ID,'recallEasyLore'),veryEasy:game.settings.get(ID,'recallVeryEasyLore')})){
    const button=document.createElement('button');button.type='button';button.textContent=`Recall Knowledge: ${option.label} (DC ${option.dc})`;
    button.addEventListener('click',async()=>{
      const content=await foundry.applications.ux.TextEditor.implementation.enrichHTML(`<p>${escape(option.label)}</p>@Check[type:${option.skill}|dc:${option.dc}|traits:secret,action:recall-knowledge]`);
      await ChatMessage.create({content,whisper:game.users.filter(u=>u.isGM).map(u=>u.id),speaker:{alias:'Recall Knowledge'},flags:{[ID]:{recall:true}}});
    });wrapper.append(button);
  }
  section.append(wrapper);
}
