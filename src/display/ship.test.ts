import { describe, expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
import { withDisplayRenderBuffer } from './helpers.ts';
import { renderStructuredResult } from './index.ts';
import { formatCrewRatio } from './personnel.ts';
import {
  baseFixture,
  buildingJumpGate,
  cargoFixture,
  cargoOverCapacityFixture,
  facilitySetRentFixture,
  factionGaragesFixture,
  foundGateSiteFixture,
  listShipsFixture,
  reloadBulkFixture,
  reloadBulkMixedFixture,
  reloadFixture,
  repairFixture,
  repairFleetFixture,
  repairStationFixture,
  repairTargetFixture,
  scrapWreckFixture,
  sellWreckFixture,
  sellWreckModulesFixture,
  sellWreckPartialPayFixture,
  shipFixture,
  shipIncapacitatedFixture,
  shipModuleDrawFixture,
  shipOverCapacityFixture,
  stationInfoContrabandFixture,
  stationInfoJumpGateAlliesFixture,
  stationInfoJumpGateBuiltFixture,
  stationInfoJumpGateFixture,
  treatPersonnelFixture,
  wrecksFixture,
} from './ship.fixtures.ts';
import { emitCargoHold } from './ship.ts';

const options: GlobalOptions = {
  args: [],
  json: false,
  quiet: false,
  plain: true,
  allowUnknown: false,
  dryRun: false,
  noTimestamp: true,
  compact: false,
};

const context = {
  clock: {
    now() {
      return new Date('2026-06-19T00:00:00.000Z');
    },
  },
  output: {
    json: false,
    quiet: false,
    plain: true,
    format: 'table' as const,
    compact: false,
  },
};

function cloneListShips(): Record<string, unknown> {
  return structuredClone(listShipsFixture) as Record<string, unknown>;
}

function cloneShips(fixture: Record<string, unknown>): Array<Record<string, unknown>> {
  return Array.isArray(fixture.ships) ? (fixture.ships as Array<Record<string, unknown>>) : [];
}

function tableHeader(stdout: string): string {
  const headerLine = stdout.split('\n').find((line) => line.includes('|') && line.includes('Name'));
  expect(headerLine).toBeDefined();
  return headerLine ?? '';
}

function tableRow(stdout: string, needle: string): string {
  const row = stdout.split('\n').find((line) => line.includes('|') && line.includes(needle));
  expect(row).toBeDefined();
  return row ?? '';
}

function nameCell(row: string, header: string): string {
  const nameIndex = header.indexOf('Name');
  const classIndex = header.indexOf('Class');
  return row.slice(nameIndex, classIndex);
}

function renderListShips(fixture: Record<string, unknown>, extraOptions: Partial<GlobalOptions> = {}) {
  return renderStructuredResult('list_ships', structuredClone(fixture), { ...options, ...extraOptions }, context);
}

function renderFactionGarages(fixture: Record<string, unknown>, extraOptions: Partial<GlobalOptions> = {}) {
  return renderStructuredResult('faction_garages', structuredClone(fixture), { ...options, ...extraOptions }, context);
}

test('list_ships happy path shows fleet, module types, garage, and footer', () => {
  const rendered = renderListShips(listShipsFixture);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Owned: 2');
  expect(stdout).toContain('Active ship: Burn-Rate Betty (ship-active)');
  expect(stdout).toContain('=== Ships ===');
  expect(stdout).toContain('Burn-Rate Betty');
  expect(stdout).toContain('Dust Devil');
  expect(stdout).toContain('yes');
  expect(stdout).toContain('no');
  expect(stdout).toContain('active (with you)');
  expect(stdout).toContain('stored at Nova Terra Central');
  expect(stdout).toContain('420/420');
  expect(stdout).toContain('240/240');
  expect(stdout).toContain('12');
  expect(stdout).toContain('3');
  expect(stdout).toContain('=== Module types ===');
  expect(stdout).toContain('survey_scanner_ii, mining_laser_i, cargo_expander_iii');
  expect(stdout).toContain('=== Faction garage ===');
  expect(stdout).toContain('Used: 1/4');
  expect(stdout).toContain('Rock Skipper');
  expect(stdout).toContain('Ibis');
  expect(stdout).toContain('12,500 cr');
  expect(stdout).toContain('Use get_ship <id> for the full fit.');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toMatch(/\bStation\b/);

  const header = tableHeader(stdout);
  expect(header).toContain('Class');
  expect(header).toContain('Active');
  expect(header).toContain('Location');
  expect(header).toContain('Hull');
  expect(header).toContain('Fuel');
  expect(header).toContain('Cargo');
  expect(header).toContain('Mods');
  expect(header).toContain('Listing');
  expect(header).toContain('Price');
  expect(header).not.toContain('Station');
  expect(header).not.toContain('Type');

  const bettyCell = nameCell(tableRow(stdout, 'Burn-Rate Betty'), header);
  expect(bettyCell).toContain('Burn-Rate Betty');
  expect(bettyCell).not.toContain('Lithosphere');
});

test('list_ships active_ship_class fallback when no owned row matches', () => {
  const fixture = cloneListShips();
  fixture.active_ship_id = 'ship-missing';
  fixture.active_ship_class = 'lithosphere';

  const stdout = renderListShips(fixture).stdout.join('\n');
  expect(stdout).toContain('Active ship: lithosphere (ship-missing)');
});

test('list_ships prints an id-only active ship', () => {
  const fixture = cloneListShips();
  fixture.active_ship_id = 'ship-x';
  delete fixture.active_ship_class;

  const stdout = renderListShips(fixture).stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Active ship:'));
  expect(line).toBe('Active ship: ship-x');
  expect(line).not.toContain('(');
});

test('list_ships Name falls back to class_name when custom_name is absent', () => {
  const fixture = cloneListShips();
  const ships = cloneShips(fixture);
  const active = ships[0];
  expect(active).toBeDefined();
  if (active) delete active.custom_name;
  fixture.ships = ships;

  const stdout = renderListShips(fixture).stdout.join('\n');
  const header = tableHeader(stdout);
  expect(nameCell(tableRow(stdout, 'ship-active'), header)).toContain('Lithosphere');
  expect(stdout).not.toContain('Burn-Rate Betty');
});

test('list_ships omits module types section when no ship has module_type_ids', () => {
  const fixture = cloneListShips();
  fixture.ships = cloneShips(fixture).map((ship) => {
    const next = { ...ship };
    delete next.module_type_ids;
    return next;
  });

  const stdout = renderListShips(fixture).stdout.join('\n');
  expect(stdout).not.toContain('=== Module types ===');
  expect(stdout).toContain('Use get_ship <id> for the full fit.');
  expect(stdout).toContain('=== Ships ===');
});

test('list_ships empty owned list still prints ships none and populated garage', () => {
  const fixture = {
    count: 0,
    ships: [],
    faction_garage_used: 1,
    faction_garage_capacity: 4,
    faction_garage: listShipsFixture.faction_garage,
  };

  const stdout = renderListShips(fixture).stdout.join('\n');
  expect(stdout).toContain('Owned: 0');
  expect(stdout).toContain('=== Ships ===');
  expect(stdout).toContain('(None)');
  expect(stdout).toContain('=== Faction garage ===');
  expect(stdout).toContain('Rock Skipper');
  expect(stdout).not.toContain('=== Response ===');
});

test('list_ships omits faction garage when garage keys are absent', () => {
  const fixture = cloneListShips();
  delete fixture.faction_garage;
  delete fixture.faction_garage_used;
  delete fixture.faction_garage_capacity;

  const stdout = renderListShips(fixture).stdout.join('\n');
  expect(stdout).toContain('=== Ships ===');
  expect(stdout).toContain('Burn-Rate Betty');
  expect(stdout).not.toContain('=== Faction garage ===');
  expect(stdout).not.toContain('Rock Skipper');
});

test('list_ships listing columns appear only when listing fields are present', () => {
  const withListing = tableHeader(renderListShips(listShipsFixture).stdout.join('\n'));
  expect(withListing).toContain('Listing');
  expect(withListing).toContain('Price');

  const fixture = cloneListShips();
  fixture.ships = cloneShips(fixture).map((ship) => {
    const next = { ...ship };
    delete next.listing_id;
    delete next.listing_price;
    delete next.listing_base_id;
    return next;
  });
  const withoutListing = tableHeader(renderListShips(fixture).stdout.join('\n'));
  expect(withoutListing).not.toContain('Listing');
  expect(withoutListing).not.toContain('Price');
});

test('list_ships omits Cargo and Mods when owned ships lack cargo_used and modules', () => {
  const fixture = cloneListShips();
  for (const ship of cloneShips(fixture)) {
    delete ship.cargo_used;
    delete ship.modules;
  }

  const header = tableHeader(renderListShips(fixture).stdout.join('\n'));
  expect(header).not.toContain('Cargo');
  expect(header).not.toContain('Mods');
});

test('list_ships prints a zero listing price', () => {
  const fixture = cloneListShips();
  const ships = cloneShips(fixture);
  const listed = ships[1];
  if (!listed) throw new Error('expected listed ship');
  listed.listing_price = 0;
  fixture.ships = ships;

  const stdout = renderListShips(fixture).stdout.join('\n');
  const header = tableHeader(stdout);
  expect(header).toContain('Price');
  expect(tableRow(stdout, 'Dust Devil')).toContain('0 cr');
});

test('list_ships JSON mode keeps original field names', () => {
  const rendered = renderListShips(listShipsFixture, { json: true, format: 'json' });
  const stdout = rendered.stdout.join('\n');
  expect(stdout).not.toContain('=== Ships ===');
  const parsed = JSON.parse(stdout) as {
    ships: Array<{ custom_name?: string; module_type_ids?: string[]; is_active?: boolean }>;
    faction_garage: Array<{ ship_id?: string }>;
  };
  expect(parsed.ships[0]?.custom_name).toBe('Burn-Rate Betty');
  expect(parsed.ships[0]?.module_type_ids).toEqual(['survey_scanner_ii', 'mining_laser_i', 'cargo_expander_iii']);
  expect(parsed.faction_garage[0]?.ship_id).toBe('ship-garage');
  expect(parsed.ships[1]?.is_active).toBe(false);
});

test('list_ships Active column prints yes/no instead of true/false', () => {
  const stdout = renderListShips(listShipsFixture).stdout.join('\n');
  expect(stdout).toMatch(/\|\s*yes\s*\|/);
  expect(stdout).toMatch(/\|\s*no\s*\|/);
  expect(stdout).not.toMatch(/\|\s*true\s*\|/);
  expect(stdout).not.toMatch(/\|\s*false\s*\|/);
});

test('list_ships declines envelopes without ships, garage array, or count', () => {
  const stdout = renderListShips({ message: 'ok' }).stdout.join('\n');
  expect(stdout).not.toContain('=== Ships ===');
  expect(stdout).not.toContain('=== Faction garage ===');
  expect(stdout.includes('=== Response ===') || stdout.includes('OK:')).toBe(true);
});

test('list_ships empty garage with used/capacity prints one heading and none', () => {
  const active = listShipsFixture.ships[0];
  expect(active).toBeDefined();
  const fixture = {
    count: 1,
    ships: active ? [active] : [],
    faction_garage: [],
    faction_garage_used: 0,
    faction_garage_capacity: 4,
  };

  const stdout = renderListShips(fixture).stdout.join('\n');
  expect(stdout).toContain('=== Faction garage ===');
  expect(stdout).toContain('Used: 0/4');
  expect(stdout).toContain('(None)');
  expect(stdout.split('=== Faction garage ===').length - 1).toBe(1);
});

test('list_ships does not truncate a 36-character ship UUID', () => {
  const stdout = renderListShips(listShipsFixture).stdout.join('\n');
  expect(stdout).toContain('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
  expect(stdout).not.toContain('aaaaaaa...');
  expect(stdout).not.toContain('aaaaaaaa-bbbb-cccc-dddd-eeeeeee...');
});

test('faction_garages happy path shows stations and ships', () => {
  const rendered = renderFactionGarages(factionGaragesFixture);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Faction garages ===');
  expect(stdout).toContain('Stations: 2');
  expect(stdout).toContain('Ships: 2');
  expect(stdout).toContain('=== Nova Terra Central (nova_terra_central) ===');
  expect(stdout).toContain('System: Sol');
  expect(stdout).toContain('Used: 1/4');
  expect(stdout).toContain('Rock Skipper');
  expect(stdout).toContain('Ibis');
  expect(stdout).toContain('ship-garage');
  expect(stdout).toContain('=== Alpha Centauri Colonial Station (alpha_centauri_colonial_station) ===');
  expect(stdout).toContain('System: Alpha Centauri');
  expect(stdout).toContain('Claim Candidate');
  expect(stdout).toContain('Fabrini');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_garages empty stations prints totals only', () => {
  const stdout = renderFactionGarages({
    station_count: 0,
    total_ships: 0,
    stations: [],
  }).stdout.join('\n');

  expect(stdout).toContain('=== Faction garages ===');
  expect(stdout).toContain('Stations: 0');
  expect(stdout).toContain('Ships: 0');
  expect(stdout).not.toContain('Used:');
  expect(stdout).not.toContain('System:');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_garages omits optional station and ship names when absent', () => {
  const stdout = renderFactionGarages({
    station_count: 1,
    total_ships: 1,
    stations: [
      {
        base_id: 'nova_terra_central',
        used: 1,
        capacity: 4,
        ships: [
          {
            ship_id: 'ship-garage',
            class_id: 'prospector',
            depositor_id: 'player-1',
            deposited_tick: 12050,
          },
        ],
      },
    ],
  }).stdout.join('\n');

  expect(stdout).toContain('=== nova_terra_central ===');
  expect(stdout).toContain('prospector');
  expect(stdout).toContain('player-1');
  expect(stdout).not.toContain('System:');
  expect(stdout).not.toContain('Nova Terra Central');
  expect(stdout).not.toContain('Rock Skipper');
  expect(stdout).not.toContain('Ibis');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_garages omits System when system_name is empty', () => {
  const stdout = renderFactionGarages({
    station_count: 1,
    total_ships: 1,
    stations: [
      {
        base_id: 'nova_terra_central',
        system_name: '',
        used: 1,
        capacity: 4,
        ships: [
          {
            ship_id: 'ship-garage',
            class_id: 'prospector',
            depositor_id: 'player-1',
            deposited_tick: 12050,
          },
        ],
      },
    ],
  }).stdout.join('\n');

  expect(stdout).not.toContain('System:');
});

test('faction_garages station with empty ships prints none', () => {
  const stdout = renderFactionGarages({
    station_count: 1,
    total_ships: 0,
    stations: [
      {
        base_id: 'nova_terra_central',
        base_name: 'Nova Terra Central',
        used: 0,
        capacity: 4,
        ships: [],
      },
    ],
  }).stdout.join('\n');

  expect(stdout).toContain('=== Nova Terra Central (nova_terra_central) ===');
  expect(stdout).toContain('Used: 0/4');
  expect(stdout).toContain('(None)');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_garages prints Ships: ? when total_ships is omitted', () => {
  const omitted = renderFactionGarages({
    station_count: 0,
    stations: [],
  }).stdout.join('\n');
  expect(omitted).toContain('Ships: ?');
  expect(omitted).not.toContain('Ships: 0');

  const zero = renderFactionGarages({
    station_count: 0,
    total_ships: 0,
    stations: [],
  }).stdout.join('\n');
  expect(zero).toContain('Ships: 0');
  expect(zero).not.toContain('Ships: ?');
});

test('faction_garages prints unknown for a nameless station', () => {
  const stdout = renderFactionGarages({
    station_count: 1,
    total_ships: 0,
    stations: [{}],
  }).stdout.join('\n');

  expect(stdout).toContain('=== unknown ===');
});

test('faction_garages prints Used: ?/? when station used and capacity are omitted', () => {
  const stdout = renderFactionGarages({
    station_count: 1,
    total_ships: 0,
    stations: [{ base_id: 'nova_terra_central' }],
  }).stdout.join('\n');

  expect(stdout).toContain('Used: ?/?');
});

test('list_ships prints Used: 0/? when faction garage capacity is omitted', () => {
  const active = listShipsFixture.ships[0];
  expect(active).toBeDefined();
  const fixture = {
    count: 1,
    ships: active ? [active] : [],
    faction_garage: [],
    faction_garage_used: 0,
  };

  const stdout = renderListShips(fixture).stdout.join('\n');
  expect(stdout).toContain('Used: 0/?');
});

test('list_ships prints the message line when message is non-empty', () => {
  const fixture = cloneListShips();
  fixture.message = 'Fleet roster ready';
  const stdout = renderListShips(fixture).stdout.join('\n');

  expect(stdout).toContain('Fleet roster ready');
});

test('storage_carrier_load prints the carrier-load message', () => {
  const stdout = renderStructuredResult(
    'storage_carrier_load',
    {
      action: 'deposit',
      item_id: 'ship-1',
      message: 'Bay clear.',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Bay clear.');
});

test('storage_carrier_load prints Bay Slots Remaining: 0', () => {
  const stdout = renderStructuredResult(
    'storage_carrier_load',
    {
      action: 'deposit',
      item_id: 'ship-1',
      bay_slots_remaining: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Bay Slots Remaining: 0');
});

function renderShip(fixture: Record<string, unknown>) {
  return renderStructuredResult('get_ship', structuredClone(fixture), options, context);
}

test('formatCrewRatio prints occupancy and omits missing or non-finite counts', () => {
  expect(formatCrewRatio(shipFixture.ship)).toBe('4/6');
  expect(formatCrewRatio(shipIncapacitatedFixture.ship)).toBe('0/6');
  expect(formatCrewRatio({ name: 'Bare' })).toBeUndefined();
  expect(formatCrewRatio({ personnel: { fit_crew: 4 } })).toBeUndefined();
  expect(formatCrewRatio({ personnel: { fit_crew: Number.NaN }, effective_crew_capacity: 6 })).toBeUndefined();
});

test('get_ship prints healthy personnel after berths and before modules', () => {
  const stdout = renderShip(shipFixture).stdout.join('\n');
  expect(stdout).toContain('Crew: 4/6 fit (min 3)');
  expect(stdout).toContain('Marines: 2/4 fit');
  expect(stdout).toContain('Efficiency: 67%');
  expect(stdout).toContain('Operational speed: 8');
  expect(stdout).not.toContain('injured');
  expect(stdout).not.toContain('INCAPACITATED');
  expect(stdout).not.toContain('Survivor recovery:');
  expect(stdout).not.toContain('undefined');
  const berthsIdx = stdout.indexOf('Berths:');
  const crewIdx = stdout.indexOf('Crew:');
  const modulesIdx = stdout.indexOf('=== Modules ===');
  expect(crewIdx).toBeGreaterThan(berthsIdx);
  expect(modulesIdx).toBeGreaterThan(crewIdx);
});

test('get_ship prints passive recipe ids', () => {
  const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
  fixture.ship.passive_recipes = ['passive_refine_iron_ore'];
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).toContain('Passive Recipes: passive_refine_iron_ore');
});

test('get_ship prints root passive_recipes when ship.passive_recipes is omitted', () => {
  const fixture = structuredClone(shipFixture) as Record<string, unknown> & { ship: Record<string, unknown> };
  delete fixture.ship.passive_recipes;
  fixture.passive_recipes = ['passive_refine_copper'];
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).toContain('Passive Recipes: passive_refine_copper');
});

test('get_ship prints zero and omitted passive-recipe quantities', () => {
  const fixture = structuredClone(shipFixture) as Record<string, unknown>;
  fixture.passive_recipe_details = [
    {
      inputs: [{ item_id: 'iron_ore', quantity: 0 }],
      outputs: [{ item_id: 'fuel_cell' }],
    },
  ];
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).toContain('0x iron_ore');
  expect(stdout).toContain('?x fuel_cell');
});

test('get_ship prints last process tick 0', () => {
  const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
  fixture.ship.last_process_tick = 0;
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).toContain('Passive Processing: last tick 0');
});

test('get_ship omits personnel lines when personnel and scalars are absent', () => {
  const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
  delete fixture.ship.personnel;
  delete fixture.ship.effective_crew_capacity;
  delete fixture.ship.effective_marine_capacity;
  delete fixture.ship.minimum_crew;
  delete fixture.ship.crew_efficiency;
  delete fixture.ship.operational_speed;
  delete fixture.ship.incapacitated;
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).not.toContain('Crew:');
  expect(stdout).not.toContain('Marines:');
  expect(stdout).not.toContain('Efficiency:');
  expect(stdout).not.toContain('Operational speed:');
  expect(stdout).not.toContain('INCAPACITATED');
  expect(stdout).not.toContain('Survivor recovery:');
});

test('get_ship prints incapacitated warning, injured survivors, recovery, and no version', () => {
  const fixture = structuredClone(shipIncapacitatedFixture) as {
    ship: { personnel: Record<string, unknown> };
  };
  fixture.ship.personnel.version = 7;
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).toContain('Crew: 0/6 fit, 2 injured (min 3)');
  expect(stdout).toContain('Marines: 0/4 fit, 1 injured');
  expect(stdout).toContain('Efficiency: 0%');
  expect(stdout).toContain('Operational speed: 0 (base 12)');
  expect(stdout).toContain('INCAPACITATED: no fit crew — ship operations unavailable');
  expect(stdout).toContain('Survivor recovery: 5 ticks (tick 12600)');
  expect(stdout).not.toContain('version');
  expect(stdout).not.toContain('undefined');
  expect(stdout).not.toContain('=== Response ===');
  const incapacitatedIdx = stdout.indexOf('INCAPACITATED:');
  const modulesIdx = stdout.indexOf('=== Modules ===');
  expect(incapacitatedIdx).toBeGreaterThan(stdout.indexOf('Operational speed:'));
  expect(modulesIdx).toBeGreaterThan(incapacitatedIdx);
});

