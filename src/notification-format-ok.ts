import { formatNameId } from './display/dock-state.ts';
import { formatFiniteNumberAsSent } from './display/helpers.ts';
import { jumpArrivalLawLines } from './display/local-laws.ts';
import {
  appendFact,
  autoDockDetails,
  detailPreview,
  exactIntegerDigits,
  factAlreadyShown,
  finiteNumber,
  firstLine,
  headlinePreview,
  isRecord,
  type NormalizedNotification,
  type NotificationPreview,
  nonEmptyString,
  type PairLeaf,
  type PreviewHandler,
  previewId,
  previewToken,
  type ResolvedPreviewOptions,
  safeScalar,
  textHasFact,
  truncate,
} from './notification-format-kernel.ts';
import { fleetDockIdentity, previewFleetDock, typedMoveByType } from './notification-format-move.ts';

/** True only for a strength-specific token, not a bare digit (duration ticks in message). */
function headlineShowsCloakStrength(headline: string, strength: number): boolean {
  return new RegExp(`(?:strength\\s+|cloak_strength=)${strength}(?!\\d)`).test(headline);
}

function previewCloak(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const strength = finiteNumber(data.cloak_strength);
  const fallback =
    data.enabled === true
      ? strength !== undefined
        ? `Cloak engaged (strength ${strength})`
        : 'Cloak engaged'
      : data.enabled === false
        ? 'Cloak disengaged'
        : 'Cloak state changed';

  const headline = messageLine || fallback;
  const details: string[] = [];
  if (strength !== undefined && !headlineShowsCloakStrength(headline, strength)) {
    details.push(`strength ${strength}`);
  }
  details.push(...autoDockDetails(data));

  const preview = details.length
    ? detailPreview('CLOAK', headline, details, options)
    : headlinePreview('CLOAK', headline, options);
  return {
    ...preview,
    severity: data.enabled === false ? 'warning' : data.enabled === true ? 'info' : 'neutral',
  };
}

const OK_ARRIVAL_LABELS: Readonly<Record<string, string>> = {
  arrived: 'Arrived',
  jumped: 'Jumped',
  pathfinder_arrival: 'Pathfinder arrival',
};

/** Finite numbers and bigints, including 0. No string coercion. */
function arrivalCountText(value: unknown): string | undefined {
  const digits = exactIntegerDigits(value);
  if (digits !== undefined) return digits;
  if (finiteNumber(value) !== undefined) return String(value);
  return undefined;
}

/**
 * `xp_gained` plus jump scalars. A skill already named by the map is not repeated
 * from `navigation_xp`, `exploration_xp`, or `piloting_xp`.
 */
function arrivalXpText(data: Record<string, unknown>): string | undefined {
  const parts: Array<{ skill: string; text: string; sort: number }> = [];
  const covered = new Set<string>();
  if (isRecord(data.xp_gained)) {
    for (const [key, count] of Object.entries(data.xp_gained)) {
      const text = arrivalCountText(count);
      if (nonEmptyString(key) === undefined || text === undefined) continue;
      const skill = key.trim();
      const sort = typeof count === 'number' ? count : Number(count);
      parts.push({
        skill,
        text: `${skill}×${text}`,
        sort: finiteNumber(sort) ?? Number.NEGATIVE_INFINITY,
      });
      covered.add(skill);
    }
  }
  const scalars: Array<[string, unknown]> = [
    ['navigation', data.navigation_xp],
    ['exploration', data.exploration_xp],
    ['piloting', data.piloting_xp],
  ];
  for (const [skill, value] of scalars) {
    if (covered.has(skill)) continue;
    const text = arrivalCountText(value);
    if (text === undefined) continue;
    const sort = typeof value === 'number' ? value : Number(value);
    parts.push({
      skill,
      text: `${skill}×${text}`,
      sort: finiteNumber(sort) ?? Number.NEGATIVE_INFINITY,
    });
  }
  if (!parts.length) return undefined;
  parts.sort((left, right) => right.sort - left.sort || left.skill.localeCompare(right.skill));
  return parts.map((part) => part.text).join(', ');
}

