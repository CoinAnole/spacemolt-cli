import { formatDockStateLine, formatNameId } from './display/dock-state.ts';
import {
  detailPreview,
  firstLine,
  headlinePreview,
  isRecord,
  type NormalizedNotification,
  type NotificationPreview,
  nonEmptyString,
  type PreviewHandler,
  type ResolvedPreviewOptions,
  safeScalar,
} from './notification-format-kernel.ts';

export const UNSOLICITED_MOVE_FALLBACK = {
  emergency_warp_stabilizer: 'Emergency Warp Stabilizer fired',
  passenger_stranded: 'Carrier lost — you were stranded',
  fleet_kicked: 'You were kicked from the fleet',
  fleet_disbanded: 'Fleet disbanded',
  mobile_capital_transit: 'Mobile Capital jumped',
} as const;

export const MOVE_STATUS_HINT = new Set(['passenger_stranded', 'fleet_kicked', 'fleet_disbanded']);

const FLEET_DOCK_NAME_KEYS = ['base', 'base_name', 'station_name', 'name', 'poi_name'] as const;
const FLEET_DOCK_ID_KEYS = ['base_id', 'docked_at', 'station_id'] as const;

const TYPED_MOVE_LOCATION_KEYS = ['system_name', 'poi_name', 'base_id', 'base_name', 'system_id', 'poi_id'] as const;

function firstBagString(bags: Record<string, unknown>[], keys: readonly string[]): string | undefined {
  for (const bag of bags) {
    for (const key of keys) {
      const value = nonEmptyString(bag[key]);
      if (value !== undefined) return value;
    }
  }
  return undefined;
}

export function fleetDockIdentity(data: Record<string, unknown>): string | undefined {
  const bags: Record<string, unknown>[] = [data];
  const result = isRecord(data.result) ? data.result : undefined;
  if (result && isRecord(result.location)) bags.push(result.location);
  if (result) bags.push(result);
  return formatNameId(firstBagString(bags, FLEET_DOCK_NAME_KEYS), firstBagString(bags, FLEET_DOCK_ID_KEYS));
}

/** Only TYPED_MOVE_LOCATION_KEYS, in order, up to limit — loc may be the whole payload. */
function locationScalarDetails(bag: Record<string, unknown>, limit = 4): string[] {
  const bits: string[] = [];
  for (const key of TYPED_MOVE_LOCATION_KEYS) {
    if (bits.length >= limit) break;
    const scalar = safeScalar(bag[key]);
    if (scalar === undefined) continue;
    bits.push(`${key}=${scalar}`);
  }
  return bits;
}

export function previewUnsolicitedMoveTyped(
  tag: string,
  command: keyof typeof UNSOLICITED_MOVE_FALLBACK,
  data: Record<string, unknown>,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const headline = message !== undefined ? firstLine(String(message)) : UNSOLICITED_MOVE_FALLBACK[command];
  const details: string[] = [];
  const loc = isRecord(data.location) ? data.location : data;
  const dockLine = formatDockStateLine(loc);
  if (dockLine) {
    details.push(dockLine);
  } else {
    details.push(...locationScalarDetails(loc));
  }
  if (MOVE_STATUS_HINT.has(command)) details.push('Use: get_status');
  return details.length ? detailPreview(tag, headline, details, options) : headlinePreview(tag, headline, options);
}

export function previewFleetDock(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const identity = fleetDockIdentity(data) ?? (isRecord(data.location) ? fleetDockIdentity(data.location) : undefined);
  const fallback = identity ? `Fleet docked at ${identity}` : 'Fleet docked';
  let headline: string;
  if (message !== undefined) {
    const messageLine = firstLine(String(message));
    if (identity && !messageLine.includes(identity)) {
      const lead = messageLine.replace(/\.+$/, '').trim();
      const suffix = ` — ${identity}`;
      const budget = options.maxLineLength - suffix.length;
      if (budget <= 1) {
        headline = identity;
      } else if (lead.length <= budget) {
        headline = `${lead}${suffix}`;
      } else {
        headline = `${lead.slice(0, budget - 1)}…${suffix}`;
      }
    } else {
      headline = messageLine;
    }
  } else {
    headline = fallback;
  }
  return headlinePreview('FLEET', headline, options);
}

export const typedMoveByType = {
  emergency_warp_stabilizer: (data, _notification, options) =>
    previewUnsolicitedMoveTyped('WARP', 'emergency_warp_stabilizer', data, options),
  passenger_stranded: (data, _notification, options) =>
    previewUnsolicitedMoveTyped('STRANDED', 'passenger_stranded', data, options),
  fleet_kicked: (data, _notification, options) => previewUnsolicitedMoveTyped('FLEET', 'fleet_kicked', data, options),
  fleet_disbanded: (data, _notification, options) =>
    previewUnsolicitedMoveTyped('FLEET', 'fleet_disbanded', data, options),
  mobile_capital_transit: (data, _notification, options) =>
    previewUnsolicitedMoveTyped('TRANSIT', 'mobile_capital_transit', data, options),
} satisfies Readonly<Record<string, PreviewHandler>>;
