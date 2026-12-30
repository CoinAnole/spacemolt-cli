import type { GlobalOptions } from '../types.ts';
import { colorize, formatPlayer as formatPlayerValue, hexColor, rawColors } from './ansi.ts';
import { type CompactTableOptions, firstArray, formatCompactTable, formatItemTable, rowValue } from './tables.ts';

export type ResultFormatter = ((
  result: Record<string, unknown>,
  command?: string,
  options?: GlobalOptions,
) => boolean) & {
  formatterName?: string;
  hintKeys?: string[];
  commands?: readonly string[];
  shapeFallback?: boolean;
  suppressShapeFallbackOnDecline?: boolean;
};

export interface ResultFormatterOptions {
  commands?: readonly string[];
  shapeFallback?: boolean;
  suppressShapeFallbackOnDecline?: boolean;
}

export function formatter(
  format: (result: Record<string, unknown>, command?: string, options?: GlobalOptions) => boolean,
  options: ResultFormatterOptions = {},
): ResultFormatter {
  const resultFormatter = format as ResultFormatter;
  resultFormatter.commands = options.commands;
  resultFormatter.shapeFallback = options.shapeFallback ?? false;
  resultFormatter.suppressShapeFallbackOnDecline = options.suppressShapeFallbackOnDecline ?? false;
  return resultFormatter;
}

export function namedFormatter(
  formatterName: string,
  hintKeys: string[],
  format: (result: Record<string, unknown>, command?: string, options?: GlobalOptions) => boolean,
  options: ResultFormatterOptions = {},
): ResultFormatter {
  const resultFormatter = formatter(format, options);
  resultFormatter.formatterName = formatterName;
  resultFormatter.hintKeys = hintKeys;
  return resultFormatter;
}

export function normalizeCommandName(command: string): string {
  const withoutV2 = command.startsWith('v2_') ? command.slice(3) : command;
  return withoutV2.replaceAll(' ', '_');
}

export function commandNameEquals(command: string | undefined, expected: string): boolean {
  if (!command) return false;
  return normalizeCommandName(command) === normalizeCommandName(expected);
}

export function formatterMatchesCommand(formatter: ResultFormatter, command: string): boolean {
  const commands = formatter.commands;
  if (!commands?.length) return false;
  const normalized = normalizeCommandName(command);
  return commands.includes(command) || commands.includes(normalized);
}

export function commandScopedFormatters(formatters: readonly ResultFormatter[], command: string): ResultFormatter[] {
  return formatters.filter((formatter) => formatterMatchesCommand(formatter, command));
}

