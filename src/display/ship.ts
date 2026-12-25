import { stringifyApiJson } from '../json-number.ts';
import { formatBerthSummary } from './berths.ts';
import { joinStringIds } from './catalog-detail.ts';
import { emitShipCombatEffects } from './combat-effects.ts';
import {
  c,
  commandNameEquals,
  emitCreditBalance,
  emitDegradedServices,
  emitFoundGateSite,
  emitGetBaseJumpGate,
  emitLine,
  emitLines,
  emitPirateRecovery,
  emitSovereignMint,
  emitStationAnchor,
  emitStationConfig,
  emitStationConstruction,
  emitStationContrabandPolicy,
  emitStationDefences,
  emitStationFuelPricing,
  emitStationLifeSupport,
  emitStationPower,
  emitStationRepairs,
  emitStationRoleReport,
  emitStationTourism,
  emitTrimmedBaseRent,
  finiteNumber,
  firstArray,
  formatCreditRate,
  formatExactGroupedInteger,
  formatFiniteNumberAsSent,
  formatter,
  isRecord,
  namedFormatter,
  overCapacitySuffix,
  printCompactTable,
  printItemTable,
} from './helpers.ts';
import { emitShipPersonnel } from './personnel.ts';
import { formatCompactTable } from './tables.ts';

function emitGetBaseFactionFuelBunker(result: Record<string, unknown>): void {
  const reserve = result.faction_fuel_reserve;
  const capacity = result.faction_fuel_capacity;
  if (reserve === undefined && capacity === undefined) return;
  emitLine(`Fuel bunker: ${reserve ?? '?'} / ${capacity ?? '?'} units`);
}

function summarizeItemQuantities(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value
    .filter(isRecord)
    .map((item) => `${item.quantity ?? '?'}x ${item.item_id ?? item.id ?? item.name ?? '?'}`)
    .join(', ');
}

function summarizePassiveRecipes(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value.filter((recipe) => typeof recipe === 'string').join(', ');
}

function printPassiveRecipeTable(recipes: Array<Record<string, unknown>>): void {
  const rows = recipes.map((recipe) => ({
    ...recipe,
    inputs_summary: summarizeItemQuantities(recipe.inputs),
    outputs_summary: summarizeItemQuantities(recipe.outputs),
  }));
  printCompactTable(
    'Passive Recipes',
    rows,
    [
      ['Name', ['name']],
      ['ID', ['id', 'recipe_id']],
      ['Inputs', ['inputs_summary']],
      ['Outputs', ['outputs_summary']],
    ],
    { maxCellWidth: 56 },
  );
}

function preferPopulatedArray(
  primary: Array<Record<string, unknown>> | undefined,
  fallback: Array<Record<string, unknown>> | undefined,
): Array<Record<string, unknown>> | undefined {
  if (primary?.length) return primary;
  if (fallback?.length) return fallback;
  return primary ?? fallback;
}

function formatFuelDelta(value: unknown): string | undefined {
  if (!isStrictFiniteNumber(value)) return undefined;
  return value > 0 ? `+${value}` : String(value);
}

function optionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return finiteNumber(value);
}

// Station receipt integers only, including 0. A float, string, or bigint is omitted.
function finiteIntegerLabel(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined;
  return Object.is(value, -0) ? '0' : value.toLocaleString();
}

function nonBlankSent(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

// Sent faction and allied units. Do not derive a paid quantity from fuel.
function emitStationRefuelSources(result: Record<string, unknown>): void {
  const factionFuel = finiteIntegerLabel(result.faction_fuel);
  if (factionFuel !== undefined) emitLine(`Faction fuel: ${factionFuel}`);
  const allyFuel = finiteIntegerLabel(result.ally_fuel);
  if (allyFuel === undefined) return;
  const ally = nonBlankSent(result.ally_faction_tag) ?? nonBlankSent(result.ally_faction_id);
  emitLine(`Allied fuel: ${allyFuel}${ally === undefined ? '' : ` (${ally})`}`);
}

// Already deducted from market_cost and cost. Print the sent integer and do not subtract it.
function emitReserveSubsidy(value: unknown): void {
  const subsidy = finiteIntegerLabel(value);
  if (subsidy !== undefined) emitLine(`Reserve subsidy: ${subsidy} cr`);
}

// Either side of a current/max pair may be omitted; never invent '?' placeholders.
function formatCurrentMax(current: unknown, max: unknown): string | undefined {
  const now = optionalNumber(current);
  const cap = optionalNumber(max);
  if (now === undefined && cap === undefined) return undefined;
  if (now !== undefined && cap !== undefined) return `${now}/${cap}`;
  if (now !== undefined) return String(now);
  return String(cap);
}

function formatCredits(value: number | bigint): string {
  return `${value.toLocaleString()} cr`;
}

function formatOptionalCredits(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'bigint') return formatCredits(value);
  const amount = finiteNumber(value);
  return amount === undefined ? undefined : formatCredits(amount);
}

