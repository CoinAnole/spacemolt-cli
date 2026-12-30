import { describe, expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
import {
  acceptMissionFixerFixture,
  acceptMissionFixerNoRowsFixture,
  acceptMissionPostActionFixture,
  catalogDumpFixture,
  catalogDumpRecipeVenuesFixture,
  catalogItemsFixture,
  catalogItemsMiningGroupFixture,
  catalogItemsModulesFixture,
  catalogShipsFixture,
  catalogSkillsFixture,
  catalogSkillsOneFixture,
  craftPackagedQuoteFixture,
  dockDeliveryMissionsEnvelope,
  dockFixture,
  dockGiftsFixture,
  dockMissionCargoItems,
  getActiveMissionsFixerFixture,
  getMissionsFixerFixture,
  getMissionsReliefOnlyFixture,
  giftGoodwillExample,
  missionsFixture,
  storageDepositAutoDockedFixture,
  storageDepositBulkStationGiftFixture,
  storageDepositFixerTabFixture,
  storageDepositGiftShipFixture,
  storageDepositStationCreditGoodwillFixture,
  storageDepositStationGiftFixture,
  storageDepositStationGiftGoodwillFixture,
  storageWithdrawAutoDockedFixture,
  undockFixture,
} from './generic.fixtures.ts';
import { isV2MissionsEnvelope } from './generic.ts';
import { renderStructuredResult } from './index.ts';
import { towWreckFixture } from './ship.fixtures.ts';
import { getLocationFixture, getStatusFixture } from './status.fixtures.ts';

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

function earthStationLocation(dockedAt: string | null): Record<string, unknown> {
  return structuredClone({
    ...(storageDepositAutoDockedFixture.location as Record<string, unknown>),
    docked_at: dockedAt,
  });
}

function headingCount(stdout: string, heading: string): number {
  return stdout.split(`=== ${heading} ===`).length - 1;
}

function depositStdout(result: Record<string, unknown>, output: Partial<GlobalOptions> = {}): string {
  return renderStructuredResult('storage_deposit', result, { ...options, ...output }, context).stdout.join('\n');
}

function resultsHeaderLabels(stdout: string): string[] {
  const line = stdout.split('\n').find((entry) => /^\s*Item\s*\|/.test(entry));
  if (!line) return [];
  return line
    .split('|')
    .map((cell) => cell.trim())
    .filter((cell) => cell !== '');
}

function stationGiftBody(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    details: {
      action: 'send_gift',
      recipient: 'station:grand_exchange_station',
      base_id: 'grand_exchange_station',
      source: 'cargo',
      item_id: 'steel_plate',
      quantity: 20,
      cargo_remaining: 80,
      ...extra,
    },
  };
}

function dockEnvelope(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    details: structuredClone(dockFixture),
    location: earthStationLocation('earth_station'),
    ...extra,
  };
}

test('renders dock facility_note and your_facilities with paused vs billable rent', () => {
  const stdout = renderStructuredResult('dock', structuredClone(dockFixture), options, context).stdout.join('\n');
  expect(stdout).toContain('=== Docked: Earth Station ===');
  expect(stdout).toContain('Rent is paused on damaged and dismantling facilities until they return to service.');
  expect(stdout).toContain('=== Your facilities ===');
  expect(stdout).toContain('1,200cr');
  expect(stdout).toContain('100cr');
  expect(stdout).toContain('800cr (paused)');
  expect(stdout).toContain('400cr (paused)');
  expect(stdout).not.toContain('1,200cr (paused)');
  expect(stdout).not.toContain('100cr (paused)');
  expect(stdout.indexOf('Station condition:')).toBeLessThan(stdout.indexOf('=== Your facilities ==='));
  const facilitiesTable = stdout.split('=== Your facilities ===')[1] ?? '';
  expect(facilitiesTable).not.toMatch(/\bETA\b/);
});

test('renders dock satisfaction without condition text', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  const stationCondition = fixture.station_condition as Record<string, unknown>;
  delete stationCondition.condition_text;
  delete stationCondition.condition;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Station condition: unknown (82%)');
});

test('dock station condition prints satisfaction 0', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  const stationCondition = fixture.station_condition as Record<string, unknown>;
  delete stationCondition.condition_text;
  delete stationCondition.condition;
  stationCondition.satisfaction_pct = 0;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Station condition: unknown (0%)');
});

test('dock station condition omits the percent when satisfaction_pct is absent', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  const stationCondition = fixture.station_condition as Record<string, unknown>;
  delete stationCondition.satisfaction_pct;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  const conditionLine = stdout.split('\n').find((line) => line.startsWith('Station condition:'));
  expect(conditionLine).toBe('Station condition: Most systems operational.');
  expect(conditionLine).not.toMatch(/\([^)]*%\)/);
});

test('dock omits station condition when text and satisfaction are absent', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  const stationCondition = fixture.station_condition as Record<string, unknown>;
  delete stationCondition.condition;
  delete stationCondition.condition_text;
  delete stationCondition.satisfaction_pct;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  expect(stdout).not.toContain('Station condition:');
});

test('renders a missing dock base as station', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.action = 'dock';
  fixture.story = dockFixture.story;
  delete fixture.base;
  delete fixture.base_name;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('=== Docked: station ===');
});

test('dock your_facilities grows an ETA column when ticks_until_complete is present', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  const facilities = fixture.your_facilities as Array<Record<string, unknown>>;
  const hangar = facilities.find((row) => row.facility_id === 'player-hangar');
  if (!hangar) throw new Error('Dock fixture hangar row is missing.');
  hangar.ticks_until_complete = 12;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  const facilitiesTable = stdout.split('=== Your facilities ===')[1] ?? '';
  const header = facilitiesTable.split('\n').find((line) => line.includes('Name') && line.includes('Rent/cycle'));
  expect(header).toBeDefined();
  expect(header).toContain('ETA');
  expect(facilitiesTable).toContain('12 ticks');
  expect(stdout).toContain('800cr (paused)');
});

test('dock your_facilities does not print Missed from missed_rent_cycles', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  const facilities = fixture.your_facilities as Array<Record<string, unknown>>;
  const refinery = facilities.find((row) => row.facility_id === 'player-refinery');
  const quarters = facilities.find((row) => row.facility_id === 'player-quarters');
  if (!refinery || !quarters) throw new Error('Dock fixture facility rows are missing.');
  refinery.missed_rent_cycles = 0;
  quarters.missed_rent_cycles = 3;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  const facilitiesTable = stdout.split('=== Your facilities ===')[1] ?? '';
  const header = facilitiesTable.split('\n').find((line) => line.includes('Name') && line.includes('Rent/cycle'));
  expect(header).toBeDefined();
  expect(header).not.toContain('Missed');
  expect(facilitiesTable).not.toMatch(/\bMissed\b/);
});

test('omits dock your_facilities table and (None) when the list is empty', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.your_facilities = [];
  delete fixture.facility_note;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('=== Docked: Earth Station ===');
  expect(stdout).not.toContain('=== Your facilities ===');
  expect(stdout).not.toContain('(None)');
  expect(stdout).not.toContain('Rent is paused on damaged and dismantling facilities');
});

test('prints compact dock state after a nested dock briefing', () => {
  const stdout = renderStructuredResult(
    'dock',
    { details: structuredClone(dockFixture), location: earthStationLocation('earth_station') },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Docked: Earth Station ===');
  expect(stdout).toContain('Docked at: Earth Station (earth_station)');
  expect(stdout.indexOf('=== Your facilities ===')).toBeLessThan(
    stdout.indexOf('Docked at: Earth Station (earth_station)'),
  );
  expect(stdout).not.toContain('Station Name:');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints compact undock state without the scalar Action dump', () => {
  const stdout = renderStructuredResult(
    'undock',
    { details: structuredClone(undockFixture), location: earthStationLocation(null) },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Undock ===');
  expect(stdout).toContain('Undocked at: Earth Station (earth_station), Sol (sol)');
  expect(stdout).not.toContain('Action: undock');
  expect(stdout).not.toContain('null');
  expect(stdout).not.toContain('=== Response ===');
});

test.each([
  [
    'dock',
    { details: structuredClone(dockFixture), location: earthStationLocation('earth_station') },
    'Docked at: Earth Station (earth_station)',
  ],
  [
    'undock',
    { details: structuredClone(undockFixture), location: earthStationLocation(null) },
    'Undocked at: Earth Station (earth_station), Sol (sol)',
  ],
  ['storage_deposit', structuredClone(storageDepositAutoDockedFixture), 'Docked at: Earth Station (earth_station)'],
] as const)('--quiet %s still prints compact dock state and omits auto-dock banners', (command, fixture, line) => {
  const stdout = renderStructuredResult(command, fixture, { ...options, quiet: true }, context).stdout.join('\n');
  expect(stdout).toContain(line);
  expect(stdout).not.toContain('[AUTO-DOCKED]');
  expect(stdout).not.toContain('[AUTO-UNDOCKED]');
});

test('--quiet still prints compact dock state when auto_docked is top-level', () => {
  const fixture = { ...structuredClone(storageDepositAutoDockedFixture), auto_docked: true };
  const stdout = renderStructuredResult('storage_deposit', fixture, { ...options, quiet: true }, context).stdout.join(
    '\n',
  );
  expect(stdout).toContain('=== Deposit Items ===');
  expect(stdout).toContain('Docked at: Earth Station (earth_station)');
  expect(stdout).not.toContain('[AUTO-DOCKED]');
});

test('dock envelope missions and cargo print after Docked at without a second docked line', () => {
  const stdout = renderStructuredResult(
    'dock',
    dockEnvelope({
      missions: structuredClone(dockDeliveryMissionsEnvelope),
      cargo: structuredClone(dockMissionCargoItems),
    }),
    options,
    context,
  ).stdout.join('\n');
  const dockedAt = 'Docked at: Earth Station (earth_station)';
  expect(stdout).toContain(dockedAt);
  expect(stdout).toContain('=== Active Missions ===');
  expect(stdout).toContain('Faction Supply Delivery');
  expect(stdout).toContain('cargo:5');
  expect(stdout).toContain('=== Cargo ===');
  expect(stdout).toContain('Cargo (1):');
  expect(stdout).toContain('Food Rations');
  expect(stdout).not.toContain('Credits:');
  expect(stdout).not.toContain('Used:');
  expect(stdout.indexOf(dockedAt)).toBeLessThan(stdout.indexOf('=== Active Missions ==='));
  expect(stdout.indexOf('=== Active Missions ===')).toBeLessThan(stdout.indexOf('=== Cargo ==='));
  expect(stdout.split(dockedAt).length - 1).toBe(1);
  expect(headingCount(stdout, 'Active Missions')).toBe(1);
  expect(headingCount(stdout, 'Cargo')).toBe(1);
  expect(stdout).not.toContain('=== Response ===');
});

test('dock envelope missions without cargo print missions only', () => {
  const stdout = renderStructuredResult(
    'dock',
    dockEnvelope({ missions: structuredClone(dockDeliveryMissionsEnvelope) }),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Docked at: Earth Station (earth_station)');
  expect(stdout).toContain('=== Active Missions ===');
  expect(stdout).not.toContain('=== Cargo ===');
  expect(stdout).not.toContain('Cargo (');
});

test('dock empty cargo array prints Empty and omits hold stats', () => {
  const stdout = renderStructuredResult('dock', dockEnvelope({ cargo: [] }), options, context).stdout.join('\n');
  expect(stdout).toContain('=== Cargo ===');
  expect(stdout).toContain('Cargo (0):');
  expect(stdout).toContain('(Empty)');
  expect(stdout).not.toContain('Credits:');
  expect(stdout).not.toContain('Used:');
  expect(stdout).not.toContain('=== Active Missions ===');
});

test('dock non-array cargo is silent', () => {
  const stdout = renderStructuredResult(
    'dock',
    dockEnvelope({ cargo: { items: structuredClone(dockMissionCargoItems) } }),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Docked at: Earth Station (earth_station)');
  expect(stdout).not.toContain('=== Cargo ===');
  expect(stdout).not.toContain('[object Object]');
});

test('--quiet dock still prints missions, cargo, and Docked at', () => {
  const stdout = renderStructuredResult(
    'dock',
    dockEnvelope({
      missions: structuredClone(dockDeliveryMissionsEnvelope),
      cargo: structuredClone(dockMissionCargoItems),
    }),
    { ...options, quiet: true },
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Docked at: Earth Station (earth_station)');
  expect(stdout).toContain('=== Active Missions ===');
  expect(stdout).toContain('=== Cargo ===');
  expect(stdout).not.toContain('[AUTO-DOCKED]');
});

test('dock without gifts does not print a Gifts line', () => {
  const stdout = renderStructuredResult('dock', structuredClone(dockFixture), options, context).stdout.join('\n');
  expect(stdout).not.toContain('Gifts:');
});

test('dock empty gifts array prints Gifts: 0 and no rows', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.gifts = [];
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Gifts: 0');
  expect(stdout).not.toContain('From:');
});

test('dock storage_items 0 prints Storage items: 0', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.storage_items = 0;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Storage items: 0');
});

test('dock gifts_count 0 prints Gifts: 0 when the array is absent', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.gifts_count = 0;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Gifts: 0');
  expect(stdout).not.toContain('From:');
});

test('dock gifts_count without rows prints the count and no gift blocks', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.gifts_count = 4;
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Gifts: 4');
  expect(stdout).not.toContain('From:');
});

test('dock gifts fixture prints the truncated count, note, and rows before Docked at', () => {
  const stdout = renderStructuredResult(
    'dock',
    { details: structuredClone(dockGiftsFixture), location: earthStationLocation('earth_station') },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Gifts: 4 (showing recent, truncated)');
  expect(stdout).toContain('Showing the 3 most recent gifts.');
  expect(stdout).toContain('12 Fuel Cell (fuel_cell)');
  expect(stdout).toContain('Note: for the fuel');
  expect(stdout).toContain('Credits: 1,500 cr');
  expect(stdout).toContain('Rock Skipper — Prospector (prospector) ship-9');
  expect(stdout).toContain('hauler ship-10');
  expect(stdout).toContain('From: Bo (player-bo)');
  expect(stdout).toContain('Rock Skipper (prospector) ship-11');
  expect(stdout).toContain('Note: parked at this station');
  expect(stdout).toContain('From: Cleo (player-cleo)');
  expect(stdout).toContain('Credits: 40 cr');
  const cleo = stdout.indexOf('From: Cleo');
  const docked = stdout.indexOf('Docked at:');
  expect(cleo).toBeLessThan(docked);
  expect(stdout.slice(cleo, docked)).not.toContain('Ships:');
});

test('dock gifts sit between trade fills and unread chat', () => {
  const fixture = structuredClone(dockGiftsFixture) as Record<string, unknown>;
  fixture.trade_fills_count = 242;
  fixture.trade_fills_truncated = true;
  fixture.trade_fills = [{ item_name: 'Iron Ore', quantity: 95040, type: 'buy_filled' }];
  fixture.unread_chat = { system: 42, local: 79, faction: 0, private: 1 };
  fixture.unread_chat_note = 'You have 122 unread chat message(s).';
  const stdout = renderStructuredResult(
    'dock',
    { details: fixture, location: earthStationLocation('earth_station') },
    options,
    context,
  ).stdout.join('\n');
  const tradeFills = stdout.indexOf('Trade fills:');
  const gifts = stdout.indexOf('Gifts:');
  const from = stdout.indexOf('From:');
  const unreadChat = stdout.indexOf('Unread chat:');
  expect(tradeFills).toBeGreaterThanOrEqual(0);
  expect(tradeFills).toBeLessThan(gifts);
  expect(gifts).toBeLessThan(from);
  expect(from).toBeLessThan(unreadChat);
  expect(stdout).toContain('Trade fills: 242 (showing recent, truncated)');
  expect(stdout).toContain('Unread chat: 122');
  expect(stdout).toContain('You have 122 unread chat message(s).');
  const table = stdout.indexOf('=== Trade fills ===');
  expect(table).toBeGreaterThan(tradeFills);
  expect(table).toBeLessThan(gifts);
  expect(stdout).toContain('buy_filled');
  expect(stdout).toContain('Iron Ore');
  expect(stdout).toContain((95040).toLocaleString());
  expect(stdout).not.toContain('Counterparty');
});

function dockTradeFillStdout(details: Record<string, unknown>): string {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  Object.assign(fixture, details);
  return renderStructuredResult(
    'dock',
    { details: fixture, location: earthStationLocation('earth_station') },
    options,
    context,
  ).stdout.join('\n');
}

function tradeFillTableLines(stdout: string): string[] {
  const lines = stdout.split('\n');
  const start = lines.findIndex((line) => line.includes('=== Trade fills ==='));
  if (start < 0) return [];
  const body: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('=== ') || /^[A-Za-z].*:/.test(line)) break;
    body.push(line);
  }
  return body;
}

function tradeFillCells(line: string): string[] {
  return line.split('|').map((cell) => cell.trim());
}

test('dock trade fills print object rows after the count', () => {
  const stdout = dockTradeFillStdout({
    trade_fills_count: 4,
    trade_fills_truncated: true,
    trade_fills: [
      null,
      'skip',
      {
        type: 'sell_filled',
        item_name: 'Iron Ore',
        item_id: 'ore_iron',
        quantity: 12,
        price_each: 1500,
        total: 999,
        timestamp: '2026-11-17T00:00:00Z',
        counterparty: '  Station Market  ',
      },
      {
        type: 'buy_filled',
        item_name: 'fuel_cell',
        item_id: 'fuel_cell',
        quantity: 0,
        price_each: 0,
        total: 0,
        timestamp: ' 2026-11-17T01:00:00Z ',
        counterparty: 'NPC',
      },
      {
        type: ' ',
        item_id: ' ore ',
        quantity: 1.5,
        price_each: 1.5,
        total: -5,
      },
    ],
  });
  const count = stdout.indexOf('Trade fills: 4 (showing recent, truncated)');
  const table = stdout.indexOf('=== Trade fills ===');
  expect(count).toBeGreaterThanOrEqual(0);
  expect(table).toBeGreaterThan(count);
  expect(stdout).not.toContain('18,000');
  expect(stdout).not.toContain(`${(12 * 1500).toLocaleString()}cr`);
  const lines = tradeFillTableLines(stdout);
  const header = tradeFillCells(lines.find((line) => line.includes('Type')) ?? '');
  expect(header).toEqual(['Type', 'Item', 'Quantity', 'Price', 'Total', 'Timestamp', 'Counterparty']);
  const data = lines.filter((line) => line.includes('|') && !line.includes('-+-') && !line.includes('Type'));
  expect(data).toHaveLength(3);
  expect(tradeFillCells(data[0] ?? '')).toEqual([
    'sell_filled',
    'Iron Ore (ore_iron)',
    (12).toLocaleString(),
    `${(1500).toLocaleString()}cr`,
    `${(999).toLocaleString()}cr`,
    '2026-11-17T00:00:00Z',
    'Station Market',
  ]);
  expect(tradeFillCells(data[1] ?? '')).toEqual([
    'buy_filled',
    'fuel_cell',
    (0).toLocaleString(),
    `${(0).toLocaleString()}cr`,
    `${(0).toLocaleString()}cr`,
    '2026-11-17T01:00:00Z',
    'NPC',
  ]);
  expect(data[1]).toContain(' 2026-11-17T01:00:00Z ');
  expect(tradeFillCells(data[2] ?? '')).toEqual([
    '',
    'ore',
    (1.5).toLocaleString(),
    `${(1.5).toLocaleString()}cr`,
    `${(-5).toLocaleString()}cr`,
    '',
    '',
  ]);
  expect(data[2]).toContain(' ore ');
  expect(stdout).not.toContain('fuel_cell (fuel_cell)');
  expect(stdout).not.toContain('Station Market  ');
  expect(stdout).toContain('NPC');
});

test('dock trade fills omit the table for an empty, omitted, or non-object array', () => {
  const empty = dockTradeFillStdout({ trade_fills_count: 2, trade_fills: [], trade_fills_truncated: true });
  expect(empty).toContain('Trade fills: 2 (showing recent, truncated)');
  expect(empty).not.toContain('=== Trade fills ===');

  const omitted = dockTradeFillStdout({ trade_fills_count: 5, trade_fills_truncated: true });
  expect(omitted).toContain('Trade fills: 5 (showing recent, truncated)');
  expect(omitted).not.toContain('=== Trade fills ===');

  const skipped = dockTradeFillStdout({
    trade_fills_count: 3,
    trade_fills: [null, 'nope', 1, ['buy_filled']],
  });
  expect(skipped).toContain('Trade fills: 3');
  expect(skipped).not.toContain('(showing recent, truncated)');
  expect(skipped).not.toContain('=== Trade fills ===');
  expect(skipped).not.toContain('buy_filled');
});

test('dock trade fills skip blank counterparties and non-finite amounts', () => {
  const noParty = dockTradeFillStdout({
    trade_fills: [
      {
        type: ' buy_filled ',
        item_name: 'Iron Ore',
        quantity: '12',
        price_each: { amount: 1 },
        total: Number.NaN,
        timestamp: '2026-11-17T00:00:00Z',
        counterparty: '   ',
      },
    ],
  });
  expect(noParty).toContain('Trade fills: 1');
  expect(noParty).not.toContain('Counterparty');
  expect(noParty).toContain(' buy_filled ');
  expect(noParty).toContain('Iron Ore');
  expect(noParty).not.toContain('Iron Ore (');
  expect(noParty).toContain('2026-11-17T00:00:00Z');
  expect(noParty).not.toContain('2026-11-17 00:00');
  const row = tradeFillTableLines(noParty).find((line) => line.includes('buy_filled'));
  expect(tradeFillCells(row ?? '')).toEqual(['buy_filled', 'Iron Ore', '', '', '', '2026-11-17T00:00:00Z']);

  const bigintOnly = dockTradeFillStdout({
    trade_fills: [{ quantity: 9007199254740993n, price_each: 9007199254740993n, total: 9007199254740993n }],
  });
  expect(bigintOnly).toContain('=== Trade fills ===');
  expect(bigintOnly).not.toContain('9,007,199,254,740,993');
  expect(bigintOnly).not.toContain('9007199254740993');

  const nameOnly = dockTradeFillStdout({
    trade_fills: [{ item_name: '  Iron Ore  ', counterparty: 1 }],
  });
  expect(nameOnly).toContain('  Iron Ore  ');
  expect(nameOnly).not.toContain('Counterparty');
});

test('dock still sums unread_chat and prints unread_chat_note as sent', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.unread_chat = { system: 200, local: 0, faction: 0, private: 1 };
  fixture.unread_chat_note = 'You have 201 unread chat message(s).';
  const stdout = renderStructuredResult(
    'dock',
    { details: fixture, location: earthStationLocation('earth_station') },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Unread chat: 201');
  expect(stdout).toContain('You have 201 unread chat message(s).');
  expect(stdout).not.toContain('200 or more');
  expect(stdout).not.toContain('system:');
  expect(stdout).not.toContain('local:');
});

test('dock unread_chat channels all 0 prints Unread chat: 0', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.unread_chat = { system: 0, local: 0, faction: 0, private: 0 };
  const stdout = renderStructuredResult(
    'dock',
    { details: fixture, location: earthStationLocation('earth_station') },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Unread chat: 0');
});

test('dock gifts omit the truncated suffix unless strictly true and skip a blank note', () => {
  const truncatedFalse = structuredClone(dockGiftsFixture) as Record<string, unknown>;
  truncatedFalse.gifts_truncated = false;
  truncatedFalse.gifts_note = ' \t ';
  const falseStdout = renderStructuredResult('dock', truncatedFalse, options, context).stdout.join('\n');
  expect(falseStdout).toContain('Gifts: 4');
  expect(falseStdout).not.toContain('(showing recent, truncated)');
  expect(falseStdout.split('\n')).not.toContain(' \t ');

  const omitted = structuredClone(dockGiftsFixture) as Record<string, unknown>;
  delete omitted.gifts_truncated;
  omitted.gifts_note = '   ';
  const omittedStdout = renderStructuredResult('dock', omitted, options, context).stdout.join('\n');
  expect(omittedStdout).toContain('Gifts: 4');
  expect(omittedStdout).not.toContain('(showing recent, truncated)');
  expect(omittedStdout.split('\n')).not.toContain('   ');
});

test('dock prints a gifts note when the count line is absent', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.gifts_note = 'A gift is waiting.';
  const stdout = renderStructuredResult('dock', fixture, options, context).stdout.join('\n');
  expect(stdout).not.toContain('Gifts:');
  expect(stdout).toContain('A gift is waiting.');
});

test('dock gift rows print ships and omit base_id', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.gifts = [
    {
      sender: 'Ada',
      sender_id: 'player-ada',
      timestamp: '2026-09-23T14:05:00Z',
      ships: [
        {
          ship_id: 'ship-9',
          class_id: 'prospector',
          class_name: 'Prospector',
          custom_name: 'Rock Skipper',
        },
      ],
      base_id: 'gift_base_should_hide',
    },
  ];
  const stdout = renderStructuredResult(
    'dock',
    { details: fixture, location: earthStationLocation('earth_station') },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('From: Ada (player-ada)');
  expect(stdout).toContain('When: 2026-09-23 14:05');
  expect(stdout).toContain('Ships:');
  expect(stdout).toContain('Rock Skipper — Prospector (prospector) ship-9');
  expect(stdout).not.toContain('Items:');
  expect(stdout).not.toContain('Credits:');
  expect(stdout).not.toContain('gift_base_should_hide');
  expect(stdout).toContain('Docked at: Earth Station (earth_station)');
});

