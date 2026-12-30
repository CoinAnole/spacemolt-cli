import { catalogTruncationWarning } from '../catalog-pagination.ts';
import { stringifyApiJson } from '../json-number.ts';
import {
  catalogSkillTableColumns,
  classifyRecipeVenue,
  countRecipeVenues,
  emitCatalogFacilityBuild,
  emitCatalogItemDetail,
  emitCatalogShipDetail,
  emitCatalogSkillDetail,
  formatProducedByFacilities,
  formatProducedByFacilityIds,
  formatShipAvailability,
  joinStringIds,
  summarizeNamedItemQuantities as summarizeShipRequiredItems,
} from './catalog-detail.ts';
import { summarizeCatalogItemEffects } from './combat-effects.ts';
import { isAliasCopiedDumpKey } from './dock-state.ts';
import { emitFixerAccount } from './fixer.ts';
import { emitGiftGoodwill, giftGoodwillLines } from './gift-goodwill.ts';
import { emitGiftEntries } from './gifts.ts';
import {
  c,
  commandNameEquals,
  emitLine,
  emitPoiVisibleMines,
  emitSystemClaimsTable,
  finiteNumber,
  firstArray,
  formatFacilityMaintenanceUpkeep,
  formatFiniteNumberAsSent,
  formatHazardTypeSeverity,
  formatIntegerText,
  formatter,
  isRecord,
  printCompactTable,
  withPausedRentSuffix,
} from './helpers.ts';
import { emitJumpArrivalLawBlocks } from './local-laws.ts';

function inventoryCount(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'bigint') return formatIntegerText(value);
  return undefined;
}

function inventorySuffix(objective: Record<string, unknown>): string {
  const parts: string[] = [];
  const cargo = inventoryCount(objective.in_cargo);
  if (cargo !== undefined) parts.push(`cargo:${cargo}`);
  const storage = inventoryCount(objective.in_storage);
  if (storage !== undefined) parts.push(`storage:${storage}`);
  return parts.length ? ` ${parts.join(' ')}` : '';
}

function summarizeProgress(objective: Record<string, unknown>): string {
  const suffix = inventorySuffix(objective);
  const progress = objective.progress;
  if (isRecord(progress)) {
    const current = progress.current ?? progress.completed ?? progress.amount ?? progress.count ?? progress.progress;
    const target = progress.required ?? progress.target ?? progress.total ?? progress.quantity;
    if (current !== undefined && target !== undefined) return `${current}/${target}${suffix}`;
  }

  const current =
    objective.current ??
    objective.completed ??
    objective.amount ??
    objective.count ??
    objective.progress ??
    objective.delivered;
  const target =
    objective.required ?? objective.target_quantity ?? objective.target_count ?? objective.total ?? objective.quantity;
  if (current !== undefined && target !== undefined) return `${current}/${target}${suffix}`;
  if (typeof progress === 'string' || typeof progress === 'number' || typeof progress === 'boolean') {
    return `${progress}${suffix}`;
  }
  return suffix.trim();
}

// A blank counting-base string adds nothing. A non-blank string is printed as sent.
function sentNonBlankString(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

// JobView.target_angle is a whole number, including 0. A non-integer prints nothing.
function sentWholeInteger(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined;
  return Object.is(value, -0) ? '0' : String(value);
}

// Appended after the target slot. Neither string is labeled as an id.
function countingBaseTexts(objective: Record<string, unknown>): string[] {
  const name = sentNonBlankString(objective.target_base_name);
  const base = sentNonBlankString(objective.target_base);
  if (!name) return base ? [base] : [];
  if (!base || base === name) return [name];
  return [name, base];
}

function objectiveTarget(objective: Record<string, unknown>, countingBase: boolean): unknown {
  const head = objective.target ?? objective.target_name ?? objective.target_username ?? objective.target_player;
  const tail = objective.system_name ?? objective.item_name ?? objective.item_id ?? objective.target_player_id;
  // Board objectives keep target_base_name and target_base in the one target slot.
  if (!countingBase) return head ?? objective.target_base_name ?? objective.target_base ?? tail;
  return head ?? tail;
}

function summarizeObjective(objective: unknown, countingBase = false): string {
  if (!isRecord(objective)) return String(objective);
  const description = objective.description ?? objective.title ?? objective.type;
  const target = objectiveTarget(objective, countingBase);
  const baseTexts = countingBase ? countingBaseTexts(objective) : [];
  const parts = [
    description,
    isRecord(target) ? (target.name ?? target.id) : target,
    ...baseTexts,
    summarizeProgress(objective),
  ]
    .filter((part) => presentCount(part))
    .map(String);
  return parts.join(' ');
}

function objectivesSummary(objectives: unknown, countingBase = false): string {
  return Array.isArray(objectives)
    ? objectives
        .map((objective) => summarizeObjective(objective, countingBase))
        .filter(Boolean)
        .join('; ')
    : '';
}

function summarizeCommunityProgressMap(value: unknown): string {
  if (!isRecord(value)) return '';
  return Object.entries(value)
    .filter(([, entry]) => hasScalarValue({ entry }, ['entry']))
    .map(([item, entry]) => `${item}: ${entry}`)
    .join(', ');
}

function summarizeCommunityStatus(mission: Record<string, unknown>): string {
  if (mission.community === false) return '';
  const parts: string[] = [];
  if (typeof mission.community_percent === 'number' && Number.isFinite(mission.community_percent)) {
    parts.push(`${mission.community_percent}%`);
  }
  const progress = summarizeCommunityProgressMap(mission.community_progress);
  if (progress) parts.push(progress);
  if (parts.length) return parts.join(' ');
  if (mission.community === true) return 'yes';
  return '';
}

// Omitted piloting_xp is not 0. Print only a finite number or bigint.
function formatPilotingXp(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

function pilotingXpDisplay(rewards: unknown): string | undefined {
  if (!isRecord(rewards)) return undefined;
  return formatPilotingXp(rewards.piloting_xp);
}

function summarizeRewards(rewards: unknown): string {
  if (!isRecord(rewards)) return '';
  const parts: string[] = [];
  if (rewards.credits !== undefined && rewards.credits !== null && rewards.credits !== 0)
    parts.push(`${rewards.credits} cr`);
  if (isRecord(rewards.skill_xp)) {
    const xp = Object.entries(rewards.skill_xp)
      .filter(([, entry]) => entry !== undefined && entry !== null && entry !== '' && entry !== 0)
      .map(([key, entry]) => `${key} XP +${entry}`)
      .join(', ');
    if (xp) parts.push(xp);
  }
  if (isRecord(rewards.items)) {
    const items = Object.entries(rewards.items)
      .filter(([, quantity]) => quantity !== undefined && quantity !== null && quantity !== '' && quantity !== 0)
      .map(([item, quantity]) => `${item} x${quantity}`)
      .join(', ');
    if (items) parts.push(items);
  }
  if (rewards.reputation !== undefined && rewards.reputation !== null && rewards.reputation !== 0)
    parts.push(`rep +${rewards.reputation}`);
  if (rewards.pirate_rep !== undefined && rewards.pirate_rep !== null && rewards.pirate_rep !== 0) {
    const faction =
      typeof rewards.pirate_faction === 'string' && rewards.pirate_faction.trim() !== ''
        ? rewards.pirate_faction.trim()
        : '';
    const suffix = faction ? ` (${faction})` : '';
    parts.push(`pirate rep +${rewards.pirate_rep}${suffix}`);
  }
  const unlockRecipes = joinStringIds(rewards.unlock_recipes);
  if (unlockRecipes) parts.push(`unlock recipes ${unlockRecipes}`);
  return parts.join('; ');
}

function activeMissionRows(result: Record<string, unknown>): Array<Record<string, unknown>> | undefined {
  if (Array.isArray(result.active_missions)) return result.active_missions.filter(isRecord);
  if (Array.isArray(result.active)) return result.active.filter(isRecord);
  const missions = result.missions;
  if (Array.isArray(missions)) return missions.filter(isRecord);
  if (isRecord(missions) && Array.isArray(missions.active)) return missions.active.filter(isRecord);
  return undefined;
}

export function isV2MissionsEnvelope(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && Array.isArray(value.active);
}

function activeMissionCapacity(result: Record<string, unknown>, missionCount: number): string | undefined {
  const missions = result.missions;
  const maxMissions = isRecord(missions) ? missions.max_missions : result.max_missions;
  return maxMissions === undefined ? undefined : `${missionCount}/${maxMissions}`;
}

function issuedMissionText(mission: Record<string, unknown>): string | undefined {
  if (typeof mission.description !== 'string') return undefined;
  const text = mission.description.replace(/\s+/g, ' ').trim();
  return text || undefined;
}

function issuedMissionLabel(mission: Record<string, unknown>): string {
  const title =
    (typeof mission.title === 'string' && mission.title.trim()) ||
    (typeof mission.name === 'string' && mission.name.trim()) ||
    '';
  const id =
    missionPointerText(mission.mission_id) ||
    missionPointerText(mission.id) ||
    missionPointerText(mission.template_id) ||
    '';
  if (title && id) return `${title} (${id})`;
  return title || id || 'Mission';
}

export interface ActiveMissionProgressEntry {
  line: string;
  summary: string;
  completed: boolean;
}

export function activeMissionProgressEntries(missions: unknown): ActiveMissionProgressEntry[] {
  if (!isV2MissionsEnvelope(missions)) return [];
  const rows = activeMissionRows({ missions });
  if (!rows?.length) return [];
  return rows.map((mission) => {
    const summary = objectivesSummary(mission.objectives);
    const label = issuedMissionLabel(mission);
    const completed =
      Array.isArray(mission.objectives) &&
      mission.objectives.some((objective) => isRecord(objective) && objective.completed === true);
    return {
      line: summary ? `${label}: ${summary}` : label,
      summary,
      completed,
    };
  });
}

function playerPostedContractName(mission: Record<string, unknown>): string | undefined {
  if (typeof mission.faction_name !== 'string') return undefined;
  const name = mission.faction_name.replace(/\s+/g, ' ').trim();
  return name.length > 0 ? name : undefined;
}

function descriptionAlreadyPostsFaction(description: string, name: string): boolean {
  const haystack = description.replace(/\s+/g, ' ').trim().toLowerCase();
  const needle = `posted by: ${name.toLowerCase()}`;
  const boundary = new Set(['(', '[', '.', ',', ';', ':', '!', '?', "'", '"', '`']);
  let from = 0;
  while (from < haystack.length) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) return false;
    let index = at + needle.length;
    while (haystack[index] === ' ') index += 1;
    const next = haystack[index] ?? '';
    if (next === '' || boundary.has(next)) return true;
    from = at + 1;
  }
  return false;
}