function creditAmount(value: unknown): number | bigint | undefined {
  if (typeof value === 'bigint') return value;
  return finiteNumber(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

type SoldModuleRow = {
  module_type: string;
  name: string;
};

type SellWreckReceipt = {
  wreckId: string;
  offer: number | bigint;
  paid: number | bigint;
  newBalance: number | bigint;
  salvageValue?: number | bigint;
  shipClass?: string;
  message?: string;
  modulesStored: SoldModuleRow[];
};

function readSoldModules(value: unknown): SoldModuleRow[] {
  if (!Array.isArray(value)) return [];
  const rows: SoldModuleRow[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    // No trim: '' is empty; whitespace-only is kept.
    const moduleType = nonEmptyString(entry.module_type) ?? '';
    const name = nonEmptyString(entry.name) ?? '';
    if (!moduleType && !name) continue;
    rows.push({
      module_type: moduleType,
      name: name || moduleType || '?',
    });
  }
  return rows;
}

function readSellWreckReceipt(r: Record<string, unknown>): SellWreckReceipt | undefined {
  if (r.action !== 'sell_wreck') return undefined;
  if (r.fills !== undefined || r.quantity_sold !== undefined || r.item !== undefined) return undefined;
  if (typeof r.wreck_id !== 'string' || r.wreck_id === '') return undefined;
  const offer = creditAmount(r.offer);
  const paid = creditAmount(r.total_payout);
  const newBalance = creditAmount(r.new_balance);
  if (offer === undefined || paid === undefined || newBalance === undefined) return undefined;
  const salvageValue = creditAmount(r.salvage_value);
  const shipClass = nonEmptyString(r.ship_class);
  const message = nonEmptyString(r.message);
  return {
    wreckId: r.wreck_id,
    offer,
    paid,
    newBalance,
    salvageValue,
    shipClass,
    message,
    modulesStored: readSoldModules(r.modules_stored),
  };
}

function formatPaidVersusOffer(offer: number | bigint, paid: number | bigint): string {
  if (typeof offer === 'number' && typeof paid === 'number' && paid < offer) {
    return `Paid: ${formatCredits(paid)} (${formatCredits(offer - paid)} less than offer)`;
  }
  return `Paid: ${formatCredits(paid)}`;
}

const salvageMaterialColumns: Array<[string, string[]]> = [
  ['Item', ['name', 'item']],
  ['Qty', ['quantity']],
];

function printSalvageMaterials(value: unknown, title = 'Materials'): void {
  if (!Array.isArray(value)) return;
  const rows = value.filter(isRecord);
  if (!rows.length) return;
  printCompactTable(title, rows, salvageMaterialColumns);
}

function hasAnyField(rows: Array<Record<string, unknown>>, fields: string[]): boolean {
  return rows.some((row) =>
    fields.some((field) => row[field] !== undefined && row[field] !== null && row[field] !== ''),
  );
}

function ownedShipName(ship: Record<string, unknown>): string {
  return String(ship.custom_name || ship.class_name || ship.class_id || ship.ship_name || ship.name || '');
}

function formatOwnedListingPrice(value: unknown): string {
  if (typeof value === 'bigint') return formatCredits(value);
  const amount = finiteNumber(value);
  return amount === undefined ? '' : formatCredits(amount);
}

function projectOwnedShipRow(ship: Record<string, unknown>): Record<string, unknown> {
  return {
    ...ship,
    name_display: ownedShipName(ship),
    active_display: ship.is_active === true ? 'yes' : ship.is_active === false ? 'no' : '',
    listing_price_display: formatOwnedListingPrice(ship.listing_price),
  };
}

function projectFleetHullRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ...row,
    you_display: row.is_you === true ? 'yes' : row.is_you === false ? 'no' : '',
    leader_display: row.is_leader === true ? 'yes' : row.is_leader === false ? 'no' : '',
  };
}

function fleetHullColumns(rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [
    ['Pilot', ['username']],
    ['Class', ['ship_class']],
    ['Hull', ['hull']],
    ['Max', ['max_hull']],
  ];
  if (hasAnyField(rows, ['shield'])) columns.push(['Shield', ['shield']]);
  if (hasAnyField(rows, ['is_you'])) columns.push(['You', ['you_display']]);
  if (hasAnyField(rows, ['is_leader'])) columns.push(['Leader', ['leader_display']]);
  return columns;
}

function ownedShipColumns(rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [
    ['Name', ['name_display']],
    ['Class', ['class_name', 'class_id']],
    ['ID', ['ship_id']],
    ['Active', ['active_display']],
    ['Location', ['location', 'location_base_id']],
    ['Hull', ['hull']],
    ['Fuel', ['fuel']],
  ];
  if (hasAnyField(rows, ['cargo_used'])) columns.push(['Cargo', ['cargo_used']]);
  if (hasAnyField(rows, ['modules'])) columns.push(['Mods', ['modules']]);
  if (hasAnyField(rows, ['listing_id'])) columns.push(['Listing', ['listing_id']]);
  if (hasAnyField(rows, ['listing_price_display'])) columns.push(['Price', ['listing_price_display']]);
  return columns;
}

function activeShipLabel(result: Record<string, unknown>, ships: Array<Record<string, unknown>>): string {
  const id = String(result.active_ship_id);
  const matching = ships.find((ship) => String(ship.ship_id) === id);
  const fromRow = matching ? ownedShipName(matching) : '';
  const fromClass = typeof result.active_ship_class === 'string' ? result.active_ship_class : '';
  const name = fromRow || fromClass;
  if (name && name !== id) return `${name} (${id})`;
  return id;
}

const FACTION_GARAGE_SHIP_COLUMNS: Array<[string, string[]]> = [
  ['Name', ['custom_name', 'class_name', 'class_id']],
  ['Class', ['class_name', 'class_id']],
  ['ID', ['ship_id']],
  ['Depositor', ['depositor_name', 'depositor_id']],
  ['Tick', ['deposited_tick']],
];

function stationGarageTitle(station: Record<string, unknown>): string {
  const id = nonEmptyString(station.base_id) ?? '';
  const name = nonEmptyString(station.base_name) ?? '';
  if (name && id && name !== id) return `${name} (${id})`;
  return name || id || 'unknown';
}

function emitFactionGarageShips(ships: Array<Record<string, unknown>>): void {
  emitLines(formatCompactTable('Ships', ships, FACTION_GARAGE_SHIP_COLUMNS, { maxCellWidth: 40 }).slice(1));
}

function emitFactionGarage(result: Record<string, unknown>, garage: Array<Record<string, unknown>> | undefined): void {
  const usedPresent = result.faction_garage_used !== undefined;
  const capacityPresent = result.faction_garage_capacity !== undefined;
  if (garage === undefined && !usedPresent && !capacityPresent) return;

  emitLine(`\n${c.bright}=== Faction garage ===${c.reset}`);
  if (usedPresent || capacityPresent) {
    const used = usedPresent ? result.faction_garage_used : '?';
    const capacity = capacityPresent ? result.faction_garage_capacity : '?';
    emitLine(`Used: ${used}/${capacity}`);
  }

  emitFactionGarageShips(garage ?? []);
}

function formatPerFuel(value: number): string {
  return value.toLocaleString(undefined, {
    maximumFractionDigits: 2,
  });
}

function formatShipLabel(result: Record<string, unknown>): string {
  const shipId = result.ship_id ?? result.item_id;
  const name = result.ship_name ?? result.custom_name ?? result.name ?? result.class_name;
  const classId = result.class_id;
  if (hasAnyField([{ name }], ['name'])) {
    const classText = hasAnyField([{ classId }], ['classId']) ? ` (${classId})` : '';
    return `${name}${classText}`;
  }
  return String(shipId ?? 'unknown');
}

function baySlotsLine(result: Record<string, unknown>): string | undefined {
  const remaining = finiteNumber(result.bay_slots_remaining ?? result.cargo_space);
  if (remaining === undefined) return undefined;

  const capacity = finiteNumber(result.bay_capacity ?? result.carrier_bay_capacity ?? result.bay_slots_capacity);
  if (capacity === undefined) return `Bay Slots Remaining: ${remaining}`;

  const used = Math.max(0, capacity - remaining);
  return `Bay Slots Used: ${used}/${capacity} (${remaining} remaining)`;
}