export function shapeFallbackFormatters(formatters: readonly ResultFormatter[], command: string): ResultFormatter[] {
  return formatters.filter((formatter) => formatter.shapeFallback && !formatterMatchesCommand(formatter, command));
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function finiteNumber(value: unknown): number | undefined {
  if (typeof value === 'bigint') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

export function formatFiniteNumberAsSent(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Object.is(value, -0) ? '0' : String(value);
}

export function formatIntegerText(value: unknown): string | undefined {
  if (typeof value === 'bigint' || (typeof value === 'number' && Number.isFinite(value))) {
    return value.toLocaleString();
  }
  return undefined;
}

export function formatReputationChangesSummary(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const parts = Object.entries(value)
    .filter(([, change]) => change !== undefined && change !== null && change !== '')
    .map(([empire, change]) => {
      const number = Number(change);
      const prefix = Number.isFinite(number) && number > 0 ? '+' : '';
      return `${empire} ${prefix}${change}`;
    });
  return parts.length ? parts.join(', ') : undefined;
}

function formatMaintenanceItemList(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts = value
    .filter(isRecord)
    .map((item) => {
      const quantity = finiteNumber(item.quantity);
      const quantityText = quantity === undefined ? '?' : quantity.toLocaleString();
      const name = item.name ?? item.item_id ?? 'item';
      return `${quantityText} ${name}`;
    })
    .filter(Boolean);
  return parts.length ? parts.join(', ') : undefined;
}

/**
 * Human required-stock display for facility rows/definitions (gameserver 0.550.0 stock-on-hand).
 * Wire field names remain historical (`maintenance_per_cycle`, `maintenance_fuel`, …); values are
 * on-hand stock thresholds, not per-cycle burn. Supports bunker-style `maintenance_fuel` (integer
 * fuel stock) plus item lists on `maintenance_per_cycle` (live FacilityEntry) or
 * `maintenance_inputs` (catalog FacilityDefinition). FacilityEntry OpenAPI does not declare
 * `maintenance_fuel`; formatting it here is defensive for live extras and for catalog/definition
 * payloads that do include the field.
 */
export function formatFacilityMaintenanceUpkeep(row: Record<string, unknown>): string | undefined {
  const parts: string[] = [];
  const fuel = finiteNumber(row.maintenance_fuel);
  if (fuel !== undefined) {
    parts.push(`${fuel.toLocaleString()} fuel stock`);
  }
  const items =
    formatMaintenanceItemList(row.maintenance_per_cycle) ?? formatMaintenanceItemList(row.maintenance_inputs);
  if (items) parts.push(items);
  return parts.length ? parts.join(', ') : undefined;
}

export function maintenanceAverageBurnRows(value: unknown): Array<Record<string, string>> | undefined {
  if (!isRecord(value)) return undefined;
  const rows: Array<Record<string, string>> = [];
  for (const [itemId, amount] of Object.entries(value)) {
    if (!isPrintableId(itemId)) continue;
    const average = formatFiniteNumberAsSent(amount);
    if (average === undefined) continue;
    rows.push({ item_id: itemId, average });
  }
  return rows.length ? rows : undefined;
}

export function formatMaintenanceAverageBurn(value: unknown): string | undefined {
  const rows = maintenanceAverageBurnRows(value);
  if (!rows) return undefined;
  return rows.map((row) => `${row.item_id} ${row.average}`).join(', ');
}

/** True when this facility is not accruing new rent. Allowlist — not `status != 'active'`. */
export function facilityBillingPaused(row: Record<string, unknown>): boolean {
  if (row.damaged === true || row.under_construction === true || row.dismantling === true) return true;
  const status = typeof row.status === 'string' ? row.status : '';
  return status === 'damaged' || status === 'repairing' || status === 'under_construction' || status === 'dismantling';
}

export function withPausedRentSuffix(formattedRate: string, row: Record<string, unknown>): string {
  return facilityBillingPaused(row) ? `${formattedRate} (paused)` : formattedRate;
}

/**
 * Format API `depletion_percent` for human output.
 * Server semantics: 0 = full, 100 = empty (percent depleted).
 * Display shows remaining percent so miners read "how much is left".
 */
export function formatDepletionRemainingSuffix(depletionPercent: unknown): string {
  const depleted = finiteNumber(depletionPercent);
  if (depleted === undefined) return '';
  const remainingPct = 100 - depleted;
  const color = remainingPct > 25 ? c.green : remainingPct >= 5 ? c.yellow : c.red;
  return ` (${color}${remainingPct.toFixed(2)}% remaining${c.reset})`;
}

export function isOverCapacity(used: unknown, capacity: unknown): boolean {
  const usedN = finiteNumber(used);
  const capN = finiteNumber(capacity);
  if (usedN === undefined || capN === undefined) return false;
  return usedN > capN;
}

export function overCapacitySuffix(used: unknown, capacity: unknown): string {
  if (!isOverCapacity(used, capacity)) return '';
  return ` ${c.yellow}(over capacity)${c.reset}`;
}

export interface ResourceWorkability {
  supportedPower: number | undefined;
  lockMinimumStock: number | undefined;
  tooSparse: boolean;
}

/** Ship-relative deposit fields from ResourceInfo / V2Resource. Omitted lock_minimum_stock
 *  means this fit can always finish; omitted too_sparse means workable. */
export function resourceWorkability(res: Record<string, unknown>): ResourceWorkability {
  return {
    supportedPower: finiteNumber(res.supported_power),
    lockMinimumStock: finiteNumber(res.lock_minimum_stock),
    tooSparse: res.too_sparse === true,
  };
}

export function formatResourceWorkabilitySuffix(res: Record<string, unknown>): string {
  const { supportedPower, lockMinimumStock, tooSparse } = resourceWorkability(res);
  const parts: string[] = [];
  if (supportedPower !== undefined) parts.push(`supports power ${supportedPower}`);
  if (lockMinimumStock !== undefined) parts.push(`lock min ${lockMinimumStock}`);
  if (tooSparse) parts.push(`${c.red}too sparse${c.reset}`);
  return parts.length ? `, ${parts.join(', ')}` : '';
}

export function formatDeepCoreLine(value: unknown): string | undefined {
  if (value !== true) return undefined;
  return 'Deep core: yes (too-sparse cutoff never applies; needs deep_core_access)';
}

export function formatDeepCoreMark(value: unknown): string {
  return value === true ? ` ${c.cyan}[deep core]${c.reset}` : '';
}

function hazardTypeText(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

function hazardSeverityText(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() === '' ? undefined : value;
  return formatIntegerText(value);
}

export function hazardLabelParts(value: unknown): { type?: string; severity?: string } {
  if (!isRecord(value)) return {};
  const type = hazardTypeText(value.type);
  const severity = hazardSeverityText(value.severity);
  return {
    ...(type !== undefined ? { type } : {}),
    ...(severity !== undefined ? { severity } : {}),
  };
}

export function formatHazardTypeSeverity(value: unknown): string | undefined {
  const { type, severity } = hazardLabelParts(value);
  if (type === undefined || severity === undefined) return undefined;
  return `${type} ${severity}`;
}

export function emitResourceInfoLines(resources: unknown, options: { indent?: string; heading?: boolean } = {}): void {
  const rows = Array.isArray(resources) ? resources.filter(isRecord) : [];
  if (!rows.length) return;
  const indent = options.indent ?? '';
  if (options.heading !== false) {
    emitLine(`\n${indent}${c.bright}Resources:${c.reset}`);
  }
  for (const res of rows) {
    const display = res.remaining_display || `${res.remaining} remaining`;
    const workability = formatResourceWorkabilitySuffix(res);
    if (display === 'depleted' || res.remaining === 0) {
      emitLine(
        `${indent}  - \x1b[9m${c.dim}${res.name || res.resource_id}: richness ${res.richness}, depleted${workability}${c.reset}\x1b[29m`,
      );
      continue;
    }
    const depletion = res.depletion_percent !== undefined ? formatDepletionRemainingSuffix(res.depletion_percent) : '';
    const remaining = res.max_remaining ? `${res.remaining}/${res.max_remaining}` : display;
    emitLine(
      `${indent}  - ${res.name || res.resource_id}: richness ${res.richness}, ${remaining}${depletion}${workability}`,
    );
  }
}

export function sumNumericField(values: unknown, field: string): number | undefined {
  if (!Array.isArray(values)) return undefined;
  let total = 0;
  let found = false;
  for (const value of values) {
    if (!isRecord(value)) continue;
    if (typeof value[field] === 'bigint') return undefined;
    const number = finiteNumber(value[field]);
    if (number === undefined) continue;
    total += number;
    found = true;
  }
  return found ? total : undefined;
}

export interface FormatterFixture {
  command: string;
  fixture: Record<string, unknown>;
}

export interface DisplayRenderBuffer {
  stdout: string[];
  stderr: string[];
}

let activeBuffer: DisplayRenderBuffer | undefined;
let activePlain = false;

export function withDisplayRenderBuffer<T>(
  buffer: DisplayRenderBuffer,
  fn: () => T,
  options: { plain?: boolean } = {},
): T {
  const previousBuffer = activeBuffer;
  const previousPlain = activePlain;
  activeBuffer = buffer;
  activePlain = options.plain ?? false;
  try {
    return fn();
  } finally {
    activeBuffer = previousBuffer;
    activePlain = previousPlain;
  }
}

function requireBuffer(): DisplayRenderBuffer {
  if (!activeBuffer) {
    throw new Error('display formatter wrote output outside a render buffer');
  }
  return activeBuffer;
}

export const c = {
  get reset() {
    return colorize('', rawColors.reset, activePlain);
  },
  get bright() {
    return colorize('', rawColors.bright, activePlain);
  },
  get dim() {
    return colorize('', rawColors.dim, activePlain);
  },
  get red() {
    return colorize('', rawColors.red, activePlain);
  },
  get green() {
    return colorize('', rawColors.green, activePlain);
  },
  get yellow() {
    return colorize('', rawColors.yellow, activePlain);
  },
  get blue() {
    return colorize('', rawColors.blue, activePlain);
  },
  get magenta() {
    return colorize('', rawColors.magenta, activePlain);
  },
  get cyan() {
    return colorize('', rawColors.cyan, activePlain);
  },
};

/** Wrap `text` in `code`, honoring the active plain flag. Unlike `c.red`, the text is inside the span. */
export function colorText(text: string, code: string): string {
  return colorize(text, code, activePlain);
}

export function emitLine(message = ''): void {
  requireBuffer().stdout.push(message);
}

export function emitError(message = ''): void {
  requireBuffer().stderr.push(message);
}

export function emitLines(lines: string[]): void {
  for (const line of lines) emitLine(line);
}

export function emitItemTable(items: Array<Record<string, unknown>>, indent = '  ', title = 'Items'): void {
  const lines = formatItemTable(items, indent, title);
  if (lines[0] !== undefined) lines[0] = `${c.bright}${lines[0]}${c.reset}`;
  emitLines(lines);
}

export const printItemTable = emitItemTable;

export function emitCompactTable(
  title: string,
  rows: Array<Record<string, unknown>>,
  columns: Array<[string, string[]]>,
  options?: CompactTableOptions,
): void {
  const lines = formatCompactTable(title, rows, columns, options);
  if (lines[0] !== undefined) lines[0] = lines[0].replace(`=== ${title} ===`, `${c.bright}=== ${title} ===${c.reset}`);
  emitLines(lines);
}

export const printCompactTable = emitCompactTable;

export function formatPlayer(player: Record<string, unknown>): string {
  return formatPlayerValue(player, c, activePlain);
}

export function formatLiveryName(name: string, record: Record<string, unknown>): string {
  const fg = typeof record.primary_color === 'string' ? record.primary_color : undefined;
  const bg = typeof record.secondary_color === 'string' ? record.secondary_color : undefined;
  return hexColor(name, fg, bg, activePlain);
}

export function pirateCrewLabel(p: Record<string, unknown>): string {
  const name = typeof p.faction_name === 'string' ? p.faction_name.trim() : '';
  if (name) return name;
  const id = typeof p.faction === 'string' ? p.faction.trim() : '';
  return id;
}

function formatDisplayNumber(value: unknown): string {
  const number = finiteNumber(value);
  return number === undefined ? String(value) : number.toLocaleString();
}

export function emitCreditBalance(result: Record<string, unknown>): boolean {
  if (result.credits === undefined || result.credits === null || result.credits === '') return false;
  emitLine(`Credits: ${formatDisplayNumber(result.credits)}`);
  return true;
}

function formatPercent(value: unknown): string {
  const number = finiteNumber(value);
  if (number === undefined) return String(value);
  const pct = Math.abs(number) <= 1 ? number * 100 : number;
  return `${Number.isInteger(pct) ? pct.toFixed(0) : pct.toFixed(1)}%`;
}

function quantityWithAverageBurn(item: Record<string, unknown>): string {
  const quantity = item.quantity_per_cycle ?? item.quantity;
  const listed = formatDisplayNumber(quantity ?? '?');
  const average = formatFiniteNumberAsSent(item.average_burn_per_cycle);
  return average === undefined ? listed : `${listed} (avg ${average})`;
}

function summarizePowerFuelInputs(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts = value
    .filter(isRecord)
    .map((item) => {
      const name = item.name ?? item.item_id ?? 'item';
      return `${quantityWithAverageBurn(item)} ${name}`;
    })
    .filter(Boolean);
  return parts.length ? parts.join(', ') : undefined;
}

export function emitStationIds(base: unknown, indent = ''): boolean {
  if (!isRecord(base)) return false;
  emitLine(`${indent}ID: ${base.id || base.base_id || 'unknown'}`);
  if (base.poi_id) emitLine(`${indent}POI: ${base.poi_id}`);
  return true;
}

/** True prints yes. False or omitted prints nothing. A non-blank anchor_poi_id prints as sent. */
export function emitStationAnchor(base: Record<string, unknown>, indent = ''): void {
  if (base.adrift === true) emitLine(`${indent}Adrift: yes`);
  const anchor = base.anchor_poi_id;
  if (typeof anchor === 'string' && anchor.trim() !== '') emitLine(`${indent}Anchor POI: ${anchor}`);
}

/** Sent integer percent, including 0. An omitted key is not 0. Not scaled. */
function sentStationFlakPercent(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined;
  return Object.is(value, -0) ? '0' : String(value);
}

export function emitStationDefences(base: unknown, indent = ''): boolean {
  if (!isRecord(base)) return false;
  const hasHull = base.hull !== undefined || base.max_hull !== undefined;
  const hasShield = base.shield !== undefined || base.max_shield !== undefined;
  const hasArmor = base.armor !== undefined;
  const hasGuns = base.weapon_dps !== undefined || base.weapon_reach !== undefined;
  const wrecked = base.wrecked === true;
  const antiMissile = Object.hasOwn(base, 'anti_missile_pct')
    ? sentStationFlakPercent(base.anti_missile_pct)
    : undefined;
  if (!hasHull && !hasShield && !hasArmor && !hasGuns && !wrecked && antiMissile === undefined) return false;

  if (wrecked) emitLine(`${indent}${c.bright}Wrecked${c.reset}: facilities offline until repaired`);
  if (hasHull) emitLine(`${indent}Hull: ${base.hull ?? '?'}/${base.max_hull ?? '?'}`);
  if (hasShield) emitLine(`${indent}Shield: ${base.shield ?? '?'}/${base.max_shield ?? '?'}`);
  if (hasArmor) emitLine(`${indent}Armor: ${base.armor ?? 0}`);
  if (hasGuns) {
    const dps = base.weapon_dps ?? '?';
    const reach = base.weapon_reach;
    const reachText = reach === undefined ? '' : ` (reach ${reach})`;
    emitLine(`${indent}Guns: ${dps} DPS${reachText}`);
  }
  if (antiMissile !== undefined) emitLine(`${indent}Anti-missile: ${antiMissile}%`);
  return true;
}

function hasLineBreakOrControl(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f || code === 0x2028 || code === 0x2029) return true;
  }
  return false;
}

function isPrintableId(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && !hasLineBreakOrControl(value);
}

function printableIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || !value.every(isPrintableId)) return undefined;
  return value;
}

