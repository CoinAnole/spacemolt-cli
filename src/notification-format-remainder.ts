import { formatNameId } from './display/dock-state.ts';
import { formatIntegerText } from './display/helpers.ts';
import {
  appendFact,
  damageLabel,
  detailPreview,
  factAlreadyShown,
  finiteNumber,
  firstLine,
  firstSafeScalar,
  headlinePreview,
  isRecord,
  type NormalizedNotification,
  type NotificationPreview,
  nonEmptyString,
  type PreviewHandler,
  positiveFinite,
  previewToken,
  type ResolvedPreviewOptions,
  records,
  safeScalar,
  scalarOr,
  sentPreviewLine,
  type TagColor,
} from './notification-format-kernel.ts';

function previewMiningYield(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const quantity = damageLabel(data.quantity, 0);
  const resource = scalarOr(data.resource_id, 'ore');
  const remaining = data.remaining !== undefined && data.remaining !== null ? safeScalar(data.remaining) : undefined;
  const remainingMsg = remaining !== undefined ? ` (${remaining} remaining at POI)` : '';
  return headlinePreview('MINED', `+${quantity}x ${resource}${remainingMsg}`, options);
}

function previewSkillLevelUp(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview(
    'LEVEL UP',
    `${scalarOr(data.skill_id, 'unknown')} is now level ${damageLabel(data.new_level, 0)}! (+${damageLabel(data.xp_gained, 0)} XP)`,
    options,
  );
}

function previewSkillXpGain(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const xp = data.xp_gained !== undefined && data.xp_gained !== null ? data.xp_gained : data.xp;
  const current = safeScalar(data.current_xp);
  const next = safeScalar(data.next_level_xp);
  const currentLabel = current !== undefined ? String(current) : '?';
  const nextLabel = next !== undefined ? String(next) : '?';
  return headlinePreview(
    'XP',
    `+${damageLabel(xp, 0)} XP in ${scalarOr(data.skill_id, 'unknown')} (${currentLabel}/${nextLabel})`,
    options,
  );
}

function previewPilotlessShip(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return detailPreview(
    'PILOTLESS',
    `${scalarOr(data.player_username, 'unknown')}'s ${scalarOr(data.ship_class, 'ship')} is now pilotless!`,
    [`Vulnerable for ${damageLabel(data.ticks_remaining, 0)} ticks - can be attacked without resistance`],
    options,
  );
}

function previewReconnected(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const details: string[] = [];
  if (data.was_pilotless) {
    details.push(`Ship was pilotless - recovered with ${damageLabel(data.ticks_remaining, 0)} ticks to spare`);
  }
  return detailPreview(
    'RECONNECTED',
    message !== undefined ? firstLine(String(message)) : 'Reconnected',
    details,
    options,
  );
}

function previewVersionInfo(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('VERSION', `Server version: ${scalarOr(data.version, 'unknown')}`, options);
}

function previewQueueCleared(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const reason = safeScalar(data.reason);
  const suffix = reason !== undefined ? `: ${firstLine(String(reason))}` : '';
  return headlinePreview('QUEUE', `Action queue cleared${suffix}`, options);
}

function previewPoiArrival(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const clan = safeScalar(data.clan_tag);
  const tag = clan !== undefined ? `[${clan}] ` : '';
  return headlinePreview(
    'ARRIVAL',
    `${tag}${scalarOr(data.username, 'Someone')} has arrived at ${scalarOr(data.poi_name, 'this POI')}`,
    options,
  );
}

function previewPoiDeparture(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const clan = safeScalar(data.clan_tag);
  const tag = clan !== undefined ? `[${clan}] ` : '';
  return headlinePreview(
    'DEPARTURE',
    `${tag}${scalarOr(data.username, 'Someone')} has departed from ${scalarOr(data.poi_name, 'this POI')}`,
    options,
  );
}

/**
 * One-off push when a freight run passes its deadline (games 0.549+).
 * No formal Notification_shipment_overdue schema — field names assumed from
 * ShippingActiveContract / InspectPackageShipment + OpenAPI shipping prose
 * (shipment, destination, ticks left, late fee). Tolerate partial bags.
 */
