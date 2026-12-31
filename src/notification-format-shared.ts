import { normalizeCaptorKind } from './display/captor-kind.ts';
import { formatCreatureBrandSuffix } from './display/creatures.ts';
import { formatDockStateLine, formatNameId } from './display/dock-state.ts';
import { activeMissionProgressEntries, isV2MissionsEnvelope } from './display/generic.ts';
import { formatFiniteNumberAsSent, formatIntegerText, hazardLabelParts } from './display/helpers.ts';
import { jumpArrivalLawLines } from './display/local-laws.ts';
import { formatPrizeCaptureSite, prizeFieldText } from './display/prize-location.ts';
import {
  formatMissingMaterialsPreview,
  isMissingMaterialErrorCode,
  parseMissingMaterialRows,
} from './error-details.ts';
import { NON_COMPLETION_ACTION_RESULT_COMMANDS, normalizeActionResultCommand } from './notification-events.ts';
import { formatShipCommissionReceipt } from './ship-commission-receipt.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function exactIntegerDigits(value: unknown): string | undefined {
  return typeof value === 'bigint' ? value.toString() : undefined;
}

function optionalCount(value: unknown): { text: string; one: boolean } | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'bigint') return { text: formatIntegerText(value) as string, one: value === 1n };
  const n = finiteNumber(value);
  if (n === undefined) return undefined;
  return { text: String(n), one: n === 1 };
}

function summaryCount(value: unknown): { text: string; one: boolean } {
  return optionalCount(value) ?? { text: '0', one: false };
}

const DEFAULT_COUNT_MAP_LIMIT = 6;
const DEFAULT_INVENTORY_LIMIT = 6;

/**
 * Format `{ jump: 12, undock: 1 }` as `jump×12, undock×1` (top entries only).
 * Default limit 6 (unified multi-line + table).
 */
export function formatCountMap(value: unknown, limit = DEFAULT_COUNT_MAP_LIMIT): string | undefined {
  const record = isRecord(value) ? value : undefined;
  if (!record) return undefined;
  const entries = Object.entries(record)
    .map(([key, count]) => {
      const n = positiveFinite(count);
      if (!nonEmptyString(key) || n === undefined) return undefined;
      return [key, n] as const;
    })
    .filter((entry): entry is readonly [string, number] => Boolean(entry))
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  if (!entries.length) return undefined;
  const preview = entries
    .slice(0, limit)
    .map(([key, count]) => `${key}×${count}`)
    .join(', ');
  const suffix = entries.length > limit ? `, +${entries.length - limit} more` : '';
  return `${preview}${suffix}`;
}

/** Finite numbers only, including 0 and negatives. No string coercion. */
export function formatOfflineCollapsedText(value: unknown): string | undefined {
  if (finiteNumber(value) === undefined) return undefined;
  return `offline collapsed ${value}`;
}

export function formatShipCountsLine(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value)
    .filter((key) => nonEmptyString(key) !== undefined)
    .sort((a, b) => a.localeCompare(b));
  const pairs: string[] = [];
  for (const key of keys) {
    const count = value[key];
    if (finiteNumber(count) === undefined) continue;
    pairs.push(`${key}=${count}`);
  }
  if (Object.keys(value).length === 0) return 'Ship counts: (cleared)';
  if (pairs.length === 0) return undefined;
  return `Ship counts: ${pairs.join(', ')}`;
}

/** Keys that may nest an item list inside an inventory-like bag. */
const INVENTORY_NEST_KEYS = ['items', 'cargo', 'loot', 'inventory', 'contents', 'looted'] as const;

/** Prefer these fields (in order) for an item row label. */
const INVENTORY_ITEM_ID_KEYS = [
  'item_id',
  'item_name',
  'name',
  'resource_id',
  'module_type_id',
  'module_id',
  'id',
] as const;

/** Prefer these fields (in order) for an item row quantity. */
const INVENTORY_QTY_KEYS = ['quantity', 'count', 'amount', 'qty'] as const;