test('get_ship omits efficiency and incapacitated noise and prints recovery 0', () => {
  const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
  delete fixture.ship.crew_efficiency;
  fixture.ship.incapacitated = false;
  fixture.ship.operational_speed = 8;
  fixture.ship.speed = 8;
  fixture.ship.personnel_recovery_ticks_remaining = 0;
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).not.toContain('Efficiency:');
  expect(stdout).not.toContain('INCAPACITATED');
  expect(stdout).toContain('Operational speed: 8');
  expect(stdout).not.toContain('(base 8)');
  expect(stdout).toContain('Survivor recovery: 0 ticks');
});

test('get_ship prints non-integer operational speed without coercing to int', () => {
  const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
  fixture.ship.operational_speed = 8.5;
  fixture.ship.speed = 8.5;
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).toContain('Operational speed: 8.5');
  expect(stdout).not.toContain('Operational speed: 8\n');
  expect(stdout).not.toContain('Operational speed: 9');
  expect(stdout).not.toContain('(base 8.5)');
});

test('get_ship does not warn when incapacitated is not boolean true', () => {
  for (const incapacitated of ['true', 1, 'yes']) {
    const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
    fixture.ship.incapacitated = incapacitated;
    const stdout = renderShip(fixture).stdout.join('\n');
    expect(stdout).not.toContain('INCAPACITATED');
  }
});

test('get_ship omits Survivor recovery when only personnel_recovery_tick is set', () => {
  const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
  delete fixture.ship.personnel_recovery_ticks_remaining;
  fixture.ship.personnel_recovery_tick = 12600;
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).not.toContain('Survivor recovery:');
  expect(stdout).not.toContain('tick 12600');
});

test('get_ship flags only over-capacity ratios', () => {
  const fixture = { ...shipFixture, ship: { ...shipFixture.ship, cpu_used: 40 } };
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).toContain('CPU: 40/34 (over capacity)');
  expect(stdout).toContain('Cargo: 0/1250');
  expect(stdout).toContain('Power: 23/75');
  expect(stdout).not.toContain('Cargo: 0/1250 (over capacity)');
  expect(stdout).not.toContain('Power: 23/75 (over capacity)');
});

test('get_ship prints pre-discount module CPU and power, including 0, beside the discounted lines', () => {
  const stdout = renderShip(shipModuleDrawFixture).stdout.join('\n');
  const lines = stdout.split('\n');
  const cpu = lines.indexOf('CPU: 16/34');
  const moduleCpu = lines.indexOf('Module CPU: 18');
  const power = lines.indexOf('Power: 23/75');
  const modulePower = lines.indexOf('Module power: 0');
  expect(moduleCpu).toBe(cpu + 1);
  expect(power).toBe(moduleCpu + 1);
  expect(modulePower).toBe(power + 1);
  expect(lines[modulePower + 1]).toMatch(/^Slots:/);
  expect(stdout).not.toContain('18/34');
  expect(stdout).not.toContain('0/75');
  expect(stdout).not.toContain('Module CPU: 18 (over capacity)');
  expect(stdout).not.toContain('Module power: 0 (over capacity)');
  expect(stdout).not.toContain('90%');
  expect(stdout).not.toContain('Engineering XP');
  expect(lines[moduleCpu]).not.toContain('%');
  expect(lines[modulePower]).not.toContain('%');
});

test('get_ship omits module CPU and power when both keys are absent', () => {
  const stdout = renderShip(shipFixture).stdout.join('\n');
  expect(stdout).toContain('CPU: 16/34');
  expect(stdout).toContain('Power: 23/75');
  expect(stdout).not.toContain('Module CPU');
  expect(stdout).not.toContain('Module power');
  expect(stdout).not.toContain('Module CPU: ?');
  expect(stdout).not.toContain('Module power: ?');
});

test('get_ship does not mark CPU or Power over capacity from the module draw', () => {
  const fixture = {
    ...shipFixture,
    ship: { ...shipFixture.ship, cpu_used: 16, module_cpu: 40, power_used: 23, module_power: 90 },
  };
  const stdout = renderShip(fixture).stdout.join('\n');
  const lines = stdout.split('\n');
  expect(lines).toContain('CPU: 16/34');
  expect(lines).toContain('Module CPU: 40');
  expect(lines).toContain('Power: 23/75');
  expect(lines).toContain('Module power: 90');
  expect(stdout).not.toContain('CPU: 16/34 (over capacity)');
  expect(stdout).not.toContain('Power: 23/75 (over capacity)');
  expect(stdout).not.toContain('40/34');
  expect(stdout).not.toContain('90/75');
  expect(stdout).not.toContain('(over capacity)');
});

test('get_ship prints a module draw of 0 and a bigint as sent and skips the other key', () => {
  const zeroOnly = { ...shipFixture, ship: { ...shipFixture.ship, module_cpu: 0 } };
  const zeroStdout = renderShip(zeroOnly).stdout.join('\n');
  expect(zeroStdout.split('\n')).toContain('Module CPU: 0');
  expect(zeroStdout).not.toContain('Module power');

  const bigintFixture = {
    ...shipFixture,
    ship: { ...shipFixture.ship, module_cpu: 9007199254740993n, module_power: 0n },
  };
  const bigintStdout = renderShip(bigintFixture).stdout.join('\n');
  expect(bigintStdout.split('\n')).toContain('Module CPU: 9007199254740993');
  expect(bigintStdout.split('\n')).toContain('Module power: 0');
  expect(bigintStdout).not.toContain('9007199254740992');

  const fraction = { ...shipFixture, ship: { ...shipFixture.ship, module_cpu: 18.5, module_power: 0 } };
  expect(renderShip(fraction).stdout.join('\n').split('\n')).toContain('Module CPU: 18.5');
});

test('get_ship prints nothing for a non-number or non-finite module draw', () => {
  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '18', null, true, {}, []]) {
    const fixture = { ...shipFixture, ship: { ...shipFixture.ship, module_cpu: value, module_power: value } };
    const stdout = renderShip(fixture).stdout.join('\n');
    expect(stdout).toContain('CPU: 16/34');
    expect(stdout).not.toContain('Module CPU');
    expect(stdout).not.toContain('Module power');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('Infinity');
    expect(stdout).not.toContain('Module CPU: ?');
  }
});

function shipWithWorkshop(fieldWorkshop: unknown, cargo?: { used: number; capacity: number }) {
  const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
  if (cargo) {
    fixture.ship.cargo_used = cargo.used;
    fixture.ship.cargo_capacity = cargo.capacity;
  }
  if (fieldWorkshop === undefined) delete fixture.ship.field_workshop;
  else fixture.ship.field_workshop = fieldWorkshop;
  return fixture;
}

function cargoLine(stdout: string): string {
  const line = stdout.split('\n').find((entry) => entry.startsWith('Cargo:'));
  expect(line).toBeDefined();
  return line ?? '';
}

test('get_ship prints field workshop state, zero counts, and pause reason as sent', () => {
  const stdout = renderShip(
    shipWithWorkshop(
      { state: 'paused', queued_jobs: 0, reserved_cargo: 0, pause_reason: 'cargo_full' },
      { used: 12, capacity: 60 },
    ),
  ).stdout.join('\n');
  expect(cargoLine(stdout)).toBe('Cargo: 12/60');
  expect(stdout).toContain('=== Field Workshop ===');
  expect(stdout).toContain('State: paused');
  expect(stdout).toContain('Queued jobs: 0');
  expect(stdout).toContain('Reserved cargo: 0');
  expect(stdout).toContain('Pause reason: cargo_full');
  expect(stdout).not.toContain('Free cargo');
  expect(stdout).not.toContain('Free space');
  expect(stdout.indexOf('=== Field Workshop ===')).toBeGreaterThan(stdout.indexOf('Cargo: 12/60'));
  expect(stdout.indexOf('CPU:')).toBeGreaterThan(stdout.indexOf('Pause reason: cargo_full'));
});

test('get_ship prints bigint queued jobs with every digit', () => {
  const stdout = renderShip(shipWithWorkshop({ queued_jobs: 9007199254740993n })).stdout.join('\n');
  expect(stdout).toContain('Queued jobs: 9007199254740993');
});

test('get_ship prints an unknown field workshop state and whitespace pause reason as sent', () => {
  const stdout = renderShip(
    shipWithWorkshop({
      state: 'holding',
      queued_jobs: 2,
      reserved_cargo: 8,
      pause_reason: ' docked ',
    }),
  ).stdout.join('\n');
  expect(stdout).toContain('State: holding');
  expect(stdout).toContain('Queued jobs: 2');
  expect(stdout).toContain('Reserved cargo: 8');
  expect(stdout).toContain('Pause reason:  docked ');
  expect(stdout).not.toContain('State: paused');
  expect(stdout).not.toContain('State: idle');
});

test('get_ship omits an omitted or empty field workshop pause reason and does not invent state', () => {
  const omitted = renderShip(shipWithWorkshop({ state: 'idle', queued_jobs: 0, reserved_cargo: 0 })).stdout.join('\n');
  expect(omitted).toContain('State: idle');
  expect(omitted).toContain('Queued jobs: 0');
  expect(omitted).toContain('Reserved cargo: 0');
  expect(omitted).not.toContain('Pause reason:');

  const empty = renderShip(
    shipWithWorkshop({ state: 'running', queued_jobs: 1, reserved_cargo: 4, pause_reason: '' }),
  ).stdout.join('\n');
  expect(empty).toContain('State: running');
  expect(empty).not.toContain('Pause reason:');

  const missing = renderShip(shipWithWorkshop({ queued_jobs: 0, reserved_cargo: 0 })).stdout.join('\n');
  expect(missing).toContain('=== Field Workshop ===');
  expect(missing).toContain('Queued jobs: 0');
  expect(missing).toContain('Reserved cargo: 0');
  expect(missing).not.toContain('State:');
  expect(missing).not.toContain('idle');
  expect(missing).not.toContain('Pause reason:');
});

test('get_ship omits field workshop when the key is absent or not a record', () => {
  for (const fieldWorkshop of [undefined, null, [], 'paused', 0]) {
    const stdout = renderShip(shipWithWorkshop(fieldWorkshop)).stdout.join('\n');
    expect(stdout).not.toContain('Field Workshop');
    expect(stdout).not.toContain('Queued jobs:');
    expect(stdout).not.toContain('Reserved cargo:');
    expect(stdout).not.toContain('Pause reason:');
  }
  const root = structuredClone(shipFixture) as Record<string, unknown>;
  root.field_workshop = { state: 'running', queued_jobs: 1, reserved_cargo: 1 };
  const stdout = renderShip(root).stdout.join('\n');
  expect(stdout).not.toContain('Field Workshop');
});

test('get_ship does not coerce non-numeric field workshop counts into zero', () => {
  const stdout = renderShip(shipWithWorkshop({ state: 'running', queued_jobs: '0', reserved_cargo: null })).stdout.join(
    '\n',
  );
  expect(stdout).toContain('State: running');
  expect(stdout).not.toContain('Queued jobs:');
  expect(stdout).not.toContain('Reserved cargo:');
});

