import {
  formatHazardPercent,
  hazardResistanceParts,
  summarizeCombatSpecialEffects,
  summarizeEffect,
  summarizeModuleBonuses,
} from './combat-effects.ts';
import { c, emitLine, finiteNumber, formatFiniteNumberAsSent, isRecord } from './helpers.ts';

const DEDICATED_MODULE_BONUS_KEYS = [
  'reach',
  'accuracy_bonus',
  'scramble_power',
  'disruptor_power',
  'webify_strength',
  'cloak_strength',
  'salvage_bonus',
  'scanner_power',
  'survey_power',
  'armor_repair_rate',
  'remote_repair_power',
  'tow_speed_penalty',
  'crew_capacity_bonus',
  'marine_capacity_bonus',
  'latch_strength',
  'latch_resistance',
  'boarding_defense_bonus_pct',
  'crew_combat_bonus_pct',
  'marine_combat_bonus_pct',
  'medical_treatment_rate',
  'fleet_triage_pct',
  'boarding_capability',
  'boarding_contact_defense',
  'remote_medical_treatment',
  'hazard_resistance',
  'hazard_mining_reduction',
  'hazard_scan_filter',
  'telescope_grade',
] as const;

export function packageOperationLabel(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (formatCatalogYesNo(value)) return formatCatalogYesNo(value);
  }
  return undefined;
}

export function joinStringIds(value: unknown): string {
  if (!Array.isArray(value)) return '';
  if (!value.every((id) => typeof id === 'string')) return '';
  return value.filter((id) => id.length > 0).join(', ');
}

export function summarizeNamedItemQuantities(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value
    .filter(isRecord)
    .map((item) => {
      const quantity = item.quantity ?? '?';
      const name = item.name ?? item.item_name ?? item.item_id ?? item.id ?? 'item';
      return `${quantity}x ${name}`;
    })
    .join(', ');
}

export function summarizePassiveRecipes(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value.filter((recipe) => typeof recipe === 'string').join(', ');
}

export function formatShipAvailability(ship: Record<string, unknown>): string {
  const parts: string[] = [];
  if (ship.hidden === true) parts.push('hidden');
  if (ship.legacy === true) parts.push('legacy');
  return parts.join(', ');
}

const SHIP_PASSIVE_CATEGORY = 'Ship Passive';
const FACILITY_ONLY_CATEGORY = 'Facility Only';

export type RecipeVenue = 'ship passive' | 'craftable' | 'facility only' | 'no venue';

/** Empty array is present; non-array is absent. */
function stringIdList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((id): id is string => typeof id === 'string');
}

export function classifyRecipeVenue(recipe: Record<string, unknown>, options: { passive?: boolean } = {}): RecipeVenue {
  if (options.passive === true) return 'ship passive';
  if (recipe.ship_passive === true || recipe.passive === true) return 'ship passive';
  if (recipe.category === SHIP_PASSIVE_CATEGORY) return 'ship passive';

  const hand = recipe.hand_craftable;
  const facilityIds = stringIdList(recipe.produced_by_facility_ids);

  // Boolean hand_craftable stays decisive so cached dumps keep their venue.
  if (typeof hand === 'boolean') {
    if (hand) return 'craftable';
    if (facilityIds && facilityIds.length > 0) return 'facility only';
    if (facilityIds && facilityIds.length === 0) return 'no venue';
    if (recipe.category === FACILITY_ONLY_CATEGORY || recipe.facility_only === true) {
      return 'facility only';
    }
    return 'no venue';
  }

  if (recipe.facility_only === true) {
    if (facilityIds && !facilityIds.some((id) => id.length > 0)) return 'no venue';
    return 'facility only';
  }
  if (recipe.facility_only === undefined && recipe.category === FACILITY_ONLY_CATEGORY) return 'facility only';
  return 'craftable';
}

export function formatProducedByFacilities(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts: string[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const id = entry.definition_id;
    const name = entry.name;
    if (typeof id !== 'string' || id === '' || typeof name !== 'string' || name === '') continue;
    parts.push(formatFiniteNumberAsSent(entry.level) ? `${name} (${id}, L${entry.level})` : `${name} (${id})`);
  }
  return parts.length ? parts.join(', ') : undefined;
}

