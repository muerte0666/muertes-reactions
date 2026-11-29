import {ID} from './core.js';
export const CONFLICTS=['pf2e-reaction'];
export const findConflicts=modules=>CONFLICTS.filter(id=>modules.get(id)?.active);
export function disabledConfiguration(configuration,conflicts){const next={...configuration,[ID]:true};for(const id of conflicts)if(CONFLICTS.includes(id))next[id]=false;return next;}
export async function resolveConflicts(){
  const conflicts=findConflicts(game.modules);if(!conflicts.length||!game.user.isGM)return conflicts;
  if(game.users.activeGM?.id!==game.user.id){ui.notifications.warn("Muerte's Reactions is waiting for the active GM to disable PF2e Reaction Checker and reload.",{permanent:true});return conflicts;}
  let disabled=false;
  try{
    const key=foundry.applications.sidebar.apps.ModuleManagement.SETTING;
    const next=disabledConfiguration(game.settings.get('core',key),conflicts);
    await game.settings.set('core',key,next);
    const saved=game.settings.get('core',key);disabled=saved[ID]===true&&conflicts.every(id=>saved[id]===false);
  }catch(error){console.error("Muerte's Reactions — conflict",error);}
  const content=disabled?"<p>PF2e Reaction Checker has been disabled for this world. Muerte's Reactions remains enabled.</p><p>Reload all connected clients to complete the switch. Reaction tracking is waiting for that reload.</p>":"<p>The conflicting module could not be disabled. In Manage Modules, disable PF2e Reaction Checker, leave Muerte's Reactions enabled, and reload all clients.</p>";
  ui.notifications.warn(disabled?"PF2e Reaction Checker disabled. Reload to start Muerte's Reactions.":'Module conflict needs GM attention.',{permanent:true});
  await foundry.applications.api.DialogV2.wait({window:{title:"Muerte's Reactions — Module conflict"},content,buttons:[{action:'reload',label:'Reload now',callback:()=>window.location.reload()},{action:'later',label:'Close'}]});
  return conflicts;
}