function inventoryItemLabel(item: Record<string, unknown>): string | undefined {
  for (const key of INVENTORY_ITEM_ID_KEYS) {
    const value = nonEmptyString(item[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

function inventoryItemQuantity(item: Record<string, unknown>): number | undefined {
  for (const key of INVENTORY_QTY_KEYS) {
    const n = finiteNumber(item[key]);
    if (n !== undefined) return n;
  }
  // Module / presence rows without quantity still count as one unit.
  return inventoryItemLabel(item) !== undefined ? 1 : undefined;
}

function pushInventoryEntry(acc: Map<string, number>, key: string | undefined, quantity: number | undefined): void {
  if (!key?.trim() || quantity === undefined || quantity <= 0) return;
  const id = key.trim();
  acc.set(id, (acc.get(id) ?? 0) + quantity);
}

/**
 * Collect inventory-like entries from common API shapes:
 * - count map: `{ ore_iron: 5, credits: 100 }`
 * - item array: `[{ item_id, quantity }, …]`
 * - nested bag: `{ items: […] }`, `{ cargo: […] }`, etc.
 * Nested non-list objects are skipped (never walked into ship/location graphs).
 */
function collectInventoryEntries(value: unknown, acc: Map<string, number>, depth = 0): void {
  if (depth > 2 || value === null || value === undefined) return;

  if (Array.isArray(value)) {
    for (const entry of value) {
      if (!isRecord(entry)) continue;
      pushInventoryEntry(acc, inventoryItemLabel(entry), inventoryItemQuantity(entry));
    }
    return;
  }

  if (!isRecord(value)) return;

  let sawNest = false;
  for (const nestKey of INVENTORY_NEST_KEYS) {
    if (!(nestKey in value)) continue;
    sawNest = true;
    collectInventoryEntries(value[nestKey], acc, depth + 1);
  }
  if (sawNest) {
    // Also pick up scalar co-entries on the same bag (e.g. credits alongside items[]).
    for (const [key, count] of Object.entries(value)) {
      if ((INVENTORY_NEST_KEYS as readonly string[]).includes(key)) continue;
      pushInventoryEntry(acc, key, finiteNumber(count));
    }
    return;
  }

  // Flat count map: only finite positive numeric values.
  for (const [key, count] of Object.entries(value)) {
    pushInventoryEntry(acc, key, finiteNumber(count));
  }
}

/**
 * Compact inventory-style preview (K15) — never full nested JSON.
 *
 * Examples:
 * - `{ ore_iron: 5, credits: 100 }` → `2 items: ore_iron×5, credits×100`
 * - `[{ item_id: 'ore_iron', quantity: 5 }]` → `1 item: ore_iron×5`
 * - large bags truncate with `+N more` after `limit` (default 6)
 *
 * Returns undefined when no inventory-like entries can be extracted.
 */
export function formatInventoryPreview(value: unknown, limit = DEFAULT_INVENTORY_LIMIT): string | undefined {
  const acc = new Map<string, number>();
  collectInventoryEntries(value, acc);
  if (!acc.size) return undefined;

  const entries = [...acc.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  const preview = entries
    .slice(0, limit)
    .map(([key, count]) => `${key}×${count}`)
    .join(', ');
  const suffix = entries.length > limit ? `, +${entries.length - limit} more` : '';
  const total = entries.length;
  const label = total === 1 ? '1 item' : `${total} items`;
  return `${label}: ${preview}${suffix}`;
}

// ── Shared notification preview (Policy 5 ladder + typed handlers) ──────────

export interface NormalizedNotification {
  /** Coarse type string (often equals msgType). */
  type: string;
  /** Dispatch key: `msg_type` if non-empty, else `type`. */
  msgType: string;
  timestamp: unknown;
  data: Record<string, unknown>;
}

/** Optional shared color/severity class for renderers (K14). */
export type NotificationSeverity = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

/** Human-oriented notification preview — no ANSI, no I/O. */
export interface NotificationPreview {
  /**
   * Human inline display tag (no brackets), e.g. "ACTION RESULT", "CHAT:local", "SYSTEM".
   * Used only for multi-line layout: `[${tag}] headline`.
   * **Not** the table Type column — Type stays raw server `msg_type` (K13).
   */
  tag: string;
  /**
   * Single primary line body (no timestamp, no [TAG] brackets).
   * For table-critical types, put the full compact Message-quality string in `headline`.
   */
  headline: string;
  /** Optional secondary lines (prompts, loot lines, verbose extras). Table may ignore these. */
  details: string[];
  /**
   * Optional hint when bulky fields were intentionally omitted.
   * Renderer-only metadata — never injected into notification objects.
   * Default render: off. Shown only under `--verbose-notifications` (inline dim detail).
   */
  omittedHint?: string;
  /**
   * Optional severity for color mapping. Interim inline adapter may ignore.
   * Never affects machine modes or table Type.
   */
  severity?: NotificationSeverity;
}

export interface NotificationPreviewOptions {
  /**
   * Max characters for a single detail line / headline segment.
   * Default: 200 for inline.
   * Table must pass `maxLineLength: 120` to match `printCompactTable` `maxCellWidth: 120`.
   */
  maxLineLength?: number;
  /** Max detail lines / scalar bag keys produced by generic expansion. Default: 6. */
  maxDetails?: number;
  /**
   * Max object depth for a future nested scalar walk. Default: 2.
   * **Reserved:** accepted and resolved today but unused by Policy 5 (top-level scalar bag only).
   * Will apply if/when a depth-limited nested walk is added; not a live control yet.
   */
  maxDepth?: number;
  /**
   * When true (`--verbose-notifications`), allow extra preferred scalars / verbose detail policy.
   * `omittedHint` remains renderer metadata; the inline adapter shows it as a dim detail line
   * under `--verbose-notifications`. Still never expands nested ship/location/nearby dumps.
   */
  verbose?: boolean;
}

type ResolvedPreviewOptions = Required<
  Pick<NotificationPreviewOptions, 'maxLineLength' | 'maxDetails' | 'maxDepth' | 'verbose'>
>;

/** Defaults include reserved `maxDepth`; verbose notification expansion is opt-in. */
const DEFAULT_PREVIEW_OPTIONS: ResolvedPreviewOptions = {
  maxLineLength: 200,
  maxDetails: 6,
  maxDepth: 2,
  verbose: false,
};

/** Table ladder sender side (order matters — first hit wins). */
const SENDER_KEYS = ['sender', 'sender_name', 'from_name', 'username'] as const;

/** Table ladder body side when pairing with sender. */
const BODY_KEYS = ['content', 'message', 'summary', 'text', 'description'] as const;

/** Direct message keys when no sender+body pair (order matches table + design). */
const MESSAGE_KEYS = ['message', 'content', 'summary', 'text', 'description', 'error', 'reason'] as const;

const GENERIC_SCALAR_KEYS = [
  'command',
  'action',
  'code',
  'status',
  'skill_id',
  'item_id',
  'item_name',
  'quantity',
  'tick',
  'count',
  'channel',
  'sender',
  'username',
  'from_name',
  'faction_name',
  'trade_id',
  'version',
  'destination',
  'arrival_tick',
  'system',
  'system_id',
] as const;

/**
 * Keys that are *usually* bulky nested structures (for omittedHint labeling).
 * Skip decision for the scalar bag is value-shape based (object/array), not key name alone.
 */
const BULKY_KEYS = new Set([
  'ship',
  'ships',
  'fleet',
  'location',
  'modules',
  'module_slots',
  'cargo',
  'cargo_hold',
  'inventory',
  'storage',
  'equipment',
  'nearby_players',
  'nearby_ships',
  'nearby_pois',
  'nearby',
  'players',
  'queue',
  'action_queue',
  'orders',
  'order_book',
  'jobs',
  'items',
  'combat_log',
  'log',
  'events',
  'history',
  'result',
  'structuredContent',
  'payload',
  'state',
  'snapshot',
  'revealed_info',
]);

type PreviewHandler = (
  data: Record<string, unknown>,
  notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
) => NotificationPreview | null;

// ── Table Message baseline formatters (PR2; sole Message source after PR4) ───

function records(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function formatDepth(label: string, value: unknown): string | undefined {
  const levels = records(value);
  if (!levels.length) return undefined;
  const preview = levels
    .slice(0, 2)
    .map((level) => `${level.quantity ?? '?'} @ ${level.price_each ?? '?'}`)
    .join(', ');
  const suffix = levels.length > 2 ? `, +${levels.length - 2} more` : '';
  return `${label} ${preview}${suffix}`;
}

function formatMarketUpdateMessage(data: Record<string, unknown>): string {
  const station = formatNameId(nonEmptyString(data.base_name), nonEmptyString(data.base_id)) ?? 'current station';
  const items = records(data.items);
  const plural = items.length === 1 ? '' : 's';
  const tick = data.tick === undefined || data.tick === null ? '' : ` tick ${data.tick}`;
  const firstItem = items[0];
  if (!firstItem) return `${station}${tick}: 0 item updates`;

  const category = nonEmptyString(firstItem.category);
  const itemName = firstItem.item_name ?? firstItem.item_id ?? 'unknown item';
  const itemLabel = category !== undefined ? `${itemName} (${category})` : `${itemName}`;
  const sell = formatDepth('sell', firstItem.sell_orders);
  const buy = formatDepth('buy', firstItem.buy_orders);
  const depth = [sell, buy].filter(Boolean).join(', ') || 'book emptied';
  const remaining = items.length > 1 ? `; +${items.length - 1} more` : '';
  return `${station}${tick}: ${items.length} item update${plural}; ${itemLabel} ${depth}${remaining}`;
}

function formatCreditsAmount(value: unknown): string | undefined {
  const text = formatIntegerText(value);
  if (text === undefined) return undefined;
  return `${text}cr`;
}

function formatOutputPackagePreview(job: Record<string, unknown>): string | undefined {
  const outLabel = safeScalar(job.output_package_label);
  const outId = safeScalar(job.output_package_id);
  if (outLabel !== undefined && outId !== undefined) return `out ${outLabel} (${outId})`;
  if (outLabel !== undefined || outId !== undefined) return `out ${outLabel ?? outId}`;
  return undefined;
}

function formatCraftingJobPreview(job: Record<string, unknown>): string {
  const recipe = safeScalar(job.recipe) ?? safeScalar(job.job_id) ?? safeScalar(job.id) ?? 'job';
  const parts = [String(recipe)];
  if (job.external === true) parts.push('rental');
  const escrow = formatCreditsAmount(job.escrowed_credits);
  if (escrow !== undefined) parts.push(`${escrow} escrowed`);
  const remainingText = formatIntegerText(job.runs_remaining);
  if (remainingText !== undefined) {
    const oneRun = typeof job.runs_remaining === 'bigint' ? job.runs_remaining === 1n : job.runs_remaining === 1;
    parts.push(`${remainingText} run${oneRun ? '' : 's'} left`);
  }
  if (job.completed === true) parts.push('completed');
  const outPackage = formatOutputPackagePreview(job);
  if (outPackage !== undefined) parts.push(outPackage);
  return parts.join(', ');
}

function formatCraftingUpdateMessage(data: Record<string, unknown>): string {
  const jobs = records(data.jobs);
  if (jobs.length) {
    const previews = jobs.slice(0, 3).map(formatCraftingJobPreview);
    const more = jobs.length > 3 ? `; +${jobs.length - 3} more` : '';
    const tick = data.tick === undefined || data.tick === null ? '' : ` tick ${data.tick}`;
    return `${jobs.length} job${jobs.length === 1 ? '' : 's'}${tick}: ${previews.join('; ')}${more}`;
  }

  const parts: string[] = [];
  const message = safeScalar(data.message);
  if (message !== undefined) parts.push(String(message));
  if (data.external === true) parts.push('rental facility');
  const escrow = formatCreditsAmount(data.escrowed_credits);
  if (escrow !== undefined) parts.push(`${escrow} still escrowed`);
  const outPackage = formatOutputPackagePreview(data);
  if (outPackage !== undefined) parts.push(outPackage);
  if (data.tick !== undefined && data.tick !== null) parts.push(`tick ${data.tick}`);
  return parts.join('; ') || 'Crafting update';
}

function formatCraftingSummaryMessage(data: Record<string, unknown>): string {
  const count = summaryCount(data.count);
  const updateWord = count.one ? 'update' : 'updates';
  const parts = [`${count.text} crafting progress ${updateWord} summarized`];
  const latestTick = safeScalar(data.latest_tick);
  const jobs = optionalCount(data.jobs);
  const rentalJobs = optionalCount(data.rental_jobs);
  const escrow = formatCreditsAmount(data.escrowed_credits);
  const latestMessage = safeScalar(data.latest_message);
  if (latestTick !== undefined) parts.push(`latest tick ${latestTick}`);
  if (jobs !== undefined) parts.push(`${jobs.text} active ${jobs.one ? 'job' : 'jobs'}`);
  if (rentalJobs !== undefined) {
    parts.push(`${rentalJobs.text} on rented ${rentalJobs.one ? 'facility' : 'facilities'}`);
  }
  if (escrow !== undefined) parts.push(`${escrow} still escrowed`);
  if (latestMessage !== undefined) parts.push(`latest: ${latestMessage}`);
  return parts.join('; ');
}

function formatActionResultSummaryMessage(data: Record<string, unknown>): string {
  const count = summaryCount(data.count);
  const parts = [`${count.text} action result${count.one ? '' : 's'} summarized`];
  const commands = formatCountMap(data.commands);
  if (commands) parts.push(commands);
  const latestTick = safeScalar(data.latest_tick);
  if (latestTick !== undefined) parts.push(`latest tick ${latestTick}`);
  const latestCommand = safeScalar(data.latest_command);
  if (latestCommand !== undefined) parts.push(`latest ${latestCommand}`);
  const latestMessage = safeScalar(data.latest_message);
  if (latestMessage !== undefined) parts.push(`latest: ${latestMessage}`);
  return parts.join('; ');
}

function formatSystemProgressSummaryMessage(data: Record<string, unknown>): string {
  const count = summaryCount(data.count);
  const parts = [`${count.text} travel progress update${count.one ? '' : 's'} summarized`];
  const actions = formatCountMap(data.actions);
  if (actions) parts.push(actions);
  const latestAction = safeScalar(data.latest_action);
  const latestDestination = safeScalar(data.latest_destination);
  if (latestAction !== undefined && latestDestination !== undefined) {
    parts.push(`latest ${latestAction} → ${latestDestination}`);
  } else if (latestAction !== undefined) {
    parts.push(`latest ${latestAction}`);
  } else if (latestDestination !== undefined) {
    parts.push(`latest → ${latestDestination}`);
  }
  const latestArrival = safeScalar(data.latest_arrival_tick);
  if (latestArrival !== undefined) parts.push(`arrival tick ${latestArrival}`);
  return parts.join('; ');
}

function headlinePreview(tag: string, headline: string, options: ResolvedPreviewOptions): NotificationPreview {
  return {
    tag,
    headline: truncate(headline, options),
    details: [],
  };
}

function autoDockDetails(data: Record<string, unknown>): string[] {
  const details: string[] = [];
  if (data.auto_docked === true) details.push('auto-docked');
  if (data.auto_undocked === true) details.push('auto-undocked');
  return details;
}

/**
 * Compact action_result details (Policy 3 field priority for details tree).
 * Prefers details.message, then selected scalars — never nested ship/location dumps.
 */
export function formatActionResultDetails(details: Record<string, unknown>): string | undefined {
  const message = safeScalar(details.message);
  if (message !== undefined) return String(message);

  const bits: string[] = [];
  const action = safeScalar(details.action);
  if (action !== undefined) bits.push(String(action));
  const system = safeScalar(details.system) ?? safeScalar(details.system_id);
  if (system !== undefined) bits.push(`→ ${system}`);
  const poi = safeScalar(details.poi) ?? safeScalar(details.poi_name);
  if (poi !== undefined) bits.push(`@ ${poi}`);
  const item = safeScalar(details.item_name) ?? safeScalar(details.item_id);
  if (item !== undefined) {
    const quantity = optionalCount(details.quantity);
    bits.push(quantity !== undefined ? `${quantity.text}× ${item}` : String(item));
  }
  for (const key of ['module_id', 'storage_total', 'cargo_remaining'] as const) {
    const value = safeScalar(details[key]);
    if (value !== undefined) bits.push(`${key}=${value}`);
  }
  return bits.length ? bits.join(' ') : undefined;
}

const FLEET_DOCK_NAME_KEYS = ['base', 'base_name', 'station_name', 'name', 'poi_name'] as const;
const FLEET_DOCK_ID_KEYS = ['base_id', 'docked_at', 'station_id'] as const;
const ACTION_RESULT_STATUS_HINT_COMMANDS = new Set(['passenger_stranded', 'fleet_kicked', 'fleet_disbanded']);
const MISSION_PROGRESS_LINE_LIMIT = 8;

function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text || undefined;
}

function firstBagString(bags: Record<string, unknown>[], keys: readonly string[]): string | undefined {
  for (const bag of bags) {
    for (const key of keys) {
      const value = nonEmptyString(bag[key]);
      if (value !== undefined) return value;
    }
  }
  return undefined;
}

function fleetDockIdentity(data: Record<string, unknown>): string | undefined {
  const bags: Record<string, unknown>[] = [data];
  const result = isRecord(data.result) ? data.result : undefined;
  if (result && isRecord(result.location)) bags.push(result.location);
  if (result) bags.push(result);
  return formatNameId(firstBagString(bags, FLEET_DOCK_NAME_KEYS), firstBagString(bags, FLEET_DOCK_ID_KEYS));
}

/** Event copy for an action_result command. Default is `{command} (tick N)`. */
export function actionResultEventHeadline(command: string, tick: unknown, data?: Record<string, unknown>): string {
  const tickLabel = tick ?? '?';
  switch (command) {
    case 'player_died':
      return `You died (tick ${tickLabel})`;
    case 'ship_captured': {
      const result = data && isRecord(data.result) ? data.result : undefined;
      const dockLine = formatDockStateLine(result?.location);
      const resultMessage = result ? safeScalar(result.message) : undefined;
      if (dockLine === undefined && resultMessage !== undefined) {
        const messageLine = firstLine(String(resultMessage));
        if (messageLine) return `${messageLine} (tick ${tickLabel})`;
      }
      return `You were captured (tick ${tickLabel})`;
    }
    case 'emergency_warp_stabilizer':
      return `Emergency Warp Stabilizer fired (tick ${tickLabel})`;
    case 'passenger_stranded':
      return `Carrier lost — you were stranded (tick ${tickLabel})`;
    case 'fleet_kicked':
      return `You were kicked from the fleet (tick ${tickLabel})`;
    case 'fleet_disbanded':
      return `Fleet disbanded (tick ${tickLabel})`;
    case 'mobile_capital_transit':
      return `Mobile Capital jumped (tick ${tickLabel})`;
    case 'fleet_dock': {
      const identity = data ? fleetDockIdentity(data) : undefined;
      return identity ? `Fleet docked at ${identity} (tick ${tickLabel})` : `Fleet docked (tick ${tickLabel})`;
    }
    case 'mission_objective_completed':
      return `Mission objective completed (tick ${tickLabel})`;
    case 'pathfinder_arrival':
      return `Pathfinder arrival (tick ${tickLabel})`;
    default:
      return `${command} (tick ${tickLabel})`;
  }
}

function previewActionResult(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const command = normalizeActionResultCommand(data.command);
  const tick = safeScalar(data.tick);
  const result = isRecord(data.result) ? data.result : undefined;

  let headline =
    command !== undefined && NON_COMPLETION_ACTION_RESULT_COMMANDS.has(command)
      ? actionResultEventHeadline(command, tick, data)
      : `${command ?? 'action'} completed (tick ${tick ?? '?'})`;

  const details: string[] = [];
  if (command === 'pathfinder_arrival' && typeof data.result === 'string') {
    const messageLine = firstLine(data.result);
    if (messageLine && !headline.startsWith(messageLine)) {
      details.push(truncate(messageLine, options));
    }
  } else if (result) {
    const resultMessage = safeScalar(result.message);
    if (resultMessage !== undefined) {
      const messageLine = firstLine(String(resultMessage));
      if (!messageLine || !headline.startsWith(messageLine)) {
        details.push(truncate(messageLine, options));
      }
    } else {
      const nested = isRecord(result.details) ? result.details : undefined;
      const summary = nested ? formatActionResultDetails(nested) : undefined;
      if (summary) details.push(truncate(summary, options));
    }
  }

  if (data.auto_docked === true) details.push('auto-docked');
  if (data.auto_undocked === true) details.push('auto-undocked');

  if (command === 'jump' && result && isRecord(result.details)) {
    for (const line of jumpArrivalLawLines(result.details)) {
      const text = truncate(line, options);
      if (text) details.push(text);
    }
  }

  const dockLine = formatDockStateLine(result?.location);
  if (dockLine && !(command === 'fleet_dock' && fleetDockIdentity(data))) {
    details.push(truncate(dockLine, options));
  }

  if (command !== undefined && ACTION_RESULT_STATUS_HINT_COMMANDS.has(command)) {
    details.push('Use: get_status');
  }

  let skipBulky: ReadonlySet<string> | undefined;
  if (command === 'mission_objective_completed' && result && isV2MissionsEnvelope(result.missions)) {
    skipBulky = new Set(['missions']);
    const entries = activeMissionProgressEntries(result.missions);
    if (entries.length === 0) {
      const maxMissions = finiteNumber(result.missions.max_missions);
      details.push(
        maxMissions === undefined ? 'Active missions: (none)' : `Active missions: (none) (0/${maxMissions})`,
      );
    } else {
      const ordered = [...entries.filter((entry) => entry.completed), ...entries.filter((entry) => !entry.completed)];
      const visibleCount = MISSION_PROGRESS_LINE_LIMIT - 1;
      const visible = ordered.length > MISSION_PROGRESS_LINE_LIMIT ? ordered.slice(0, visibleCount) : ordered;
      for (const entry of visible) details.push(truncate(entry.line, options));
      if (ordered.length > MISSION_PROGRESS_LINE_LIMIT) {
        details.push(`+${ordered.length - visibleCount} more missions`);
      }
      const summary = ordered[0]?.summary;
      if (summary) headline = `${headline}: ${summary}`;
    }
  }

  headline = truncate(headline, options);
  const omittedHint = omittedBulkyHint(result ?? data, skipBulky);
  return { tag: 'ACTION RESULT', headline, details, ...(omittedHint ? { omittedHint } : {}) };
}

/**
 * Compact system / tip preview. Never stringifies nested data (clears residual safeJson paths).
 */
function previewSystem(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  if (data.type === 'gameplay_tip') {
    const message = safeScalar(data.message);
    return {
      tag: 'TIP',
      headline: truncate(message !== undefined ? firstLine(String(message)) : 'gameplay tip', options),
      details: [],
    };
  }

  const action = safeScalar(data.action);
  if (action !== undefined) {
    const bits = [String(action)];
    const destination = safeScalar(data.destination);
    if (destination !== undefined) bits.push(`→ ${destination}`);
    const arrival = safeScalar(data.arrival_tick);
    if (arrival !== undefined) bits.push(`(arrival tick ${arrival})`);
    if (data.is_wormhole === true) bits.push('wormhole');
    return {
      tag: 'SYSTEM',
      headline: truncate(bits.join(' '), options),
      details: [],
    };
  }

  const message = safeScalar(data.message);
  if (message !== undefined) {
    return {
      tag: 'SYSTEM',
      headline: truncate(firstLine(String(message)), options),
      details: [],
    };
  }

  // No message: compact scalar bag — never nested JSON dumps of the whole data object.
  const bits = collectScalarBits(data, {
    preferredKeys: GENERIC_SCALAR_KEYS,
    maxKeys: options.maxDetails,
  });
  if (bits.length) {
    const omittedHint = omittedBulkyHint(data);
    return {
      tag: 'SYSTEM',
      headline: truncate(bits.join(', '), options),
      details: [],
      ...(omittedHint ? { omittedHint } : {}),
    };
  }

  const omittedHint = omittedBulkyHint(data);
  return {
    tag: 'SYSTEM',
    headline: 'system notification',
    details: [],
    ...(omittedHint ? { omittedHint } : {}),
  };
}

// ── Combat domain pure previews (PR7a) ──────────────────────────────────────
// combat_update, player_died, player_kill, police_*, pirate_*, battle_*
// Table Type stays raw msg_type (K13).

function damageLabel(value: unknown, fallback: string | number = 0): string | number {
  const n = finiteNumber(value);
  if (n !== undefined) return n;
  const digits = exactIntegerDigits(value);
  if (digits !== undefined) return digits;
  if (typeof value === 'string' && nonEmptyString(value)) return value;
  return fallback;
}

/** Compact wreck site for table Message. Undefined when the server sent no wreck. */
function wreckSiteLabel(data: Record<string, unknown>): string | undefined {
  if (data.wreck_suppressed === true) return 'wreck suppressed';
  const wreckId = safeScalar(data.wreck_id);
  if (wreckId === undefined) return undefined;
  const poi = safeScalar(data.wreck_poi_name) ?? safeScalar(data.wreck_poi_id);
  const system = safeScalar(data.wreck_system_name) ?? safeScalar(data.wreck_system_id);
  if (poi !== undefined && system !== undefined) return `wreck ${wreckId} at ${poi} (${system})`;
  if (poi !== undefined) return `wreck ${wreckId} at ${poi}`;
  if (system !== undefined) return `wreck ${wreckId} in ${system}`;
  return `wreck ${wreckId}`;
}

function wreckContentsLabel(data: Record<string, unknown>): string | undefined {
  const bits: string[] = [];
  if (data.wreck_has_cargo === true) bits.push('cargo');
  if (data.wreck_has_modules === true) bits.push('modules');
  return bits.length ? bits.join('+') : undefined;
}

/** Ellipsize from the end. Same glyph as truncate() (`…`), but with an explicit budget. */
function truncateToBudget(value: string, max: number): string {
  if (max <= 0) return '';
  if (value.length <= max) return value;
  if (max <= 1) return '…';
  return `${value.slice(0, max - 1)}…`;
}

/**
 * Always prepend site to details when present. Foldable path: table reconstitutes
 * `${headline}; ${site}`. Non-fold path: site is already in the headline so the
 * first-detail fold no-ops. Truncate the incoming headline so `${headline}; ${site}`
 * fits maxLineLength; never truncate the combined string after attaching.
 * If site.length >= budget, the headline becomes the truncated site (full site
 * stays first in details).
 */
function attachSite(
  headline: string,
  details: string[],
  site: string | undefined,
  options: ResolvedPreviewOptions,
): { headline: string; details: string[] } {
  if (!site) return { headline: truncate(headline, options), details };

  const budget = options.maxLineLength;
  const sep = '; ';
  const withSite = [site, ...details];
  const canFold = site.length <= TABLE_DETAIL_FOLD_LIMIT && !headline.includes(site);

  if (site.length >= budget) {
    return { headline: truncateToBudget(site, budget), details: withSite };
  }

  const maxKill = budget - sep.length - site.length;
  if (maxKill <= 0) {
    return { headline: truncateToBudget(site, budget), details: withSite };
  }
  const kill = headline.length > maxKill ? truncateToBudget(headline, maxKill) : headline;

  if (canFold) return { headline: kill, details: withSite };
  return { headline: `${kill}${sep}${site}`, details: withSite };
}

function attachWreckSite(
  headline: string,
  details: string[],
  data: Record<string, unknown>,
  options: ResolvedPreviewOptions,
): { headline: string; details: string[] } {
  return attachSite(headline, details, wreckSiteLabel(data), options);
}

function combatLogLocationDuplicatesWreck(log: Record<string, unknown>, data: Record<string, unknown>): boolean {
  // Keep Location: unless a non-suppressed wreck site actually names that POI.
  if (data.wreck_suppressed === true) return false;
  if (safeScalar(data.wreck_id) === undefined) return false;

  const wreckPoi = safeScalar(data.wreck_poi_name) ?? safeScalar(data.wreck_poi_id);
  if (wreckPoi === undefined) return false;

  const deathPoi = safeScalar(log.death_location);
  if (deathPoi === undefined) return false;
  if (String(deathPoi) !== String(wreckPoi)) return false;

  const deathSys = safeScalar(log.death_system);
  if (deathSys === undefined) return true; // POI matches; log has no system to disagree

  const wreckSys = safeScalar(data.wreck_system_name) ?? safeScalar(data.wreck_system_id);
  return wreckSys !== undefined && String(deathSys) === String(wreckSys);
}

function previewCombatUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const attacker = safeScalar(data.attacker) ?? 'unknown';
  const target = safeScalar(data.target) ?? 'unknown';
  const damage = damageLabel(data.damage);
  const damageType = safeScalar(data.damage_type) ?? 'unknown';
  const shield = damageLabel(data.shield_hit);
  const hull = damageLabel(data.hull_hit);
  const destroyed = data.destroyed ? ' - DESTROYED!' : '';
  return headlinePreview(
    'COMBAT',
    `${attacker} hit ${target} for ${damage} ${damageType} damage (shield: ${shield}, hull: ${hull})${destroyed}`,
    options,
  );
}

/**
 * player_died: headline = one-line death summary; combat_log / costs / respawn are details
 * for inline multi-line only (table Message prefers headline via tableMessageFromPreview).
 * Malformed combat_log is skipped — never dumps nested objects as JSON.
 */
function previewPlayerDied(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const cause = safeScalar(data.cause);
  const killerName = safeScalar(data.killer_name);
  let headline: string;
  if (cause === 'self_destruct') {
    headline = 'Self-destructed!';
  } else if (cause === 'police' && typeof killerName === 'string') {
    headline = `Destroyed by system police (${killerName})!`;
  } else if (cause === 'police') {
    headline = 'Destroyed by system police!';
  } else if (cause === 'hazard' && typeof killerName !== 'string') {
    headline = 'Destroyed by a hazard; no killer name was sent!';
  } else {
    headline = `Destroyed by ${killerName ?? 'unknown'}!`;
  }

  const details: string[] = [];
  if (isRecord(data.combat_log)) {
    const log = data.combat_log;
    const logMessage = safeScalar(log.message);
    if (logMessage !== undefined) details.push(truncate(firstLine(String(logMessage)), options));

    const attackerShip = safeScalar(log.attacker_ship);
    if (attackerShip !== undefined) details.push(truncate(`Attacker ship: ${attackerShip}`, options));

    if (isRecord(log.weapons_used)) {
      const weapons = Object.entries(log.weapons_used)
        .map(([weapon, count]) => {
          const n = finiteNumber(count);
          if (n !== undefined) return `${weapon} (x${n})`;
          if (typeof count !== 'bigint') return undefined;
          const digits = formatIntegerText(count);
          return digits === undefined ? undefined : `${weapon} (x${digits})`;
        })
        .filter((entry): entry is string => Boolean(entry));
      if (weapons.length) details.push(truncate(`Weapons: ${weapons.join(', ')}`, options));
    }

    const totalDamage = positiveNumber(log.total_damage);
    if (totalDamage !== undefined) {
      const shield = finiteNumber(log.shield_damage) ?? exactIntegerDigits(log.shield_damage) ?? 0;
      const hull = finiteNumber(log.hull_damage) ?? exactIntegerDigits(log.hull_damage) ?? 0;
      const rounds = finiteNumber(log.combat_rounds) ?? exactIntegerDigits(log.combat_rounds) ?? 0;
      details.push(
        truncate(
          `Damage taken: ${totalDamage} total (${shield} shield, ${hull} hull) over ${rounds} round${rounds !== 1 ? 's' : ''}`,
          options,
        ),
      );
    }

    const deathLocation = safeScalar(log.death_location);
    if (deathLocation !== undefined && !combatLogLocationDuplicatesWreck(log, data)) {
      details.push(truncate(`Location: ${deathLocation} in ${safeScalar(log.death_system) ?? 'unknown'}`, options));
    }
  }

  const shipLost = safeScalar(data.ship_lost);
  if (shipLost !== undefined) details.push(truncate(`Ship lost: ${shipLost}`, options));

  const cloneCost = positiveNumber(data.clone_cost);
  if (cloneCost !== undefined) {
    details.push(truncate(`Clone cost: ${cloneCost} credits`, options));
  }

  const selfDestructFee = positiveNumber(data.self_destruct_fee);
  if (selfDestructFee !== undefined) {
    details.push(truncate(`Self-destruct fee: ${selfDestructFee} credits`, options));
  }

  const insurance = positiveNumber(data.insurance_payout);
  if (insurance !== undefined) {
    details.push(truncate(`Insurance payout: ${insurance} credits`, options));
  }

  details.push(truncate(`Respawned at: ${safeScalar(data.respawn_base) ?? 'home'} with ship fully repaired`, options));

  const attached = attachWreckSite(headline, details, data, options);
  return {
    tag: 'DEATH',
    headline: attached.headline,
    details: attached.details,
  };
}

function previewPlayerKill(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const rawVictim = firstSafeScalar(data, ['victim', 'victim_name', 'target_name']);
  const victim = rawVictim !== undefined ? String(rawVictim) : 'unknown';
  const details: string[] = [];
  // Match legacy writeLine: truthy bounty only (0 / empty omitted).
  const bountyN = positiveNumber(data.bounty);
  if (bountyN !== undefined) {
    details.push(truncate(`Bounty: ${bountyN} credits`, options));
  } else if (typeof data.bounty !== 'bigint') {
    const bountyScalar = safeScalar(data.bounty);
    if (bountyScalar !== undefined && bountyScalar !== 0 && bountyScalar !== false) {
      details.push(truncate(`Bounty: ${bountyScalar} credits`, options));
    }
  }
  const attached = attachWreckSite(`You destroyed ${victim}!`, details, data, options);
  const contents = wreckContentsLabel(data);
  if (contents !== undefined) attached.details.push(truncate(contents, options));
  return {
    tag: 'KILL',
    headline: attached.headline,
    details: attached.details,
  };
}

function previewPoliceWarning(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const details = [
    truncate(
      `Security level: ${damageLabel(data.police_level, 0)}, Response in: ${damageLabel(data.response_ticks, 0)} tick(s)`,
      options,
    ),
  ];
  return {
    tag: 'POLICE',
    headline: truncate(message !== undefined ? firstLine(String(message)) : 'Police warning', options),
    details,
  };
}

function previewPoliceSpawn(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('POLICE', `${damageLabel(data.num_drones, 0)} police drone(s) arrived!`, options);
}

function previewPoliceCombat(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const destroyed = data.destroyed ? ' - YOU WERE DESTROYED!' : '';
  return headlinePreview('POLICE', `Police drone dealt ${damageLabel(data.damage, 0)} damage${destroyed}`, options);
}

function previewPirateWarning(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  return headlinePreview(
    'PIRATES',
    message !== undefined ? firstLine(String(message)) : 'Pirates detected nearby!',
    options,
  );
}

function previewPirateSpawn(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('PIRATES', `${damageLabel(data.num_pirates, 1)} pirate(s) appeared!`, options);
}

function previewPirateCombat(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const destroyed = data.destroyed ? ' - YOU WERE DESTROYED!' : '';
  return headlinePreview('PIRATES', `Pirate dealt ${damageLabel(data.damage, 0)} damage${destroyed}`, options);
}

const PRIVATE_PIRATE_KEYS = [
  'wreck_id',
  'credits_earned',
  'combat_xp',
  'operator_id',
  'wreck_has_cargo',
  'wreck_has_modules',
] as const;

function isPirateDestroyedBroadcast(data: Record<string, unknown>): boolean {
  const hasPrivate = PRIVATE_PIRATE_KEYS.some((key) => data[key] !== undefined && data[key] !== null);
  if (hasPrivate) return false;
  return safeScalar(data.killer) !== undefined || safeScalar(data.message) !== undefined;
}

/** pirate_destroyed uses formatInventoryPreview for loot (PR6 / K15) — never JSON.stringify. */
function previewPirateDestroyed(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  if (isPirateDestroyedBroadcast(data)) {
    const name = scalarOr(data.pirate_name, 'Pirate');
    const boss = data.is_boss === true ? 'Boss ' : '';
    const killer = safeScalar(data.killer);
    const system = safeScalar(data.system_name) ?? safeScalar(data.system_id);
    let synthesized: string;
    if (killer !== undefined && system !== undefined) {
      synthesized = `${boss}${name} destroyed by ${killer} in ${system}!`;
    } else if (killer !== undefined) {
      synthesized = `${boss}${name} destroyed by ${killer}!`;
    } else {
      synthesized = `${boss}${name} destroyed!`;
    }
    const headline = preferDiplomacyMessage(data, synthesized);
    const attached = attachWreckSite(headline, [], data, options);
    return { tag: 'PIRATES', headline: attached.headline, details: attached.details };
  }

  const boss = data.is_boss === true ? 'Boss ' : '';
  const name = scalarOr(data.pirate_name, 'Pirate');
  const details: string[] = [];

  const credits = positiveNumber(data.credits_earned);
  if (credits !== undefined) details.push(truncate(`Credits: ${credits} credits`, options));

  const xp = positiveNumber(data.combat_xp);
  if (xp !== undefined) details.push(truncate(`Weapons XP: ${xp}`, options));

  const contents = wreckContentsLabel(data);
  if (contents !== undefined) details.push(truncate(contents, options));

  const operator = safeScalar(data.operator_id);
  if (operator !== undefined) details.push(truncate(`Drone operator: ${operator}`, options));

  if (data.loot !== undefined && data.loot !== null) {
    const lootPreview = formatInventoryPreview(data.loot);
    if (lootPreview) details.push(truncate(`Loot: ${lootPreview}`, options));
  }

  const attached = attachWreckSite(`${boss}${name} destroyed!`, details, data, options);
  const role = safeScalar(data.pirate_role);
  // Role is inline-only; append after wreck/credits/XP/loot so it never occupies the fold slot.
  if (role !== undefined) attached.details.push(truncate(`Role: ${role}`, options));
  return {
    tag: 'PIRATES',
    headline: attached.headline,
    details: attached.details,
  };
}

function quotedTransmission(message: string): string {
  const trimmed = firstLine(message);
  if (!trimmed) return '';
  const doubleQuoted = trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2;
  if (doubleQuoted) return trimmed;
  return `"${trimmed}"`;
}

function radioLocationLabel(data: Record<string, unknown>): string | undefined {
  const poi = safeScalar(data.source_poi);
  const system = safeScalar(data.source_system);
  if (poi !== undefined && system !== undefined) return `${poi} (${system})`;
  return poi !== undefined ? String(poi) : system !== undefined ? String(system) : undefined;
}

function radioCrewLine(data: Record<string, unknown>): string | undefined {
  const crew = safeScalar(data.faction_name);
  const category = safeScalar(data.speaker_category);
  const actor = safeScalar(data.actor_name);
  const speaker = safeScalar(data.pirate_name);
  const location = radioLocationLabel(data);

  const headBits: string[] = [];
  if (crew !== undefined) {
    headBits.push(category !== undefined ? `${crew} (${category})` : String(crew));
  } else if (category !== undefined) {
    headBits.push(String(category));
  }
  if (actor !== undefined && String(actor) !== String(speaker ?? '')) {
    headBits.push(`via ${actor}`);
  }
  if (location !== undefined) headBits.push(`at ${location}`);
  if (!headBits.length) return undefined;
  return `Crew: ${headBits.join(' ')}`;
}

function radioClassLine(data: Record<string, unknown>): string | undefined {
  const editorial = safeScalar(data.editorial_class) ?? safeScalar(data.category);
  const reason = safeScalar(data.reason_code);
  const bits: string[] = [];
  if (editorial !== undefined) bits.push(`Class: ${editorial}`);
  if (reason !== undefined) bits.push(`reason=${reason}`);
  return bits.length ? bits.join('  ') : undefined;
}

function previewPirateRadio(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const speaker = safeScalar(data.pirate_name);
  const eventKey = safeScalar(data.event_key);
  const message = safeScalar(data.message);
  const quoted = message !== undefined ? quotedTransmission(String(message)) : '';

  const head: string[] = [];
  if (speaker !== undefined) head.push(String(speaker));
  if (eventKey !== undefined) head.push(`(${eventKey})`);
  let headline: string;
  if (head.length && quoted) {
    headline = `${head.join(' ')} — ${quoted}`;
  } else if (head.length) {
    headline = head.join(' ');
  } else if (quoted) {
    headline = quoted;
  } else {
    headline = 'Pirate radio';
  }

  const details: string[] = [];
  const crew = radioCrewLine(data);
  if (crew !== undefined) details.push(crew);
  const klass = radioClassLine(data);
  if (klass !== undefined) details.push(klass);

  return details.length > 0
    ? detailPreview('PIRATE RADIO', headline, details, options)
    : headlinePreview('PIRATE RADIO', headline, options);
}

function battlePoiDetail(data: Record<string, unknown>, headline: string): string | undefined {
  const poiId = nonEmptyString(data.poi_id);
  if (poiId === undefined) return undefined;
  const line = `POI: ${poiId}`;
  return headline.includes(line) ? undefined : line;
}

function previewBattleStarted(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const headline = `Battle started! ID: ${safeScalar(data.battle_id) ?? 'unknown'}`;
  const poi = battlePoiDetail(data, headline);
  return poi === undefined
    ? headlinePreview('BATTLE', headline, options)
    : detailPreview('BATTLE', headline, [poi], options);
}

function previewBattleUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const tickScalar = safeScalar(data.tick);
  const tick = tickScalar !== undefined ? String(tickScalar) : '?';
  const message = safeScalar(data.message);
  return headlinePreview(
    'BATTLE',
    `Battle tick ${tick} - ${message !== undefined ? firstLine(String(message)) : 'combat continues'}`,
    options,
  );
}

function previewBattleDamage(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview(
    'BATTLE',
    `${safeScalar(data.attacker) ?? 'unknown'} hit ${safeScalar(data.target) ?? 'unknown'} for ${damageLabel(data.damage, 0)} damage`,
    options,
  );
}

function previewBattleJoined(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('BATTLE', `${safeScalar(data.username) ?? 'Someone'} joined the battle`, options);
}

function previewToken(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return nonEmptyString(value) ? value.trim().toLowerCase() : undefined;
}

const BATTLE_LEFT_REASON_HEADLINES: Readonly<Record<string, (name: string) => string>> = {
  fled: (name) => `${name} fled the battle`,
  destroyed: (name) => `${name} was destroyed — combat over`,
  knocked_out: (name) => `${name} was knocked out of the arena — ship restored`,
  emergency_warp: (name) => `${name} emergency-warped out of the battle`,
  emergency_cloak: (name) => `${name} emergency-cloaked out of the battle`,
};

type ArenaChallengeRenderInput = {
  challenger: string;
  challenged: string;
  battleId?: string;
  matchContext?: string;
};

type ArenaChallengeRender = (input: ArenaChallengeRenderInput) => { headline: string; details: string[] };

const ARENA_CHALLENGE_EVENT_RENDERS: Readonly<Record<string, ArenaChallengeRender>> = {
  received: ({ challenger, matchContext }) => ({
    headline: `${challenger} challenged you to an arena match`,
    details: [...(matchContext !== undefined ? [matchContext] : []), 'Use: arena accept | arena decline'],
  }),
  accepted: ({ challenged, battleId }) => ({
    headline:
      battleId !== undefined
        ? `${challenged} accepted your arena challenge — battle ${battleId}`
        : `${challenged} accepted your arena challenge`,
    details: [...(battleId !== undefined ? [`Battle started (ID: ${battleId})`] : []), 'Next: get_battle_status'],
  }),
  declined: ({ challenged }) => ({
    headline: `${challenged} declined your arena challenge`,
    details: [],
  }),
  cancelled: ({ challenger }) => ({
    headline: `${challenger} cancelled the arena challenge`,
    details: [],
  }),
};

function previewBattleLeft(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const name = String(safeScalar(data.username) ?? 'Someone');
  const token = previewToken(data.reason);
  const gloss =
    token !== undefined && Object.hasOwn(BATTLE_LEFT_REASON_HEADLINES, token)
      ? BATTLE_LEFT_REASON_HEADLINES[token]
      : undefined;
  const headline = gloss !== undefined ? gloss(name) : `${name} left the battle`;
  return headlinePreview('BATTLE', headline, options);
}

/** max_side_size 0 is the full-fleet sentinel, not "zero ships". */
function arenaReceivedMatchContext(data: Record<string, unknown>): string | undefined {
  const sizeAndPlace: string[] = [];
  const sideSize = finiteNumber(data.max_side_size);
  if (sideSize === 1) sizeAndPlace.push('solo');
  else if (sideSize === 0) sizeAndPlace.push('full fleet');
  else if (sideSize !== undefined && Number.isInteger(sideSize) && sideSize > 1) {
    sizeAndPlace.push(`up to ${sideSize} ships per side`);
  }

  const poi = safeScalar(data.poi_id);
  if (poi !== undefined) sizeAndPlace.push(`at ${poi}`);

  const expiresTick = finiteNumber(data.expires_tick);
  const expires = expiresTick !== undefined ? `expires tick ${expiresTick}` : undefined;
  if (sizeAndPlace.length === 0) return expires;
  if (expires === undefined) return sizeAndPlace.join(' ');
  return `${sizeAndPlace.join(' ')} · ${expires}`;
}

function previewArenaChallenge(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const token = previewToken(data.event);
  const render =
    token !== undefined && Object.hasOwn(ARENA_CHALLENGE_EVENT_RENDERS, token)
      ? ARENA_CHALLENGE_EVENT_RENDERS[token]
      : undefined;
  if (render === undefined) {
    return headlinePreview('ARENA', 'Arena challenge updated', options);
  }

  const battleScalar = safeScalar(data.battle_id);
  const { headline, details } = render({
    challenger: scalarOr(data.challenger_name, 'Someone'),
    challenged: scalarOr(data.challenged_name, 'Someone'),
    battleId: battleScalar !== undefined ? String(battleScalar) : undefined,
    matchContext: arenaReceivedMatchContext(data),
  });
  return details.length > 0
    ? detailPreview('ARENA', headline, details, options)
    : headlinePreview('ARENA', headline, options);
}

const ARENA_OBJECTIVE_LABELS: Readonly<Record<string, string>> = {
  survive_ticks: 'survive ticks',
  time_limit: 'time limit',
  enemy_escaped: 'enemy escaped',
};

type ArenaObjectiveRender = (input: { waveName?: string; enemiesLine?: string; objectiveLabel?: string }) => {
  headline: string;
  details: string[];
};

const ARENA_OBJECTIVE_EVENT_RENDERS: Readonly<Record<string, ArenaObjectiveRender>> = {
  wave_arrived: ({ waveName, enemiesLine }) => ({
    headline: waveName !== undefined ? `Wave arrived: ${waveName}` : 'Wave arrived',
    details: [enemiesLine].filter((line): line is string => typeof line === 'string' && line.length > 0),
  }),
  objective_won: ({ objectiveLabel }) => ({
    headline: objectiveLabel !== undefined ? `Objective won (${objectiveLabel})` : 'Objective won',
    details: [],
  }),
  objective_lost: ({ objectiveLabel }) => ({
    headline: objectiveLabel !== undefined ? `Objective lost (${objectiveLabel})` : 'Objective lost',
    details: [],
  }),
};

function formatArenaObjectiveEnemyDigest(value: unknown, limit = 6): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts: string[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const name = safeScalar(entry.name);
    if (name === undefined) continue;
    const shipClass = safeScalar(entry.ship_class);
    const flees = entry.flees === true;
    const tags: string[] = [];
    if (shipClass !== undefined) tags.push(String(shipClass));
    if (flees) tags.push('flees');
    parts.push(tags.length ? `${name} (${tags.join(', ')})` : String(name));
  }
  if (!parts.length) return undefined;
  const preview = parts.slice(0, limit).join(' · ');
  const extra = parts.length > limit ? `, +${parts.length - limit} more` : '';
  return `${preview}${extra}`;
}

function previewArenaObjective(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const token = previewToken(data.event);
  const render =
    token !== undefined && Object.hasOwn(ARENA_OBJECTIVE_EVENT_RENDERS, token)
      ? ARENA_OBJECTIVE_EVENT_RENDERS[token]
      : undefined;

  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';

  if (render === undefined) {
    return headlinePreview('ARENA', messageLine || 'Arena objective updated', options);
  }

  const objectiveToken = previewToken(data.objective);
  const objectiveLabel =
    objectiveToken !== undefined && Object.hasOwn(ARENA_OBJECTIVE_LABELS, objectiveToken)
      ? ARENA_OBJECTIVE_LABELS[objectiveToken]
      : undefined;

  const { headline, details } = render({
    waveName: safeScalar(data.wave_name) !== undefined ? String(safeScalar(data.wave_name)) : undefined,
    enemiesLine: formatArenaObjectiveEnemyDigest(data.enemies),
    objectiveLabel,
  });

  if (messageLine && messageLine !== token && !headline.includes(messageLine) && !details.includes(messageLine)) {
    details.push(messageLine);
  }

  return details.length > 0
    ? detailPreview('ARENA', headline, details, options)
    : headlinePreview('ARENA', headline, options);
}

function previewBattleEnded(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const reason = safeScalar(data.reason);
  const message = safeScalar(data.message);
  const reasonToken = nonEmptyString(reason) ?? '';
  const messageLine = message !== undefined ? firstLine(String(message)) : '';

  let headline: string;
  if (reasonToken) {
    headline = `Battle ended (${reasonToken})`;
  } else if (messageLine) {
    headline = `Battle ended! ${messageLine}`;
  } else {
    headline = 'Battle ended!';
  }

  const details: string[] = [];
  if (data.winning_side === -1 || data.winning_side === -1n) {
    details.push('no winning side');
  } else if (typeof data.winning_side !== 'bigint') {
    const winningSide = Number(data.winning_side);
    if (finiteNumber(winningSide) === -1) details.push('no winning side');
  }
  if (reasonToken && messageLine && messageLine !== reasonToken && !headline.includes(messageLine)) {
    details.push(messageLine);
  }

  return details.length > 0
    ? detailPreview('BATTLE', headline, details, options)
    : headlinePreview('BATTLE', headline, options);
}

function prizeShipLabel(data: Record<string, unknown>): string | undefined {
  const name = safeScalar(data.ship_name);
  const shipClass = safeScalar(data.ship_class);
  const nameText = name !== undefined ? String(name) : undefined;
  const classText = shipClass !== undefined ? String(shipClass) : undefined;
  return nameText ?? classText;
}

function prizeLocationLabel(data: Record<string, unknown>): string | undefined {
  const poi = safeScalar(data.poi_id);
  const system = safeScalar(data.system_id);
  if (poi !== undefined && system !== undefined) return `${poi} (${system})`;
  return poi !== undefined ? String(poi) : system !== undefined ? String(system) : undefined;
}

function prizeWreckLine(data: Record<string, unknown>): string | undefined {
  const wreckId = safeScalar(data.wreck_id);
  if (wreckId === undefined) return undefined;
  const poi = safeScalar(data.poi_id);
  const system = safeScalar(data.system_id);
  if (poi !== undefined && system !== undefined) return `wreck ${wreckId} at ${poi} (${system})`;
  if (poi !== undefined) return `wreck ${wreckId} at ${poi}`;
  if (system !== undefined) return `wreck ${wreckId} in ${system}`;
  return `wreck ${wreckId}`;
}

function formatCaptorSubject(username: string | undefined, captorKind: unknown): string {
  const kind = normalizeCaptorKind(captorKind);
  if (kind === undefined) return username ?? 'Someone';
  if (kind === 'player') return username ?? 'A player';
  if (kind === 'pirate') return username !== undefined ? `Pirate ${username}` : 'A pirate';
  if (kind === 'npc') return username !== undefined ? `NPC ${username}` : 'An NPC';
  return username !== undefined ? `${username} (${kind})` : kind;
}

function previewShipCaptured(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const captor = safeScalar(data.captor_username);
  const formerOwner = safeScalar(data.former_owner_username);
  const shipClass = safeScalar(data.ship_class);
  if (captor === undefined && formerOwner === undefined && shipClass === undefined) {
    return { ...headlinePreview('CAPTURE', 'Ship captured', options), severity: 'success' };
  }

  const username = captor !== undefined ? String(captor) : undefined;
  const subject = formatCaptorSubject(username, data.captor_kind);
  const classText = shipClass !== undefined ? String(shipClass) : 'ship';
  const formerText = formerOwner !== undefined ? String(formerOwner) : 'Someone';
  const headline = `${subject} captured ${classText} from ${formerText}`;

  const prizeId = prizeFieldText(data.prize_id);
  const details: string[] = [];
  if (prizeId !== undefined) {
    details.push(truncate(`Use: claim_prize prize_id=${prizeId}`, options));
  }

  const attached = attachSite(headline, details, formatPrizeCaptureSite(data), options);
  return {
    tag: 'CAPTURE',
    headline: attached.headline,
    details: attached.details,
    severity: 'success',
  };
}

function previewPrizeUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const prizeId = safeScalar(data.prize_id);
  const statusScalar = safeScalar(data.status);
  const status = typeof statusScalar === 'string' ? statusScalar.trim() : undefined;
  const nameText = safeScalar(data.ship_name);
  const classText = safeScalar(data.ship_class);
  const hasIdentity =
    prizeId !== undefined || nameText !== undefined || classText !== undefined || statusScalar !== undefined;

  if (!hasIdentity) {
    return { ...headlinePreview('PRIZE', 'Prize update', options), severity: 'neutral' };
  }

  const waitReason = safeScalar(data.wait_reason);
  const knownPrizeStatuses = new Set([
    'available',
    'claimed',
    'in_transit',
    'delivered',
    'destroyed',
    'expired',
    'recaptured',
  ]);
  const isUnknown = status !== undefined && !knownPrizeStatuses.has(status);
  const isInTransit = status === 'in_transit';
  const showWait = (isInTransit || isUnknown) && waitReason !== undefined;
  const showLocation = isInTransit || (isUnknown && waitReason !== undefined);

  let clause: string;
  let severity: NotificationSeverity;
  const details: string[] = [];

  if (status === 'delivered') {
    clause = 'delivered';
    severity = 'success';
  } else if (status === 'destroyed') {
    clause = 'destroyed';
    severity = 'danger';
    const wreckLine = prizeWreckLine(data);
    if (wreckLine !== undefined) details.push(wreckLine);
  } else if (status === 'expired') {
    clause = 'expired';
    severity = 'warning';
    const wreckLine = prizeWreckLine(data);
    if (wreckLine !== undefined) details.push(wreckLine);
  } else if (status === 'recaptured') {
    clause = 'recaptured';
    severity = 'danger';
  } else if (status === 'available') {
    clause = 'available';
    severity = 'info';
    details.push(prizeId !== undefined ? `Use: claim_prize prize_id=${prizeId}` : 'Use: get_nearby then claim_prize');
  } else if (status === 'claimed') {
    clause = 'claimed';
    severity = 'info';
    if (prizeId !== undefined) details.push(`Use: service_prize prize_id=${prizeId}`);
  } else if (isInTransit && waitReason !== undefined) {
    clause = 'in transit';
    severity = 'warning';
    if (prizeId !== undefined) details.push(`Use: service_prize prize_id=${prizeId}`);
  } else if (isInTransit) {
    clause = 'in transit';
    severity = 'info';
  } else if (status) {
    clause = `(${status})`;
    severity = 'warning';
    if (prizeId !== undefined) details.push(`Use: service_prize prize_id=${prizeId}`);
  } else {
    clause = 'updated';
    severity = 'neutral';
    if (prizeId !== undefined) details.push(`Use: service_prize prize_id=${prizeId}`);
  }

  const shipLabel = prizeShipLabel(data);
  let headline = 'Prize';
  if (prizeId !== undefined) headline += ` ${prizeId}`;
  if (shipLabel !== undefined) headline += ` (${shipLabel})`;
  headline += ` ${clause}`;
  if (showWait) headline += ` (${waitReason})`;
  if (showLocation) {
    const location = prizeLocationLabel(data);
    if (location !== undefined) headline += ` at ${location}`;
  }
  if (status === 'delivered') {
    const destination = safeScalar(data.destination_base_id);
    if (destination !== undefined) headline += ` to ${destination}`;
  }

  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  if (details.length > 0 && messageLine && messageLine !== headline && !headline.includes(messageLine)) {
    details.push(messageLine);
  }

  return {
    ...(details.length > 0
      ? detailPreview('PRIZE', headline, details, options)
      : headlinePreview('PRIZE', headline, options)),
    severity,
  };
}

function scalarOr(value: unknown, fallback: string): string {
  const scalar = safeScalar(value);
  return scalar !== undefined ? String(scalar) : fallback;
}

function positiveNumber(value: unknown): string | number | undefined {
  if (typeof value === 'bigint') return value > 0n ? formatIntegerText(value) : undefined;
  return positiveFinite(value);
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => nonEmptyString(item) !== undefined);
}