test('dock gift rows with an empty ships array print no Ships heading', () => {
  const fixture = structuredClone(dockFixture) as Record<string, unknown>;
  fixture.gifts = [
    {
      sender: 'Ada',
      sender_id: 'player-ada',
      timestamp: '2026-09-23T14:05:00Z',
      ships: [],
    },
  ];
  const stdout = renderStructuredResult(
    'dock',
    { details: fixture, location: earthStationLocation('earth_station') },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('From: Ada (player-ada)');
  expect(stdout).toContain('When: 2026-09-23 14:05');
  expect(stdout).not.toContain('Ships:');
});

test('dock gifts json output keeps gifts and skips the human heading', () => {
  const envelope = {
    details: structuredClone(dockGiftsFixture),
    location: earthStationLocation('earth_station'),
  };
  const rendered = renderStructuredResult(
    'dock',
    envelope,
    { ...options, format: 'json' },
    { ...context, output: { ...context.output, format: 'json' } },
  );
  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const parsed = JSON.parse(stdout) as { details: { gifts?: unknown } };
  expect(parsed.details.gifts).toEqual(dockGiftsFixture.gifts);
  expect(stdout).not.toContain('Gifts:');
});

test('get_location with injected details still uses query dock copy', () => {
  const fixture = structuredClone(getLocationFixture) as Record<string, unknown>;
  fixture.details = {};
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Docked at: earth_station');
  expect(stdout).not.toContain('Docked at: Earth (earth_station)');
  expect(stdout).not.toContain('Undocked at:');
});

test('get_status with injected details still uses query dock copy', () => {
  const fixture = structuredClone(getStatusFixture) as Record<string, unknown>;
  fixture.details = {};
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Docked: Yes (earth_station)');
  expect(stdout).not.toContain('Docked at:');
  expect(stdout).not.toContain('Undocked at:');
});

test('unmatched auto-dock mutation prints compact dock state then JSON dump', () => {
  const stdout = renderStructuredResult(
    'mystery_mutation',
    {
      details: {
        action: 'mystery_op',
        auto_docked: true,
        extra: { nested: true },
      },
      location: {
        docked_at: 'earth_station',
        poi_name: 'Earth Station',
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Docked at: Earth Station (earth_station)');
  expect(stdout).toContain('=== Response ===');
  expect(stdout.indexOf('Docked at: Earth Station (earth_station)')).toBeLessThan(stdout.indexOf('=== Response ==='));
  expect(stdout).not.toContain('Arrived at');
});

test('scalar dump skips aliased location keys on tow_wreck', () => {
  const stdout = renderStructuredResult('wreck_tow', structuredClone(towWreckFixture), options, context).stdout.join(
    '\n',
  );
  expect(stdout).toContain('=== Tow Wreck ===');
  expect(stdout).toContain('Wreck Id: wreck-1');
  expect(stdout).toContain('Fuel Now: 92');
  expect(stdout).not.toContain('System Id:');
  expect(stdout).not.toContain('Poi:');
  expect(stdout).not.toContain('Poi Name:');
  expect(stdout).not.toContain('Docked at:');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders faction espionage narrative results', () => {
  const rendered = renderStructuredResult(
    'faction_espionage',
    {
      action: 'espionage',
      outcome: 'intel',
      intel_type: 'facility_build',
      story: 'Your spy slips through a service hatch and overhears plans for a new smelter.',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Espionage ===');
  expect(stdout).toContain('Outcome: intel');
  expect(stdout).toContain('Intel type: facility_build');
  expect(stdout).toContain('Your spy slips through a service hatch');
});

test('renders facility dismantle with materials table and cargo_container hint', () => {
  const rendered = renderStructuredResult(
    'facility_dismantle',
    {
      action: 'dismantle',
      facility_id: 'fac-1',
      facility_type: 'ore_refinery',
      facility_name: 'Frontier Smelter',
      base_id: 'earth_station',
      package_count: 2,
      materials_to_package: [
        { item_id: 'steel_plate', quantity: 40 },
        { item_id: 'circuit_board', quantity: 10 },
      ],
      ticks_to_complete: 12,
      complete_tick: 901200,
      hint: 'Need 2 cargo_container in storage before packaging finishes.',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Dismantle ===');
  expect(stdout).toContain('Facility: Frontier Smelter');
  expect(stdout).toContain('Packages to produce: 2');
  expect(stdout).toContain('Materials to package');
  expect(stdout).toContain('steel_plate');
  expect(stdout).toContain('circuit_board');
  expect(stdout).toContain('Need 2 cargo_container');
  expect(stdout).not.toContain('2 item(s)');
});

test('facility dismantle prints package_count 0', () => {
  const rendered = renderStructuredResult(
    'facility_dismantle',
    {
      action: 'dismantle',
      facility_id: 'fac-1',
      package_count: 0,
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Packages to produce: 0');
});

test('facility dismantle prints an empty facility_name', () => {
  const rendered = renderStructuredResult(
    'facility_dismantle',
    {
      action: 'dismantle',
      facility_id: 'fac-1',
      facility_name: '',
      package_count: 2,
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Facility: ');
});

test('facility dismantle omits a blank hint', () => {
  const rendered = renderStructuredResult(
    'facility_dismantle',
    {
      action: 'dismantle',
      facility_id: 'fac-1',
      package_count: 2,
      hint: '',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).not.toContain('\n\n');
});

test('facility dismantle declines an empty facility_id', () => {
  const rendered = renderStructuredResult(
    'facility_dismantle',
    {
      action: 'dismantle',
      facility_id: '',
      package_count: 2,
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(stdout).not.toContain('Facility ID:');
  expect(stdout).not.toContain('Packages to produce:');
});

test('facility dismantle prints a message', () => {
  const rendered = renderStructuredResult(
    'facility_dismantle',
    {
      action: 'dismantle',
      facility_id: 'fac-1',
      package_count: 2,
      message: 'Dismantle queued.',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Dismantle queued.');
});

test('renders dismantle_outpost kit refund and details-only auto-undocked field line', () => {
  // Nest under details so envelope-level auto_undocked banner is not emitted;
  // the formatter still surfaces details.auto_undocked as a field line.
  const rendered = renderStructuredResult(
    'dismantle_outpost',
    {
      details: {
        base_id: 'outpost_forward_cache',
        name: 'Forward Cache',
        kit_item: 'outpost_kit',
        kit_refunded: true,
        fee_refunded: 0,
        hint: 'You are adrift at the former outpost point of interest.',
        auto_undocked: true,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Outpost Dismantled ===');
  expect(stdout).toContain('Outpost: Forward Cache');
  expect(stdout).toContain('Base ID: outpost_forward_cache');
  expect(stdout).toContain('Kit returned: outpost_kit');
  expect(stdout).toContain('Kit refunded: yes');
  expect(stdout).toContain('Fee refunded: 0cr');
  expect(stdout).toContain('Auto-undocked: yes');
  expect(stdout).toContain('You are adrift at the former outpost point of interest.');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Items returned');
  // Formatter must not re-emit the cyan envelope banner from details-only flag
  expect(stdout).not.toContain('[AUTO-UNDOCKED]');
});

test('renders dismantle_outpost kit_refunded false as no', () => {
  const rendered = renderStructuredResult(
    'dismantle_outpost',
    {
      details: {
        base_id: 'outpost_forward_cache',
        name: 'Forward Cache',
        kit_item: 'outpost_kit',
        kit_refunded: false,
        fee_refunded: 0,
        hint: 'You are adrift at the former outpost point of interest.',
        auto_undocked: true,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Kit refunded: no');
});

test('renders dismantle_outpost kit refund without kit returned when kit_item is absent', () => {
  const rendered = renderStructuredResult(
    'dismantle_outpost',
    {
      details: {
        base_id: 'outpost_forward_cache',
        name: 'Forward Cache',
        kit_refunded: true,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Kit refunded: yes');
  expect(stdout).not.toContain('Kit returned');
});

test('dismantle_outpost prints items_returned in key order, including 0, and keeps the outpost header', () => {
  const stdout = renderStructuredResult(
    'dismantle_outpost',
    {
      details: {
        base_id: 'gate_north',
        name: 'North End',
        kit_item: 'outpost_kit',
        kit_refunded: true,
        fee_refunded: 0,
        items_returned: { lane_anchor: 0, outpost_kit: 1 },
        hint: 'You are adrift at the former outpost point of interest.',
        auto_undocked: true,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Outpost Dismantled ===');
  expect(stdout).toContain('Items returned: lane_anchor x0, outpost_kit x1');
  expect(stdout).toContain('Kit returned: outpost_kit');
  expect(stdout).toContain('Kit refunded: yes');
  expect(stdout).toContain('Fee refunded: 0cr');
  expect(stdout).toContain('Auto-undocked: yes');
  expect(stdout).toContain('You are adrift at the former outpost point of interest.');
  expect(stdout.indexOf('Kit refunded: yes')).toBeLessThan(stdout.indexOf('Items returned:'));
  expect(stdout.indexOf('Items returned:')).toBeLessThan(stdout.indexOf('Fee refunded:'));
  expect(stdout).not.toContain('Lane Anchor');
  expect(stdout).not.toContain('Jump Gate');
  expect(stdout).not.toContain('=== Response ===');
});

test('dismantle_outpost prints a receipt from items_returned when both kit fields are absent', () => {
  const stdout = renderStructuredResult(
    'dismantle_outpost',
    {
      details: {
        base_id: 'gate_north',
        name: 'North End',
        fee_refunded: 0,
        items_returned: { lane_anchor: 2n },
        hint: 'Lane closed.',
        auto_undocked: false,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Outpost Dismantled ===');
  expect(stdout).toContain('Outpost: North End');
  expect(stdout).toContain('Base ID: gate_north');
  expect(stdout).toContain('Items returned: lane_anchor x2');
  expect(stdout).toContain('Fee refunded: 0cr');
  expect(stdout).toContain('Auto-undocked: no');
  expect(stdout).toContain('Lane closed.');
  expect(stdout).not.toContain('Kit returned');
  expect(stdout).not.toContain('Kit refunded');
  expect(stdout).not.toContain('outpost_kit');
  expect(stdout).not.toContain('=== Response ===');
});

test('dismantle_outpost still prints the receipt for an empty items_returned without kit fields', () => {
  const stdout = renderStructuredResult(
    'dismantle_outpost',
    {
      details: {
        base_id: 'gate_north',
        name: 'North End',
        items_returned: {},
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Outpost Dismantled ===');
  expect(stdout).toContain('Outpost: North End');
  expect(stdout).toContain('Base ID: gate_north');
  expect(stdout).not.toContain('Items returned');
  expect(stdout).not.toContain('Kit returned');
  expect(stdout).not.toContain('outpost_kit');
});

test('dismantle_outpost omits a blank kit_item and does not rewrite it as outpost_kit', () => {
  for (const kitItem of ['', '   ']) {
    const stdout = renderStructuredResult(
      'dismantle_outpost',
      {
        details: {
          base_id: 'gate_north',
          name: 'North End',
          kit_item: kitItem,
          kit_refunded: false,
          items_returned: { lane_anchor: 1 },
        },
      },
      options,
      context,
    ).stdout.join('\n');

    expect(stdout).toContain('=== Outpost Dismantled ===');
    expect(stdout).toContain('Kit refunded: no');
    expect(stdout).toContain('Items returned: lane_anchor x1');
    expect(stdout).not.toContain('Kit returned');
    expect(stdout).not.toContain('outpost_kit');
  }
});

test('dismantle_outpost omits items returned for a non-object, an empty object, or a non-finite quantity', () => {
  const base = {
    base_id: 'gate_north',
    name: 'North End',
    kit_item: 'outpost_kit',
    kit_refunded: true,
  };
  const cases = [
    {},
    [],
    'lane_anchor',
    0,
    null,
    { lane_anchor: Number.NaN },
    { lane_anchor: Number.POSITIVE_INFINITY },
    { lane_anchor: '1' },
  ];
  for (const itemsReturned of cases) {
    const stdout = renderStructuredResult(
      'dismantle_outpost',
      { details: { ...base, items_returned: itemsReturned } },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).toContain('=== Outpost Dismantled ===');
    expect(stdout).toContain('Kit returned: outpost_kit');
    expect(stdout).not.toContain('Items returned');
    expect(stdout).not.toContain('x0');
    expect(stdout).not.toContain('lane_anchor');
  }
});

test('dismantle_outpost keeps a finite zero and skips a non-finite items_returned quantity', () => {
  const stdout = renderStructuredResult(
    'dismantle_outpost',
    {
      details: {
        base_id: 'gate_north',
        name: 'North End',
        items_returned: { lane_anchor: 0, outpost_kit: Number.NaN, spare: Number.POSITIVE_INFINITY },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Outpost Dismantled ===');
  expect(stdout).toContain('Items returned: lane_anchor x0');
  expect(stdout).not.toContain('outpost_kit');
  expect(stdout).not.toContain('spare');
  expect(stdout).not.toContain('NaN');
  expect(stdout).not.toContain('Infinity');
});

test('dismantle_outpost does not print a receipt when kit fields and items_returned are absent', () => {
  const stdout = renderStructuredResult(
    'dismantle_outpost',
    {
      details: {
        base_id: 'gate_north',
        name: 'North End',
        fee_refunded: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('=== Outpost Dismantled ===');
  expect(stdout).not.toContain('Items returned');
  expect(stdout).not.toContain('outpost_kit');
});

test('prints compact undock state after a details auto-undock receipt', () => {
  const stdout = renderStructuredResult(
    'dismantle_outpost',
    {
      details: {
        base_id: 'outpost_forward_cache',
        name: 'Forward Cache',
        kit_item: 'outpost_kit',
        kit_refunded: true,
        fee_refunded: 0,
        hint: 'You are adrift at the former outpost point of interest.',
        auto_undocked: true,
      },
      location: earthStationLocation(null),
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Outpost Dismantled ===');
  expect(stdout).toContain('Undocked at: Earth Station (earth_station), Sol (sol)');
  expect(stdout.indexOf('=== Outpost Dismantled ===')).toBeLessThan(
    stdout.indexOf('Undocked at: Earth Station (earth_station), Sol (sol)'),
  );
  expect(stdout).not.toContain('[AUTO-UNDOCKED]');
  expect(stdout).not.toContain('null');
  expect(stdout).not.toContain('=== Response ===');
});

test('distress_signal prints location without a parenthetical when poi_name equals poi', () => {
  const rendered = renderStructuredResult(
    'distress_signal',
    {
      details: {
        action: 'distress_signal',
        distress_type: 'fuel',
        system: 'sol',
        system_name: 'Sol',
        poi: 'earth_station',
        poi_name: 'earth_station',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Location: earth_station @ Sol (sol)');
  expect(stdout).not.toContain('earth_station (earth_station)');
});

test('distress_signal prints a system-only location', () => {
  const rendered = renderStructuredResult(
    'distress_signal',
    {
      details: {
        action: 'distress_signal',
        distress_type: 'fuel',
        system: 'sol',
        system_name: 'Sol',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout.find((line) => line.startsWith('Location:'))).toBe('Location: Sol (sol)');
});

test.each([
  ['storage_deposit', storageDepositAutoDockedFixture, 'Deposit Items', 'Storage Total: 42'],
  ['storage_withdraw', storageWithdrawAutoDockedFixture, 'Withdraw Items', 'Storage Remaining: 35'],
] as const)('renders nested %s auto-dock receipts with the resulting station', (command, fixture, title, totalLine) => {
  const rendered = renderStructuredResult(command, structuredClone(fixture), options, context);

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain(`=== ${title} ===`);
  expect(stdout).toContain(totalLine);
  expect(stdout).toContain('Auto Docked: true');
  expect(stdout).toContain('Docked at: Earth Station (earth_station)');
  expect(stdout).not.toContain('Station Name:');
  expect(stdout).not.toContain('Station Id:');
  expect(stdout).not.toContain('Poi:');
  expect(stdout).not.toContain('Docked At:');
  expect(stdout).not.toContain('Online Players:');
  expect(stdout).not.toContain('[AUTO-DOCKED]');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders a station material gift receipt instead of the scalar send-gift dump', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    structuredClone(storageDepositStationGiftFixture),
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('Station: station:grand_exchange_station');
  expect(stdout).toContain('Item: steel_plate');
  expect(stdout).toContain('Quantity: 20');
  expect(stdout).toContain('Source: cargo');
  expect(stdout).toContain('Cargo remaining: 80');
  expect(stdout).not.toContain('Storage remaining');
  expect(stdout).not.toContain('=== Send Gift ===');
  expect(stdout).not.toContain('Auto Docked');
  expect(stdout).not.toContain('[AUTO-DOCKED]');
  expect(stdout).not.toContain('Goodwill:');
  expect(stdout).not.toContain('Credits Sent');
  expect(stdout).not.toContain('Wallet Remaining');
  expect(stdout).not.toContain('Disposition');
  expect(stdout).not.toContain('Base Id');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Donated 20 steel plates without payment.');
});

test('prints a single-item station gift note when message is present', () => {
  const withMessage = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'send_gift',
        recipient: 'station:grand_exchange_station',
        base_id: 'grand_exchange_station',
        source: 'cargo',
        item_id: 'steel_plate',
        quantity: 20,
        cargo_remaining: 80,
        message: 'Donated 20 steel plates without payment.',
      },
    },
    options,
    context,
  );
  const withMessageOut = withMessage.stdout.join('\n');
  expect(withMessage.success).toBe(true);
  expect(withMessageOut).toContain('=== Station Gift ===');
  expect(withMessageOut).toContain('\nDonated 20 steel plates without payment.');
  expect(withMessageOut).not.toContain('Message:');
  expect(withMessageOut).not.toContain('=== Response ===');
});

test('renders a storage-source station gift remaining count and omits cargo remaining', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'send_gift',
        recipient: 'station:grand_exchange_station',
        base_id: 'grand_exchange_station',
        source: 'storage',
        item_id: 'steel_plate',
        quantity: 20,
        storage_remaining: 5,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('Source: storage');
  expect(stdout).toContain('Storage remaining: 5');
  expect(stdout).not.toContain('Cargo remaining');
  expect(stdout).not.toContain('Storage remaining: 0');
  expect(stdout).not.toContain('=== Response ===');
});

test('does not invent zero remaining counts when the server omitted them', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'send_gift',
        recipient: 'station:grand_exchange_station',
        base_id: 'grand_exchange_station',
        item_id: 'steel_plate',
        quantity: 20,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('Item: steel_plate');
  expect(stdout).not.toContain('Cargo remaining');
  expect(stdout).not.toContain('Storage remaining');
  expect(stdout).not.toContain(': 0');
  expect(stdout).not.toContain('=== Response ===');
});

test('matches mixed-case station: recipients', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'send_gift',
        recipient: 'Station:Grand_Exchange_Station',
        base_id: 'grand_exchange_station',
        item_id: 'steel_plate',
        quantity: 20,
        cargo_remaining: 80,
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('Station: Station:Grand_Exchange_Station');
  expect(stdout).not.toContain('=== Send Gift ===');
});

test('formats bulk station gifts when only nested results carry station: recipients', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'bulk_deposit',
        requested: 1,
        succeeded: 1,
        failed: 0,
        results: [
          {
            item_id: 'steel_plate',
            quantity: 20,
            success: true,
            result: {
              action: 'send_gift',
              recipient: 'station:grand_exchange_station',
              base_id: 'grand_exchange_station',
              item_id: 'steel_plate',
              quantity: 20,
              cargo_remaining: 80,
            },
          },
        ],
      },
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        poi_id: 'earth_station',
        poi_name: 'Earth Station',
        docked_at: 'earth_station',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('Station: station:grand_exchange_station');
  expect(stdout).not.toContain('station:earth_station');
  expect(stdout).toContain('steel_plate');
  expect(stdout).not.toContain('Station Name:');
  expect(stdout).not.toContain('Poi:');
  expect(stdout).not.toContain('Poi Name:');
  expect(stdout).not.toContain('Docked At:');
  expect(stdout).not.toContain('Docked at:');
  expect(stdout).not.toContain('Results: 1 item(s)');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints compact dock state on a station gift that auto-docked, without alias dumps', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'send_gift',
        recipient: 'station:grand_exchange_station',
        base_id: 'grand_exchange_station',
        item_id: 'steel_plate',
        quantity: 20,
        cargo_remaining: 80,
        auto_docked: true,
      },
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        poi_id: 'grand_exchange_station',
        poi_name: 'Grand Exchange',
        docked_at: 'grand_exchange_station',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('Station: station:grand_exchange_station');
  expect(stdout).toContain('Docked at: Grand Exchange (grand_exchange_station)');
  expect(stdout).not.toContain('Auto Docked');
  expect(stdout).not.toContain('Auto-docked');
  expect(stdout).not.toContain('[AUTO-DOCKED]');
  expect(stdout).not.toContain('Station Name: Grand Exchange');
  expect(stdout).not.toContain('Poi:');
  expect(stdout).not.toContain('Docked At:');
  expect(stdout).not.toContain('=== Response ===');
});

test('keeps player send_gift on the scalar dump', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'send_gift',
        recipient: 'PlayerName',
        base_id: 'earth_station',
        source: 'cargo',
        item_id: 'steel_plate',
        quantity: 5,
        cargo_remaining: 10,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Send Gift ===');
  expect(stdout).toContain('Recipient: PlayerName');
  expect(stdout).toContain('Base Id: earth_station');
  expect(stdout).not.toContain('Fixer:');
  expect(stdout).not.toContain('Goodwill:');
  expect(stdout).not.toContain('=== Station Gift ===');
  expect(stdout).not.toContain('=== Response ===');
});

test.each(['storage_deposit', 'storage deposit'])('prints the fixer snapshot under a %s gift receipt', (command) => {
  const stdout = renderStructuredResult(command, storageDepositFixerTabFixture, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Send Gift ===');
  expect(stdout).toContain('Action: send_gift');
  expect(stdout).toContain('Recipient: fixer:tab');
  expect(stdout).toContain('Base Id: earth_station');
  expect(stdout).toContain('Credits Sent: 500');
  expect(stdout).toContain('Wallet Remaining: 1500');
  expect(stdout).not.toContain('Wallet Remaining: 1,500');
  expect(stdout).not.toContain('Goodwill:');
  expect(stdout.split('Fixer:').length - 1).toBe(1);
  expect(stdout).toContain('Debt: 1,500');
  expect(stdout).toContain('Allowance: 5,000');
  expect(stdout).toContain('Exposure: 1,500');
  expect(stdout).toContain('Available: 3,500');
  expect(stdout.indexOf('Wallet Remaining: 1500')).toBeLessThan(stdout.indexOf('Fixer:'));
  expect(stdout).not.toContain('Paid at');
  expect(stdout).not.toContain('Station:');
  expect(stdout).not.toContain('=== Response ===');
});

test('storage deposit fixer tab json stays the raw object', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    storageDepositFixerTabFixture,
    { ...options, json: true },
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(JSON.parse(stdout)).toEqual(storageDepositFixerTabFixture);
  expect(stdout).not.toContain('=== Send Gift ===');
  expect(stdout).not.toContain('Fixer:');
});

test('prints the deposit fixer once when the envelope also has missions', () => {
  const stdout = renderStructuredResult(
    'storage_deposit',
    {
      details: { ...storageDepositFixerTabFixture },
      missions: {
        active: [{ mission_id: 'mission-rest', title: 'Settle Tab', type: 'courier' }],
        max_missions: 5,
        fixer: { debt: 9, allowance: 2500, exposure: 9, available: 2491 },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Send Gift ===');
  expect(stdout).toContain('Wallet Remaining: 1500');
  expect(stdout.split('Fixer:').length - 1).toBe(1);
  expect(stdout).toContain('Debt: 1,500');
  expect(stdout).not.toContain('Debt: 9');
  expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
  expect(stdout).toContain('Settle Tab');
  expect(stdout.indexOf('Fixer:')).toBeLessThan(stdout.indexOf('=== Active Missions ==='));
  expect(stdout).not.toContain('Paid at');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints an explicit zero wallet ungrouped and a zero debt in the account', () => {
  const stdout = renderStructuredResult(
    'storage_deposit',
    {
      action: 'send_gift',
      recipient: 'fixer:tab',
      base_id: 'earth_station',
      credits_sent: 0,
      wallet_remaining: 0,
      fixer: { debt: 0, allowance: 5000, exposure: 0, available: 5000 },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Credits Sent: 0');
  expect(stdout).toContain('Wallet Remaining: 0');
  expect(stdout).toContain('Debt: 0');
  expect(stdout).not.toContain('=== Response ===');
});

test('omits wallet remaining when a fixer tab payment does not send it', () => {
  const withoutWallet: Record<string, unknown> = { ...storageDepositFixerTabFixture };
  delete withoutWallet.wallet_remaining;
  const stdout = renderStructuredResult('storage_deposit', withoutWallet, options, context).stdout.join('\n');

  expect(stdout).toContain('Credits Sent: 500');
  expect(stdout).not.toContain('Wallet Remaining');
  expect(stdout).toContain('Fixer:');
  expect(stdout).not.toContain('=== Response ===');
});

test('omits the fixer block when the deposit account is not integers', () => {
  const stdout = renderStructuredResult(
    'storage_deposit',
    {
      action: 'send_gift',
      recipient: 'fixer:tab',
      base_id: 'earth_station',
      wallet_remaining: 1500,
      fixer: { debt: '1500', allowance: '5000', exposure: '1500', available: '3500' },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Send Gift ===');
  expect(stdout).toContain('Wallet Remaining: 1500');
  expect(stdout).not.toContain('Wallet Remaining: 1,500');
  expect(stdout).not.toContain('Fixer:');
  expect(stdout).not.toContain('=== Response ===');
});

test('keeps a scalar fixer on the storage deposit dump', () => {
  const stdout = renderStructuredResult(
    'storage_deposit',
    {
      action: 'send_gift',
      recipient: 'PlayerName',
      base_id: 'earth_station',
      fixer: 'note',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Send Gift ===');
  expect(stdout).toContain('Fixer: note');
  expect(stdout).not.toContain('Debt:');
  expect(stdout).not.toContain('=== Response ===');
});

test('keeps an array fixer on the storage deposit item count', () => {
  const stdout = renderStructuredResult(
    'storage_deposit',
    {
      action: 'send_gift',
      recipient: 'PlayerName',
      base_id: 'earth_station',
      fixer: ['a', 'b'],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Fixer: 2 item(s)');
  expect(stdout).not.toContain('Debt:');
  expect(stdout).not.toContain('=== Response ===');
});

test('still dumps raw JSON when a storage deposit has another nested object', () => {
  const stdout = renderStructuredResult(
    'storage_deposit',
    {
      action: 'send_gift',
      recipient: 'fixer:tab',
      base_id: 'earth_station',
      credits_sent: 500,
      fixer: storageDepositFixerTabFixture.fixer,
      goodwill: giftGoodwillExample,
      audit: { reason: 'extra' },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Send Gift ===');
  expect(stdout).not.toContain('Fixer:');
});

test('does not peel a record fixer on storage_withdraw', () => {
  const stdout = renderStructuredResult(
    'storage_withdraw',
    {
      action: 'withdraw_items',
      item_id: 'ore_iron',
      quantity: 7,
      storage_remaining: 35,
      fixer: storageDepositFixerTabFixture.fixer,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('Fixer:');
  expect(stdout).not.toContain('=== Withdraw Items ===');
});

test('scalar action dump prints OK when action is the only entry', () => {
  const stdout = renderStructuredResult('storage_withdraw', { action: 'withdraw' }, options, context).stdout.join('\n');
  const lines = stdout.split('\n');
  const actionAt = lines.indexOf('Action: withdraw');
  expect(lines[actionAt + 1]).toBe('OK');
});

test('set_status scalar dump prints username and next_rename_at as sent', () => {
  const renamed = renderStructuredResult(
    'set_status',
    {
      action: 'set_status',
      username: 'Nova',
      next_rename_at: '2026-12-11T17:52:00+00:00',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(renamed).toContain('Username: Nova');
  expect(renamed).toContain('Next Rename At: 2026-12-11T17:52:00+00:00');

  const statusOnly = renderStructuredResult('set_status', { action: 'set_status' }, options, context).stdout.join('\n');
  expect(statusOnly).not.toContain('Username:');
  expect(statusOnly).not.toContain('Next Rename At:');

  const nameOnly = renderStructuredResult(
    'set_status',
    { action: 'set_status', username: 'Nova' },
    options,
    context,
  ).stdout.join('\n');
  expect(nameOnly).toContain('Username: Nova');
  expect(nameOnly).not.toContain('Next Rename At:');

  const towsOn = renderStructuredResult(
    'set_status',
    { action: 'set_status', idle_tow_off: false, message: 'Tows are on.' },
    options,
    context,
  ).stdout.join('\n');
  expect(towsOn).toContain('Idle Tow Off: false');
  expect(towsOn).toContain('Message: Tows are on.');
  expect(towsOn).not.toContain('Idle Tow Off: no');
  expect(towsOn).not.toContain('Idle Tow Off: yes');

  const towsOff = renderStructuredResult(
    'set_status',
    { action: 'set_status', idle_tow_off: true, message: 'Tows are off.' },
    options,
    context,
  ).stdout.join('\n');
  expect(towsOff).toContain('Idle Tow Off: true');
  expect(towsOff).toContain('Message: Tows are off.');
  expect(towsOff).not.toContain('Idle Tow Off: yes');
  expect(towsOff).not.toContain('Idle Tow Off: no');
});

test('use_item mine_place scalar dump prints sent quantities including 0', () => {
  const stdout = renderStructuredResult(
    'use_item',
    {
      details: {
        action: 'use_item',
        effect_type: 'mine_place',
        item_id: 'scrap_mines',
        item_name: 'Scrap Mines',
        quantity_used: 0,
        quantity_remaining: 0,
        mine_type: 'scrap_mines',
        mines_placed: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Use Item ===');
  expect(stdout).toContain('Effect Type: mine_place');
  expect(stdout).toContain('Item Id: scrap_mines');
  expect(stdout).toContain('Quantity Used: 0');
  expect(stdout).toContain('Quantity Remaining: 0');
  expect(stdout).toContain('Mine Type: scrap_mines');
  expect(stdout).toContain('Mines Placed: 0');
  expect(stdout).not.toContain('Clear Outcome');
  expect(stdout).not.toContain('Placer');
  expect(stdout).not.toContain('Damage Taken');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toMatch(/puts the mine|leaves it|no blast|sets it off/);
});

test('use_item mine_clear prints quantity_used 0 and placer only when sent', () => {
  function clearStdout(details: Record<string, unknown>): string {
    return renderStructuredResult('use_item', { details }, options, context).stdout.join('\n');
  }

  const recovered = clearStdout({
    action: 'use_item',
    effect_type: 'mine_clear',
    item_id: 'scrap_mines',
    item_name: 'Scrap Mines',
    quantity_used: 0,
    quantity_remaining: 1,
    clear_outcome: 'recovered',
    mine_type: 'scrap_mines',
    placer: 'ada',
  });
  expect(recovered).toContain('Effect Type: mine_clear');
  expect(recovered).toContain('Quantity Used: 0');
  expect(recovered).toContain('Quantity Remaining: 1');
  expect(recovered).toContain('Clear Outcome: recovered');
  expect(recovered).toContain('Placer: ada');
  expect(recovered).not.toMatch(/puts the mine|leaves it|no blast|sets it off/);

  const failed = clearStdout({
    action: 'use_item',
    effect_type: 'mine_clear',
    item_id: 'scrap_mines',
    item_name: 'Scrap Mines',
    quantity_used: 0,
    quantity_remaining: 0,
    clear_outcome: 'failed',
    mine_type: 'scrap_mines',
  });
  expect(failed).toContain('Quantity Used: 0');
  expect(failed).toContain('Quantity Remaining: 0');
  expect(failed).toContain('Clear Outcome: failed');
  expect(failed).not.toContain('Placer');

  const detonated = clearStdout({
    action: 'use_item',
    effect_type: 'mine_clear',
    item_id: 'scrap_mines',
    item_name: 'Scrap Mines',
    quantity_used: 0,
    quantity_remaining: 0,
    clear_outcome: 'detonated',
    damage_taken: 0,
  });
  expect(detonated).toContain('Clear Outcome: detonated');
  expect(detonated).toContain('Damage Taken: 0');
  expect(detonated).toContain('Quantity Used: 0');
  expect(detonated).toContain('Quantity Remaining: 0');
  expect(detonated).not.toContain('Placer');
  expect(detonated).not.toContain('Mines Visible');

  const omitted = clearStdout({
    action: 'use_item',
    effect_type: 'mine_clear',
    item_id: 'scrap_mines',
    item_name: 'Scrap Mines',
    quantity_remaining: 0,
  });
  expect(omitted).not.toContain('Clear Outcome');
  expect(omitted).not.toContain('Placer');
  expect(omitted).not.toContain('Quantity Used');
  expect(omitted).toContain('Quantity Remaining: 0');
  expect(omitted).not.toContain('Damage Taken');
});

test.each(['mission_accept', 'mission_abandon'])('does not peel a record fixer on a flat %s body', (command) => {
  const stdout = renderStructuredResult(
    command,
    {
      mission_id: 'mission-haul',
      title: 'Haul Samples',
      message: 'Mission accepted.',
      expires_at: '2026-10-18T18:00:00Z',
      fixer: storageDepositFixerTabFixture.fixer,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('Fixer:');
  expect(stdout).not.toContain('Message:');
  expect(stdout).not.toContain('=== Accept Mission ===');
  expect(stdout).not.toContain('=== Abandon Mission ===');
});

test('prints a record fixer at the end of a station gift', () => {
  const stdout = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'send_gift',
        recipient: 'station:grand_exchange_station',
        base_id: 'grand_exchange_station',
        item_id: 'steel_plate',
        quantity: 20,
        cargo_remaining: 80,
        fixer: storageDepositFixerTabFixture.fixer,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('Item: steel_plate');
  expect(stdout).not.toContain('=== Send Gift ===');
  expect(stdout.split('Fixer:').length - 1).toBe(1);
  expect(stdout).toContain('Debt: 1,500');
  expect(stdout).not.toContain('Paid at');
  expect(stdout.indexOf('Cargo remaining: 80')).toBeLessThan(stdout.indexOf('Fixer:'));
  expect(stdout).not.toContain('=== Response ===');
});

test('prints one fixer after a bulk station gift without changing the result columns', () => {
  const fixture = {
    details: {
      ...structuredClone(storageDepositBulkStationGiftFixture.details),
      fixer: storageDepositFixerTabFixture.fixer,
    },
  };
  const stdout = renderStructuredResult('storage_deposit', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('=== Results ===');
  expect(stdout).toContain('steel_plate');
  expect(stdout.split('Fixer:').length - 1).toBe(1);
  expect(stdout.indexOf('=== Results ===')).toBeLessThan(stdout.indexOf('Fixer:'));
  expect(stdout).not.toContain('=== Response ===');
});

test('expands bulk station-gift success and failure instead of a results count', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    structuredClone(storageDepositBulkStationGiftFixture),
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('Station: station:grand_exchange_station');
  expect(stdout).toContain('2 requested | 1 succeeded | 1 failed');
  expect(stdout).toContain('=== Results ===');
  expect(resultsHeaderLabels(stdout)).toEqual(['Item', 'Qty', 'OK', 'Remaining', 'Detail']);
  expect(stdout).toContain('steel_plate');
  expect(stdout).toContain('quest_token');
  expect(stdout).toContain('yes');
  expect(stdout).toContain('no');
  expect(stdout).toContain('cargo 80');
  expect(stdout).toContain('Donated 20 steel plates without payment.');
  expect(stdout).toContain('Quest items cannot be donated to a station.');
  expect(stdout).not.toContain('Results: 2 item(s)');
  expect(stdout).not.toContain('=== Bulk Deposit ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders bulk station-gift remaining zero when the server includes it', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'bulk_deposit',
        requested: 1,
        succeeded: 1,
        failed: 0,
        target: 'station:grand_exchange_station',
        results: [
          {
            item_id: 'steel_plate',
            quantity: 20,
            success: true,
            result: {
              action: 'send_gift',
              recipient: 'station:grand_exchange_station',
              base_id: 'grand_exchange_station',
              item_id: 'steel_plate',
              quantity: 20,
              cargo_remaining: 0,
            },
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('cargo 0');
  expect(stdout).not.toContain('Results: 1 item(s)');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders bulk station-gift all-failure without remaining counts', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'bulk_deposit',
        requested: 1,
        succeeded: 0,
        failed: 1,
        target: 'station:grand_exchange_station',
        results: [
          {
            item_id: 'credits',
            quantity: 100,
            success: false,
            error: 'Quest items cannot be donated to a station.',
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('1 requested | 0 succeeded | 1 failed');
  expect(stdout).toContain('credits');
  expect(stdout).toContain('Quest items cannot be donated to a station.');
  expect(stdout).not.toContain('Credits cannot be donated to a station.');
  expect(stdout).not.toContain('Remaining');
  expect(stdout).not.toContain('cargo ');
  expect(stdout).not.toContain('=== Response ===');
});

test('does not treat personal bulk deposits as station gifts', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    {
      details: {
        action: 'bulk_deposit',
        requested: 1,
        succeeded: 1,
        failed: 0,
        target: 'self',
        results: [
          {
            item_id: 'ore_iron',
            quantity: 12,
            success: true,
            result: {
              action: 'deposit_items',
              item_id: 'ore_iron',
              quantity: 12,
              storage_total: 42,
              cargo_remaining: 8,
            },
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Bulk Deposit ===');
  expect(stdout).toContain('Results: 1 item(s)');
  expect(stdout).not.toContain('=== Station Gift ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('station gift JSON keeps SendGiftResponse field names', () => {
  const rendered = renderStructuredResult(
    'storage_deposit',
    structuredClone(storageDepositStationGiftFixture),
    { ...options, format: 'json' },
    { ...context, output: { ...context.output, format: 'json' } },
  );

  expect(rendered.success).toBe(true);
  const parsed = JSON.parse(rendered.stdout.join('\n')) as {
    details: Record<string, unknown>;
  };
  expect(parsed.details).toEqual(storageDepositStationGiftFixture.details);
  expect(parsed.details).toHaveProperty('cargo_remaining', 80);
  expect(parsed.details).toHaveProperty('recipient', 'station:grand_exchange_station');
});

test('prints the OpenAPI goodwill example on a station item gift', () => {
  const stdout = depositStdout(storageDepositStationGiftGoodwillFixture);

  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('Item: steel_plate');
  expect(stdout).toContain('Quantity: 20');
  expect(stdout).toContain('Cargo remaining: 80\n\nGoodwill:');
  expect(stdout).toContain('Counterparty: nebula');
  expect(stdout).toContain('Need value: 360');
  expect(stdout).toContain('Reputation before: 10');
  expect(stdout).toContain('Reputation after: 10');
  expect(stdout).toContain('Reputation change: 0');
  expect(stdout).toContain('Situation: token_items');
  expect(stdout).toContain(
    '  Reply: Booked into inventory: 20 x Steel Plate. Useful goods, small lot. Noted. When you want to move markets, darling, bring a bigger hold.',
  );
  expect(stdout).toContain('  Reply from: Nebula Trade Federation');
  expect(stdout.indexOf('Need value:')).toBeLessThan(stdout.indexOf('Reputation before:'));
  expect(stdout.indexOf('Reputation before:')).toBeLessThan(stdout.indexOf('Reputation after:'));
  expect(stdout.indexOf('Reputation after:')).toBeLessThan(stdout.indexOf('Reputation change:'));
  expect(stdout.indexOf('Reputation change:')).toBeLessThan(stdout.indexOf('Situation:'));
  expect(stdout.indexOf('Situation:')).toBeLessThan(stdout.indexOf('Reply:'));
  expect(stdout.indexOf('Reply:')).toBeLessThan(stdout.indexOf('Reply from:'));
  expect(stdout).not.toContain('Bounty');
  expect(stdout).not.toContain('Message:');
  expect(stdout).not.toContain('Credits Sent');
  expect(stdout).not.toContain('Base Id');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints ungrouped station credit totals and bounty lines', () => {
  const stdout = depositStdout(storageDepositStationCreditGoodwillFixture);

  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('Station: station:stronghold_base');
  expect(stdout).toContain('Credits Sent: 5000');
  expect(stdout).toContain('Wallet Remaining: 12000');
  expect(stdout).toContain('Wallet Remaining: 12000\n\nGoodwill:');
  expect(stdout).toContain('Counterparty: pirate_voss');
  expect(stdout).toContain('Need value: 5000');
  expect(stdout).toContain('Bounty paid: 100');
  expect(stdout).toContain('Bounty remaining: 0');
  expect(stdout).toContain('Reputation change: 0');
  expect(stdout).toContain('Situation: stranger');
  expect(stdout).toContain('Reply: Received.');
  expect(stdout).toContain('Reply from: Voss');
  expect(stdout.indexOf('Credits Sent:')).toBeLessThan(stdout.indexOf('Wallet Remaining:'));
  expect(stdout.indexOf('Wallet Remaining:')).toBeLessThan(stdout.indexOf('Goodwill:'));
  expect(stdout.indexOf('Need value:')).toBeLessThan(stdout.indexOf('Bounty paid:'));
  expect(stdout.indexOf('Bounty paid:')).toBeLessThan(stdout.indexOf('Bounty remaining:'));
  expect(stdout.indexOf('Bounty remaining:')).toBeLessThan(stdout.indexOf('Reputation before:'));
  expect(stdout).not.toContain('5,000');
  expect(stdout).not.toContain('12,000');
  expect(stdout).not.toContain('pirate:');
  expect(stdout).not.toContain('Item:');
  expect(stdout).not.toContain('Message:');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints goodwill situation as sent without mapping an enum', () => {
  const stdout = depositStdout(
    stationGiftBody({
      goodwill: { ...giftGoodwillExample, situation: 'not_an_enum_value' },
    }),
  );
  expect(stdout).toContain('Situation: not_an_enum_value');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints an explicit zero credit total and omits a missing wallet', () => {
  const zero = depositStdout(
    stationGiftBody({
      item_id: undefined,
      quantity: undefined,
      cargo_remaining: undefined,
      credits_sent: 0,
      wallet_remaining: 0,
    }),
  );
  expect(zero).toContain('Credits Sent: 0');
  expect(zero).toContain('Wallet Remaining: 0');
  expect(zero).not.toContain('=== Response ===');

  const omitted = depositStdout(
    stationGiftBody({
      item_id: undefined,
      quantity: undefined,
      cargo_remaining: undefined,
      credits_sent: 5000,
    }),
  );
  expect(omitted).toContain('Credits Sent: 5000');
  expect(omitted).not.toContain('Wallet Remaining');
  expect(omitted).not.toContain('=== Response ===');
});

test('prints station credit strings and floats without grouping', () => {
  const stdout = depositStdout(
    stationGiftBody({
      item_id: undefined,
      quantity: undefined,
      cargo_remaining: undefined,
      credits_sent: '5000',
      wallet_remaining: 1500.5,
    }),
  );

  expect(stdout).toContain('Credits Sent: 5000');
  expect(stdout).toContain('Wallet Remaining: 1500.5');
  expect(stdout).not.toContain('1,500.5');
  expect(stdout).not.toContain('=== Response ===');
});

test.each([null, ''])('treats %j station goodwill as absent', (goodwill) => {
  const stdout = depositStdout(stationGiftBody({ goodwill }));
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).not.toContain('Goodwill:');
  expect(stdout).not.toContain('=== Response ===');
});

test.each([null, ''])('omits %j station credit totals', (amount) => {
  const stdout = depositStdout(stationGiftBody({ credits_sent: amount, wallet_remaining: amount }));
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).not.toContain('Credits Sent');
  expect(stdout).not.toContain('Wallet Remaining');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints station disposition and skips a record disposition', () => {
  const printed = depositStdout(stationGiftBody({ disposition: 'scrapped' }));
  expect(printed).toContain('Disposition: scrapped');
  expect(printed).toContain('Cargo remaining: 80\nDisposition: scrapped');
  expect(printed).not.toContain('=== Response ===');

  const skipped = depositStdout(stationGiftBody({ disposition: { kind: 'scrapped' } }));
  expect(skipped).toContain('=== Station Gift ===');
  expect(skipped).not.toContain('Disposition');
  expect(skipped).not.toContain('=== Response ===');
});

test('prints a station gift message before goodwill and fixer', () => {
  const stdout = depositStdout(
    stationGiftBody({
      message: 'Donated 20 steel plates without payment.',
      goodwill: giftGoodwillExample,
      fixer: storageDepositFixerTabFixture.fixer,
    }),
  );

  expect(stdout).toContain('Donated 20 steel plates without payment.\n\nGoodwill:');
  expect(stdout).toContain('Reply from: Nebula Trade Federation\n\nFixer:');
  expect(stdout.indexOf('Cargo remaining: 80')).toBeLessThan(stdout.indexOf('Donated 20 steel plates'));
  expect(stdout.indexOf('Donated 20 steel plates')).toBeLessThan(stdout.indexOf('Goodwill:'));
  expect(stdout.indexOf('Goodwill:')).toBeLessThan(stdout.indexOf('Fixer:'));
  expect(stdout.split('Fixer:').length - 1).toBe(1);
  expect(stdout).not.toContain('Message:');
  expect(stdout).not.toContain('=== Response ===');
});

test('orders goodwill labels and prints a negative reputation change', () => {
  const stdout = depositStdout(
    stationGiftBody({
      goodwill: {
        bounty_remaining: 0,
        bounty_paid: 100,
        ...giftGoodwillExample,
        reputation_change: -3,
      },
    }),
  );

  expect(stdout.indexOf('Need value:')).toBeLessThan(stdout.indexOf('Bounty paid: 100'));
  expect(stdout.indexOf('Bounty paid: 100')).toBeLessThan(stdout.indexOf('Bounty remaining: 0'));
  expect(stdout.indexOf('Bounty remaining: 0')).toBeLessThan(stdout.indexOf('Reputation before:'));
  expect(stdout).toContain('Reputation change: -3');
  expect(stdout).not.toContain('Reputation change: −3');
  expect(stdout).not.toContain('=== Response ===');
});

test('indents goodwill reply continuation lines', () => {
  const stdout = depositStdout(
    stationGiftBody({
      goodwill: { ...giftGoodwillExample, reply: 'line one\nline two\r\nline three' },
    }),
  );

  expect(stdout).toContain('  Reply: line one\n    line two\n    line three');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints extra goodwill keys after the fixed labels', () => {
  const stdout = depositStdout(
    stationGiftBody({
      goodwill: {
        extra_note: 'kept',
        tags: ['a'],
        meta: { a: 1 },
        ...giftGoodwillExample,
        need_value: { raw: 1 },
      },
    }),
  );

  expect(stdout).toContain('Need value: {"raw":1}');
  expect(stdout).toContain('Reply from: Nebula Trade Federation');
  expect(stdout.indexOf('Reply from:')).toBeLessThan(stdout.indexOf('Extra Note: kept'));
  expect(stdout.indexOf('Extra Note: kept')).toBeLessThan(stdout.indexOf('Tags: 1 item(s)'));
  expect(stdout.indexOf('Tags: 1 item(s)')).toBeLessThan(stdout.indexOf('Meta: {"a":1}'));
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('omits an empty goodwill record without a heading', () => {
  const stdout = depositStdout(stationGiftBody({ goodwill: {} }));
  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).not.toContain('Goodwill:');
  expect(stdout).not.toContain('=== Response ===');
});

test.each([
  ['string goodwill', { goodwill: 'x' }],
  ['numeric goodwill', { goodwill: 1 }],
  ['boolean goodwill', { goodwill: false }],
  ['array goodwill', { goodwill: ['x'] }],
  ['record credits_sent', { credits_sent: { amount: 1 } }],
  ['array credits_sent', { credits_sent: [1] }],
  ['record wallet_remaining', { wallet_remaining: { amount: 1 } }],
  ['array wallet_remaining', { wallet_remaining: [1] }],
])('station gift %s raw-dumps without a station header', (_name, extra) => {
  const stdout = depositStdout(stationGiftBody(extra));
  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Station Gift ===');
});

test.each([
  [
    'gift_ship',
    {
      action: 'gift_ship',
      ship_id: 'ship-1',
      class_id: 'hull_example',
      recipient: 'station:stronghold_base',
      base_id: 'stronghold_base',
      disposition: 'boss_ship',
      goodwill: 'x',
    },
    '=== Gift Ship ===',
  ],
  [
    'player send_gift',
    {
      action: 'send_gift',
      recipient: 'PlayerName',
      base_id: 'earth_station',
      goodwill: 'x',
    },
    '=== Send Gift ===',
  ],
] as const)('%s with non-record goodwill raw-dumps', (_name, details, title) => {
  const stdout = depositStdout({ details });
  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain(title);
  expect(stdout).not.toContain('=== Station Gift ===');
});

test('prints gift_ship disposition and goodwill instead of a raw dump', () => {
  const stdout = depositStdout(storageDepositGiftShipFixture);

  expect(stdout).toContain('=== Gift Ship ===');
  expect(stdout).toContain('Action: gift_ship');
  expect(stdout).toContain('Ship Id: ship-1');
  expect(stdout).toContain('Class Id: hull_example');
  expect(stdout).toContain('Recipient: station:stronghold_base');
  expect(stdout).toContain('Base Id: stronghold_base');
  expect(stdout).toContain('Disposition: boss_ship');
  expect(stdout).toContain('Disposition: boss_ship\n\nGoodwill:');
  expect(stdout).toContain('Counterparty: nebula');
  expect(stdout.indexOf('Action: gift_ship')).toBeLessThan(stdout.indexOf('Ship Id:'));
  expect(stdout.indexOf('Ship Id:')).toBeLessThan(stdout.indexOf('Class Id:'));
  expect(stdout.indexOf('Class Id:')).toBeLessThan(stdout.indexOf('Recipient:'));
  expect(stdout.indexOf('Recipient:')).toBeLessThan(stdout.indexOf('Base Id:'));
  expect(stdout.indexOf('Base Id:')).toBeLessThan(stdout.indexOf('Disposition:'));
  expect(stdout.indexOf('Disposition:')).toBeLessThan(stdout.indexOf('Goodwill:'));
  expect(stdout).not.toContain('=== Station Gift ===');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Message:');
  expect(stdout).not.toContain('Insurance');
});

test('prints gift_ship disposition without goodwill', () => {
  const details: Record<string, unknown> = { ...storageDepositGiftShipFixture.details };
  delete details.goodwill;
  const stdout = depositStdout({ details });

  expect(stdout).toContain('=== Gift Ship ===');
  expect(stdout).toContain('Disposition: boss_ship');
  expect(stdout).not.toContain('Goodwill:');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints goodwill null on gift_ship as an absent block', () => {
  const stdout = depositStdout({
    details: { ...storageDepositGiftShipFixture.details, goodwill: null },
  });
  expect(stdout).toContain('=== Gift Ship ===');
  expect(stdout).toContain('Disposition: boss_ship');
  expect(stdout).not.toContain('Goodwill:');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints player send_gift goodwill on the scalar receipt', () => {
  const stdout = depositStdout({
    details: {
      action: 'send_gift',
      recipient: 'PlayerName',
      base_id: 'earth_station',
      source: 'cargo',
      item_id: 'steel_plate',
      quantity: 5,
      cargo_remaining: 10,
      goodwill: giftGoodwillExample,
    },
  });

  expect(stdout).toContain('=== Send Gift ===');
  expect(stdout).toContain('Recipient: PlayerName');
  expect(stdout).toContain('Cargo Remaining: 10\n\nGoodwill:');
  expect(stdout).toContain('Counterparty: nebula');
  expect(stdout).not.toContain('=== Station Gift ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints empire gift credits with goodwill and without a base id', () => {
  const stdout = depositStdout({
    details: {
      action: 'empire_gift_credits',
      empire_id: 'solarian',
      empire_name: 'Solarian',
      credits_sent: 5000,
      wallet_remaining: 10000,
      goodwill: giftGoodwillExample,
    },
  });

  expect(stdout).toContain('=== Empire Gift Credits ===');
  expect(stdout).toContain('Empire Id: solarian');
  expect(stdout).toContain('Empire Name: Solarian');
  expect(stdout).toContain('Credits Sent: 5000');
  expect(stdout).toContain('Wallet Remaining: 10000');
  expect(stdout).toContain('Wallet Remaining: 10000\n\nGoodwill:');
  expect(stdout).toContain('Counterparty: nebula');
  expect(stdout).not.toContain('Base Id');
  expect(stdout).not.toContain('Fleet Id');
  expect(stdout).not.toContain('=== Station Gift ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints a present empire flagship bounty as sent and skips an omitted one', () => {
  const paid = depositStdout({
    details: {
      action: 'empire_gift_ship',
      empire_id: 'solarian',
      empire_name: 'Solarian',
      ship_id: 'ship-1',
      class_id: 'hull_example',
      flagship_bounty: 750000,
      goodwill: giftGoodwillExample,
    },
  });
  expect(paid).toContain('=== Empire Gift Ship ===');
  expect(paid).toContain('Flagship Bounty: 750000');
  expect(paid).toContain('Goodwill:');
  expect(paid).not.toContain('1000000');
  expect(paid).not.toContain('1,000,000');
  expect(paid).not.toContain('Fleet Id');
  expect(paid).not.toContain('Hull Designator');
  expect(paid).not.toContain('Npc Id');
  expect(paid).not.toContain('Petition');
  expect(paid).not.toContain('Insurance');

  const omitted = depositStdout({
    details: {
      action: 'empire_gift_ship',
      empire_id: 'solarian',
      empire_name: 'Solarian',
      ship_id: 'ship-1',
      class_id: 'hull_example',
    },
  });
  expect(omitted).toContain('=== Empire Gift Ship ===');
  expect(omitted).not.toContain('Flagship Bounty');
  expect(omitted).not.toContain('1000000');
  expect(omitted).not.toContain('Goodwill:');
  expect(omitted).not.toContain('Fleet Id');
  expect(omitted).not.toContain('Hull Designator');
  expect(omitted).not.toContain('Npc Id');
  expect(omitted).not.toContain('Petition');
  expect(omitted).not.toContain('Insurance');
});

test.each(['self', 'solarian'])('prints goodwill on a non-station bulk deposit to %s', (target) => {
  const stdout = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 1,
      succeeded: 1,
      failed: 0,
      target,
      results: [
        {
          item_id: 'ore_iron',
          quantity: 12,
          success: true,
          result: {
            action: 'deposit_items',
            item_id: 'ore_iron',
            quantity: 12,
            storage_total: 42,
            cargo_remaining: 8,
          },
        },
      ],
      goodwill: giftGoodwillExample,
    },
  });

  expect(stdout).toContain('=== Bulk Deposit ===');
  expect(stdout).toContain('Results: 1 item(s)');
  expect(stdout).toContain('\n\nGoodwill:');
  expect(stdout).toContain('Counterparty: nebula');
  expect(stdout).not.toContain('ore_iron');
  expect(stdout).not.toContain('=== Station Gift ===');
  expect(stdout).not.toContain('=== Results ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('inserts bulk credit columns after qty', () => {
  const both = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 1,
      succeeded: 1,
      failed: 0,
      target: 'station:grand_exchange_station',
      results: [
        {
          item_id: 'steel_plate',
          quantity: 20,
          success: true,
          message: 'Donated.',
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            credits_sent: 5000,
            wallet_remaining: 12000,
            cargo_remaining: 80,
          },
        },
      ],
    },
  });
  expect(resultsHeaderLabels(both)).toEqual([
    'Item',
    'Qty',
    'Credits Sent',
    'Wallet Remaining',
    'OK',
    'Remaining',
    'Detail',
  ]);
  expect(both).toContain('5000');
  expect(both).toContain('12000');
  expect(both).not.toContain('5,000');
  expect(both).not.toContain('12,000');

  const walletOnly = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 1,
      succeeded: 1,
      failed: 0,
      target: 'station:grand_exchange_station',
      results: [
        {
          item_id: 'steel_plate',
          quantity: 2,
          success: true,
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            wallet_remaining: 0,
          },
        },
      ],
    },
  });
  expect(resultsHeaderLabels(walletOnly)).toEqual(['Item', 'Qty', 'Wallet Remaining', 'OK']);
  expect(walletOnly).toContain('0');

  const creditsOnly = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 1,
      succeeded: 1,
      failed: 0,
      target: 'station:grand_exchange_station',
      results: [
        {
          item_id: 'steel_plate',
          quantity: 2,
          success: true,
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            credits_sent: 10.5,
          },
        },
      ],
    },
  });
  expect(resultsHeaderLabels(creditsOnly)).toEqual(['Item', 'Qty', 'Credits Sent', 'OK']);
  expect(creditsOnly).toContain('10.5');

  const split = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 2,
      succeeded: 2,
      failed: 0,
      target: 'station:grand_exchange_station',
      results: [
        {
          item_id: 'steel_plate',
          quantity: 1,
          success: true,
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            credits_sent: 5000,
          },
        },
        {
          item_id: 'copper_wire',
          quantity: 1,
          success: true,
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            wallet_remaining: '12000',
          },
        },
      ],
    },
  });
  expect(resultsHeaderLabels(split)).toEqual(['Item', 'Qty', 'Credits Sent', 'Wallet Remaining', 'OK']);
});

test('prints one parent goodwill block under a bulk station table', () => {
  const stdout = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 1,
      succeeded: 1,
      failed: 0,
      target: 'station:grand_exchange_station',
      goodwill: giftGoodwillExample,
      fixer: storageDepositFixerTabFixture.fixer,
      results: [
        {
          item_id: 'steel_plate',
          quantity: 20,
          success: true,
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            item_id: 'steel_plate',
            quantity: 20,
            goodwill: 'hidden',
            cargo_remaining: 80,
          },
        },
      ],
    },
  });

  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('=== Results ===');
  expect(stdout.split('Goodwill:').length - 1).toBe(1);
  expect(stdout).not.toContain('Goodwill (steel_plate)');
  expect(stdout).toContain('Counterparty: nebula');
  expect(stdout.indexOf('=== Results ===')).toBeLessThan(stdout.indexOf('Goodwill:'));
  expect(stdout.indexOf('Goodwill:')).toBeLessThan(stdout.indexOf('Fixer:'));
  expect(stdout).toContain('Reply from: Nebula Trade Federation\n\nFixer:');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints nested goodwill blocks when the parent key is absent', () => {
  const second = { ...giftGoodwillExample, counterparty: 'pirate_voss', reply: 'Second reply.' };
  const stdout = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 2,
      succeeded: 2,
      failed: 0,
      target: 'station:grand_exchange_station',
      results: [
        {
          item_id: 'steel_plate',
          quantity: 1,
          success: true,
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            goodwill: giftGoodwillExample,
          },
        },
        {
          item_id: 'copper_wire',
          quantity: 1,
          success: true,
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            goodwill: second,
          },
        },
        {
          item_id: '',
          quantity: 1,
          success: true,
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            goodwill: { ...giftGoodwillExample, reply: 'No item heading.' },
          },
        },
      ],
    },
  });

  expect(stdout).toContain('Goodwill (steel_plate):');
  expect(stdout).toContain('Goodwill (copper_wire):');
  expect(stdout).toContain('\n\nGoodwill (steel_plate):');
  expect(stdout.indexOf('Goodwill (steel_plate):')).toBeLessThan(stdout.indexOf('Goodwill (copper_wire):'));
  expect(stdout.indexOf('Goodwill (copper_wire):')).toBeLessThan(stdout.indexOf('No item heading.'));
  expect(stdout).toContain('Counterparty: pirate_voss');
  expect(stdout).not.toContain('=== Response ===');
});

test.each([undefined, null, ''])('prints nested goodwill when parent goodwill is %j', (parent) => {
  const details: Record<string, unknown> = {
    action: 'bulk_deposit',
    requested: 1,
    succeeded: 1,
    failed: 0,
    target: 'station:grand_exchange_station',
    results: [
      {
        item_id: 'steel_plate',
        quantity: 1,
        success: true,
        result: {
          action: 'send_gift',
          recipient: 'station:grand_exchange_station',
          goodwill: giftGoodwillExample,
        },
      },
    ],
  };
  if (parent !== undefined) details.goodwill = parent;
  const stdout = depositStdout({ details });
  expect(stdout).toContain('Goodwill (steel_plate):');
  expect(stdout).toContain('Counterparty: nebula');
  expect(stdout).not.toContain('=== Response ===');
});

test('does not print goodwill for an empty parent record even when a row has one', () => {
  const stdout = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 1,
      succeeded: 1,
      failed: 0,
      target: 'station:grand_exchange_station',
      goodwill: {},
      results: [
        {
          item_id: 'steel_plate',
          quantity: 1,
          success: true,
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            goodwill: { ...giftGoodwillExample, reply: 'NESTED ONLY' },
          },
        },
      ],
    },
  });

  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('=== Results ===');
  expect(stdout).not.toContain('Goodwill:');
  expect(stdout).not.toContain('NESTED ONLY');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints parent goodwill after no results and before fixer', () => {
  const stdout = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 0,
      succeeded: 0,
      failed: 0,
      target: 'station:grand_exchange_station',
      results: [],
      goodwill: giftGoodwillExample,
      fixer: storageDepositFixerTabFixture.fixer,
    },
  });

  expect(stdout).toContain('=== Station Gift ===');
  expect(stdout).toContain('No results.\n\nGoodwill:');
  expect(stdout).toContain('Reply from: Nebula Trade Federation\n\nFixer:');
  expect(stdout).toContain('Debt: 1,500');
  expect(stdout.indexOf('Goodwill:')).toBeLessThan(stdout.indexOf('Fixer:'));
  expect(stdout).not.toContain('=== Response ===');
});

test('empty bulk results with a non-record parent goodwill raw-dumps', () => {
  const stdout = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 0,
      succeeded: 0,
      failed: 0,
      target: 'station:grand_exchange_station',
      results: [],
      goodwill: 'x',
    },
  });

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Station Gift ===');
  expect(stdout).not.toContain('No results.');
});

test.each(['x', 1, ['x']])('nested non-record goodwill %j raw-dumps when the parent key is absent', (goodwill) => {
  const stdout = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 1,
      succeeded: 1,
      failed: 0,
      target: 'station:grand_exchange_station',
      results: [
        {
          item_id: 'steel_plate',
          quantity: 1,
          success: true,
          result: {
            action: 'send_gift',
            recipient: 'station:grand_exchange_station',
            goodwill,
          },
        },
      ],
    },
  });

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Station Gift ===');
  expect(stdout).not.toContain('=== Results ===');
  expect(stdout).not.toContain('=== Bulk Deposit ===');
});

test.each([
  ['record', { amount: 1 }],
  ['array', [100]],
])('bulk station gift with a parent %s credit total raw-dumps', (_name, credits) => {
  const stdout = depositStdout({
    details: {
      action: 'bulk_deposit',
      requested: 1,
      succeeded: 0,
      failed: 1,
      target: 'station:grand_exchange_station',
      credits_sent: credits,
      results: [
        {
          item_id: 'credits',
          quantity: 100,
          success: false,
          error: 'Quest items cannot be donated to a station.',
        },
      ],
    },
  });

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Station Gift ===');
  expect(stdout).not.toContain('=== Bulk Deposit ===');
  expect(stdout).not.toContain('=== Results ===');
});

test('goodwill fixture json stays the raw object', () => {
  const stdout = depositStdout(storageDepositStationGiftGoodwillFixture, { format: 'json' });
  expect(JSON.parse(stdout)).toEqual(storageDepositStationGiftGoodwillFixture);
  expect(stdout).not.toContain('Goodwill:');
});

test('renders catalog ships with prestige lock notes when present', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'luxury_liner',
          empire: 'solarian',
          id: 'concierge_liner',
          name: 'Concierge Liner',
          piloting_required: 8,
          prestige_lock:
            'Locked: prestige hull reserved for pilots who have earned the "Galactic Concierge" achievement.',
          required_achievement: 'galactic_concierge',
          shipyard_tier: 3,
          tier: 4,
        },
      ],
      message: 'Ships: showing 1 of 1',
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
      type: 'ships',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Items ===');
  expect(stdout).toContain('Concierge Liner');
  expect(stdout).toContain('Locked: prestige hull reserved');
  expect(stdout).not.toContain('Mobile base:');
  expect(stdout).not.toContain('=== Response ===');
});

function catalogShipsHeader(stdout: string): string | undefined {
  return stdout.split('\n').find((line) => line.includes('Name') && line.includes('ID') && line.includes('Class'));
}

test('renders catalog ship Loadout when default_modules are present and omits it when absent', () => {
  const withLoadout = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'capital_refinery',
          default_modules: ['ore_processor_i', 'fuel_converter_i'],
          empire: 'outerrim',
          id: 'money_pit',
          name: 'Money Pit',
          shipyard_tier: 5,
          tier: 5,
        },
        {
          class: 'luxury_liner',
          empire: 'solarian',
          id: 'concierge_liner',
          name: 'Concierge Liner',
          shipyard_tier: 3,
          tier: 4,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const withLoadoutOut = withLoadout.stdout.join('\n');
  expect(withLoadout.success).toBe(true);
  expect(catalogShipsHeader(withLoadoutOut)).toContain('Loadout');
  expect(withLoadoutOut).toContain('ore_processor_i, fuel_converter_i');
  expect(withLoadoutOut).not.toContain('Details');

  const withoutLoadout = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'capital_refinery',
          empire: 'outerrim',
          id: 'money_pit',
          name: 'Money Pit',
          shipyard_tier: 5,
          tier: 5,
        },
        {
          class: 'luxury_liner',
          empire: 'solarian',
          id: 'concierge_liner',
          name: 'Concierge Liner',
          shipyard_tier: 3,
          tier: 4,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const withoutLoadoutOut = withoutLoadout.stdout.join('\n');
  expect(withoutLoadout.success).toBe(true);
  expect(catalogShipsHeader(withoutLoadoutOut)).not.toContain('Loadout');
  expect(withoutLoadoutOut).not.toContain('Details');
});

test('omits catalog ship Lock when required_achievement is set without prestige_lock', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'luxury_liner',
          empire: 'solarian',
          id: 'concierge_liner',
          name: 'Concierge Liner',
          required_achievement: 'galactic_concierge',
          shipyard_tier: 3,
          tier: 4,
        },
        {
          class: 'capital_refinery',
          empire: 'outerrim',
          id: 'money_pit',
          name: 'Money Pit',
          shipyard_tier: 5,
          tier: 5,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(catalogShipsHeader(stdout)).not.toContain('Lock');
  expect(stdout).not.toContain('Details');
});

test('renders catalog ship Req. items when required_items are present', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'capital_refinery',
          empire: 'outerrim',
          id: 'money_pit',
          name: 'Money Pit',
          required_items: [{ name: 'Steel Plate', quantity: 3 }],
          shipyard_tier: 5,
          tier: 5,
        },
        {
          class: 'luxury_liner',
          empire: 'solarian',
          id: 'concierge_liner',
          name: 'Concierge Liner',
          shipyard_tier: 3,
          tier: 4,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(catalogShipsHeader(stdout)).toContain('Req. items');
  expect(stdout).toContain('3x Steel Plate');
  expect(stdout).not.toContain('Details');
});

test('omits catalog ship Availability when hidden is false or absent', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'capital_refinery',
          empire: 'outerrim',
          hidden: false,
          id: 'money_pit',
          name: 'Money Pit',
          shipyard_tier: 5,
          tier: 5,
        },
        {
          class: 'luxury_liner',
          empire: 'solarian',
          id: 'concierge_liner',
          name: 'Concierge Liner',
          shipyard_tier: 3,
          tier: 4,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(catalogShipsHeader(stdout)).not.toContain('Availability');
  expect(stdout).not.toContain('Details');
});

test('renders catalog ship Availability when hidden or legacy', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'capital_refinery',
          empire: 'outerrim',
          hidden: true,
          id: 'money_pit',
          legacy: true,
          name: 'Money Pit',
          shipyard_tier: 5,
          tier: 5,
        },
        {
          class: 'luxury_liner',
          empire: 'solarian',
          id: 'concierge_liner',
          name: 'Concierge Liner',
          shipyard_tier: 3,
          tier: 4,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(catalogShipsHeader(stdout)).toContain('Availability');
  expect(stdout).toContain('hidden, legacy');
  expect(stdout).not.toContain('Details');
});

function catalogShipsCell(stdout: string, rowNeedle: string, column: string): string | undefined {
  const lines = stdout.split('\n');
  const header = catalogShipsHeader(stdout);
  const row = lines.find((line) => line.includes('|') && line.includes(rowNeedle) && !line.includes('---'));
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

test('renders catalog ship Bay from a finite ship_bay_capacity value, including 0', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'carrier',
          empire: 'solarian',
          id: 'everything_must_go',
          inherent_capabilities: [{ type: 'ship_bay_capacity', value: 30 }],
          name: 'Everything Must Go',
          shipyard_tier: 4,
          tier: 5,
        },
        {
          class: 'luxury_liner',
          empire: 'solarian',
          id: 'concierge_liner',
          name: 'Concierge Liner',
          shipyard_tier: 3,
          tier: 4,
        },
        {
          class: 'carrier',
          empire: 'outerrim',
          flavor_tags: ['carrier'],
          id: 'empty_bay',
          inherent_capabilities: [{ type: 'ship_bay_capacity', value: 0 }],
          name: 'Empty Bay',
          shipyard_tier: 3,
          tier: 4,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(catalogShipsHeader(stdout)).toContain('Bay');
  expect(catalogShipsCell(stdout, 'Everything Must Go', 'Bay')).toBe('30');
  expect(catalogShipsCell(stdout, 'Concierge Liner', 'Bay')).toBe('');
  expect(catalogShipsCell(stdout, 'Empty Bay', 'Bay')).toBe('0');
  expect(stdout).not.toContain('Details');
});

test('omits catalog ship Bay when capabilities are omitted or do not send a finite ship_bay_capacity', () => {
  const omitted = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'carrier',
          category: 'carrier',
          empire: 'solarian',
          flavor_tags: ['carrier'],
          id: 'everything_must_go',
          name: 'Everything Must Go',
          shipyard_tier: 4,
          tier: 5,
        },
        {
          class: 'luxury_liner',
          empire: 'solarian',
          id: 'concierge_liner',
          name: 'Concierge Liner',
          shipyard_tier: 3,
          tier: 4,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const omittedOut = omitted.stdout.join('\n');
  expect(omitted.success).toBe(true);
  expect(catalogShipsHeader(omittedOut)).not.toContain('Bay');
  expect(omittedOut).not.toContain('Details');

  const otherCapability = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'carrier',
          empire: 'solarian',
          id: 'everything_must_go',
          inherent_capabilities: [
            { type: 'integrated_cloak', value: 2 },
            { type: 'ship_bay_capacity', value: '30' },
            { type: 'ship_bay_capacity' },
          ],
          name: 'Everything Must Go',
          shipyard_tier: 4,
          tier: 5,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const otherOut = otherCapability.stdout.join('\n');
  expect(otherCapability.success).toBe(true);
  expect(catalogShipsHeader(otherOut)).not.toContain('Bay');
  expect(otherOut).toContain('Capabilities: integrated_cloak 2, ship_bay_capacity 30, ship_bay_capacity');
});

test('keeps the single catalog ship Capabilities line when the Bay column prints', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'carrier',
          empire: 'solarian',
          id: 'everything_must_go',
          inherent_capabilities: [{ type: 'ship_bay_capacity', value: 30 }],
          name: 'Everything Must Go',
          shipyard_tier: 4,
          tier: 5,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(catalogShipsHeader(stdout)).toContain('Bay');
  expect(catalogShipsCell(stdout, 'Everything Must Go', 'Bay')).toBe('30');
  expect(stdout).toContain('Details');
  expect(stdout).toContain('Capabilities: ship_bay_capacity 30');
});

test('renders catalog ship Empire from faction when empire is absent', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'capital_refinery',
          empire: 'outerrim',
          id: 'money_pit',
          name: 'Money Pit',
          shipyard_tier: 5,
          tier: 5,
        },
        {
          class: 'luxury_liner',
          faction: 'nebula',
          id: 'comet',
          name: 'Comet',
          shipyard_tier: 3,
          tier: 4,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(catalogShipsHeader(stdout)).toContain('Empire');
  expect(stdout).toContain('outerrim');
  expect(stdout).toContain('nebula');
  expect(stdout).not.toContain('Details');
});

test('renders catalog ship Details with a full untruncated loadout for a one-row list', () => {
  const modules = [
    'judgment_beam',
    'solar_lance',
    'focused_beam_iii',
    'focused_beam_iii',
    'heavy_pulse_laser',
    'heavy_pulse_laser',
    'pulse_laser_iii',
    'pulse_laser_iii',
    'solarian_aegis',
    'adaptive_shield_iii',
    'shield_booster_iv',
    'shield_booster_iii',
    'darksteel_armor',
    'nanite_hull_coating',
  ];
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'Titan',
          default_modules: modules,
          empire: 'solarian',
          id: 'opus_magna',
          name: 'Opus Magna',
          shipyard_tier: 5,
          tier: 5,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  const loadout = modules.join(', ');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Items ===');
  expect(stdout).toContain('Details');
  expect(stdout.indexOf('=== Items ===')).toBeLessThan(stdout.indexOf('Details'));
  expect(stdout).toContain(`Default loadout: ${loadout}`);
  expect(catalogShipsHeader(stdout)).toContain('Loadout');
  expect(stdout).not.toContain('Mobile base:');
});

test('renders catalog ship Tow speed from tow_speed_bonus, including 0, and omits an absent key', () => {
  const bonus = renderStructuredResult(
    'catalog',
    {
      type: 'ships',
      items: [{ id: 'salvage_tug', name: 'Salvage Tug', class: 'Salvage', base_speed: 4, tow_speed_bonus: 30 }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(bonus).toContain('Details');
  expect(bonus).toContain('Speed: 4');
  expect(bonus).toContain('Tow speed: 30');
  expect(bonus).not.toContain('Tow speed: 30%');
  expect(bonus).not.toContain('Tow penalty');

  const zero = renderStructuredResult(
    'catalog',
    { type: 'ships', items: [{ id: 'salvage_tug', name: 'Salvage Tug', class: 'Salvage', tow_speed_bonus: 0 }] },
    options,
    context,
  ).stdout.join('\n');
  expect(zero).toContain('Tow speed: 0');

  const omitted = renderStructuredResult(
    'catalog',
    { type: 'ships', items: [{ id: 'hauler', name: 'Hauler', class: 'Hauler', base_speed: 4 }] },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('Speed: 4');
  expect(omitted).not.toContain('Tow speed');
});

test('renders catalog ship Piloting from piloting_required, including 0, and omits an absent key', () => {
  const bonus = renderStructuredResult(
    'catalog',
    {
      type: 'ships',
      items: [{ id: 'escort', name: 'Escort', class: 'Escort', required_reputation: 4, piloting_required: 20 }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(bonus).toContain('Details');
  expect(bonus).toContain('Piloting: 20');
  expect(bonus.indexOf('Piloting: 20')).toBeLessThan(bonus.indexOf('Reputation: 4'));
  expect(bonus).toContain('Pilot');

  const zero = renderStructuredResult(
    'catalog',
    { type: 'ships', items: [{ id: 'escort', name: 'Escort', class: 'Escort', piloting_required: 0 }] },
    options,
    context,
  ).stdout.join('\n');
  expect(zero).toContain('Piloting: 0');

  const omitted = renderStructuredResult(
    'catalog',
    { type: 'ships', items: [{ id: 'hauler', name: 'Hauler', class: 'Hauler', base_speed: 4 }] },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('Speed: 4');
  expect(omitted).toContain('Pilot');
  expect(omitted).not.toContain('Piloting:');
});

test('does not render catalog ship Details for a multi-row list', () => {
  const rendered = renderStructuredResult('catalog', structuredClone(catalogShipsFixture), options, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Items ===');
  expect(stdout).toContain('Money Pit');
  expect(stdout).toContain('Concierge Liner');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain('Mobile base:');
});

const civitasBuiltIn = [
  { id: 'mobile_base_reactor', name: 'Mobile Base Reactor' },
  { id: 'mobile_base_life_support', name: 'Mobile Base Life Support' },
  { id: 'mobile_base_fuel_tank', name: 'Mobile Base Fuel Tank' },
  { id: 'trade_concourse', name: 'Trade Concourse' },
  { id: 'refueling_dock', name: 'Refueling Dock' },
  { id: 'faction_workshop', name: 'Faction Workshop' },
  { id: 'contract_terminal', name: 'Contract Terminal' },
  { id: 'locker_bay', name: 'Locker Bay' },
  { id: 'crew_registry', name: 'Crew Registry' },
  { id: 'faction_lockbox', name: 'Faction Lockbox' },
  { id: 'notice_board', name: 'Notice Board' },
  { id: 'first_aid_ward', name: 'First Aid Ward' },
];

const civitasWeapons = [
  { id: 'point_defense_battery', name: 'Point Defense Battery' },
  { id: 'point_defense_battery', name: 'Point Defense Battery' },
];

function civitasMobileBase(): Record<string, unknown> {
  return {
    built_in_facilities: civitasBuiltIn.map((row) => ({ ...row })),
    combat_model: 'station',
    default_weapon_facilities: civitasWeapons.map((row) => ({ ...row })),
    fuel_capacity: 100000,
    production_slots: 4,
    services: [
      'market',
      'refuel',
      'crafting',
      'missions',
      'storage',
      'personnel',
      'faction_storage',
      'faction_missions',
      'medical',
    ],
    ship_modules: false,
    storage_capacity_per_item: 10000,
    weapon_mounts: 2,
  };
}

test('renders catalog mobile base details for a one-row ship', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          base_hull: 2200,
          base_shield: 1100,
          base_shield_recharge: 16,
          build_materials: [{ item_id: 'station_core', quantity: 1 }],
          class: 'Mobile Base',
          faction: 'solarian',
          id: 'civitas',
          mobile_base: civitasMobileBase(),
          mobile_base_archetype: 'civitas',
          name: 'Civitas',
          tier: 5,
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  const builtIn = civitasBuiltIn.map((row) => `${row.name} (${row.id})`).join(', ');
  const weapons = civitasWeapons.map((row) => `${row.name} (${row.id})`).join(', ');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Items ===');
  expect(stdout).toContain('Details');
  expect(stdout.indexOf('=== Items ===')).toBeLessThan(stdout.indexOf('Details'));
  expect(stdout.indexOf('Details')).toBeLessThan(stdout.indexOf('Build materials:'));
  expect(stdout.indexOf('Build materials:')).toBeLessThan(stdout.indexOf('Mobile base:'));
  expect(stdout.match(/Details/g)?.length).toBe(1);
  expect(stdout).not.toContain('=== Mobile');
  expect(stdout).toContain('Class: Mobile Base');
  expect(stdout).toContain('Hull: 2200');
  expect(stdout).toContain('Shield: 1100 (+16/tick)');
  expect(stdout).not.toContain('Speed:');
  expect(stdout).not.toContain('Fuel:');
  expect(stdout).not.toContain('Cargo:');
  expect(stdout).toContain('Mobile base:');
  expect(stdout).toContain('  Archetype: civitas');
  expect(stdout).toContain('  Combat: station');
  expect(stdout).toContain('  Ship modules: no');
  expect(stdout).toContain('  Production slots: 4');
  expect(stdout).toContain('  Weapon mounts: 2');
  expect(stdout).toContain('  Storage per item: 10000');
  expect(stdout).toContain('  Fuel capacity: 100000');
  expect(stdout).not.toContain('100,000');
  expect(stdout).toContain(
    '  Services: market, refuel, crafting, missions, storage, personnel, faction_storage, faction_missions, medical',
  );
  expect(stdout).toContain(`  Built-in: ${builtIn}`);
  expect(stdout).toContain('First Aid Ward (first_aid_ward)');
  expect(civitasBuiltIn).toHaveLength(12);
  expect(stdout).toContain(`  Weapons: ${weapons}`);
  expect(stdout.match(/point_defense_battery/g)?.length).toBe(2);
  const order = [
    'Mobile base:',
    '  Archetype: civitas',
    '  Combat: station',
    '  Ship modules: no',
    '  Production slots: 4',
    '  Weapon mounts: 2',
    '  Storage per item: 10000',
    '  Fuel capacity: 100000',
    '  Services:',
    '  Built-in:',
    '  Weapons:',
  ];
  let previous = -1;
  for (const line of order) {
    const index = stdout.indexOf(line);
    expect(index).toBeGreaterThan(previous);
    previous = index;
  }
});

test('prints Services none, skips an empty archetype, and prints zero production slots', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'Mobile Base',
          id: 'bare_base',
          mobile_base: {
            built_in_facilities: [],
            combat_model: '',
            default_weapon_facilities: [
              { id: 'bare_mount' },
              { id: '', name: 'Skipped' },
              { name: 'No Id' },
              { id: 'named_mount', name: 'Named Mount' },
              { id: 'named_mount', name: 'Named Mount' },
            ],
            production_slots: 0,
            services: [],
            weapon_mounts: 0,
          },
          mobile_base_archetype: '',
          name: 'Bare Base',
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Mobile base:');
  expect(stdout).toContain('  Production slots: 0');
  expect(stdout).toContain('  Weapon mounts: 0');
  expect(stdout).toContain('  Services: none');
  expect(stdout).toContain('  Built-in: none');
  expect(stdout).toContain('  Weapons: bare_mount, Named Mount (named_mount), Named Mount (named_mount)');
  expect(stdout).not.toContain('Archetype:');
  expect(stdout).not.toContain('Combat:');
  expect(stdout).not.toContain('Ship modules:');
  expect(stdout).not.toContain('Storage per item:');
  expect(stdout).not.toContain('Fuel capacity:');
  expect(stdout).not.toContain('Skipped');
  expect(stdout).not.toContain('No Id');
});

test('prints ship modules yes and skips absent or non-array mobile base fields', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          base_speed: 4,
          class: 'Hauler',
          id: 'partial_base',
          mobile_base: {
            built_in_facilities: { id: 'not_a_list' },
            combat_model: 3,
            default_weapon_facilities: null,
            fuel_capacity: 0,
            services: [null, 'market', '', 'refuel'],
            ship_modules: true,
          },
          mobile_base_archetype: 'partial',
          name: 'Partial Base',
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Speed: 4');
  expect(stdout).toContain('Mobile base:');
  expect(stdout).toContain('  Archetype: partial');
  expect(stdout).toContain('  Ship modules: yes');
  expect(stdout).toContain('  Fuel capacity: 0');
  expect(stdout).toContain('  Services: market, refuel');
  expect(stdout).not.toContain('Combat:');
  expect(stdout).not.toContain('Production slots:');
  expect(stdout).not.toContain('Built-in:');
  expect(stdout).not.toContain('Weapons:');
  expect(stdout).not.toContain('[object Object]');
  expect(stdout).not.toContain('Ship modules: no');
});

test('does not print Mobile base when mobile_base is not a record', () => {
  for (const mobileBase of ['not-a-record', null, [{ id: 'mobile_base_reactor', name: 'Mobile Base Reactor' }]]) {
    const rendered = renderStructuredResult(
      'catalog',
      {
        items: [
          {
            class: 'Shuttle',
            id: 'blob',
            mobile_base: mobileBase,
            mobile_base_archetype: 'should-not-print',
            name: 'Blob',
          },
        ],
        type: 'ships',
      },
      options,
      context,
    );
    const stdout = rendered.stdout.join('\n');
    expect(rendered.success).toBe(true);
    expect(stdout).toContain('Blob');
    expect(stdout).not.toContain('Mobile base:');
    expect(stdout).not.toContain('should-not-print');
    expect(stdout).not.toContain('not-a-record');
    expect(stdout).not.toContain('mobile_base_reactor');
    expect(stdout).not.toContain('built_in_facilities');
    expect(stdout).not.toContain('[object Object]');
  }
});

test('does not print mobile base details on a multi-row ship list', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          class: 'Mobile Base',
          id: 'civitas',
          mobile_base: civitasMobileBase(),
          mobile_base_archetype: 'civitas',
          name: 'Civitas',
        },
        {
          class: 'Liner',
          id: 'comet',
          name: 'Comet',
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  const header = catalogShipsHeader(stdout) ?? '';

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Civitas');
  expect(stdout).toContain('Comet');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain('Mobile base:');
  expect(stdout).not.toContain('built_in_facilities');
  expect(stdout).not.toContain('first_aid_ward');
  expect(stdout).not.toContain('[object Object]');
  expect(header.indexOf('Name')).toBeLessThan(header.indexOf('ID'));
  expect(header.indexOf('ID')).toBeLessThan(header.indexOf('Class'));
  expect(header.indexOf('Class')).toBeLessThan(header.indexOf('Tier'));
  expect(header).not.toContain('Services');
  expect(header).not.toContain('Built-in');
});

test('renders catalog item compression when at least one item declares it', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          id: 'quantum_fragments',
          name: 'Quantum Fragments',
          category: 'ore',
          base_value: 600,
          size: 3,
          compression: 'ore',
        },
        {
          id: 'food_rations',
          name: 'Food Rations',
          category: 'consumable',
          base_value: 10,
          size: 1,
        },
      ],
      type: 'items',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toMatch(/Size\s+\|\s+Compression/);
  expect(stdout).toContain('Quantum Fragments');
  expect(stdout).toContain('ore');
});

test('renders catalog item slot and module effects when present', () => {
  const rendered = renderStructuredResult('catalog', structuredClone(catalogItemsModulesFixture), options, context);
  const stdout = rendered.stdout.join('\n');
  const tableHeader = stdout.split('\n').find((line) => line.includes('Name') && line.includes('Effects'));

  expect(rendered.success).toBe(true);
  expect(tableHeader).toBeDefined();
  expect(tableHeader).toMatch(/Slot\s+\|\s+Effects/);
  expect(stdout).toContain('Warp Scrambler');
  expect(stdout).toContain('utility');
  expect(stdout).toContain('reach 3, scramble 2');
  expect(stdout).toContain('Adaptive Shield I');
  expect(stdout).toContain('defense');
  expect(stdout).toContain('shield +60, damage reduction 10, adaptive_resistance_10');
  expect(stdout).toContain('Ghost Rounds Box');
  expect(stdout).toContain('damage 90%, armor bypass 30%, untraceable');
  expect(stdout).not.toContain('Required skills');
  expect(stdout).not.toContain('=== Response ===');
});

test('catalog item effects column prints hazard bonuses apart from mining and damage resistance', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          id: 'damped_mining_head',
          name: 'Damped Mining Head',
          category: 'module',
          slot: 'utility',
          type: 'utility',
          mining_power: 16,
          hazard_mining_reduction: 50,
          hazard_resistance: { radiation: 0 },
          resistance_bonus: { em: 30 },
        },
      ],
      message: 'Items: showing 1 of 1',
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
      type: 'items',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('mining 16, hazard radiation 0, hazard mining reduction 50, em +30');
  expect(stdout).not.toContain('hazard mining 50');
  expect(stdout).not.toContain('em +30, hazard');
  expect(stdout).not.toContain('radiation +');
});

test('catalog module table stays quiet when a row still has required_skills', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          base_value: 4500,
          category: 'module',
          description: 'Prevents target from jumping to hyperspace.',
          id: 'warp_scrambler_stale',
          name: 'Warp Scrambler',
          rarity: 'uncommon',
          size: 10,
          slot: 'utility',
          stackable: false,
          tradeable: true,
          type: 'utility',
          type_id: 'warp_scrambler',
          reach: 3,
          scramble_power: 2,
          combat_effects: {},
          cpu_usage: 6,
          power_usage: 8,
          required_skills: { scanning: 3 },
        },
      ],
      message: 'Items: showing 1 of 1',
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
      type: 'items',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('reach 3, scramble 2');
  expect(stdout).not.toContain('Required skills');
});

test('omits catalog item slot when no item declares it', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          id: 'food_rations',
          name: 'Food Rations',
          category: 'consumable',
          base_value: 10,
          size: 1,
        },
      ],
      type: 'items',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('Slot');
});

test('omits catalog item compression when no item declares it', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          id: 'food_rations',
          name: 'Food Rations',
          category: 'consumable',
          base_value: 10,
          size: 1,
        },
      ],
      type: 'items',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('Compression');
});

function catalogItemsHeader(stdout: string): string | undefined {
  return stdout.split('\n').find((line) => line.includes('Name') && line.includes('ID') && line.includes('Category'));
}

test('renders Mining group column and Details for a one-row catalog item', () => {
  const rendered = renderStructuredResult('catalog', structuredClone(catalogItemsMiningGroupFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(catalogItemsHeader(stdout)).toContain('Mining group');
  expect(stdout).toContain('crystal');
  expect(stdout).toContain('=== Items ===');
  expect(stdout).toContain('Details');
  expect(stdout.indexOf('=== Items ===')).toBeLessThan(stdout.indexOf('Details'));
  expect(stdout).toContain('Mining group: crystal');
  expect(stdout).not.toContain('=== Response ===');
});

test('omits Mining group column and Details for multi-row catalog items without mining_group', () => {
  const rendered = renderStructuredResult('catalog', structuredClone(catalogItemsFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(catalogItemsHeader(stdout)).not.toContain('Mining group');
  expect(stdout).toContain('Antimatter Torpedoes');
  expect(stdout).toContain('Quantum Fragments');
  expect(stdout).not.toContain('Details');
});

test('renders Mining group column without Details when one of several catalog items has mining_group', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        structuredClone(catalogItemsMiningGroupFixture.items[0]),
        {
          id: 'iron_ore',
          name: 'Iron Ore',
          category: 'ore',
          base_value: 2,
          size: 1,
        },
      ],
      type: 'items',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(catalogItemsHeader(stdout)).toContain('Mining group');
  expect(stdout).toContain('crystal');
  expect(stdout).toContain('Iron Ore');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain('Mining group:');
});

test('omits Mining group on a one-row catalog item that does not declare it', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          id: 'food_rations',
          name: 'Food Rations',
          category: 'consumable',
          base_value: 10,
          size: 1,
        },
      ],
      type: 'items',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(catalogItemsHeader(stdout)).not.toContain('Mining group');
  expect(stdout).toContain('Details');
  expect(stdout).not.toContain('Mining group:');
});

test('does not render catalog item Details for a one-row module', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          id: 'warp_scrambler',
          name: 'Warp Scrambler',
          category: 'module',
          slot: 'utility',
          base_value: 4500,
          size: 10,
        },
      ],
      type: 'items',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(catalogItemsHeader(stdout)).toContain('Slot');
  expect(stdout).toContain('utility');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain('Mining group:');
});

test('does not render catalog item Details for a non-catalog items list', () => {
  const rendered = renderStructuredResult(
    'get_mobile_base',
    {
      items: [structuredClone(catalogItemsMiningGroupFixture.items[0])],
      type: 'items',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Energy Crystal');
  expect(stdout).toContain('crystal');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain('Mining group:');
});

test('get_mobile_base prints structuredContent system when system is omitted', () => {
  const rendered = renderStructuredResult(
    'get_mobile_base',
    { structuredContent: { system: 'nested_system' } },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Mobile base location');
  expect(stdout).toContain('System: nested_system');
});

test('renders catalog facilities with maintenance_fuel and maintenance_inputs req. stock', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'bunker_fed_reactor',
          name: 'Bunker-Fed Reactor',
          category: 'infrastructure',
          level: 1,
          maintenance_fuel: 55,
          power_supply: 12,
          build_cost: 4000,
        },
        {
          id: 'storage_locker',
          name: 'Storage Locker',
          category: 'infrastructure',
          level: 1,
          maintenance_inputs: [
            { item_id: 'steel_plate', name: 'Steel Plate', quantity: 3 },
            { item_id: 'durasteel_plate', quantity: 2 },
          ],
          build_cost: 500,
        },
      ],
      message: 'Facilities: showing 2 of 2',
      page: 1,
      page_size: 20,
      total: 2,
      total_pages: 1,
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  const tableHeader = stdout
    .split('\n')
    .find((line) => line.includes('Name') && line.includes('ID') && line.includes('Level'));
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Facilities ===');
  expect(tableHeader).toBeDefined();
  expect(tableHeader).toContain('Req. stock');
  expect(stdout).toContain('Bunker-Fed Reactor');
  expect(stdout).toContain('55 fuel stock');
  expect(stdout).not.toContain('fuel/cycle');
  expect(stdout).toContain('Storage Locker');
  expect(stdout).toContain('3 Steel Plate');
  expect(stdout).toContain('2 durasteel_plate');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders catalog facilities maintenance_fuel 0 as 0 fuel stock', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'bunker_fed_reactor',
          name: 'Bunker-Fed Reactor',
          category: 'infrastructure',
          level: 1,
          maintenance_fuel: 0,
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('0 fuel stock');
});

test('renders catalog facility maintenance item without quantity as ? Steel Plate', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'storage_locker',
          name: 'Storage Locker',
          category: 'infrastructure',
          level: 1,
          maintenance_inputs: [{ item_id: 'steel_plate', name: 'Steel Plate' }],
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('? Steel Plate');
});

function facilityCatalogCell(stdout: string, rowNeedle: string, column: string): string | undefined {
  const lines = stdout.split('\n');
  const header = lines.find((line) => line.includes('|') && line.includes('Name') && line.includes('Level'));
  const row = lines.find((line) => line.includes('|') && line.includes(rowNeedle) && !line.includes('---'));
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

test('catalog facilities list prints yes only for player_station_only true and omits the column otherwise', () => {
  const mixed = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'seeded_breeding_assembly',
          name: 'Seeded Breeding Assembly',
          category: 'production',
          level: 1,
          player_station_only: true,
          build_materials: [{ item_id: 'steel_plate', quantity: 4500 }],
        },
        {
          id: 'storage_locker',
          name: 'Storage Locker',
          category: 'infrastructure',
          level: 1,
        },
        {
          id: 'ore_refinery',
          name: 'Ore Refinery',
          category: 'production',
          level: 2,
          player_station_only: false,
          build_materials: [{ name: 'Steel Plate', item_id: 'steel_plate', quantity: 2 }],
        },
      ],
    },
    options,
    context,
  );
  const mixedStdout = mixed.stdout.join('\n');
  expect(mixed.success).toBe(true);
  expect(facilityCatalogCell(mixedStdout, 'Seeded Breeding Assembly', 'Player station only')).toBe('yes');
  expect(facilityCatalogCell(mixedStdout, 'Storage Locker', 'Player station only')).toBe('');
  expect(facilityCatalogCell(mixedStdout, 'Ore Refinery', 'Player station only')).toBe('');
  expect(mixedStdout).not.toContain('Player station only: no');
  expect(mixedStdout).not.toContain('Build materials');
  expect(mixedStdout).not.toContain('pirate');
  expect(mixedStdout).not.toContain('Empire');
  expect(mixedStdout).not.toContain('cr');

  const none = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        { id: 'storage_locker', name: 'Storage Locker', category: 'infrastructure', level: 1 },
        {
          id: 'ore_refinery',
          name: 'Ore Refinery',
          category: 'production',
          level: 2,
          player_station_only: false,
        },
        { id: 'life_support', name: 'Life Support', category: 'infrastructure', level: 1, player_station_only: 1 },
      ],
    },
    options,
    context,
  );
  const noneStdout = none.stdout.join('\n');
  expect(none.success).toBe(true);
  expect(noneStdout).not.toContain('Player station only');
  expect(noneStdout).not.toContain('yes');
  expect(noneStdout).not.toContain('no');
});

