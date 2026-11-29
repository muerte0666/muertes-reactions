import {ID, escape, items, slug} from './core.js';
import {getEnemyDistance} from './detector-context.js';

export const SHARE_LIFE = 'share-life';
const actionUuid = 'Compendium.pf2e.actionspf2e.Item.MY6z2b4GPhAD2Eoa';
const linkData = effect => effect.flags?.[ID]?.shareLife;
const linkEffects = actor => items(actor).filter(item => item.type === 'effect' && linkData(item));
const activeEffects = actor => linkEffects(actor).filter(effect =>
  !effect.isExpired && linkData(effect).expiresAt > game.time.worldTime
);

export function shareLifeLink(actor, partnerUuid, linkId) {
  for (const effect of activeEffects(actor)) {
    const link = linkData(effect);
    if ((partnerUuid && link.partnerActor !== partnerUuid) || (linkId && link.id !== linkId)) continue;
    const partnerToken = globalThis.fromUuidSync?.(link.partnerToken);
    const partner = partnerToken?.actor;
    if (partner?.uuid !== link.partnerActor) continue;
    if (activeEffects(partner).some(other => {
      const reciprocal = linkData(other);
      return reciprocal.id === link.id && reciprocal.partnerActor === actor.uuid;
    })) return {...link, partnerToken};
  }
  return null;
}

export async function requestShareLife() {
  const [source] = canvas.tokens.controlled;
  const targets = [...game.user.targets];
  if (canvas.tokens.controlled.length !== 1 || targets.length !== 1 || !source.actor || !targets[0].actor ||
      source.actor.uuid === targets[0].actor.uuid) {
    throw Error('Select one drinker’s token and target the other drinker.');
  }
  if (!game.users.activeGM) throw Error('A GM must be connected to create the Share Life link.');
  return ChatMessage.create({
    content: '<p>Share Life link requested.</p>',
    whisper: [...new Set([game.users.activeGM.id, game.user.id])],
    flags: {[ID]: {request: {shareLife: {source: source.document.uuid, target: targets[0].document.uuid}}}}
  });
}

export async function createShareLifeLink({source, target}, user) {
  if (typeof source !== 'string' || typeof target !== 'string') throw Error('Invalid Share Life tokens.');
  const [first, second] = await Promise.all([fromUuid(source), fromUuid(target)]);
  if (first?.documentName !== 'Token' || second?.documentName !== 'Token' ||
      first.parent !== second.parent || !first.actor || !second.actor || first.actor.uuid === second.actor.uuid) {
    throw Error('Share Life requires two different creatures on the same scene.');
  }
  if (!user || !first.actor.testUserPermission(user, 'OWNER')) throw Error('You do not own the selected drinker.');
  if ([first, second].some(token => shareLifeLink(token.actor))) {
    throw Error('A drinker already has an active Share Life link. Remove its effect to end it early.');
  }
  if (!await fromUuid(actionUuid)) throw Error('The PF2e Share Life reaction could not be loaded.');

  const id = foundry.utils.randomID();
  const now = game.time.worldTime;
  const created = [];
  try {
    for (const [drinker, partner] of [[first, second], [second, first]]) {
      for (const effect of linkEffects(drinker.actor)) await effect.delete();
      const hasReaction = items(drinker.actor).some(item => slug(item) === SHARE_LIFE && item.type === 'action');
      const [effect] = await drinker.actor.createEmbeddedDocuments('Item', [{
        type: 'effect',
        name: `Share Life (Linked to ${partner.name})`,
        img: 'icons/magic/life/crosses-trio-red.webp',
        flags: {[ID]: {shareLife: {id, partnerActor: partner.actor.uuid, partnerToken: partner.uuid, expiresAt: now + 60}}},
        system: {
          slug: 'effect-mrx-share-life',
          duration: {unit: 'minutes', value: 1, expiry: 'turn-start'},
          start: {value: now, initiative: game.combat?.combatant?.initiative ?? null},
          tokenIcon: {show: true},
          rules: hasReaction ? [] : [{key: 'GrantItem', uuid: actionUuid, onDeleteActions: {granter: 'cascade'}}]
        }
      }]);
      if (!effect) throw Error('The Share Life effect could not be created.');
      created.push(effect);
    }
  } catch (error) {
    await Promise.allSettled(created.map(effect => effect.delete()));
    throw error;
  }
  return `<p>${escape(first.name)} and ${escape(second.name)} are linked for 1 minute.</p>`;
}

export function shareLifeInRange(source, target) {
  return getEnemyDistance(source, target) <= 60;
}