test('get_state does not synthesize a field workshop block when the key is absent', () => {
  const rendered = renderStructuredResult(
    'get_state',
    {
      player: { username: 'Marlowe' },
      ship: {
        name: 'Deep Survey',
        id: 'ship-1',
        hull: 1,
        max_hull: 2,
        shield: 0,
        max_shield: 1,
        armor: 0,
        fuel: 1,
        max_fuel: 2,
        cargo_used: 12,
        cargo_capacity: 60,
        cpu_used: 1,
        cpu_capacity: 2,
        power_used: 1,
        power_capacity: 2,
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Cargo: 12/60');
  expect(stdout).not.toContain('Field Workshop');
  expect(stdout).not.toContain('Queued jobs:');
  expect(stdout).not.toContain('Reserved cargo:');
  expect(stdout).not.toContain('Pause reason:');
  expect(stdout).not.toContain('Refit available:');
});

test('get_ship prints refit available yes or no and skips an omitted or non-boolean key', () => {
  for (const [value, label] of [
    [true, 'yes'],
    [false, 'no'],
  ] as const) {
    const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
    fixture.ship.refit_available = value;
    fixture.ship.location = 'Parked at Nova Terra';
    const stdout = renderShip(fixture).stdout.join('\n');
    const line = `Refit available: ${label}`;
    expect(stdout).toContain(line);
    expect(stdout.indexOf('Location: Parked at Nova Terra')).toBeLessThan(stdout.indexOf(line));
    expect(stdout.indexOf(line)).toBeLessThan(stdout.indexOf('Hull: 420/420'));
    expect(stdout).not.toContain('Minimum speed');
    expect(stdout.split(line).length - 1).toBe(1);
  }

  const omitted = renderShip(shipFixture).stdout.join('\n');
  expect(omitted).not.toContain('Refit available:');
  expect(omitted).toContain('Hull: 420/420');

  for (const value of [null, 'true', 'false', 0, 1, '']) {
    const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
    fixture.ship.refit_available = value;
    const stdout = renderShip(fixture).stdout.join('\n');
    expect(stdout).not.toContain('Refit available:');
  }

  const root = structuredClone(shipFixture) as Record<string, unknown>;
  root.refit_available = true;
  expect(renderShip(root).stdout.join('\n')).not.toContain('Refit available:');
});

test('get_ship prints a sent default stance and does not invent auto', () => {
  const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown>; modules: unknown };
  fixture.ship.default_stance = ' brace ';
  const stdout = renderShip(fixture).stdout.join('\n');
  const line = 'Default stance:  brace ';
  expect(stdout).toContain(line);
  expect(stdout.indexOf('Class:')).toBeLessThan(stdout.indexOf(line));
  expect(stdout.indexOf(line)).toBeLessThan(stdout.indexOf('Hull: 420/420'));
  expect(stdout.split('Default stance:').length - 1).toBe(1);
  expect(stdout).not.toContain('Stance:');

  const omitted = renderShip(shipFixture).stdout.join('\n');
  expect(omitted).not.toContain('Default stance:');
  expect(omitted).toContain('Hull: 420/420');
  expect(Array.isArray(fixture.modules) ? fixture.modules.length : 0).toBeGreaterThan(0);

  for (const value of ['', '   ', '\n', null, 0, true]) {
    const blank = structuredClone(shipFixture) as { ship: Record<string, unknown> };
    blank.ship.default_stance = value;
    expect(renderShip(blank).stdout.join('\n')).not.toContain('Default stance:');
  }

  const root = structuredClone(shipFixture) as Record<string, unknown>;
  root.default_stance = 'fire';
  expect(renderShip(root).stdout.join('\n')).not.toContain('Default stance:');
});

test('battle_default_stance prints Stance once through the generic action dump', () => {
  const stdout = renderStructuredResult(
    'battle_default_stance',
    { action: 'default_stance', message: 'Opening stance set.', stance: 'auto' },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Default Stance ===');
  expect(stdout).toContain('Stance: auto');
  expect(stdout.split('Stance:').length - 1).toBe(1);
  expect(stdout.split('=== ').length - 1).toBe(1);
  expect(stdout).not.toContain('Default stance:');
});

test('get_ship prints Armor: 0 when armor is 0', () => {
  const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
  fixture.ship.armor = 0;
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).toContain('Armor: 0');
});

test('get_ship prints Armor: 0 when armor is omitted', () => {
  const fixture = structuredClone(shipFixture) as { ship: Record<string, unknown> };
  delete fixture.ship.armor;
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).toContain('Armor: 0');
});

test('get_ship keeps module stats off the table', () => {
  const fixture = structuredClone(shipFixture) as { modules: Array<Record<string, unknown>> };
  const expander = fixture.modules[0];
  if (!expander) throw new Error('ship fixture is missing its first module');
  expander.stats = { cargo_bonus: 50 };
  const stdout = renderShip(fixture).stdout.join('\n');
  const modulesHalf = stdout.split('=== Modules ===')[1] ?? '';
  expect(modulesHalf).not.toContain('Stats');
  expect(modulesHalf).not.toContain('cargo_bonus');
  expect(modulesHalf.split('Cargo Expander III').length - 1).toBe(1);
  expect(modulesHalf).not.toContain('Cargo Expander III (module-1)');
});

function moduleCell(row: string, header: string, label: string): string {
  const start = header.indexOf(label);
  expect(start).toBeGreaterThanOrEqual(0);
  const bar = header.indexOf('|', start);
  return row.slice(start, bar === -1 ? row.length : bar).trim();
}

test('get_ship and get_state module tables print magazine fields when present', () => {
  const fixture = structuredClone(shipFixture) as { modules: Array<Record<string, unknown>> };
  const gun = fixture.modules[0];
  if (!gun) throw new Error('ship fixture is missing its first module');
  gun.current_ammo = 0;
  gun.magazine_size = 5;
  gun.loaded_ammo_name = '  Autocannon Rounds  ';
  gun.ammo_type = 'autocannon';
  gun.loaded_ammo_id = 'ammo_kinetic_small';
  const stdout = renderShip(fixture).stdout.join('\n');
  const modulesHalf = stdout.split('=== Modules ===')[1] ?? '';
  const header = modulesHalf.split('\n').find((line) => line.includes('Slot') && line.includes('ID')) ?? '';
  expect(header).toContain('Current ammo');
  expect(header.indexOf('Size')).toBeLessThan(header.indexOf('Current ammo'));
  expect(header.indexOf('Current ammo')).toBeLessThan(header.indexOf('Magazine'));
  expect(header.indexOf('Magazine')).toBeLessThan(header.indexOf('Loaded ammo'));
  expect(header.indexOf('Loaded ammo')).toBeLessThan(header.indexOf('Ammo type'));
  expect(header.indexOf('Ammo type')).toBeLessThan(header.indexOf('ID'));
  expect(header).not.toContain('Stats');
  const gunRow = tableRow(modulesHalf, 'Cargo Expander III');
  expect(moduleCell(gunRow, header, 'Current ammo')).toBe('0');
  expect(moduleCell(gunRow, header, 'Magazine')).toBe('5');
  expect(moduleCell(gunRow, header, 'Loaded ammo')).toBe('Autocannon Rounds');
  expect(moduleCell(gunRow, header, 'Ammo type')).toBe('autocannon');
  expect(gunRow).not.toContain('ammo_kinetic_small');
  const laserRow = tableRow(modulesHalf, 'Pulse Laser III');
  expect(moduleCell(laserRow, header, 'Current ammo')).toBe('');
  expect(moduleCell(laserRow, header, 'Loaded ammo')).toBe('');

  const plain = renderShip(shipFixture).stdout.join('\n');
  const plainHeader = (plain.split('=== Modules ===')[1] ?? '').split('\n').find((line) => line.includes('Slot')) ?? '';
  expect(plainHeader).not.toContain('Current ammo');
  expect(plainHeader).not.toContain('Magazine');
  expect(plainHeader).not.toContain('Loaded ammo');
  expect(plainHeader).not.toContain('Ammo type');

  const state = renderStructuredResult(
    'get_state',
    {
      modules: [
        {
          module_id: 'gun-1',
          name: 'Percussive Mining Array',
          type: 'utility',
          slot: 'utility',
          size: 10,
          cpu_usage: 2,
          power_usage: 4,
          current_ammo: 0,
          magazine_size: 5,
          loaded_ammo_name: 'Autocannon Rounds',
          ammo_type: 'autocannon',
          stats: { mining_power: 12 },
        },
        {
          module_id: 'laser-1',
          name: 'Mining Laser',
          type: 'utility',
          slot: 'utility',
          size: 10,
          cpu_usage: 1,
          power_usage: 2,
          current_ammo: Number.NaN,
          magazine_size: { size: 4 },
          loaded_ammo_name: '   ',
          ammo_type: '',
          stats: {},
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  const stateModules = state.split('=== Modules ===')[1] ?? '';
  const stateHeader = stateModules.split('\n').find((line) => line.includes('Slot') && line.includes('Stats')) ?? '';
  expect(stateHeader.indexOf('Ammo type')).toBeLessThan(stateHeader.indexOf('ID'));
  expect(stateHeader.indexOf('ID')).toBeLessThan(stateHeader.indexOf('Stats'));
  const arrayRow = tableRow(stateModules, 'Percussive Mining Array');
  expect(moduleCell(arrayRow, stateHeader, 'Current ammo')).toBe('0');
  expect(moduleCell(arrayRow, stateHeader, 'Magazine')).toBe('5');
  expect(moduleCell(arrayRow, stateHeader, 'Loaded ammo')).toBe('Autocannon Rounds');
  expect(moduleCell(arrayRow, stateHeader, 'Ammo type')).toBe('autocannon');
  expect(arrayRow).toContain('mining_power 12');
  const bareRow = tableRow(stateModules, 'Mining Laser');
  expect(moduleCell(bareRow, stateHeader, 'Current ammo')).toBe('');
  expect(moduleCell(bareRow, stateHeader, 'Magazine')).toBe('');
  expect(moduleCell(bareRow, stateHeader, 'Loaded ammo')).toBe('');
  expect(moduleCell(bareRow, stateHeader, 'Ammo type')).toBe('');
  expect(bareRow).not.toContain('NaN');
  expect(bareRow).not.toContain('[object Object]');
});

test('get_ship module table prints a bigint current_ammo as the full digit string', () => {
  const fixture = structuredClone(shipFixture) as { modules: Array<Record<string, unknown>> };
  const gun = fixture.modules[0];
  if (!gun) throw new Error('ship fixture is missing its first module');
  const digits = '9007199254740993';
  gun.current_ammo = BigInt(digits);
  const stdout = renderShip(fixture).stdout.join('\n');
  const modulesHalf = stdout.split('=== Modules ===')[1] ?? '';
  const header = modulesHalf.split('\n').find((line) => line.includes('Slot') && line.includes('ID')) ?? '';
  const gunRow = tableRow(modulesHalf, 'Cargo Expander III');
  expect(moduleCell(gunRow, header, 'Current ammo')).toBe(digits);
});

test('installed modules print Fixed yes only when a row sends true', () => {
  const fixture = structuredClone(shipFixture) as { modules: Array<Record<string, unknown>> };
  const expander = fixture.modules[0];
  const laser = fixture.modules[1];
  if (!expander || !laser) throw new Error('ship fixture is missing modules');
  expander.fixed = true;
  laser.fixed = false;
  const stdout = renderShip(fixture).stdout.join('\n');
  const modulesHalf = stdout.split('=== Modules ===')[1] ?? '';
  const header = modulesHalf.split('\n').find((line) => line.includes('Slot') && line.includes('ID')) ?? '';
  expect(header).toContain('Fixed');
  expect(header.indexOf('Size')).toBeLessThan(header.indexOf('Fixed'));
  expect(header.indexOf('Fixed')).toBeLessThan(header.indexOf('ID'));
  expect(moduleCell(tableRow(modulesHalf, 'Cargo Expander III'), header, 'Fixed')).toBe('yes');
  expect(moduleCell(tableRow(modulesHalf, 'Pulse Laser III'), header, 'Fixed')).toBe('');
  expect(modulesHalf).not.toContain('Fixed: no');
  expect(modulesHalf).not.toContain('| no |');

  const omitted = renderShip(shipFixture).stdout.join('\n');
  expect(omitted.split('=== Modules ===')[1] ?? '').not.toContain('Fixed');

  for (const fixed of [false, 1, 'true', null]) {
    const quiet = structuredClone(shipFixture) as { modules: Array<Record<string, unknown>> };
    for (const row of quiet.modules) row.fixed = fixed;
    const out = renderShip(quiet).stdout.join('\n');
    expect(out.split('=== Modules ===')[1] ?? '').not.toContain('Fixed');
  }

  const state = renderStructuredResult(
    'get_state',
    {
      modules: [
        {
          module_id: 'hull-1',
          name: 'Hull Laser',
          type: 'weapon',
          slot: 'weapon',
          size: 10,
          cpu_usage: 1,
          power_usage: 2,
          fixed: true,
        },
        {
          module_id: 'laser-1',
          name: 'Mining Laser',
          type: 'utility',
          slot: 'utility',
          size: 10,
          cpu_usage: 1,
          power_usage: 2,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  const stateModules = state.split('=== Modules ===')[1] ?? '';
  const stateHeader = stateModules.split('\n').find((line) => line.includes('Slot') && line.includes('Fixed')) ?? '';
  expect(moduleCell(tableRow(stateModules, 'Hull Laser'), stateHeader, 'Fixed')).toBe('yes');
  expect(moduleCell(tableRow(stateModules, 'Mining Laser'), stateHeader, 'Fixed')).toBe('');
  expect(stateModules).not.toContain('Fixed: no');
  expect(stateModules).not.toContain('| no |');
});

test('installed modules gain a Telescope grade column only for a finite grade', () => {
  const fixture = structuredClone(shipFixture) as { modules: Array<Record<string, unknown>> };
  const expander = fixture.modules[0];
  const laser = fixture.modules[1];
  if (!expander || !laser) throw new Error('ship fixture is missing modules');
  expander.telescope_grade = 0;
  laser.telescope_grade = 1.5;
  const stdout = renderShip(fixture).stdout.join('\n');
  const modulesHalf = stdout.split('=== Modules ===')[1] ?? '';
  const header = modulesHalf.split('\n').find((line) => line.includes('Slot') && line.includes('ID')) ?? '';
  expect(header).toContain('Telescope grade');
  expect(header.indexOf('Size')).toBeLessThan(header.indexOf('Telescope grade'));
  expect(header.indexOf('Telescope grade')).toBeLessThan(header.indexOf('ID'));
  expect(moduleCell(tableRow(modulesHalf, 'Cargo Expander III'), header, 'Telescope grade')).toBe('0');
  expect(moduleCell(tableRow(modulesHalf, 'Pulse Laser III'), header, 'Telescope grade')).toBe('1.5');
  expect(modulesHalf).not.toContain('Stellar');
  expect(modulesHalf).not.toContain('Seam Glass');

  const blank = structuredClone(shipFixture) as { modules: Array<Record<string, unknown>> };
  const first = blank.modules[0];
  if (!first) throw new Error('ship fixture is missing its first module');
  first.telescope_grade = 2;
  delete blank.modules[1]?.telescope_grade;
  const mixed = renderShip(blank).stdout.join('\n');
  const mixedHalf = mixed.split('=== Modules ===')[1] ?? '';
  const mixedHeader = mixedHalf.split('\n').find((line) => line.includes('Telescope grade')) ?? '';
  expect(moduleCell(tableRow(mixedHalf, 'Pulse Laser III'), mixedHeader, 'Telescope grade')).toBe('');
  expect(moduleCell(tableRow(mixedHalf, 'Cargo Expander III'), mixedHeader, 'Telescope grade')).toBe('2');

  for (const telescope_grade of ['2', Number.NaN, Number.POSITIVE_INFINITY, null, true]) {
    const quiet = structuredClone(shipFixture) as { modules: Array<Record<string, unknown>> };
    for (const row of quiet.modules) row.telescope_grade = telescope_grade;
    const out = renderShip(quiet).stdout.join('\n');
    expect(out.split('=== Modules ===')[1] ?? '').not.toContain('Telescope grade');
  }

  const omitted = renderShip(shipFixture).stdout.join('\n');
  expect(omitted.split('=== Modules ===')[1] ?? '').not.toContain('Telescope grade');
});

test('get_ship does not flag per-module CPU or Power', () => {
  const stdout = renderShip(shipOverCapacityFixture).stdout.join('\n');
  const modulesHalf = stdout.split('=== Modules ===')[1] ?? '';
  expect(modulesHalf).not.toContain('(over capacity)');
  const expander = tableRow(stdout, 'Cargo Expander III');
  const laser = tableRow(stdout, 'Pulse Laser III');
  expect(expander).toMatch(/\|\s*2\s*\|\s*2\s*\|/);
  expect(laser).toMatch(/\|\s*3\s*\|\s*8\s*\|/);
});

test('get_ship drone bay prints 0 and ? for omitted counters', () => {
  const fixture = structuredClone(shipFixture) as Record<string, unknown>;
  fixture.drone_bay = { bay_count: 0 };
  const stdout = renderShip(fixture).stdout.join('\n');
  expect(stdout).toContain('Bay: 0  Capacity: ?  Deployed: ?');
  expect(stdout).toContain('Bandwidth: ?/?');
});

test('get_cargo flags used over capacity without inventing available', () => {
  const stdout = renderStructuredResult(
    'get_cargo',
    structuredClone(cargoOverCapacityFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Used: 120/100 (over capacity)');
  expect(stdout).not.toContain('(available)');
});

test('get_cargo does not flag equal used and capacity', () => {
  const stdout = renderStructuredResult('get_cargo', structuredClone(cargoFixture), options, context).stdout.join('\n');
  expect(stdout).toContain('Used: 50/100');
  expect(stdout).not.toContain('(over capacity)');
});

test('get_cargo prints over-capacity before available', () => {
  const stdout = renderStructuredResult(
    'get_cargo',
    { ...cargoOverCapacityFixture, available: 5 },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Used: 120/100 (over capacity) (5 available)');
});

test('install_mod ship fallback flags over-capacity CPU', () => {
  const stdout = renderStructuredResult(
    'install_mod',
    structuredClone(shipOverCapacityFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Ship:');
  expect(stdout).toContain('CPU: 40/34 (over capacity)');
});

function renderGetWrecks(fixture: Record<string, unknown> = wrecksFixture, extraOptions: Partial<GlobalOptions> = {}) {
  return renderStructuredResult('wreck_list', structuredClone(fixture), { ...options, ...extraOptions }, context);
}

function cloneWrecksFixture(): { wrecks: Array<Record<string, unknown>> } {
  return structuredClone(wrecksFixture) as { wrecks: Array<Record<string, unknown>> };
}

function wreckAt(fixture: { wrecks: Array<Record<string, unknown>> }, index: number): Record<string, unknown> {
  const wreck = fixture.wrecks[index];
  if (!wreck) throw new Error(`wreck ${index} missing`);
  return wreck;
}

function wreckSection(stdout: string, id: string): string {
  const section = stdout.split('Wreck:').find((part) => part.trimStart().startsWith(id));
  expect(section, id).toBeDefined();
  return section ?? '';
}

test('get_wrecks prints carrion on an age-death body and omits it on a ship wreck', () => {
  const stdout = renderGetWrecks().stdout.join('\n');
  const lucky = wreckSection(stdout, 'wreck-1');
  expect(lucky).toContain('Salvage value: 1250');
  expect(lucky).toContain('Lucky Strike / skiff (Ibis)');
  expect(lucky).toContain('Cargo:');
  expect(lucky).toContain('Modules:');
  expect(lucky).not.toContain('Carrion');

  const cloud = wreckSection(stdout, 'wreck-cloudwhale-age');
  expect(cloud).toContain('Ship: cloudwhale (Elder Cloudwhale)');
  expect(cloud).not.toContain(' / ');
  expect(cloud).toContain('Salvage value: 40');
  expect(cloud).toContain('  Carrion: 12');
  expect(cloud).toContain('Expires tick: 13000');
  expect(cloud).toContain('Expires at: 2026-05-30T00:00:00Z');
  expect(cloud).toMatch(/Salvage value: 40\n {2}Carrion: 12\n {2}Expires tick: 13000/);
  expect(cloud).not.toContain('Cargo:');
  expect(cloud).not.toContain('Modules:');
  expect(cloud).not.toContain('cr');
});

test('get_wrecks prints a zero cargo quantity', () => {
  const fixture = cloneWrecksFixture();
  const cargo = wreckAt(fixture, 0).cargo as Array<Record<string, unknown>>;
  const item = cargo[0];
  if (!item) throw new Error('expected cargo item');
  item.quantity = 0;

  const lucky = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-1');
  expect(lucky).toContain('0x Iron Ore');
  expect(lucky).not.toContain('?x');
});

test('get_wrecks lists cargo from items when cargo is not an array', () => {
  const fixture = cloneWrecksFixture();
  const wreck = wreckAt(fixture, 0);
  delete wreck.cargo;
  wreck.items = [{ name: 'Iron Ore', quantity: 10 }];

  const lucky = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-1');
  expect(lucky).toContain('    - 10x Iron Ore');
});

test('get_wrecks prints a question mark when cargo quantity is omitted', () => {
  const fixture = cloneWrecksFixture();
  const cargo = wreckAt(fixture, 0).cargo as Array<Record<string, unknown>>;
  const item = cargo[0];
  if (!item) throw new Error('expected cargo item');
  delete item.quantity;

  const lucky = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-1');
  expect(lucky).toContain('?x Iron Ore');
});

test('get_wrecks prints cargo item_id when name is absent', () => {
  const fixture = cloneWrecksFixture();
  const cargo = wreckAt(fixture, 0).cargo as Array<Record<string, unknown>>;
  const item = cargo[0];
  if (!item) throw new Error('expected cargo item');
  delete item.name;

  const lucky = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-1');
  expect(lucky).toContain('10x ore_iron');
});

test('get_wrecks prints a question mark when a module has no name or id', () => {
  const fixture = cloneWrecksFixture();
  const modules = wreckAt(fixture, 0).modules as Array<Record<string, unknown>>;
  const fitted = modules[0];
  if (!fitted) throw new Error('expected module');
  delete fitted.name;
  delete fitted.type_id;
  delete fitted.id;

  const lucky = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-1');
  expect(lucky.split('\n')).toContain('    - ?');
});

test('get_wrecks prints module type_id when name is absent', () => {
  const fixture = cloneWrecksFixture();
  const modules = wreckAt(fixture, 0).modules as Array<Record<string, unknown>>;
  const fitted = modules[0];
  if (!fitted) throw new Error('expected module');
  delete fitted.name;

  const lucky = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-1');
  expect(lucky).toContain('    - pulse_laser_i');
});

test('get_wrecks omits the victim suffix when victim_name is omitted', () => {
  const fixture = cloneWrecksFixture();
  delete wreckAt(fixture, 0).victim_name;
  const lucky = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-1');
  const shipLine = lucky.split('\n').find((line) => line.startsWith('  Ship:'));
  expect(shipLine).toBe('  Ship: Lucky Strike / skiff');
});

test('get_wrecks prints Ship unknown when ship name and class are absent', () => {
  const fixture = cloneWrecksFixture();
  const wreck = wreckAt(fixture, 0);
  delete wreck.ship_name;
  delete wreck.ship_class;
  const lucky = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-1');
  const shipLine = lucky.split('\n').find((line) => line.startsWith('  Ship:'));
  expect(shipLine).toContain('Ship: unknown');
});

test('get_wrecks prints wreck_id when id is absent', () => {
  const fixture = cloneWrecksFixture();
  const wreck = wreckAt(fixture, 0);
  delete wreck.id;
  wreck.wreck_id = 'wreck-fallback';
  const stdout = renderGetWrecks(fixture).stdout.join('\n');
  expect(stdout).toContain('Wreck: wreck-fallback');
});

test('get_wrecks prints (No wrecks at this location) for an empty wrecks array', () => {
  const stdout = renderGetWrecks({ wrecks: [] }).stdout.join('\n');
  expect(stdout).toContain('(No wrecks at this location)');
});

test('get_wrecks prints Expires in when expire_tick is absent', () => {
  const fixture = cloneWrecksFixture();
  delete wreckAt(fixture, 1).expire_tick;
  wreckAt(fixture, 1).ticks_remaining = 0;
  const cloud = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-cloudwhale-age');
  expect(cloud).toContain('Expires in: 0 ticks');
});

test('get_wrecks prints an explicit carrion 0', () => {
  const fixture = cloneWrecksFixture();
  wreckAt(fixture, 0).carrion = 0;
  const lucky = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-1');
  expect(lucky).toContain('  Carrion: 0');
  expect(lucky).toMatch(/Salvage value: 1250\n {2}Carrion: 0\n {2}Expires tick: 12050/);
  expect(lucky).not.toContain('0 cr');
  expect(lucky).not.toContain('Carrion: 0.0');
});

test('get_wrecks prints fractional and negative carrion without padding', () => {
  const fraction = cloneWrecksFixture();
  wreckAt(fraction, 1).carrion = 1.5;
  const fractionCloud = wreckSection(renderGetWrecks(fraction).stdout.join('\n'), 'wreck-cloudwhale-age');
  expect(fractionCloud).toContain('  Carrion: 1.5');
  expect(fractionCloud).not.toContain('1.50');
  expect(fractionCloud).not.toContain('1,5');

  const negative = cloneWrecksFixture();
  wreckAt(negative, 1).carrion = -3;
  const negativeCloud = wreckSection(renderGetWrecks(negative).stdout.join('\n'), 'wreck-cloudwhale-age');
  expect(negativeCloud).toContain('  Carrion: -3');
  expect(negativeCloud).not.toContain('Carrion: -3.0');
});

test('get_wrecks omits carrion when the field is absent', () => {
  const fixture = cloneWrecksFixture();
  delete wreckAt(fixture, 1).carrion;
  const stdout = renderGetWrecks(fixture).stdout.join('\n');
  const cloud = wreckSection(stdout, 'wreck-cloudwhale-age');
  expect(cloud).not.toContain('Carrion');
  expect(cloud).toContain('Salvage value: 40');
  expect(cloud).toContain('Expires tick: 13000');
  expect(stdout).not.toContain('Carrion');
});

test.each([
  ['undefined', undefined],
  ['null', null],
  ['empty string', ''],
  ['NaN', Number.NaN],
  ['Infinity', Number.POSITIVE_INFINITY],
  ['negative Infinity', Number.NEGATIVE_INFINITY],
  ['boolean', true],
  ['boolean false', false],
  ['numeric string', '12'],
  ['object', { amount: 12 }],
  ['array', [12]],
])('get_wrecks omits carrion for %s', (_label, value) => {
  const fixture = cloneWrecksFixture();
  wreckAt(fixture, 1).carrion = value;
  const rendered = renderGetWrecks(fixture);
  const stdout = rendered.stdout.join('\n');
  const stderr = rendered.stderr.join('\n');
  const cloud = wreckSection(stdout, 'wreck-cloudwhale-age');
  expect(cloud).not.toContain('Carrion');
  expect(cloud).toContain('Salvage value: 40');
  expect(stdout).not.toContain('Carrion');
  expect(stdout).not.toContain('NaN');
  expect(stdout).not.toContain('Infinity');
  expect(stdout).not.toContain('null');
  expect(stdout).not.toContain('[object Object]');
  expect(stderr).not.toContain('NaN');
});

test('get_wrecks prints bigint carrion with every digit', () => {
  const fixture = cloneWrecksFixture();
  wreckAt(fixture, 1).carrion = 9007199254740993n;
  const cloud = wreckSection(renderGetWrecks(fixture).stdout.join('\n'), 'wreck-cloudwhale-age');
  expect(cloud).toContain('  Carrion: 9007199254740993');
  expect(cloud).not.toContain(',');
  expect(cloud).not.toContain('cr');
});

test('get_wrecks json passes carrion through without a Carrion label', () => {
  const stdout = renderGetWrecks(wrecksFixture, { format: 'json' }).stdout.join('\n');
  const parsed = JSON.parse(stdout) as { count: number; wrecks: Array<Record<string, unknown>> };
  expect(parsed.count).toBe(2);
  expect(parsed.wrecks[0]?.carrion).toBeUndefined();
  expect(parsed.wrecks[1]?.carrion).toBe(12);
  expect(stdout).toContain('"carrion": 12');
  expect(stdout).not.toContain('Carrion:');
});

function renderSellWreck(fixture: Record<string, unknown>) {
  return renderStructuredResult('wreck_sell', structuredClone(fixture), options, context);
}

test('load_ship_into_carrier_bay prints the carrier bay header', () => {
  const stdout = renderStructuredResult(
    'storage_carrier_load',
    {
      action: 'load_ship_into_carrier_bay',
      item_id: 'ship-1',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Load Ship Into Carrier Bay ===');
});

test('sell_wreck prints Offer and Paid when they match', () => {
  const stdout = renderSellWreck(sellWreckFixture).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Sold ===');
  expect(stdout).toContain('Wreck: wreck-1 (skiff)');
  expect(stdout).toContain('Offer: 500 cr');
  expect(stdout).toContain('Paid: 500 cr');
  expect(stdout).toContain('Salvage value: 400 cr');
  expect(stdout).toContain('New balance: 2,400 cr');
  expect(stdout).toContain('Sold wreck.');
  expect(stdout).not.toContain('less than offer');
  expect(stdout).not.toContain('Cargo Value');
  expect(stdout).not.toContain('Total Payout');
  expect(stdout).not.toContain('=== Sell Complete ===');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Modules Stored');
});

test('sell_wreck labels a shortfall when paid is less than offer', () => {
  const stdout = renderSellWreck(sellWreckPartialPayFixture).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Sold ===');
  expect(stdout).toContain('Offer: 500 cr');
  expect(stdout).toContain('Paid: 350 cr (150 cr less than offer)');
  expect(stdout).toContain('New balance: 2,250 cr');
  expect(stdout).toContain('Station manager was short on credits and paid what they could.');
  expect(stdout).not.toContain('=== Sell Complete ===');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Modules Stored');
});

test('sell_wreck does not label a bigint shortfall', () => {
  const fixture = structuredClone(sellWreckPartialPayFixture) as { details: Record<string, unknown> };
  fixture.details.offer = 500n;
  fixture.details.total_payout = 350n;
  const stdout = renderSellWreck(fixture).stdout.join('\n');
  expect(stdout).toContain('Paid: 350 cr');
  expect(stdout).not.toContain('less than offer');
});

test('sell_wreck declines without an offer pair', () => {
  const fixture = structuredClone(sellWreckFixture) as { details: Record<string, unknown> };
  delete fixture.details.offer;
  const stdout = renderSellWreck(fixture).stdout.join('\n');
  expect(stdout).not.toContain('=== Wreck Sold ===');
  expect(stdout).not.toContain('=== Sell Complete ===');
  expect(
    stdout.includes('=== Sell Wreck ===') || stdout.includes('Total Payout') || stdout.includes('=== Response ==='),
  ).toBe(true);
});

test('sell_wreck does not claim a market sell shape', () => {
  const stdout = renderSellWreck({
    details: {
      action: 'sell_wreck',
      wreck_id: 'wreck-1',
      offer: 500,
      total_payout: 500,
      new_balance: 2400,
      item: 'iron_ore',
      quantity_sold: 10,
      fills: [{ quantity: 10, price_each: 50, subtotal: 500 }],
      message: 'Sold items.',
    },
  }).stdout.join('\n');
  expect(stdout).not.toContain('=== Wreck Sold ===');
  expect(stdout).not.toContain('=== Sell Complete ===');
});

test('sell_wreck prints leftover modules stored at the station', () => {
  const stdout = renderSellWreck(sellWreckModulesFixture).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Sold ===');
  expect(stdout).toContain('Offer: 500 cr');
  expect(stdout).toContain('Paid: 500 cr');
  expect(stdout).toContain('=== Modules Stored ===');
  expect(stdout).toContain('Pulse Laser I');
  expect(stdout).toContain('pulse_laser_i');
  expect(stdout).toContain('Cargo Expander I');
  expect(stdout).toContain('cargo_expander_i');
  expect(stdout).toContain('Sold wreck. Leftover modules moved to station storage.');
  expect(stdout).toMatch(/cargo_expander_i\s*\nSold wreck\. Leftover modules moved to station storage\./);
  expect(stdout).not.toMatch(/cargo_expander_i\s*\n\nSold wreck/);
  expect(stdout).not.toContain('item(s)');
  expect(stdout).not.toContain('=== Response ===');
});

test('sell_wreck omits the modules table when modules_stored is empty', () => {
  const fixture = structuredClone(sellWreckFixture) as { details: Record<string, unknown> };
  fixture.details.modules_stored = [];
  const stdout = renderSellWreck(fixture).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Sold ===');
  expect(stdout).toContain('New balance: 2,400 cr');
  expect(stdout).not.toContain('=== Modules Stored ===');
  expect(stdout).not.toContain('(None)');
});

test('sell_wreck omits the modules table when modules_stored is not an array', () => {
  const fixture = structuredClone(sellWreckFixture) as { details: Record<string, unknown> };
  fixture.details.modules_stored = { module_type: 'pulse_laser_i', name: 'Pulse Laser I' };
  const stdout = renderSellWreck(fixture).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Sold ===');
  expect(stdout).not.toContain('=== Modules Stored ===');
  expect(stdout).not.toContain('Pulse Laser I');
});

test('sell_wreck skips non-record and empty name/type module entries', () => {
  const stdout = renderSellWreck({
    details: {
      ...sellWreckFixture.details,
      modules_stored: [
        { module_type: 'pulse_laser_i', name: 'Pulse Laser I' },
        'not-a-record',
        42,
        null,
        undefined,
        { name: '', module_type: '' },
        {},
        { module_type: 'cargo_expander_i' },
        { name: 'Shield Booster I' },
      ],
    },
  }).stdout.join('\n');
  expect(stdout).toContain('=== Modules Stored ===');
  expect(stdout).toContain('Pulse Laser I');
  expect(stdout).toContain('pulse_laser_i');
  expect(stdout).toContain('cargo_expander_i');
  expect(stdout).toContain('Shield Booster I');
  expect(stdout).not.toContain('not-a-record');
  expect(stdout).not.toContain('item(s)');
});

test('sell_wreck keeps whitespace-only module name and type', () => {
  const stdout = renderSellWreck({
    details: {
      ...sellWreckFixture.details,
      modules_stored: [{ module_type: '  pulse_type  ', name: '  Pulse  ' }],
    },
  }).stdout.join('\n');
  expect(stdout).toContain('=== Modules Stored ===');
  expect(stdout).toContain('  Pulse  ');
  expect(stdout).toContain('  pulse_type  ');
});

test('sell_wreck details-only auto_docked does not print a receipt line or banner', () => {
  const stdout = renderSellWreck({
    details: {
      ...sellWreckFixture.details,
      auto_docked: true,
    },
  }).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Sold ===');
  expect(stdout).not.toContain('Auto-docked:');
  expect(stdout).not.toContain('Auto Docked:');
  expect(stdout).not.toContain('[AUTO-DOCKED]');
});

function renderScrapWreck(fixture: Record<string, unknown>) {
  return renderStructuredResult('wreck_scrap', structuredClone(fixture), options, context);
}

test('scrap_wreck prints wreck, storage, value, and expanded materials', () => {
  const stdout = renderScrapWreck(scrapWreckFixture).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Scrapped ===');
  expect(stdout).toContain('Wreck: wreck-1 (skiff)');
  expect(stdout).toContain('Stored at: sol_yard');
  expect(stdout).toContain('Total value: 1,250 cr');
  expect(stdout).toContain('=== Materials ===');
  expect(stdout).toContain('Scrap Metal');
  expect(stdout).toContain('Pulse Laser I');
  expect(stdout).toMatch(/Pulse Laser I\s+\|\s+1\s*\nScrapped wreck\./);
  expect(stdout).not.toMatch(/Pulse Laser I\s+\|\s+1\s*\n\nScrapped wreck\./);
  expect(stdout).not.toContain('Materials: 1 item(s)');
  expect(stdout).not.toContain('=== Scrap Wreck ===');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Action:');
  expect(stdout).not.toContain('=== Lost ===');
});

test('scrap_wreck prints lost with the materials columns, including quantity 0', () => {
  const fixture = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  fixture.details.lost = [
    { item: 'scrap_metal', name: 'Scrap Metal', quantity: 0 },
    { item: 'pulse_laser_i', name: 'Pulse Laser I', quantity: 2 },
  ];
  const stdout = renderScrapWreck(fixture).stdout.join('\n');
  const lost = stdout.split('=== Lost ===')[1] ?? '';
  const materials = stdout.split('=== Materials ===')[1]?.split('=== Lost ===')[0] ?? '';
  expect(stdout).toContain('=== Lost ===');
  expect(stdout.indexOf('=== Materials ===')).toBeLessThan(stdout.indexOf('=== Lost ==='));
  expect(lost).toMatch(/Item\s+\|\s+Qty/);
  expect(lost).toMatch(/Scrap Metal\s+\|\s+0/);
  expect(lost).toMatch(/Pulse Laser I\s+\|\s+2/);
  expect(lost).toContain('Scrapped wreck.');
  expect(materials).not.toMatch(/\|\s+0/);
  expect(stdout).not.toContain('Destination:');
});

test('scrap_wreck prints nothing when lost is omitted, empty, or not material rows', () => {
  expect(renderScrapWreck(scrapWreckFixture).stdout.join('\n')).not.toContain('=== Lost ===');

  const empty = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  empty.details.lost = [];
  expect(renderScrapWreck(empty).stdout.join('\n')).not.toContain('=== Lost ===');

  const nulled = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  nulled.details.lost = null;
  expect(renderScrapWreck(nulled).stdout.join('\n')).not.toContain('=== Lost ===');

  const junk = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  junk.details.lost = ['not-a-record', 0, null];
  expect(renderScrapWreck(junk).stdout.join('\n')).not.toContain('=== Lost ===');
});

test('scrap_wreck omits the materials table when materials is empty', () => {
  const fixture = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  fixture.details.materials = [];
  const stdout = renderScrapWreck(fixture).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Scrapped ===');
  expect(stdout).toContain('Wreck: wreck-1 (skiff)');
  expect(stdout).not.toContain('=== Materials ===');
  expect(stdout).not.toContain('(None)');
});

test('scrap_wreck omits the materials table when materials has no records', () => {
  const fixture = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  fixture.details.materials = ['not-a-record', 4, null];
  const stdout = renderScrapWreck(fixture).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Scrapped ===');
  expect(stdout).not.toContain('=== Materials ===');
  expect(stdout).not.toContain('(None)');
});

test('scrap_wreck omits stored_at, class suffix, and message when missing or empty', () => {
  const fixture = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  fixture.details.stored_at = '';
  fixture.details.ship_class = '';
  fixture.details.message = '';
  const stdout = renderScrapWreck(fixture).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Scrapped ===');
  expect(stdout).toContain('Wreck: wreck-1');
  expect(stdout).not.toContain('(skiff)');
  expect(stdout).not.toContain('Stored at:');
  expect(stdout).not.toContain('Scrapped wreck.');
});

test('scrap_wreck omits stored_at when the field is missing or non-string', () => {
  const missing = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  delete missing.details.stored_at;
  expect(renderScrapWreck(missing).stdout.join('\n')).not.toContain('Stored at:');

  const nonString = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  nonString.details.stored_at = 12;
  expect(renderScrapWreck(nonString).stdout.join('\n')).not.toContain('Stored at:');
});

test('scrap_wreck prints Total value: 0 cr and omits invalid values', () => {
  const zero = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  zero.details.total_value = 0;
  expect(renderScrapWreck(zero).stdout.join('\n')).toContain('Total value: 0 cr');

  const missing = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  delete missing.details.total_value;
  expect(renderScrapWreck(missing).stdout.join('\n')).not.toContain('Total value:');

  const empty = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  empty.details.total_value = '';
  expect(renderScrapWreck(empty).stdout.join('\n')).not.toContain('Total value:');

  const nulled = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  nulled.details.total_value = null;
  expect(renderScrapWreck(nulled).stdout.join('\n')).not.toContain('Total value:');

  const nan = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  nan.details.total_value = Number.NaN;
  expect(renderScrapWreck(nan).stdout.join('\n')).not.toContain('Total value:');

  const infinite = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  infinite.details.total_value = Number.POSITIVE_INFINITY;
  expect(renderScrapWreck(infinite).stdout.join('\n')).not.toContain('Total value:');
});

test('scrap_wreck declines when materials is missing', () => {
  const fixture = structuredClone(scrapWreckFixture) as { details: Record<string, unknown> };
  delete fixture.details.materials;
  const stdout = renderScrapWreck(fixture).stdout.join('\n');
  expect(stdout).not.toContain('=== Wreck Scrapped ===');
});

test('scrap_wreck details-only auto_docked does not print a receipt line or banner', () => {
  const stdout = renderScrapWreck({
    details: {
      ...scrapWreckFixture.details,
      auto_docked: true,
    },
  }).stdout.join('\n');
  expect(stdout).toContain('=== Wreck Scrapped ===');
  expect(stdout).not.toContain('Auto-docked:');
  expect(stdout).not.toContain('Auto Docked:');
  expect(stdout).not.toContain('[AUTO-DOCKED]');
});

test('station refuel omits a reconstructed total when market_cost is a bigint', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      source: 'station',
      fuel: 10,
      fuel_now: 20,
      fuel_max: 100,
      market_cost: 9007199254740993n,
      tax_amount: 10,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Refuel Complete ===');
  expect(stdout).toContain('Fuel tax: 10 cr');
  expect(stdout).toContain('Market cost:');
  expect(stdout.replace(/\D/g, '')).toContain('9007199254740993');
  expect(stdout).not.toContain('Total spent:');
  expect(stdout).not.toContain('9007199254740992');
});

test('station refuel uses numeric cost as Market cost when market cost and tax are omitted', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      source: 'station',
      fuel: 10,
      cost: 40,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Market cost: 40 cr (4 cr/fuel)');
});

test('station refuel prints sent free fuel and reserve subsidy without changing the bill', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      source: 'station',
      fuel: 100,
      fuel_now: 100,
      fuel_max: 100,
      faction_fuel: 10,
      ally_fuel: 5,
      ally_faction_tag: 'NOIR',
      ally_faction_id: 'faction-noir',
      market_cost: 606,
      tax_amount: 200,
      cost: 806,
      reserve_subsidy: 31,
      fuel_price_all_in: 8,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Fuel added: 100');
  expect(stdout).toContain('Faction fuel: 10');
  expect(stdout).toContain('Allied fuel: 5 (NOIR)');
  expect(stdout).not.toContain('faction-noir');
  expect(stdout).toContain('Market cost: 606 cr');
  expect(stdout).toContain('Fuel tax: 200 cr');
  expect(stdout).toContain('Total spent: 806 cr');
  expect(stdout).toContain('Reserve subsidy: 31 cr');
  expect(stdout.indexOf('Fuel added:')).toBeLessThan(stdout.indexOf('Faction fuel:'));
  expect(stdout.indexOf('Faction fuel:')).toBeLessThan(stdout.indexOf('Allied fuel:'));
  expect(stdout.indexOf('Allied fuel:')).toBeLessThan(stdout.indexOf('Market cost:'));
  expect(stdout.indexOf('Total spent:')).toBeLessThan(stdout.indexOf('Reserve subsidy:'));
  expect(stdout).not.toContain('575');
  expect(stdout).not.toContain('Paid fuel');
  expect(stdout).not.toContain('Station fuel');
  expect(stdout).not.toContain('All-in');
  expect(stdout).not.toContain('800 cr');
});

test('station refuel prints zero free fuel and subsidy when those integers are sent', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      source: 'station',
      fuel: 4,
      faction_fuel: 0,
      ally_fuel: 0,
      ally_faction_tag: '   ',
      ally_faction_id: 'ally-1',
      market_cost: 8,
      tax_amount: 8,
      cost: 16,
      reserve_subsidy: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Faction fuel: 0');
  expect(stdout).toContain('Allied fuel: 0 (ally-1)');
  expect(stdout).toContain('Reserve subsidy: 0 cr');
  expect(stdout).toContain('Market cost: 8 cr');
  expect(stdout).toContain('Total spent: 16 cr');
});

test('station refuel omits free fuel and subsidy that are not finite integers', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      source: 'station',
      fuel: 4,
      faction_fuel: 1.5,
      ally_fuel: '2',
      ally_faction_tag: 'NOIR',
      market_cost: 8,
      cost: 8,
      reserve_subsidy: 9007199254740993n,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('Faction fuel');
  expect(stdout).not.toContain('Allied fuel');
  expect(stdout).not.toContain('NOIR');
  expect(stdout).not.toContain('Reserve subsidy');
  expect(stdout).toContain('Market cost: 8 cr');
  expect(stdout).toContain('Total spent: 8 cr');
});

test('non-station refuel does not print faction, allied, or subsidy fields', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      source: 'ship_transfer',
      fuel: 4,
      faction_fuel: 0,
      ally_fuel: 2,
      ally_faction_tag: 'NOIR',
      reserve_subsidy: 31,
      cost: 10,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('Faction fuel');
  expect(stdout).not.toContain('Allied fuel');
  expect(stdout).not.toContain('Reserve subsidy');
  expect(stdout).toContain('Fuel cost: 10 cr');
});

test('refuel prints a zero fuel delta as (0) and not (+0)', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      fuel: 0,
      fuel_now: 20,
      fuel_max: 100,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Ship fuel: 20/100 (0)');
  expect(stdout).not.toContain('(+0)');
});

test('refuel prints Target fuel: 0/100 when target_fuel_now is 0', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      target_fuel_now: 0,
      target_fuel_max: 100,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Target fuel: 0/100');
});

test('refuel ship fuel with fuel omitted', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      fuel_now: 20,
      fuel_max: 100,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Ship fuel: 20/100');
  expect(stdout).not.toContain('Ship fuel: 20/100 (');
});

test('refuel prints a target id without a name', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      target_id: 'player-9',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Target: player-9');
  expect(stdout).not.toContain('Target: player-9 (');
});

test('non-station refuel fuel cost prints Fuel cost for a numeric cost', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      source: 'ship_transfer',
      cost: 100,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Fuel cost: 100 cr');
});

test('bigint ship-transfer cost prints full digit Fuel cost and Total spent', () => {
  const cost = 9007199254740993n;
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      source: 'ship_transfer',
      fuel: 10,
      cost,
    },
    options,
    context,
  ).stdout.join('\n');

  const fuelCost = stdout.split('\n').find((line) => line.startsWith('Fuel cost:'));
  const totalSpent = stdout.split('\n').find((line) => line.startsWith('Total spent:'));
  expect(fuelCost?.replace(/\D/g, '')).toBe('9007199254740993');
  expect(totalSpent?.replace(/\D/g, '')).toBe('9007199254740993');
  expect(stdout).not.toContain('cr/fuel');
});

test('non-station refuel prints a fuel rate when fuel is positive', () => {
  const stdout = renderStructuredResult(
    'refuel',
    {
      action: 'refuel',
      source: 'ship_transfer',
      fuel: 10,
      cost: 100,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Fuel cost: 100 cr (10 cr/fuel)');
});

function renderRepair(fixture: Record<string, unknown>) {
  return renderStructuredResult('repair', structuredClone(fixture), options, context);
}

test('repair kits print hull restored and kits used without fallback', () => {
  const stdout = renderRepair(repairFixture).stdout.join('\n');
  expect(stdout).toContain('=== Repair Complete ===');
  expect(stdout).toContain('Source: kits');
  expect(stdout).toContain('Hull restored: 8');
  expect(stdout).toContain('Hull: 92/100');
  expect(stdout).toContain('Kits used: 1');
  expect(stdout).toContain('Item: Repair Kit (repair_kit)');
  expect(stdout).toContain('Hull repaired.');
  expect(stdout).not.toContain('Has arm:');
  expect(stdout).not.toContain('Cost:');
  expect(stdout).not.toContain('Target:');
  expect(stdout).not.toContain('item(s)');
  expect(stdout).not.toContain('?/?');
  expect(stdout).not.toContain('=== Response ===');
});

test('repair prints Kits used: 0 for kits_used 0', () => {
  const stdout = renderRepair({ action: 'repair', source: 'kits', kits_used: 0 }).stdout.join('\n');
  expect(stdout).toContain('Kits used: 0');
});

test('repair prints an item name without an id', () => {
  const fixture = structuredClone(repairFixture) as Record<string, unknown>;
  delete fixture.item_id;
  const stdout = renderRepair(fixture).stdout.join('\n');
  expect(stdout).toContain('Item: Repair Kit');
  expect(stdout).not.toContain('(repair_kit)');
  expect(stdout).not.toContain('Item: Repair Kit (');
});

test('repair prints an item id without a name', () => {
  const fixture = structuredClone(repairFixture) as Record<string, unknown>;
  delete fixture.item_name;
  const stdout = renderRepair(fixture).stdout.join('\n');
  expect(stdout).toContain('Item: repair_kit');
  expect(stdout).not.toContain('Item: repair_kit (');
  expect(stdout).not.toContain('(Repair Kit)');
});

test('repair station prints restored hull not an overstated kits number', () => {
  const stdout = renderRepair(repairStationFixture).stdout.join('\n');
  expect(stdout).toContain('=== Repair Complete ===');
  expect(stdout).toContain('Source: station');
  expect(stdout).toContain('Hull restored: 3');
  expect(stdout).toContain('Hull: 100/100');
  expect(stdout).toContain('Cost: 1,200 cr');
  expect(stdout).not.toContain('Kits used:');
  expect(stdout).not.toContain('Has arm:');
  expect(stdout).not.toContain('item(s)');
  expect(stdout).not.toContain('=== Response ===');
});

test('repair target prints target hull and restored amount', () => {
  const stdout = renderRepair(repairTargetFixture).stdout.join('\n');
  expect(stdout).toContain('=== Repair Complete ===');
  expect(stdout).toContain('Source: kits');
  expect(stdout).toContain('Hull restored: 8');
  expect(stdout).toContain('Target: Alice (player-id)');
  expect(stdout).toContain('Target hull: 92/100');
  expect(stdout).toContain('Kits used: 1');
  expect(stdout).not.toContain('Hull: ');
  expect(stdout).not.toContain('Has arm:');
  expect(stdout).not.toContain('Cost:');
  expect(stdout).not.toContain('item(s)');
  expect(stdout).not.toContain('=== Response ===');
});

test('one-sided repair target prints Target: Alice and Target: player-id', () => {
  const nameOnly = renderRepair({
    action: 'repair',
    source: 'kits',
    target_player_name: 'Alice',
  }).stdout.join('\n');
  expect(nameOnly).toContain('Target: Alice');
  expect(nameOnly).not.toContain('(');
  expect(nameOnly).not.toContain(')');

  const idOnly = renderRepair({
    action: 'repair',
    source: 'kits',
    target_player_id: 'player-id',
  }).stdout.join('\n');
  expect(idOnly).toContain('Target: player-id');
  expect(idOnly).not.toContain('Alice');
  expect(idOnly).not.toContain('(');
  expect(idOnly).not.toContain(')');
});

test('repair fleet prints pilots and omits hull-restored and kits lines', () => {
  const stdout = renderRepair(repairFleetFixture).stdout.join('\n');
  expect(stdout).toContain('=== Repair Complete ===');
  expect(stdout).toContain('Source: repair_arm');
  expect(stdout).toContain('Has arm: yes');
  expect(stdout).toContain('Fleet hull status.');
  expect(stdout).toContain('=== Fleet Hull ===');
  expect(stdout).toContain('Alice');
  expect(stdout).toContain('Bob');
  expect(stdout).toContain('lithosphere');
  expect(stdout).toContain('prospector');
  expect(stdout).toContain('yes');
  expect(stdout).toContain('no');
  expect(stdout).not.toContain('Hull restored:');
  expect(stdout).not.toContain('Kits used:');
  expect(stdout).not.toContain('Hull:');
  expect(stdout).not.toContain('Cost:');
  expect(stdout).not.toContain('Item:');
  expect(stdout).not.toContain('item(s)');
  expect(stdout).not.toContain('Members:');
  expect(stdout).not.toContain('=== Response ===');
});

test('repair omits gated optional lines when fields are absent', () => {
  const stdout = renderRepair({
    action: 'repair',
    source: 'kits',
    message: 'No optional hull fields.',
  }).stdout.join('\n');
  expect(stdout).toContain('=== Repair Complete ===');
  expect(stdout).toContain('Source: kits');
  expect(stdout).toContain('No optional hull fields.');
  expect(stdout).not.toContain('Has arm:');
  expect(stdout).not.toContain('Hull restored:');
  expect(stdout).not.toContain('Hull:');
  expect(stdout).not.toContain('Target:');
  expect(stdout).not.toContain('Target hull:');
  expect(stdout).not.toContain('Kits used:');
  expect(stdout).not.toContain('Item:');
  expect(stdout).not.toContain('Cost:');
  expect(stdout).not.toContain('?');
  expect(stdout).not.toContain('=== Response ===');
});

test('repair prints Has arm no and omits non-boolean has_arm', () => {
  const noArm = renderRepair({ action: 'repair', source: 'kits', has_arm: false }).stdout.join('\n');
  expect(noArm).toContain('Has arm: no');
  expect(noArm).not.toContain('Has arm: yes');

  const missing = renderRepair({ action: 'repair', source: 'kits' }).stdout.join('\n');
  expect(missing).not.toContain('Has arm:');

  const invalid = renderRepair({ action: 'repair', source: 'kits', has_arm: 'yes' }).stdout.join('\n');
  expect(invalid).not.toContain('Has arm:');
});

test('repair prints a one-sided hull pair without placeholders', () => {
  const hullOnly = renderRepair({ action: 'repair', source: 'kits', hull: 92 }).stdout.join('\n');
  expect(hullOnly).toContain('Hull: 92');
  expect(hullOnly).not.toContain('?');
  expect(hullOnly).not.toContain('Hull: 92/');

  const maxOnly = renderRepair({ action: 'repair', source: 'kits', max_hull: 100 }).stdout.join('\n');
  expect(maxOnly).toContain('Hull: 100');
  expect(maxOnly).not.toContain('?');
  expect(maxOnly).not.toContain('Hull: /100');
});

test('repair prints zero restored hull and omits non-finite repaired', () => {
  const zero = renderRepair({ action: 'repair', source: 'kits', repaired: 0 }).stdout.join('\n');
  expect(zero).toContain('Hull restored: 0');

  const missing = renderRepair({ action: 'repair', source: 'kits' }).stdout.join('\n');
  expect(missing).not.toContain('Hull restored:');

  const nan = renderRepair({ action: 'repair', source: 'kits', repaired: Number.NaN }).stdout.join('\n');
  expect(nan).not.toContain('Hull restored:');
});

test('repair fleet omits hull-restored even when repaired is present', () => {
  const stdout = renderRepair({
    ...repairFleetFixture,
    repaired: 8,
    kits_used: 1,
    hull: 92,
    max_hull: 100,
  }).stdout.join('\n');
  expect(stdout).toContain('=== Fleet Hull ===');
  expect(stdout).toContain('Alice');
  expect(stdout).not.toContain('Hull restored:');
  expect(stdout).not.toContain('Kits used:');
  expect(stdout).not.toContain('Hull: 92/100');
});

test('repair fleet omits Shield unless a member has it', () => {
  const fleetHeader = (stdout: string) =>
    stdout.split('\n').find((line) => line.includes('|') && line.includes('Pilot')) ?? '';

  const withShield = renderRepair(repairFleetFixture).stdout.join('\n');
  expect(fleetHeader(withShield)).toContain('Shield');

  const noShield = structuredClone(repairFleetFixture) as {
    members: Array<Record<string, unknown>>;
  };
  for (const member of noShield.members) {
    delete member.shield;
    delete member.max_shield;
    delete member.hull_pct;
  }
  const withoutShield = renderRepair(noShield).stdout.join('\n');
  expect(fleetHeader(withoutShield)).not.toContain('Shield');
  expect(withoutShield).toContain('Alice');
  expect(withoutShield).toContain('Bob');
});

test('repair fleet omits You and Leader when is_you and is_leader are absent', () => {
  const fixture = structuredClone(repairFleetFixture) as {
    members: Array<Record<string, unknown>>;
  };
  for (const member of fixture.members) {
    delete member.is_you;
    delete member.is_leader;
  }
  const stdout = renderRepair(fixture).stdout.join('\n');
  const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Pilot')) ?? '';
  expect(header).toContain('Pilot');
  expect(header).not.toContain('You');
  expect(header).not.toContain('Leader');
});

test('repair matches command plus source when action is omitted', () => {
  const stdout = renderRepair({ source: 'kits', repaired: 4 }).stdout.join('\n');
  expect(stdout).toContain('=== Repair Complete ===');
  expect(stdout).toContain('Source: kits');
  expect(stdout).toContain('Hull restored: 4');
  expect(stdout).not.toContain('=== Response ===');
});

test('repair does not match on repaired alone', () => {
  const stdout = renderRepair({ repaired: 8, hull: 92, max_hull: 100 }).stdout.join('\n');
  expect(stdout).not.toContain('=== Repair Complete ===');
  expect(stdout).toContain('=== Response ===');
});

test('repair details-only auto_docked does not print a receipt line or banner', () => {
  const stdout = renderRepair({
    details: {
      ...repairFixture,
      auto_docked: true,
    },
  }).stdout.join('\n');
  expect(stdout).toContain('=== Repair Complete ===');
  expect(stdout).not.toContain('Auto-docked:');
  expect(stdout).not.toContain('Auto Docked:');
  expect(stdout).not.toContain('[AUTO-DOCKED]');
});

const stationReceiptLines = [
  'Target: Vex',
  'Source: station',
  'Crew treated: 5',
  'Marines treated: 2',
  'Crew rate: 38 cr/crew',
  'Marine rate: 50 cr/marine',
  'Cost: 290 cr',
  'Medical pool remaining: 25',
];

function renderTreat(fixture: Record<string, unknown>, extraOptions: Partial<GlobalOptions> = {}) {
  return renderStructuredResult('treat_personnel', structuredClone(fixture), { ...options, ...extraOptions }, context);
}

function expectReceipt(fixture: Record<string, unknown>, lines: string[], extraOptions: Partial<GlobalOptions> = {}) {
  const rendered = renderTreat(fixture, extraOptions);
  expect(rendered.stderr.join('')).toBe('');
  expect(rendered.stdout.join('\n')).toBe(['', '=== Treatment Complete ===', ...lines].join('\n'));
}

test('treat_personnel prints the station receipt and ignores extra keys', () => {
  expectReceipt(treatPersonnelFixture, stationReceiptLines);
  expectReceipt(
    { ...treatPersonnelFixture, message: 'ignored', note: 'secret', ship_id: 'ship-1' },
    stationReceiptLines,
  );
});

test('treat_personnel details envelope prints the receipt without a response dump', () => {
  expectReceipt({ details: treatPersonnelFixture, ship: { fuel: 10 } }, stationReceiptLines);
});

test('treat_personnel prints explicit zeros', () => {
  expectReceipt(
    {
      target: 'Vex',
      crew_treated: 0,
      marines_treated: 0,
      source: 'station',
      crew_treatment_price: 38,
      marine_treatment_price: 50,
      cost: 0,
      medical_pool_remaining: 0,
      supplies_used: 0,
    },
    [
      'Target: Vex',
      'Source: station',
      'Crew treated: 0',
      'Marines treated: 0',
      'Crew rate: 38 cr/crew',
      'Marine rate: 50 cr/marine',
      'Cost: 0 cr',
      'Medical pool remaining: 0',
      'Supplies used: 0',
    ],
  );
});

test('treat_personnel omits missing prices and does not invent a cost', () => {
  expectReceipt(
    {
      target: 'Vex',
      crew_treated: 5,
      marines_treated: 2,
      source: 'station',
      cost: 290,
      medical_pool_remaining: 25,
    },
    [
      'Target: Vex',
      'Source: station',
      'Crew treated: 5',
      'Marines treated: 2',
      'Cost: 290 cr',
      'Medical pool remaining: 25',
    ],
  );
  expectReceipt(
    {
      target: 'Vex',
      crew_treated: 5,
      marines_treated: 2,
      source: 'faction',
      crew_treatment_price: 38,
      marine_treatment_price: 50,
    },
    [
      'Target: Vex',
      'Source: faction',
      'Crew treated: 5',
      'Marines treated: 2',
      'Crew rate: 38 cr/crew',
      'Marine rate: 50 cr/marine',
    ],
  );
});

test('treat_personnel field receipt prints supplies and omits them when absent', () => {
  expectReceipt(
    {
      target: 'Vex',
      crew_treated: 5,
      marines_treated: 0,
      source: 'field',
      supplies_used: 1,
    },
    ['Target: Vex', 'Source: field', 'Crew treated: 5', 'Marines treated: 0', 'Supplies used: 1'],
  );
  const omitted = renderTreat({
    target: 'Vex',
    crew_treated: 5,
    marines_treated: 0,
    source: 'field',
  }).stdout.join('\n');
  expect(omitted).toContain('Source: field');
  expect(omitted).not.toContain('Supplies used:');
  expect(omitted).not.toContain('medical_supplies');
  expectReceipt(
    {
      target: 'Vex',
      crew_treated: 5,
      marines_treated: 0,
      source: 'field',
      supplies_used: 0,
      cost: 0,
    },
    ['Target: Vex', 'Source: field', 'Crew treated: 5', 'Marines treated: 0', 'Cost: 0 cr', 'Supplies used: 0'],
  );
});

test('treat_personnel prints faction_reserve and a faction pool count', () => {
  expectReceipt(
    {
      target: 'faction_reserve',
      crew_treated: 1,
      marines_treated: 0,
      source: 'faction',
      medical_pool_remaining: 12,
    },
    [
      'Target: faction_reserve',
      'Source: faction',
      'Crew treated: 1',
      'Marines treated: 0',
      'Medical pool remaining: 12',
    ],
  );
});

test('treat_personnel omits non-integer prices, counts, cost, and pool remaining', () => {
  expectReceipt(
    {
      target: '  Vex  ',
      source: ' station ',
      crew_treated: 5,
      marines_treated: '2',
      crew_treatment_price: '38',
      marine_treatment_price: 50.5,
      cost: 290.5,
      medical_pool_remaining: true,
      supplies_used: '1',
    },
    ['Target: Vex', 'Source: station', 'Crew treated: 5'],
  );
  const rejected = renderTreat({ target: 12, source: null, crew_treated: '5' }).stdout.join('\n');
  expect(rejected).toContain('=== Response ===');
  expect(rejected).not.toContain('Treatment Complete');
  expect(rejected).not.toContain('Target:');
  expect(rejected).not.toContain('Crew treated:');
});

test('treat_personnel empty and fully rejected bodies fall through to the response dump', () => {
  for (const fixture of [
    {},
    {
      target: '   ',
      source: '',
      crew_treated: '5',
      marines_treated: false,
      crew_treatment_price: null,
      cost: Number.NaN,
      medical_pool_remaining: Number.POSITIVE_INFINITY,
      supplies_used: { n: 1 },
    },
  ]) {
    const stdout = renderTreat(fixture).stdout.join('\n');
    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('Treatment Complete');
  }
});

test('treat_personnel prints grouped and negative integers without recomputing cost', () => {
  expectReceipt(
    {
      target: 'Vex',
      crew_treated: 1250,
      marines_treated: -2,
      source: 'station',
      crew_treatment_price: -5,
      marine_treatment_price: 9007199254740993n,
      cost: 1250,
      medical_pool_remaining: 1000,
      supplies_used: 1000,
    },
    [
      'Target: Vex',
      'Source: station',
      'Crew treated: 1,250',
      'Marines treated: -2',
      'Crew rate: -5 cr/crew',
      'Marine rate: 9,007,199,254,740,993 cr/marine',
      'Cost: 1,250 cr',
      'Medical pool remaining: 1,000',
      'Supplies used: 1,000',
    ],
  );
});

test('treat_personnel json yaml structured jq field and text stay on their surfaces', () => {
  const json = renderTreat(treatPersonnelFixture, { format: 'json' }).stdout.join('\n');
  expect(json).toContain('"cost": 290');
  expect(json).not.toContain('Treatment Complete');

  const yaml = renderTreat(treatPersonnelFixture, { format: 'yaml' }).stdout.join('\n');
  expect(yaml).toContain('cost: 290');
  expect(yaml).not.toContain('Treatment Complete');

  const structured = renderTreat(treatPersonnelFixture, { structured: true }).stdout.join('\n');
  expect(structured).toContain('"cost": 290');
  expect(structured).not.toContain('Treatment Complete');

  const field = renderTreat(treatPersonnelFixture, { field: 'cost' }).stdout.join('\n');
  expect(field).toBe('290');
  expect(field).not.toContain('Treatment Complete');

  const jq = renderTreat(treatPersonnelFixture, { jq: '.cost' }).stdout.join('\n');
  expect(jq).toBe('290');
  expect(jq).not.toContain('Treatment Complete');

  expectReceipt(treatPersonnelFixture, stationReceiptLines, { format: 'text' });
  const quiet = renderTreat(treatPersonnelFixture, { quiet: true }).stdout.join('\n');
  expect(quiet).toContain('=== Treatment Complete ===');
  expect(quiet).toContain('Cost: 290 cr');
});

test('treat_personnel does not claim an action-log body', () => {
  const stdout = renderStructuredResult(
    'get_action_log',
    { crew_treated: 5, cost: 290, source: 'station', target: 'Vex' },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).not.toContain('Treatment Complete');
});

function renderReload(fixture: Record<string, unknown>, extraOptions: Partial<GlobalOptions> = {}) {
  return renderStructuredResult('reload', structuredClone(fixture), { ...options, ...extraOptions }, context);
}

function renderReloadDetails(details: Record<string, unknown>, extraOptions: Partial<GlobalOptions> = {}) {
  return renderReload({ details }, extraOptions);
}

function nestedReload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    action: 'reload',
    weapon_name: 'Pulse Laser',
    weapon_id: 'weapon-1',
    ammo_name: 'Laser Cell',
    ammo_id: 'ammo-cell',
    current_ammo: 8,
    magazine_size: 8,
    ...overrides,
  };
}

function pipeCells(line: string): string[] {
  return line.split('|').map((cell) => cell.trim());
}

function resultsTable(stdout: string): { header: string[]; rows: string[][] } {
  const lines = stdout.split('\n');
  const headerIndex = lines.findIndex(
    (line) => line.includes('|') && line.includes('Index') && line.includes('Weapon'),
  );
  expect(headerIndex).toBeGreaterThanOrEqual(0);
  const header = pipeCells(lines[headerIndex] ?? '');
  const rows: string[][] = [];
  for (const line of lines.slice(headerIndex + 1)) {
    if (!line.includes('|')) continue;
    rows.push(pipeCells(line));
  }
  return { header, rows };
}

test('single-weapon reload keeps the magazine lines and skips the bulk table', () => {
  const rendered = renderReload(reloadFixture);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(rendered.stderr.join('')).toBe('');
  expect(stdout).toContain('Weapon: Pulse Laser (weapon-1)');
  expect(stdout).toContain('Rounds discarded: 0');
  expect(stdout).not.toContain('total |');
  expect(stdout).not.toContain('=== Results ===');
});

test('single-weapon reload prints Previous ammo: 0', () => {
  const fixture = structuredClone(reloadFixture) as { details: Record<string, unknown> };
  fixture.details.previous_ammo = 0;
  const rendered = renderReload(fixture);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Previous ammo: 0');
});

test('single-weapon reload prints Current ammo: 0', () => {
  const fixture = structuredClone(reloadFixture) as { details: Record<string, unknown> };
  fixture.details.current_ammo = 0;
  const rendered = renderReload(fixture);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Current ammo: 0');
});

test('single-weapon reload prints Magazine size: 0', () => {
  const fixture = structuredClone(reloadFixture) as { details: Record<string, unknown> };
  fixture.details.magazine_size = 0;
  const rendered = renderReload(fixture);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Magazine size: 0');
});

test('all-success bulk reload prints summary, magazines, and discarded counts', () => {
  const rendered = renderReload(reloadBulkFixture);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('2 total | 2 succeeded | 0 failed');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Previous');
  expect(stdout).not.toContain('Reloaded 1 of 2');
  const { header, rows } = resultsTable(stdout);
  expect(header).toEqual(['Index', 'Weapon', 'OK', 'Ammo', 'Magazine', 'Discarded']);
  expect(rows[0]).toEqual(['0', 'Pulse Laser (weapon-1)', 'yes', 'Laser Cell (ammo-cell)', '8/8', '2']);
  expect(rows[1]).toEqual(['1', 'Scrapgun (weapon-2)', 'yes', 'Scrap (scrap_metal)', '1/1', '0']);
});

test('mixed bulk reload prints per-weapon success and failure and stays successful', () => {
  const rendered = renderReload(reloadBulkMixedFixture);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(rendered.stderr.join('')).toBe('');
  expect(stdout).toContain('2 total | 1 succeeded | 1 failed');
  expect(stdout).toContain('Reloaded 1 of 2 weapons.');
  expect(stdout.indexOf('Reloaded 1 of 2 weapons.')).toBeGreaterThan(
    stdout.indexOf('2 total | 1 succeeded | 1 failed'),
  );
  expect(stdout.indexOf('=== Results ===')).toBeGreaterThan(stdout.indexOf('Reloaded 1 of 2 weapons.'));
  const { header, rows } = resultsTable(stdout);
  expect(header).toEqual(['Index', 'Weapon', 'OK', 'Ammo', 'Magazine', 'Discarded', 'Detail']);
  expect(rows[0]).toEqual(['0', 'Pulse Laser (weapon-1)', 'yes', 'Laser Cell (ammo-cell)', '8/8', '0', '']);
  expect(rows[1]).toEqual(['1', 'weapon-2', 'no', '', '', '', 'incompatible_ammo: Ammo does not match this weapon.']);
});

const bulkMarkers = [
  ['mode bulk', { mode: 'bulk' }],
  ['action reload', { action: 'reload' }],
] as const;

for (const [label, marker] of bulkMarkers) {
  test(`empty results with a zero summary via ${label} prints No results`, () => {
    const stdout = renderReloadDetails({
      ...marker,
      summary: { total: 0, succeeded: 0, failed: 0 },
      results: [],
    }).stdout.join('\n');
    expect(stdout).toContain('=== Reloaded ===');
    expect(stdout).toContain('0 total | 0 succeeded | 0 failed');
    expect(stdout).toContain('No results.');
    expect(stdout).not.toContain('=== Results ===');
  });

  test(`empty results keep a non-zero summary via ${label}`, () => {
    const stdout = renderReloadDetails({
      ...marker,
      summary: { total: 2, succeeded: 0, failed: 0 },
      results: [],
    }).stdout.join('\n');
    expect(stdout).toContain('2 total | 0 succeeded | 0 failed');
    expect(stdout).toContain('No results.');
    expect(stdout).not.toContain('0 total | 0 succeeded | 0 failed');
    expect(stdout).not.toContain('=== Results ===');
  });

  test(`empty results with no summary via ${label} print question marks`, () => {
    const stdout = renderReloadDetails({
      ...marker,
      results: [],
    }).stdout.join('\n');
    expect(stdout).toContain('? total | ? succeeded | ? failed');
    expect(stdout).toContain('No results.');
    expect(stdout).not.toContain('0 total |');
  });
}

test('results without mode or action reload are not a bulk reload', () => {
  const stdout = renderReloadDetails({
    results: [],
    summary: { total: 2, succeeded: 0, failed: 0 },
  }).stdout.join('\n');
  expect(stdout).not.toContain('=== Reloaded ===');
  expect(stdout).not.toContain('2 total |');
});

test('action reload with an empty results array takes the bulk summary path', () => {
  const stdout = renderReloadDetails({ action: 'reload', results: [] }).stdout.join('\n');
  expect(stdout).toContain('=== Reloaded ===');
  expect(stdout).toContain('? total | ? succeeded | ? failed');
  expect(stdout).toContain('No results.');
  expect(stdout).not.toContain('=== Results ===');
});

test('action reload alone stays heading-only', () => {
  const stdout = renderReloadDetails({ action: 'reload' }).stdout.join('\n');
  expect(stdout).toContain('=== Reloaded ===');
  expect(stdout).not.toContain('total |');
  expect(stdout).not.toContain('No results.');
  expect(stdout).not.toContain('=== Results ===');
  expect(stdout).not.toContain('Weapon:');
});

for (const withMode of [false, true]) {
  test(`top-level weapon fields plus results stay on the bulk table (mode ${withMode})`, () => {
    const stdout = renderReloadDetails({
      action: 'reload',
      ...(withMode ? { mode: 'bulk' } : {}),
      weapon_id: 'weapon-top',
      weapon_name: 'Top Laser',
      current_ammo: 3,
      summary: { total: 1, succeeded: 1, failed: 0 },
      results: [{ index: 0, weapon_id: 'weapon-1', success: true, result: nestedReload() }],
    }).stdout.join('\n');
    expect(stdout).toContain('=== Results ===');
    expect(stdout).toContain('Pulse Laser (weapon-1)');
    expect(stdout).not.toContain('Weapon: ');
    expect(stdout).not.toContain('Current ammo:');
    expect(stdout).not.toContain('weapon-top');
    expect(stdout).not.toContain('Top Laser');
  });
}

test('copied location and fuel keys are not bulk signals', () => {
  const single = renderReloadDetails({
    action: 'reload',
    weapon_name: 'Pulse Laser',
    weapon_id: 'weapon-1',
    current_ammo: 4,
    fuel_now: 80,
    fuel_max: 100,
    system_id: 'sol',
    station_id: 'earth',
  }).stdout.join('\n');
  expect(single).toContain('Weapon: Pulse Laser (weapon-1)');
  expect(single).toContain('Current ammo: 4');
  expect(single).not.toContain('total |');
  expect(single).not.toContain('=== Results ===');

  const copiesOnly = renderReloadDetails({
    fuel_now: 80,
    system_id: 'sol',
    station_name: 'Earth',
  }).stdout.join('\n');
  expect(copiesOnly).not.toContain('=== Reloaded ===');
  expect(copiesOnly).not.toContain('total |');

  const bulkWithCopies = renderReloadDetails({
    mode: 'bulk',
    fuel_now: 80,
    system_id: 'sol',
    summary: { total: 0, succeeded: 0, failed: 0 },
  }).stdout.join('\n');
  expect(bulkWithCopies).toContain('0 total | 0 succeeded | 0 failed');
  expect(bulkWithCopies).toContain('No results.');
  expect(bulkWithCopies).not.toContain('Weapon:');
});

test('non-array results on a bulk body still print the summary and No results', () => {
  const stdout = renderReloadDetails({
    mode: 'bulk',
    results: { index: 0 },
    summary: { total: 4, succeeded: 4, failed: 0 },
  }).stdout.join('\n');
  expect(stdout).toContain('4 total | 4 succeeded | 0 failed');
  expect(stdout).toContain('No results.');
  expect(stdout).not.toContain('=== Results ===');
});

test('all-failure rows with errors and no nested result omit ammo columns', () => {
  const stdout = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 0, failed: 1 },
    results: [
      {
        index: 0,
        weapon_id: 'weapon-2',
        success: false,
        error_code: 'incompatible_ammo',
        error: 'Ammo does not match this weapon.',
      },
    ],
  }).stdout.join('\n');
  const { header, rows } = resultsTable(stdout);
  expect(header).toEqual(['Index', 'Weapon', 'OK', 'Detail']);
  expect(header).not.toContain('Ammo');
  expect(header).not.toContain('Magazine');
  expect(header).not.toContain('Discarded');
  expect(rows[0]).toEqual(['0', 'weapon-2', 'no', 'incompatible_ammo: Ammo does not match this weapon.']);
});