test('a single catalog facility prints the player-station flag and the build bill', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'seeded_breeding_assembly',
          name: 'Seeded Breeding Assembly',
          category: 'production',
          level: 1,
          description: 'Breeds californium seed stock.',
          player_station_only: true,
          build_cost: 396000,
          build_materials: [
            { name: 'Steel Plate', item_id: 'steel_plate', quantity: 2 },
            { item_id: 'control_node', quantity: 0 },
          ],
        },
      ],
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(facilityCatalogCell(stdout, 'Seeded Breeding Assembly', 'Player station only')).toBe('yes');
  expect(stdout).toContain('Player station only: yes');
  expect(stdout).toContain('Build materials: 2x Steel Plate, 0x control_node');
  expect(stdout).not.toContain('steel_plate');
  expect(stdout).not.toContain('Player station only: no');
  expect(stdout).not.toContain('cr');
  expect(stdout).not.toContain('pirate');
  expect(stdout).not.toContain('Empire');
  expect(stdout.indexOf('=== Facilities ===')).toBeLessThan(stdout.indexOf('Player station only: yes'));
  expect(stdout.indexOf('Player station only: yes')).toBeLessThan(stdout.indexOf('Build materials:'));
});

test('catalog facilities list prints yes only for gate_only true and omits the column otherwise', () => {
  const mixed = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'ring_battery',
          name: 'Ring Battery',
          category: 'defense',
          level: 1,
          gate_only: true,
        },
        {
          id: 'storage_locker',
          name: 'Storage Locker',
          category: 'infrastructure',
          level: 1,
        },
        {
          id: 'ore_refinery',
          name: 'Ore Refinery',
          category: 'production',
          level: 2,
          gate_only: false,
        },
      ],
    },
    options,
    context,
  );
  const mixedStdout = mixed.stdout.join('\n');
  expect(mixed.success).toBe(true);
  expect(facilityCatalogCell(mixedStdout, 'Ring Battery', 'Gate only')).toBe('yes');
  expect(facilityCatalogCell(mixedStdout, 'Storage Locker', 'Gate only')).toBe('');
  expect(facilityCatalogCell(mixedStdout, 'Ore Refinery', 'Gate only')).toBe('');
  expect(mixedStdout).not.toContain('Gate only: no');
  expect(mixedStdout).not.toContain('Gate only: yes');
  expect(mixedStdout).not.toContain('Fold');
  expect(mixedStdout).not.toContain('upgrade line');

  const none = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        { id: 'storage_locker', name: 'Storage Locker', category: 'infrastructure', level: 1 },
        { id: 'ore_refinery', name: 'Ore Refinery', category: 'production', level: 2, gate_only: false },
        { id: 'life_support', name: 'Life Support', category: 'infrastructure', level: 1, gate_only: 1 },
      ],
    },
    options,
    context,
  );
  const noneStdout = none.stdout.join('\n');
  expect(none.success).toBe(true);
  expect(noneStdout).not.toContain('Gate only');
  expect(noneStdout).not.toContain('yes');
  expect(noneStdout).not.toContain('no');
});

