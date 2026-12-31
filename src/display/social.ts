import { battleLabels, battleRulesetFromCategory, battleRulesetFromLogEntries } from './arena.ts';
import {
  battleLogAttackRows,
  battleLogCombatantRows,
  formatFiniteAsSent,
  resolveCombatantLabel,
} from './battle-log.ts';
import { formatBoardingEvent, formatBoardingReason } from './boarding-event.ts';
import { normalizeCaptorKind } from './captor-kind.ts';
import { summarizeBuildMaterials } from './catalog-detail.ts';
import { isAliasCopiedDumpKey } from './dock-state.ts';
import {
  c,
  commandNameEquals,
  emitLine,
  emitStationConstruction,
  emitStationLifeSupport,
  emitStationPower,
  emitStationServicePools,
  finiteNumber,
  firstArray,
  formatExactGroupedInteger,
  formatFacilityMaintenanceUpkeep,
  formatFiniteNumberAsSent,
  formatIntegerText,
  formatMaintenanceAverageBurn,
  formatter,
  isRecord,
  maintenanceAverageBurnRows,
  namedFormatter,
  printCompactTable,
  sumNumericField,
  withPausedRentSuffix,
} from './helpers.ts';
import { formatPrizeCaptureLocation, prizeFieldText } from './prize-location.ts';
import { emitFactionScanPoi, nativeScanField } from './scan-contacts.ts';
import { formatZoneMoveReason } from './zone-move-reason.ts';

function formatTimestampPreview(value: unknown): string {
  if (!hasAnyField([{ value }], ['value'])) return '';
  const text = String(value);
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2})?)/.exec(text);
  return match ? `${match[1]} ${match[2]}` : text;
}

/** Stable chat time for table/golden output (avoids locale-dependent toLocaleTimeString). */
function formatChatSentAt(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  // ChatResponse.sent_at is integer unix seconds (treat large values as ms).
  const ms = value > 1e12 ? value : value * 1000;
  const date = new Date(ms);
  if (!Number.isFinite(date.getTime())) return '';
  return `${date.toISOString().slice(11, 19)}Z`;
}

function firstLinePreview(value: unknown): string {
  if (value === undefined || value === null) return '';
  return String(value).split(/\r?\n/, 1)[0]?.trim() ?? '';
}

function emitOptionalLine(label: string, value: unknown): void {
  if (!hasAnyField([{ value }], ['value'])) return;
  emitLine(`${label}: ${value}`);
}

function emitNonBlankSentLine(label: string, value: unknown): void {
  const text = nonBlankSent(value);
  if (text === undefined) return;
  emitLine(`${label}: ${text}`);
}

function emitBody(title: string, value: unknown): boolean {
  if (typeof value !== 'string' || nonBlankSent(value) === undefined) return false;
  emitLine(`\n${c.bright}${title}:${c.reset}`);
  for (const line of value.split(/\r?\n/)) emitLine(line);
  return true;
}

function hasAnyField(rows: Array<Record<string, unknown>>, fields: string[]): boolean {
  return rows.some((row) =>
    fields.some((field) => row[field] !== undefined && row[field] !== null && row[field] !== ''),
  );
}

function emitFactionFuelBunkers(value: unknown): void {
  if (!Array.isArray(value)) return;
  const rows = value.filter(isRecord);
  const columns: Array<[string, string[]]> = [['Base ID', ['base_id']]];
  if (hasAnyField(rows, ['base_name'])) columns.push(['Base', ['base_name']]);
  columns.push(['Reserve', ['fuel_reserve']], ['Capacity', ['fuel_capacity']]);
  printCompactTable('Fuel bunkers', rows, columns);
}

// Array order. Acquired time stays the sent string. No royalty column.
function emitFactionShipLicenses(value: unknown): void {
  if (!Array.isArray(value) || value.length === 0) return;
  const rows = value.filter(isRecord);
  if (rows.length === 0) return;
  printCompactTable(
    'Ship licenses',
    rows,
    [
      ['Ship', ['ship_name']],
      ['Class ID', ['ship_class']],
      ['Empire', ['empire']],
      ['Acquired', ['acquired_at']],
    ],
    { maxCellWidth: 64 },
  );
}

// Array order. Kills are a finite number or bigint, including 0. URL is the sent war_url.
// Name and Counter name are the sent strings. A blank or omitted key stays blank and does not open that column. No credits column.
function emitFactionWars(value: unknown): void {
  if (!Array.isArray(value) || value.length === 0) return;
  const rows: Array<Record<string, unknown>> = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const row: Record<string, unknown> = {};
    if (typeof entry.target_faction_name === 'string') row.faction = entry.target_faction_name;
    if (typeof entry.target_faction_tag === 'string') row.tag = entry.target_faction_tag;
    const name = nonBlankSent(entry.name);
    if (name !== undefined) row.name = name;
    const counterName = nonBlankSent(entry.counter_name);
    if (counterName !== undefined) row.counter_name = counterName;
    const ourKills = noteIntegerText(entry.our_kills);
    if (ourKills !== undefined) row.our_kills = ourKills;
    const theirKills = noteIntegerText(entry.their_kills);
    if (theirKills !== undefined) row.their_kills = theirKills;
    const url = nonBlankSent(entry.war_url);
    if (url !== undefined) row.url = url;
    rows.push(row);
  }
  if (rows.length === 0) return;
  const columns: Array<[string, string[]]> = [
    ['Faction', ['faction']],
    ['Tag', ['tag']],
  ];
  if (hasAnyField(rows, ['name'])) columns.push(['Name', ['name']]);
  if (hasAnyField(rows, ['counter_name'])) columns.push(['Counter name', ['counter_name']]);
  columns.push(['Our kills', ['our_kills']], ['Their kills', ['their_kills']], ['URL', ['url']]);
  printCompactTable('Wars', rows, columns, { maxCellWidth: Number.POSITIVE_INFINITY });
}

const FACTION_RELATION_TEXT = ['name', 'tag', 'id', 'leader_username'] as const;
const FACTION_RELATION_COUNTS = ['member_count', 'owned_bases'] as const;

function emitFactionRelationFlags(result: Record<string, unknown>): void {
  for (const key of ['is_ally', 'is_enemy', 'at_war'] as const) {
    const value = result[key];
    if (typeof value !== 'boolean') continue;
    emitLine(`${key}: ${value ? 'yes' : 'no'}`);
  }
}

// Columns that no row can print are omitted. An absent or empty array prints nothing.
function emitFactionRelationTable(title: string, value: unknown): void {
  if (!Array.isArray(value) || value.length === 0) return;
  const rows: Array<Record<string, unknown>> = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const row: Record<string, unknown> = {};
    for (const key of FACTION_RELATION_TEXT) {
      const text = entry[key];
      if (typeof text === 'string' && text.trim() !== '') row[key] = text;
    }
    for (const key of FACTION_RELATION_COUNTS) {
      const text = noteIntegerText(entry[key]);
      if (text !== undefined) row[key] = text;
    }
    rows.push(row);
  }
  if (rows.length === 0) return;
  const columns: Array<[string, string[]]> = [];
  if (hasAnyField(rows, ['name'])) columns.push(['Name', ['name']]);
  if (hasAnyField(rows, ['tag'])) columns.push(['Tag', ['tag']]);
  if (hasAnyField(rows, ['id'])) columns.push(['ID', ['id']]);
  if (hasAnyField(rows, ['leader_username'])) columns.push(['Leader', ['leader_username']]);
  if (hasAnyField(rows, ['member_count'])) columns.push(['Members', ['member_count']]);
  if (hasAnyField(rows, ['owned_bases'])) columns.push(['Owned bases', ['owned_bases']]);
  if (columns.length === 0) return;
  printCompactTable(title, rows, columns, { maxCellWidth: Number.POSITIVE_INFINITY });
}

function finiteIntegerAsSent(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined;
  return Object.is(value, -0) ? '0' : String(value);
}

function emitRecruitmentUpkeep(value: unknown): void {
  if (!isRecord(value)) return;
  emitLine(`${c.bright}Recruitment upkeep:${c.reset}`);
  const activeAgents = finiteIntegerAsSent(value.active_agents);
  if (activeAgents !== undefined) emitLine(`Active agents: ${activeAgents}`);
  const boardsPerDay = formatFiniteNumberAsSent(value.boards_per_day);
  if (boardsPerDay !== undefined) emitLine(`Boards per day: ${boardsPerDay}`);
  const boardsAvailable = finiteIntegerAsSent(value.boards_available);
  if (boardsAvailable !== undefined) emitLine(`Boards available: ${boardsAvailable}`);
  const graceSeconds = finiteIntegerAsSent(value.grace_seconds);
  if (graceSeconds !== undefined) emitLine(`Grace seconds: ${graceSeconds}`);
  if (typeof value.recruitment_blocked === 'boolean') {
    emitLine(`Recruitment blocked: ${value.recruitment_blocked ? 'yes' : 'no'}`);
  }
  const penaltyPercent = formatFiniteNumberAsSent(value.penalty_percent);
  if (penaltyPercent !== undefined) emitLine(`Penalty percent: ${penaltyPercent}`);
}

// Server totals. Do not sum fuel_bunkers, and do not treat a missing side as 0.
function emitFactionFuelTotals(result: Record<string, unknown>): void {
  const reserve = formatExactGroupedInteger(result.total_fuel_reserve);
  const capacity = formatExactGroupedInteger(result.total_fuel_capacity);
  if (reserve === undefined && capacity === undefined) return;
  emitLine(`Total fuel reserve: ${reserve ?? ''}`.trimEnd());
  emitLine(`Total fuel capacity: ${capacity ?? ''}`.trimEnd());
}

function identifierText(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

function formatNumber(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value.toLocaleString();
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value).toLocaleString();
  }
  return undefined;
}

function formatCredits(value: unknown): string | undefined {
  const text = formatIntegerText(value);
  if (text !== undefined) return `${text}cr`;
  const number = formatNumber(value);
  return number === undefined ? undefined : `${number}cr`;
}

const ACTION_LOG_CREDIT_DIGITS = /^[+-]?\d+$/;

function formatActionLogGroupedInteger(value: unknown): string | undefined {
  if (typeof value === 'bigint' || (typeof value === 'number' && Number.isSafeInteger(value))) {
    return formatIntegerText(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!ACTION_LOG_CREDIT_DIGITS.test(trimmed)) return undefined;
    return BigInt(trimmed).toLocaleString();
  }
  return undefined;
}

function formatActionLogCredits(value: unknown): string | undefined {
  const text = formatActionLogGroupedInteger(value);
  return text === undefined ? undefined : `${text}cr`;
}

const ACTION_LOG_INTEGER_DIGITS = /^[+-]?\d+$/;

/** Canonical decimal digits for an action-log id. No grouping, no cr suffix. */
function formatActionLogIntegerDigits(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) return undefined;
    return String(value); // -0 becomes "0"
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!ACTION_LOG_INTEGER_DIGITS.test(trimmed)) return undefined;
    return BigInt(trimmed).toString(); // "007" -> "7", "+1500" -> "1500", "-0" -> "0"
  }
  return undefined;
}

function formatCycles(value: unknown): string | undefined {
  if (typeof value === 'bigint') {
    return `${value.toLocaleString()} ${value === 1n ? 'cycle' : 'cycles'}`;
  }
  const number = formatNumber(value);
  if (number === undefined) return undefined;
  return `${number} ${Number(value) === 1 ? 'cycle' : 'cycles'}`;
}

function formatYesNo(value: unknown): string | undefined {
  if (typeof value !== 'boolean') return undefined;
  return value ? 'yes' : 'no';
}

/** Finite numbers and bigints, including 0. Strings are not coerced. */
function noteIntegerText(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

const NOTE_PAGE_KEYS = ['page', 'page_size', 'total_count', 'has_more'] as const;

function notePageKeyPresent(result: Record<string, unknown>, key: (typeof NOTE_PAGE_KEYS)[number]): boolean {
  if (!Object.hasOwn(result, key)) return false;
  if (key === 'has_more') return typeof result.has_more === 'boolean';
  return noteIntegerText(result[key]) !== undefined;
}

function emitNotePageLines(result: Record<string, unknown>): void {
  const labels: Record<(typeof NOTE_PAGE_KEYS)[number], string> = {
    page: 'Page',
    page_size: 'Page size',
    total_count: 'Total count',
    has_more: 'Has more',
  };
  for (const key of NOTE_PAGE_KEYS) {
    if (!notePageKeyPresent(result, key)) continue;
    if (key === 'has_more') {
      emitLine(`Has more: ${result.has_more ? 'yes' : 'no'}`);
      continue;
    }
    emitLine(`${labels[key]}: ${noteIntegerText(result[key])}`);
  }
}

function pageNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return value;
}

function formatPageNumber(value: number): string {
  return Object.is(value, -0) ? '0' : String(value);
}

function memberTime(value: unknown): string | undefined {
  if (nonBlankSent(value) === undefined) return undefined;
  const preview = formatTimestampPreview(value);
  return preview || undefined;
}

// members_limit is the page size. An omitted members_offset counts as 0 only in the next-page sum.
function emitFactionMemberPage(result: Record<string, unknown>): void {
  if (Array.isArray(result.members)) {
    const rows = result.members.filter(isRecord).map((member) => ({
      username: member.username,
      role: member.role,
      online: formatYesNo(member.is_online),
      joined: memberTime(member.joined_at),
      last_seen: memberTime(member.last_seen),
      player_id: member.player_id,
    }));
    printCompactTable(
      'Members',
      rows,
      [
        ['Username', ['username']],
        ['Role', ['role']],
        ['Online', ['online']],
        ['Joined', ['joined']],
        ['Last seen', ['last_seen']],
        ['Player ID', ['player_id']],
      ],
      { maxCellWidth: 80 },
    );
  }

  const limit = pageNumber(result.members_limit);
  if (limit !== undefined) emitLine(`Page size: ${formatPageNumber(limit)}`);
  if (result.members_truncated !== true || limit === undefined) return;
  const rawOffset = result.members_offset;
  const offset = rawOffset === undefined || rawOffset === null ? 0 : pageNumber(rawOffset);
  if (offset === undefined) return;
  const next = offset + limit;
  if (!Number.isFinite(next)) return;
  emitLine(`Next page: offset=${formatPageNumber(next)}`);
}

function formatArenaOnlyFleetLine(arenaOnly: unknown): string | undefined {
  if (arenaOnly !== true) return undefined;
  return 'Arena-only: yes (unlimited at this arena; disbands if the leader leaves the arena)';
}

function isDefinedLineValue(value: unknown): boolean {
  if (!hasAnyField([{ value }], ['value'])) return false;
  if (isRecord(value) || Array.isArray(value)) return false;
  return true;
}

function emitDefinedLine(label: string, value: unknown): void {
  if (!isDefinedLineValue(value)) return;
  emitLine(`${label}: ${value}`);
}

function formatFacilityTypeServicePool(r: Record<string, unknown>): string | undefined {
  const parts: string[] = [];
  const capacity = finiteNumber(r.service_pool_capacity);
  if (capacity !== undefined) parts.push(`${capacity} cap`);
  const refill = finiteNumber(r.service_pool_refill_per_cycle);
  if (refill !== undefined) parts.push(`+${refill}/cycle`);
  const item =
    typeof r.service_pool_supply_item === 'string' && r.service_pool_supply_item
      ? r.service_pool_supply_item
      : undefined;
  const units = finiteNumber(r.service_pool_units_per_item);
  if (item && units !== undefined) parts.push(`${units}x ${item}`);
  else if (item) parts.push(item);
  else if (units !== undefined) parts.push(`${units}x`);
  return parts.length ? parts.join(', ') : undefined;
}

// FacilityTypeDetailResponse.maintenance_per_cycle only. A fuel line is an item row.
// Do not read maintenance_fuel, and do not split a trade_authenticator quantity.
function emitFacilityTypeMaintenance(value: unknown): void {
  if (!Array.isArray(value)) return;
  printCompactTable('Req. stock', value.filter(isRecord), [
    ['Name', ['name']],
    ['Item ID', ['item_id']],
    ['Qty', ['quantity']],
  ]);
}

// Item id and number as sent. Not a catalog name. Empty or non-object prints nothing.
function emitMaintenanceAverageBurn(value: unknown): void {
  const rows = maintenanceAverageBurnRows(value);
  if (!rows) return;
  printCompactTable('Avg burn', rows, [
    ['Item ID', ['item_id']],
    ['Avg', ['average']],
  ]);
}

// Cadence is the sent category string only. Do not look up type_id.
function facilityTypeLaborCadence(category: unknown): string {
  if (category === 'production') return ' per run';
  if (category === 'infrastructure' || category === 'service' || category === 'defense' || category === 'ranch') {
    return ' per cycle (100 ticks)';
  }
  return '';
}

function emitFacilityTypeLabor(r: Record<string, unknown>): void {
  if (!isDefinedLineValue(r.labor_cost)) return;
  emitLine(`Labor: ${r.labor_cost}${facilityTypeLaborCadence(r.category)}`);
}

function emitFacilityTypeDetail(r: Record<string, unknown>): boolean {
  const typeId = typeof r.type_id === 'string' ? r.type_id.trim() : '';
  if (!typeId) return false;
  const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim() : typeId;
  emitLine(`\n${c.bright}=== Facility type: ${name} ===${c.reset}`);
  emitLine(`ID: ${typeId}`);
  emitDefinedLine('Category', r.category);
  emitDefinedLine('Level', r.level);
  // Sent station requirement. Do not copy level into the tier. Omitted role or tier prints nothing.
  emitNonBlankSentLine('Station role', r.required_station_role);
  const stationTier = formatFiniteNumberAsSent(r.required_station_tier);
  if (stationTier !== undefined) emitLine(`Station tier: ${stationTier}`);
  const buildable = formatYesNo(r.buildable);
  if (buildable) emitLine(`Buildable: ${buildable}`);
  emitDefinedLine('Build cost', r.build_cost);
  emitDefinedLine('Build time', r.build_time);
  // Same quantity and name summary as a catalog facility. Empty and non-arrays print nothing.
  const buildMaterials = summarizeBuildMaterials(r.build_materials);
  if (buildMaterials) emitLine(`Build materials: ${buildMaterials}`);
  emitFacilityTypeLabor(r);
  if (isDefinedLineValue(r.rent_per_cycle)) {
    emitLine(`Rent/cycle: ${r.rent_per_cycle}`);
    emitLine(
      'Your quote at the docked station, per cycle (100 ticks). ' +
        "0 at your own faction's player station or outpost, where members pay no rent. " +
        'An outsider there is quoted the tenant rent paid to the owning faction.',
    );
  }
  emitDefinedLine('Description', r.description);
  const bonusType = nonBlankSent(r.bonus_type);
  if (bonusType !== undefined) emitLine(`Bonus: ${bonusType}`);
  const bonusValue = formatFiniteNumberAsSent(r.bonus_value);
  if (bonusValue !== undefined) emitLine(`Value: ${bonusValue}`);
  emitFacilityTypeMaintenance(r.maintenance_per_cycle);
  emitMaintenanceAverageBurn(r.maintenance_average_burn_per_cycle);
  const pool = formatFacilityTypeServicePool(r);
  if (pool) {
    emitLine('');
    emitLine(`Service pool: ${pool}`);
  }
  return true;
}