function droneTableColumns(rows: Array<Record<string, unknown>>, options: { includeCargo?: boolean } = {}) {
  const columns: Array<[string, string[]]> = [
    ['Name', ['name', 'type_name', 'drone_type', 'item_id', 'type']],
    ['ID', ['drone_id', 'id']],
    ['Type', ['type', 'drone_type', 'item_id']],
    ['Status', ['status', 'state']],
  ];
  if (hasAnyField(rows, ['system_name', 'system_id', 'current_system'])) {
    columns.push(['System', ['system_name', 'system_id', 'current_system']]);
  }
  columns.push(['POI', ['poi_name', 'poi_id', 'current_poi', 'location', 'base_id']]);
  if (options.includeCargo) columns.push(['Cargo', ['cargo_used', 'cargo_pct', 'cargo']]);
  return columns;
}

export interface CargoHoldOptions {
  credits?: boolean;
  usage?: boolean;
  emptyItems?: 'table' | 'none'; // default 'table'
}

export function emitCargoHold(result: Record<string, unknown>, options?: CargoHoldOptions): boolean {
  const cargo = Array.isArray(result.cargo) ? (result.cargo as Array<Record<string, unknown>>) : [];
  emitLine(`\n${c.bright}=== Cargo ===${c.reset}`);
  if (options?.credits !== false) emitCreditBalance(result);
  if (options?.usage !== false) {
    const used = result.used ?? result.cargo_used ?? (result.ship as Record<string, unknown> | undefined)?.cargo_used;
    const capacity =
      result.capacity ?? result.cargo_capacity ?? (result.ship as Record<string, unknown> | undefined)?.cargo_capacity;
    const available = result.available ?? result.cargo_available;
    if (used !== undefined || capacity !== undefined) {
      const suffix = available !== undefined ? ` (${available} available)` : '';
      emitLine(`Used: ${used ?? '?'}/${capacity ?? '?'}${overCapacitySuffix(used, capacity)}${suffix}\n`);
    }
  }
  if (result.bay_used !== undefined || result.bay_capacity !== undefined) {
    emitLine(`Carrier bay: ${result.bay_used ?? '?'}/${result.bay_capacity ?? '?'}`);
  }
  const carriedShips = firstArray(result, ['carried_ships']);
  if (carriedShips) {
    const columns: Array<[string, string[]]> = [
      ['Name', ['name', 'custom_name', 'ship_name', 'class_name']],
      ['Class', ['class_id', 'class_name']],
      ['ID', ['ship_id', 'id']],
    ];
    if (carriedShips.some((row) => isRecord(row) && isStrictFiniteNumber(row.scale))) {
      columns.push(['Scale', ['scale']]);
    }
    if (carriedShips.some((row) => isRecord(row) && isStrictFiniteNumber(row.slots_used))) {
      columns.push(['Slots', ['slots_used']]);
    }
    if (hasAnyField(carriedShips.filter(isRecord), ['owner'])) {
      columns.push(['Owner', ['owner']]);
    }
    printCompactTable('Carried Ships', carriedShips, columns);
  }
  if (options?.emptyItems === 'none') {
    if (Array.isArray(result.cargo)) {
      const records = cargo.filter(isRecord);
      if (records.length === 0) emitLine('none');
      else printItemTable(records, '  ', 'Cargo');
    }
  } else {
    printItemTable(cargo, '  ', 'Cargo');
  }
  return true;
}

function formatModuleStatValue(value: unknown, nested: boolean): string {
  if (isStrictFiniteNumber(value)) return value.toLocaleString();
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'string') return value.replaceAll(/\s+/g, ' ').trim();
  if (Array.isArray(value)) return stringifyApiJson(value) ?? '';
  if (isRecord(value)) {
    if (nested) return stringifyApiJson(value) ?? '';
    const parts = Object.entries(value).map(([key, inner]) => `${key} ${formatModuleStatValue(inner, true)}`);
    return `(${parts.join(', ')})`;
  }
  return String(value);
}

function formatModuleStats(stats: unknown): string {
  if (!isRecord(stats)) return '';
  const entries = Object.entries(stats);
  if (entries.length === 0) return '';
  return entries.map(([key, inner]) => `${key} ${formatModuleStatValue(inner, false)}`).join(', ');
}

// V2Module magazine fields. Finite numbers include 0. Strings are trimmed. Other types stay blank.
const MODULE_AMMO_FIELDS: Array<[string, string]> = [
  ['Current ammo', 'current_ammo'],
  ['Magazine', 'magazine_size'],
  ['Loaded ammo', 'loaded_ammo_name'],
  ['Ammo type', 'ammo_type'],
];

function moduleAmmoCell(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (isStrictFiniteNumber(value)) return String(value);
  if (typeof value === 'string') {
    const text = value.trim();
    return text.length > 0 ? text : undefined;
  }
  return undefined;
}

function withModuleAmmo(row: Record<string, unknown>): Record<string, unknown> {
  const next = { ...row };
  for (const [, field] of MODULE_AMMO_FIELDS) {
    const cell = moduleAmmoCell(row[field]);
    if (cell !== undefined) next[`${field}_display`] = cell;
  }
  const grade = formatFiniteNumberAsSent(row.telescope_grade);
  if (grade !== undefined) next.telescope_grade_display = grade;
  // Omitted and false are not "no". The column appears only when some row sends true.
  if (row.fixed === true) next.fixed_display = 'yes';
  return next;
}

export function emitInstalledModules(
  modules: unknown,
  options?: { stats?: boolean; empty?: 'table' | 'none' },
): boolean {
  if (!Array.isArray(modules)) return false;
  const rows = modules as Array<Record<string, unknown>>;
  const records = rows.filter(isRecord);
  if (options?.empty === 'none' && records.length === 0) {
    emitLine(`\n${c.bright}=== Modules ===${c.reset}`);
    emitLine('none');
    return true;
  }
  const columns: Array<[string, string[]]> = [
    ['Slot', ['slot']],
    ['Name', ['name', 'type_name']],
    ['Type', ['type', 'type_id']],
    ['CPU', ['cpu_usage', 'cpu']],
    ['Power', ['power_usage', 'power']],
    ['Size', ['size']],
  ];
  let tableRows = rows.map((row) => (isRecord(row) ? withModuleAmmo(row) : row));
  const projected = tableRows.filter(isRecord);
  appendOptionalColumn(columns, projected, 'Fixed', ['fixed_display']);
  appendOptionalColumn(columns, projected, 'Telescope grade', ['telescope_grade_display']);
  for (const [label, field] of MODULE_AMMO_FIELDS) {
    appendOptionalColumn(columns, projected, label, [`${field}_display`]);
  }
  columns.push(['ID', ['module_id', 'id']]);
  let maxCellWidth: number | undefined;
  if (options?.stats === true) {
    tableRows = tableRows.map((row) => {
      if (!isRecord(row)) return row;
      return { ...row, stats_display: formatModuleStats(row.stats) };
    });
    let longest = 0;
    for (const row of tableRows) {
      if (!isRecord(row) || typeof row.stats_display !== 'string') continue;
      if (row.stats_display.length > longest) longest = row.stats_display.length;
    }
    if (longest > 0) {
      columns.push(['Stats', ['stats_display']]);
      if (longest > 32) maxCellWidth = longest;
    }
  }
  printCompactTable('Modules', tableRows, columns, maxCellWidth === undefined ? undefined : { maxCellWidth });
  return true;
}