test('a single catalog facility prints Gate only: yes only when the flag is true', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'ring_battery',
          name: 'Ring Battery',
          category: 'defense',
          level: 2,
          player_station_only: true,
          gate_only: true,
          fuel_input: true,
          build_materials: [{ name: 'Steel Plate', item_id: 'steel_plate', quantity: 2 }],
        },
      ],
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(facilityCatalogCell(stdout, 'Ring Battery', 'Gate only')).toBe('yes');
  expect(stdout).toContain('Gate only: yes');
  expect(stdout).not.toContain('Gate only: no');
  expect(stdout).not.toContain('Fold');
  expect(stdout).not.toContain('upgrade line');
  expect(stdout.indexOf('Fuel input: yes')).toBeLessThan(stdout.indexOf('Player station only: yes'));
  expect(stdout.indexOf('Player station only: yes')).toBeLessThan(stdout.indexOf('Gate only: yes'));
  expect(stdout.indexOf('Gate only: yes')).toBeLessThan(stdout.indexOf('Build materials:'));

  for (const flag of [false, undefined, 1, 'true'] as const) {
    const item: Record<string, unknown> = {
      id: 'storage_locker',
      name: 'Storage Locker',
      category: 'infrastructure',
      level: 1,
    };
    if (flag !== undefined) item.gate_only = flag;
    const omitted = renderStructuredResult('catalog', { type: 'facilities', items: [item] }, options, context);
    const omittedStdout = omitted.stdout.join('\n');
    expect(omitted.success).toBe(true);
    expect(omittedStdout).not.toContain('Gate only');
    expect(omittedStdout).not.toContain('yes');
    expect(omittedStdout).not.toContain('no');
  }
});