/** `poi` is the POI name on arrived and the POI id on jumped / pathfinder_arrival. */
function arrivalFactParts(data: Record<string, unknown>): string[] {
  const parts: string[] = [];
  const system = formatNameId(nonEmptyString(data.system), nonEmptyString(data.system_id));
  if (system) parts.push(`system ${system}`);
  const poi = formatNameId(nonEmptyString(data.poi), nonEmptyString(data.poi_id));
  if (poi) parts.push(`POI ${poi}`);
  const fromSystem = nonEmptyString(data.from_system);
  if (fromSystem) parts.push(`from ${fromSystem}`);
  const xp = arrivalXpText(data);
  if (xp) parts.push(`XP ${xp}`);
  return parts;
}

function fitArrivalHeadline(lead: string, facts: string, max: number): string {
  const suffix = ` — ${facts}`;
  if (`${lead}${suffix}`.length <= max) return `${lead}${suffix}`;
  const budget = max - suffix.length;
  if (budget <= 1) return facts;
  return `${lead.slice(0, budget - 1)}…${suffix}`;
}

function transitDestinationId(data: Record<string, unknown>): string | undefined {
  const destination = safeScalar(data.destination);
  return destination !== undefined ? String(destination) : undefined;
}

/** Transit-start ok label. An omitted destination_name keeps the id. */
function transitDestinationLabel(data: Record<string, unknown>): string | undefined {
  const id = transitDestinationId(data);
  const name = previewId(data.destination_name);
  if (name === undefined) return id;
  return formatNameId(name, id);
}

/** Beside an existing message. Do not rewrite a message that already contains the name. */
function transitDestinationDetail(headline: string, data: Record<string, unknown>): string | undefined {
  const id = transitDestinationId(data);
  const name = previewId(data.destination_name);
  if (name === undefined) {
    if (id !== undefined && !factAlreadyShown(headline, id)) return `→ ${id}`;
    return undefined;
  }
  const nameShown = textHasFact(headline, name);
  if (id === undefined || id === name) return nameShown ? undefined : `→ ${name}`;
  const idShown = textHasFact(headline, id);
  if (nameShown && idShown) return undefined;
  if (nameShown) return `→ ${id}`;
  if (idShown) return `→ ${name}`;
  const label = formatNameId(name, id);
  return label !== undefined ? `→ ${label}` : undefined;
}

function arrivalOkHeadline(
  action: string,
  data: Record<string, unknown>,
  messageLine: string,
  options: ResolvedPreviewOptions,
): string {
  const label = OK_ARRIVAL_LABELS[action] ?? 'Arrived';
  const facts = arrivalFactParts(data);
  const factLine = facts.join('; ');
  if (!messageLine) return factLine ? `${label}; ${factLine}` : label;
  const missing = facts.filter((part) => !textHasFact(messageLine, part));
  if (!missing.length) return messageLine;
  const lead = messageLine.replace(/\.+$/, '').trim();
  if (!lead) return factLine ? `${label}; ${factLine}` : label;
  return fitArrivalHeadline(lead, missing.join('; '), options.maxLineLength);
}

function artilleryHitId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return nonEmptyString(value.split(/\r?\n/, 1)[0] ?? '');
}

/** Integer as sent, including 0. Floats and non-numeric values are omitted. */
function artilleryHitDamage(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isInteger(value)) return String(value);
  return undefined;
}

function artilleryHitFacts(data: Record<string, unknown>): string[] {
  const facts: string[] = [];
  const stationId = artilleryHitId(data.station_id);
  if (stationId !== undefined) facts.push(`station_id ${stationId}`);
  const poiId = artilleryHitId(data.poi_id);
  if (poiId !== undefined) facts.push(`poi_id ${poiId}`);
  const damage = artilleryHitDamage(data.damage);
  if (damage !== undefined) facts.push(`damage ${damage}`);
  return facts;
}

