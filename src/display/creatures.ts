export function formatCreatureBrandSuffix(creature: Record<string, unknown>): string {
  const faction = trimmedBrandText(creature.brand_faction);
  const ranch = trimmedBrandText(creature.brand_ranch);
  if (faction && ranch) return ` - brand ${faction}, ${ranch}`;
  if (faction) return ` - brand ${faction}`;
  if (ranch) return ` - brand ${ranch}`;
  return '';
}

/** Non-blank hunt_restrictions strings in sent order. Keeps padding. Undefined when nothing remains. */
export function formatHuntRestrictionList(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
  return items.length > 0 ? items.join(', ') : undefined;
}

export function formatCreatureLine(creature: Record<string, unknown>): string {
  const name = creature.name || creature.creature_id || creature.species || 'Unknown';
  const species = creature.species ? ` (${creature.species})` : '';
  const role = creature.role ? ` - ${creature.role}` : '';
  const hull =
    creature.hull !== undefined || creature.max_hull !== undefined
      ? ` - hull ${creature.hull ?? '?'}/${creature.max_hull ?? '?'}`
      : '';
  const combat = creature.in_combat ? ' - in combat' : '';
  const id = creature.creature_id && creature.creature_id !== name ? ` [${creature.creature_id}]` : '';
  const restrictions = formatHuntRestrictionList(creature.hunt_restrictions);
  const hunt = restrictions === undefined ? '' : ` - hunt ${restrictions}`;
  return `${name}${id}${species}${role}${hull}${combat}${formatCreatureBrandSuffix(creature)}${hunt}`;
}

function trimmedBrandText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text === '' ? undefined : text;
}