test('a single catalog facility omits the flag and the bill when those keys are absent', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'storage_locker',
          name: 'Storage Locker',
          category: 'infrastructure',
          level: 1,
        },
      ],
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('Player station only');
  expect(stdout).not.toContain('Build materials');
  expect(stdout).not.toContain('yes');
  expect(stdout).not.toContain('no');
});

test('a single catalog facility prints Artillery hit chance for a finite number including 0', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'bombardment_battery',
          name: 'Bombardment Battery',
          category: 'defense',
          level: 1,
          artillery_hit_chance: 0,
        },
      ],
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Artillery hit chance: 0');
  expect(stdout).not.toContain('%');
  expect(stdout).not.toContain('shell');
  expect(stdout).not.toContain('Damage');
  expect(stdout.indexOf('=== Facilities ===')).toBeLessThan(stdout.indexOf('Artillery hit chance: 0'));

  const fraction = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'heavy_bombardment_battery',
          name: 'Heavy Bombardment Battery',
          category: 'defense',
          level: 2,
          artillery_hit_chance: 12.5,
        },
      ],
    },
    options,
    context,
  );
  expect(fraction.stdout.join('\n')).toContain('Artillery hit chance: 12.5');
});

test('a single catalog facility omits Artillery hit chance when the key is absent or not a finite number', () => {
  for (const artilleryHitChance of [undefined, '40', null, true, Number.POSITIVE_INFINITY, Number.NaN, 1n] as const) {
    const item: Record<string, unknown> = {
      id: 'ore_refinery',
      name: 'Ore Refinery',
      category: 'production',
      level: 2,
    };
    if (artilleryHitChance !== undefined) item.artillery_hit_chance = artilleryHitChance;
    const rendered = renderStructuredResult('catalog', { type: 'facilities', items: [item] }, options, context);
    const stdout = rendered.stdout.join('\n');
    expect(rendered.success).toBe(true);
    expect(stdout).not.toContain('Artillery hit chance');
    expect(stdout).not.toContain('battery');
    expect(stdout).not.toContain('shell');
    expect(stdout).not.toContain('Damage');
  }
});

test('catalog facilities print a sent station role and tier and do not copy level', () => {
  const mixed = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'foundry_line',
          name: 'Foundry Line',
          category: 'production',
          level: 3,
          required_station_role: ' foundry ',
          required_station_tier: 0,
          fuel_input: true,
          build_materials: [{ name: 'Steel Plate', item_id: 'steel_plate', quantity: 2 }],
        },
        {
          id: 'storage_locker',
          name: 'Storage Locker',
          category: 'infrastructure',
          level: 1,
        },
        {
          id: 'ore_refinery',
          name: 'Ore Refinery',
          category: 'production',
          level: 2,
          required_station_role: '   ',
          required_station_tier: '2',
          fuel_input: false,
        },
      ],
    },
    options,
    context,
  );
  const stdout = mixed.stdout.join('\n');
  expect(mixed.success).toBe(true);
  expect(facilityCatalogCell(stdout, 'Foundry Line', 'Level')).toBe('3');
  expect(facilityCatalogCell(stdout, 'Foundry Line', 'Station role')).toBe('foundry');
  expect(facilityCatalogCell(stdout, 'Foundry Line', 'Station tier')).toBe('0');
  expect(stdout).toContain(' foundry ');
  expect(facilityCatalogCell(stdout, 'Storage Locker', 'Station role')).toBe('');
  expect(facilityCatalogCell(stdout, 'Storage Locker', 'Station tier')).toBe('');
  expect(facilityCatalogCell(stdout, 'Storage Locker', 'Level')).toBe('1');
  expect(facilityCatalogCell(stdout, 'Ore Refinery', 'Station role')).toBe('');
  expect(facilityCatalogCell(stdout, 'Ore Refinery', 'Station tier')).toBe('');
  expect(facilityCatalogCell(stdout, 'Ore Refinery', 'Level')).toBe('2');
  expect(stdout).not.toContain('Station role:');
  expect(stdout).not.toContain('Station tier:');
  expect(stdout).not.toContain('Fuel input');
  expect(stdout).not.toContain('Build materials');
  expect(stdout).not.toContain('tank');
  expect(stdout).not.toContain('bunker');

  const bare = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        { id: 'storage_locker', name: 'Storage Locker', category: 'infrastructure', level: 1, fuel_input: false },
        {
          id: 'ore_refinery',
          name: 'Ore Refinery',
          category: 'production',
          level: 2,
          required_station_tier: Number.POSITIVE_INFINITY,
        },
      ],
    },
    options,
    context,
  );
  const bareStdout = bare.stdout.join('\n');
  const bareHeader = bareStdout
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Name') && line.includes('Level'));
  expect(bareHeader).toBeDefined();
  expect(bareHeader).not.toContain('Station role');
  expect(bareHeader).not.toContain('Station tier');
  expect(bareStdout).not.toContain('Fuel input');
  expect(bareStdout).not.toContain('Infinity');
});

test('a single catalog facility prints role, tier, fuel input, and the build bill', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'foundry_line',
          name: 'Foundry Line',
          category: 'production',
          level: 4,
          tier: 9,
          required_station_role: ' foundry ',
          required_station_tier: -0,
          fuel_input: true,
          build_materials: [
            { name: 'Steel Plate', item_id: 'steel_plate', quantity: 2 },
            { item_id: 'control_node', quantity: 0 },
          ],
        },
      ],
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(facilityCatalogCell(stdout, 'Foundry Line', 'Level')).toBe('4');
  expect(facilityCatalogCell(stdout, 'Foundry Line', 'Station role')).toBe('foundry');
  expect(facilityCatalogCell(stdout, 'Foundry Line', 'Station tier')).toBe('0');
  expect(stdout).toContain('Station role:  foundry ');
  expect(stdout).toContain('Station tier: 0');
  expect(stdout).toContain('Fuel input: yes');
  expect(stdout).toContain('Build materials: 2x Steel Plate, 0x control_node');
  expect(stdout).not.toContain('Station tier: 4');
  expect(stdout).not.toContain('Station tier: 9');
  expect(stdout).not.toContain('Tier: 9');
  expect(stdout).not.toContain('steel_plate');
  expect(stdout).not.toContain('tank');
  expect(stdout).not.toContain('bunker');
  expect(stdout.indexOf('Station role:')).toBeLessThan(stdout.indexOf('Station tier:'));
  expect(stdout.indexOf('Station tier:')).toBeLessThan(stdout.indexOf('Fuel input:'));
  expect(stdout.indexOf('Fuel input:')).toBeLessThan(stdout.indexOf('Build materials:'));

  for (const entry of [
    { required_station_role: '', required_station_tier: '2', fuel_input: false },
    { required_station_role: '   ', required_station_tier: Number.NaN, fuel_input: 1 },
    { required_station_role: 1, required_station_tier: true, fuel_input: 'true' },
    { required_station_tier: Number.POSITIVE_INFINITY },
    { required_station_tier: 1n },
    {},
  ]) {
    const omitted = renderStructuredResult(
      'catalog',
      {
        type: 'facilities',
        items: [
          {
            id: 'storage_locker',
            name: 'Storage Locker',
            category: 'infrastructure',
            level: 2,
            ...entry,
          },
        ],
      },
      options,
      context,
    );
    const omittedStdout = omitted.stdout.join('\n');
    expect(omitted.success).toBe(true);
    expect(omittedStdout).not.toContain('Station role');
    expect(omittedStdout).not.toContain('Station tier');
    expect(omittedStdout).not.toContain('Fuel input');
    expect(omittedStdout).not.toContain('yes');
    expect(omittedStdout).not.toContain('tank');
    expect(omittedStdout).not.toContain('bunker');
    expect(facilityCatalogCell(omittedStdout, 'Storage Locker', 'Level')).toBe('2');
  }
});

test('a facilities list does not print Artillery hit chance for one battery among other facilities', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'bombardment_battery',
          name: 'Bombardment Battery',
          category: 'defense',
          level: 1,
          artillery_hit_chance: 37,
        },
        { id: 'ore_refinery', name: 'Ore Refinery', category: 'production', level: 2 },
      ],
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Ore Refinery');
  expect(stdout).not.toContain('Artillery hit chance');
  expect(stdout).not.toContain('37');
  expect(stdout).not.toContain('shell');
});

test('renders catalog facilities power_supply 0 as 0 supply', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      type: 'facilities',
      items: [
        {
          id: 'bunker_fed_reactor',
          name: 'Bunker-Fed Reactor',
          category: 'infrastructure',
          level: 1,
          power_supply: 0,
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('0 supply');
});

function catalogSkillsHeader(stdout: string): string | undefined {
  return stdout.split('\n').find((line) => line.includes('Name') && line.includes('ID') && line.includes('Max'));
}

const workshopSkillSentence = "Facility jobs run at the facility's tier speed and ignore skill.";

test('renders catalog skills list without Details or full descriptions', () => {
  const rendered = renderStructuredResult('catalog', structuredClone(catalogSkillsFixture), options, context);
  const stdout = rendered.stdout.join('\n');
  const header = catalogSkillsHeader(stdout);

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Skills ===');
  expect(header).toBeDefined();
  expect(header).toContain('Name');
  expect(header).toContain('ID');
  expect(header).toContain('Category');
  expect(header).toContain('Max');
  expect(header).toContain('Empire');
  expect(stdout).toContain('Crafting');
  expect(stdout).toContain('crafting');
  expect(stdout).toContain('Mining');
  expect(stdout).toContain('mining');
  expect(stdout).toContain('Solarian Doctrine');
  expect(stdout).toContain('solarian_doctrine');
  expect(stdout).toContain('solarian');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain(workshopSkillSentence);
  expect(stdout).not.toContain('Bonuses:');
  expect(stdout).not.toContain('=== Response ===');
});

test('omits catalog skill Empire column when no row has empire_restriction', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Industry',
          description: 'Manufacturing expertise.',
          id: 'crafting',
          max_level: 100,
          name: 'Crafting',
          xp_per_level: [60, 165],
        },
        {
          category: 'Industry',
          description: 'Ore extraction.',
          id: 'mining',
          max_level: 100,
          name: 'Mining',
          xp_per_level: [60, 165],
        },
      ],
      type: 'skills',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(catalogSkillsHeader(stdout)).not.toContain('Empire');
  expect(stdout).not.toContain('Details');
});

test('renders catalog skill Details with the full untruncated description for a one-row list', () => {
  const rendered = renderStructuredResult('catalog', structuredClone(catalogSkillsOneFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Skills ===');
  expect(stdout).toContain('Details');
  expect(stdout.indexOf('=== Skills ===')).toBeLessThan(stdout.indexOf('Details'));
  expect(stdout).toContain(workshopSkillSentence);
  expect(stdout).toContain(
    "Material processing and refinement. Your higher of Refining and Crafting sets Station Workshop speed: x1 at level 0 up to x5 at level 100. Facility jobs run at the facility's tier speed and ignore skill.",
  );
  expect(stdout).toContain('Training: Refine ores, process gases, or refine ice at a station.');
  expect(stdout).not.toContain('Bonuses:');
  expect(stdout).not.toContain('Category:');
  expect(stdout).not.toContain('Max level:');
  expect(stdout).not.toContain('xp_per_level');
  expect(stdout).not.toContain('Size');
  expect(stdout).not.toContain('Base value');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders catalog skill Bonuses without a percent sign on a one-row list', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          bonus_per_level: { miningYield: 1 },
          category: 'Industry',
          description: 'Ore extraction and resource harvesting.',
          id: 'mining',
          max_level: 100,
          name: 'Mining',
          training_source: 'Mine at asteroid belts, ice fields, or gas clouds.',
          xp_per_level: [60, 165],
        },
      ],
      type: 'skills',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Details');
  expect(stdout).toContain('Bonuses: miningYield 1');
  expect(stdout).not.toContain('%');
  expect(stdout).not.toContain('Bonuses: none');
});

test('renders catalog skill Empire in Details when empire_restriction is set', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          bonus_per_level: { accuracy: 1 },
          category: 'Empire',
          description: 'Solarian scientific discipline.',
          empire_restriction: 'solarian',
          id: 'solarian_doctrine',
          max_level: 100,
          name: 'Solarian Doctrine',
          training_source: 'Earned by completing Solarian empire missions (Solarian empire only).',
          xp_per_level: [60, 165],
        },
      ],
      type: 'skills',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(catalogSkillsHeader(stdout)).toContain('Empire');
  expect(stdout).toContain('Details');
  expect(stdout).toContain('Empire: solarian');
  expect(stdout).toContain('Bonuses: accuracy 1');
});

test('renders empty catalog skills as Skills (None) instead of Response fallback', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [],
      message: 'Skills: showing 0 of 0',
      page: 1,
      page_size: 20,
      total: 0,
      total_pages: 0,
      type: 'skills',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Skills ===');
  expect(stdout).toContain('(None)');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('=== Items ===');
});

test('renders catalog skills even when recipes is an empty array', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      ...structuredClone(catalogSkillsFixture),
      recipes: [],
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Skills ===');
  expect(stdout).toContain('Crafting');
  expect(stdout).not.toContain('=== Recipes ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('does not treat catalog items as skills', () => {
  const rendered = renderStructuredResult('catalog', structuredClone(catalogItemsFixture), options, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Items ===');
  expect(stdout).not.toContain('=== Skills ===');
});

test('renders catalog recipe items with recipe availability', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Components',
          crafting_time: 6.75,
          facility_only: true,
          id: 'assemble_nimh_power_cell',
          inputs: [{ item_id: 'nickel_billet', quantity: 3 }],
          name: 'Assemble NiMH Power Cell',
          outputs: [{ item_id: 'power_cell', quantity: 1 }],
        },
        {
          category: 'Components',
          crafting_time: 6.75,
          id: 'build_power_cell',
          inputs: [{ item_id: 'energy_crystal', quantity: 3 }],
          name: 'Build Power Cell',
          outputs: [{ item_id: 'power_cell', quantity: 1 }],
        },
      ],
      message: 'Recipes matching "power_cell": showing 2 of 2.',
      page: 1,
      page_size: 20,
      total: 2,
      total_pages: 1,
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Recipes ===');
  expect(stdout).toContain('Use');
  expect(stdout).toContain('facility only');
  expect(stdout).toContain('craftable');
});

test('renders type=recipes items with produced_by_facility_ids and does not merge recipes', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Smelting',
          crafting_time: 4,
          facility_only: true,
          id: 'lost_smelt',
          inputs: [{ item_id: 'ore_iron', quantity: 2 }],
          name: 'Lost Smelt',
          outputs: [{ item_id: 'iron_ingot', quantity: 1 }],
          produced_by_facility_ids: [],
        },
        {
          category: 'Smelting',
          crafting_time: 3,
          facility_only: false,
          id: 'smelt_iron',
          inputs: [{ item_id: 'ore_iron', quantity: 4 }],
          name: 'Smelt Iron',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          produced_by_facility_ids: ['ore_refinery'],
        },
      ],
      message: 'Recipes: showing 2 of 2',
      page: 1,
      page_size: 20,
      recipes: [{ category: 'Cooking', id: 'decoy_recipe', name: 'Decoy Recipe' }],
      total: 2,
      total_pages: 1,
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Recipes ===');
  expect(stdout).toContain('Use');
  expect(stdout).toContain('Lost Smelt');
  expect(stdout).toContain('Smelt Iron');
  expect(stdout).toContain('no venue');
  expect(stdout).toContain('craftable');
  expect(stdout).not.toContain('Decoy Recipe');
  expect(stdout).not.toContain('ore_refinery');
  expect(stdout).not.toContain('Hand-craftable');
  expect(stdout).not.toContain('Produced by');
  expect(stdout).not.toContain('facility only');
});

test('renders type=recipes items when recipes is an empty array', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Smelting',
          crafting_time: 3,
          facility_only: false,
          id: 'smelt_iron',
          inputs: [{ item_id: 'ore_iron', quantity: 4 }],
          name: 'Smelt Iron',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          produced_by_facility_ids: ['ore_refinery'],
        },
      ],
      recipes: [],
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Smelt Iron');
  expect(stdout).toContain('craftable');
  expect(stdout).toContain('Produced by: ore_refinery');
  expect(stdout).not.toContain('Hand-craftable');
  expect(stdout).not.toContain('(None)');
});

test('renders paginated Ship Passive category as ship passive without facility_only', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Ship Passive',
          crafting_time: 0,
          id: 'passive_refine_iron_ore',
          inputs: [{ item_id: 'iron_ore', quantity: 10 }],
          name: 'Passive Iron Refining',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
        },
      ],
      message: 'Recipes: showing 1 of 1',
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Recipes ===');
  expect(stdout).toContain('ship passive');
  expect(stdout).not.toContain('craftable');
});

test('prints Produced by for a single catalog recipe with produced_by_facilities', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      recipes: [
        {
          category: 'refining',
          crafting_time: 3,
          id: 'refine_iron_plates',
          inputs: [{ item_id: 'ore_iron', quantity: 4 }],
          name: 'Refine Iron Plates',
          outputs: [{ item_id: 'iron_plate', quantity: 2 }],
        },
      ],
      produced_by_facilities: [{ definition_id: 'packager', name: 'Packager', level: 1 }],
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Recipes ===');
  expect(stdout).toContain('Produced by: Packager (packager, L1)');
});

test('omits Produced by when catalog recipes page has more than one recipe', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      recipes: [
        {
          category: 'refining',
          crafting_time: 3,
          id: 'refine_iron_plates',
          inputs: [{ item_id: 'ore_iron', quantity: 4 }],
          name: 'Refine Iron Plates',
          outputs: [{ item_id: 'iron_plate', quantity: 2 }],
        },
        {
          category: 'Components',
          crafting_time: 6.75,
          id: 'build_power_cell',
          inputs: [{ item_id: 'energy_crystal', quantity: 3 }],
          name: 'Build Power Cell',
          outputs: [{ item_id: 'power_cell', quantity: 1 }],
        },
      ],
      produced_by_facilities: [{ definition_id: 'packager', name: 'Packager', level: 1 }],
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Recipes ===');
  expect(stdout).not.toContain('Produced by:');
});

test('omits Produced by for a single ship-passive catalog recipe', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      recipes: [
        {
          category: 'Ship Passive',
          crafting_time: 0,
          id: 'passive_refine_iron_ore',
          inputs: [{ item_id: 'iron_ore', quantity: 10 }],
          name: 'Passive Iron Refining',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
        },
      ],
      produced_by_facilities: [{ definition_id: 'ore_refinery', name: 'Frontier Smelter', level: 3 }],
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('ship passive');
  expect(stdout).not.toContain('Produced by:');
});

test('prints Produced by from produced_by_facility_ids when facilities do not format', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Smelting',
          crafting_time: 3,
          facility_only: false,
          id: 'smelt_iron',
          inputs: [{ item_id: 'ore_iron', quantity: 4 }],
          name: 'Smelt Iron',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          produced_by_facility_ids: ['ore_refinery', ''],
        },
      ],
      produced_by_facilities: [{ definition_id: '', name: 'Blank Id' }],
      recipes: [],
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('craftable');
  expect(stdout).toContain('Produced by: ore_refinery');
  expect(stdout).not.toContain('Blank Id');
  expect(stdout).not.toContain('Hand-craftable');
});

test('prefers produced_by_facilities over produced_by_facility_ids for one catalog recipe', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Smelting',
          crafting_time: 3,
          facility_only: true,
          id: 'smelt_iron',
          inputs: [{ item_id: 'ore_iron', quantity: 4 }],
          name: 'Smelt Iron',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          produced_by_facility_ids: ['ore_refinery'],
        },
      ],
      produced_by_facilities: [{ definition_id: 'packager', name: 'Packager', level: 1 }],
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('facility only');
  expect(stdout).toContain('Produced by: Packager (packager, L1)');
  expect(stdout).not.toContain('ore_refinery');
});

test('omits Produced by for facility_only true with an empty id list', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Smelting',
          crafting_time: 4,
          facility_only: true,
          id: 'lost_smelt',
          inputs: [{ item_id: 'ore_iron', quantity: 2 }],
          name: 'Lost Smelt',
          outputs: [{ item_id: 'iron_ingot', quantity: 1 }],
          produced_by_facility_ids: [],
        },
      ],
      produced_by_facilities: [{ definition_id: 'packager', name: 'Packager', level: 1 }],
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('no venue');
  expect(stdout).not.toContain('Produced by:');
  expect(stdout).not.toContain('Hand-craftable');
});

test('omits Produced by for a ship passive recipe that lists facility ids', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Ship Passive',
          crafting_time: 0,
          id: 'passive_refine_iron_ore',
          inputs: [{ item_id: 'iron_ore', quantity: 10 }],
          name: 'Passive Iron Refining',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          produced_by_facility_ids: ['ore_refinery'],
        },
      ],
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('ship passive');
  expect(stdout).not.toContain('Produced by:');
  expect(stdout).not.toContain('ore_refinery');
});

test('omits Produced by when produced_by_facility_ids has no non-empty id', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      recipes: [
        {
          category: 'Smelting',
          crafting_time: 3,
          facility_only: false,
          id: 'smelt_iron',
          inputs: [{ item_id: 'ore_iron', quantity: 4 }],
          name: 'Smelt Iron',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          produced_by_facility_ids: [''],
        },
      ],
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('craftable');
  expect(stdout).not.toContain('Produced by:');
});

test('omits Produced by for a single no-venue catalog recipe', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      recipes: [
        {
          category: 'refining',
          crafting_time: 1,
          hand_craftable: false,
          id: 'lost_recipe',
          inputs: [{ item_id: 'ore_iron', quantity: 1 }],
          name: 'Lost Recipe',
          outputs: [{ item_id: 'iron_plate', quantity: 1 }],
          produced_by_facility_ids: [],
        },
      ],
      produced_by_facilities: [{ definition_id: 'packager', name: 'Packager', level: 1 }],
      type: 'recipes',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('no venue');
  expect(stdout).not.toContain('Produced by:');
});