function emitFacilityTypeList(r: Record<string, unknown>): boolean {
  const action = r.action;
  if (typeof action === 'string' && action && action !== 'types') return false;
  if (!Array.isArray(r.types) || !r.types.every(isRecord)) return false;
  const rows = r.types.map((row) => ({
    ...row,
    buildable_display: formatYesNo(row.buildable),
    bonus_type_display: nonBlankSent(row.bonus_type),
    bonus_value_display: formatFiniteNumberAsSent(row.bonus_value),
    // Non-blank string as sent. A finite tier includes 0. Do not copy level.
    station_role_display: nonBlankSent(row.required_station_role),
    station_tier_display: formatFiniteNumberAsSent(row.required_station_tier),
  }));
  const columns: Array<[string, string[]]> = [
    ['Name', ['name']],
    ['ID', ['id']],
    ['Category', ['category']],
    ['Level', ['level']],
  ];
  if (hasAnyField(rows, ['station_role_display'])) columns.push(['Station role', ['station_role_display']]);
  if (hasAnyField(rows, ['station_tier_display'])) columns.push(['Station tier', ['station_tier_display']]);
  columns.push(['Build cost', ['build_cost']]);
  if (hasAnyField(rows, ['buildable_display'])) columns.push(['Buildable', ['buildable_display']]);
  if (hasAnyField(rows, ['bonus_type_display'])) columns.push(['Bonus', ['bonus_type_display']]);
  if (hasAnyField(rows, ['bonus_value_display'])) columns.push(['Value', ['bonus_value_display']]);
  printCompactTable('Facility types', rows, columns);
  const parts: string[] = [];
  if (r.page !== undefined && r.total_pages !== undefined) parts.push(`page ${r.page}/${r.total_pages}`);
  const total = r.total ?? r.total_count;
  if (total !== undefined) parts.push(`total ${total}`);
  if (parts.length) emitLine(`${c.dim}${parts.join(' | ')}${c.reset}`);
  if (typeof r.hint === 'string' && r.hint) emitLine(`\n${r.hint}`);
  return true;
}

/** Omit the no-winner sentinel so this side-id label is not printed as -1. */
function formatWinningSide(value: unknown): unknown {
  if (value === -1n) return undefined;
  if (typeof value === 'bigint') return value;
  const n = Number(value);
  if (Number.isFinite(n) && n === -1) return undefined;
  return value;
}

function formatBattleEndedCell(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  if (typeof value.outcome === 'string') {
    const token = value.outcome.trim();
    if (token) return token;
  }
  return 'yes';
}

function formatActorIdentity(username: unknown, id: unknown): string | undefined {
  const name = identifierText(username);
  const ident = identifierText(id);
  if (name && ident) return `${name} (${ident})`;
  return name ?? ident;
}

function formatYesBlank(value: unknown): string | undefined {
  return value === true ? 'yes' : undefined;
}

function formatActionLogOrderId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const first = value.split(/\r?\n/, 1)[0] ?? '';
  const trimmed = first.trim();
  return trimmed === '' ? undefined : trimmed;
}

function formatActionLogQuantity(value: unknown): string | undefined {
  const grouped = formatActionLogGroupedInteger(value);
  if (grouped !== undefined) return grouped;
  // Unsafe integers are omitted; toLocaleString would round them.
  if (typeof value === 'number' && Number.isFinite(value) && !Number.isInteger(value)) {
    return value.toLocaleString();
  }
  return undefined;
}

/** Scalar as sent. An empty string is omitted. Do not map a token to a sentence. */
function formatActionLogSentScalar(value: unknown): string | undefined {
  if (typeof value === 'string') return value === '' ? undefined : value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return undefined;
}