export function formatProducedByFacilityIds(value: unknown): string | undefined {
  const ids = stringIdList(value);
  if (!ids) return undefined;
  const remaining = ids.filter((id) => id.length > 0);
  return remaining.length ? remaining.join(', ') : undefined;
}

export function formatCatalogYesNo(value: unknown): string | undefined {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return undefined;
}

export function countRecipeVenues(recipes: unknown): Partial<Record<RecipeVenue, number>> | undefined {
  if (!Array.isArray(recipes)) return undefined;
  const counts: Partial<Record<RecipeVenue, number>> = {};
  let counted = 0;
  for (const recipe of recipes) {
    if (!isRecord(recipe)) continue;
    const venue = classifyRecipeVenue(recipe);
    counts[venue] = (counts[venue] ?? 0) + 1;
    counted += 1;
  }
  return counted === 0 ? undefined : counts;
}

function text(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return undefined;
}

function emitCatalogOptional(label: string, value: unknown, indent = ''): void {
  if (value === undefined || value === null || value === '') return;
  emitLine(`${indent}${label}: ${String(value)}`);
}

export function emitCatalogFlag(label: string, value: unknown): void {
  if (value === true) emitLine(`${label}: yes`);
}

export function emitCatalogNumber(label: string, value: unknown, indent = ''): void {
  const number = finiteNumber(value);
  if (number === undefined) return;
  emitLine(`${indent}${label}: ${number}`);
}

export function emitCatalogBonus(label: string, value: unknown): void {
  const number = finiteNumber(value);
  if (number === undefined || number === 0) return;
  emitLine(`${label}: ${number}`);
}

export function emitCatalogPercent(label: string, value: unknown): void {
  const number = finiteNumber(value);
  if (number === undefined || number === 0) return;
  emitLine(`${label}: ${number}%`);
}

function emitDetailsHeader(): void {
  emitLine(`\n${c.bright}Details${c.reset}`);
}

function emitCatalogIdentity(entry: Record<string, unknown>, options: { categoryFallback?: boolean } = {}): void {
  const description = text(entry.description);
  if (description) emitLine(description);

  emitCatalogOptional('Size', entry.size);
  emitCatalogOptional('Base value', entry.base_value);
  const category = options.categoryFallback === false ? entry.category : (entry.category ?? entry.type);
  emitCatalogOptional('Category', category);
  emitCatalogOptional('Class', entry.class_name);
  emitCatalogOptional('Tier', entry.tier);
}

function summarizeLeftoverModuleBonuses(entry: Record<string, unknown>): string {
  const leftover: Record<string, unknown> = { ...entry };
  for (const key of DEDICATED_MODULE_BONUS_KEYS) delete leftover[key];
  delete leftover.combat_effects;
  delete leftover.special;
  return summarizeModuleBonuses(leftover);
}

function summarizeCapabilities(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value
    .filter(isRecord)
    .map((capability) => {
      const parts: string[] = [];
      if (typeof capability.type === 'string' && capability.type.trim()) parts.push(capability.type.trim());
      if (typeof capability.flag === 'string' && capability.flag.trim()) parts.push(capability.flag.trim());
      if (capability.value !== undefined && capability.value !== null && capability.value !== '') {
        parts.push(String(capability.value));
      }
      return parts.join(' ');
    })
    .filter(Boolean)
    .join(', ');
}

export function summarizeBuildMaterials(value: unknown): string {
  if (!Array.isArray(value)) return '';
  const parts = value.filter(isRecord).map((item) => {
    const quantity = item.quantity ?? '?';
    const name = item.name ?? item.item_name ?? item.item_id ?? item.id ?? 'item';
    return `${quantity}x ${name}`;
  });
  if (parts.length > 12) return `${parts.slice(0, 12).join(', ')}, ... and ${parts.length - 12} more`;
  return parts.join(', ');
}