function previewShipmentOverdue(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  // Assumed keys (aligned with active-contract OpenAPI names — NOT schema-verified for notifications)
  const shipment = firstSafeScalar(data, ['shipment_id', 'shipment', 'contract_id']);
  const destination = firstSafeScalar(data, ['destination_name', 'destination', 'destination_base_id']);
  // Prefer recovery window (time left after deadline), then deadline delta, then loose aliases
  const ticksLeft =
    finiteNumber(data.ticks_to_recovery_deadline) ??
    finiteNumber(data.ticks_to_deadline) ??
    finiteNumber(data.ticks_left) ??
    finiteNumber(data.ticks_remaining);
  const lateFee = formatIntegerText(data.late_fee_if_delivered_now) ?? formatIntegerText(data.late_fee);

  const parts: string[] = [];
  if (shipment !== undefined) parts.push(`shipment ${shipment}`);
  if (destination !== undefined) parts.push(`→ ${destination}`);
  if (ticksLeft !== undefined) parts.push(`${ticksLeft.toLocaleString()} ticks left`);
  if (lateFee !== undefined) parts.push(`late fee ${lateFee} cr`);

  const message = safeScalar(data.message);
  const headline =
    parts.length > 0
      ? `Overdue: ${parts.join(', ')}`
      : message !== undefined
        ? String(message)
        : 'Freight shipment overdue';

  return {
    ...headlinePreview('FREIGHT OVERDUE', headline, options),
    severity: 'warning',
  };
}

const LOCATION_UPDATE_DETAIL_KEYS = ['poi_name', 'poi_id', 'system_id'] as const;

function previewLocationUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = sentPreviewLine(data.message);
  const headline = message ?? 'Location updated';
  const details: string[] = [];
  for (const key of LOCATION_UPDATE_DETAIL_KEYS) {
    const value = sentPreviewLine(data[key]);
    if (value !== undefined) details.push(`${key}: ${value}`);
  }
  return details.length
    ? detailPreview('LOCATION', headline, details, options)
    : headlinePreview('LOCATION', headline, options);
}

function previewHoldUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const event = nonEmptyString(data.event);
  const verb = event === 'started' ? 'Hold started' : event === 'ended' ? 'Hold ended' : 'Hold update';
  const holder = formatNameId(nonEmptyString(data.holder_name), nonEmptyString(data.holder_id));
  const target = formatNameId(nonEmptyString(data.target_name), nonEmptyString(data.target_id));
  const source = nonEmptyString(data.source);
  const reason = nonEmptyString(data.reason);
  const message = nonEmptyString(data.message);

  const parts: string[] = [];
  if (event && event !== 'started' && event !== 'ended') parts.push(event);
  if (holder && target) parts.push(`${holder} on ${target}`);
  else if (holder) parts.push(holder);
  else if (target) parts.push(target);
  if (source) parts.push(source);
  if (reason) parts.push(reason);

  let headline = parts.length ? `${verb}: ${parts.join(', ')}` : verb;
  if (headline === 'Hold update' && message !== undefined) headline = firstLine(message);

  const details: string[] = [];
  if (message !== undefined && !factAlreadyShown(headline, message)) details.push(firstLine(message));
  const tradeId = nonEmptyString(data.trade_id);
  if (tradeId !== undefined && !factAlreadyShown(headline, tradeId)) details.push(`trade ${tradeId}`);
  const startTick = formatIntegerText(data.start_tick);
  if (startTick !== undefined) appendFact(headline, details, `start tick ${startTick}`);

  const preview = details.length
    ? detailPreview('HOLD', headline, details, options)
    : headlinePreview('HOLD', headline, options);
  return { ...preview, severity: event === 'ended' ? 'info' : 'warning' };
}

function personnelActionHeadline(action: string | undefined, source: string): string {
  if (action === 'treatment') return `${source} treated your crew`;
  if (action === 'transfer') return `${source} transferred personnel`;
  return 'Personnel update';
}