function formatFieldWorkshopCount(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (isStrictFiniteNumber(value)) return String(value);
  return undefined;
}

// get_ship only. Omitted on other ships and in state deltas. Not part of Cargo.
function emitFieldWorkshop(ship: Record<string, unknown>): void {
  if (!isRecord(ship.field_workshop)) return;
  const workshop = ship.field_workshop;
  emitLine(`\n${c.bright}=== Field Workshop ===${c.reset}`);
  if (typeof workshop.state === 'string') emitLine(`State: ${workshop.state}`);
  const queued = formatFieldWorkshopCount(workshop.queued_jobs);
  if (queued !== undefined) emitLine(`Queued jobs: ${queued}`);
  const reserved = formatFieldWorkshopCount(workshop.reserved_cargo);
  if (reserved !== undefined) emitLine(`Reserved cargo: ${reserved}`);
  const pauseReason = nonEmptyString(workshop.pause_reason);
  if (pauseReason) emitLine(`Pause reason: ${pauseReason}`);
}

// Schema calls an omitted key false. Do not print that as no.
export function emitRefitAvailable(ship: Record<string, unknown>, indent = ''): void {
  if (typeof ship.refit_available !== 'boolean') return;
  emitLine(`${indent}Refit available: ${ship.refit_available ? 'yes' : 'no'}`);
}

// Omitted and blank are not rewritten as auto. A sent string prints as sent.
export function emitDefaultStance(ship: Record<string, unknown>, indent = ''): void {
  const stance = ship.default_stance;
  if (typeof stance !== 'string' || stance.trim() === '') return;
  emitLine(`${indent}Default stance: ${stance}`);
}

export function emitDroneBay(droneBay: unknown): boolean {
  if (!isRecord(droneBay)) return false;
  emitLine(`\n${c.bright}=== Drone Bay ===${c.reset}`);
  emitLine(
    `Bay: ${droneBay.bay_count ?? '?'}  Capacity: ${droneBay.bay_capacity ?? '?'}  Deployed: ${droneBay.deployed_count ?? '?'}`,
  );
  emitLine(`Bandwidth: ${droneBay.bandwidth_used ?? '?'}/${droneBay.bandwidth_total ?? '?'}`);
  const inBay = Array.isArray(droneBay.in_bay) ? (droneBay.in_bay as Array<Record<string, unknown>>) : [];
  printCompactTable('In Bay', inBay, [
    ['Name', ['name']],
    ['Type', ['type']],
    ['ID', ['id']],
  ]);
  emitLine(`${c.dim}Use drone list / drone get for hull, cargo, and script.${c.reset}`);
  return true;
}

function isStrictFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