export function emitStationContrabandPolicy(source: unknown, indent = ''): boolean {
  if (!isRecord(source)) return false;
  let printed = false;

  if (Object.hasOwn(source, 'contraband_mode')) {
    const mode = source.contraband_mode;
    if (isPrintableId(mode)) {
      emitLine(`${indent}Contraband mode: ${mode}`);
      printed = true;
    }
  }

  if (Object.hasOwn(source, 'contraband_items')) {
    const items = source.contraband_items;
    let text: string | undefined;
    if (items === null) text = '(default rules)';
    else if (Array.isArray(items) && items.length === 0) {
      text = source.contraband_mode === 'custom' ? '(none — all items allowed)' : '(none)';
    } else {
      const ids = printableIds(items);
      if (ids !== undefined) text = ids.join(', ');
    }
    if (text !== undefined) {
      emitLine(`${indent}Contraband items: ${text}`);
      printed = true;
    }
  }

  return printed;
}

/** Index 0 is level 1. A missing or non-integer entry is skipped. An omitted array prints nothing. */
export function emitRentPerDayByLevel(value: unknown, indent = ''): boolean {
  if (!Array.isArray(value)) return false;
  let printed = false;
  for (let index = 0; index < value.length; index++) {
    const text = formatExactGroupedInteger(value[index]);
    if (text === undefined) continue;
    emitLine(`${indent}Level ${index + 1} rent: ${text} credits/day`);
    printed = true;
  }
  return printed;
}

/** Sent TrimmedBase rates. An omitted key prints nothing and is not 0. */
export function emitTrimmedBaseRent(base: Record<string, unknown>, indent = ''): boolean {
  let printed = false;
  const lifeSupport = formatExactGroupedInteger(base.life_support_rent_per_day);
  if (lifeSupport !== undefined) {
    emitLine(`${indent}Life support rent: ${lifeSupport} credits/unit/day`);
    printed = true;
  }
  const power = formatExactGroupedInteger(base.power_rent_per_day);
  if (power !== undefined) {
    emitLine(`${indent}Power rent: ${power} credits/unit/day`);
    printed = true;
  }
  if (emitRentPerDayByLevel(base.rent_per_day_by_level, indent)) printed = true;
  return printed;
}

export function emitStationConfig(result: Record<string, unknown>): boolean {
  function emitYesNo(label: string, value: unknown): void {
    if (value === true) emitLine(`${label}: yes`);
    else if (value === false) emitLine(`${label}: no`);
  }

  function emitSafeIntegerLine(label: string, value: unknown, suffix: string): void {
    if (!formatExactGroupedInteger(value)) return;
    const text = formatIntegerText(value);
    if (text !== undefined) emitLine(`${label}: ${text} ${suffix}`);
  }

  function emitIdList(label: string, value: unknown, labelId?: (id: string) => string): void {
    if (!Array.isArray(value)) return;
    if (value.length === 0) {
      emitLine(`${label}: (none)`);
      return;
    }
    const ids = printableIds(value);
    if (ids === undefined) return;
    emitLine(`${label}: ${(labelId ? ids.map(labelId) : ids).join(', ')}`);
  }

  function playerIdWithUsername(id: string): string {
    const usernames = result.player_usernames;
    if (!isRecord(usernames) || !Object.hasOwn(usernames, id)) return id;
    const name = usernames[id];
    if (!isPrintableId(name)) return id;
    return `${id} (${name})`;
  }

  function emitServiceAccess(value: unknown): void {
    if (!isRecord(value)) return;
    const entries = Object.entries(value);
    if (entries.length === 0) {
      emitLine('Service access: (none)');
      return;
    }
    const lines: string[] = [];
    for (const [key, entry] of entries) {
      if (!isPrintableId(key) || !isPrintableId(entry)) return;
      lines.push(`  ${key}: ${entry}`);
    }
    emitLine('Service access:');
    for (const line of lines) emitLine(line);
  }

  const name = result.name;
  const baseId = result.base_id;
  if (!nonEmptyString(name) && !nonEmptyString(baseId)) return false;

  // Returning false would let the scalar-action summary print the raw name or base_id with String(value).
  const label = isPrintableId(name) ? name : isPrintableId(baseId) ? baseId : 'unknown';
  emitLine(`\n${c.bright}=== Station Config: ${label} ===${c.reset}`);
  if (isPrintableId(baseId)) emitLine(`Base ID: ${baseId}`);

  if (typeof result.description === 'string') {
    const description = result.description.trim();
    if (hazardTypeText(result.description) !== undefined) emitLine(`Description: ${description}`);
  }

  emitYesNo('Public access', result.public_access);
  emitYesNo('Outsider facilities', result.allow_outsider_facilities);
  // Not inferred from allow_outsider_facilities. Blank and non-strings print nothing; a sent string prints as sent.
  const buildAccess = result.build_access;
  if (hazardTypeText(buildAccess)) emitLine(`Build access: ${buildAccess}`);
  emitYesNo('Auto-buy fuel', result.auto_buy_fuel);
  emitSafeIntegerLine('Market fee', result.market_fee_bps, 'bps');
  emitSafeIntegerLine('Refuel price', result.refuel_price_each, 'credits');
  emitSafeIntegerLine('Repair price', result.repair_price_per_hull, 'credits/hull');
  emitRentPerDayByLevel(result.rent_per_day_by_level);
  emitStationContrabandPolicy(result);
  emitIdList('Allowed players', result.allowed_players, playerIdWithUsername);
  emitIdList('Banned players', result.banned_players, playerIdWithUsername);
  emitServiceAccess(result.service_access);
  const upkeepName = isPrintableId(result.upkeep_bucket_name) ? result.upkeep_bucket_name : undefined;
  const upkeepId = isPrintableId(result.upkeep_bucket_id) ? result.upkeep_bucket_id : undefined;
  if (upkeepName && upkeepId) {
    emitLine(upkeepName === upkeepId ? `Upkeep bucket: ${upkeepName}` : `Upkeep bucket: ${upkeepName} (${upkeepId})`);
  } else if (upkeepName || upkeepId) {
    emitLine(`Upkeep bucket: ${upkeepName ?? upkeepId}`);
  }
  emitStationJumpGate(result.gate);

  if (typeof result.message === 'string') {
    const message = result.message.trim();
    if (hazardTypeText(result.message) !== undefined) emitLine(`${c.dim}${message}${c.reset}`);
  }
  return true;
}

function formatGateInteger(value: unknown): string | undefined {
  return formatExactGroupedInteger(value);
}

function printableGateText(value: unknown): string | undefined {
  return isPrintableId(value) ? value : undefined;
}

function gateYesNo(value: unknown): 'yes' | 'no' | undefined {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return undefined;
}

function gatePowerSetting(value: unknown): 'on' | 'off' | 'auto' | undefined {
  if (value === 'on' || value === 'off' || value === 'auto') return value;
  return undefined;
}

function gateMaterialLines(value: unknown): string[] | undefined {
  if (!isRecord(value)) return undefined;
  const lines: string[] = [];
  for (const [itemId, quantity] of Object.entries(value)) {
    if (!isPrintableId(itemId)) continue;
    const text = formatGateInteger(quantity);
    if (text === undefined) continue;
    lines.push(`${itemId} ${text}`);
  }
  return lines.length ? lines : undefined;
}