/** Finite integer or bigint, including 0. Digit strings are not coerced. -0 prints 0. */
function formatActionLogFiniteInteger(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isInteger(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

function formatYesFlags(flags: Array<[string, unknown]>): string | undefined {
  const parts = flags.filter(([, value]) => value === true).map(([label]) => label);
  return parts.length ? parts.join(' ') : undefined;
}

function formatJoinedIds(...values: unknown[]): string | undefined {
  const parts = values.map(identifierText).filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(' / ') : undefined;
}

function eventCount(value: unknown): number | undefined {
  return Array.isArray(value) && value.length ? value.length : undefined;
}

// Object entries only. Omitted, empty, and non-object arrays add no count.
function mineObjectCount(value: unknown): number | undefined {
  if (!Array.isArray(value)) return undefined;
  let count = 0;
  for (const entry of value) {
    if (isRecord(entry)) count += 1;
  }
  return count > 0 ? count : undefined;
}

function finiteIntegerOrBigint(value: unknown): number | bigint | undefined {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  return undefined;
}

function finiteNumberOrBigint(value: unknown): number | bigint | undefined {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? 0 : value;
  return undefined;
}

function battleLogMineDamageType(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

function battleLogMineRows(entries: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = [];
  for (const [index, entry] of entries.entries()) {
    if (!isRecord(entry) || !Array.isArray(entry.mines)) continue;
    const tick = entry.tick ?? entry.battle_tick ?? index;
    for (const mine of entry.mines) {
      if (!isRecord(mine)) continue;
      const row: Record<string, unknown> = {
        tick,
        target: resolveCombatantLabel(mine.target_id, entry.snapshots),
      };
      if (typeof mine.mine_type === 'string') row.mine_type = mine.mine_type;
      const damage = finiteIntegerOrBigint(mine.damage);
      if (damage !== undefined) row.damage = damage;
      const damageType = battleLogMineDamageType(mine.damage_type);
      if (damageType !== undefined) row.damage_type = damageType;
      const destroyed = formatYesNo(mine.destroyed);
      if (destroyed !== undefined) row.destroyed = destroyed;
      rows.push(row);
    }
  }
  return rows;
}

// A row exists only when the module sends a non-blank status string. Cooldown and other fields are not a status.
function battleLogStationLabel(snapshot: Record<string, unknown>): string {
  const username = nonBlankSent(snapshot.username);
  if (username !== undefined) return username;
  const id = snapshot.player_id;
  if (typeof id === 'string') return id;
  if (typeof id === 'number' && Number.isFinite(id)) return Object.is(id, -0) ? '0' : String(id);
  return '';
}

function battleLogGunRows(entries: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = [];
  for (const [index, entry] of entries.entries()) {
    if (!isRecord(entry) || !Array.isArray(entry.snapshots)) continue;
    const tick = entry.tick ?? entry.battle_tick ?? index;
    for (const snapshot of entry.snapshots) {
      if (!isRecord(snapshot) || !Array.isArray(snapshot.modules)) continue;
      for (const fitted of snapshot.modules) {
        if (!isRecord(fitted)) continue;
        const status = nonBlankSent(fitted.status);
        if (status === undefined) continue;
        const row: Record<string, unknown> = {
          tick,
          station: battleLogStationLabel(snapshot),
          status,
        };
        if (typeof fitted.name === 'string') row.gun = fitted.name;
        rows.push(row);
      }
    }
  }
  return rows;
}

function battleLogArtilleryStation(shell: Record<string, unknown>): string {
  const name = nonBlankSent(shell.station_name);
  if (name !== undefined) return name;
  return typeof shell.station_id === 'string' ? shell.station_id : '';
}

// Object shells only. Station prefers a non-blank name. Target is the sent id, not a snapshot lookup.
function battleLogArtilleryRows(entries: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = [];
  for (const [index, entry] of entries.entries()) {
    if (!isRecord(entry) || !Array.isArray(entry.artillery)) continue;
    const tick = entry.tick ?? entry.battle_tick ?? index;
    for (const shell of entry.artillery) {
      if (!isRecord(shell)) continue;
      const row: Record<string, unknown> = {
        tick,
        station: battleLogArtilleryStation(shell),
        target: typeof shell.target_id === 'string' ? shell.target_id : '',
      };
      if (typeof shell.battery === 'string') row.battery = shell.battery;
      const damage = finiteNumberOrBigint(shell.damage);
      if (damage !== undefined) row.damage = damage;
      const damageType = battleLogMineDamageType(shell.damage_type);
      if (damageType !== undefined) row.damage_type = damageType;
      const hit = formatYesNo(shell.hit);
      if (hit !== undefined) row.hit = hit;
      const destroyed = formatYesNo(shell.destroyed);
      if (destroyed !== undefined) row.destroyed = destroyed;
      rows.push(row);
    }
  }
  return rows;
}

// Object entries only. Victim prefers a non-blank username. Killer is the sent username, and a blank one stays blank.
function battleLogKillVictim(kill: Record<string, unknown>): string {
  const username = nonBlankSent(kill.victim_username);
  if (username !== undefined) return username;
  return typeof kill.victim_id === 'string' ? kill.victim_id : '';
}

const REGEN_REQUIRED_NUMBERS = [
  'shield_regen',
  'armor_repair',
  'shield_before',
  'shield_after',
  'hull_before',
  'hull_after',
] as const;

function formatRemoteRepairSources(sources: unknown, snapshots: unknown): string | undefined {
  if (!Array.isArray(sources) || sources.length === 0) return undefined;
  const parts: string[] = [];
  for (const source of sources) {
    if (!isRecord(source)) continue;
    const bits: string[] = [];
    if (source.source_id !== undefined && source.source_id !== null) {
      const label = resolveCombatantLabel(source.source_id, snapshots);
      if (label) bits.push(label);
    }
    const amount = finiteIntegerOrBigint(source.amount);
    if (amount !== undefined) bits.push(String(amount));
    if (bits.length) parts.push(bits.join(' '));
  }
  return parts.length ? parts.join(', ') : undefined;
}

function battleLogRegenRows(entries: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = [];
  for (const [index, entry] of entries.entries()) {
    if (!isRecord(entry) || !Array.isArray(entry.regen) || entry.regen.length === 0) continue;
    const tick = entry.tick ?? entry.battle_tick ?? index;
    for (const regen of entry.regen) {
      if (!isRecord(regen)) continue;
      const row: Record<string, unknown> = { tick };
      if (typeof regen.player_id === 'string') row.player = regen.player_id;
      for (const key of REGEN_REQUIRED_NUMBERS) {
        const text = formatFiniteAsSent(regen[key]);
        if (text !== undefined) row[key] = text;
      }
      const passive = finiteIntegerOrBigint(regen.passive_repair);
      if (passive !== undefined) row.passive_repair = passive;
      const remote = finiteIntegerOrBigint(regen.remote_repair);
      if (remote !== undefined) row.remote_repair = remote;
      const sources = formatRemoteRepairSources(regen.remote_repair_sources, entry.snapshots);
      if (sources !== undefined) row.sources = sources;
      rows.push(row);
    }
  }
  return rows;
}

function battleLogKillRows(entries: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = [];
  for (const [index, entry] of entries.entries()) {
    if (!isRecord(entry) || !Array.isArray(entry.kills)) continue;
    const tick = entry.tick ?? entry.battle_tick ?? index;
    for (const kill of entry.kills) {
      if (!isRecord(kill)) continue;
      const row: Record<string, unknown> = {
        tick,
        victim: battleLogKillVictim(kill),
      };
      const killer = nonBlankSent(kill.killer_username);
      if (killer !== undefined) row.killer = killer;
      const cause = nonBlankSent(kill.cause);
      if (cause !== undefined) row.cause = cause;
      rows.push(row);
    }
  }
  return rows;
}

function firstNonEmptyRecords(...candidates: unknown[]): Array<Record<string, unknown>> | undefined {
  for (const candidate of candidates) {
    if (!Array.isArray(candidate) || candidate.length === 0) continue;
    const rows = candidate.filter(isRecord);
    if (rows.length) return rows;
  }
  return undefined;
}

function captureIdentityRows(rows: Array<Record<string, unknown>>, tick?: unknown): Array<Record<string, unknown>> {
  return rows.map((row) => ({
    ...row,
    tick: tick ?? row.tick,
    captor_display: formatActorIdentity(row.captor_username, row.captor_id),
    former_owner_display: formatActorIdentity(row.former_owner_username, row.former_owner_id),
    captor_kind_display: normalizeCaptorKind(row.captor_kind),
    prize_id: prizeFieldText(row.prize_id),
    prize_location_display: formatPrizeCaptureLocation(row),
  }));
}

function captureTableColumns(includeTick: boolean, rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [];
  if (includeTick) columns.push(['Tick', ['tick']]);
  columns.push(['Ship', ['ship_id']], ['Class', ['ship_class']], ['Captor', ['captor_display']]);
  if (hasAnyField(rows, ['captor_kind_display'])) {
    columns.push(['Kind', ['captor_kind_display']]);
  }
  columns.push(['Former owner', ['former_owner_display']], ['Boarding', ['boarding_operation_id']]);
  if (hasAnyField(rows, ['prize_id'])) {
    columns.push(['Prize', ['prize_id']]);
  }
  if (hasAnyField(rows, ['prize_location_display'])) {
    columns.push(['Location', ['prize_location_display']]);
  }
  return columns;
}

function formatTopDamageCell(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  return `${value.username ?? '?'} (${value.damage ?? '?'})`;
}

function listBattleColumns(rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [];
  const add = (label: string, keys: string[], present = hasAnyField(rows, keys)) => {
    if (present) columns.push([label, keys]);
  };
  add('Ended', ['ended_display']);
  add('System', ['system_name', 'system_id']);
  add('Category', ['category']);
  add('Status', ['status']);
  add('Outcome', ['outcome']);
  add('Side', ['winning_side_display']);
  add('Pilots', ['participant_count']);
  add('Ticks', ['duration_ticks']);
  add('Destroyed', ['ships_destroyed']);
  add('Captured', ['ships_captured']);
  add('Damage', ['total_damage']);
  add('Top', ['top_damage_display']);
  add('Station', ['station_display'], hasAnyField(rows, ['has_station']));
  add('Origin', ['origin_poi']);
  // Non-blank strings only. An omitted key stays blank and does not open the column.
  add('Origin name', ['origin_name_display']);
  add('Origin type', ['origin_type_display']);
  add('ID', ['battle_id']);
  return columns;
}

function listBattleCaptureRows(battles: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = [];
  for (const battle of battles) {
    if (!Array.isArray(battle.captures) || battle.captures.length === 0) continue;
    const captures = battle.captures.filter(isRecord);
    if (captures.length === 0) continue;
    for (const row of captureIdentityRows(captures)) {
      rows.push({ ...row, battle_id: battle.battle_id });
    }
  }
  return rows;
}

function ungroupedInteger(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isInteger(value)) return String(value);
  return undefined;
}

function listBattlesFilterText(query: Record<string, unknown>): string | undefined {
  const parts: string[] = [];
  if (query.captured === true) parts.push('captured');
  if (typeof query.category === 'string' && hasAnyField([query], ['category']))
    parts.push(`category=${query.category}`);
  if (typeof query.search === 'string' && hasAnyField([query], ['search'])) parts.push(`search=${query.search}`);
  if (typeof query.system === 'string' && hasAnyField([query], ['system'])) parts.push(`system=${query.system}`);
  return parts.length ? parts.join(', ') : undefined;
}

function listBattlesHeader(rowCount: number, result: Record<string, unknown>): string {
  const query = isRecord(result.list_battles_query) ? result.list_battles_query : undefined;
  const filters = query ? listBattlesFilterText(query) : undefined;
  const label = filters ? `Public battles (${filters})` : 'Public battles';
  const total = ungroupedInteger(result.total);
  const counts = total === undefined ? String(rowCount) : `${rowCount} of ${total}`;
  const more = result.has_more === true ? ' (more)' : '';
  return `${label}: ${counts}${more}`;
}

function listBattlesNextLine(result: Record<string, unknown>, rowCount: number): string | undefined {
  if (!isRecord(result.list_battles_query) || result.has_more !== true || rowCount <= 0) return undefined;
  const query = result.list_battles_query;
  const args: string[] = [];
  if (typeof query.search === 'string' && hasAnyField([query], ['search'])) args.push(`search=${query.search}`);
  if (typeof query.category === 'string' && hasAnyField([query], ['category'])) args.push(`category=${query.category}`);
  if (typeof query.system === 'string' && hasAnyField([query], ['system'])) args.push(`system=${query.system}`);
  if (typeof query.limit === 'number' && Number.isFinite(query.limit)) args.push(`limit=${query.limit}`);
  const offset = query.offset;
  // Count returned rows, not the requested limit, so a short page does not skip.
  const base = typeof offset === 'number' && Number.isInteger(offset) && offset >= 0 ? offset : 0;
  args.push(`offset=${base + rowCount}`);
  if (query.captured === true) args.push('captured=true');
  return `Next: spacemolt list_battles ${args.join(' ')}`;
}

function battleListHeader(rowCount: number, result: Record<string, unknown>): string {
  const total = ungroupedInteger(result.total);
  const counts = total === undefined ? String(rowCount) : `${rowCount} of ${total}`;
  const more = result.has_more === true ? ' (more)' : '';
  return `Battles: ${counts}${more}`;
}

function battleListPageInteger(value: unknown): number | bigint | undefined {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  return undefined;
}

function battleListNextOffset(query: Record<string, unknown>): string {
  // Spec default page is 20. Add the sent limit, not the row count.
  const limit = battleListPageInteger(query.limit) ?? 20;
  const offset = battleListPageInteger(query.offset) ?? 0;
  if (typeof limit === 'bigint' || typeof offset === 'bigint') return (BigInt(offset) + BigInt(limit)).toString();
  return String(offset + limit);
}

function battleListEchoArg(key: string, value: unknown): string | undefined {
  if (typeof value === 'boolean') return `${key}=${value ? 'true' : 'false'}`;
  if (typeof value === 'string') return `${key}=${value}`;
  if (typeof value === 'bigint') return `${key}=${value.toString()}`;
  if (typeof value === 'number' && Number.isInteger(value)) return `${key}=${value}`;
  return undefined;
}

function battleListNextLine(result: Record<string, unknown>): string | undefined {
  if (!isRecord(result.battle_list_query) || result.has_more !== true) return undefined;
  const query = result.battle_list_query;
  const args: string[] = [];
  for (const key of ['status', 'category', 'search', 'system', 'station', 'captured', 'limit'] as const) {
    const arg = battleListEchoArg(key, query[key]);
    if (arg !== undefined) args.push(arg);
  }
  args.push(`offset=${battleListNextOffset(query)}`);
  return `Next: spacemolt battle list ${args.join(' ')}`;
}

function emitBattleFeedShips(battles: Array<Record<string, unknown>>): void {
  const rows: Array<Record<string, unknown>> = [];
  for (const battle of battles) {
    if (!Array.isArray(battle.your_ships)) continue;
    for (const ship of battle.your_ships) {
      if (!isRecord(ship)) continue;
      rows.push({ ...ship, own_display: formatYesNo(ship.own) });
    }
  }
  if (rows.length === 0) return;
  const columns: Array<[string, string[]]> = [
    ['ID', ['id']],
    ['Name', ['name']],
    ['Kind', ['kind']],
    ['Side', ['side_id']],
    ['Status', ['status']],
    ['Own', ['own_display']],
  ];
  if (hasAnyField(rows, ['pilot_id'])) columns.push(['Pilot', ['pilot_id']]);
  if (hasAnyField(rows, ['faction_id'])) columns.push(['Faction', ['faction_id']]);
  printCompactTable('Your ships', rows, columns, { maxCellWidth: 64 });
}

function emitSentMessage(result: Record<string, unknown>): void {
  const message = nonBlankSent(result.message);
  if (message !== undefined) emitLine(message);
}

function emitListedBattleTables(battles: Array<Record<string, unknown>>): void {
  if (battles.length === 0) return;
  const rows = battles.map((row) => ({
    ...row,
    ended_display: formatTimestampPreview(row.ended_at),
    winning_side_display: formatWinningSide(row.winning_side),
    top_damage_display: formatTopDamageCell(row.top_damage),
    station_display: formatYesNo(row.has_station),
    origin_name_display: nonBlankSent(row.origin_poi_name),
    origin_type_display: nonBlankSent(row.origin_poi_type),
  }));
  const columns = listBattleColumns(rows);
  if (columns.length > 0) {
    printCompactTable('Battles', rows, columns, { maxCellWidth: 64 });
  }
  const captureRows = listBattleCaptureRows(battles);
  if (captureRows.length > 0) {
    printCompactTable(
      'Captures',
      captureRows,
      [['Battle', ['battle_id']], ...captureTableColumns(false, captureRows)],
      { maxCellWidth: 64 },
    );
  }
}

function boardingStatusColumns(rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  // Live boarding is BoardingPublicStatus (no event).
  const columns: Array<[string, string[]]> = [
    ['ID', ['operation_id']],
    ['Phase', ['phase']],
  ];
  if (hasAnyField(rows, ['progress'])) columns.push(['Progress', ['progress']]);
  if (hasAnyField(rows, ['attacker_id'])) columns.push(['Attacker', ['attacker_id']]);
  if (hasAnyField(rows, ['target_id'])) columns.push(['Target', ['target_id']]);
  if (hasAnyField(rows, ['self_destruct_countdown'])) {
    columns.push(['Self-destruct', ['self_destruct_countdown']]);
  }
  return columns;
}

function emitBoardingStatusTable(battle: Record<string, unknown>, result: Record<string, unknown>): void {
  const boarding = firstNonEmptyRecords(battle.boarding, result.boarding);
  if (!boarding) return;
  printCompactTable('Boarding', boarding, boardingStatusColumns(boarding));
}

function flattenTickRecords(entries: Array<Record<string, unknown>>, field: string): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = [];
  entries.forEach((entry, index) => {
    const items = Array.isArray(entry[field]) ? entry[field].filter(isRecord) : [];
    const tick = entry.tick ?? entry.battle_tick ?? index;
    for (const item of items) {
      rows.push({ ...item, tick });
    }
  });
  return rows;
}

function boardingLogColumns(rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [
    ['Tick', ['tick']],
    ['ID', ['operation_id']],
  ];
  if (hasAnyField(rows, ['event_display', 'event', 'event_type'])) {
    columns.push(['Event', ['event_display', 'event', 'event_type']]);
  }
  if (hasAnyField(rows, ['phase'])) columns.push(['Phase', ['phase']]);
  if (hasAnyField(rows, ['actor_id', 'attacker_id'])) columns.push(['Attacker', ['actor_id', 'attacker_id']]);
  if (hasAnyField(rows, ['target_id', 'target'])) columns.push(['Target', ['target_id', 'target']]);
  if (hasAnyField(rows, ['reason_display', 'reason'])) columns.push(['Reason', ['reason_display', 'reason']]);
  if (hasAnyField(rows, ['destroyed_display'])) columns.push(['Destroyed', ['destroyed_display']]);
  if (hasAnyField(rows, ['casualties_display'])) columns.push(['Casualties', ['casualties_display']]);
  if (hasAnyField(rows, ['self_destruct_countdown'])) columns.push(['SD', ['self_destruct_countdown']]);
  if (hasAnyField(rows, ['hull_damage'])) columns.push(['Hull', ['hull_damage']]);
  return columns;
}

function personnelCasualtyRows(entries: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return flattenTickRecords(entries, 'personnel_casualties').map((row) => ({
    ...row,
    casualties_display: formatYesNo(row.casualties_occurred),
    incapacitated_display: formatYesBlank(row.incapacitated),
    triage_display: formatYesFlags([
      ['applied', row.triage_applied],
      ['converted', row.triage_converted],
    ]),
    provider_display: formatJoinedIds(row.triage_provider_id, row.triage_provider_ship_id),
  }));
}

function personnelCasualtyColumns(rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [
    ['Tick', ['tick']],
    ['Target', ['target_id', 'target']],
  ];
  if (hasAnyField(rows, ['casualties_display'])) columns.push(['Casualties', ['casualties_display']]);
  if (hasAnyField(rows, ['incapacitated_display'])) columns.push(['Incapacitated', ['incapacitated_display']]);
  if (hasAnyField(rows, ['triage_display'])) columns.push(['Triage', ['triage_display']]);
  if (hasAnyField(rows, ['provider_display', 'triage_provider_id', 'triage_provider_ship_id'])) {
    columns.push(['Provider', ['provider_display', 'triage_provider_id', 'triage_provider_ship_id']]);
  }
  return columns;
}

function zoneMoveLogColumns(rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [
    ['Tick', ['tick']],
    ['Player', ['player_id']],
    ['From', ['old_zone']],
    ['To', ['new_zone']],
  ];
  if (hasAnyField(rows, ['reason_display', 'reason'])) {
    columns.push(['Reason', ['reason_display', 'reason']]);
  }
  return columns;
}

function emitBattleLogDetailTables(entries: Array<Record<string, unknown>>): void {
  const boardingRows = flattenTickRecords(entries, 'boarding').map((row) => ({
    ...row,
    event_display: formatBoardingEvent(row.event ?? row.event_type),
    reason_display: formatBoardingReason(row.reason),
    destroyed_display: formatYesBlank(row.destroyed),
    casualties_display: formatYesFlags([
      ['yes', row.casualties_occurred],
      ['attacker', row.attacker_casualties],
      ['defender', row.defender_casualties],
    ]),
  }));
  if (boardingRows.length) {
    printCompactTable('Boarding', boardingRows, boardingLogColumns(boardingRows), { maxCellWidth: 80 });
  }
  const zoneMoveRows = flattenTickRecords(entries, 'zone_moves').map((row) => ({
    ...row,
    reason_display: formatZoneMoveReason(row.reason),
  }));
  if (zoneMoveRows.length) {
    printCompactTable('Zone moves', zoneMoveRows, zoneMoveLogColumns(zoneMoveRows), { maxCellWidth: 56 });
  }
  const captureRows = captureIdentityRows(flattenTickRecords(entries, 'captures'));
  if (captureRows.length) {
    printCompactTable('Captures', captureRows, captureTableColumns(true, captureRows));
  }
  const casualtyRows = personnelCasualtyRows(entries);
  if (casualtyRows.length) {
    printCompactTable('Personnel casualties', casualtyRows, personnelCasualtyColumns(casualtyRows));
  }
}

function emitRecoveredBattleSummary(entry: Record<string, unknown>): void {
  const summary = entry.recovered_summary;
  if (!isRecord(summary)) return;

  emitLine(`\n${c.bright}=== Recovered Summary ===${c.reset}`);
  if (typeof entry.tick === 'number' && Number.isFinite(entry.tick)) {
    emitLine(`Tick: ${entry.tick}`);
  }
  const labels = battleLabels(battleRulesetFromCategory(summary.category));
  emitDefinedLine('Category', summary.category);
  if (labels.note) emitLine(labels.note);
  emitDefinedLine('Start Tick', summary.start_tick);
  if (isDefinedLineValue(summary.duration)) {
    emitLine(`Duration: ${summary.duration} ticks`);
  }
  emitDefinedLine('Total Damage', summary.total_damage);
  emitDefinedLine(labels.shipsDestroyed, summary.ships_destroyed);
  emitDefinedLine('Ships Captured', summary.ships_captured);
  if (Array.isArray(summary.destroyed_names) && summary.destroyed_names.length) {
    emitLine(`${labels.destroyedNames}: ${summary.destroyed_names.join(', ')}`);
  }

  const participants = Array.isArray(summary.participants) ? summary.participants.filter(isRecord) : [];
  if (
    participants.length === 0 &&
    Array.isArray(summary.participant_names) &&
    summary.participant_names.length > 0 &&
    summary.participant_names.every((name) => typeof name === 'string')
  ) {
    emitLine(`Players: ${summary.participant_names.join(', ')}`);
  }

  if (isRecord(summary.side_factions)) {
    const factionRows = Object.entries(summary.side_factions).map(([side_id, faction]) => ({
      side_id,
      faction: isRecord(faction) || Array.isArray(faction) ? undefined : faction,
    }));
    if (factionRows.length) {
      printCompactTable('Recovered Side Factions', factionRows, [
        ['Side', ['side_id']],
        ['Faction', ['faction']],
      ]);
    }
  }

  if (participants.length) {
    const rows = participants.map((row) => ({
      ...withIdentityDisplays(row),
      survived_display: formatYesNo(row.survived),
    }));
    const columns: Array<[string, string[]]> = [
      ['Name', ['username']],
      ['ID', ['player_id']],
      ['Side', ['side_id']],
    ];
    appendIdentityColumns(columns, rows);
    if (hasAnyField(rows, ['survived_display'])) columns.push(['Survived', ['survived_display']]);
    columns.push(['Dealt', ['damage_dealt']], ['Taken', ['damage_taken']], ['Kills', ['kill_count']]);
    printCompactTable('Recovered Participants', rows, columns);
  }

  const captures = firstNonEmptyRecords(summary.captures);
  if (captures) {
    const captureRows = captureIdentityRows(captures);
    printCompactTable('Recovered Captures', captureRows, captureTableColumns(false, captureRows));
  }
}

function formatPercentValue(value: unknown): string | undefined {
  const number = formatNumber(value);
  return number === undefined ? undefined : `${number}%`;
}

function formatZoneCount(value: unknown): string | undefined {
  if (typeof value === 'bigint') {
    const text = formatIntegerText(value);
    return text === undefined ? undefined : `${text} ${value === 1n ? 'zone' : 'zones'}`;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) return undefined;
  return `${number.toLocaleString()} ${number === 1 ? 'zone' : 'zones'}`;
}

function facilityBaseName(row: Record<string, unknown>): string | undefined {
  for (const field of ['name', 'type_name', 'facility_type', 'type']) {
    const value = row[field];
    if (typeof value === 'string' && nonBlankSent(value)) return value;
  }
  return undefined;
}

function facilityDisplayName(row: Record<string, unknown>): string | undefined {
  const customName = typeof row.custom_name === 'string' ? row.custom_name.trim() : '';
  const baseName = facilityBaseName(row);
  if (!customName) return baseName;
  if (!baseName || customName === baseName) return customName;
  return `${customName} (${baseName})`;
}

function facilityTypeKey(row: Record<string, unknown>): string | undefined {
  for (const field of ['type', 'facility_type', 'type_id']) {
    const value = row[field];
    if (typeof value === 'string' && value.trim()) return value;
  }
  return undefined;
}

function facilityProduction(row: Record<string, unknown>): Record<string, unknown> | undefined {
  return isRecord(row.production) ? row.production : undefined;
}

function formatMaintenanceLevel(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const percent = value * 100;
  if (!Number.isFinite(percent)) return undefined;
  const nearestInteger = Math.round(percent);
  const integerTolerance = Number.EPSILON * Math.max(1, Math.abs(percent)) * 2;
  const isEffectivelyInteger = Math.abs(percent - nearestInteger) <= integerTolerance;
  return `${isEffectivelyInteger ? nearestInteger.toFixed(0) : percent.toFixed(1)}%`;
}

function facilityRows(rows: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return rows.map((row) => {
    const production = facilityProduction(row);
    // Prefer top-level live fields when present; fall back to FacilityResponse list
    // production / recipe_id shapes from OpenAPI.
    const outputPricePerUnit = row.output_price_per_unit ?? production?.output_price_per_unit;
    const recipeId = row.configured_recipe_id ?? row.recipe_id ?? production?.recipe;
    return {
      ...row,
      name_display: facilityDisplayName(row),
      type_display: facilityTypeKey(row),
      maintenance_level_display: formatMaintenanceLevel(row.maintenance_level),
      maintenance_satisfied_display:
        typeof row.maintenance_satisfied === 'boolean' ? row.maintenance_satisfied : undefined,
      // Defensive: FacilityEntry schema omits maintenance_fuel; catalog FacilityDefinition has it.
      maintenance_display: formatFacilityMaintenanceUpkeep(row),
      // Item id and number as sent. Not a catalog name. Omitted or empty stays blank.
      average_burn_display: formatMaintenanceAverageBurn(row.maintenance_average_burn_per_cycle),
      labor_cycle_display: formatCredits(row.labor_per_cycle),
      output_price_per_unit: outputPricePerUnit,
      output_price_per_unit_display: formatCredits(outputPricePerUnit),
      recipe_id: recipeId,
      damaged_display: formatYesNo(row.damaged),
      dismantling_display: formatYesNo(row.dismantling),
      // Finite number or bigint, including 0. An omitted key stays blank and is not 0.
      ticks_left_display: noteIntegerText(row.ticks_until_complete),
      // Sent token and finite number, including 0. Do not apply the percent or look up a name.
      bonus_type_display: nonBlankSent(row.bonus_type),
      bonus_value_display: formatFiniteNumberAsSent(row.bonus_value),
      // True prints unavailable. False or omitted stays blank and does not open the column.
      specialization_unavailable_display: row.specialization_unavailable === true ? 'unavailable' : undefined,
      rent_cycle_display: !hasAnyField([row], ['rent_per_cycle'])
        ? undefined
        : withPausedRentSuffix(String(row.rent_per_cycle), row),
    };
  });
}

function projectAllyRentalFee(row: Record<string, unknown>): Record<string, unknown> {
  if (hasAnyField([row], ['rental_fee_per_run'])) return row;
  const production = facilityProduction(row);
  const fee = production?.rental_fee_per_run;
  if (noteIntegerText(fee) !== undefined) {
    return { ...row, rental_fee_per_run: fee };
  }
  return row;
}

// FacilityEntry.missed_rent_cycles is present only on player_facilities and faction_facilities.
// An omitted key there means 0. FacilityFactionEntry has the same field with no description,
// so a missing key stays blank and does not open the column.
function rowSendsMissedRent(row: Record<string, unknown>): boolean {
  return Object.hasOwn(row, 'missed_rent_cycles');
}

function withOmittedMissedRentAsZero(row: Record<string, unknown>): Record<string, unknown> {
  if (rowSendsMissedRent(row)) return row;
  return { ...row, missed_rent_display: '0' };
}

function facilityColumns(
  rows: Array<Record<string, unknown>>,
  options: {
    grouped?: boolean;
    includeType?: boolean;
    missedRent?: 'zero' | 'present';
    averageBurn?: boolean;
    bonus?: boolean;
  } = {},
) {
  const columns: Array<[string, string[]]> = [['Name', ['name_display']]];
  if (options.includeType) columns.push(['Type', ['type_display']]);
  columns.push(['ID', ['facility_id', 'id', 'type_id']], ['Level', ['level', 'tier']]);
  if (options.grouped) columns.push(['Category', ['category']]);
  // Live payloads sometimes include active/status; list schema uses damaged /
  // under_construction / power_throttled instead.
  if (hasAnyField(rows, ['active', 'enabled', 'status'])) {
    columns.push(
      options.grouped ? ['Active', ['active', 'enabled', 'status']] : ['Status', ['status', 'enabled', 'active']],
    );
  }
  if (options.grouped && hasAnyField(rows, ['maintenance_level_display', 'maintenance_satisfied_display'])) {
    columns.push(['Maint', ['maintenance_level_display', 'maintenance_satisfied_display']]);
  }
  if (hasAnyField(rows, ['damaged'])) {
    columns.push(['Damaged', ['damaged_display', 'damaged']]);
  }
  if (hasAnyField(rows, ['under_construction'])) {
    columns.push(['Building', ['under_construction']]);
  }
  // Present only when a row sends a finite number or bigint, including 0. Not derived from repair_complete_tick.
  if (hasAnyField(rows, ['ticks_left_display'])) {
    columns.push(['Ticks left', ['ticks_left_display']]);
  }
  if (hasAnyField(rows, ['dismantling'])) {
    columns.push(['Dismantling', ['dismantling_display', 'dismantling']]);
  }
  if (hasAnyField(rows, ['repair_complete_tick'])) {
    columns.push(['Repair Tick', ['repair_complete_tick']]);
  }
  if (hasAnyField(rows, ['power_throttled'])) {
    columns.push(['Power Throttled', ['power_throttled']]);
  }
  if (hasAnyField(rows, ['specialization_unavailable_display'])) {
    columns.push(['Unavailable', ['specialization_unavailable_display']]);
  }
  if (hasAnyField(rows, ['maintenance_display', 'maintenance_per_cycle', 'maintenance_fuel', 'maintenance_inputs'])) {
    columns.push([
      'Req. stock',
      ['maintenance_display', 'maintenance_per_cycle', 'maintenance_fuel', 'maintenance_inputs'],
    ]);
  }
  // FacilityEntry and a flat facility list only. Owned rows do not declare this map.
  if (options.averageBurn && hasAnyField(rows, ['average_burn_display'])) {
    columns.push(['Avg burn', ['average_burn_display']]);
  }
  if (hasAnyField(rows, ['labor_cycle_display', 'labor_per_cycle'])) {
    columns.push(['Labor/cycle', ['labor_cycle_display', 'labor_per_cycle']]);
  }
  if (hasAnyField(rows, ['dining_points'])) {
    columns.push(['Dining', ['dining_points']]);
  }
  if (hasAnyField(rows, ['leisure_points'])) {
    columns.push(['Leisure', ['leisure_points']]);
  }
  if (hasAnyField(rows, ['tourism_upkeep'])) {
    columns.push(['Tourism Upkeep', ['tourism_upkeep']]);
  }
  if (hasAnyField(rows, ['output_price_per_unit_display', 'output_price_per_unit'])) {
    columns.push(['Price/unit', ['output_price_per_unit_display', 'output_price_per_unit']]);
  }
  if (hasAnyField(rows, ['is_recycler'])) columns.push(['Recycler', ['is_recycler']]);
  if (hasAnyField(rows, ['configured_recipe_id', 'recipe_id'])) {
    columns.push(['Recipe', ['configured_recipe_id', 'recipe_id']]);
  }
  // idle_reason is not on FacilityResponse list items; still show if live sends it.
  if (hasAnyField(rows, ['idle_reason'])) columns.push(['Idle Reason', ['idle_reason']]);
  if (hasAnyField(rows, ['rental_fee_per_run', 'output_price', 'price'])) {
    columns.push(['Rent/run', ['rental_fee_per_run', 'output_price', 'price']]);
  }
  if (hasAnyField(rows, ['public'])) columns.push(['Public', ['public']]);
  if (hasAnyField(rows, ['rent_per_cycle'])) {
    columns.push(['Rent/cycle', ['rent_cycle_display', 'rent_per_cycle']]);
  }
  if (
    options.missedRent === 'zero' ||
    (options.missedRent === 'present' && rows.some((row) => rowSendsMissedRent(row)))
  ) {
    columns.push(['Missed', ['missed_rent_display', 'missed_rent_cycles']]);
  }
  // FacilityEntry tables only. An omitted or invalid value stays blank and does not open the column.
  if (options.bonus && hasAnyField(rows, ['bonus_type_display'])) {
    columns.push(['Bonus', ['bonus_type_display']]);
  }
  if (options.bonus && hasAnyField(rows, ['bonus_value_display'])) {
    columns.push(['Value', ['bonus_value_display']]);
  }
  columns.push(['Owner', ['owner_name', 'owner_id', 'faction_tag', 'faction_id']]);
  return columns;
}

function nonBlankSent(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

function tenantFactionText(row: Record<string, unknown>): string | undefined {
  const name = nonBlankSent(row.faction_name);
  const tag = nonBlankSent(row.faction_tag);
  if (name !== undefined && tag !== undefined) return `${name} (${tag})`;
  if (name !== undefined) return name;
  if (tag !== undefined) return ` (${tag})`;
  return undefined;
}

// Kept objects only. An empty type stays blank and is not replaced with the name.
function emitTenantFacilities(value: unknown): void {
  if (!Array.isArray(value)) return;
  const rows: Array<Record<string, unknown>> = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const typeText = typeof entry.type === 'string' ? entry.type : undefined;
    rows.push({
      name_display: nonBlankSent(entry.name),
      type_display: typeText === '' ? undefined : typeText,
      facility_id: nonBlankSent(entry.facility_id),
      running_display: formatYesNo(entry.operational),
      rent_display: formatFiniteNumberAsSent(entry.rent_per_cycle),
      custom_name: nonBlankSent(entry.custom_name),
      owner_name: nonBlankSent(entry.owner_name),
      owner_id: nonBlankSent(entry.owner_id),
      faction_display: tenantFactionText(entry),
      faction_id: nonBlankSent(entry.faction_id),
      missed_display: formatFiniteNumberAsSent(entry.missed_rent_cycles),
    });
  }
  if (rows.length === 0) return;

  const columns: Array<[string, string[]]> = [
    ['Name', ['name_display']],
    ['Type', ['type_display']],
    ['ID', ['facility_id']],
  ];
  if (hasAnyField(rows, ['running_display'])) columns.push(['Running', ['running_display']]);
  if (hasAnyField(rows, ['rent_display'])) columns.push(['Rent', ['rent_display']]);
  if (hasAnyField(rows, ['custom_name'])) columns.push(['Custom', ['custom_name']]);
  if (hasAnyField(rows, ['owner_name'])) columns.push(['Owner', ['owner_name']]);
  if (hasAnyField(rows, ['owner_id'])) columns.push(['Owner ID', ['owner_id']]);
  if (hasAnyField(rows, ['faction_display'])) columns.push(['Faction', ['faction_display']]);
  if (hasAnyField(rows, ['faction_id'])) columns.push(['Faction ID', ['faction_id']]);
  if (hasAnyField(rows, ['missed_display'])) columns.push(['Missed', ['missed_display']]);
  printCompactTable('Tenant Facilities', rows, columns);
}

const LATCH_STATUS_LINES = {
  accruing: 'accruing',
  shields_holding: 'shields_holding (keep shields down)',
  out_of_range: 'out_of_range (close to point-blank)',
} as const satisfies Record<string, string>;

// Unknown tokens stay omitted. Indexing the map also hits Object.prototype.
function formatLatchStatus(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (!Object.hasOwn(LATCH_STATUS_LINES, text)) return undefined;
  return LATCH_STATUS_LINES[text as keyof typeof LATCH_STATUS_LINES];
}

function emitBattleCombatState(value: unknown): void {
  if (!isRecord(value)) return;
  const canEscape = formatYesNo(value.can_escape);
  const fleeCounter = formatNumber(value.flee_counter);
  const fleeRequired = formatNumber(value.flee_required);
  const effectiveSpeed = formatNumber(value.effective_speed);
  const weaponReach = formatZoneCount(value.max_weapon_reach);
  const warpDisrupted = formatYesNo(value.warp_disrupted);
  const intercepted = formatYesNo(value.intercepted);
  const incapacitated = formatYesNo(value.incapacitated);
  const intercepting = formatYesNo(value.intercepting);
  const latchStatus = formatLatchStatus(value.latch_status);
  const webbed = formatYesNo(value.webbed);
  const emDisrupted = formatYesNo(value.em_disrupted);
  if (
    canEscape === undefined &&
    fleeCounter === undefined &&
    effectiveSpeed === undefined &&
    weaponReach === undefined &&
    warpDisrupted === undefined &&
    intercepted === undefined &&
    incapacitated === undefined &&
    intercepting === undefined &&
    latchStatus === undefined &&
    webbed === undefined &&
    emDisrupted === undefined
  ) {
    return;
  }

  emitLine(`\n${c.bright}Combat State:${c.reset}`);
  if (canEscape !== undefined) emitLine(`Can Escape: ${canEscape}`);
  if (fleeCounter !== undefined || fleeRequired !== undefined) {
    emitLine(`Flee Progress: ${fleeCounter ?? '?'}${fleeRequired === undefined ? '' : `/${fleeRequired}`}`);
  }
  if (effectiveSpeed !== undefined) emitLine(`Effective Speed: ${effectiveSpeed}`);
  if (weaponReach !== undefined) emitLine(`Weapon Reach: ${weaponReach}`);
  if (warpDisrupted !== undefined) emitLine(`Warp Disrupted: ${warpDisrupted}`);
  if (intercepted !== undefined) {
    const interceptorId = identifierText(value.interceptor_id);
    emitLine(`Intercepted: ${intercepted}${interceptorId ? ` (${interceptorId})` : ''}`);
  }
  if (incapacitated !== undefined) emitLine(`Incapacitated: ${incapacitated}`);
  if (intercepting !== undefined) {
    const targetId = identifierText(value.intercepting_target_id);
    emitLine(`Intercepting: ${intercepting}${targetId ? ` (${targetId})` : ''}`);
  }
  if (latchStatus !== undefined) emitLine(`Latch: ${latchStatus}`);
  if (webbed !== undefined) emitLine(`Webbed: ${webbed}`);
  if (emDisrupted !== undefined) {
    const details = [
      formatPercentValue(value.speed_penalty_pct),
      value.disruption_ticks === undefined
        ? undefined
        : `${formatNumber(value.disruption_ticks) ?? value.disruption_ticks} ticks`,
    ].filter(Boolean);
    emitLine(`EM Disrupted: ${emDisrupted}${details.length ? ` (${details.join(', ')})` : ''}`);
  }
}

function withIdentityDisplays(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ...row,
    npc_display: formatYesNo(row.is_npc),
    boss_display: formatYesNo(row.is_boss),
  };
}