// Omitted piloting_xp is not 0. Print only a finite number or bigint.
function formatPilotingXp(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (isStrictFiniteNumber(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

function emitPilotingXp(value: unknown): void {
  const text = formatPilotingXp(value);
  if (text !== undefined) emitLine(`Piloting XP: ${text}`);
}

function formatModuleDraw(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (isStrictFiniteNumber(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

export function emitModuleDraw(label: 'Module CPU' | 'Module power', value: unknown, indent = ''): void {
  const text = formatModuleDraw(value);
  if (text !== undefined) emitLine(`${indent}${label}: ${text}`);
}

function isBulkReloadDetails(r: Record<string, unknown>): boolean {
  if (r.mode === 'bulk') return true;
  // Results is the batch even when mode is omitted. Summary is not required.
  return r.action === 'reload' && Array.isArray(r.results);
}

function formatNameAndId(name: unknown, id: unknown): string {
  const nameText = nonEmptyString(name);
  const idText = nonEmptyString(id);
  if (nameText && idText) return `${nameText} (${idText})`;
  return nameText ?? idText ?? '';
}

function bulkSummaryCount(summary: unknown, key: string): string {
  if (!isRecord(summary)) return '?';
  const value = summary[key];
  return isStrictFiniteNumber(value) ? String(value) : '?';
}

function bulkReloadRow(entry: unknown): Record<string, unknown> {
  if (!isRecord(entry)) return { detail_display: 'invalid result' };

  const nested = isRecord(entry.result) ? entry.result : undefined;
  const row: Record<string, unknown> = {};
  if (isStrictFiniteNumber(entry.index)) row.index_display = entry.index;

  const weaponId = nested ? (nonEmptyString(nested.weapon_id) ?? nonEmptyString(entry.weapon_id)) : undefined;
  const weapon = nested ? formatNameAndId(nested.weapon_name, weaponId) : (nonEmptyString(entry.weapon_id) ?? '');
  if (weapon) row.weapon_display = weapon;

  if (entry.success === true) row.ok_display = 'yes';
  else if (entry.success === false) row.ok_display = 'no';

  if (nested) {
    const ammo = formatNameAndId(nested.ammo_name, nested.ammo_id);
    if (ammo) row.ammo_display = ammo;
    const current = isStrictFiniteNumber(nested.current_ammo) ? String(nested.current_ammo) : undefined;
    const size = isStrictFiniteNumber(nested.magazine_size) ? String(nested.magazine_size) : undefined;
    if (current !== undefined && size !== undefined) row.magazine_display = `${current}/${size}`;
    else if (current !== undefined) row.magazine_display = current;
    else if (size !== undefined) row.magazine_display = size;
    if (isStrictFiniteNumber(nested.rounds_discarded)) row.discarded_display = nested.rounds_discarded;
  }

  const errorCode = nonEmptyString(entry.error_code);
  const error = nonEmptyString(entry.error);
  let detail: string | undefined;
  if (errorCode && error) detail = `${errorCode}: ${error}`;
  else if (errorCode) detail = errorCode;
  else if (error) detail = error;
  else if (entry.success === true && nested === undefined) detail = 'no reload detail';
  if (detail) row.detail_display = detail;
  return row;
}

function appendOptionalColumn(
  columns: Array<[string, string[]]>,
  rows: Array<Record<string, unknown>>,
  label: string,
  fields: string[],
): void {
  if (!hasAnyField(rows, fields)) return;
  columns.push([label, fields]);
}

function renderBulkReload(r: Record<string, unknown>): void {
  emitLine(`\n${c.bright}=== Reloaded ===${c.reset}`);
  const total = bulkSummaryCount(r.summary, 'total');
  const succeeded = bulkSummaryCount(r.summary, 'succeeded');
  const failed = bulkSummaryCount(r.summary, 'failed');
  emitLine(`${total} total | ${succeeded} succeeded | ${failed} failed`);
  const message = nonEmptyString(r.message);
  if (message) emitLine(`${c.dim}${message}${c.reset}`);

  const results = Array.isArray(r.results) ? r.results : [];
  if (results.length === 0) {
    emitLine('No results.');
    return;
  }

  const rows = results.map((entry) => bulkReloadRow(entry));
  const columns: Array<[string, string[]]> = [
    ['Index', ['index_display']],
    ['Weapon', ['weapon_display']],
    ['OK', ['ok_display']],
  ];
  appendOptionalColumn(columns, rows, 'Ammo', ['ammo_display']);
  appendOptionalColumn(columns, rows, 'Magazine', ['magazine_display']);
  // 0 stays, so an all-zero Discarded column is kept.
  appendOptionalColumn(columns, rows, 'Discarded', ['discarded_display']);
  appendOptionalColumn(columns, rows, 'Detail', ['detail_display']);
  printCompactTable('Results', rows, columns, { maxCellWidth: 72 });
}

export const shipFormatters = [
  formatter(
    (r) => {
      if (r.action !== 'deposit' && r.action !== 'load_ship_into_carrier_bay') return false;
      if (!r.ship_id && !r.item_id) return false;

      emitLine(`\n${c.bright}=== Load Ship Into Carrier Bay ===${c.reset}`);
      emitLine(`Ship: ${formatShipLabel(r)}`);
      const bayLine = baySlotsLine(r);
      if (bayLine) emitLine(bayLine);
      if (r.base_id || r.base_name) emitLine(`Station: ${r.base_name ?? r.base_id}`);
      if (r.message) emitLine(`${c.dim}${r.message}${c.reset}`);
      return true;
    },
    { commands: ['storage_carrier_load'] },
  ),

  namedFormatter(
    'cargo',
    ['cargo'],
    (r, command) => {
      const isCargoCommand = command === 'get_cargo';
      if (r.cargo === undefined && !isCargoCommand) return false;
      if (!isCargoCommand && r.used === undefined && r.cargo_used === undefined) return false;
      return emitCargoHold(r);
    },
    { commands: ['get_cargo'], shapeFallback: true },
  ),

  formatter(
    (r) => {
      const ships = Array.isArray(r.ships) ? r.ships.filter(isRecord) : undefined;
      const garage = Array.isArray(r.faction_garage) ? r.faction_garage.filter(isRecord) : undefined;
      if (ships === undefined && garage === undefined && r.count === undefined) return false;

      emitLine(`Owned: ${r.count !== undefined ? r.count : (ships ?? []).length}`);
      if (nonEmptyString(r.active_ship_id)) {
        emitLine(`Active ship: ${activeShipLabel(r, ships ?? [])}`);
      }

      const shipRows = (ships ?? []).map(projectOwnedShipRow);
      printCompactTable('Ships', shipRows, ownedShipColumns(shipRows), { maxCellWidth: 40 });

      const moduleLines = (ships ?? []).filter((ship) => joinStringIds(ship.module_type_ids));
      if (moduleLines.length) {
        emitLine(`\n${c.bright}=== Module types ===${c.reset}`);
        for (const ship of moduleLines) {
          emitLine(`  ${ownedShipName(ship)} (${ship.ship_id}): ${joinStringIds(ship.module_type_ids)}`);
        }
      }

      emitFactionGarage(r, garage);
      emitLine(`${c.dim}Use get_ship <id> for the full fit.${c.reset}`);
      if (nonEmptyString(r.message)) emitLine(`${c.dim}${r.message}${c.reset}`);
      return true;
    },
    { commands: ['list_ships'] },
  ),

  formatter(
    (r) => {
      if (!Array.isArray(r.stations)) return false;

      const stations = r.stations.filter(isRecord);
      emitLine(`\n${c.bright}=== Faction garages ===${c.reset}`);
      emitLine(`Stations: ${r.station_count ?? stations.length}`);
      emitLine(`Ships: ${r.total_ships ?? '?'}`);

      for (const station of stations) {
        emitLine(`\n${c.bright}=== ${stationGarageTitle(station)} ===${c.reset}`);
        if (nonEmptyString(station.system_name)) {
          emitLine(`System: ${station.system_name}`);
        }
        emitLine(`Used: ${station.used ?? '?'}/${station.capacity ?? '?'}`);
        const ships = Array.isArray(station.ships) ? station.ships.filter(isRecord) : [];
        emitFactionGarageShips(ships);
      }
      return true;
    },
    { commands: ['faction_garages'] },
  ),

  namedFormatter(
    'ship',
    ['ship', 'modules'],
    (r) => {
      const ship = r.ship as Record<string, unknown> | undefined;
      if (!ship || !isRecord(ship)) return false;

      emitLine(`\n${c.bright}=== Ship: ${ship.name || ship.custom_name || ship.class_name || ship.id} ===${c.reset}`);
      emitCreditBalance(r);
      emitLine(`ID: ${ship.id || ship.ship_id || 'unknown'}`);
      emitLine(`Class: ${ship.class_name || ship.class_id || 'unknown'}`);
      if (ship.custom_name) emitLine(`Custom Name: ${ship.custom_name}`);
      const remoteLocation = nonEmptyString(ship.location);
      if (remoteLocation) emitLine(`Location: ${remoteLocation}`);
      emitRefitAvailable(ship);
      emitDefaultStance(ship);
      emitLine(`Hull: ${ship.hull ?? '?'}/${ship.max_hull ?? '?'}`);
      emitLine(`Shield: ${ship.shield ?? '?'}/${ship.max_shield ?? '?'} (+${ship.shield_recharge ?? 0}/tick)`);
      emitLine(`Armor: ${ship.armor ?? 0}`);
      emitLine(`Fuel: ${ship.fuel ?? '?'}/${ship.max_fuel ?? '?'}`);
      emitLine(
        `Cargo: ${ship.cargo_used ?? '?'}/${ship.cargo_capacity ?? '?'}${overCapacitySuffix(ship.cargo_used, ship.cargo_capacity)}`,
      );
      emitFieldWorkshop(ship);
      emitLine(
        `CPU: ${ship.cpu_used ?? '?'}/${ship.cpu_capacity ?? '?'}${overCapacitySuffix(ship.cpu_used, ship.cpu_capacity)}`,
      );
      emitModuleDraw('Module CPU', ship.module_cpu);
      emitLine(
        `Power: ${ship.power_used ?? '?'}/${ship.power_capacity ?? '?'}${overCapacitySuffix(ship.power_used, ship.power_capacity)}`,
      );
      emitModuleDraw('Module power', ship.module_power);
      emitLine(
        `Slots: ${ship.weapon_slots ?? 0} weapon, ${ship.defense_slots ?? 0} defense, ${ship.utility_slots ?? 0} utility`,
      );
      const berths = formatBerthSummary(ship.berths);
      if (berths) emitLine(`Berths: ${berths}`);
      emitShipPersonnel(ship);
      emitShipCombatEffects(ship);
      if (ship.last_process_tick !== undefined) emitLine(`Passive Processing: last tick ${ship.last_process_tick}`);
      const passiveRecipes = summarizePassiveRecipes(ship.passive_recipes ?? r.passive_recipes);
      if (passiveRecipes) emitLine(`Passive Recipes: ${passiveRecipes}`);

      const modules = preferPopulatedArray(firstArray(r, ['modules']), firstArray(ship, ['modules']));
      if (modules) emitInstalledModules(modules);
      const passiveRecipeDetails = firstArray(r, ['passive_recipe_details']);
      if (passiveRecipeDetails) printPassiveRecipeTable(passiveRecipeDetails);

      emitDroneBay(r.drone_bay);
      if (remoteLocation && typeof r.message === 'string' && r.message && r.message !== remoteLocation) {
        emitLine(`${c.dim}${r.message}${c.reset}`);
      }
      return true;
    },
    { commands: ['get_ship'], shapeFallback: true },
  ),

  namedFormatter(
    'base',
    ['base', 'services'],
    (r) => {
      const base = r.base as Record<string, unknown> | undefined;
      if (!base || !isRecord(base)) return false;

      emitLine(`\n${c.bright}=== Station: ${base.name || base.id} ===${c.reset}`);
      emitLine(`ID: ${base.id || base.base_id || 'unknown'}`);
      if (nonEmptyString(base.type)) emitLine(`Type: ${base.type}`);
      if (base.poi_id) emitLine(`POI: ${base.poi_id}`);
      emitStationAnchor(base);
      emitLine(`Empire: ${base.empire || 'None'}`);
      if (base.faction_id) emitLine(`Faction: ${base.faction_id}`);
      emitGetBaseJumpGate(base);
      emitStationContrabandPolicy(base);
      emitStationDefences(base);
      if (base.fuel !== undefined || base.max_fuel !== undefined)
        emitLine(`Fuel: ${base.fuel ?? '?'}/${base.max_fuel ?? '?'}`);
      emitTrimmedBaseRent(base);
      emitStationFuelPricing(r);
      emitGetBaseFactionFuelBunker(r);
      emitStationPower(r.power);
      emitStationLifeSupport(r.life_support);

      const condition = r.condition as Record<string, unknown> | undefined;
      if (condition && isRecord(condition)) {
        emitLine(
          `Condition: ${condition.condition_text || condition.condition || 'unknown'} (${condition.satisfaction_pct ?? '?'}% satisfaction)`,
        );
      }

      const services = r.services as unknown;
      if (Array.isArray(services) && services.length) emitLine(`Services: ${services.join(', ')}`);
      emitDegradedServices(r.degraded_services);

      emitStationRoleReport(r);
      emitStationTourism(r);

      const facilities = base.facilities as unknown;
      if (Array.isArray(facilities)) {
        emitLine(`Facilities: ${facilities.length}`);
        const preview = facilities.slice(0, 12).join(', ');
        if (preview) {
          const suffix = facilities.length > 12 ? `, ... and ${facilities.length - 12} more` : '';
          emitLine(`  ${preview}${suffix}`);
        }
      }

      emitStationRepairs(r.repairs, { skipWrecked: base.wrecked === true });
      emitStationConstruction(r.construction);
      emitSovereignMint(r.sovereign_mint);
      emitPirateRecovery(r.pirate_recovery);

      if (base.description) emitLine(`\n${base.description}`);
      return true;
    },
    { commands: ['get_base'], shapeFallback: true },
  ),

  namedFormatter('station_config', ['base_id', 'contraband_mode'], (r) => emitStationConfig(r), {
    commands: ['station_info', 'facility_set_rent'],
    shapeFallback: false,
  }),

  namedFormatter(
    'found_gate_site',
    ['base_id', 'fee_paid', 'public_access'],
    (r, command) => {
      if (!commandNameEquals(command, 'found_gate_site')) return false;
      return emitFoundGateSite(r);
    },
    {
      commands: ['found_gate_site'],
    },
  ),

  formatter(
    (r) => {
      if (r.action !== 'refuel' && r.fuel_now === undefined && r.target_fuel_now === undefined) return false;

      emitLine(`\n${c.bright}=== Refuel Complete ===${c.reset}`);
      if (r.source !== undefined) emitLine(`Source: ${r.source}`);

      const fuelDelta = formatFuelDelta(r.fuel);
      if (r.fuel_now !== undefined || r.fuel_max !== undefined || fuelDelta !== undefined) {
        const delta = fuelDelta === undefined ? '' : ` (${fuelDelta})`;
        emitLine(`Ship fuel: ${r.fuel_now ?? '?'}/${r.fuel_max ?? '?'}${delta}`);
      }

      const targetName = r.target_player_name ?? r.target_name;
      const targetId = r.target_player_id ?? r.target_id;
      if (targetName !== undefined || targetId !== undefined) {
        const idText = targetName !== undefined && targetId !== undefined ? ` (${targetId})` : '';
        emitLine(`Target: ${targetName ?? targetId}${idText}`);
      }
      if (r.target_fuel_now !== undefined || r.target_fuel_max !== undefined) {
        emitLine(`Target fuel: ${r.target_fuel_now ?? '?'}/${r.target_fuel_max ?? '?'}`);
      }

      const totalCost = optionalNumber(r.cost);
      const marketCost = optionalNumber(r.market_cost);
      const fuelTax = optionalNumber(r.tax_amount);
      const fuelAmount = optionalNumber(r.fuel);
      const isStationRefuel = r.source === 'station';
      const perFuelText = (amount: number) =>
        fuelAmount !== undefined && fuelAmount > 0 ? ` (${formatPerFuel(amount / fuelAmount)} cr/fuel)` : '';
      const costText = typeof r.cost === 'bigint' ? formatCredits(r.cost) : undefined;
      const marketCostText = typeof r.market_cost === 'bigint' ? formatCredits(r.market_cost) : undefined;
      const fuelTaxText = typeof r.tax_amount === 'bigint' ? formatCredits(r.tax_amount) : undefined;
      if (isStationRefuel && fuelAmount !== undefined && fuelAmount > 0)
        emitLine(`Fuel added: ${fuelAmount.toLocaleString()}`);
      if (isStationRefuel) emitStationRefuelSources(r);
      if (isStationRefuel) {
        if (marketCostText !== undefined) {
          emitLine(`Market cost: ${marketCostText}`);
        } else if (marketCost !== undefined) {
          emitLine(`Market cost: ${formatCredits(marketCost)}${perFuelText(marketCost)}`);
        } else if (fuelTax === undefined && fuelTaxText === undefined) {
          if (costText !== undefined) emitLine(`Market cost: ${costText}`);
          else if (totalCost !== undefined) {
            emitLine(`Market cost: ${formatCredits(totalCost)}${perFuelText(totalCost)}`);
          }
        }
      } else if (costText !== undefined) {
        emitLine(`Fuel cost: ${costText}`);
      } else if (totalCost !== undefined) {
        emitLine(`Fuel cost: ${formatCredits(totalCost)}${perFuelText(totalCost)}`);
      }
      if (fuelTaxText !== undefined) emitLine(`Fuel tax: ${fuelTaxText}`);
      else if (fuelTax !== undefined) emitLine(`Fuel tax: ${formatCredits(fuelTax)}${perFuelText(fuelTax)}`);
      const rawCreditIsBigint = costText !== undefined || marketCostText !== undefined || fuelTaxText !== undefined;
      let totalSpent = totalCost;
      if (totalSpent === undefined && !rawCreditIsBigint && (marketCost !== undefined || fuelTax !== undefined)) {
        totalSpent = (marketCost ?? 0) + (fuelTax ?? 0);
      }
      if (costText !== undefined) {
        emitLine(`Total spent: ${costText}`);
      } else if (totalSpent !== undefined) {
        const unitText =
          fuelAmount !== undefined && fuelAmount > 0 ? ` (${formatPerFuel(totalSpent / fuelAmount)} cr/fuel)` : '';
        emitLine(`Total spent: ${formatCredits(totalSpent)}${unitText}`);
      }
      if (isStationRefuel) emitReserveSubsidy(r.reserve_subsidy);

      emitPilotingXp(r.piloting_xp);
      if (r.message) emitLine(`${c.dim}${r.message}${c.reset}`);
      return true;
    },
    { commands: ['refuel'] },
  ),

  formatter(
    (r, command) => {
      // RepairResponse requires action; command+source covers receipts that omit it.
      const source = nonEmptyString(r.source);
      if (r.action !== 'repair' && !(command === 'repair' && source !== undefined)) return false;

      emitLine(`\n${c.bright}=== Repair Complete ===${c.reset}`);
      if (source) emitLine(`Source: ${source}`);
      if (typeof r.has_arm === 'boolean') emitLine(`Has arm: ${r.has_arm === true ? 'yes' : 'no'}`);

      const members = Array.isArray(r.members) ? r.members.filter(isRecord) : undefined;
      if (members !== undefined) {
        emitPilotingXp(r.piloting_xp);
        if (r.message) emitLine(`${c.dim}${r.message}${c.reset}`);
        if (members.length) {
          const rows = members.map(projectFleetHullRow);
          printCompactTable('Fleet Hull', rows, fleetHullColumns(rows));
        }
        return true;
      }

      const repaired = optionalNumber(r.repaired);
      if (repaired !== undefined) emitLine(`Hull restored: ${repaired}`);

      const hull = formatCurrentMax(r.hull, r.max_hull);
      if (hull !== undefined) emitLine(`Hull: ${hull}`);

      const targetName = nonEmptyString(r.target_player_name);
      const targetId = nonEmptyString(r.target_player_id);
      if (targetName || targetId) {
        emitLine(`Target: ${targetName && targetId ? `${targetName} (${targetId})` : (targetName ?? targetId)}`);
      }

      const targetHull = formatCurrentMax(r.target_hull_now, r.target_hull_max);
      if (targetHull !== undefined) emitLine(`Target hull: ${targetHull}`);

      const kitsUsed = optionalNumber(r.kits_used);
      if (kitsUsed !== undefined) emitLine(`Kits used: ${kitsUsed}`);

      const itemName = nonEmptyString(r.item_name);
      const itemId = nonEmptyString(r.item_id);
      if (itemName || itemId) {
        emitLine(`Item: ${itemName && itemId ? `${itemName} (${itemId})` : (itemName ?? itemId)}`);
      }

      const cost = formatOptionalCredits(r.cost);
      if (cost !== undefined) emitLine(`Cost: ${cost}`);

      emitPilotingXp(r.piloting_xp);
      if (r.message) emitLine(`${c.dim}${r.message}${c.reset}`);
      return true;
    },
    { commands: ['repair'] },
  ),

  formatter(
    (r) => {
      if (isBulkReloadDetails(r)) {
        renderBulkReload(r);
        return true;
      }
      if (r.action !== 'reload' && r.weapon_id === undefined && r.current_ammo === undefined) return false;
      emitLine(`\n${c.bright}=== Reloaded ===${c.reset}`);
      if (r.weapon_name || r.weapon_id)
        emitLine(`Weapon: ${r.weapon_name ?? r.weapon_id}${r.weapon_id && r.weapon_name ? ` (${r.weapon_id})` : ''}`);
      if (r.ammo_name || r.ammo_id)
        emitLine(`Ammo: ${r.ammo_name ?? r.ammo_id}${r.ammo_id && r.ammo_name ? ` (${r.ammo_id})` : ''}`);
      if (r.previous_ammo !== undefined) emitLine(`Previous ammo: ${r.previous_ammo}`);
      if (r.current_ammo !== undefined) emitLine(`Current ammo: ${r.current_ammo}`);
      if (r.magazine_size !== undefined) emitLine(`Magazine size: ${r.magazine_size}`);
      if (r.rounds_discarded !== undefined) emitLine(`Rounds discarded: ${r.rounds_discarded}`);
      return true;
    },
    { commands: ['reload'] },
  ),

  formatter(
    (r) => {
      const lines: string[] = [];
      if (typeof r.target === 'string' && r.target.trim()) lines.push(`Target: ${r.target.trim()}`);
      if (typeof r.source === 'string' && r.source.trim()) lines.push(`Source: ${r.source.trim()}`);
      const crewTreated = formatExactGroupedInteger(r.crew_treated);
      if (crewTreated !== undefined) lines.push(`Crew treated: ${crewTreated}`);
      const marinesTreated = formatExactGroupedInteger(r.marines_treated);
      if (marinesTreated !== undefined) lines.push(`Marines treated: ${marinesTreated}`);
      const crewRate = formatCreditRate(r.crew_treatment_price, 'crew');
      if (crewRate !== undefined) lines.push(`Crew rate: ${crewRate}`);
      const marineRate = formatCreditRate(r.marine_treatment_price, 'marine');
      if (marineRate !== undefined) lines.push(`Marine rate: ${marineRate}`);
      const cost = formatExactGroupedInteger(r.cost);
      if (cost !== undefined) lines.push(`Cost: ${cost} cr`);
      const poolRemaining = formatExactGroupedInteger(r.medical_pool_remaining);
      if (poolRemaining !== undefined) lines.push(`Medical pool remaining: ${poolRemaining}`);
      const suppliesUsed = formatExactGroupedInteger(r.supplies_used);
      if (suppliesUsed !== undefined) lines.push(`Supplies used: ${suppliesUsed}`);
      if (!lines.length) return false;

      emitLine(`\n${c.bright}=== Treatment Complete ===${c.reset}`);
      for (const line of lines) emitLine(line);
      return true;
    },
    { commands: ['treat_personnel'] },
  ),

  formatter(
    (r) => {
      if (!Array.isArray(r.wrecks)) return false;
      const wrecks = r.wrecks as Array<Record<string, unknown>>;
      emitLine(`\n${c.bright}=== Wrecks at POI ===${c.reset}`);
      if (!wrecks.length) {
        emitLine(`(No wrecks at this location)`);
      } else {
        for (const w of wrecks) {
          const wreckId = w.id || w.wreck_id || 'unknown';
          const ship = [w.ship_name, w.ship_class].filter(Boolean).join(' / ') || 'unknown';
          const victim = w.victim_name ? ` (${w.victim_name})` : '';
          const cargo = Array.isArray(w.cargo)
            ? (w.cargo as Array<Record<string, unknown>>)
            : (w.items as Array<Record<string, unknown>>) || [];
          const modules = Array.isArray(w.modules) ? (w.modules as Array<Record<string, unknown>>) : [];

          emitLine(`\n${c.yellow}Wreck: ${wreckId}${c.reset}`);
          emitLine(`  Ship: ${ship}${victim}`);
          if (w.salvage_value !== undefined) emitLine(`  Salvage value: ${w.salvage_value}`);
          const carrion =
            typeof w.carrion === 'bigint'
              ? w.carrion.toString()
              : isStrictFiniteNumber(w.carrion)
                ? String(w.carrion)
                : undefined;
          if (carrion !== undefined) emitLine(`  Carrion: ${carrion}`);
          if (w.expire_tick !== undefined) {
            emitLine(`  Expires tick: ${w.expire_tick}`);
          } else if (w.ticks_remaining !== undefined) {
            emitLine(`  Expires in: ${w.ticks_remaining} ticks`);
          }
          if (w.expires_at !== undefined) emitLine(`  Expires at: ${w.expires_at}`);
          if (cargo.length) {
            emitLine(`  Cargo:`);
            for (const item of cargo) {
              const itemName = item.name || item.item_id || '?';
              emitLine(`    - ${item.quantity ?? '?'}x ${itemName}`);
            }
          }
          if (modules.length) {
            emitLine(`  Modules:`);
            for (const module of modules) {
              const moduleName = module.name || module.type_id || module.id || '?';
              emitLine(`    - ${moduleName}`);
            }
          }
        }
      }
      return true;
    },
    { commands: ['wreck_list'], shapeFallback: true },
  ),

  formatter(
    (r) => {
      const receipt = readSellWreckReceipt(r);
      if (!receipt) return false;
      emitLine(`\n${c.bright}=== Wreck Sold ===${c.reset}`);
      emitLine(`Wreck: ${receipt.wreckId}${receipt.shipClass ? ` (${receipt.shipClass})` : ''}`);
      emitLine(`Offer: ${formatCredits(receipt.offer)}`);
      emitLine(formatPaidVersusOffer(receipt.offer, receipt.paid));
      if (receipt.salvageValue !== undefined) emitLine(`Salvage value: ${formatCredits(receipt.salvageValue)}`);
      emitLine(`New balance: ${formatCredits(receipt.newBalance)}`);
      if (receipt.modulesStored.length > 0) {
        printCompactTable('Modules Stored', receipt.modulesStored, [
          ['Name', ['name']],
          ['Type', ['module_type']],
        ]);
      }
      if (receipt.message) emitLine(`${c.dim}${receipt.message}${c.reset}`);
      return true;
    },
    { commands: ['wreck_sell'], shapeFallback: true },
  ),

  formatter(
    (r) => {
      if (r.action !== 'scrap_wreck') return false;
      if (!nonEmptyString(r.wreck_id)) return false;
      if (!Array.isArray(r.materials)) return false;

      const shipClass = nonEmptyString(r.ship_class);
      const storedAt = nonEmptyString(r.stored_at);
      const totalValue = formatOptionalCredits(r.total_value);
      const message = nonEmptyString(r.message);

      emitLine(`\n${c.bright}=== Wreck Scrapped ===${c.reset}`);
      emitLine(`Wreck: ${r.wreck_id}${shipClass ? ` (${shipClass})` : ''}`);
      if (storedAt) emitLine(`Stored at: ${storedAt}`);
      if (totalValue !== undefined) emitLine(`Total value: ${totalValue}`);
      printSalvageMaterials(r.materials);
      printSalvageMaterials(r.lost, 'Lost');
      if (message) emitLine(`${c.dim}${message}${c.reset}`);
      return true;
    },
    { commands: ['wreck_scrap'], shapeFallback: true },
  ),

  namedFormatter(
    'drones',
    ['drones'],
    (r) => {
      const drones = firstArray(r, ['drones']);
      if (!drones) return false;
      printCompactTable('Drones', drones, droneTableColumns(drones, { includeCargo: true }));
      return true;
    },
    { commands: ['drone_list'], shapeFallback: true },
  ),

  namedFormatter(
    'drone',
    ['drone'],
    (r, command) => {
      const drone = isRecord(r.drone) ? r.drone : commandNameEquals(command, 'drone_get') ? r : undefined;
      if (!drone || (drone.drone_id === undefined && drone.id === undefined && drone.item_id === undefined)) {
        return false;
      }
      printCompactTable('Drone', [drone], droneTableColumns([drone]));
      const lastResult = nonBlankSent(drone.last_result);
      if (lastResult !== undefined) emitLine(`\n${c.bright}Last result:${c.reset} ${lastResult}`);
      if (drone.script || r.script) emitLine(`\n${c.bright}Script:${c.reset}\n${drone.script || r.script}`);
      return true;
    },
    { commands: ['drone_get'], shapeFallback: true },
  ),
];