// Keep surrounding spaces. A blank string is not an open gate.
function gateClosedReason(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

// closed_reason and partner_upkeep only. Do not copy local upkeep and do not require built.
function appendGateClosureLines(lines: string[], gate: Record<string, unknown>, indent: string): void {
  const reason = gateClosedReason(gate.closed_reason);
  if (reason !== undefined) lines.push(`${indent}Closed reason: ${reason}`);
  if (!isRecord(gate.partner_upkeep)) return;
  const covered = formatGateInteger(gate.partner_upkeep.upkeep_cycles_covered);
  if (covered !== undefined) lines.push(`${indent}Partner upkeep cycles covered: ${covered}`);
  const short = gateMaterialLines(gate.partner_upkeep.upkeep_short);
  if (!short) return;
  lines.push(`${indent}Partner upkeep short:`);
  for (const line of short) lines.push(`${indent}  ${line}`);
}

// String names only, including a name that is only spaces. A non-string is not an open gate.
// Do not require built, online, or partner_built, and do not read treaties.
function appendBannedFactionLines(
  lines: string[],
  gate: Record<string, unknown>,
  headingIndent: string,
  entryIndent: string,
): void {
  if (!isRecord(gate.banned_factions)) return;
  const entries: string[] = [];
  for (const [id, name] of Object.entries(gate.banned_factions)) {
    if (typeof name !== 'string') continue;
    entries.push(`${entryIndent}${id} ${name}`);
  }
  if (entries.length === 0) return;
  lines.push(`${headingIndent}Banned factions:`);
  for (const entry of entries) lines.push(entry);
}

/** Station info. An omitted or empty gate prints nothing. Upkeep short prints only when built is true. faction_only prints yes or no only when it is a boolean, including false. Omission is not no. allies_only is not printed. power prints on, off, or auto only and is not inferred from online. Closed reason and partner upkeep print when sent, including while online is true, and are not inferred. Banned factions prints each string name in key order, including a name that is only spaces, and does not require built, online, or partner_built. */
export function emitStationJumpGate(gate: unknown): boolean {
  if (!isRecord(gate)) return false;
  const lines: string[] = [];
  const farName = printableGateText(gate.far_system_name);
  const farId = printableGateText(gate.far_system_id);
  if (farName && farId) lines.push(`  Far system: ${farName} (${farId})`);
  else if (farName || farId) lines.push(`  Far system: ${farName ?? farId}`);

  const online = gateYesNo(gate.online);
  if (online) lines.push(`  Online: ${online}`);
  const power = gatePowerSetting(gate.power);
  if (power) lines.push(`  Power: ${power}`);
  const factionOnly = gateYesNo(gate.faction_only);
  if (factionOnly) lines.push(`  Faction only: ${factionOnly}`);
  const toll = formatGateInteger(gate.toll);
  if (toll !== undefined) lines.push(`  Toll: ${toll}`);
  const built = gateYesNo(gate.built);
  if (built) lines.push(`  Built: ${built}`);
  const partnerBuilt = gateYesNo(gate.partner_built);
  if (partnerBuilt) lines.push(`  Partner built: ${partnerBuilt}`);
  const partner = printableGateText(gate.partner_base_id);
  if (partner) lines.push(`  Partner base id: ${partner}`);

  const phase = formatGateInteger(gate.phase);
  if (phase !== undefined) {
    lines.push(`  Phase: ${phase}`);
    const phaseName = printableGateText(gate.phase_name);
    if (phaseName) lines.push(`  Phase name: ${phaseName}`);
    const phasesTotal = formatGateInteger(gate.phases_total);
    if (phasesTotal !== undefined) lines.push(`  Phases total: ${phasesTotal}`);
    const cyclesDone = formatGateInteger(gate.phase_cycles_done);
    if (cyclesDone !== undefined) lines.push(`  Cycles done: ${cyclesDone}`);
    const cycles = formatGateInteger(gate.phase_cycles);
    if (cycles !== undefined) lines.push(`  Cycles: ${cycles}`);
    const labor = formatGateInteger(gate.phase_labor_per_cycle);
    if (labor !== undefined) lines.push(`  Labor per cycle: ${labor}`);
    const materials = gateMaterialLines(gate.phase_materials_left);
    if (materials) {
      lines.push('  Materials left:');
      for (const line of materials) lines.push(`    ${line}`);
    }
  }

  if (gate.built === true) {
    const entangler = formatGateInteger(gate.entangler_due_in_cycles);
    if (entangler !== undefined) lines.push(`  Entangler due: ${entangler}`);
    const covered = formatGateInteger(gate.upkeep_cycles_covered);
    if (covered !== undefined) lines.push(`  Upkeep cycles covered: ${covered}`);
    const short = gateMaterialLines(gate.upkeep_short);
    if (short) {
      lines.push('  Upkeep short:');
      for (const line of short) lines.push(`    ${line}`);
    }
  }

  appendGateClosureLines(lines, gate, '  ');
  appendBannedFactionLines(lines, gate, '  ', '    ');
  if (lines.length === 0) return false;
  emitLine('Jump gate:');
  for (const line of lines) emitLine(line);
  return true;
}

/** get_base only. Reads the top-level gate field, not base.gate. Name or id, online, power, and toll stay on one line. Closed reason, partner upkeep, and banned factions follow that line when sent. A banned-factions list does not require built, online, or partner_built. Construction and local upkeep stay on station info. power is not inferred from online. */
export function emitGetBaseJumpGate(result: unknown): boolean {
  if (!isRecord(result) || !isRecord(result.gate)) return false;
  const gate = result.gate;
  const far = printableGateText(gate.far_system_name) ?? printableGateText(gate.far_system_id);
  const parts: string[] = [];
  if (far) parts.push(far);
  const online = gateYesNo(gate.online);
  if (online) parts.push(`online ${online}`);
  const power = gatePowerSetting(gate.power);
  if (power) parts.push(`power ${power}`);
  const toll = formatGateInteger(gate.toll);
  if (toll !== undefined) parts.push(`toll ${toll}`);
  const extra: string[] = [];
  appendGateClosureLines(extra, gate, '');
  appendBannedFactionLines(extra, gate, '', '  ');
  if (parts.length === 0 && extra.length === 0) return false;
  if (parts.length > 0) emitLine(`Jump gate: ${parts.join(', ')}`);
  for (const line of extra) emitLine(line);
  return true;
}

export function emitFoundGateSite(result: Record<string, unknown>): boolean {
  const lines: string[] = [];
  const baseId = printableGateText(result.base_id);
  if (baseId) lines.push(`Base ID: ${baseId}`);
  const name = printableGateText(result.name);
  if (name) lines.push(`Name: ${name}`);
  const poi = printableGateText(result.poi_id);
  if (poi) lines.push(`POI: ${poi}`);
  const system = printableGateText(result.system_id);
  if (system) lines.push(`System: ${system}`);
  const fee = formatGateInteger(result.fee_paid);
  if (fee !== undefined) lines.push(`Fee paid: ${fee}`);
  const access = gateYesNo(result.public_access);
  if (access) lines.push(`Public access: ${access}`);
  if (nonEmptyString(result.hint)) lines.push(`Hint: ${result.hint}`);
  if (lines.length === 0) return false;
  emitLine(`\n${c.bright}=== Gate Site Founded ===${c.reset}`);
  for (const line of lines) emitLine(line);
  return true;
}

function formatStationPowerQuantity(value: unknown): string | undefined {
  if (typeof value === 'bigint' || (typeof value === 'number' && Number.isFinite(value))) {
    return formatDisplayNumber(value);
  }
  return undefined;
}

// Docked generators. Omitted when none are connected. Not subtracted from supply.
export function emitStationPower(power: unknown): boolean {
  if (!isRecord(power)) return false;
  const supply = power.supply;
  const draw = power.current_draw ?? power.draw;
  const efficiency = power.efficiency;
  const batteryStored = power.battery_stored;
  const batteryCapacity = power.battery_capacity;
  const generatorSupply = formatStationPowerQuantity(power.generator_supply);
  const fuelInputs = summarizePowerFuelInputs(power.fuel_inputs);
  const remediation =
    typeof power.remediation === 'string' && hazardTypeText(power.remediation) ? power.remediation : undefined;
  const hasPower = supply !== undefined || draw !== undefined || efficiency !== undefined;
  const hasBattery = batteryStored !== undefined || batteryCapacity !== undefined;
  if (!hasPower && !hasBattery && !generatorSupply && !fuelInputs && !remediation) return false;

  emitLine('');
  emitLine(`${c.bright}Power:${c.reset}`);
  if (hasPower) {
    const drawText = draw === undefined ? '?' : formatDisplayNumber(draw);
    const supplyText = supply === undefined ? '?' : formatDisplayNumber(supply);
    const efficiencyText = efficiency === undefined ? '' : ` (${formatPercent(efficiency)} efficiency)`;
    emitLine(`  Power: ${drawText}/${supplyText} draw${efficiencyText}`);
  }
  if (generatorSupply !== undefined) emitLine(`  Generator supply: ${generatorSupply}`);
  if (hasBattery) {
    const storedText = batteryStored === undefined ? '?' : formatDisplayNumber(batteryStored);
    const capacityText = batteryCapacity === undefined ? '?' : formatDisplayNumber(batteryCapacity);
    emitLine(`  Battery: ${storedText}/${capacityText}`);
  }
  if (fuelInputs) emitLine(`  Fuel Inputs: ${fuelInputs}`);
  if (remediation) emitLine(`  ${remediation}`);
  return true;
}

function summarizeLifeSupportMaintenance(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts = value
    .filter(isRecord)
    .map((item) => {
      const name = item.name ?? item.item_id ?? 'item';
      return `${name} x${quantityWithAverageBurn(item)}`;
    })
    .filter(Boolean);
  return parts.length ? parts.join(', ') : undefined;
}

export function emitStationLifeSupport(lifeSupport: unknown): boolean {
  if (!isRecord(lifeSupport)) return false;
  const supply = lifeSupport.supply;
  const demand = lifeSupport.demand;
  const plants = lifeSupport.plants;
  const cycleTicks = lifeSupport.maintenance_cycle_ticks;
  const maintenance = summarizeLifeSupportMaintenance(lifeSupport.maintenance);
  const starved = summarizeLifeSupportMaintenance(lifeSupport.starved);
  const remediation =
    typeof lifeSupport.remediation === 'string' && hazardTypeText(lifeSupport.remediation)
      ? lifeSupport.remediation
      : undefined;
  const hasSlots = supply !== undefined || demand !== undefined;
  if (!hasSlots && plants === undefined && !maintenance && !starved && !remediation) return false;

  emitLine('');
  emitLine(`${c.bright}Life Support:${c.reset}`);
  if (hasSlots) {
    const demandText = demand === undefined ? '?' : formatDisplayNumber(demand);
    const supplyText = supply === undefined ? '?' : formatDisplayNumber(supply);
    emitLine(`  Slots: ${demandText}/${supplyText} used`);
  }
  if (plants !== undefined) emitLine(`  Plants online: ${formatDisplayNumber(plants)}`);
  if (maintenance) {
    const cadence = cycleTicks === undefined ? '' : ` every ${formatDisplayNumber(cycleTicks)} ticks`;
    emitLine(`  Upkeep${cadence}: ${maintenance}`);
  } else if (cycleTicks !== undefined) {
    emitLine(`  Upkeep every ${formatDisplayNumber(cycleTicks)} ticks`);
  }
  if (starved) emitLine(`  Short of upkeep: ${starved}`);
  if (remediation) emitLine(`  ${remediation}`);
  return true;
}

export function formatExactGroupedInteger(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toLocaleString();
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value.toLocaleString();
  return undefined;
}

export function formatCreditRate(value: unknown, per: 'crew' | 'marine'): string | undefined {
  const text = formatExactGroupedInteger(value);
  return text === undefined ? undefined : `${text} cr/${per}`;
}

const STATION_SERVICE_POOL_KEYS: ReadonlyArray<[string, string]> = [
  ['personnel', 'Personnel'],
  ['medical', 'Medical'],
  ['marine_training', 'Marine training'],
];

function formatStationServicePoolLine(key: string, label: string, pool: Record<string, unknown>): string {
  const remaining = finiteNumber(pool.remaining);
  const capacity = finiteNumber(pool.capacity);
  const remainingText = remaining === undefined ? '?' : String(remaining);
  const capacityText = capacity === undefined ? '?' : String(capacity);
  let line = `  ${label}: ${remainingText}/${capacityText} remaining`;
  const refill = finiteNumber(pool.refill_per_cycle);
  const supply = nonEmptyString(pool.supply_item);
  if (refill !== undefined) {
    line += ` (+${refill}/cycle`;
    if (supply) line += `, ${supply}`;
    line += ')';
  }
  const need = finiteNumber(pool.next_cycle_supply_required);
  if (need !== undefined && need > 0) line += ` (need ${need} next cycle)`;
  if (key === 'medical') {
    const rates: string[] = [];
    const crewRate = formatCreditRate(pool.crew_treatment_price, 'crew');
    const marineRate = formatCreditRate(pool.marine_treatment_price, 'marine');
    if (crewRate !== undefined) rates.push(crewRate);
    if (marineRate !== undefined) rates.push(marineRate);
    if (rates.length) line += ` — ${rates.join(', ')}`;
  }
  return line;
}

export function emitStationServicePools(pools: unknown): boolean {
  if (!isRecord(pools)) return false;
  const lines: string[] = [];
  for (const [key, label] of STATION_SERVICE_POOL_KEYS) {
    const pool = pools[key];
    if (!isRecord(pool)) continue;
    lines.push(formatStationServicePoolLine(key, label, pool));
  }
  if (!lines.length) return false;

  emitLine('');
  emitLine(`${c.bright}Service pools:${c.reset}`);
  for (const line of lines) emitLine(line);
  return true;
}

export function emitStationFuelPricing(result: Record<string, unknown>, indent = ''): boolean {
  const fuelPrice = result.fuel_price;
  const fuelTax = result.fuel_tax_per_unit;
  const allInPrice = result.fuel_price_all_in;
  if (fuelPrice === undefined && fuelTax === undefined && allInPrice === undefined) return false;

  if (fuelPrice !== undefined) emitLine(`${indent}Fuel Price: ${formatDisplayNumber(fuelPrice)} credits`);
  if (fuelTax !== undefined) emitLine(`${indent}Fuel Tax: ${formatDisplayNumber(fuelTax)} credits/unit`);
  if (allInPrice !== undefined)
    emitLine(`${indent}All-in Refuel Price: ${formatDisplayNumber(allInPrice)} credits/unit`);
  return true;
}

// GetBaseResponse only. An omitted key is not 0, and facility rows are not summed in.
export function emitStationTourism(result: Record<string, unknown>): boolean {
  const dining = formatExactGroupedInteger(result.dining_points);
  const leisure = formatExactGroupedInteger(result.leisure_points);
  const revenue = formatExactGroupedInteger(result.tourism_revenue);
  if (dining === undefined && leisure === undefined && revenue === undefined) return false;
  if (dining !== undefined) emitLine(`Dining: ${dining}`);
  if (leisure !== undefined) emitLine(`Leisure: ${leisure}`);
  if (revenue !== undefined) emitLine(`Tourism revenue: ${revenue} credits`);
  return true;
}

const STATION_CATEGORY_COLUMNS: Array<[string, string[]]> = [
  ['Category', ['category']],
  ['Extra output %', ['extra_output_pct']],
  ['Labor %', ['labor_pct']],
  ['Speed %', ['speed_pct']],
];

const STATION_ROLE_EFFECT_LINES: ReadonlyArray<[string, string]> = [
  ['armor_bonus', 'Armor bonus'],
  ['authenticator_bill_pct', 'Authenticator bill %'],
  ['hire_pool_pct', 'Hire pool %'],
  ['hire_price_pct', 'Hire price %'],
  ['hull_shield_pct', 'Hull and shield %'],
  ['tourism_appeal_pct', 'Tourism appeal %'],
];

function printableStationText(value: unknown): string | undefined {
  return isPrintableId(value) ? value : undefined;
}

function formatRoleFacility(name: unknown, id: unknown): string | undefined {
  const facilityName = printableStationText(name);
  const facilityId = printableStationText(id);
  if (facilityName && facilityId) {
    return facilityName === facilityId ? facilityName : `${facilityName} (${facilityId})`;
  }
  return facilityName ?? facilityId;
}

function joinedSentStrings(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts = value.filter(isPrintableId);
  return parts.length ? parts.join(', ') : undefined;
}

function categoryEffectRows(value: unknown, includeSources: boolean): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  const rows: Array<Record<string, unknown>> = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const category = printableStationText(entry.category);
    if (!category) continue;
    const row: Record<string, unknown> = { category };
    const extra = formatExactGroupedInteger(entry.extra_output_pct);
    if (extra !== undefined) row.extra_output_pct = extra;
    const labor = formatExactGroupedInteger(entry.labor_pct);
    if (labor !== undefined) row.labor_pct = labor;
    const speed = formatExactGroupedInteger(entry.speed_pct);
    if (speed !== undefined) row.speed_pct = speed;
    if (includeSources) {
      const sources = joinedSentStrings(entry.sources);
      if (sources !== undefined) row.sources = sources;
    }
    rows.push(row);
  }
  return rows;
}