function appendIdentityColumns(
  columns: Array<[string, string[]]>,
  rows: Array<Record<string, unknown>>,
  options: { includeKind?: boolean; includeBoss?: boolean } = {},
): void {
  if (options.includeKind !== false && hasAnyField(rows, ['kind'])) {
    columns.push(['Kind', ['kind']]);
  }
  if (hasAnyField(rows, ['npc_display'])) columns.push(['NPC', ['npc_display']]);
  if (options.includeBoss !== false && hasAnyField(rows, ['boss_display'])) {
    columns.push(['Boss', ['boss_display']]);
  }
}

function battleParticipantRows(rows: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return rows.map((row) => ({
    ...withIdentityDisplays(row),
    ship_display:
      row.ship_name && row.ship_class ? `${row.ship_name} (${row.ship_class})` : (row.ship_name ?? row.ship_class),
    hull_display: formatPercentValue(row.hull_pct),
    shield_display: formatPercentValue(row.shield_pct),
  }));
}

function battleParticipantColumns(rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [
    ['Name', ['username', 'name', 'player_name']],
    ['ID', ['player_id', 'id']],
    ['Side', ['side_id', 'side']],
  ];
  appendIdentityColumns(columns, rows, { includeBoss: false });
  if (hasAnyField(rows, ['ship_display', 'ship_name', 'ship_class'])) {
    columns.push(['Ship', ['ship_display', 'ship_name', 'ship_class']]);
  }
  if (hasAnyField(rows, ['faction_tag', 'faction_name', 'faction_id'])) {
    columns.push(['Faction', ['faction_tag', 'faction_name', 'faction_id']]);
  }
  if (hasAnyField(rows, ['zone'])) columns.push(['Zone', ['zone']]);
  if (hasAnyField(rows, ['zone_distance'])) columns.push(['Distance', ['zone_distance']]);
  if (hasAnyField(rows, ['stance'])) columns.push(['Stance', ['stance']]);
  if (hasAnyField(rows, ['target_name', 'target_id'])) columns.push(['Target', ['target_name', 'target_id']]);
  if (hasAnyField(rows, ['hull_display', 'hull_pct'])) columns.push(['Hull', ['hull_display', 'hull_pct']]);
  if (hasAnyField(rows, ['shield_display', 'shield_pct'])) columns.push(['Shield', ['shield_display', 'shield_pct']]);
  return columns;
}

function emitRentSummary(title: string, arrearsLabel: string, source: unknown): void {
  if (!isRecord(source)) return;
  const totalRent = formatCredits(source.total_rent_per_cycle);
  const facilityCount = formatNumber(source.facilities);
  const arrears = formatCredits(source.arrears_owed);
  const grace = formatCycles(source.grace_cycles);
  const estRentPerDay = formatCredits(source.est_rent_per_day);
  if (totalRent !== undefined) emitLine(`\n${title}: ${totalRent}/cycle`);
  if (facilityCount !== undefined) emitLine(`Facilities: ${facilityCount}`);
  if (arrears !== undefined) emitLine(`${arrearsLabel}: ${arrears}`);
  if (grace !== undefined) emitLine(`Grace remaining: ${grace}`);
  if (estRentPerDay !== undefined) emitLine(`Estimated rent/day: ${estRentPerDay}`);
  if (source.note) emitLine(String(source.note));
}

function emitFacilityRentSummaries(result: Record<string, unknown>): void {
  if (isRecord(result.player_rent)) {
    emitRentSummary('Personal rent bill', 'Arrears', result.player_rent);
  } else if (isRecord(result.rent)) {
    emitRentSummary('Personal rent bill', 'Arrears', result.rent);
  }
  if (isRecord(result.faction_rent)) {
    emitRentSummary('Faction rent bill', 'Faction arrears', result.faction_rent);
  }
}

function mobileBaseCoordinate(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return value;
  return undefined;
}

function formatMobileBaseCoordinates(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const x = mobileBaseCoordinate(value.x);
  const y = mobileBaseCoordinate(value.y);
  if (x === undefined || y === undefined) return undefined;
  return `(${x}, ${y})`;
}

function emitMobileBaseText(indent: string, label: string, value: unknown): void {
  if (typeof value !== 'string') return;
  emitLine(`${indent}${label}: ${value === '' ? '(empty)' : value}`);
}

function emitMobileBaseYesNo(indent: string, label: string, value: unknown): void {
  const text = formatYesNo(value);
  if (text === undefined) return;
  emitLine(`${indent}${label}: ${text}`);
}

function emitMobileBasePosition(indent: string, label: string, value: unknown): void {
  const text = formatMobileBaseCoordinates(value);
  if (text === undefined) return;
  emitLine(`${indent}${label}: ${text}`);
}

function emitMobileBaseEndpoint(indent: string, label: string, value: unknown): void {
  if (!isRecord(value)) return;
  const tokens: string[] = [];
  if (typeof value.system_id === 'string') tokens.push(value.system_id === '' ? '(empty)' : value.system_id);
  const coordinates = formatMobileBaseCoordinates(value.position);
  if (coordinates) tokens.push(coordinates);
  if (tokens.length === 0) return;
  emitLine(`${indent}${label}: ${tokens.join(' ')}`);
}

function emitMobileBaseTick(indent: string, label: string, value: unknown): void {
  if (typeof value !== 'number' || !Number.isInteger(value)) return;
  emitLine(`${indent}${label}: ${String(value)}`);
}

function mobileBaseEscrowRow(value: unknown): { itemId: string; quantity: number } | undefined {
  if (!isRecord(value)) return undefined;
  if (typeof value.item_id !== 'string' || value.item_id.length === 0) return undefined;
  if (typeof value.quantity !== 'number' || !Number.isInteger(value.quantity)) return undefined;
  return { itemId: value.item_id, quantity: value.quantity };
}

function emitMobileBaseEscrow(value: unknown): void {
  if (!Array.isArray(value)) return;
  const rows = value.flatMap((row) => {
    const escrow = mobileBaseEscrowRow(row);
    return escrow ? [escrow] : [];
  });
  if (rows.length === 0) {
    emitLine('Escrow: none');
    return;
  }
  emitLine('Escrow:');
  for (const row of rows) emitLine(`  ${row.quantity}x ${row.itemId}`);
}

function mobileBaseInfoHeader(source: Record<string, unknown>): string {
  const name = typeof source.name === 'string' ? source.name : undefined;
  const baseId = typeof source.base_id === 'string' ? source.base_id : undefined;
  if (name !== undefined && baseId !== undefined) return `Mobile base: ${name} (${baseId})`;
  if (name !== undefined) return `Mobile base: ${name}`;
  if (baseId !== undefined) return `Mobile base: (${baseId})`;
  return 'Mobile base:';
}

function isFactionMobileBaseSnapshot(result: Record<string, unknown>): boolean {
  if (isAliasCopiedDumpKey(result, 'base_id') || typeof result.base_id !== 'string') return false;
  if (typeof result.name !== 'string') return false;
  if (isAliasCopiedDumpKey(result, 'poi_id') || typeof result.poi_id !== 'string') return false;
  if (!isRecord(result.position) || typeof result.wrecked !== 'boolean') return false;
  const state = result.mobile_base;
  return isRecord(state) && typeof state.archetype_id === 'string' && typeof state.lifecycle === 'string';
}

function emitMobileBaseSnapshot(source: Record<string, unknown>, mode: 'info' | 'snapshot'): void {
  if (mode === 'info') {
    const indent = '  ';
    emitLine(mobileBaseInfoHeader(source));
    emitMobileBaseText(indent, 'Archetype', source.archetype_id);
    emitMobileBaseText(indent, 'POI', source.poi_id);
    emitMobileBaseText(indent, 'Lifecycle', source.lifecycle);
    emitMobileBaseYesNo(indent, 'Wrecked', source.wrecked);
    emitMobileBaseText(indent, 'System', source.current_system_id);
    emitMobileBasePosition(indent, 'Position', source.current_position);
    emitMobileBaseEndpoint(indent, 'Origin', source.origin);
    emitMobileBaseEndpoint(indent, 'Destination', source.destination);
    emitMobileBaseTick(indent, 'Started tick', source.state_started_tick);
    emitMobileBaseTick(indent, 'Complete tick', source.state_complete_tick);
    return;
  }

  emitLine(`\n${c.bright}=== Faction Mobile Base: ${source.name} ===${c.reset}`);
  emitLine(`Base ID: ${source.base_id}`);
  emitLine(`POI: ${source.poi_id}`);
  emitMobileBaseYesNo('', 'Wrecked', source.wrecked);
  if (!isAliasCopiedDumpKey(source, 'system_id')) emitMobileBaseText('', 'System', source.system_id);
  emitMobileBasePosition('', 'Position', source.position);
  if (!isRecord(source.mobile_base)) return;
  const state = source.mobile_base;
  emitMobileBaseText('', 'Archetype', state.archetype_id);
  emitMobileBaseText('', 'Lifecycle', state.lifecycle);
  emitMobileBaseText('', 'Commission', state.commission_id);
  emitMobileBaseEndpoint('', 'Origin', state.origin);
  emitMobileBaseEndpoint('', 'Destination', state.destination);
  emitMobileBaseTick('', 'Started tick', state.state_started_tick);
  emitMobileBaseTick('', 'Complete tick', state.state_complete_tick);
  if (Object.hasOwn(state, 'refundable_item_escrow')) emitMobileBaseEscrow(state.refundable_item_escrow);
}