test('missing success leaves the OK cell blank', () => {
  const rendered = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 0, failed: 0 },
    results: [{ index: 0, weapon_id: 'weapon-1' }],
  });
  const stdout = rendered.stdout.join('\n');
  const rowLine = stdout.split('\n').find((line) => line.includes('weapon-1') && line.includes('|'));
  expect(rowLine).toBeDefined();
  expect(rowLine ?? '').not.toContain('| no |');
  expect(rowLine ?? '').not.toContain('| yes |');
  const { header, rows } = resultsTable(stdout);
  expect(header).toContain('OK');
  expect(rows[0]?.[2]).toBe('');
});

test('success true with no result and no error says no reload detail', () => {
  const stdout = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 1, failed: 0 },
    results: [{ index: 0, weapon_id: 'weapon-9', success: true }],
  }).stdout.join('\n');
  const { header, rows } = resultsTable(stdout);
  expect(header).toEqual(['Index', 'Weapon', 'OK', 'Detail']);
  expect(rows[0]).toEqual(['0', 'weapon-9', 'yes', 'no reload detail']);
});

test('success true with an error does not say no reload detail', () => {
  const absent = renderReloadDetails({
    action: 'reload',
    summary: { total: 1, succeeded: 1, failed: 0 },
    results: [{ index: 0, weapon_id: 'weapon-9', success: true, error: 'magazine jammed' }],
  }).stdout.join('\n');
  expect(absent).toContain('magazine jammed');
  expect(absent).not.toContain('no reload detail');
  expect(resultsTable(absent).rows[0]?.[1]).toBe('weapon-9');

  const arrayResult = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 1, failed: 0 },
    results: [{ index: 0, weapon_id: 'weapon-9', success: true, result: [], error_code: 'partial' }],
  }).stdout.join('\n');
  expect(arrayResult).toContain('partial');
  expect(arrayResult).not.toContain('no reload detail');
  expect(resultsTable(arrayResult).header).not.toContain('Ammo');
});