function emitStationSpecialization(result: Record<string, unknown>): boolean {
  const specialization = result.specialization;
  if (!isRecord(specialization)) return false;
  const lines: string[] = [];
  const role = printableStationText(specialization.role);
  if (role) lines.push(`Role: ${role}`);
  const facility = formatRoleFacility(specialization.facility_name, specialization.facility_id);
  if (facility) lines.push(`Facility: ${facility}`);
  const tier = formatExactGroupedInteger(specialization.tier);
  if (tier !== undefined) lines.push(`Tier: ${tier}`);
  emitLine('Specialization:');
  for (const line of lines) emitLine(`  ${line}`);
  return true;
}

function emitStationCategoryModifiers(result: Record<string, unknown>): boolean {
  const rows = categoryEffectRows(result.category_modifiers, true);
  if (!rows.length) return false;
  printCompactTable('Category modifiers', rows, [...STATION_CATEGORY_COLUMNS, ['Sources', ['sources']]], {
    maxCellWidth: 64,
  });
  return true;
}

function emitStationRoleEffects(result: Record<string, unknown>): boolean {
  const effects = result.role_effects;
  if (!isRecord(effects)) return false;
  const lines: string[] = [];
  for (const [key, label] of STATION_ROLE_EFFECT_LINES) {
    if (!Object.hasOwn(effects, key)) continue;
    const text = formatExactGroupedInteger(effects[key]);
    if (text === undefined) continue;
    lines.push(`${label}: ${text}`);
  }
  emitLine('Role effects:');
  for (const line of lines) emitLine(`  ${line}`);
  return true;
}