function detailPreview(
  tag: string,
  headline: string,
  details: string[],
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return {
    tag,
    headline: truncate(headline, options),
    details: details
      .map((line) => truncate(line, options))
      .filter((line) => line.length > 0)
      .slice(0, options.maxDetails),
  };
}

// ── Social / trade / friends / faction / base / scan (PR7b) ──────────────────

function previewChatMessage(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const channel = scalarOr(data.channel, 'local').trim();
  const sender = scalarOr(data.sender, 'Unknown');
  const content = data.content === undefined || data.content === null ? '' : String(data.content);
  const body = `${sender}: ${content}`;
  const tag = `CHAT:${channel}`;
  const messageId = nonEmptyString(data.id);
  const idDetail = messageId === undefined ? undefined : `id=${messageId}`;

  if (channel !== 'emergency') {
    return idDetail === undefined ? headlinePreview(tag, body, options) : detailPreview(tag, body, [idDetail], options);
  }

  // Emergency-only OpenAPI fields; empty mission_id omits the claim prompt.
  const distressType = nonEmptyString(data.distress_type);
  const system = nonEmptyString(data.system);
  const missionId = nonEmptyString(data.mission_id);

  const identity: string[] = [];
  if (distressType !== undefined && system !== undefined) identity.push(`${distressType} in ${system}`);
  else if (distressType !== undefined) identity.push(distressType);
  else if (system !== undefined) identity.push(system);
  if (missionId !== undefined) identity.push(`mission_id=${missionId}`);

  const headline = identity.length > 0 ? `${identity.join(' · ')} — ${body}` : body;
  const details: string[] = [];
  if (idDetail !== undefined) details.push(idDetail);
  if (missionId !== undefined) details.push(`Use: mission accept id=${missionId}`);
  return details.length > 0 ? detailPreview(tag, headline, details, options) : headlinePreview(tag, headline, options);
}