function emitIssuedMissionText(missions: Array<Record<string, unknown>>, options?: { posters?: boolean }): void {
  const posters = options?.posters === true;
  const lines: string[] = [];
  for (const mission of missions) {
    const text = issuedMissionText(mission);
    const name = posters ? playerPostedContractName(mission) : undefined;
    const posterLine =
      name !== undefined && (text === undefined || !descriptionAlreadyPostsFaction(text, name))
        ? `Posted by: ${name} (player-posted contract)`
        : undefined;
    if (text === undefined && posterLine === undefined) continue;
    lines.push(text !== undefined ? `${issuedMissionLabel(mission)}: ${text}` : issuedMissionLabel(mission));
    if (posterLine !== undefined) lines.push(posterLine);
  }
  if (!lines.length) return;
  emitLine('');
  for (const line of lines) emitLine(line);
}

function formatCount(value: unknown): string | undefined {
  const text = formatIntegerText(value);
  if (text !== undefined) return text;
  const number = finiteNumber(value);
  if (number === undefined) return undefined;
  return number.toLocaleString();
}

function formatFactionRewardCredits(value: unknown): string | undefined {
  const amount = formatCount(value);
  if (amount === undefined) return undefined;
  return `${amount} cr`;
}

function countFromFieldOrArray(
  result: Record<string, unknown>,
  countField: string,
  arrayField: string,
): string | undefined {
  const count = formatCount(result[countField]);
  if (count !== undefined) return count;
  const value = result[arrayField];
  return Array.isArray(value) ? value.length.toLocaleString() : undefined;
}

function sumNumericRecord(value: unknown): number | undefined {
  if (!isRecord(value)) return undefined;
  let total = 0;
  let hasValue = false;
  for (const entry of Object.values(value)) {
    const number = finiteNumber(entry);
    if (number === undefined) continue;
    total += number;
    hasValue = true;
  }
  return hasValue ? total : undefined;
}

function emitDockSummaryLine(label: string, value: string | undefined, suffix = ''): void {
  if (value === undefined) return;
  emitLine(`${label}: ${value}${suffix}`);
}

function dockTradeFillFinite(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return formatIntegerText(value);
}

function dockTradeFillCredits(value: unknown): string | undefined {
  const text = dockTradeFillFinite(value);
  return text === undefined ? undefined : `${text}cr`;
}

function dockTradeFillItem(row: Record<string, unknown>): string | undefined {
  const name = sentNonBlankString(row.item_name);
  const id = sentNonBlankString(row.item_id);
  if (name !== undefined && id !== undefined && name !== id) return `${name} (${id})`;
  return name ?? id;
}

function dockTradeFillCounterparty(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

// Rows come from the trade_fills array only. total is not quantity * price.
function emitDockTradeFillRows(value: unknown): void {
  if (!Array.isArray(value) || value.length === 0) return;
  const rows: Array<Record<string, unknown>> = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    rows.push({
      type_display: sentNonBlankString(entry.type),
      item_display: dockTradeFillItem(entry),
      quantity_display: dockTradeFillFinite(entry.quantity),
      price_display: dockTradeFillCredits(entry.price_each),
      total_display: dockTradeFillCredits(entry.total),
      timestamp_display: sentNonBlankString(entry.timestamp),
      counterparty_display: dockTradeFillCounterparty(entry.counterparty),
    });
  }
  if (rows.length === 0) return;
  const columns: Array<[string, string[]]> = [
    ['Type', ['type_display']],
    ['Item', ['item_display']],
    ['Quantity', ['quantity_display']],
    ['Price', ['price_display']],
    ['Total', ['total_display']],
    ['Timestamp', ['timestamp_display']],
  ];
  if (rows.some((row) => row.counterparty_display !== undefined)) {
    columns.push(['Counterparty', ['counterparty_display']]);
  }
  printCompactTable('Trade fills', rows, columns, { maxCellWidth: Number.POSITIVE_INFINITY });
}

const GENERIC_LIST_KEYS = [
  'commands',
  'items',
  'missions',
  'factions',
  'systems',
  'agents',
  'invites',
  'guides',
  'facilities',
  'facility_types',
  'types',
  'ships',
  'orders',
  'notes',
  'threads',
  'results',
  'policies',
  'versions',
  'resources',
  'route',
  'citizenships',
  'empires',
  'petitions',
  'recent_decisions',
  'renounced',
  'rules',
] as const;

const GENERIC_LIST_COLUMNS: Array<[string, string[]]> = [
  ['Name', ['name', 'title', 'item_name', 'ship_name', 'class_name', 'type_name', 'leader_username', 'version']],
  [
    'ID',
    [
      'id',
      'item_id',
      'mission_id',
      'faction_id',
      'facility_id',
      'type_id',
      'ship_id',
      'order_id',
      'note_id',
      'thread_id',
      'system_id',
      'player_id',
      'base_id',
      'template_id',
      'policy_id',
      'listing_id',
      'drone_id',
      'wreck_id',
      'commission_id',
      'petition_id',
      'route_id',
      'empire_id',
      'citizenship_id',
      'grant_id',
      'version',
    ],
  ],
  ['Type', ['type', 'category', 'class_id', 'rarity', 'side', 'status']],
  ['Qty', ['quantity', 'remaining', 'count', 'member_count']],
  ['Value', ['price_each', 'price', 'base_value', 'difficulty', 'level', 'tier', 'size']],
  ['Owner', ['owner_name', 'seller_name', 'leader_username', 'empire', 'faction_tag']],
];

const GENERIC_LIST_COLUMNS_BY_KEY: Record<string, Array<[string, string[]]>> = {
  factions: [
    ['Name', ['name']],
    ['Tag', ['tag', 'faction_tag']],
    ['Members', ['member_count']],
    ['Leader', ['leader_username']],
    ['Stations', ['owned_bases']],
    ['ID', ['id', 'faction_id']],
  ],
  items: [
    ['Name', ['name', 'item_name']],
    ['ID', ['id', 'item_id']],
    ['Category', ['category', 'type']],
    ['Rarity', ['rarity']],
    ['Mining group', ['mining_group']],
    ['Value', ['base_value', 'price_each', 'price']],
    ['Size', ['size']],
    ['Compression', ['compression']],
    ['Slot', ['slot']],
    ['Effects', ['effects_summary']],
  ],
  missions: [
    ['Title', ['title', 'name']],
    ['ID', ['mission_id', 'id', 'template_id']],
    ['Type', ['type']],
    ['Community', ['community_summary']],
    ['Objectives', ['objectives_summary']],
    ['Difficulty', ['difficulty']],
    ['Expires', ['expires_in_ticks', 'expiry_ticks', 'ticks_remaining']],
    ['Rewards', ['rewards_summary']],
    ['Piloting XP', ['piloting_xp_display']],
  ],
};

function hasScalarValue(row: Record<string, unknown>, keys: string[]): boolean {
  return keys.some((key) => {
    const value = row[key];
    return value !== undefined && value !== null && value !== '' && !isRecord(value) && !Array.isArray(value);
  });
}

function scalarColumns(
  rows: Array<Record<string, unknown>>,
  candidates: Array<[string, string[]]>,
): Array<[string, string[]]> {
  return candidates.filter(([, keys]) => rows.some((row) => hasScalarValue(row, keys)));
}

function printMetadata(result: Record<string, unknown>): void {
  const parts: string[] = [];
  if (result.page !== undefined && result.total_pages !== undefined)
    parts.push(`page ${result.page}/${result.total_pages}`);
  if (result.page_size !== undefined) parts.push(`page size ${result.page_size}`);
  if (result.limit !== undefined) parts.push(`limit ${result.limit}`);
  if (result.offset !== undefined) parts.push(`offset ${result.offset}`);
  const total = result.total ?? result.total_count;
  if (total !== undefined) parts.push(`total ${total}`);
  if (parts.length) emitLine(`${c.dim}${parts.join(' | ')}${c.reset}`);
}

function printCatalogTruncationWarning(command: string | undefined, result: Record<string, unknown>): void {
  const warning = catalogTruncationWarning(command ?? '', result);
  if (warning) emitLine(`${c.yellow}${warning}${c.reset}`);
}