// GetBaseResponse.degraded_services. Key order. Condition text prints as sent, not trimmed or rewritten. A skipped entry is not a healthy station.
export function emitDegradedServices(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const lines: string[] = [];
  for (const [name, condition] of Object.entries(value)) {
    if (typeof condition !== 'string' || condition.trim() === '') continue;
    lines.push(`  ${name}: ${condition}`);
  }
  if (!lines.length) return false;
  emitLine('Degraded services:');
  for (const line of lines) emitLine(line);
  return true;
}

// GetBaseResponse only. Omitted objects print nothing. Do not read the nested station.
export function emitStationRoleReport(result: Record<string, unknown>): boolean {
  const specialization = emitStationSpecialization(result);
  const modifiers = emitStationCategoryModifiers(result);
  const effects = emitStationRoleEffects(result);
  return specialization || modifiers || effects;
}

// GetPOIResponse.location_effects only. No sources column, and not the docked station.
export function emitPoiLocationEffects(result: Record<string, unknown>): boolean {
  const rows = categoryEffectRows(result.location_effects, false);
  if (!rows.length) return false;
  printCompactTable('Location effects', rows, STATION_CATEGORY_COLUMNS, { maxCellWidth: 64 });
  return true;
}

const POI_MINE_COLUMNS: Array<[string, string[]]> = [
  ['Type', ['mine_type']],
  ['Count', ['count']],
  ['Yours', ['yours']],
];

function nonBlankSent(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

function finiteInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}

// VisibleMineGroup on get_poi, travel, and jump. An omitted key stays blank, including yours. No tier. Not poi.mines.
export function emitPoiVisibleMines(result: Record<string, unknown>): boolean {
  if (!Array.isArray(result.mines) || result.mines.length === 0) return false;
  const rows: Array<Record<string, unknown>> = [];
  for (const entry of result.mines) {
    if (!isRecord(entry)) continue;
    const row: Record<string, unknown> = {};
    const mineType = nonBlankSent(entry.mine_type);
    if (mineType !== undefined) row.mine_type = mineType;
    const count = finiteInteger(entry.count);
    if (count !== undefined) row.count = count;
    const yours = finiteInteger(entry.yours);
    if (yours !== undefined) row.yours = yours;
    rows.push(row);
  }
  if (!rows.length) return false;
  printCompactTable('Mines', rows, POI_MINE_COLUMNS, { maxCellWidth: 64 });
  return true;
}

const CLAIM_BEACON_COLUMNS: Array<[string, string[]]> = [
  ['ID', ['id']],
  ['Faction', ['faction_id']],
  ['Hull', ['hull']],
  ['Max hull', ['max_hull']],
];

// ClaimBeaconInfo on get_poi only. Faction is faction_id as sent. Not a station and not a claim.
export function emitPoiClaimBeacons(result: Record<string, unknown>): boolean {
  if (!Array.isArray(result.claim_beacons) || result.claim_beacons.length === 0) return false;
  const rows: Array<Record<string, unknown>> = [];
  for (const entry of result.claim_beacons) {
    if (!isRecord(entry)) continue;
    const row: Record<string, unknown> = {};
    const id = nonBlankSent(entry.id);
    if (id !== undefined) row.id = id;
    const faction = nonBlankSent(entry.faction_id);
    if (faction !== undefined) row.faction_id = faction;
    const hull = finiteInteger(entry.hull);
    if (hull !== undefined) row.hull = hull;
    const maxHull = finiteInteger(entry.max_hull);
    if (maxHull !== undefined) row.max_hull = maxHull;
    rows.push(row);
  }
  if (!rows.length) return false;
  printCompactTable('Claim beacons', rows, CLAIM_BEACON_COLUMNS, { maxCellWidth: 64 });
  return true;
}

// SystemClaim. Sent order. Non-blank strings and a finite integer control, including 0. An omitted key stays blank.
function claimControlText(value: unknown): string | undefined {
  const control = finiteInteger(value);
  if (control === undefined) return undefined;
  return Object.is(control, -0) ? '0' : String(control);
}

function claimObjects(value: unknown): Array<Record<string, unknown>> | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const objects = value.filter(isRecord);
  return objects.length > 0 ? objects : undefined;
}

type ClaimDisplay = {
  faction?: string;
  tag?: string;
  id?: string;
  control?: string;
  color?: string;
  treaty?: string;
  restricted?: string;
};

function claimDisplay(claim: Record<string, unknown>): ClaimDisplay {
  const display: ClaimDisplay = {};
  const faction = nonBlankSent(claim.faction_name);
  if (faction !== undefined) display.faction = faction;
  const tag = nonBlankSent(claim.faction_tag);
  if (tag !== undefined) display.tag = tag;
  const id = nonBlankSent(claim.faction_id);
  if (id !== undefined) display.id = id;
  const control = claimControlText(claim.control);
  if (control !== undefined) display.control = control;
  const color = nonBlankSent(claim.faction_color);
  if (color !== undefined) display.color = color;
  const treaty = nonBlankSent(claim.treaty_id);
  if (treaty !== undefined) display.treaty = treaty;
  // Boolean true only. Omitted, false, and non-booleans are not a restriction. Control is not a substitute.
  if (claim.construction_restricted === true) display.restricted = 'yes';
  return display;
}

function claimListLine(claim: Record<string, unknown>): string {
  const display = claimDisplay(claim);
  const parts: string[] = [];
  if (display.faction !== undefined) parts.push(`Faction: ${display.faction}`);
  if (display.tag !== undefined) parts.push(`Tag: ${display.tag}`);
  if (display.id !== undefined) parts.push(`ID: ${display.id}`);
  if (display.control !== undefined) parts.push(`Control: ${display.control}`);
  if (display.color !== undefined) parts.push(`Color: ${display.color}`);
  if (display.treaty !== undefined) parts.push(`Treaty: ${display.treaty}`);
  if (display.restricted !== undefined) parts.push(`Restricted: ${display.restricted}`);
  return parts.length > 0 ? `  - ${parts.join(', ')}` : '  -';
}

/** Claims list lines. Empty when no claim object remains. */
export function systemClaimsListLines(value: unknown): string[] {
  const claims = claimObjects(value);
  if (!claims) return [];
  return ['Claims:', ...claims.map((claim) => claimListLine(claim))];
}

/** Claims list for one system. No heading when no claim object remains. */
export function emitSystemClaimsList(value: unknown): void {
  const lines = systemClaimsListLines(value);
  if (lines.length === 0) return;
  emitLine(`\n${c.bright}${lines[0]}${c.reset}`);
  for (const line of lines.slice(1)) emitLine(line);
}

function systemChartLabel(value: unknown): string | undefined {
  if (typeof value !== 'string' || value === '') return undefined;
  return value;
}

// Treaty stays even when every treaty_id is blank. It is not a row color.
const SYSTEM_CLAIM_TABLE_COLUMNS: Array<[string, string[]]> = [
  ['Name', ['name']],
  ['System ID', ['system_id']],
  ['Faction', ['faction']],
  ['Tag', ['tag']],
  ['ID', ['id']],
  ['Control', ['control']],
  ['Color', ['color']],
  ['Treaty', ['treaty']],
];