const PERSONNEL_TRANSFER_COUNTS = [
  ['fit_crew_transferred', 'fit crew'],
  ['fit_marines_transferred', 'fit marines'],
  ['injured_crew_transferred', 'injured crew'],
  ['injured_marines_transferred', 'injured marines'],
  ['injured_crew_swapped', 'injured crew swapped'],
  ['injured_marines_swapped', 'injured marines swapped'],
] as const;

function personnelCountLine(action: string | undefined, data: Record<string, unknown>): string | undefined {
  const parts: string[] = [];
  if (action === 'treatment') {
    const crew = positiveFinite(data.crew_treated);
    if (crew !== undefined) parts.push(`${crew} crew treated`);
    const marines = positiveFinite(data.marines_treated);
    if (marines !== undefined) parts.push(`${marines} marines treated`);
  } else if (action === 'transfer') {
    for (const [key, label] of PERSONNEL_TRANSFER_COUNTS) {
      const n = positiveFinite(data[key]);
      if (n !== undefined) parts.push(`${n} ${label}`);
    }
  }
  return parts.length ? parts.join(', ') : undefined;
}

function personnelComplementLine(label: string, fit: unknown, capacity: unknown, injured: unknown): string | undefined {
  const fitN = finiteNumber(fit);
  const capN = finiteNumber(capacity);
  if (fitN === undefined || capN === undefined) return undefined;
  const injuredN = positiveFinite(injured);
  return injuredN !== undefined ? `${label} ${fitN}/${capN} fit, ${injuredN} injured` : `${label} ${fitN}/${capN} fit`;
}

function previewPersonnelUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const action = previewToken(data.action);
  const source = nonEmptyString(data.source_username) ?? 'An ally';
  const headline = personnelActionHeadline(action, source);

  const details: string[] = [];
  appendFact(headline, details, personnelCountLine(action, data));

  const personnel = isRecord(data.personnel) ? data.personnel : undefined;
  if (personnel) {
    appendFact(
      headline,
      details,
      personnelComplementLine('crew', personnel.fit_crew, data.crew_capacity, personnel.injured_crew),
    );
    appendFact(
      headline,
      details,
      personnelComplementLine('marines', personnel.fit_marines, data.marine_capacity, personnel.injured_marines),
    );
  }

  const shipId = nonEmptyString(data.ship_id);
  if (details.length === 0 && shipId !== undefined && !factAlreadyShown(headline, shipId)) {
    details.push(`ship ${shipId}`);
  }

  const preview = details.length
    ? detailPreview('PERSONNEL', headline, details, options)
    : headlinePreview('PERSONNEL', headline, options);
  return { ...preview, severity: 'info' };
}

function previewAchievementUnlocked(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const items = records(data.achievements);
  const faction = data.faction === true;

  if (!items.length) {
    const preview = headlinePreview('ACHIEVEMENT', 'Achievement unlocked', options);
    return { ...preview, severity: 'success' };
  }

  const details: string[] = [];
  let headline: string;

  const item = items[0];
  if (items.length === 1 && item) {
    const name = nonEmptyString(item.name);
    if (name !== undefined) {
      headline = faction ? `Faction achievement unlocked: ${name}` : `Achievement unlocked: ${name}`;
    } else {
      headline = 'Achievement unlocked';
      const id = nonEmptyString(item.id);
      if (id !== undefined) details.push(`id ${id}`);
    }
    const points = finiteNumber(item.points);
    if (points !== undefined) appendFact(headline, details, `${points} pts`);
    appendFact(headline, details, nonEmptyString(item.category));
  } else {
    headline = faction ? `${items.length} faction achievements unlocked` : `${items.length} achievements unlocked`;
    const names: string[] = [];
    for (const item of items) {
      const name = nonEmptyString(item.name);
      if (name !== undefined) names.push(name);
    }
    if (names.length) {
      const shown = names.slice(0, 3).join(', ');
      const extra = names.length > 3 ? `, +${names.length - 3} more` : '';
      appendFact(headline, details, `${shown}${extra}`);
    }
  }

  const useLine = faction ? 'Use: get_faction_achievements' : 'Use: get_achievements';
  appendFact(headline, details, useLine);

  const preview = details.length
    ? detailPreview('ACHIEVEMENT', headline, details, options)
    : headlinePreview('ACHIEVEMENT', headline, options);
  return { ...preview, severity: 'success' };
}