function recipeTableCell(stdout: string, title: string, rowNeedle: string, column: string): string | undefined {
  const lines = stdout.split('\n');
  const titleIndex = lines.findIndex((line) => line.includes(`=== ${title} ===`));
  if (titleIndex < 0) return undefined;
  const section = lines.slice(titleIndex + 1);
  const nextTitle = section.findIndex((line) => line.includes('=== ') && line.includes(' ==='));
  const block = nextTitle < 0 ? section : section.slice(0, nextTitle);
  const header = block.find((line) => line.includes('|') && line.includes('Name') && line.includes('Use'));
  const row = block.find((line) => line.includes('|') && line.includes(rowNeedle) && !line.includes('---'));
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

function recipeTableHeader(stdout: string, title: string): string | undefined {
  const lines = stdout.split('\n');
  const titleIndex = lines.findIndex((line) => line.includes(`=== ${title} ===`));
  if (titleIndex < 0) return undefined;
  return lines
    .slice(titleIndex + 1)
    .find((line) => line.includes('|') && line.includes('Name') && line.includes('Use'));
}

test('catalog recipe rows print a sent station role, tier, and positive tank fuel', () => {
  const mixed = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Ship Passive',
          fuel_output: 3,
          id: 'synth_fuel',
          inputs: [{ item_id: 'gas', quantity: 1 }],
          level: 4,
          name: 'Synth Fuel',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          required_station_role: ' foundry ',
          required_station_tier: 0,
          tier: 9,
        },
        {
          category: 'Smelting',
          facility_only: false,
          id: 'cargo_plate',
          inputs: [{ item_id: 'ore_iron', quantity: 1 }],
          level: 2,
          name: 'Cargo Plate',
          outputs: [{ item_id: 'iron_plate', quantity: 1 }],
        },
        {
          category: 'Smelting',
          facility_only: true,
          fuel_output: 0,
          id: 'blank_role',
          inputs: [{ item_id: 'ore_iron', quantity: 1 }],
          level: 8,
          name: 'Blank Role',
          outputs: [{ item_id: 'iron_plate', quantity: 1 }],
          required_station_role: '   ',
          required_station_tier: '2',
        },
      ],
      type: 'recipes',
    },
    options,
    context,
  );
  const stdout = mixed.stdout.join('\n');
  const header = recipeTableHeader(stdout, 'Recipes');
  expect(mixed.success).toBe(true);
  expect(header).toBeDefined();
  expect(header?.indexOf('Station role')).toBeGreaterThan(header?.indexOf('Category') ?? -1);
  expect(header?.indexOf('Station tier')).toBeGreaterThan(header?.indexOf('Station role') ?? -1);
  expect(header?.indexOf('Fuel output')).toBeGreaterThan(header?.indexOf('Outputs') ?? -1);
  expect(header?.indexOf('Use')).toBeGreaterThan(header?.indexOf('Fuel output') ?? -1);
  expect(recipeTableCell(stdout, 'Recipes', 'Synth Fuel', 'Station role')).toBe('foundry');
  expect(recipeTableCell(stdout, 'Recipes', 'Synth Fuel', 'Station tier')).toBe('0');
  expect(recipeTableCell(stdout, 'Recipes', 'Synth Fuel', 'Fuel output')).toBe('3');
  expect(recipeTableCell(stdout, 'Recipes', 'Synth Fuel', 'Outputs')).toBe('2x iron_ingot');
  expect(stdout).toContain(' foundry ');
  expect(recipeTableCell(stdout, 'Recipes', 'Cargo Plate', 'Station role')).toBe('');
  expect(recipeTableCell(stdout, 'Recipes', 'Cargo Plate', 'Station tier')).toBe('');
  expect(recipeTableCell(stdout, 'Recipes', 'Cargo Plate', 'Fuel output')).toBe('');
  expect(recipeTableCell(stdout, 'Recipes', 'Cargo Plate', 'Outputs')).toBe('1x iron_plate');
  expect(recipeTableCell(stdout, 'Recipes', 'Blank Role', 'Station role')).toBe('');
  expect(recipeTableCell(stdout, 'Recipes', 'Blank Role', 'Station tier')).toBe('');
  expect(recipeTableCell(stdout, 'Recipes', 'Blank Role', 'Fuel output')).toBe('');
  expect(stdout).not.toContain('Station tier: 4');
  expect(stdout).not.toContain('Station tier: 9');
  expect(stdout).not.toContain('Station tier: 8');
  expect(stdout).not.toContain('Station tier: 2');
  expect(stdout).not.toContain('package');
  expect(stdout).not.toContain('100');
  expect(stdout).not.toContain('tank');
  expect(stdout).not.toContain('=== Response ===');

  const bare = renderStructuredResult(
    'catalog',
    {
      recipes: [
        {
          category: 'Smelting',
          fuel_output: 0,
          id: 'plain_plate',
          inputs: [{ item_id: 'ore_iron', quantity: 1 }],
          level: 5,
          name: 'Plain Plate',
          outputs: [{ item_id: 'iron_plate', quantity: 1 }],
          required_station_role: '',
          required_station_tier: Number.NaN,
        },
      ],
      type: 'recipes',
    },
    options,
    context,
  );
  const bareStdout = bare.stdout.join('\n');
  const bareHeader = recipeTableHeader(bareStdout, 'Recipes');
  expect(bare.success).toBe(true);
  expect(bareHeader).toBeDefined();
  expect(bareHeader).not.toContain('Station role');
  expect(bareHeader).not.toContain('Station tier');
  expect(bareHeader).not.toContain('Fuel output');
  expect(bareStdout).not.toContain('Fuel output');
  expect(recipeTableCell(bareStdout, 'Recipes', 'Plain Plate', 'Use')).toBe('craftable');
  expect(bareStdout).not.toContain(' 0');
  expect(bareStdout).not.toContain('package');
  expect(bareStdout).not.toContain('100');

  const tierOnly = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Smelting',
          id: 'tier_line',
          inputs: [{ item_id: 'ore_iron', quantity: 1 }],
          level: 3,
          name: 'Tier Line',
          outputs: [{ item_id: 'iron_plate', quantity: 1 }],
          required_station_tier: 1,
        },
      ],
      type: 'recipes',
    },
    options,
    context,
  );
  const tierStdout = tierOnly.stdout.join('\n');
  const tierHeader = recipeTableHeader(tierStdout, 'Recipes');
  expect(tierOnly.success).toBe(true);
  expect(tierHeader).not.toContain('Station role');
  expect(tierHeader).toContain('Station tier');
  expect(tierHeader).not.toContain('Fuel output');
  expect(recipeTableCell(tierStdout, 'Recipes', 'Tier Line', 'Station tier')).toBe('1');
  expect(tierStdout).not.toContain('Station tier: 3');

  const fuelOnly = renderStructuredResult(
    'catalog',
    {
      items: [
        {
          category: 'Ship Passive',
          fuel_output: 1.5,
          id: 'fractional_fuel',
          inputs: [{ item_id: 'gas', quantity: 1 }],
          name: 'Fractional Fuel',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
        },
        {
          category: 'Ship Passive',
          fuel_output: 0,
          id: 'zero_fuel',
          inputs: [{ item_id: 'gas', quantity: 1 }],
          name: 'Zero Fuel',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
        },
      ],
      type: 'recipes',
    },
    options,
    context,
  );
  const fuelStdout = fuelOnly.stdout.join('\n');
  const fuelHeader = recipeTableHeader(fuelStdout, 'Recipes');
  expect(fuelOnly.success).toBe(true);
  expect(fuelHeader).not.toContain('Station role');
  expect(fuelHeader).not.toContain('Station tier');
  expect(fuelHeader).toContain('Fuel output');
  expect(recipeTableCell(fuelStdout, 'Recipes', 'Fractional Fuel', 'Fuel output')).toBe('1.5');
  expect(recipeTableCell(fuelStdout, 'Recipes', 'Fractional Fuel', 'Outputs')).toBe('2x iron_ingot');
  expect(recipeTableCell(fuelStdout, 'Recipes', 'Zero Fuel', 'Fuel output')).toBe('');
  expect(recipeTableCell(fuelStdout, 'Recipes', 'Zero Fuel', 'Outputs')).toBe('2x iron_ingot');
});

test('catalog recipe rows omit a blank role, a non-finite tier, and fuel that is not a positive finite number', () => {
  for (const entry of [
    { required_station_role: '', required_station_tier: '2', fuel_output: 0 },
    { required_station_role: '   ', required_station_tier: Number.NaN, fuel_output: -1 },
    { required_station_role: 1, required_station_tier: true, fuel_output: '4' },
    { required_station_tier: Number.POSITIVE_INFINITY, fuel_output: Number.POSITIVE_INFINITY },
    { required_station_tier: 1n, fuel_output: 0n },
    { fuel_output: -0 },
    { level: 6 },
    {},
  ]) {
    const rendered = renderStructuredResult(
      'catalog',
      {
        items: [
          {
            category: 'Smelting',
            id: 'plain_plate',
            inputs: [{ item_id: 'ore_iron', quantity: 1 }],
            name: 'Plain Plate',
            outputs: [{ item_id: 'iron_plate', quantity: 1 }],
            ...entry,
          },
        ],
        type: 'recipes',
      },
      options,
      context,
    );
    const stdout = rendered.stdout.join('\n');
    const header = recipeTableHeader(stdout, 'Recipes');
    expect(rendered.success).toBe(true);
    expect(header).toBeDefined();
    expect(header).not.toContain('Station role');
    expect(header).not.toContain('Station tier');
    expect(header).not.toContain('Fuel output');
    expect(stdout).not.toContain('Fuel output');
    expect(stdout).not.toContain('package');
    expect(stdout).not.toContain('100');
    expect(recipeTableCell(stdout, 'Recipes', 'Plain Plate', 'Outputs')).toBe('1x iron_plate');
  }
});

test('catalog ship passive recipes print a sent station role, tier, and positive tank fuel', () => {
  const rendered = renderStructuredResult(
    'catalog',
    {
      items: [{ id: 'fuel_skiff', name: 'Fuel Skiff', class: 'Industrial', tier: 4 }],
      passive_recipe_details: [
        {
          category: 'Ship Passive',
          fuel_output: 4,
          id: 'synth_fuel',
          inputs: [{ item_id: 'gas', quantity: 1 }],
          level: 7,
          name: 'Synth Fuel',
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          required_station_role: 'foundry',
          required_station_tier: 2,
        },
        {
          category: 'Ship Passive',
          fuel_output: 0,
          id: 'cargo_pass',
          inputs: [{ item_id: 'ore_iron', quantity: 1 }],
          name: 'Cargo Pass',
          outputs: [{ item_id: 'iron_ingot', quantity: 1 }],
        },
      ],
      type: 'ships',
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  const shipHeader = stdout
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Name') && line.includes('Class'));
  const header = recipeTableHeader(stdout, 'Passive Recipes');
  expect(rendered.success).toBe(true);
  expect(shipHeader).toBeDefined();
  expect(shipHeader).not.toContain('Station role');
  expect(shipHeader).not.toContain('Fuel output');
  expect(header).toContain('Station role');
  expect(header).toContain('Station tier');
  expect(header).toContain('Fuel output');
  expect(recipeTableCell(stdout, 'Passive Recipes', 'Synth Fuel', 'Station role')).toBe('foundry');
  expect(recipeTableCell(stdout, 'Passive Recipes', 'Synth Fuel', 'Station tier')).toBe('2');
  expect(recipeTableCell(stdout, 'Passive Recipes', 'Synth Fuel', 'Fuel output')).toBe('4');
  expect(recipeTableCell(stdout, 'Passive Recipes', 'Synth Fuel', 'Use')).toBe('ship passive');
  expect(recipeTableCell(stdout, 'Passive Recipes', 'Cargo Pass', 'Station role')).toBe('');
  expect(recipeTableCell(stdout, 'Passive Recipes', 'Cargo Pass', 'Station tier')).toBe('');
  expect(recipeTableCell(stdout, 'Passive Recipes', 'Cargo Pass', 'Fuel output')).toBe('');
  expect(stdout).not.toContain('Station tier: 7');
  expect(stdout).not.toContain('Station tier: 4');
  expect(stdout).not.toContain('package');
  expect(stdout).not.toContain('100');
  expect(stdout).not.toContain('tank');
});

test('renders craft dry-run details without raw response fallback', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        cost: {
          inputs: [
            { item_id: 'circuit_board', name: 'Circuit Board', quantity: 2 },
            { item_id: 'energy_crystal', name: 'Energy Crystal', quantity: 3 },
          ],
        },
        dry_run: true,
        effective_time_per_run: 3.5,
        est_completion_tick: 1131729,
        facility_id: 'workshop:player:station',
        have_credits: true,
        have_inputs: true,
        mode: 'craft',
        produces: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 1 }],
        recipe: 'Build Power Cell',
        runs: 1,
        venue: 'Station Workshop',
        venue_type: 'workshop',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Quote ===');
  expect(stdout).toContain('Recipe: Build Power Cell');
  expect(stdout).toContain('Runs: 1');
  expect(stdout).toContain('Venue: Station Workshop');
  expect(stdout).toContain('Output: 1x Power Cell');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders a craft venue with only venue set', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        dry_run: true,
        recipe: 'Build Power Cell',
        venue: 'Station Workshop',
        facility_id: 'workshop:player:station',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Venue: Station Workshop\n');
});

test('craft venue prints venue_type when venue is omitted', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        dry_run: true,
        recipe: 'Build Power Cell',
        venue_type: 'workshop',
        facility_id: 'workshop:player:station',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Venue: workshop\n');
});

test('renders dry-run route previews for craft cancellation payloads', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      dry_run: true,
      command: 'craft',
      method: 'POST',
      url: 'https://game.spacemolt.com/api/v2/spacemolt/craft',
      payload: { job_id: 'craft-job-1' },
      server_request_sent: false,
      notes: ['No mutation was sent. This is a client-side route and payload preview.'],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Dry Run: craft ===');
  expect(stdout).toContain('POST https://game.spacemolt.com/api/v2/spacemolt/craft');
  expect(stdout).toContain('Payload: {"job_id":"craft-job-1"}');
  expect(stdout).toContain('No request was sent.');
  expect(stdout).not.toContain('=== Craft Quote ===');
});

test('dry-run route preview prints each notes line', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      dry_run: true,
      command: 'craft',
      method: 'POST',
      url: 'https://game.spacemolt.com/api/v2/spacemolt/craft',
      payload: { job_id: 'craft-job-1' },
      server_request_sent: false,
      notes: ['No mutation was sent. This is a client-side route and payload preview.'],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('- No mutation was sent. This is a client-side route and payload preview.');
});

test('dry-run route preview payload line keeps integers above 2^53', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      dry_run: true,
      command: 'craft',
      method: 'POST',
      url: 'https://game.spacemolt.com/api/v2/spacemolt/craft',
      payload: { job_id: 'craft-job-1', base_reward: 9007199254740993n },
      server_request_sent: false,
      notes: ['No mutation was sent. This is a client-side route and payload preview.'],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Dry Run: craft ===');
  expect(stdout).toContain('Payload: {"job_id":"craft-job-1","base_reward":9007199254740993}');
  expect(stdout).not.toContain('9007199254740992');
});

test('renders queued craft details with job id and output', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'job',
        effective_time_per_run: 3.5,
        escrowed: {
          inputs: [{ item_id: 'circuit_board', name: 'Circuit Board', quantity: 2 }],
        },
        est_completion_tick: 1131729,
        facility_id: 'workshop:player:station',
        job_id: 'craft-job-1',
        mode: 'craft',
        produces: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 1 }],
        recipe: 'Build Power Cell',
        runs: 1,
        venue: 'Station Workshop',
        venue_type: 'workshop',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Queued ===');
  expect(stdout).toContain('Job: craft-job-1');
  expect(stdout).toContain('Recipe: Build Power Cell');
  expect(stdout).toContain('Runs: 1');
  expect(stdout).toContain('Output: 1x Power Cell');
  expect(stdout).not.toContain('Action:');
  expect(stdout).not.toContain('Package:');
  expect(stdout).not.toContain('Label:');
  expect(stdout).not.toContain('ETA:');
  expect(stdout).not.toContain('=== Response ===');
});

test('craft Runs uses quantity when runs is omitted', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'job',
        job_id: 'craft-job-1',
        quantity: 4,
        recipe: 'Build Power Cell',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Runs: 4');
});