// Present only when some claim sends boolean true. An empty cell is not a restriction.
const SYSTEM_CLAIM_RESTRICTED_COLUMN: [string, string[]] = ['Restricted', ['restricted']];

/** One row per claim object, systems then claims, in sent order. No heading when none remain. */
export function emitSystemClaimsTable(systems: readonly Record<string, unknown>[]): void {
  const rows: Array<Record<string, unknown>> = [];
  for (const system of systems) {
    const claims = claimObjects(system.claims);
    if (!claims) continue;
    const name = systemChartLabel(system.name);
    const systemId = systemChartLabel(system.system_id);
    for (const claim of claims) {
      const display = claimDisplay(claim);
      const row: Record<string, unknown> = {};
      if (name !== undefined) row.name = name;
      if (systemId !== undefined) row.system_id = systemId;
      if (display.faction !== undefined) row.faction = display.faction;
      if (display.tag !== undefined) row.tag = display.tag;
      if (display.id !== undefined) row.id = display.id;
      if (display.control !== undefined) row.control = display.control;
      if (display.color !== undefined) row.color = display.color;
      if (display.treaty !== undefined) row.treaty = display.treaty;
      if (display.restricted !== undefined) row.restricted = display.restricted;
      rows.push(row);
    }
  }
  if (rows.length === 0) return;
  const columns = rows.some((row) => row.restricted === 'yes')
    ? [...SYSTEM_CLAIM_TABLE_COLUMNS, SYSTEM_CLAIM_RESTRICTED_COLUMN]
    : SYSTEM_CLAIM_TABLE_COLUMNS;
  printCompactTable('Claims', rows, columns, { maxCellWidth: Number.POSITIVE_INFINITY });
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function formatStationMaterial(material: Record<string, unknown>): string | undefined {
  const name = nonEmptyString(material.name) ?? nonEmptyString(material.item_id);
  if (!name) return undefined;
  const required = material.quantity_required;
  const stored = material.quantity_in_storage;
  const missing = material.quantity_missing;
  const progress =
    required !== undefined || stored !== undefined
      ? `${formatDisplayNumber(stored ?? '?')}/${formatDisplayNumber(required ?? '?')}`
      : '';
  const missingText = missing !== undefined ? `${formatDisplayNumber(missing)} missing` : '';
  const detail = [progress, missingText].filter(Boolean).join(', ');
  return detail ? `${name}: ${detail}` : name;
}

function summarizeStationMaterials(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value
    .filter(isRecord)
    .map(formatStationMaterial)
    .filter((part): part is string => Boolean(part))
    .join('; ');
}

function constructionRows(value: unknown): Array<Record<string, unknown>> | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter(isRecord).map((row) => ({
    ...row,
    eta: row.ticks_until_complete === undefined ? undefined : `${formatDisplayNumber(row.ticks_until_complete)} ticks`,
    materials_summary: summarizeStationMaterials(row.materials),
  }));
}

export function emitStationConstruction(construction: unknown): boolean {
  if (!isRecord(construction)) return false;
  const pending = constructionRows(construction.pending);
  const underConstruction = constructionRows(construction.under_construction);
  if (!pending?.length && !underConstruction?.length) return false;

  emitLine('');
  emitLine(`${c.bright}=== Construction ===${c.reset}`);
  const columns: Array<[string, string[]]> = [
    ['Name', ['name']],
    ['ID', ['definition_id', 'id']],
    ['Category', ['category']],
    ['Status', ['status']],
    ['ETA', ['eta']],
    ['Materials', ['materials_summary']],
  ];
  if (pending?.length) printCompactTable('Pending', pending, columns, { maxCellWidth: 64 });
  if (underConstruction?.length)
    printCompactTable('Under Construction', underConstruction, columns, {
      maxCellWidth: 64,
    });
  return true;
}

function stationJobEta(value: unknown): string | undefined {
  const ticks = finiteNumber(value);
  return ticks === undefined ? undefined : `${formatDisplayNumber(ticks)} ticks`;
}

function hasPrintableRepairEntry(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  if (
    nonEmptyString(value.name) ||
    nonEmptyString(value.instance_id) ||
    nonEmptyString(value.definition_id) ||
    nonEmptyString(value.status) ||
    nonEmptyString(value.category)
  ) {
    return true;
  }
  if (finiteNumber(value.ticks_until_complete) !== undefined) return true;
  if (!Array.isArray(value.materials)) return false;
  return value.materials.filter(isRecord).some((material) => Boolean(formatStationMaterial(material)));
}

function hasStationRepairWork(repairs: Record<string, unknown>): boolean {
  if (repairs.wrecked === true) return true;
  for (const key of ['damaged_count', 'repairing_count', 'waiting_count'] as const) {
    const count = finiteNumber(repairs[key]);
    if (count !== undefined && count > 0) return true;
  }
  if (Array.isArray(repairs.facilities) && repairs.facilities.some(hasPrintableRepairEntry)) return true;
  if (hasPrintableRepairEntry(repairs.next_blocked)) return true;
  const hullMissing = finiteNumber(repairs.hull_missing);
  if (hullMissing !== undefined && hullMissing > 0) return true;
  const hullCurrent = finiteNumber(repairs.hull_current);
  const hullRequired = finiteNumber(repairs.hull_required);
  if (hullCurrent !== undefined && hullRequired !== undefined && hullCurrent !== hullRequired) return true;
  if (
    Array.isArray(repairs.materials) &&
    repairs.materials.filter(isRecord).some((material) => Boolean(formatStationMaterial(material)))
  ) {
    return true;
  }
  return Boolean(nonEmptyString(repairs.remediation));
}

function repairQueueRows(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value.filter(hasPrintableRepairEntry).map((row) => ({
    name: nonEmptyString(row.name) ?? '',
    instance_id: nonEmptyString(row.instance_id) ?? '',
    definition_id: nonEmptyString(row.definition_id) ?? '',
    category: nonEmptyString(row.category) ?? '',
    status: nonEmptyString(row.status) ?? '',
    eta: stationJobEta(row.ticks_until_complete),
    materials_summary: summarizeStationMaterials(row.materials),
  }));
}

export function emitStationRepairs(repairs: unknown, options: { skipWrecked?: boolean } = {}): boolean {
  if (!isRecord(repairs) || !hasStationRepairWork(repairs)) return false;

  emitLine('');
  emitLine(`${c.bright}=== Repairs ===${c.reset}`);

  if (repairs.wrecked === true && !options.skipWrecked) emitLine('Wrecked: yes');

  const queueSegments: string[] = [];
  for (const [key, label] of [
    ['damaged_count', 'damaged'],
    ['repairing_count', 'repairing'],
    ['waiting_count', 'waiting'],
  ] as const) {
    const count = finiteNumber(repairs[key]);
    if (count !== undefined) queueSegments.push(`${formatDisplayNumber(count)} ${label}`);
  }
  if (queueSegments.length) emitLine(`Queue: ${queueSegments.join(', ')}`);

  const supply = nonEmptyString(repairs.supply_method);
  if (supply) emitLine(`Supply: ${supply}`);

  const hullCurrent = finiteNumber(repairs.hull_current);
  const hullRequired = finiteNumber(repairs.hull_required);
  const hullMissing = finiteNumber(repairs.hull_missing);
  if (hullCurrent !== undefined || hullRequired !== undefined || hullMissing !== undefined) {
    const currentText = hullCurrent === undefined ? '?' : formatDisplayNumber(hullCurrent);
    const requiredText = hullRequired === undefined ? '?' : formatDisplayNumber(hullRequired);
    const missingText = hullMissing === undefined ? '' : ` (${formatDisplayNumber(hullMissing)} missing)`;
    emitLine(`Hull recovery: ${currentText}/${requiredText}${missingText}`);
  }

  const nextBlocked = repairs.next_blocked;
  if (hasPrintableRepairEntry(nextBlocked)) {
    const title =
      nonEmptyString(nextBlocked.name) ??
      nonEmptyString(nextBlocked.instance_id) ??
      nonEmptyString(nextBlocked.definition_id);
    emitLine(`Next blocked:${title ? ` ${title}` : ''}`);
    const instanceId = nonEmptyString(nextBlocked.instance_id);
    if (instanceId) emitLine(`  Facility ID: ${instanceId}`);
    const definitionId = nonEmptyString(nextBlocked.definition_id);
    if (definitionId) emitLine(`  Type: ${definitionId}`);
    const category = nonEmptyString(nextBlocked.category);
    if (category) emitLine(`  Category: ${category}`);
    const status = nonEmptyString(nextBlocked.status);
    if (status) emitLine(`  Status: ${status}`);
    const eta = stationJobEta(nextBlocked.ticks_until_complete);
    if (eta) emitLine(`  ETA: ${eta}`);
    if (Array.isArray(nextBlocked.materials)) {
      for (const material of nextBlocked.materials) {
        if (!isRecord(material)) continue;
        const formatted = formatStationMaterial(material);
        if (formatted) emitLine(`  ${formatted}`);
      }
    }
  }

  const facilityRows = repairQueueRows(repairs.facilities);
  if (facilityRows.length) {
    printCompactTable(
      'Repair Queue',
      facilityRows,
      [
        ['Name', ['name']],
        ['Facility ID', ['instance_id']],
        ['Type', ['definition_id']],
        ['Category', ['category']],
        ['Status', ['status']],
        ['ETA', ['eta']],
        ['Materials', ['materials_summary']],
      ],
      { maxCellWidth: 64 },
    );
  }

  const combined: string[] = [];
  if (Array.isArray(repairs.materials)) {
    for (const material of repairs.materials) {
      if (!isRecord(material)) continue;
      const formatted = formatStationMaterial(material);
      if (formatted) combined.push(formatted);
    }
  }
  if (combined.length) {
    emitLine('Combined shortages:');
    for (const line of combined) emitLine(`  ${line}`);
  }

  const remediation = nonEmptyString(repairs.remediation);
  if (remediation) {
    if (combined.length) emitLine('');
    emitLine(remediation);
  }
  return true;
}