function previewId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const line = firstLine(value);
  return nonEmptyString(line) ? line : undefined;
}

function previewIntegerCredits(value: unknown): string | undefined {
  if (typeof value !== 'number' && typeof value !== 'bigint') return undefined;
  if (typeof value === 'number' && !Number.isFinite(value)) return undefined;
  const text = formatIntegerText(value);
  return text === undefined ? undefined : `${text} credits`;
}

function stationSalePreviewLines(data: Record<string, unknown>): string[] {
  const identity: string[] = [];
  const stationId = previewId(data.station_id);
  if (stationId !== undefined) identity.push(`Station: ${stationId}`);
  const seller = previewId(data.seller_faction_id);
  if (seller !== undefined) identity.push(`Seller faction: ${seller}`);
  const buyer = previewId(data.buyer_faction_id);
  if (buyer !== undefined) identity.push(`Buyer faction: ${buyer}`);
  const fees: string[] = [];
  const labor = previewIntegerCredits(data.labor_cost);
  if (labor !== undefined) fees.push(`Labor cost: ${labor}`);
  const tax = previewIntegerCredits(data.transfer_tax);
  if (tax !== undefined) fees.push(`Transfer tax: ${tax}`);
  const lines: string[] = [];
  if (identity.length > 0) lines.push(identity.join('; '));
  if (fees.length > 0) lines.push(fees.join('; '));
  return lines;
}

function tradeOfferNote(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/[\r\n]+/g, ' ').trim();
  return nonEmptyString(value) === undefined ? undefined : text;
}

