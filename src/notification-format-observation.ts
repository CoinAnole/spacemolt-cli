import { formatCreatureBrandSuffix } from './display/creatures.ts';
import {
  finiteNumber,
  firstLine,
  formatOfflineCollapsedText,
  formatShipCountsLine,
  type NormalizedNotification,
  type NotificationPreview,
  type PreviewHandler,
  type ResolvedPreviewOptions,
  records,
  type TagColor,
  truncate,
} from './notification-format-kernel.ts';

const OBSERVATION_IDENTITY_LIMIT = 3;

type ObservationIdentityDomain =
  | 'nearby player'
  | 'pirate'
  | 'empire NPC'
  | 'creature'
  | 'cloaked contact'
  | 'arena NPC'
  | 'prize'
  | 'repeater';

function observationText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = firstLine(value);
  if (!text || /NaN|Infinity|\[object Object\]|undefined/.test(text)) return undefined;
  return text;
}

function observationRatioSuffix(label: string, current: unknown, max: unknown): string {
  const n = finiteNumber(current);
  if (n === undefined) return '';
  const cap = finiteNumber(max);
  return cap === undefined ? ` ${label} ${n}` : ` ${label} ${n}/${cap}`;
}

function observationIdentity(record: Record<string, unknown>, domain: ObservationIdentityDomain): string {
  const nameKeys =
    domain === 'nearby player' || domain === 'cloaked contact'
      ? (['username', 'name', 'ship_name'] as const)
      : domain === 'creature'
        ? (['name', 'species'] as const)
        : domain === 'prize'
          ? (['ship_name', 'name'] as const)
          : domain === 'repeater'
            ? (['name'] as const)
            : (['name', 'ship_name'] as const);
  const idKeys =
    domain === 'nearby player'
      ? (['player_id', 'id'] as const)
      : domain === 'pirate'
        ? (['pirate_id', 'id'] as const)
        : domain === 'empire NPC' || domain === 'arena NPC'
          ? (['npc_id', 'id'] as const)
          : domain === 'creature'
            ? (['creature_id', 'id'] as const)
            : domain === 'prize'
              ? (['prize_id', 'id'] as const)
              : domain === 'repeater'
                ? (['repeater_id'] as const)
                : (['target_id', 'player_id', 'id'] as const);
  const name = nameKeys.map((key) => observationText(record[key])).find(Boolean);
  const id = idKeys.map((key) => observationText(record[key])).find(Boolean);
  let identity = name && id && name !== id ? `${name} [${id}]` : (name ?? id ?? domain);
  if (domain === 'creature') identity += formatCreatureBrandSuffix(record);

  if (domain === 'pirate') {
    const crew = observationText(record.faction_name) ?? observationText(record.faction);
    if (crew) identity += ` (${crew})`;
  }
  if (domain === 'arena NPC') {
    const hull = finiteNumber(record.hull);
    identity += observationRatioSuffix('hull', record.hull, record.max_hull);
    if (hull !== 0) identity += observationRatioSuffix('sh', record.shield, record.max_shield);
    if (hull === 0) identity += ' knocked out';
    if (record.flees === true) identity += ' flees';
  }
  if (domain === 'prize') {
    const status = observationText(record.status);
    if (status) identity += ` (${status})`;
  }
  return identity;
}

function observationDepartures(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(observationText).filter((entry): entry is string => entry !== undefined);
}

function observationDomainDetail(
  label: string,
  domain: ObservationIdentityDomain,
  changed: Array<Record<string, unknown>>,
  departed: string[],
  options: ResolvedPreviewOptions,
): string | undefined {
  if (!changed.length && !departed.length) return undefined;

  let remainingIdentitySlots = OBSERVATION_IDENTITY_LIMIT;
  let shownIdentities = 0;
  const parts: string[] = [];

  if (changed.length) {
    const identities = changed.slice(0, remainingIdentitySlots).map((record) => observationIdentity(record, domain));
    shownIdentities += identities.length;
    remainingIdentitySlots -= identities.length;
    parts.push(`changed ${changed.length}${identities.length ? `: ${identities.join(', ')}` : ''}`);
  }

  if (departed.length) {
    const identities = departed.slice(0, remainingIdentitySlots);
    shownIdentities += identities.length;
    parts.push(`departed ${departed.length}${identities.length ? `: ${identities.join(', ')}` : ''}`);
  }

  const hiddenIdentities = changed.length + departed.length - shownIdentities;
  const detail = `${label} — ${parts.join('; ')}`;
  if (hiddenIdentities <= 0) return truncate(detail, options);

  const more = `; +${hiddenIdentities} more`;
  if (detail.length + more.length <= options.maxLineLength) return `${detail}${more}`;
  if (options.maxLineLength <= more.length + 1) return truncate(`${detail}${more}`, options);
  return `${detail.slice(0, options.maxLineLength - more.length - 1)}…${more}`;
}

const OBSERVATION_RESYNC_SENTENCE = 'This update is the full watch because an earlier observation_update was dropped.';
const OBSERVATION_RESYNC_LISTS =
  'players, prizes, pirates, empire NPCs, creatures, arena NPCs, Repeaters, offline_collapsed, ship_counts, and cloaked contacts.';