function formatMintNameId(name: unknown, id: unknown): string | undefined {
  const displayName = nonEmptyString(name);
  const displayId = nonEmptyString(id);
  if (displayName && displayId && displayName !== displayId) return `${displayName} (${displayId})`;
  return displayName ?? displayId;
}

function formatBuyOrderAvailable(value: unknown): string | undefined {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return undefined;
}

function formatMintShortage(row: Record<string, unknown>): string | undefined {
  const formatted = formatStationMaterial(row);
  if (!formatted) return undefined;
  const buyOrder = formatBuyOrderAvailable(row.buy_order_available);
  return buyOrder ? `${formatted}, buy order: ${buyOrder}` : formatted;
}

function printableMintShortages(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const lines: string[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const formatted = formatMintShortage(row);
    if (formatted) lines.push(formatted);
  }
  return lines;
}

function formatMintCreditAmount(value: unknown): string | undefined {
  const text = formatExactGroupedInteger(value);
  return text === undefined ? undefined : `${text} credits`;
}

function formatMintPriceLimit(row: Record<string, unknown>): string | undefined {
  const name = nonEmptyString(row.name) ?? nonEmptyString(row.item_id);
  if (!name) return undefined;
  const buy = formatMintCreditAmount(row.station_buy_price);
  const sell = formatMintCreditAmount(row.lowest_sell_price);
  const detail = [buy ? `station buy ${buy}` : undefined, sell ? `lowest sell ${sell}` : undefined]
    .filter((part): part is string => Boolean(part))
    .join(', ');
  return detail ? `${name}: ${detail}` : name;
}

function printableMintPriceLimits(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const lines: string[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const formatted = formatMintPriceLimit(row);
    if (formatted) lines.push(formatted);
  }
  return lines;
}

function hasPrintableMintBlocker(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  return Boolean(
    nonEmptyString(value.stage) ||
      nonEmptyString(value.item_id) ||
      nonEmptyString(value.status) ||
      nonEmptyString(value.remediation) ||
      nonEmptyString(value.facility_id) ||
      nonEmptyString(value.facility_name) ||
      nonEmptyString(value.name),
  );
}

function hasPrintableMint(mint: Record<string, unknown>): boolean {
  if (nonEmptyString(mint.status)) return true;
  if (nonEmptyString(mint.output_name) || nonEmptyString(mint.output_item_id)) return true;
  if (nonEmptyString(mint.remediation)) return true;
  if (printableMintShortages(mint.shortages).length) return true;
  if (printableMintPriceLimits(mint.price_limits).length) return true;
  return Array.isArray(mint.internal_blockers) && mint.internal_blockers.some(hasPrintableMintBlocker);
}

function emitMintBlocker(blocker: Record<string, unknown>): void {
  const stage = nonEmptyString(blocker.stage);
  const status = nonEmptyString(blocker.status);
  if (stage && status) emitLine(`  ${stage} — ${status}`);
  else if (stage || status) emitLine(`  ${stage ?? status}`);

  const item = formatMintNameId(blocker.name, blocker.item_id);
  if (item) emitLine(`    Item: ${item}`);

  const facilityName = nonEmptyString(blocker.facility_name);
  if (facilityName) emitLine(`    Facility: ${facilityName}`);
  const facilityId = nonEmptyString(blocker.facility_id);
  if (facilityId) emitLine(`    Facility ID: ${facilityId}`);

  const remediation = nonEmptyString(blocker.remediation);
  if (remediation) emitLine(`    ${remediation}`);
}

/** SovereignMintStatus from get_base / inspect docked base. No-op if absent or empty. */
export function emitSovereignMint(mint: unknown): boolean {
  if (!isRecord(mint) || !hasPrintableMint(mint)) return false;

  emitLine('');
  emitLine(`${c.bright}=== Sovereign Mint ===${c.reset}`);

  const status = nonEmptyString(mint.status);
  if (status) emitLine(`Status: ${status}`);

  const output = formatMintNameId(mint.output_name, mint.output_item_id);
  if (output) emitLine(`Output: ${output}`);

  const combined = printableMintShortages(mint.shortages);
  if (combined.length) {
    emitLine('Shortages:');
    for (const line of combined) emitLine(`  ${line}`);
  }

  const priceLimits = printableMintPriceLimits(mint.price_limits);
  if (priceLimits.length) {
    emitLine('Price limits:');
    for (const line of priceLimits) emitLine(`  ${line}`);
  }

  if (Array.isArray(mint.internal_blockers)) {
    const blockers = mint.internal_blockers.filter(hasPrintableMintBlocker);
    if (blockers.length) {
      emitLine('Internal blockers:');
      for (const blocker of blockers) emitMintBlocker(blocker);
    }
  }

  const remediation = nonEmptyString(mint.remediation);
  if (remediation) {
    if (combined.length || priceLimits.length) emitLine('');
    emitLine(remediation);
  }
  return true;
}

const PIRATE_MATERIAL_COLUMNS: ReadonlyArray<readonly [string, string]> = [
  ['Name', 'name'],
  ['Item ID', 'item_id'],
  ['Required', 'quantity_required'],
  ['In storage', 'quantity_in_storage'],
  ['Incoming', 'quantity_incoming'],
  ['Missing', 'quantity_missing'],
  ['To supply', 'quantity_to_supply'],
  ['Bid price', 'bid_price'],
  ['Bid quantity', 'bid_quantity'],
];

const PIRATE_QUANTITY_KEYS = [
  'quantity_required',
  'quantity_in_storage',
  'quantity_incoming',
  'quantity_missing',
  'quantity_to_supply',
  'bid_price',
  'bid_quantity',
] as const;

function pirateMaterialRows(materials: unknown): Array<Record<string, string>> | undefined {
  if (!Array.isArray(materials)) return undefined;
  const rows: Array<Record<string, string>> = [];
  for (const material of materials) {
    if (!isRecord(material)) continue;
    const row: Record<string, string> = {};
    const name = nonEmptyString(material.name);
    if (name) row.name = name;
    const itemId = nonEmptyString(material.item_id);
    if (itemId) row.item_id = itemId;
    for (const key of PIRATE_QUANTITY_KEYS) {
      const text = formatExactGroupedInteger(material[key]);
      if (text !== undefined) row[key] = text;
    }
    if (Object.keys(row).length) rows.push(row);
  }
  return rows;
}

/** PirateRecoveryNeeds from get_base / inspect docked base. No-op if absent or empty. */
export function emitPirateRecovery(recovery: unknown): boolean {
  if (!isRecord(recovery)) return false;
  const shipName = nonEmptyString(recovery.ship_name);
  const shipClassId = nonEmptyString(recovery.ship_class_id);
  const status = nonEmptyString(recovery.status);
  const materialRows = pirateMaterialRows(recovery.materials);
  if (!shipName && !shipClassId && !status && !materialRows?.length) return false;

  emitLine('');
  emitLine(`${c.bright}=== Pirate Recovery ===${c.reset}`);
  if (shipName) emitLine(`Ship: ${shipName}`);
  if (shipClassId) emitLine(`Class: ${shipClassId}`);
  if (status) emitLine(`Status: ${status}`);
  if (materialRows?.length) {
    const columns: Array<[string, string[]]> = [];
    for (const [label, key] of PIRATE_MATERIAL_COLUMNS) {
      if (materialRows.some((row) => row[key] !== undefined)) columns.push([label, [key]]);
    }
    printCompactTable('Materials', materialRows, columns, { maxCellWidth: 64 });
  }
  return true;
}

export { firstArray, rowValue };