test('renders craft job retarget details instead of a queued response', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'job_retarget',
        kind: 'retarget',
        job_id: 'craft-job-1',
        previous_deliver_to: 'storage',
        deliver_to: 'faction:Workshop',
        runs_remaining: 12,
        auto_docked: true,
        message: 'Crafting job output redirected.',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Job Retargeted ===');
  expect(stdout).toContain('Job: craft-job-1');
  expect(stdout).toContain('Previous destination: storage');
  expect(stdout).toContain('New destination: faction:Workshop');
  expect(stdout).toContain('Runs remaining: 12');
  expect(stdout).toContain('Auto-docked: yes');
  expect(stdout).toContain('Crafting job output redirected.');
  expect(stdout).not.toContain('=== Craft Queued ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders recycle job retarget with zero remaining runs and auto-undock', () => {
  const rendered = renderStructuredResult(
    'recycle',
    {
      details: {
        action: 'job_retarget',
        kind: 'retarget',
        job_id: 'recycle-job-1',
        previous_deliver_to: 'faction:Scrap',
        deliver_to: 'storage',
        runs_remaining: 0,
        auto_undocked: true,
        message: 'Recycling job output redirected.',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Recycle Job Retargeted ===');
  expect(stdout).toContain('Job: recycle-job-1');
  expect(stdout).toContain('Previous destination: faction:Scrap');
  expect(stdout).toContain('New destination: storage');
  expect(stdout).toContain('Runs remaining: 0');
  expect(stdout).toContain('Auto-undocked: yes');
  expect(stdout).not.toContain('=== Recycle Queued ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('recycle job_id prints Recycle Queued', () => {
  const rendered = renderStructuredResult(
    'recycle',
    {
      details: {
        job_id: 'recycle-job-1',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Recycle Queued ===');
});

test('recycle jobs array prints Recycle Queue', () => {
  const rendered = renderStructuredResult(
    'recycle',
    {
      details: {
        jobs: [{ recipe: 'Recycle Power Cell' }],
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Recycle Queue ===');
});

test('renders package pack job with action package label and eta', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'pack',
        kind: 'package',
        job_id: 'pkg-job-1',
        package_id: 'pkg-abc',
        label: 'Spare Parts Kit',
        eta_ticks: 5,
        facility_id: 'workshop:player:station',
        mode: 'craft',
        runs: 1,
        venue: 'Station Workshop',
        venue_type: 'workshop',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Queued ===');
  expect(stdout).toContain('Job: pkg-job-1');
  expect(stdout).toContain('Action: pack');
  expect(stdout).toContain('Package: pkg-abc');
  expect(stdout).toContain('Label: Spare Parts Kit');
  expect(stdout).toContain('ETA: 5 ticks');
  expect(stdout).not.toContain('=== Response ===');
});

test('craft ETA prints explicit 0', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'pack',
        kind: 'package',
        job_id: 'pkg-job-1',
        package_id: 'pkg-abc',
        label: 'Spare Parts Kit',
        eta_ticks: 0,
        facility_id: 'workshop:player:station',
        mode: 'craft',
        runs: 1,
        venue: 'Station Workshop',
        venue_type: 'workshop',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('ETA: 0 ticks');
});

test('renders package unpack job fields', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'unpack',
        kind: 'package',
        job_id: 'pkg-job-2',
        package_id: 'pkg-xyz',
        label: 'Salvage Bundle',
        eta_ticks: 1,
        facility_id: 'workshop:player:station',
        mode: 'craft',
        runs: 1,
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Queued ===');
  expect(stdout).toContain('Action: unpack');
  expect(stdout).toContain('Package: pkg-xyz');
  expect(stdout).toContain('Label: Salvage Bundle');
  expect(stdout).toContain('ETA: 1 tick');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders craft quote capacity available as yes/no', () => {
  const renderQuote = (have_capacity: unknown) => {
    const details: Record<string, unknown> = {
      action: 'craft',
      cost: {
        inputs: [{ item_id: 'circuit_board', name: 'Circuit Board', quantity: 2 }],
      },
      dry_run: true,
      effective_time_per_run: 3.5,
      est_completion_tick: 1131729,
      facility_id: 'workshop:player:station',
      have_credits: true,
      have_inputs: true,
      mode: 'craft',
      produces: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 1 }],
      recipe: 'Build Power Cell',
      runs: 1,
      venue: 'Station Workshop',
      venue_type: 'workshop',
    };
    if (have_capacity !== undefined) details.have_capacity = have_capacity;
    return renderStructuredResult('craft', { details }, options, context);
  };

  const yes = renderQuote(true);
  const yesOut = yes.stdout.join('\n');
  expect(yes.success).toBe(true);
  expect(yesOut).toContain('Inputs available: true');
  expect(yesOut).toContain('Credits available: true');
  expect(yesOut).toContain('Capacity available: yes');

  const no = renderQuote(false);
  const noOut = no.stdout.join('\n');
  expect(no.success).toBe(true);
  expect(noOut).toContain('Inputs available: true');
  expect(noOut).toContain('Credits available: true');
  expect(noOut).toContain('Capacity available: no');

  const absent = renderQuote(undefined);
  const absentOut = absent.stdout.join('\n');
  expect(absent.success).toBe(true);
  expect(absentOut).toContain('Inputs available: true');
  expect(absentOut).toContain('Credits available: true');
  expect(absentOut).not.toContain('Capacity available');

  const garbage = renderQuote('maybe');
  const garbageOut = garbage.stdout.join('\n');
  expect(garbage.success).toBe(true);
  expect(garbageOut).not.toContain('Capacity available');
});

test('craft quote prints Inputs available false', () => {
  const rendered = renderStructuredResult(
    'craft',
    { details: { dry_run: true, have_inputs: false } },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Inputs available: false');
});

test('renders a one-tick Time/run craft quote', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        cost: {
          inputs: [{ item_id: 'circuit_board', name: 'Circuit Board', quantity: 2 }],
        },
        dry_run: true,
        effective_time_per_run: 1,
        est_completion_tick: 1131729,
        facility_id: 'workshop:player:station',
        have_credits: true,
        have_inputs: true,
        mode: 'craft',
        produces: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 1 }],
        recipe: 'Build Power Cell',
        runs: 1,
        venue: 'Station Workshop',
        venue_type: 'workshop',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Time/run: 1 tick');
});

test('craft Time/run prints explicit 0', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        cost: {
          inputs: [{ item_id: 'circuit_board', name: 'Circuit Board', quantity: 2 }],
        },
        dry_run: true,
        effective_time_per_run: 0,
        est_completion_tick: 1131729,
        facility_id: 'workshop:player:station',
        have_credits: true,
        have_inputs: true,
        mode: 'craft',
        produces: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 1 }],
        recipe: 'Build Power Cell',
        runs: 1,
        venue: 'Station Workshop',
        venue_type: 'workshop',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Time/run: 0 ticks');
});

test('renders craft queue total_jobs and truncation message', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      action: 'queue',
      total_jobs: 450,
      message: 'Showing the 200 soonest-finishing jobs.',
      jobs: [
        {
          job_id: 'job-1',
          recipe: 'Refine Steel',
          mode: 'craft',
          runs_done: 0,
          runs_remaining: 1,
          runs_total: 1,
          venue: 'Station Workshop',
          facility_id: 'workshop:player:station',
          eta_ticks: 2,
          status: 'queued',
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Queue ===');
  expect(stdout).toContain('job-1');
  expect(stdout).toContain('Total jobs: 450 (showing 1)');
  expect(stdout).toContain('Showing the 200 soonest-finishing jobs.');
  expect(stdout).not.toContain('Destination');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders craft queue bigint total_jobs without a showing suffix', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      action: 'queue',
      total_jobs: 450n,
      jobs: [
        {
          job_id: 'job-1',
          recipe: 'Refine Steel',
          mode: 'craft',
          runs_done: 0,
          runs_remaining: 1,
          runs_total: 1,
          venue: 'Station Workshop',
          facility_id: 'workshop:player:station',
          eta_ticks: 2,
          status: 'queued',
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain(`Total jobs: ${(450n).toLocaleString()}`);
  expect(stdout).not.toContain('(showing');
});

test('renders craft queue total_jobs 0 without a showing suffix', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      action: 'queue',
      total_jobs: 0,
      jobs: [
        {
          job_id: 'job-1',
          recipe: 'Refine Steel',
          mode: 'craft',
          runs_done: 0,
          runs_remaining: 1,
          runs_total: 1,
          venue: 'Station Workshop',
          facility_id: 'workshop:player:station',
          eta_ticks: 2,
          status: 'queued',
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Total jobs: 0');
  expect(stdout).not.toContain('(showing');
});

function queueHeader(stdout: string): string {
  const header = stdout.split('\n').find((line) => line.includes('Status') && line.includes('Job'));
  if (header === undefined) throw new Error('expected a job queue header');
  return header;
}

test('prints pause_reason on the craft queue when a job sends one', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      action: 'queue',
      field_workshop: { pause_reason: 'cargo_full' },
      total_jobs: 2,
      jobs: [
        {
          job_id: 'paused-job',
          recipe: 'Refine Steel',
          mode: 'craft',
          runs_done: 0,
          runs_remaining: 1,
          runs_total: 1,
          venue: 'Station Workshop',
          eta_ticks: 2,
          status: 'queued',
          position: 0,
          pause_reason: ' storage_full ',
        },
        {
          job_id: 'running-job',
          recipe: 'Refine Steel',
          mode: 'craft',
          runs_done: 1,
          runs_remaining: 1,
          runs_total: 2,
          venue: 'Station Workshop',
          eta_ticks: 1,
          status: 'active',
          position: 1,
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  const header = queueHeader(stdout);
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Queue ===');
  expect(header.indexOf('Status')).toBeLessThan(header.indexOf('Pause'));
  expect(header.indexOf('Pause')).toBeLessThan(header.indexOf('Pos'));
  expect(stdout).toContain(' storage_full ');
  expect(stdout).toContain('paused-job');
  expect(stdout).toContain('running-job');
  expect(stdout).not.toContain('cargo_full');
  expect(stdout).not.toContain('Pause reason:');
  expect(stdout).not.toContain('destination storage full');
  expect(stdout).not.toContain('nothing is lost');
  expect(stdout).not.toContain('=== Response ===');
});

test('does not open Pause when every craft job omits a usable pause_reason', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      action: 'queue',
      jobs: [
        {
          job_id: 'blank-job',
          recipe: 'Refine Steel',
          mode: 'craft',
          status: 'queued',
          runs_total: 1,
          runs_done: 0,
          runs_remaining: 1,
          pause_reason: '   ',
        },
        {
          job_id: 'empty-job',
          recipe: 'Refine Steel',
          mode: 'craft',
          status: 'queued',
          runs_total: 1,
          runs_done: 0,
          runs_remaining: 1,
          pause_reason: '',
        },
        {
          job_id: 'number-job',
          recipe: 'Refine Steel',
          mode: 'craft',
          status: 'active',
          runs_total: 1,
          runs_done: 0,
          runs_remaining: 1,
          pause_reason: 0,
        },
        {
          job_id: 'waiting-job',
          recipe: 'Refine Steel',
          mode: 'craft',
          status: 'queued',
          runs_total: 1,
          runs_done: 0,
          runs_remaining: 1,
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  const header = queueHeader(stdout);
  expect(rendered.success).toBe(true);
  expect(header).not.toContain('Pause');
  expect(stdout).toContain('waiting-job');
  expect(stdout).not.toContain('waited its turn');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints pause_reason on the recycle queue', () => {
  const rendered = renderStructuredResult(
    'recycle',
    {
      action: 'queue',
      jobs: [
        {
          job_id: 'recycle-paused',
          recipe: 'Recycle Power Cell',
          mode: 'recycle',
          status: 'queued',
          runs_total: 1,
          runs_done: 0,
          runs_remaining: 1,
          pause_reason: 'fuel_full',
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Recycle Queue ===');
  expect(queueHeader(stdout)).toContain('Pause');
  expect(stdout).toContain('fuel_full');
  expect(stdout).not.toContain('fuel tank full');
});

test('renders facility job_list with the queue table and keeps jobs that omit craft-only fields', () => {
  const rendered = renderStructuredResult(
    'facility job_list',
    {
      action: 'job_list',
      facility_id: 'fac-1',
      venue: 'Iron Refinery',
      total_jobs: 3,
      message: 'Showing the soonest jobs.',
      jobs: [
        {
          job_id: 'craft-job',
          recipe: 'Refine Steel',
          mode: 'craft',
          runs_done: 1,
          runs_remaining: 1,
          runs_total: 2,
          produces: [{ item_id: 'steel_plate', name: 'Steel Plate', quantity: 2 }],
          venue: 'Iron Refinery',
          facility_id: 'fac-1',
          eta_ticks: 4,
          status: 'active',
          position: 0,
          pause_reason: 'storage_full',
        },
        {
          job_id: 'recycle-job',
          recipe: 'Recycle Power Cell',
          mode: 'recycle',
          runs_done: 0,
          runs_remaining: 2,
          runs_total: 2,
          venue: 'Iron Refinery',
          facility_id: 'fac-1',
          eta_ticks: 6,
          status: 'queued',
          position: 1,
        },
        {
          job_id: 'bare-job',
          status: 'queued',
          position: 2,
          pause_reason: false,
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  const header = queueHeader(stdout);
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Job Queue ===');
  expect(header).toContain('Pause');
  expect(stdout).toContain('craft-job');
  expect(stdout).toContain('recycle-job');
  expect(stdout).toContain('bare-job');
  expect(stdout).toContain('storage_full');
  expect(stdout).toContain('Recycle Power Cell');
  expect(stdout).toContain('Total jobs: 3');
  expect(stdout).toContain('Showing the soonest jobs.');
  expect(stdout).not.toContain('destination storage full');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints target_poi_id as Target POI and does not copy target', () => {
  const jobs = [
    {
      job_id: 'move-job',
      recipe: 'Orbital Burn',
      mode: 'craft',
      status: 'active',
      runs_total: 2,
      runs_done: 0,
      runs_remaining: 2,
      position: 0,
      pause_reason: 'in_battle',
      target: 'storage',
      target_poi_id: ' poi-belt ',
    },
    {
      job_id: 'plain-job',
      recipe: 'Refine Steel',
      mode: 'craft',
      status: 'queued',
      runs_total: 1,
      runs_done: 0,
      runs_remaining: 1,
      position: 1,
      target: 'not-a-poi',
    },
  ];
  const rendered = renderStructuredResult('craft', { action: 'queue', jobs }, options, context);
  const stdout = rendered.stdout.join('\n');
  const header = queueHeader(stdout);
  expect(rendered.success).toBe(true);
  expect(header.indexOf('Status')).toBeLessThan(header.indexOf('Pause'));
  expect(header.indexOf('Pause')).toBeLessThan(header.indexOf('Target POI'));
  expect(header.indexOf('Target POI')).toBeLessThan(header.indexOf('Pos'));
  expect(stdout).toContain(' poi-belt ');
  expect(stdout).toContain('in_battle');
  const headers = header.split('|').map((cell) => cell.trim());
  const move = stdout
    .split('\n')
    .find((line) => line.includes('move-job'))
    ?.split('|')
    .map((cell) => cell.trim());
  const plain = stdout
    .split('\n')
    .find((line) => line.includes('plain-job'))
    ?.split('|')
    .map((cell) => cell.trim());
  expect(move?.[headers.indexOf('Target POI')]).toBe('poi-belt');
  expect(move?.[headers.indexOf('Target POI')]).not.toBe('storage');
  expect(plain?.[headers.indexOf('Target POI')]).toBe('');
  expect(stdout).not.toContain('not-a-poi');

  for (const command of ['recycle', 'facility job_list'] as const) {
    const listed = renderStructuredResult(
      command,
      {
        jobs: [
          {
            job_id: `${command}-poi`,
            recipe: 'Orbital Burn',
            status: 'queued',
            target_poi_id: 'poi-gate',
          },
        ],
      },
      options,
      context,
    );
    const listedOut = listed.stdout.join('\n');
    expect(listed.success).toBe(true);
    expect(queueHeader(listedOut)).toContain('Target POI');
    expect(listedOut).toContain('poi-gate');
  }
});

test('does not open Target POI when every job omits a non-blank target_poi_id', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      action: 'queue',
      jobs: [
        { job_id: 'omitted-job', recipe: 'Refine Steel', status: 'queued', target: 'poi:copied' },
        { job_id: 'blank-job', recipe: 'Refine Steel', status: 'queued', target_poi_id: '' },
        { job_id: 'space-job', recipe: 'Refine Steel', status: 'queued', target_poi_id: '   ' },
        { job_id: 'number-job', recipe: 'Refine Steel', status: 'active', target_poi_id: 0 },
      ],
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(queueHeader(stdout)).not.toContain('Target POI');
  expect(stdout).not.toContain('poi:copied');
  expect(stdout).toContain('omitted-job');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints target_angle as Target angle and does not copy target', () => {
  const jobs = [
    {
      job_id: 'turn-job',
      recipe: 'Orbital Burn',
      mode: 'craft',
      status: 'active',
      runs_total: 2,
      runs_done: 0,
      runs_remaining: 2,
      position: 0,
      pause_reason: 'in_battle',
      target: 'angle:90',
      target_poi_id: 'poi-belt',
      target_angle: 0,
    },
    {
      job_id: 'plain-job',
      recipe: 'Refine Steel',
      mode: 'craft',
      status: 'queued',
      runs_total: 1,
      runs_done: 0,
      runs_remaining: 1,
      position: 1,
      target: 'angle:copied',
      target_angle: '90',
    },
    {
      job_id: 'wide-job',
      recipe: 'Orbital Burn',
      status: 'queued',
      position: 2,
      target_angle: 359,
    },
    {
      job_id: 'bigint-job',
      recipe: 'Orbital Burn',
      status: 'queued',
      position: 3,
      target_angle: 90n,
    },
  ];
  const rendered = renderStructuredResult('craft', { action: 'queue', jobs }, options, context);
  const stdout = rendered.stdout.join('\n');
  const header = queueHeader(stdout);
  expect(rendered.success).toBe(true);
  expect(header.indexOf('Status')).toBeLessThan(header.indexOf('Pause'));
  expect(header.indexOf('Pause')).toBeLessThan(header.indexOf('Target POI'));
  expect(header.indexOf('Target POI')).toBeLessThan(header.indexOf('Target angle'));
  expect(header.indexOf('Target angle')).toBeLessThan(header.indexOf('Pos'));
  const headers = header.split('|').map((cell) => cell.trim());
  const cells = (jobId: string) =>
    stdout
      .split('\n')
      .find((line) => line.includes(jobId))
      ?.split('|')
      .map((cell) => cell.trim());
  expect(cells('turn-job')?.[headers.indexOf('Target angle')]).toBe('0');
  expect(cells('turn-job')?.[headers.indexOf('Target POI')]).toBe('poi-belt');
  expect(cells('plain-job')?.[headers.indexOf('Target angle')]).toBe('');
  expect(cells('wide-job')?.[headers.indexOf('Target angle')]).toBe('359');
  expect(cells('bigint-job')?.[headers.indexOf('Target angle')]).toBe('90');
  expect(stdout).not.toContain('angle:90');
  expect(stdout).not.toContain('angle:copied');

  for (const command of ['recycle', 'facility job_list'] as const) {
    const listed = renderStructuredResult(
      command,
      {
        jobs: [
          {
            job_id: `${command}-angle`,
            recipe: 'Orbital Burn',
            status: 'queued',
            target: 'angle:180',
            target_angle: -0,
          },
        ],
      },
      options,
      context,
    );
    const listedOut = listed.stdout.join('\n');
    const listedHeader = queueHeader(listedOut);
    expect(listed.success).toBe(true);
    expect(listedHeader).not.toContain('Pause');
    expect(listedHeader).not.toContain('Target POI');
    expect(listedHeader.indexOf('Status')).toBeLessThan(listedHeader.indexOf('Target angle'));
    expect(listedHeader.indexOf('Target angle')).toBeLessThan(listedHeader.indexOf('Pos'));
    const listedHeaders = listedHeader.split('|').map((cell) => cell.trim());
    const listedCells = listedOut
      .split('\n')
      .find((line) => line.includes(`${command}-angle`))
      ?.split('|')
      .map((cell) => cell.trim());
    expect(listedCells?.[listedHeaders.indexOf('Target angle')]).toBe('0');
    expect(listedOut).not.toContain('angle:180');
  }
});

test('does not open Target angle when every job omits an integer target_angle', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      action: 'queue',
      jobs: [
        { job_id: 'omitted-job', recipe: 'Refine Steel', status: 'queued', target: 'angle:copied' },
        { job_id: 'string-job', recipe: 'Refine Steel', status: 'queued', target_angle: '0' },
        { job_id: 'float-job', recipe: 'Refine Steel', status: 'queued', target_angle: 90.5 },
        { job_id: 'bool-job', recipe: 'Refine Steel', status: 'active', target_angle: true },
        { job_id: 'null-job', recipe: 'Refine Steel', status: 'queued', target_angle: null },
        { job_id: 'nan-job', recipe: 'Refine Steel', status: 'queued', target_angle: Number.NaN },
      ],
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(queueHeader(stdout)).not.toContain('Target angle');
  expect(stdout).not.toContain('angle:copied');
  expect(stdout).toContain('omitted-job');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders queued craft destinations when present', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'queue',
        jobs: [
          {
            job_id: 'storage-job-1',
            recipe: 'Refine Steel',
            mode: 'craft',
            runs_done: 1,
            runs_remaining: 4,
            runs_total: 5,
            produces: [{ item_id: 'steel_plate', name: 'Steel Plate', quantity: 5 }],
            deliver_to: 'storage',
            venue: 'Station Workshop',
            eta_ticks: 8,
            status: 'running',
          },
          {
            job_id: 'faction-job-1',
            recipe: 'Recycle Power Cell',
            mode: 'recycle',
            runs_done: 0,
            runs_remaining: 2,
            runs_total: 2,
            produces: [{ item_id: 'circuit_board', name: 'Circuit Board', quantity: 2 }],
            deliver_to: 'faction:Scrap',
            venue: 'Faction Recycler',
            eta_ticks: 5,
            status: 'queued',
          },
        ],
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Destination');
  expect(stdout).toContain('storage');
  expect(stdout).toContain('faction:Scrap');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders craft queue lists across workshop own and faction venues', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'queue',
        jobs: [
          {
            job_id: 'workshop-job-1',
            recipe: 'Build Power Cell',
            mode: 'craft',
            runs_done: 0,
            runs_remaining: 1,
            runs_total: 1,
            produces: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 1 }],
            venue: 'Station Workshop',
            facility_id: 'workshop:player:station',
            eta_ticks: 2,
            status: 'queued',
          },
          {
            job_id: 'own-job-1',
            recipe: 'Assemble Power Cell',
            mode: 'facility',
            runs_done: 3,
            runs_remaining: 2,
            runs_total: 5,
            produces: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 5 }],
            venue: 'Own Power Cell Assembler',
            facility_id: 'own-cell-assembler',
            eta_ticks: 4,
            status: 'running',
          },
          {
            job_id: 'faction-job-1',
            recipe: 'Refine Fuel',
            mode: 'facility',
            runs_done: 1,
            runs_remaining: 9,
            runs_total: 10,
            produces: [{ item_id: 'fuel_cell', name: 'Fuel Cell', quantity: 10 }],
            venue: 'Faction Fuel Plant',
            facility_id: 'faction-fuel-plant',
            eta_ticks: 9,
            status: 'queued',
          },
        ],
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Queue ===');
  expect(stdout).toContain('workshop-job-1');
  expect(stdout).toContain('own-job-1');
  expect(stdout).toContain('faction-job-1');
  expect(stdout).toContain('Station Workshop');
  expect(stdout).toContain('Own Power Cell Assembler');
  expect(stdout).toContain('Faction Fuel Plant');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders craft queue station from workshop facility ids', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      action: 'queue',
      jobs: [
        {
          job_id: 'workshop-job-1',
          base_id: 'nova_terra_central',
          base_name: 'Nova Terra Central',
          recipe: 'Sinter Tungsten Steel',
          mode: 'craft',
          runs_done: 4329,
          runs_remaining: 21357,
          runs_total: 25686,
          produces: [{ item_id: 'steel_plate', name: 'Steel Plate', quantity: 3 }],
          venue: 'Station Workshop',
          facility_id: 'workshop-job-facility',
          eta_ticks: 18160,
          status: 'active',
          position: 0,
        },
        {
          job_id: 'facility-job-1',
          recipe: 'Refine Steel',
          mode: 'craft',
          runs_done: 5250,
          runs_remaining: 4750,
          runs_total: 10000,
          produces: [{ item_id: 'steel_plate', name: 'Steel Plate', quantity: 2 }],
          venue: 'Iron Refinery',
          facility_id: 'e85ab866c46f5b3cb6c3dde515de1533',
          eta_ticks: 514,
          status: 'active',
          position: 0,
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Queue ===');
  expect(stdout).toContain('Nova Terra Central (nova_terra_central)');
  expect(stdout).toContain('Iron Refinery');
  expect(stdout).not.toContain('e85ab866c46f5b3cb6c3dde515de1533');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders craft queue station from workshop facility-ID fallback', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      action: 'queue',
      jobs: [
        {
          job_id: 'workshop-fallback-job-1',
          recipe: 'Sinter Tungsten Steel',
          mode: 'craft',
          runs_done: 4329,
          runs_remaining: 21357,
          runs_total: 25686,
          produces: [{ item_id: 'steel_plate', name: 'Steel Plate', quantity: 3 }],
          venue: 'Station Workshop',
          facility_id: 'workshop:3b887e57d3e875649579bc301a66df34:nova_terra_central',
          eta_ticks: 18160,
          status: 'active',
          position: 0,
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('nova_terra_central');
  expect(stdout).not.toContain('3b887e57d3e875649579bc301a66df34');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders craft queue with station context and a single table heading', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      location: {
        docked_at: 'iron_reach_station',
        poi_name: 'Iron Reach Station',
        system_id: 'iron_reach',
        system_name: 'Iron Reach',
      },
      details: {
        action: 'queue',
        jobs: [
          {
            job_id: 'steel-job-1',
            recipe: 'Refine Steel',
            mode: 'craft',
            runs_done: 2,
            runs_remaining: 3,
            runs_total: 5,
            produces: [{ item_id: 'steel_plate', name: 'Steel Plate', quantity: 2 }],
            venue: 'Iron Refinery',
            facility_id: 'iron-refinery',
            eta_ticks: 12,
            status: 'active',
            position: 0,
          },
        ],
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Queue @ Iron Reach Station (iron_reach_station) ===');
  expect(stdout).toContain('steel-job-1');
  expect(stdout).toContain('Iron Refinery');
  expect(stdout).not.toContain('Docked at:');
  expect(stdout).not.toContain('=== Jobs ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders rented facility and remaining escrow on a queued craft job', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        effective_time_per_run: 2,
        escrowed: {
          fee: 150,
          inputs: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 20 }],
          labor: 40,
        },
        est_completion_tick: 1200,
        external: true,
        facility_id: 'public-smelter-1',
        job_id: 'rental-job-1',
        mode: 'craft',
        produces: [{ item_id: 'steel_plate', name: 'Steel Plate', quantity: 2 }],
        recipe: 'Refine Steel',
        runs: 10,
        venue: 'Public Smelter',
        venue_type: 'facility',
        message: 'Queued on a public rental facility.',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Rented facility: yes');
  expect(stdout).toContain('Fee: 150cr');
  expect(stdout).toContain('Labor: 40cr');
  expect(stdout).toContain('Public Smelter');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints Credits still escrowed: 450cr when escrowed_credits is 450', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        job_id: 'escrow-job-1',
        recipe: 'Refine Steel',
        escrowed_credits: 450,
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Credits still escrowed: 450cr');
});

test('prints Credits still escrowed: 0cr when escrowed_credits is 0', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        job_id: 'escrow-job-0',
        recipe: 'Refine Steel',
        escrowed_credits: 0,
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Credits still escrowed: 0cr');
});

test('renders craft queue rental and escrow columns when present', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'queue',
        jobs: [
          {
            job_id: 'own-job-1',
            recipe: 'Refine Steel',
            mode: 'facility',
            runs_done: 1,
            runs_remaining: 4,
            runs_total: 5,
            venue: 'Own Smelter',
            facility_id: 'own-smelter',
            external: false,
            eta_ticks: 8,
            status: 'running',
            position: 0,
          },
          {
            job_id: 'rental-job-1',
            recipe: 'Assemble Power Cell',
            mode: 'facility',
            runs_done: 0,
            runs_remaining: 3,
            runs_total: 3,
            venue: 'Public Assembler',
            facility_id: 'public-assembler',
            external: true,
            escrowed_credits: 450,
            eta_ticks: 6,
            status: 'running',
            position: 1,
          },
        ],
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Rented');
  expect(stdout).toContain('Escrow');
  expect(stdout).toContain('yes');
  expect(stdout).toContain('450cr');
  expect(stdout).toContain('Public Assembler');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders bulk craft results with rental and fee columns', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'bulk',
        mode: 'craft',
        results: [
          {
            index: 0,
            success: true,
            job_id: 'bulk-own-1',
            recipe: 'Refine Steel',
            runs: 5,
            venue: 'Own Smelter',
            external: false,
            message: 'Queued.',
          },
          {
            index: 1,
            success: true,
            job_id: 'bulk-rent-1',
            recipe: 'Assemble Power Cell',
            runs: 3,
            venue: 'Public Assembler',
            external: true,
            escrowed: { fee: 90, labor: 30 },
            message: 'Queued on rental.',
          },
        ],
        summary: { total: 2, succeeded: 2, failed: 0 },
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Rented');
  expect(stdout).toContain('Fee');
  expect(stdout).toContain('yes');
  expect(stdout).toContain('90cr');
  expect(stdout).toContain('Summary: 2 succeeded, 0 failed, 2 total');
  expect(stdout).not.toContain('=== Response ===');
});

test('bulk craft results use the Craft Results heading', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'bulk',
        mode: 'craft',
        results: [
          {
            index: 0,
            success: true,
            job_id: 'bulk-own-1',
            recipe: 'Refine Steel',
            message: 'Queued.',
          },
        ],
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Results ===');
});

test('bulk craft results print no when success is false', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'bulk',
        mode: 'craft',
        results: [
          {
            index: 0,
            success: false,
            job_id: 'bulk-fail-1',
            recipe: 'Refine Steel',
            message: 'Rejected.',
          },
        ],
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('| no |');
});

test('renders a missing craft summary count when succeeded is omitted', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'bulk',
        mode: 'craft',
        results: [
          {
            index: 0,
            success: true,
            recipe: 'Refine Steel',
            message: 'Queued.',
          },
        ],
        summary: { total: 2, failed: 0 },
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Summary: ? succeeded, 0 failed, 2 total');
});

test('renders packaged craft quote with gates, ready, and output package preview', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'packaged_quote',
        dry_run: true,
        recipe: 'Iron Plates',
        mode: 'craft',
        quantity: 10,
        runs: 10,
        venue: 'Station Workshop',
        venue_type: 'workshop',
        facility_id: 'workshop:player:station',
        cost: {
          inputs: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 20 }],
        },
        credits_total: 0,
        effective_time_per_run: 2,
        est_completion_tick: 1131800,
        ready: false,
        package_ids: ['pkg-ore-1', 'pkg-ore-2'],
        output_package_label: 'Plate Pack',
        produces: [{ item_id: 'iron_plate', name: 'Iron Plate', quantity: 10 }],
        gates: {
          package_match: { ok: true },
          inputs: { ok: false, reason: 'contents do not match recipe × quantity' },
          credits: { ok: true },
          logistics: { ok: true },
          cargo_container: { ok: true },
          output_size: { ok: true },
          destination_room: { ok: true },
          future_gate: { ok: false, reason: 'not yet supported' },
        },
        output_package: {
          label: 'Plate Pack',
          size_used: 12,
          size_max: 50,
          container_consumed: 1,
          reclaimed_containers: 2,
          items: [{ item_id: 'iron_plate', name: 'Iron Plate', quantity: 10 }],
        },
        message: 'Quote only — nothing queued.',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Quote ===');
  expect(stdout).toContain('Recipe: Iron Plates');
  expect(stdout).toContain('Ready: no');
  expect(stdout).toContain('Gates:');
  // Known gates in triage order, then unknown keys alphabetically.
  const gateBlock = stdout.slice(stdout.indexOf('Gates:'));
  const order = [
    'package_match: ok',
    'inputs: FAIL — contents do not match recipe × quantity',
    'credits: ok',
    'logistics: ok',
    'cargo_container: ok',
    'output_size: ok',
    'destination_room: ok',
    'future_gate: FAIL — not yet supported',
  ];
  let cursor = 0;
  for (const line of order) {
    const at = gateBlock.indexOf(line, cursor);
    expect(at).toBeGreaterThanOrEqual(0);
    cursor = at + line.length;
  }
  expect(stdout).toContain('Output package: Plate Pack');
  expect(stdout).toContain('Size: 12/50');
  expect(stdout).toContain('Container consumed: 1');
  expect(stdout).toContain('Reclaimed containers: 2');
  expect(stdout).toContain('Contents: 10x Iron Plate');
  expect(stdout).toContain('Package IDs: pkg-ore-1,pkg-ore-2');
  expect(stdout).toContain('Output package label: Plate Pack');
  expect(stdout).toContain('Inputs: 20x Iron Ore');
  expect(stdout).not.toContain('Inputs available');
  expect(stdout).not.toContain('Credits available');
  expect(stdout).not.toContain('Capacity available');
  expect(stdout).not.toContain('Credits total');
  expect(stdout).not.toContain('credits_total');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders a packaged craft quote omitting an absent known gate', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'packaged_quote',
        dry_run: true,
        recipe: 'Iron Plates',
        gates: {
          inputs: { ok: true },
        },
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('  inputs: ok');
  expect(stdout).not.toContain('package_match');
});

test('packaged quote prints container consumed explicit 0', () => {
  const fixture = structuredClone(craftPackagedQuoteFixture) as Record<string, unknown>;
  const details = fixture.details as Record<string, unknown>;
  const outputPackage = details.output_package as Record<string, unknown>;
  outputPackage.container_consumed = 0;
  const stdout = renderStructuredResult('craft', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Container consumed: 0');
});

test('packaged quote prints reclaimed containers explicit 0', () => {
  const fixture = structuredClone(craftPackagedQuoteFixture) as Record<string, unknown>;
  const details = fixture.details as Record<string, unknown>;
  const outputPackage = details.output_package as Record<string, unknown>;
  outputPackage.reclaimed_containers = 0;
  const stdout = renderStructuredResult('craft', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Reclaimed containers: 0');
});

test('renders numeric packaged-craft package ids', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'packaged_quote',
        dry_run: true,
        recipe: 'Iron Plates',
        package_ids: [12],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const line = rendered.stdout
    .join('\n')
    .split('\n')
    .find((entry) => entry.startsWith('Package IDs:'));
  expect(line).toBe('Package IDs: 12');
});

test('renders a packaged craft quote with no output-package label as Output package: package', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'packaged_quote',
        dry_run: true,
        recipe: 'Iron Plates',
        output_package: {},
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Output package: package');
});

test('renders a one-sided package size when size_max is omitted', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'packaged_quote',
        dry_run: true,
        recipe: 'Iron Plates',
        output_package: {
          size_used: 12,
        },
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Size: 12/?');
});

test('packaged quote size prints ? when size_used is omitted', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'packaged_quote',
        dry_run: true,
        recipe: 'Iron Plates',
        output_package: {
          size_max: 50,
        },
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Size: ?/50');
});

test('renders a non-record packaged-craft gate as the full line credits: ?', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'packaged_quote',
        dry_run: true,
        recipe: 'Iron Plates',
        gates: {
          credits: 'pending',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout).toContain('  credits: ?');
});

test('renders a packaged-craft gate with no reason as the full line credits: FAIL', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'packaged_quote',
        dry_run: true,
        recipe: 'Iron Plates',
        gates: {
          credits: { ok: false },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout).toContain('  credits: FAIL');
});

test('renders a packaged-craft gate whose reason is only whitespace as credits: FAIL', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'packaged_quote',
        dry_run: true,
        recipe: 'Iron Plates',
        gates: {
          credits: { ok: false, reason: '   ' },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout).toContain('  credits: FAIL');
  expect(rendered.stdout.join('\n')).not.toContain('—');
});

test('ordinary craft quote still surfaces have_* fields', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'quote',
        cost: {
          inputs: [{ item_id: 'circuit_board', name: 'Circuit Board', quantity: 2 }],
        },
        dry_run: true,
        effective_time_per_run: 3.5,
        est_completion_tick: 1131729,
        facility_id: 'workshop:player:station',
        have_credits: true,
        have_inputs: true,
        have_capacity: false,
        mode: 'craft',
        produces: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 1 }],
        recipe: 'Build Power Cell',
        runs: 1,
        venue: 'Station Workshop',
        venue_type: 'workshop',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Quote ===');
  expect(stdout).toContain('Inputs available: true');
  expect(stdout).toContain('Credits available: true');
  expect(stdout).toContain('Capacity available: no');
  expect(stdout).not.toContain('Ready:');
  expect(stdout).not.toContain('Gates:');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders output package on ordinary packaged craft job', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'job',
        job_id: 'craft-pkg-job-1',
        recipe: 'Iron Plates',
        mode: 'craft',
        runs: 10,
        venue: 'Station Workshop',
        venue_type: 'workshop',
        facility_id: 'workshop:player:station',
        effective_time_per_run: 2,
        est_completion_tick: 1131805,
        produces: [{ item_id: 'iron_plate', name: 'Iron Plate', quantity: 10 }],
        escrowed: {
          inputs: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 20 }],
        },
        output_package_id: 'pkg-out-1',
        output_package_label: 'Plate Pack',
        message: 'Queued with sealed output package.',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Queued ===');
  expect(stdout).toContain('Job: craft-pkg-job-1');
  expect(stdout).toContain('Output package: Plate Pack (pkg-out-1)');
  expect(stdout).not.toContain('Package: pkg-out-1');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders an ordinary craft job with only output_package_id', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'job',
        job_id: 'craft-pkg-id-only',
        output_package_id: 'pkg-id-only',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Output package:'));
  expect(line).toBe('Output package: pkg-id-only');
  expect(stdout).not.toContain('(');
});

test('renders an ordinary craft job with equal output package label and id', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'job',
        job_id: 'craft-pkg-job-1',
        recipe: 'Iron Plates',
        mode: 'craft',
        runs: 10,
        venue: 'Station Workshop',
        venue_type: 'workshop',
        facility_id: 'workshop:player:station',
        output_package_id: 'Plate Pack',
        output_package_label: 'Plate Pack',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Output package:'));
  expect(line).toBe('Output package: Plate Pack');
  expect(stdout).not.toContain('Output package: Plate Pack (');
});

test('renders an ordinary craft job with only output_package_label', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'job',
        job_id: 'craft-pkg-label-only',
        output_package_label: 'Plate Pack',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Output package:'));
  expect(line).toBe('Output package: Plate Pack');
  expect(stdout).not.toContain('(');
});

test('renders Package and Label columns on craft queue when present', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        kind: 'queue',
        jobs: [
          {
            job_id: 'pkg-queue-1',
            package_id: 'pkg-abc',
            label: 'Spare Parts',
            recipe: 'pack_package',
            mode: 'craft',
            runs_done: 0,
            runs_remaining: 1,
            runs_total: 1,
            venue: 'Station Workshop',
            facility_id: 'workshop:player:station',
            eta_ticks: 3,
            status: 'queued',
            position: 0,
          },
          {
            job_id: 'craft-queue-2',
            recipe: 'Build Power Cell',
            mode: 'craft',
            runs_done: 0,
            runs_remaining: 2,
            runs_total: 2,
            venue: 'Station Workshop',
            facility_id: 'workshop:player:station',
            eta_ticks: 5,
            status: 'queued',
            position: 1,
          },
        ],
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Package');
  expect(stdout).toContain('Label');
  expect(stdout).toContain('pkg-abc');
  expect(stdout).toContain('Spare Parts');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders Package and Label columns on bulk craft results when present', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'bulk',
        mode: 'craft',
        results: [
          {
            index: 0,
            success: true,
            job_id: 'bulk-pkg-1',
            package_id: 'pkg-bulk-1',
            label: 'Bulk Plates',
            recipe: 'Iron Plates',
            runs: 5,
            venue: 'Own Smelter',
            message: 'Queued sealed.',
          },
          {
            index: 1,
            success: true,
            job_id: 'bulk-plain-1',
            recipe: 'Build Power Cell',
            runs: 1,
            venue: 'Station Workshop',
            message: 'Queued.',
          },
        ],
        summary: { total: 2, succeeded: 2, failed: 0 },
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Package');
  expect(stdout).toContain('Label');
  expect(stdout).toContain('pkg-bulk-1');
  expect(stdout).toContain('Bulk Plates');
  expect(stdout).not.toContain('=== Response ===');
});

test('packaged craft quote renders Ready: yes when ready is true', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'craft',
        kind: 'packaged_quote',
        dry_run: true,
        recipe: 'Iron Plates',
        mode: 'craft',
        quantity: 1,
        runs: 1,
        venue: 'Station Workshop',
        venue_type: 'workshop',
        facility_id: 'workshop:player:station',
        cost: {
          inputs: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 2 }],
        },
        credits_total: 0,
        effective_time_per_run: 2,
        est_completion_tick: 1131800,
        ready: true,
        gates: {
          package_match: { ok: true },
          inputs: { ok: true },
          credits: { ok: true },
          logistics: { ok: true },
          cargo_container: { ok: true },
          output_size: { ok: true },
          destination_room: { ok: true },
        },
        produces: [{ item_id: 'iron_plate', name: 'Iron Plate', quantity: 1 }],
        message: 'Quote only — ready to queue.',
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Craft Quote ===');
  expect(stdout).toContain('Ready: yes');
  expect(stdout).not.toContain('Ready: no');
  expect(stdout).not.toContain('=== Response ===');
});

test('places Label column after Job when only label is present on craft queue', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        kind: 'queue',
        jobs: [
          {
            job_id: 'label-only-1',
            label: 'Named Job',
            recipe: 'Build Power Cell',
            mode: 'craft',
            runs_done: 0,
            runs_remaining: 1,
            runs_total: 1,
            venue: 'Station Workshop',
            facility_id: 'workshop:player:station',
            eta_ticks: 2,
            status: 'queued',
            position: 0,
          },
        ],
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Label');
  expect(stdout).toContain('Named Job');
  expect(stdout).not.toContain('Package');
  // Header adjacency: Label should sit next to Job, not trailing after Pos.
  const header = stdout.split('\n').find((line) => line.includes('Job') && line.includes('Label'));
  expect(header).toBeDefined();
  if (header === undefined) throw new Error('expected craft queue header with Job and Label');
  expect(header.indexOf('Job')).toBeLessThan(header.indexOf('Label'));
  expect(header.indexOf('Label')).toBeLessThan(header.indexOf('Recipe'));
  expect(stdout).not.toContain('=== Response ===');
});