function emitMobileBaseCommission(source: Record<string, unknown>): void {
  if (typeof source.commission_id === 'string') emitMobileBaseText('', 'Mobile base commission', source.commission_id);
  else emitLine('Mobile base commission:');
  emitMobileBaseText('  ', 'Archetype', source.archetype_id);
}

function chatHistoryId(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function formatChatSender(message: Record<string, unknown>): string | undefined {
  const sender = message.sender ?? message.username ?? message.sender_name ?? message.sender_id;
  const verified = message.empire_official === true ? ' [empire_official]' : '';
  if (!hasAnyField([{ sender }], ['sender'])) return verified.trim() || undefined;
  return `${sender}${verified}`;
}

function captainLogRows(result: Record<string, unknown>): Array<Record<string, unknown>> | undefined {
  if (Array.isArray(result.entries)) return result.entries.filter(isRecord);
  if (Array.isArray(result.logs)) return result.logs.filter(isRecord);
  if (isRecord(result.entry)) return [result.entry];
  return undefined;
}

function ranchString(value: unknown): value is string {
  return typeof value === 'string';
}

function ranchNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function ranchInteger(value: unknown): value is number {
  return ranchNumber(value) && Number.isInteger(value);
}

function ranchFraction(value: unknown): value is number {
  return ranchNumber(value) && value >= 0 && value <= 1;
}

function ranchNamedId(name: string, id: string): string {
  return name === id ? name : `${name} (${id})`;
}

function ranchPercent(value: number): string {
  return `${Number((value * 100).toFixed(1)).toLocaleString()}%`;
}

function ranchCullTarget(value: number): string {
  return value === 0 ? 'disabled (0)' : value.toLocaleString();
}

function isRanchFeed(value: unknown): value is Array<Record<string, unknown>> {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        isRecord(entry) &&
        ranchString(entry.resource) &&
        ranchInteger(entry.per_cycle) &&
        ranchInteger(entry.stocked) &&
        ranchInteger(entry.cycles_left),
    )
  );
}

function isRanchProduction(value: unknown): value is Array<Record<string, unknown>> {
  return (
    Array.isArray(value) &&
    value.every((entry) => isRecord(entry) && ranchString(entry.item) && ranchNumber(entry.per_cycle))
  );
}

function isRanchStatusResponse(result: Record<string, unknown>): boolean {
  return (
    result.action === 'ranch_status' &&
    ranchString(result.facility_id) &&
    ranchString(result.facility_name) &&
    ranchInteger(result.level) &&
    ranchString(result.base_id) &&
    ranchString(result.base_name) &&
    ranchString(result.anchor_poi) &&
    ranchString(result.anchor_name) &&
    ranchString(result.species) &&
    ranchString(result.species_name) &&
    ranchInteger(result.herd) &&
    ranchInteger(result.capacity) &&
    ranchFraction(result.range_health) &&
    ranchFraction(result.fed_fraction) &&
    typeof result.supplies_ok === 'boolean' &&
    ranchInteger(result.cull_target) &&
    ranchInteger(result.max_cull_per_cycle) &&
    ranchNumber(result.growth_per_cycle) &&
    ranchInteger(result.wild_population) &&
    ranchInteger(result.domestication_reserve) &&
    typeof result.domestication_active === 'boolean' &&
    isRanchFeed(result.feed) &&
    ranchString(result.message) &&
    (result.produces === undefined || isRanchProduction(result.produces))
  );
}

function renderRanchStatus(result: Record<string, unknown>): boolean {
  if (!isRanchStatusResponse(result)) return false;

  const feed = result.feed as Array<Record<string, unknown>>;
  const produces = result.produces as Array<Record<string, unknown>> | undefined;
  const facilityName = result.facility_name as string;
  const facilityId = result.facility_id as string;
  const baseName = result.base_name as string;
  const baseId = result.base_id as string;
  const anchorName = result.anchor_name as string;
  const anchorPoi = result.anchor_poi as string;
  const speciesName = result.species_name as string;
  const species = result.species as string;

  emitLine(`\n${c.bright}=== Wildlife Ranch ===${c.reset}`);
  emitLine(`Facility: ${ranchNamedId(facilityName, facilityId)}`);
  emitLine(`Location: ${ranchNamedId(baseName, baseId)}`);
  emitLine(`Habitat: ${ranchNamedId(anchorName, anchorPoi)}`);
  emitLine(`Species: ${ranchNamedId(speciesName, species)}`);
  emitLine(`Level: ${(result.level as number).toLocaleString()}`);
  emitLine(`Herd: ${(result.herd as number).toLocaleString()} / ${(result.capacity as number).toLocaleString()}`);
  emitLine(
    `Range health: ${ranchPercent(result.range_health as number)} | Fed: ${ranchPercent(result.fed_fraction as number)} | Supplies: ${result.supplies_ok ? 'yes' : 'no'}`,
  );
  emitLine(
    `Growth: ${Number((result.growth_per_cycle as number).toFixed(2)).toLocaleString()}/cycle | Cull target: ${ranchCullTarget(result.cull_target as number)} | Cull cap: ${(result.max_cull_per_cycle as number).toLocaleString()}/cycle`,
  );
  emitLine(`Wild population: ${(result.wild_population as number).toLocaleString()}`);
  emitLine(
    `Domestication: ${result.domestication_active ? 'active' : 'inactive'} | Reserve: ${(result.domestication_reserve as number).toLocaleString()}`,
  );
  if ((result.message as string).trim()) emitLine(result.message as string);

  if (feed.length === 0) emitLine('\nNo feed requirements.');
  else {
    const feedRows = feed.map((entry) => ({
      ...entry,
      deposit_covers_display: formatYesNo(entry.deposit_covers_next_cycle),
    }));
    const columns: Array<[string, string[]]> = [
      ['Resource', ['resource']],
      ['Per Cycle', ['per_cycle']],
      ['Stocked', ['stocked']],
      ['Cycles Left', ['cycles_left']],
    ];
    // Boolean only, including false. Omitted and non-boolean stay blank and do not open the column.
    if (hasAnyField(feedRows, ['deposit_covers_display'])) {
      columns.push(['Deposit covers', ['deposit_covers_display']]);
    }
    printCompactTable('Feed', feedRows, columns);
  }

  if (produces !== undefined) {
    if (produces.length === 0) emitLine('\nNo expected ranch products.');
    else {
      printCompactTable('Production', produces, [
        ['Item', ['item']],
        ['Per Cycle', ['per_cycle']],
      ]);
    }
  }
  return true;
}

function renderRanchSetCull(result: Record<string, unknown>): boolean {
  if (
    result.action !== 'ranch_set_cull' ||
    !ranchString(result.facility_id) ||
    !ranchInteger(result.cull_target) ||
    !ranchInteger(result.herd) ||
    !ranchString(result.message)
  ) {
    return false;
  }

  emitLine(`\n${c.bright}=== Ranch Cull Policy Updated ===${c.reset}`);
  emitLine(`Facility: ${result.facility_id}`);
  emitLine(`Current herd: ${result.herd.toLocaleString()}`);
  emitLine(`Cull target: ${ranchCullTarget(result.cull_target)}`);
  if (result.message.trim()) emitLine(result.message);
  return true;
}

const SCAN_IDENTITY_KEYS = ['poi_id', 'scan_power', 'hops', 'facility_level', 'contacts', 'npcs', 'pirates'] as const;

function hasNativeScanIdentity(result: Record<string, unknown>): boolean {
  return SCAN_IDENTITY_KEYS.some((key) => {
    const value = nativeScanField(result, key);
    return hasAnyField([{ value }], ['value']);
  });
}