function tradeOfferNoticeLines(data: Record<string, unknown>): string[] {
  const lines: string[] = [];
  const note = tradeOfferNote(data.note);
  if (note !== undefined) lines.push(`Note: ${note}`);
  if (data.offer_safe_passage === true) lines.push('Toll');
  if (data.hold === true) lines.push('Hold: true');
  const ticks: string[] = [];
  const expires = formatIntegerText(data.expires_tick);
  if (expires !== undefined) ticks.push(`Expires tick: ${expires}`);
  const pass = formatIntegerText(data.pass_until_ticks);
  if (pass !== undefined) ticks.push(`Pass until ticks: ${pass}`);
  if (ticks.length > 0) lines.push(ticks.join('; '));
  return lines;
}

function previewTradeOfferReceived(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const from = scalarOr(data.from_name, 'Someone');
  const tradeId = scalarOr(data.trade_id, '');
  const details: string[] = [];
  const offer = positiveNumber(data.offer_credits);
  if (offer !== undefined) details.push(`Offering: ${offer} credits`);
  const request = positiveNumber(data.request_credits);
  if (request !== undefined) details.push(`Requesting: ${request} credits`);
  details.push(...stationSalePreviewLines(data));
  details.push(...tradeOfferNoticeLines(data));
  const useLine = `Use: trade accept trade_id=${tradeId} or trade decline trade_id=${tradeId}`;
  const capacity = Math.max(0, options.maxDetails - 1);
  const kept = details.length > capacity ? details.slice(details.length - capacity) : details;
  return detailPreview('TRADE', `Offer from ${from} (ID: ${tradeId})`, [...kept, useLine], options);
}

function previewTradeComplete(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const partner = scalarOr(data.partner_name, scalarOr(data.with, 'someone'));
  const headline = `Trade completed with ${partner}!`;
  const details = stationSalePreviewLines(data);
  if (details.length === 0) return headlinePreview('TRADE', headline, options);
  return detailPreview('TRADE', headline, details, options);
}

function previewTradeDeclined(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('TRADE', `Trade declined by ${scalarOr(data.from_name, 'someone')}`, options);
}

function previewTradeCancelled(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('TRADE', `Trade cancelled (ID: ${scalarOr(data.trade_id, 'unknown')})`, options);
}

function previewExchangeFill(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const sideRaw = firstLine(nonEmptyString(data.type) ?? '');
  let side: string | undefined;
  if (sideRaw === 'buy_filled') side = 'Buy filled';
  else if (sideRaw === 'sell_filled') side = 'Sell filled';
  else if (sideRaw) side = sideRaw;

  const item = formatNameId(
    firstLine(nonEmptyString(data.item_name) ?? '') || undefined,
    firstLine(nonEmptyString(data.item_id) ?? '') || undefined,
  );
  const quantity = formatIntegerText(data.quantity);
  const price = formatCreditsAmount(data.price_each);
  const total = formatCreditsAmount(data.total);
  const reserve = formatCreditsAmount(data.reserve_bonus);
  const baseId = firstLine(nonEmptyString(data.base_id) ?? '');
  const orderId = firstLine(nonEmptyString(data.order_id) ?? '');
  const counterparty = firstLine(nonEmptyString(data.counterparty) ?? '');

  let economics: string | undefined;
  if (item !== undefined && quantity !== undefined) economics = `${item} x${quantity}`;
  else if (item !== undefined) economics = item;
  else if (quantity !== undefined) economics = `x${quantity}`;
  if (price !== undefined) economics = economics === undefined ? `@ ${price}` : `${economics} @ ${price}`;
  if (total !== undefined) economics = economics === undefined ? `= ${total}` : `${economics} = ${total}`;
  // Beside total. Not added to it.
  if (reserve !== undefined) {
    economics = economics === undefined ? `reserve ${reserve}` : `${economics} reserve ${reserve}`;
  }

  const place = baseId ? `at ${baseId}` : undefined;
  const stem = side ?? 'Exchange order filled';
  let headline = stem;
  if (economics !== undefined && place !== undefined) headline = `${stem}: ${economics} ${place}`;
  else if (economics !== undefined) headline = `${stem}: ${economics}`;
  else if (place !== undefined) headline = `${stem} ${place}`;
  if (counterparty) headline = `${headline} from ${counterparty}`;

  if (!orderId) return headlinePreview('FILL', headline, options);
  return detailPreview('FILL', headline, [`order_id=${orderId}`], options);
}

function cappedCountSummary(labels: readonly string[], singular: string, cap: number): string | undefined {
  if (labels.length === 0) return undefined;
  const shown = labels.slice(0, cap);
  const noun = labels.length === 1 ? `1 ${singular}` : `${labels.length} ${singular}s`;
  const suffix = labels.length > shown.length ? `, +${labels.length - shown.length} more` : '';
  return `${noun}: ${shown.join(', ')}${suffix}`;
}

function summarizeGiftItems(value: unknown, cap: number): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const labels: string[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const label = firstLine(nonEmptyString(row.name) ?? nonEmptyString(row.item_id) ?? '');
    if (!label) continue;
    const quantity = positiveNumber(row.quantity);
    labels.push(quantity !== undefined ? `${label}×${quantity}` : label);
  }
  return cappedCountSummary(labels, 'item', cap);
}

function summarizeGiftShips(value: unknown, cap: number): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const labels: string[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const classLabel = firstLine(
      nonEmptyString(row.class_name) ?? nonEmptyString(row.class_id) ?? nonEmptyString(row.ship_id) ?? '',
    );
    if (!classLabel) continue;
    const customName = firstLine(nonEmptyString(row.custom_name) ?? '');
    labels.push(customName ? `${classLabel} "${customName}"` : classLabel);
  }
  return cappedCountSummary(labels, 'ship', cap);
}

function previewGiftReceived(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const sender = firstLine(scalarOr(data.sender, 'Someone')) || 'Someone';
  const baseId = firstLine(nonEmptyString(data.base_id) ?? '');
  const parts: string[] = [];
  const credits = positiveNumber(data.credits);
  if (credits !== undefined) parts.push(`${credits} credits`);
  const items = summarizeGiftItems(data.items, 3);
  if (items !== undefined) parts.push(items);
  const ships = summarizeGiftShips(data.ships, 2);
  if (ships !== undefined) parts.push(ships);

  let headline = `Gift from ${sender}`;
  if (baseId) headline += ` at ${baseId}`;
  if (parts.length > 0) headline += ` — ${parts.join(', ')}`;

  const note = safeScalar(data.message);
  const noteLine = note !== undefined ? firstLine(String(note)) : '';
  const details = noteLine ? [`Note: ${noteLine}`] : [];
  return details.length > 0
    ? detailPreview('GIFT', headline, details, options)
    : headlinePreview('GIFT', headline, options);
}

function previewFriendRequest(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('FRIEND', `${scalarOr(data.from_name, 'Someone')} sent you a friend request`, options);
}

function previewFriendRequestAccepted(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const who = scalarOr(data.from_name, scalarOr(data.username, 'Someone'));
  return headlinePreview('FRIEND', `${who} accepted your friend request!`, options);
}

function previewFriendRemoved(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const who = scalarOr(data.from_name, scalarOr(data.username, 'Someone'));
  return headlinePreview('FRIEND', `${who} removed you as a friend`, options);
}

function previewFriendOnline(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('FRIEND', `${scalarOr(data.username, 'A friend')} is now online`, options);
}

function previewFriendOffline(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('FRIEND', `${scalarOr(data.username, 'A friend')} went offline`, options);
}

function previewFactionInvite(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const factionId = scalarOr(data.faction_id, '');
  return detailPreview(
    'FACTION',
    `You've been invited to join ${scalarOr(data.faction_name, 'a faction')}`,
    [`Use: faction join faction_id=${factionId} or faction decline_invite faction_id=${factionId}`],
    options,
  );
}

function factionMembershipHeadline(prefix: string, parts: readonly string[]): string {
  return parts.length > 0 ? `${prefix}: ${parts.join(', ')}` : prefix;
}

function previewFactionKick(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const name = sentPreviewLine(data.faction_name);
  const actor = sentPreviewLine(data.kicked_by);
  let headline = 'Kicked from your faction';
  if (name !== undefined && actor !== undefined) headline = `Kicked from ${name} by ${actor}`;
  else if (name !== undefined) headline = `Kicked from ${name}`;
  else if (actor !== undefined) headline = `Kicked by ${actor}`;
  return { ...headlinePreview('FACTION', headline, options), severity: 'danger' };
}

function previewFactionPromote(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const name = sentPreviewLine(data.faction_name);
  const oldRole = sentPreviewLine(data.old_role);
  const newRole = sentPreviewLine(data.new_role);
  const actor = sentPreviewLine(data.promoted_by);
  const parts: string[] = [];
  if (name !== undefined) parts.push(name);
  if (oldRole !== undefined && newRole !== undefined) parts.push(`${oldRole} → ${newRole}`);
  else if (newRole !== undefined) parts.push(`now ${newRole}`);
  else if (oldRole !== undefined) parts.push(`was ${oldRole}`);
  if (actor !== undefined) parts.push(`by ${actor}`);
  return { ...headlinePreview('FACTION', factionMembershipHeadline('Role changed', parts), options), severity: 'info' };
}

function previewFactionWithdrawInvite(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const identity = formatNameId(sentPreviewLine(data.faction_name), sentPreviewLine(data.faction_id));
  const actor = sentPreviewLine(data.withdrawn_by);
  const parts: string[] = [];
  if (identity !== undefined) parts.push(identity);
  if (actor !== undefined) parts.push(`by ${actor}`);
  return {
    ...headlinePreview('FACTION', factionMembershipHeadline('Invite withdrawn', parts), options),
    severity: 'warning',
  };
}

function preferDiplomacyMessage(data: Record<string, unknown>, synthesized: string): string {
  const message = safeScalar(data.message);
  return message !== undefined ? firstLine(String(message)) : synthesized;
}

function factionName(data: Record<string, unknown>, nameKey: string, tagKey?: string, fallback = 'a faction'): string {
  const name = scalarOr(data[nameKey], fallback);
  const tag = tagKey !== undefined ? safeScalar(data[tagKey]) : undefined;
  return tag !== undefined ? `${name} [${tag}]` : name;
}

function previewFactionWarDeclared(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const aggressor = safeScalar(data.aggressor_faction_name);
  const defender = safeScalar(data.defender_faction_name);
  const synthesized =
    aggressor !== undefined || defender !== undefined
      ? `${factionName(data, 'aggressor_faction_name')} declared war on ${factionName(data, 'defender_faction_name', undefined, 'your faction')}!`
      : 'A faction declared war';
  const details: string[] = [];
  const warName = previewNonBlank(data.war_name);
  if (warName !== undefined) details.push(`war_name: ${warName}`);
  if (typeof data.declared_back === 'boolean') details.push(`declared_back: ${data.declared_back ? 'yes' : 'no'}`);
  const reason = safeScalar(data.reason);
  if (reason !== undefined) details.push(`Reason: ${reason}`);
  return detailPreview('WAR', preferDiplomacyMessage(data, synthesized), details, options);
}

function previewFactionPeaceProposal(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const from = safeScalar(data.from_faction_name);
  const synthesized = from !== undefined ? `${from} proposed peace!` : 'Peace proposed';
  const details: string[] = [];
  const terms = safeScalar(data.terms);
  if (terms !== undefined) details.push(`Terms: ${terms}`);
  const headline = preferDiplomacyMessage(data, synthesized);
  return details.length > 0
    ? detailPreview('PEACE', headline, details, options)
    : headlinePreview('PEACE', headline, options);
}

function previewFactionPeaceAccepted(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const name = safeScalar(data.faction_name);
  const synthesized = name !== undefined ? `${name} accepted peace` : 'Peace accepted';
  return headlinePreview('PEACE', preferDiplomacyMessage(data, synthesized), options);
}

function previewFactionAllianceProposal(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const from = factionName(data, 'from_faction_name', 'from_faction_tag');
  return headlinePreview('FACTION', preferDiplomacyMessage(data, `${from} proposed an alliance`), options);
}

function previewCountText(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

function previewNonBlank(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.trim() !== '' ? value : undefined;
}

function previewFactionTreaty(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const firstLine = typeof data.message === 'string' ? (data.message.split(/\r?\n/, 1)[0] ?? '') : '';
  const headline = firstLine.trim() !== '' ? firstLine : 'Treaty';
  const details: string[] = [];
  for (const key of ['event', 'kind', 'status', 'name', 'declaration_type'] as const) {
    const value = previewNonBlank(data[key]);
    if (value !== undefined) details.push(`${key}: ${value}`);
  }
  const credits = previewCountText(data.credits);
  if (credits !== undefined) details.push(`credits: ${credits}`);
  const treatyIdLine = typeof data.treaty_id === 'string' ? (data.treaty_id.split(/\r?\n/, 1)[0] ?? '') : '';
  const use = treatyIdLine.trim() !== '' ? `Use: faction treaty_view treaty_id=${treatyIdLine}` : undefined;
  const room = use !== undefined ? Math.max(0, options.maxDetails - 1) : options.maxDetails;
  const kept = details.slice(0, room);
  if (use !== undefined) kept.push(use);
  return kept.length > 0
    ? detailPreview('TREATY', headline, kept, options)
    : headlinePreview('TREATY', headline, options);
}

function previewFactionAllianceFormed(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const withFaction = factionName(data, 'with_faction_name', 'with_faction_tag');
  return headlinePreview('FACTION', preferDiplomacyMessage(data, `Alliance formed with ${withFaction}`), options);
}

function previewFactionAllianceBroken(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const by = factionName(data, 'by_faction_name', 'by_faction_tag');
  return headlinePreview('FACTION', preferDiplomacyMessage(data, `${by} broke the alliance`), options);
}

function mobileBaseEscrowDetail(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts: string[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const itemId = nonEmptyString(row.item_id);
    const quantity = row.quantity;
    if (itemId === undefined || typeof quantity !== 'number' || !Number.isInteger(quantity)) continue;
    parts.push(`${quantity}x ${itemId}`);
  }
  return parts.length > 0 ? `escrow ${parts.join(', ')}` : 'escrow none';
}

function previewFactionMobileBaseUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const event = nonEmptyString(data.event);
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const base = isRecord(data.mobile_base) ? data.mobile_base : undefined;
  const name = base !== undefined ? nonEmptyString(base.name) : undefined;

  let phrase = 'updated';
  if (event === 'jump_preparing') phrase = 'is preparing to jump';
  else if (event === 'jump_cancelled') phrase = 'jump cancelled';
  else if (event === 'jump_cancelled_combat') phrase = 'jump cancelled by combat';
  else if (event === 'jump_arrived') phrase = 'arrived';

  let severity: NotificationSeverity = 'info';
  if (event === 'jump_arrived') severity = 'success';
  else if (event === 'jump_cancelled') severity = 'warning';
  else if (event === 'jump_cancelled_combat') severity = 'danger';

  const headline = messageLine
    ? messageLine
    : name !== undefined
      ? `${name} ${phrase}`
      : data.mobile_base === null
        ? 'Mobile base unavailable'
        : 'Mobile base update';

  const details: string[] = [];
  if (event !== undefined) details.push(`event ${event}`);

  if (base !== undefined) {
    const baseId = nonEmptyString(base.base_id);
    if (name !== undefined && baseId !== undefined) {
      const line = `${name} (${baseId})`;
      if (!headline.includes(line)) details.push(line);
    }
    const state = isRecord(base.mobile_base) ? base.mobile_base : undefined;
    const lifecycle = state !== undefined ? nonEmptyString(state.lifecycle) : undefined;
    if (lifecycle !== undefined) {
      const line = `lifecycle ${lifecycle}`;
      if (!headline.includes(line)) details.push(line);
    }
    const systemId = nonEmptyString(base.system_id);
    if (systemId !== undefined) {
      const line = `in ${systemId}`;
      if (!headline.includes(line)) details.push(line);
    }
    const origin = state !== undefined && isRecord(state.origin) ? state.origin : undefined;
    const originSystem = origin !== undefined ? nonEmptyString(origin.system_id) : undefined;
    if (originSystem !== undefined) {
      const line = `from ${originSystem}`;
      if (!headline.includes(line)) details.push(line);
    }
    if (base.wrecked === true && !headline.includes('wrecked')) details.push('wrecked');
    if (state !== undefined && 'refundable_item_escrow' in state) {
      const line = mobileBaseEscrowDetail(state.refundable_item_escrow);
      if (line !== undefined && !headline.includes(line)) details.push(line);
    }
  }

  const kept = details
    .map((line) => truncate(line, options))
    .filter((line) => line.length > 0)
    .slice(0, Math.max(0, options.maxDetails - 1));
  kept.push(truncate('Use: faction get_mobile_base', options));

  return {
    tag: 'MOBILE BASE',
    headline: truncate(headline, options),
    details: kept,
    severity,
  };
}