test('a nested result still prints when an error is set', () => {
  const stdout = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 2, succeeded: 1, failed: 1 },
    results: [
      {
        index: 0,
        weapon_id: 'weapon-entry',
        success: true,
        error: 'kept a warning',
        result: nestedReload({ rounds_discarded: 0 }),
      },
      {
        index: 1,
        weapon_id: 'weapon-2',
        success: false,
        error_code: 'warn_false',
        result: nestedReload({ weapon_name: 'Scrapgun', weapon_id: 'weapon-2', rounds_discarded: 1 }),
      },
    ],
  }).stdout.join('\n');
  const { rows } = resultsTable(stdout);
  expect(rows[0]?.[1]).toBe('Pulse Laser (weapon-1)');
  expect(rows[0]?.[3]).toBe('Laser Cell (ammo-cell)');
  expect(rows[0]?.[5]).toBe('0');
  expect(rows[0]?.[6]).toBe('kept a warning');
  expect(rows[0]?.join(' ')).not.toContain('weapon-entry');
  expect(rows[1]?.[2]).toBe('no');
  expect(rows[1]?.[3]).toBe('Laser Cell (ammo-cell)');
  expect(rows[1]?.[6]).toBe('warn_false');
});

test('success false without a result prints the error and no ammo', () => {
  const stdout = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 0, failed: 1 },
    results: [
      {
        index: 1,
        weapon_id: 'weapon-2',
        success: false,
        error: 'magazine empty',
        ammo_name: 'Decoy Ammo',
        ammo_id: 'decoy',
        current_ammo: 8,
        magazine_size: 8,
        rounds_discarded: 5,
      },
    ],
  }).stdout.join('\n');
  const { header, rows } = resultsTable(stdout);
  expect(header).toEqual(['Index', 'Weapon', 'OK', 'Detail']);
  expect(rows[0]).toEqual(['1', 'weapon-2', 'no', 'magazine empty']);
  expect(stdout).not.toContain('Decoy Ammo');
  expect(stdout).not.toContain('decoy');
  expect(stdout).not.toContain('8/8');
  expect(stdout).not.toContain('no reload detail');
});