function supportActor(data: Record<string, unknown>): string | undefined {
  return nonEmptyString(data.source_username);
}

function signedDelta(value: unknown): string | undefined {
  const n = finiteNumber(value);
  if (n === undefined) return undefined;
  return n >= 0 ? `+${n}` : String(n);
}

function tankPair(now: unknown, max: unknown): string | undefined {
  const nowN = finiteNumber(now);
  const maxN = finiteNumber(max);
  if (nowN === undefined || maxN === undefined) return undefined;
  return `${nowN}/${maxN}`;
}

function supportHeadline(opts: {
  actor: string | undefined;
  verb: 'refueled' | 'repaired';
  delta: string | undefined;
  tank: string | undefined;
  emptyFallback: string;
}): string {
  const { actor, verb, delta, tank, emptyFallback } = opts;
  if (!actor && !delta && !tank) return emptyFallback;
  const subject = actor ?? 'Someone';
  let line = `${subject} ${verb} you`;
  if (delta !== undefined) line += ` ${delta}`;
  if (tank !== undefined) line += ` (${tank})`;
  return line;
}

function previewRefueledBy(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const headline = supportHeadline({
    actor: supportActor(data),
    verb: 'refueled',
    delta: signedDelta(data.fuel),
    tank: tankPair(data.fuel_now, data.fuel_max),
    emptyFallback: 'You were refueled',
  });
  return { ...headlinePreview('REFUEL', headline, options), severity: 'info' };
}

function previewRepairedBy(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const headline = supportHeadline({
    actor: supportActor(data),
    verb: 'repaired',
    delta: signedDelta(data.repaired),
    tank: tankPair(data.hull, data.max_hull),
    emptyFallback: 'You were repaired',
  });
  return { ...headlinePreview('REPAIR', headline, options), severity: 'info' };
}

export const byType: Readonly<Record<string, PreviewHandler>> = {
  mining_yield: previewMiningYield,
  skill_level_up: previewSkillLevelUp,
  skill_xp_gain: previewSkillXpGain,
  pilotless_ship: previewPilotlessShip,
  reconnected: previewReconnected,
  version_info: previewVersionInfo,
  queue_cleared: previewQueueCleared,
  poi_arrival: previewPoiArrival,
  poi_departure: previewPoiDeparture,
  // Freight deadline passed (0.549+); always typed — never null to Policy 5
  shipment_overdue: previewShipmentOverdue,
  // OpenAPI Notification_location_update. First line of message, or Location updated.
  // Details are poi_name, poi_id, and system_id as sent. Coarse type stays system.
  location_update: previewLocationUpdate,
  // OpenAPI Notification_hold_update. source and reason print as sent, including scan and scan_over.
  hold_update: previewHoldUpdate,
  personnel_update: previewPersonnelUpdate,
  achievement_unlocked: previewAchievementUnlocked,
  // 0.599.0 support channel; coarse type is system
  refueled_by: previewRefueledBy,
  repaired_by: previewRepairedBy,
};

export const tagColors: Readonly<Record<string, TagColor>> = {
  MINED: 'green',
  'LEVEL UP': 'green-bright',
  XP: 'cyan',
  PILOTLESS: 'yellow',
  RECONNECTED: 'green',
  VERSION: 'cyan',
  QUEUE: 'yellow',
  ARRIVAL: 'green',
  DEPARTURE: 'yellow',
  'FREIGHT OVERDUE': 'magenta',
  LOCATION: 'magenta',
  HOLD: 'yellow',
  PERSONNEL: 'cyan',
  ACHIEVEMENT: 'green-bright',
  REFUEL: 'cyan',
  REPAIR: 'cyan',
};