test('places Label column after Job when only label is present on bulk craft results', () => {
  const rendered = renderStructuredResult(
    'craft',
    {
      details: {
        action: 'bulk',
        mode: 'craft',
        results: [
          {
            index: 0,
            success: true,
            job_id: 'bulk-label-1',
            label: 'Sealed Label Only',
            recipe: 'Iron Plates',
            runs: 2,
            venue: 'Own Smelter',
            message: 'Queued.',
          },
        ],
        summary: { total: 1, succeeded: 1, failed: 0 },
      },
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Label');
  expect(stdout).toContain('Sealed Label Only');
  expect(stdout).not.toContain('Package');
  const header = stdout.split('\n').find((line) => line.includes('Job') && line.includes('Label'));
  expect(header).toBeDefined();
  if (header === undefined) throw new Error('expected bulk craft header with Job and Label');
  expect(header.indexOf('Job')).toBeLessThan(header.indexOf('Label'));
  expect(header.indexOf('Label')).toBeLessThan(header.indexOf('Recipe'));
  expect(stdout).not.toContain('=== Response ===');
});

test('catalog_dump prints version, mining constants, counts, and guide pointer', () => {
  const stdout = renderStructuredResult(
    'catalog_dump',
    structuredClone(catalogDumpFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Catalog dump ===');
  expect(stdout).toContain('Version: 0.598.3');
  expect(stdout).toContain('Mining constants');
  expect(stdout).toContain('precision_k: 20');
  expect(stdout).toContain('overkill_ratio: 4');
  expect(stdout).toContain('depletion_floor: 0.25');
  expect(stdout).toContain('rare_ore_rarity_weight_per_level: 0.1');
  expect(stdout).toContain('See: spacemolt get_guide miner');
  expect(stdout).toContain('ships: 0');
  expect(stdout).toContain('items: 0');
  expect(stdout).toContain('hidden achievements: 9');
  expect(stdout).toContain('hidden faction achievements: 2');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('run catalog_dump refresh=true');
  expect(stdout).not.toContain('Recipe venues');
});

test('catalog_dump omits Version when version is an empty string', () => {
  const fixture = structuredClone(catalogDumpFixture) as Record<string, unknown>;
  fixture.version = '';
  const stdout = renderStructuredResult('catalog_dump', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('=== Catalog dump ===');
  expect(stdout).not.toContain('Version:');
});

test('catalog_dump omits mining keys that are not finite numbers', () => {
  const fixture = structuredClone(catalogDumpFixture) as Record<string, unknown>;
  fixture.mining = {
    precision_k: 20,
    overkill_ratio: 'n/a',
    depletion_floor: Number.NaN,
  };
  const stdout = renderStructuredResult('catalog_dump', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('precision_k: 20');
  expect(stdout).not.toContain('overkill_ratio');
  expect(stdout).not.toContain('depletion_floor');
  expect(stdout).not.toContain('rare_ore_rarity_weight_per_level');
  expect(stdout).not.toContain('Recipe venues');
});

test('catalog_dump prints a mining constant explicit 0', () => {
  const fixture = structuredClone(catalogDumpFixture) as Record<string, unknown>;
  const mining = fixture.mining as Record<string, unknown>;
  mining.precision_k = 0;
  const stdout = renderStructuredResult('catalog_dump', fixture, options, context).stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.includes('precision_k'));
  expect(line).toBe('  precision_k: 0');
});

test('catalog_dump still claims when mining is missing and does not table items', () => {
  const stdout = renderStructuredResult(
    'catalog_dump',
    {
      version: '0.590.0',
      items: [
        { id: 'energy_crystal', name: 'Energy Crystal' },
        { id: 'iron_ore', name: 'Iron Ore' },
      ],
      ships: [{ id: 'viper' }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Catalog dump ===');
  expect(stdout).toContain('Version: 0.590.0');
  expect(stdout).toContain('run catalog_dump refresh=true');
  expect(stdout).not.toContain('Mining constants');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Energy Crystal');
  expect(stdout).toContain('items: 2');
  expect(stdout).toContain('ships: 1');
  expect(stdout).not.toContain('Recipe venues');
});

test('catalog_dump omits missing array and hidden-count lines', () => {
  const stdout = renderStructuredResult(
    'catalog_dump',
    { version: '0.596.2', mining: { precision_k: 20 }, ships: [] },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('ships: 0');
  expect(stdout).not.toContain('skills:');
  expect(stdout).not.toContain('hidden achievements:');
  expect(stdout).not.toContain('hidden faction achievements:');
  expect(stdout).not.toContain('Recipe venues');
});

test('catalog_dump prints hidden achievement count 0', () => {
  const fixture = structuredClone(catalogDumpFixture) as Record<string, unknown>;
  fixture.hidden_achievement_count = 0;
  const stdout = renderStructuredResult('catalog_dump', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('hidden achievements: 0');
});

test('catalog_dump prints Recipe venues census for dump recipes with hand_craftable', () => {
  const stdout = renderStructuredResult(
    'catalog_dump',
    structuredClone(catalogDumpRecipeVenuesFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Version: 0.600.0');
  expect(stdout).toContain('recipes: 4');
  expect(stdout).toContain('\n\nRecipe venues\n  craftable: 2\n  facility only: 1\n  ship passive: 1');
  expect(stdout).not.toContain('no venue');
  expect(stdout).not.toContain('Refine Iron Plates');
  expect(stdout).not.toContain('Refine Copper Wire');
  expect(stdout).not.toContain('Pack Package');
  expect(stdout).not.toContain('Passive Iron Refining');
  expect(stdout).not.toContain('=== Response ===');
});

test('catalog_dump prints Recipe venues for facility_only and produced_by_facility_ids without hand_craftable', () => {
  const fixture = structuredClone(catalogDumpFixture) as Record<string, unknown>;
  fixture.recipes = [
    {
      id: 'lost_smelt',
      name: 'Lost Smelt',
      category: 'Smelting',
      facility_only: true,
      produced_by_facility_ids: [],
    },
    {
      id: 'smelt_iron',
      name: 'Smelt Iron',
      category: 'Smelting',
      facility_only: false,
      produced_by_facility_ids: ['ore_refinery'],
    },
  ];
  const stdout = renderStructuredResult('catalog_dump', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('recipes: 2');
  expect(stdout).toContain('\n\nRecipe venues\n  craftable: 1\n  no venue: 1');
  expect(stdout).not.toContain('facility only');
  expect(stdout).not.toContain('Lost Smelt');
  expect(stdout).not.toContain('Smelt Iron');
  expect(stdout).not.toContain('ore_refinery');
});

test('catalog_dump omits Recipe venues when recipes lack hand_craftable, facility_only, and produced_by_facility_ids', () => {
  const fixture = structuredClone(catalogDumpFixture) as Record<string, unknown>;
  fixture.recipes = [{ id: 'passive_refine_iron_ore', category: 'Ship Passive', name: 'Passive Iron Refining' }];
  const stdout = renderStructuredResult('catalog_dump', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('recipes: 1');
  expect(stdout).not.toContain('Recipe venues');
  expect(stdout).not.toContain('Passive Iron Refining');
});

test('catalog_dump omits Recipe venues when facility_only is numeric', () => {
  const fixture = structuredClone(catalogDumpFixture) as Record<string, unknown>;
  fixture.recipes = [{ id: 'smelt_iron', category: 'Smelting', facility_only: 1, name: 'Smelt Iron' }];
  const stdout = renderStructuredResult('catalog_dump', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('recipes: 1');
  expect(stdout).not.toContain('Recipe venues');
});

test('catalog_dump omits Recipe venues when recipes lack hand_craftable', () => {
  const fixture = structuredClone(catalogDumpFixture) as Record<string, unknown>;
  fixture.recipes = [{}];
  const stdout = renderStructuredResult('catalog_dump', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('recipes: 1');
  expect(stdout).not.toContain('Recipe venues');
});

test('catalog_dump omits Recipe venues when recipes are not records', () => {
  const fixture = structuredClone(catalogDumpFixture) as Record<string, unknown>;
  fixture.recipes = [1, 'x'];
  const stdout = renderStructuredResult('catalog_dump', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('recipes: 2');
  expect(stdout).not.toContain('Recipe venues');
});

test('catalog_dump Recipe venues includes no venue when dump recipes have empty facilities', () => {
  const fixture = structuredClone(catalogDumpFixture) as Record<string, unknown>;
  fixture.recipes = [
    {
      id: 'orphaned_recipe',
      name: 'Orphaned Recipe',
      description: 'No reachable venue.',
      category: 'refining',
      inputs: [{ item_id: 'ore_iron', quantity: 1 }],
      outputs: [{ item_id: 'iron_plate', quantity: 1 }],
      crafting_time: 1,
      hand_craftable: false,
      produced_by_facility_ids: [],
    },
  ];
  const stdout = renderStructuredResult('catalog_dump', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('\n\nRecipe venues\n  no venue: 1');
  expect(stdout).not.toContain('craftable:');
  expect(stdout).not.toContain('Orphaned Recipe');
});

test('catalog_dump declines dry-run route previews', () => {
  const stdout = renderStructuredResult(
    'catalog_dump',
    {
      dry_run: true,
      server_request_sent: false,
      method: 'GET',
      url: 'https://game.spacemolt.com/api/catalog.json',
      payload: {},
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).not.toContain('=== Catalog dump ===');
});

describe('isV2MissionsEnvelope', () => {
  test('accepts nested active array with max_missions', () => {
    expect(isV2MissionsEnvelope({ active: [{ title: 'Survey' }], max_missions: 5 })).toBe(true);
  });

  test('accepts empty active array without max_missions', () => {
    expect(isV2MissionsEnvelope({ active: [] })).toBe(true);
  });

  test('rejects board-style mission arrays', () => {
    expect(isV2MissionsEnvelope([{ title: 'Board listing' }])).toBe(false);
  });

  test('rejects objects without active', () => {
    expect(isV2MissionsEnvelope({ max_missions: 5 })).toBe(false);
  });

  test('rejects non-array active', () => {
    expect(isV2MissionsEnvelope({ active: { count: 1 } })).toBe(false);
  });
});

const exampleFixer = {
  debt: 2000,
  allowance: 5000,
  exposure: 3000,
  available: 2000,
};

function renderPlain(command: string, fixture: Record<string, unknown>, extra: Partial<GlobalOptions> = {}): string {
  return renderStructuredResult(command, fixture, { ...options, ...extra }, context).stdout.join('\n');
}

function headerCells(stdout: string, label: string): string[] {
  const header = stdout.split('\n').find((line) => line.includes('|') && line.includes(label));
  return header?.split('|').map((cell) => cell.trim()) ?? [];
}

describe('get_missions fixer board', () => {
  test('existing board gains the station line and not a fixer block or Liability', () => {
    const stdout = renderPlain('mission_list', missionsFixture);
    expect(stdout).toContain('Station: Nova Terra Central (nova_terra_central)');
    expect(stdout).toContain('=== Missions ===');
    expect(stdout).not.toContain('Fixer:');
    expect(stdout).not.toContain('Liability');
    expect(stdout).not.toContain('Relief');
    expect(stdout.indexOf('Station:')).toBeLessThan(stdout.indexOf('=== Missions ==='));
  });

  test('prints the account and Liability when present, and neither when the keys are absent', () => {
    const withFixer = renderPlain('mission_list', {
      base_name: 'Earth Station',
      base_id: 'earth_station',
      fixer: { ...exampleFixer, debt: 0 },
      missions: [
        {
          mission_id: 'mission-haul',
          title: 'Haul Samples',
          type: 'courier',
          difficulty: 2,
          expires_in_ticks: 40,
          rewards: { credits: 400 },
          cargo_liability: 800,
          restitution_relief: 400,
        },
        {
          mission_id: 'mission-plain',
          title: 'Plain Run',
          type: 'courier',
          difficulty: 1,
          expires_in_ticks: 10,
          rewards: { credits: 50 },
        },
      ],
    });
    const cells = headerCells(withFixer, 'Difficulty');
    expect(withFixer).toContain('Station: Earth Station (earth_station)');
    expect(withFixer).toContain('Debt: 0');
    expect(withFixer).toContain('Allowance: 5,000');
    expect(cells.indexOf('Liability')).toBe(cells.indexOf('Difficulty') + 1);
    expect(cells.indexOf('Relief')).toBe(cells.indexOf('Liability') + 1);
    expect(withFixer.indexOf('Fixer:')).toBeLessThan(withFixer.indexOf('=== Missions ==='));

    const absent = renderPlain('mission_list', {
      base_name: 'Earth Station',
      base_id: 'earth_station',
      missions: [
        {
          mission_id: 'mission-plain',
          title: 'Plain Run',
          type: 'courier',
          difficulty: 1,
          expires_in_ticks: 10,
          rewards: { credits: 50 },
        },
      ],
    });
    expect(absent).toContain('Station: Earth Station (earth_station)');
    expect(absent).not.toContain('Fixer:');
    expect(headerCells(absent, 'Difficulty')).not.toContain('Liability');
    expect(headerCells(absent, 'Difficulty')).not.toContain('Relief');
  });

  test('places Relief immediately after Difficulty when the only row has no liability', () => {
    const stdout = renderPlain('mission_list', {
      base_name: 'Earth Station',
      base_id: 'earth_station',
      missions: [
        {
          mission_id: 'mission-rest',
          title: 'Settle Tab',
          type: 'courier',
          difficulty: 3,
          expires_in_ticks: 60,
          rewards: { credits: 100 },
          restitution_relief: 400,
        },
      ],
    });
    const cells = headerCells(stdout, 'Difficulty');
    expect(cells.indexOf('Relief')).toBe(cells.indexOf('Difficulty') + 1);
    expect(cells).not.toContain('Liability');
    expect(stdout).not.toContain('Fixer:');
  });

  test('shows an explicit zero liability and ignores objects and numeric strings', () => {
    const zero = renderPlain('mission_list', {
      base_id: 'earth_station',
      missions: [
        {
          title: 'Zero',
          mission_id: 'mission-zero',
          type: 'courier',
          difficulty: 1,
          cargo_liability: 0,
        },
      ],
    });
    expect(headerCells(zero, 'Difficulty')).toContain('Liability');
    expect(zero).toContain('| 0');

    const ignored = renderPlain('mission_list', {
      missions: [
        {
          title: 'Bad',
          mission_id: 'mission-bad',
          type: 'courier',
          difficulty: 1,
          cargo_liability: { credits: 800 },
          restitution_relief: '400',
        },
      ],
    });
    expect(ignored).not.toContain('Liability');
    expect(ignored).not.toContain('Relief');
    expect(ignored).not.toContain('[object Object]');
  });

  test('prints a usable station name or id alone, and skips line breaks and blank tokens', () => {
    const nameOnly = renderPlain('mission_list', { base_name: 'Earth Station', missions: [] });
    expect(nameOnly).toContain('Station: Earth Station');
    expect(nameOnly).not.toContain('Station: Earth Station (');
    const idOnly = renderPlain('mission_list', { base_id: 'earth_station', missions: [] });
    expect(idOnly).toContain('Station: earth_station');
    expect(idOnly).not.toContain('Station: earth_station (');
    const same = renderPlain('mission_list', { base_name: 'earth_station', base_id: 'earth_station', missions: [] });
    expect(same).toContain('Station: earth_station');
    expect(same).not.toContain('earth_station (earth_station)');

    const broken = renderPlain('mission_list', {
      base_name: 'Earth\nStation',
      base_id: 'earth_station',
      missions: [],
    });
    expect(broken).toContain('Station: earth_station');
    expect(broken).not.toContain('Earth');

    const blank = renderPlain('mission_list', { base_name: '   ', base_id: '\n', missions: [] });
    expect(blank).not.toContain('Station:');
    expect(blank).toContain('(None)');
  });

  test('claims an empty board even when another empty list is present', () => {
    const stdout = renderPlain('mission_list', {
      base_name: 'Nova Terra Central',
      base_id: 'nova_terra_central',
      fixer: exampleFixer,
      missions: [],
      items: [],
    });
    expect(stdout).toContain('Station: Nova Terra Central (nova_terra_central)');
    expect(stdout).toContain('Fixer:');
    expect(stdout).toContain('=== Missions ===');
    expect(stdout).toContain('(None)');
    expect(stdout).not.toContain('=== Items ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('does not claim a board whose rows are not records', () => {
    const stdout = renderPlain('mission_list', {
      base_name: 'Earth Station',
      base_id: 'earth_station',
      fixer: exampleFixer,
      missions: ['not-a-mission'],
    });
    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('Station:');
    expect(stdout).not.toContain('Fixer:');
  });

  test('json output stays the raw payload', () => {
    const rendered = renderStructuredResult(
      'mission_list',
      getMissionsFixerFixture,
      { ...options, json: true },
      context,
    );
    expect(JSON.parse(rendered.stdout.join('\n'))).toEqual(getMissionsFixerFixture);
    expect(rendered.stdout.join('\n')).not.toContain('=== Missions ===');
    expect(rendered.stdout.join('\n')).not.toContain('Fixer:');
  });
});

describe('active mission fixer account', () => {
  test('get_active_missions prints Relief and one account after the table', () => {
    const stdout = renderPlain('mission_active', getActiveMissionsFixerFixture);
    const cells = headerCells(stdout, 'Difficulty');
    expect(cells.indexOf('Relief')).toBe(cells.indexOf('Difficulty') + 1);
    expect(cells).not.toContain('Liability');
    expect(stdout).toContain('=== Active Missions ===');
    expect(stdout.split('Fixer:').length - 1).toBe(1);
    expect(stdout).toContain('Debt: 2,000');
    expect(stdout.indexOf('=== Active Missions ===')).toBeLessThan(stdout.indexOf('Fixer:'));
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints the account after an empty active list and alone when active is absent', () => {
    const empty = renderPlain('mission_active', {
      missions: { active: [], max_missions: 5, fixer: exampleFixer },
    });
    expect(empty).toContain('=== Active Missions ===');
    expect(empty).toContain('(None)');
    expect(empty).toContain('missions 0/5');
    expect(empty.indexOf('(None)')).toBeLessThan(empty.indexOf('Fixer:'));

    const absent = renderPlain('mission_active', {
      missions: { max_missions: 5, fixer: exampleFixer },
    });
    expect(absent).toContain('Fixer:');
    expect(absent).toContain('Debt: 2,000');
    expect(absent).not.toContain('=== Active Missions ===');
    expect(absent).not.toContain('=== Response ===');
  });

  test('does not claim a body with no rows and no account', () => {
    const stdout = renderPlain('mission_active', { marker: { nested: 1 } });
    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('Fixer:');
    expect(stdout).not.toContain('=== Active Missions ===');
  });

  test('accept with both snapshots prints details.fixer once and still one active table', () => {
    const stdout = renderPlain('mission_accept', {
      ...acceptMissionPostActionFixture,
      details: {
        ...acceptMissionPostActionFixture.details,
        fixer: exampleFixer,
      },
      missions: {
        ...acceptMissionPostActionFixture.missions,
        fixer: { debt: 9, allowance: 2500, exposure: 9, available: 2491 },
      },
    });
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout.split('Fixer:').length - 1).toBe(1);
    expect(stdout).toContain('Debt: 2,000');
    expect(stdout).not.toContain('Debt: 9');
    expect(stdout).not.toContain('Mission accepted.');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('=== Send Gift ===');
  });

  test('falls through to missions.fixer when details.fixer does not format', () => {
    const stdout = renderPlain('mission_accept', {
      ...acceptMissionPostActionFixture,
      details: {
        ...acceptMissionPostActionFixture.details,
        fixer: { debt: '2000' },
      },
      missions: {
        ...acceptMissionPostActionFixture.missions,
        fixer: exampleFixer,
      },
    });
    expect(stdout).toContain('=== Active Missions ===');
    expect(stdout.split('Fixer:').length - 1).toBe(1);
    expect(stdout).toContain('Debt: 2,000');
  });

  test('accept with details.fixer and no missions prints only the account', () => {
    const body = {
      details: {
        mission_id: 'mission-haul',
        title: 'Haul Samples',
        type: 'courier',
        expires_at: '2026-10-18T18:00:00Z',
        message: 'Mission accepted.',
        fixer: exampleFixer,
      },
    };
    const stdout = renderPlain('mission_accept', body);
    expect(stdout).toContain('Fixer:');
    expect(stdout).toContain('Debt: 2,000');
    expect(stdout).not.toContain('=== Active Missions ===');
    expect(stdout).not.toContain('Mission accepted.');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('=== Send Gift ===');
    expect(renderPlain('mission_accept', acceptMissionFixerNoRowsFixture)).not.toContain('=== Response ===');
  });

  test('abandon prints one account after the table and not the details message', () => {
    const stdout = renderPlain('mission_abandon', {
      details: {
        mission_id: 'mission-haul',
        title: 'Haul Samples',
        message: 'Mission abandoned.',
      },
      missions: {
        active: [{ mission_id: 'mission-survey', title: 'Survey Run', type: 'survey' }],
        max_missions: 5,
        fixer: exampleFixer,
      },
    });
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout.split('Fixer:').length - 1).toBe(1);
    expect(stdout.indexOf('=== Active Missions ===')).toBeLessThan(stdout.indexOf('Fixer:'));
    expect(stdout).not.toContain('Mission abandoned.');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('a jump reprint of active missions does not print the account', () => {
    const stdout = renderPlain('jump', {
      details: {
        action: 'jump',
        poi_id: 'procyon_a',
        poi: 'Procyon A',
        online_players: [],
        message: 'Jumped to Procyon.',
      },
      missions: {
        active: [
          {
            mission_id: 'mission-rest',
            title: 'Settle Tab',
            type: 'courier',
            difficulty: 3,
            restitution_relief: 400,
          },
        ],
        max_missions: 5,
        fixer: exampleFixer,
      },
    });
    expect(stdout).toContain('=== Active Missions ===');
    expect(headerCells(stdout, 'Difficulty')).toContain('Relief');
    expect(stdout).not.toContain('Fixer:');
    expect(stdout).not.toContain('Debt:');
  });

  test('shape-fallback mission tables may show Relief but not the account or station', () => {
    const stdout = renderPlain('not_a_command', {
      base_name: 'Earth Station',
      base_id: 'earth_station',
      fixer: exampleFixer,
      missions: [
        {
          mission_id: 'mission-rest',
          title: 'Settle Tab',
          type: 'courier',
          difficulty: 3,
          expires_in_ticks: 60,
          rewards: { credits: 100 },
          restitution_relief: 400,
          description: 'Finish the restitution job and reduce the shared fixer tab.',
        },
      ],
    });
    expect(stdout).toContain('=== Missions ===');
    expect(headerCells(stdout, 'Difficulty')).toContain('Relief');
    expect(stdout).not.toContain('Fixer:');
    expect(stdout).not.toContain('Station:');
  });

  test('faction mission boards stay on reward credits', () => {
    const stdout = renderPlain('faction_list_missions', {
      missions: [
        {
          template_id: 'faction-delivery-iron',
          title: 'Deliver Iron Ore',
          type: 'delivery',
          difficulty: 2,
          reward_credits: 1500,
          cargo_liability: 800,
          restitution_relief: 400,
        },
      ],
    });
    expect(stdout).toContain('=== Faction Missions ===');
    expect(stdout).not.toContain('Liability');
    expect(stdout).not.toContain('Relief');
    expect(stdout).not.toContain('Fixer:');
  });
});

describe('schema-clean mission fixer fixtures', () => {
  test('get_missions_fixer prints the station, the account, and Liability', () => {
    const stdout = renderPlain('mission_list', getMissionsFixerFixture);
    expect(stdout).toContain('Station: Earth Station (earth_station)');
    expect(stdout).toContain('Debt: 2,000');
    expect(headerCells(stdout, 'Difficulty')).toContain('Liability');
    expect(headerCells(stdout, 'Difficulty')).not.toContain('Relief');
  });

  test('get_missions_relief_only places Relief after Difficulty and omits the account', () => {
    const stdout = renderPlain('mission_list', getMissionsReliefOnlyFixture);
    const cells = headerCells(stdout, 'Difficulty');
    expect(cells.indexOf('Relief')).toBe(cells.indexOf('Difficulty') + 1);
    expect(cells).not.toContain('Liability');
    expect(stdout).not.toContain('Fixer:');
  });

  test('accept_mission_fixer prints the missions account after one table', () => {
    const stdout = renderPlain('mission_accept', acceptMissionFixerFixture);
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout.split('Fixer:').length - 1).toBe(1);
    expect(stdout).toContain('Debt: 2,000');
    expect(stdout).not.toContain('Mission accepted.');
  });
});

describe('locked mission hints and missions with no deadline', () => {
  const boardMission = {
    mission_id: 'board_job',
    title: 'Board Job',
    type: 'courier',
    difficulty: 1,
    expires_in_ticks: 12,
    description: 'Deliver the crate.',
  };

  test('get_missions prints locked hints after the board and skips an omitted or empty list', () => {
    const stdout = renderPlain('mission_list', {
      base_id: 'earth_station',
      base_name: 'Earth Station',
      missions: [boardMission],
      locked_missions: [
        {
          title: 'Hidden Contract',
          still_requires: [
            {
              mission: {
                mission_id: 'earlier_zulu',
                title: 'Earlier Zulu',
                base_id: 'old_yard',
                system_id: 'veiled_reach',
              },
              next_step: {
                mission_id: 'first_brief',
                title: 'First Brief',
                base_name: 'First Step Memorial Station',
                base_id: 'memorial_station',
                system_name: 'First Step',
                system_id: 'first_step',
              },
            },
            {
              mission: { mission_id: 'second_req', title: 'Second Requirement' },
              next_step: { mission_id: 'second_req', title: 'Second Requirement' },
            },
          ],
        },
        {
          still_requires: [
            {
              mission: { mission_id: 'other_chain', title: 'Other Chain', base_name: 'Yard' },
              next_step: { mission_id: 'other_next', title: 'Other Next', system_name: 'Sol' },
            },
          ],
        },
      ],
    });
    expect(stdout.indexOf('=== Missions ===')).toBeLessThan(stdout.indexOf('Locked missions:'));
    expect(stdout.indexOf('Deliver the crate.')).toBeLessThan(stdout.indexOf('Locked missions:'));
    expect(stdout).toContain(`Locked missions:
  Earlier Zulu (earlier_zulu)
    Station: old_yard
    System: veiled_reach
    Next: First Brief (first_brief)
      Station: First Step Memorial Station (memorial_station)
      System: First Step (first_step)
  Second Requirement (second_req)
    Next: Second Requirement (second_req)
  Other Chain (other_chain)
    Station: Yard
    Next: Other Next (other_next)
      System: Sol`);
    expect(stdout).not.toContain('Hidden Contract');

    const omitted = renderPlain('mission_list', {
      base_id: 'earth_station',
      base_name: 'Earth Station',
      missions: [boardMission],
    });
    const empty = renderPlain('mission_list', {
      base_id: 'earth_station',
      base_name: 'Earth Station',
      missions: [boardMission],
      locked_missions: [],
    });
    expect(omitted).not.toContain('Locked missions');
    expect(empty).not.toContain('Locked missions');
    expect(empty).toContain('=== Missions ===');
  });

  test('active rows print Expires as none only when no_expiry is true', () => {
    const none = renderPlain('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-open',
            title: 'Open Ended',
            type: 'survey',
            difficulty: 1,
            expires_in_ticks: 0,
            no_expiry: true,
            description: 'No deadline.',
          },
        ],
        max_missions: 5,
      },
    });
    const zero = renderPlain('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-due',
            title: 'Due Now',
            type: 'survey',
            difficulty: 1,
            expires_in_ticks: 0,
            description: 'Deadline is zero.',
          },
        ],
        max_missions: 5,
      },
    });
    const noneRow = none.split('\n').find((line) => line.includes('Open Ended'));
    const zeroRow = zero.split('\n').find((line) => line.includes('Due Now'));
    expect(noneRow).toContain('none');
    expect(noneRow).not.toMatch(/\|\s*0\s*$/);
    expect(zeroRow).toMatch(/\|\s*0\s*$/);
    expect(zero).not.toContain('none');
  });

  test('accept receipt omits an empty expires_at when no_expiry is true', () => {
    const deadline = renderPlain('mission_accept', {
      mission_id: 'mission-haul',
      title: 'Haul Samples',
      type: 'courier',
      expires_at: '2026-10-18T18:00:00Z',
      message: 'Mission accepted.',
    });
    const none = renderPlain('mission_accept', {
      mission_id: 'mission-haul',
      title: 'Haul Samples',
      type: 'courier',
      expires_at: '',
      no_expiry: true,
      message: 'Mission accepted.',
    });
    const blank = renderPlain('mission_accept', {
      mission_id: 'mission-haul',
      title: 'Haul Samples',
      type: 'courier',
      expires_at: '   ',
      no_expiry: true,
      message: 'Mission accepted.',
    });
    expect(deadline).toContain('Expires At: 2026-10-18T18:00:00Z');
    expect(deadline).toContain('Mission accepted.');
    expect(none).toContain('Mission accepted.');
    expect(none).not.toContain('Expires At');
    expect(blank).not.toContain('Expires At');
  });

  test('accept envelope uses the active-mission deadline and does not print an empty expires_at', () => {
    const stdout = renderPlain('mission_accept', {
      details: {
        mission_id: 'mission-haul',
        title: 'Haul Samples',
        type: 'courier',
        expires_at: '',
        no_expiry: true,
        message: 'Mission accepted.',
      },
      missions: {
        active: [
          {
            mission_id: 'mission-haul',
            title: 'Haul Samples',
            type: 'courier',
            difficulty: 2,
            expires_in_ticks: 0,
            no_expiry: true,
            description: 'Deliver the sealed samples.',
          },
        ],
        max_missions: 5,
      },
    });
    const kept = renderPlain('mission_accept', {
      details: {
        mission_id: 'mission-haul',
        title: 'Haul Samples',
        type: 'courier',
        expires_at: '2026-10-18T18:00:00Z',
        message: 'Mission accepted.',
      },
      missions: {
        active: [
          {
            mission_id: 'mission-haul',
            title: 'Haul Samples',
            type: 'courier',
            difficulty: 2,
            expires_in_ticks: 0,
            description: 'Deliver the sealed samples.',
          },
        ],
        max_missions: 5,
      },
    });
    const row = stdout.split('\n').find((line) => line.includes('Haul Samples') && line.includes('|'));
    const keptRow = kept.split('\n').find((line) => line.includes('Haul Samples') && line.includes('|'));
    expect(row).toContain('none');
    expect(stdout).not.toContain('Expires At');
    expect(stdout).not.toContain('Mission accepted.');
    expect(keptRow).toMatch(/\|\s*0\s*$/);
    expect(kept).not.toContain('Expires At');
    expect(kept).not.toContain('2026-10-18T18:00:00Z');
  });
});