function nonBlankSentRole(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

/** Yes only when player_station_only, gate_only, or fuel_input is true. Station role and tier are the sent requirement, not facility level. Fuel input does not name a tank. Gate only does not name a line or a level. The build bill uses the ship quantity and name rules and is not priced. */
export function emitCatalogFacilityBuild(entry: Record<string, unknown>): void {
  const role = nonBlankSentRole(entry.required_station_role);
  if (role !== undefined) emitLine(`Station role: ${role}`);
  // Finite number as sent, including 0. Do not copy level or tier.
  const stationTier = formatFiniteNumberAsSent(entry.required_station_tier);
  if (stationTier !== undefined) emitLine(`Station tier: ${stationTier}`);
  emitCatalogFlag('Fuel input', entry.fuel_input);
  emitCatalogFlag('Player station only', entry.player_station_only);
  emitCatalogFlag('Gate only', entry.gate_only);
  const materials = summarizeBuildMaterials(entry.build_materials);
  if (materials) emitLine(`Build materials: ${materials}`);
  // The key is present only on an artillery battery. A finite number includes 0. No shell damage is invented.
  const artilleryHitChance = formatFiniteNumberAsSent(entry.artillery_hit_chance);
  if (artilleryHitChance !== undefined) emitLine(`Artillery hit chance: ${artilleryHitChance}`);
}

export function emitCatalogItemDetail(entry: Record<string, unknown>, catalog: Record<string, unknown>): void {
  emitDetailsHeader();
  emitCatalogIdentity(entry);
  emitCatalogOptional('Mining group', entry.mining_group);

  const effect = summarizeEffect(entry.effect);
  if (effect) emitLine(`Effect: ${effect}`);

  const packageOperation = packageOperationLabel(entry.package_operation, catalog.package_operation);
  if (packageOperation) emitLine(`Package operation: ${packageOperation}`);
  emitCatalogFacilityBuild(entry);
}

function emitHazardScalar(label: string, value: unknown): void {
  const text = formatHazardPercent(value);
  if (text === undefined) return;
  emitLine(`${label}: ${text}`);
}

function emitHazardModuleStats(entry: Record<string, unknown>): void {
  if (Object.hasOwn(entry, 'hazard_resistance')) {
    const parts = hazardResistanceParts(entry.hazard_resistance);
    if (parts.length > 0) emitLine(`Hazard resistance: ${parts.join(', ')}`);
  }
  if (Object.hasOwn(entry, 'hazard_mining_reduction')) {
    emitHazardScalar('Hazard mining reduction', entry.hazard_mining_reduction);
  }
  if (Object.hasOwn(entry, 'hazard_scan_filter')) emitHazardScalar('Hazard scan filter', entry.hazard_scan_filter);
}

export function emitCatalogModuleDetail(entry: Record<string, unknown>, catalog: Record<string, unknown>): void {
  emitDetailsHeader();
  emitCatalogIdentity(entry, { categoryFallback: false });

  emitCatalogOptional('Slot', entry.slot);
  emitCatalogOptional('Type', entry.type);
  // Yes only when fixed is true. An omitted flag is not "no".
  emitCatalogFlag('Fixed', entry.fixed);
  emitCatalogNumber('CPU', entry.cpu_usage);
  emitCatalogNumber('Power', entry.power_usage);
  emitCatalogBonus('Reach', entry.reach);
  emitCatalogBonus('Accuracy', entry.accuracy_bonus);
  emitCatalogBonus('Scramble', entry.scramble_power);
  emitCatalogBonus('Disruptor', entry.disruptor_power);
  emitCatalogBonus('Webify', entry.webify_strength);
  emitCatalogBonus('Cloak', entry.cloak_strength);
  emitCatalogBonus('Salvage', entry.salvage_bonus);
  emitCatalogBonus('Scanner', entry.scanner_power);
  emitCatalogBonus('Survey', entry.survey_power);
  emitCatalogBonus('Repair', entry.armor_repair_rate);
  emitCatalogBonus('Remote repair', entry.remote_repair_power);
  emitCatalogBonus('Tow penalty', entry.tow_speed_penalty);
  emitCatalogBonus('Crew capacity', entry.crew_capacity_bonus);
  emitCatalogBonus('Marine capacity', entry.marine_capacity_bonus);
  emitCatalogBonus('Latch', entry.latch_strength);
  emitCatalogBonus('Latch resistance', entry.latch_resistance);
  emitCatalogPercent('Boarding defense', entry.boarding_defense_bonus_pct);
  emitCatalogPercent('Crew combat', entry.crew_combat_bonus_pct);
  emitCatalogPercent('Marine combat', entry.marine_combat_bonus_pct);
  emitCatalogBonus('Medical', entry.medical_treatment_rate);
  emitCatalogPercent('Fleet triage', entry.fleet_triage_pct);
  emitCatalogFlag('Boarding', entry.boarding_capability);
  emitCatalogFlag('Boarding contact defense', entry.boarding_contact_defense);
  emitCatalogFlag('Remote medical', entry.remote_medical_treatment);
  emitCatalogNumber('Damage', entry.damage);
  emitCatalogOptional('Damage type', entry.damage_type);
  emitCatalogNumber('Cooldown', entry.cooldown);
  emitCatalogNumber('Magazine', entry.magazine_size);
  // Absent means one item fills the magazine, or one round per shot. Do not substitute 1.
  const roundsPerItem = formatFiniteNumberAsSent(entry.rounds_per_item);
  if (roundsPerItem !== undefined) emitLine(`Rounds per item: ${roundsPerItem}`);
  const roundsPerShot = formatFiniteNumberAsSent(entry.rounds_per_shot);
  if (roundsPerShot !== undefined) emitLine(`Rounds per shot: ${roundsPerShot}`);
  emitCatalogOptional('Ammo', entry.ammo_type);

  const combat = summarizeCombatSpecialEffects(entry.combat_effects);
  if (combat) emitLine(`Combat: ${combat}`);

  emitHazardModuleStats(entry);

  const telescopeGrade = formatFiniteNumberAsSent(entry.telescope_grade);
  if (telescopeGrade !== undefined) emitLine(`Telescope grade: ${telescopeGrade}`);

  const bonuses = summarizeLeftoverModuleBonuses(entry);
  if (bonuses) emitLine(`Bonuses: ${bonuses}`);

  emitCatalogOptional('Special', entry.special);
  emitCatalogFlag('Hidden', entry.hidden);

  const effect = summarizeEffect(entry.effect);
  if (effect) emitLine(`Effect: ${effect}`);

  const packageOperation = packageOperationLabel(entry.package_operation, catalog.package_operation);
  if (packageOperation) emitLine(`Package operation: ${packageOperation}`);
}

export function emitCatalogShipDetail(entry: Record<string, unknown>, _catalog: Record<string, unknown>): void {
  emitDetailsHeader();
  const description = text(entry.description);
  if (description) emitLine(description);

  emitCatalogOptional('Class', entry.class);
  emitCatalogOptional('Tier', entry.tier);
  emitCatalogOptional('Scale', entry.scale);
  emitCatalogOptional('Empire', entry.empire ?? entry.faction);

  emitCatalogNumber('Hull', entry.base_hull);
  const shield = finiteNumber(entry.base_shield);
  if (shield !== undefined) {
    const recharge = finiteNumber(entry.base_shield_recharge);
    const suffix = recharge === undefined ? '' : ` (+${recharge}/tick)`;
    emitLine(`Shield: ${shield}${suffix}`);
  }
  emitCatalogNumber('Armor', entry.base_armor);
  emitCatalogNumber('Speed', entry.base_speed);
  const towSpeed = formatFiniteNumberAsSent(entry.tow_speed_bonus);
  if (towSpeed !== undefined) emitLine(`Tow speed: ${towSpeed}`);
  emitCatalogNumber('Fuel', entry.base_fuel);
  emitCatalogNumber('Cargo', entry.cargo_capacity);
  emitCatalogNumber('CPU', entry.cpu_capacity);
  emitCatalogNumber('Power', entry.power_capacity);

  const weapon = finiteNumber(entry.weapon_slots);
  const defense = finiteNumber(entry.defense_slots);
  const utility = finiteNumber(entry.utility_slots);
  if (weapon !== undefined || defense !== undefined || utility !== undefined) {
    emitLine(`Slots: ${weapon ?? 0} weapon, ${defense ?? 0} defense, ${utility ?? 0} utility`);
  }

  emitCatalogNumber('Crew capacity', entry.crew_capacity);
  emitCatalogNumber('Minimum crew', entry.minimum_crew);
  emitCatalogNumber('Marine capacity', entry.marine_capacity);
  emitCatalogNumber('Latch resistance', entry.latch_resistance);
  emitCatalogPercent('Boarding defense', entry.boarding_defense_bonus_pct);

  emitCatalogNumber('Shipyard tier', entry.shipyard_tier);
  emitCatalogNumber('Build time', entry.build_time);
  if (formatFiniteNumberAsSent(entry.price)) emitLine(`Price: ${entry.price}`);

  const loadout = joinStringIds(entry.default_modules);
  if (loadout) emitLine(`Default loadout: ${loadout}`);

  const requiredItems = summarizeNamedItemQuantities(entry.required_items);
  if (requiredItems) emitLine(`Required items: ${requiredItems}`);

  const pilotingRequired = formatFiniteNumberAsSent(entry.piloting_required);
  if (pilotingRequired !== undefined) emitLine(`Piloting: ${pilotingRequired}`);
  emitCatalogNumber('Reputation', entry.required_reputation);
  emitCatalogOptional('Achievement', entry.required_achievement);
  emitCatalogOptional('Faction achievement', entry.required_faction_achievement);
  emitCatalogFlag('Faction leader', entry.required_faction_leader);
  emitCatalogOptional('Lock', entry.prestige_lock);

  const availability = formatShipAvailability(entry);
  if (availability) emitLine(`Availability: ${availability}`);

  const recipes = summarizePassiveRecipes(entry.passive_recipes);
  if (recipes) emitLine(`Passive recipes: ${recipes}`);

  const capabilities = summarizeCapabilities(entry.inherent_capabilities);
  if (capabilities) emitLine(`Capabilities: ${capabilities}`);

  const materials = summarizeBuildMaterials(entry.build_materials);
  if (materials) emitLine(`Build materials: ${materials}`);

  emitCatalogMobileBase(entry);
}

function emitCatalogNamedRows(label: string, value: unknown, indent: string): void {
  if (!Array.isArray(value)) return;
  const parts: string[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const id = row.id;
    if (typeof id !== 'string' || id === '') continue;
    const name = row.name;
    parts.push(typeof name === 'string' && name !== '' ? `${name} (${id})` : id);
  }
  emitLine(`${indent}${label}: ${parts.length === 0 ? 'none' : parts.join(', ')}`);
}

function emitCatalogMobileBase(entry: Record<string, unknown>): void {
  const base = entry.mobile_base;
  if (!isRecord(base)) return;
  const indent = '  ';
  emitLine('Mobile base:');
  emitCatalogOptional('Archetype', entry.mobile_base_archetype, indent);
  if (typeof base.combat_model === 'string') emitCatalogOptional('Combat', base.combat_model, indent);
  const shipModules = formatCatalogYesNo(base.ship_modules);
  if (shipModules) emitLine(`${indent}Ship modules: ${shipModules}`);
  emitCatalogNumber('Production slots', base.production_slots, indent);
  emitCatalogNumber('Weapon mounts', base.weapon_mounts, indent);
  emitCatalogNumber('Storage per item', base.storage_capacity_per_item, indent);
  emitCatalogNumber('Fuel capacity', base.fuel_capacity, indent);
  if (Array.isArray(base.services)) {
    const services = base.services.filter(
      (service): service is string => typeof service === 'string' && service !== '',
    );
    emitLine(`${indent}Services: ${services.length === 0 ? 'none' : services.join(', ')}`);
  }
  emitCatalogNamedRows('Built-in', base.built_in_facilities, indent);
  emitCatalogNamedRows('Weapons', base.default_weapon_facilities, indent);
}

export function summarizeBonusPerLevel(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const parts: string[] = [];
  for (const [key, raw] of Object.entries(value)) {
    const n = finiteNumber(raw);
    if (n === undefined) continue;
    parts.push(`${key} ${n}`);
  }
  return parts.length ? parts.join(', ') : undefined;
}

export function catalogSkillTableColumns(rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [
    ['Name', ['name']],
    ['ID', ['id']],
    ['Category', ['category']],
    ['Max', ['max_level']],
  ];
  if (rows.some((row) => typeof row.empire_restriction === 'string' && row.empire_restriction.trim())) {
    columns.push(['Empire', ['empire_restriction']]);
  }
  return columns;
}

export function emitCatalogSkillDetail(entry: Record<string, unknown>): void {
  emitDetailsHeader();
  const description = text(entry.description);
  if (description) emitLine(description);
  emitCatalogOptional('Training', entry.training_source);
  const bonuses = summarizeBonusPerLevel(entry.bonus_per_level);
  if (bonuses) emitLine(`Bonuses: ${bonuses}`);
  emitCatalogOptional('Empire', entry.empire_restriction);
}