test('a string summary count prints ? and the same body without mode is not bulk', () => {
  const payload = {
    summary: { total: '2', succeeded: true, failed: 0 },
    results: [] as unknown[],
  };
  const bulk = renderReloadDetails({ mode: 'bulk', ...payload }).stdout.join('\n');
  expect(bulk).toContain('? total | ? succeeded | 0 failed');
  expect(bulk).not.toContain('2 total');
  expect(bulk).not.toContain('1 succeeded');

  const notBulk = renderReloadDetails(payload).stdout.join('\n');
  expect(notBulk).not.toContain('=== Reloaded ===');
  expect(notBulk).not.toContain('2 total');
  expect(notBulk).not.toContain('? total');
});

test('non-record summary and a missing summary field print ?', () => {
  const nonRecord = renderReloadDetails({
    mode: 'bulk',
    summary: ['2'],
    results: [],
  }).stdout.join('\n');
  expect(nonRecord).toContain('? total | ? succeeded | ? failed');

  const missingField = renderReloadDetails({
    action: 'reload',
    summary: { total: 2, failed: 0 },
    results: [],
  }).stdout.join('\n');
  expect(missingField).toContain('2 total | ? succeeded | 0 failed');
});

test('non-record results elements stay rows labeled invalid result', () => {
  const stdout = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 4, succeeded: 0, failed: 0 },
    results: ['bad', null, 1, ['nested']],
  }).stdout.join('\n');
  const { header, rows } = resultsTable(stdout);
  expect(header).toEqual(['Index', 'Weapon', 'OK', 'Detail']);
  expect(rows).toEqual([
    ['', '', '', 'invalid result'],
    ['', '', '', 'invalid result'],
    ['', '', '', 'invalid result'],
    ['', '', '', 'invalid result'],
  ]);
});

test('detail text prefers one error string, both strings, or a blank failure', () => {
  const stdout = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 5, succeeded: 1, failed: 4 },
    results: [
      { index: 0, weapon_id: 'w0', success: false, error_code: 'code_only' },
      { index: 1, weapon_id: 'w1', success: false, error: 'error only' },
      { index: 2, weapon_id: 'w2', success: false, error_code: 'both_code', error: 'both error' },
      { index: 3, weapon_id: 'w3', success: true },
      { index: 4, weapon_id: 'w4', success: false },
    ],
  }).stdout.join('\n');
  const { rows } = resultsTable(stdout);
  expect(rows.map((row) => row[3])).toEqual([
    'code_only',
    'error only',
    'both_code: both error',
    'no reload detail',
    '',
  ]);
  expect(rows.map((row) => row[2])).toEqual(['no', 'no', 'no', 'yes', 'no']);
});

test('bulk rows stay in server order and the summary is not recounted', () => {
  const stdout = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 9, succeeded: 8, failed: 1 },
    results: [
      { index: 1, weapon_id: 'second', success: false, error: 'late' },
      { index: 0, weapon_id: 'first', success: true, result: nestedReload() },
    ],
  }).stdout.join('\n');
  expect(stdout).toContain('9 total | 8 succeeded | 1 failed');
  expect(stdout).not.toContain('2 total |');
  const { rows } = resultsTable(stdout);
  expect(rows[0]?.[1]).toBe('second');
  expect(rows[1]?.[1]).toBe('Pulse Laser (weapon-1)');
  expect(rows[0]?.[0]).toBe('1');
  expect(rows[1]?.[0]).toBe('0');
});

test('weapon and ammo cells follow the name and id pattern', () => {
  const differed = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 1, failed: 0 },
    results: [
      {
        index: 0,
        weapon_id: 'weapon-entry',
        success: true,
        result: nestedReload({ weapon_id: 'weapon-nested' }),
      },
    ],
  }).stdout.join('\n');
  expect(resultsTable(differed).rows[0]?.[1]).toBe('Pulse Laser (weapon-nested)');
  expect(differed).not.toContain('weapon-entry');

  const nameOnly = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 1, failed: 0 },
    results: [{ index: 0, success: true, result: nestedReload({ weapon_id: undefined, ammo_id: undefined }) }],
  }).stdout.join('\n');
  const nameRow = resultsTable(nameOnly).rows[0] ?? [];
  expect(nameRow[1]).toBe('Pulse Laser');
  expect(nameRow[3]).toBe('Laser Cell');

  const idOnly = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 1, failed: 0 },
    results: [
      {
        index: 0,
        weapon_id: 'weapon-entry',
        success: true,
        result: nestedReload({ weapon_name: undefined, ammo_name: undefined }),
      },
    ],
  }).stdout.join('\n');
  const idRow = resultsTable(idOnly).rows[0] ?? [];
  expect(idRow[1]).toBe('weapon-1');
  expect(idRow[3]).toBe('ammo-cell');
  expect(idOnly).not.toContain('weapon-entry');

  const fallbackId = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 1, failed: 0 },
    results: [
      {
        index: 0,
        weapon_id: 'weapon-entry',
        success: true,
        result: nestedReload({ weapon_name: undefined, weapon_id: undefined }),
      },
    ],
  }).stdout.join('\n');
  expect(resultsTable(fallbackId).rows[0]?.[1]).toBe('weapon-entry');
});

test('magazine and discarded cells accept only strict finite numbers', () => {
  const oneSided = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 1, failed: 0 },
    results: [
      {
        index: true,
        weapon_id: 'weapon-1',
        success: true,
        result: nestedReload({ current_ammo: '8', magazine_size: 9, rounds_discarded: '2' }),
      },
    ],
  }).stdout.join('\n');
  const skewed = resultsTable(oneSided);
  expect(skewed.header).not.toContain('Discarded');
  expect(skewed.rows[0]?.[0]).toBe('');
  expect(skewed.rows[0]?.[4]).toBe('9');
  expect(oneSided).not.toContain('8/9');
  expect(oneSided).not.toContain('?/9');

  const currentOnly = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 1, failed: 0 },
    results: [
      {
        index: 0,
        weapon_id: 'weapon-1',
        success: true,
        result: nestedReload({ magazine_size: undefined, rounds_discarded: 0 }),
      },
    ],
  }).stdout.join('\n');
  const currentRow = resultsTable(currentOnly);
  expect(currentRow.header).toEqual(['Index', 'Weapon', 'OK', 'Ammo', 'Magazine', 'Discarded']);
  expect(currentRow.rows[0]?.[4]).toBe('8');
  expect(currentRow.rows[0]?.[5]).toBe('0');

  const sizeOnly = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 1, failed: 0 },
    results: [
      {
        index: '0',
        weapon_id: 'weapon-1',
        success: true,
        result: nestedReload({ current_ammo: undefined, magazine_size: 4, rounds_discarded: false }),
      },
    ],
  }).stdout.join('\n');
  const sizeRow = resultsTable(sizeOnly);
  expect(sizeRow.header).not.toContain('Discarded');
  expect(sizeRow.rows[0]?.[0]).toBe('');
  expect(sizeRow.rows[0]?.[4]).toBe('4');
  expect(sizeOnly).not.toContain('?/4');
});

test('a message that restates the summary is still printed', () => {
  const summaryLine = '1 total | 1 succeeded | 0 failed';
  const stdout = renderReloadDetails({
    mode: 'bulk',
    summary: { total: 1, succeeded: 1, failed: 0 },
    message: summaryLine,
    results: [{ index: 0, weapon_id: 'weapon-1', success: true, result: nestedReload() }],
  }).stdout.join('\n');
  expect(stdout.split(summaryLine).length - 1).toBe(2);
});

test('quiet does not hide the bulk reload summary or results', () => {
  const rendered = renderReload(reloadBulkFixture, { quiet: true });
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('2 total | 2 succeeded | 0 failed');
  expect(stdout).toContain('=== Results ===');
  expect(rendered.stderr.join('')).toBe('');
});

test('repair does not render a bulk reload results table', () => {
  const stdout = renderStructuredResult('repair', structuredClone(reloadBulkFixture), options, context).stdout.join(
    '\n',
  );
  expect(stdout).not.toContain('=== Results ===');
  expect(stdout).not.toContain('=== Reloaded ===');
});

function renderCargoHold(result: Record<string, unknown>): { printed: boolean; stdout: string } {
  const buffer = { stdout: [] as string[], stderr: [] as string[] };
  const printed = withDisplayRenderBuffer(buffer, () => emitCargoHold(result), { plain: true });
  return { printed, stdout: buffer.stdout.join('\n') };
}

describe('emitCargoHold', () => {
  test('item array without hold stats prints the table and omits Used/Credits/bay', () => {
    const { printed, stdout } = renderCargoHold({
      cargo: [{ item_id: 'ore_iron', item_name: 'Iron Ore', quantity: 50, size: 1 }],
    });
    expect(printed).toBe(true);
    expect(stdout).toContain('=== Cargo ===');
    expect(stdout).toContain('Cargo (1):');
    expect(stdout).toContain('Iron Ore');
    expect(stdout).not.toContain('Credits:');
    expect(stdout).not.toContain('Used:');
    expect(stdout).not.toContain('?/');
    expect(stdout).not.toContain('Carrier bay:');
    expect(stdout).not.toContain('Carried Ships');
  });

  test('empty cargo array prints Empty and still omits hold stats', () => {
    const { printed, stdout } = renderCargoHold({ cargo: [] });
    expect(printed).toBe(true);
    expect(stdout).toContain('=== Cargo ===');
    expect(stdout).toContain('Cargo (0):');
    expect(stdout).toContain('(Empty)');
    expect(stdout).not.toContain('Credits:');
    expect(stdout).not.toContain('Used:');
    expect(stdout).not.toContain('?/');
  });

  test('present sibling stats still print Credits, Used, and bay', () => {
    const { printed, stdout } = renderCargoHold(structuredClone(cargoFixture) as Record<string, unknown>);
    expect(printed).toBe(true);
    expect(stdout).toContain('Credits:');
    expect(stdout).toContain('Used: 50/100');
    expect(stdout).toContain('Carrier bay: 1/2');
    expect(stdout).toContain('=== Carried Ships ===');
    expect(stdout).toContain('Rock Skipper');
    expect(stdout).not.toContain('?/');
  });

  test('missing bay capacity prints Carrier bay: 1/?', () => {
    const { stdout } = renderCargoHold({ bay_used: 1 });
    expect(stdout).toContain('Carrier bay: 1/?');
  });

  test('carried-ship scale and slots columns print 0 cells', () => {
    const cargo = structuredClone(cargoFixture) as {
      carried_ships: Array<Record<string, unknown>>;
    };
    const carried = cargo.carried_ships[0];
    if (!carried) throw new Error('cargo fixture is missing its carried ship');
    carried.scale = 0;
    carried.slots_used = 0;
    const { stdout } = renderCargoHold(cargo);
    const header = tableHeader(stdout);
    const row = tableRow(stdout, 'Rock Skipper');
    expect(header).toContain('Scale');
    expect(header).toContain('Slots');
    expect(row).toContain('| 0     | 0');
    expect(header).not.toContain('Owner');
  });

  test('carried-ship owner prints when sent and stays blank when omitted', () => {
    const cargo = structuredClone(cargoFixture) as {
      carried_ships: Array<Record<string, unknown>>;
    };
    const carried = cargo.carried_ships[0];
    if (!carried) throw new Error('cargo fixture is missing its carried ship');
    carried.owner = 'vale';
    cargo.carried_ships.push({
      ship_id: 'ship-carried-2',
      class_id: 'shuttle',
      class_name: 'Shuttle',
      name: 'Bare Hull',
    });
    cargo.carried_ships.push({
      ship_id: 'ship-carried-3',
      class_id: 'skiff',
      class_name: 'Skiff',
      name: 'Id Hull',
      owner: 'player-9',
    });
    const { stdout } = renderCargoHold(cargo);
    const header = tableHeader(stdout);
    expect(header).toContain('Owner');
    const owned = tableRow(stdout, 'Rock Skipper').split('|').at(-1)?.trim();
    const bare = tableRow(stdout, 'Bare Hull').split('|').at(-1)?.trim();
    const idHull = tableRow(stdout, 'Id Hull').split('|').at(-1)?.trim();
    expect(owned).toBe('vale');
    expect(bare).toBe('');
    expect(idHull).toBe('player-9');
  });

  test('an empty owner string does not add an Owner column', () => {
    const cargo = structuredClone(cargoFixture) as {
      carried_ships: Array<Record<string, unknown>>;
    };
    const carried = cargo.carried_ships[0];
    if (!carried) throw new Error('cargo fixture is missing its carried ship');
    carried.owner = '';
    const { stdout } = renderCargoHold(cargo);
    expect(tableHeader(stdout)).not.toContain('Owner');
  });
});