// Countdown owns the headline so table Message still shows Ns when message is long.
function previewServerRestartWarning(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const seconds = finiteNumber(data.seconds_until_restart);
  const targetVersion = safeScalar(data.target_version);
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : undefined;

  let headline: string;
  if (seconds !== undefined) {
    headline = `Server restart in ${seconds}s`;
    if (targetVersion !== undefined) headline += ` (${targetVersion})`;
  } else if (messageLine) {
    headline = messageLine;
  } else {
    headline = 'Server restart warning';
  }

  const details: string[] = [];
  if (messageLine && messageLine !== headline && !headline.includes(messageLine)) {
    details.push(messageLine);
  }

  return {
    ...detailPreview('SYSTEM', headline, details, options),
    severity: 'warning',
  };
}

function previewDroneAdrift(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const droneType = safeScalar(data.drone_type);
  const poiId = safeScalar(data.poi_id);
  const systemId = safeScalar(data.system_id);
  const droneId = safeScalar(data.drone_id);
  const hasLocation = droneType !== undefined || poiId !== undefined || systemId !== undefined || droneId !== undefined;

  let headline: string;
  if (!hasLocation) {
    headline = 'A drone is adrift';
  } else {
    headline = `Your ${droneType !== undefined ? droneType : 'drone'} drone is adrift at ${poiId !== undefined ? poiId : 'unknown POI'} in ${systemId !== undefined ? systemId : 'unknown system'}`;
    if (droneId !== undefined) headline += ` (ID: ${droneId})`;
  }

  const details: string[] = [];
  if (droneId !== undefined) {
    details.push(`Use: drone get drone_id=${droneId}`);
    details.push(`Use: drone recall drone_id=${droneId}`);
  }

  return {
    ...detailPreview('DRONE', headline, details, options),
    severity: 'warning',
  };
}

function previewBaseRaidUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const current = finiteNumber(data.current_health) ?? exactIntegerDigits(data.current_health) ?? 0;
  const max = finiteNumber(data.max_health) ?? exactIntegerDigits(data.max_health) ?? 0;
  const dpt = finiteNumber(data.damage_per_tick) ?? exactIntegerDigits(data.damage_per_tick) ?? 0;
  return headlinePreview('RAID', `${scalarOr(data.base_name, 'base')}: ${current}/${max} HP (-${dpt}/tick)`, options);
}

function previewBaseDestroyed(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const details: string[] = [];
  const wreckId = safeScalar(data.wreck_id);
  if (wreckId !== undefined) details.push(`Wreck ID for looting: ${wreckId}`);
  return detailPreview('BASE DESTROYED', `${scalarOr(data.base_name, 'base')} has been destroyed!`, details, options);
}

function previewScanResult(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const target = scalarOr(data.username, scalarOr(data.target_id, 'unknown'));
  if (data.success) {
    const revealed = stringList(data.revealed_info);
    const details: string[] = [];
    const shipClass = safeScalar(data.ship_class);
    if (shipClass !== undefined) details.push(`Ship: ${shipClass}`);
    const hull = safeScalar(data.hull);
    if (hull !== undefined) details.push(`Hull: ${hull}`);
    const shield = safeScalar(data.shield);
    if (shield !== undefined) details.push(`Shield: ${shield}`);
    const cloaked = safeScalar(data.cloaked);
    if (cloaked !== undefined) details.push(`Cloaked: ${cloaked}`);
    return detailPreview('SCAN', `Scan of ${target} revealed: ${revealed.join(', ')}`, details, options);
  }
  return headlinePreview('SCAN', `Scan of ${target} failed - insufficient scan power`, options);
}

function previewScanDetected(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const revealed = stringList(data.revealed_info);
  return detailPreview(
    'SCANNED',
    `You were scanned by ${scalarOr(data.scanner_username, 'Unknown')} (${scalarOr(data.scanner_ship_class, 'unknown')})`,
    [`They learned: ${revealed.join(', ')}`],
    options,
  );
}

// ── Remainder domain pure previews (PR7c) ───────────────────────────────────
// mining, drones, skills, queue, version, poi_*, reconnected, pilotless, action_error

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

function previewDroneUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview(
    'DRONE',
    `Your ${scalarOr(data.drone_type, 'drone')} drone dealt ${damageLabel(data.damage, 0)} damage to ${scalarOr(data.target_id, 'target')}`,
    options,
  );
}