/** ok data.type artillery_hit omits action. It is a system frame, not a combat copy. */
function previewArtilleryHit(
  data: Record<string, unknown>,
  messageLine: string,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const facts = artilleryHitFacts(data).filter((fact) => !messageLine || !textHasFact(messageLine, fact));
  const factLine = facts.join('; ');
  let headline: string;
  if (!messageLine) {
    headline = factLine ? `Artillery hit; ${factLine}` : 'Artillery hit';
  } else if (!factLine) {
    headline = messageLine;
  } else {
    headline = fitArrivalHeadline(messageLine, factLine, options.maxLineLength);
  }
  return headlinePreview('OK', headline, options);
}

function okMessageLine(data: Record<string, unknown>): string {
  const message = safeScalar(data.message);
  return message !== undefined ? firstLine(String(message)) : '';
}

function finishOkPreview(
  tag: string,
  headline: string,
  details: string[],
  options: ResolvedPreviewOptions,
): NotificationPreview {
  if (!headline) headline = 'OK';
  return details.length ? detailPreview(tag, headline, details, options) : headlinePreview(tag, headline, options);
}

function previewOkFleetTransit(verb: string, withBearing: boolean): PreviewHandler {
  return (data, _notification, options) => {
    const details: string[] = [];
    let headline = okMessageLine(data);
    const arrival = safeScalar(data.arrival_tick);
    if (!headline) {
      const parts = [verb];
      const destination = transitDestinationLabel(data);
      if (destination !== undefined) parts.push(`→ ${destination}`);
      if (arrival !== undefined) parts.push(`(arrival tick ${arrival})`);
      headline = parts.join(' ');
    } else {
      const destination = transitDestinationDetail(headline, data);
      if (destination !== undefined) details.push(destination);
      if (arrival !== undefined && !factAlreadyShown(headline, String(arrival))) {
        details.push(`arrival tick ${arrival}`);
      }
    }
    if (withBearing) {
      const bearing = formatFiniteNumberAsSent(data.bearing);
      if (bearing !== undefined) details.push(`bearing ${bearing}`);
    }
    return finishOkPreview('FLEET', headline, details, options);
  };
}

function previewOkFleetRedirect(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const headline = okMessageLine(data) || 'Fleet pathfinder redirect';
  const details: string[] = [];
  const bearing = formatFiniteNumberAsSent(data.bearing);
  if (bearing !== undefined) details.push(`bearing ${bearing}`);
  return finishOkPreview('FLEET', headline, details, options);
}

function previewOkArrivalAction(action: string, withLaws: boolean): PreviewHandler {
  return (data, _notification, options) => {
    const headline = arrivalOkHeadline(action, data, okMessageLine(data), options);
    const preview = finishOkPreview('OK', headline, [], options);
    if (!withLaws) return preview;
    const lawLines = jumpArrivalLawLines(data)
      .map((line) => truncate(line, options))
      .filter((line) => line.length > 0);
    if (lawLines.length === 0) return preview;
    return { ...preview, details: [...preview.details, ...lawLines] };
  };
}

function previewOk(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const action = previewToken(data.action);
  let headline = okMessageLine(data);
  const details: string[] = [];
  if (!headline) {
    headline = action ? String(safeScalar(data.action)) : 'OK';
  }
  const identity = fleetDockIdentity(data);
  appendFact(headline, details, identity);
  if (action === 'travel' || action === 'jump') {
    const destination = transitDestinationDetail(headline, data);
    if (destination !== undefined) details.push(destination);
    if (action === 'jump') {
      const fuel = formatFiniteNumberAsSent(data.fuel);
      if (fuel !== undefined) appendFact(headline, details, `fuel ${fuel}`);
    }
  } else {
    const destination = safeScalar(data.destination);
    if (destination !== undefined && !factAlreadyShown(headline, String(destination))) {
      details.push(`→ ${destination}`);
    }
  }
  return finishOkPreview('OK', headline, details, options);
}