test('get_base facilities overflow prints the remainder for 13 facility ids', () => {
  const fixture = structuredClone(baseFixture);
  fixture.base.facilities = Array.from({ length: 13 }, (_, index) => `facility_${index + 1}`);
  const stdout = renderStructuredResult('get_base', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain(', ... and 1 more');
});

test('get_base empty facilities array prints Facilities: 0', () => {
  const fixture = structuredClone(baseFixture);
  fixture.base.facilities = [];
  const stdout = renderStructuredResult('get_base', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Facilities: 0');
});

test('get_base prints adrift yes and a sent anchor, and omits false or blank drift', () => {
  const adrift = structuredClone(baseFixture);
  (adrift.base as Record<string, unknown>).adrift = true;
  const adriftOut = renderStructuredResult('get_base', adrift, options, context).stdout.join('\n');
  expect(adriftOut).toContain('Adrift: yes');
  expect(adriftOut).not.toContain('Anchor POI:');
  expect(adriftOut).not.toContain('Adrift: no');
  expect(adriftOut).not.toContain('location bonus');

  const anchored = structuredClone(baseFixture);
  const anchoredBase = anchored.base as Record<string, unknown>;
  anchoredBase.adrift = false;
  anchoredBase.anchor_poi_id = ' poi-belt ';
  const anchoredOut = renderStructuredResult('get_base', anchored, options, context).stdout.join('\n');
  expect(anchoredOut).not.toContain('Adrift:');
  expect(anchoredOut).toContain('Anchor POI:  poi-belt ');

  const omitted = renderStructuredResult('get_base', structuredClone(baseFixture), options, context).stdout.join('\n');
  expect(omitted).not.toContain('Adrift:');
  expect(omitted).not.toContain('Anchor POI:');

  const blank = structuredClone(baseFixture);
  const blankBase = blank.base as Record<string, unknown>;
  blankBase.anchor_poi_id = '   ';
  blankBase.adrift = false;
  const blankOut = renderStructuredResult('get_base', blank, options, context).stdout.join('\n');
  expect(blankOut).not.toContain('Adrift:');
  expect(blankOut).not.toContain('Anchor POI:');

  const numeric = structuredClone(baseFixture);
  const numericBase = numeric.base as Record<string, unknown>;
  numericBase.anchor_poi_id = 0;
  numericBase.adrift = 1;
  const numericOut = renderStructuredResult('get_base', numeric, options, context).stdout.join('\n');
  expect(numericOut).not.toContain('Adrift:');
  expect(numericOut).not.toContain('Anchor POI:');
});

test('get_base prints the condition string and satisfaction 0 when condition_text is absent', () => {
  const fixture = structuredClone(baseFixture) as Record<string, unknown> & {
    condition: Record<string, unknown>;
  };
  delete fixture.condition.condition_text;
  fixture.condition.condition = 'strained';
  fixture.condition.satisfaction_pct = 0;
  const stdout = renderStructuredResult('get_base', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Condition: strained (0% satisfaction)');
});

const repairCondition =
  "When it's working. Three bays dark, sensor packages depleted. The remaining crews improvise with hand tools while the waiting lounge runs out of everything except excuses.";

test('get_base prints degraded services in key order and leaves the condition text as sent', () => {
  const fixture = structuredClone(baseFixture) as Record<string, unknown>;
  fixture.services = ['market', 'storage'];
  fixture.degraded_services = {
    '': 'kept blank name',
    missions: ' still taking freight. ',
    refuel: '   ',
    market: 1,
    repair: repairCondition,
    storage: '',
    crafting: { status: 'offline' },
    power: false,
    medical: null,
  };
  fixture.specialization = { role: 'promenade', facility_name: 'Gallery', facility_id: 'fac-1', tier: 1 };
  const stdout = renderStructuredResult('get_base', fixture, options, context).stdout.join('\n');
  const block = [
    'Degraded services:',
    '  : kept blank name',
    '  missions:  still taking freight. ',
    `  repair: ${repairCondition}`,
  ].join('\n');
  expect(stdout).toContain(block);
  expect(stdout.indexOf('Services: market, storage')).toBeLessThan(stdout.indexOf('Degraded services:'));
  expect(stdout.indexOf('Degraded services:')).toBeLessThan(stdout.indexOf('Specialization:'));
  expect(stdout).not.toContain('offline');
  expect(stdout).not.toContain('healthy');
  expect(stdout).not.toContain('Healthy');
  expect(stdout).not.toContain('Offline');
  const degraded = stdout.slice(stdout.indexOf('Degraded services:'), stdout.indexOf('Specialization:'));
  expect(degraded).not.toContain('fuel_grid');
  expect(degraded).not.toContain('trade_nexus');
  expect(degraded).not.toContain('fleet_yards');

  const multiline = structuredClone(baseFixture) as Record<string, unknown>;
  multiline.degraded_services = { repair: 'line one.\nline two stays.' };
  const multilineOut = renderStructuredResult('get_base', multiline, options, context).stdout.join('\n');
  expect(multilineOut).toContain('  repair: line one.\nline two stays.');
  expect(multilineOut).not.toContain('line one. line two');
});

test('get_base prints nothing for an omitted, empty, or unusable degraded_services value', () => {
  const quiet = renderStructuredResult('get_base', structuredClone(baseFixture), options, context).stdout.join('\n');
  expect(quiet).toContain('Services:');
  expect(quiet).not.toContain('Degraded services');
  expect(quiet).not.toContain('healthy');

  for (const degraded_services of [null, [], 'repair is down', 0, {}, { repair: '  ', missions: '' }, { repair: 2 }]) {
    const fixture = structuredClone(baseFixture) as Record<string, unknown>;
    fixture.degraded_services = degraded_services;
    const stdout = renderStructuredResult('get_base', fixture, options, context).stdout.join('\n');
    expect(stdout).not.toContain('Degraded services');
    expect(stdout).not.toContain('healthy');
    expect(stdout).not.toContain('repair is down');
  }

  const nested = structuredClone(baseFixture) as { base: Record<string, unknown> };
  nested.base.degraded_services = { repair: 'nested only' };
  const nestedOut = renderStructuredResult('get_base', nested, options, context).stdout.join('\n');
  expect(nestedOut).not.toContain('Degraded services');
  expect(nestedOut).not.toContain('nested only');

  const emptyServices = structuredClone(baseFixture) as Record<string, unknown>;
  emptyServices.services = [];
  emptyServices.degraded_services = { missions: 'freight stopped.' };
  const emptyOut = renderStructuredResult('get_base', emptyServices, options, context).stdout.join('\n');
  expect(emptyOut).not.toContain('Services:');
  expect(emptyOut).toContain('Degraded services:\n  missions: freight stopped.');
  expect(emptyOut).not.toContain('offline');
});

test('station info and set_rent print sent rent levels and skip missing entries', () => {
  const rates = [0, null, 1200, 1.5, '9', 4n];
  const withRates = {
    ...stationInfoContrabandFixture,
    rent_per_day_by_level: rates,
  };
  const stdout = renderStructuredResult('station_info', withRates, options, context).stdout.join('\n');
  const lines = stdout.split('\n');
  expect(lines.filter((line) => line.startsWith('Level '))).toEqual([
    `Level 1 rent: ${(0).toLocaleString()} credits/day`,
    `Level 3 rent: ${(1200).toLocaleString()} credits/day`,
    `Level 6 rent: ${(4).toLocaleString()} credits/day`,
  ]);

  const omitted = renderStructuredResult('station_info', stationInfoContrabandFixture, options, context).stdout.join(
    '\n',
  );
  expect(omitted).not.toContain('Level ');
  expect(omitted).not.toContain('credits/day');
  for (const value of [[], '1200', { 0: 10 }]) {
    const skipped = renderStructuredResult(
      'station_info',
      { ...stationInfoContrabandFixture, rent_per_day_by_level: value },
      options,
      context,
    ).stdout.join('\n');
    expect(skipped).not.toContain('credits/day');
  }

  const holes = [10];
  delete (holes as Array<number | undefined>)[0];
  holes[2] = 0;
  const sparse = renderStructuredResult(
    'station_info',
    { ...stationInfoContrabandFixture, rent_per_day_by_level: holes },
    options,
    context,
  ).stdout.join('\n');
  expect(sparse).not.toContain('Level 1 rent:');
  expect(sparse).toContain(`Level 3 rent: ${(0).toLocaleString()} credits/day`);

  const setRent = renderStructuredResult(
    'facility set_rent',
    structuredClone(facilitySetRentFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(setRent).toContain('=== Station Config: Aurora Freeport ===');
  expect(setRent).toContain(`Level 1 rent: ${(0).toLocaleString()} credits/day`);
  expect(setRent).toContain(`Level 2 rent: ${(1200).toLocaleString()} credits/day`);
  expect(setRent).toContain('Rent updated.');
  expect(setRent).not.toContain('=== Response ===');
});

test('get_base prints sent facility rent rates and does not invent a total', () => {
  const quiet = renderStructuredResult('get_base', structuredClone(baseFixture), options, context).stdout.join('\n');
  expect(quiet).toContain('Fuel:');
  expect(quiet).not.toContain('Life support rent:');
  expect(quiet).not.toContain('Power rent:');
  expect(quiet).not.toContain('Level ');

  const fixture = structuredClone(baseFixture) as {
    base: Record<string, unknown>;
    power: { current_draw: number };
    life_support_rent_per_day?: number;
    power_rent_per_day?: number;
    rent_per_day_by_level?: number[];
  };
  fixture.base.life_support_rent_per_day = 0;
  fixture.base.power_rent_per_day = 2;
  fixture.base.rent_per_day_by_level = [null, 8];
  fixture.life_support_rent_per_day = 99;
  fixture.power_rent_per_day = 99;
  fixture.rent_per_day_by_level = [99];
  const stdout = renderStructuredResult('get_base', fixture, options, context).stdout.join('\n');
  const life = `Life support rent: ${(0).toLocaleString()} credits/unit/day`;
  const power = `Power rent: ${(2).toLocaleString()} credits/unit/day`;
  const level = `Level 2 rent: ${(8).toLocaleString()} credits/day`;
  expect(stdout).toContain(life);
  expect(stdout).toContain(power);
  expect(stdout).toContain(level);
  expect(stdout).not.toContain('Level 1 rent:');
  expect(stdout).not.toContain('99');
  expect(stdout.indexOf('Fuel:')).toBeLessThan(stdout.indexOf(life));
  expect(stdout.indexOf(life)).toBeLessThan(stdout.indexOf(power));
  expect(stdout.indexOf(power)).toBeLessThan(stdout.indexOf(level));
  expect(stdout).not.toContain(`Power rent: ${(fixture.power.current_draw * 2).toLocaleString()}`);
});

test('get_base prints Fuel: ?/0 when fuel is omitted and max_fuel is 0', () => {
  const fixture = structuredClone(baseFixture) as Record<string, unknown> & {
    base: Record<string, unknown>;
  };
  delete fixture.base.fuel;
  fixture.base.max_fuel = 0;
  const stdout = renderStructuredResult('get_base', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Fuel: ?/0');
});

test('drone_get omits Script when script is absent', () => {
  const stdout = renderStructuredResult('drone_get', { id: 'drone-1' }, options, context).stdout.join('\n');
  expect(stdout).toContain('=== Drone ===');
  expect(stdout).toContain('drone-1');
  expect(stdout).not.toContain('Script:');
  expect(stdout).not.toContain('=== Response ===');
});

test('drone get formats a top-level drone record', () => {
  const stdout = renderStructuredResult(
    'drone get',
    { id: 'drone-1', item_id: 'survey_drone', name: 'Survey Drone' },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Drone ===');
  expect(stdout).toContain('drone-1');
  expect(stdout).toContain('survey_drone');
  expect(stdout).not.toContain('=== Response ===');
});

test('drone_get parent script branch prints scan belt', () => {
  const stdout = renderStructuredResult(
    'drone_get',
    { drone: { id: 'drone-1' }, script: 'scan belt' },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('scan belt');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Last result');
});

test('drone get prints last_result as sent and skips a blank or omitted key', () => {
  for (const command of ['drone_get', 'drone get']) {
    const sent = renderStructuredResult(
      command,
      {
        id: 'drone-1',
        item_id: 'survey_drone',
        script: 'scan()',
        last_result: 'storage_full',
      },
      options,
      context,
    ).stdout.join('\n');
    expect(sent, command).toContain('Last result: storage_full');
    expect(sent, command).not.toContain('storage cap');
    expect(sent, command).not.toContain('left cargo');
    expect(sent.split('storage_full').length - 1, command).toBe(1);
    expect(sent.indexOf('survey_drone'), command).toBeLessThan(sent.indexOf('Last result:'));
    expect(sent.indexOf('Last result:'), command).toBeLessThan(sent.indexOf('Script:'));
    const header = sent.split('\n').find((line) => line.includes('Name') && line.includes('Status'));
    expect(header, command).toBeDefined();
    expect(header, command).not.toContain('Last');
    expect(header, command).not.toContain('Result');

    const spaced = renderStructuredResult(
      command,
      { id: 'drone-1', last_result: ' storage_full ' },
      options,
      context,
    ).stdout.join('\n');
    expect(spaced, command).toContain('Last result:  storage_full ');
    expect(spaced, command).not.toContain('Script:');

    const other = renderStructuredResult(
      command,
      { drone: { id: 'drone-1', last_result: 'example' }, script: 'scan belt' },
      options,
      context,
    ).stdout.join('\n');
    expect(other, command).toContain('Last result: example');
    expect(other, command).toContain('scan belt');
    expect(other.indexOf('Last result:'), command).toBeLessThan(other.indexOf('scan belt'));
    expect(other, command).not.toContain('storage_full');
  }

  const omitted = renderStructuredResult(
    'drone_get',
    { id: 'drone-1', script: 'scan()' },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('Script:');
  expect(omitted).not.toContain('Last result');

  for (const last_result of ['', '   ', '\n', null, 1, true] as const) {
    const stdout = renderStructuredResult('drone get', { id: 'drone-1', last_result }, options, context).stdout.join(
      '\n',
    );
    expect(stdout, String(last_result)).not.toContain('Last result');
  }
});

test('refuel prints Piloting XP for a finite number or bigint, including 0', () => {
  const positive = renderStructuredResult(
    'refuel',
    { action: 'refuel', source: 'ship_transfer', piloting_xp: 25, message: 'Transferred fuel.' },
    options,
    context,
  ).stdout.join('\n');
  expect(positive).toContain('Piloting XP: 25');
  expect(positive.indexOf('Piloting XP:')).toBeLessThan(positive.indexOf('Transferred fuel.'));

  const zero = renderStructuredResult(
    'refuel',
    { action: 'refuel', source: 'station', piloting_xp: 0 },
    options,
    context,
  ).stdout.join('\n');
  expect(zero).toContain('Piloting XP: 0');

  const negativeZero = renderStructuredResult(
    'refuel',
    { action: 'refuel', source: 'ship_transfer', piloting_xp: -0 },
    options,
    context,
  ).stdout.join('\n');
  expect(negativeZero).toContain('Piloting XP: 0');
  expect(negativeZero).not.toContain('Piloting XP: -0');

  const fraction = renderStructuredResult(
    'refuel',
    { action: 'refuel', source: 'ship_transfer', piloting_xp: 1.5 },
    options,
    context,
  ).stdout.join('\n');
  expect(fraction).toContain('Piloting XP: 1.5');

  const big = renderStructuredResult(
    'refuel',
    { action: 'refuel', source: 'ship_transfer', piloting_xp: 9007199254740993n },
    options,
    context,
  ).stdout.join('\n');
  expect(big).toContain('Piloting XP: 9007199254740993');
  expect(big).not.toContain('9,007,199,254,740,993');
});

test('refuel omits Piloting XP when the key is absent or not a finite number', () => {
  const omitted = renderStructuredResult(
    'refuel',
    { action: 'refuel', source: 'ship_transfer', fuel: 10 },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).not.toContain('Piloting XP');

  for (const piloting_xp of [Number.NaN, Number.POSITIVE_INFINITY, '25', null, true] as const) {
    const stdout = renderStructuredResult(
      'refuel',
      { action: 'refuel', source: 'ship_transfer', piloting_xp },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).not.toContain('Piloting XP');
  }
});

test('repair prints Piloting XP for a finite number or bigint, including 0', () => {
  const positive = renderRepair({
    action: 'repair',
    source: 'kits',
    repaired: 80,
    piloting_xp: 4,
    message: 'Hull repaired.',
  });
  const stdout = positive.stdout.join('\n');
  expect(stdout).toContain('Hull restored: 80');
  expect(stdout).toContain('Piloting XP: 4');
  expect(stdout.indexOf('Piloting XP:')).toBeLessThan(stdout.indexOf('Hull repaired.'));

  const zero = renderRepair({ action: 'repair', source: 'station', piloting_xp: 0 }).stdout.join('\n');
  expect(zero).toContain('Piloting XP: 0');

  const big = renderRepair({ action: 'repair', source: 'kits', piloting_xp: 9007199254740993n }).stdout.join('\n');
  expect(big).toContain('Piloting XP: 9007199254740993');
});

test('repair omits Piloting XP when the key is absent and does not derive it from hull', () => {
  const omitted = renderRepair({ action: 'repair', source: 'kits', repaired: 80 }).stdout.join('\n');
  expect(omitted).toContain('Hull restored: 80');
  expect(omitted).not.toContain('Piloting XP');

  const fleet = renderRepair({ ...repairFleetFixture, repaired: 40 }).stdout.join('\n');
  expect(fleet).toContain('=== Fleet Hull ===');
  expect(fleet).not.toContain('Piloting XP');

  const fleetPaid = renderRepair({ ...repairFleetFixture, piloting_xp: 7 }).stdout.join('\n');
  expect(fleetPaid).toContain('Piloting XP: 7');
  expect(fleetPaid).toContain('=== Fleet Hull ===');

  for (const piloting_xp of [Number.NaN, '4', null] as const) {
    const stdout = renderRepair({ action: 'repair', source: 'kits', piloting_xp }).stdout.join('\n');
    expect(stdout).not.toContain('Piloting XP');
  }
});

test('found_gate_site prints the founding receipt and skips omitted keys', () => {
  const full = renderStructuredResult('found_gate_site', structuredClone(foundGateSiteFixture), options, context);
  const stdout = full.stdout.join('\n');
  expect(stdout).toContain('=== Gate Site Founded ===');
  expect(stdout).toContain('Base ID: gate_long_reach');
  expect(stdout).toContain('Name: Long Reach');
  expect(stdout).toContain('POI: poi_lawless_1');
  expect(stdout).toContain('System: sol');
  expect(stdout).toContain('Fee paid: 0');
  expect(stdout).toContain('Public access: no');
  expect(stdout).toContain('Hint: Found the far end from Vega.');
  expect(stdout).not.toContain('Jump gate');
  expect(stdout).not.toContain('=== Response ===');

  const partial = renderStructuredResult(
    'found_gate_site',
    {
      base_id: 'gate_1',
      fee_paid: 2500000,
      hint: '',
      public_access: true,
      gate: { far_system_name: 'Vega Reach', online: true, toll: 0 },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(partial).toContain(`Fee paid: ${(2500000).toLocaleString()}`);
  expect(partial).toContain('Public access: yes');
  expect(partial).not.toContain('Name:');
  expect(partial).not.toContain('POI:');
  expect(partial).not.toContain('System:');
  expect(partial).not.toContain('Hint:');
  expect(partial).not.toContain('Jump gate');
  expect(partial).not.toContain('Allies only');

  const allied = renderStructuredResult(
    'found_gate_site',
    { ...foundGateSiteFixture, allies_only: true },
    options,
    context,
  ).stdout.join('\n');
  expect(allied).toContain('Public access: no');
  expect(allied).not.toContain('Allies only');
});

test('station info prints a jump gate block and omits an absent gate', () => {
  const building = renderStructuredResult(
    'station_info',
    structuredClone(stationInfoJumpGateFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(building).toContain('Jump gate:');
  expect(building).toContain('Far system: Vega Reach (vega)');
  expect(building).toContain('Online: no');
  expect(building).toContain('Faction only: yes');
  expect(building).not.toContain('Allies only');
  expect(building).not.toContain('Allowed factions');
  expect(building).not.toContain('allied_faction');
  expect(building).toContain('Toll: 0');
  expect(building).toContain('Built: no');
  expect(building).toContain('Partner built: no');
  expect(building).toContain('Partner base id: gate_far');
  expect(building).toContain('Phase: 2');
  expect(building).toContain('Phase name: Anchors');
  expect(building).toContain('Phases total: 4');
  expect(building).toContain('Cycles done: 0');
  expect(building).toContain('Cycles: 150');
  expect(building).toContain('Labor per cycle: 0');
  expect(building).toContain('Materials left:');
  expect(building).toContain('ore_iron 0');
  expect(building).toContain('serviced_quantum_entangler 1');
  expect(building).not.toContain('Entangler due');
  expect(building).not.toContain('Upkeep cycles covered');
  expect(building).not.toContain('Upkeep short');

  const built = renderStructuredResult(
    'station_info',
    structuredClone(stationInfoJumpGateBuiltFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(built).toContain('Online: yes');
  expect(built).toContain('Faction only: no');
  expect(built).not.toContain('Allies only');
  expect(built).toContain('Built: yes');
  expect(built).toContain(`Toll: ${(1000000).toLocaleString()}`);
  expect(built).toContain('Entangler due: 0');
  expect(built).toContain('Upkeep cycles covered: 0');
  expect(built).not.toContain('Upkeep short');
  expect(built).not.toContain('Partner base id');
  expect(built).not.toContain('Phase:');
  expect(built).not.toContain('Phases total');
  expect(built).not.toContain('Materials left');

  const quiet = renderStructuredResult(
    'station_info',
    structuredClone(stationInfoContrabandFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(quiet).not.toContain('Jump gate');

  const allies = renderStructuredResult(
    'station_info',
    structuredClone(stationInfoJumpGateAlliesFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(allies).toContain('Faction only: no');
  expect(allies).not.toContain('Allies only');

  const notBoolean = renderStructuredResult(
    'station_info',
    {
      ...stationInfoContrabandFixture,
      gate: { faction_only: false, allies_only: 'true', far_system_name: 'Vega Reach', toll: 0 },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(notBoolean).toContain('Faction only: no');
  expect(notBoolean).not.toContain('Allies only');

  const emptyMaterials = renderStructuredResult(
    'station_info',
    {
      ...stationInfoContrabandFixture,
      gate: {
        ...buildingJumpGate,
        phase_materials_left: {},
        entangler_due_in_cycles: 0,
        upkeep_cycles_covered: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(emptyMaterials).not.toContain('Materials left');
  expect(emptyMaterials).not.toContain('Entangler due');
  expect(emptyMaterials).not.toContain('Upkeep cycles covered');

  const emptyGate = renderStructuredResult(
    'station_info',
    { ...stationInfoContrabandFixture, gate: {} },
    options,
    context,
  ).stdout.join('\n');
  expect(emptyGate).not.toContain('Jump gate');
});

test('get_base prints one jump gate line and does not treat every outpost as a gate', () => {
  const plain = renderStructuredResult('get_base', structuredClone(baseFixture), options, context).stdout.join('\n');
  expect(plain).not.toContain('Jump gate');

  const gated = renderStructuredResult(
    'get_base',
    {
      ...baseFixture,
      gate: {
        allies_only: true,
        built: true,
        faction_only: true,
        far_system_id: 'far_system_zz',
        far_system_name: 'Far Haven',
        online: false,
        toll: 0,
        upkeep_cycles_covered: 0,
        upkeep_short: { fuel_cell: 5 },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(gated).toContain('Jump gate: Far Haven, online no, toll 0');
  expect(gated).not.toContain('Allies only');
  expect(gated).not.toContain('far_system_zz');
  expect(gated).not.toContain('Phase:');
  expect(gated).not.toContain('Entangler due');
  expect(gated).not.toContain('Upkeep short');
  expect(gated).not.toContain('fuel_cell');
  expect(gated).not.toContain('Upkeep cycles covered');

  const idOnly = renderStructuredResult(
    'get_base',
    {
      ...baseFixture,
      gate: { far_system_id: 'vega', online: true, toll: 0 },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(idOnly).toContain('Jump gate: vega, online yes, toll 0');

  const unnamed = renderStructuredResult('get_base', { ...baseFixture, gate: {} }, options, context).stdout.join('\n');
  expect(unnamed).not.toContain('Jump gate');

  const nested = renderStructuredResult(
    'get_base',
    {
      ...baseFixture,
      base: {
        ...baseFixture.base,
        gate: {
          far_system_name: 'Far Haven',
          online: true,
          toll: 0,
          closed_reason: 'nested',
          partner_upkeep: { upkeep_cycles_covered: 0, upkeep_short: { circuit_board: 1 } },
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(nested).not.toContain('Jump gate');
  expect(nested).not.toContain('Closed reason');
  expect(nested).not.toContain('Partner upkeep');
  expect(nested).not.toContain('circuit_board');

  const topLevel = renderStructuredResult(
    'get_base',
    {
      ...baseFixture,
      gate: {
        far_system_name: 'Far Haven',
        online: false,
        toll: 0,
        closed_reason: ' Far end is short ',
        partner_upkeep: { upkeep_cycles_covered: 0, upkeep_short: { circuit_board: 1 } },
      },
      base: {
        ...baseFixture.base,
        gate: { far_system_name: 'Wrong Haven', online: true, toll: 9, closed_reason: 'nested' },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(topLevel).toContain('Jump gate: Far Haven, online no, toll 0');
  expect(topLevel).toContain('Closed reason:  Far end is short ');
  expect(topLevel).toContain('Partner upkeep cycles covered: 0');
  expect(topLevel).toContain('  circuit_board 1');
  expect(topLevel).not.toContain('Wrong Haven');
  expect(topLevel).not.toContain('toll 9');
  expect(topLevel).not.toContain('nested');
});

test('station info and get_base print jump gate power only for on, off, or auto', () => {
  for (const power of ['on', 'off', 'auto'] as const) {
    const station = renderStructuredResult(
      'station_info',
      { ...stationInfoContrabandFixture, gate: { ...buildingJumpGate, online: true, power } },
      options,
      context,
    ).stdout.join('\n');
    expect(station).toContain('Online: yes');
    expect(station).toContain(`  Power: ${power}`);
    expect(station.indexOf('  Power:')).toBeGreaterThan(station.indexOf('Online:'));

    const base = renderStructuredResult(
      'get_base',
      {
        ...baseFixture,
        gate: { far_system_name: 'Far Haven', online: false, power, toll: 0 },
      },
      options,
      context,
    ).stdout.join('\n');
    expect(base).toContain(`Jump gate: Far Haven, online no, power ${power}, toll 0`);
  }

  const closedWhileOnline = renderStructuredResult(
    'get_base',
    {
      ...baseFixture,
      gate: { far_system_name: 'Far Haven', online: true, power: 'off' },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(closedWhileOnline).toContain('Jump gate: Far Haven, online yes, power off');
  expect(closedWhileOnline).not.toContain('online no');

  const powerOnly = renderStructuredResult(
    'station_info',
    { ...stationInfoContrabandFixture, gate: { power: 'auto' } },
    options,
    context,
  ).stdout.join('\n');
  expect(powerOnly).toContain('Jump gate:');
  expect(powerOnly).toContain('  Power: auto');
  expect(powerOnly).not.toContain('Online:');

  const basePowerOnly = renderStructuredResult(
    'get_base',
    { ...baseFixture, gate: { power: 'on' } },
    options,
    context,
  ).stdout.join('\n');
  expect(basePowerOnly).toContain('Jump gate: power on');

  for (const power of ['ON', 'on ', 'enabled', true, false, 0, 1, null, ''] as const) {
    const station = renderStructuredResult(
      'station_info',
      { ...stationInfoContrabandFixture, gate: { ...buildingJumpGate, online: false, power } },
      options,
      context,
    ).stdout.join('\n');
    expect(station).toContain('Online: no');
    expect(station).not.toContain('Power:');

    const base = renderStructuredResult(
      'get_base',
      {
        ...baseFixture,
        gate: { far_system_name: 'Far Haven', online: true, power, toll: 0 },
      },
      options,
      context,
    ).stdout.join('\n');
    expect(base).toContain('Jump gate: Far Haven, online yes, toll 0');
    const jumpLine = base.split('\n').find((line) => line.startsWith('Jump gate:')) ?? '';
    expect(jumpLine).not.toContain('power');
  }

  const omitted = renderStructuredResult(
    'station_info',
    { ...stationInfoContrabandFixture, gate: { ...buildingJumpGate, online: true } },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('Online: yes');
  expect(omitted).not.toContain('Power:');

  const omittedBase = renderStructuredResult(
    'get_base',
    {
      ...baseFixture,
      gate: { far_system_name: 'Far Haven', online: false, toll: 0 },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omittedBase).toContain('Jump gate: Far Haven, online no, toll 0');
  const omittedLine = omittedBase.split('\n').find((line) => line.startsWith('Jump gate:')) ?? '';
  expect(omittedLine).not.toContain('power');
});

test('station info prints the upkeep bucket after service access and before the jump gate', () => {
  const both = renderStructuredResult(
    'station_info',
    {
      ...stationInfoContrabandFixture,
      gate: {
        ...buildingJumpGate,
        upkeep_bucket_id: 'gate-bucket',
        upkeep_bucket_name: 'Gate Stock',
      },
      upkeep_bucket_id: 'bucket-1',
      upkeep_bucket_name: 'BuildMat',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(both).toContain('Service access:');
  expect(both).toContain('Upkeep bucket: BuildMat (bucket-1)');
  expect(both).toContain('Jump gate:');
  expect(both.indexOf('Upkeep bucket:')).toBeGreaterThan(both.lastIndexOf('Service access:'));
  expect(both.indexOf('Jump gate:')).toBeGreaterThan(both.indexOf('Upkeep bucket:'));
  expect(both).not.toContain('Gate Stock');
  expect(both).not.toContain('gate-bucket');
  expect(both).not.toContain('main storage');

  const same = renderStructuredResult(
    'station_info',
    {
      ...stationInfoContrabandFixture,
      upkeep_bucket_id: ' BuildMat ',
      upkeep_bucket_name: ' BuildMat ',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(same).toContain('Upkeep bucket:  BuildMat ');
  expect(same).not.toContain('BuildMat (');
  expect(same).not.toContain('main storage');

  const nameOnly = renderStructuredResult(
    'station_info',
    { ...stationInfoContrabandFixture, upkeep_bucket_name: 'BuildMat' },
    options,
    context,
  ).stdout.join('\n');
  expect(nameOnly).toContain('Upkeep bucket: BuildMat');
  expect(nameOnly).not.toContain('Upkeep bucket: BuildMat (');

  const idOnly = renderStructuredResult(
    'station_info',
    { ...stationInfoContrabandFixture, upkeep_bucket_id: 'bucket-1', upkeep_bucket_name: '   ' },
    options,
    context,
  ).stdout.join('\n');
  expect(idOnly).toContain('Upkeep bucket: bucket-1');
  expect(idOnly).not.toContain('Upkeep bucket: bucket-1 (');
  expect(idOnly).not.toContain('main storage');

  for (const fields of [
    {},
    { upkeep_bucket_id: '', upkeep_bucket_name: '' },
    { upkeep_bucket_id: '   ', upkeep_bucket_name: ' \t ' },
    { upkeep_bucket_id: 1, upkeep_bucket_name: null },
    { upkeep_bucket_id: 'bad\nid', upkeep_bucket_name: 'bad\nname' },
    { upkeep_bucket_name: false },
  ]) {
    const quiet = renderStructuredResult(
      'station_info',
      { ...stationInfoContrabandFixture, ...fields },
      options,
      context,
    ).stdout.join('\n');
    expect(quiet).toContain('Service access:');
    expect(quiet).not.toContain('Upkeep bucket');
    expect(quiet).not.toContain('main storage');
  }

  const fromGate = renderStructuredResult(
    'station_info',
    {
      ...stationInfoContrabandFixture,
      gate: { ...buildingJumpGate, upkeep_bucket_id: 'bucket-1', upkeep_bucket_name: 'BuildMat' },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(fromGate).toContain('Jump gate:');
  expect(fromGate).not.toContain('Upkeep bucket');
  expect(fromGate).not.toContain('BuildMat');

  const base = renderStructuredResult(
    'get_base',
    {
      ...baseFixture,
      upkeep_bucket_id: 'bucket-1',
      upkeep_bucket_name: 'BuildMat',
      base: {
        ...baseFixture.base,
        upkeep_bucket_id: 'bucket-1',
        upkeep_bucket_name: 'BuildMat',
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(base).not.toContain('Upkeep bucket');
  expect(base).not.toContain('BuildMat');
});

test('station info does not print station role, category modifiers, or location effects', () => {
  const stdout = renderStructuredResult(
    'station_info',
    {
      ...stationInfoContrabandFixture,
      specialization: { role: 'promenade', facility_name: 'Gallery', facility_id: 'fac-1', tier: 2 },
      category_modifiers: [{ category: 'Cooking', extra_output_pct: 2, labor_pct: 0, speed_pct: 0, sources: ['role'] }],
      role_effects: { tourism_appeal_pct: 30 },
      location_effects: [{ category: 'Hydroponic Farming', extra_output_pct: 4, labor_pct: 0, speed_pct: 50 }],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Station Config:');
  expect(stdout).not.toContain('Specialization:');
  expect(stdout).not.toContain('Category modifiers');
  expect(stdout).not.toContain('Role effects:');
  expect(stdout).not.toContain('Location effects');
  expect(stdout).not.toContain('Hydroponic Farming');
  expect(stdout).not.toContain('promenade');
});

test('station info lists upkeep short only on a built jump gate', () => {
  const short = renderStructuredResult(
    'station_info',
    {
      ...stationInfoJumpGateBuiltFixture,
      gate: {
        ...stationInfoJumpGateBuiltFixture.gate,
        upkeep_short: {
          ore_iron: 0,
          fuel_cell: 5,
          ammo_rail: 1200,
          '': 1,
          'bad\nid': 2,
          skipped: 1.5,
          also_skipped: '5',
          not_integer: Number.POSITIVE_INFINITY,
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(short).toContain('Upkeep cycles covered: 0');
  expect(short).toContain('Upkeep short:');
  expect(short.indexOf('Upkeep short:')).toBeGreaterThan(short.indexOf('Upkeep cycles covered: 0'));
  const ore = short.indexOf('ore_iron 0');
  const fuel = short.indexOf('fuel_cell 5');
  const ammo = short.indexOf(`ammo_rail ${(1200).toLocaleString()}`);
  expect(ore).toBeGreaterThan(short.indexOf('Upkeep short:'));
  expect(fuel).toBeGreaterThan(ore);
  expect(ammo).toBeGreaterThan(fuel);
  expect(short).not.toContain('fuel_cell x5');
  expect(short).not.toContain('bad');
  expect(short).not.toContain('skipped');
  expect(short).not.toContain('also_skipped');
  expect(short).not.toContain('not_integer');

  const notBuilt = renderStructuredResult(
    'station_info',
    {
      ...stationInfoJumpGateFixture,
      gate: {
        ...buildingJumpGate,
        upkeep_cycles_covered: 3,
        upkeep_short: { fuel_cell: 5, ore_iron: 0 },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(notBuilt).toContain('Built: no');
  expect(notBuilt).toContain('Materials left:');
  expect(notBuilt).not.toContain('Upkeep short');
  expect(notBuilt).not.toContain('fuel_cell');
  expect(notBuilt).not.toContain('Upkeep cycles covered');

  for (const upkeepShort of [undefined, null, 'fuel_cell', 5, [], {}, { 'bad\nid': 1, fuel_cell: 1.5 }]) {
    const quiet = renderStructuredResult(
      'station_info',
      {
        ...stationInfoJumpGateBuiltFixture,
        gate: { ...stationInfoJumpGateBuiltFixture.gate, upkeep_short: upkeepShort },
      },
      options,
      context,
    ).stdout.join('\n');
    expect(quiet).toContain('Upkeep cycles covered: 0');
    expect(quiet).not.toContain('Upkeep short');
  }
});

test('station info and get_base print a sent jump-gate closed reason and do not invent one', () => {
  const reason = ' Far Lantern is short of 1 circuit_board ';
  const station = renderStructuredResult(
    'station_info',
    {
      ...stationInfoJumpGateBuiltFixture,
      gate: {
        ...stationInfoJumpGateBuiltFixture.gate,
        online: true,
        power: 'auto',
        closed_reason: reason,
        upkeep_short: { coolant_loop: 1 },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(station).toContain('Online: yes');
  expect(station).toContain('  Power: auto');
  expect(station).toContain(`  Closed reason: ${reason}`);
  expect(station.indexOf('  Closed reason:')).toBeGreaterThan(station.indexOf('Upkeep cycles covered:'));
  expect(station).not.toContain('Closed reason: Far Lantern is short');
  const jumpBlock = station.slice(station.indexOf('Jump gate:'));
  expect(jumpBlock.split('\n')[0]).toBe('Jump gate:');

  const offline = renderStructuredResult(
    'station_info',
    {
      ...stationInfoJumpGateFixture,
      gate: { ...buildingJumpGate, online: false, power: 'off', closed_reason: reason },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(offline).toContain('Online: no');
  expect(offline).toContain(`  Closed reason: ${reason}`);

  const base = renderStructuredResult(
    'get_base',
    {
      ...baseFixture,
      gate: {
        far_system_name: 'Far Haven',
        online: true,
        power: 'auto',
        toll: 0,
        closed_reason: reason,
        upkeep_cycles_covered: 3,
        upkeep_short: { coolant_loop: 1 },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(base).toContain('Jump gate: Far Haven, online yes, power auto, toll 0');
  const jumpLine = base.split('\n').find((line) => line.startsWith('Jump gate:')) ?? '';
  expect(jumpLine).not.toContain('Closed');
  expect(jumpLine).not.toContain('coolant_loop');
  expect(base.indexOf(`Closed reason: ${reason}`)).toBeGreaterThan(base.indexOf(jumpLine));
  expect(base).not.toContain('Upkeep cycles covered');
  expect(base).not.toContain('Entangler due');
  expect(base).not.toContain('coolant_loop');

  const reasonOnly = renderStructuredResult(
    'get_base',
    { ...baseFixture, gate: { closed_reason: 'held by a battle' } },
    options,
    context,
  ).stdout.join('\n');
  expect(reasonOnly).toContain('Closed reason: held by a battle');
  expect(reasonOnly).not.toContain('Jump gate:');

  for (const closed_reason of ['', '   ', '\n', null, 1, true, { text: 'short' }] as const) {
    const quietStation = renderStructuredResult(
      'station_info',
      {
        ...stationInfoContrabandFixture,
        gate: { online: false, power: 'off', upkeep_short: { coolant_loop: 1 }, closed_reason },
      },
      options,
      context,
    ).stdout.join('\n');
    expect(quietStation, String(closed_reason)).not.toContain('Closed reason');
    expect(quietStation, String(closed_reason)).not.toContain('coolant_loop');

    const quietBase = renderStructuredResult(
      'get_base',
      {
        ...baseFixture,
        gate: { far_system_name: 'Far Haven', online: false, power: 'off', toll: 0, closed_reason },
      },
      options,
      context,
    ).stdout.join('\n');
    expect(quietBase, String(closed_reason)).toContain('Jump gate: Far Haven, online no, power off, toll 0');
    expect(quietBase, String(closed_reason)).not.toContain('Closed reason');
  }

  const inspected = renderStructuredResult(
    'inspect',
    {
      id: 'gate_end',
      kind: 'base',
      base: {
        base: {
          id: 'gate_end',
          name: 'Long Reach',
          empire: 'solarian',
          gate: {
            far_system_name: 'Far Haven',
            online: true,
            power: 'auto',
            toll: 0,
            closed_reason: reason,
            partner_upkeep: { upkeep_cycles_covered: 0, upkeep_short: { circuit_board: 1 } },
          },
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(inspected).toContain('Station:');
  expect(inspected).not.toContain('Jump gate');
  expect(inspected).not.toContain('Closed reason');
  expect(inspected).not.toContain('Partner upkeep');
  expect(inspected).not.toContain('circuit_board');
});

test('station info and get_base print partner upkeep from the sent object only', () => {
  const station = renderStructuredResult(
    'station_info',
    {
      ...stationInfoJumpGateBuiltFixture,
      gate: {
        ...stationInfoJumpGateBuiltFixture.gate,
        built: true,
        partner_built: false,
        upkeep_cycles_covered: 23,
        upkeep_short: { coolant_loop: 1 },
        partner_upkeep: {
          upkeep_cycles_covered: 0,
          upkeep_short: {
            ore_iron: 0,
            circuit_board: 1,
            ammo_rail: 1200,
            '': 1,
            'bad\nid': 2,
            skipped: 1.5,
            also_skipped: '5',
          },
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(station).toContain('Upkeep cycles covered: 23');
  expect(station).toContain('  Upkeep short:');
  expect(station).toContain('    coolant_loop 1');
  expect(station).toContain('  Partner upkeep cycles covered: 0');
  expect(station).toContain('  Partner upkeep short:');
  expect(station.indexOf('  Partner upkeep cycles covered:')).toBeGreaterThan(station.indexOf('  Upkeep short:'));
  expect(station.indexOf('  Partner upkeep short:')).toBeGreaterThan(station.indexOf('Partner upkeep cycles covered:'));
  const partnerShort = station.slice(station.indexOf('  Partner upkeep short:'));
  const ore = partnerShort.indexOf('    ore_iron 0');
  const board = partnerShort.indexOf('    circuit_board 1');
  const ammo = partnerShort.indexOf(`    ammo_rail ${(1200).toLocaleString()}`);
  expect(ore).toBeGreaterThan(0);
  expect(board).toBeGreaterThan(ore);
  expect(ammo).toBeGreaterThan(board);
  expect(partnerShort).not.toContain('coolant_loop');
  expect(partnerShort).not.toContain('bad');
  expect(partnerShort).not.toContain('skipped');
  expect(station.indexOf('    coolant_loop 1')).toBeLessThan(station.indexOf('  Partner upkeep'));

  const unbuilt = renderStructuredResult(
    'station_info',
    {
      ...stationInfoJumpGateFixture,
      gate: {
        ...buildingJumpGate,
        built: false,
        partner_built: false,
        upkeep_cycles_covered: 4,
        upkeep_short: { coolant_loop: 9 },
        partner_upkeep: { upkeep_cycles_covered: 0, upkeep_short: { circuit_board: 1 } },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(unbuilt).toContain('Built: no');
  expect(unbuilt).toContain('Partner built: no');
  expect(unbuilt).toContain('  Partner upkeep cycles covered: 0');
  expect(unbuilt).toContain('    circuit_board 1');
  expect(unbuilt).not.toContain('Upkeep cycles covered:');
  expect(unbuilt).not.toContain('Upkeep short:');
  expect(unbuilt).not.toContain('coolant_loop');
  expect(unbuilt).not.toContain('Entangler due');

  const cyclesOnly = renderStructuredResult(
    'station_info',
    {
      ...stationInfoContrabandFixture,
      gate: { partner_upkeep: { upkeep_cycles_covered: 0 } },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(cyclesOnly).toContain('Jump gate:');
  expect(cyclesOnly).toContain('  Partner upkeep cycles covered: 0');
  expect(cyclesOnly).not.toContain('Partner upkeep short');
  expect(cyclesOnly).not.toContain('Closed reason');

  const shortOnly = renderStructuredResult(
    'get_base',
    {
      ...baseFixture,
      gate: {
        far_system_name: 'Far Haven',
        online: false,
        toll: 0,
        built: false,
        upkeep_cycles_covered: 23,
        upkeep_short: { coolant_loop: 1 },
        partner_upkeep: { upkeep_short: { circuit_board: 0 } },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(shortOnly).toContain('Jump gate: Far Haven, online no, toll 0');
  expect(shortOnly.indexOf('Partner upkeep short:')).toBeGreaterThan(shortOnly.indexOf('Jump gate:'));
  expect(shortOnly).toContain('  circuit_board 0');
  expect(shortOnly).not.toContain('Partner upkeep cycles covered');
  expect(shortOnly).not.toContain('Upkeep cycles covered');
  expect(shortOnly).not.toContain('coolant_loop');
  expect(shortOnly).not.toContain('Phase:');
  expect(shortOnly).not.toContain('Entangler due');

  for (const partner_upkeep of [
    undefined,
    null,
    'stock',
    0,
    [],
    {},
    { upkeep_cycles_covered: 1.5, upkeep_short: {} },
    { upkeep_short: { 'bad\nid': 1 } },
  ]) {
    const quiet = renderStructuredResult(
      'station_info',
      {
        ...stationInfoJumpGateBuiltFixture,
        gate: {
          ...stationInfoJumpGateBuiltFixture.gate,
          partner_built: true,
          upkeep_short: { coolant_loop: 1 },
          partner_upkeep,
        },
      },
      options,
      context,
    ).stdout.join('\n');
    expect(quiet, String(partner_upkeep)).toContain('Upkeep cycles covered: 0');
    expect(quiet, String(partner_upkeep)).not.toContain('Partner upkeep');
    expect(quiet, String(partner_upkeep)).not.toContain('circuit_board');
  }
});

test('station info and get_base print banned factions in key order and do not invent a gate', () => {
  const spacesOnly = '   ';
  const banned = {
    zed: 'Zed Compact',
    spaces: spacesOnly,
    '   ': spacesOnly,
    alpha: '',
    skipped: 1,
    also_skipped: null,
    object_name: { name: 'Nope' },
    false_name: false,
  };
  const station = renderStructuredResult(
    'station_info',
    {
      ...stationInfoJumpGateBuiltFixture,
      treaties: [{ clause: 'gate_access', faction_id: 'zed', name: 'From Treaty' }],
      gate: {
        ...stationInfoJumpGateBuiltFixture.gate,
        built: false,
        online: false,
        partner_built: false,
        banned_factions: banned,
      },
    },
    options,
    context,
  ).stdout.join('\n');
  const block = [
    '  Banned factions:',
    '    zed Zed Compact',
    `    spaces ${spacesOnly}`,
    `    ${spacesOnly} ${spacesOnly}`,
    '    alpha ',
  ].join('\n');
  expect(station).toContain(block);
  expect(station.indexOf('  Banned factions:')).toBeGreaterThan(station.indexOf('Built: no'));
  expect(station).toContain('Online: no');
  expect(station).toContain('Partner built: no');
  expect(station).not.toContain('skipped');
  expect(station).not.toContain('also_skipped');
  expect(station).not.toContain('object_name');
  expect(station).not.toContain('false_name');
  expect(station).not.toContain('From Treaty');
  expect(station).not.toContain('Nope');
  const jumpBlock = station.slice(station.indexOf('Jump gate:'));
  expect(jumpBlock.split('\n')[0]).toBe('Jump gate:');

  const only = renderStructuredResult(
    'station_info',
    { ...stationInfoContrabandFixture, gate: { banned_factions: { fac_only: 'Only Spaces? no, a name' } } },
    options,
    context,
  ).stdout.join('\n');
  expect(only).toContain('Jump gate:');
  expect(only).toContain('  Banned factions:');
  expect(only).toContain('    fac_only Only Spaces? no, a name');
  expect(only).not.toContain('Built:');
  expect(only).not.toContain('Online:');
  expect(only).not.toContain('Partner built:');

  const base = renderStructuredResult(
    'get_base',
    {
      ...baseFixture,
      treaties: [{ type: 'gate_access', faction_id: 'zed' }],
      gate: {
        far_system_name: 'Far Haven',
        online: false,
        toll: 0,
        built: false,
        partner_built: false,
        banned_factions: banned,
      },
      base: {
        ...baseFixture.base,
        gate: { banned_factions: { nested: 'Nested Name' } },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(base).toContain('Jump gate: Far Haven, online no, toll 0');
  const baseBlock = [
    'Banned factions:',
    '  zed Zed Compact',
    `  spaces ${spacesOnly}`,
    `  ${spacesOnly} ${spacesOnly}`,
    '  alpha ',
  ].join('\n');
  expect(base).toContain(baseBlock);
  expect(base.indexOf('Banned factions:')).toBeGreaterThan(base.indexOf('Jump gate:'));
  const jumpLine = base.split('\n').find((line) => line.startsWith('Jump gate:')) ?? '';
  expect(jumpLine).not.toContain('Banned');
  expect(jumpLine).not.toContain('zed');
  expect(base).not.toContain('Nested Name');
  expect(base).not.toContain('From Treaty');
  expect(base).not.toContain('Built:');
  expect(base).not.toContain('Phase:');

  const listOnly = renderStructuredResult(
    'get_base',
    { ...baseFixture, gate: { banned_factions: { ' fac ': '  spaced  ' } } },
    options,
    context,
  ).stdout.join('\n');
  expect(listOnly).toContain(`Banned factions:\n  ${' fac '} ${'  spaced  '}`);
  expect(listOnly).not.toContain('Jump gate:');

  for (const banned_factions of [
    undefined,
    null,
    'zed',
    0,
    [],
    {},
    { zed: 1, alpha: false },
    { zed: { name: 'Zed' } },
  ]) {
    const quietStation = renderStructuredResult(
      'station_info',
      { ...stationInfoContrabandFixture, gate: { banned_factions } },
      options,
      context,
    ).stdout.join('\n');
    expect(quietStation, String(banned_factions)).not.toContain('Banned factions');
    expect(quietStation, String(banned_factions)).not.toContain('Jump gate');

    const quietBase = renderStructuredResult(
      'get_base',
      { ...baseFixture, gate: { banned_factions, built: true, partner_built: true } },
      options,
      context,
    ).stdout.join('\n');
    expect(quietBase, String(banned_factions)).not.toContain('Banned factions');
    expect(quietBase, String(banned_factions)).not.toContain('Jump gate');
  }

  const openWithoutList = renderStructuredResult(
    'get_base',
    { ...baseFixture, gate: { far_system_name: 'Far Haven', online: true, banned_factions: { zed: 1 } } },
    options,
    context,
  ).stdout.join('\n');
  expect(openWithoutList).toContain('Jump gate: Far Haven, online yes');
  expect(openWithoutList).not.toContain('Banned factions');

  const inspected = renderStructuredResult(
    'inspect',
    {
      id: 'gate_end',
      kind: 'base',
      base: {
        base: {
          id: 'gate_end',
          name: 'Long Reach',
          empire: 'solarian',
          gate: {
            far_system_name: 'Far Haven',
            online: true,
            banned_factions: { zed: 'Zed Compact' },
          },
        },
      },
      gate: { banned_factions: { zed: 'Zed Compact' } },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(inspected).toContain('Station:');
  expect(inspected).not.toContain('Jump gate');
  expect(inspected).not.toContain('Banned factions');
  expect(inspected).not.toContain('Zed Compact');
});