function previewDroneDestroyed(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview(
    'DRONE',
    `Your ${scalarOr(data.drone_type, 'drone')} drone was destroyed! (ID: ${scalarOr(data.drone_id, '')})`,
    options,
  );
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

function previewActionError(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const command = scalarOr(data.command, 'action');
  const tick = safeScalar(data.tick);
  const tickLabel = tick !== undefined ? String(tick) : '?';
  const code = safeScalar(data.code);
  const error = safeScalar(data.message) ?? code ?? 'unknown error';
  const headline = truncate(`${command} failed (tick ${tickLabel}): ${firstLine(String(error))}`, options);

  const details: string[] = [];
  const codeText = code !== undefined ? String(code) : undefined;
  const willAppendCode = Boolean(codeText && String(error) !== codeText);

  if (codeText && isMissingMaterialErrorCode(codeText)) {
    const rows = parseMissingMaterialRows(data.details);
    const missingLine = formatMissingMaterialsPreview(rows, {
      limit: options.maxDetails,
      maxChars: Math.min(options.maxLineLength, TABLE_DETAIL_FOLD_LIMIT),
    });
    if (missingLine && details.length < options.maxDetails) details.push(missingLine);
  }

  if (isRecord(data.details)) {
    const codeReserve = willAppendCode && details.length < options.maxDetails ? 1 : 0;
    const maxKeys = Math.max(0, options.maxDetails - details.length - codeReserve);
    for (const bit of collectScalarBits(data.details, {
      preferredKeys: GENERIC_SCALAR_KEYS,
      maxKeys,
    })) {
      details.push(truncate(bit, options));
    }
  }

  if (willAppendCode && details.length < options.maxDetails) {
    details.push(`code=${codeText}`);
  }

  return { tag: 'ACTION FAILED', headline, details };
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

const TYPED_MOVE_LOCATION_KEYS = ['system_name', 'poi_name', 'base_id', 'base_name', 'system_id', 'poi_id'] as const;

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

function previewUnsolicitedMoveTyped(
  tag: string,
  fallbackHeadline: string,
  data: Record<string, unknown>,
  options: ResolvedPreviewOptions,
  extras: { alwaysUseGetStatus?: boolean } = {},
): NotificationPreview {
  const message = safeScalar(data.message);
  const headline = message !== undefined ? firstLine(String(message)) : fallbackHeadline;
  const details: string[] = [];
  const loc = isRecord(data.location) ? data.location : data;
  const dockLine = formatDockStateLine(loc);
  if (dockLine) {
    details.push(dockLine);
  } else {
    details.push(...locationScalarDetails(loc));
  }
  if (extras.alwaysUseGetStatus) details.push('Use: get_status');
  return details.length ? detailPreview(tag, headline, details, options) : headlinePreview(tag, headline, options);
}

function previewFleetDock(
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

function formatMissionAutoCompleteRewards(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const bits: string[] = [];
  const credits = formatIntegerText(value.credits);
  if (credits !== undefined) bits.push(`${credits} cr`);
  const xp = formatCountMap(value.skill_xp);
  if (xp) bits.push(`XP: ${xp}`);
  return bits.length ? bits.join(', ') : undefined;
}

function previewCompleteMission(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const title = safeScalar(data.mission_title);
  const id = safeScalar(data.mission_id);
  const rewards = formatMissionAutoCompleteRewards(data.rewards);
  const lead = title !== undefined ? `Mission complete: ${firstLine(String(title))}` : 'Mission complete';
  const headline = rewards ? `${lead} — ${rewards}` : lead;
  const details: string[] = [];
  if (id !== undefined && title === undefined) details.push(`id ${id}`);
  const preview = details.length
    ? detailPreview('MISSION', headline, details, options)
    : headlinePreview('MISSION', headline, options);
  return { ...preview, severity: 'success' };
}

function previewError(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const code = safeScalar(data.code);
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const codeText = code !== undefined ? String(code) : undefined;

  let headline: string;
  if (messageLine && codeText && messageLine !== codeText) {
    headline = `${codeText}: ${messageLine}`;
  } else if (messageLine) {
    headline = messageLine;
  } else if (codeText) {
    headline = codeText;
  } else {
    headline = 'Error';
  }

  const details: string[] = [];
  const pending = safeScalar(data.pending_command);
  if (pending !== undefined) details.push(`pending: ${pending}`);

  if (isRecord(data.details)) {
    const maxKeys = Math.max(0, options.maxDetails - details.length);
    for (const bit of collectScalarBits(data.details, {
      preferredKeys: GENERIC_SCALAR_KEYS,
      maxKeys,
    })) {
      details.push(truncate(bit, options));
    }
  } else {
    const detailsScalar = safeScalar(data.details);
    if (detailsScalar !== undefined) details.push(truncate(firstLine(String(detailsScalar)), options));
  }

  return {
    ...detailPreview('ERROR', headline, details, options),
    severity: 'danger',
  };
}

const FLEET_ACTION_FALLBACKS: Readonly<Record<string, (data: Record<string, unknown>) => string>> = {
  fleet_leader_promoted: (data) => {
    const leader = safeScalar(data.new_leader);
    return leader !== undefined ? `Fleet leadership passed to ${leader}` : 'Fleet leadership changed';
  },
  fleet_disbanded: () => 'Fleet disbanded',
  fleet_member_died: (data) => {
    const name = safeScalar(data.player_name);
    return name !== undefined ? `${name} was destroyed and has left the fleet` : 'A fleet member was destroyed';
  },
};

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

/** Do not treat a longer token as already showing this fact (`Sol` inside `Solar`). */
function textHasFact(text: string, fact: string): boolean {
  let from = 0;
  while (from < text.length) {
    const at = text.indexOf(fact, from);
    if (at < 0) return false;
    const next = text[at + fact.length];
    if (next === undefined || /[\s,.;:!?)\]]/.test(next)) return true;
    from = at + fact.length;
  }
  return false;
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
    if (id !== undefined && !headline.includes(id)) return `→ ${id}`;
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

function previewOk(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const action = previewToken(data.action);
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';

  // type artillery_hit omits action. Do not read it as a fleet, arrival, or combat frame.
  if (previewToken(data.type) === 'artillery_hit') {
    return previewArtilleryHit(data, messageLine, options);
  }

  if (action === 'fleet_dock') {
    return previewFleetDock(data, _notification, options);
  }

  let tag = 'OK';
  let headline = messageLine;
  const details: string[] = [];

  switch (action) {
    case 'fleet_undock':
      tag = 'FLEET';
      headline = messageLine || 'Fleet undocked';
      break;
    case 'fleet_travel':
    case 'fleet_jump': {
      tag = 'FLEET';
      const arrival = safeScalar(data.arrival_tick);
      if (!headline) {
        const verb = action === 'fleet_jump' ? 'Fleet jumping' : 'Fleet traveling';
        const parts = [verb];
        const destination = transitDestinationLabel(data);
        if (destination !== undefined) parts.push(`→ ${destination}`);
        if (arrival !== undefined) parts.push(`(arrival tick ${arrival})`);
        headline = parts.join(' ');
      } else {
        const destination = transitDestinationDetail(headline, data);
        if (destination !== undefined) details.push(destination);
        if (arrival !== undefined && !headline.includes(String(arrival))) {
          details.push(`arrival tick ${arrival}`);
        }
      }
      if (action === 'fleet_jump') {
        const bearing = formatFiniteNumberAsSent(data.bearing);
        if (bearing !== undefined) details.push(`bearing ${bearing}`);
      }
      break;
    }
    case 'fleet_pathfinder_redirect': {
      tag = 'FLEET';
      if (!headline) headline = 'Fleet pathfinder redirect';
      const bearing = formatFiniteNumberAsSent(data.bearing);
      if (bearing !== undefined) details.push(`bearing ${bearing}`);
      break;
    }
    case 'arrived':
    case 'jumped':
    case 'pathfinder_arrival':
      headline = arrivalOkHeadline(action, data, messageLine, options);
      break;
    default: {
      if (!headline) {
        headline = action ? String(safeScalar(data.action)) : 'OK';
      }
      const identity = fleetDockIdentity(data);
      if (identity && !headline.includes(identity)) details.push(identity);
      if (action === 'travel' || action === 'jump') {
        const destination = transitDestinationDetail(headline, data);
        if (destination !== undefined) details.push(destination);
        if (action === 'jump') {
          const fuel = formatFiniteNumberAsSent(data.fuel);
          if (fuel !== undefined && !headline.includes(`fuel ${fuel}`)) details.push(`fuel ${fuel}`);
        }
      } else {
        const destination = safeScalar(data.destination);
        if (destination !== undefined && !headline.includes(String(destination))) {
          details.push(`→ ${destination}`);
        }
      }
      break;
    }
  }

  if (!headline) headline = 'OK';
  const preview = details.length
    ? detailPreview(tag, headline, details, options)
    : headlinePreview(tag, headline, options);
  if (action !== 'jumped' && action !== 'pathfinder_arrival') return preview;
  const lawLines = jumpArrivalLawLines(data)
    .map((line) => truncate(line, options))
    .filter((line) => line.length > 0);
  if (lawLines.length === 0) return preview;
  return { ...preview, details: [...preview.details, ...lawLines] };
}

function previewFleet(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const action = previewToken(data.action);
  const fallbackFn =
    action !== undefined && Object.hasOwn(FLEET_ACTION_FALLBACKS, action) ? FLEET_ACTION_FALLBACKS[action] : undefined;
  const fallback = fallbackFn ? fallbackFn(data) : action ? `Fleet ${action}` : 'Fleet update';
  const headline = messageLine || fallback;

  const details: string[] = [];
  const leader = safeScalar(data.new_leader);
  if (leader !== undefined && !headline.includes(String(leader))) details.push(`leader ${leader}`);
  const member = safeScalar(data.player_name);
  if (member !== undefined && !headline.includes(String(member))) details.push(String(member));

  return details.length
    ? detailPreview('FLEET', headline, details, options)
    : headlinePreview('FLEET', headline, options);
}

// OpenAPI remainder (0.598.3 fallbacks)

function positiveFinite(value: unknown): number | undefined {
  const n = finiteNumber(value);
  return n !== undefined && n > 0 ? n : undefined;
}

function formatRepossessedDigest(value: unknown, limit = 6): string | undefined {
  const names = stringList(value);
  if (!names.length) return undefined;
  const shown = names.slice(0, limit).join(', ');
  const extra = names.length > limit ? `, +${names.length - limit} more` : '';
  return `Repossessed: ${shown}${extra}`;
}

function ranchPoachedFallback(data: Record<string, unknown>): string {
  const killer = nonEmptyString(data.killer_name);
  const species = nonEmptyString(data.species_name);
  const ranch = nonEmptyString(data.ranch_name);
  if (killer !== undefined) {
    if (species !== undefined && ranch !== undefined) return `${killer} poached ${species} at ${ranch}`;
    if (species !== undefined) return `${killer} poached ${species}`;
    return ranch !== undefined ? `${killer} poached at ${ranch}` : `${killer} poached`;
  }
  return ranch !== undefined ? `Ranch poached at ${ranch}` : 'Ranch poached';
}

function formatBattleSidesDigest(value: unknown): string | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const sides: Array<{ sideId: number; playerCount: number }> = [];
  for (const entry of value) {
    if (!isRecord(entry)) return undefined;
    const sideId = finiteNumber(entry.side_id);
    const playerCount = finiteNumber(entry.player_count);
    if (sideId === undefined || playerCount === undefined) return undefined;
    sides.push({ sideId, playerCount });
  }
  sides.sort((left, right) => left.sideId - right.sideId);
  return sides.map((side) => String(side.playerCount)).join('v');
}

function formatPlayerScanDigest(players: unknown, limit = 6): string {
  const rows = records(players);
  const entries: string[] = [];
  for (const row of rows) {
    const name = nonEmptyString(row.username) ?? nonEmptyString(row.id);
    if (name === undefined) continue;
    const hull = finiteNumber(row.hull_pct);
    entries.push(hull === undefined ? name : `${name} (${hull}% hull)`);
  }
  if (!entries.length) return 'no ships detected';
  const shown = entries.slice(0, limit).join(' · ');
  const extra = entries.length > limit ? `, +${entries.length - limit} more` : '';
  return `${shown}${extra}`;
}

function surveyRemainingLabel(remaining: unknown): string | undefined {
  if (remaining === -1) return 'unlimited';
  if (remaining === 0) return 'depleted';
  const n = finiteNumber(remaining);
  return n === undefined ? undefined : `${n} left`;
}

function formatSurveyResourceDigest(resources: unknown, limit = 6): string {
  const rows = records(resources);
  const entries: string[] = [];
  for (const row of rows) {
    const resourceId = nonEmptyString(row.resource_id);
    if (resourceId === undefined) continue;
    const richness = finiteNumber(row.richness);
    const remainingLabel = surveyRemainingLabel(row.remaining);
    let token = resourceId;
    if (richness !== undefined) token = `${resourceId} richness ${richness}`;
    if (remainingLabel !== undefined) token = `${token}, ${remainingLabel}`;
    entries.push(token);
  }
  if (!entries.length) return 'no deposits';
  const shown = entries.slice(0, limit).join(' · ');
  const extra = entries.length > limit ? `, +${entries.length - limit} more` : '';
  return `${shown}${extra}`;
}

function headlineAlreadyHasCount(headline: string, line: string): boolean {
  let from = 0;
  while (from < headline.length) {
    const index = headline.indexOf(line, from);
    if (index < 0) return false;
    const before = index === 0 ? '' : headline[index - 1];
    if (!before || !/\d/.test(before)) return true;
    from = index + 1;
  }
  return false;
}

function previewFacilityRentWarning(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const base = formatNameId(nonEmptyString(data.base_name), nonEmptyString(data.base_id));
  const headline = messageLine || (base ? `Rent overdue at ${base}` : 'Rent overdue');

  const details: string[] = [];
  if (base !== undefined && !headline.includes(base)) details.push(base);
  const factionId = nonEmptyString(data.faction_id);
  if (factionId !== undefined) {
    const line = `faction ${factionId}`;
    if (!headline.includes(line)) details.push(line);
  }
  const owed = formatCreditsAmount(data.credits_owed);
  if (owed !== undefined) {
    const line = `${owed} owed`;
    if (!headline.includes(line)) details.push(line);
  }
  // Finite number or bigint, including 0. Grace is not printed. "260 cycles missed" is not "0 cycles missed".
  const missed = formatIntegerText(data.missed_cycles);
  if (missed !== undefined) {
    const line = `${missed} cycles missed`;
    if (!headlineAlreadyHasCount(headline, line)) details.push(line);
  }
  const behind = positiveFinite(data.facilities_behind);
  if (behind !== undefined) {
    const line = `${behind} facilities behind`;
    if (!headline.includes(line)) details.push(line);
  }

  const preview = details.length
    ? detailPreview('RENT', headline, details, options)
    : headlinePreview('RENT', headline, options);
  return { ...preview, severity: 'warning' };
}

function previewFacilityReclaimed(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const base = formatNameId(nonEmptyString(data.base_name), nonEmptyString(data.base_id));
  const headline = messageLine || (base ? `Facilities repossessed at ${base}` : 'Facilities repossessed');

  const details: string[] = [];
  if (base !== undefined && !headline.includes(base)) details.push(base);
  const factionId = nonEmptyString(data.faction_id);
  if (factionId !== undefined) {
    const line = `faction ${factionId}`;
    if (!headline.includes(line)) details.push(line);
  }
  const digest = formatRepossessedDigest(data.facilities);
  if (digest !== undefined && !headline.includes(digest)) details.push(digest);

  const preview = details.length
    ? detailPreview('FACILITY', headline, details, options)
    : headlinePreview('FACILITY', headline, options);
  return { ...preview, severity: 'danger' };
}

function previewStationRepaired(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const baseName = nonEmptyString(data.base_name);
  const baseId = nonEmptyString(data.base_id);
  const headline = baseName
    ? `${baseName} is back in service`
    : baseId
      ? `${baseId} is back in service`
      : 'Station is back in service';

  const details: string[] = [];
  const systemId = nonEmptyString(data.system_id);
  if (systemId !== undefined) {
    const line = `in ${systemId}`;
    if (!headline.includes(line)) details.push(line);
  }

  const preview = details.length
    ? detailPreview('STATION', headline, details, options)
    : headlinePreview('STATION', headline, options);
  return { ...preview, severity: 'success' };
}

function previewRanchPoached(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const headline = messageLine || ranchPoachedFallback(data);

  const details: string[] = [];
  const herdLeft = finiteNumber(data.herd_left);
  if (herdLeft !== undefined) {
    const line = `herd left ${herdLeft}`;
    if (!headline.includes(line)) details.push(line);
  }
  const poi = formatNameId(nonEmptyString(data.poi_name), nonEmptyString(data.poi_id));
  const systemId = nonEmptyString(data.system_id);
  const location = poi !== undefined && systemId !== undefined ? `${poi}, ${systemId}` : (poi ?? systemId);
  if (location !== undefined && !headline.includes(location)) details.push(location);

  const preview = details.length
    ? detailPreview('RANCH', headline, details, options)
    : headlinePreview('RANCH', headline, options);
  return { ...preview, severity: 'warning' };
}

function sentPreviewLine(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const line = value.split(/\r?\n/, 1)[0] ?? '';
  return nonEmptyString(line) ? line : undefined;
}

function previewHazardWarning(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = sentPreviewLine(data.message);
  const details: string[] = [];
  const poiName = sentPreviewLine(data.poi_name);
  if (poiName !== undefined) details.push(`POI: ${poiName}`);
  const hazard = hazardLabelParts(data.hazard);
  const hazardParts = [hazard.type, hazard.severity].filter((part): part is string => part !== undefined);
  if (hazardParts.length) details.push(`Hazard: ${hazardParts.join(' ')}`);
  const hull = formatIntegerText(data.hull);
  if (hull !== undefined) details.push(`Hull: ${hull}`);
  const maxHull = formatIntegerText(data.max_hull);
  if (maxHull !== undefined) details.push(`Max hull: ${maxHull}`);
  const dose = formatIntegerText(data.dose_pct);
  if (dose !== undefined) details.push(`Dose: ${dose}%`);

  const headline = message ?? 'Hazard warning';
  const preview = details.length
    ? detailPreview('HAZARD', headline, details, options)
    : headlinePreview('HAZARD', headline, options);
  return { ...preview, severity: 'warning' };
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

function previewPathfinderStorm(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const deflected = data.deflected === true ? true : data.deflected === false ? false : undefined;
  const sent = sentPreviewLine(data.message);
  const raw =
    sent ??
    (deflected === true
      ? 'Storm deflected your heading'
      : deflected === false
        ? 'Storm buffeted the ship; heading held'
        : 'Pathfinder storm');
  const severity: NotificationSeverity = deflected === false ? 'info' : 'warning';
  const deflectedTrueDetail = 'Deflected: true; Use: get_location';
  const useGetLocation = 'Use: get_location';
  const candidate = deflected === true ? deflectedTrueDetail : deflected === false ? 'Deflected: false' : undefined;

  const previewFor = (headline: string, details: string[]): NotificationPreview => {
    const preview =
      details.length > 0
        ? detailPreview('STORM', headline, details, options)
        : headlinePreview('STORM', headline, options);
    return { ...preview, severity };
  };

  if (candidate === undefined || options.maxDetails <= 0) return previewFor(raw, []);

  const budget = options.maxLineLength;
  const sep = '; ';
  if (candidate.length > TABLE_DETAIL_FOLD_LIMIT || candidate.length > budget) return previewFor(raw, [candidate]);

  const budgetDetail = (detail: string): { headline: string; details: string[]; kept?: string } => {
    const maxHeadline = budget - sep.length - detail.length;
    if (maxHeadline <= 1) return { headline: truncateToBudget(detail, budget), details: [detail] };
    const kept = truncateToBudget(raw, maxHeadline);
    if (kept.includes(detail)) return { headline: raw, details: [] };
    return { headline: kept, details: [detail], kept };
  };

  let fitted = budgetDetail(candidate);
  if (
    fitted.kept !== undefined &&
    deflected === true &&
    fitted.kept.includes('Deflected: true') &&
    !fitted.kept.includes(useGetLocation)
  ) {
    fitted = budgetDetail(useGetLocation);
  }
  return previewFor(fitted.headline, fitted.details);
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
  if (message !== undefined && !headline.includes(message)) details.push(firstLine(message));
  const tradeId = nonEmptyString(data.trade_id);
  if (tradeId !== undefined && !headline.includes(tradeId)) details.push(`trade ${tradeId}`);
  const startTick = formatIntegerText(data.start_tick);
  if (startTick !== undefined) {
    const line = `start tick ${startTick}`;
    if (!headline.includes(line)) details.push(line);
  }

  const preview = details.length
    ? detailPreview('HOLD', headline, details, options)
    : headlinePreview('HOLD', headline, options);
  return { ...preview, severity: event === 'ended' ? 'info' : 'warning' };
}

/** Integer tick as sent, including 0. Floats, strings, and other values are omitted. */
function battleFeedTickText(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isInteger(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

/** First line, trimmed. Blank and non-strings are omitted. */
function battleFeedText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = (value.split(/\r?\n/, 1)[0] ?? '').trim();
  return text || undefined;
}

function battleFeedShipText(ship: Record<string, unknown>): string | undefined {
  const name = battleFeedText(ship.name);
  const tags: string[] = [];
  const kind = battleFeedText(ship.kind);
  const status = battleFeedText(ship.status);
  if (kind !== undefined) tags.push(kind);
  if (status !== undefined) tags.push(status);
  if (ship.own === true) tags.push('own');
  if (name !== undefined && tags.length > 0) return `${name} (${tags.join(', ')})`;
  if (name !== undefined) return name;
  if (tags.length > 0) return `(${tags.join(', ')})`;
  return undefined;
}

function battleFeedShipsClause(value: unknown): string | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const parts: string[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const text = battleFeedShipText(entry);
    if (text !== undefined) parts.push(text);
  }
  return parts.length > 0 ? parts.join(', ') : undefined;
}

function battleFeedUpdateLine(update: unknown): string | undefined {
  if (!isRecord(update)) return undefined;
  const event = battleFeedText(update.event);
  const battle = isRecord(update.battle) ? update.battle : undefined;
  const battleId = battle !== undefined ? battleFeedText(battle.battle_id) : undefined;
  const place =
    battle !== undefined ? (battleFeedText(battle.system_name) ?? battleFeedText(battle.system_id)) : undefined;
  const ships = battle !== undefined ? battleFeedShipsClause(battle.your_ships) : undefined;
  const head = [event, battleId].filter((part): part is string => part !== undefined).join(' ');
  let line = head;
  if (place !== undefined) line = line.length > 0 ? `${line} in ${place}` : place;
  if (ships !== undefined) line = line.length > 0 ? `${line}: ${ships}` : ships;
  return line.length > 0 ? line : undefined;
}

/** Notification_battle_feed_update. Headline is the update count. No cached battle and no invented location or winner. */
function previewBattleFeedUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const updates = Array.isArray(data.updates) ? data.updates : [];
  const noun = updates.length === 1 ? 'update' : 'updates';
  const tick = battleFeedTickText(data.tick);
  const headline =
    tick !== undefined ? `${updates.length} battle ${noun} (tick ${tick})` : `${updates.length} battle ${noun}`;
  const details = updates
    .map((update) => battleFeedUpdateLine(update))
    .filter((line): line is string => line !== undefined)
    .map((line) => truncate(line, options));
  return {
    tag: 'BATTLE',
    headline: truncate(headline, options),
    details,
  };
}

function previewBattleAlert(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const systemId = nonEmptyString(data.system_id);
  const headline = messageLine || (systemId !== undefined ? `Battle in ${systemId}` : 'Battle alert');

  const details: string[] = [];
  const battleId = nonEmptyString(data.battle_id);
  if (battleId !== undefined) {
    const line = `ID: ${battleId}`;
    if (!headline.includes(line)) details.push(line);
  }
  const poi = battlePoiDetail(data, headline);
  if (poi !== undefined) details.push(poi);
  const sidesDigest = formatBattleSidesDigest(data.sides);
  if (sidesDigest !== undefined && !headline.includes(sidesDigest)) details.push(sidesDigest);

  const preview = details.length
    ? detailPreview('BATTLE', headline, details, options)
    : headlinePreview('BATTLE', headline, options);
  return { ...preview, severity: 'warning' };
}

function previewDroneScan(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const poiId = nonEmptyString(data.poi_id);
  const droneId = nonEmptyString(data.drone_id);
  const headline = poiId !== undefined ? `Scout scan at ${poiId}` : 'Scout scan complete';

  const details: string[] = [];
  if (poiId !== undefined || droneId !== undefined || Array.isArray(data.players)) {
    const digest = formatPlayerScanDigest(data.players);
    if (!headline.includes(digest)) details.push(digest);
  }
  if (droneId !== undefined) {
    const line = `Use: drone get drone_id=${droneId}`;
    if (!headline.includes(line)) details.push(line);
  }

  const preview = details.length
    ? detailPreview('DRONE', headline, details, options)
    : headlinePreview('DRONE', headline, options);
  return { ...preview, severity: 'info' };
}

function droneSurveyHeadline(data: Record<string, unknown>): string {
  const poi = formatNameId(nonEmptyString(data.poi_name), nonEmptyString(data.poi_id));
  const systemId = nonEmptyString(data.system_id);
  if (poi !== undefined && systemId !== undefined) return `Survey of ${poi} in ${systemId}`;
  if (poi !== undefined) return `Survey of ${poi}`;
  if (systemId !== undefined) return `Survey in ${systemId}`;
  return 'Survey complete';
}

function previewDroneSurvey(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const headline = droneSurveyHeadline(data);
  const droneId = nonEmptyString(data.drone_id);
  const hasSurveyFrame =
    droneId !== undefined ||
    nonEmptyString(data.system_id) !== undefined ||
    nonEmptyString(data.poi_id) !== undefined ||
    nonEmptyString(data.poi_name) !== undefined ||
    Array.isArray(data.resources);

  const details: string[] = [];
  if (hasSurveyFrame) {
    const digest = formatSurveyResourceDigest(data.resources);
    if (!headline.includes(digest)) details.push(digest);
  }
  if (droneId !== undefined) {
    const line = `Use: drone get drone_id=${droneId}`;
    if (!headline.includes(line)) details.push(line);
  }

  const preview = details.length
    ? detailPreview('DRONE', headline, details, options)
    : headlinePreview('DRONE', headline, options);
  return { ...preview, severity: 'info' };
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
  const counts = personnelCountLine(action, data);
  if (counts !== undefined && !headline.includes(counts)) details.push(counts);

  const personnel = isRecord(data.personnel) ? data.personnel : undefined;
  if (personnel) {
    const crew = personnelComplementLine('crew', personnel.fit_crew, data.crew_capacity, personnel.injured_crew);
    if (crew !== undefined && !headline.includes(crew)) details.push(crew);
    const marines = personnelComplementLine(
      'marines',
      personnel.fit_marines,
      data.marine_capacity,
      personnel.injured_marines,
    );
    if (marines !== undefined && !headline.includes(marines)) details.push(marines);
  }

  const shipId = nonEmptyString(data.ship_id);
  if (details.length === 0 && shipId !== undefined && !headline.includes(shipId)) {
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
    if (points !== undefined) {
      const line = `${points} pts`;
      if (!headline.includes(line)) details.push(line);
    }
    const category = nonEmptyString(item.category);
    if (category !== undefined && !headline.includes(category)) details.push(category);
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
      const line = `${shown}${extra}`;
      if (!headline.includes(line)) details.push(line);
    }
  }

  const useLine = faction ? 'Use: get_faction_achievements' : 'Use: get_achievements';
  if (!headline.includes(useLine)) details.push(useLine);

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

/**
 * Typed pure preview handlers — sole known-type registry after PR7c.
 * null → fall through to Policy 5 generic path.
 *
 * PR2: table Message special-case types (market, crafting, summaries, commission).
 * PR3: action_result + system (residual dump fixes).
 * PR7a: combat / police / pirate / battle.
 * PR7b: social / trade / friends / faction / base / scan.
 * PR7c: remainder (mining, drones, skills, queue, version, poi, reconnected, pilotless, action_error).
 */

const PREVIEW_HANDLERS: Record<string, PreviewHandler> = {
  market_update: (data, _notification, options) => headlinePreview('MARKET', formatMarketUpdateMessage(data), options),

  crafting_update: (data, _notification, options) =>
    headlinePreview('CRAFTING', formatCraftingUpdateMessage(data), options),

  crafting_summary: (data, _notification, options) =>
    headlinePreview('CRAFTING', formatCraftingSummaryMessage(data), options),

  action_result_summary: (data, _notification, options) =>
    headlinePreview('ACTION RESULTS', formatActionResultSummaryMessage(data), options),

  system_progress_summary: (data, _notification, options) =>
    headlinePreview('SYSTEM', formatSystemProgressSummaryMessage(data), options),

  ship_commission_complete: (data, _notification, options) => {
    const receipt = formatShipCommissionReceipt(data);
    if (!receipt) return null;
    return headlinePreview('SHIP READY', receipt, options);
  },

  // Freight deadline passed (0.549+); always typed — never null to Policy 5
  shipment_overdue: previewShipmentOverdue,
  observation_update: previewObservationUpdate,

  action_result: previewActionResult,
  action_error: previewActionError,
  system: previewSystem,

  combat_update: previewCombatUpdate,
  player_died: previewPlayerDied,
  player_kill: previewPlayerKill,
  police_warning: previewPoliceWarning,
  police_spawn: previewPoliceSpawn,
  police_combat: previewPoliceCombat,
  pirate_warning: previewPirateWarning,
  pirate_spawn: previewPirateSpawn,
  pirate_combat: previewPirateCombat,
  pirate_destroyed: previewPirateDestroyed,
  pirate_radio: previewPirateRadio, // 0.578.1 intercept; coarse type is system, not combat
  battle_started: previewBattleStarted,
  battle_update: previewBattleUpdate,
  battle_damage: previewBattleDamage,
  battle_joined: previewBattleJoined,
  battle_left: previewBattleLeft,
  battle_ended: previewBattleEnded,
  battle_feed_update: previewBattleFeedUpdate,
  arena_challenge: previewArenaChallenge,
  arena_objective: previewArenaObjective, // 0.597.0 NPC waves/verdict; coarse type is system, not combat
  ship_captured: previewShipCaptured,
  prize_update: previewPrizeUpdate,
  // Social domain (PR7b)
  chat_message: previewChatMessage,
  trade_offer_received: previewTradeOfferReceived,
  trade_complete: previewTradeComplete,
  trade_declined: previewTradeDeclined,
  trade_cancelled: previewTradeCancelled,
  exchange_fill: previewExchangeFill,
  gift_received: previewGiftReceived,
  friend_request: previewFriendRequest,
  friend_request_accepted: previewFriendRequestAccepted,
  friend_removed: previewFriendRemoved,
  friend_online: previewFriendOnline,
  friend_offline: previewFriendOffline,
  faction_invite: previewFactionInvite,
  faction_kick: previewFactionKick,
  faction_promote: previewFactionPromote,
  faction_withdraw_invite: previewFactionWithdrawInvite,
  faction_mobile_base_update: previewFactionMobileBaseUpdate,
  faction_war_declared: previewFactionWarDeclared,
  faction_treaty: previewFactionTreaty,
  faction_peace_proposal: previewFactionPeaceProposal,
  faction_peace_accepted: previewFactionPeaceAccepted,
  faction_alliance_proposal: previewFactionAllianceProposal,
  faction_alliance_formed: previewFactionAllianceFormed,
  faction_alliance_broken: previewFactionAllianceBroken,
  server_restart_warning: previewServerRestartWarning,
  drone_adrift: previewDroneAdrift,
  base_raid_update: previewBaseRaidUpdate,
  base_destroyed: previewBaseDestroyed,
  scan_result: previewScanResult,
  scan_detected: previewScanDetected,
  mining_yield: previewMiningYield,
  drone_update: previewDroneUpdate,
  drone_destroyed: previewDroneDestroyed,
  skill_level_up: previewSkillLevelUp,
  skill_xp_gain: previewSkillXpGain,
  pilotless_ship: previewPilotlessShip,
  reconnected: previewReconnected,
  version_info: previewVersionInfo,
  queue_cleared: previewQueueCleared,
  poi_arrival: previewPoiArrival,
  poi_departure: previewPoiDeparture,

  emergency_warp_stabilizer: (data, _notification, options) =>
    previewUnsolicitedMoveTyped('WARP', 'Emergency Warp Stabilizer fired', data, options),
  passenger_stranded: (data, _notification, options) =>
    previewUnsolicitedMoveTyped('STRANDED', 'Carrier lost — you were stranded', data, options, {
      alwaysUseGetStatus: true,
    }),
  fleet_kicked: (data, _notification, options) =>
    previewUnsolicitedMoveTyped('FLEET', 'You were kicked from the fleet', data, options, {
      alwaysUseGetStatus: true,
    }),
  fleet_disbanded: (data, _notification, options) =>
    previewUnsolicitedMoveTyped('FLEET', 'Fleet disbanded', data, options, { alwaysUseGetStatus: true }),
  mobile_capital_transit: (data, _notification, options) =>
    previewUnsolicitedMoveTyped('TRANSIT', 'Mobile Capital jumped', data, options),
  fleet_dock: previewFleetDock,

  cloak: previewCloak,
  complete_mission: previewCompleteMission,
  error: previewError,
  // msg_type=fleet action=fleet_disbanded is not msg_type=fleet_disbanded;
  // msg_type=ok action=fleet_dock is not msg_type=fleet_dock. Keep all four keys distinct.
  fleet: previewFleet,
  ok: previewOk,

  // OpenAPI remainder (0.598.3 fallbacks)
  facility_rent_warning: previewFacilityRentWarning,
  facility_reclaimed: previewFacilityReclaimed,
  station_repaired: previewStationRepaired,
  ranch_poached: previewRanchPoached,
  battle_alert: previewBattleAlert,
  drone_scan: previewDroneScan,
  drone_survey: previewDroneSurvey,
  personnel_update: previewPersonnelUpdate,
  achievement_unlocked: previewAchievementUnlocked,
  // 0.599.0 support channel; coarse type is system
  refueled_by: previewRefueledBy,
  repaired_by: previewRepairedBy,
  // OpenAPI Notification_hazard_warning. message, poi name, hazard, hull, and dose print as sent.
  hazard_warning: previewHazardWarning,
  // OpenAPI Notification_location_update. First line of message, or Location updated.
  // Details are poi_name, poi_id, and system_id as sent. Coarse type stays system.
  location_update: previewLocationUpdate,
  pathfinder_storm: previewPathfinderStorm,
  // OpenAPI Notification_hold_update. source and reason print as sent, including scan and scan_over.
  hold_update: previewHoldUpdate,
};

export function hasPreviewHandler(msgType: string): boolean {
  return typeof PREVIEW_HANDLERS[msgType] === 'function';
}

export const PREVIEW_HANDLER_TYPES: readonly string[] = Object.keys(PREVIEW_HANDLERS).sort();

function resolveOptions(options?: NotificationPreviewOptions): ResolvedPreviewOptions {
  return {
    maxLineLength: options?.maxLineLength ?? DEFAULT_PREVIEW_OPTIONS.maxLineLength,
    maxDetails: options?.maxDetails ?? DEFAULT_PREVIEW_OPTIONS.maxDetails,
    maxDepth: options?.maxDepth ?? DEFAULT_PREVIEW_OPTIONS.maxDepth,
    verbose: options?.verbose ?? DEFAULT_PREVIEW_OPTIONS.verbose,
  };
}

function safeScalar(value: unknown): string | number | boolean | undefined {
  if (typeof value === 'string') return nonEmptyString(value) ? value : undefined;
  if (typeof value === 'boolean') return value;
  return finiteNumber(value);
}

function firstSafeScalar(
  data: Record<string, unknown>,
  keys: readonly string[],
): string | number | boolean | undefined {
  for (const key of keys) {
    const value = safeScalar(data[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

function firstLine(value: string): string {
  return value.split(/\r?\n/, 1)[0]?.trim() ?? '';
}

function truncate(value: string, options: ResolvedPreviewOptions): string {
  const max = options.maxLineLength;
  if (value.length <= max) return value;
  if (max <= 1) return '…';
  return `${value.slice(0, max - 1)}…`;
}

/** Generic scalar bag: any object or array is skipped. Scalars are never bulky by key name alone. */
function isBulkyValue(_key: string, value: unknown): boolean {
  return value !== null && typeof value === 'object';
}

function collectScalarBits(
  data: Record<string, unknown>,
  options: { preferredKeys: readonly string[]; maxKeys: number },
): string[] {
  const bits: string[] = [];
  const seen = new Set<string>();

  const push = (key: string, value: unknown) => {
    if (seen.has(key) || bits.length >= options.maxKeys) return;
    if (isBulkyValue(key, value)) return;
    const scalar = safeScalar(value);
    if (scalar === undefined) return;
    seen.add(key);
    bits.push(`${key}=${scalar}`);
  };

  for (const key of options.preferredKeys) {
    if (key in data) push(key, data[key]);
  }

  if (bits.length < options.maxKeys) {
    for (const [key, value] of Object.entries(data)) {
      if (bits.length >= options.maxKeys) break;
      push(key, value);
    }
  }

  return bits;
}

function omittedBulkyHint(data: Record<string, unknown>, skip?: ReadonlySet<string>): string | undefined {
  const known: string[] = [];
  const other: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (skip?.has(key)) continue;
    if (!isBulkyValue(key, value)) continue;
    if (BULKY_KEYS.has(key)) known.push(key);
    else other.push(key);
  }
  const omitted = [...known, ...other];
  if (!omitted.length) return undefined;
  const preview = omitted.slice(0, 6).join(', ');
  const suffix = omitted.length > 6 ? `, +${omitted.length - 6} more` : '';
  return `omitted: ${preview}${suffix}`;
}

function previewGeneric(notification: NormalizedNotification, options: ResolvedPreviewOptions): NotificationPreview {
  const data = notification.data;
  const tag = (notification.msgType || notification.type || 'notification').toUpperCase();

  // 1. Sender + body (matches table: sender/… + content/message/…)
  const sender = firstSafeScalar(data, SENDER_KEYS);
  const body = firstSafeScalar(data, BODY_KEYS);
  if (sender !== undefined && body !== undefined) {
    return {
      tag,
      headline: truncate(`${sender}: ${firstLine(String(body))}`, options),
      details: [],
    };
  }

  // 2. Command + error/code (matches table action_error-like rows)
  const command = safeScalar(data.command);
  const error = firstSafeScalar(data, ['message', 'code']);
  if (command !== undefined && error !== undefined) {
    return {
      tag,
      headline: truncate(`${command}: ${firstLine(String(error))}`, options),
      details: [],
    };
  }

  // 3. Direct message keys alone (only after sender+body and command+error miss)
  for (const key of MESSAGE_KEYS) {
    const value = safeScalar(data[key]);
    if (value !== undefined) {
      return {
        tag,
        headline: truncate(firstLine(String(value)), options),
        details: [],
      };
    }
  }

  // 4. Compact scalar bag (object/array values skipped)
  const bits = collectScalarBits(data, {
    preferredKeys: GENERIC_SCALAR_KEYS,
    maxKeys: options.maxDetails,
  });
  if (bits.length) {
    const omittedHint = omittedBulkyHint(data);
    return {
      tag,
      headline: truncate(bits.join(', '), options),
      details: [],
      ...(omittedHint ? { omittedHint } : {}),
    };
  }

  // 5. Last resort: type only (never full tree / never JSON.stringify of data)
  const omittedHint = omittedBulkyHint(data);
  return {
    tag,
    headline: 'notification',
    details: [],
    ...(omittedHint ? { omittedHint } : {}),
  };
}

export function normalizeNotification(notification: unknown): NormalizedNotification {
  if (!isRecord(notification)) {
    return {
      type: 'notification',
      msgType: 'notification',
      timestamp: undefined,
      data: { value: notification },
    };
  }

  const type =
    typeof notification.type === 'string' && nonEmptyString(notification.type) ? notification.type : 'notification';
  const msgType =
    typeof notification.msg_type === 'string' && nonEmptyString(notification.msg_type) ? notification.msg_type : type;
  const data = isRecord(notification.data)
    ? notification.data
    : notification.data === undefined
      ? {}
      : { value: notification.data };

  return {
    type,
    msgType,
    timestamp: notification.timestamp,
    data,
  };
}

export function tryTypedNotificationPreview(
  notification: unknown,
  options?: NotificationPreviewOptions,
): NotificationPreview | null {
  try {
    const resolved = resolveOptions(options);
    const normalized = normalizeNotification(notification);
    const handler = PREVIEW_HANDLERS[normalized.msgType];
    if (!handler) return null;
    try {
      return handler(normalized.data, normalized, resolved);
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

function applyVerboseExtras(
  preview: NotificationPreview,
  data: Record<string, unknown>,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  if (!options.verbose) return preview;

  const omittedHint = preview.omittedHint ?? omittedBulkyHint(data);
  const existingText = [preview.headline, ...preview.details].join(' ');
  const preferredBits = collectScalarBits(data, {
    preferredKeys: GENERIC_SCALAR_KEYS,
    maxKeys: options.maxDetails + preview.details.length + 4,
  });

  const details = [...preview.details];
  for (const bit of preferredBits) {
    if (details.length >= options.maxDetails) break;
    if (preview.headline.includes(bit)) continue;
    if (details.includes(bit)) continue;
    // Skip if the key already appears in headline/details (e.g. message-path "code" mention).
    const eq = bit.indexOf('=');
    const key = eq > 0 ? bit.slice(0, eq) : bit;
    if (key && (existingText.includes(`${key}=`) || existingText.includes(`${key}:`))) continue;
    details.push(truncate(bit, options));
  }

  return {
    ...preview,
    details,
    ...(omittedHint ? { omittedHint } : {}),
  };
}

export function formatNotificationPreview(
  notification: unknown,
  options?: NotificationPreviewOptions,
): NotificationPreview {
  try {
    const resolved = resolveOptions(options);
    const normalized = normalizeNotification(notification);
    const typed = tryTypedNotificationPreview(notification, options);
    const preview = typed ?? previewGeneric(normalized, resolved);
    return applyVerboseExtras(preview, normalized.data, resolved);
  } catch {
    return { tag: 'NOTIFICATION', headline: 'notification', details: [] };
  }
}

/** First-detail fold threshold for table Message. Used by tableMessageFromPreview and attachSite. */
const TABLE_DETAIL_FOLD_LIMIT = 80;

/**
 * Table Message = pure function of preview (normative). Type column is independent.
 * Prefer headline alone; fold first detail only when short and additive.
 * Never fold omittedHint (verbose-only, inline-only).
 */
export function tableMessageFromPreview(preview: NotificationPreview): string {
  const details = preview.details;
  if (!details.length) return preview.headline;
  const first = details[0];
  if (first?.startsWith('Role:')) return preview.headline;
  if (first && first.length <= TABLE_DETAIL_FOLD_LIMIT && !preview.headline.includes(first)) {
    return `${preview.headline}; ${first}`;
  }
  return preview.headline;
}
