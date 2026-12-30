const suppressedActions = new Set(['step', 'forced', 'displace', 'teleport']);
const corrections = new Set(['config', 'hud', 'paste', 'undo']);

export function tokenMovementEvent(token, movement, operation, grid) {
  if (!token.actor || !grid || operation?.mrxSkip || movement.updateOptions?.mrxSkip ||
      corrections.has(movement.method)) return;

  const waypoints = [movement.origin, ...(movement.passed?.waypoints ?? []), movement.destination];
  const positions = [];
  for (let i = 1; i < waypoints.length; i++) {
    const from = waypoints[i - 1], to = waypoints[i];
    if (suppressedActions.has(to.action) || from.level !== to.level) continue;
    if (from.x === to.x && from.y === to.y && from.elevation === to.elevation) continue;
    positions.push(from);
    if (grid.isGridless) continue;
    const offsets = grid.getDirectPath([from, to]);
    const start = grid.getTopLeftPoint(from);
    for (const offset of offsets.slice(1, -1)) {
      const square = grid.getTopLeftPoint(offset);
      positions.push({...from, x: from.x + square.x - start.x, y: from.y + square.y - start.y});
    }
  }
  if (!positions.length) return;

  const snapshot = position => ({
    actor: token.actor, combatant: token.combatant, uuid: token.uuid,
    _mrxPosition: {width: token.width, height: token.height, ...position}
  });
  const {x,y,elevation,level} = movement.destination;
  return {
    id: `move:${token.uuid}:${movement.id}`,
    movementSegment: JSON.stringify([x,y,elevation,level]),
    kind: 'move', actor: token.actor, token: snapshot(positions[0]),
    movementPath: positions.map(snapshot),
    // Only the last stretch of a move ends it; earlier stretches still have waypoints ahead.
    endToken: movement.pending?.waypoints?.length ? undefined : snapshot({x,y,elevation,level}),
    item: {type: 'action', slug: 'movement', system: {traits: {value: ['move']}}},
    voluntary: true
  };
}
