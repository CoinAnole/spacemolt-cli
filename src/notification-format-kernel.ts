import { formatIntegerText } from './display/helpers.ts';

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

export type ResolvedPreviewOptions = Required<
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

export const GENERIC_SCALAR_KEYS = [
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

export type PreviewHandler = (
  data: Record<string, unknown>,
  notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
) => NotificationPreview | null;

export type TagColor = 'green' | 'green-bright' | 'red' | 'red-bright' | 'yellow' | 'cyan' | 'blue' | 'magenta';

export interface PairLeaf {
  msgType: string;
  /** Which payload field this leaf reads. Not a second map key. */
  field: 'action' | 'command' | 'type' | 'event';
  /** Lookup calls only this. Exact-value leaves compare with that field's normalizer. */
  when: (data: Record<string, unknown>) => boolean;
  handler: PreviewHandler;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function exactIntegerDigits(value: unknown): string | undefined {
  return typeof value === 'bigint' ? value.toString() : undefined;
}

export function optionalCount(value: unknown): { text: string; one: boolean } | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'bigint') return { text: formatIntegerText(value) as string, one: value === 1n };
  const n = finiteNumber(value);
  if (n === undefined) return undefined;
  return { text: String(n), one: n === 1 };
}

export function summaryCount(value: unknown): { text: string; one: boolean } {
  return optionalCount(value) ?? { text: '0', one: false };
}

export function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text || undefined;
}

export function positiveFinite(value: unknown): number | undefined {
  const n = finiteNumber(value);
  return n !== undefined && n > 0 ? n : undefined;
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
export const INVENTORY_NEST_KEYS = ['items', 'cargo', 'loot', 'inventory', 'contents', 'looted'] as const;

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
export function collectInventoryEntries(value: unknown, acc: Map<string, number>, depth = 0): void {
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

export function formatCreditsAmount(value: unknown): string | undefined {
  const text = formatIntegerText(value);
  if (text === undefined) return undefined;
  return `${text}cr`;
}

export function records(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

export function damageLabel(value: unknown, fallback: string | number = 0): string | number {
  const n = finiteNumber(value);
  if (n !== undefined) return n;
  const digits = exactIntegerDigits(value);
  if (digits !== undefined) return digits;
  if (typeof value === 'string' && nonEmptyString(value)) return value;
  return fallback;
}

export function previewToken(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return nonEmptyString(value) ? value.trim().toLowerCase() : undefined;
}

export function scalarOr(value: unknown, fallback: string): string {
  const scalar = safeScalar(value);
  return scalar !== undefined ? String(scalar) : fallback;
}

export function positiveNumber(value: unknown): string | number | undefined {
  if (typeof value === 'bigint') return value > 0n ? formatIntegerText(value) : undefined;
  return positiveFinite(value);
}

export function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => nonEmptyString(item) !== undefined);
}

export function detailPreview(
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

export function previewId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const line = firstLine(value);
  return nonEmptyString(line) ? line : undefined;
}

export function sentPreviewLine(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const line = value.split(/\r?\n/, 1)[0] ?? '';
  return nonEmptyString(line) ? line : undefined;
}

export function headlinePreview(tag: string, headline: string, options: ResolvedPreviewOptions): NotificationPreview {
  return {
    tag,
    headline: truncate(headline, options),
    details: [],
  };
}

export function autoDockDetails(data: Record<string, unknown>): string[] {
  const details: string[] = [];
  if (data.auto_docked === true) details.push('auto-docked');
  if (data.auto_undocked === true) details.push('auto-undocked');
  return details;
}

/** Do not treat a longer token as already showing this fact (`Sol` inside `Solar`). */
export function textHasFact(text: string, fact: string): boolean {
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

export function headlineAlreadyHasCount(headline: string, line: string): boolean {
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

export type FactMatch = 'token' | 'count-prefix';

export function factAlreadyShown(text: string, fact: string, match: FactMatch = 'token'): boolean {
  return match === 'count-prefix' ? headlineAlreadyHasCount(text, fact) : textHasFact(text, fact);
}

export function appendFact(
  headline: string,
  details: string[],
  fact: string | undefined,
  match: FactMatch = 'token',
): void {
  if (fact === undefined || fact.length === 0) return;
  if (factAlreadyShown(headline, fact, match)) return;
  details.push(fact);
}

/** Ellipsize from the end. Same glyph as truncate() (`…`), but with an explicit budget. */
export function truncateToBudget(value: string, max: number): string {
  if (max <= 0) return '';
  if (value.length <= max) return value;
  if (max <= 1) return '…';
  return `${value.slice(0, max - 1)}…`;
}

/** 80 is the first-detail fold budget attachSite shares. */
export const TABLE_DETAIL_FOLD_LIMIT = 80;

/** Truncate the headline and the site separately. Do not ellipsize an already-joined `; ` string. */
export function attachSite(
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

export function resolveOptions(options?: NotificationPreviewOptions): ResolvedPreviewOptions {
  return {
    maxLineLength: options?.maxLineLength ?? DEFAULT_PREVIEW_OPTIONS.maxLineLength,
    maxDetails: options?.maxDetails ?? DEFAULT_PREVIEW_OPTIONS.maxDetails,
    maxDepth: options?.maxDepth ?? DEFAULT_PREVIEW_OPTIONS.maxDepth,
    verbose: options?.verbose ?? DEFAULT_PREVIEW_OPTIONS.verbose,
  };
}

export function safeScalar(value: unknown): string | number | boolean | undefined {
  if (typeof value === 'string') return nonEmptyString(value) ? value : undefined;
  if (typeof value === 'boolean') return value;
  return finiteNumber(value);
}

export function firstSafeScalar(
  data: Record<string, unknown>,
  keys: readonly string[],
): string | number | boolean | undefined {
  for (const key of keys) {
    const value = safeScalar(data[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

export function firstLine(value: string): string {
  return value.split(/\r?\n/, 1)[0]?.trim() ?? '';
}

export function preferDiplomacyMessage(data: Record<string, unknown>, synthesized: string): string {
  const message = safeScalar(data.message);
  return message !== undefined ? firstLine(String(message)) : synthesized;
}

export function truncate(value: string, options: ResolvedPreviewOptions): string {
  const max = options.maxLineLength;
  if (value.length <= max) return value;
  if (max <= 1) return '…';
  return `${value.slice(0, max - 1)}…`;
}

/** Generic scalar bag: any object or array is skipped. Scalars are never bulky by key name alone. */
function isBulkyValue(_key: string, value: unknown): boolean {
  return value !== null && typeof value === 'object';
}

export function collectScalarBits(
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

export function omittedBulkyHint(data: Record<string, unknown>, skip?: ReadonlySet<string>): string | undefined {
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

export function previewGeneric(
  notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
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

export function applyVerboseExtras(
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