function renderFleetLifecycle(
  data: Record<string, unknown>,
  options: ResolvedPreviewOptions,
  fallback: string,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const headline = messageLine || fallback;

  const details: string[] = [];
  const leader = safeScalar(data.new_leader);
  if (leader !== undefined && !factAlreadyShown(headline, String(leader))) details.push(`leader ${leader}`);
  const member = safeScalar(data.player_name);
  if (member !== undefined) appendFact(headline, details, String(member));

  return details.length
    ? detailPreview('FLEET', headline, details, options)
    : headlinePreview('FLEET', headline, options);
}

function previewFleet(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const action = previewToken(data.action);
  const fallback = action ? `Fleet ${action}` : 'Fleet update';
  return renderFleetLifecycle(data, options, fallback);
}

function pairActionLeaf(msgType: 'ok' | 'fleet', action: string, handler: PreviewHandler): PairLeaf {
  return {
    msgType,
    field: 'action',
    when: (data) => previewToken(data.action) === action,
    handler,
  };
}

// type=artillery_hit wins before any action, including fleet_dock.
export const okPairLeaves: readonly PairLeaf[] = [
  {
    msgType: 'ok',
    field: 'type',
    when: (data) => previewToken(data.type) === 'artillery_hit',
    handler: (data, _notification, options) => previewArtilleryHit(data, okMessageLine(data), options),
  },
  pairActionLeaf('ok', 'fleet_dock', previewFleetDock),
  pairActionLeaf('ok', 'fleet_undock', (data, _notification, options) =>
    finishOkPreview('FLEET', okMessageLine(data) || 'Fleet undocked', [], options),
  ),
  pairActionLeaf('ok', 'fleet_travel', previewOkFleetTransit('Fleet traveling', false)),
  pairActionLeaf('ok', 'fleet_jump', previewOkFleetTransit('Fleet jumping', true)),
  pairActionLeaf('ok', 'fleet_pathfinder_redirect', previewOkFleetRedirect),
  pairActionLeaf('ok', 'arrived', previewOkArrivalAction('arrived', false)),
  pairActionLeaf('ok', 'jumped', previewOkArrivalAction('jumped', true)),
  pairActionLeaf('ok', 'pathfinder_arrival', previewOkArrivalAction('pathfinder_arrival', true)),
];

export const fleetPairLeaves: readonly PairLeaf[] = [
  pairActionLeaf('fleet', 'fleet_leader_promoted', (data, _notification, options) => {
    const leader = safeScalar(data.new_leader);
    const fallback = leader !== undefined ? `Fleet leadership passed to ${leader}` : 'Fleet leadership changed';
    return renderFleetLifecycle(data, options, fallback);
  }),
  pairActionLeaf('fleet', 'fleet_disbanded', (data, _notification, options) =>
    renderFleetLifecycle(data, options, 'Fleet disbanded'),
  ),
  pairActionLeaf('fleet', 'fleet_member_died', (data, _notification, options) => {
    const name = safeScalar(data.player_name);
    const fallback =
      name !== undefined ? `${name} was destroyed and has left the fleet` : 'A fleet member was destroyed';
    return renderFleetLifecycle(data, options, fallback);
  }),
];

type TagColor = 'green' | 'green-bright' | 'red' | 'red-bright' | 'yellow' | 'cyan' | 'blue' | 'magenta';

export const tagColors: Readonly<Record<string, TagColor>> = {
  OK: 'green',
  FLEET: 'magenta',
  WARP: 'yellow',
  STRANDED: 'red-bright',
  TRANSIT: 'green',
  CLOAK: 'yellow',
};

export const byType: Readonly<Record<string, PreviewHandler>> = {
  ...typedMoveByType,
  fleet_dock: previewFleetDock,

  cloak: previewCloak,
  // msg_type=fleet action=fleet_disbanded is not msg_type=fleet_disbanded;
  // msg_type=ok action=fleet_dock is not msg_type=fleet_dock. Keep all four keys distinct.
  fleet: previewFleet,
  ok: previewOk,
};