function isScalarDisplayValue(value: unknown): boolean {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

/** Finite number or bigint as sent, including 0. No grouping and no unit. */
function exactSentCount(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

function labelForScalarKey(key: string): string {
  return key
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function titleForScalarAction(action: unknown): string {
  if (typeof action !== 'string' || action.trim() === '') return 'Result';
  return labelForScalarKey(action);
}

function summarizeItemQuantities(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value
    .filter(isRecord)
    .map((item) => {
      const quantity = item.quantity ?? '?';
      const id = item.item_id ?? item.id ?? item.name ?? '?';
      return `${quantity}x ${id}`;
    })
    .join(', ');
}

function summarizeNamedItemQuantities(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const summary = value
    .filter(isRecord)
    .map((item) => {
      const quantity = item.quantity ?? '?';
      const name = item.name ?? item.item_name ?? item.item_id ?? item.id ?? 'item';
      return `${quantity}x ${name}`;
    })
    .join(', ');
  return summary || undefined;
}

function summarizePassiveRecipes(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value.filter((recipe) => typeof recipe === 'string').join(', ');
}

function catalogListedRecipes(result: Record<string, unknown>): Array<Record<string, unknown>> | undefined {
  // type=recipes rows are CatalogRecipe objects on items, not a merged recipes array.
  if (result.type === 'recipes' && Array.isArray(result.items) && result.items.some(isRecord)) {
    return result.items.filter(isRecord);
  }
  return firstArray(result, ['recipes']);
}

// Tank units per Ship Passive run. 0 and an omitted key print nothing.
function positiveFuelOutput(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || !(value > 0)) return undefined;
  return String(value);
}

function printRecipeRows(
  title: string,
  recipes: Array<Record<string, unknown>>,
  options: { passive?: boolean } = {},
): void {
  const rows = recipes.map((recipe) => {
    const role = recipe.required_station_role;
    return {
      ...recipe,
      inputs_summary: summarizeItemQuantities(recipe.inputs),
      outputs_summary: summarizeItemQuantities(recipe.outputs),
      availability: classifyRecipeVenue(recipe, options),
      // Non-blank string as sent. A finite tier includes 0. Do not copy level.
      station_role_display: typeof role === 'string' && role.trim() !== '' ? role : undefined,
      station_tier_display: formatFiniteNumberAsSent(recipe.required_station_tier),
      fuel_output_display: positiveFuelOutput(recipe.fuel_output),
    };
  });
  const columns: Array<[string, string[]]> = [
    ['Name', ['name']],
    ['ID', ['id', 'recipe_id']],
    ['Category', ['category']],
    ['Inputs', ['inputs_summary']],
    ['Outputs', ['outputs_summary']],
    ['Use', ['availability']],
  ];
  insertOptionalColumn(columns, rows, 'Station role', ['station_role_display'], 'Category');
  insertOptionalColumn(
    columns,
    rows,
    'Station tier',
    ['station_tier_display'],
    rows.some((row) => row.station_role_display !== undefined) ? 'Station role' : 'Category',
  );
  insertOptionalColumn(columns, rows, 'Fuel output', ['fuel_output_display'], 'Outputs');
  printCompactTable(title, rows, columns, { maxCellWidth: 56 });
}

function emitOptionalValue(label: string, value: unknown): void {
  if (presentCount(value) === undefined) return;
  emitLine(`${label}: ${String(value)}`);
}

function formatTimePerRun(value: unknown): string | undefined {
  const number = finiteNumber(value);
  if (number === undefined) return undefined;
  return `${number.toLocaleString()} tick${number === 1 ? '' : 's'}`;
}

function formatYesNo(value: unknown): string | undefined {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return undefined;
}

function formatFiniteNumberOrBigint(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

function formatEtaTicks(value: unknown): string | undefined {
  const n = finiteNumber(value);
  if (n === undefined) return undefined;
  // Match formatTimePerRun style (toLocaleString + singular/plural tick).
  return `${n.toLocaleString()} tick${n === 1 ? '' : 's'}`;
}

function isPackageCraftAction(result: Record<string, unknown>): boolean {
  return result.kind === 'package' || result.action === 'pack' || result.action === 'unpack';
}

function isPackagedCraftQuote(r: Record<string, unknown>): boolean {
  return r.kind === 'packaged_quote' || (r.dry_run === true && isRecord(r.gates));
}

/** Triage order for packaged craft dry-run gates; unknown keys follow alphabetically. */
const PACKAGED_CRAFT_GATE_ORDER = [
  'package_match',
  'inputs',
  'credits',
  'logistics',
  'cargo_container',
  'output_size',
  'destination_room',
] as const;

function formatPackagedCraftGateLine(key: string, gate: unknown): string {
  if (!isRecord(gate)) return `  ${key}: ?`;
  if (gate.ok === true) return `  ${key}: ok`;
  const reason = typeof gate.reason === 'string' && gate.reason.trim() ? ` — ${gate.reason}` : '';
  return `  ${key}: FAIL${reason}`;
}

function emitPackagedCraftGates(gates: Record<string, unknown>): void {
  const known = new Set<string>(PACKAGED_CRAFT_GATE_ORDER);
  const lines: string[] = [];
  for (const key of PACKAGED_CRAFT_GATE_ORDER) {
    if (gates[key] === undefined) continue;
    lines.push(formatPackagedCraftGateLine(key, gates[key]));
  }
  const unknownKeys = Object.keys(gates)
    .filter((key) => !known.has(key))
    .sort();
  for (const key of unknownKeys) {
    lines.push(formatPackagedCraftGateLine(key, gates[key]));
  }
  if (!lines.length) return;
  emitLine('Gates:');
  for (const line of lines) emitLine(line);
}

function emitPackagedOutputPreview(outputPackage: Record<string, unknown>): void {
  const label = scalarText(outputPackage.label);
  emitLine(`Output package: ${label ?? 'package'}`);
  const sizeUsed = formatCount(outputPackage.size_used);
  const sizeMax = formatCount(outputPackage.size_max);
  if (sizeUsed !== undefined || sizeMax !== undefined) {
    emitLine(`  Size: ${sizeUsed ?? '?'}/${sizeMax ?? '?'}`);
  }
  if (outputPackage.container_consumed !== undefined) {
    emitLine(
      `  Container consumed: ${formatCount(outputPackage.container_consumed) ?? outputPackage.container_consumed}`,
    );
  }
  if (outputPackage.reclaimed_containers !== undefined) {
    emitLine(
      `  Reclaimed containers: ${formatCount(outputPackage.reclaimed_containers) ?? outputPackage.reclaimed_containers}`,
    );
  }
  const contents = summarizeNamedItemQuantities(outputPackage.items);
  if (contents) emitLine(`  Contents: ${contents}`);
}

function formatPackageIdsCsv(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const ids = value
    .map((entry) => (typeof entry === 'string' || typeof entry === 'number' ? String(entry) : ''))
    .filter((entry) => entry !== '');
  return ids.length ? ids.join(',') : undefined;
}

function formatCraftVenue(result: Record<string, unknown>): string | undefined {
  if (result.venue === undefined && result.venue_type === undefined) return undefined;
  if (result.venue !== undefined && result.venue_type !== undefined) return `${result.venue} (${result.venue_type})`;
  return String(result.venue ?? result.venue_type);
}

function scalarText(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  return undefined;
}

function firstText(record: Record<string, unknown> | undefined, keys: string[]): string | undefined {
  if (!record) return undefined;
  for (const key of keys) {
    const value = scalarText(record[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

function formatNameAndId(name: string | undefined, id: string | undefined): string | undefined {
  if (!name) return id;
  if (!id || id === name) return name;
  return `${name} (${id})`;
}

function formatCraftStation(result: Record<string, unknown>): string | undefined {
  const station = isRecord(result.station) ? result.station : undefined;
  const base = isRecord(result.base) ? result.base : undefined;
  const name =
    firstText(result, ['station_name', 'base_name', 'poi_name']) ??
    firstText(station, ['name', 'station_name', 'base_name', 'id', 'station_id', 'base_id']) ??
    firstText(base, ['name', 'station_name', 'base_name', 'id', 'station_id', 'base_id']) ??
    scalarText(result.station) ??
    scalarText(result.base);
  const id =
    firstText(result, ['station_id', 'base_id', 'docked_at', 'poi_id']) ??
    firstText(station, ['station_id', 'base_id', 'id']) ??
    firstText(base, ['station_id', 'base_id', 'id']);
  return formatNameAndId(name, id);
}

function stationFromWorkshopFacilityId(value: unknown): string | undefined {
  const facilityId = scalarText(value);
  if (!facilityId) return undefined;
  const parts = facilityId.split(':');
  if (parts[0] !== 'workshop' || parts.length < 3) return undefined;
  return parts[parts.length - 1] || undefined;
}

function craftTitle(command: string | undefined, result: Record<string, unknown>): string {
  const base = commandNameEquals(command, 'facility_job_list')
    ? 'Job'
    : commandNameEquals(command, 'recycle') || result.mode === 'recycle'
      ? 'Recycle'
      : 'Craft';
  if (result.dry_run === true) return `${base} Quote`;
  if (result.job_id) return `${base} Queued`;
  if (Array.isArray(result.jobs)) return `${base} Queue`;
  if (Array.isArray(result.results)) return `${base} Results`;
  return base;
}

function isCraftRetarget(result: Record<string, unknown>): boolean {
  return result.action === 'job_retarget' || result.kind === 'retarget';
}

function craftTitleWithStation(command: string | undefined, result: Record<string, unknown>): string {
  const station = formatCraftStation(result);
  const title = craftTitle(command, result);
  return station ? `${title} @ ${station}` : title;
}

function isDryRunRoutePreview(result: Record<string, unknown>): boolean {
  return (
    result.dry_run === true &&
    result.server_request_sent === false &&
    typeof result.method === 'string' &&
    typeof result.url === 'string'
  );
}

function emitCatalogDumpMiningLine(key: string, value: unknown): void {
  const number = finiteNumber(value);
  if (number === undefined) return;
  emitLine(`  ${key}: ${number}`);
}

function emitCatalogDumpArrayCount(label: string, value: unknown): void {
  if (!Array.isArray(value)) return;
  emitLine(`  ${label}: ${value.length}`);
}

function emitCatalogDumpHiddenCount(label: string, value: unknown): void {
  const number = finiteNumber(value);
  if (number === undefined) return;
  emitLine(`  ${label}: ${number}`);
}

function formatCreditsAmount(value: unknown): string | undefined {
  const count = formatCount(value);
  if (count === undefined) return undefined;
  return `${count}cr`;
}

function craftEscrowCredits(record: Record<string, unknown>): unknown {
  if (record.escrowed_credits !== undefined) return record.escrowed_credits;
  if (isRecord(record.escrowed) && record.escrowed.fee !== undefined) return record.escrowed.fee;
  return undefined;
}

function craftRentalDisplay(record: Record<string, unknown>): string | undefined {
  return record.external === true ? 'yes' : undefined;
}

function emitCraftCost(label: string, value: unknown): void {
  if (!isRecord(value)) return;
  const inputs = summarizeNamedItemQuantities(value.inputs);
  if (inputs) emitLine(`${label}: ${inputs}`);
  emitOptionalValue('Labor', value.labor === undefined ? undefined : `${formatCount(value.labor) ?? value.labor}cr`);
  emitOptionalValue('Fee', value.fee === undefined ? undefined : `${formatCount(value.fee) ?? value.fee}cr`);
}

function emitCraftRentalDetails(result: Record<string, unknown>): void {
  if (result.external === true) emitOptionalValue('Rented facility', 'yes');
  if (result.escrowed_credits !== undefined) {
    emitOptionalValue('Credits still escrowed', formatCreditsAmount(result.escrowed_credits));
  }
}

function isStationTarget(value: unknown): boolean {
  return typeof value === 'string' && value.trim().toLowerCase().startsWith('station:');
}

function presentCount(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return formatCount(value) ?? String(value);
}

// Bay size is the sent ship_bay_capacity value. Do not infer it from class, category, or flavor tags.
function catalogShipBayDisplay(ship: Record<string, unknown>): string | undefined {
  if (!Array.isArray(ship.inherent_capabilities)) return undefined;
  for (const capability of ship.inherent_capabilities) {
    if (!isRecord(capability) || capability.type !== 'ship_bay_capacity') continue;
    const display = formatFiniteNumberAsSent(capability.value);
    if (display !== undefined) return display;
  }
  return undefined;
}

function isEmptyNoExpiryDeadline(record: Record<string, unknown>, key: string, value: unknown): boolean {
  if (record.no_expiry !== true || key !== 'expires_at') return false;
  if (value === undefined || value === null) return true;
  return typeof value === 'string' && value.trim() === '';
}

function stationGiftStation(result: Record<string, unknown>): string | undefined {
  for (const value of [result.recipient, result.target]) {
    const text = scalarText(value);
    if (text && isStationTarget(text)) return text.trim();
  }
  return undefined;
}

function isStationSendGift(result: Record<string, unknown>): boolean {
  return result.action === 'send_gift' && isStationTarget(result.recipient);
}

function bulkStationGiftResults(result: Record<string, unknown>): Array<Record<string, unknown>> | undefined {
  if (result.action !== 'bulk_deposit' || !Array.isArray(result.results)) return undefined;
  if (!result.results.every(isRecord)) return undefined;
  return result.results;
}

function isStationGiftBulk(result: Record<string, unknown>): boolean {
  const results = bulkStationGiftResults(result);
  if (!results) return false;
  if (isStationTarget(result.target)) return true;
  return results.some((entry) => isRecord(entry.result) && isStationSendGift(entry.result));
}

function emitStationGiftRemaining(value: Record<string, unknown>): void {
  emitOptionalValue('Cargo remaining', presentCount(value.cargo_remaining));
  emitOptionalValue('Storage remaining', presentCount(value.storage_remaining));
}

function stationGiftRemainingDisplay(value: Record<string, unknown>): string | undefined {
  const parts: string[] = [];
  const cargo = presentCount(value.cargo_remaining);
  if (cargo !== undefined) parts.push(`cargo ${cargo}`);
  const storage = presentCount(value.storage_remaining);
  if (storage !== undefined) parts.push(`storage ${storage}`);
  return parts.length ? parts.join(', ') : undefined;
}

function stationGiftBulkDetail(entry: Record<string, unknown>): string | undefined {
  const nested = isRecord(entry.result) ? entry.result : undefined;
  if (entry.success === true) {
    return scalarText(entry.message) ?? (nested ? scalarText(nested.message) : undefined);
  }
  return scalarText(entry.error) ?? scalarText(entry.message) ?? (nested ? scalarText(nested.message) : undefined);
}

function isBadPresentGoodwill(result: Record<string, unknown>): boolean {
  if (!Object.hasOwn(result, 'goodwill')) return false;
  const goodwill = result.goodwill;
  if (!presentCount(goodwill)) return false;
  return !isRecord(goodwill);
}

function isRecordOrArray(value: unknown): boolean {
  return isRecord(value) || Array.isArray(value);
}

function nestedStationGoodwillRejected(result: Record<string, unknown>): boolean {
  if (isRecord(result.goodwill)) return false;
  if (!Array.isArray(result.results)) return false;
  for (const entry of result.results) {
    if (!isRecord(entry)) continue;
    const nestedResult = entry.result;
    if (!isRecord(nestedResult)) continue;
    if (isBadPresentGoodwill(nestedResult)) return true;
  }
  return false;
}

function stationGiftReceiptRejected(result: Record<string, unknown>): boolean {
  return (
    isBadPresentGoodwill(result) ||
    isRecordOrArray(result.credits_sent) ||
    isRecordOrArray(result.wallet_remaining) ||
    nestedStationGoodwillRejected(result)
  );
}

function storageDepositScalarRejected(result: Record<string, unknown>): boolean {
  if (isStationSendGift(result) || isStationGiftBulk(result)) return stationGiftReceiptRejected(result);
  return isBadPresentGoodwill(result);
}

function emitReceiptGoodwill(value: unknown, heading = 'Goodwill:'): boolean {
  if (giftGoodwillLines(value).length === 0) return false;
  emitLine('');
  return emitGiftGoodwill(value, heading);
}

function bulkGiftAmountCell(value: unknown): string | undefined {
  if (presentCount(value) === undefined) return undefined;
  if (
    typeof value === 'bigint' ||
    typeof value === 'number' ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }
  if (isRecordOrArray(value)) return stringifyApiJson(value);
  return String(value);
}

function emitBulkGiftGoodwill(result: Record<string, unknown>, results: Array<Record<string, unknown>>): void {
  if (isRecord(result.goodwill)) {
    emitReceiptGoodwill(result.goodwill);
    return;
  }
  for (const entry of results) {
    const nestedResult = isRecord(entry.result) ? entry.result : undefined;
    if (!nestedResult || !isRecord(nestedResult.goodwill)) continue;
    const itemId = entry.item_id;
    const heading = missionPointerText(itemId) ? `Goodwill (${itemId}):` : 'Goodwill:';
    emitReceiptGoodwill(nestedResult.goodwill, heading);
  }
}

function renderStationGift(result: Record<string, unknown>): boolean {
  if (isStationSendGift(result)) {
    if (stationGiftReceiptRejected(result)) return false;
    emitLine(`\n${c.bright}=== Station Gift ===${c.reset}`);
    emitOptionalValue('Station', stationGiftStation(result));
    emitOptionalValue('Item', result.item_id);
    emitOptionalValue('Quantity', presentCount(result.quantity) ?? result.quantity);
    emitOptionalValue('Source', result.source);
    emitStationGiftRemaining(result);
    if (Object.hasOwn(result, 'credits_sent')) emitOptionalValue('Credits Sent', result.credits_sent);
    if (Object.hasOwn(result, 'wallet_remaining')) emitOptionalValue('Wallet Remaining', result.wallet_remaining);
    if (Object.hasOwn(result, 'disposition') && !isRecord(result.disposition)) {
      emitOptionalValue('Disposition', result.disposition);
    }
    if (typeof result.message === 'string' && result.message) emitLine(result.message);
    emitReceiptGoodwill(result.goodwill);
    emitFixerAccount(result.fixer, true);
    return true;
  }

  if (!isStationGiftBulk(result)) return false;
  const results = bulkStationGiftResults(result);
  if (!results) return false;
  if (stationGiftReceiptRejected(result)) return false;

  const nestedStation = results
    .map((entry) => (isRecord(entry.result) ? stationGiftStation(entry.result) : undefined))
    .find((station) => station !== undefined);
  emitLine(`\n${c.bright}=== Station Gift ===${c.reset}`);
  emitOptionalValue('Station', stationGiftStation(result) ?? nestedStation);

  const requested = presentCount(result.requested);
  const succeeded = presentCount(result.succeeded);
  const failed = presentCount(result.failed);
  if (requested !== undefined || succeeded !== undefined || failed !== undefined) {
    emitLine(`${requested ?? '?'} requested | ${succeeded ?? '?'} succeeded | ${failed ?? '?'} failed`);
  }

  if (results.length === 0) {
    emitLine('No results.');
    emitBulkGiftGoodwill(result, results);
    emitFixerAccount(result.fixer, true);
    return true;
  }

  const rows = results.map((entry) => {
    const nested = isRecord(entry.result) ? entry.result : undefined;
    return {
      ...entry,
      status_display: entry.success === true ? 'yes' : entry.success === false ? 'no' : undefined,
      remaining_display: stationGiftRemainingDisplay(nested ?? {}),
      detail_display: stationGiftBulkDetail(entry),
      credits_sent_display: bulkGiftAmountCell(nested?.credits_sent),
      wallet_remaining_display: bulkGiftAmountCell(nested?.wallet_remaining),
    };
  });
  const columns: Array<[string, string[]]> = [
    ['Item', ['item_id']],
    ['Qty', ['quantity']],
    ['OK', ['status_display']],
  ];
  insertOptionalColumn(columns, rows, 'Credits Sent', ['credits_sent_display'], 'Qty');
  insertOptionalColumn(
    columns,
    rows,
    'Wallet Remaining',
    ['wallet_remaining_display'],
    columns.some(([label]) => label === 'Credits Sent') ? 'Credits Sent' : 'Qty',
  );
  insertOptionalColumn(columns, rows, 'Remaining', ['remaining_display'], 'OK');
  insertOptionalColumn(
    columns,
    rows,
    'Detail',
    ['detail_display'],
    rows.some((row) => row.remaining_display !== undefined) ? 'Remaining' : 'OK',
  );
  printCompactTable('Results', rows, columns, { maxCellWidth: 72 });
  emitBulkGiftGoodwill(result, results);
  emitFixerAccount(result.fixer, true);
  return true;
}

function insertMissionLiabilityColumns(columns: Array<[string, string[]]>, rows: Array<Record<string, unknown>>): void {
  insertOptionalColumn(columns, rows, 'Liability', ['liability_display'], 'Difficulty');
  insertOptionalColumn(
    columns,
    rows,
    'Relief',
    ['relief_display'],
    columns.some(([label]) => label === 'Liability') ? 'Liability' : 'Difficulty',
  );
}

function missionLedgerDisplays(mission: Record<string, unknown>): {
  liability_display?: string;
  relief_display?: string;
} {
  return {
    liability_display: formatIntegerText(mission.cargo_liability),
    relief_display: formatIntegerText(mission.restitution_relief),
  };
}

function usableStationToken(value: unknown): string | undefined {
  if (typeof value !== 'string' || /[\r\n]/.test(value)) return undefined;
  const text = value.trim();
  return text === '' ? undefined : text;
}

function missionPointerText(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function missionPointerLabel(pointer: Record<string, unknown>): string | undefined {
  const title = missionPointerText(pointer.title);
  const id = missionPointerText(pointer.mission_id);
  if (title && id && title !== id) return `${title} (${id})`;
  return title ?? id;
}

function missionPointerPlace(pointer: Record<string, unknown>, nameKey: string, idKey: string): string | undefined {
  const name = missionPointerText(pointer[nameKey]);
  const id = missionPointerText(pointer[idKey]);
  if (name && id && name !== id) return `${name} (${id})`;
  return name ?? id;
}

function appendMissionPointerPlaces(lines: string[], pointer: Record<string, unknown>, indent: string): void {
  const station = missionPointerPlace(pointer, 'base_name', 'base_id');
  if (station) lines.push(`${indent}Station: ${station}`);
  const system = missionPointerPlace(pointer, 'system_name', 'system_id');
  if (system) lines.push(`${indent}System: ${system}`);
}

function appendMissionPointerLines(lines: string[], pointer: unknown, indent: string, prefix = ''): void {
  if (!isRecord(pointer)) return;
  const label = missionPointerLabel(pointer);
  if (label) lines.push(`${indent}${prefix}${label}`);
  appendMissionPointerPlaces(lines, pointer, `${indent}  `);
}

function emitLockedMissions(locked: unknown): void {
  if (!Array.isArray(locked) || locked.length === 0) return;
  const blocks: string[][] = [];
  for (const hint of locked) {
    if (!isRecord(hint) || !Array.isArray(hint.still_requires)) continue;
    const lines: string[] = [];
    for (const row of hint.still_requires) {
      if (!isRecord(row)) continue;
      appendMissionPointerLines(lines, row.mission, '  ');
      appendMissionPointerLines(lines, row.next_step, '    ', 'Next: ');
    }
    if (lines.length) blocks.push(lines);
  }
  if (!blocks.length) return;
  emitLine(`\n${c.bright}Locked missions:${c.reset}`);
  for (const lines of blocks) {
    for (const line of lines) emitLine(line);
  }
}

function missionBoardStationLine(result: Record<string, unknown>): string | undefined {
  const name = usableStationToken(result.base_name);
  const id = usableStationToken(result.base_id);
  if (name && id && name !== id) return `${name} (${id})`;
  return name ?? id;
}

function emitMissionsBoard(result: Record<string, unknown>, beforeTable?: () => void): boolean {
  if (!Array.isArray(result.missions)) return false;
  if (result.missions.some((mission) => !isRecord(mission))) return false;
  const missions = result.missions.filter(isRecord);
  const rows = missions.map((mission) => ({
    ...mission,
    rewards_summary: summarizeRewards(mission.rewards),
    piloting_xp_display: pilotingXpDisplay(mission.rewards),
    objectives_summary: objectivesSummary(mission.objectives),
    community_summary: summarizeCommunityStatus(mission),
    ...missionLedgerDisplays(mission),
  }));
  const columns = scalarColumns(rows, GENERIC_LIST_COLUMNS_BY_KEY.missions ?? []);
  if (rows.length > 0 && columns.length < 1) return false;
  beforeTable?.();
  const tableColumns: Array<[string, string[]]> = columns.length > 0 ? columns : [['ID', ['id']]];
  insertMissionLiabilityColumns(tableColumns, rows);
  printCompactTable('Missions', rows, tableColumns);
  emitIssuedMissionText(rows, { posters: true });
  printMetadata(result);
  if (result.message) emitLine(`${c.dim}${result.message}${c.reset}`);
  return true;
}

function insertOptionalColumn(
  columns: Array<[string, string[]]>,
  rows: Array<Record<string, unknown>>,
  label: string,
  fields: string[],
  afterLabel?: string,
): void {
  if (!rows.some((row) => fields.some((field) => presentCount(row[field])))) {
    return;
  }
  const entry: [string, string[]] = [label, fields];
  if (!afterLabel) {
    columns.push(entry);
    return;
  }
  const index = columns.findIndex(([columnLabel]) => columnLabel === afterLabel);
  if (index < 0) {
    columns.push(entry);
    return;
  }
  columns.splice(index + 1, 0, entry);
}

export function emitActiveMissionsTable(result: Record<string, unknown>): boolean {
  const missions = activeMissionRows(result);
  if (!missions) return false;

  const rows = missions.map((mission) => ({
    ...mission,
    objectives_summary: objectivesSummary(mission.objectives, true),
    rewards_summary: summarizeRewards(mission.rewards),
    piloting_xp_display: pilotingXpDisplay(mission.rewards),
    community_summary: summarizeCommunityStatus(mission),
    // no_expiry true is not a countdown, even when expires_in_ticks is 0. Omitted keeps that count.
    expires_display: mission.no_expiry === true ? 'none' : undefined,
    ...missionLedgerDisplays(mission),
  }));

  const columns: Array<[string, string[]]> = [
    ['Title', ['title', 'name']],
    ['ID', ['mission_id', 'id']],
    ['Type', ['type']],
    ['Difficulty', ['difficulty']],
    ['Objectives', ['objectives_summary']],
    ['Rewards', ['rewards_summary']],
    ['Expires', ['expires_display', 'expires_in_ticks', 'expiry_ticks', 'ticks_remaining']],
  ];
  insertOptionalColumn(columns, rows, 'Piloting XP', ['piloting_xp_display'], 'Rewards');
  insertOptionalColumn(columns, rows, 'Community', ['community_summary'], 'Type');
  if (rows.some((mission) => hasScalarValue(mission, ['issuing_base', 'issuing_base_id']))) {
    const objectivesIndex = columns.findIndex(([label]) => label === 'Objectives');
    // Fail closed: splice(-1) would insert before Expires. Skip rather than invent a third order.
    if (objectivesIndex >= 0) {
      columns.splice(objectivesIndex, 0, ['Issuing Base', ['issuing_base', 'issuing_base_id']]);
    }
  }
  insertMissionLiabilityColumns(columns, rows);

  printCompactTable('Active Missions', rows, columns, { maxCellWidth: 64 });
  emitIssuedMissionText(missions);

  const capacity = activeMissionCapacity(result, missions.length);
  if (capacity) emitLine(`${c.dim}missions ${capacity}${c.reset}`);
  return true;
}

function isMissionDetailsWithoutRows(result: Record<string, unknown>): boolean {
  if (Array.isArray(result.missions) || isRecord(result.missions)) return false;
  if (Array.isArray(result.active) || Array.isArray(result.active_missions)) return false;
  if (isRecord(result.details)) return false;
  return true;
}

function emitActiveMissionView(result: Record<string, unknown>): boolean {
  if (isMissionDetailsWithoutRows(result)) return false;
  const printedTable = emitActiveMissionsTable(result);
  const printedAccount =
    (isRecord(result.details) && emitFixerAccount(result.details.fixer)) ||
    (isRecord(result.missions) && emitFixerAccount(result.missions.fixer)) ||
    emitFixerAccount(result.fixer);
  return printedTable || printedAccount;
}

// Same id x quantity text as Items recovered. A non-finite quantity is omitted, not printed as 0.
function itemsReturnedLine(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const items = Object.entries(value).flatMap(([item, quantity]) => {
    const text =
      typeof quantity === 'bigint'
        ? String(quantity)
        : typeof quantity === 'number' && Number.isFinite(quantity)
          ? quantity.toLocaleString()
          : undefined;
    return text === undefined ? [] : [`${item} x${text}`];
  });
  return items.length ? `Items returned: ${items.join(', ')}` : undefined;
}

export const genericFormatters = [
  formatter(
    (r) => {
      const structuredContent = isRecord(r.structuredContent) ? r.structuredContent : undefined;
      const system = r.system ?? structuredContent?.system;
      if (typeof system !== 'string') return false;
      emitLine(`\n${c.bright}Mobile base location${c.reset}`);
      emitLine(`System: ${c.bright}${system}${c.reset}`);
      return true;
    },
    { commands: ['get_mobile_base'] },
  ),

  formatter(
    (r, command) => {
      if (!commandNameEquals(command, 'catalog_dump')) return false;
      if (isDryRunRoutePreview(r)) return false;
      // Always claim so a dump without mining cannot fall through to the generic item table.
      emitLine(`\n${c.bright}=== Catalog dump ===${c.reset}`);
      if (typeof r.version === 'string' && r.version) emitLine(`Version: ${r.version}`);

      if (isRecord(r.mining)) {
        emitLine('');
        emitLine('Mining constants');
        emitCatalogDumpMiningLine('precision_k', r.mining.precision_k);
        emitCatalogDumpMiningLine('overkill_ratio', r.mining.overkill_ratio);
        emitCatalogDumpMiningLine('depletion_floor', r.mining.depletion_floor);
        emitCatalogDumpMiningLine('rare_ore_rarity_weight_per_level', r.mining.rare_ore_rarity_weight_per_level);
        emitLine('');
        emitLine('See: spacemolt get_guide miner');
      } else {
        emitLine(`${c.dim}run catalog_dump refresh=true${c.reset}`);
      }

      emitLine('');
      emitLine('Counts');
      emitCatalogDumpArrayCount('ships', r.ships);
      emitCatalogDumpArrayCount('skills', r.skills);
      emitCatalogDumpArrayCount('recipes', r.recipes);
      emitCatalogDumpArrayCount('items', r.items);
      emitCatalogDumpArrayCount('facilities', r.facilities);
      emitCatalogDumpArrayCount('achievements', r.achievements);
      emitCatalogDumpArrayCount('faction_achievements', r.faction_achievements);
      emitCatalogDumpHiddenCount('hidden achievements', r.hidden_achievement_count);
      emitCatalogDumpHiddenCount('hidden faction achievements', r.hidden_faction_achievement_count);

      const venueCounts = countRecipeVenues(r.recipes);
      // Older caches omit venue fields; leave those dumps counts-only.
      const hasVenueSignal =
        Array.isArray(r.recipes) &&
        r.recipes.some(
          (recipe) =>
            isRecord(recipe) &&
            (typeof recipe.hand_craftable === 'boolean' ||
              typeof recipe.facility_only === 'boolean' ||
              Array.isArray(recipe.produced_by_facility_ids)),
        );
      if (venueCounts && hasVenueSignal) {
        emitLine('');
        emitLine('Recipe venues');
        for (const token of ['craftable', 'facility only', 'ship passive', 'no venue'] as const) {
          const count = venueCounts[token];
          if (count !== undefined && count > 0) emitLine(`  ${token}: ${count}`);
        }
      }
      return true;
    },
    { commands: ['catalog_dump'] },
  ),

  formatter(
    (r, command) => {
      if (
        !commandNameEquals(command, 'craft') &&
        !commandNameEquals(command, 'recycle') &&
        !commandNameEquals(command, 'facility_job_list')
      ) {
        return false;
      }
      if (isDryRunRoutePreview(r)) return false;
      if (
        r.recipe === undefined &&
        r.job_id === undefined &&
        r.dry_run !== true &&
        !Array.isArray(r.jobs) &&
        !Array.isArray(r.results)
      ) {
        return false;
      }

      const jobs = firstArray(r, ['jobs']);
      if (jobs) {
        const rows = jobs.map((job) => ({
          ...job,
          station_display:
            formatCraftStation(job) ?? stationFromWorkshopFacilityId(job.facility_id) ?? formatCraftStation(r),
          runs_display:
            job.runs_total === undefined
              ? undefined
              : `${job.runs_done ?? 0}/${job.runs_total} (${job.runs_remaining ?? 0} left)`,
          output_display: summarizeNamedItemQuantities(job.produces),
          rental_display: craftRentalDisplay(job),
          escrow_display: formatCreditsAmount(craftEscrowCredits(job)),
          pause_reason: sentNonBlankString(isRecord(job) ? job.pause_reason : undefined),
          target_poi_id: sentNonBlankString(isRecord(job) ? job.target_poi_id : undefined),
          target_angle: sentWholeInteger(isRecord(job) ? job.target_angle : undefined),
        }));
        const columns: Array<[string, string[]]> = [
          ['Job', ['job_id']],
          ['Recipe', ['recipe']],
          ['Mode', ['mode']],
          ['Runs', ['runs_display', 'runs_total']],
          ['Output', ['output_display']],
          ['Venue', ['venue', 'facility_id']],
          ['ETA', ['eta_ticks']],
          ['Status', ['status']],
          ['Pos', ['position']],
        ];
        insertOptionalColumn(columns, rows, 'Destination', ['deliver_to'], 'Output');
        insertOptionalColumn(columns, rows, 'Package', ['package_id'], 'Job');
        insertOptionalColumn(
          columns,
          rows,
          'Label',
          ['label'],
          columns.some(([columnLabel]) => columnLabel === 'Package') ? 'Package' : 'Job',
        );
        insertOptionalColumn(columns, rows, 'Station', ['station_display'], 'Venue');
        const afterVenueContext = rows.some((row) => row.station_display !== undefined) ? 'Station' : 'Venue';
        insertOptionalColumn(columns, rows, 'Rented', ['rental_display'], afterVenueContext);
        const afterRentalContext = rows.some((row) => row.rental_display !== undefined) ? 'Rented' : afterVenueContext;
        insertOptionalColumn(columns, rows, 'Escrow', ['escrow_display'], afterRentalContext);
        insertOptionalColumn(columns, rows, 'Pause', ['pause_reason'], 'Status');
        const afterPause = columns.some(([columnLabel]) => columnLabel === 'Pause') ? 'Pause' : 'Status';
        insertOptionalColumn(columns, rows, 'Target POI', ['target_poi_id'], afterPause);
        const afterTargetPoi = columns.some(([columnLabel]) => columnLabel === 'Target POI')
          ? 'Target POI'
          : afterPause;
        insertOptionalColumn(columns, rows, 'Target angle', ['target_angle'], afterTargetPoi);
        printCompactTable(craftTitleWithStation(command, r), rows, columns, { maxCellWidth: 64 });
        if (presentCount(r.total_jobs)) {
          const shown = jobs.length;
          if (typeof r.total_jobs === 'bigint') {
            emitLine(`Total jobs: ${formatIntegerText(r.total_jobs)}`);
          } else {
            const total = Number(r.total_jobs);
            if (Number.isFinite(total) && shown < total) {
              emitLine(`Total jobs: ${total} (showing ${shown})`);
            } else {
              emitLine(`Total jobs: ${r.total_jobs}`);
            }
          }
        }
        if (r.message) emitLine(String(r.message));
        return true;
      }

      const results = firstArray(r, ['results']);
      if (results) {
        const rows = results.map((result) => ({
          ...result,
          success_display: result.success === undefined ? undefined : result.success ? 'yes' : 'no',
          rental_display: craftRentalDisplay(result),
          fee_display: formatCreditsAmount(craftEscrowCredits(result)),
        }));
        const columns: Array<[string, string[]]> = [
          ['Index', ['index']],
          ['OK', ['success_display']],
          ['Job', ['job_id']],
          ['Recipe', ['recipe']],
          ['Runs', ['runs']],
          ['Venue', ['venue']],
          ['Message', ['message', 'error', 'error_code']],
        ];
        insertOptionalColumn(columns, rows, 'Package', ['package_id'], 'Job');
        insertOptionalColumn(
          columns,
          rows,
          'Label',
          ['label'],
          columns.some(([columnLabel]) => columnLabel === 'Package') ? 'Package' : 'Job',
        );
        insertOptionalColumn(columns, rows, 'Rented', ['rental_display'], 'Venue');
        insertOptionalColumn(
          columns,
          rows,
          'Fee',
          ['fee_display'],
          rows.some((row) => row.rental_display !== undefined) ? 'Rented' : 'Venue',
        );
        printCompactTable(craftTitleWithStation(command, r), rows, columns, { maxCellWidth: 72 });
        if (isRecord(r.summary)) {
          const total = formatCount(r.summary.total);
          const succeeded = formatCount(r.summary.succeeded);
          const failed = formatCount(r.summary.failed);
          emitLine(`Summary: ${succeeded ?? '?'} succeeded, ${failed ?? '?'} failed, ${total ?? '?'} total`);
        }
        if (r.message) emitLine(String(r.message));
        return true;
      }

      const packagedQuote = isPackagedCraftQuote(r);

      if (isCraftRetarget(r)) {
        const base = command === 'recycle' ? 'Recycle' : 'Craft';
        emitLine(`\n${c.bright}=== ${base} Job Retargeted ===${c.reset}`);
        emitOptionalValue('Job', r.job_id);
        emitOptionalValue('Previous destination', r.previous_deliver_to);
        emitOptionalValue('New destination', r.deliver_to);
        emitOptionalValue('Runs remaining', r.runs_remaining);
        if (r.auto_docked === true) emitOptionalValue('Auto-docked', 'yes');
        if (r.auto_undocked === true) emitOptionalValue('Auto-undocked', 'yes');
        if (r.message) emitLine(String(r.message));
        return true;
      }

      emitLine(`\n${c.bright}=== ${craftTitleWithStation(command, r)} ===${c.reset}`);
      emitOptionalValue('Job', r.job_id);
      if (isPackageCraftAction(r)) {
        emitOptionalValue('Action', r.action);
      }
      emitOptionalValue('Package', r.package_id);
      emitOptionalValue('Label', r.label);
      emitOptionalValue('Recipe', r.recipe);
      emitOptionalValue('Mode', r.mode);
      emitOptionalValue('Runs', formatCount(r.runs ?? r.quantity));
      emitOptionalValue('Venue', formatCraftVenue(r));
      emitOptionalValue('Facility', r.facility_id);
      emitCraftRentalDetails(r);
      emitOptionalValue('Output', summarizeNamedItemQuantities(r.produces));
      emitOptionalValue('Time/run', formatTimePerRun(r.effective_time_per_run));
      emitOptionalValue('Completion tick', r.est_completion_tick);
      emitOptionalValue('ETA', formatEtaTicks(r.eta_ticks));
      if (packagedQuote) {
        emitOptionalValue('Ready', formatYesNo(r.ready));
        if (isRecord(r.gates)) emitPackagedCraftGates(r.gates);
      } else {
        if (r.have_inputs !== undefined) emitOptionalValue('Inputs available', r.have_inputs);
        if (r.have_credits !== undefined) emitOptionalValue('Credits available', r.have_credits);
        if (r.have_capacity !== undefined) {
          emitOptionalValue('Capacity available', formatYesNo(r.have_capacity));
        }
      }
      emitCraftCost(r.dry_run === true ? 'Inputs' : 'Escrowed inputs', isRecord(r.cost) ? r.cost : r.escrowed);
      if (packagedQuote) {
        if (isRecord(r.output_package)) emitPackagedOutputPreview(r.output_package);
        emitOptionalValue('Package IDs', formatPackageIdsCsv(r.package_ids));
        emitOptionalValue('Output package label', r.output_package_label);
      } else {
        // Distinct wire fields from pack/unpack package_id/label (ordinary packaged craft job).
        emitOptionalValue(
          'Output package',
          formatNameAndId(scalarText(r.output_package_label), scalarText(r.output_package_id)) ??
            r.output_package_id ??
            r.output_package_label,
        );
      }
      if (r.message) emitLine(String(r.message));
      return true;
    },
    { commands: ['craft', 'recycle', 'facility_job_list'] },
  ),

  formatter(
    (r, command) => {
      if (command !== 'craft' && command !== 'recycle') return false;
      if (!isDryRunRoutePreview(r)) return false;
      const previewCommand = typeof r.command === 'string' && r.command ? r.command : command;
      const payload = r.payload === undefined ? {} : r.payload;

      emitLine(`\n${c.bright}=== Dry Run: ${previewCommand} ===${c.reset}`);
      emitLine(`${r.method} ${r.url}`);
      emitLine(`Payload: ${stringifyApiJson(payload)}`);
      if (Array.isArray(r.notes)) {
        for (const note of r.notes) emitLine(`- ${note}`);
      }
      emitLine('No request was sent.');
      return true;
    },
    { shapeFallback: true },
  ),

  formatter(
    (r) => {
      if (typeof r.story !== 'string' || !r.story.trim()) return false;
      const hasEspionageMarkers =
        r.action === 'espionage' || presentCount(r.outcome) !== undefined || presentCount(r.intel_type) !== undefined;
      if (!hasEspionageMarkers || r.action === 'dock') return false;

      emitLine(`\n${c.bright}=== Espionage ===${c.reset}`);
      emitOptionalValue('Outcome', r.outcome);
      emitOptionalValue('Intel type', r.intel_type);
      emitLine('');
      emitLine(r.story.trimEnd());
      return true;
    },
    { commands: ['faction_espionage'], shapeFallback: true },
  ),

  formatter(
    (r) => {
      if (r.action !== 'dock' || typeof r.story !== 'string') return false;

      const base = String(r.base ?? r.base_name ?? 'station');
      emitLine(`\n${c.bright}=== Docked: ${base} ===${c.reset}`);
      emitLine(r.story.trimEnd());

      const stationCondition = r.station_condition;
      if (isRecord(stationCondition)) {
        const condition = stationCondition.condition_text ?? stationCondition.condition;
        const satisfaction = formatCount(stationCondition.satisfaction_pct);
        if (condition !== undefined || satisfaction !== undefined) {
          const suffix = satisfaction === undefined ? '' : ` (${satisfaction}%)`;
          emitLine(`Station condition: ${condition ?? 'unknown'}${suffix}`);
        }
      }

      if (typeof r.facility_note === 'string' && r.facility_note) emitLine(r.facility_note);

      const yourFacilities = Array.isArray(r.your_facilities) ? r.your_facilities.filter(isRecord) : [];
      if (yourFacilities.length) {
        const rows = yourFacilities.map((facility) => {
          const formattedRent = formatCreditsAmount(facility.rent_per_cycle);
          return {
            ...facility,
            rent_display: formattedRent === undefined ? undefined : withPausedRentSuffix(formattedRent, facility),
            eta_display: formatEtaTicks(facility.ticks_until_complete),
          };
        });
        const columns: Array<[string, string[]]> = [
          ['Name', ['name']],
          ['ID', ['facility_id']],
          ['Type', ['type']],
          ['Status', ['status']],
          ['Rent/cycle', ['rent_display', 'rent_per_cycle']],
        ];
        if (rows.some((row) => row.eta_display)) {
          columns.push(['ETA', ['eta_display', 'ticks_until_complete']]);
        }
        printCompactTable('Your facilities', rows, columns);
      }

      emitDockSummaryLine('Storage items', formatCount(r.storage_items));
      emitDockSummaryLine('Open orders', countFromFieldOrArray(r, 'open_orders_count', 'open_orders'));
      const tradeFillSuffix = r.trade_fills_truncated === true ? ' (showing recent, truncated)' : '';
      emitDockSummaryLine('Trade fills', countFromFieldOrArray(r, 'trade_fills_count', 'trade_fills'), tradeFillSuffix);
      emitDockTradeFillRows(r.trade_fills);

      const giftSuffix = r.gifts_truncated === true ? ' (showing recent, truncated)' : '';
      emitDockSummaryLine('Gifts', countFromFieldOrArray(r, 'gifts_count', 'gifts'), giftSuffix);
      if (typeof r.gifts_note === 'string' && sentNonBlankString(r.gifts_note)) {
        emitLine(`${c.dim}${r.gifts_note}${c.reset}`);
      }
      if (Array.isArray(r.gifts) && r.gifts.length > 0) {
        emitGiftEntries(r.gifts);
      }

      const unreadChat = sumNumericRecord(r.unread_chat);
      if (unreadChat !== undefined) emitLine(`Unread chat: ${unreadChat.toLocaleString()}`);
      if (typeof r.unread_chat_note === 'string') emitLine(`${c.dim}${r.unread_chat_note}${c.reset}`);
      return true;
    },
    { commands: ['dock'], shapeFallback: true },
  ),

  formatter(
    (r, command) => {
      if (!commandNameEquals(command, 'undock')) return false;
      if (r.action !== 'undock' && r.action !== undefined) return false;
      emitLine(`\n${c.bright}=== Undock ===${c.reset}`);
      return true;
    },
    { commands: ['undock'] },
  ),

  formatter(
    (r) => {
      if (!Array.isArray(r.missions)) return false;
      if (r.missions.length > 0 && !r.missions.every(isRecord)) return false;
      const missions = r.missions.filter(isRecord);

      const rows = missions.map((mission) => ({
        ...mission,
        objectives_summary: objectivesSummary(mission.objectives),
        reward_credits_display: formatFactionRewardCredits(mission.reward_credits),
      }));

      const columns: Array<[string, string[]]> = [
        ['Title', ['title']],
        ['ID', ['template_id']],
        ['Type', ['type']],
        ['Objectives', ['objectives_summary']],
        ['Difficulty', ['difficulty']],
        ['Reward', ['reward_credits_display', 'reward_credits']],
        ['Active', ['active_instances']],
      ];
      insertOptionalColumn(columns, rows, 'Posted by', ['posted_by'], 'Active');

      printCompactTable('Faction Missions', rows, columns, { maxCellWidth: 64 });

      const count = finiteNumber(r.count);
      const maxPosted = finiteNumber(r.max_posted);
      if (count !== undefined && maxPosted !== undefined) {
        emitLine(`${c.dim}posted ${count}/${maxPosted}${c.reset}`);
      }
      if (typeof r.message === 'string' && r.message) {
        emitLine(`${c.dim}${r.message}${c.reset}`);
      }
      return true;
    },
    { commands: ['faction_list_missions'] },
  ),

  formatter(
    (result) => {
      const printed = emitMissionsBoard(result, () => {
        const station = missionBoardStationLine(result);
        if (station) emitLine(`Station: ${station}`);
        emitFixerAccount(result.fixer, station !== undefined);
      });
      if (!printed) return false;
      emitLockedMissions(result.locked_missions);
      return true;
    },
    { commands: ['mission_list'] },
  ),

  formatter((result) => emitActiveMissionView(result), {
    commands: ['mission_active', 'mission_accept', 'mission_abandon'],
  }),

  formatter(
    (r) => {
      if (r.action !== 'distress_signal' && r.distress_type === undefined) return false;
      if (r.distress_type === undefined && r.mission_id === undefined && r.responders_reached === undefined) {
        return false;
      }

      emitLine(`\n${c.bright}=== Distress Signal ===${c.reset}`);
      if (r.distress_type !== undefined) emitLine(`Type: ${r.distress_type}`);
      const poiLabel = r.poi_name && r.poi && r.poi_name !== r.poi ? `${r.poi_name} (${r.poi})` : (r.poi_name ?? r.poi);
      const systemLabel =
        r.system_name && r.system && r.system_name !== r.system
          ? `${r.system_name} (${r.system})`
          : (r.system_name ?? r.system);
      if (poiLabel || systemLabel) {
        const location = poiLabel && systemLabel ? `${poiLabel} @ ${systemLabel}` : (poiLabel ?? systemLabel);
        emitLine(`Location: ${location}`);
      }
      if (r.mission_id !== undefined) {
        emitLine(`Mission ID: ${r.mission_id === '' ? 'none' : r.mission_id}`);
      }
      if (r.responders_reached !== undefined) emitLine(`Responders reached: ${r.responders_reached}`);
      if (r.expires_seconds !== undefined) emitLine(`Expires in: ${r.expires_seconds}s`);
      const towArrives = formatFiniteNumberOrBigint(r.tow_arrives_seconds);
      if (towArrives !== undefined) emitLine(`Tow arrives in: ${towArrives}s`);
      if (typeof r.message === 'string' && r.message) emitLine(r.message);
      return true;
    },
    { commands: ['distress_signal'] },
  ),

  formatter(
    (r) => {
      if (r.type !== 'ships' || !Array.isArray(r.items) || !r.items.every(isRecord)) return false;
      const items = r.items as Array<Record<string, unknown>>;
      const rows: Array<Record<string, unknown>> = items.map((ship) => ({
        ...ship,
        loadout_summary: joinStringIds(ship.default_modules),
        required_items_summary: summarizeShipRequiredItems(ship.required_items),
        availability_summary: formatShipAvailability(ship),
        passive_recipes_summary: summarizePassiveRecipes(ship.passive_recipes),
        bay_display: catalogShipBayDisplay(ship),
      }));
      const columns: Array<[string, string[]]> = [
        ['Name', ['name', 'class_name']],
        ['ID', ['id', 'class_id']],
        ['Class', ['class', 'category']],
        ['Tier', ['tier']],
        ['Empire', ['empire', 'faction']],
        ['Yard', ['shipyard_tier']],
        ['Pilot', ['piloting_required']],
        ['Rep', ['required_reputation']],
        ['Passive Recipes', ['passive_recipes_summary']],
      ];
      insertOptionalColumn(columns, rows, 'Bay', ['bay_display'], 'Rep');
      insertOptionalColumn(
        columns,
        rows,
        'Loadout',
        ['loadout_summary'],
        rows.some((row) => row.bay_display !== undefined) ? 'Bay' : 'Rep',
      );
      insertOptionalColumn(
        columns,
        rows,
        'Req. items',
        ['required_items_summary'],
        rows.some((row) => row.loadout_summary)
          ? 'Loadout'
          : rows.some((row) => row.bay_display !== undefined)
            ? 'Bay'
            : 'Rep',
      );
      insertOptionalColumn(columns, rows, 'Lock', ['prestige_lock'], 'Passive Recipes');
      insertOptionalColumn(
        columns,
        rows,
        'Availability',
        ['availability_summary'],
        rows.some((row) => row.prestige_lock) ? 'Lock' : 'Passive Recipes',
      );
      printCompactTable('Items', rows, columns, { maxCellWidth: 72 });
      const onlyShip = items.length === 1 ? items[0] : undefined;
      if (onlyShip) emitCatalogShipDetail(onlyShip, r);

      const passiveRecipeDetails = firstArray(r, ['passive_recipe_details']);
      if (passiveRecipeDetails) printRecipeRows('Passive Recipes', passiveRecipeDetails, { passive: true });
      printMetadata(r);
      printCatalogTruncationWarning('catalog', r);
      if (r.message) emitLine(`${c.dim}${r.message}${c.reset}`);
      return true;
    },
    { commands: ['catalog'] },
  ),

  formatter(
    (r) => {
      if (r.type !== 'facilities' || !Array.isArray(r.items) || !r.items.every(isRecord)) return false;
      const facilities = r.items as Array<Record<string, unknown>>;
      const rows: Array<Record<string, unknown>> = facilities.map((facility) => {
        const powerSupply = finiteNumber(facility.power_supply);
        const role = facility.required_station_role;
        return {
          ...facility,
          maintenance_display: formatFacilityMaintenanceUpkeep(facility),
          power_supply_display: powerSupply === undefined ? undefined : `${powerSupply.toLocaleString()} supply`,
          player_station_only_display: facility.player_station_only === true ? 'yes' : undefined,
          // Yes only when gate_only is true. Do not name a line or a level.
          gate_only_display: facility.gate_only === true ? 'yes' : undefined,
          // Non-blank string as sent. A finite tier includes 0. Do not copy level.
          station_role_display: typeof role === 'string' && role.trim() !== '' ? role : undefined,
          station_tier_display: formatFiniteNumberAsSent(facility.required_station_tier),
        };
      });
      const columns: Array<[string, string[]]> = [
        ['Name', ['name']],
        ['ID', ['id', 'type_id']],
        ['Category', ['category']],
        ['Level', ['level']],
      ];
      insertOptionalColumn(columns, rows, 'Req. stock', ['maintenance_display'], 'Level');
      insertOptionalColumn(
        columns,
        rows,
        'Power',
        ['power_supply_display', 'power_supply'],
        rows.some((row) => row.maintenance_display !== undefined) ? 'Req. stock' : 'Level',
      );
      insertOptionalColumn(
        columns,
        rows,
        'Build cost',
        ['build_cost'],
        rows.some((row) => row.power_supply_display !== undefined || row.power_supply !== undefined)
          ? 'Power'
          : rows.some((row) => row.maintenance_display !== undefined)
            ? 'Req. stock'
            : 'Level',
      );
      insertOptionalColumn(columns, rows, 'Player station only', ['player_station_only_display']);
      insertOptionalColumn(columns, rows, 'Gate only', ['gate_only_display']);
      insertOptionalColumn(columns, rows, 'Station role', ['station_role_display']);
      insertOptionalColumn(columns, rows, 'Station tier', ['station_tier_display']);
      printCompactTable('Facilities', rows, columns, { maxCellWidth: 72 });
      const onlyFacility = facilities.length === 1 ? facilities[0] : undefined;
      if (onlyFacility) emitCatalogFacilityBuild(onlyFacility);
      printMetadata(r);
      printCatalogTruncationWarning('catalog', r);
      if (r.message) emitLine(`${c.dim}${r.message}${c.reset}`);
      return true;
    },
    { commands: ['catalog'] },
  ),

  // Recipes firstArray treats recipes: [] as a hit.
  formatter(
    (r) => {
      if (r.type !== 'skills' || !Array.isArray(r.items) || !r.items.every(isRecord)) return false;
      const items = r.items as Array<Record<string, unknown>>;
      printCompactTable('Skills', items, catalogSkillTableColumns(items), { maxCellWidth: 72 });
      if (items.length === 1 && items[0]) emitCatalogSkillDetail(items[0]);
      printMetadata(r);
      printCatalogTruncationWarning('catalog', r);
      if (r.message) emitLine(`${c.dim}${r.message}${c.reset}`);
      return true;
    },
    { commands: ['catalog'] },
  ),

  formatter(
    (r) => {
      const recipes = catalogListedRecipes(r);
      if (!recipes) return false;
      printRecipeRows('Recipes', recipes);
      const recipe = recipes[0];
      // produced_by_facilities is response-level; only unambiguous for a single recipe
      if (recipes.length === 1 && recipe && isRecord(recipe)) {
        const venue = classifyRecipeVenue(recipe);
        if (venue !== 'ship passive' && venue !== 'no venue') {
          const producedBy =
            formatProducedByFacilities(r.produced_by_facilities) ??
            formatProducedByFacilityIds(recipe.produced_by_facility_ids);
          if (producedBy) emitLine(`Produced by: ${producedBy}`);
        }
      }
      printMetadata(r);
      printCatalogTruncationWarning('catalog', r);
      if (r.message) emitLine(`${c.dim}${r.message}${c.reset}`);
      return true;
    },
    { commands: ['catalog'] },
  ),

  formatter(
    (r, command) => {
      let matches = GENERIC_LIST_KEYS.filter((key) => {
        const arr = r[key];
        if (!Array.isArray(arr)) return false;
        if (arr.length === 0) return false;
        return arr.every(isRecord);
      });
      if (matches.length === 0) {
        const emptyArrays = GENERIC_LIST_KEYS.filter(
          (key) => Array.isArray(r[key]) && (r[key] as unknown[]).length === 0,
        );
        if (emptyArrays.length === 1) matches = emptyArrays;
      }
      if (matches.length !== 1) return false;

      const key = matches[0];
      if (!key) return false;
      const rows = r[key] as unknown[];
      if (!rows.every(isRecord)) return false;
      if (key === 'missions') {
        if (!emitMissionsBoard(r)) return false;
        printCatalogTruncationWarning(command, r);
        return true;
      }
      const recordRows = (rows as Array<Record<string, unknown>>).map((row) => {
        if (key === 'items') return { ...row, effects_summary: summarizeCatalogItemEffects(row) };
        return row;
      });
      const columnCandidates = GENERIC_LIST_COLUMNS_BY_KEY[key] ?? GENERIC_LIST_COLUMNS;
      const columns = scalarColumns(recordRows, columnCandidates);
      if (recordRows.length > 0 && columns.length < 1) return false;

      const title = key
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
      printCompactTable(title, recordRows, columns.length ? columns : [['ID', ['id']]], {
        maxCellWidth: key === 'items' ? 80 : undefined,
      });
      if (key === 'systems' && commandNameEquals(command, 'search_systems')) emitSystemClaimsTable(recordRows);
      const onlyItem = key === 'items' && recordRows.length === 1 ? recordRows[0] : undefined;
      if (
        onlyItem &&
        commandNameEquals(command, 'catalog') &&
        r.type === 'items' &&
        typeof onlyItem.slot !== 'string'
      ) {
        emitCatalogItemDetail(onlyItem, r);
      }
      printMetadata(r);
      printCatalogTruncationWarning(command, r);
      if (r.message) emitLine(`${c.dim}${r.message}${c.reset}`);
      return true;
    },
    { shapeFallback: true },
  ),

  formatter(
    (r, command) => {
      const action = typeof r.action === 'string' ? r.action : undefined;
      const isDismantleCommand =
        commandNameEquals(command, 'facility_dismantle') ||
        commandNameEquals(command, 'faction_dismantle') ||
        action === 'dismantle' ||
        action === 'faction_dismantle';
      if (!isDismantleCommand) return false;
      if (typeof r.facility_id !== 'string' || !r.facility_id) return false;
      if (r.package_count === undefined && !Array.isArray(r.materials_to_package)) return false;

      const title =
        action === 'faction_dismantle' || commandNameEquals(command, 'faction_dismantle')
          ? 'Faction Dismantle'
          : 'Dismantle';
      emitLine(`\n${c.bright}=== ${title} ===${c.reset}`);
      if (r.facility_name !== undefined) emitLine(`Facility: ${r.facility_name}`);
      if (r.facility_type !== undefined) emitLine(`Type: ${r.facility_type}`);
      emitLine(`Facility ID: ${r.facility_id}`);
      if (r.base_id !== undefined) emitLine(`Base: ${r.base_id}`);
      if (r.package_count !== undefined) emitLine(`Packages to produce: ${r.package_count}`);
      if (r.ticks_to_complete !== undefined) emitLine(`Ticks to complete: ${r.ticks_to_complete}`);
      if (r.complete_tick !== undefined) emitLine(`Complete tick: ${r.complete_tick}`);

      const materials = Array.isArray(r.materials_to_package) ? r.materials_to_package.filter(isRecord) : [];
      if (materials.length) {
        printCompactTable(
          'Materials to package',
          materials.map((row) => ({
            item_id: row.item_id,
            quantity: row.quantity,
          })),
          [
            ['Item', ['item_id']],
            ['Qty', ['quantity']],
          ],
        );
      }

      if (typeof r.hint === 'string' && r.hint) {
        emitLine(`\n${c.yellow}${r.hint}${c.reset}`);
      }
      if (typeof r.message === 'string' && r.message) {
        emitLine(`${c.dim}${r.message}${c.reset}`);
      }
      return true;
    },
    {
      commands: ['facility_dismantle', 'faction_dismantle'],
      shapeFallback: true,
    },
  ),

  // Outpost and jump-gate dismantle. No kind field; the header is not chosen from item ids.
  formatter(
    (r, command) => {
      if (!commandNameEquals(command, 'dismantle_outpost')) return false;
      if (typeof r.base_id !== 'string' || typeof r.name !== 'string') return false;
      if (r.kit_item === undefined && r.kit_refunded === undefined && !Object.hasOwn(r, 'items_returned')) {
        return false;
      }

      emitLine(`\n${c.bright}=== Outpost Dismantled ===${c.reset}`);
      emitLine(`Outpost: ${r.name}`);
      emitLine(`Base ID: ${r.base_id}`);
      const kitItem = sentNonBlankString(r.kit_item);
      if (kitItem !== undefined) emitLine(`Kit returned: ${kitItem}`);
      if (r.kit_refunded !== undefined) {
        emitLine(`Kit refunded: ${formatYesNo(r.kit_refunded) ?? r.kit_refunded}`);
      }
      const returned = itemsReturnedLine(r.items_returned);
      if (returned !== undefined) emitLine(returned);
      if (r.fee_refunded !== undefined) {
        emitLine(`Fee refunded: ${formatCount(r.fee_refunded) ?? r.fee_refunded}cr`);
      }
      // Details-level flag only — never the cyan envelope banner
      if (r.auto_undocked !== undefined) {
        emitOptionalValue('Auto-undocked', formatYesNo(r.auto_undocked));
      }
      if (typeof r.hint === 'string' && r.hint) {
        emitLine(`\n${c.yellow}${r.hint}${c.reset}`);
      }
      return true;
    },
    { commands: ['dismantle_outpost'] },
  ),

  formatter(
    (r) => {
      if (!r.message) return false;
      const extraKeys = Object.keys(r).filter((key) => key !== 'message');
      if (extraKeys.length > 1) return false;
      if (extraKeys.some((key) => isRecord(r[key]) || Array.isArray(r[key]))) return false;
      emitLine(`${c.green}OK:${c.reset} ${r.message}`);
      return true;
    },
    { shapeFallback: true },
  ),

  // Before the scalar dump so bulk results expand.
  // A decline must skip shape fallbacks: `results` is also the trade-intel list.
  formatter((r) => renderStationGift(r), {
    commands: ['storage_deposit'],
    suppressShapeFallbackOnDecline: true,
  }),

  // Conservative fallback for scalar-only action responses.
  formatter(
    (r, command) => {
      // Return before emitLine so a non-record goodwill or a rejected station gift cannot print a partial receipt.
      if (commandNameEquals(command, 'storage_deposit') && storageDepositScalarRejected(r)) return false;
      const depositFixer = commandNameEquals(command, 'storage_deposit') && isRecord(r.fixer) ? r.fixer : undefined;
      const depositGoodwill =
        commandNameEquals(command, 'storage_deposit') && isRecord(r.goodwill) ? r.goodwill : undefined;
      const travelOrJump = commandNameEquals(command, 'travel') || commandNameEquals(command, 'jump');
      const jumpCommand = commandNameEquals(command, 'jump');
      const insuranceBuy = commandNameEquals(command, 'insurance_buy');
      const entries = Object.entries(r).filter(([key, value]) => {
        if (depositFixer && key === 'fixer') return false;
        if (depositGoodwill && key === 'goodwill') return false;
        if (travelOrJump && key === 'poi_hazard' && isRecord(value)) return false;
        if (travelOrJump && key === 'mines') return false;
        if (travelOrJump && (key === 'claims' || key === 'local_laws' || key === 'local_laws_etag')) return false;
        if (isEmptyNoExpiryDeadline(r, key, value)) return false;
        if (isAliasCopiedDumpKey(r, key)) return false;
        // Omitted or non-numeric refunded is not 0. A bigint must stay on this receipt.
        if (insuranceBuy && key === 'refunded') return exactSentCount(value) !== undefined;
        return presentCount(value) !== undefined;
      });
      const isStorageTransfer =
        commandNameEquals(command, 'storage_deposit') || commandNameEquals(command, 'storage_withdraw');
      const maxEntries = isStorageTransfer ? 24 : 16;
      if (!entries.length || entries.length > maxEntries) return false;
      if (
        entries.some(
          ([key, value]) =>
            !(insuranceBuy && key === 'refunded' && typeof value === 'bigint') &&
            !isScalarDisplayValue(value) &&
            !Array.isArray(value),
        )
      ) {
        return false;
      }
      const hasActionMarker =
        typeof r.action === 'string' ||
        typeof r.success === 'boolean' ||
        typeof r.message === 'string' ||
        entries.some(([key]) => key.endsWith('_id') || key === 'id');
      if (!hasActionMarker) return false;

      emitLine(`\n${c.bright}=== ${titleForScalarAction(r.action ?? command)} ===${c.reset}`);
      if (travelOrJump) {
        const hazard = formatHazardTypeSeverity(r.poi_hazard);
        if (hazard !== undefined) emitLine(`${c.cyan}Hazard:${c.reset} ${hazard}`);
      }
      for (const [key, value] of entries) {
        if (Array.isArray(value)) {
          emitLine(`${labelForScalarKey(key)}: ${value.length} item(s)`);
        } else {
          emitLine(`${labelForScalarKey(key)}: ${String(value)}`);
        }
      }
      if (entries.length === 1 && r.action !== undefined) emitLine(`${c.green}OK${c.reset}`);
      if (depositGoodwill) emitReceiptGoodwill(depositGoodwill);
      if (depositFixer) emitFixerAccount(depositFixer, true);
      if (jumpCommand) emitJumpArrivalLawBlocks(r);
      if (travelOrJump) emitPoiVisibleMines(r);
      return true;
    },
    { commands: ['storage_deposit', 'storage_withdraw'], shapeFallback: true },
  ),
];