/** Non-blank drone_id as sent, including surrounding spaces. Blank and non-strings are omitted. */
function observationDroneId(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

function observationEndedSentence(poi: string, droneId: string | undefined): string {
  if (droneId !== undefined) {
    return `The watch at ${poi} for drone ${droneId} ended because the drone moved away, was recalled, or was lost.`;
  }
  return `The watch at ${poi} ended because you left. Subscribe again.`;
}

function previewObservationUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const resync = data.resync === true;
  const ended = data.ended === true;
  const nearbyChanged = records(data.nearby_changed);
  const nearbyDeparted = observationDepartures(data.nearby_departed);
  const piratesChanged = records(data.pirates_changed);
  const piratesDeparted = observationDepartures(data.pirates_departed);
  const arenaNpcsChanged = records(data.arena_npcs_changed);
  const arenaNpcsDeparted = observationDepartures(data.arena_npcs_departed);
  const empireNpcsChanged = records(data.empire_npcs_changed);
  const empireNpcsDeparted = observationDepartures(data.empire_npcs_departed);
  const creaturesChanged = records(data.creatures_changed);
  const creaturesDeparted = observationDepartures(data.creatures_departed);
  const prizesChanged = records(data.prizes_changed);
  const prizesDeparted = observationDepartures(data.prizes_departed);
  const repeatersChanged = records(data.repeaters_changed);
  const repeatersDeparted = observationDepartures(data.repeaters_departed);
  const cloakedResolved = records(data.cloaked_resolved);
  const cloakedLost = observationDepartures(data.cloaked_lost);

  const changedCount =
    nearbyChanged.length +
    piratesChanged.length +
    arenaNpcsChanged.length +
    empireNpcsChanged.length +
    creaturesChanged.length +
    prizesChanged.length +
    repeatersChanged.length +
    cloakedResolved.length;
  const departedCount =
    nearbyDeparted.length +
    piratesDeparted.length +
    arenaNpcsDeparted.length +
    empireNpcsDeparted.length +
    creaturesDeparted.length +
    prizesDeparted.length +
    repeatersDeparted.length +
    cloakedLost.length;

  const poi = observationText(data.poi_id) ?? 'current POI';
  const system = observationText(data.system_id) ?? 'current system';
  const tick = finiteNumber(data.tick);
  const droneId = observationDroneId(data.drone_id);
  const suffixes: string[] = [];
  if (data.unknown_signature === true) suffixes.push('unknown signature');
  if (typeof data.active_scan === 'boolean') suffixes.push(`active scan: ${data.active_scan}`);
  const suffixText = suffixes.join('; ');
  const tickText = tick === undefined ? '?' : String(tick);
  const place =
    droneId === undefined
      ? `Observation at ${poi} in ${system} (tick ${tickText})`
      : `Observation at ${poi} in ${system} (tick ${tickText}) for drone ${droneId}`;
  const counts = `${changedCount} changed, ${departedCount} departed`;
  const headline = resync
    ? suffixText
      ? `${place}: ${suffixText}`
      : place
    : suffixText
      ? `${place}: ${counts}; ${suffixText}`
      : `${place}: ${counts}`;

  const details: string[] = [];
  if (resync) {
    details.push(truncate(OBSERVATION_RESYNC_SENTENCE, options));
    details.push(truncate(OBSERVATION_RESYNC_LISTS, options));
  }
  if (ended) details.push(truncate(observationEndedSentence(poi, droneId), options));
  if (!resync) {
    details.push(
      ...[
        observationDomainDetail('Nearby players', 'nearby player', nearbyChanged, nearbyDeparted, options),
        observationDomainDetail('Pirates', 'pirate', piratesChanged, piratesDeparted, options),
        observationDomainDetail('Arena NPCs', 'arena NPC', arenaNpcsChanged, arenaNpcsDeparted, options),
        observationDomainDetail('Empire NPCs', 'empire NPC', empireNpcsChanged, empireNpcsDeparted, options),
        observationDomainDetail('Creatures', 'creature', creaturesChanged, creaturesDeparted, options),
        observationDomainDetail('Prizes', 'prize', prizesChanged, prizesDeparted, options),
        observationDomainDetail('Repeaters', 'repeater', repeatersChanged, repeatersDeparted, options),
        observationDomainDetail('Cloaked contacts', 'cloaked contact', cloakedResolved, cloakedLost, options),
      ].filter((detail): detail is string => detail !== undefined),
    );
  }

  const offlineCollapsed = formatOfflineCollapsedText(data.offline_collapsed);
  if (offlineCollapsed !== undefined) details.push(truncate(offlineCollapsed, options));
  const shipCounts = formatShipCountsLine(data.ship_counts);
  if (shipCounts !== undefined) details.push(truncate(shipCounts, options));

  return {
    tag: 'OBSERVATION',
    headline: truncate(headline, options),
    details,
  };
}

export const byType: Readonly<Record<string, PreviewHandler>> = {
  observation_update: previewObservationUpdate,
};

export const tagColors: Readonly<Record<string, TagColor>> = {
  OBSERVATION: 'magenta',
};