export const socialFormatters = [
  namedFormatter(
    'chat_sent',
    ['content'],
    (r) => {
      const channel = r.channel || r.target;
      if (!channel || (r.action && r.action !== 'chat')) return false;
      if (!r.action && !r.message && !r.content && !r.sent_at) return false;
      if (r.message || r.content) {
        const formatted = formatChatSentAt(r.sent_at);
        const time = formatted ? `${c.dim}${formatted}${c.reset} ` : '';
        emitLine(`${c.green}[${channel}]${c.reset} ${time}${r.message || r.content}`);
      } else {
        emitLine(`${c.green}Chat sent:${c.reset} ${channel}`);
      }
      if (r.warning) emitLine(`${c.yellow}Warning:${c.reset} ${r.warning}`);
      return true;
    },
    { commands: ['chat'], shapeFallback: true },
  ),

  formatter(
    (r) => {
      if (!Array.isArray(r.messages)) return false;
      const rows = r.messages.filter(isRecord).map((message) => ({
        ...message,
        chat_id: chatHistoryId(message.id),
        timestamp_preview: formatTimestampPreview(
          message.timestamp_utc ?? message.timestamp ?? message.created_at ?? message.sent_at,
        ),
        sender_display: formatChatSender(message),
      }));
      if (r.channel) emitLine(`${c.dim}channel ${r.channel}${c.reset}`);
      printCompactTable(
        'Messages',
        rows,
        [
          ['Id', ['chat_id']],
          ['Timestamp', ['timestamp_preview', 'timestamp', 'created_at', 'sent_at']],
          ['Sender', ['sender_display', 'sender', 'username', 'sender_name']],
          ['Message', ['content', 'message', 'text']],
        ],
        { maxCellWidth: 80 },
      );
      if (r.has_more) emitLine(`${c.dim}More messages available.${c.reset}`);
      return true;
    },
    { commands: ['get_chat_history'] },
  ),

  formatter(
    (r) => {
      const entries = captainLogRows(r);
      if (!entries) return false;
      const rows = entries.map((entry) => ({
        ...entry,
        created_preview: formatTimestampPreview(entry.created_at ?? entry.timestamp ?? entry.date),
        entry_preview: firstLinePreview(entry.entry ?? entry.content ?? entry.text),
      }));
      emitLine(`${c.dim}log captain${c.reset}`);
      printCompactTable(
        'Entries',
        rows,
        [
          ['Index', ['index']],
          ['Date', ['created_preview', 'created_at', 'timestamp', 'date']],
          ['Entry', ['entry_preview', 'entry', 'content', 'text']],
        ],
        { maxCellWidth: 72 },
      );
      if (r.has_next || r.has_more) emitLine(`${c.dim}More entries available.${c.reset}`);
      return true;
    },
    { commands: ['captains_log_list'] },
  ),

  formatter(
    (r) => {
      if (r.entry === undefined && r.content === undefined && r.text === undefined) return false;
      emitLine(`\n${c.bright}=== Captain's Log Entry ===${c.reset}`);
      emitOptionalLine('Index', r.index);
      emitOptionalLine('Created', formatTimestampPreview(r.created_at ?? r.timestamp ?? r.date));
      emitBody('Entry', r.entry ?? r.content ?? r.text);
      return true;
    },
    { commands: ['captains_log_get'] },
  ),

  formatter(
    (r) => {
      if (!r.note_id && !r.title && r.content === undefined) return false;
      emitLine(`\n${c.bright}=== Note: ${r.title ?? r.note_id ?? 'Untitled'} ===${c.reset}`);
      emitOptionalLine('ID', r.note_id ?? r.id);
      emitOptionalLine('Author', r.created_by ?? r.author);
      emitOptionalLine('Created', formatTimestampPreview(r.created_at));
      emitOptionalLine('Updated', formatTimestampPreview(r.updated_at));
      emitBody('Content', r.content ?? r.text);
      return true;
    },
    { commands: ['note_read'] },
  ),

  formatter(
    (r) => {
      if (r.dry_run === true) return false;
      const notes = r.notes;
      const noteRows = Array.isArray(notes) ? notes.filter(isRecord) : undefined;
      const noteList = Array.isArray(notes) && noteRows !== undefined && noteRows.length === notes.length;
      const hasPage = NOTE_PAGE_KEYS.some((key) => notePageKeyPresent(r, key));
      if (!noteList && !hasPage) return false;

      if (noteList && noteRows) {
        const rows = noteRows.map((entry) => ({
          title: entry.title,
          note_id: entry.note_id,
          created_by: entry.created_by,
          content_length_text: noteIntegerText(entry.content_length),
          created_at_text:
            typeof entry.created_at === 'string' && entry.created_at.length > 0 ? entry.created_at : undefined,
        }));
        const columns: Array<[string, string[]]> = [
          ['Title', ['title']],
          ['Note ID', ['note_id']],
          ['Author', ['created_by']],
          ['Length', ['content_length_text']],
        ];
        if (rows.some((row) => row.created_at_text !== undefined)) columns.push(['Created', ['created_at_text']]);
        printCompactTable('Notes', rows, columns, { maxCellWidth: 128 });
      }
      emitNotePageLines(r);
      return true;
    },
    { commands: ['note_list'] },
  ),

  formatter(
    (r) => {
      if (!r.room_id && !r.name && !r.description) return false;
      emitLine(`\n${c.bright}=== Faction Room: ${r.name ?? r.room_id ?? 'Room'} ===${c.reset}`);
      emitOptionalLine('ID', r.room_id ?? r.id);
      emitOptionalLine('Access', r.access);
      emitOptionalLine('Author', r.author);
      emitOptionalLine('Created', formatTimestampPreview(r.created_at));
      emitOptionalLine('Updated', formatTimestampPreview(r.updated_at));
      emitBody('Description', r.description);
      return true;
    },
    { commands: ['faction_visit_room'] },
  ),

  formatter(
    (r) => {
      const thread = isRecord(r.thread) ? r.thread : undefined;
      if (!thread) return false;
      emitLine(`\n${c.bright}=== Forum Thread: ${thread.title ?? thread.id ?? thread.thread_id} ===${c.reset}`);
      emitOptionalLine('ID', thread.id ?? thread.thread_id);
      emitOptionalLine('Category', thread.category);
      emitOptionalLine('Author', thread.author ?? thread.username ?? thread.author_id);
      emitOptionalLine('Created', formatTimestampPreview(thread.created_at));
      emitOptionalLine('Updated', formatTimestampPreview(thread.updated_at));
      emitOptionalLine('Upvotes', thread.upvotes);
      emitOptionalLine('Replies', r.total_replies ?? thread.reply_count);
      emitBody('Content', thread.content ?? thread.text);
      const replies = firstArray(r, ['replies']);
      if (replies) {
        const rows = replies.map((reply) => ({
          ...reply,
          created_preview: formatTimestampPreview(reply.created_at ?? reply.timestamp),
          content_preview: firstLinePreview(reply.content ?? reply.text),
        }));
        printCompactTable(
          'Replies',
          rows,
          [
            ['Author', ['author', 'username', 'author_id']],
            ['Created', ['created_preview', 'created_at', 'timestamp']],
            ['Reply', ['content_preview', 'content', 'text']],
            ['Votes', ['upvotes']],
            ['ID', ['id', 'reply_id']],
          ],
          { maxCellWidth: 72 },
        );
      }
      const replyMetadata = [
        r.page === undefined ? undefined : `reply page ${r.page}`,
        r.per_page === undefined ? undefined : `per page ${r.per_page}`,
        r.total_replies === undefined ? undefined : `total replies ${r.total_replies}`,
      ].filter(Boolean);
      if (replyMetadata.length) emitLine(`${c.dim}${replyMetadata.join(' | ')}${c.reset}`);
      if (r.has_more) emitLine(`${c.dim}More replies available.${c.reset}`);
      return true;
    },
    { commands: ['forum_get_thread'] },
  ),

  formatter(
    (r, command) => {
      const thread = commandNameEquals(command, 'forum_edit_thread');
      const reply = commandNameEquals(command, 'forum_edit_reply');
      if (!thread && !reply) return false;
      if (typeof r.message !== 'string' || r.message.trim() === '') return false;
      const id = thread ? r.thread_id : r.reply_id;
      if (typeof id !== 'string' || id.trim() === '') return false;

      emitLine(`${c.green}OK:${c.reset} ${r.message}`);
      emitLine(thread ? `Thread ID: ${id}` : `Reply ID: ${id}`);
      // Pasted into a shell: interpolate only an 8-4-4-4-12 hex id.
      const threadIdIsUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      if (thread && threadIdIsUuid) {
        emitLine(`${c.dim}Read: spacemolt forum get_thread ${id}${c.reset}`);
      } else if (thread) {
        emitLine(`${c.dim}Read the saved post with forum get_thread using the Thread ID above.${c.reset}`);
      } else if (reply) {
        emitLine(`${c.dim}Read the saved reply with forum get_thread on the parent thread.${c.reset}`);
      }
      return true;
    },
    { commands: ['forum_edit_thread', 'forum_edit_reply'] },
  ),

  formatter(
    (r) => {
      if (r.content === undefined && !Array.isArray(r.guides)) return false;
      if (Array.isArray(r.guides)) {
        printCompactTable('Guides', r.guides.filter(isRecord), [
          ['Guide', ['guide', 'id', 'name']],
          ['Title', ['title']],
          ['Summary', ['summary', 'description']],
        ]);
      }
      if (r.content !== undefined) {
        emitLine(`\n${c.bright}=== Guide: ${r.guide ?? 'Guide'} ===${c.reset}`);
        emitOptionalLine('Server version', r.server_version);
        emitBody('Content', r.content);
      }
      if (r.content === undefined) emitOptionalLine('Server version', r.server_version);
      if (r.hint) emitLine(`\n${c.dim}${r.hint}${c.reset}`);
      return true;
    },
    { commands: ['get_guide'] },
  ),

  formatter(
    (r) => {
      if (!Array.isArray(r.entries)) return false;
      const category = r.category || 'all';
      const rows = r.entries.filter(isRecord).map((entry) => {
        const data = isRecord(entry.data) ? entry.data : undefined;
        const scalarFrom = (key: string): unknown => (hasAnyField([entry], [key]) ? entry[key] : data?.[key]);
        const crewRecruited = scalarFrom('crew_recruited');
        const crewTreated = scalarFrom('crew_treated');
        const marinesRecruited = scalarFrom('marines_recruited');
        const marinesTreated = scalarFrom('marines_treated');
        const insuranceVoided = scalarFrom('insurance_voided');
        const username = scalarFrom('username');
        const playerId = scalarFrom('player_id');
        const fuelAmount = scalarFrom('fuel') ?? scalarFrom('faction_fuel') ?? scalarFrom('ally_fuel');
        // shortfall is a generic key; only shipping.claim_paid lifts it
        const eventType = identifierText(entry.event_type) ?? identifierText(entry.type);
        const claimPaid = eventType === 'shipping.claim_paid';
        const stationPaid = claimPaid ? scalarFrom('station_paid') : undefined;
        const claimShortfall = claimPaid ? scalarFrom('shortfall') : undefined;
        const stationPaidDisplay = formatActionLogCredits(stationPaid);
        const shortfallDisplay = formatActionLogCredits(claimShortfall);
        // credits_earned is a generic key; only combat.pirate_destroyed lifts it
        const pirateDestroyed = eventType === 'combat.pirate_destroyed';
        const creditsEarned = pirateDestroyed ? scalarFrom('credits_earned') : undefined;
        const creditsDisplay = formatActionLogCredits(creditsEarned);
        // escrow_credits and refunded_credits are generic keys.
        // Refunded is crafting.completed, crafting.cancelled, and trading.escrow_refunded only.
        // An omitted key is not 0. Do not read labor, fee, materials, or the summary.
        const craftingQueued = eventType === 'crafting.queued';
        const refundedEvent =
          eventType === 'crafting.completed' ||
          eventType === 'crafting.cancelled' ||
          eventType === 'trading.escrow_refunded';
        const escrowDisplay = craftingQueued ? formatActionLogCredits(scalarFrom('escrow_credits')) : undefined;
        const refundedDisplay = refundedEvent ? formatActionLogCredits(scalarFrom('refunded_credits')) : undefined;
        // credits_owed, missed_cycles, grace_cycles, and facilities_behind are generic
        // keys; only the two rent-warning event types lift them.
        const rentWarning = eventType === 'other.rent_warning' || eventType === 'faction.rent_warning';
        const owedDisplay = rentWarning ? formatActionLogCredits(scalarFrom('credits_owed')) : undefined;
        const missedDisplay = rentWarning ? formatActionLogGroupedInteger(scalarFrom('missed_cycles')) : undefined;
        const graceDisplay = rentWarning ? formatActionLogGroupedInteger(scalarFrom('grace_cycles')) : undefined;
        const facilitiesDisplay = rentWarning
          ? formatActionLogGroupedInteger(scalarFrom('facilities_behind'))
          : undefined;
        const missionCompleted = eventType === 'mission.completed';
        const directSuppliedDisplay = missionCompleted ? formatYesBlank(scalarFrom('direct_supplied')) : undefined;
        // requested is an extra boolean; only salvage.ship_recovered lifts it. No fee column.
        const shipRecovered = eventType === 'salvage.ship_recovered';
        const requestedDisplay = shipRecovered ? formatYesNo(scalarFrom('requested')) : undefined;
        // Only combat.customs_inspection. Bounty is not Credits. customs_seizure adds no columns.
        const customsInspection = eventType === 'combat.customs_inspection';
        const customsBountyDisplay = customsInspection ? noteIntegerText(scalarFrom('bounty')) : undefined;
        const customsOfficerDisplay = customsInspection
          ? formatActionLogSentScalar(scalarFrom('officer_name'))
          : undefined;
        const customsEmpireDisplay = customsInspection ? formatActionLogSentScalar(scalarFrom('empire_id')) : undefined;
        const customsSystemDisplay = customsInspection ? formatActionLogSentScalar(scalarFrom('system_id')) : undefined;
        // Mine columns only on the three named events. Damage is not Credits.
        // A missing poi_id stays blank. Do not treat it as cleared_by_empire or cleared_by_pirate.
        // Do not look up placer_id or module_instance_id.
        const minePlaced = eventType === 'combat.mine_placed';
        const mineClear = eventType === 'combat.mine_clear';
        const mineLost = eventType === 'combat.mine_lost';
        const minesDisplay = minePlaced || mineLost ? formatActionLogFiniteInteger(scalarFrom('mines')) : undefined;
        const moduleDisplay = minePlaced ? nonBlankSent(scalarFrom('module_instance_id')) : undefined;
        const roundsDisplay = minePlaced ? formatActionLogFiniteInteger(scalarFrom('rounds_remaining')) : undefined;
        const outcomeDisplay =
          customsInspection || mineClear ? formatActionLogSentScalar(scalarFrom('outcome')) : undefined;
        const placerDisplay = mineClear ? nonBlankSent(scalarFrom('placer_id')) : undefined;
        const damageDisplay = mineClear ? formatActionLogFiniteInteger(scalarFrom('damage')) : undefined;
        const reasonDisplay = mineLost ? formatActionLogSentScalar(scalarFrom('reason')) : undefined;
        const poiDisplay =
          customsInspection || minePlaced || mineClear || mineLost
            ? formatActionLogSentScalar(scalarFrom('poi_id'))
            : undefined;
        const exchangeFill = eventType === 'trading.exchange_fill';
        const orderDisplay = exchangeFill ? formatActionLogOrderId(scalarFrom('order_id')) : undefined;
        const itemIdDisplay = formatActionLogOrderId(scalarFrom('item_id'));
        const quantityDisplay = formatActionLogQuantity(scalarFrom('quantity'));
        const row: Record<string, unknown> = {
          ...entry,
          timestamp_preview: formatTimestampPreview(entry.created_at ?? entry.timestamp),
          category: entry.category ?? category,
          commission_id: identifierText(entry.commission_id) ?? identifierText(data?.commission_id),
          ship_id: identifierText(entry.ship_id) ?? identifierText(data?.ship_id),
          job_id: identifierText(entry.job_id) ?? identifierText(data?.job_id),
          mode: scalarFrom('mode'),
          runs: scalarFrom('runs'),
          venue: scalarFrom('venue'),
          storage: scalarFrom('storage'),
          crew_recruited: crewRecruited,
          marines_recruited: marinesRecruited,
          crew_treated: crewTreated,
          marines_treated: marinesTreated,
          cost: scalarFrom('cost'),
          base_id: scalarFrom('base_id'),
          base_name: scalarFrom('base_name'),
          source: scalarFrom('source'),
          insurance_voided: insuranceVoided,
          ship_class: scalarFrom('ship_class'),
          crew_display: formatNumber(crewRecruited) ?? formatNumber(crewTreated),
          marines_display: formatNumber(marinesRecruited) ?? formatNumber(marinesTreated),
          base_display: identifierText(scalarFrom('base_name')) ?? identifierText(scalarFrom('base_id')),
          insurance_voided_display: formatYesNo(insuranceVoided),
          cost_display: formatCredits(scalarFrom('cost')) ?? formatNumber(scalarFrom('cost')),
          pilot_display: formatActorIdentity(username, playerId),
          fuel_display: formatNumber(fuelAmount),
        };
        delete row.id_display;
        const idDisplay = formatActionLogIntegerDigits(entry.id);
        if (idDisplay !== undefined) row.id_display = idDisplay;
        if (stationPaidDisplay !== undefined) row.station_paid_display = stationPaidDisplay;
        if (shortfallDisplay !== undefined) row.shortfall_display = shortfallDisplay;
        if (creditsDisplay !== undefined) row.credits_display = creditsDisplay;
        if (escrowDisplay !== undefined) row.escrow_display = escrowDisplay;
        if (refundedDisplay !== undefined) row.refunded_display = refundedDisplay;
        if (owedDisplay !== undefined) row.owed_display = owedDisplay;
        if (missedDisplay !== undefined) row.missed_display = missedDisplay;
        if (graceDisplay !== undefined) row.grace_display = graceDisplay;
        if (facilitiesDisplay !== undefined) row.facilities_display = facilitiesDisplay;
        if (directSuppliedDisplay !== undefined) row.direct_supplied_display = directSuppliedDisplay;
        delete row.order_display;
        if (orderDisplay !== undefined) row.order_display = orderDisplay;
        delete row.item_id_display;
        delete row.quantity_display;
        if (itemIdDisplay !== undefined) row.item_id_display = itemIdDisplay;
        if (quantityDisplay !== undefined) row.quantity_display = quantityDisplay;
        delete row.requested_display;
        if (requestedDisplay !== undefined) row.requested_display = requestedDisplay;
        delete row.outcome_display;
        delete row.bounty_display;
        delete row.officer_display;
        delete row.empire_display;
        delete row.system_display;
        delete row.poi_display;
        delete row.mines_display;
        delete row.module_display;
        delete row.rounds_display;
        delete row.placer_display;
        delete row.damage_display;
        delete row.reason_display;
        if (minesDisplay !== undefined) row.mines_display = minesDisplay;
        if (moduleDisplay !== undefined) row.module_display = moduleDisplay;
        if (roundsDisplay !== undefined) row.rounds_display = roundsDisplay;
        if (outcomeDisplay !== undefined) row.outcome_display = outcomeDisplay;
        if (customsBountyDisplay !== undefined) row.bounty_display = customsBountyDisplay;
        if (customsOfficerDisplay !== undefined) row.officer_display = customsOfficerDisplay;
        if (customsEmpireDisplay !== undefined) row.empire_display = customsEmpireDisplay;
        if (customsSystemDisplay !== undefined) row.system_display = customsSystemDisplay;
        if (placerDisplay !== undefined) row.placer_display = placerDisplay;
        if (damageDisplay !== undefined) row.damage_display = damageDisplay;
        if (reasonDisplay !== undefined) row.reason_display = reasonDisplay;
        if (poiDisplay !== undefined) row.poi_display = poiDisplay;
        return row;
      });
      const columns: Array<[string, string[]]> = [];
      if (hasAnyField(rows, ['id_display'])) columns.push(['ID', ['id_display']]);
      columns.push(
        ['Timestamp', ['timestamp_preview', 'created_at', 'timestamp']],
        ['Summary', ['summary', 'message', 'description']],
        ['Category', ['category']],
      );
      if (hasAnyField(rows, ['event_type', 'type'])) columns.push(['Event', ['event_type', 'type']]);
      if (hasAnyField(rows, ['pilot_display'])) columns.push(['Pilot', ['pilot_display']]);
      if (hasAnyField(rows, ['commission_id'])) columns.push(['Commission', ['commission_id']]);
      if (hasAnyField(rows, ['ship_id'])) columns.push(['Ship', ['ship_id']]);
      if (hasAnyField(rows, ['ship_class'])) columns.push(['Class', ['ship_class']]);
      if (hasAnyField(rows, ['job_id'])) columns.push(['Job', ['job_id']]);
      if (hasAnyField(rows, ['mode'])) columns.push(['Mode', ['mode']]);
      if (hasAnyField(rows, ['runs'])) columns.push(['Runs', ['runs']]);
      if (hasAnyField(rows, ['venue'])) columns.push(['Venue', ['venue']]);
      if (hasAnyField(rows, ['storage'])) columns.push(['Storage', ['storage']]);
      if (hasAnyField(rows, ['crew_display', 'crew_recruited', 'crew_treated'])) {
        columns.push(['Crew', ['crew_display', 'crew_recruited', 'crew_treated']]);
      }
      if (hasAnyField(rows, ['marines_display', 'marines_recruited', 'marines_treated'])) {
        columns.push(['Marines', ['marines_display', 'marines_recruited', 'marines_treated']]);
      }
      if (hasAnyField(rows, ['cost_display', 'cost'])) columns.push(['Cost', ['cost_display', 'cost']]);
      if (hasAnyField(rows, ['station_paid_display'])) columns.push(['Station paid', ['station_paid_display']]);
      if (hasAnyField(rows, ['shortfall_display'])) columns.push(['Shortfall', ['shortfall_display']]);
      if (hasAnyField(rows, ['credits_display'])) columns.push(['Credits', ['credits_display']]);
      if (hasAnyField(rows, ['escrow_display'])) columns.push(['Escrow', ['escrow_display']]);
      if (hasAnyField(rows, ['refunded_display'])) columns.push(['Refunded', ['refunded_display']]);
      if (hasAnyField(rows, ['owed_display'])) columns.push(['Owed', ['owed_display']]);
      if (hasAnyField(rows, ['missed_display'])) columns.push(['Missed', ['missed_display']]);
      if (hasAnyField(rows, ['grace_display'])) columns.push(['Grace', ['grace_display']]);
      if (hasAnyField(rows, ['facilities_display'])) columns.push(['Facilities', ['facilities_display']]);
      if (hasAnyField(rows, ['direct_supplied_display'])) {
        columns.push(['Direct supplied', ['direct_supplied_display']]);
      }
      if (hasAnyField(rows, ['order_display'])) {
        columns.push(['Order', ['order_display']]);
      }
      if (hasAnyField(rows, ['base_display', 'base_name', 'base_id'])) {
        columns.push(['Base', ['base_display', 'base_name', 'base_id']]);
      }
      if (hasAnyField(rows, ['fuel_display'])) columns.push(['Fuel', ['fuel_display']]);
      if (hasAnyField(rows, ['source'])) columns.push(['Source', ['source']]);
      if (hasAnyField(rows, ['insurance_voided_display', 'insurance_voided'])) {
        columns.push(['Insurance', ['insurance_voided_display', 'insurance_voided']]);
      }
      if (hasAnyField(rows, ['item_id_display'])) columns.push(['Item ID', ['item_id_display']]);
      if (hasAnyField(rows, ['quantity_display'])) columns.push(['Quantity', ['quantity_display']]);
      if (hasAnyField(rows, ['requested_display'])) columns.push(['Requested', ['requested_display']]);
      if (hasAnyField(rows, ['mines_display'])) columns.push(['Mines', ['mines_display']]);
      if (hasAnyField(rows, ['module_display'])) columns.push(['Module', ['module_display']]);
      if (hasAnyField(rows, ['rounds_display'])) columns.push(['Rounds', ['rounds_display']]);
      if (hasAnyField(rows, ['outcome_display'])) columns.push(['Outcome', ['outcome_display']]);
      if (hasAnyField(rows, ['bounty_display'])) columns.push(['Bounty', ['bounty_display']]);
      if (hasAnyField(rows, ['officer_display'])) columns.push(['Officer', ['officer_display']]);
      if (hasAnyField(rows, ['empire_display'])) columns.push(['Empire', ['empire_display']]);
      if (hasAnyField(rows, ['system_display'])) columns.push(['System', ['system_display']]);
      if (hasAnyField(rows, ['placer_display'])) columns.push(['Placer', ['placer_display']]);
      if (hasAnyField(rows, ['damage_display'])) columns.push(['Damage', ['damage_display']]);
      if (hasAnyField(rows, ['reason_display'])) columns.push(['Reason', ['reason_display']]);
      if (hasAnyField(rows, ['poi_display'])) columns.push(['POI', ['poi_display']]);
      emitLine(`${c.dim}category ${category}${c.reset}`);
      printCompactTable('Entries', rows, columns, { maxCellWidth: 80 });
      if (r.has_more) emitLine(`${c.dim}More entries available.${c.reset}`);
      const nextSinceId = r.next_since_id;
      const nextCursor = typeof nextSinceId === 'string' ? undefined : formatActionLogIntegerDigits(nextSinceId);
      if (nextCursor !== undefined && !nextCursor.startsWith('-')) {
        emitLine(`${c.dim}Next since_id: ${nextCursor}${c.reset}`);
      }
      return true;
    },
    { commands: ['get_action_log'] },
  ),

  formatter(
    (r) => {
      if (!r.id || !r.name || !r.tag || r.leader_username === undefined || r.member_count === undefined) return false;
      const title = `${r.name} [${r.tag}]`;
      emitLine(`\n${c.bright}=== Faction: ${title} ===${c.reset}`);
      emitLine(`ID: ${r.id}`);
      emitLine(`Leader: ${r.leader_username}`);
      emitLine(`Members: ${r.member_count}`);
      emitFactionMemberPage(r);
      if (r.owned_bases !== undefined) emitLine(`Owned Stations: ${r.owned_bases}`);
      if (r.treasury !== undefined) emitLine(`Treasury: ${r.treasury}`);
      if (typeof r.description === 'string' && r.description) emitLine(`Description: ${r.description}`);
      if (typeof r.charter === 'string' && r.charter) emitLine(`Charter: ${r.charter}`);
      const denyDocking = formatYesNo(r.deny_docking_unpaid_fines);
      if (denyDocking !== undefined) emitLine(`Deny docking for unpaid fines: ${denyDocking}`);
      emitRecruitmentUpkeep(r.recruitment_upkeep);

      emitFactionRelationFlags(r);
      emitFactionRelationTable('Allies', r.allies);
      emitFactionRelationTable('Enemies', r.enemies);

      const facilities = firstArray(r, ['facilities']);
      if (facilities) {
        printCompactTable('Faction Facilities', facilities, [
          ['Name', ['name', 'type_name', 'facility_type', 'type']],
          ['ID', ['facility_id', 'id']],
          ['Station', ['base_id', 'base_name']],
          ['Service', ['faction_service']],
          ['Active', ['active', 'enabled', 'status']],
        ]);
      }
      emitFactionFuelBunkers(r.fuel_bunkers);
      emitFactionFuelTotals(r);
      emitRentSummary('Faction rent bill', 'Faction arrears', r.faction_rent);
      if (isRecord(r.mobile_base)) emitMobileBaseSnapshot(r.mobile_base, 'info');
      if (isRecord(r.mobile_base_commission)) emitMobileBaseCommission(r.mobile_base_commission);
      emitFactionShipLicenses(r.ship_licenses);
      emitFactionWars(r.wars);
      return true;
    },
    { commands: ['faction_info'] },
  ),

  formatter(
    (r) => {
      if (!isFactionMobileBaseSnapshot(r)) return false;
      emitMobileBaseSnapshot(r, 'snapshot');
      return true;
    },
    {
      commands: [
        'faction_get_mobile_base',
        'faction_move_mobile_base',
        'faction_jump_mobile_base',
        'faction_cancel_mobile_base_jump',
      ],
    },
  ),

  formatter(
    (r) => {
      if (typeof r.decommissioned !== 'boolean' || typeof r.message !== 'string') return false;
      emitLine(`\n${c.bright}=== Mobile Base Decommissioned ===${c.reset}`);
      emitLine(`Decommissioned: ${formatYesNo(r.decommissioned)}`);
      emitLine(r.message);
      return true;
    },
    { commands: ['faction_decommission_mobile_base'] },
  ),

  // Public faction profile (GET /api/factions/{tag})
  formatter(
    (r, command) => {
      if (!commandNameEquals(command, 'faction_profile')) return false;
      if (typeof r.name !== 'string' || typeof r.tag !== 'string') return false;

      const title = `${r.name} [${r.tag}]`;
      emitLine(`\n${c.bright}=== Public Faction Profile ===${c.reset}`);
      emitLine(`Name: ${c.bright}${title}${c.reset}`);
      if (r.id !== undefined) emitLine(`ID: ${r.id}`);
      if (r.leader !== undefined) emitLine(`Leader: ${r.leader}`);
      if (r.founder !== undefined) emitLine(`Founder: ${r.founder}`);
      if (r.member_count !== undefined) emitLine(`Members: ${formatNumber(r.member_count) ?? r.member_count}`);
      if (r.treasury !== undefined) emitLine(`Treasury: ${formatNumber(r.treasury) ?? r.treasury}`);
      if (r.primary_color !== undefined || r.secondary_color !== undefined) {
        emitLine(`Colors: ${r.primary_color ?? '—'} / ${r.secondary_color ?? '—'}`);
      }
      if (r.created_at !== undefined) emitLine(`Created: ${formatTimestampPreview(r.created_at) || r.created_at}`);
      if (typeof r.description === 'string' && r.description) emitLine(`Description: ${r.description}`);
      if (typeof r.charter === 'string' && r.charter) emitBody('Charter', r.charter);

      const members = firstArray(r, ['members']);
      if (members) {
        const rows = members.map((member) => ({
          ...member,
          joined_preview: formatTimestampPreview(member.joined_at),
        }));
        printCompactTable('Members', rows, [
          ['Username', ['username', 'name']],
          ['Role', ['role']],
          ['Joined', ['joined_preview', 'joined_at']],
        ]);
      }

      for (const [titleLabel, key] of [
        ['Allies', 'allies'],
        ['Enemies', 'enemies'],
        ['Wars', 'wars'],
      ] as const) {
        const list = firstArray(r, [key]);
        if (!list?.length) continue;
        printCompactTable(titleLabel, list, [
          ['Name', ['name', 'faction_name', 'tag']],
          ['Tag', ['tag']],
          ['ID', ['id', 'faction_id']],
        ]);
      }

      const stations = firstArray(r, ['stations']);
      if (stations?.length) {
        printCompactTable('Stations', stations, [
          ['Name', ['name', 'station_name']],
          ['ID', ['id', 'station_id', 'base_id']],
          ['System', ['system_name', 'system_id']],
        ]);
      }

      if (Array.isArray(r.titles) && r.titles.length) {
        emitLine(`\n${c.bright}Titles:${c.reset} ${r.titles.map(String).join(', ')}`);
      }
      if (Array.isArray(r.emblems) && r.emblems.length) {
        emitLine(`${c.bright}Emblems:${c.reset} ${r.emblems.map(String).join(', ')}`);
      }

      const ranks = Array.isArray(r.ranks) ? r.ranks.filter(isRecord) : [];
      if (ranks.length) {
        const rankRows = ranks.map((row) => ({
          ...row,
          value_display: typeof row.value === 'number' ? (formatNumber(row.value) ?? row.value) : row.value,
        }));
        printCompactTable('Leaderboard Ranks', rankRows, [
          ['Category', ['label', 'category']],
          ['Rank', ['rank']],
          ['Value', ['value_display', 'value']],
        ]);
      }

      if (isRecord(r.achievements)) {
        const a = r.achievements;
        emitLine(`\n${c.bright}Achievements:${c.reset}`);
        if (a.earned !== undefined || a.total !== undefined) {
          emitLine(`  Earned: ${a.earned ?? '?'}${a.total !== undefined ? ` / ${a.total}` : ''}`);
        }
        if (a.points !== undefined) emitLine(`  Points: ${formatNumber(a.points) ?? a.points}`);
      }

      return true;
    },
    { commands: ['faction_profile'] },
  ),

  formatter(
    (r) => {
      const invites = firstArray(r, ['invites']);
      if (!invites) return false;
      const rows = invites.map((invite) => ({
        ...invite,
        created_preview: formatTimestampPreview(invite.created_at ?? invite.invited_at ?? invite.timestamp),
      }));
      printCompactTable('Faction Invites', rows, [
        ['Faction', ['faction_name', 'name']],
        ['Tag', ['tag', 'faction_tag']],
        ['ID', ['faction_id', 'id']],
        ['Invited By', ['invited_by', 'sender', 'username']],
        ['Created', ['created_preview', 'created_at', 'invited_at', 'timestamp']],
      ]);
      return true;
    },
    { commands: ['faction_get_invites'] },
  ),

  formatter(
    (r, command) => {
      if (
        !commandNameEquals(command, 'faction_intel_status') &&
        !commandNameEquals(command, 'faction_trade_intel_status')
      ) {
        return false;
      }
      if (r.intel_level === undefined && r.coverage_pct === undefined) return false;
      const title = commandNameEquals(command, 'faction_trade_intel_status') ? 'Faction Trade Intel' : 'Faction Intel';
      emitLine(`\n${c.bright}=== ${title} Status ===${c.reset}`);
      emitOptionalLine('Intel Level', r.intel_level);
      emitOptionalLine('Coverage', r.coverage_pct === undefined ? undefined : `${r.coverage_pct}%`);
      emitOptionalLine('Systems Known', r.systems_known);
      emitOptionalLine('POIs Known', r.pois_known);
      emitOptionalLine('Stations Known', r.stations_known);
      emitOptionalLine('Items Tracked', r.items_tracked);
      emitOptionalLine('Total Systems', r.total_systems);
      emitOptionalLine('Total Stations', r.total_stations);
      emitOptionalLine('Contributors', r.contributors);
      emitOptionalLine('Top Contributor', r.top_contributor);
      if (!Array.isArray(r.top_contributions)) emitOptionalLine('Top Contributions', r.top_contributions);
      emitOptionalLine('Most Recent Tick', r.most_recent_tick);
      const contributions = firstArray(r, ['top_contributions']);
      if (contributions) {
        printCompactTable('Top Contributions', contributions, [
          ['Contributor', ['contributor', 'username', 'player_id']],
          ['Count', ['count', 'contributions']],
        ]);
      }
      return true;
    },
    { commands: ['faction_intel_status', 'faction_trade_intel_status'] },
  ),

  namedFormatter(
    'faction_facility_owned',
    ['facilities'],
    (r) => {
      if (r.action !== 'faction_owned') return false;
      const facilities = firstArray(r, ['facilities']);
      if (!facilities) return false;

      const rows = facilities.map((facility) => {
        const formattedRent = formatCredits(facility.rent_per_cycle);
        return {
          ...facility,
          name_display: facilityDisplayName(facility),
          type_display: facilityTypeKey(facility),
          rent_display: formattedRent === undefined ? undefined : withPausedRentSuffix(formattedRent, facility),
          arrears_display: formatCredits(facility.arrears_owed),
          labor_display: formatCredits(facility.labor_per_run),
          damaged_display: formatYesNo(facility.damaged),
          building_display: formatYesNo(facility.under_construction),
          dismantling_display: formatYesNo(facility.dismantling),
          ticks_left_display: noteIntegerText(facility.ticks_until_complete),
          specialization_unavailable_display: facility.specialization_unavailable === true ? 'unavailable' : undefined,
        };
      });
      const columns: Array<[string, string[]]> = [
        ['Name', ['name_display']],
        ['Type', ['type_display']],
        ['ID', ['facility_id', 'id']],
        ['Station', ['base_name', 'base_id']],
      ];
      // Schema FacilityResponse.2 facilities do not declare active/idle_reason;
      // still render them when a live payload includes them.
      if (hasAnyField(rows, ['active', 'status'])) {
        columns.push(['Active', ['active', 'status']]);
      }
      columns.push(['System', ['system_id']]);
      if (hasAnyField(rows, ['damaged', 'damaged_display'])) {
        columns.push(['Damaged', ['damaged_display', 'damaged']]);
      }
      if (hasAnyField(rows, ['under_construction', 'building_display'])) {
        columns.push(['Building', ['building_display', 'under_construction']]);
      }
      if (hasAnyField(rows, ['ticks_left_display'])) {
        columns.push(['Ticks left', ['ticks_left_display']]);
      }
      if (hasAnyField(rows, ['dismantling', 'dismantling_display'])) {
        columns.push(['Dismantling', ['dismantling_display', 'dismantling']]);
      }
      if (hasAnyField(rows, ['specialization_unavailable_display'])) {
        columns.push(['Unavailable', ['specialization_unavailable_display']]);
      }
      columns.push(
        ['Rent', ['rent_display', 'rent_per_cycle']],
        ['Missed', ['missed_rent_cycles']],
        ['Arrears', ['arrears_display', 'arrears_owed']],
        ['Labor/run', ['labor_display', 'labor_per_run']],
      );
      if (hasAnyField(rows, ['idle_reason'])) {
        columns.push(['Idle', ['idle_reason']]);
      }
      printCompactTable('Faction Facilities', rows, columns);

      emitFacilityRentSummaries(r);
      if (typeof r.hint === 'string' && r.hint) emitLine(r.hint);
      return true;
    },
    { commands: ['faction_facility_owned'], shapeFallback: true },
  ),

  // FacilityFactionListResponse (faction_list action) — custom columns only; do not call facilityColumns.
  namedFormatter(
    'faction_facility_list',
    ['faction_facilities'],
    (r, command) => {
      if (command && !commandNameEquals(command, 'faction_facility_list')) return false;
      if (r.action !== undefined && r.action !== 'faction_list') return false;

      const facilities = firstArray(r, ['faction_facilities']);
      if (!facilities) return false;
      if (Array.isArray(r.station_facilities) || Array.isArray(r.player_facilities)) return false;

      emitOptionalLine('Faction', r.faction_id);
      const tableTitle = r.base_id ? `Faction Facilities at ${r.base_id}` : 'Faction Facilities';

      const rows = facilities.map((facility) => {
        const formattedRent = formatCredits(facility.rent_per_cycle);
        return {
          ...facility,
          name_display: facilityDisplayName(facility),
          type_display: facilityTypeKey(facility),
          rent_display: formattedRent === undefined ? undefined : withPausedRentSuffix(formattedRent, facility),
          damaged_display: formatYesNo(facility.damaged),
          fee_display: formatCredits(facility.rental_fee_per_run),
          specialization_unavailable_display: facility.specialization_unavailable === true ? 'unavailable' : undefined,
        };
      });

      const columns: Array<[string, string[]]> = [
        ['Name', ['name_display']],
        ['Type', ['type_display', 'type']],
        ['ID', ['facility_id', 'id']],
        ['Level', ['level']],
        ['Status', ['status']],
      ];
      if (hasAnyField(rows, ['specialization_unavailable_display'])) {
        columns.push(['Unavailable', ['specialization_unavailable_display']]);
      }
      if (hasAnyField(rows, ['damaged', 'damaged_display'])) {
        columns.push(['Damaged', ['damaged_display', 'damaged']]);
      }
      if (hasAnyField(rows, ['ticks_until_complete'])) {
        columns.push(['Building', ['ticks_until_complete']]);
      }
      if (hasAnyField(rows, ['repair_complete_tick'])) {
        columns.push(['Repair Tick', ['repair_complete_tick']]);
      }
      columns.push(['Service', ['faction_service']]);
      columns.push(['Rent', ['rent_display', 'rent_per_cycle']]);
      // Key presence, including an explicit 0. Do not treat an omitted key as 0.
      if (facilities.some((facility) => rowSendsMissedRent(facility))) {
        columns.push(['Missed', ['missed_rent_cycles']]);
      }
      if (hasAnyField(rows, ['capacity'])) {
        columns.push(['Capacity', ['capacity']]);
      }
      if (hasAnyField(rows, ['fee_display', 'rental_fee_per_run'])) {
        columns.push(['Fee/run', ['fee_display', 'rental_fee_per_run']]);
      }

      printCompactTable(tableTitle, rows, columns);

      if (isRecord(r.faction_storage)) {
        const s = r.faction_storage;
        const parts: string[] = [];
        if (s.credits !== undefined) parts.push(`${formatNumber(s.credits) ?? s.credits}cr`);
        if (s.item_types !== undefined) parts.push(`${s.item_types} types`);
        if (s.rooms !== undefined) parts.push(`${s.rooms} rooms`);
        if (parts.length) emitLine(`\nFaction storage: ${parts.join(', ')}`);
      }
      emitFacilityRentSummaries(r);
      if (typeof r.hint === 'string' && r.hint) emitLine(`\n${r.hint}`);
      return true;
    },
    { commands: ['faction_facility_list'], shapeFallback: false },
  ),

  // Facilities
  formatter(renderRanchStatus, {
    commands: ['facility_ranch_status'],
    suppressShapeFallbackOnDecline: true,
  }),
  formatter(renderRanchSetCull, {
    commands: ['facility_ranch_set_cull'],
    suppressShapeFallbackOnDecline: true,
  }),

  namedFormatter(
    'facilities',
    ['facilities'],
    (r, command) => {
      const facilities = firstArray(r, ['facilities', 'facility_types', 'upgrades']);
      if (!facilities) return false;
      const rows = facilityRows(facilities);
      printCompactTable(
        'Facilities',
        rows,
        facilityColumns(rows, {
          includeType: commandNameEquals(command, 'facility_owned'),
          averageBurn: commandNameEquals(command, 'facility_list'),
        }),
      );
      if (commandNameEquals(command, 'facility_owned')) {
        emitFacilityRentSummaries(r);
        if (typeof r.hint === 'string' && r.hint) emitLine(r.hint);
      }
      return true;
    },
    { commands: ['facility_list', 'facility_owned'], shapeFallback: true },
  ),

  namedFormatter(
    'facility_list',
    ['station_facilities', 'player_facilities', 'faction_facilities', 'public_facilities'],
    (r, command) => {
      const stationFacilities = firstArray(r, ['station_facilities']);
      const playerFacilities = firstArray(r, ['player_facilities']);
      const factionFacilities = firstArray(r, ['faction_facilities']);
      if (!stationFacilities || !playerFacilities || !factionFacilities) return false;

      const groups: Array<[string, Array<Record<string, unknown>> | undefined, boolean, 'zero' | 'present']> = [
        ['Station Facilities', stationFacilities, false, 'present'],
        ['Public Facilities', firstArray(r, ['public_facilities']), false, 'present'],
        ['Ally Facilities', firstArray(r, ['ally_facilities']), true, 'present'],
        ['Player Facilities', playerFacilities, false, 'zero'],
        ['Faction Facilities', factionFacilities, false, 'zero'],
      ];

      if (r.base_id) emitLine(`\n${c.bright}=== Facilities at ${r.base_id} ===${c.reset}`);
      emitStationPower(r.power);
      emitStationLifeSupport(r.life_support);
      emitStationConstruction(r.construction);
      emitStationServicePools(r.service_pools);
      for (const [title, rows, projectFee, missedRent] of groups) {
        if (!rows?.length) continue;
        const source = projectFee ? rows.map(projectAllyRentalFee) : rows;
        const rentRows = missedRent === 'zero' ? source.map(withOmittedMissedRentAsZero) : source;
        const displayRows = facilityRows(rentRows);
        printCompactTable(
          title,
          displayRows,
          facilityColumns(displayRows, { grouped: true, missedRent, averageBurn: true, bonus: true }),
        );
      }
      if (commandNameEquals(command, 'facility_list')) emitTenantFacilities(r.tenant_facilities);
      emitFacilityRentSummaries(r);
      return true;
    },
    { commands: ['facility_list'], shapeFallback: true },
  ),

  namedFormatter(
    'facility_upgrades',
    ['upgrades'],
    (r) => {
      const ups = firstArray(r, ['upgrades', 'faction_upgrades', 'locked_upgrades']);
      if (!ups || !Array.isArray(ups) || !ups.length) return false;
      const rows = ups.map((u: Record<string, unknown>) => {
        const to = isRecord(u.upgrade_to) ? u.upgrade_to : {};
        return {
          ...u,
          current: u.current_level,
          target_name: to.name ?? to.type_id ?? to.level,
          target_level: to.level,
          cost: to.build_cost,
          time: to.build_time,
          labor: to.labor_cost,
          average_burn_display: formatMaintenanceAverageBurn(to.maintenance_average_burn_per_cycle),
        };
      });
      const columns: Array<[string, string[]]> = [
        ['Current', ['current_level', 'current']],
        ['To', ['target_name', 'upgrade_to.name', 'name']],
        ['Cost', ['cost', 'build_cost']],
        ['Ticks', ['time', 'build_time']],
        ['Labor', ['labor', 'labor_cost']],
        ['Requires', ['requires']],
      ];
      if (hasAnyField(rows, ['average_burn_display'])) columns.push(['Avg burn', ['average_burn_display']]);
      printCompactTable('Available Upgrades', rows, columns);
      const hint = r.hint ?? r.faction_upgrade_hint;
      if (hint) emitLine(`\n${hint}`);
      return true;
    },
    { commands: ['facility_upgrades'], shapeFallback: true },
  ),

  namedFormatter(
    'facility_types',
    ['categories', 'total'],
    (r) => {
      if (r.kind === 'detail') {
        const action = r.action;
        if (typeof action === 'string' && action && action !== 'types') return false;
        return emitFacilityTypeDetail(r);
      }

      if (r.kind === 'list') return emitFacilityTypeList(r);
      if (r.kind !== undefined && r.kind !== 'discovery') return false;
      if (!isRecord(r.categories)) return false;
      const categories = Object.entries(r.categories).map(([category, raw]) => ({
        category,
        ...(isRecord(raw) ? raw : { description: String(raw) }),
      }));
      printCompactTable('Categories', categories, [
        ['Category', ['category']],
        ['Count', ['count']],
        ['Buildable', ['buildable']],
        ['Description', ['description']],
      ]);
      if (r.total !== undefined) emitLine(`\nTotal facility types: ${r.total}`);
      if (r.hint) emitLine(`\n${r.hint}`);
      return true;
    },
    { commands: ['facility_types'], shapeFallback: true },
  ),

  namedFormatter(
    'fleet',
    ['fleet'],
    (r, command) => {
      // Shape fallback must require fleet-specific signals. A bare `members`
      // array is shared by public faction profiles (`faction profile`).
      const isFleetCommand = commandNameEquals(command, 'fleet_status');
      const fleet = isRecord(r.fleet)
        ? r.fleet
        : r.in_fleet !== undefined || r.fleet_id || (isFleetCommand && Array.isArray(r.members))
          ? r
          : undefined;
      if (!fleet) return false;
      emitLine(`\n${c.bright}=== Fleet ===${c.reset}`);
      emitLine(`ID: ${fleet.fleet_id || fleet.id || 'unknown'}`);
      if (fleet.leader || fleet.leader_name || fleet.leader_id) {
        emitLine(`Leader: ${fleet.leader || fleet.leader_name || fleet.leader_id}`);
      }
      if (fleet.is_leader !== undefined) {
        emitLine(`You are leader: ${formatYesNo(fleet.is_leader) ?? fleet.is_leader}`);
      }
      if (fleet.in_fleet === false) emitLine('In fleet: no');
      const members = (fleet.members || r.members) as Array<Record<string, unknown>> | undefined;
      if (fleet.max_size !== undefined) {
        const memberCount = Array.isArray(members) ? members.length : undefined;
        emitLine(memberCount === undefined ? `Size: ${fleet.max_size}` : `Size: ${memberCount}/${fleet.max_size}`);
      }
      const arenaOnlyLine = formatArenaOnlyFleetLine(fleet.arena_only);
      if (arenaOnlyLine) emitLine(arenaOnlyLine);
      if (Array.isArray(members)) {
        const rows = members.filter(isRecord).map((member) => {
          const ship = member.ship;
          const shipDisplay = isRecord(ship) ? ship.name || ship.class_name || ship.class_id || ship.id : ship;
          const locationDisplay =
            member.system_name ||
            member.system_id ||
            member.current_system ||
            member.poi_name ||
            member.poi_id ||
            fleet.system_id ||
            fleet.poi_id;
          return {
            ...member,
            ship_display: shipDisplay,
            location_display: locationDisplay,
            passenger_display: formatYesNo(member.passenger),
          };
        });
        const memberColumns: Array<[string, string[]]> = [
          ['Name', ['username', 'name', 'player_name']],
          ['ID', ['player_id', 'id']],
          ['Ship', ['ship_display', 'ship_class', 'ship_name']],
          ['Location', ['location_display', 'system_name', 'current_system', 'poi_name', 'current_poi']],
          ['Status', ['status', 'state']],
        ];
        if (hasAnyField(rows, ['passenger_display', 'passenger'])) {
          memberColumns.push(['Passenger', ['passenger_display', 'passenger']]);
        }
        if (hasAnyField(rows, ['riding_ship_id'])) {
          memberColumns.push(['Riding', ['riding_ship_id']]);
        }
        printCompactTable('Members', rows, memberColumns);
      }
      const invites = (fleet.invites || r.invites) as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(invites) && invites.length > 0) {
        printCompactTable('Pending Invites', invites.filter(isRecord), [
          ['Name', ['username', 'name', 'player_name']],
          ['ID', ['player_id', 'id']],
        ]);
      }
      return true;
    },
    { commands: ['fleet_status'], shapeFallback: true },
  ),

  namedFormatter(
    'battle_status',
    ['battle', 'battle_id', 'combat_state', 'participants', 'boarding'],
    (r, command) => {
      if (command?.replace(/^v2_/, '') !== 'get_battle_status') return false;
      const battle = isRecord(r.battle) ? r.battle : r;
      const participants = (battle.participants || r.participants) as Array<Record<string, unknown>> | undefined;
      if (!battle.battle_id && !battle.id && !battle.status && !battle.phase && !Array.isArray(participants)) {
        return false;
      }
      emitLine(`\n${c.bright}=== Battle ===${c.reset}`);
      emitLine(`ID: ${battle.battle_id || battle.id || 'unknown'}`);
      if (battle.system_id) emitLine(`System: ${battle.system_id}`);
      if (battle.is_participant !== undefined)
        emitLine(`Participant: ${formatYesNo(battle.is_participant) ?? battle.is_participant}`);
      if (battle.status || battle.phase) emitLine(`Status: ${battle.status || battle.phase}`);
      if (battle.range_band || battle.range) emitLine(`Range: ${battle.range_band || battle.range}`);
      if (battle.tick_duration !== undefined) emitLine(`Tick Duration: ${battle.tick_duration}`);
      emitBattleCombatState(battle.combat_state);
      const sides = (battle.sides || r.sides) as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(sides)) {
        printCompactTable('Sides', sides.filter(isRecord), [
          ['Side', ['side_id']],
          ['Faction', ['faction_tag', 'faction_name', 'faction_id']],
          ['Players', ['player_count']],
        ]);
      }
      if (Array.isArray(participants)) {
        const rows = battleParticipantRows(participants);
        printCompactTable('Participants', rows, battleParticipantColumns(rows));
      }
      emitBoardingStatusTable(battle, r);
      return true;
    },
    { commands: ['get_battle_status'] },
  ),

  // Battle summary (any battle by ID)
  formatter(
    (r) => {
      if (r.battle_id === undefined && r.outcome === undefined && r.total_damage === undefined) return false;
      if (!Array.isArray(r.sides) && r.participant_count === undefined && !Array.isArray(r.player_names)) {
        return false;
      }

      emitLine(`\n${c.bright}=== Battle Summary ===${c.reset}`);
      emitOptionalLine('ID', r.battle_id);
      if (r.system_name || r.system_id) {
        const system = r.system_name
          ? r.system_id
            ? `${r.system_name} (${r.system_id})`
            : r.system_name
          : r.system_id;
        emitOptionalLine('System', system);
      }
      emitNonBlankSentLine('Origin', r.origin_poi);
      emitNonBlankSentLine('Origin name', r.origin_poi_name);
      emitNonBlankSentLine('Origin type', r.origin_poi_type);
      emitOptionalLine('Status', r.status);
      emitOptionalLine('Category', r.category);
      const labels = battleLabels(battleRulesetFromCategory(r.category));
      if (labels.note) emitLine(labels.note);
      if (r.has_station !== undefined) {
        emitLine(`Has Station: ${formatYesNo(r.has_station) ?? r.has_station}`);
      }
      emitOptionalLine('Outcome', r.outcome);
      emitOptionalLine('Winning Side', formatWinningSide(r.winning_side));
      emitOptionalLine('Start Tick', r.start_tick);
      emitOptionalLine('Duration', r.duration_ticks === undefined ? undefined : `${r.duration_ticks} ticks`);
      emitOptionalLine('Participants', r.participant_count);
      emitOptionalLine('Total Damage', r.total_damage);
      emitOptionalLine(labels.shipsDestroyed, r.ships_destroyed);
      emitOptionalLine('Ships Captured', r.ships_captured);
      const captures = firstNonEmptyRecords(r.captures);
      if (captures) {
        const captureRows = captureIdentityRows(captures);
        printCompactTable('Captures', captureRows, captureTableColumns(false, captureRows));
      }
      if (Array.isArray(r.player_names) && r.player_names.length) {
        emitLine(`Players: ${r.player_names.join(', ')}`);
      }
      if (Array.isArray(r.destroyed_names) && r.destroyed_names.length) {
        emitLine(`${labels.destroyedNames}: ${r.destroyed_names.join(', ')}`);
      }
      if (isRecord(r.top_damage)) {
        emitLine(`Top Damage: ${r.top_damage.username ?? '?'} (${r.top_damage.damage ?? '?'})`);
      }
      const sides = firstArray(r, ['sides']);
      if (sides) {
        const rows = sides.map((side) => ({
          ...side,
          participants_display: Array.isArray(side.participants) ? side.participants.join(', ') : side.participants,
        }));
        printCompactTable('Sides', rows, [
          ['Side', ['side_id']],
          ['Faction', ['faction_tag', 'faction_id']],
          ['Participants', ['participants_display', 'participants']],
        ]);
      }
      return true;
    },
    { commands: ['get_battle_summary'] },
  ),

  formatter(
    (result, command) => {
      if (!commandNameEquals(command, 'list_battles')) return false;
      if (!('battles' in result) && !('has_more' in result) && !('total' in result)) return false;

      const rowCount = Array.isArray(result.battles) ? result.battles.length : 0;
      emitLine(listBattlesHeader(rowCount, result));
      if (rowCount === 0) {
        emitLine(typeof result.total === 'number' && result.total > 0 ? 'No battles on this page.' : 'No battles.');
        return true;
      }

      const battles = (result.battles as unknown[]).filter(isRecord);
      emitListedBattleTables(battles);
      const next = listBattlesNextLine(result, rowCount);
      if (next) emitLine(next);
      return true;
    },
    { commands: ['list_battles'] },
  ),

  formatter(
    (result, command) => {
      if (!commandNameEquals(command, 'battle_list')) return false;
      if (result.dry_run === true) return false;
      if (!('battles' in result) && !('has_more' in result) && !('total' in result)) return false;

      const rowCount = Array.isArray(result.battles) ? result.battles.length : 0;
      emitLine(battleListHeader(rowCount, result));
      if (Array.isArray(result.battles) && result.battles.length === 0) {
        emitLine('No battles on this page.');
      } else if (rowCount > 0) {
        emitListedBattleTables((result.battles as unknown[]).filter(isRecord));
      }
      const next = battleListNextLine(result);
      if (next) emitLine(next);
      return true;
    },
    { commands: ['battle_list'] },
  ),

  formatter(
    (result, command) => {
      if (!commandNameEquals(command, 'battle_subscribe')) return false;
      if (result.dry_run === true) return false;
      emitSentMessage(result);
      if (Array.isArray(result.active)) {
        const battles = result.active.filter(isRecord);
        if (result.active.length === 0) emitLine('No battles are in progress.');
        else emitListedBattleTables(battles);
        emitBattleFeedShips(battles);
      }
      return true;
    },
    { commands: ['battle_subscribe'] },
  ),

  formatter(
    (result, command) => {
      if (!commandNameEquals(command, 'battle_unsubscribe')) return false;
      if (result.dry_run === true) return false;
      emitSentMessage(result);
      return true;
    },
    { commands: ['battle_unsubscribe'] },
  ),

  formatter(
    (r) => {
      const entries = firstArray(r, ['entries']);
      if (!entries && r.total_ticks === undefined && r.has_more === undefined) return false;
      if (r.battle_id === undefined && !entries) return false;

      emitLine(`\n${c.bright}=== Battle Log ===${c.reset}`);
      emitOptionalLine('ID', r.battle_id);
      emitOptionalLine('Status', r.status);
      emitOptionalLine('Total Ticks', r.total_ticks);
      if (r.has_more !== undefined) emitLine(`Has More: ${formatYesNo(r.has_more) ?? r.has_more}`);
      if (entries?.some((entry) => isRecord(entry) && entry.private === true)) emitLine('Private: yes');
      const labels = battleLabels(battleRulesetFromLogEntries(entries ?? []));
      if (labels.note) emitLine(labels.note);

      if (entries) {
        const rows = entries.map((entry, index) => {
          const attacks = Array.isArray(entry.attacks) ? entry.attacks.filter(isRecord) : [];
          const nonMissAttacks = attacks.filter((attack) => attack.hit_success !== false);
          let damageSkipped = false;
          // Attack final_damage only. Detonated mines and artillery shells are not part of this total.
          const totalDamage = attacks.reduce((sum, attack) => {
            if (typeof attack.final_damage === 'bigint') {
              damageSkipped = true;
              return sum;
            }
            const dmg = typeof attack.final_damage === 'number' ? attack.final_damage : 0;
            return sum + dmg;
          }, 0);
          const hits = attacks.filter((attack) => attack.hit_success === true).length;
          const burns = Array.isArray(entry.burns) ? entry.burns.length : 0;
          const flees = Array.isArray(entry.flee) ? entry.flee.length : 0;
          const kills = Array.isArray(entry.kills) ? entry.kills.length : 0;
          return {
            tick: entry.tick ?? entry.battle_tick ?? index,
            attacks: attacks.length,
            hits,
            damage: damageSkipped ? undefined : totalDamage || undefined,
            shield: sumNumericField(nonMissAttacks, 'shield_damage'),
            hull: sumNumericField(nonMissAttacks, 'hull_damage'),
            burns: burns || undefined,
            flee: flees || undefined,
            kills: kills || undefined,
            boarding: eventCount(entry.boarding),
            zone_moves: eventCount(entry.zone_moves),
            captures: eventCount(entry.captures),
            casualties: eventCount(entry.personnel_casualties),
            mines: mineObjectCount(entry.mines),
            artillery: mineObjectCount(entry.artillery),
            ended: formatBattleEndedCell(entry.battle_ended),
          };
        });
        const tickColumns: Array<[string, string[]]> = [
          ['Tick', ['tick']],
          ['Attacks', ['attacks']],
          ['Hits', ['hits']],
          ['Damage', ['damage']],
        ];
        if (hasAnyField(rows, ['shield'])) tickColumns.push(['Shield', ['shield']]);
        if (hasAnyField(rows, ['hull'])) tickColumns.push(['Hull', ['hull']]);
        tickColumns.push(['Burns', ['burns']], ['Flee', ['flee']], [labels.killsColumn, ['kills']]);
        if (hasAnyField(rows, ['boarding'])) tickColumns.push(['Board', ['boarding']]);
        if (hasAnyField(rows, ['zone_moves'])) tickColumns.push(['Moves', ['zone_moves']]);
        if (hasAnyField(rows, ['captures'])) tickColumns.push(['Captures', ['captures']]);
        if (hasAnyField(rows, ['casualties'])) tickColumns.push(['Casualties', ['casualties']]);
        if (hasAnyField(rows, ['mines'])) tickColumns.push(['Mines', ['mines']]);
        if (hasAnyField(rows, ['artillery'])) tickColumns.push(['Artillery', ['artillery']]);
        tickColumns.push(['Ended', ['ended']]);
        printCompactTable('Ticks', rows, tickColumns);

        const hasAttacks = entries.some((entry) => Array.isArray(entry.attacks) && entry.attacks.length > 0);
        if (hasAttacks) {
          emitLine();
          emitLine(
            `${c.dim}Defense: incoming→shield resist→typed resist→flat/adaptive (S# T# F#). S/H = shield/hull. Trailing flags may truncate.${c.reset}`,
          );
          const attackRows = battleLogAttackRows(entries);
          const attackColumns: Array<[string, string[]]> = [
            ['Tick', ['tick']],
            ['From', ['from']],
            ['To', ['to']],
            ['Hit', ['hit']],
            ['S/H', ['shieldHull']],
          ];
          if (hasAnyField(attackRows, ['reflectedEnergy'])) attackColumns.push(['Reflected', ['reflectedEnergy']]);
          if (hasAnyField(attackRows, ['shockDamage'])) attackColumns.push(['Shock', ['shockDamage']]);
          attackColumns.push(['Defense', ['defense']]);
          printCompactTable('Attacks', attackRows, attackColumns, { maxCellWidth: 96 });
        }
        const mineRows = battleLogMineRows(entries);
        if (mineRows.length > 0) {
          printCompactTable(
            'Mines',
            mineRows,
            [
              ['Tick', ['tick']],
              ['Target', ['target']],
              ['Type', ['mine_type']],
              ['Damage', ['damage']],
              ['Damage type', ['damage_type']],
              ['Destroyed', ['destroyed']],
            ],
            { maxCellWidth: 96 },
          );
        }
        const gunRows = battleLogGunRows(entries);
        if (gunRows.length > 0) {
          printCompactTable(
            'Guns',
            gunRows,
            [
              ['Tick', ['tick']],
              ['Station', ['station']],
              ['Gun', ['gun']],
              ['Status', ['status']],
            ],
            { maxCellWidth: 96 },
          );
        }
        const artilleryRows = battleLogArtilleryRows(entries);
        if (artilleryRows.length > 0) {
          printCompactTable(
            'Artillery',
            artilleryRows,
            [
              ['Tick', ['tick']],
              ['Station', ['station']],
              ['Battery', ['battery']],
              ['Target', ['target']],
              ['Damage', ['damage']],
              ['Damage type', ['damage_type']],
              ['Hit', ['hit']],
              ['Destroyed', ['destroyed']],
            ],
            { maxCellWidth: 96 },
          );
        }
        const killRows = battleLogKillRows(entries);
        if (killRows.length > 0) {
          const killColumns: Array<[string, string[]]> = [
            ['Tick', ['tick']],
            ['Victim', ['victim']],
            ['Killer', ['killer']],
          ];
          if (hasAnyField(killRows, ['cause'])) killColumns.push(['Cause', ['cause']]);
          printCompactTable('Kills', killRows, killColumns, { maxCellWidth: 96 });
        }
        const regenRows = battleLogRegenRows(entries);
        if (regenRows.length > 0) {
          const regenColumns: Array<[string, string[]]> = [
            ['Tick', ['tick']],
            ['Player', ['player']],
            ['Shield regen', ['shield_regen']],
            ['Armor repair', ['armor_repair']],
            ['Shield before', ['shield_before']],
            ['Shield after', ['shield_after']],
            ['Hull before', ['hull_before']],
            ['Hull after', ['hull_after']],
          ];
          if (hasAnyField(regenRows, ['passive_repair'])) regenColumns.push(['Passive repair', ['passive_repair']]);
          if (hasAnyField(regenRows, ['remote_repair'])) regenColumns.push(['Remote repair', ['remote_repair']]);
          if (hasAnyField(regenRows, ['sources'])) regenColumns.push(['Sources', ['sources']]);
          printCompactTable('Regen', regenRows, regenColumns, { maxCellWidth: 96 });
        }
        emitBattleLogDetailTables(entries);
        const combatantRows = battleLogCombatantRows(entries).map(withIdentityDisplays);
        if (combatantRows.length) {
          const columns: Array<[string, string[]]> = [
            ['Name', ['username']],
            ['ID', ['player_id']],
            ['Side', ['side_id']],
          ];
          appendIdentityColumns(columns, combatantRows);
          printCompactTable('Combatants', combatantRows, columns);
        }
        for (const logEntry of entries) {
          emitRecoveredBattleSummary(logEntry);
        }
      }
      return true;
    },
    { commands: ['get_battle_log'] },
  ),

  namedFormatter(
    'faction_scan_poi',
    ['poi_id', 'scan_power', 'hops'],
    (r) => {
      emitLine(`\n${c.bright}=== Faction Scan ===${c.reset}`);
      if (!hasNativeScanIdentity(r)) return true;
      emitFactionScanPoi(r);
      return true;
    },
    { commands: ['faction_scan_poi'], suppressShapeFallbackOnDecline: true },
  ),
];
