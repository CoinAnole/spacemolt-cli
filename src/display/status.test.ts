import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GlobalOptions } from '../types.ts';
import { hexColor } from './ansi.ts';
import { renderStructuredResult } from './index.ts';
import {
  adultLeviathanContact,
  getLocationFixture,
  getLocationLeviathansFixture,
  getLocationResourcesFixture,
  getLocationStarSightingsFixture,
  getMapFixture,
  getMapStarlessFixture,
  getMapSystemFixture,
  getStateLeviathansFixture,
  getStateModuleDrawFixture,
  getStateSnapshotFixture,
  getStatusDetainedFixture,
  getStatusFixture,
  getStatusModuleDrawFixture,
  getStatusOverCapacityFixture,
  getStatusResourcesFixture,
  getSystemAgentsFixture,
  interactPoiFixture,
  jumpFixture,
  jumpSurveyMissionsEnvelope,
  juvenileLeviathanContact,
  nearbyArenaFixture,
  nearbyArenaFleesFixture,
  nearbyBossFixture,
  nearbyFixture,
  payBountyFixture,
  playerArenaFixture,
  playerProfileFixture,
  poiArenaFixture,
  poiInfoFixture,
  poiWorkabilityFixture,
  scanCreatureFixture,
  scanFixture,
  scanPoiEmptyFixture,
  scanPoiFixture,
  skillsFixture,
  stationPoiContrabandDefaultFixture,
  stationPoiInfoFixture,
  subscribeObservationArenaFixture,
  subscribeObservationFixture,
  systemInfoFixture,
} from './status.fixtures.ts';
import { resolveShortStatusLocation } from './status.ts';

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
      return new Date('2026-07-18T00:00:00.000Z');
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

test('renders creature scan identity, hull, and revealed wildlife details in order', () => {
  const rendered = renderStructuredResult('scan', structuredClone(scanCreatureFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(rendered.stderr).toEqual([]);
  expect(stdout).toContain('=== Scan Result ===');
  expect(stdout).toContain('Target: creature-ember-grazer-1');
  expect(stdout).toContain('Hull: 80');
  expect(stdout).toContain(
    'Description: Heat-tolerant grazers that drift between vent plumes, skittish unless the herd is boxed in.',
  );
  expect(stdout).toContain('Revealed:');
  expect(stdout.indexOf('Hull:')).toBeLessThan(stdout.indexOf('Description:'));
  expect(stdout.indexOf('Description:')).toBeLessThan(stdout.indexOf('Revealed:'));
  expect(stdout).not.toContain('fit_crew');
  expect(stdout).not.toContain('fit_marines');

  const revealLines = ['Species: Ember Grazer', 'Role: grazer', 'Danger: low', 'Ranchable: yes'];
  const revealIndexes = revealLines.map((line) => stdout.indexOf(line));
  expect(revealIndexes.every((index) => index >= 0)).toBe(true);
  expect(revealIndexes).toEqual([...revealIndexes].sort((left, right) => left - right));
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('NaN');
  expect(stdout).not.toContain('undefined');
  expect(stdout).not.toContain('[object Object]');
});

test('scan prints Hull: 0', () => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  fixture.hull = 0;
  const stdout = renderStructuredResult('scan', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Hull: 0');
});

test('scan prints Shield: 0', () => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  fixture.shield = 0;
  const stdout = renderStructuredResult('scan', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Shield: 0');
});

test('scan branded creature prints Branded, Brand, and Ranch before Revealed', () => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  fixture.branded = true;
  fixture.brand_faction = '[RNC] Ranchers Co-op';
  fixture.brand_ranch = 'cloudbank-ranch';
  const stdout = renderScan(fixture);

  expect(stdout).toContain('Branded: yes');
  expect(stdout).toContain('Brand: [RNC] Ranchers Co-op');
  expect(stdout).toContain('Ranch: cloudbank-ranch');
  expect(stdout).not.toContain('Branded: true');
  expect(stdout).not.toContain('Branded: false');
  expect(stdout.indexOf('Description:')).toBeLessThan(stdout.indexOf('Branded: yes'));
  expect(stdout.indexOf('Branded: yes')).toBeLessThan(stdout.indexOf('Brand:'));
  expect(stdout.indexOf('Brand:')).toBeLessThan(stdout.indexOf('Ranch:'));
  expect(stdout.indexOf('Ranch:')).toBeLessThan(stdout.indexOf('Revealed:'));
  expect(stdout).not.toContain('=== Response ===');
});

test('scan with branded true and no strings prints only Branded: yes', () => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  fixture.branded = true;
  const stdout = renderScan(fixture);

  expect(stdout).toContain('Branded: yes');
  expect(stdout).not.toContain('Brand:');
  expect(stdout).not.toContain('Ranch:');
  expect(stdout.indexOf('Description:')).toBeLessThan(stdout.indexOf('Branded: yes'));
  expect(stdout.indexOf('Branded: yes')).toBeLessThan(stdout.indexOf('Revealed:'));
});

test('scan with branded false and no strings prints no brand lines', () => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  fixture.branded = false;
  const stdout = renderScan(fixture);

  expect(stdout).not.toContain('Branded:');
  expect(stdout).not.toContain('Brand:');
  expect(stdout).not.toContain('Ranch:');
  expect(stdout).toContain('Description:');
  expect(stdout).toContain('Revealed:');
});

test.each([1, 'true'])('scan does not print Branded for a non-boolean branded value (%s)', (branded) => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  fixture.branded = branded;
  const stdout = renderScan(fixture);

  expect(stdout).toContain('=== Scan Result ===');
  expect(stdout).not.toContain('Branded:');
  expect(stdout).toContain('Revealed:');
});

test('scan with branded false still prints non-empty Brand and Ranch strings', () => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  fixture.branded = false;
  fixture.brand_faction = '[RNC] Ranchers Co-op';
  fixture.brand_ranch = '  ';
  const stdout = renderScan(fixture);

  expect(stdout).not.toContain('Branded:');
  expect(stdout).toContain('Brand: [RNC] Ranchers Co-op');
  expect(stdout).not.toContain('Ranch:');
  expect(stdout.indexOf('Description:')).toBeLessThan(stdout.indexOf('Brand:'));
  expect(stdout.indexOf('Brand:')).toBeLessThan(stdout.indexOf('Revealed:'));
});

function fittedRow(stdout: string, needle: string): Record<string, string> {
  const lines = stdout.split('\n');
  const start = lines.findIndex((line) => line.includes('=== Fitted ==='));
  const block = start < 0 ? [] : lines.slice(start, start + 20);
  const header = block.find((line) => line.includes('|') && line.includes('Type') && !line.includes('---'));
  const row = block.find(
    (line) => line.includes('|') && line.includes(needle) && !line.includes('---') && line !== header,
  );
  const headers = (header ?? '').split('|').map((part) => part.trim());
  const cells = (row ?? '').split('|').map((part) => part.trim());
  return Object.fromEntries(headers.map((name, index) => [name, cells[index] ?? '']));
}

test('direct creature scan prints hunt restrictions after brand lines and before revealed info', () => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  fixture.branded = true;
  fixture.brand_faction = '[RNC] Ranchers Co-op';
  fixture.brand_ranch = 'cloudbank-ranch';
  fixture.hunt_restrictions = ['  [SOL] hunting  ', '', '   ', '[RNC] livestock', 1, null];
  const stdout = renderScan(fixture);

  expect(stdout).toContain('Hunt restrictions:   [SOL] hunting  , [RNC] livestock');
  expect(stdout.indexOf('Ranch:')).toBeLessThan(stdout.indexOf('Hunt restrictions:'));
  expect(stdout.indexOf('Hunt restrictions:')).toBeLessThan(stdout.indexOf('Revealed:'));
  expect(stdout).not.toContain('Hunt restrictions: none');
  expect(stdout).not.toContain('lawful');
  expect(stdout).not.toContain('Defense');
  expect(stdout).not.toContain('=== Response ===');
});

test.each([
  ['omitted', undefined],
  ['non-array', '[SOL] hunting'],
  ['empty', []],
  ['blank strings', ['', '   ', 4, null]],
] as const)('direct scan prints no hunt restriction line when the list is %s', (_label, value) => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  if (value !== undefined) fixture.hunt_restrictions = value;
  const stdout = renderScan(fixture);

  expect(stdout).toContain('Revealed:');
  expect(stdout).not.toContain('Hunt restrictions');
  expect(stdout).not.toContain('none');
  expect(stdout).not.toContain('lawful');
});

test('direct scan prints a fitted table after ship lines and before revealed info', () => {
  const stdout = renderScan({
    ...structuredClone(scanFixture),
    scan_power: 10,
    fitted: [
      'skip',
      null,
      { type_id: '  ', loaded_ammo_id: '   ', current_ammo: 1.5 },
      { type_id: 'laser', loaded_ammo_id: 'pulse', current_ammo: 0 },
      { type_id: 'empty_gun' },
      { current_ammo: -0 },
      { loaded_ammo_id: '  missile  ', current_ammo: '4' },
    ],
  });

  expect(stdout.indexOf('Cloaked:')).toBeLessThan(stdout.indexOf('=== Fitted ==='));
  expect(stdout.indexOf('=== Fitted ===')).toBeLessThan(stdout.indexOf('Revealed:'));
  expect(stdout).not.toContain('skip');
  expect(stdout).not.toContain('unknown');
  expect(stdout).not.toContain('Fitted: (none)');
  expect(fittedRow(stdout, 'laser')).toEqual({ Type: 'laser', Ammo: 'pulse', Rounds: '0' });
  expect(fittedRow(stdout, 'empty_gun')).toEqual({ Type: 'empty_gun', Ammo: '', Rounds: '' });
  expect(fittedRow(stdout, 'missile')).toEqual({ Type: '', Ammo: 'missile', Rounds: '' });
  const blank = stdout
    .split('\n')
    .find(
      (line) =>
        line.includes('|') &&
        !line.includes('Type') &&
        !line.includes('---') &&
        !line.includes('laser') &&
        !line.includes('empty_gun') &&
        !line.includes('missile'),
    );
  expect(blank?.split('|').map((part) => part.trim())).toEqual(['', '', '']);
  expect(stdout).not.toContain('=== Response ===');
});

test('direct scan prints Fitted: (none) for an empty array and nothing when fitted is omitted or not an array', () => {
  const empty = renderScan({ ...structuredClone(scanFixture), fitted: [] });
  expect(empty).toContain('Fitted: (none)');
  expect(empty).not.toContain('=== Fitted ===');
  expect(empty).not.toContain('unknown');
  expect(empty.indexOf('Cloaked:')).toBeLessThan(empty.indexOf('Fitted: (none)'));
  expect(empty.indexOf('Fitted: (none)')).toBeLessThan(empty.indexOf('Revealed:'));

  const omitted = renderScan(scanFixture);
  expect(omitted).not.toContain('Fitted');
  expect(omitted).not.toContain('unknown');

  for (const fitted of ['laser', { type_id: 'laser' }, 60, null]) {
    const stdout = renderScan({ ...structuredClone(scanFixture), fitted });
    expect(stdout).not.toContain('Fitted');
    expect(stdout).not.toContain('laser');
    expect(stdout).not.toContain('unknown');
  }
});

test('direct scan skips a fitted array that contains no module objects', () => {
  const stdout = renderScan({ ...structuredClone(scanFixture), fitted: ['laser', null, 1] });
  expect(stdout).toContain('Target: Ibis');
  expect(stdout).not.toContain('Fitted');
  expect(stdout).not.toContain('laser');
  expect(stdout).not.toContain('=== Response ===');
});

test('remote poi scan does not print hunt restrictions or fitted modules', () => {
  const stdout = renderScan({
    ...structuredClone(scanPoiFixture),
    hunt_restrictions: ['[SOL] hunting'],
    fitted: [{ type_id: 'laser', loaded_ammo_id: 'pulse', current_ammo: 4 }],
  });

  expect(stdout).toContain('POI: sol_central');
  expect(stdout).not.toContain('Hunt restrictions');
  expect(stdout).not.toContain('[SOL] hunting');
  expect(stdout).not.toContain('Fitted');
  expect(stdout).not.toContain('laser');
  expect(stdout).not.toContain('=== Response ===');
});

test('scan omits Description when the lore string is already in revealed_info', () => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  const description = fixture.description;
  fixture.revealed_info = [...(fixture.revealed_info as string[]), description];
  const stdout = renderStructuredResult('scan', fixture, options, context).stdout.join('\n');

  expect(stdout).not.toContain(`Description: ${description}`);
  expect(stdout).toContain(String(description));
  expect(stdout.split(String(description)).length - 1).toBe(1);
});

test('scan omits Description when revealed_info is an object containing the lore', () => {
  const fixture = structuredClone(scanCreatureFixture) as Record<string, unknown>;
  const description = fixture.description;
  fixture.revealed_info = { lore: description };
  const stdout = renderStructuredResult('scan', fixture, options, context).stdout.join('\n');

  expect(stdout).not.toContain(`Description: ${description}`);
  expect(stdout).toContain(`  lore: ${description}`);
});

test('scan formatter declines a malformed shape without a target identity', () => {
  const malformed = { revealed_info: ['Species: Ember Grazer'] };
  const rendered = renderStructuredResult('scan', malformed, options, context);

  expect(rendered.stdout.join('\n')).toContain('=== Response ===');
});

function renderScan(fixture: Record<string, unknown>, renderOptions: GlobalOptions = options): string {
  const rendered = renderStructuredResult('scan', structuredClone(fixture), renderOptions, context);
  expect(rendered.success).toBe(true);
  expect(rendered.stderr).toEqual([]);
  return rendered.stdout.join('\n');
}

const SENSED_SIGNATURE_LINE = 'Cloaked signature sensed, not identified (10 power below detection).';

const scanColorOptions: GlobalOptions = { ...options, plain: false };

test('remote poi scan prints the contact layout under Scan Result', () => {
  const stdout = renderScan(scanPoiFixture);

  expect(stdout).toContain('=== Scan Result ===');
  expect(stdout).not.toContain('=== Faction Scan ===');
  expect(stdout).toContain('POI: sol_central');
  expect(stdout).toContain('Scan power: 20');
  expect(stdout).toContain(SENSED_SIGNATURE_LINE);
  expect(stdout).not.toContain('Signature detected.');
  expect(stdout).toContain('Target: earth_station');
  expect(stdout).toContain('=== Players ===');
  expect(stdout).toContain('Wisp');
  expect(stdout).toContain('player-1');
  expect(stdout).toContain('=== Empire NPCs ===');
  expect(stdout).toContain('Patrol');
  expect(stdout).toContain('Pirates (1):');
  expect(stdout).toContain('  Raider (skiff) - raider - Admiral Kael');
  expect(stdout).toContain('Leviathans (1):');
  expect(stdout).toContain('  Adult Molt Leviathan [lev-molt-1] (molt_leviathan) - adult - hull 800/1200 - aggressive');
  expect(stdout).toContain('Revealed:');
  expect(stdout).toContain('  cloaked');
  expect(stdout).not.toContain('Success:');
  expect(stdout).not.toContain('Ship:');
  expect(stdout).not.toContain('Branded:');
  expect(stdout).not.toContain('Target Id:');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout.indexOf(SENSED_SIGNATURE_LINE)).toBeLessThan(stdout.indexOf('Target: earth_station'));
  expect(stdout.indexOf('Target: earth_station')).toBeLessThan(stdout.indexOf('=== Players ==='));
  expect(stdout.indexOf('=== Players ===')).toBeLessThan(stdout.indexOf('=== Empire NPCs ==='));
  expect(stdout.indexOf('=== Empire NPCs ===')).toBeLessThan(stdout.indexOf('Pirates (1):'));
  expect(stdout.indexOf('Pirates (1):')).toBeLessThan(stdout.indexOf('Leviathans (1):'));
  expect(stdout.indexOf('Leviathans (1):')).toBeLessThan(stdout.indexOf('Revealed:'));
  expect(stdout.split('\n').find((line) => line.includes(SENSED_SIGNATURE_LINE))).toBe(SENSED_SIGNATURE_LINE);
  expect(stdout).not.toContain('\x1b');
});

test('remote poi scan prints cloaked no', () => {
  const fixture = structuredClone(scanPoiFixture) as Record<string, unknown>;
  const contacts = fixture.contacts as Array<Record<string, unknown>>;
  const contact = contacts[0];
  if (!contact) throw new Error('expected scan contact');
  fixture.contacts = [{ ...contact, cloaked: false }];

  const stdout = renderScan(fixture);
  const playersStart = stdout.indexOf('=== Players ===');
  const playersEnd = stdout.indexOf('=== Empire NPCs ===');
  const players = stdout.slice(playersStart, playersEnd);
  expect(players).toContain('no');
  expect(players).not.toContain('yes');
});

test('remote poi scan omits the Cloaked column when cloaked is not boolean', () => {
  const fixture = structuredClone(scanPoiFixture) as Record<string, unknown>;
  const contacts = fixture.contacts as Array<Record<string, unknown>>;
  const contact = contacts[0];
  if (!contact) throw new Error('expected scan contact');
  fixture.contacts = [{ ...contact, cloaked: 'yes' }];

  const stdout = renderScan(fixture);
  const playersStart = stdout.indexOf('=== Players ===');
  const playersEnd = stdout.indexOf('=== Empire NPCs ===');
  const players = stdout.slice(playersStart, playersEnd);
  const header = players.split('\n').find((line) => line.includes('|') && line.includes('Name'));
  const headers = (header ?? '').split('|').map((part) => part.trim());
  expect(headers).toEqual(['Name', 'ID', 'Ship', 'Hull', 'Shield', 'Faction', 'Revealed']);
});

test('remote poi scan omits a whitespace pirate role', () => {
  const fixture = structuredClone(scanPoiFixture) as Record<string, unknown>;
  const pirates = fixture.pirates as Array<Record<string, unknown>>;
  const pirate = pirates[0];
  if (!pirate) throw new Error('expected scan pirate');
  delete pirate.faction_name;
  delete pirate.faction;
  pirate.role = '   ';
  const stdout = renderScan(fixture);
  const line = stdout.split('\n').find((entry) => entry.includes('Raider'));
  expect(line).toBe('  Raider (skiff)');
});

test('remote poi scan drops blank revealed_info entries', () => {
  const fixture = structuredClone(scanPoiFixture) as Record<string, unknown>;
  const contacts = fixture.contacts as Array<Record<string, unknown>>;
  const contact = contacts[0];
  if (!contact) throw new Error('expected scan contact');
  contact.revealed_info = ['', 'hull', null, 1, false];
  const stdout = renderScan(fixture);
  const playersStart = stdout.indexOf('=== Players ===');
  const playersEnd = stdout.indexOf('=== Empire NPCs ===');
  const players = stdout.slice(playersStart, playersEnd);
  const lines = players.split('\n');
  const header = lines.find((line) => line.includes('|') && line.includes('Revealed'));
  const row = lines.find((line) => line.includes('|') && line.includes('Wisp') && !line.includes('---'));
  const headers = (header ?? '').split('|').map((part) => part.trim());
  const cells = (row ?? '').split('|').map((part) => part.trim());
  expect(cells[headers.indexOf('Revealed')]).toBe('hull');
});

test('remote poi scan with omitted lists prints only the header', () => {
  const stdout = renderScan(scanPoiEmptyFixture);

  expect(stdout).toContain('=== Scan Result ===');
  expect(stdout).toContain('POI: sol_belt_4');
  expect(stdout).toContain('Scan power: 45');
  expect(stdout).not.toContain('Target:');
  expect(stdout).not.toContain('=== Players ===');
  expect(stdout).not.toContain('=== Empire NPCs ===');
  expect(stdout).not.toContain('Pirates (');
  expect(stdout).not.toContain('Leviathans');
  expect(stdout).not.toContain('Revealed:');
  expect(stdout).not.toContain('Success:');
  expect(stdout).not.toContain(SENSED_SIGNATURE_LINE);
  expect(stdout).not.toContain('=== Response ===');
});

test('remote poi scan treats empty contact arrays like omitted keys', () => {
  const emptyLists = {
    ...structuredClone(scanPoiEmptyFixture),
    contacts: [],
    npcs: [],
    pirates: [],
    leviathans: [],
  };

  expect(renderScan(emptyLists)).toBe(renderScan(scanPoiEmptyFixture));
});

const scanRepeaterQuiet = {
  repeater_id: 'rep-sliver-1',
  name: 'Repeater Sliver',
  ship_class: 'sliver',
  hull: 0,
  max_hull: 40,
  shield: 0,
  max_shield: 12,
  in_battle: false,
};
const scanRepeaterFighting = {
  repeater_id: 'rep-pane-2',
  name: 'Repeater Pane',
  ship_class: 'pane',
  hull: 80,
  max_hull: 80,
  shield: 20,
  max_shield: 20,
  in_battle: true,
};
const scanRepeaterQuietLine = '  Repeater Sliver (sliver) - hull 0/40 - shield 0/12 - in battle no [rep-sliver-1]';
const scanRepeaterFightingLine = '  Repeater Pane (pane) - hull 80/80 - shield 20/20 - in battle yes [rep-pane-2]';

test('remote poi scan prints repeater lines after leviathans', () => {
  const fixture = structuredClone(scanPoiFixture) as Record<string, unknown>;
  fixture.repeaters = [scanRepeaterQuiet, 'skip', null, scanRepeaterFighting];
  const stdout = renderScan(fixture);

  expect(stdout).toContain('Repeaters (2):');
  expect(stdout).toContain(scanRepeaterQuietLine);
  expect(stdout).toContain(scanRepeaterFightingLine);
  expect(stdout.indexOf(scanRepeaterFightingLine)).toBeGreaterThan(stdout.indexOf(scanRepeaterQuietLine));
  expect(stdout.indexOf('Leviathans (1):')).toBeLessThan(stdout.indexOf('Repeaters (2):'));
  expect(stdout.indexOf('Repeaters (2):')).toBeLessThan(stdout.indexOf('Revealed:'));
  expect(stdout).not.toContain('... and');
  expect(stdout).not.toContain('loot');
  expect(stdout).not.toContain('Attack');
  expect(stdout).not.toContain('=== Response ===');
});

test('remote poi scan keeps an explicit 0 and blanks an omitted repeater key', () => {
  const stdout = renderScan({
    ...structuredClone(scanPoiEmptyFixture),
    repeaters: [
      {
        name: 'Repeater Sliver',
        ship_class: 'sliver',
        hull: 0,
        max_hull: 40,
        shield: 0,
        max_shield: 12,
      },
    ],
  });
  const line = stdout.split('\n').find((entry) => entry.includes('Repeater Sliver'));

  expect(line).toBe('  Repeater Sliver (sliver) - hull 0/40 - shield 0/12');
  expect(line).not.toContain('in battle');
  expect(line).not.toContain('[');
});

test('remote poi scan prints nothing for an omitted, empty, or non-array repeaters', () => {
  const omitted = renderScan(scanPoiEmptyFixture);
  expect(omitted).not.toContain('Repeaters');

  for (const repeaters of [[], 'rep-1', 2, { repeater_id: 'rep-1' }, [null, 'skip']]) {
    const stdout = renderScan({ ...structuredClone(scanPoiEmptyFixture), repeaters });
    expect(stdout).toBe(omitted);
  }
});

test('scan prints repeaters on a ship target and ignores location nearby_repeaters', () => {
  const stdout = renderScan({
    details: { ...structuredClone(scanFixture), repeaters: [scanRepeaterQuiet] },
    location: { nearby_repeaters: [scanRepeaterFighting] },
  });

  expect(stdout).toContain('Target: Ibis (player-2)');
  expect(stdout).toContain('Hull: 180');
  expect(stdout).toContain(scanRepeaterQuietLine);
  expect(stdout).not.toContain('rep-pane-2');
  expect(stdout).not.toContain('... and');
  expect(stdout).not.toContain('=== Response ===');
});

test('scan prints repeaters beside a sensed line and stays quiet without rows', () => {
  const withRows = renderScan({ signature_detected: true, repeaters: [scanRepeaterQuiet] });
  expect(withRows.startsWith(SENSED_SIGNATURE_LINE)).toBe(true);
  expect(withRows).toContain('Repeaters (1):');
  expect(withRows).toContain(scanRepeaterQuietLine);
  expect(withRows).not.toContain('=== Scan Result ===');
  expect(withRows).not.toContain('=== Response ===');

  expect(renderScan({ signature_detected: true, repeaters: [] })).toBe(SENSED_SIGNATURE_LINE);
  expect(renderScan({ signature_detected: true, repeaters: 'rep-1' })).toBe(SENSED_SIGNATURE_LINE);

  const rowsOnly = renderScan({ repeaters: [scanRepeaterFighting] });
  expect(rowsOnly).toContain(scanRepeaterFightingLine);
  expect(rowsOnly).not.toContain(SENSED_SIGNATURE_LINE);
  expect(rowsOnly).not.toContain('=== Response ===');
  expect(rowsOnly).not.toContain('... and');
});

test('remote poi scan drops top-level ship and branded fields', () => {
  const stdout = renderScan({
    success: true,
    target_id: 'earth_station',
    poi_id: 'sol_central',
    username: 'Ibis',
    ship_class: 'hauler',
    branded: true,
    brand_faction: '[RNC] Ranchers Co-op',
    brand_ranch: 'cloudbank-ranch',
    revealed_info: [],
  });

  expect(stdout).toContain('=== Scan Result ===');
  expect(stdout).toContain('POI: sol_central');
  expect(stdout).toContain('Target: earth_station');
  expect(stdout).not.toContain('Target: Ibis');
  expect(stdout).not.toContain('Ship:');
  expect(stdout).not.toContain('Branded:');
  expect(stdout).not.toContain('Brand:');
  expect(stdout).not.toContain('Ranch:');
  expect(stdout).not.toContain('cloudbank-ranch');
  expect(stdout).not.toContain('Ranchers');
  expect(stdout).not.toContain('=== Faction Scan ===');
  expect(stdout).not.toContain('=== Players ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('scan ignores a location-aliased poi_id', () => {
  const stdout = renderScan({
    details: structuredClone(scanFixture),
    location: { poi_id: 'sol_earth', poi_name: 'Earth', system_id: 'elsewhere' },
  });

  expect(stdout).toContain('Target: Ibis');
  expect(stdout).toContain('Ship: hauler');
  expect(stdout).not.toContain('POI:');
  expect(stdout).not.toContain('Earth');
  expect(stdout).not.toContain('sol_earth');
  expect(stdout).not.toContain('elsewhere');
  expect(stdout).not.toContain('=== Players ===');
  expect(stdout).not.toContain('System:');
});

test('remote poi scan keeps the native poi when location names a different poi', () => {
  const stdout = renderScan({
    details: structuredClone(scanPoiFixture),
    location: { poi_id: 'sol_earth', poi_name: 'Earth', system_id: 'elsewhere' },
  });

  expect(stdout).toContain('POI: sol_central');
  expect(stdout).toContain('Target: earth_station');
  expect(stdout).toContain('=== Players ===');
  expect(stdout).not.toContain('sol_earth');
  expect(stdout).not.toContain('Earth');
  expect(stdout).not.toContain('elsewhere');
  expect(stdout).not.toContain('System:');
});

test('remote poi scan prints signature only when it is exactly true', () => {
  const hidden = structuredClone(scanPoiFixture) as Record<string, unknown>;
  hidden.signature_detected = false;
  const omitted = structuredClone(scanPoiFixture) as Record<string, unknown>;
  delete omitted.signature_detected;

  expect(renderScan(hidden)).not.toContain(SENSED_SIGNATURE_LINE);
  expect(renderScan(omitted)).not.toContain(SENSED_SIGNATURE_LINE);
  const nonBoolean = structuredClone(scanPoiFixture) as Record<string, unknown>;
  nonBoolean.signature_detected = 'true';
  expect(renderScan(nonBoolean)).not.toContain(SENSED_SIGNATURE_LINE);

  const colored = renderScan(scanPoiFixture, scanColorOptions);
  const line = colored.split('\n').find((entry) => entry.includes(SENSED_SIGNATURE_LINE));
  expect(line).toContain(SENSED_SIGNATURE_LINE);
  expect(line).toContain('\x1b[33m');
});

test.each([
  ['an empty string', ''],
  ['null', null],
] as const)('scan with %s target_id and signature_detected true prints the sensed line and no Target', (_label, targetId) => {
  const stdout = renderScan({ target_id: targetId, signature_detected: true });

  expect(stdout).toContain(SENSED_SIGNATURE_LINE);
  expect(stdout.split('=== Scan Result ===')).toHaveLength(2);
  expect(stdout.indexOf('=== Scan Result ===')).toBeLessThan(stdout.indexOf(SENSED_SIGNATURE_LINE));
  expect(stdout).not.toContain('Target:');
  expect(stdout).not.toContain('=== Faction Scan ===');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout.split('\n').find((line) => line.includes(SENSED_SIGNATURE_LINE))).toBe(SENSED_SIGNATURE_LINE);
});

test('non-remote scan prints the sensed line before Target for a resolved username', () => {
  const stdout = renderScan({
    username: 'Nyx',
    target_id: 'player-9',
    ship_class: 'scout',
    cloaked: true,
    signature_detected: true,
  });

  expect(stdout.split('=== Scan Result ===')).toHaveLength(2);
  expect(stdout).toContain('Target: Nyx (player-9)');
  expect(stdout).toContain('Ship: scout');
  expect(stdout).toContain('Cloaked: true');
  expect(stdout.indexOf('=== Scan Result ===')).toBeLessThan(stdout.indexOf(SENSED_SIGNATURE_LINE));
  expect(stdout.indexOf(SENSED_SIGNATURE_LINE)).toBeLessThan(stdout.indexOf('Target: Nyx (player-9)'));
  expect(stdout.indexOf('Target: Nyx (player-9)')).toBeLessThan(stdout.indexOf('Ship: scout'));
  expect(stdout.indexOf('Ship: scout')).toBeLessThan(stdout.indexOf('Cloaked: true'));
  expect(stdout.split('\n').find((line) => line.includes(SENSED_SIGNATURE_LINE))).toBe(SENSED_SIGNATURE_LINE);
  expect(stdout).not.toContain('=== Response ===');
});

test.each([
  ['false', false],
  ['a non-boolean string', 'true'],
  ['a non-boolean number', 1],
  ['null', null],
] as const)('non-remote scan omits the sensed line when signature_detected is %s', (_label, flag) => {
  const stdout = renderScan({ username: 'Nyx', ship_class: 'scout', signature_detected: flag });

  expect(stdout).not.toContain(SENSED_SIGNATURE_LINE);
  expect(stdout).toContain('=== Scan Result ===');
  expect(stdout).toContain('Target: Nyx');
  expect(stdout).toContain('Ship: scout');
});

test('non-remote scan omits the sensed line when signature_detected is omitted', () => {
  const stdout = renderScan({ username: 'Nyx', ship_class: 'scout' });

  expect(stdout).not.toContain(SENSED_SIGNATURE_LINE);
  expect(stdout).toContain('Target: Nyx');
});

test('scan prints only the sensed line when a declined body has signature_detected true', () => {
  const stdout = renderScan({ signature_detected: true });

  expect(stdout).toBe(SENSED_SIGNATURE_LINE);
  expect(stdout).not.toContain('=== Scan Result ===');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Target:');
});

test('scan decline with extra fields and signature_detected true still prints only the sensed line', () => {
  const stdout = renderScan({
    signature_detected: true,
    message: 'Cloak margin held.',
    revealed_info: ['Species: Ember Grazer'],
    success: false,
    swept: true,
  });

  expect(stdout).toBe(SENSED_SIGNATURE_LINE);
  expect(stdout).not.toContain('Cloak margin held.');
  expect(stdout).not.toContain('Ember Grazer');
  expect(stdout).not.toContain('Success:');
  expect(stdout).not.toContain('Swept');
});

test.each([
  ['false', { revealed_info: ['Species: Ember Grazer'], signature_detected: false }],
  ['omitted', { revealed_info: ['Species: Ember Grazer'] }],
  ['a non-boolean', { revealed_info: ['Species: Ember Grazer'], signature_detected: 'true' }],
  ['false alone', { signature_detected: false }],
  ['non-boolean alone', { signature_detected: 1 }],
] as Array<
  [string, Record<string, unknown>]
>)('scan still dumps a declined body when signature_detected is %s', (_label, body) => {
  const stdout = renderScan(body);

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain(SENSED_SIGNATURE_LINE);
  expect(stdout).not.toContain('=== Scan Result ===');
});

test('swept true does not change the sensed line', () => {
  expect(renderScan({ signature_detected: true, swept: true })).toBe(renderScan({ signature_detected: true }));

  const identified = { username: 'Nyx', ship_class: 'scout', signature_detected: true };
  const swept = renderScan({ ...identified, swept: true });
  const plain = renderScan(identified);
  expect(swept).toBe(plain);
  expect(swept).toContain(SENSED_SIGNATURE_LINE);
  expect(swept.indexOf(SENSED_SIGNATURE_LINE)).toBeLessThan(swept.indexOf('Target: Nyx'));
});

test('remote poi scan prints a native message and skips an empty or omitted one', () => {
  const withMessage = structuredClone(scanPoiEmptyFixture) as Record<string, unknown>;
  withMessage.message = 'Cloak margin held.';
  const printed = renderScan(withMessage);
  expect(printed.split('\n')).toContain('Cloak margin held.');
  expect(printed).not.toContain('Message:');

  const omitted = renderScan(scanPoiEmptyFixture);
  expect(omitted).not.toContain('Cloak margin held.');
  expect(omitted).not.toContain('Message:');

  const emptyMessage = structuredClone(scanPoiEmptyFixture) as Record<string, unknown>;
  emptyMessage.message = '';
  expect(renderScan(emptyMessage)).toBe(omitted);
});

test('remote poi scan prints Success only when success is false', () => {
  const failed = structuredClone(scanPoiEmptyFixture) as Record<string, unknown>;
  failed.success = false;
  const failedStdout = renderScan(failed);
  expect(failedStdout).toContain('Success: false');
  expect(failedStdout.indexOf('Scan power: 45')).toBeLessThan(failedStdout.indexOf('Success: false'));

  expect(renderScan(scanPoiEmptyFixture)).not.toContain('Success:');
  expect(renderScan(scanPoiFixture)).not.toContain('Success:');

  const targetFailed = structuredClone(scanFixture) as Record<string, unknown>;
  targetFailed.success = false;
  expect(renderScan(targetFailed)).not.toContain('Success:');
});

test('remote poi scan prints scan power 0 and still formats when power is omitted', () => {
  const zero = structuredClone(scanPoiEmptyFixture) as Record<string, unknown>;
  zero.scan_power = 0;
  expect(renderScan(zero)).toContain('Scan power: 0');

  const omitted = structuredClone(scanPoiEmptyFixture) as Record<string, unknown>;
  delete omitted.scan_power;
  const stdout = renderScan(omitted);
  expect(stdout).toContain('POI: sol_belt_4');
  expect(stdout).not.toContain('Scan power:');
  expect(stdout).not.toContain('=== Response ===');
});

test('remote poi scan prints boolean scan power true', () => {
  const enabled = structuredClone(scanPoiEmptyFixture) as Record<string, unknown>;
  enabled.scan_power = true;
  expect(renderScan(enabled)).toContain('Scan power: true');
});

test('remote poi scan prints non-finite scan power NaN', () => {
  const nanPower = structuredClone(scanPoiEmptyFixture) as Record<string, unknown>;
  nanPower.scan_power = Number.NaN;
  expect(renderScan(nanPower)).toContain('Scan power: NaN');
});

test('scan with contacts and no native poi_id does not print players', () => {
  const withContacts = {
    ...structuredClone(scanFixture),
    contacts: [{ target_id: 'player-9', username: 'Ghost', revealed_info: ['username'], cloaked: true }],
  };
  const stdout = renderScan(withContacts);
  expect(stdout).toContain('Target: Ibis');
  expect(stdout).toContain('Ship: hauler');
  expect(stdout).not.toContain('=== Players ===');
  expect(stdout).not.toContain('Ghost');

  const sweep = renderScan({
    success: true,
    target_id: 'player-2',
    revealed_info: [],
    contacts: [{ target_id: 'player-9', username: 'Ghost', revealed_info: ['username'] }],
  });
  expect(sweep).toContain('Target: player-2');
  expect(sweep).not.toContain('=== Players ===');
  expect(sweep).not.toContain('Ghost');
});

test('empty poi_id stays on the target scan branch', () => {
  const stdout = renderScan({ ...structuredClone(scanFixture), poi_id: '' });

  expect(stdout).toContain('Target: Ibis (player-2)');
  expect(stdout).toContain('Ship: hauler');
  expect(stdout).not.toContain('POI:');
  expect(stdout).not.toContain('=== Players ===');
});

test('non-string poi_id stays on the target scan branch and whitespace does not', () => {
  const numeric = renderScan({ ...structuredClone(scanFixture), poi_id: 12 });
  expect(numeric).toContain('Ship: hauler');
  expect(numeric).not.toContain('POI:');

  const missing = renderScan({ ...structuredClone(scanFixture), poi_id: null });
  expect(missing).toContain('Target: Ibis (player-2)');
  expect(missing).not.toContain('POI:');

  const whitespace = renderScan({ ...structuredClone(scanFixture), poi_id: ' ' });
  expect(whitespace).toContain('POI:');
  expect(whitespace).toContain('Target: player-2');
  expect(whitespace).not.toContain('Target: Ibis');
  expect(whitespace).not.toContain('Ship:');
});

test('cargo scan prints the hold table, capacity, and used space', () => {
  const stdout = renderScan({
    target_id: 'player-2',
    username: 'Ibis',
    success: true,
    revealed_info: [],
    mode: 'cargo',
    scan_power: 12,
    credits: 500,
    cargo_capacity: 40,
    cargo_used: 8,
    cargo: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 4, size: 2 }],
  });

  expect(stdout).toContain('=== Scan Result ===');
  expect(stdout).toContain('Target: Ibis (player-2)');
  expect(stdout).toContain('=== Cargo ===');
  expect(stdout).toContain('Used: 8/40');
  expect(stdout).toContain('Cargo (1):');
  expect(stdout).toContain('Iron Ore');
  expect(stdout).toContain('iron_ore');
  expect(stdout).toContain('|   4 |');
  expect(stdout).toContain('|         2');
  expect(stdout).not.toContain('Credits');
  expect(stdout).not.toContain('500');
  expect(stdout).not.toContain('Empty hold.');
  expect(stdout).not.toContain('Hold:');
  expect(stdout).not.toContain('Hold cancelled:');
  expect(stdout).not.toContain('Success:');
  expect(stdout).not.toContain('Reason:');
  expect(stdout).toContain('Scan power: 12');
  expect(stdout.indexOf('Target: Ibis (player-2)')).toBeLessThan(stdout.indexOf('Scan power: 12'));
  expect(stdout.indexOf('Scan power: 12')).toBeLessThan(stdout.indexOf('=== Cargo ==='));
  expect(stdout).not.toContain('ticks');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout.indexOf('Target: Ibis (player-2)')).toBeLessThan(stdout.indexOf('=== Cargo ==='));
  expect(stdout.indexOf('Used: 8/40')).toBeLessThan(stdout.indexOf('Cargo (1):'));
});

test('cargo scan prints sent scan power including 0 and skips an omitted key', () => {
  const base = {
    target_id: 'player-2',
    username: 'Ibis',
    success: true,
    revealed_info: [] as string[],
    mode: 'cargo',
    cargo_capacity: 40,
    cargo_used: 8,
    cargo: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 4, size: 2 }],
  };

  const zero = renderScan({ ...base, scan_power: 0 });
  expect(zero).toContain('Scan power: 0');
  expect(zero).toContain('Iron Ore');
  expect(zero.match(/Scan power:/g)).toHaveLength(1);
  expect(zero.indexOf('Scan power: 0')).toBeLessThan(zero.indexOf('=== Cargo ==='));

  const bigintZero = renderScan({ ...base, scan_power: 0n });
  expect(bigintZero).toContain('Scan power: 0');

  const omitted = renderScan(base);
  expect(omitted).toContain('Iron Ore');
  expect(omitted).not.toContain('Scan power');

  const nulled = renderScan({ ...base, scan_power: null });
  expect(nulled).toContain('Used: 8/40');
  expect(nulled).not.toContain('Scan power');

  const failedZero = renderScan({
    target_id: 'player-2',
    success: false,
    revealed_info: [],
    mode: 'cargo',
    reason: 'evaded',
    scan_power: 0,
  });
  expect(failedZero).toContain('Scan power: 0');
  expect(failedZero).toContain('Success: false');
  expect(failedZero).toContain('Reason: evaded');
  expect(failedZero).not.toContain('=== Cargo ===');
  expect(failedZero).not.toContain('Empty hold.');
  expect(failedZero.indexOf('Scan power: 0')).toBeLessThan(failedZero.indexOf('Reason: evaded'));

  const failedOmitted = renderScan({
    target_id: 'player-2',
    success: false,
    revealed_info: [],
    mode: 'cargo',
    reason: 'evaded',
  });
  expect(failedOmitted).toContain('Reason: evaded');
  expect(failedOmitted).not.toContain('Scan power');
});

test('cargo scan reads scan power from details and ignores an envelope value', () => {
  const stdout = renderScan({
    scan_power: 0,
    credits: 999,
    details: {
      target_id: 'player-2',
      username: 'Ibis',
      success: true,
      revealed_info: [],
      mode: 'cargo',
      scan_power: 4,
      cargo_capacity: 40,
      cargo_used: 8,
      cargo: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 4, size: 2 }],
    },
  });
  expect(stdout).toContain('Scan power: 4');
  expect(stdout).not.toContain('Scan power: 0');
  expect(stdout).toContain('Iron Ore');
});

test('a remote poi cargo scan prints scan power once', () => {
  const stdout = renderScan({ ...structuredClone(scanPoiEmptyFixture), mode: 'cargo', scan_power: 0 });
  expect(stdout).toContain('Scan power: 0');
  expect(stdout.match(/Scan power:/g)).toHaveLength(1);
  expect(stdout).toContain('Empty hold.');
});

test('a non-cargo target scan does not print scan power', () => {
  const stdout = renderScan({ ...structuredClone(scanFixture), scan_power: 0 });
  expect(stdout).toContain('Target: Ibis');
  expect(stdout).not.toContain('Scan power');
});

test('cargo scan prints hold and hold cancelled only when true', () => {
  const base = {
    target_id: 'player-2',
    username: 'Ibis',
    success: true,
    revealed_info: [] as string[],
    mode: 'cargo',
    cargo_capacity: 40,
    cargo_used: 8,
    cargo: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 4, size: 2 }],
  };
  const both = renderScan({ ...base, hold: true, hold_cancelled: true });
  expect(both).toContain('Hold: true');
  expect(both).toContain('Hold cancelled: true');
  expect(both).not.toContain('ticks');
  expect(both.indexOf('Hold: true')).toBeLessThan(both.indexOf('Hold cancelled: true'));
  expect(both.indexOf('Hold cancelled: true')).toBeLessThan(both.indexOf('=== Cargo ==='));

  for (const flag of [false, undefined, 'true', 1]) {
    const stdout = renderScan({ ...base, hold: flag, hold_cancelled: flag });
    expect(stdout).not.toContain('Hold:');
    expect(stdout).not.toContain('Hold cancelled:');
    expect(stdout).toContain('Iron Ore');
  }
});

test('successful cargo scan with no cargo prints an empty hold', () => {
  const omitted = renderScan({
    target_id: 'player-2',
    success: true,
    revealed_info: [],
    mode: 'cargo',
    cargo_capacity: 40,
  });
  expect(omitted).toContain('Target: player-2');
  expect(omitted).toContain('=== Cargo ===');
  expect(omitted).toContain('Capacity: 40');
  expect(omitted).toContain('Empty hold.');
  expect(omitted).not.toContain('Used:');
  expect(omitted).not.toContain('Cargo (0):');
  expect(omitted).not.toContain('(Empty)');
  expect(omitted).not.toContain('Credits');
  expect(omitted.indexOf('Capacity: 40')).toBeLessThan(omitted.indexOf('Empty hold.'));

  const empty = renderScan({
    target_id: 'player-2',
    success: true,
    revealed_info: [],
    mode: 'cargo',
    cargo: [],
    cargo_used: 0,
    cargo_capacity: 0,
  });
  expect(empty).toContain('Used: 0/0');
  expect(empty).toContain('Empty hold.');
  expect(empty).not.toContain('Cargo (0):');
});

test('cargo scan prints bigint used and capacity digits', () => {
  const stdout = renderScan({
    target_id: 'player-2',
    success: true,
    revealed_info: [],
    mode: 'cargo',
    cargo_used: 9007199254740993n,
    cargo_capacity: 40n,
  });
  expect(stdout).toContain('Used: 9007199254740993/40');
});

test('failed cargo scan prints reason as sent and does not invent an empty hold', () => {
  for (const reason of ['evaded', 'target_left', 'target_lost', 'scanner_left'] as const) {
    const stdout = renderScan({
      target_id: 'player-2',
      username: 'Ibis',
      success: false,
      revealed_info: [],
      mode: 'cargo',
      reason,
      credits: 500,
    });
    expect(stdout).toContain('Target: Ibis (player-2)');
    expect(stdout).toContain('Success: false');
    expect(stdout).toContain(`Reason: ${reason}`);
    expect(stdout).not.toContain('=== Cargo ===');
    expect(stdout).not.toContain('Empty hold.');
    expect(stdout).not.toContain('Credits');
    expect(stdout).not.toContain('500');
    expect(stdout).not.toContain('ticks');
    expect(stdout.split('Success: false')).toHaveLength(2);
  }

  const spaced = renderScan({
    target_id: 'player-2',
    success: false,
    revealed_info: [],
    mode: 'cargo',
    reason: ' evaded ',
  });
  expect(spaced).toContain('Reason:  evaded ');
  expect(spaced).not.toContain('Empty hold.');

  const noReason = renderScan({
    target_id: 'player-2',
    success: false,
    revealed_info: [],
    mode: 'cargo',
    reason: '',
  });
  expect(noReason).toContain('Success: false');
  expect(noReason).not.toContain('Reason:');
  expect(noReason).not.toContain('Empty hold.');

  const numericReason = renderScan({
    target_id: 'player-2',
    success: false,
    revealed_info: [],
    mode: 'cargo',
    reason: 1,
  });
  expect(numericReason).not.toContain('Reason:');
});

test('failed cargo scan still prints sent cargo and a true hold', () => {
  const stdout = renderScan({
    target_id: 'player-2',
    success: false,
    revealed_info: [],
    mode: 'cargo',
    reason: 'target_lost',
    hold: true,
    hold_cancelled: false,
    cargo_capacity: 40,
    cargo_used: 8,
    cargo: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 4, size: 2 }],
  });
  expect(stdout).toContain('Hold: true');
  expect(stdout).not.toContain('Hold cancelled:');
  expect(stdout).toContain('Success: false');
  expect(stdout).toContain('Reason: target_lost');
  expect(stdout).toContain('Used: 8/40');
  expect(stdout).toContain('Iron Ore');
  expect(stdout).not.toContain('Empty hold.');
});

test('cargo scan reads details cargo, not the player ship or credits', () => {
  const stdout = renderScan({
    credits: 999,
    player: { credits: 999, username: 'Self' },
    ship: {
      cargo_used: 1,
      cargo_capacity: 2,
      cargo: [{ item_id: 'ore_gold', name: 'Gold', quantity: 9, size: 1 }],
    },
    location: { poi_id: 'sol_earth', poi_name: 'Earth', system_id: 'sol' },
    details: {
      target_id: 'player-2',
      username: 'Ibis',
      success: true,
      revealed_info: [],
      mode: 'cargo',
      cargo_capacity: 40,
      cargo_used: 8,
      cargo: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 4, size: 2 }],
    },
  });

  expect(stdout).toContain('Target: Ibis (player-2)');
  expect(stdout).toContain('Iron Ore');
  expect(stdout).toContain('Used: 8/40');
  expect(stdout).not.toContain('Gold');
  expect(stdout).not.toContain('ore_gold');
  expect(stdout).not.toContain('Credits');
  expect(stdout).not.toContain('999');
  expect(stdout).not.toContain('POI:');
  expect(stdout).not.toContain('Earth');
  expect(stdout).not.toContain('=== Response ===');
});

test('a non-cargo scan does not print a planted cargo hold', () => {
  const stdout = renderScan({
    ...structuredClone(scanFixture),
    cargo_capacity: 40,
    cargo_used: 8,
    cargo: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 4, size: 2 }],
    hold: true,
    hold_cancelled: true,
    reason: 'evaded',
    credits: 500,
  });
  expect(stdout).toContain('Target: Ibis');
  expect(stdout).not.toContain('=== Cargo ===');
  expect(stdout).not.toContain('Iron Ore');
  expect(stdout).not.toContain('Empty hold.');
  expect(stdout).not.toContain('Hold:');
  expect(stdout).not.toContain('Reason:');
  expect(stdout).not.toContain('Credits');
  expect(stdout).not.toContain('Success:');
});

test('cargo scan flags used space over capacity and omits a missing side', () => {
  const over = renderScan({
    target_id: 'player-2',
    success: true,
    revealed_info: [],
    mode: 'cargo',
    cargo_used: 50,
    cargo_capacity: 40,
    cargo: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 4, size: 2 }],
  });
  expect(over).toContain('Used: 50/40 (over capacity)');

  const usedOnly = renderScan({
    target_id: 'player-2',
    success: true,
    revealed_info: [],
    mode: 'cargo',
    cargo_used: 8,
    cargo: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 4, size: 2 }],
  });
  expect(usedOnly).toContain('Used: 8');
  expect(usedOnly).not.toContain('Used: 8/');
  expect(usedOnly).not.toContain('Capacity:');
  expect(usedOnly).not.toContain('?');
});

test('get_status shows towing ship and release hint when towing_ship_id is set', () => {
  const rendered = renderStructuredResult(
    'get_status',
    {
      player: {
        username: 'Marlowe',
        empire: 'Terran',
        credits: 100,
        faction_id: null,
        towing_ship_id: 'ship-tow-1',
      },
      ship: {
        name: 'Hauler',
        class_id: 'hauler',
        hull: 50,
        max_hull: 50,
        shield: 10,
        max_shield: 10,
        shield_recharge: 1,
        armor: 0,
        fuel: 20,
        max_fuel: 40,
        cargo_used: 0,
        cargo_capacity: 100,
        cpu_used: 1,
        cpu_capacity: 10,
        power_used: 1,
        power_capacity: 10,
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Towing ship: ship-tow-1');
  expect(stdout).toContain('storage withdraw ship-tow-1');
  expect(stdout).not.toContain('Towing wreck:');
});

test('get_status shows towing wreck when towing_wreck_id is set', () => {
  const rendered = renderStructuredResult(
    'get_status',
    {
      player: {
        username: 'Marlowe',
        empire: 'Terran',
        credits: 100,
        towing_wreck_id: 'wreck-9',
      },
      ship: {
        name: 'Hauler',
        class_id: 'hauler',
        hull: 50,
        max_hull: 50,
        shield: 10,
        max_shield: 10,
        shield_recharge: 1,
        armor: 0,
        fuel: 20,
        max_fuel: 40,
        cargo_used: 0,
        cargo_capacity: 100,
        cpu_used: 1,
        cpu_capacity: 10,
        power_used: 1,
        power_capacity: 10,
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Towing wreck: wreck-9');
  expect(stdout).toContain('wreck release');
  expect(stdout).not.toContain('release_tow');
  expect(stdout).not.toContain('Towing ship:');
});

test('get_status omits towing lines when not towing', () => {
  const rendered = renderStructuredResult(
    'get_status',
    {
      player: { username: 'Marlowe', empire: 'Terran', credits: 100 },
      ship: {
        name: 'Hauler',
        class_id: 'hauler',
        hull: 50,
        max_hull: 50,
        shield: 10,
        max_shield: 10,
        shield_recharge: 1,
        armor: 0,
        fuel: 20,
        max_fuel: 40,
        cargo_used: 0,
        cargo_capacity: 100,
        cpu_used: 1,
        cpu_capacity: 10,
        power_used: 1,
        power_capacity: 10,
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(stdout).not.toContain('Towing ship:');
  expect(stdout).not.toContain('Towing wreck:');
});

function standingsSection(stdout: string): string | undefined {
  const match = stdout.match(/\nStandings:\n( {2}.+)/);
  return match?.[0];
}

test('get_status prints Standings when player.standings is present including pirate strongholds', () => {
  const rendered = renderStructuredResult('get_status', structuredClone(getStatusFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Standings:');
  expect(stdout).toContain('pirate_voss: -10');
  expect(stdout).toContain('pirate_kael: 5');
  expect(stdout).toContain('solarian: 12');
  expect(stdout).toContain('crimson: 94');
  // Placement: after trading restriction / faction identity, before Location
  const standingsIdx = stdout.indexOf('Standings:');
  const locationIdx = stdout.indexOf('Location:');
  const tradingIdx = stdout.indexOf('Trading restricted until:');
  expect(standingsIdx).toBeGreaterThan(tradingIdx);
  expect(locationIdx).toBeGreaterThan(standingsIdx);
  expect(stdout).toContain('bounty 500');
  expect(stdout).not.toContain('outstanding_bounty');
  expect(stdout).toContain(
    'solarian: 12 (baseline 0), crimson: 94 (baseline 10), pirate_voss: -10 (bounty 500, baseline 0), pirate_kael: 5 (baseline 0)',
  );
});

test('get_status with V2Missions still prints status and omits Active Missions', () => {
  const stdout = renderStructuredResult(
    'get_status',
    { ...structuredClone(getStatusFixture), missions: jumpSurveyMissionsEnvelope },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Standings:');
  expect(stdout).toContain('Location:');
  expect(stdout).not.toContain('=== Active Missions ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_state with V2Missions prints one Active Missions table', () => {
  const stdout = renderStructuredResult(
    'get_state',
    { ...structuredClone(getStatusFixture), missions: jumpSurveyMissionsEnvelope },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Standings:');
  expect(stdout).toContain('=== Location ===');
  expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
  expect(stdout).toContain('Local Sector Survey');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_status omits Standings when standings are absent or empty', () => {
  const basePlayer = {
    username: 'Marlowe',
    empire: 'Terran',
    credits: 100,
  };
  for (const player of [{ ...basePlayer }, { ...basePlayer, standings: {} }, { ...basePlayer, standings: null }]) {
    const rendered = renderStructuredResult(
      'get_status',
      {
        player,
        ship: {
          name: 'Hauler',
          class_id: 'hauler',
          hull: 50,
          max_hull: 50,
          shield: 10,
          max_shield: 10,
          shield_recharge: 1,
          armor: 0,
          fuel: 20,
          max_fuel: 40,
          cargo_used: 0,
          cargo_capacity: 100,
          cpu_used: 1,
          cpu_capacity: 10,
          power_used: 1,
          power_capacity: 10,
        },
      },
      options,
      context,
    );
    expect(rendered.stdout.join('\n')).not.toContain('Standings:');
  }
});

test('get_status and get_player share emitStandings output shape', () => {
  const statusOut = renderStructuredResult(
    'get_status',
    structuredClone(getStatusFixture),
    options,
    context,
  ).stdout.join('\n');
  const playerOut = renderStructuredResult(
    'get_player',
    structuredClone(playerProfileFixture),
    options,
    context,
  ).stdout.join('\n');

  const statusSection = standingsSection(statusOut);
  const playerSection = standingsSection(playerOut);
  expect(statusSection).toBeDefined();
  expect(playerSection).toBeDefined();
  // Same header + indented key: rep line form
  expect(statusSection).toMatch(/\nStandings:\n {2}\S+: -?\d+/);
  expect(playerSection).toMatch(/\nStandings:\n {2}\S+: -?\d+/);
  // Both include at least one pirate_* key in key: rep form
  expect(statusSection).toMatch(/pirate_\w+: -?\d+/);
  expect(playerSection).toMatch(/pirate_\w+: -?\d+/);
});

test('get_state prints standings including a zero baseline', () => {
  const rendered = renderStructuredResult('get_state', structuredClone(getStatusFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Player Status ===');
  expect(stdout).toContain('Standings:');
  expect(stdout).toContain(
    'solarian: 12 (baseline 0), crimson: 94 (baseline 10), pirate_voss: -10 (bounty 500, baseline 0), pirate_kael: 5 (baseline 0)',
  );
  expect(stdout).not.toContain('=== Response ===');
});

test.each([
  'get_status',
  'get_state',
] as const)('%s prints a finite integer standing baseline, including 0, and skips an omitted or non-integer baseline', (command) => {
  const stdout = renderStructuredResult(
    command,
    statusWithPlayer({
      standings: {
        solarian: { baseline: 0, outstanding_bounty: 0, reputation: 12 },
        crimson: { outstanding_bounty: 0, reputation: 94 },
        nebula: { baseline: 10.5, outstanding_bounty: 0, reputation: 20 },
        voidborn: { baseline: -5, outstanding_bounty: 0, reputation: 3 },
      },
    }),
    options,
    context,
  ).stdout.join('\n');

  expect(standingsSection(stdout)).toContain(
    'solarian: 12 (baseline 0), crimson: 94, nebula: 20, voidborn: 3 (baseline -5)',
  );
  expect(stdout).not.toContain('baseline 10.5');
  expect(stdout).not.toContain('reputation_baseline');
});

function withoutCitizenships<T extends { player: Record<string, unknown> }>(fixture: T): T {
  const clone = structuredClone(fixture);
  delete clone.player.citizenships;
  delete clone.player.held_citizenships;
  delete clone.player.citizenship;
  return clone;
}

test.each([
  'get_status',
  'get_state',
  'get_player',
] as const)('%s prints Citizenships: none when the snapshot omits citizenships', (command) => {
  const fixture =
    command === 'get_player' ? withoutCitizenships(playerProfileFixture) : withoutCitizenships(getStatusFixture);
  const stdout = renderStructuredResult(command, fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Citizenships: none');
  expect(stdout).not.toContain('Citizenships: stateless');
});

test('get_status prints Citizenships: none for a present empty array', () => {
  const stdout = renderStructuredResult(
    'get_status',
    statusWithPlayer({ citizenships: [] }),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Citizenships: none');
});

test('get_status still prints populated citizenships', () => {
  const stdout = renderStructuredResult('get_status', structuredClone(getStatusFixture), options, context).stdout.join(
    '\n',
  );
  expect(stdout).toContain('Citizenships: solarian, nebula');
  expect(stdout).not.toContain('Citizenships: none');
});

test('player-shaped buy shapeFallback omits Citizenships when the key is absent', () => {
  const stdout = renderStructuredResult(
    'buy',
    { player: { username: 'Marlowe', empire: 'Terran', fixer_debt: 2000 } },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Player Status ===');
  expect(stdout).not.toContain('Citizenships:');
  expect(stdout).not.toContain('Fixer debt');
});

test('player-shaped buy shapeFallback prints Citizenships: none for a present empty array', () => {
  const stdout = renderStructuredResult(
    'buy',
    { player: { username: 'Marlowe', empire: 'Terran', citizenships: [] } },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Citizenships: none');
});

function renderFixerStatus(command: string, result: Record<string, unknown>): string {
  return renderStructuredResult(command, result, options, context).stdout.join('\n');
}

function fixerStatusPlayer(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { username: 'Marlowe', empire: 'Terran', credits: 4242, ...extra };
}

const missionsFixerDebt = {
  fixer: { debt: 2000, allowance: 5000, exposure: 3000, available: 2000 },
};

function expectFixerDebtAfterCredits(command: string, stdout: string, debtLine: string): void {
  const creditsLine = command === 'get_player' ? 'Credits: 4,242' : 'Credits: 4242';
  const following = command === 'get_player' ? 'Empire:' : 'Faction:';
  const creditsAt = stdout.indexOf(creditsLine);
  const debtAt = stdout.indexOf(debtLine);
  const followingAt = stdout.indexOf(following);
  expect(creditsAt).toBeGreaterThanOrEqual(0);
  expect(debtAt).toBeGreaterThan(creditsAt);
  expect(followingAt).toBeGreaterThan(debtAt);
  expect(stdout.split('\n')).toContain(debtLine);
  if (command !== 'get_player') expect(stdout).not.toContain('Credits: 4,242');
}

test('player-shaped buy shapeFallback does not print Fixer debt', () => {
  const stdout = renderFixerStatus('buy', {
    player: fixerStatusPlayer({ fixer_debt: 2000, fixer_deliveries: 12 }),
    missions: missionsFixerDebt,
  });
  expect(stdout).toContain('=== Player Status ===');
  expect(stdout).toContain('Credits: 4242');
  expect(stdout).not.toContain('Credits: 4,242');
  expect(stdout).not.toContain('Fixer debt');
  expect(stdout).not.toContain('fixer_deliveries');
  expect(stdout).not.toContain('Allowance:');
  expect(stdout).not.toContain('Fixer:');
});

test.each([
  'get_status',
  'get_player',
] as const)('%s prints non-zero player fixer debt after Credits and not the rest of the account', (command) => {
  const stdout = renderFixerStatus(command, {
    player: fixerStatusPlayer({ fixer_debt: 2000, fixer_deliveries: 12 }),
    missions: { fixer: { debt: 9, allowance: 5000, exposure: 3000, available: 2000 } },
  });
  expectFixerDebtAfterCredits(command, stdout, 'Fixer debt: 2,000');
  expect(stdout).not.toContain('Fixer debt: 9');
  expect(stdout).not.toContain('fixer_deliveries');
  expect(stdout).not.toContain('Allowance:');
  expect(stdout).not.toContain('Exposure:');
  expect(stdout).not.toContain('Available:');
  expect(stdout).not.toContain('Fixer:');
  if (command === 'get_player') expect(stdout).not.toContain('Location:');
});

test('get_state prints the missions fixer account and ignores player.fixer_debt', () => {
  const stdout = renderFixerStatus('get_state', {
    player: fixerStatusPlayer({ fixer_debt: 2000, fixer_deliveries: 12 }),
    missions: { fixer: { debt: 9, allowance: 5000, exposure: 3000, available: 2000 } },
  });
  expect(stdout).toContain('Credits: 4242');
  expect(stdout).not.toContain('Credits: 4,242');
  expect(stdout).toContain('Fixer:');
  expect(stdout).toContain('Debt: 9');
  expect(stdout).toContain('Allowance: 5,000');
  expect(stdout).not.toContain('Fixer debt');
  expect(stdout).not.toContain('fixer_deliveries');
  expect(stdout.indexOf('Standings:')).toBe(-1);
  expect(stdout.indexOf('Fixer:')).toBeGreaterThan(stdout.indexOf('Credits: 4242'));
});

test.each([
  'get_status',
  'get_player',
] as const)('%s hides zero fixer debt, including when the player key blocks a missions debt', (command) => {
  for (const fixerDebt of [0, 0n]) {
    const stdout = renderFixerStatus(command, {
      player: fixerStatusPlayer({ fixer_debt: fixerDebt }),
      missions: missionsFixerDebt,
    });
    expect(stdout).not.toContain('Fixer debt');
    expect(stdout).not.toContain('Allowance:');
    expect(stdout).toContain(command === 'get_player' ? 'Credits: 4,242' : 'Credits: 4242');
  }
  const missionsZero = renderFixerStatus(command, {
    player: fixerStatusPlayer(),
    missions: { fixer: { debt: 0, allowance: 5000, exposure: 800, available: 4200 } },
  });
  expect(missionsZero).not.toContain('Fixer debt');
  expect(missionsZero).not.toContain('Allowance:');
});

test('get_state prints the missions fixer account when player.fixer_debt is zero', () => {
  for (const fixerDebt of [0, 0n]) {
    const stdout = renderFixerStatus('get_state', {
      player: fixerStatusPlayer({ fixer_debt: fixerDebt }),
      missions: missionsFixerDebt,
    });
    expect(stdout).toContain('Fixer:');
    expect(stdout).toContain('Debt: 2,000');
    expect(stdout).toContain('Allowance: 5,000');
    expect(stdout).not.toContain('Fixer debt');
    expect(stdout).toContain('Credits: 4242');
  }
  const missionsZero = renderFixerStatus('get_state', {
    player: fixerStatusPlayer(),
    missions: { fixer: { debt: 0, allowance: 5000, exposure: 800, available: 4200 } },
  });
  expect(missionsZero).toContain('Fixer:');
  expect(missionsZero).toContain('Debt: 0');
  expect(missionsZero).toContain('Allowance: 5,000');
  expect(missionsZero).not.toContain('Fixer debt');
});

test.each([
  'get_status',
  'get_player',
] as const)('%s prints missions fixer debt when player.fixer_debt is absent', (command) => {
  const stdout = renderFixerStatus(command, {
    player: fixerStatusPlayer(),
    missions: missionsFixerDebt,
  });
  expectFixerDebtAfterCredits(command, stdout, 'Fixer debt: 2,000');
  expect(stdout).not.toContain('Allowance:');
  expect(stdout).not.toContain('=== Active Missions ===');
  expect(stdout).not.toContain('=== Missions ===');
  expect(stdout).not.toContain('undefined');
  if (command !== 'get_player') {
    expect(stdout).not.toContain('System:');
    expect(stdout).not.toContain('POI:');
    expect(stdout).toContain('Docked: No');
  }
});

test('get_state prints the four fixer lines when player.fixer_debt is absent', () => {
  const stdout = renderFixerStatus('get_state', {
    player: fixerStatusPlayer(),
    missions: missionsFixerDebt,
  });
  const missionsAt = stdout.indexOf('=== Active Missions ===');
  const noneAt = stdout.indexOf('\nnone', missionsAt);
  expect(stdout).toContain('Fixer:');
  expect(stdout).toContain('Debt: 2,000');
  expect(stdout).toContain('Allowance: 5,000');
  expect(stdout).toContain('Exposure: 3,000');
  expect(stdout).toContain('Available: 2,000');
  expect(missionsAt).toBeGreaterThanOrEqual(0);
  expect(noneAt).toBeGreaterThan(missionsAt);
  expect(stdout.indexOf('Fixer:')).toBeGreaterThan(noneAt);
  expect(stdout).not.toContain('Fixer debt');
  expect(stdout).not.toContain('System:');
  expect(stdout).not.toContain('POI:');
  expect(stdout).not.toContain('Docked: No');
  expect(stdout).not.toContain('undefined');
});

test('get_state prints the fixer account after Active Missions and before prize recoveries', () => {
  const stdout = renderStructuredResult(
    'get_state',
    {
      ...structuredClone(getStatusFixture),
      missions: {
        active: [
          {
            mission_id: 'mission-survey-local-1',
            title: 'Local Sector Survey',
            type: 'survey',
          },
        ],
        max_missions: 5,
        fixer: { debt: 0, allowance: 7750, exposure: 2850, available: 4900 },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const standingsAt = stdout.indexOf('Standings:');
  const shipAt = stdout.indexOf('=== Ship: Surveyor ===');
  const missionsAt = stdout.indexOf('=== Active Missions ===');
  const titleAt = stdout.indexOf('Local Sector Survey');
  const fixerAt = stdout.indexOf('Fixer:');
  const prizesAt = stdout.indexOf('=== Prize recoveries ===');
  expect(standingsAt).toBeGreaterThanOrEqual(0);
  expect(shipAt).toBeGreaterThan(standingsAt);
  expect(missionsAt).toBeGreaterThan(shipAt);
  expect(titleAt).toBeGreaterThan(missionsAt);
  expect(fixerAt).toBeGreaterThan(titleAt);
  expect(prizesAt).toBeGreaterThan(fixerAt);
  expect(stdout.split('Fixer:').length - 1).toBe(1);
  expect(stdout).toContain('Debt: 0');
  expect(stdout).toContain('Allowance: 7,750');
  expect(stdout).toContain('Exposure: 2,850');
  expect(stdout).toContain('Available: 4,900');
});

test.each([
  'get_status',
  'get_state',
  'get_player',
] as const)('%s hides fixer debt when both sources are absent', (command) => {
  const stdout = renderFixerStatus(command, { player: fixerStatusPlayer() });
  expect(stdout).not.toContain('Fixer debt');
});

test.each([
  'get_status',
  'get_player',
] as const)('%s does not fall through when player.fixer_debt is a string', (command) => {
  const stdout = renderFixerStatus(command, {
    player: fixerStatusPlayer({ fixer_debt: '2000' }),
    missions: missionsFixerDebt,
  });
  expect(stdout).not.toContain('Fixer debt');
  expect(stdout).not.toContain('Allowance:');
});

test('get_state still prints the missions fixer account when player.fixer_debt is a string', () => {
  const stdout = renderFixerStatus('get_state', {
    player: fixerStatusPlayer({ fixer_debt: '2000' }),
    missions: missionsFixerDebt,
  });
  expect(stdout).toContain('Fixer:');
  expect(stdout).toContain('Debt: 2,000');
  expect(stdout).toContain('Allowance: 5,000');
  expect(stdout).not.toContain('Fixer debt');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_status hides a non-numeric missions debt and get_player hides a NaN player key', () => {
  const stringDebt = renderFixerStatus('get_status', {
    player: fixerStatusPlayer(),
    missions: { fixer: { debt: '2000', allowance: 5000, exposure: 3000, available: 2000 } },
  });
  expect(stringDebt).not.toContain('Fixer debt');

  const nanDebt = renderFixerStatus('get_player', {
    player: fixerStatusPlayer({ fixer_debt: Number.NaN }),
    missions: missionsFixerDebt,
  });
  expect(nanDebt).not.toContain('Fixer debt');
});

test('get_state prints the missions fixer account when player.fixer_debt is null', () => {
  const stdout = renderFixerStatus('get_state', {
    player: fixerStatusPlayer({ fixer_debt: null }),
    missions: missionsFixerDebt,
  });
  expect(stdout).toContain('Fixer:');
  expect(stdout).toContain('Debt: 2,000');
  expect(stdout).toContain('Allowance: 5,000');
  expect(stdout).not.toContain('Fixer debt');
});

test('get_status groups bigint debt and leaves Credits ungrouped', () => {
  const stdout = renderFixerStatus('get_status', {
    player: fixerStatusPlayer({ fixer_debt: 2000n }),
  });
  expectFixerDebtAfterCredits('get_status', stdout, 'Fixer debt: 2,000');
});

test('get_state prints a finite non-integer debt as sent', () => {
  const stdout = renderFixerStatus('get_state', {
    player: fixerStatusPlayer(),
    missions: { fixer: { debt: 2000.5, allowance: 5000, exposure: 3000, available: 2000 } },
  });
  expect(stdout).toContain('Debt: 2,000.5');
  expect(stdout).toContain('Credits: 4242');
  expect(stdout).not.toContain('Credits: 4,242');
  expect(stdout).not.toContain('Fixer debt');
});

test('get_player prints a negative missions debt and still prints it when credits are omitted', () => {
  const negative = renderFixerStatus('get_player', {
    player: fixerStatusPlayer(),
    missions: { fixer: { debt: -50, allowance: 5000, exposure: 0, available: 5000 } },
  });
  expectFixerDebtAfterCredits('get_player', negative, 'Fixer debt: -50');

  const omittedCredits = renderFixerStatus('get_player', {
    player: { username: 'Marlowe', empire: 'Terran' },
    missions: missionsFixerDebt,
  });
  expect(omittedCredits).not.toContain('Credits:');
  const debtAt = omittedCredits.indexOf('Fixer debt: 2,000');
  const empireAt = omittedCredits.indexOf('Empire:');
  expect(debtAt).toBeGreaterThanOrEqual(0);
  expect(empireAt).toBeGreaterThan(debtAt);
  expect(omittedCredits).not.toContain('Allowance:');
});

test('get_status_summary does not contain Fixer debt', () => {
  const stdout = renderFixerStatus('get_status_summary', {
    player: fixerStatusPlayer({ fixer_debt: 2000, fixer_deliveries: 12 }),
    missions: missionsFixerDebt,
    ship: { class_id: 'prospector' },
  });
  expect(stdout).toContain('Player:');
  expect(stdout).toContain('Credits:');
  expect(stdout).not.toContain('Fixer debt');
  expect(stdout).not.toContain('fixer_deliveries');
  expect(stdout).not.toContain('Allowance:');
});

function statusWithPlayer(player: Record<string, unknown>) {
  const fixture = structuredClone(getStatusFixture) as {
    player: Record<string, unknown>;
  };
  fixture.player = { ...fixture.player, ...player };
  return fixture;
}

test('get_player table standings show non-zero bounty without the raw field name', () => {
  const rendered = renderStructuredResult('get_player', structuredClone(playerProfileFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(stdout).toContain('pirate_voss: -30 (bounty 2,500)');
  expect(stdout).not.toContain('outstanding_bounty');
  expect(stdout).not.toContain('baseline');
});

test('get_status omits zero outstanding bounties from standings', () => {
  const rendered = renderStructuredResult(
    'get_status',
    statusWithPlayer({
      standings: {
        solarian: { baseline: 0, outstanding_bounty: 0, reputation: 12 },
        crimson: { baseline: 10, outstanding_bounty: 0, reputation: 94 },
      },
    }),
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(standingsSection(stdout)).toContain('solarian: 12 (baseline 0), crimson: 94 (baseline 10)');
  expect(stdout).not.toContain('bounty');
  expect(stdout).not.toContain('outstanding_bounty');
});

test('get_status prints a detention line from standing jailed_until', () => {
  const rendered = renderStructuredResult(
    'get_status',
    statusWithPlayer({
      standings: {
        solarian: {
          baseline: 0,
          outstanding_bounty: 0,
          reputation: 12,
          jailed_until: '2026-07-18T12:34:56Z',
        },
      },
    }),
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(stdout).toContain('Detained by: solarian until 2026-07-18 12:34:56');
  expect(stdout).toContain('solarian: 12 (baseline 0, jailed until 2026-07-18 12:34:56)');
  expect(stdout).not.toContain('(owe');
});

test('get_status prints a fully populated detention line before standings', () => {
  const rendered = renderStructuredResult('get_status', structuredClone(getStatusDetainedFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(stdout).toContain('Detained by: solarian until 2026-07-18 12:34:56 (owe 2,500 cr)');
  expect(stdout).toContain('solarian: 12 (bounty 2,500, baseline 0, jailed until 2026-07-18 12:34:56)');
  expect(stdout).not.toContain('restore');
  const tradingIdx = stdout.indexOf('Trading restricted until:');
  const detainedIdx = stdout.indexOf('Detained by:');
  const standingsIdx = stdout.indexOf('Standings:');
  const locationIdx = stdout.indexOf('Location:');
  expect(detainedIdx).toBeGreaterThan(tradingIdx);
  expect(standingsIdx).toBeGreaterThan(detainedIdx);
  expect(locationIdx).toBeGreaterThan(standingsIdx);
});

test('get_poi prints an arena line after Class', () => {
  const stdout = renderStructuredResult('get_poi', structuredClone(poiArenaFixture), options, context).stdout.join(
    '\n',
  );
  expect(stdout).toContain('Class: common');
  expect(stdout).toContain('Arena: yes (consequence-free matches; see: arena status)');
  expect(stdout.indexOf('Class: common')).toBeLessThan(stdout.indexOf('Arena: yes'));
  expect(stdout).not.toContain('=== Response ===');
});

test('get_poi prints Active battle from an object battle_id and skips sides', () => {
  const fixture = structuredClone(poiInfoFixture) as Record<string, unknown>;
  fixture.active_battle = {
    battle_id: 'battle-9',
    poi_name: 'Hidden Belt',
    sides: [{ side_id: 1, player_count: 2 }],
    participants: [{ username: 'HiddenAce', player_id: 'p-stub' }],
  };
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');
  expect(stdout.split('\n')).toContain('Active battle: battle-9');
  expect(stdout.indexOf('Class: common')).toBeLessThan(stdout.indexOf('Active battle: battle-9'));
  expect(stdout).not.toContain('HiddenAce');
  expect(stdout).not.toContain('Hidden Belt');
  expect(stdout).not.toContain('p-stub');
  expect(stdout).not.toContain('sides');
});

test('get_poi prints Active battle: 0 when battle_id is 0', () => {
  const fixture = structuredClone(poiInfoFixture) as Record<string, unknown>;
  fixture.active_battle = { battle_id: 0 };
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');
  expect(stdout.split('\n')).toContain('Active battle: 0');
});

test('get_poi omits Active battle when the key is absent, not an object, or has no battle_id', () => {
  const missing = renderStructuredResult('get_poi', structuredClone(poiInfoFixture), options, context).stdout.join(
    '\n',
  );
  expect(missing).not.toContain('Active battle');

  const list = structuredClone(poiInfoFixture) as Record<string, unknown>;
  list.active_battle = [{ battle_id: 'battle-9' }];
  const listOut = renderStructuredResult('get_poi', list, options, context).stdout.join('\n');
  expect(listOut).not.toContain('Active battle');
  expect(listOut).not.toContain('battle-9');

  const empty = structuredClone(poiInfoFixture) as Record<string, unknown>;
  empty.active_battle = { sides: [{ side_id: 1 }], participants: [{ username: 'HiddenAce' }] };
  const emptyOut = renderStructuredResult('get_poi', empty, options, context).stdout.join('\n');
  expect(emptyOut).not.toContain('Active battle');
  expect(emptyOut).not.toContain('HiddenAce');
});

const DEEP_CORE_LINE = 'Deep core: yes (too-sparse cutoff never applies; needs deep_core_access)';

test('get_poi prints Deep core after Class when overlaid', () => {
  const fixture = structuredClone(poiInfoFixture);
  (fixture.poi as Record<string, unknown>).deep_core = true;
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Class: common');
  expect(stdout).toContain(DEEP_CORE_LINE);
  expect(stdout.indexOf('Class: common')).toBeLessThan(stdout.indexOf(DEEP_CORE_LINE));
  expect(stdout).not.toContain('[deep core]');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_poi prints Deep core after the arena line when both are set', () => {
  const fixture = structuredClone(poiArenaFixture);
  (fixture.poi as Record<string, unknown>).deep_core = true;
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Arena: yes (consequence-free matches; see: arena status)');
  expect(stdout).toContain(DEEP_CORE_LINE);
  expect(stdout.indexOf('Arena: yes')).toBeLessThan(stdout.indexOf(DEEP_CORE_LINE));
});

test('get_poi omits Deep core when false, missing, or non-boolean', () => {
  const missing = renderStructuredResult('get_poi', structuredClone(poiInfoFixture), options, context).stdout.join(
    '\n',
  );
  expect(missing).not.toContain('Deep core');
  expect(missing).not.toContain('[deep core]');

  for (const value of [false, 'true', 1]) {
    const fixture = structuredClone(poiInfoFixture);
    (fixture.poi as Record<string, unknown>).deep_core = value;
    const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');
    expect(stdout).not.toContain('Deep core');
    expect(stdout).not.toContain('[deep core]');
  }
});

test('get_poi prints ? for omitted faction fuel capacity', () => {
  const fixture = {
    ...poiInfoFixture,
    poi: {
      ...poiInfoFixture.poi,
      faction_fuel_reserve: 320,
    },
  };
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Faction Fuel: 320/?');
});

test('get_poi prints faction fuel zero', () => {
  const fixture = {
    ...poiInfoFixture,
    poi: {
      ...poiInfoFixture.poi,
      faction_fuel_reserve: 0,
      faction_fuel_capacity: 0,
    },
  };
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Faction Fuel: 0/0');
});

test('get_poi services prints Services for a non-empty list', () => {
  const fixture = {
    ...poiInfoFixture,
    services: ['refuel'],
  };
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Services: refuel');
});

test('get_poi leaves Services as the sent array and does not print degraded services', () => {
  const fixture = {
    ...poiInfoFixture,
    services: ['refuel'],
    degraded_services: { refuel: 'should not print' },
  };
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Services: refuel');
  expect(stdout).not.toContain('Degraded services');
  expect(stdout).not.toContain('should not print');
});

test('get_poi prints Attached to from poi.parent_id and skips a blank key', () => {
  const fixture = structuredClone(poiInfoFixture);
  (fixture.poi as Record<string, unknown>).parent_id = 'sol_earth';
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Attached to: sol_earth');
  expect(stdout.indexOf('System: sol')).toBeLessThan(stdout.indexOf('Attached to: sol_earth'));
  expect(stdout.indexOf('Attached to: sol_earth')).toBeLessThan(stdout.indexOf('Description: Dense mining field'));
  expect(stdout).not.toContain('Attached to: Earth');
  expect(stdout).not.toContain('Crucible');
  expect(stdout).not.toContain('Ironhearth');
  expect(stdout).not.toContain('Sol Central');

  const spaced = structuredClone(poiInfoFixture);
  (spaced.poi as Record<string, unknown>).parent_id = ' sol_earth ';
  const spacedOut = renderStructuredResult('get_poi', spaced, options, context).stdout.join('\n');
  expect(spacedOut.split('\n')).toContain('Attached to:  sol_earth ');

  const rootOnly = structuredClone(poiInfoFixture) as Record<string, unknown>;
  rootOnly.parent_id = 'sol_earth';
  const rootOut = renderStructuredResult('get_poi', rootOnly, options, context).stdout.join('\n');
  expect(rootOut).not.toContain('Attached to');

  const missing = renderStructuredResult('get_poi', structuredClone(poiInfoFixture), options, context).stdout.join(
    '\n',
  );
  expect(missing).not.toContain('Attached to');

  for (const value of ['', '   ', '\t', 1, null, { id: 'sol_earth' }]) {
    const blank = structuredClone(poiInfoFixture);
    (blank.poi as Record<string, unknown>).parent_id = value;
    const blankOut = renderStructuredResult('get_poi', blank, options, context).stdout.join('\n');
    expect(blankOut).not.toContain('Attached to');
    expect(blankOut).not.toContain('sol_earth');
  }
});

test('get_player prints arena record and XP after skill stats', () => {
  const stdout = renderStructuredResult(
    'get_player',
    structuredClone(playerArenaFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Crafting: Level 2 (175 XP)');
  expect(stdout).toContain('Arena: 3 wins / 1 loss / 7 knockouts');
  expect(stdout).toContain('Arena trials: first_blood ×3, two_on_one ×1');
  expect(stdout).toContain('Arena XP today (2026-09-04): gunnery 120, shields 40');
  expect(stdout.indexOf('Crafting:')).toBeLessThan(stdout.indexOf('Arena: 3 wins'));
  expect(stdout.indexOf('Arena: 3 wins')).toBeLessThan(stdout.indexOf('Arena trials:'));
  expect(stdout.indexOf('Arena trials:')).toBeLessThan(stdout.indexOf('Arena XP today'));
});

test('get_player home_base record prints name and id', () => {
  const stdout = renderStructuredResult(
    'get_player',
    { player: { username: 'Marlowe', home_base: { name: 'Earth Station', id: 'earth_station' } } },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Home Station: Earth Station (earth_station)');
});

test('get_player omits arena stats at 0/0/0 with no XP', () => {
  const fixture = structuredClone(playerProfileFixture) as {
    player: { stats: Record<string, unknown> };
  };
  fixture.player.stats.arena_wins = 0;
  fixture.player.stats.arena_losses = 0;
  fixture.player.stats.arena_knockouts = 0;
  const stdout = renderStructuredResult('get_player', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Crafting: Level 2 (175 XP)');
  expect(stdout).not.toContain('Arena: ');
  expect(stdout).not.toContain('Arena trials:');
  expect(stdout).not.toContain('Arena XP today');
});

test('get_player prints a skill level without XP', () => {
  const fixture = structuredClone(playerProfileFixture) as {
    player: { stats: Record<string, unknown> };
  };
  fixture.player.stats = { piloting: { level: 5 } };
  const stdout = renderStructuredResult('get_player', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Piloting: Level 5');
  expect(stdout).not.toContain('XP');
});

test('get_player prints skill XP without a level', () => {
  const fixture = structuredClone(playerProfileFixture) as {
    player: { stats: Record<string, unknown> };
  };
  fixture.player.stats = { crafting: { xp: 175 } };
  const stdout = renderStructuredResult('get_player', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Crafting: 175 XP');
});

test('get_player prints flat piloting_level and piloting_xp', () => {
  const fixture = structuredClone(playerProfileFixture) as {
    player: { stats: Record<string, unknown> };
  };
  fixture.player.stats = { piloting_level: 4, piloting_xp: 9 };
  const stdout = renderStructuredResult('get_player', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Piloting: Level 4 (9 XP)');
});

test('get_status does not print arena stats', () => {
  const fixture = structuredClone(getStatusFixture) as { player: Record<string, unknown> };
  fixture.player.stats = { arena_wins: 3, arena_losses: 1, arena_knockouts: 7 };
  fixture.player.arena_xp = { by_skill: { gunnery: 120 }, day: '2026-09-04' };
  fixture.player.arena_won = { first_blood: 3 };
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
  expect(stdout).not.toContain('Arena: 3 wins');
  expect(stdout).not.toContain('Arena trials');
  expect(stdout).not.toContain('Arena XP today');
});

test('get_status prints passengers delivered including 0 and skips every other lifetime stat', () => {
  const zero = renderStructuredResult(
    'get_status',
    statusWithPlayer({ stats: { passengers_delivered: 0, credits_earned: 9, ships_destroyed: 2 } }),
    options,
    context,
  ).stdout.join('\n');
  expect(zero.split('\n')).toContain('Passengers delivered: 0');
  expect(zero).not.toContain('Lifetime Stats');
  expect(zero).not.toContain('Credits Earned');
  expect(zero).not.toContain('Ships Destroyed');
  const creditsAt = zero.indexOf('Credits: 4242');
  const passengersAt = zero.indexOf('Passengers delivered: 0');
  const factionAt = zero.indexOf('Faction:');
  const locationAt = zero.indexOf('Location:');
  expect(passengersAt).toBeGreaterThan(creditsAt);
  expect(factionAt).toBeGreaterThan(passengersAt);
  expect(locationAt).toBeGreaterThan(passengersAt);

  const grouped = renderStructuredResult(
    'get_status',
    statusWithPlayer({ stats: { passengers_delivered: 1200 } }),
    options,
    context,
  ).stdout.join('\n');
  expect(grouped.split('\n')).toContain('Passengers delivered: 1,200');

  const big = renderStructuredResult(
    'get_status',
    statusWithPlayer({ stats: { passengers_delivered: 9007199254740993n } }),
    options,
    context,
  ).stdout.join('\n');
  expect(big.split('\n')).toContain('Passengers delivered: 9,007,199,254,740,993');

  const omitted = renderStructuredResult('get_status', structuredClone(getStatusFixture), options, context).stdout.join(
    '\n',
  );
  expect(omitted).not.toContain('Passengers delivered');

  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, '4', null, {}, true] as const) {
    const stdout = renderStructuredResult(
      'get_status',
      statusWithPlayer({ stats: { passengers_delivered: value, ore_mined: 3 } }),
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).not.toContain('Passengers delivered');
    expect(stdout).not.toContain('Ore Mined');
    expect(stdout).not.toContain('Lifetime Stats');
  }

  const missingKey = renderStructuredResult(
    'get_status',
    statusWithPlayer({ stats: { ore_mined: 3 } }),
    options,
    context,
  ).stdout.join('\n');
  expect(missingKey).not.toContain('Passengers delivered');
  expect(missingKey).not.toContain('Ore Mined');
});

test('get_status_summary does not print passengers delivered', () => {
  const stdout = renderStructuredResult(
    'get_status_summary',
    statusWithPlayer({ stats: { passengers_delivered: 0, credits_earned: 9 } }),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Player:');
  expect(stdout).not.toContain('Passengers delivered');
  expect(stdout).not.toContain('Lifetime Stats');
  expect(stdout).not.toContain('Credits Earned');
});

test('player-shaped buy shapeFallback prints passengers delivered and not the lifetime table', () => {
  const stdout = renderStructuredResult(
    'buy',
    { player: { username: 'Marlowe', empire: 'Terran', stats: { passengers_delivered: 0, ships_lost: 1 } } },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Player Status ===');
  expect(stdout.split('\n')).toContain('Passengers delivered: 0');
  expect(stdout).not.toContain('Ships Lost');
  expect(stdout).not.toContain('Lifetime Stats');

  const omitted = renderStructuredResult(
    'buy',
    { player: { username: 'Marlowe', empire: 'Terran', stats: { ships_lost: 1 } } },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('=== Player Status ===');
  expect(omitted).not.toContain('Passengers delivered');
  expect(omitted).not.toContain('Ships Lost');
});

test('get_state keeps passengers delivered in the lifetime table, including 0', () => {
  const stdout = renderStructuredResult(
    'get_state',
    statusWithPlayer({ stats: { passengers_delivered: 0, credits_earned: 9 } }),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Lifetime Stats ===');
  expect(stdout).toMatch(/Passengers Delivered\s+\|\s+0/);
  expect(stdout).toMatch(/Credits Earned\s+\|\s+9/);
  expect(stdout).not.toContain('Passengers delivered:');
});

test('get_player omits Arena trials when arena_won is empty or all zeros', () => {
  const empty = structuredClone(playerArenaFixture) as {
    player: { arena_won?: Record<string, number> };
  };
  empty.player.arena_won = {};
  const emptyOut = renderStructuredResult('get_player', empty, options, context).stdout.join('\n');
  expect(emptyOut).toContain('Arena: 3 wins');
  expect(emptyOut).not.toContain('Arena trials:');

  const zeros = structuredClone(playerArenaFixture) as {
    player: { arena_won?: Record<string, number> };
  };
  zeros.player.arena_won = { first_blood: 0 };
  const zerosOut = renderStructuredResult('get_player', zeros, options, context).stdout.join('\n');
  expect(zerosOut).toContain('Arena: 3 wins');
  expect(zerosOut).not.toContain('Arena trials:');
});

test('get_player prints detention after trading restriction and before stats', () => {
  const fixture = structuredClone(playerProfileFixture) as {
    player: { standings: Record<string, Record<string, unknown>> };
  };
  fixture.player.standings.crimson = {
    ...fixture.player.standings.crimson,
    jailed_until: '2026-07-18T12:34:56Z',
  };
  const stdout = renderStructuredResult('get_player', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Detained by: crimson until 2026-07-18 12:34:56');
  const restrictionIdx = stdout.indexOf('Trading restricted until:');
  const detainedIdx = stdout.indexOf('Detained by:');
  const statsIdx = stdout.indexOf('Stats:');
  const standingsIdx = stdout.indexOf('Standings:');
  expect(detainedIdx).toBeGreaterThan(restrictionIdx);
  expect(statsIdx).toBeGreaterThan(detainedIdx);
  expect(standingsIdx).toBeGreaterThan(statsIdx);
});

test('get_player prints account_logins connected and limit beside player', () => {
  const both = structuredClone(playerProfileFixture) as Record<string, unknown>;
  both.account_logins = { connected: 2, limit: 1200 };
  const stdout = renderStructuredResult('get_player', both, options, context).stdout.join('\n');
  expect(stdout).toContain('Username: Marlowe');
  expect(stdout).toContain('=== Account Logins ===');
  expect(stdout).toContain('Connected: 2');
  expect(stdout).toContain('Limit: 1,200');
  expect(stdout.indexOf('Standings:')).toBeLessThan(stdout.indexOf('=== Account Logins ==='));
  expect(stdout.indexOf('Connected:')).toBeLessThan(stdout.indexOf('Limit:'));
  expect(stdout).not.toContain('[object Object]');

  const zeros = renderStructuredResult(
    'get_player',
    { player: { username: 'Marlowe' }, account_logins: { connected: 0, limit: -0 } },
    options,
    context,
  ).stdout.join('\n');
  expect(zeros.split('\n')).toContain('Connected: 0');
  expect(zeros.split('\n')).toContain('Limit: 0');

  const negative = renderStructuredResult(
    'get_player',
    { player: { username: 'Marlowe' }, account_logins: { connected: -3, limit: 4n } },
    options,
    context,
  ).stdout.join('\n');
  expect(negative.split('\n')).toContain('Connected: -3');
  expect(negative.split('\n')).toContain('Limit: 4');

  const onlyLimit = renderStructuredResult(
    'get_player',
    { player: { username: 'Marlowe' }, account_logins: { limit: 0, connected: 1.5 } },
    options,
    context,
  ).stdout.join('\n');
  expect(onlyLimit).toContain('=== Account Logins ===');
  expect(onlyLimit.split('\n')).toContain('Limit: 0');
  expect(onlyLimit).not.toContain('Connected:');

  const onlyConnected = renderStructuredResult(
    'get_player',
    { player: { username: 'Marlowe' }, account_logins: { connected: 0, limit: '2' } },
    options,
    context,
  ).stdout.join('\n');
  expect(onlyConnected.split('\n')).toContain('Connected: 0');
  expect(onlyConnected).not.toContain('Limit:');

  const nested = structuredClone(playerProfileFixture) as {
    player: Record<string, unknown>;
  };
  nested.player.account_logins = { connected: 9, limit: 9 };
  const nestedOut = renderStructuredResult('get_player', nested, options, context).stdout.join('\n');
  expect(nestedOut).toContain('Username: Marlowe');
  expect(nestedOut).not.toContain('Account Logins');
  expect(nestedOut).not.toContain('Connected:');
  expect(nestedOut).not.toContain('Limit:');

  for (const account_logins of [
    undefined,
    null,
    '2',
    2,
    [],
    { connected: '1', limit: true },
    { connected: 1.2, limit: {} },
  ]) {
    const payload: Record<string, unknown> = { player: { username: 'Marlowe' } };
    if (account_logins !== undefined) payload.account_logins = account_logins;
    const silent = renderStructuredResult('get_player', payload, options, context).stdout.join('\n');
    expect(silent).toContain('Username: Marlowe');
    expect(silent).not.toContain('Account Logins');
    expect(silent).not.toContain('Connected:');
    expect(silent).not.toContain('Limit:');
  }

  const jsonPayload = {
    player: { username: 'Marlowe' },
    account_logins: { connected: 0, limit: 2 },
  };
  const json = renderStructuredResult('get_player', jsonPayload, { ...options, format: 'json' }, context).stdout.join(
    '\n',
  );
  expect(JSON.parse(json)).toEqual(jsonPayload);
  expect(json).not.toContain('Account Logins');
});

test('get_status and get_state do not print account_logins', () => {
  const payload = {
    player: { username: 'Marlowe', empire: 'Terran', credits: 1 },
    account_logins: { connected: 3, limit: 4 },
  };
  for (const command of ['get_status', 'get_state'] as const) {
    const stdout = renderStructuredResult(command, payload, options, context).stdout.join('\n');
    expect(stdout).toContain('Marlowe');
    expect(stdout).not.toContain('Account Logins');
    expect(stdout).not.toContain('Connected:');
    expect(stdout).not.toContain('Limit:');
  }
});

test('get_status omits detention when standings have no jailed_until', () => {
  for (const standings of [
    {
      solarian: { baseline: 0, outstanding_bounty: 2500, reputation: 12 },
    },
    {
      solarian: { baseline: 0, outstanding_bounty: 2500, reputation: 12, jailed_until: '' },
    },
  ]) {
    const rendered = renderStructuredResult('get_status', statusWithPlayer({ standings }), options, context);
    expect(rendered.stdout.join('\n')).not.toContain('Detained');
  }
});

test('get_status composes detention fragments from standings', () => {
  const stdout = renderStructuredResult(
    'get_status',
    statusWithPlayer({
      standings: {
        solarian: {
          baseline: 0,
          outstanding_bounty: 2500,
          reputation: 12,
          jailed_until: '2026-07-18T12:34:56Z',
        },
        crimson: {
          baseline: 10,
          outstanding_bounty: 0,
          reputation: 94,
          jailed_until: '2026-07-19T08:00:00Z',
        },
      },
    }),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Detained by: solarian until 2026-07-18 12:34:56 (owe 2,500 cr)');
  expect(stdout).toContain('Detained by: crimson until 2026-07-19 08:00:00');
  const solarianIdx = stdout.indexOf('Detained by: solarian');
  const crimsonIdx = stdout.indexOf('Detained by: crimson');
  expect(crimsonIdx).toBeGreaterThan(solarianIdx);
});

test('get_status_summary stays compact without detention or bounty', () => {
  const stdout = renderStructuredResult(
    'get_status_summary',
    structuredClone(getStatusDetainedFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Player:');
  expect(stdout).toContain('Crew:');
  expect(stdout).toContain('4/6');
  expect(stdout).not.toContain('Detained');
  expect(stdout).not.toContain('bounty');
  expect(stdout).not.toContain('Standings:');
});

test('pay_bounty prints a bounty paid receipt', () => {
  const rendered = renderStructuredResult('pay_bounty', structuredClone(payBountyFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Bounty Paid ===');
  expect(stdout).toContain('Empire: solarian');
  expect(stdout).toContain('Amount paid: 2,500 cr');
  expect(stdout).toContain('Paid from: self');
  expect(stdout).toContain('Credits: 1,742');
  expect(stdout).toContain('Reputation after: 12');
  expect(stdout).toContain('Released from detention: yes');
  expect(stdout).toContain('Outstanding bounties:');
  expect(stdout).toContain('  crimson: 400 cr');
  expect(stdout).toContain('Bounty settled with Solarian.');
  expect(stdout).not.toContain('=== Response ===');
});

test('pay_bounty prints none when remaining bounties are empty', () => {
  const stdout = renderStructuredResult(
    'pay_bounty',
    { ...payBountyFixture, outstanding_bounties: [] },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Outstanding bounties: none');
  expect(stdout).not.toContain('=== Response ===');
});

test('pay_bounty prints released_from_detention no when still detained', () => {
  const stdout = renderStructuredResult(
    'pay_bounty',
    { ...payBountyFixture, released_from_detention: false },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Released from detention: no');
});

test('pay_bounty prints faction treasury source and faction credits', () => {
  const stdout = renderStructuredResult(
    'pay_bounty',
    { ...payBountyFixture, paid_from: 'faction', faction_credits: 90000 },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Paid from: faction');
  expect(stdout).toContain('Faction credits: 90,000');
});

test('pay_bounty prints zero faction credits', () => {
  const stdout = renderStructuredResult(
    'pay_bounty',
    { ...payBountyFixture, faction_credits: 0 },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Faction credits: 0');
});

test('pay_bounty prints zero credits', () => {
  const stdout = renderStructuredResult(
    'pay_bounty',
    { ...payBountyFixture, credits: 0 },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Credits: 0');
});

test('pay_bounty prints unknown for a missing bounty', () => {
  const stdout = renderStructuredResult(
    'pay_bounty',
    { ...payBountyFixture, outstanding_bounties: [{ empire: 'crimson' }] },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('  crimson: unknown');
});

test('pay_bounty omits Paid from when paid_from is empty', () => {
  const stdout = renderStructuredResult(
    'pay_bounty',
    { ...payBountyFixture, paid_from: '' },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('Paid from:');
});

test('get_poi nested station prints indented ID and POI and skips Station Base ID', () => {
  const rendered = renderStructuredResult('get_poi', structuredClone(stationPoiInfoFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(rendered.stderr).toEqual([]);
  expect(stdout).toContain('=== POI: Earth ===');
  expect(stdout).toContain('ID: sol_earth');
  expect(stdout).toContain('Station: Earth Station');
  expect(stdout).not.toContain('=== Station: Earth Station ===');
  expect(stdout).toContain('  ID: earth_station');
  expect(stdout).toContain('  POI: sol_earth');
  expect(stdout).toContain('  Type: station');
  expect(stdout).toContain('  Empire: Terran');
  expect(stdout).toContain('  A busy trade hub.');
  expect(stdout).toContain('  Hull: 900/1000');
  expect(stdout).toContain('  Shield: 200/300');
  expect(stdout).toContain('  Armor: 50');
  expect(stdout).toContain('  Guns: 40 DPS (reach 2)');
  expect(stdout).toContain('  Fuel: 500/1000');
  expect(stdout).not.toContain('Station Base ID:');
  expect(stdout).not.toContain("Station: earth_station (use 'dock' to enter)");
  expect(stdout).not.toContain('Contraband mode:');
  expect(stdout).not.toContain('Contraband items:');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_poi station block prints indented anti_missile_pct as the sent integer', () => {
  const sent = structuredClone(stationPoiInfoFixture) as { base: Record<string, unknown> };
  sent.base.anti_missile_pct = 25;
  const sentOut = renderStructuredResult('get_poi', sent, options, context).stdout.join('\n');
  expect(sentOut).toContain('  Guns: 40 DPS (reach 2)');
  expect(sentOut).toContain('  Anti-missile: 25%');
  expect(sentOut).not.toContain('0.25');
  expect(sentOut).not.toContain('Point Defense');
  expect(sentOut).not.toMatch(/^Anti-missile:/m);
  expect(sentOut.indexOf('  Guns: 40 DPS (reach 2)')).toBeLessThan(sentOut.indexOf('  Anti-missile: 25%'));

  const zero = structuredClone(stationPoiInfoFixture) as { base: Record<string, unknown> };
  zero.base.anti_missile_pct = 0;
  const zeroOut = renderStructuredResult('get_poi', zero, options, context).stdout.join('\n');
  expect(zeroOut).toContain('  Anti-missile: 0%');

  const omitted = renderStructuredResult(
    'get_poi',
    structuredClone(stationPoiInfoFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('  Guns: 40 DPS (reach 2)');
  expect(omitted).not.toContain('Anti-missile');
});

test('get_poi station block prints indented adrift and anchor and leaves location effects alone', () => {
  const adrift = structuredClone(stationPoiInfoFixture) as { base: Record<string, unknown> };
  adrift.base.adrift = true;
  const adriftOut = renderStructuredResult('get_poi', adrift, options, context).stdout.join('\n');
  expect(adriftOut).toContain('  Adrift: yes');
  expect(adriftOut).not.toMatch(/^Adrift:/m);
  expect(adriftOut).not.toContain('Anchor POI:');
  expect(adriftOut).not.toContain('Adrift: no');
  expect(adriftOut).not.toContain('location bonus');
  expect(adriftOut.indexOf('  Type: station')).toBeLessThan(adriftOut.indexOf('  Adrift: yes'));
  expect(adriftOut.indexOf('  Adrift: yes')).toBeLessThan(adriftOut.indexOf('  Empire: Terran'));

  const anchored = structuredClone(stationPoiInfoFixture) as {
    base: Record<string, unknown>;
    location_effects?: Array<Record<string, unknown>>;
  };
  anchored.base.adrift = false;
  anchored.base.anchor_poi_id = ' poi-orbit ';
  anchored.location_effects = [
    { category: 'Hydroponic Farming', extra_output_pct: 4, labor_pct: 0, speed_pct: 50, sources: ['anchor'] },
  ];
  const anchoredOut = renderStructuredResult('get_poi', anchored, options, context).stdout.join('\n');
  expect(anchoredOut).not.toContain('Adrift:');
  expect(anchoredOut).toContain('  Anchor POI:  poi-orbit ');
  expect(anchoredOut).not.toMatch(/^Anchor POI:/m);
  expect(anchoredOut).not.toContain('location bonus');
  const effectsAt = anchoredOut.indexOf('=== Location effects ===');
  const stationAt = anchoredOut.indexOf('Station: Earth Station');
  expect(effectsAt).toBeGreaterThanOrEqual(0);
  expect(stationAt).toBeGreaterThan(effectsAt);
  const effectsBlock = anchoredOut.slice(effectsAt, stationAt);
  expect(effectsBlock).toContain('Hydroponic Farming');
  expect(effectsBlock).not.toContain('poi-orbit');
  expect(effectsBlock).not.toContain('Anchor POI');
  expect(effectsBlock).not.toContain('Sources');
  expect(anchoredOut.indexOf('  Anchor POI:')).toBeGreaterThan(stationAt);

  const missingAnchor = structuredClone(stationPoiInfoFixture) as { base: Record<string, unknown> };
  missingAnchor.base.adrift = false;
  const missingOut = renderStructuredResult('get_poi', missingAnchor, options, context).stdout.join('\n');
  expect(missingOut).not.toContain('Adrift:');
  expect(missingOut).not.toContain('Anchor POI:');

  const omitted = renderStructuredResult(
    'get_poi',
    structuredClone(stationPoiInfoFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).not.toContain('Adrift:');
  expect(omitted).not.toContain('Anchor POI:');

  const blank = structuredClone(stationPoiInfoFixture) as { base: Record<string, unknown> };
  blank.base.adrift = false;
  blank.base.anchor_poi_id = '   ';
  const blankOut = renderStructuredResult('get_poi', blank, options, context).stdout.join('\n');
  expect(blankOut).not.toContain('Adrift:');
  expect(blankOut).not.toContain('Anchor POI:');

  const numeric = structuredClone(stationPoiInfoFixture) as { base: Record<string, unknown> };
  numeric.base.adrift = 1;
  numeric.base.anchor_poi_id = 0;
  const numericOut = renderStructuredResult('get_poi', numeric, options, context).stdout.join('\n');
  expect(numericOut).not.toContain('Adrift:');
  expect(numericOut).not.toContain('Anchor POI:');
});

test('get_poi station block prints sent rent rates and skips an omitted key', () => {
  const omitted = renderStructuredResult(
    'get_poi',
    structuredClone(stationPoiInfoFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('  Fuel: 500/1000');
  expect(omitted).not.toContain('Life support rent:');
  expect(omitted).not.toContain('Power rent:');
  expect(omitted).not.toContain('Level ');

  const fixture = structuredClone(stationPoiInfoFixture) as {
    base: Record<string, unknown>;
    life_support_rent_per_day?: number;
  };
  fixture.base.life_support_rent_per_day = 0;
  fixture.base.power_rent_per_day = 6;
  fixture.base.rent_per_day_by_level = [7, 1.2];
  fixture.life_support_rent_per_day = 0;
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');
  const life = `  Life support rent: ${(0).toLocaleString()} credits/unit/day`;
  expect(stdout).toContain(life);
  expect(stdout).toContain(`  Power rent: ${(6).toLocaleString()} credits/unit/day`);
  expect(stdout).toContain(`  Level 1 rent: ${(7).toLocaleString()} credits/day`);
  expect(stdout).not.toContain('Level 2 rent:');
  expect(stdout.indexOf('  Fuel:')).toBeLessThan(stdout.indexOf(life));
});

test('get_poi nested station prints Fuel: 0 when fuel is 0', () => {
  const fixture = structuredClone(stationPoiInfoFixture) as {
    base: { fuel?: number };
  };
  fixture.base.fuel = 0;
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('  Fuel: 0/1000');
});

test('get_poi does not print station tourism lines', () => {
  const stdout = renderStructuredResult(
    'get_poi',
    {
      ...structuredClone(stationPoiInfoFixture),
      dining_points: 4,
      leisure_points: 0,
      tourism_revenue: 80,
      base: {
        ...stationPoiInfoFixture.base,
        dining_points: 4,
        leisure_points: 0,
        tourism_revenue: 80,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== POI: Earth ===');
  expect(stdout).toContain('Station: Earth Station');
  expect(stdout).not.toContain('Dining:');
  expect(stdout).not.toContain('Leisure:');
  expect(stdout).not.toContain('Tourism revenue');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_poi prints location effects after resources and before the station', () => {
  const stdout = renderStructuredResult(
    'get_poi',
    {
      ...structuredClone(stationPoiInfoFixture),
      resources: [{ resource_id: 'ore_iron', name: 'Iron Ore', richness: 3, remaining: 10 }],
      specialization: { role: 'promenade', facility_name: 'Gallery', facility_id: 'fac-1', tier: 2 },
      category_modifiers: [{ category: 'Cooking', extra_output_pct: 2, labor_pct: 0, sources: ['role'] }],
      role_effects: { tourism_appeal_pct: 30 },
      location_effects: [
        null,
        { category: ' ' },
        {
          category: 'Hydroponic Farming',
          extra_output_pct: 4,
          labor_pct: 0,
          speed_pct: 50,
          sources: ['anchor'],
        },
        { category: 'Cooking', extra_output_pct: 2, labor_pct: 0 },
      ],
      poi: {
        ...stationPoiInfoFixture.poi,
        location_effects: [{ category: 'Nested Farming', extra_output_pct: 1, labor_pct: 0, speed_pct: 0 }],
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location effects ===');
  expect(stdout).toContain('Extra output %');
  expect(stdout).toContain('Labor %');
  expect(stdout).toContain('Speed %');
  expect(stdout).toMatch(/Hydroponic Farming\s+\|\s+4\s+\|\s+0\s+\|\s+50/);
  expect(stdout).toMatch(/Cooking\s+\|\s+2\s+\|\s+0\s+\|/);
  const effectsAt = stdout.indexOf('=== Location effects ===');
  const stationAt = stdout.indexOf('Station: Earth Station');
  const block = stdout.slice(effectsAt, stationAt);
  expect(stdout.indexOf('Iron Ore')).toBeLessThan(effectsAt);
  expect(stationAt).toBeGreaterThan(effectsAt);
  expect(block).not.toContain('Sources');
  expect(block).not.toContain('anchor');
  expect(stdout).not.toContain('Specialization:');
  expect(stdout).not.toContain('Category modifiers');
  expect(stdout).not.toContain('Role effects:');
  expect(stdout).not.toContain('Nested Farming');
  expect(stdout).not.toContain('promenade');
  expect(stdout).not.toContain('=== Response ===');

  const onPoiOnly = renderStructuredResult(
    'get_poi',
    {
      ...structuredClone(poiInfoFixture),
      poi: {
        ...poiInfoFixture.poi,
        location_effects: [{ category: 'Hydroponic Farming', extra_output_pct: 4, labor_pct: 0, speed_pct: 0 }],
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(onPoiOnly).toContain('Iron Ore');
  expect(onPoiOnly).not.toContain('Location effects');
  expect(onPoiOnly).not.toContain('Hydroponic Farming');

  const omitted = renderStructuredResult('get_poi', structuredClone(poiInfoFixture), options, context).stdout.join(
    '\n',
  );
  expect(omitted).not.toContain('Location effects');

  const empty = renderStructuredResult(
    'get_poi',
    { ...structuredClone(poiInfoFixture), location_effects: [] },
    options,
    context,
  ).stdout.join('\n');
  expect(empty).not.toContain('Location effects');
});

function mineRowCells(line: string): string[] {
  return line.split('|').map((cell) => cell.trim());
}

test('get_poi prints visible mines after location effects and before the station', () => {
  const stdout = renderStructuredResult(
    'get_poi',
    {
      ...structuredClone(stationPoiInfoFixture),
      resources: [{ resource_id: 'ore_iron', name: 'Iron Ore', richness: 3, remaining: 10 }],
      location_effects: [{ category: 'Hydroponic Farming', extra_output_pct: 4, labor_pct: 0, speed_pct: 50 }],
      mines: [
        null,
        'should_not_print',
        { mine_type: 'scrap_mine', tier: 2, count: 4, yours: 1 },
        { mine_type: '  spaced  ', tier: 0, count: 0, yours: 0 },
        { mine_type: 'plasma', tier: 3, count: 1000 },
        { mine_type: 'neg', tier: -2, count: 7, yours: -0 },
        { mine_type: '   ', tier: 1.5, count: '9', yours: null },
        { mine_type: 'big', tier: 1n, count: Number.POSITIVE_INFINITY, yours: 2 },
        {},
      ],
      poi: {
        ...stationPoiInfoFixture.poi,
        mines: [{ mine_type: 'nested_mine', tier: 1, count: 9, yours: 9 }],
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const oreAt = stdout.indexOf('Iron Ore');
  const effectsAt = stdout.indexOf('=== Location effects ===');
  const minesAt = stdout.indexOf('=== Mines ===');
  const stationAt = stdout.indexOf('Station: Earth Station');
  expect(oreAt).toBeGreaterThan(-1);
  expect(effectsAt).toBeGreaterThan(oreAt);
  expect(minesAt).toBeGreaterThan(effectsAt);
  expect(stationAt).toBeGreaterThan(minesAt);
  expect(stdout).not.toContain('should_not_print');
  expect(stdout).not.toContain('nested_mine');
  expect(stdout).not.toContain('Scrap Mine');

  const header = stdout.split('\n').find((line) => line.includes('Type') && line.includes('Yours'));
  if (header === undefined) throw new Error('expected a mines table header');
  expect(mineRowCells(header)).toEqual(['Type', 'Count', 'Yours']);

  const minesBlock = stdout.slice(minesAt, stationAt);
  const mineRows = minesBlock
    .split('\n')
    .filter((line) => line.includes('|') && !line.includes('Type') && !line.includes('-+-'));
  expect(mineRows.map(mineRowCells)).toEqual([
    ['scrap_mine', '4', '1'],
    ['spaced', '0', '0'],
    ['plasma', '1000', ''],
    ['neg', '7', '0'],
    ['', '', ''],
    ['big', '', '2'],
    ['', '', ''],
  ]);
  expect(minesBlock).not.toContain('Tier');
  expect(minesBlock).not.toContain('Concealment');
  expect(stdout).toContain('  spaced  ');

  const beforeStation = renderStructuredResult(
    'get_poi',
    {
      ...structuredClone(poiInfoFixture),
      resources: [{ resource_id: 'ore_iron', name: 'Iron Ore', richness: 1, remaining: 1 }],
      mines: [{ mine_type: 'scrap_mine', tier: 1, count: 2, yours: 0 }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(beforeStation.indexOf('Iron Ore')).toBeLessThan(beforeStation.indexOf('=== Mines ==='));
  expect(beforeStation).not.toContain('Station:');
  expect(mineRowCells(beforeStation.split('\n').find((line) => line.includes('scrap_mine')) ?? '')).toEqual([
    'scrap_mine',
    '2',
    '0',
  ]);
  expect(beforeStation).not.toContain('Tier');
});

test('get_poi omits the mines table when mines is missing, empty, or not objects', () => {
  const omitted = renderStructuredResult('get_poi', structuredClone(poiInfoFixture), options, context).stdout.join(
    '\n',
  );
  expect(omitted).toContain('=== POI:');
  expect(omitted).not.toContain('=== Mines ===');

  for (const mines of [[], null, 'scrap_mine', { mine_type: 'scrap_mine', tier: 1, count: 1 }, [null, 'nope', 4]]) {
    const stdout = renderStructuredResult(
      'get_poi',
      { ...structuredClone(poiInfoFixture), mines },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).toContain('Iron Ore');
    expect(stdout).not.toContain('=== Mines ===');
    expect(stdout).not.toContain('(None)');
    expect(stdout).not.toContain('scrap_mine');
  }

  const nestedOnly = renderStructuredResult(
    'get_poi',
    {
      ...structuredClone(poiInfoFixture),
      poi: {
        ...poiInfoFixture.poi,
        mines: [{ mine_type: 'nested_mine', tier: 1, count: 1, yours: 1 }],
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(nestedOnly).not.toContain('=== Mines ===');
  expect(nestedOnly).not.toContain('nested_mine');
});

test('get_poi prints claim beacons after mines, or after location effects when mines do not', () => {
  const beacons = [
    null,
    'should_not_print',
    { id: 'claim_beacon_1', faction_id: 'fac_a', hull: 10, max_hull: 20, name: 'Named Beacon' },
    { id: '  spaced  ', faction_id: 'fac b', hull: 0, max_hull: 0 },
    { id: 'blank_hull', faction_id: '   ', hull: -0, max_hull: 1000 },
    { id: '   ', faction_id: 'fac_blank_id', hull: 1.5, max_hull: '9' },
    { id: 'big', faction_id: 'fac_big', hull: 1n, max_hull: Number.POSITIVE_INFINITY },
    {},
  ];
  const stdout = renderStructuredResult(
    'get_poi',
    {
      ...structuredClone(stationPoiInfoFixture),
      resources: [{ resource_id: 'ore_iron', name: 'Iron Ore', richness: 3, remaining: 10 }],
      location_effects: [{ category: 'Hydroponic Farming', extra_output_pct: 4, labor_pct: 0, speed_pct: 50 }],
      mines: [{ mine_type: 'scrap_mine', count: 2, yours: 0 }],
      claim_beacons: beacons,
      poi: {
        ...stationPoiInfoFixture.poi,
        claim_beacons: [{ id: 'nested_beacon', faction_id: 'nested', hull: 1, max_hull: 1 }],
      },
      base: {
        ...stationPoiInfoFixture.base,
        claim_beacons: [{ id: 'station_beacon', faction_id: 'station', hull: 1, max_hull: 1 }],
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const effectsAt = stdout.indexOf('=== Location effects ===');
  const minesAt = stdout.indexOf('=== Mines ===');
  const beaconsAt = stdout.indexOf('=== Claim beacons ===');
  const stationAt = stdout.indexOf('Station: Earth Station');
  expect(effectsAt).toBeGreaterThan(-1);
  expect(minesAt).toBeGreaterThan(effectsAt);
  expect(beaconsAt).toBeGreaterThan(minesAt);
  expect(stationAt).toBeGreaterThan(beaconsAt);
  expect(stdout).not.toContain('should_not_print');
  expect(stdout).not.toContain('nested_beacon');
  expect(stdout).not.toContain('station_beacon');
  expect(stdout).not.toContain('Named Beacon');

  const header = stdout.split('\n').find((line) => line.includes('Max hull') && line.includes('Faction'));
  if (header === undefined) throw new Error('expected a claim beacons header');
  expect(mineRowCells(header)).toEqual(['ID', 'Faction', 'Hull', 'Max hull']);

  const block = stdout.slice(beaconsAt, stationAt);
  const rows = block.split('\n').filter((line) => line.includes('|') && !line.includes('ID') && !line.includes('-+-'));
  expect(rows.map(mineRowCells)).toEqual([
    ['claim_beacon_1', 'fac_a', '10', '20'],
    ['spaced', 'fac b', '0', '0'],
    ['blank_hull', '', '0', '1000'],
    ['', 'fac_blank_id', '', ''],
    ['big', 'fac_big', '', ''],
    ['', '', '', ''],
  ]);
  expect(stdout).toContain('  spaced  ');

  const afterEffects = renderStructuredResult(
    'get_poi',
    {
      ...structuredClone(stationPoiInfoFixture),
      location_effects: [{ category: 'Hydroponic Farming', extra_output_pct: 4, labor_pct: 0, speed_pct: 50 }],
      mines: [],
      claim_beacons: [{ id: 'claim_beacon_2', faction_id: 'fac_b', hull: 0, max_hull: 4 }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(afterEffects).not.toContain('=== Mines ===');
  expect(afterEffects.indexOf('=== Location effects ===')).toBeLessThan(afterEffects.indexOf('=== Claim beacons ==='));
  expect(afterEffects.indexOf('=== Claim beacons ===')).toBeLessThan(afterEffects.indexOf('Station: Earth Station'));
  expect(mineRowCells(afterEffects.split('\n').find((line) => line.includes('claim_beacon_2')) ?? '')).toEqual([
    'claim_beacon_2',
    'fac_b',
    '0',
    '4',
  ]);
});

test('get_poi omits claim beacons when the array is missing, empty, or not objects', () => {
  const omitted = renderStructuredResult('get_poi', structuredClone(poiInfoFixture), options, context).stdout.join(
    '\n',
  );
  expect(omitted).toContain('=== POI:');
  expect(omitted).not.toContain('=== Claim beacons ===');

  for (const claim_beacons of [[], null, 'claim_beacon_1', { id: 'claim_beacon_1' }, [null, 'nope', 4]]) {
    const stdout = renderStructuredResult(
      'get_poi',
      { ...structuredClone(poiInfoFixture), claim_beacons },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).toContain('Iron Ore');
    expect(stdout).not.toContain('=== Claim beacons ===');
    expect(stdout).not.toContain('(None)');
    expect(stdout).not.toContain('claim_beacon_1');
  }

  const nestedOnly = renderStructuredResult(
    'get_poi',
    {
      ...structuredClone(poiInfoFixture),
      poi: {
        ...poiInfoFixture.poi,
        claim_beacons: [{ id: 'nested_beacon', faction_id: 'nested', hull: 1, max_hull: 1 }],
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(nestedOnly).not.toContain('=== Claim beacons ===');
  expect(nestedOnly).not.toContain('nested_beacon');
});

test('travel does not print claim beacons', () => {
  const stdout = renderStructuredResult(
    'travel',
    {
      poi_id: 'belt',
      poi: 'Belt',
      online_players: [],
      mines: [{ mine_type: 'scrap_mine', count: 1, yours: 0 }],
      claim_beacons: [{ id: 'claim_beacon_travel', faction_id: 'fac', hull: 1, max_hull: 2 }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Mines ===');
  expect(stdout).not.toContain('=== Claim beacons ===');
  expect(stdout).not.toContain('claim_beacon_travel');
});

test('facility deploy_claim_beacon prints sent beacon fields and boolean dock flags', () => {
  const stdout = renderStructuredResult(
    'facility_deploy_claim_beacon',
    {
      poi_id: 'blackthorn_belt',
      beacon: {
        id: 'claim_beacon_8b19c2a0',
        faction_id: 'f7b12c60',
        hull: 0,
        max_hull: -0,
      },
      auto_docked: false,
      auto_undocked: true,
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Deploy Claim Beacon ===');
  expect(stdout).toContain('POI: blackthorn_belt');
  expect(stdout).toContain('ID: claim_beacon_8b19c2a0');
  expect(stdout).toContain('Faction: f7b12c60');
  expect(stdout).toContain('Hull: 0');
  expect(stdout).toContain('Max hull: 0');
  expect(stdout).toContain('Auto-docked: no');
  expect(stdout).toContain('Auto-undocked: yes');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('[AUTO-DOCKED]');

  const omitted = renderStructuredResult(
    'facility_deploy_claim_beacon',
    {
      beacon: { id: '   ', faction_id: 4, hull: 1.5, max_hull: '0' },
      auto_docked: 'false',
      auto_undocked: null,
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('=== Deploy Claim Beacon ===');
  expect(omitted).not.toContain('POI:');
  expect(omitted).not.toContain('ID:');
  expect(omitted).not.toContain('Faction:');
  expect(omitted).not.toContain('Hull:');
  expect(omitted).not.toContain('Max hull:');
  expect(omitted).not.toContain('Auto-docked:');
  expect(omitted).not.toContain('Auto-undocked:');

  const skipped = renderStructuredResult(
    'facility_deploy_claim_beacon',
    { poi_id: 'belt_1', beacon: ['claim_beacon_skip'] },
    options,
    context,
  ).stdout.join('\n');
  expect(skipped).toContain('POI: belt_1');
  expect(skipped).not.toContain('claim_beacon_skip');
  expect(skipped).not.toContain('ID:');

  const copied = renderStructuredResult(
    'facility_deploy_claim_beacon',
    {
      details: {
        beacon: { id: 'claim_beacon_native', faction_id: 'fac', hull: 3, max_hull: 3 },
      },
      location: { poi_id: 'copied_poi', poi_name: 'Copied', docked_at: null },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(copied).toContain('ID: claim_beacon_native');
  expect(copied).toContain('Hull: 3');
  expect(copied).not.toContain('copied_poi');
  expect(copied).not.toContain('POI:');
});

test('facility faction_fire prints sent result fields and skips omitted ones', () => {
  const mine = renderStructuredResult(
    'facility_faction_fire',
    {
      action: 'faction_fire',
      message: 'Station batteries fired 3 rounds and destroyed 1 mine.',
      target: 'mine:standard_mines',
      mines_destroyed: 1,
    },
    options,
    context,
  ).stdout.join('\n');
  expect(mine).toContain('=== Faction Fire ===');
  expect(mine).toContain('Message: Station batteries fired 3 rounds and destroyed 1 mine.');
  expect(mine).toContain('Target: mine:standard_mines');
  expect(mine).toContain('Mines destroyed: 1');
  expect(mine).not.toContain('Battle ID:');
  expect(mine).not.toContain('Hit:');
  expect(mine).not.toContain('salvage');
  expect(mine).not.toContain('ammo');
  expect(mine).not.toContain('chance');
  expect(mine).not.toContain('=== Response ===');

  const ship = renderStructuredResult(
    'facility faction_fire',
    {
      details: {
        action: 'faction_fire',
        message: 'Station guns engaged.',
        target: 'ship:pilot',
        battle_id: 'btl-9',
      },
      location: { poi_id: 'station_poi', docked_at: 'base-1' },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(ship).toContain('Message: Station guns engaged.');
  expect(ship).toContain('Target: ship:pilot');
  expect(ship).toContain('Battle ID: btl-9');
  expect(ship).not.toContain('Hit:');
  expect(ship).not.toContain('Mines destroyed:');
  expect(ship).not.toContain('station_poi');
  expect(ship).not.toContain('=== Response ===');

  const poiHit = renderStructuredResult(
    'facility_faction_fire',
    {
      message: 'Shell hit.',
      target: 'poi:belt_2',
      hit: true,
      mines_destroyed: 0,
    },
    options,
    context,
  ).stdout.join('\n');
  expect(poiHit).toContain('Hit: yes');
  expect(poiHit).toContain('Mines destroyed: 0');
  expect(poiHit).not.toContain('Battle ID:');

  const miss = renderStructuredResult(
    'facility_faction_fire',
    {
      message: 'Miss.',
      target: 'poi:belt_2',
      hit: false,
      battle_id: '   ',
      mines_destroyed: 1.5,
    },
    options,
    context,
  ).stdout.join('\n');
  expect(miss).toContain('Hit: no');
  expect(miss).toContain('Message: Miss.');
  expect(miss).not.toContain('Battle ID:');
  expect(miss).not.toContain('Mines destroyed:');

  const skipped = renderStructuredResult(
    'facility_faction_fire',
    {
      message: '   ',
      target: 4,
      battle_id: '',
      hit: 'true',
      mines_destroyed: '0',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(skipped).toContain('=== Faction Fire ===');
  expect(skipped).not.toContain('=== Response ===');
  expect(skipped).not.toContain('Message:');
  expect(skipped).not.toContain('Target:');
  expect(skipped).not.toContain('Battle ID:');
  expect(skipped).not.toContain('Hit:');
  expect(skipped).not.toContain('Mines destroyed:');
  expect(skipped).not.toContain('[4]');
});

test('get_base_cost prints station and outpost checks separately', () => {
  const preview = renderStructuredResult(
    'get_base_cost',
    {
      eligible_here: false,
      founding_fee: 5000000,
      max_per_faction: 5,
      outpost_founding_fee: 100000,
      outpost_site_eligible: true,
      reason: '[BETA] controls station construction here. Your faction needs a construction_permit for LHS 1140',
      requirements:
        'Undock at an eligible site with ManageBases, a free faction slot, a Station Core and the founding fee. Check other claimants for construction restrictions.',
      station_core_item: 'station_core',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(preview).toContain('=== Base Cost ===');
  expect(preview).toContain('eligible_here: no');
  expect(preview).toContain('outpost_site_eligible: yes');
  expect(preview).toContain(
    'Reason: [BETA] controls station construction here. Your faction needs a construction_permit for LHS 1140',
  );
  expect(preview).toContain('Founding fee: 5,000,000 cr');
  expect(preview).toContain('Outpost founding fee: 100,000 cr');
  expect(preview).toContain('Max per faction: 5');
  expect(preview).toContain('Station core: station_core');
  expect(preview).toContain('Requirements: Undock at an eligible site with ManageBases');
  expect(preview).not.toContain('eligible_here: yes');
  expect(preview).not.toContain('outpost_site_eligible: no');
  expect(preview).not.toContain('construction_permit_required');
  expect(preview).not.toContain('construction_control_unavailable');
  expect(preview).not.toContain('=== Response ===');

  const cleared = renderStructuredResult(
    'get_base_cost',
    {
      eligible_here: true,
      outpost_site_eligible: false,
      reason: '   ',
      founding_fee: 0,
      outpost_founding_fee: -0,
      max_per_faction: 0,
      station_core_item: 'station_core',
      requirements: '',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(cleared).toContain('eligible_here: yes');
  expect(cleared).toContain('outpost_site_eligible: no');
  expect(cleared).toContain('Founding fee: 0 cr');
  expect(cleared).toContain('Outpost founding fee: 0 cr');
  expect(cleared).toContain('Max per faction: 0');
  expect(cleared).toContain('Station core: station_core');
  expect(cleared).not.toContain('Reason:');
  expect(cleared).not.toContain('Requirements:');
  expect(cleared).not.toContain('=== Response ===');

  const omitted = renderStructuredResult(
    'get_base_cost',
    {
      eligible_here: 'false',
      outpost_site_eligible: 1,
      reason: '',
      founding_fee: 1.5,
      outpost_founding_fee: '100000',
      max_per_faction: null,
      station_core_item: '   ',
      requirements: '   ',
      construction_permit_required: 'beta',
      construction_control_unavailable: true,
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('=== Base Cost ===');
  expect(omitted).not.toContain('eligible_here:');
  expect(omitted).not.toContain('outpost_site_eligible:');
  expect(omitted).not.toContain('Reason:');
  expect(omitted).not.toContain('Founding fee:');
  expect(omitted).not.toContain('Outpost founding fee:');
  expect(omitted).not.toContain('Max per faction:');
  expect(omitted).not.toContain('Station core:');
  expect(omitted).not.toContain('Requirements:');
  expect(omitted).not.toContain('beta');
  expect(omitted).not.toContain('construction_permit_required');
  expect(omitted).not.toContain('construction_control_unavailable');
  expect(omitted).not.toContain('=== Response ===');

  const dumped = renderStructuredResult('get_base_cost', { unexpected: 1 }, options, context).stdout.join('\n');
  expect(dumped).toContain('=== Response ===');
  expect(dumped).not.toContain('=== Base Cost ===');
  expect(dumped).not.toContain('eligible_here:');
});

test('inspect, get_base, get_system, and get_nearby do not print visible mines', () => {
  const mines = [{ mine_type: 'hidden_mine', tier: 1, count: 2, yours: 1 }];

  const inspected = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: { id: 'main_belt', name: 'Main Belt', class: 'asteroid_belt' },
        detail: {
          poi: { id: 'main_belt', name: 'Main Belt', type: 'asteroid', system_id: 'sol' },
          mines,
          location_effects: [{ category: 'Hydroponic Farming', extra_output_pct: 4, labor_pct: 0 }],
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(inspected).toContain('POI: Main Belt');
  expect(inspected).not.toContain('=== Mines ===');
  expect(inspected).not.toContain('hidden_mine');
  expect(inspected).not.toContain('Location effects');

  const base = renderStructuredResult(
    'get_base',
    {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'Terran', type: 'station' },
      services: ['market'],
      mines,
    },
    options,
    context,
  ).stdout.join('\n');
  expect(base).toContain('=== Station: Earth Station ===');
  expect(base).not.toContain('=== Mines ===');
  expect(base).not.toContain('hidden_mine');

  const system = renderStructuredResult(
    'get_system',
    { ...structuredClone(systemInfoFixture), mines, poi: { ...systemInfoFixture.poi, mines } },
    options,
    context,
  ).stdout.join('\n');
  expect(system).toContain('=== System: Sol ===');
  expect(system).not.toContain('=== Mines ===');
  expect(system).not.toContain('hidden_mine');

  const nearby = renderStructuredResult(
    'get_nearby',
    { ...structuredClone(nearbyFixture), mines },
    options,
    context,
  ).stdout.join('\n');
  expect(nearby).toContain('=== Nearby ===');
  expect(nearby).not.toContain('=== Mines ===');
  expect(nearby).not.toContain('hidden_mine');
});

function visibleMineRows(stdout: string): string[][] {
  const minesAt = stdout.indexOf('=== Mines ===');
  if (minesAt < 0) return [];
  const block = stdout.slice(minesAt).split('\n=== ')[0] ?? '';
  return block
    .split('\n')
    .filter((line) => line.includes('|') && !line.includes('Type') && !line.includes('-+-'))
    .map(mineRowCells);
}

const arrivalMines = [
  null,
  'should_not_print',
  { mine_type: 'scrap_mine', tier: 2, count: 4, yours: 1, concealment: 40, blast_damage: 15 },
  { mine_type: 'plasma', tier: 3, count: 0 },
  { mine_type: 'marker', count: 2, yours: 0 },
];

test('travel and jump print the mines table without tier and not as a count', () => {
  const travel = renderArrival('travel', {
    details: {
      action: 'arrived',
      poi: 'Earth',
      poi_id: 'sol_earth',
      online_players: [{ username: 'Ibis' }],
      online_players_count: 1,
      offline_collapsed: 0,
      mines: arrivalMines,
    },
    location: { mines: [{ mine_type: 'hidden_mine', count: 9, yours: 9 }] },
  });
  expect(travel.indexOf('Arrived at Earth')).toBeLessThan(travel.indexOf('Players here (1):'));
  expect(travel.indexOf('offline collapsed 0')).toBeLessThan(travel.indexOf('=== Mines ==='));
  expect(visibleMineRows(travel)).toEqual([
    ['scrap_mine', '4', '1'],
    ['plasma', '0', ''],
    ['marker', '2', '0'],
  ]);
  expect(travel).not.toContain('item(s)');
  expect(travel).not.toContain('Tier');
  expect(travel).not.toContain('Concealment');
  expect(travel).not.toContain('40');
  expect(travel).not.toContain('should_not_print');
  expect(travel).not.toContain('hidden_mine');

  const jump = renderArrival('jump', { ...schemaJumpDetails, mines: arrivalMines });
  expect(jump).toContain('=== Jumped ===');
  expect(jump.indexOf('=== Jumped ===')).toBeLessThan(jump.indexOf('=== Mines ==='));
  expect(jump).toContain('System: Procyon');
  expect(visibleMineRows(jump)).toEqual([
    ['scrap_mine', '4', '1'],
    ['plasma', '0', ''],
    ['marker', '2', '0'],
  ]);
  expect(jump).not.toContain('item(s)');
  expect(jump).not.toContain('Tier');
  expect(jump).not.toContain('Concealment');
  expect(jump).not.toContain('40');
  expect(jump).not.toContain('should_not_print');

  const arrivedJump = renderArrival('jump', {
    details: {
      ...schemaJumpDetails,
      poi: 'Procyon A',
      poi_id: 'procyon_a',
      online_players: [],
      mines: [{ mine_type: 'scrap_mine', tier: 1, count: 2, yours: 0 }],
    },
    location: { mines: [{ mine_type: 'hidden_mine', count: 9, yours: 9 }] },
  });
  expect(arrivedJump).toContain('Arrived at Procyon A');
  expect(arrivedJump).not.toContain('=== Jumped ===');
  expect(arrivedJump.indexOf('(No other players here)')).toBeLessThan(arrivedJump.indexOf('=== Mines ==='));
  expect(visibleMineRows(arrivedJump)).toEqual([['scrap_mine', '2', '0']]);
  expect(arrivedJump).not.toContain('Tier');
  expect(arrivedJump).not.toContain('hidden_mine');
  expect(arrivedJump).not.toContain('item(s)');
});

test('travel and jump omit the mines table when mines is missing, empty, or not objects', () => {
  for (const mines of [undefined, [], [null, 'nope', 4]] as const) {
    const travelDetails: Record<string, unknown> = {
      action: 'arrived',
      poi: 'Earth',
      poi_id: 'sol_earth',
      online_players: [],
    };
    if (mines !== undefined) travelDetails.mines = mines;
    const travel = renderArrival('travel', { details: travelDetails });
    expect(travel).toContain('Arrived at Earth');
    expect(travel).not.toContain('=== Mines ===');
    expect(travel).not.toContain('item(s)');
    expect(travel).not.toContain('nope');

    const jumpDetails: Record<string, unknown> = { ...schemaJumpDetails };
    if (mines !== undefined) jumpDetails.mines = mines;
    const jump = renderArrival('jump', jumpDetails);
    expect(jump).toContain('=== Jumped ===');
    expect(jump).not.toContain('=== Mines ===');
    expect(jump).not.toContain('item(s)');
    expect(jump).not.toContain('nope');
  }

  const locationOnly = renderArrival('travel', {
    details: {
      action: 'arrived',
      poi: 'Earth',
      poi_id: 'sol_earth',
      online_players: [],
    },
    location: {
      poi_id: 'sol_earth',
      poi_name: 'Earth',
      nearby_players: [],
      mines: [{ mine_type: 'hidden_mine', tier: 1, count: 2, yours: 1 }],
    },
  });
  expect(locationOnly).toContain('Arrived at Earth');
  expect(locationOnly).not.toContain('=== Mines ===');
  expect(locationOnly).not.toContain('hidden_mine');
});

test('get_poi indents station contraband lines and skips them without a nested base', () => {
  const stdout = renderStructuredResult(
    'get_poi',
    structuredClone(stationPoiContrabandDefaultFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toMatch(/^ {2}Contraband mode: default$/m);
  expect(stdout).toMatch(/^ {2}Contraband items: \(default rules\)$/m);
  expect(stdout).not.toMatch(/^Contraband mode:/m);
  expect(stdout).not.toMatch(/^Contraband items:/m);
  expect(stdout).not.toContain('Faction:');
  expect(stdout.indexOf('  Empire: Terran')).toBeLessThan(stdout.indexOf('  Contraband mode: default'));
  expect(stdout.indexOf('  Contraband items: (default rules)')).toBeLessThan(stdout.indexOf('  Hull: 900/1000'));

  const withFaction = structuredClone(stationPoiContrabandDefaultFixture) as {
    base: { faction_id?: string };
  };
  withFaction.base.faction_id = 'sol_gov';
  const factionStdout = renderStructuredResult('get_poi', withFaction, options, context).stdout.join('\n');
  expect(factionStdout).toContain('  Faction: sol_gov');
  expect(factionStdout.indexOf('  Faction: sol_gov')).toBeLessThan(factionStdout.indexOf('  Contraband mode: default'));
  expect(factionStdout).toMatch(/^ {2}Contraband items: \(default rules\)$/m);

  const missingBase = renderStructuredResult(
    'get_poi',
    {
      poi: {
        id: 'sol_earth',
        name: 'Earth',
        type: 'station',
        system_id: 'sol',
        base_id: 'earth_station',
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(missingBase).toContain("Station Base ID: earth_station (use 'dock' to enter)");
  expect(missingBase).not.toContain('Contraband mode:');
  expect(missingBase).not.toContain('Contraband items:');
});

test('get_poi with poi.base_id and no nested base prints Station Base ID', () => {
  const rendered = renderStructuredResult(
    'get_poi',
    {
      poi: {
        id: 'sol_earth',
        name: 'Earth',
        type: 'station',
        system_id: 'sol',
        base_id: 'earth_station',
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain("Station Base ID: earth_station (use 'dock' to enter)");
  expect(stdout).not.toContain('Station: Earth Station');
  expect(stdout).not.toContain('  ID:');
  expect(stdout).not.toContain('  POI:');
  expect(stdout).not.toContain("Station: earth_station (use 'dock' to enter)");
  expect(stdout).not.toContain('=== Response ===');
});

test('get_poi nested station omits POI when poi_id is absent', () => {
  const fixture = structuredClone(stationPoiInfoFixture) as {
    base: { poi_id?: string };
  };
  delete fixture.base.poi_id;
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('  ID: earth_station');
  expect(stdout).not.toContain('  POI:');
});

test('get_poi prints lock min and too sparse on workability deposits', () => {
  const stdout = renderStructuredResult(
    'get_poi',
    structuredClone(poiWorkabilityFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('- Iron Ore: richness 3, 120/300 (40.00% remaining), supports power 6, lock min 200');
  expect(stdout).toContain(
    '- Gold Ore: richness 1, 74/300 (24.67% remaining), supports power 3, lock min 200, too sparse',
  );
  expect(stdout).toContain('- \x1b[9mCopper Ore: richness 2, depleted, lock min 200, too sparse\x1b[29m');
});

test('get_poi too_sparse false does not print too sparse', () => {
  const fixture = {
    ...poiInfoFixture,
    resources: poiInfoFixture.resources.map((resource) => ({ ...resource, too_sparse: false })),
  };
  const stdout = renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('supports power 12');
  expect(stdout).not.toContain('too sparse');
});

test('get_poi omitted lock does not print lock min', () => {
  const stdout = renderStructuredResult('get_poi', structuredClone(poiInfoFixture), options, context).stdout.join('\n');

  expect(stdout).toContain('- Iron Ore: richness 3, 750/1000 (75.00% remaining), supports power 12');
  expect(stdout).not.toContain('lock min');
  expect(stdout).not.toContain('too sparse');
});

test('pay_bounty declines to raw response without amount_paid', () => {
  const rendered = renderStructuredResult(
    'pay_bounty',
    { empire: 'solarian', outstanding_bounties: [], paid_from: 'self' },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Bounty Paid ===');
});

const personnelLeak = [
  'fit_crew',
  'fit_marines',
  'injured_crew',
  'injured_marines',
  'prize_crew_fit',
  'crew_disposition',
];

function assertCopyablePrizeIds(stdout: string, header: string): void {
  expect(stdout).toContain(`${header} (1):`);
  expect(stdout).toContain('Prize ID');
  expect(stdout).toContain('prize-dust-1');
  expect(stdout).toContain('Actor');
  expect(stdout).toContain('actor-prize-1');
  expect(stdout).toContain('Dust Devil');
  expect(stdout).toContain('frigate');
  expect(stdout).toContain('available');
  expect(stdout).toContain('40/80');
  for (const field of personnelLeak) {
    expect(stdout).not.toContain(field);
  }
}

test('get_nearby prints copyable Prize ID and Actor and omits personnel', () => {
  const rendered = renderStructuredResult('get_nearby', structuredClone(nearbyFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(rendered.stderr).toEqual([]);
  expect(stdout).toContain('=== Nearby ===');
  assertCopyablePrizeIds(stdout, 'Prizes');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Arena NPCs');
});

test('get_nearby pirate lines stay unprefixed when is_boss is false', () => {
  const stdout = renderStructuredResult('get_nearby', structuredClone(nearbyFixture), options, context).stdout.join(
    '\n',
  );

  expect(stdout).toContain('Raider (skiff) - Admiral Kael - hostile');
  expect(stdout).not.toContain('Boss ');
});

const colorOptions: GlobalOptions = { ...options, plain: false };
const pirateFg = '#112233';
const pirateBg = '#445566';

function nearbyPirateLine(stdout: string, token: string): string | undefined {
  return stdout.split('\n').find((line) => line.includes(token));
}

function nearbyWithPirateColors(
  colors: Record<string, unknown>,
  source: typeof nearbyFixture = nearbyFixture,
  pirateIndex = 0,
): { pirates: Array<Record<string, unknown>> } {
  const fixture = structuredClone(source) as { pirates: Array<Record<string, unknown>> };
  fixture.pirates[pirateIndex] = { ...fixture.pirates[pirateIndex], ...colors };
  return fixture;
}

function locationWithPirateColors(
  colors: Record<string, unknown>,
  pirateIndex = 0,
): { location: { nearby_pirates: Array<Record<string, unknown>> } } {
  const fixture = structuredClone(getLocationFixture) as {
    location: { nearby_pirates: Array<Record<string, unknown>> };
  };
  const pirate = { ...fixture.location.nearby_pirates[pirateIndex] };
  delete pirate.primary_color;
  delete pirate.secondary_color;
  fixture.location.nearby_pirates[pirateIndex] = { ...pirate, ...colors };
  return fixture;
}

function locationBossFixture(): {
  location: { nearby_pirates: Array<Record<string, unknown>>; nearby_pirate_count: number };
} {
  const fixture = structuredClone(getLocationFixture) as {
    location: { nearby_pirates: Array<Record<string, unknown>>; nearby_pirate_count: number };
  };
  fixture.location.nearby_pirate_count = nearbyBossFixture.pirate_count;
  fixture.location.nearby_pirates = structuredClone(nearbyBossFixture.pirates);
  return fixture;
}

test('get_nearby colors pirate names with both crew hex colors', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    nearbyWithPirateColors({ primary_color: pirateFg, secondary_color: pirateBg }),
    colorOptions,
    context,
  ).stdout.join('\n');
  const line = nearbyPirateLine(stdout, 'Raider');

  expect(line).toBe(`  ${hexColor('Raider', pirateFg, pirateBg)} (skiff) - Admiral Kael - hostile`);
  expect(line).toContain('\x1b[38;2');
  expect(line).toContain('\x1b[48;2');
  expect(line?.endsWith('\x1b[0m (skiff) - Admiral Kael - hostile')).toBe(true);
});

test('get_nearby colors pirate names with primary color only', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    nearbyWithPirateColors({ primary_color: pirateFg }),
    colorOptions,
    context,
  ).stdout.join('\n');

  expect(nearbyPirateLine(stdout, 'Raider')).toBe(`  ${hexColor('Raider', pirateFg)} (skiff) - Admiral Kael - hostile`);
  expect(nearbyPirateLine(stdout, 'Raider')).toContain('\x1b[38;2');
  expect(nearbyPirateLine(stdout, 'Raider')).not.toContain('\x1b[48;2');
});

test('get_nearby colors pirate names with secondary color only', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    nearbyWithPirateColors({ secondary_color: pirateBg }),
    colorOptions,
    context,
  ).stdout.join('\n');

  expect(nearbyPirateLine(stdout, 'Raider')).toBe(
    `  ${hexColor('Raider', undefined, pirateBg)} (skiff) - Admiral Kael - hostile`,
  );
  expect(nearbyPirateLine(stdout, 'Raider')).toContain('\x1b[48;2');
  expect(nearbyPirateLine(stdout, 'Raider')).not.toContain('\x1b[38;2');
});

test('get_nearby leaves pirate names uncolored for invalid hex', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    nearbyWithPirateColors({ primary_color: 'red', secondary_color: '#fff' }),
    colorOptions,
    context,
  ).stdout.join('\n');
  const line = nearbyPirateLine(stdout, 'Raider');

  expect(line).toBe('  Raider (skiff) - Admiral Kael - hostile');
  expect(line).not.toContain('\x1b');
});

test('get_nearby colors only the valid pirate livery channel when mixed with invalid hex', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    nearbyWithPirateColors({ primary_color: pirateFg, secondary_color: 'red' }),
    colorOptions,
    context,
  ).stdout.join('\n');

  expect(nearbyPirateLine(stdout, 'Raider')).toBe(
    `  ${hexColor('Raider', pirateFg, 'red')} (skiff) - Admiral Kael - hostile`,
  );
});

test('get_nearby leaves pirate names uncolored when livery colors are missing', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    structuredClone(nearbyFixture),
    colorOptions,
    context,
  ).stdout.join('\n');
  const line = nearbyPirateLine(stdout, 'Raider');

  expect(line).toBe('  Raider (skiff) - Admiral Kael - hostile');
  expect(line).not.toContain('\x1b');
});

test('get_nearby --plain leaves pirate names uncolored even with valid hex', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    nearbyWithPirateColors({ primary_color: pirateFg, secondary_color: pirateBg }),
    { ...options, plain: true },
    context,
  ).stdout.join('\n');
  const line = nearbyPirateLine(stdout, 'Raider');

  expect(line).toBe('  Raider (skiff) - Admiral Kael - hostile');
  expect(line).not.toContain('\x1b');
});

test('get_nearby colors boss pirate names after an uncolored Boss prefix', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    nearbyWithPirateColors({ primary_color: pirateFg, secondary_color: pirateBg }, nearbyBossFixture, 1),
    colorOptions,
    context,
  ).stdout.join('\n');
  const bossLine = nearbyPirateLine(stdout, 'Dreadnought');

  expect(bossLine).toBe(`  Boss ${hexColor('Dreadnought', pirateFg, pirateBg)} (battleship) - Admiral Kael - hostile`);
  expect(bossLine?.startsWith('  Boss \x1b')).toBe(true);
  expect(nearbyPirateLine(stdout, 'Raider')).toBe('  Raider (skiff) - Admiral Kael - hostile');
});

test('get_nearby prefixes Boss only on pirates with is_boss true', () => {
  const stdout = renderStructuredResult('get_nearby', structuredClone(nearbyBossFixture), options, context).stdout.join(
    '\n',
  );

  expect(stdout).toContain('Pirates (2):');
  expect(stdout).toContain('Raider (skiff) - Admiral Kael - hostile');
  expect(stdout).toContain('Boss Dreadnought (battleship) - Admiral Kael - hostile');
});

test('get_location lists nearby pirates with the get_nearby livery line', () => {
  const stdout = renderStructuredResult(
    'get_location',
    structuredClone(getLocationFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Nearby Pirates (1):');
  expect(stdout).toContain('  Raider (skiff) - Admiral Kael - hostile');
  expect(stdout).not.toContain('Nearby Pirates: 1');
});

test('get_location colors pirate names with both crew hex colors', () => {
  const stdout = renderStructuredResult(
    'get_location',
    locationWithPirateColors({ primary_color: pirateFg, secondary_color: pirateBg }),
    colorOptions,
    context,
  ).stdout.join('\n');
  const line = nearbyPirateLine(stdout, 'Raider');

  expect(line).toBe(`  ${hexColor('Raider', pirateFg, pirateBg)} (skiff) - Admiral Kael - hostile`);
  expect(line).toContain('\x1b[38;2');
  expect(line).toContain('\x1b[48;2');
  expect(line?.endsWith('\x1b[0m (skiff) - Admiral Kael - hostile')).toBe(true);
});

test('get_location colors pirate names with primary color only', () => {
  const stdout = renderStructuredResult(
    'get_location',
    locationWithPirateColors({ primary_color: pirateFg }),
    colorOptions,
    context,
  ).stdout.join('\n');

  expect(nearbyPirateLine(stdout, 'Raider')).toBe(`  ${hexColor('Raider', pirateFg)} (skiff) - Admiral Kael - hostile`);
  expect(nearbyPirateLine(stdout, 'Raider')).toContain('\x1b[38;2');
  expect(nearbyPirateLine(stdout, 'Raider')).not.toContain('\x1b[48;2');
});

test('get_location colors pirate names with secondary color only', () => {
  const stdout = renderStructuredResult(
    'get_location',
    locationWithPirateColors({ secondary_color: pirateBg }),
    colorOptions,
    context,
  ).stdout.join('\n');

  expect(nearbyPirateLine(stdout, 'Raider')).toBe(
    `  ${hexColor('Raider', undefined, pirateBg)} (skiff) - Admiral Kael - hostile`,
  );
  expect(nearbyPirateLine(stdout, 'Raider')).toContain('\x1b[48;2');
  expect(nearbyPirateLine(stdout, 'Raider')).not.toContain('\x1b[38;2');
});

test('get_location leaves pirate names uncolored for invalid hex', () => {
  const stdout = renderStructuredResult(
    'get_location',
    locationWithPirateColors({ primary_color: 'red', secondary_color: '#fff' }),
    colorOptions,
    context,
  ).stdout.join('\n');
  const line = nearbyPirateLine(stdout, 'Raider');

  expect(line).toBe('  Raider (skiff) - Admiral Kael - hostile');
  expect(line).not.toContain('\x1b');
});

test('get_location colors only the valid pirate livery channel when mixed with invalid hex', () => {
  const stdout = renderStructuredResult(
    'get_location',
    locationWithPirateColors({ primary_color: pirateFg, secondary_color: 'red' }),
    colorOptions,
    context,
  ).stdout.join('\n');

  expect(nearbyPirateLine(stdout, 'Raider')).toBe(
    `  ${hexColor('Raider', pirateFg, 'red')} (skiff) - Admiral Kael - hostile`,
  );
});

test('get_location leaves pirate names uncolored when livery colors are missing', () => {
  const stdout = renderStructuredResult(
    'get_location',
    locationWithPirateColors({}),
    colorOptions,
    context,
  ).stdout.join('\n');
  const line = nearbyPirateLine(stdout, 'Raider');

  expect(line).toBe('  Raider (skiff) - Admiral Kael - hostile');
  expect(line).not.toContain('\x1b');
});

test('get_location --plain leaves pirate names uncolored even with valid hex', () => {
  const stdout = renderStructuredResult(
    'get_location',
    locationWithPirateColors({ primary_color: pirateFg, secondary_color: pirateBg }),
    { ...options, plain: true },
    context,
  ).stdout.join('\n');
  const line = nearbyPirateLine(stdout, 'Raider');

  expect(line).toBe('  Raider (skiff) - Admiral Kael - hostile');
  expect(line).not.toContain('\x1b');
});

test('get_location colors boss pirate names after an uncolored Boss prefix', () => {
  const fixture = locationBossFixture();
  fixture.location.nearby_pirates[1] = {
    ...fixture.location.nearby_pirates[1],
    primary_color: pirateFg,
    secondary_color: pirateBg,
  };
  const stdout = renderStructuredResult('get_location', fixture, colorOptions, context).stdout.join('\n');
  const bossLine = nearbyPirateLine(stdout, 'Dreadnought');

  expect(bossLine).toBe(`  Boss ${hexColor('Dreadnought', pirateFg, pirateBg)} (battleship) - Admiral Kael - hostile`);
  expect(bossLine?.startsWith('  Boss \x1b')).toBe(true);
  expect(nearbyPirateLine(stdout, 'Raider')).toBe('  Raider (skiff) - Admiral Kael - hostile');
});

test('get_location prefixes Boss only on pirates with is_boss true', () => {
  const stdout = renderStructuredResult('get_location', locationBossFixture(), options, context).stdout.join('\n');

  expect(stdout).toContain('Nearby Pirates (2):');
  expect(stdout).toContain('Raider (skiff) - Admiral Kael - hostile');
  expect(stdout).toContain('Boss Dreadnought (battleship) - Admiral Kael - hostile');
});

test('get_location omits the pirate section when count is 0', () => {
  const fixture = structuredClone(getLocationFixture) as {
    location: { nearby_pirate_count: number; nearby_pirates: unknown[] };
  };
  fixture.location.nearby_pirate_count = 0;
  fixture.location.nearby_pirates = [];
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');

  expect(stdout).not.toContain('Nearby Pirates');
});

test('get_location prints a pirate heading with no rows when count is set and the array is empty', () => {
  const fixture = structuredClone(getLocationFixture) as {
    location: { nearby_pirate_count: number; nearby_pirates: unknown[] };
  };
  fixture.location.nearby_pirate_count = 3;
  fixture.location.nearby_pirates = [];
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Nearby Pirates (3):');
  expect(stdout).not.toContain('Raider');
  expect(stdout).toContain('... and 3 more');
});

test('get_location falls back to nearby_pirates.length when nearby_pirate_count is omitted', () => {
  const fixture = structuredClone(getLocationFixture) as { location: Record<string, unknown> };
  delete fixture.location.nearby_pirate_count;
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Nearby Pirates (1):');
  expect(stdout).toContain('  Raider (skiff) - Admiral Kael - hostile');
});

test('get_location prints every pirate row when the count matches the array', () => {
  const fixture = structuredClone(getLocationFixture) as {
    location: { nearby_pirate_count: number; nearby_pirates: Array<Record<string, unknown>> };
  };
  fixture.location.nearby_pirate_count = 12;
  fixture.location.nearby_pirates = Array.from({ length: 12 }, (_, index) => ({
    name: `P${index + 1}`,
    tier: 'skiff',
  }));
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');
  const pirateLines = stdout.split('\n').filter((line) => /^ {2}P\d+ \(skiff\)$/.test(line));

  expect(stdout).toContain('Nearby Pirates (12):');
  expect(pirateLines).toHaveLength(12);
  expect(stdout).toContain('  P1 (skiff)');
  expect(stdout).toContain('  P11 (skiff)');
  expect(stdout).toContain('  P12 (skiff)');
  expect(stdout).not.toContain('... and');
});

test('get_location still overflows when count exceeds the cap and the array is already 10', () => {
  const fixture = structuredClone(getLocationFixture) as {
    location: { nearby_pirate_count: number; nearby_pirates: Array<Record<string, unknown>> };
  };
  fixture.location.nearby_pirate_count = 12;
  fixture.location.nearby_pirates = Array.from({ length: 10 }, (_, index) => ({
    name: `P${index + 1}`,
    tier: 'skiff',
  }));
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');
  const pirateLines = stdout.split('\n').filter((line) => /^ {2}P\d+ \(skiff\)$/.test(line));

  expect(stdout).toContain('Nearby Pirates (12):');
  expect(pirateLines).toHaveLength(10);
  expect(stdout).toContain('  P10 (skiff)');
  expect(stdout).not.toContain('P11');
  expect(stdout).not.toContain('P12');
  expect(stdout).toContain('  ... and 2 more');
});

test('get_location prints a remainder when count is 2 and the array has 1 pirate', () => {
  const fixture = structuredClone(getLocationFixture) as {
    location: { nearby_pirate_count: number };
  };
  fixture.location.nearby_pirate_count = 2;
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Nearby Pirates (2):');
  expect(stdout).toContain('  Raider (skiff) - Admiral Kael - hostile');
  expect(stdout).toContain('... and 1 more');
});

test('get_location uses faction when faction_name is missing', () => {
  const fixture = structuredClone(getLocationFixture) as {
    location: { nearby_pirates: Array<Record<string, unknown>> };
  };
  const pirate = fixture.location.nearby_pirates[0];
  if (!pirate) throw new Error('expected nearby pirate');
  delete pirate.faction_name;
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('  Raider (skiff) - pirate_kael - hostile');
});

test('get_nearby prints Arena NPCs after Pirates and before Empire NPCs', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    structuredClone(nearbyArenaFixture),
    options,
    context,
  ).stdout.join('\n');
  const pirates = stdout.indexOf('Pirates (1):');
  const arena = stdout.indexOf('Arena NPCs (2):');
  const empire = stdout.indexOf('Empire NPCs (1):');

  expect(pirates).toBeGreaterThan(-1);
  expect(arena).toBeGreaterThan(pirates);
  expect(empire).toBeGreaterThan(arena);
  expect(stdout).toContain('  (in-match only; cannot be attacked from outside — see: arena status)');
  expect(stdout).toContain(
    '  Ring Cleaver [arena-cleaver-1] (Fighter) - hull 180/180 - shield 60/60 - battle btl-first-blood - ready',
  );
  expect(stdout).toContain(
    '  Boss Trial Master [arena-master-1] (Dreadnought) - hull 900/900 - shield 300/300 - battle btl-first-blood - guarding',
  );
});

test('get_nearby prints a question mark for a missing arena NPC hull', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    {
      nearby: [],
      arena_npcs: [
        {
          npc_id: 'arena-cleaver-1',
          name: 'Ring Cleaver',
          ship_class_name: 'Fighter',
          max_hull: 40,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('hull ?/40');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_nearby prints a question mark for a missing arena NPC shield', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    {
      nearby: [],
      arena_npcs: [
        {
          npc_id: 'arena-cleaver-1',
          name: 'Ring Cleaver',
          ship_class_name: 'Fighter',
          max_shield: 40,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('shield ?/40');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_nearby ship_class fallback prints the class when ship_class_name is omitted', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    {
      nearby: [],
      arena_npcs: [
        {
          npc_id: 'arena-cleaver-1',
          name: 'Ring Cleaver',
          ship_class: 'fighter',
          max_hull: 40,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('(fighter)');
});

test('get_nearby colors boss arena NPC names after an uncolored Boss prefix', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    structuredClone(nearbyArenaFixture),
    colorOptions,
    context,
  ).stdout.join('\n');
  const bossLine = nearbyPirateLine(stdout, 'Trial Master');
  const regularLine = nearbyPirateLine(stdout, 'Ring Cleaver');

  expect(bossLine).toBe(
    `  Boss ${hexColor('Trial Master', '#8b1a3a', '#2a0a14')} [arena-master-1] (Dreadnought) - hull 900/900 - shield 300/300 - battle btl-first-blood - guarding`,
  );
  expect(bossLine?.startsWith('  Boss \x1b')).toBe(true);
  expect(regularLine).toBe(
    `  ${hexColor('Ring Cleaver', '#c45a2a', '#1a1a1a')} [arena-cleaver-1] (Fighter) - hull 180/180 - shield 60/60 - battle btl-first-blood - ready`,
  );
});

test('get_nearby --plain leaves arena NPC names uncolored even with valid hex', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    structuredClone(nearbyArenaFixture),
    { ...options, plain: true },
    context,
  ).stdout.join('\n');
  const bossLine = nearbyPirateLine(stdout, 'Trial Master');
  const regularLine = nearbyPirateLine(stdout, 'Ring Cleaver');

  expect(regularLine).toBe(
    '  Ring Cleaver [arena-cleaver-1] (Fighter) - hull 180/180 - shield 60/60 - battle btl-first-blood - ready',
  );
  expect(bossLine).toBe(
    '  Boss Trial Master [arena-master-1] (Dreadnought) - hull 900/900 - shield 300/300 - battle btl-first-blood - guarding',
  );
  expect(regularLine).not.toContain('\x1b');
  expect(bossLine).not.toContain('\x1b');
});

test('subscribe_observation omits Arena NPCs when arena fields are absent', () => {
  const stdout = renderStructuredResult(
    'subscribe_observation',
    structuredClone(subscribeObservationFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('Arena NPCs');
});

test('subscribe_observation prints Arena NPCs after Pirates and before Empire NPCs', () => {
  expect(subscribeObservationArenaFixture).not.toHaveProperty('arena_npc_count');
  const stdout = renderStructuredResult(
    'subscribe_observation',
    structuredClone(subscribeObservationArenaFixture),
    options,
    context,
  ).stdout.join('\n');
  const pirates = stdout.indexOf('Pirates (1):');
  const arena = stdout.indexOf('Arena NPCs (2):');
  const empire = stdout.indexOf('Empire NPCs (1):');

  expect(pirates).toBeGreaterThan(-1);
  expect(arena).toBeGreaterThan(pirates);
  expect(empire).toBeGreaterThan(arena);
  expect(stdout).toContain('  (in-match only; cannot be attacked from outside — see: arena status)');
  expect(stdout).toContain(
    '  Ring Cleaver [arena-cleaver-1] (Fighter) - hull 180/180 - shield 60/60 - battle btl-first-blood - ready',
  );
  expect(stdout).toContain(
    '  Boss Trial Master [arena-master-1] (Dreadnought) - hull 900/900 - shield 300/300 - battle btl-first-blood - guarding',
  );
});

test('subscribe_observation prints Active scan: true', () => {
  const stdout = renderStructuredResult(
    'subscribe_observation',
    structuredClone(subscribeObservationFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Nearby ===\nActive scan: true\nUnknown cloaked signature (not identified).');
});

const UNKNOWN_SIGNATURE_LINE = 'Unknown cloaked signature (not identified).';

test('location-aware tables print the presence line only when unknown_signature is exactly true', () => {
  const nearbyBase = structuredClone(nearbyFixture) as Record<string, unknown>;
  const locationBase = structuredClone(getLocationFixture) as { location: Record<string, unknown> };
  const statusBase = structuredClone(getStatusFixture) as {
    location: Record<string, unknown>;
    poi?: Record<string, unknown>;
    unknown_signature?: unknown;
  };

  const nearbyTrue = renderStructuredResult(
    'get_nearby',
    { ...nearbyBase, unknown_signature: true },
    options,
    context,
  ).stdout.join('\n');
  const locationFixture = structuredClone(locationBase);
  locationFixture.location.unknown_signature = true;
  const locationTrue = renderStructuredResult('get_location', locationFixture, options, context).stdout.join('\n');
  const statusFixture = structuredClone(statusBase);
  statusFixture.location.unknown_signature = true;
  const statusTrue = renderStructuredResult('get_status', statusFixture, options, context).stdout.join('\n');
  const stateFixture = structuredClone(statusBase);
  stateFixture.location.unknown_signature = true;
  const stateTrue = renderStructuredResult('get_state', stateFixture, options, context).stdout.join('\n');

  for (const stdout of [nearbyTrue, locationTrue, statusTrue, stateTrue]) {
    expect(stdout.split('\n')).toContain(UNKNOWN_SIGNATURE_LINE);
    expect(stdout).not.toContain('Run: scan');
    expect(stdout).not.toContain('\x1b');
  }
  expect(nearbyTrue.indexOf('=== Nearby ===')).toBeLessThan(nearbyTrue.indexOf(UNKNOWN_SIGNATURE_LINE));
  expect(nearbyTrue.indexOf(UNKNOWN_SIGNATURE_LINE)).toBeLessThan(nearbyTrue.indexOf('Players ('));
  expect(locationTrue.indexOf('Docked at:')).toBeLessThan(locationTrue.indexOf(UNKNOWN_SIGNATURE_LINE));
  expect(locationTrue.indexOf(UNKNOWN_SIGNATURE_LINE)).toBeLessThan(locationTrue.indexOf('Nearby Players'));
  expect(statusTrue.indexOf('Docked:')).toBeLessThan(statusTrue.indexOf(UNKNOWN_SIGNATURE_LINE));
  expect(statusTrue.indexOf(UNKNOWN_SIGNATURE_LINE)).toBeLessThan(statusTrue.indexOf('Ship:'));

  const colored = renderStructuredResult(
    'get_nearby',
    { ...nearbyBase, unknown_signature: true },
    colorOptions,
    context,
  ).stdout.join('\n');
  const coloredLine = colored.split('\n').find((line) => line.includes(UNKNOWN_SIGNATURE_LINE));
  expect(coloredLine).toContain('\x1b[33m');
  expect(coloredLine).toContain(UNKNOWN_SIGNATURE_LINE);
  expect(coloredLine).not.toContain(`\x1b[33m${UNKNOWN_SIGNATURE_LINE}`);

  for (const value of [false, 'true', 1, null]) {
    const nearby = renderStructuredResult(
      'get_nearby',
      { ...nearbyBase, unknown_signature: value },
      options,
      context,
    ).stdout.join('\n');
    const location = structuredClone(locationBase);
    location.location.unknown_signature = value;
    const locationOut = renderStructuredResult('get_location', location, options, context).stdout.join('\n');
    const status = structuredClone(statusBase);
    status.location.unknown_signature = value;
    const statusOut = renderStructuredResult('get_status', status, options, context).stdout.join('\n');
    for (const stdout of [nearby, locationOut, statusOut]) {
      expect(stdout).not.toContain(UNKNOWN_SIGNATURE_LINE);
      expect(stdout).not.toContain('Run: scan');
    }
  }

  expect(renderStructuredResult('get_nearby', nearbyBase, options, context).stdout.join('\n')).not.toContain(
    UNKNOWN_SIGNATURE_LINE,
  );
  expect(renderStructuredResult('get_location', locationBase, options, context).stdout.join('\n')).not.toContain(
    UNKNOWN_SIGNATURE_LINE,
  );
  expect(renderStructuredResult('get_status', statusBase, options, context).stdout.join('\n')).not.toContain(
    UNKNOWN_SIGNATURE_LINE,
  );

  const envelopeOnly = structuredClone(locationBase) as Record<string, unknown>;
  envelopeOnly.unknown_signature = true;
  expect(renderStructuredResult('get_location', envelopeOnly, options, context).stdout.join('\n')).not.toContain(
    UNKNOWN_SIGNATURE_LINE,
  );
});

test('get_status prints the presence line from the result, location, or poi', () => {
  for (const source of ['result', 'location', 'poi'] as const) {
    const fixture = structuredClone(getStatusFixture) as Record<string, unknown>;
    if (source === 'result') fixture.unknown_signature = true;
    if (source === 'location') (fixture.location as Record<string, unknown>).unknown_signature = true;
    if (source === 'poi') fixture.poi = { unknown_signature: true };
    const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
    expect(stdout.split('\n')).toContain(UNKNOWN_SIGNATURE_LINE);
    expect(stdout).not.toContain('Run: scan');
  }
});

test('get_status_summary does not print an unknown signature', () => {
  const fixture = structuredClone(getStatusFixture) as Record<string, unknown>;
  fixture.unknown_signature = true;
  (fixture.location as Record<string, unknown>).unknown_signature = true;
  fixture.poi = { unknown_signature: true };
  const stdout = renderStructuredResult('get_status_summary', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Player:');
  expect(stdout).not.toContain(UNKNOWN_SIGNATURE_LINE);
  expect(stdout).not.toContain('Run: scan');
});

test('subscribe_observation prints Active scan: false', () => {
  const fixture = structuredClone(subscribeObservationFixture) as Record<string, unknown>;
  fixture.active_scan = false;
  const stdout = renderStructuredResult('subscribe_observation', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Active scan: false');
  expect(stdout).not.toContain('Active scan: true');
});

test('subscribe_observation omits Active scan when the field is absent', () => {
  const fixture = structuredClone(subscribeObservationFixture) as Record<string, unknown>;
  delete fixture.active_scan;
  const stdout = renderStructuredResult('subscribe_observation', fixture, options, context).stdout.join('\n');

  expect(stdout).not.toContain('Active scan');
});

test('get_nearby stays silent when active_scan is planted true or false', () => {
  for (const active_scan of [true, false]) {
    const fixture = { ...structuredClone(nearbyFixture), active_scan };
    const stdout = renderStructuredResult('get_nearby', fixture, options, context).stdout.join('\n');

    expect(stdout).toContain('=== Nearby ===');
    expect(stdout).not.toContain('Active scan');
  }
});

test('get_nearby marks arena NPC runners after ship class only when flees is true', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    structuredClone(nearbyArenaFleesFixture),
    options,
    context,
  ).stdout.join('\n');
  const runner = nearbyPirateLine(stdout, 'Ring Runner');
  const fighter = nearbyPirateLine(stdout, 'Ring Cleaver');

  expect(runner).toBe(
    '  Ring Runner [arena-runner-1] (Fighter) - flees - hull 180/180 - shield 60/60 - battle btl-obj-escape - ready',
  );
  expect(fighter).toBe(
    '  Ring Cleaver [arena-cleaver-1] (Fighter) - hull 180/180 - shield 60/60 - battle btl-obj-escape - ready',
  );
  expect(fighter).not.toContain(' - flees');
});

test('get_nearby leaves the flees token uncolored after a colored arena NPC name', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    structuredClone(nearbyArenaFleesFixture),
    colorOptions,
    context,
  ).stdout.join('\n');
  const runner = nearbyPirateLine(stdout, 'Ring Runner');

  expect(runner).toBe(
    `  ${hexColor('Ring Runner', '#c45a2a', '#1a1a1a')} [arena-runner-1] (Fighter) - flees - hull 180/180 - shield 60/60 - battle btl-obj-escape - ready`,
  );
});

test('get_nearby falls back to arena_npcs length and prints every returned row', () => {
  const extra = Array.from({ length: 11 }, (_, index) => ({
    npc_id: `arena-extra-${index + 1}`,
    name: `Shard ${index + 1}`,
    primary_color: '#335577',
    secondary_color: '#88aacc',
    is_boss: false,
    flees: false,
    ship_class: 'fighter',
    ship_class_name: 'Fighter',
    hull: 10,
    max_hull: 10,
    shield: 0,
    max_shield: 0,
    battle_id: 'btl-swarm',
  }));
  const withoutCount = structuredClone(nearbyArenaFixture) as Record<string, unknown>;
  delete withoutCount.arena_npc_count;
  const stdout = renderStructuredResult(
    'get_nearby',
    { ...withoutCount, arena_npcs: extra },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Arena NPCs (11):');
  expect(stdout).toContain('  Shard 1 [arena-extra-1] (Fighter) - hull 10/10 - shield 0/0 - battle btl-swarm');
  expect(stdout).toContain('  Shard 10 [arena-extra-10] (Fighter) - hull 10/10 - shield 0/0 - battle btl-swarm');
  expect(stdout).toContain('Shard 11');
  expect(stdout).not.toContain('... and 1 more');
  expect(stdout).not.toContain('... and');
});

test('subscribe_observation prefixes Boss when a pirate is_boss is true', () => {
  const fixture = structuredClone(subscribeObservationFixture) as {
    pirates: Array<Record<string, unknown>>;
  };
  fixture.pirates[0] = { ...fixture.pirates[0], is_boss: true };
  const stdout = renderStructuredResult('subscribe_observation', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Boss Corsair (skiff) - Admiral Kael - hostile');
  expect(stdout).not.toContain('\n  Corsair (skiff)');
});

test('subscribe_observation prints prizes without prize_count', () => {
  const fixture = structuredClone(subscribeObservationFixture) as Record<string, unknown>;
  expect(fixture).not.toHaveProperty('prize_count');
  const stdout = renderStructuredResult('subscribe_observation', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Nearby ===');
  assertCopyablePrizeIds(stdout, 'Prizes');
  expect(stdout).not.toContain('prize_count');
});

test('get_location prints nearby prizes after players and before pirate rows', () => {
  const stdout = renderStructuredResult(
    'get_location',
    structuredClone(getLocationFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).not.toContain('=== Nearby ===');
  expect(stdout).not.toContain('Resources:');
  assertCopyablePrizeIds(stdout, 'Nearby Prizes');
  const playersIdx = stdout.indexOf('Nearby Players');
  const prizesIdx = stdout.indexOf('Nearby Prizes');
  const piratesIdx = stdout.indexOf('Nearby Pirates');
  expect(prizesIdx).toBeGreaterThan(playersIdx);
  expect(piratesIdx).toBeGreaterThan(prizesIdx);
});

test('get_location prints resources after ship combat effects and before nearby players', () => {
  const fixture = {
    ...structuredClone(getLocationResourcesFixture),
    ship: { burn_ticks_remaining: 3 },
  };
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Docked at: earth_station');
  expect(stdout).toContain('Effects:');
  expect(stdout).toContain('Burn: 3 ticks');
  expect(stdout).toContain('Resources:');
  expect(stdout).toContain('- Iron Ore: richness 3, 750, supports power 12');
  expect(stdout).toContain('- Gold Ore: richness 1, 74, supports power 3, lock min 200, too sparse');
  const dockedIdx = stdout.indexOf('Docked at:');
  const effectsIdx = stdout.indexOf('Effects:');
  const resourcesIdx = stdout.indexOf('Resources:');
  const playersIdx = stdout.indexOf('Nearby Players');
  expect(effectsIdx).toBeGreaterThan(dockedIdx);
  expect(resourcesIdx).toBeGreaterThan(effectsIdx);
  expect(playersIdx).toBeGreaterThan(resourcesIdx);
});

test('get_location remaining -1 prints unlimited', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        resources: [{ item_id: 'ore_iron', item_name: 'Iron Ore', richness: 3, remaining: -1 }],
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('- Iron Ore: richness 3, unlimited');
  expect(stdout).not.toContain('-1');
});

test('get_location remaining 0 prints depleted without strikethrough', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        resources: [{ item_id: 'ore_iron', item_name: 'Iron Ore', richness: 3, remaining: 0 }],
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('- Iron Ore: richness 3, depleted');
  expect(stdout).not.toContain('\x1b[9m');
});

test('get_location empty resources array prints no Resources heading', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        resources: [],
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).not.toContain('Resources:');
});

test('get_location formats a jump in transit when identity fields are empty strings', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      credits: 1781133,
      location: {
        connections: [],
        docked_at: null,
        empire: '',
        in_transit: true,
        poi_id: '',
        poi_name: '',
        poi_type: '',
        system_id: '',
        system_name: '',
        security_status: '',
        transit_arrival_tick: 1799077,
        transit_dest_system_id: 'antares',
        transit_dest_system_name: 'Antares',
        transit_type: 'jump',
      },
      message: 'Current location',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).toContain('Credits: 1,781,133');
  expect(stdout).toContain('Transit: jump → Antares (antares)');
  expect(stdout).toContain('Arrival tick: 1799077');
  expect(stdout).not.toContain('System:');
  expect(stdout).not.toContain('POI:');
});

test('get_location prints travel transit alongside the current system', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        empire: 'Terran',
        in_transit: true,
        poi_id: '',
        poi_name: '',
        poi_type: '',
        transit_arrival_tick: 42,
        transit_dest_poi_id: 'sol-station',
        transit_dest_poi_name: 'Sol Station',
        transit_type: 'travel',
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).toContain('System: Sol (sol)');
  expect(stdout).toContain('Transit: travel → Sol Station (sol-station)');
  expect(stdout).toContain('Arrival tick: 42');
});

test('get_location prints pathfinder drift details', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        system_id: '',
        system_name: '',
        poi_id: '',
        poi_name: '',
        in_transit: true,
        transit_type: 'pathfinder',
        transit_bearing: 270,
        transit_x: 12.5,
        transit_y: -3,
        transit_ticks_elapsed: 17,
        void_message: 'Stars thin out behind you.',
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).toContain('Transit: pathfinder');
  expect(stdout).toContain('Bearing: 270°');
  expect(stdout).toContain('Position: 12.5, -3');
  expect(stdout).toContain('Ticks elapsed: 17');
  expect(stdout).toContain('Stars thin out behind you.');
});

test('get_location prints a zero transit arrival tick', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        in_transit: true,
        transit_type: 'travel',
        transit_arrival_tick: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).toContain('Arrival tick: 0');
});

test('get_location travel transit prefers the POI dest when both dests are present', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        in_transit: true,
        transit_type: 'travel',
        transit_dest_poi_id: 'sol-station',
        transit_dest_poi_name: 'Sol Station',
        transit_dest_system_id: 'antares',
        transit_dest_system_name: 'Antares',
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Transit: travel → Sol Station (sol-station)');
  expect(stdout).not.toContain('Antares (antares)');
});

test('get_location jump transit prefers the system dest when both dests are present', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        in_transit: true,
        transit_type: 'jump',
        transit_dest_poi_id: 'sol-station',
        transit_dest_poi_name: 'Sol Station',
        transit_dest_system_id: 'antares',
        transit_dest_system_name: 'Antares',
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Transit: jump → Antares (antares)');
  expect(stdout).not.toContain('Sol Station (sol-station)');
});

test('get_location prints a zero transit bearing', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        in_transit: true,
        transit_type: 'pathfinder',
        transit_bearing: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).toContain('Bearing: 0°');
});

test('get_location omits Position when only transit_x is set', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        in_transit: true,
        transit_type: 'pathfinder',
        transit_x: 12.5,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).toContain('Transit: pathfinder');
  expect(stdout).not.toContain('Position:');
});

test('get_location prints bare in-transit location output', () => {
  const stdout = renderStructuredResult(
    'get_location',
    {
      location: {
        in_transit: true,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).toContain('Transit: in transit');
});

test('get_status and get_state print location.nearby_prizes', () => {
  const status = renderStructuredResult('get_status', structuredClone(getStatusFixture), options, context).stdout.join(
    '\n',
  );
  const state = renderStructuredResult('get_state', structuredClone(getStatusFixture), options, context).stdout.join(
    '\n',
  );
  for (const stdout of [status, state]) {
    expect(stdout).toContain('=== Player Status ===');
    assertCopyablePrizeIds(stdout, 'Nearby Prizes');
  }
  expect(status).toContain('Nearby Players:');
  expect(state).toContain('Nearby Players (1):');
  expect(state).not.toContain('Nearby Players:');
});

test('get_status falls back to top-level nearby_prizes when location omits them', () => {
  const fixture = structuredClone(getStatusFixture) as {
    location: Record<string, unknown>;
    nearby_prizes?: unknown;
    nearby_prize_count?: unknown;
  };
  delete fixture.location.nearby_prizes;
  delete fixture.location.nearby_prize_count;
  fixture.nearby_prizes = [
    {
      prize_id: 'prize-hoisted-1',
      actor_id: 'actor-hoisted-1',
      ship_class: 'hauler',
      status: 'available',
      hull: 12,
      max_hull: 20,
    },
  ];
  fixture.nearby_prize_count = 1;

  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Nearby Prizes (1):');
  expect(stdout).toContain('prize-hoisted-1');
  expect(stdout).toContain('actor-hoisted-1');
});

test('nearby prize sections are omitted when count is 0 and the array is empty', () => {
  const nearbyEmpty = renderStructuredResult(
    'get_nearby',
    { nearby: [], prizes: [], prize_count: 0 },
    options,
    context,
  ).stdout.join('\n');
  const observationEmpty = renderStructuredResult(
    'subscribe_observation',
    { nearby: [], prizes: [] },
    options,
    context,
  ).stdout.join('\n');
  const locationEmpty = renderStructuredResult(
    'get_location',
    {
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        nearby_prizes: [],
        nearby_prize_count: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');
  const statusEmpty = structuredClone(getStatusFixture) as { location: Record<string, unknown> };
  statusEmpty.location.nearby_prizes = [];
  statusEmpty.location.nearby_prize_count = 0;
  const statusOut = renderStructuredResult('get_status', statusEmpty, options, context).stdout.join('\n');

  for (const stdout of [nearbyEmpty, observationEmpty, locationEmpty, statusOut]) {
    expect(stdout).not.toContain('Prizes (0):');
    expect(stdout).not.toContain('Nearby Prizes (0):');
    expect(stdout).not.toContain('(none)');
    expect(stdout).not.toContain('(None)');
  }
});

test('nearby prizes omit gated columns and never print personnel even when present on PrizeInfo', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    {
      nearby: [],
      prizes: [
        {
          prize_id: 'prize-bare-1',
          actor_id: 'actor-bare-1',
          ship_class: 'scout',
          status: 'available',
          hull: 8,
          max_hull: 10,
          fit_crew: 4,
          fit_marines: 2,
          injured_crew: 1,
          prize_crew_fit: 3,
          crew_disposition: 'aboard',
        },
      ],
      prize_count: 1,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('prize-bare-1');
  expect(stdout).toContain('actor-bare-1');
  expect(stdout).toContain('Prize ID');
  expect(stdout).toContain('Actor');
  expect(stdout).not.toContain('Name');
  expect(stdout).not.toContain('Wait');
  expect(stdout).not.toContain('Shield');
  expect(stdout).not.toContain('Combat');
  for (const field of personnelLeak) {
    expect(stdout).not.toContain(field);
  }
});

test('nearby prizes print Wait when wait_reason is present', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    {
      nearby: [],
      prizes: [
        {
          prize_id: 'prize-stall-1',
          actor_id: 'actor-stall-1',
          ship_class: 'frigate',
          status: 'in_transit',
          wait_reason: 'no_fuel',
        },
      ],
      prize_count: 1,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Prizes (1):');
  expect(stdout).toContain('Wait');
  expect(stdout).toContain('no_fuel');
  expect(stdout).toContain('prize-stall-1');
  expect(stdout).toContain('in_transit');
  expect(stdout).not.toContain('Prize recoveries');
});

test('nearby prize Combat is yes when in_combat is true and blank when false', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    {
      nearby: [],
      prizes: [
        {
          prize_id: 'prize-fight-1',
          actor_id: 'actor-fight-1',
          ship_class: 'frigate',
          status: 'available',
          in_combat: true,
        },
        {
          prize_id: 'prize-idle-1',
          actor_id: 'actor-idle-1',
          ship_class: 'frigate',
          status: 'available',
          in_combat: false,
        },
      ],
      prize_count: 2,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Combat');
  expect(stdout).toContain('yes');
  expect(stdout).not.toContain('true');
  expect(stdout).not.toContain('false');
});

test('nearby prizes cap rows at 10 and print a remainder footer', () => {
  const prizes = Array.from({ length: 12 }, (_, index) => ({
    prize_id: `prize-${index + 1}`,
    actor_id: `actor-${index + 1}`,
    ship_class: 'frigate',
    status: 'available',
  }));
  const stdout = renderStructuredResult(
    'get_nearby',
    { nearby: [], prizes, prize_count: 12 },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Prizes (12):');
  expect(stdout).toContain('prize-10');
  expect(stdout).not.toContain('prize-11');
  expect(stdout).toContain('... and 2 more');
});

test('get_nearby still declines when location is an object so get_location keeps the location formatter', () => {
  const stdout = renderStructuredResult(
    'get_nearby',
    structuredClone(getLocationFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).not.toContain('=== Nearby ===');
  assertCopyablePrizeIds(stdout, 'Nearby Prizes');
});

test('get_status flags each over-capacity ratio independently', () => {
  const stdout = renderStructuredResult(
    'get_status',
    structuredClone(getStatusOverCapacityFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('  Cargo: 80/60 (over capacity)');
  expect(stdout).toContain('  CPU: 22/20 (over capacity)');
  expect(stdout).toContain('  Power: 30/25 (over capacity)');
});

test('get_status flags only the over-capacity CPU line', () => {
  const fixture = { ...getStatusFixture, ship: { ...getStatusFixture.ship, cpu_used: 22 } };
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('  CPU: 22/20 (over capacity)');
  expect(stdout).toContain('  Cargo: 12/60');
  expect(stdout).toContain('  Power: 10/25');
  expect(stdout).not.toContain('  Cargo: 12/60 (over capacity)');
  expect(stdout).not.toContain('  Power: 10/25 (over capacity)');
});

test('short get_status prints module CPU and power at the CPU indent, including 0', () => {
  const stdout = renderStructuredResult(
    'get_status',
    structuredClone(getStatusModuleDrawFixture),
    options,
    context,
  ).stdout.join('\n');
  const lines = stdout.split('\n');
  const cpu = lines.indexOf('  CPU: 8/20');
  const moduleCpu = lines.indexOf('  Module CPU: 9');
  const power = lines.indexOf('  Power: 10/25');
  const modulePower = lines.indexOf('  Module power: 0');
  expect(moduleCpu).toBe(cpu + 1);
  expect(power).toBe(moduleCpu + 1);
  expect(modulePower).toBe(power + 1);
  expect(lines[modulePower + 1]).toMatch(/^\s\sCrew:/);
  expect(lines).not.toContain('Module CPU: 9');
  expect(lines).not.toContain('Module power: 0');
  expect(stdout).not.toContain('9/20');
  expect(stdout).not.toContain('90%');
  expect(stdout).not.toContain('Engineering XP');
  expect(lines[moduleCpu]).not.toContain('%');
  expect(lines[modulePower]).not.toContain('%');
});

test('short get_status omits module CPU and power when both keys are absent', () => {
  const stdout = renderStructuredResult('get_status', structuredClone(getStatusFixture), options, context).stdout.join(
    '\n',
  );
  expect(stdout).toContain('  CPU: 8/20');
  expect(stdout).toContain('  Power: 10/25');
  expect(stdout).not.toContain('Module CPU');
  expect(stdout).not.toContain('Module power');
});

test('short get_status does not mark CPU or Power over capacity from the module draw', () => {
  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  fixture.ship.module_cpu = 40;
  fixture.ship.module_power = 0;
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
  const lines = stdout.split('\n');
  expect(lines).toContain('  CPU: 8/20');
  expect(lines).toContain('  Module CPU: 40');
  expect(lines).toContain('  Power: 10/25');
  expect(lines).toContain('  Module power: 0');
  expect(stdout).not.toContain('(over capacity)');
  expect(lines).not.toContain('  CPU: 40/20');
  expect(lines).not.toContain('  CPU: 40/20 (over capacity)');
  expect(lines).not.toContain('  Power: 0/25');
  expect(lines).not.toContain('  Module CPU: 40 (over capacity)');
  expect(lines).not.toContain('  Module power: 0 (over capacity)');
});

test('short get_status prints a bigint module draw as sent and skips a non-finite one', () => {
  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  fixture.ship.module_cpu = 9007199254740993n;
  fixture.ship.module_power = Number.NaN;
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
  expect(stdout.split('\n')).toContain('  Module CPU: 9007199254740993');
  expect(stdout).not.toContain('Module power');
  expect(stdout).not.toContain('NaN');
  expect(stdout).not.toContain('Module CPU: ?');
  expect(stdout).not.toContain('9007199254740992');
});

test('get_state prints module CPU and power at the CPU indent, including 0', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateModuleDrawFixture),
    options,
    context,
  ).stdout.join('\n');
  const lines = stdout.split('\n');
  const cpu = lines.indexOf('CPU: 8/20');
  const moduleCpu = lines.indexOf('Module CPU: 0');
  const power = lines.indexOf('Power: 10/25');
  const modulePower = lines.indexOf('Module power: 12');
  expect(moduleCpu).toBe(cpu + 1);
  expect(power).toBe(moduleCpu + 1);
  expect(modulePower).toBe(power + 1);
  expect(lines[modulePower + 1]).toMatch(/^Crew:/);
  expect(lines).not.toContain('  Module CPU: 0');
  expect(lines).not.toContain('  Module power: 12');
  expect(lines).not.toContain('CPU: 0/20');
  expect(lines).not.toContain('Power: 12/25');
  expect(stdout).not.toContain('90%');
  expect(stdout).not.toContain('Engineering XP');
});

test('get_state omits module CPU and power when both keys are absent', () => {
  const stdout = renderStructuredResult('get_state', structuredClone(getStatusFixture), options, context).stdout.join(
    '\n',
  );
  expect(stdout).toContain('CPU: 8/20');
  expect(stdout).toContain('Power: 10/25');
  expect(stdout).not.toContain('Module CPU');
  expect(stdout).not.toContain('Module power');
});

test('get_status_summary does not print CPU, Power, or module draw', () => {
  const stdout = renderStructuredResult(
    'get_status_summary',
    structuredClone(getStatusModuleDrawFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Player:');
  expect(stdout).not.toContain('CPU:');
  expect(stdout).not.toContain('Power:');
  expect(stdout).not.toContain('Module');
  expect(stdout).not.toContain('90%');
});

test('get_status_summary stays compact without over-capacity ratio lines', () => {
  const stdout = renderStructuredResult(
    'get_status_summary',
    structuredClone(getStatusOverCapacityFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).not.toContain('CPU:');
  expect(stdout).not.toContain('Power:');
  expect(stdout).not.toContain('Cargo:');
  expect(stdout).not.toContain('(over capacity)');
});

test('get_status prints personnel after Power and prize recoveries after nearby prizes', () => {
  const stdout = renderStructuredResult('get_status', structuredClone(getStatusFixture), options, context).stdout.join(
    '\n',
  );

  expect(stdout).not.toContain('Resources:');
  expect(stdout).toContain('  Crew: 4/6 fit (min 3)');
  expect(stdout).toContain('  Marines: 2/4 fit');
  expect(stdout).toContain('  Efficiency: 67%');
  expect(stdout).toContain('  Operational speed: 8');
  expect(stdout).not.toContain('injured');
  expect(stdout).not.toContain('INCAPACITATED');
  expect(stdout).toContain('Prize recoveries');
  expect(stdout).toContain('prize-recover-1');
  expect(stdout).toContain('earth_station');
  expect(stdout).toContain('Captured Lark (frigate)');
  expect(stdout).toContain('3 aboard');
  expect(stdout).toContain('jump sol → alpha_centauri');
  expect(stdout).not.toContain('return_crew_faction_id');
  expect(stdout).not.toContain('other_faction');
  expect(stdout).not.toContain('undefined');
  const powerIdx = stdout.indexOf('Power:');
  const crewIdx = stdout.indexOf('Crew:');
  const nearbyIdx = stdout.indexOf('Nearby Prizes');
  const recoveriesIdx = stdout.indexOf('Prize recoveries');
  expect(crewIdx).toBeGreaterThan(powerIdx);
  expect(recoveriesIdx).toBeGreaterThan(nearbyIdx);
});

test('get_status prints location.resources as indented bullets under Location', () => {
  const stdout = renderStructuredResult(
    'get_status',
    structuredClone(getStatusResourcesFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Location:');
  expect(stdout).toContain('  Resources:');
  expect(stdout).toContain('    - Iron Ore: richness 3, 750, supports power 12');
  expect(stdout).toContain('    - Gold Ore: richness 1, 74, supports power 3, lock min 200, too sparse');
});

test('get_status inserts resources after cloak and before unknown-signature and towing', () => {
  const fixture = structuredClone(getStatusResourcesFixture) as {
    player: Record<string, unknown>;
    location: Record<string, unknown>;
  };
  fixture.player.is_cloaked = true;
  fixture.player.towing_wreck_id = 'wreck-1';
  fixture.location.unknown_signature = true;
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');

  const dockedIdx = stdout.indexOf('Docked:');
  const cloakedIdx = stdout.indexOf('[CLOAKED]');
  const resourcesIdx = stdout.indexOf('Resources:');
  const unknownIdx = stdout.indexOf('Unknown cloaked signature');
  const towingIdx = stdout.indexOf('Towing wreck');
  const shipIdx = stdout.indexOf('Ship:');
  const nearbyIdx = stdout.indexOf('Nearby Players');
  const prizesIdx = stdout.indexOf('Nearby Prizes');
  expect(cloakedIdx).toBeGreaterThan(dockedIdx);
  expect(resourcesIdx).toBeGreaterThan(cloakedIdx);
  expect(unknownIdx).toBeGreaterThan(resourcesIdx);
  expect(towingIdx).toBeGreaterThan(unknownIdx);
  expect(shipIdx).toBeGreaterThan(towingIdx);
  expect(nearbyIdx).toBeGreaterThan(shipIdx);
  expect(prizesIdx).toBeGreaterThan(nearbyIdx);
});

test('get_state prints location.resources under the location heading', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStatusResourcesFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Location ===');
  expect(stdout).toContain('Resources:');
  expect(stdout.split('\n')).toContain('  - Iron Ore: richness 3, 750, supports power 12');
  expect(stdout.split('\n')).toContain('  - Gold Ore: richness 1, 74, supports power 3, lock min 200, too sparse');
  expect(stdout).not.toContain('    - Iron Ore');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_status empty resources array prints no Resources heading', () => {
  const fixture = structuredClone(getStatusResourcesFixture) as {
    location: { resources: unknown[] };
  };
  fixture.location.resources = [];
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Location:');
  expect(stdout).not.toContain('Resources:');
});

test('get_status remaining -1 prints unlimited', () => {
  const stdout = renderStructuredResult(
    'get_status',
    {
      player: { username: 'Marlowe', empire: 'Terran', credits: 100 },
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        resources: [{ item_id: 'ore_iron', item_name: 'Iron Ore', richness: 3, remaining: -1 }],
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('- Iron Ore: richness 3, unlimited');
  expect(stdout).not.toContain('-1');
});

test('get_status remaining 0 prints depleted without strikethrough', () => {
  const stdout = renderStructuredResult(
    'get_status',
    {
      player: { username: 'Marlowe', empire: 'Terran', credits: 100 },
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        resources: [{ item_id: 'ore_iron', item_name: 'Iron Ore', richness: 3, remaining: 0 }],
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('- Iron Ore: richness 3, depleted');
  expect(stdout).not.toContain('\x1b[9m');
});

test('get_status too_sparse false does not print too sparse', () => {
  const fixture = structuredClone(getStatusResourcesFixture) as {
    location: { resources: Array<Record<string, unknown>> };
  };
  fixture.location.resources = [
    {
      item_id: 'ore_iron',
      item_name: 'Iron Ore',
      richness: 3,
      remaining: 750,
      supported_power: 12,
      too_sparse: false,
    },
  ];
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('supports power 12');
  expect(stdout).not.toContain('too sparse');
});

test('get_status_summary with location.resources stays compact without resource lines', () => {
  const stdout = renderStructuredResult(
    'get_status_summary',
    structuredClone(getStatusResourcesFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Player:');
  expect(stdout).toContain('Credits:');
  expect(stdout).toContain('System:');
  expect(stdout).not.toContain('Resources:');
  expect(stdout).not.toContain('too sparse');
  expect(stdout).not.toContain('lock min');
});

test('get_status indents INCAPACITATED in the personnel block before combat effects', () => {
  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  fixture.ship.incapacitated = true;
  fixture.ship.personnel = {
    ...(fixture.ship.personnel as Record<string, unknown>),
    fit_crew: 0,
  };
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('  INCAPACITATED: no fit crew — ship operations unavailable');
  expect(stdout).not.toMatch(/^INCAPACITATED:/m);
  const powerIdx = stdout.indexOf('  Power:');
  const warningIdx = stdout.indexOf('  INCAPACITATED:');
  const nearbyIdx = stdout.indexOf('Nearby Players:');
  const podIdx = stdout.indexOf('WARNING: You are in an Escape Pod!');
  expect(warningIdx).toBeGreaterThan(powerIdx);
  expect(nearbyIdx).toBeGreaterThan(warningIdx);
  expect(podIdx).toBe(-1);
});

test('get_status prints the escape pod warning', () => {
  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  fixture.ship.class_id = 'escape_pod';
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('WARNING: You are in an Escape Pod!');
});

test('get_status omits personnel when the ship has no personnel object or scalars', () => {
  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  delete fixture.ship.personnel;
  delete fixture.ship.effective_crew_capacity;
  delete fixture.ship.effective_marine_capacity;
  delete fixture.ship.minimum_crew;
  delete fixture.ship.crew_efficiency;
  delete fixture.ship.operational_speed;
  delete fixture.ship.incapacitated;
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
  expect(stdout).not.toContain('Crew:');
  expect(stdout).not.toContain('Marines:');
  expect(stdout).not.toContain('Efficiency:');
  expect(stdout).not.toContain('Operational speed:');
});

test('get_status omits prize recoveries when the array is absent or empty', () => {
  const absent = structuredClone(getStatusFixture) as { prize_recoveries?: unknown };
  delete absent.prize_recoveries;
  const empty = structuredClone(getStatusFixture) as { prize_recoveries?: unknown };
  empty.prize_recoveries = [];
  for (const fixture of [absent, empty]) {
    const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
    expect(stdout).not.toContain('Prize recoveries');
    expect(stdout).not.toContain('prize-recover-1');
  }
});

test('prize recovery transit prefers POI ids for travel and systems when kind is omitted', () => {
  const travel = structuredClone(getStatusFixture) as { prize_recoveries: Array<Record<string, unknown>> };
  travel.prize_recoveries = [
    {
      prize_id: 'prize-travel-1',
      ship_class: 'hauler',
      status: 'in_transit',
      destination_base_id: 'earth_station',
      prize_crew_fit: 0,
      crew_disposition: 'faction_reserve',
      transit_kind: 'travel',
      transit_from_system_id: 'sol',
      transit_to_system_id: 'alpha_centauri',
      transit_from_poi_id: 'sol_earth',
      transit_to_poi_id: 'ac_station',
    },
  ];
  const omittedKind = structuredClone(getStatusFixture) as { prize_recoveries: Array<Record<string, unknown>> };
  omittedKind.prize_recoveries = [
    {
      prize_id: 'prize-kindless-1',
      ship_class: 'scout',
      status: 'in_transit',
      destination_base_id: 'earth_station',
      crew_disposition: 'aboard',
      transit_from_system_id: 'sol',
      transit_to_system_id: 'alpha_centauri',
      transit_from_poi_id: 'sol_earth',
      transit_to_poi_id: 'ac_station',
    },
  ];
  const parked = structuredClone(getStatusFixture) as { prize_recoveries: Array<Record<string, unknown>> };
  parked.prize_recoveries = [
    {
      prize_id: 'prize-parked-1',
      ship_class: 'frigate',
      status: 'claimed',
      destination_base_id: 'earth_station',
      prize_crew_fit: 3,
      system_id: 'sol',
      poi_id: 'earth_station',
    },
  ];
  // pathfinder is not in the OpenAPI transit_kind enum; keep as unknown-kind fail-open.
  const pathfinder = structuredClone(getStatusFixture) as { prize_recoveries: Array<Record<string, unknown>> };
  pathfinder.prize_recoveries = [
    {
      prize_id: 'prize-path-1',
      ship_class: 'scout',
      status: 'in_transit',
      destination_base_id: 'earth_station',
      transit_kind: 'pathfinder',
      transit_from_system_id: 'sol',
      transit_to_system_id: 'alpha_centauri',
      transit_from_poi_id: 'sol_earth',
      transit_to_poi_id: 'ac_station',
    },
  ];
  const kindTo = structuredClone(getStatusFixture) as { prize_recoveries: Array<Record<string, unknown>> };
  kindTo.prize_recoveries = [
    {
      prize_id: 'prize-kind-to-1',
      ship_class: 'scout',
      status: 'in_transit',
      destination_base_id: 'earth_station',
      transit_kind: 'jump',
      transit_to_system_id: 'alpha_centauri',
    },
  ];

  const travelOut = renderStructuredResult('get_status', travel, options, context).stdout.join('\n');
  expect(travelOut).toContain('travel sol_earth → ac_station');
  expect(travelOut).toContain('0 faction_reserve');
  expect(travelOut).toContain('prize-travel-1');
  expect(travelOut).toContain('earth_station');

  const omittedOut = renderStructuredResult('get_status', omittedKind, options, context).stdout.join('\n');
  expect(omittedOut).toContain('sol → alpha_centauri');
  expect(omittedOut).toContain('aboard');
  expect(omittedOut).toContain('in_transit');
  expect(omittedOut).not.toContain('undefined');

  const parkedOut = renderStructuredResult('get_status', parked, options, context).stdout.join('\n');
  expect(parkedOut).toContain('sol / earth_station');
  expect(parkedOut).toContain('claimed');
  expect(parkedOut).toContain('3');

  const pathfinderOut = renderStructuredResult('get_status', pathfinder, options, context).stdout.join('\n');
  expect(pathfinderOut).toContain('pathfinder sol → alpha_centauri');

  const kindToOut = renderStructuredResult('get_status', kindTo, options, context).stdout.join('\n');
  expect(kindToOut).toContain('jump → alpha_centauri');
});

test('get_status_summary prints Crew occupancy and omits it without personnel or when riding', () => {
  const withCrew = renderStructuredResult(
    'get_status_summary',
    structuredClone(getStatusFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(withCrew).toContain('Crew:');
  expect(withCrew).toContain('4/6');
  expect(withCrew).not.toContain('Marines:');
  expect(withCrew).not.toContain('INCAPACITATED');
  expect(withCrew).not.toContain('injured');

  const withoutPersonnel = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  delete withoutPersonnel.ship.personnel;
  const omitted = renderStructuredResult('get_status_summary', withoutPersonnel, options, context).stdout.join('\n');
  expect(omitted).not.toContain('Crew:');

  const riding = structuredClone(getStatusFixture) as { riding?: Record<string, unknown> };
  riding.riding = { carrier: 'Ibis', ship_id: 'ship-ibis-1' };
  const ridingOut = renderStructuredResult('get_status_summary', riding, options, context).stdout.join('\n');
  expect(ridingOut).not.toContain('Crew:');
  expect(ridingOut).toContain('passenger on Ibis');
});

test('get_status_summary prints passenger on carrier when the riding carrier name is omitted', () => {
  const riding = structuredClone(getStatusFixture) as { riding?: Record<string, unknown> };
  riding.riding = { ship_id: 'ship-ibis-1' };
  const ridingOut = renderStructuredResult('get_status_summary', riding, options, context).stdout.join('\n');
  expect(ridingOut).toContain('passenger on carrier');
});

test('get_status_summary prints Skills None when no skill entries', () => {
  const fixture = structuredClone(getStatusFixture) as {
    skills?: unknown;
    player: Record<string, unknown>;
  };
  delete fixture.skills;
  delete fixture.player.skills;
  delete fixture.player.stats;
  const stdout = renderStructuredResult('get_status_summary', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Skills:    None');
});

test('get_status_summary prints Docked in space when no dock fields', () => {
  const fixture = structuredClone(getStatusFixture) as { location: Record<string, unknown> };
  delete fixture.location.docked_at;
  const stdout = renderStructuredResult('get_status_summary', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Docked:    in space');
});

test('get_status prints the riding ship id', () => {
  const riding = structuredClone(getStatusFixture) as { riding?: Record<string, unknown> };
  riding.riding = { carrier: 'Ibis', ship_id: 'ship-ibis-1' };
  const stdout = renderStructuredResult('get_status', riding, options, context).stdout.join('\n');
  expect(stdout).toContain("Riding aboard: Ibis's ship (ship-ibis-1)");
});

test('get_status omits the riding ship id when ship_id is absent', () => {
  const riding = structuredClone(getStatusFixture) as { riding?: Record<string, unknown> };
  riding.riding = { carrier: 'Ibis' };
  const stdout = renderStructuredResult('get_status', riding, options, context).stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.includes('Riding aboard:'));
  expect(line?.trim()).toBe("Riding aboard: Ibis's ship");
});

test('get_status prints a question mark when the riding carrier name is omitted', () => {
  const riding = structuredClone(getStatusFixture) as { riding?: Record<string, unknown> };
  riding.riding = { ship_id: 'ship-ibis-1' };
  const stdout = renderStructuredResult('get_status', riding, options, context).stdout.join('\n');
  expect(stdout).toContain("Riding aboard: ?'s ship");
});

test('get_status_summary still prints Crew 0/6 when incapacitated', () => {
  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  fixture.ship.personnel = {
    ...(fixture.ship.personnel as Record<string, unknown>),
    fit_crew: 0,
  };
  fixture.ship.incapacitated = true;
  const stdout = renderStructuredResult('get_status_summary', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Crew:');
  expect(stdout).toContain('0/6');
  expect(stdout).not.toContain('INCAPACITATED');
});

test('get_map system detail prints labeled chart fields including Description', () => {
  const rendered = renderStructuredResult('get_map', structuredClone(getMapSystemFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(rendered.stderr).toEqual([]);
  expect(stdout).toContain('=== System: Veiled Reach ===');
  expect(stdout).toContain('ID: veiled_reach');
  expect(stdout).toContain('Empire: None');
  expect(stdout).not.toContain('Online:');
  expect(stdout).toContain('POIs: 1');
  expect(stdout).toContain('Position: (120.5, -44)');
  expect(stdout).toContain('Visited: false');
  expect(stdout).toContain('Visited at: 2026-01-01T00:00:00Z');
  expect(stdout).toContain(
    'Description: No star lights this waypoint, but the dust lane still feeds three jump beacons, so navigators keep it on the chart.',
  );
  expect(stdout).toContain('Connections:');
  expect(stdout).toContain('  - sol');
  expect(stdout).toContain('  - barnards_star');
  expect(stdout).not.toContain('Stronghold');
  expect(stdout).not.toContain('Gate connections');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('NaN');
  expect(stdout).not.toContain('undefined');
  expect(stdout).not.toContain('[object Object]');
});

test('get_map system detail prints a zero galactic x', () => {
  const stdout = renderStructuredResult(
    'get_map',
    { ...getMapSystemFixture, position: { x: 0, y: 4 } },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Position: (0, 4)');
});

test('get_map system detail omits Position when galactic y is missing', () => {
  const stdout = renderStructuredResult(
    'get_map',
    { ...getMapSystemFixture, position: { x: 0 } },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== System: Veiled Reach ===');
  expect(stdout).not.toContain('Position:');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_map system detail omits Description when missing or whitespace-only', () => {
  const withoutDescription = structuredClone(getMapSystemFixture) as { description?: string };
  delete withoutDescription.description;
  const whitespaceOnly = { ...getMapSystemFixture, description: '   \n\t  ' };

  for (const fixture of [withoutDescription, whitespaceOnly]) {
    const stdout = renderStructuredResult('get_map', fixture, options, context).stdout.join('\n');
    expect(stdout).toContain('=== System: Veiled Reach ===');
    expect(stdout).not.toContain('Description:');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('get_map system detail prints Stronghold only when is_stronghold is true', () => {
  const stronghold = renderStructuredResult(
    'get_map',
    { ...getMapSystemFixture, is_stronghold: true },
    options,
    context,
  ).stdout.join('\n');
  const notStronghold = renderStructuredResult(
    'get_map',
    { ...getMapSystemFixture, is_stronghold: false },
    options,
    context,
  ).stdout.join('\n');

  expect(stronghold).toContain('Stronghold: yes');
  expect(notStronghold).not.toContain('Stronghold');
});

test('get_map system header prints a finite frontier_tier as sent, including 0', () => {
  const deep = renderStructuredResult(
    'get_map',
    { ...getMapSystemFixture, frontier_tier: 2 },
    options,
    context,
  ).stdout.join('\n');
  expect(deep).toContain('=== System: Veiled Reach ===');
  expect(deep).toContain('Frontier tier: 2');
  expect(deep.indexOf('Empire: None')).toBeLessThan(deep.indexOf('Frontier tier: 2'));
  expect(deep.indexOf('Frontier tier: 2')).toBeLessThan(deep.indexOf('POIs: 1'));
  expect(deep).not.toContain('near');
  expect(deep).not.toContain('deep');
  expect(deep).not.toContain('=== Response ===');

  const zero = renderStructuredResult(
    'get_map',
    { ...getMapSystemFixture, frontier_tier: 0 },
    options,
    context,
  ).stdout.join('\n');
  expect(zero).toContain('Frontier tier: 0');

  for (const frontier_tier of [undefined, null, '2', Number.NaN, Number.POSITIVE_INFINITY, true]) {
    const fixture = { ...getMapSystemFixture } as { frontier_tier?: unknown };
    if (frontier_tier === undefined) delete fixture.frontier_tier;
    else fixture.frontier_tier = frontier_tier;
    const stdout = renderStructuredResult('get_map', fixture, options, context).stdout.join('\n');
    expect(stdout).toContain('=== System: Veiled Reach ===');
    expect(stdout).not.toContain('Frontier tier:');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('get_map list keeps a system the server returned when frontier_tier is set', () => {
  const stdout = renderStructuredResult(
    'get_map',
    {
      systems: [
        { system_id: 'sol', name: 'Sol' },
        { system_id: 'veil_2', name: 'Veil Two', frontier_tier: 2 },
      ],
      total_count: 2,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Systems ===');
  expect(stdout).toContain('Sol');
  expect(stdout).toContain('Veil Two');
  expect(stdout).toContain('veil_2');
  expect(stdout).not.toContain('Frontier tier:');
  expect(stdout).not.toContain('near');
  expect(stdout).not.toContain('deep');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_map system detail omits Connections when the array is empty', () => {
  const stdout = renderStructuredResult(
    'get_map',
    { ...getMapSystemFixture, connections: [] },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== System: Veiled Reach ===');
  expect(stdout).not.toContain('Connections:');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_map unknown shape falls back to raw response', () => {
  const stdout = renderStructuredResult('get_map', { name: 'Sol' }, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== System:');
});

test('get_map list without descriptions stays a Name/System ID table', () => {
  const stdout = renderStructuredResult('get_map', structuredClone(getMapFixture), options, context).stdout.join('\n');

  expect(stdout).toContain('=== Systems ===');
  expect(stdout).toContain('Sol');
  expect(stdout).toContain('alpha_centauri');
  expect(stdout).toContain('total 2');
  expect(stdout).not.toContain('Chart descriptions');
  expect(stdout).not.toContain('Gate connections');
  expect(stdout).not.toContain('Description:');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Battles');
});

test('get_map systems table ignores battle_id, has_battle, and poi_name', () => {
  const fixture = structuredClone(getMapFixture) as { systems: Array<Record<string, unknown>> };
  const first = fixture.systems[0];
  const second = fixture.systems[1];
  if (!first || !second) throw new Error('expected map systems');
  first.battle_id = ['battle-2', ' ', 'battle-1'];
  first.has_battle = true;
  first.poi_name = 'Veiled Reach Belt';
  second.battle_id = [];
  const stdout = renderStructuredResult('get_map', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('=== Systems ===');
  expect(stdout).toContain('Sol');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Battles');
  expect(stdout).not.toContain('battle-2');
  expect(stdout).not.toContain('battle-1');
  expect(stdout).not.toContain('has_battle');
  expect(stdout).not.toContain('Veiled Reach Belt');
  const header = stdout.split('\n').find((line) => line.includes('System ID'));
  expect(header).toBeDefined();
  expect(header?.includes('Battles')).toBe(false);

  const json = renderStructuredResult('get_map', fixture, { ...options, format: 'json' }, context);
  expect(json.success).toBe(true);
  const jsonStdout = json.stdout.join('\n');
  expect(jsonStdout).toContain('"battle_id"');
  expect(jsonStdout).toContain('battle-2');
  expect(jsonStdout).toContain('battle-1');
});

test('get_map omits the Battles column when every battle_id is absent or empty', () => {
  const empty = structuredClone(getMapFixture) as { systems: Array<Record<string, unknown>> };
  const first = empty.systems[0];
  const second = empty.systems[1];
  if (!first || !second) throw new Error('expected map systems');
  first.battle_id = [];
  first.has_battle = true;
  second.battle_id = [' ', 3];
  const stdout = renderStructuredResult('get_map', empty, options, context).stdout.join('\n');
  expect(stdout).not.toContain('Battles');
  expect(stdout).not.toContain('has_battle');

  const missing = renderStructuredResult('get_map', structuredClone(getMapFixture), options, context).stdout.join('\n');
  expect(missing).not.toContain('Battles');
});

test('get_map system detail ignores battle_id, has_battle, and poi_name', () => {
  const fixture = structuredClone(getMapSystemFixture) as Record<string, unknown>;
  fixture.battle_id = ['battle-9', 'battle-3'];
  fixture.has_battle = true;
  fixture.poi_name = 'Dust Lane';
  const stdout = renderStructuredResult('get_map', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('=== System: Veiled Reach ===');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Battles');
  expect(stdout).not.toContain('battle-9');
  expect(stdout).not.toContain('battle-3');
  expect(stdout).not.toContain('has_battle');
  expect(stdout).not.toContain('Dust Lane');
});

test('get_map human output ignores an injected system online and json echoes it', () => {
  for (const online of [7, true, false] as const) {
    const fixture = structuredClone(getMapSystemFixture) as Record<string, unknown>;
    fixture.online = online;
    const rendered = renderStructuredResult('get_map', fixture, options, context);
    const stdout = rendered.stdout.join('\n');
    expect(rendered.success).toBe(true);
    expect(stdout).toContain('=== System: Veiled Reach ===');
    expect(stdout).toContain('POIs: 1');
    expect(stdout).not.toContain('Online:');
    expect(stdout).not.toContain('=== Response ===');
    if (typeof online === 'boolean') {
      expect(stdout).not.toContain('yes');
      expect(stdout).not.toContain('no');
    }

    const json = renderStructuredResult('get_map', fixture, { ...options, format: 'json' }, context);
    expect(json.success).toBe(true);
    expect(json.stdout.join('\n')).toContain(`"online": ${online}`);
  }

  const list = structuredClone(getMapFixture) as { systems: Array<Record<string, unknown>> };
  const first = list.systems[0];
  if (!first) throw new Error('expected map systems');
  first.online = 4;
  const listStdout = renderStructuredResult('get_map', list, options, context).stdout.join('\n');
  expect(listStdout).toContain('=== Systems ===');
  const header = listStdout.split('\n').find((line) => line.includes('System ID'));
  expect(header).toBeDefined();
  expect(header?.includes('Online')).toBe(false);
  expect(listStdout).not.toContain('Online:');

  const listJson = renderStructuredResult('get_map', list, { ...options, format: 'json' }, context);
  expect(listJson.success).toBe(true);
  const listJsonStdout = listJson.stdout.join('\n');
  expect(listJsonStdout).toContain('"online"');
  expect(listJsonStdout).toContain('4');
});

test('get_map system detail omits Battles when battle_id is absent or empty', () => {
  const omitted = renderStructuredResult('get_map', structuredClone(getMapSystemFixture), options, context).stdout.join(
    '\n',
  );
  expect(omitted).not.toContain('Battles');

  const empty = structuredClone(getMapSystemFixture) as Record<string, unknown>;
  empty.battle_id = [];
  empty.has_battle = true;
  const stdout = renderStructuredResult('get_map', empty, options, context).stdout.join('\n');
  expect(stdout).not.toContain('Battles');
  expect(stdout).not.toContain('has_battle');
});

test('get_map systems list prints total_count 0', () => {
  const stdout = renderStructuredResult(
    'get_map',
    {
      systems: [{ system_id: 'sol', name: 'Sol' }],
      total_count: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Systems ===');
  expect(stdout).toContain('total 0');
});

test('completed_missions prints total 0', () => {
  const stdout = renderStructuredResult(
    'mission_completed',
    {
      missions: [],
      total_count: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('total 0');
});

test('get_map list with mixed descriptions prints a Chart descriptions table', () => {
  const stdout = renderStructuredResult(
    'get_map',
    structuredClone(getMapStarlessFixture),
    options,
    context,
  ).stdout.join('\n');
  const systemsSection = stdout.slice(0, stdout.indexOf('=== Chart descriptions ==='));
  const chartSection = stdout.slice(stdout.indexOf('=== Chart descriptions ==='));

  expect(stdout).toContain('=== Systems ===');
  expect(systemsSection).toContain('Sol');
  expect(systemsSection).toContain('Veiled Reach');
  expect(systemsSection).toContain('veiled_reach');
  expect(systemsSection).toContain('total 2');
  expect(systemsSection).not.toContain('Description');
  expect(stdout).toContain('=== Chart descriptions ===');
  expect(chartSection).toContain('Veiled Reach');
  expect(chartSection).toContain('veiled_reach');
  expect(chartSection).toContain('Description');
  expect(chartSection).toContain('No star lights this waypoint');
  expect(chartSection).not.toContain('sol');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_map list with all-blank descriptions omits the Chart descriptions table', () => {
  const stdout = renderStructuredResult(
    'get_map',
    {
      systems: [
        { system_id: 'sol', name: 'Sol', description: '' },
        { system_id: 'alpha_centauri', name: 'Alpha Centauri', description: '   \n\t  ' },
      ],
      total_count: 2,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Systems ===');
  expect(stdout).toContain('total 2');
  expect(stdout).not.toContain('Chart descriptions');
  expect(stdout).not.toContain('Description');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_map list ignores empty-string and whitespace descriptions when filtering chart rows', () => {
  const stdout = renderStructuredResult(
    'get_map',
    {
      systems: [
        { system_id: 'sol', name: 'Sol', description: '' },
        { system_id: 'blank_lane', name: 'Blank Lane', description: '   ' },
        {
          system_id: 'veiled_reach',
          name: 'Veiled Reach',
          description:
            'No star lights this waypoint, but the dust lane still feeds three jump beacons, so navigators keep it on the chart.',
        },
      ],
      total_count: 3,
    },
    options,
    context,
  ).stdout.join('\n');
  const chartSection = stdout.slice(stdout.indexOf('=== Chart descriptions ==='));

  expect(stdout).toContain('=== Systems ===');
  expect(stdout).toContain('Blank Lane');
  expect(stdout).toContain('total 3');
  expect(stdout).toContain('=== Chart descriptions ===');
  expect(chartSection).toContain('Veiled Reach');
  expect(chartSection).not.toContain('sol');
  expect(chartSection).not.toContain('Blank Lane');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_map system detail prints kept gate connections after Connections', () => {
  const stdout = renderStructuredResult(
    'get_map',
    {
      ...getMapSystemFixture,
      frontier_tier: 2,
      connections: ['sol', 'barnards_star'],
      gate_connections: [
        'nope',
        null,
        ['sol'],
        { system_id: '   ' },
        { system_id: 12, online: false },
        { online: true },
        { system_id: 'deep_1', online: false },
        { system_id: 'sol', online: true },
        { system_id: '  veil  ' },
        { system_id: 'barnards_star', online: 'no' },
        { system_id: 'alpha', online: 0 },
        { system_id: 'beta', online: null },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  const gatesAt = stdout.indexOf('Gate connections:');
  const connectionsBlock = stdout.slice(stdout.indexOf('Connections:'), gatesAt);
  expect(connectionsBlock).toBe('Connections:\n  - sol\n  - barnards_star\n\n');
  expect(stdout).toContain('Frontier tier: 2');
  expect(stdout).not.toContain('Online:');
  expect(stdout.indexOf('Frontier tier: 2')).toBeLessThan(gatesAt);
  const gatePart = stdout.slice(gatesAt);
  expect(gatePart).toContain('  - deep_1 no\n  - sol yes\n  -   veil  \n  - barnards_star\n  - alpha\n  - beta');
  expect(gatePart).not.toMatch(/barnards_star (yes|no)/);
  expect(gatePart).not.toMatch(/alpha (yes|no)/);
  expect(gatePart).not.toMatch(/beta (yes|no)/);
  expect(stdout).not.toContain('  - nope');
  expect(stdout).not.toContain('toll');
  expect(stdout).not.toContain('Toll');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_map system detail omits Gate connections when none are kept', () => {
  const cases: Array<Record<string, unknown>> = [
    { ...getMapSystemFixture, connections: ['sol'], gate_connections: [] },
    { ...getMapSystemFixture, connections: ['sol'], gate_connections: { system_id: 'deep_1', online: false } },
    {
      ...getMapSystemFixture,
      connections: ['sol'],
      gate_connections: [null, 1, 'deep_1', { system_id: '  \n' }, { system_id: '' }, { online: false }],
    },
  ];
  const omitted: Record<string, unknown> = { ...getMapSystemFixture, connections: ['sol'] };
  delete omitted.gate_connections;
  cases.push(omitted);

  for (const fixture of cases) {
    const stdout = renderStructuredResult('get_map', fixture, options, context).stdout.join('\n');
    expect(stdout).toContain('Connections:');
    expect(stdout).toContain('  - sol');
    expect(stdout).not.toContain('Gate connections');
    expect(stdout).not.toContain('deep_1');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('get_map system detail prints an offline gate when Connections is empty', () => {
  const stdout = renderStructuredResult(
    'get_map',
    { ...getMapSystemFixture, connections: [], gate_connections: [{ system_id: 'deep_1', online: false }] },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== System: Veiled Reach ===');
  expect(stdout).not.toContain('Connections:');
  expect(stdout).toContain('Gate connections:');
  expect(stdout).toContain('  - deep_1 no');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_map list prints a Gate connections table for kept links only', () => {
  const stdout = renderStructuredResult(
    'get_map',
    {
      systems: [
        { system_id: 'sol', name: 'Sol', connections: ['alpha'], frontier_tier: 1 },
        {
          system_id: 'veil_2',
          name: 'Veil Two',
          frontier_tier: 2,
          connections: ['sol'],
          gate_connections: [{ system_id: 'deep_1', online: false }],
        },
        { system_id: 'bad', name: 'Bad Links', gate_connections: [null, { system_id: '' }, { online: true }] },
        {
          system_id: 'alpha',
          name: 'Alpha',
          gate_connections: [
            { system_id: 'sol', online: true },
            { system_id: 'barnards_star' },
            { system_id: 'nope', online: 'yes' },
            'lane',
          ],
        },
      ],
      total_count: 4,
    },
    options,
    context,
  ).stdout.join('\n');

  const gatesAt = stdout.indexOf('=== Gate connections ===');
  expect(gatesAt).toBeGreaterThan(-1);
  const systemsPart = stdout.slice(0, gatesAt);
  expect(systemsPart).toContain('=== Systems ===');
  expect(systemsPart).toContain('Sol');
  expect(systemsPart).toContain('Veil Two');
  expect(systemsPart).toContain('veil_2');
  expect(systemsPart).toContain('Bad Links');
  expect(systemsPart).toContain('Alpha');
  expect(systemsPart).toContain('alpha');
  expect(stdout.indexOf('total 4')).toBeGreaterThan(-1);
  expect(stdout.indexOf('total 4')).toBeLessThan(gatesAt);
  expect(systemsPart).not.toContain('deep_1');
  expect(systemsPart).not.toContain('Far system');
  expect(systemsPart).not.toContain('Online');
  expect(systemsPart).not.toContain('Frontier tier:');
  expect(systemsPart).not.toContain('near');
  expect(systemsPart).not.toContain('deep');

  const gatePart = stdout.slice(gatesAt);
  expect(gatePart).toContain('Name');
  expect(gatePart).toContain('System ID');
  expect(gatePart).toContain('Far system ID');
  expect(gatePart).toContain('Online');
  expect(gatePart).toContain('Veil Two');
  expect(gatePart).toContain('veil_2');
  expect(gatePart).toMatch(/deep_1\s+\|\s+no\s*$/m);
  expect(gatePart).toContain('Alpha');
  expect(gatePart).toMatch(/\bsol\s+\|\s+yes\s*$/m);
  expect(gatePart).toMatch(/barnards_star\s+\|\s*$/m);
  expect(gatePart).toMatch(/nope\s+\|\s*$/m);
  expect(gatePart).not.toMatch(/nope\s+\|\s+yes/);
  expect(gatePart).not.toContain('Bad Links');
  expect(gatePart).not.toContain('Sol');
  expect(gatePart).not.toContain('lane');
  expect(gatePart).not.toContain('false');
  expect(gatePart).not.toContain('true');
  expect(gatePart).not.toContain('toll');
  expect(gatePart).not.toContain('Chart descriptions');
  expect(stdout).not.toContain('=== Response ===');
});

function withPoiClass(fixture: typeof systemInfoFixture, value: unknown | undefined) {
  const next = structuredClone(fixture);
  const poi = next.system.pois[0] as Record<string, unknown>;
  if (value === undefined) {
    delete poi.class;
    delete (next.poi as Record<string, unknown>).class;
  } else {
    poi.class = value;
    (next.poi as Record<string, unknown>).class = value;
  }
  return next;
}

test('get_system prints class on list and Current POI', () => {
  const stdout = renderStructuredResult('get_system', structuredClone(systemInfoFixture), options, context).stdout.join(
    '\n',
  );

  expect(stdout).toContain('Earth (planet) [garden] [station]  sol_earth');
  expect(stdout).toContain('Current POI: Earth (planet) [garden]  sol_earth');
  expect(stdout).not.toContain('(2 online)');
  expect(stdout).not.toContain(' online)');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_system omits class when missing', () => {
  const stdout = renderStructuredResult(
    'get_system',
    withPoiClass(systemInfoFixture, undefined),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Earth (planet) [station]  sol_earth');
  expect(stdout).not.toContain('[garden]');
  expect(stdout).toContain('Current POI: Earth (planet)  sol_earth');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_system omits class when empty or whitespace-only', () => {
  for (const value of ['', '  \n\t']) {
    const stdout = renderStructuredResult(
      'get_system',
      withPoiClass(systemInfoFixture, value),
      options,
      context,
    ).stdout.join('\n');

    expect(stdout).toContain('Earth (planet) [station]  sol_earth');
    expect(stdout).not.toContain('[]');
    expect(stdout).not.toContain('[garden]');
    expect(stdout).toContain('Current POI: Earth (planet)  sol_earth');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('get_system prints unknown class tokens', () => {
  const stdout = renderStructuredResult(
    'get_system',
    withPoiClass(systemInfoFixture, 'black_hole_v2'),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Earth (planet) [black_hole_v2] [station]  sol_earth');
  expect(stdout).toContain('Current POI: Earth (planet) [black_hole_v2]');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_system omits non-string class', () => {
  const stdout = renderStructuredResult('get_system', withPoiClass(systemInfoFixture, 1), options, context).stdout.join(
    '\n',
  );

  expect(stdout).toContain('Earth (planet) [station]  sol_earth');
  expect(stdout).not.toContain('[1]');
  expect(stdout).toContain('Current POI: Earth (planet)  sol_earth');
  expect(stdout).not.toContain('[1]');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_system prints class on the list when Current POI omits it', () => {
  const fixture = structuredClone(systemInfoFixture);
  delete (fixture.poi as Record<string, unknown>).class;
  const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Earth (planet) [garden] [station]  sol_earth');
  expect(stdout).toContain('Current POI: Earth (planet)  sol_earth');
  expect(stdout).not.toMatch(/Current POI:.*\[garden\]/);
  expect(stdout).not.toContain('=== Response ===');
});

test('get_system prints class on Current POI when the list omits it', () => {
  const fixture = structuredClone(systemInfoFixture);
  delete (fixture.system.pois[0] as Record<string, unknown>).class;
  const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Earth (planet) [station]  sol_earth');
  expect(stdout).not.toMatch(/- Earth \(planet\) \[garden\]/);
  expect(stdout).toContain('Current POI: Earth (planet) [garden]');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_system string-only pois stay unchanged', () => {
  const fixture = structuredClone(systemInfoFixture);
  (fixture.system as { pois: unknown }).pois = ['sol_earth'];
  const rendered = renderStructuredResult('get_system', fixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('  - sol_earth');
  expect(stdout).toContain('Current POI: Earth (planet) [garden]');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_system string connections print a bare id', () => {
  const fixture = structuredClone(systemInfoFixture);
  (fixture.system as { connections: unknown }).connections = ['alpha_centauri'];
  const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('  - alpha_centauri');
});

test('get_system omits a zero connection distance', () => {
  const fixture = structuredClone(systemInfoFixture);
  (fixture.system as { connections: unknown }).connections = [
    { system_id: 'alpha_centauri', name: 'Alpha Centauri', distance: 0 },
  ];
  const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Alpha Centauri');
  expect(stdout).not.toContain('(0 ly)');
});

test('get_system prints class without station when has_base is false', () => {
  const star = { id: 'sol', name: 'Sol', type: 'star', class: 'G2V', has_base: false, online: 0 };
  const fixture = structuredClone(systemInfoFixture);
  (fixture.system as { pois: unknown }).pois = [star];
  (fixture as { poi: unknown }).poi = star;
  const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Sol (star) [G2V]  sol');
  expect(stdout).not.toContain('[station]');
  expect(stdout).not.toContain('(0 ships)');
  expect(stdout).toContain('Current POI: Sol (star) [G2V]  sol');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_system classified fixture does not fall back', () => {
  const stdout = renderStructuredResult('get_system', structuredClone(systemInfoFixture), options, context).stdout.join(
    '\n',
  );

  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('NaN');
  expect(stdout).not.toContain('undefined');
  expect(stdout).not.toContain('[object Object]');
  expect(stdout).not.toContain('Battles');
});

test('get_system prints Battles in sent order with poi_id only when it is a non-blank string', () => {
  const fixture = structuredClone(systemInfoFixture) as Record<string, unknown>;
  fixture.active_battle = [
    {
      battle_id: 'battle-2',
      poi_id: 'sol_belt',
      poi_name: 'Sol Belt',
      participants: [{ username: 'HiddenAce', player_id: 'p-stub' }],
      sides: [{ side_id: 1, player_count: 2 }],
    },
    { battle_id: 'battle-1' },
    { battle_id: '   ' },
    'battle-raw',
  ];
  const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Battles:');
  expect(stdout).toContain('  - battle-2 sol_belt');
  expect(stdout).toContain('  - battle-1');
  expect(stdout.indexOf('  - battle-2 sol_belt')).toBeLessThan(stdout.indexOf('  - battle-1'));
  expect(stdout.indexOf('Connected Systems:')).toBeLessThan(stdout.indexOf('Battles:'));
  expect(stdout.indexOf('Battles:')).toBeLessThan(stdout.indexOf('Current POI:'));
  expect(stdout).not.toContain('HiddenAce');
  expect(stdout).not.toContain('Sol Belt');
  expect(stdout).not.toContain('p-stub');
  expect(stdout).not.toContain('battle-raw');
  expect(stdout).not.toContain('Active battle');
});

test('get_system prints nothing for a missing, empty, or non-array active_battle', () => {
  const missing = renderStructuredResult(
    'get_system',
    structuredClone(systemInfoFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(missing).not.toContain('Battles');

  const empty = structuredClone(systemInfoFixture) as Record<string, unknown>;
  empty.active_battle = [];
  expect(renderStructuredResult('get_system', empty, options, context).stdout.join('\n')).not.toContain('Battles');

  const object = structuredClone(systemInfoFixture) as Record<string, unknown>;
  object.active_battle = { battle_id: 'battle-9', poi_id: 'sol_belt' };
  const objectOut = renderStructuredResult('get_system', object, options, context).stdout.join('\n');
  expect(objectOut).not.toContain('Battles');
  expect(objectOut).not.toContain('battle-9');
});

function claimTableRows(stdout: string, title: string): string[][] {
  const marker = `=== ${title} ===`;
  const start = stdout.indexOf(marker);
  if (start < 0) throw new Error(`missing ${marker}`);
  const after = stdout.slice(start + marker.length);
  const next = after.search(/\n=== /);
  const block = next === -1 ? after : after.slice(0, next);
  return block
    .split('\n')
    .filter((line) => line.includes('|') && !line.includes('-+-'))
    .map((line) => line.split('|').map((cell) => cell.trim()));
}

test('get_system prints a Claims list in sent order and skips non-objects', () => {
  const fixture = structuredClone(systemInfoFixture) as { system: Record<string, unknown> };
  fixture.system.claims = [
    null,
    'skip-me',
    {
      faction_name: 'Red Nebula',
      faction_tag: 'RNC',
      faction_id: 'fac_z',
      control: 40,
      faction_color: '#11aa22',
      treaty_id: ' treaty-red ',
      extra: 'should-not-print',
    },
    { faction_name: '   ', faction_tag: '  kept  ', control: 0, faction_color: '', treaty_id: '   ' },
    { faction_id: 'fac_a', control: -0, faction_color: ' #abc ', treaty_id: '' },
    { faction_name: 'Out', control: 101 },
    { faction_name: 'Bad', control: 1.5, faction_color: 12, faction_id: '   ', faction_tag: null, treaty_id: 9 },
    { faction_name: 'Big', control: 0n, treaty_id: null },
    { treaty_id: 'only-treaty' },
    {},
    [],
  ];
  const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');
  const lines = [
    '  - Faction: Red Nebula, Tag: RNC, ID: fac_z, Control: 40, Color: #11aa22, Treaty:  treaty-red ',
    '  - Tag:   kept  , Control: 0',
    '  - ID: fac_a, Control: 0, Color:  #abc ',
    '  - Faction: Out, Control: 101',
    '  - Faction: Bad',
    '  - Faction: Big',
    '  - Treaty: only-treaty',
    '  -',
  ];
  let cursor = -1;
  for (const line of lines) {
    const at = stdout.indexOf(line, cursor + 1);
    expect(at).toBeGreaterThan(cursor);
    cursor = at;
  }
  expect(stdout.indexOf('Description: Birthplace system')).toBeLessThan(stdout.indexOf('Claims:'));
  expect(stdout.indexOf('Claims:')).toBeLessThan(stdout.indexOf('Points of Interest:'));
  expect(stdout).toContain('Police Level: 5');
  expect(stdout).not.toContain('=== Claims ===');
  expect(stdout).not.toContain('should-not-print');
  expect(stdout).not.toContain('skip-me');
  expect(stdout).not.toContain('exclusive');
  expect(stdout).not.toContain('unknown');
  expect(stdout).not.toContain('[object Object]');
  expect(stdout).not.toContain('treaty_view');
  expect(stdout).not.toContain('Treaty: 9');
  expect(stdout).not.toContain('Treaty:    ');

  const colored = renderStructuredResult('get_system', fixture, { ...options, plain: false }, context).stdout.join(
    '\n',
  );
  expect(colored).toContain('#11aa22');
  expect(colored).toContain(' treaty-red ');
  expect(colored).not.toContain('\x1b[38;2;');

  const json = renderStructuredResult('get_system', fixture, { ...options, format: 'json' }, context).stdout.join('\n');
  expect(json).toContain('"fac_z"');
  expect(json).toContain('"treaty_id": " treaty-red "');
  expect(json).not.toContain('Treaty:');

  const yaml = renderStructuredResult('get_system', fixture, { ...options, format: 'yaml' }, context).stdout.join('\n');
  expect(yaml).toContain('treaty_id:');
  expect(yaml).toContain('treaty-red');
  expect(yaml).not.toContain('Treaty:');

  const compact = renderStructuredResult('get_system', fixture, { ...options, compact: true }, context).stdout.join(
    '\n',
  );
  expect(compact).toContain('"treaty_id":" treaty-red "');
  expect(compact).not.toContain('Treaty:');
  expect(compact).not.toContain('Claims:');
});

test('get_system prints no Claims heading when claims are omitted, empty, or not objects', () => {
  const missing = renderStructuredResult(
    'get_system',
    structuredClone(systemInfoFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(missing).not.toContain('Claims');

  for (const claims of [[], null, 'fac_z', { faction_id: 'fac_z', control: 10 }, [null, 'nope', 4]]) {
    const fixture = structuredClone(systemInfoFixture) as { system: Record<string, unknown> };
    fixture.system.claims = claims;
    const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');
    expect(stdout).toContain('Police Level: 5');
    expect(stdout).not.toContain('Claims');
    expect(stdout).not.toContain('fac_z');
    expect(stdout).not.toContain('nope');
  }
});

test('get_map keeps Name and System ID and adds a Claims table in sent order', () => {
  const stdout = renderStructuredResult(
    'get_map',
    {
      systems: [
        { system_id: 'sol', name: 'Sol', police_level: 87, claims: [] },
        {
          system_id: 'veil',
          name: 'Veil',
          police_level: 86,
          claims: [
            null,
            {
              faction_name: 'Zed',
              faction_tag: 'ZED',
              faction_id: 'fac_z',
              control: 0,
              faction_color: '#11aa22',
              treaty_id: '  t-z  ',
            },
            { faction_id: 'fac_a', control: 100, treaty_id: '' },
            { treaty_id: 4 },
            {},
          ],
        },
        {
          system_id: 'alpha',
          name: 'Alpha',
          claims: [
            { faction_name: '  Ace  ', faction_tag: '   ', control: '4', faction_color: '#00ff00', treaty_id: '   ' },
          ],
        },
      ],
      total_count: 3,
    },
    options,
    context,
  ).stdout.join('\n');

  const systems = claimTableRows(stdout, 'Systems');
  expect(systems[0]).toEqual(['Name', 'System ID']);
  expect(systems.slice(1)).toEqual([
    ['Sol', 'sol'],
    ['Veil', 'veil'],
    ['Alpha', 'alpha'],
  ]);
  expect(claimTableRows(stdout, 'Claims')).toEqual([
    ['Name', 'System ID', 'Faction', 'Tag', 'ID', 'Control', 'Color', 'Treaty'],
    ['Veil', 'veil', 'Zed', 'ZED', 'fac_z', '0', '#11aa22', 't-z'],
    ['Veil', 'veil', '', '', 'fac_a', '100', '', ''],
    ['Veil', 'veil', '', '', '', '', '', ''],
    ['Veil', 'veil', '', '', '', '', '', ''],
    ['Alpha', 'alpha', 'Ace', '', '', '', '#00ff00', ''],
  ]);
  expect(stdout.indexOf('=== Systems ===')).toBeLessThan(stdout.indexOf('=== Claims ==='));
  expect(stdout.indexOf('=== Claims ===')).toBeLessThan(stdout.indexOf('total 3'));
  expect(stdout).not.toContain('87');
  expect(stdout).not.toContain('86');
  expect(stdout).not.toContain('police');
  expect(stdout).not.toContain('Police');
  expect(stdout).not.toContain('exclusive');
  expect(stdout).not.toContain('[object Object]');
  expect(stdout).toContain('  Ace  ');
  expect(stdout).toContain('  t-z  ');
  expect(stdout).not.toContain('treaty_view');
  expect(stdout).not.toContain('\x1b[38;2;');

  const plainList = renderStructuredResult('get_map', structuredClone(getMapFixture), options, context).stdout.join(
    '\n',
  );
  expect(plainList).toContain('=== Systems ===');
  expect(plainList).not.toContain('Claims');
});

test('get_map system detail prints the Claims list and not police_level', () => {
  const fixture = {
    ...getMapSystemFixture,
    police_level: 87,
    claims: [
      {
        faction_name: 'Zed',
        faction_tag: 'ZED',
        faction_id: 'fac_z',
        control: 0,
        faction_color: '#11aa22',
        treaty_id: 'treaty-map',
      },
      { faction_id: 'fac_a', treaty_id: '   ' },
      null,
    ],
  };
  const stdout = renderStructuredResult('get_map', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('=== System: Veiled Reach ===');
  expect(stdout).toContain('  - Faction: Zed, Tag: ZED, ID: fac_z, Control: 0, Color: #11aa22, Treaty: treaty-map');
  expect(stdout).toContain('  - ID: fac_a');
  expect(stdout).not.toContain('Treaty:    ');
  expect(stdout).not.toContain('treaty_view');
  expect(stdout.indexOf('  - Faction: Zed')).toBeLessThan(stdout.indexOf('  - ID: fac_a'));
  expect(stdout.indexOf('Connections:')).toBeLessThan(stdout.indexOf('Claims:'));
  expect(stdout).not.toContain('=== Claims ===');
  expect(stdout).not.toContain('87');
  expect(stdout).not.toContain('Police');
  expect(stdout).not.toContain('=== Response ===');

  for (const claims of [undefined, [], 'fac_z', [null, 4]]) {
    const next = { ...getMapSystemFixture, police_level: 87, claims };
    if (claims === undefined) delete (next as { claims?: unknown }).claims;
    const quiet = renderStructuredResult('get_map', next, options, context).stdout.join('\n');
    expect(quiet).toContain('=== System: Veiled Reach ===');
    expect(quiet).not.toContain('Claims');
    expect(quiet).not.toContain('87');
  }
});

test('search_systems keeps the systems table and prints the Claims table', () => {
  const fixture = {
    query: 'sol',
    total_found: 2,
    message: 'Found systems',
    systems: [
      {
        system_id: 'sol',
        name: 'Sol',
        empire: 'Terran',
        police_level: 87,
        claims: [
          null,
          {
            faction_name: 'Zed',
            faction_tag: 'ZED',
            faction_id: 'fac_z',
            control: 0,
            faction_color: '#11aa22',
            treaty_id: 'treaty-sol',
          },
          { control: 15, treaty_id: '   ' },
        ],
      },
      { system_id: 'alpha', name: 'Alpha', claims: 'nope', police_level: 86 },
    ],
  };
  const stdout = renderStructuredResult('search_systems', fixture, options, context).stdout.join('\n');
  const systems = claimTableRows(stdout, 'Systems');
  expect(systems[0]).toEqual(['Name', 'ID', 'Owner']);
  expect(systems.slice(1)).toEqual([
    ['Sol', 'sol', 'Terran'],
    ['Alpha', 'alpha', ''],
  ]);
  expect(claimTableRows(stdout, 'Claims')).toEqual([
    ['Name', 'System ID', 'Faction', 'Tag', 'ID', 'Control', 'Color', 'Treaty'],
    ['Sol', 'sol', 'Zed', 'ZED', 'fac_z', '0', '#11aa22', 'treaty-sol'],
    ['Sol', 'sol', '', '', '', '15', '', ''],
  ]);
  expect(stdout.indexOf('=== Systems ===')).toBeLessThan(stdout.indexOf('=== Claims ==='));
  expect(stdout.indexOf('=== Claims ===')).toBeLessThan(stdout.indexOf('Found systems'));
  expect(stdout).not.toContain('87');
  expect(stdout).not.toContain('86');
  expect(stdout).not.toContain('police');
  expect(stdout).not.toContain('nope');
  expect(stdout).not.toContain('exclusive');
  expect(stdout).not.toContain('[object Object]');
  expect(stdout).not.toContain('\x1b[38;2;');
  expect(stdout).not.toContain('treaty_view');

  const none = renderStructuredResult(
    'search_systems',
    {
      query: 'sol',
      total_found: 1,
      message: 'Found systems',
      systems: [{ system_id: 'sol', name: 'Sol', claims: [] }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(none).toContain('=== Systems ===');
  expect(none).toContain('Sol');
  expect(none).not.toContain('Claims');
});

test('system claims print Restricted only when construction_restricted is true', () => {
  const system = structuredClone(systemInfoFixture) as { system: Record<string, unknown> };
  system.system.claims = [
    {
      faction_name: 'Red Nebula',
      faction_tag: 'RNC',
      faction_id: 'fac_z',
      control: 75,
      faction_color: '#11aa22',
      treaty_id: 'treaty-red',
      construction_restricted: true,
    },
    { faction_name: 'Open', control: 75, construction_restricted: false },
    { faction_name: 'Word', control: 80, construction_restricted: 'true' },
    { faction_name: 'One', control: 100, construction_restricted: 1 },
    { faction_name: 'Nil', construction_restricted: null },
    { faction_name: 'High', control: 75 },
  ];
  const stdout = renderStructuredResult('get_system', system, options, context).stdout.join('\n');
  expect(stdout).toContain(
    '  - Faction: Red Nebula, Tag: RNC, ID: fac_z, Control: 75, Color: #11aa22, Treaty: treaty-red, Restricted: yes',
  );
  expect(stdout).toContain('  - Faction: Open, Control: 75');
  expect(stdout).toContain('  - Faction: Word, Control: 80');
  expect(stdout).toContain('  - Faction: One, Control: 100');
  expect(stdout).toContain('  - Faction: Nil');
  expect(stdout).toContain('  - Faction: High, Control: 75');
  expect(stdout.split('\n').filter((line) => line.includes('Restricted'))).toEqual([
    '  - Faction: Red Nebula, Tag: RNC, ID: fac_z, Control: 75, Color: #11aa22, Treaty: treaty-red, Restricted: yes',
  ]);

  const map = renderStructuredResult(
    'get_map',
    {
      systems: [
        {
          system_id: 'veil',
          name: 'Veil',
          claims: [
            { faction_name: 'Red Nebula', control: 75, construction_restricted: true },
            { faction_name: 'Open', control: 75 },
            { faction_name: 'Closed', control: 90, construction_restricted: false },
          ],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(claimTableRows(map, 'Claims')).toEqual([
    ['Name', 'System ID', 'Faction', 'Tag', 'ID', 'Control', 'Color', 'Treaty', 'Restricted'],
    ['Veil', 'veil', 'Red Nebula', '', '', '75', '', '', 'yes'],
    ['Veil', 'veil', 'Open', '', '', '75', '', '', ''],
    ['Veil', 'veil', 'Closed', '', '', '90', '', '', ''],
  ]);

  const unrestricted = renderStructuredResult(
    'search_systems',
    {
      query: 'sol',
      total_found: 1,
      message: 'Found systems',
      systems: [
        {
          system_id: 'sol',
          name: 'Sol',
          claims: [
            { faction_name: 'Open', control: 75, construction_restricted: false },
            { faction_name: 'High', control: 75 },
          ],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(claimTableRows(unrestricted, 'Claims')[0]).toEqual([
    'Name',
    'System ID',
    'Faction',
    'Tag',
    'ID',
    'Control',
    'Color',
    'Treaty',
  ]);
  expect(unrestricted).not.toContain('Restricted');

  const jumped = renderArrival('jump', {
    action: 'jumped',
    system: 'Procyon',
    claims: [{ faction_name: 'Red Nebula', control: 75, construction_restricted: true }],
  });
  expect(jumped).toContain('Faction: Red Nebula, Control: 75, Restricted: yes');
  const openJump = renderArrival('jump', {
    action: 'jumped',
    system: 'Procyon',
    claims: [{ faction_name: 'High', control: 75 }],
  });
  expect(openJump).toContain('Faction: High, Control: 75');
  expect(openJump).not.toContain('Restricted');
});

function withPoiDeepCore(
  fixture: typeof systemInfoFixture,
  listValue: unknown | undefined,
  currentValue: unknown | undefined,
) {
  const next = structuredClone(fixture);
  const poi = next.system.pois[0] as Record<string, unknown>;
  if (listValue === undefined) delete poi.deep_core;
  else poi.deep_core = listValue;
  const current = next.poi as Record<string, unknown>;
  if (currentValue === undefined) delete current.deep_core;
  else current.deep_core = currentValue;
  return next;
}

test('get_system appends [deep core] on list and Current POI when overlaid', () => {
  const stdout = renderStructuredResult(
    'get_system',
    withPoiDeepCore(systemInfoFixture, true, true),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Earth (planet) [garden] [deep core] [station]  sol_earth');
  expect(stdout).toContain('Current POI: Earth (planet) [garden] [deep core]');
  expect(stdout).not.toContain('Deep core: yes');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_system prints [deep core] on the list when Current POI omits it', () => {
  const stdout = renderStructuredResult(
    'get_system',
    withPoiDeepCore(systemInfoFixture, true, undefined),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Earth (planet) [garden] [deep core] [station]  sol_earth');
  expect(stdout).not.toMatch(/Current POI:.*\[deep core\]/);
  expect(stdout).toContain('Current POI: Earth (planet) [garden]');
});

test('get_system prints [deep core] on Current POI when the list omits it', () => {
  const stdout = renderStructuredResult(
    'get_system',
    withPoiDeepCore(systemInfoFixture, undefined, true),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Earth (planet) [garden] [station]  sol_earth');
  expect(stdout).not.toMatch(/- Earth \(planet\) \[garden\] \[deep core\]/);
  expect(stdout).toContain('Current POI: Earth (planet) [garden] [deep core]');
});

test('get_system omits [deep core] when false or non-boolean', () => {
  const missing = renderStructuredResult(
    'get_system',
    structuredClone(systemInfoFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(missing).not.toContain('[deep core]');

  for (const value of [false, 'true', 1]) {
    const stdout = renderStructuredResult(
      'get_system',
      withPoiDeepCore(systemInfoFixture, value, value),
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).not.toContain('[deep core]');
    expect(stdout).not.toContain('Deep core:');
  }
});

function withListShipCount(value: unknown | undefined) {
  const next = structuredClone(systemInfoFixture);
  const poi = next.system.pois[0] as Record<string, unknown>;
  if (value === undefined) delete poi.ship_count;
  else poi.ship_count = value;
  return next;
}

test('get_system prints (N ships) when ship_count is a finite number', () => {
  const positive = renderStructuredResult('get_system', withListShipCount(2), options, context).stdout.join('\n');
  expect(positive).toContain('Earth (planet) [garden] [station] (2 ships)  sol_earth');
  expect(positive).not.toContain('=== Response ===');
  expect(positive).not.toContain('(2 online)');

  const zero = renderStructuredResult('get_system', withListShipCount(0), options, context).stdout.join('\n');
  expect(zero).toContain('Earth (planet) [garden] [station] (0 ships)  sol_earth');
  expect(zero).not.toContain('Ships:');

  const absent = renderStructuredResult('get_system', withListShipCount(undefined), options, context).stdout.join('\n');
  expect(absent).toContain('Earth (planet) [garden] [station]  sol_earth');
  expect(absent).not.toContain('(0 ships)');
  expect(absent).not.toContain('ships)');

  for (const value of ['2', null, true, Number.NaN]) {
    const stdout = renderStructuredResult('get_system', withListShipCount(value), options, context).stdout.join('\n');
    expect(stdout).toContain('Earth (planet) [garden] [station]  sol_earth');
    expect(stdout).not.toContain('(0 ships)');
    expect(stdout).not.toContain('ships)');
  }
});

test('get_system ship counts stay on the POI that sent them', () => {
  const fixture = structuredClone(systemInfoFixture);
  const earth = fixture.system.pois[0] as Record<string, unknown>;
  const counted: Record<string, unknown> = { ...earth, id: 'sol_counted', name: 'Counted', ship_count: 3 };
  const omitted: Record<string, unknown> = { ...earth, id: 'sol_omitted', name: 'Omitted' };
  delete omitted.ship_count;
  const empty: Record<string, unknown> = { ...earth, id: 'sol_empty', name: 'Empty', ship_count: 0 };
  (fixture.system as { pois: unknown }).pois = [counted, omitted, empty];
  const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Counted (planet) [garden] [station] (3 ships)  sol_counted');
  expect(stdout).toContain('Omitted (planet) [garden] [station]  sol_omitted');
  expect(stdout).not.toMatch(/Omitted \(planet\).*ships/);
  expect(stdout).toContain('Empty (planet) [garden] [station] (0 ships)  sol_empty');
});

test('get_system current POI uses its own ship_count', () => {
  const both = structuredClone(systemInfoFixture);
  (both.system.pois[0] as Record<string, unknown>).ship_count = 2;
  (both.poi as Record<string, unknown>).ship_count = 4;
  const bothOut = renderStructuredResult('get_system', both, options, context).stdout.join('\n');
  expect(bothOut).toContain('Current POI: Earth (planet) [garden] (4 ships)  sol_earth');
  expect(bothOut).toContain('Earth (planet) [garden] [station] (2 ships)  sol_earth');

  const listOnly = withListShipCount(2);
  const listOut = renderStructuredResult('get_system', listOnly, options, context).stdout.join('\n');
  expect(listOut).toContain('Current POI: Earth (planet) [garden]  sol_earth');
  expect(listOut).not.toMatch(/Current POI:.*\(2 ships\)/);
  expect(listOut).toContain('Earth (planet) [garden] [station] (2 ships)  sol_earth');
});

function withPoiBaseType(
  fixture: typeof systemInfoFixture,
  listValue: unknown | undefined,
  currentValue: unknown | undefined,
  listHasBase?: unknown,
  currentHasBase?: unknown,
) {
  const next = structuredClone(fixture);
  const poi = next.system.pois[0] as Record<string, unknown>;
  if (listValue === undefined) delete poi.base_type;
  else poi.base_type = listValue;
  if (listHasBase !== undefined) poi.has_base = listHasBase;
  const current = next.poi as Record<string, unknown>;
  if (currentValue === undefined) delete current.base_type;
  else current.base_type = currentValue;
  if (currentHasBase !== undefined) current.has_base = currentHasBase;
  return next;
}

test('get_system prints base_type in the bracket and keeps type and ship count', () => {
  for (const baseType of ['station', 'outpost', 'mobile_base']) {
    const fixture = withPoiBaseType(systemInfoFixture, baseType, baseType);
    (fixture.system.pois[0] as Record<string, unknown>).ship_count = 2;
    (fixture.poi as Record<string, unknown>).ship_count = 4;
    const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');
    expect(stdout).toContain(`Earth (planet) [garden] [${baseType}] (2 ships)  sol_earth`);
    expect(stdout).toContain(`Current POI: Earth (planet) [garden] [${baseType}] (4 ships)  sol_earth`);
    expect(stdout).not.toContain(`[${baseType}] [${baseType}]`);
    expect(stdout).not.toContain('[station] [station]');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('get_system does not add [station] when base_type is present', () => {
  const stdout = renderStructuredResult(
    'get_system',
    withPoiBaseType(systemInfoFixture, 'outpost', 'mobile_base'),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Earth (planet) [garden] [outpost]  sol_earth');
  expect(stdout).not.toContain('[station]');
  expect(stdout).toContain('Current POI: Earth (planet) [garden] [mobile_base]  sol_earth');
  expect(stdout).toContain('(planet)');
});

test('get_system keeps [station] when base_type is omitted and has_base is true', () => {
  const listOnly = withPoiBaseType(systemInfoFixture, undefined, undefined, true, undefined);
  const listOut = renderStructuredResult('get_system', listOnly, options, context).stdout.join('\n');
  expect(listOut).toContain('Earth (planet) [garden] [station]  sol_earth');
  expect(listOut).toContain('Current POI: Earth (planet) [garden]  sol_earth');
  expect(listOut).not.toMatch(/Current POI:.*\[station\]/);

  const currentOnly = withPoiBaseType(systemInfoFixture, undefined, undefined, false, true);
  (currentOnly.system.pois[0] as Record<string, unknown>).type = 'station';
  const currentOut = renderStructuredResult('get_system', currentOnly, options, context).stdout.join('\n');
  expect(currentOut).toContain('Earth (station) [garden]  sol_earth');
  expect(currentOut).not.toMatch(/- Earth \(station\).*\[station\]/);
  expect(currentOut).toContain('Current POI: Earth (planet) [garden] [station]  sol_earth');
});

test('get_system prints no base bracket when base_type is omitted and has_base is not true', () => {
  const omitted = structuredClone(systemInfoFixture);
  delete (omitted.system.pois[0] as Record<string, unknown>).has_base;
  const omittedOut = renderStructuredResult('get_system', omitted, options, context).stdout.join('\n');
  expect(omittedOut).toContain('Earth (planet) [garden]  sol_earth');
  expect(omittedOut).not.toContain('[station]');
  expect(omittedOut).toContain('Current POI: Earth (planet) [garden]  sol_earth');

  for (const value of [false, 0, 'true', null]) {
    const stdout = renderStructuredResult(
      'get_system',
      withPoiBaseType(systemInfoFixture, undefined, undefined, value, value),
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).toContain('Earth (planet) [garden]  sol_earth');
    expect(stdout).not.toContain('[station]');
    expect(stdout).toContain('Current POI: Earth (planet) [garden]  sol_earth');
  }
});

test('get_system treats an empty base_type as omitted and prints unknown tokens as sent', () => {
  for (const value of ['', '  \n\t', 1, null]) {
    const stdout = renderStructuredResult(
      'get_system',
      withPoiBaseType(systemInfoFixture, value, value, true, true),
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).toContain('Earth (planet) [garden] [station]  sol_earth');
    expect(stdout).toContain('Current POI: Earth (planet) [garden] [station]  sol_earth');
    expect(stdout).not.toContain('[1]');
    expect(stdout).not.toContain('[]');
  }

  const sent = renderStructuredResult(
    'get_system',
    withPoiBaseType(systemInfoFixture, ' relay ', 'relay', false, false),
    options,
    context,
  ).stdout.join('\n');
  expect(sent).toContain('Earth (planet) [garden] [ relay ]  sol_earth');
  expect(sent).toContain('Current POI: Earth (planet) [garden] [relay]  sol_earth');
  expect(sent).not.toContain('[station]');
});

function withPoiHazard(
  fixture: typeof systemInfoFixture,
  listValue: unknown | undefined,
  currentValue: unknown | undefined,
) {
  const next = structuredClone(fixture);
  const poi = next.system.pois[0] as Record<string, unknown>;
  if (listValue === undefined) delete poi.hazard;
  else poi.hazard = listValue;
  const current = next.poi as Record<string, unknown>;
  if (currentValue === undefined) delete current.hazard;
  else current.hazard = currentValue;
  return next;
}

test('get_system prints hazard type and severity on the POI that sent both', () => {
  const hazard = { type: 'charged_seam', severity: 0 };
  const fixture = withPoiHazard(systemInfoFixture, hazard, { type: 'scar_dust', severity: 4 });
  (fixture.system.pois[0] as Record<string, unknown>).ship_count = 2;
  (fixture.poi as Record<string, unknown>).ship_count = 4;
  (fixture.system.pois[0] as Record<string, unknown>).base_type = 'outpost';
  const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Earth (planet) [garden] [outpost] (2 ships) Hazard: charged_seam 0  sol_earth');
  expect(stdout).toContain('Current POI: Earth (planet) [garden] (4 ships) Hazard: scar_dust 4  sol_earth');
  expect(stdout).not.toContain('low');
  expect(stdout).not.toContain('lethal');
  expect(stdout).not.toContain('1%');
  expect(stdout).not.toContain('shield');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_system keeps hazard on the POI that sent it', () => {
  const listOnly = withPoiHazard(systemInfoFixture, { type: 'radiation', severity: 2 }, undefined);
  const listOut = renderStructuredResult('get_system', listOnly, options, context).stdout.join('\n');
  expect(listOut).toContain('Earth (planet) [garden] [station] Hazard: radiation 2  sol_earth');
  expect(listOut).toContain('Current POI: Earth (planet) [garden]  sol_earth');
  expect(listOut).not.toMatch(/Current POI:.*Hazard:/);

  const currentOnly = withPoiHazard(systemInfoFixture, undefined, { type: 'debris', severity: 1 });
  const currentOut = renderStructuredResult('get_system', currentOnly, options, context).stdout.join('\n');
  expect(currentOut).toContain('Earth (planet) [garden] [station]  sol_earth');
  expect(currentOut).not.toMatch(/- Earth \(planet\).*Hazard:/);
  expect(currentOut).toContain('Current POI: Earth (planet) [garden] Hazard: debris 1  sol_earth');
});

test('get_system prints nothing for an omitted or partial hazard', () => {
  const omitted = renderStructuredResult(
    'get_system',
    structuredClone(systemInfoFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('Earth (planet) [garden] [station]  sol_earth');
  expect(omitted).not.toContain('Hazard:');

  for (const value of [
    undefined,
    null,
    'radiation',
    [],
    { type: 'radiation' },
    { severity: 2 },
    { type: ' ', severity: 2 },
    { type: 'radiation', severity: '' },
    { type: 'radiation', severity: '   ' },
    { type: 1, severity: 2 },
  ]) {
    const stdout = renderStructuredResult(
      'get_system',
      withPoiHazard(systemInfoFixture, value, value),
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).not.toContain('Hazard:');
    expect(stdout).toContain('Earth (planet) [garden] [station]  sol_earth');
    expect(stdout).toContain('(planet)');
  }
});

test('get_system prints a string severity as sent', () => {
  const stdout = renderStructuredResult(
    'get_system',
    withPoiHazard(systemInfoFixture, { type: 'radiation', severity: '2' }, { type: 'debris', severity: 'high' }),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Earth (planet) [garden] [station] Hazard: radiation 2  sol_earth');
  expect(stdout).toContain('Current POI: Earth (planet) [garden] Hazard: debris high  sol_earth');
});

test('get_system prints an unknown hazard type as sent', () => {
  const stdout = renderStructuredResult(
    'get_system',
    withPoiHazard(systemInfoFixture, { type: ' gravity_well ', severity: 3 }, { type: 'gravity_well', severity: 3 }),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Hazard:  gravity_well  3');
  expect(stdout).toContain('Current POI: Earth (planet) [garden] Hazard: gravity_well 3  sol_earth');
  expect(stdout).toContain('[station]');
});

test('get_system header prints a finite frontier_tier as sent, including 0', () => {
  const withTier = (frontier_tier: unknown) => {
    const fixture = structuredClone(systemInfoFixture) as { system: { frontier_tier?: unknown } };
    if (frontier_tier === undefined) delete fixture.system.frontier_tier;
    else fixture.system.frontier_tier = frontier_tier;
    return renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');
  };

  const deep = withTier(2);
  expect(deep).toContain('=== System: Sol ===');
  expect(deep).toContain('Frontier tier: 2');
  expect(deep.indexOf('Empire: Terran')).toBeLessThan(deep.indexOf('Frontier tier: 2'));
  expect(deep.indexOf('Frontier tier: 2')).toBeLessThan(deep.indexOf('Police Level:'));
  expect(deep).toContain('Earth (planet) [garden] [station]  sol_earth');
  expect(deep).not.toContain('near');
  expect(deep).not.toContain('deep');
  expect(deep).not.toContain('=== Response ===');

  expect(withTier(0)).toContain('Frontier tier: 0');
  expect(withTier(1)).toContain('Frontier tier: 1');
  expect(withTier(1)).not.toContain('near');

  for (const frontier_tier of [undefined, null, '1', Number.NaN, Number.POSITIVE_INFINITY, false]) {
    const stdout = withTier(frontier_tier);
    expect(stdout).toContain('=== System: Sol ===');
    expect(stdout).not.toContain('Frontier tier:');
    expect(stdout).toContain('Earth (planet) [garden] [station]  sol_earth');
  }
});

test('get_system does not treat poi type station as a base bracket', () => {
  const fixture = withPoiBaseType(systemInfoFixture, undefined, undefined, false, false);
  (fixture.system.pois[0] as Record<string, unknown>).type = 'station';
  (fixture.poi as Record<string, unknown>).type = 'station';
  const stdout = renderStructuredResult('get_system', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Earth (station) [garden]  sol_earth');
  expect(stdout).toContain('Current POI: Earth (station) [garden]  sol_earth');
  expect(stdout).not.toContain('[station]');
  expect(stdout).not.toContain('[outpost]');
  expect(stdout).not.toContain('[mobile_base]');
});

function agentsHeader(stdout: string): string | undefined {
  return stdout.split('\n').find((line) => line.includes('|') && line.includes('Name') && line.includes('Combat'));
}

function agentsCell(stdout: string, rowNeedle: string, column: string): string | undefined {
  const header = agentsHeader(stdout);
  const row = stdout
    .split('\n')
    .find((line) => line.includes('|') && line.includes(rowNeedle) && !line.includes('---'));
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

function renderSystemAgents(fixture: Record<string, unknown>) {
  const rendered = renderStructuredResult('get_system_agents', fixture, options, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(rendered.stderr).toEqual([]);
  expect(stdout).not.toContain('=== Response ===');
  return stdout;
}

function cloneSystemAgents() {
  return structuredClone(getSystemAgentsFixture) as Record<string, unknown> & {
    agents: Array<Record<string, unknown>>;
  };
}

test('get_system_agents table lists mixed Docked true/false from the golden fixture', () => {
  const stdout = renderSystemAgents(cloneSystemAgents());

  expect(stdout).toContain('Combat | Docked | Offline');
  expect(agentsCell(stdout, 'Marlowe', 'Docked')).toBe('false');
  expect(agentsCell(stdout, 'Ibis', 'Docked')).toBe('true');
  expect(stdout).not.toContain('[DOCKED]');
  expect(stdout.indexOf('count 2')).toBeLessThan(stdout.indexOf('offline collapsed 4'));
});

test('get_system_agents prints offline collapsed for finite numbers without rounding', () => {
  const zero = cloneSystemAgents();
  zero.offline_collapsed = 0;
  expect(renderSystemAgents(zero)).toContain('offline collapsed 0');

  const negative = cloneSystemAgents();
  negative.offline_collapsed = -1;
  expect(renderSystemAgents(negative)).toContain('offline collapsed -1');

  const fractional = cloneSystemAgents();
  fractional.offline_collapsed = 4.5;
  const fractionalOut = renderSystemAgents(fractional);
  expect(fractionalOut).toContain('offline collapsed 4.5');
  expect(fractionalOut).not.toContain('offline collapsed 5');
});

test('get_system_agents omits offline collapsed when the value is absent or not a finite number', () => {
  const absent = cloneSystemAgents();
  delete absent.offline_collapsed;
  const absentOut = renderSystemAgents(absent);
  expect(absentOut).toContain('count 2');
  expect(absentOut).toContain('Marlowe');
  expect(absentOut).not.toContain('offline collapsed');

  for (const value of [null, '', '4', Number.NaN, Number.POSITIVE_INFINITY, { count: 4 }, ['4'], true, 4n]) {
    const fixture = cloneSystemAgents();
    fixture.offline_collapsed = value;
    const stdout = renderSystemAgents(fixture);
    expect(stdout).toContain('=== System Agents: sol ===');
    expect(stdout).toContain('count 2');
    expect(stdout).not.toContain('offline collapsed');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('Infinity');
  }
});

test('get_system_agents prints a warning and does not print ship counts', () => {
  const fixture = cloneSystemAgents();
  fixture.warning = 'scanner-degraded-token';
  fixture.ship_counts = { sol_earth: 4, sol_belt: 0 };
  const stdout = renderSystemAgents(fixture);

  expect(stdout).toContain('offline collapsed 4');
  expect(stdout).toContain('Warning: scanner-degraded-token');
  expect(stdout.indexOf('=== System Agents:')).toBeLessThan(stdout.indexOf('Warning:'));
  expect(stdout.indexOf('Warning:')).toBeLessThan(stdout.indexOf('=== Agents ==='));
  expect(stdout).not.toContain('Ship counts');
  expect(stdout).not.toContain('sol_earth=4');
  expect(stdout).not.toContain('sol_belt=0');
});

test('get_system_agents omits Docked when every agent omits the field', () => {
  const fixture = cloneSystemAgents();
  for (const agent of fixture.agents) delete agent.docked;
  const stdout = renderSystemAgents(fixture);
  const header = agentsHeader(stdout);

  expect(header).toBeDefined();
  expect(header).not.toContain('Docked');
  expect(header).toContain('Combat');
  expect(header).toContain('Offline');
  expect(header).toContain('Status');
});

test('get_system_agents prints the Faction column from clan_tag alone', () => {
  const fixture = cloneSystemAgents();
  for (const agent of fixture.agents) {
    delete agent.faction_tag;
    delete agent.faction_id;
    agent.clan_tag = 'SMC';
  }
  const stdout = renderSystemAgents(fixture);
  const header = agentsHeader(stdout);

  expect(header).toBeDefined();
  expect(header).toContain('Faction');
});

test('get_system_agents omits the Ship column when every ship_name and ship_class is empty', () => {
  const fixture = cloneSystemAgents();
  for (const agent of fixture.agents) {
    agent.ship_name = '';
    agent.ship_class = '';
  }
  const stdout = renderSystemAgents(fixture);
  const header = agentsHeader(stdout);

  expect(header).toBeDefined();
  expect(header).not.toContain('Ship');
});

test('get_system_agents omits the Status column when every status_message is empty', () => {
  const fixture = cloneSystemAgents();
  for (const agent of fixture.agents) {
    agent.status_message = '';
  }
  const stdout = renderSystemAgents(fixture);
  const header = agentsHeader(stdout);

  expect(header).toBeDefined();
  expect(header).not.toContain('Status');
});

test('get_system_agents shows Docked when every agent is undocked', () => {
  const fixture = cloneSystemAgents();
  for (const agent of fixture.agents) agent.docked = false;
  const stdout = renderSystemAgents(fixture);

  expect(agentsHeader(stdout)).toContain('Docked');
  expect(agentsCell(stdout, 'Marlowe', 'Docked')).toBe('false');
  expect(agentsCell(stdout, 'Ibis', 'Docked')).toBe('false');
});

test('get_system_agents shows Docked when every agent is docked', () => {
  const fixture = cloneSystemAgents();
  for (const agent of fixture.agents) agent.docked = true;
  const stdout = renderSystemAgents(fixture);

  expect(agentsHeader(stdout)).toContain('Docked');
  expect(agentsCell(stdout, 'Marlowe', 'Docked')).toBe('true');
  expect(agentsCell(stdout, 'Ibis', 'Docked')).toBe('true');
});

test('get_system_agents leaves Docked blank when only some agents report it', () => {
  const fixture = cloneSystemAgents();
  const marlowe = fixture.agents[0] as Record<string, unknown>;
  const ibis = fixture.agents[1] as Record<string, unknown>;
  delete marlowe.docked;
  ibis.docked = true;
  const stdout = renderSystemAgents(fixture);

  expect(agentsHeader(stdout)).toContain('Docked');
  expect(agentsCell(stdout, 'Ibis', 'Docked')).toBe('true');
  expect(agentsCell(stdout, 'Marlowe', 'Docked')).toBe('');
});

test('get_system_agents prints a server warning above an empty agents table', () => {
  const warning = 'get_system_agents is deprecated and always empty. Use get_nearby for ships at your POI.';
  const stdout = renderSystemAgents({
    system_id: 'sol',
    count: 0,
    agents: [],
    warning,
  });

  expect(stdout).toContain('=== System Agents: sol ===');
  expect(stdout.split(`Warning: ${warning}`).length - 1).toBe(1);
  expect(stdout.indexOf('=== System Agents:')).toBeLessThan(stdout.indexOf('Warning:'));
  expect(stdout.indexOf('Warning:')).toBeLessThan(stdout.indexOf('=== Agents ==='));
  expect(stdout).toContain('=== Agents ===');
  expect(stdout).toContain('(None)');
  expect(stdout).toContain('count 0');
});

test('get_system_agents missing system_id prints current system', () => {
  const fixture = cloneSystemAgents();
  delete fixture.system_id;
  const stdout = renderSystemAgents(fixture);

  expect(stdout).toContain('=== System Agents: current system ===');
});

test('get_system_agents omits Warning when warning is missing or blank', () => {
  for (const warning of [undefined, '', '   '] as const) {
    const fixture = cloneSystemAgents();
    if (warning === undefined) delete fixture.warning;
    else fixture.warning = warning;
    expect(renderSystemAgents(fixture)).not.toContain('Warning:');
  }
});

test('get_system and get_system_agents JSON stay pass-through', () => {
  const jsonOptions = { ...options, json: true };
  const withCount = withListShipCount(0);
  const counted = renderStructuredResult('get_system', withCount, jsonOptions, context);
  const countedStdout = counted.stdout.join('\n');
  expect(counted.success).toBe(true);
  expect(counted.stderr).toEqual([]);
  expect(countedStdout).toContain('"ship_count": 0');
  expect(countedStdout).toContain('"online": 2');
  expect(countedStdout).not.toContain('=== System');

  const deleted = withListShipCount(0);
  delete (deleted.system.pois[0] as Record<string, unknown>).ship_count;
  const omittedStdout = renderStructuredResult('get_system', deleted, jsonOptions, context).stdout.join('\n');
  expect(omittedStdout).not.toContain('ship_count');
  expect(omittedStdout).toContain('"online": 2');
  expect(omittedStdout).toContain('Birthplace system');

  const warning = 'get_system_agents is deprecated and always empty.';
  const agents = renderStructuredResult(
    'get_system_agents',
    { system_id: 'sol', count: 0, agents: [], warning },
    jsonOptions,
    context,
  );
  const agentsStdout = agents.stdout.join('\n');
  expect(agents.success).toBe(true);
  expect(agentsStdout).toContain('"warning"');
  expect(agentsStdout).toContain(warning);
  expect(agentsStdout).toContain('"agents": []');
  expect(agentsStdout).not.toContain('"online"');
  expect(agentsStdout).not.toContain('=== System Agents');
});

const adultLeviathanLine = '  Adult Molt Leviathan [lev-molt-1] (molt_leviathan) - adult - hull 800/1200 - aggressive';
const juvenileLeviathanLine =
  '  Juvenile Molt Leviathan [lev-molt-2] (molt_leviathan) - juvenile - hull 0/90 - not aggressive - in combat';

function locationWithLeviathans(leviathans: unknown): Record<string, unknown> {
  const fixture = structuredClone(getLocationFixture) as { location: Record<string, unknown> };
  fixture.location.nearby_leviathans = leviathans;
  return fixture;
}

function statusWithLeviathans(leviathans: unknown): Record<string, unknown> {
  const fixture = structuredClone(getStatusFixture) as { location: Record<string, unknown> };
  fixture.location.nearby_leviathans = leviathans;
  return fixture;
}

function leviathanContact(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...adultLeviathanContact, ...overrides };
}

function renderLocation(fixture: Record<string, unknown>, renderOptions: GlobalOptions = options): string {
  return renderStructuredResult('get_location', fixture, renderOptions, context).stdout.join('\n');
}

function leviathanLine(stdout: string, token: string): string | undefined {
  return stdout.split('\n').find((line) => line.startsWith('  ') && line.includes(token));
}

test('get_location omits leviathans when the array is empty', () => {
  const stdout = renderLocation(locationWithLeviathans([]));

  expect(stdout).not.toContain('Nearby Leviathans');
  expect(stdout).not.toContain('Leviathans: none');
  expect(stdout).toContain('Nearby Prizes');
  expect(stdout).toContain('Nearby Pirates (1):');
  expect(stdout).toContain('  Raider (skiff) - Admiral Kael - hostile');
});

test('get_location omits leviathans when the key is absent', () => {
  const stdout = renderLocation(structuredClone(getLocationFixture));

  expect(stdout).not.toContain('Nearby Leviathans');
  expect(stdout).not.toContain('Leviathans: none');
  expect(stdout).toContain('Nearby Pirates (1):');
  expect(stdout).toContain('prize-dust-1');
});

test('get_location prints one aggressive leviathan between pirates and nearby NPCs', () => {
  const stdout = renderLocation(structuredClone(getLocationLeviathansFixture));
  const heading = stdout.split('\n').find((line) => line.includes('Nearby Leviathans'));

  expect(heading).toBe('Nearby Leviathans (1):');
  expect(heading).not.toContain('\x1b');
  expect(leviathanLine(stdout, 'lev-molt-1')).toBe(adultLeviathanLine);
  expect(stdout).not.toContain('in combat');
  expect(stdout).not.toContain('not aggressive');
  expect(stdout).toContain('Marlowe [SMC] (prospector)');
  expect(stdout).toContain('prize-dust-1');
  expect(stdout).toContain('  Raider (skiff) - Admiral Kael - hostile');
  const prizesIdx = stdout.indexOf('Nearby Prizes');
  const piratesIdx = stdout.indexOf('Nearby Pirates');
  const leviathansIdx = stdout.indexOf('Nearby Leviathans');
  const npcsIdx = stdout.indexOf('Nearby NPCs');
  expect(piratesIdx).toBeGreaterThan(prizesIdx);
  expect(leviathansIdx).toBeGreaterThan(piratesIdx);
  expect(npcsIdx).toBeGreaterThan(leviathansIdx);
});

test('get_location prints two leviathans in server order', () => {
  const stdout = renderLocation(locationWithLeviathans([adultLeviathanContact, juvenileLeviathanContact]));
  const adultIdx = stdout.indexOf(adultLeviathanLine);
  const juvenileIdx = stdout.indexOf(juvenileLeviathanLine);

  expect(stdout).toContain('Nearby Leviathans (2):');
  expect(adultIdx).toBeGreaterThan(-1);
  expect(juvenileIdx).toBeGreaterThan(adultIdx);
  expect(juvenileLeviathanLine).toContain('hull 0/90');
  expect(juvenileLeviathanLine).toContain('not aggressive');
  expect(juvenileLeviathanLine).toContain(' - in combat');
});

test('get_location prints not aggressive as the full token', () => {
  const stdout = renderLocation(locationWithLeviathans([leviathanContact({ aggressive: false })]));
  const line = leviathanLine(stdout, 'lev-molt-1');

  expect(line).toBe('  Adult Molt Leviathan [lev-molt-1] (molt_leviathan) - adult - hull 800/1200 - not aggressive');
  expect(line?.endsWith(' - aggressive')).toBe(false);
});

test('get_location appends in combat only when in_combat is true', () => {
  const fighting = renderLocation(locationWithLeviathans([leviathanContact({ in_combat: true })]));
  const truthy = renderLocation(locationWithLeviathans([leviathanContact({ in_combat: 1 })]));
  const text = renderLocation(locationWithLeviathans([leviathanContact({ in_combat: 'yes' })]));

  expect(leviathanLine(fighting, 'lev-molt-1')).toBe(`${adultLeviathanLine} - in combat`);
  expect(leviathanLine(fighting, 'lev-molt-1')?.endsWith(' - in combat')).toBe(true);
  expect(leviathanLine(truthy, 'lev-molt-1')).toBe(adultLeviathanLine);
  expect(leviathanLine(text, 'lev-molt-1')).not.toContain('in combat');
});

test('get_location prints hull 0', () => {
  const stdout = renderLocation(locationWithLeviathans([leviathanContact({ hull: 0, max_hull: 90 })]));
  const line = leviathanLine(stdout, 'lev-molt-1');

  expect(line).toContain('hull 0/90');
  expect(line).not.toContain('hull ?/');
  expect(line).toContain(' - hull ');
});

test('get_location keeps brackets when the id equals the name', () => {
  const stdout = renderLocation(
    locationWithLeviathans([leviathanContact({ name: 'lev-molt-1', leviathan_id: 'lev-molt-1' })]),
  );

  expect(leviathanLine(stdout, 'lev-molt-1')).toBe(
    '  lev-molt-1 [lev-molt-1] (molt_leviathan) - adult - hull 800/1200 - aggressive',
  );
});

test('get_location falls back when name or id is missing', () => {
  const missingName = leviathanContact();
  delete missingName.name;
  const missingBoth = leviathanContact();
  delete missingBoth.name;
  delete missingBoth.leviathan_id;
  const whitespaceId = leviathanContact({ name: ' ', leviathan_id: '   ' });

  expect(leviathanLine(renderLocation(locationWithLeviathans([missingName])), 'lev-molt-1')).toBe(
    '  lev-molt-1 [lev-molt-1] (molt_leviathan) - adult - hull 800/1200 - aggressive',
  );
  const unknown = leviathanLine(renderLocation(locationWithLeviathans([missingBoth])), 'Unknown');
  expect(unknown).toBe('  Unknown (molt_leviathan) - adult - hull 800/1200 - aggressive');
  expect(unknown).not.toContain('[');
  const blankId = leviathanLine(renderLocation(locationWithLeviathans([whitespaceId])), 'Unknown');
  expect(blankId?.startsWith('  Unknown')).toBe(true);
  expect(blankId).not.toContain('[');
});

test('get_location prints ? for non-finite hull sides and does not coerce strings', () => {
  const both = renderLocation(locationWithLeviathans([leviathanContact({ hull: 'nope', max_hull: Number.NaN })]));
  const maxOnly = renderLocation(locationWithLeviathans([leviathanContact({ hull: 'nope', max_hull: 90 })]));
  const numericString = renderLocation(locationWithLeviathans([leviathanContact({ hull: '800', max_hull: 1200 })]));
  const big = renderLocation(locationWithLeviathans([leviathanContact({ hull: 800n, max_hull: 1200n })]));

  expect(leviathanLine(both, 'lev-molt-1')).toContain('hull ?/?');
  expect(leviathanLine(maxOnly, 'lev-molt-1')).toContain('hull ?/90');
  expect(leviathanLine(maxOnly, 'lev-molt-1')).not.toContain('nope');
  expect(leviathanLine(numericString, 'lev-molt-1')).toContain('hull ?/1200');
  expect(leviathanLine(numericString, 'lev-molt-1')).not.toContain('hull 800/');
  expect(leviathanLine(big, 'lev-molt-1')).toContain('hull ?/?');
  expect(leviathanLine(big, 'lev-molt-1')).not.toContain('1200');
});

test('get_location omits the aggressive token for non-booleans', () => {
  const yes = leviathanContact({ aggressive: 'yes' });
  const missing = leviathanContact();
  delete missing.aggressive;
  const yesLine = leviathanLine(renderLocation(locationWithLeviathans([yes])), 'lev-molt-1');
  const missingLine = leviathanLine(renderLocation(locationWithLeviathans([missing])), 'lev-molt-1');
  const expected = '  Adult Molt Leviathan [lev-molt-1] (molt_leviathan) - adult - hull 800/1200';

  expect(yesLine).toBe(expected);
  expect(yesLine).not.toContain('aggressive');
  expect(missingLine).toBe(expected);
  expect(missingLine).not.toContain('not aggressive');
});

test('get_location trims whitespace-only identity fields', () => {
  const stdout = renderLocation(
    locationWithLeviathans([leviathanContact({ name: ' ', leviathan_id: ' lev-molt-1 ', species: ' ', stage: ' ' })]),
  );
  const line = leviathanLine(stdout, 'lev-molt-1');

  expect(line).toBe('  lev-molt-1 [lev-molt-1] - hull 800/1200 - aggressive');
  expect(line).not.toContain('()');
  expect(line).not.toContain('molt_leviathan');
  expect(line).not.toContain('adult');
});

test('get_location does not cap leviathan rows', () => {
  const rows = Array.from({ length: 11 }, (_, index) =>
    leviathanContact({
      leviathan_id: `lev-${index + 1}`,
      name: `Pod ${index + 1}`,
      hull: index,
      max_hull: 10,
      aggressive: false,
    }),
  );
  const stdout = renderLocation(locationWithLeviathans(rows));
  const lines = stdout.split('\n').filter((line) => /^ {2}Pod \d+ \[lev-\d+\]/.test(line));

  expect(stdout).toContain('Nearby Leviathans (11):');
  expect(lines).toHaveLength(11);
  expect(stdout.indexOf('Pod 1 [')).toBeLessThan(stdout.indexOf('Pod 11 ['));
  expect(stdout).not.toContain('... and');
});

test('get_location skips non-record leviathan entries', () => {
  const mixed = renderLocation(locationWithLeviathans([null, adultLeviathanContact, 'skip', 1]));
  const junk = renderLocation(locationWithLeviathans([null, 'skip', 1, false]));

  expect(mixed).toContain('Nearby Leviathans (1):');
  expect(leviathanLine(mixed, 'lev-molt-1')).toBe(adultLeviathanLine);
  expect(junk).not.toContain('Nearby Leviathans');
  expect(junk).not.toContain('Leviathans: none');
});

test('get_location colors the leviathan heading and leaves the contact line plain', () => {
  const colored = renderLocation(structuredClone(getLocationLeviathansFixture), colorOptions);
  const plain = renderLocation(structuredClone(getLocationLeviathansFixture));
  const coloredLine = leviathanLine(colored, 'lev-molt-1');
  const plainHeading = plain.split('\n').find((line) => line.includes('Nearby Leviathans'));

  expect(colored).toContain('\n\x1b[31mNearby Leviathans (1):\x1b[0m');
  expect(coloredLine).toBe(adultLeviathanLine);
  expect(coloredLine).not.toContain('\x1b');
  expect(plainHeading).toBe('Nearby Leviathans (1):');
  expect(plainHeading).not.toContain('\x1b');
});

test('get_status prints location leviathans between prizes and recoveries', () => {
  const stdout = renderStructuredResult(
    'get_status',
    statusWithLeviathans([adultLeviathanContact]),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Nearby Leviathans (1):');
  expect(leviathanLine(stdout, 'lev-molt-1')).toBe(adultLeviathanLine);
  expect(stdout).toContain('Nearby Players: 1');
  expect(stdout).toContain('  - Ibis (hauler)');
  expect(stdout).toContain('prize-dust-1');
  const prizesIdx = stdout.indexOf('Nearby Prizes');
  const leviathansIdx = stdout.indexOf('Nearby Leviathans');
  const recoveriesIdx = stdout.indexOf('=== Prize recoveries ===');
  expect(leviathansIdx).toBeGreaterThan(prizesIdx);
  expect(recoveriesIdx).toBeGreaterThan(leviathansIdx);
});

test('get_state prints location leviathans before prize recoveries', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateLeviathansFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Nearby Leviathans (1):');
  expect(leviathanLine(stdout, 'lev-molt-1')).toBe(adultLeviathanLine);
  expect(stdout).toContain('Nearby Players (1):');
  expect(stdout).toContain('  Ibis (hauler)');
  expect(stdout).not.toContain('  - Ibis (hauler)');
  expect(stdout).toContain('prize-dust-1');
  const prizesIdx = stdout.indexOf('Nearby Prizes');
  const leviathansIdx = stdout.indexOf('Nearby Leviathans');
  const queueIdx = stdout.indexOf('=== Queue ===');
  const recoveriesIdx = stdout.indexOf('=== Prize recoveries ===');
  expect(leviathansIdx).toBeGreaterThan(prizesIdx);
  expect(queueIdx).toBeGreaterThan(leviathansIdx);
  expect(recoveriesIdx).toBeGreaterThan(queueIdx);
});

test.each(['get_status', 'get_state'] as const)('%s omits leviathans when the array is empty or absent', (command) => {
  const empty = renderStructuredResult(command, statusWithLeviathans([]), options, context).stdout.join('\n');
  const absent = renderStructuredResult(command, structuredClone(getStatusFixture), options, context).stdout.join('\n');

  expect(empty).not.toContain('Nearby Leviathans');
  expect(empty).not.toContain('Leviathans: none');
  expect(absent).not.toContain('Nearby Leviathans');
  expect(absent).not.toContain('Leviathans: none');
});

test('get_status does not read top-level leviathan arrays', () => {
  const fixture = structuredClone(getStatusFixture) as Record<string, unknown>;
  fixture.nearby_leviathans = [adultLeviathanContact];
  fixture.leviathans = [juvenileLeviathanContact];
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');

  expect(stdout).not.toContain('Leviathan');
  expect(stdout).not.toContain('lev-molt');
});

test('get_status_summary does not print leviathans', () => {
  const stdout = renderStructuredResult(
    'get_status_summary',
    statusWithLeviathans([adultLeviathanContact]),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('Leviathan');
  expect(stdout).not.toContain('lev-molt');
});

test('get_status with leviathans still omits the Active Missions appendix', () => {
  const stdout = renderStructuredResult(
    'get_status',
    { ...statusWithLeviathans([adultLeviathanContact]), missions: jumpSurveyMissionsEnvelope },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain(adultLeviathanLine);
  expect(stdout).not.toContain('=== Active Missions ===');
});

test('get_state with leviathans prints one Active Missions table', () => {
  const stdout = renderStructuredResult(
    'get_state',
    { ...statusWithLeviathans([adultLeviathanContact]), missions: jumpSurveyMissionsEnvelope },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain(adultLeviathanLine);
  expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
  expect(stdout).not.toContain('=== Response ===');
});

function herdCreatures(count: number): Array<{ name: string; creature_id: string; species: string }> {
  return Array.from({ length: count }, (_, index) => {
    const n = index + 1;
    return { name: `Pod ${n}`, creature_id: `creature-${n}`, species: 'pilot_whale' };
  });
}

function renderNearbyTable(command: string, payload: Record<string, unknown>): string {
  return renderStructuredResult(command, payload, options, context).stdout.join('\n');
}

function expectNearbyFormatterEngaged(stdout: string): void {
  expect(stdout).toContain('Players (0):');
  expect(stdout).toContain('(No other players at this location)');
  expect(stdout).not.toContain('=== Response ===');
}

test('get_nearby prints every returned creature when creature_count matches the list', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: herdCreatures(30),
    creature_count: 30,
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('Creatures (30):');
  expect(stdout).toContain('[creature-1]');
  expect(stdout).toContain('[creature-30]');
  expect(stdout).not.toContain('... and');
});

test('get_nearby remainder is creature_count minus printed rows', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: herdCreatures(30),
    creature_count: 45,
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('Creatures (45):');
  expect(stdout).toContain('[creature-1]');
  expect(stdout).toContain('[creature-30]');
  expect(stdout.match(/\.\.\. and/g)).toEqual(['... and']);
  expect(stdout).toContain('... and 15 more');
  expect(stdout).not.toContain('... and 35 more');
  expect(stdout).not.toContain('... and 20 more');
});

test('get_nearby prints creature rows past the shared nearby table limit', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: herdCreatures(12),
    creature_count: 12,
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('Creatures (12):');
  expect(stdout).toContain('[creature-1]');
  expect(stdout).toContain('[creature-12]');
  expect(stdout).not.toContain('... and');
});

test('subscribe_observation prints every creature when creature_count is absent', () => {
  const stdout = renderNearbyTable('subscribe_observation', {
    nearby: [],
    creatures: herdCreatures(12),
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('Creatures (12):');
  expect(stdout).toContain('[creature-1]');
  expect(stdout).toContain('[creature-12]');
  expect(stdout).not.toContain('... and');
});

test('get_nearby prints every creature when creature_count is deleted', () => {
  const payload: Record<string, unknown> = {
    nearby: [],
    creatures: herdCreatures(12),
    creature_count: 12,
  };
  delete payload.creature_count;
  const stdout = renderNearbyTable('get_nearby', payload);

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('Creatures (12):');
  expect(stdout).toContain('[creature-1]');
  expect(stdout).toContain('[creature-12]');
  expect(stdout).not.toContain('... and');
});

test('get_nearby stays quiet when creature_count is 0 and the list is empty', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [],
    creature_count: 0,
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).not.toContain('Creatures (');
});

test('get_nearby prints every creature when creature_count is smaller than the list', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: herdCreatures(12),
    creature_count: 5,
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('Creatures (12):');
  expect(stdout).not.toContain('Creatures (5):');
  expect(stdout).toContain('[creature-1]');
  expect(stdout).toContain('[creature-12]');
  expect(stdout).not.toContain('... and');
});

test('get_nearby does not treat non-finite or non-numeric creature_count as a total', () => {
  for (const creature_count of ['30', Number.NaN, Number.POSITIVE_INFINITY, -1]) {
    const stdout = renderNearbyTable('get_nearby', {
      nearby: [],
      creatures: herdCreatures(2),
      creature_count,
    });

    expectNearbyFormatterEngaged(stdout);
    expect(stdout).toContain('Creatures (2):');
    expect(stdout).not.toContain('Creatures (30)');
    expect(stdout).not.toContain('Creatures (-1)');
    expect(stdout).not.toContain('Creatures (NaN)');
    expect(stdout).not.toContain('Creatures (Infinity)');
    expect(stdout).toContain('[creature-1]');
    expect(stdout).toContain('[creature-2]');
    expect(stdout).not.toContain('... and');
  }
});

test('get_nearby prints a fractional unlisted remainder', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: herdCreatures(10),
    creature_count: 12.5,
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('Creatures (12.5):');
  expect(stdout).toContain('[creature-1]');
  expect(stdout).toContain('[creature-10]');
  expect(stdout.match(/\.\.\. and/g)).toEqual(['... and']);
  expect(stdout).toContain('... and 2.5 more');
});

test('get_nearby shows a positive creature_count when creatures is not an array', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creature_count: 30,
    creatures: 'not-an-array',
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('Creatures (30):');
  expect(stdout).toContain('... and 30 more');
  expect(stdout).not.toContain('... and 20 more');
  expect(stdout).not.toContain('[');
});

test('get_nearby prints every pirate row beside an uncapped creature list', () => {
  const pirates = Array.from({ length: 12 }, (_, index) => ({
    pirate_id: `pirate-${index + 1}`,
    name: `Corsair ${index + 1}`,
  }));
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    pirates,
    creatures: herdCreatures(12),
    creature_count: 12,
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('Pirates (12):');
  expect(stdout).toContain('Corsair 10');
  expect(stdout).toContain('Corsair 11');
  expect(stdout).toContain('Corsair 12');
  expect(stdout).toContain('Creatures (12):');
  expect(stdout).toContain('[creature-11]');
  expect(stdout).toContain('[creature-12]');
  expect(stdout).not.toContain('... and');
});

test('get_nearby prints a brand suffix only on the branded row and does not double the tag', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [
      {
        creature_id: 'creature-wild-1',
        name: 'Belt-Grazer',
        species: 'belt_grazer',
        role: 'grazer',
        hull: 40,
        max_hull: 40,
      },
      {
        creature_id: 'creature-brand-2',
        name: '[RNC] Belt-Grazer',
        species: 'belt_grazer',
        role: 'grazer',
        hull: 40,
        max_hull: 40,
        in_combat: true,
        branded: true,
        brand_faction: '[RNC] Ranchers Co-op',
        brand_ranch: 'cloudbank-ranch',
      },
      {
        creature_id: 'creature-smc-3',
        name: '[SMC] Pilot-Whale Pod',
        species: 'pilot_whale',
        role: 'grazer',
        hull: 80,
        max_hull: 120,
        branded: true,
        brand_faction: '[SMC] Space Molt Corp',
        brand_ranch: 'cloudbank-ranch',
      },
    ],
  });

  const wild = '  Belt-Grazer [creature-wild-1] (belt_grazer) - grazer - hull 40/40';
  const branded =
    '  [RNC] Belt-Grazer [creature-brand-2] (belt_grazer) - grazer - hull 40/40 - in combat - brand [RNC] Ranchers Co-op, cloudbank-ranch';
  const smc =
    '  [SMC] Pilot-Whale Pod [creature-smc-3] (pilot_whale) - grazer - hull 80/120 - brand [SMC] Space Molt Corp, cloudbank-ranch';

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain(wild);
  expect(stdout).toContain(branded);
  expect(stdout).toContain(smc);
  expect(stdout.indexOf(wild)).toBeLessThan(stdout.indexOf(branded));
  expect(stdout.indexOf(branded)).toBeLessThan(stdout.indexOf(smc));
  expect(stdout).not.toContain(`${wild} - brand`);
  expect(stdout.split('[SMC] Pilot-Whale Pod').length - 1).toBe(1);
  expect(stdout).not.toContain('[[RNC]');
  expect(stdout).not.toContain('[[SMC]');
  expect(stdout).not.toContain('[RNC] [RNC]');
  expect(stdout).not.toContain('[SMC] [SMC]');
});

test('get_nearby prints a question mark for a missing creature hull side', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [
      {
        creature_id: 'creature-wild-1',
        name: 'Belt-Grazer',
        species: 'belt_grazer',
        role: 'grazer',
        max_hull: 40,
      },
    ],
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('hull ?/40');
});

test('get_nearby prints a question mark when hull is set and max_hull is omitted', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [
      {
        creature_id: 'creature-wild-1',
        name: 'Belt-Grazer',
        species: 'belt_grazer',
        role: 'grazer',
        hull: 40,
      },
    ],
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('hull 40/?');
});

test('get_nearby prints creature hull 0', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [
      {
        creature_id: 'creature-wild-1',
        name: 'Belt-Grazer',
        species: 'belt_grazer',
        role: 'grazer',
        hull: 0,
        max_hull: 40,
      },
    ],
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('hull 0/40');
  expect(stdout).not.toContain('hull ?/40');
});

test('get_nearby prints Unknown for a creature with no identity', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [{}],
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout.split('\n')).toContain('  Unknown');
  expect(stdout).not.toContain('[');
});

test('get_nearby omits the creature id bracket when it equals the name', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [{ creature_id: 'belt-grazer', name: 'belt-grazer' }],
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout.split('\n')).toContain('  belt-grazer');
  expect(stdout).not.toContain('[belt-grazer]');
});

test('get_nearby falls back to the creature species', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [{ species: 'belt_grazer' }],
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout.split('\n')).toContain('  belt_grazer (belt_grazer)');
  expect(stdout).toContain('(belt_grazer)');
  expect(stdout).not.toContain('Unknown');
});

test.each([
  ['faction only', { brand_faction: 'smc' }, ' - brand smc'],
  ['ranch only', { brand_ranch: 'cloudbank-ranch' }, ' - brand cloudbank-ranch'],
  ['padded strings', { brand_faction: '  smc  ', brand_ranch: ' cloudbank ' }, ' - brand smc, cloudbank'],
] as const)('get_nearby brand suffix (%s) keeps one side and trims', (_label, extra, suffix) => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [
      {
        creature_id: 'creature-1',
        name: 'Grazer',
        ...extra,
      },
    ],
  });

  expect(stdout).toContain(`  Grazer [creature-1]${suffix}`);
  expect(stdout).not.toContain('  smc  ');
  expect(stdout).not.toContain(' cloudbank ');
});

test.each([
  ['branded false', { branded: false }],
  ['brand keys absent', {}],
  ['branded true with blank strings', { branded: true, brand_faction: '   ', brand_ranch: '' }],
  ['branded true with non-strings', { branded: true, brand_faction: 1, brand_ranch: null }],
] as const)('get_nearby wild row (%s) has no brand suffix', (_label, extra) => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [
      {
        creature_id: 'creature-wild-1',
        name: 'Belt-Grazer',
        species: 'belt_grazer',
        role: 'grazer',
        hull: 40,
        max_hull: 40,
        ...extra,
      },
    ],
  });

  expect(stdout).toContain('  Belt-Grazer [creature-wild-1] (belt_grazer) - grazer - hull 40/40');
  expect(stdout).not.toContain(' - brand');
});

test('subscribe_observation human output prints creature brand fields', () => {
  const stdout = renderStructuredResult(
    'subscribe_observation',
    structuredClone(subscribeObservationFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Creatures (1):');
  expect(stdout).toContain('Pilot-Whale Pod [creature-pilot-whale-7]');
  expect(stdout).toContain(
    'Pilot-Whale Pod [creature-pilot-whale-7] (pilot_whale) - grazer - hull 80/120 - brand smc, cloudbank-ranch',
  );
  expect(stdout).not.toContain('=== Response ===');
});

test('get_nearby prints hunt restrictions after the brand suffix', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    creatures: [
      {
        creature_id: 'creature-wild-1',
        name: 'Belt-Grazer',
        species: 'belt_grazer',
        role: 'grazer',
        hull: 40,
        max_hull: 40,
      },
      {
        creature_id: 'creature-brand-2',
        name: '[RNC] Belt-Grazer',
        species: 'belt_grazer',
        role: 'grazer',
        hull: 40,
        max_hull: 40,
        brand_faction: '[RNC] Ranchers Co-op',
        brand_ranch: 'cloudbank-ranch',
        hunt_restrictions: ['[SOL] hunting', '  ', '[RNC] livestock'],
      },
    ],
  });

  const wild = '  Belt-Grazer [creature-wild-1] (belt_grazer) - grazer - hull 40/40';
  const restricted =
    '  [RNC] Belt-Grazer [creature-brand-2] (belt_grazer) - grazer - hull 40/40 - brand [RNC] Ranchers Co-op, cloudbank-ranch - hunt [SOL] hunting, [RNC] livestock';
  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain(wild);
  expect(stdout).toContain(restricted);
  expect(stdout).not.toContain(`${wild} - hunt`);
  expect(stdout).not.toContain('Hunt restrictions:');
  expect(stdout).not.toContain('none');
  expect(stdout).not.toContain('lawful');
  expect(stdout).not.toContain('Defense');
});

test.each([
  ['omitted', undefined],
  ['non-array', '[SOL] hunting'],
  ['empty', []],
  ['blank strings', ['', '   ']],
] as const)('get_nearby keeps a creature and omits hunt text when restrictions are %s', (_label, value) => {
  const creature: Record<string, unknown> = {
    creature_id: 'creature-wild-1',
    name: 'Belt-Grazer',
    species: 'belt_grazer',
    role: 'grazer',
    hull: 40,
    max_hull: 40,
  };
  if (value !== undefined) creature.hunt_restrictions = value;
  const stdout = renderNearbyTable('get_nearby', { nearby: [], creatures: [creature] });
  const line = '  Belt-Grazer [creature-wild-1] (belt_grazer) - grazer - hull 40/40';

  expectNearbyFormatterEngaged(stdout);
  expect(stdout.split('\n')).toContain(line);
  expect(stdout).not.toContain('hunt');
  expect(stdout).not.toContain('none');
});

test('subscribe_observation prints the hunt suffix only on the creature that sends it', () => {
  const fixture = structuredClone(subscribeObservationFixture) as {
    creatures: Array<Record<string, unknown>>;
  };
  const branded = fixture.creatures[0];
  if (!branded) throw new Error('expected observation creature');
  fixture.creatures = [
    { ...branded, hunt_restrictions: ['  [SOL] hunting  ', '', '[RNC] livestock'] },
    {
      creature_id: 'creature-wild-2',
      name: 'Belt-Grazer',
      species: 'belt_grazer',
      role: 'grazer',
      hull: 40,
      max_hull: 40,
    },
  ];
  const stdout = renderStructuredResult('subscribe_observation', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain(
    'Pilot-Whale Pod [creature-pilot-whale-7] (pilot_whale) - grazer - hull 80/120 - brand smc, cloudbank-ranch - hunt   [SOL] hunting  , [RNC] livestock',
  );
  expect(stdout).toContain('Belt-Grazer [creature-wild-2] (belt_grazer) - grazer - hull 40/40');
  expect(stdout).not.toContain('Belt-Grazer [creature-wild-2] (belt_grazer) - grazer - hull 40/40 - hunt');
  expect(stdout).not.toContain('Hunt restrictions:');
  expect(stdout).not.toContain('none');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_nearby prints every player row when count matches the array', () => {
  const nearby = Array.from({ length: 11 }, (_, index) => ({ username: `Pilot ${index + 1}` }));
  const stdout = renderNearbyTable('get_nearby', { nearby, count: 11 });

  expect(stdout).toContain('Players (11):');
  expect(stdout.split('\n').some((line) => line.trim() === 'Pilot 11')).toBe(true);
  expect(stdout).not.toContain('... and');
});

test('get_nearby prints offline collapsed for a finite number, including 0, between players and pirates', () => {
  for (const offline_collapsed of [4, 0]) {
    const stdout = renderNearbyTable('get_nearby', {
      nearby: [{ username: 'Marlowe' }],
      count: 1,
      pirates: [{ pirate_id: 'pirate-1', name: 'Raider' }],
      pirate_count: 1,
      offline_collapsed,
    });
    const line = `offline collapsed ${offline_collapsed}`;

    expect(stdout).toContain(line);
    expect(stdout.indexOf('Players (')).toBeLessThan(stdout.indexOf(line));
    expect(stdout.indexOf(line)).toBeLessThan(stdout.indexOf('Pirates ('));
  }
});

test('get_nearby omits offline collapsed when the field is absent or a string', () => {
  const absent = renderNearbyTable('get_nearby', { nearby: [{ username: 'Marlowe' }], count: 1 });
  const stringValue = renderNearbyTable('get_nearby', {
    nearby: [{ username: 'Marlowe' }],
    count: 1,
    offline_collapsed: '4',
  });

  expect(absent).toContain('Marlowe');
  expect(absent).not.toContain('offline collapsed');
  expect(absent).not.toContain('Players visible');
  expect(absent).not.toContain('Not listed');
  expect(stringValue).toContain('Marlowe');
  expect(stringValue).not.toContain('offline collapsed');
});

test('get_nearby prints Players visible after offline collapsed and Not listed for a positive cut', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [{ username: 'Marlowe' }],
    nearby_player_count: 3,
    count: 1,
    offline_collapsed: 0,
    total_players: 8,
    pirates: [{ pirate_id: 'pirate-1', name: 'Raider' }],
    pirate_count: 1,
  });
  const lines = stdout.split('\n');
  const offline = lines.findIndex((line) => line.includes('offline collapsed 0'));
  const visible = lines.findIndex((line) => line.includes('Players visible: 8'));
  const notListed = lines.findIndex((line) => line.includes('Not listed: 7'));
  const pirates = lines.findIndex((line) => line.includes('Pirates ('));

  expect(stdout).toContain('Players (3):');
  expect(stdout).not.toContain('Players (8):');
  expect(stdout).toContain('... and 2 more');
  expect(stdout).not.toContain('50');
  expect(offline).toBeGreaterThan(-1);
  expect(visible).toBe(offline + 1);
  expect(notListed).toBe(visible + 1);
  expect(pirates).toBeGreaterThan(notListed);
});

test('get_nearby prints Players visible for 0 and for a negative integer', () => {
  const zero = renderNearbyTable('get_nearby', {
    nearby: [],
    count: 0,
    offline_collapsed: 0,
    total_players: 0,
  });
  expect(zero).toContain('Players (0):');
  expect(zero).toContain('offline collapsed 0');
  expect(zero).toContain('Players visible: 0');
  expect(zero).not.toContain('Not listed');
  expect(zero.indexOf('offline collapsed 0')).toBeLessThan(zero.indexOf('Players visible: 0'));

  const negative = renderNearbyTable('get_nearby', {
    nearby: [{ username: 'Marlowe' }],
    count: 1,
    offline_collapsed: 0,
    total_players: -3,
  });
  expect(negative).toContain('Players (1):');
  expect(negative).toContain('Players visible: -3');
  expect(negative).not.toContain('Not listed');
});

test('get_nearby omits Not listed when the difference is 0, negative, or an operand is not a finite integer', () => {
  const cases = [
    { total_players: 8, count: 1 },
    { total_players: 8, offline_collapsed: 1 },
    { total_players: 8, count: 1.5, offline_collapsed: 1 },
    { total_players: 8, count: 1, offline_collapsed: '2' },
    { total_players: 5, count: 3, offline_collapsed: 2 },
    { total_players: 2, count: 3, offline_collapsed: 2 },
    { total_players: 8, count: Number.NaN, offline_collapsed: 1 },
    { total_players: 8, count: 1, offline_collapsed: Number.POSITIVE_INFINITY },
    { total_players: 8, count: 4n, offline_collapsed: 1 },
  ];
  for (const extra of cases) {
    const stdout = renderNearbyTable('get_nearby', { nearby: [{ username: 'Marlowe' }], ...extra });
    expect(stdout).toContain(`Players visible: ${extra.total_players}`);
    expect(stdout).not.toContain('Not listed');
    expect(stdout).not.toContain('50');
  }
});

test('get_nearby prints nothing new when total_players is omitted or not a finite integer', () => {
  const omitted = renderNearbyTable('get_nearby', {
    nearby: [{ username: 'Marlowe' }],
    count: 1,
    offline_collapsed: 0,
  });
  expect(omitted).toContain('Players (1):');
  expect(omitted).toContain('offline collapsed 0');
  expect(omitted).not.toContain('Players visible');
  expect(omitted).not.toContain('Not listed');

  for (const total_players of [
    null,
    '12',
    12.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    true,
    12n,
    { n: 12 },
    [12],
  ]) {
    const stdout = renderNearbyTable('get_nearby', {
      nearby: [{ username: 'Marlowe' }],
      count: 1,
      offline_collapsed: 0,
      total_players,
    });
    expect(stdout).toContain('Players (1):');
    expect(stdout).toContain('Marlowe');
    expect(stdout).not.toContain('Players visible');
    expect(stdout).not.toContain('Not listed');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('Infinity');
  }
});

test('subscribe_observation, get_status, and get_system_agents do not print total_players lines', () => {
  const observation = renderNearbyTable('subscribe_observation', {
    nearby: [{ username: 'Marlowe' }],
    count: 1,
    offline_collapsed: 2,
    total_players: 9,
  });
  expect(observation).toContain('Players (1):');
  expect(observation).toContain('offline collapsed 2');
  expect(observation).not.toContain('Players visible');
  expect(observation).not.toContain('Not listed');

  const status = structuredClone(getStatusFixture) as { location: Record<string, unknown>; total_players?: unknown };
  status.total_players = 9;
  status.location.total_players = 9;
  status.location.offline_collapsed = 2;
  const statusOut = renderStructuredResult('get_status', status, options, context).stdout.join('\n');
  expect(statusOut).toContain('offline collapsed 2');
  expect(statusOut).not.toContain('Players visible');
  expect(statusOut).not.toContain('Not listed');

  const agents = cloneSystemAgents();
  agents.total_players = 9;
  const agentsOut = renderSystemAgents(agents);
  expect(agentsOut).toContain('offline collapsed');
  expect(agentsOut).not.toContain('Players visible');
  expect(agentsOut).not.toContain('Not listed');
});

test('get_nearby prints every empire NPC row when the header is the array length', () => {
  const empire_npcs = Array.from({ length: 11 }, (_, index) => ({
    npc_id: `npc-${index + 1}`,
    name: `Patrol ${index + 1}`,
  }));
  const stdout = renderNearbyTable('get_nearby', { nearby: [], empire_npcs });

  expect(stdout).toContain('Empire NPCs (11):');
  expect(stdout.split('\n').some((line) => line.trim() === 'Patrol 11')).toBe(true);
  expect(stdout).not.toContain('... and');
});

test('get_nearby prints an empire-NPC remainder when empire_npc_count exceeds the rows', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    empire_npcs: [{ name: 'Patrol 1' }],
    empire_npc_count: 4,
  });

  expect(stdout).toContain('Empire NPCs (4):');
  expect(stdout).toContain('... and 3 more');
});

test('get_nearby falls back an empire NPC name to npc_id or Unknown', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    empire_npcs: [{ npc_id: 'npc-1', ship_class: 'interceptor' }, { ship_class: 'courier' }],
  });
  const lines = stdout.split('\n');

  expect(lines.find((line) => line.includes('interceptor'))).toBe('  npc-1 (interceptor)');
  expect(lines.find((line) => line.includes('courier'))).toBe('  Unknown (courier)');
});

test('get_location prints every nearby player row when the count matches the array', () => {
  const fixture = structuredClone(getLocationFixture) as { location: Record<string, unknown> };
  fixture.location.nearby_player_count = 11;
  fixture.location.nearby_players = Array.from({ length: 11 }, (_, index) => ({ username: `Pilot ${index + 1}` }));
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Nearby Players (11):');
  expect(stdout.split('\n').some((line) => line.trim() === 'Pilot 11')).toBe(true);
  expect(stdout).not.toContain('... and');
});

test('get_location prints a nearby-player remainder when nearby_player_count exceeds the rows', () => {
  const fixture = structuredClone(getLocationFixture) as { location: Record<string, unknown> };
  fixture.location.nearby_players = [{ username: 'Pilot 1' }];
  fixture.location.nearby_player_count = 6;
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Nearby Players (6):');
  expect(stdout).toContain('... and 5 more');
});

test('get_location prints location.offline_collapsed including 0 before prizes and pirates', () => {
  const positive = structuredClone(getLocationFixture) as { location: Record<string, unknown> };
  positive.location.offline_collapsed = 4;
  const positiveOut = renderStructuredResult('get_location', positive, options, context).stdout.join('\n');
  expect(positiveOut).toContain('offline collapsed 4');
  expect(positiveOut.indexOf('Nearby Players')).toBeLessThan(positiveOut.indexOf('offline collapsed 4'));
  expect(positiveOut.indexOf('offline collapsed 4')).toBeLessThan(positiveOut.indexOf('Nearby Prizes'));
  expect(positiveOut.indexOf('offline collapsed 4')).toBeLessThan(positiveOut.indexOf('Nearby Pirates'));

  const zero = structuredClone(getLocationFixture) as { location: Record<string, unknown> };
  zero.location.offline_collapsed = 0;
  expect(renderStructuredResult('get_location', zero, options, context).stdout.join('\n')).toContain(
    'offline collapsed 0',
  );

  const omitted = structuredClone(getLocationFixture) as { location: Record<string, unknown> };
  delete omitted.location.offline_collapsed;
  expect(renderStructuredResult('get_location', omitted, options, context).stdout.join('\n')).not.toContain(
    'offline collapsed',
  );
});

test('get_location prints offline collapsed when the player section is skipped', () => {
  const fixture = structuredClone(getLocationFixture) as { location: Record<string, unknown> };
  fixture.location.nearby_player_count = 0;
  fixture.location.nearby_players = [];
  fixture.location.offline_collapsed = 2;
  const stdout = renderStructuredResult('get_location', fixture, options, context).stdout.join('\n');

  expect(stdout).not.toContain('Nearby Players');
  expect(stdout).toContain('offline collapsed 2');
  expect(stdout.indexOf('offline collapsed 2')).toBeLessThan(stdout.indexOf('Nearby Prizes'));
  expect(stdout.indexOf('offline collapsed 2')).toBeLessThan(stdout.indexOf('Nearby Pirates'));
});

test('get_status reads location.offline_collapsed and prints every copied nearby player', () => {
  const positive = structuredClone(getStatusFixture) as {
    location: Record<string, unknown>;
    offline_collapsed?: unknown;
    nearby?: unknown;
  };
  positive.location.nearby_players = Array.from({ length: 11 }, (_, index) => ({ username: `Pilot ${index + 1}` }));
  positive.location.offline_collapsed = 4;
  positive.offline_collapsed = 99;
  delete positive.nearby;
  const positiveOut = renderStructuredResult('get_status', positive, options, context).stdout.join('\n');

  expect(positiveOut).toContain('Nearby Players: 11');
  expect(positiveOut).toContain('  - Pilot 11');
  expect(positiveOut).toContain('offline collapsed 4');
  expect(positiveOut).not.toContain('offline collapsed 99');
  expect(positiveOut).not.toContain('... and');
  expect(positiveOut.indexOf('Nearby Players:')).toBeLessThan(positiveOut.indexOf('offline collapsed 4'));
  expect(positiveOut.indexOf('offline collapsed 4')).toBeLessThan(positiveOut.indexOf('Nearby Prizes'));

  const zero = structuredClone(getStatusFixture) as { location: Record<string, unknown>; offline_collapsed?: unknown };
  zero.location.offline_collapsed = 0;
  zero.offline_collapsed = 7;
  const zeroOut = renderStructuredResult('get_status', zero, options, context).stdout.join('\n');
  expect(zeroOut).toContain('offline collapsed 0');
  expect(zeroOut).not.toContain('offline collapsed 7');

  const omitted = structuredClone(getStatusFixture) as { location: Record<string, unknown> };
  delete omitted.location.offline_collapsed;
  const omittedOut = renderStructuredResult('get_status', omitted, options, context).stdout.join('\n');
  expect(omittedOut).toContain('  - Ibis');
  expect(omittedOut).not.toContain('offline collapsed');
});

test('get_state reads location.offline_collapsed and prints every nearby player row', () => {
  const positive = structuredClone(getStatusFixture) as {
    location: Record<string, unknown>;
    offline_collapsed?: unknown;
    nearby?: unknown;
  };
  positive.location.nearby_players = Array.from({ length: 11 }, (_, index) => ({ username: `Pilot ${index + 1}` }));
  positive.location.offline_collapsed = 4;
  positive.offline_collapsed = 99;
  delete positive.nearby;
  const positiveOut = renderStructuredResult('get_state', positive, options, context).stdout.join('\n');

  expect(positiveOut).toContain('Nearby Players (11):');
  expect(positiveOut.split('\n').some((line) => line === '  Pilot 11')).toBe(true);
  expect(positiveOut).not.toContain('  - Pilot 11');
  expect(positiveOut).toContain('offline collapsed 4');
  expect(positiveOut).not.toContain('offline collapsed 99');
  expect(positiveOut).not.toContain('... and');
  expect(positiveOut.indexOf('Nearby Players (11):')).toBeLessThan(positiveOut.indexOf('offline collapsed 4'));
  expect(positiveOut.indexOf('offline collapsed 4')).toBeLessThan(positiveOut.indexOf('Nearby Prizes'));

  const zero = structuredClone(getStatusFixture) as { location: Record<string, unknown>; offline_collapsed?: unknown };
  zero.location.offline_collapsed = 0;
  zero.offline_collapsed = 7;
  const zeroOut = renderStructuredResult('get_state', zero, options, context).stdout.join('\n');
  expect(zeroOut).toContain('offline collapsed 0');
  expect(zeroOut).not.toContain('offline collapsed 7');

  const omitted = structuredClone(getStatusFixture) as { location: Record<string, unknown> };
  delete omitted.location.offline_collapsed;
  const omittedOut = renderStructuredResult('get_state', omitted, options, context).stdout.join('\n');
  expect(omittedOut).toContain('  Ibis (hauler)');
  expect(omittedOut).not.toContain('  - Ibis');
  expect(omittedOut).not.toContain('offline collapsed');
});

test('get_status prints offline collapsed when nearby players are empty and before prizes', () => {
  const fixture = structuredClone(getStatusFixture) as { location: Record<string, unknown> };
  fixture.location.nearby_players = [];
  fixture.location.offline_collapsed = 3;
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('offline collapsed 3');
  expect(stdout).not.toContain('Nearby Players:');
  expect(stdout.indexOf('offline collapsed 3')).toBeLessThan(stdout.indexOf('Nearby Prizes'));
});

test('subscribe_observation prints every nearby row', () => {
  const nearby = Array.from({ length: 11 }, (_, index) => ({ username: `Pilot ${index + 1}` }));
  const stdout = renderNearbyTable('subscribe_observation', { nearby, count: 11 });

  expect(stdout).toContain('Players (11):');
  expect(stdout.split('\n').some((line) => line.trim() === 'Pilot 11')).toBe(true);
  expect(stdout).not.toContain('... and');
});

test('subscribe_observation prints offline collapsed from the snapshot', () => {
  const stdout = renderNearbyTable('subscribe_observation', {
    nearby: [{ username: 'Marlowe' }],
    pirates: [{ pirate_id: 'pirate-1', name: 'Raider' }],
    offline_collapsed: 2,
  });

  expect(stdout).toContain('offline collapsed 2');
  expect(stdout.indexOf('Players (')).toBeLessThan(stdout.indexOf('offline collapsed 2'));
  expect(stdout.indexOf('offline collapsed 2')).toBeLessThan(stdout.indexOf('Pirates ('));
});

test('subscribe_observation prints the full ship_counts map', () => {
  const stdout = renderNearbyTable('subscribe_observation', {
    nearby: [],
    prizes: [{ prize_id: 'prize-1', actor_id: 'actor-1', ship_class: 'frigate', status: 'available' }],
    ship_counts: { sol_earth: 4, sol_belt: 0 },
  });

  expect(stdout).toContain('Ship counts: sol_belt=0, sol_earth=4');
  expect(stdout.indexOf('Prizes')).toBeLessThan(stdout.indexOf('Ship counts:'));
});

test('subscribe_observation prints Ship counts: (cleared) for an empty map', () => {
  const stdout = renderNearbyTable('subscribe_observation', { nearby: [], ship_counts: {} });

  expect(stdout).toContain('Ship counts: (cleared)');
});

test('subscribe_observation omits Ship counts when ship_counts is absent', () => {
  const stdout = renderNearbyTable('subscribe_observation', { nearby: [] });

  expect(stdout).not.toContain('Ship counts');
});

test('get_nearby does not print a planted ship_counts object', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    ship_counts: { sol_earth: 4, sol_belt: 0 },
  });

  expect(stdout).toContain('=== Nearby ===');
  expect(stdout).not.toContain('Ship counts');
  expect(stdout).not.toContain('sol_earth=4');
  expect(stdout).not.toContain('sol_belt=0');
});

function renderArrival(command: 'travel' | 'jump', payload: Record<string, unknown>): string {
  const rendered = renderStructuredResult(command, payload, options, context);
  expect(rendered.success).toBe(true);
  expect(rendered.stderr).toEqual([]);
  return rendered.stdout.join('\n');
}

const schemaJumpDetails = {
  action: 'jumped',
  system: 'Procyon',
  system_id: 'procyon',
  from_system: 'sol',
  navigation_xp: 1,
};

test('location snapshot prints Hazard from poi_hazard and omits a partial key', () => {
  const location = {
    system_id: 'sol',
    system_name: 'Sol',
    poi_id: 'sol_belt',
    poi_name: 'Belt',
    poi_type: 'asteroid',
    docked_at: 'belt_outpost',
    poi_hazard: { type: 'ion_storm', severity: 1 },
  };
  const located = renderStructuredResult('get_location', { location }, options, context).stdout.join('\n');
  expect(located).toContain('POI: Belt (asteroid)');
  expect(located).toContain('Hazard: ion_storm 1');
  expect(located.indexOf('POI: Belt (asteroid)')).toBeLessThan(located.indexOf('Hazard: ion_storm 1'));
  expect(located.indexOf('Hazard: ion_storm 1')).toBeLessThan(located.indexOf('Docked at:'));
  expect(located).not.toContain('low');
  expect(located).not.toContain('shield');
  expect(located).not.toContain('=== Response ===');

  const stated = renderStructuredResult('get_state', { location }, options, context).stdout.join('\n');
  expect(stated).toContain('=== Location ===');
  expect(stated).toContain('Hazard: ion_storm 1');

  const status = renderStructuredResult(
    'get_status',
    { player: { username: 'Ada' }, location },
    options,
    context,
  ).stdout.join('\n');
  expect(status).toContain('Location:');
  expect(status).not.toContain('Hazard:');

  for (const poi_hazard of [undefined, null, { type: 'radiation' }, { severity: 0 }, 'ion_storm']) {
    const stdout = renderStructuredResult(
      'get_location',
      { location: { ...location, poi_hazard } },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).not.toContain('Hazard:');
    expect(stdout).toContain('POI: Belt (asteroid)');
  }

  const zero = renderStructuredResult(
    'get_location',
    { location: { ...location, poi_hazard: { type: 'radiation', severity: 0 } } },
    options,
    context,
  ).stdout.join('\n');
  expect(zero).toContain('Hazard: radiation 0');
});

test('location snapshot prints a finite frontier_tier as sent and skips an omitted key', () => {
  const location = {
    system_id: 'veil',
    system_name: 'Veil',
    empire: 'None',
    poi_id: 'veil_belt',
    poi_name: 'Belt',
    poi_type: 'asteroid',
    frontier_tier: 1,
  };
  const located = renderStructuredResult('get_location', { location }, options, context).stdout.join('\n');
  expect(located).toContain('System: Veil (veil)');
  expect(located).toContain('Frontier tier: 1');
  expect(located.indexOf('System: Veil (veil)')).toBeLessThan(located.indexOf('Frontier tier: 1'));
  expect(located.indexOf('Frontier tier: 1')).toBeLessThan(located.indexOf('Empire:'));
  expect(located).not.toContain('near');
  expect(located).not.toContain('deep');
  expect(located).not.toContain('=== Response ===');

  const stated = renderStructuredResult(
    'get_state',
    { location: { ...location, frontier_tier: 0 } },
    options,
    context,
  ).stdout.join('\n');
  expect(stated).toContain('=== Location ===');
  expect(stated).toContain('Frontier tier: 0');

  const status = renderStructuredResult(
    'get_status',
    { player: { username: 'Ada' }, location },
    options,
    context,
  ).stdout.join('\n');
  expect(status).toContain('Location:');
  expect(status).not.toContain('Frontier tier:');

  for (const frontier_tier of [undefined, null, '2', Number.NaN, Number.POSITIVE_INFINITY]) {
    const stdout = renderStructuredResult(
      'get_location',
      { location: { ...location, frontier_tier } },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).toContain('System: Veil (veil)');
    expect(stdout).not.toContain('Frontier tier:');
  }
});

test('travel arrival prints every online player, the truncated line, and offline collapsed', () => {
  const players = Array.from({ length: 11 }, (_, index) => ({
    username: `Pilot-${String(index + 1).padStart(2, '0')}`,
  }));
  const stdout = renderArrival('travel', {
    details: {
      action: 'travel',
      poi: 'Earth',
      poi_id: 'sol_earth',
      online_players: players,
      online_players_count: 11,
      online_players_truncated: true,
      offline_collapsed: 3,
    },
  });

  expect(stdout).toContain('Arrived at');
  expect(stdout).toContain('Players here (11):');
  for (const player of players) expect(stdout).toContain(`  ${player.username}`);
  expect(stdout).toContain('  ... and more');
  expect(stdout).toContain('offline collapsed 3');
  expect(stdout.indexOf('  Pilot-11')).toBeLessThan(stdout.indexOf('  ... and more'));
  expect(stdout.indexOf('  ... and more')).toBeLessThan(stdout.indexOf('offline collapsed 3'));
});

test('arrival omits the offline line when offline_collapsed is absent', () => {
  const stdout = renderArrival('travel', {
    details: {
      action: 'travel',
      poi: 'Earth',
      poi_id: 'sol_earth',
      online_players: [{ username: 'Ibis' }],
      online_players_count: 1,
    },
  });

  expect(stdout).toContain('Arrived at Earth');
  expect(stdout).toContain('Players here (1):');
  expect(stdout).toContain('  Ibis');
  expect(stdout).not.toContain('offline collapsed');
});

test('arrival prints offline collapsed 0 after an empty player list', () => {
  const stdout = renderArrival('travel', {
    details: {
      action: 'travel',
      poi: 'Earth',
      poi_id: 'sol_earth',
      online_players: [],
      online_players_count: 0,
      offline_collapsed: 0,
    },
  });

  expect(stdout).toContain('Arrived at Earth');
  expect(stdout).toContain('(No other players here)');
  expect(stdout).toContain('offline collapsed 0');
  expect(stdout.indexOf('(No other players here)')).toBeLessThan(stdout.indexOf('offline collapsed 0'));
  expect(stdout).not.toContain('Players here');
});

test('enveloped jump prints location players and not location offline_collapsed', () => {
  const stdout = renderArrival('jump', {
    details: schemaJumpDetails,
    location: {
      poi_id: 'procyon_a',
      poi_name: 'Procyon A',
      nearby_players: [{ username: 'Ibis' }],
      nearby_player_count: 1,
      offline_collapsed: 4,
    },
  });

  expect(stdout).toContain('Arrived at Procyon A');
  expect(stdout).toContain('Players here (1):');
  expect(stdout).toContain('  Ibis');
  expect(stdout).not.toContain('offline collapsed');
  expect(stdout).not.toContain('=== Jumped ===');
});

test('flat jump without online_players falls through to Jumped', () => {
  const stdout = renderArrival('jump', schemaJumpDetails);

  expect(stdout).toContain('=== Jumped ===');
  expect(stdout).not.toContain('Players here');
  expect(stdout).not.toContain('offline collapsed');
});

test('jump prints claims, the etag, and local laws without poi_id or online_players', () => {
  const laws = {
    claims: [null, 'skip', { faction_name: 'Red Nebula', faction_tag: 'RNC', faction_id: 'fac_z', control: 0 }],
    local_laws_etag: 'none',
    local_laws: [
      {
        faction_tag: 'HAUL',
        faction_id: 'fac_haul',
        right: 'entry',
        laws: [{ type: 'entry', fine: 0 }],
        scheduled: [],
      },
    ],
  };
  const flat = renderArrival('jump', {
    ...schemaJumpDetails,
    ...laws,
    mines: [{ mine_type: 'scrap_mine', count: 1, yours: 0 }],
  });
  expect(flat).toContain('=== Jumped ===');
  expect(flat).not.toContain('Arrived at');
  expect(flat.indexOf('Claims:')).toBeLessThan(flat.indexOf('Local laws etag: none'));
  expect(flat.indexOf('Local laws etag: none')).toBeLessThan(flat.indexOf('Local laws:'));
  expect(flat.indexOf('Local laws:')).toBeLessThan(flat.indexOf('=== Mines ==='));
  expect(flat).toContain('Faction: Red Nebula, Tag: RNC, ID: fac_z, Control: 0');
  expect(flat).toContain('Right: entry');
  expect(flat).toContain('Type: entry, Fine: 0');
  expect(flat).not.toContain('unclaimed');
  expect(flat).not.toContain('Local Laws Etag');
  expect(flat).not.toContain('item(s)');
  expect(flat).not.toContain('skip');

  const arrived = renderArrival('jump', {
    details: {
      ...schemaJumpDetails,
      ...laws,
      poi: 'Procyon A',
      poi_id: 'procyon_a',
      online_players: [],
    },
    location: {
      claims: [{ faction_name: 'Location Claim', faction_id: 'loc' }],
      local_laws: [{ faction_tag: 'LOC', right: 'murder', laws: [{ type: 'murder' }], scheduled: [] }],
      local_laws_etag: 'from-location',
      poi_id: 'other',
      poi_name: 'Other',
      nearby_players: [{ username: 'Ibis' }],
    },
  });
  expect(arrived).toContain('Arrived at Procyon A');
  expect(arrived).not.toContain('=== Jumped ===');
  expect(arrived.indexOf('(No other players here)')).toBeLessThan(arrived.indexOf('Claims:'));
  expect(arrived).toContain('Faction: Red Nebula');
  expect(arrived).toContain('Local laws etag: none');
  expect(arrived).not.toContain('Location Claim');
  expect(arrived).not.toContain('from-location');
  expect(arrived).not.toContain('Tag: LOC');
  expect(arrived).not.toContain('Type: murder');

  const copied = renderArrival('jump', {
    details: schemaJumpDetails,
    location: {
      claims: [{ faction_name: 'Location Claim', faction_id: 'loc' }],
      local_laws: [{ faction_tag: 'LOC', right: '', laws: [{ type: 'piracy' }], scheduled: [] }],
      local_laws_etag: 'from-location',
      poi_id: 'procyon_a',
      poi_name: 'Procyon A',
      nearby_players: [],
    },
  });
  expect(copied).toContain('Arrived at Procyon A');
  expect(copied).not.toContain('Claims:');
  expect(copied).not.toContain('Local laws');
  expect(copied).not.toContain('Location Claim');
  expect(copied).not.toContain('from-location');

  const travel = renderArrival('travel', {
    details: {
      action: 'travel',
      poi: 'Earth',
      poi_id: 'sol_earth',
      online_players: [],
      ...laws,
    },
  });
  expect(travel).toContain('Arrived at Earth');
  expect(travel).not.toContain('Claims:');
  expect(travel).not.toContain('Local laws');
  expect(travel).not.toContain('Red Nebula');
  expect(travel).not.toContain('HAUL');

  const travelFlat = renderArrival('travel', {
    action: 'arrived',
    poi: 'Earth',
    message: 'Arrived.',
    ...laws,
  });
  expect(travelFlat).toContain('=== Arrived ===');
  expect(travelFlat).not.toContain('Claims:');
  expect(travelFlat).not.toContain('Local laws');
  expect(travelFlat).not.toContain('Red Nebula');
  expect(travelFlat).not.toContain('=== Response ===');

  const omitted = renderArrival('jump', schemaJumpDetails);
  expect(omitted).toContain('=== Jumped ===');
  expect(omitted).not.toContain('Claims:');
  expect(omitted).not.toContain('Local laws');

  for (const local_laws_etag of ['', '   ', 1, null, false] as const) {
    const stdout = renderArrival('jump', { ...schemaJumpDetails, local_laws_etag, claims: [], local_laws: [] });
    expect(stdout).toContain('=== Jumped ===');
    expect(stdout).not.toContain('Local laws etag');
    expect(stdout).not.toContain('Claims:');
    expect(stdout).not.toContain('Local laws:');
  }
  const nonObjects = renderArrival('jump', {
    ...schemaJumpDetails,
    claims: [null, 'skip'],
    local_laws: ['nope'],
  });
  expect(nonObjects).not.toContain('Claims:');
  expect(nonObjects).not.toContain('Local laws:');
  expect(nonObjects).not.toContain('skip');

  const etagOnly = renderArrival('jump', { ...schemaJumpDetails, local_laws_etag: '  none  ' });
  expect(etagOnly).toContain('Local laws etag:   none  ');
  expect(etagOnly).not.toContain('Claims:');
  expect(etagOnly).not.toContain('Local laws:');
  expect(etagOnly).not.toContain('unclaimed');

  const payload = { ...schemaJumpDetails, ...laws };
  const json = renderStructuredResult('jump', payload, { ...options, format: 'json' }, context).stdout.join('\n');
  expect(json).toContain('"local_laws_etag": "none"');
  expect(json).not.toContain('Local laws etag:');
  expect(json).not.toContain('Claims:');
  const yaml = renderStructuredResult('jump', payload, { ...options, format: 'yaml' }, context).stdout.join('\n');
  expect(yaml).toContain('local_laws_etag:');
  expect(yaml).not.toContain('Local laws etag:');
  const compact = renderStructuredResult('jump', payload, { ...options, compact: true }, context).stdout.join('\n');
  expect(compact).toContain('"local_laws_etag":"none"');
  expect(compact).not.toContain('Local laws etag:');
});

test('enveloped jump without nearby_players falls through to Jumped', () => {
  const stdout = renderArrival('jump', {
    details: schemaJumpDetails,
    location: {
      poi_id: 'procyon_a',
      poi_name: 'Procyon A',
    },
  });

  expect(stdout).toContain('=== Jumped ===');
  expect(stdout).not.toContain('Players here');
  expect(stdout).not.toContain('offline collapsed');
});

test('travel arrival prints details.unknown_signature and ignores the location sibling', () => {
  const details = {
    action: 'travel',
    poi: 'Earth',
    poi_id: 'sol_earth',
    online_players: [{ username: 'Ibis' }],
    online_players_count: 1,
  };
  const printed = renderArrival('travel', {
    details: { ...details, unknown_signature: true },
    location: { unknown_signature: false, poi_id: 'sol_belt', poi_name: 'Belt' },
  });
  const arrived = printed.indexOf('Arrived at Earth');
  const hint = printed.indexOf(UNKNOWN_SIGNATURE_LINE);
  const players = printed.indexOf('Players here (1):');
  expect(arrived).toBeGreaterThan(-1);
  expect(hint).toBeGreaterThan(arrived);
  expect(players).toBeGreaterThan(hint);
  expect(printed).not.toContain('Run: scan');
  expect(printed).not.toContain('Unknown Signature:');

  for (const unknown_signature of [false, null, 'true', 1] as const) {
    const stdout = renderArrival('travel', {
      details: { ...details, unknown_signature },
      location: {
        unknown_signature: true,
        system_id: 'sol',
        poi_id: 'sol_earth',
        poi_name: 'Earth',
        nearby_players: [{ username: 'Ibis' }],
      },
    });
    expect(stdout).toContain('Arrived at Earth');
    expect(stdout).not.toContain(UNKNOWN_SIGNATURE_LINE);
    expect(stdout).not.toContain('Run: scan');
  }

  const omitted = renderArrival('travel', {
    details,
    location: {
      unknown_signature: true,
      system_id: 'sol',
      poi_id: 'sol_earth',
      poi_name: 'Earth',
      nearby_players: [{ username: 'Ibis' }],
    },
  });
  expect(omitted).toContain('Arrived at Earth');
  expect(omitted).not.toContain(UNKNOWN_SIGNATURE_LINE);
});

test('schema jump and pathfinder bodies do not print an unknown signature line', () => {
  const jump = renderArrival('jump', {
    details: { ...schemaJumpDetails, unknown_signature: true },
  });
  expect(jump).toContain('=== Jumped ===');
  expect(jump).not.toContain('Arrived at');
  expect(jump).not.toContain(UNKNOWN_SIGNATURE_LINE);

  const pathfinder = renderArrival('jump', {
    details: {
      action: 'pathfinder_jump',
      bearing: 90,
      message: 'Bearing set.',
      origin_x: 1,
      origin_y: 2,
      auto_docked: false,
      auto_undocked: false,
      unknown_signature: true,
    },
  });
  expect(pathfinder).toContain('=== Pathfinder Jump ===');
  expect(pathfinder).not.toContain('Arrived at');
  expect(pathfinder).not.toContain(UNKNOWN_SIGNATURE_LINE);

  const locationOnly = renderArrival('jump', {
    details: schemaJumpDetails,
    location: {
      poi_id: 'procyon_a',
      poi_name: 'Procyon A',
      nearby_players: [{ username: 'Ibis' }],
      unknown_signature: true,
    },
  });
  expect(locationOnly).toContain('Arrived at Procyon A');
  expect(locationOnly).not.toContain(UNKNOWN_SIGNATURE_LINE);
});

test('travel and jump arrival lines print poi_hazard and ignore a partial object', () => {
  const travel = renderArrival('travel', {
    details: {
      action: 'travel',
      poi: 'Earth',
      poi_id: 'sol_earth',
      online_players: [],
      poi_hazard: { type: 'tidal_shear', severity: 3 },
    },
  });
  expect(travel.indexOf('Arrived at Earth')).toBeLessThan(travel.indexOf('Hazard: tidal_shear 3'));
  expect(travel.indexOf('Hazard: tidal_shear 3')).toBeLessThan(travel.indexOf('(No other players here)'));
  expect(travel).not.toContain('moderate');
  expect(travel).not.toContain('8%');
  expect(travel).not.toContain('[object Object]');

  const fromLocation = renderArrival('jump', {
    details: schemaJumpDetails,
    location: {
      poi_id: 'procyon_a',
      poi_name: 'Procyon A',
      nearby_players: [{ username: 'Ibis' }],
      poi_hazard: { type: 'debris', severity: 2 },
    },
  });
  expect(fromLocation).toContain('Arrived at Procyon A');
  expect(fromLocation).toContain('Hazard: debris 2');
  expect(fromLocation).not.toContain('=== Jumped ===');

  const detailsWin = renderArrival('jump', {
    details: {
      ...schemaJumpDetails,
      poi: 'Procyon A',
      poi_id: 'procyon_a',
      online_players: [],
      poi_hazard: { type: 'radiation', severity: 4 },
    },
    location: {
      poi_hazard: { type: 'debris', severity: 1 },
      nearby_players: [],
    },
  });
  expect(detailsWin).toContain('Hazard: radiation 4');
  expect(detailsWin).not.toContain('Hazard: debris 1');

  const scalar = renderArrival('jump', {
    details: { ...schemaJumpDetails, poi_hazard: { type: 'ion_storm', severity: 1 } },
  });
  expect(scalar).toContain('=== Jumped ===');
  expect(scalar).toContain('Hazard: ion_storm 1');
  expect(scalar).not.toContain('=== Response ===');
  expect(scalar).not.toContain('[object Object]');
  expect(scalar.indexOf('=== Jumped ===')).toBeLessThan(scalar.indexOf('Hazard: ion_storm 1'));

  const partial = renderArrival('jump', {
    details: { ...schemaJumpDetails, poi_hazard: { type: 'debris' } },
  });
  expect(partial).toContain('=== Jumped ===');
  expect(partial).not.toContain('Hazard:');
  expect(partial).not.toContain('[object Object]');

  const omitted = renderArrival('travel', {
    details: {
      action: 'travel',
      poi: 'Earth',
      poi_id: 'sol_earth',
      online_players: [{ username: 'Ibis' }],
    },
  });
  expect(omitted).toContain('Arrived at Earth');
  expect(omitted).not.toContain('Hazard:');
});

test('a jump body that already matches arrival prints details.unknown_signature', () => {
  const fixture = structuredClone(jumpFixture) as { details: Record<string, unknown> };
  fixture.details.unknown_signature = true;
  const stdout = renderArrival('jump', fixture);

  expect(stdout.indexOf('Arrived at Procyon A')).toBeGreaterThan(-1);
  expect(stdout.indexOf('Arrived at Procyon A')).toBeLessThan(stdout.indexOf(UNKNOWN_SIGNATURE_LINE));
  expect(stdout.indexOf(UNKNOWN_SIGNATURE_LINE)).toBeLessThan(stdout.indexOf('(No other players here)'));
  expect(stdout).not.toContain('Run: scan');
});

function renderCompleteMission(fixture: Record<string, unknown>): string {
  return renderStructuredResult('mission_complete', fixture, options, context).stdout.join('\n');
}

test('complete_mission omits Debt repaid when debt_repaid is 0, 0n, or absent', () => {
  const base = {
    mission_id: 'mission-delivery-1',
    title: 'Food Delivery',
    credits_earned: 2500,
    message: 'Mission complete. Rewards claimed.',
  };
  for (const fixture of [base, { ...base, debt_repaid: 0 }, { ...base, debt_repaid: 0n }]) {
    const stdout = renderCompleteMission(fixture);
    expect(stdout).toContain('Credits earned: 2,500');
    expect(stdout).not.toContain('Debt repaid');
    expect(stdout).not.toContain('Fixer:');
  }
});

test('complete_mission prints community percent 0', () => {
  const stdout = renderCompleteMission({
    mission_id: 'mission-delivery-1',
    title: 'Food Delivery',
    credits_earned: 2500,
    message: 'Mission complete. Rewards claimed.',
    community_percent: 0,
  });
  expect(stdout).toContain('Community: 0%');
});

test('complete_mission prints non-zero debt repaid without changing Credits earned', () => {
  const stdout = renderCompleteMission({
    mission_id: 'mission-rest',
    title: 'Settle Tab',
    credits_earned: 0,
    debt_repaid: 400,
    items_received: { repair_patch: 1 },
    message: 'Mission complete.',
    fixer: { debt: 1600, allowance: 5000, exposure: 1600, available: 3400 },
  });
  const creditsAt = stdout.indexOf('Credits earned: 0');
  const repaidAt = stdout.indexOf('Debt repaid: 400');
  const itemsAt = stdout.indexOf('Items received:');
  const messageAt = stdout.indexOf('Mission complete.');
  const fixerAt = stdout.indexOf('Fixer:');
  expect(creditsAt).toBeGreaterThanOrEqual(0);
  expect(creditsAt).toBeLessThan(repaidAt);
  expect(repaidAt).toBeLessThan(itemsAt);
  expect(itemsAt).toBeLessThan(messageAt);
  expect(messageAt).toBeLessThan(fixerAt);
  expect(stdout).toContain('Debt: 1,600');
  expect(stdout).not.toContain('Credits earned: 400');
  expect(stdout).not.toContain('Credits earned: 1,600');
});

test('complete_mission groups a large debt repaid and still prints it when credits are omitted', () => {
  const grouped = renderCompleteMission({
    mission_id: 'mission-rest',
    title: 'Settle Tab',
    credits_earned: 2500,
    debt_repaid: 1200,
    message: 'Mission complete.',
  });
  expect(grouped).toContain('Credits earned: 2,500');
  expect(grouped).toContain('Debt repaid: 1,200');
  expect(grouped).not.toContain('Fixer:');

  const identityOnly = renderCompleteMission({
    mission_id: 'mission-rest',
    title: 'Settle Tab',
    message: 'Mission complete.',
    debt_repaid: 400n,
  });
  expect(identityOnly).not.toContain('Credits earned');
  expect(identityOnly).toContain('Debt repaid: 400');
});

test('complete_mission ignores a non-numeric debt_repaid and prints a negative amount as sent', () => {
  const ignored = renderCompleteMission({
    mission_id: 'mission-rest',
    title: 'Settle Tab',
    credits_earned: 10,
    debt_repaid: '400',
    message: 'Mission complete.',
  });
  expect(ignored).toContain('Credits earned: 10');
  expect(ignored).not.toContain('Debt repaid');

  const negative = renderCompleteMission({
    mission_id: 'mission-rest',
    title: 'Settle Tab',
    credits_earned: 10,
    debt_repaid: -50,
    message: 'Mission complete.',
  });
  expect(negative).toContain('Credits earned: 10');
  expect(negative).toContain('Debt repaid: -50');
});

test('complete_mission prints details.fixer once and does not repeat an envelope account', () => {
  const stdout = renderCompleteMission({
    details: {
      mission_id: 'mission-rest',
      title: 'Settle Tab',
      credits_earned: 0,
      debt_repaid: 400,
      message: 'Mission complete.',
      fixer: { debt: 1600, allowance: 5000, exposure: 1600, available: 3400 },
    },
    missions: {
      active: [{ mission_id: 'mission-other', title: 'Other', type: 'courier' }],
      max_missions: 5,
      fixer: { debt: 9, allowance: 2500, exposure: 9, available: 2491 },
    },
  });
  expect(stdout).toContain('=== Mission Complete: Settle Tab ===');
  expect(stdout).toContain('=== Active Missions ===');
  expect(stdout.split('Fixer:').length - 1).toBe(1);
  expect(stdout).toContain('Debt: 1,600');
  expect(stdout).not.toContain('Debt: 9');
  expect(stdout.indexOf('=== Mission Complete:')).toBeLessThan(stdout.indexOf('=== Active Missions ==='));
  expect(stdout.indexOf('Fixer:')).toBeLessThan(stdout.indexOf('=== Active Missions ==='));
});

test('get_location prints a nearby NPC count and not empire NPC rows', () => {
  const stdout = renderStructuredResult(
    'get_location',
    structuredClone(getLocationFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Nearby NPCs: 1');
  expect(stdout).not.toContain('Nearby Empire NPCs');
  expect(stdout).not.toContain('Patrol');
});

test('get_state prints none for empty lists and stays quiet when those keys are absent', () => {
  const present = structuredClone(getStatusFixture) as Record<string, unknown>;
  present.modules = [];
  present.cargo = [];
  present.skills = {};
  present.missions = { active: [], max_missions: 3 };
  const presentOut = renderStructuredResult('get_state', present, options, context).stdout.join('\n');

  for (const heading of ['=== Modules ===', '=== Cargo ===', '=== Your Skills ===', '=== Active Missions ===']) {
    expect(presentOut).toContain(heading);
  }
  expect(presentOut.split('\n').filter((line) => line === 'none')).toHaveLength(4);
  expect(presentOut).toContain('missions 0/3');
  expect(presentOut).not.toContain('(None)');
  expect(presentOut).not.toContain('Cargo (0):');

  delete present.modules;
  delete present.cargo;
  delete present.skills;
  delete present.missions;
  const absentOut = renderStructuredResult('get_state', present, options, context).stdout.join('\n');
  for (const heading of ['=== Modules ===', '=== Cargo ===', '=== Your Skills ===', '=== Active Missions ===']) {
    expect(absentOut).not.toContain(heading);
  }
  expect(absentOut.split('\n').filter((line) => line === 'none')).toHaveLength(0);
  expect(absentOut).toContain('Queue: empty');
});

test('get_state prints empire NPC rows and combat only for the fighting contact', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');
  const warden = stdout.split('\n').find((line) => line.includes('Warden'));
  const clerk = stdout.split('\n').find((line) => line.includes('Clerk'));

  expect(stdout).toContain('Nearby Empire NPCs (2):');
  expect(stdout).not.toContain('Nearby NPCs:');
  expect(warden).toBe('  Warden [npc-1] (Aegis / enforcer) - patrol - solarian - in combat');
  expect(clerk).toBe('  Clerk [npc-2] (Quill / courier) - customs - solarian');
  expect(clerk).not.toContain('in combat');
});

test('get_state prints an empire-NPC remainder when nearby_empire_npc_count exceeds the rows', () => {
  const fixture = structuredClone(getStateSnapshotFixture) as {
    location: { nearby_empire_npcs: unknown[]; nearby_empire_npc_count: number };
  };
  const rows = fixture.location.nearby_empire_npcs.length;
  fixture.location.nearby_empire_npc_count = rows + 4;
  const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain(`Nearby Empire NPCs (${rows + 4}):`);
  expect(stdout).toContain('... and 4 more');
});

test('get_state prints one ship token when empire NPC ship name and class match', () => {
  const fixture = structuredClone(getStateSnapshotFixture) as {
    location: { nearby_empire_npcs: Array<Record<string, unknown>> };
  };
  const npc = fixture.location.nearby_empire_npcs[0];
  if (!npc) throw new Error('expected empire npc');
  npc.ship_name = 'Aegis';
  npc.ship_class = 'Aegis';
  const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('(Aegis)');
  expect(stdout).not.toContain('(Aegis / Aegis)');
});

test('get_state with empty details still prints the envelope player', () => {
  const stdout = renderStructuredResult(
    'get_state',
    { ...structuredClone(getStatusFixture), details: {} },
    options,
    context,
  ).stdout.join('\n');
  const username = stdout.split('\n').find((line) => line.startsWith('Username:'));

  expect(username).toContain('Marlowe');
  expect(stdout).toContain('=== Player Status ===');
  expect(stdout).toContain('Docked at: earth_station');
  expect(stdout).not.toContain('=== Details ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_state prints non-empty details without replacing the envelope player', () => {
  const stdout = renderStructuredResult(
    'get_state',
    { ...structuredClone(getStatusFixture), details: { player: { username: 'OtherPilot' }, note: 'kept' } },
    options,
    context,
  ).stdout.join('\n');
  const username = stdout.split('\n').find((line) => line.startsWith('Username:'));

  expect(username).toContain('Marlowe');
  expect(username).not.toContain('OtherPilot');
  expect(stdout).toContain('=== Details ===');
  expect(stdout).toContain('OtherPilot');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_state without a player does not fall through to the short status view', () => {
  const stdout = renderStructuredResult('get_state', { version: 'v2' }, options, context).stdout.join('\n');

  expect(stdout).not.toContain('=== Player Status ===');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).toContain('Version: v2');
  expect(stdout).toContain('Queue: empty');
  expect(stdout).toContain('Ship:');
});

test('get_state prints Ship: (none) when ship and riding are absent', () => {
  const stdout = renderStructuredResult('get_state', { version: 'v2' }, options, context).stdout.join('\n');

  expect(stdout).toContain('Ship: (none)');
  expect(stdout).not.toContain('Riding aboard:');
});

test('get_state prints the escape-pod warning when ship.class_id is escape_pod', () => {
  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  fixture.ship.class_id = 'escape_pod';
  const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('WARNING: You are in an Escape Pod!');
});

test('get_state prints [CLOAKED] when player.is_cloaked is true and omits it when false', () => {
  const cloaked = structuredClone(getStateSnapshotFixture) as { player: Record<string, unknown> };
  cloaked.player.is_cloaked = true;
  const cloakedOut = renderStructuredResult('get_state', cloaked, options, context).stdout.join('\n');
  expect(cloakedOut).toContain('[CLOAKED]');

  const visible = structuredClone(getStateSnapshotFixture) as { player: Record<string, unknown> };
  visible.player.is_cloaked = false;
  const visibleOut = renderStructuredResult('get_state', visible, options, context).stdout.join('\n');
  expect(visibleOut).not.toContain('[CLOAKED]');
});

test('get_state omits Empire when player.empire is an empty string', () => {
  const stdout = renderStructuredResult(
    'get_state',
    { player: { username: 'Marlowe', empire: '' } },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Username:');
  expect(stdout).not.toContain('Empire:');
});

test('get_state prints slot counts when only defense_slots is set', () => {
  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  fixture.ship.defense_slots = 1;
  const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Slots: 0 weapon, 1 defense, 0 utility');
});

test('get_state prints grouped State credits only when they differ from the player', () => {
  const duplicate = renderStructuredResult(
    'get_state',
    { ...structuredClone(getStatusFixture), credits: 4242 },
    options,
    context,
  ).stdout.join('\n');
  expect(duplicate).toContain('Credits: 4242');
  expect(duplicate).not.toContain('State credits:');

  const drifted = structuredClone(getStatusFixture) as Record<string, unknown>;
  drifted.credits = 9000;
  const driftedOut = renderStructuredResult('get_state', drifted, options, context).stdout.join('\n');
  expect(driftedOut).toContain('Credits: 4242');
  expect(driftedOut).toContain('State credits: 9,000');
  expect(driftedOut.indexOf('State credits: 9,000')).toBeGreaterThan(driftedOut.indexOf('Credits: 4242'));

  const topOnly = renderStructuredResult('get_state', { credits: 9000 }, options, context).stdout.join('\n');
  expect(topOnly).toContain('State credits: 9,000');
  expect(topOnly).not.toContain('=== Player Status ===');
  expect(topOnly).not.toContain('=== Response ===');
});

test('get_state record player.credits omits the Credits line', () => {
  const stdout = renderStructuredResult(
    'get_state',
    { player: { username: 'Marlowe', credits: { amount: 4242 } } },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Username:');
  expect(stdout).not.toContain('Credits:');
});

test('get_state prints an empty queue when has_pending is false', () => {
  const stdout = renderStructuredResult(
    'get_state',
    { ...structuredClone(getStatusFixture), queue: { has_pending: false } },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Queue ===');
  expect(stdout).toContain('Queue: empty');
  expect(stdout).not.toContain('1 action pending');
});

test('get_state snapshot covers every V2GameState property except duplicate credits and get_player account_logins', () => {
  const spec = JSON.parse(readFileSync(join(import.meta.dir, '../../spacemolt-docs/openapi.json'), 'utf8')) as {
    components: { schemas: { V2GameState: { properties: Record<string, unknown> } } };
  };
  const properties = spec.components.schemas.V2GameState.properties;
  const skippedTopLevelKeys = ['account_logins', 'credits'] as const;
  const markers: Record<string, string> = {
    bay_capacity: 'Carrier bay: 1/2',
    bay_used: 'Carrier bay: 1/2',
    cargo: '=== Cargo ===',
    carried_ships: '=== Carried Ships ===',
    details: '=== Details ===',
    drone_bay: '=== Drone Bay ===',
    hints: '=== Hints ===',
    location: '=== Location ===',
    message: 'State snapshot ready',
    missions: '=== Active Missions ===',
    modules: '=== Modules ===',
    player: 'Username:',
    prize_recoveries: '=== Prize recoveries ===',
    queue: '=== Queue ===',
    riding: 'Riding aboard:',
    ship: '=== Ship:',
    skills: '=== Your Skills ===',
    version: 'Version:',
  };
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');

  expect([...skippedTopLevelKeys]).toEqual(['account_logins', 'credits']);
  for (const key of Object.keys(properties)) {
    expect(getStateSnapshotFixture).toHaveProperty(key);
    if (key === 'credits') {
      expect(getStateSnapshotFixture.credits).toBe(getStateSnapshotFixture.player.credits);
      expect(stdout).not.toContain('State credits:');
      continue;
    }
    // Gameserver 0.858.0. OpenAPI says this field is get_player only.
    if (key === 'account_logins') {
      expect(stdout).not.toContain('=== Account Logins ===');
      continue;
    }
    expect(markers[key], key).toBeTruthy();
    expect(stdout, key).toContain(markers[key] ?? '');
  }
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('[object Object]');
  expect(stdout).toContain('damage 12, reach 2, shield_bonus 0');
  expect(stdout).not.toContain('Pulse Laser III (module-2)');
  expect(stdout.split('module-2').length - 1).toBe(1);
  expect(stdout).toContain('Debt: 2,000');
  expect(stdout).toContain('Ships Destroyed');
  expect(stdout).toContain('mission 40');
  expect(stdout).toContain('Arena trials: trial_alpha ×2');
  expect(stdout).toContain('Queue: 1 action pending');
  expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
  expect(stdout.split('Credits: 4242').length - 1).toBe(1);
});

test('get_state prints Berths when ship.berths is populated', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Berths: Economy: 2/4 free');
});

test('get_state prints the riding ship id', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain("Riding aboard: Ibis's ship (carrier-ship-1)");
});

test('get_state omits the riding ship id when ship_id is absent', () => {
  const fixture = structuredClone(getStateSnapshotFixture) as { riding: Record<string, unknown> };
  delete fixture.riding.ship_id;
  const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.includes('Riding aboard:'));
  expect(line?.trim()).toBe("Riding aboard: Ibis's ship");
});

test('get_state cargo share lines gloss size-1 fill and that lower is better', () => {
  const snapshot = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(snapshot).toContain('Ore cargo: 50% (100 size-1 units fill 50 cargo; lower is better)');
  expect(snapshot).not.toContain('Gas cargo:');
  expect(snapshot).not.toContain('Ice cargo:');

  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  fixture.ship.ore_cargo_efficiency = 40;
  fixture.ship.gas_cargo_efficiency = 0;
  fixture.ship.ice_cargo_efficiency = 80;
  const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Ore cargo: 40% (100 size-1 units fill 40 cargo; lower is better)');
  expect(stdout).toContain('Gas cargo: 0% (100 size-1 units fill 0 cargo; lower is better)');
  expect(stdout).toContain('Ice cargo: 80% (100 size-1 units fill 80 cargo; lower is better)');

  fixture.ship.ore_cargo_efficiency = '40';
  delete fixture.ship.gas_cargo_efficiency;
  fixture.ship.ice_cargo_efficiency = Number.POSITIVE_INFINITY;
  const omitted = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');
  expect(omitted).not.toContain('Ore cargo:');
  expect(omitted).not.toContain('Gas cargo:');
  expect(omitted).not.toContain('Ice cargo:');
});

test('get_state penalty lines print zero damage and speed penalties', () => {
  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  fixture.ship.damage_penalty = 0;
  fixture.ship.speed_penalty = 0;
  const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Damage penalty: 0');
  expect(stdout).toContain('Speed penalty: 0');
});

test('get_state home place lines print Home POI and Home System', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Home POI: sol_earth');
  expect(stdout).toContain('Home System: sol');
});

test('get_state prints finite ship speed', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Speed: 12');
});

test('get_status and get_state print refit available yes or no and skip an omitted key', () => {
  for (const command of ['get_status', 'get_state'] as const) {
    const hull = command === 'get_status' ? '  Hull: 90/100' : 'Hull: 90/100';
    for (const [value, label] of [
      [true, 'yes'],
      [false, 'no'],
    ] as const) {
      const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
      fixture.ship.refit_available = value;
      const stdout = renderStructuredResult(command, fixture, options, context).stdout.join('\n');
      const line = command === 'get_status' ? `  Refit available: ${label}` : `Refit available: ${label}`;
      expect(stdout).toContain(line);
      expect(stdout.indexOf(line)).toBeLessThan(stdout.indexOf(hull));
      expect(stdout).not.toContain('Minimum speed');
      expect(stdout.split('Refit available:').length - 1).toBe(1);
    }

    const omitted = renderStructuredResult(command, structuredClone(getStatusFixture), options, context).stdout.join(
      '\n',
    );
    expect(omitted).toContain(hull);
    expect(omitted).not.toContain('Refit available:');

    for (const value of [null, 'false', 0, 1]) {
      const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
      fixture.ship.refit_available = value;
      const stdout = renderStructuredResult(command, fixture, options, context).stdout.join('\n');
      expect(stdout).not.toContain('Refit available:');
    }
  }
});

test('get_state prints a sent default stance and short get_status does not', () => {
  for (const stance of ['fire', '  flee', 'auto'] as const) {
    const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
    fixture.ship.default_stance = stance;
    const state = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');
    const line = `Default stance: ${stance}`;
    expect(state).toContain(line);
    expect(state.indexOf(line)).toBeLessThan(state.indexOf('Hull: 90/100'));
    expect(state.split('Default stance:').length - 1).toBe(1);

    const status = renderStructuredResult('get_status', structuredClone(fixture), options, context).stdout.join('\n');
    expect(status).toContain('  Hull: 90/100');
    expect(status).not.toContain('Default stance:');
  }

  const omitted = renderStructuredResult('get_state', structuredClone(getStatusFixture), options, context).stdout.join(
    '\n',
  );
  expect(omitted).toContain('Hull: 90/100');
  expect(omitted).not.toContain('Default stance:');

  for (const value of ['', ' \t ', null, false, 1]) {
    const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
    fixture.ship.default_stance = value;
    const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');
    expect(stdout).not.toContain('Default stance:');
    expect(stdout).not.toContain('Stance: fire');
    expect(stdout).not.toContain('Stance: flee');
  }
});

test('get_status prints Armor: 0 when armor is 0', () => {
  const fixture = structuredClone(getStatusFixture) as { ship: Record<string, unknown> };
  fixture.ship.armor = 0;
  const stdout = renderStructuredResult('get_status', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('  Armor: 0');
});

test('get_state prints ship location when the string is non-empty', () => {
  const fixture = structuredClone(getStateSnapshotFixture) as { ship: Record<string, unknown> };
  fixture.ship.location = 'outer-ring';
  const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Ship location: outer-ring');
});

test('get_state prints Custom Name when ship.custom_name is non-empty', () => {
  const fixture = structuredClone(getStateSnapshotFixture) as { ship: Record<string, unknown> };
  fixture.ship.custom_name = 'Rock Skipper';
  const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Custom Name: Rock Skipper');
});

test('get_state prints a trimmed player status message', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Status: hauling ore');
});

test('get_state prints a newline-padded status and omits a whitespace-only one', () => {
  const padded = structuredClone(getStateSnapshotFixture) as { player: Record<string, unknown> };
  padded.player.status_message = '\n  Hiring miners.  \n';
  const paddedOut = renderStructuredResult('get_state', padded, options, context).stdout.join('\n');
  expect(paddedOut).toContain('Status: Hiring miners.');

  const blank = structuredClone(getStateSnapshotFixture) as { player: Record<string, unknown> };
  blank.player.status_message = ' \n\t ';
  const blankOut = renderStructuredResult('get_state', blank, options, context).stdout.join('\n');
  expect(blankOut).not.toContain('Status:');
});

test('get_state prints faction id, clan tag, and rank', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Faction: smc [SMC] (captain)');
});

test('get_state clan tag without faction_id prints None', () => {
  const stdout = renderStructuredResult(
    'get_state',
    { player: { username: 'Marlowe', clan_tag: 'SMC' } },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Faction: None [SMC]');
});

test('get_state prints both player color strings', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Colors: #FFFFFF / #000000');
});

test('get_state prints an em dash for a blank secondary color', () => {
  const fixture = structuredClone(getStateSnapshotFixture) as { player: Record<string, unknown> };
  fixture.player.secondary_color = '';
  const stdout = renderStructuredResult('get_state', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Colors: #FFFFFF / —');
});

test('get_state prints each hint line', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('  - Dock before the market closes');
});

test('get_state prints a padded hint trimmed and omits a whitespace-only hint', () => {
  const padded = structuredClone(getStateSnapshotFixture) as { hints: unknown[] };
  padded.hints = ['  Dock before the market closes  ', ' \n\t '];
  const paddedOut = renderStructuredResult('get_state', padded, options, context).stdout.join('\n');
  const hintLines = (paddedOut.split('=== Hints ===')[1] ?? '').split('\n').filter((line) => line.startsWith('  - '));
  expect(hintLines).toEqual(['  - Dock before the market closes']);

  const blank = structuredClone(getStateSnapshotFixture) as { hints: unknown[] };
  blank.hints = ['   ', '\n\t'];
  const blankOut = renderStructuredResult('get_state', blank, options, context).stdout.join('\n');
  expect(blankOut).not.toContain('=== Hints ===');
});

test('get_state prints a non-empty player id', () => {
  const stdout = renderStructuredResult(
    'get_state',
    structuredClone(getStateSnapshotFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('ID: player-1');
});

test('get_state lists each module once and keeps stats on that row', () => {
  const stdout = renderStructuredResult(
    'get_state',
    {
      modules: [
        {
          module_id: 'b077062ec8fda82f998bfe60863de6d0',
          name: 'Shield Booster IV',
          type: 'defense',
          slot: 'defense',
          size: 10,
          cpu_usage: 8,
          power_usage: 15,
          stats: { shield_bonus: 200 },
        },
        {
          module_id: 'plain-1',
          name: 'Bare Scanner',
          type: 'utility',
          slot: 'utility',
          size: 10,
          cpu_usage: 1,
          power_usage: 1,
          stats: {},
        },
        {
          module_id: 'nested-1',
          name: 'Adaptive Shield',
          type: 'defense',
          slot: 'defense',
          size: 10,
          cpu_usage: 5,
          power_usage: 10,
          stats: { resistance_bonus: { kinetic: 10 }, active: true, note: 'line\nbreak' },
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  const modulesHalf = stdout.split('=== Modules ===')[1] ?? '';
  const header = modulesHalf.split('\n').find((line) => line.includes('Slot') && line.includes('Stats'));
  expect(header).toBeDefined();
  expect(modulesHalf).toContain('shield_bonus 200');
  expect(modulesHalf).toContain('resistance_bonus (kinetic 10), active yes, note line break');
  expect(modulesHalf).not.toContain('Shield Booster IV (b077062ec8fda82f998bfe60863de6d0)');
  expect(modulesHalf).not.toContain('Bare Scanner (plain-1)');
  expect(modulesHalf.split('Shield Booster IV').length - 1).toBe(1);
  expect(modulesHalf.split('b077062ec8fda82f998bfe60863de6d0').length - 1).toBe(1);
  expect(modulesHalf.split('Bare Scanner').length - 1).toBe(1);
  expect(modulesHalf).not.toContain('...');

  const quiet = renderStructuredResult(
    'get_state',
    {
      modules: [
        {
          module_id: 'plain-1',
          name: 'Bare Scanner',
          type: 'utility',
          slot: 'utility',
          size: 10,
          cpu_usage: 1,
          power_usage: 1,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  const quietModules = quiet.split('=== Modules ===')[1] ?? '';
  expect(quietModules).toContain('Bare Scanner');
  expect(quietModules).not.toContain('Stats');
});

test('get_state boolean false module stats print active no', () => {
  const stdout = renderStructuredResult(
    'get_state',
    {
      modules: [
        {
          module_id: 'nested-1',
          name: 'Adaptive Shield',
          type: 'defense',
          slot: 'defense',
          size: 10,
          cpu_usage: 5,
          power_usage: 10,
          stats: { active: false },
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('active no');
});

test('get_state array module stats print the JSON array text', () => {
  const tags = ['alpha', 'beta'];
  const stdout = renderStructuredResult(
    'get_state',
    {
      modules: [
        {
          module_id: 'array-1',
          name: 'Mode Shield',
          type: 'defense',
          slot: 'defense',
          size: 10,
          cpu_usage: 5,
          power_usage: 10,
          stats: { tags },
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  const modulesHalf = stdout.split('=== Modules ===')[1] ?? '';
  const row = modulesHalf.split('\n').find((line) => line.includes('Mode Shield')) ?? '';
  expect(row).toContain(JSON.stringify(tags));
});

test('get_state nested module stat object prints inner JSON', () => {
  const stdout = renderStructuredResult(
    'get_state',
    {
      modules: [
        {
          module_id: 'nested-1',
          name: 'Adaptive Shield',
          type: 'defense',
          slot: 'defense',
          size: 10,
          cpu_usage: 5,
          power_usage: 10,
          stats: { wrap: { inner: { a: 1 } } },
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('wrap (inner {"a":1})');
});

test('get_state bigint module stat prints ungrouped bonus text', () => {
  const stdout = renderStructuredResult(
    'get_state',
    {
      modules: [
        {
          module_id: 'bigint-1',
          name: 'Oversize Shield',
          type: 'defense',
          slot: 'defense',
          size: 10,
          cpu_usage: 5,
          power_usage: 10,
          stats: { bonus: 9007199254740993n },
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('bonus 9007199254740993');
});

const SHORT_DOCKED_NO = '  Docked: No';

function expectShortLocation(
  result: Record<string, unknown>,
  expected: {
    system?: string;
    poi?: string;
    docked?: string;
    nearby?: { heading: string; rows: Array<Record<string, unknown>> };
  },
): void {
  expect(resolveShortStatusLocation(result)).toEqual({
    system: expected.system,
    poi: expected.poi,
    docked: expected.docked ?? SHORT_DOCKED_NO,
    nearby: expected.nearby,
  });
}

test('short status location uses location names and does not join them with ids', () => {
  expectShortLocation(
    {
      location: { system_name: 'Sol', system_id: 'sol', poi_name: 'Earth', poi_id: 'sol_earth' },
      system: { name: 'Alpha', id: 'alpha' },
      poi: { name: 'Luna', id: 'luna', base_name: 'Luna Base' },
      player: { current_system: 'Procyon', current_poi: 'Procyon A' },
    },
    { system: 'Sol', poi: 'Earth' },
  );
});

test.each([
  ['an empty string', ''],
  ['null', null],
  ['a number', 11],
  ['a boolean', true],
  ['an object', { name: 'Nested' }],
] as const)('blank location names (%s) fall through to location ids', (_label, blank) => {
  expectShortLocation(
    {
      location: { system_name: blank, system_id: 'sol', poi_name: blank, poi_id: 'sol_earth' },
      system: { name: 'Alpha', id: 'alpha' },
      poi: { name: 'Luna', id: 'luna', base_name: 'Luna Base' },
      player: { current_system: 'Procyon', current_poi: 'Procyon A' },
    },
    { system: 'sol', poi: 'sol_earth' },
  );
});

test('short status location walks record names, then the player, and skips record ids', () => {
  expectShortLocation(
    {
      location: { system_id: '', poi_id: '' },
      system: { name: 'Alpha', id: 'alpha' },
      poi: { name: 'Luna', id: 'luna', base_name: 'Luna Base' },
      player: { current_system: 'Procyon', current_poi: 'Procyon A' },
    },
    { system: 'Alpha', poi: 'Luna' },
  );
  expectShortLocation(
    {
      location: {},
      system: { id: 'alpha' },
      poi: { id: 'luna', base_name: 'Luna Base' },
      player: { current_system: 'Procyon', current_poi: 'Procyon A' },
    },
    { system: 'Procyon', poi: 'Procyon A' },
  );
  expectShortLocation(
    {
      system: { id: 'alpha', name: '' },
      poi: { id: 'luna', base_name: 'Luna Base', name: '' },
      player: { current_system: '', current_poi: null },
    },
    {},
  );
});

test('short status place labels resolve independently and keep untrimmed whitespace', () => {
  expectShortLocation(
    {
      location: { system_name: 'Sol', poi_name: '', poi_id: '' },
      poi: { name: '', id: 'luna', base_name: 'Luna Base' },
      player: { current_system: 'Procyon', current_poi: 'Belt' },
    },
    { system: 'Sol', poi: 'Belt' },
  );
  expectShortLocation(
    {
      location: { system_name: ' ', system_id: 'sol', poi_id: ' ' },
      system: { name: 'Alpha' },
      poi: { name: 'Luna', base_name: 'Luna Base' },
    },
    { system: ' ', poi: ' ' },
  );
});

test.each([
  ['an absent', {}],
  ['a null', { location: null }],
  ['a string', { location: 'sol' }],
  ['an array', { location: [{ system_name: 'Sol', poi_name: 'Earth' }] }],
] as const)('%s location skips location fields and still uses record names', (_label, result) => {
  expectShortLocation(
    {
      ...result,
      system: { name: 'Alpha', id: 'alpha' },
      poi: { name: 'Luna', id: 'luna', base_name: 'Luna Base' },
      player: { current_system: 'Procyon', current_poi: 'Procyon A' },
    },
    { system: 'Alpha', poi: 'Luna' },
  );
});

test('a non-record location falls through to the player when record names are blank', () => {
  expectShortLocation(
    {
      location: [],
      system: { name: '', id: 'alpha' },
      poi: { name: 4, id: 'luna', base_name: 'Luna Base' },
      player: { current_system: 'Procyon', current_poi: 'Procyon A' },
    },
    { system: 'Procyon', poi: 'Procyon A' },
  );
});

test.each([
  ['a station id', 'earth_station', '  Docked: Yes (earth_station)'],
  ['whitespace', ' ', '  Docked: Yes ( )'],
] as const)('location docked_at %s is a Yes line', (_label, dockedAt, docked) => {
  expectShortLocation({ location: { docked_at: dockedAt }, player: { docked_at_base: 'player_base' } }, { docked });
});

test.each([
  ['null', null],
  ['an empty string', ''],
  ['a number', 1],
  ['a boolean', true],
  ['an object', { id: 'earth_station' }],
] as const)('location docked_at %s is No and ignores player.docked_at_base', (_label, dockedAt) => {
  expectShortLocation({ location: { docked_at: dockedAt }, player: { docked_at_base: 'player_base' } }, {});
});

test('a location record with no docked_at key is No even when player.docked_at_base is set', () => {
  expectShortLocation(
    { location: { system_name: 'Sol' }, player: { docked_at_base: 'player_base' } },
    { system: 'Sol' },
  );
});

test.each([
  ['an absent', {}],
  ['a null', { location: null }],
  ['an array', { location: [] }],
] as const)('%s location prints a truthy player.docked_at_base', (_label, result) => {
  expectShortLocation(
    { ...result, player: { docked_at_base: 'earth_station' } },
    { docked: '  Docked: Yes (earth_station)' },
  );
});

test.each([
  ['missing', {}],
  ['null', { player: { docked_at_base: null } }],
  ['an empty string', { player: { docked_at_base: '' } }],
  ['zero', { player: { docked_at_base: 0 } }],
  ['false', { player: { docked_at_base: false } }],
] as const)('player docked_at_base %s without a location record is No', (_label, result) => {
  expectShortLocation(result, {});
});

test('a truthy non-string player.docked_at_base is interpolated', () => {
  expectShortLocation({ player: { docked_at_base: 2 } }, { docked: '  Docked: Yes (2)' });
});

function nearbyPilots(count: number): Array<Record<string, unknown>> {
  return Array.from({ length: count }, (_, index) => ({ username: `Pilot ${index + 1}` }));
}

test('omitted nearby count uses the record rows', () => {
  const eleven = nearbyPilots(11);
  expectShortLocation({ location: { nearby_players: eleven } }, { nearby: { heading: '11', rows: eleven } });
  const one = nearbyPilots(1);
  expectShortLocation({ location: { nearby_players: one } }, { nearby: { heading: '1', rows: one } });
});

test('a higher finite nearby count keeps every row and adds no ellipsis', () => {
  const rows = nearbyPilots(1);
  expectShortLocation(
    { location: { nearby_players: rows, nearby_player_count: 11 } },
    { nearby: { heading: '11', rows } },
  );
});

test('an empty location player list does not read top-level nearby', () => {
  expectShortLocation({ location: { nearby_players: [] }, nearby: nearbyPilots(2) }, {});
});

test('an empty location player list with a positive count has a heading and no rows', () => {
  expectShortLocation(
    { location: { nearby_players: [], nearby_player_count: 4 }, nearby: nearbyPilots(2) },
    { nearby: { heading: '4', rows: [] } },
  );
});

test('an empty location player list with count 0 has no nearby block', () => {
  expectShortLocation({ location: { nearby_players: [], nearby_player_count: 0 } }, {});
});

test('a missing nearby_players key uses top-level nearby and a finite location count', () => {
  const rows = nearbyPilots(2);
  expectShortLocation({ location: { nearby_player_count: 5 }, nearby: rows }, { nearby: { heading: '5', rows } });
});

test('nearby without a location uses the top-level row length as the heading', () => {
  const rows = nearbyPilots(2);
  expectShortLocation({ nearby: rows }, { nearby: { heading: '2', rows } });
});

test('nearby count 0 still prints every row', () => {
  const rows = nearbyPilots(2);
  expectShortLocation(
    { location: { nearby_players: rows, nearby_player_count: 0 } },
    { nearby: { heading: '0', rows } },
  );
});

test('a negative nearby count with no rows omits the block', () => {
  expectShortLocation({ location: { nearby_players: [], nearby_player_count: -1 }, nearby: nearbyPilots(1) }, {});
});

test('a negative nearby count still prints the rows under that heading', () => {
  const rows = nearbyPilots(1);
  expectShortLocation(
    { location: { nearby_players: rows, nearby_player_count: -1 } },
    { nearby: { heading: '-1', rows } },
  );
});

test.each([
  ['a numeric string', '11'],
  ['an empty string', ''],
  ['null', null],
  ['true', true],
  ['false', false],
  ['NaN', Number.NaN],
  ['Infinity', Number.POSITIVE_INFINITY],
  ['a bigint', 11n],
] as const)('nearby_player_count %s is not a finite count', (_label, count) => {
  const row = { username: 'Ibis' };
  expectShortLocation(
    { location: { nearby_players: [row], nearby_player_count: count } },
    { nearby: { heading: '1', rows: [row] } },
  );
  expectShortLocation(
    { location: { nearby_players: [], nearby_player_count: count }, nearby: [{ username: 'Nyx' }] },
    {},
  );
});

test.each([
  ['null', null],
  ['a string', 'Ibis'],
  ['an object', { username: 'Ibis' }],
  ['undefined', undefined],
] as const)('nearby_players set to %s does not fall through to top-level nearby', (_label, nearbyPlayers) => {
  expectShortLocation({ location: { nearby_players: nearbyPlayers }, nearby: nearbyPilots(2) }, {});
  expectShortLocation(
    { location: { nearby_players: nearbyPlayers, nearby_player_count: 4 }, nearby: nearbyPilots(2) },
    { nearby: { heading: '4', rows: [] } },
  );
});

test('nearby rows keep records in order and ignore non-records', () => {
  const first = { username: 'Ibis' };
  const second = { username: 'Nyx' };
  expectShortLocation(
    { location: { nearby_players: ['nope', first, null, 1, second] } },
    { nearby: { heading: '2', rows: [first, second] } },
  );
  expectShortLocation({ nearby: [first, 'nope', second] }, { nearby: { heading: '2', rows: [first, second] } });
});

test('a non-integer nearby count is printed without grouping separators', () => {
  expectShortLocation(
    { location: { nearby_players: [], nearby_player_count: 11.5 } },
    { nearby: { heading: '11.5', rows: [] } },
  );
  expectShortLocation(
    { location: { nearby_players: [], nearby_player_count: 1000 } },
    { nearby: { heading: '1000', rows: [] } },
  );
});

function renderStatusTable(command: string, result: Record<string, unknown>): string {
  return renderStructuredResult(command, result, options, context).stdout.join('\n');
}

function statusDashRows(stdout: string): string[] {
  return stdout.split('\n').filter((line) => line.startsWith('  - '));
}

const idOnlyStatusLocation = {
  system_id: 'sol',
  poi_id: 'sol_earth',
  docked_at: 'earth_station',
  nearby_players: [{ username: 'Ibis', ship_class: 'hauler' }],
};

const idOnlyStatusPayload = {
  player: { username: 'Marlowe' },
  location: idOnlyStatusLocation,
};

test('get_status prints location ids when names are omitted', () => {
  const stdout = renderStatusTable('get_status', idOnlyStatusPayload);
  const lines = stdout.split('\n');

  expect(lines).toContain('  System: sol');
  expect(lines).toContain('  POI: sol_earth');
  expect(lines).toContain('  Docked: Yes (earth_station)');
  expect(lines).toContain('Nearby Players: 1');
  expect(lines).toContain('  - Ibis (hauler)');
  expect(stdout).not.toContain('System: Sol');
  expect(stdout).not.toContain('Sol (sol)');
  expect(stdout).not.toContain('Earth (sol_earth)');
  expect(stdout).not.toContain('Nearby Players (1):');
});

test('named get_status fixture keeps name-only short location lines', () => {
  const stdout = renderStatusTable('get_status', structuredClone(getStatusFixture));
  const lines = stdout.split('\n');

  expect(lines).toContain('  System: Sol');
  expect(lines).toContain('  POI: Earth');
  expect(lines).toContain('  Docked: Yes (earth_station)');
  expect(lines).toContain('Nearby Players: 1');
  expect(lines).toContain('  - Ibis (hauler)');
  expect(stdout).not.toContain('Sol (sol)');
  expect(stdout).not.toContain('Nearby Players (1):');
});

test('get_status nearby heading uses the count and prints every row', () => {
  const one = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: {
      nearby_players: [{ username: 'Ibis', ship_class: 'hauler' }],
      nearby_player_count: 11,
    },
  });
  expect(one.split('\n')).toContain('Nearby Players: 11');
  expect(statusDashRows(one)).toEqual(['  - Ibis (hauler)']);
  expect(one).not.toContain('... and');

  const eleven = nearbyPilots(11);
  const all = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: { nearby_players: eleven, nearby_player_count: 11 },
  });
  expect(all.split('\n')).toContain('Nearby Players: 11');
  expect(statusDashRows(all)).toEqual(eleven.map((row) => `  - ${row.username as string}`));
  expect(all).toContain('  - Pilot 11');
  expect(all).not.toContain('... and');
});

test('get_status empty location nearby_players does not use top-level nearby', () => {
  const hidden = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: { nearby_players: [] },
    nearby: [{ username: 'Ibis', ship_class: 'hauler' }],
  });
  expect(hidden).not.toContain('Nearby Players');
  expect(hidden).not.toContain('Ibis');

  const counted = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: { nearby_players: [], nearby_player_count: 4 },
    nearby: [{ username: 'Ibis', ship_class: 'hauler' }],
  });
  expect(counted.split('\n')).toContain('Nearby Players: 4');
  expect(statusDashRows(counted)).toEqual([]);
  expect(counted).not.toContain('...');
  expect(counted).not.toContain('Ibis');

  const collapsed = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: { nearby_players: [], offline_collapsed: 3 },
    offline_collapsed: 99,
    nearby: [{ username: 'Ibis', ship_class: 'hauler' }],
  });
  expect(collapsed).toContain('offline collapsed 3');
  expect(collapsed).not.toContain('offline collapsed 99');
  expect(collapsed).not.toContain('Nearby Players');
  expect(collapsed).not.toContain('Ibis');
});

test('get_status uses top-level nearby only when location omits nearby_players', () => {
  const rows = [
    { username: 'Ibis', ship_class: 'hauler' },
    { username: 'Nyx', ship_class: 'fighter' },
  ];
  const omitted = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: { system_name: 'Sol' },
    nearby: rows,
  });
  expect(omitted.split('\n')).toContain('Nearby Players: 2');
  expect(statusDashRows(omitted)).toEqual(['  - Ibis (hauler)', '  - Nyx (fighter)']);

  const counted = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: { nearby_player_count: 9 },
    nearby: rows,
  });
  expect(counted.split('\n')).toContain('Nearby Players: 9');
  expect(statusDashRows(counted)).toEqual(['  - Ibis (hauler)', '  - Nyx (fighter)']);
});

test.each([
  ['null', null],
  ['a string', 'not-a-list'],
  ['an object', { username: 'Buried' }],
] as const)('get_status nearby_players %s does not fall through to top-level nearby', (_label, nearbyPlayers) => {
  const stdout = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: { nearby_players: nearbyPlayers },
    nearby: [{ username: 'Nyx', ship_class: 'hauler' }],
  });
  expect(stdout).not.toContain('Nearby Players');
  expect(stdout).not.toContain('Nyx');
  expect(statusDashRows(stdout)).toEqual([]);
});

test.each([
  ['a numeric string', '11'],
  ['an empty string', ''],
  ['null', null],
  ['true', true],
  ['false', false],
  ['NaN', Number.NaN],
  ['Infinity', Number.POSITIVE_INFINITY],
] as const)('get_status nearby_player_count %s does not override the row count', (_label, count) => {
  const rows = [
    { username: 'Ibis', ship_class: 'hauler' },
    { username: 'Nyx', ship_class: 'fighter' },
  ];
  const stdout = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: { nearby_players: rows, nearby_player_count: count },
  });
  const lines = stdout.split('\n');
  expect(lines).toContain('Nearby Players: 2');
  expect(lines).not.toContain('Nearby Players: 0');
  expect(lines).not.toContain('Nearby Players: 1');
  expect(lines).not.toContain('Nearby Players: 11');
  expect(lines).toContain('  - Ibis (hauler)');
  expect(lines).toContain('  - Nyx (fighter)');

  const empty = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: { nearby_players: [], nearby_player_count: count },
    nearby: [{ username: 'Ibis', ship_class: 'hauler' }],
  });
  expect(empty).not.toContain('Nearby Players');
  expect(empty).not.toContain('Nearby Players: 0');
  expect(empty).not.toContain('Nearby Players: 1');
  expect(empty).not.toContain('Ibis');
});

test('get_status dock line follows a location record and ignores player.docked_at_base', () => {
  const player = { username: 'Marlowe', docked_at_base: 'earth_station' };
  for (const dockedAt of [null, '']) {
    const stdout = renderStatusTable('get_status', {
      player,
      location: { docked_at: dockedAt },
    });
    expect(stdout.split('\n')).toContain('  Docked: No');
    expect(stdout).not.toContain('Docked: Yes');
    expect(stdout).not.toContain('earth_station');
  }

  const omitted = renderStatusTable('get_status', {
    player,
    location: { system_name: 'Sol' },
  });
  expect(omitted.split('\n')).toContain('  Docked: No');
  expect(omitted).not.toContain('Docked: Yes');
  expect(omitted).not.toContain('earth_station');
});

test.each([
  ['an array', []],
  ['a non-empty string', 'sol-belt'],
] as const)('get_status %s location keeps a truthy docked_at_base', (_label, location) => {
  const stdout = renderStatusTable('get_status', {
    player: { username: 'Marlowe', docked_at_base: 'earth_station' },
    location,
  });
  expect(stdout.split('\n')).toContain('  Docked: Yes (earth_station)');
});

test('get_status without a location prints a truthy docked_at_base', () => {
  const stdout = renderStatusTable('get_status', {
    player: { username: 'Marlowe', docked_at_base: 'earth_station' },
  });
  expect(stdout.split('\n')).toContain('  Docked: Yes (earth_station)');
});

test('buy shape fallback uses the same short location lookup', () => {
  const hoisted = renderStatusTable('buy', {
    player: {
      username: 'Marlowe',
      current_system: 'Sol',
      current_poi: 'Earth',
      docked_at_base: 'earth_station',
    },
    nearby: [{ username: 'Ibis', ship_class: 'hauler' }],
  });
  expect(hoisted.split('\n')).toContain('  System: Sol');
  expect(hoisted.split('\n')).toContain('  POI: Earth');
  expect(hoisted.split('\n')).toContain('  Docked: Yes (earth_station)');
  expect(hoisted.split('\n')).toContain('  - Ibis (hauler)');
  expect(hoisted).not.toContain('=== Buy Complete ===');

  const located = renderStatusTable('buy', {
    player: {
      username: 'Marlowe',
      current_system: 'Sol',
      docked_at_base: 'earth_station',
    },
    location: { system_id: 'sol', poi_id: 'sol_earth', nearby_players: [] },
    nearby: [{ username: 'Ibis', ship_class: 'hauler' }],
  });
  expect(located.split('\n')).toContain('  System: sol');
  expect(located.split('\n')).toContain('  POI: sol_earth');
  expect(located.split('\n')).toContain('  Docked: No');
  expect(located).not.toContain('System: Sol');
  expect(located).not.toContain('Ibis');
  expect(located).not.toContain('Nearby Players');
  expect(located).not.toContain('=== Buy Complete ===');
});

test('get_status prints a location name without its id', () => {
  const stdout = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location: { system_name: 'Sol', system_id: 'sol', poi_name: 'Earth', poi_id: 'sol_earth' },
  });
  expect(stdout.split('\n')).toContain('  System: Sol');
  expect(stdout.split('\n')).toContain('  POI: Earth');
  expect(stdout).not.toContain('System: Sol (sol)');
  expect(stdout).not.toContain('POI: Earth (sol_earth)');
  expect(stdout).not.toContain('Sol (sol)');
  expect(stdout).not.toContain('Earth (sol_earth)');
});

test('get_status does not print location transit and still prints top-level travel progress', () => {
  const location = {
    in_transit: true,
    transit_type: 'jump',
    transit_dest_system_id: 'antares',
    transit_dest_system_name: 'Antares',
  };
  const quiet = renderStatusTable('get_status', { player: { username: 'Marlowe' }, location });
  expect(quiet).toContain('Location:');
  expect(quiet).not.toContain('Transit:');
  expect(quiet).not.toContain('[TRAVELING]');

  const traveling = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    location,
    travel_progress: 0.5,
    travel_destination: 'Antares',
    travel_arrival_tick: 42,
  });
  expect(traveling).toContain('[TRAVELING]');
  expect(traveling).not.toContain('Transit:');
});

test('omitted travel destination and arrival tick print 0% to unknown when travel_progress is 0', () => {
  const traveling = renderStatusTable('get_status', {
    player: { username: 'Marlowe' },
    travel_progress: 0,
  });
  expect(traveling).toContain('0% to unknown (arrival tick: ?)');
});

test('get_state keeps the location snapshot for an id-only payload', () => {
  const stdout = renderStatusTable('get_state', idOnlyStatusPayload);
  const lines = stdout.split('\n');

  expect(lines).toContain('System: sol');
  expect(stdout).not.toContain('System: sol (');
  expect(stdout).not.toContain('(sol)');
  expect(lines).toContain('Nearby Players (1):');
  expect(lines).toContain('  Ibis (hauler)');
  expect(stdout).not.toContain('  - Ibis');
  expect(stdout).not.toContain('Docked: Yes');
});

test('get_status_summary does not print the short POI or nearby lines', () => {
  const stdout = renderStatusTable('get_status_summary', idOnlyStatusPayload);
  expect(stdout).not.toContain('POI:');
  expect(stdout).not.toContain('Nearby Players');
});

test.each([
  'login',
  'login_token',
  'login_link_poll',
  'auth_login_link_poll',
] as const)('%s prints unread_chat channels, including 0, and reads 200 as 200 or more', (command) => {
  const stdout = renderStatusTable(command, {
    player: { username: 'Marlowe', empire: 'Terran', credits: 1 },
    unread_chat: { private: 201, faction: 200, local: 0, system: 4, galaxy: 9 },
    unread_chat_note: 'You have 405 unread chat message(s).',
  });
  const lines = stdout.split('\n');
  expect(stdout).toContain('=== Player Status ===');
  expect(stdout.indexOf('=== Player Status ===')).toBeLessThan(stdout.indexOf('Unread chat:'));
  expect(lines).toContain('Unread chat:');
  expect(lines).toContain('  system: 4');
  expect(lines).toContain('  local: 0');
  expect(lines).toContain('  faction: 200 or more');
  expect(lines).toContain('  private: 201');
  expect(lines.indexOf('  system: 4')).toBeLessThan(lines.indexOf('  local: 0'));
  expect(lines.indexOf('  local: 0')).toBeLessThan(lines.indexOf('  faction: 200 or more'));
  expect(lines.indexOf('  faction: 200 or more')).toBeLessThan(lines.indexOf('  private: 201'));
  expect(stdout).not.toContain('Unread chat: 405');
  expect(stdout).not.toContain('You have 405 unread chat message(s).');
  expect(stdout).not.toContain('galaxy');
});

test('login prints an explicit 0 on every unread channel and does not sum them', () => {
  const stdout = renderStatusTable('login', {
    player: { username: 'Marlowe' },
    unread_chat: { system: 0, local: 0, faction: 0, private: 0 },
  });
  const lines = stdout.split('\n');
  expect(lines).toContain('  system: 0');
  expect(lines).toContain('  local: 0');
  expect(lines).toContain('  faction: 0');
  expect(lines).toContain('  private: 0');
  expect(stdout).not.toContain('Unread chat: 0');
  expect(stdout).not.toContain('200 or more');
});

test('login leaves a non-200 unread count as sent and skips a missing or non-numeric channel', () => {
  const stdout = renderStatusTable('login', {
    player: { username: 'Marlowe' },
    unread_chat: { system: 199, local: '0', faction: 2000, private: null },
  });
  const lines = stdout.split('\n');
  expect(lines).toContain('  system: 199');
  expect(lines).toContain('  faction: 2000');
  expect(stdout).not.toContain('200 or more');
  expect(stdout).not.toContain('local:');
  expect(stdout).not.toContain('private:');
  expect(stdout).not.toContain('Unread chat: 2199');
});

test('login prints nothing for omitted, empty, or non-object unread_chat', () => {
  const omitted = renderStatusTable('login', { player: { username: 'Marlowe' } });
  const empty = renderStatusTable('login', { player: { username: 'Marlowe' }, unread_chat: {} });
  const number = renderStatusTable('login', { player: { username: 'Marlowe' }, unread_chat: 12 });
  for (const stdout of [omitted, empty, number]) {
    expect(stdout).toContain('=== Player Status ===');
    expect(stdout).not.toContain('Unread chat:');
  }
});

test('get_status and buy do not print login unread channels', () => {
  const unread = { system: 200, local: 0, faction: 1, private: 2 };
  for (const command of ['get_status', 'buy'] as const) {
    const stdout = renderStatusTable(command, {
      player: { username: 'Marlowe', empire: 'Terran', credits: 1 },
      unread_chat: unread,
      unread_chat_note: 'You have 203 unread chat message(s).',
    });
    expect(stdout).toContain('=== Player Status ===');
    expect(stdout).not.toContain('Unread chat:');
    expect(stdout).not.toContain('200 or more');
    expect(stdout).not.toContain('You have 203 unread chat message(s).');
  }
});

test('register does not print unread_chat', () => {
  const stdout = renderStatusTable('register', {
    password: 'secret',
    player_id: 'player-1',
    player: { username: 'Marlowe' },
    unread_chat: { system: 200, local: 0, faction: 1, private: 2 },
    unread_chat_note: 'You have 203 unread chat message(s).',
  });
  expect(stdout).toContain('=== Registration Successful ===');
  expect(stdout).not.toContain('Unread chat:');
  expect(stdout).not.toContain('200 or more');
  expect(stdout).not.toContain('You have 203 unread chat message(s).');
});

const safePassageGrantTick = 9007199254740993n;

test.each([
  'login',
  'login_token',
  'get_status',
  'buy',
] as const)('%s prints one safe-passage line per grant with the keys that arrived', (command) => {
  const stdout = renderStatusTable(command, {
    player: {
      username: 'Marlowe',
      empire: 'Terran',
      credits: 1,
      safe_passages: [
        {
          ref_id: 'trade-9',
          until_tick: 1,
          granted_tick: 0,
          system_id: 'sol',
          grantor_player_id: 'player-1',
          source: 'toll',
          grantor_name: 'Nova',
        },
        {
          source: 'robbery',
          grantor_player_id: 'player-2',
          system_id: 'antares',
          granted_tick: safePassageGrantTick,
          until_tick: 40,
        },
        {
          source: 'toll',
          grantor_player_id: 'player-3',
          grantor_faction_id: '',
          system_id: '  vega  ',
          granted_tick: 8,
          until_tick: 9,
          ref_id: 'trade-3',
        },
      ],
    },
  });
  const grantLines = stdout.split('\n').filter((line) => line.startsWith('  source:'));
  expect(stdout).toContain('=== Player Status ===');
  expect(stdout.indexOf('Safe passages:')).toBeGreaterThan(stdout.indexOf('=== Player Status ==='));
  expect(stdout.indexOf('Safe passages:')).toBeLessThan(stdout.indexOf('Location:'));
  expect(grantLines).toEqual([
    '  source: toll, grantor_player_id: player-1, system_id: sol, granted_tick: 0, until_tick: 1, ref_id: trade-9',
    `  source: robbery, grantor_player_id: player-2, system_id: antares, granted_tick: ${safePassageGrantTick.toLocaleString()}, until_tick: 40`,
    '  source: toll, grantor_player_id: player-3, grantor_faction_id:, system_id:   vega  , granted_tick: 8, until_tick: 9, ref_id: trade-3',
  ]);
  expect(stdout).not.toContain('Nova');
  expect(stdout).not.toContain('grantor_name');
  expect(grantLines[0]).not.toContain('grantor_faction_id');
  expect(grantLines[1]).not.toContain('ref_id');
});

test('login prints nothing for an empty, omitted, or non-array safe_passages', () => {
  for (const safePassages of [undefined, [], null, {}, 'toll', 0] as const) {
    const player: Record<string, unknown> = { username: 'Marlowe' };
    if (safePassages !== undefined) player.safe_passages = safePassages;
    const stdout = renderStatusTable('login', { player });
    expect(stdout).toContain('=== Player Status ===');
    expect(stdout).not.toContain('Safe passages');
    expect(stdout).not.toContain('grantor_player_id');
  }
});

test('login skips unprintable safe-passage entries and does not cap or sort the list', () => {
  const grants: unknown[] = [
    'nope',
    { until_tick: 1, source: 'robbery', grantor_player_id: 'late' },
    null,
    {},
    { source: { kind: 'toll' } },
  ];
  for (let index = 0; index < 16; index += 1) {
    grants.push({ source: 'toll', grantor_player_id: `p${index}`, until_tick: 100 - index });
  }
  const stdout = renderStatusTable('login', { player: { username: 'Marlowe', safe_passages: grants } });
  const lines = stdout.split('\n').filter((line) => line.startsWith('  source:'));
  expect(lines).toHaveLength(17);
  expect(lines[0]).toBe('  source: robbery, grantor_player_id: late, until_tick: 1');
  expect(lines[1]).toBe('  source: toll, grantor_player_id: p0, until_tick: 100');
  expect(lines[16]).toBe('  source: toll, grantor_player_id: p15, until_tick: 85');
  expect(stdout.indexOf('grantor_player_id: p0')).toBeLessThan(stdout.indexOf('grantor_player_id: p15'));
  expect(stdout).not.toContain('kind');
});

test('login keeps one safe-passage line when a key contains a newline', () => {
  const stdout = renderStatusTable('login', {
    player: {
      username: 'Marlowe',
      safe_passages: [{ source: 'toll\nrobbery', grantor_player_id: 'player-1' }],
    },
  });
  expect(stdout.split('\n')).toContain('  source: toll robbery, grantor_player_id: player-1');
});

test.each([
  'get_state',
  'get_player',
  'get_status_summary',
] as const)('%s does not print player.safe_passages', (command) => {
  const stdout = renderStatusTable(command, {
    player: {
      username: 'Marlowe',
      empire: 'Terran',
      credits: 1,
      safe_passages: [
        {
          source: 'toll',
          grantor_player_id: 'player-1',
          system_id: 'sol',
          granted_tick: 1,
          until_tick: 2,
        },
      ],
    },
  });
  expect(stdout).not.toContain('Safe passages');
  expect(stdout).not.toContain('grantor_player_id');
  expect(stdout).not.toContain('player-1');
});

test('get_skills prints (MAX) for the max-level skill branch', () => {
  const fixture = structuredClone(skillsFixture);
  const mining: { level: number; max_level: number; next_level_xp?: number } = fixture.skills.mining;
  delete mining.next_level_xp;
  mining.level = mining.max_level;
  const stdout = renderStructuredResult('get_skills', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('(MAX)');
});

test('get_skills prints xp for a below-max skill without next_level_xp', () => {
  const fixture = structuredClone(skillsFixture);
  const mining: { level: number; max_level: number; next_level_xp?: number } = fixture.skills.mining;
  delete mining.next_level_xp;
  const stdout = renderStructuredResult('get_skills', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Mining: Level 3/10 (450 XP)');
});

test('get_skills prints xp for next_level_xp 0 and not XP to level', () => {
  const fixture = structuredClone(skillsFixture);
  const mining: { level: number; max_level: number; next_level_xp?: number } = fixture.skills.mining;
  mining.next_level_xp = 0;
  const stdout = renderStructuredResult('get_skills', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Mining: Level 3/10 (450 XP)');
  expect(stdout).not.toContain('XP to level');
});

test('get_skills prints the Other heading for a skill with no category', () => {
  const fixture = structuredClone(skillsFixture);
  const mining: { category?: string } = fixture.skills.mining;
  delete mining.category;
  const stdout = renderStructuredResult('get_skills', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Other:');
});

test('view_completed_mission participants objective branch prints joined names', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Meet', participants: ['Alice', 'Bob'] }],
  });
  expect(stdout).toContain('Meet (participants Alice, Bob)');
});

test('view_completed_mission matching target_player and target_player_id omits the id token', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Destroy', target_player: 'Kestrel', target_player_id: 'Kestrel' }],
  });
  expect(stdout).toContain('target Kestrel');
  expect(stdout).not.toContain('id Kestrel');
});

test('view_completed_mission objective title fallback prints the title', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ title: 'Meet the dockmaster' }],
  });
  expect(stdout).toContain('Meet the dockmaster');
});

test('view_completed_mission objective type fallback prints the type', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ type: 'kill_player' }],
  });
  expect(stdout).toContain('kill_player');
});

test('view_completed_mission eligible players objective branch prints joined names', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Rally', eligible_players: ['Ada', 'Bo'] }],
  });
  expect(stdout).toContain('Rally (eligible Ada, Bo)');
});

test('view_completed_mission objective progress branch prints explicit zero', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Haul', progress: { current: 0, required: 2 } }],
  });
  expect(stdout).toContain('Haul (0/2)');
});

test('view_completed_mission objective progress falls back to completed and target', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Haul', progress: { completed: 1, target: 4 } }],
  });
  expect(stdout).toContain('Haul (1/4)');
});

test('view_completed_mission objective progress falls back to amount and total', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Haul', progress: { amount: 3, total: 9 } }],
  });
  expect(stdout).toContain('Haul (3/9)');
});

test('view_completed_mission empty objective fallback prints Objective', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{}],
  });
  expect(stdout.split('\n').find((line) => line.startsWith('  - '))).toBe('  - Objective');
});

test('view_completed_mission objective quantity branch prints quantity 0', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Haul', quantity: 0 }],
  });
  expect(stdout).toContain('quantity 0');
});

test('view_completed_mission objective station branch prints target_base_name', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Deliver', target_base_name: 'Kepler Hub' }],
  });
  expect(stdout).toContain('Deliver (station Kepler Hub)');
});

test('view_completed_mission objective system branch prints system_name', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Visit', system_name: 'Sol' }],
  });
  expect(stdout).toContain('Visit (system Sol)');
});

test('scan object revealed_info prints 0 and skips nested records', () => {
  const stdout = renderScan({
    target_id: 'poi-1',
    revealed_info: { hull: 0, note: 'visible', nested_skip: { a: 1 } },
  });
  expect(stdout).toContain('  hull: 0');
  expect(stdout).toContain('  note: visible');
  expect(stdout).not.toContain('nested_skip');
});

test('scan array revealed_info prints 0', () => {
  const stdout = renderScan({
    target_id: 'poi-1',
    revealed_info: [0],
  });
  expect(stdout).toContain('  0');
});

test('scan object revealed_info skips array values', () => {
  const stdout = renderScan({
    target_id: 'poi-1',
    revealed_info: { hull: 0, note: 'visible', array_skip: ['hidden-item'] },
  });
  expect(stdout).toContain('  hull: 0');
  expect(stdout).toContain('  note: visible');
  expect(stdout).not.toContain('array_skip');
  expect(stdout).not.toContain('hidden-item');
});

test('view_completed_mission string dialog prints the dialog line', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    dialog: 'Come back anytime.',
  });
  expect(stdout).toContain('Dialog: Come back anytime.');
});

test('decline_mission template-id header prints the template id when title is omitted', () => {
  const stdout = renderStatusTable('mission_decline', {
    template_id: 'pirate_sweep',
    message: 'Perhaps another time, captain.',
  });
  expect(stdout).toContain('=== Mission Declined: pirate_sweep ===');
});

test('decline_mission empty message omits the Mission Declined banner', () => {
  const stdout = renderStatusTable('mission_decline', {
    template_id: 'pirate_sweep',
    title: 'Pirate Sweep',
    message: '',
  });
  expect(stdout).not.toContain('=== Mission Declined:');
});

test('view_completed_mission giver label and id prints title, name, and id', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    giver: { title: 'Dockmaster', name: 'Vale', id: 'npc-vale' },
  });
  expect(stdout).toContain('Giver: Dockmaster Vale (npc-vale)');
});

test('view_completed_mission giver id-only prints the id', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    giver: { id: 'npc-vale' },
  });
  expect(stdout).toContain('Giver: npc-vale');
  expect(stdout).not.toContain('Giver: npc-vale (');
});

test('view_completed_mission objective system_id fallback prints the system id', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Visit', system_id: 'sol' }],
  });
  expect(stdout).toContain('Visit (system sol)');
});

test('view_completed_mission difficulty zero branch prints Difficulty: 0', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    difficulty: 0,
  });
  expect(stdout).toContain('Difficulty: 0');
});

test('view_completed_mission objective target_base_id fallback prints the station id', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: [{ description: 'Deliver', target_base_id: 'earth_station' }],
  });
  expect(stdout).toContain('Deliver (station earth_station)');
});

test('view_completed_mission blank complete dialog key prints content', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    dialog: { complete: '', content: 'Later.' },
  });
  expect(stdout).toContain('Dialog: Later.');
});

test('view_completed_mission dialog text key prints the text', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    dialog: { text: 'Speak plainly.' },
  });
  expect(stdout).toContain('Dialog: Speak plainly.');
});

test('view_completed_mission string objective prints the objective text', () => {
  const stdout = renderStatusTable('mission_view', {
    title: 'Done',
    objectives: ['Scout the belt'],
  });
  expect(stdout).toContain('Scout the belt');
});

test('get_commands legacy commands array prints the Category column', () => {
  const stdout = renderStatusTable('get_commands', {
    commands: [{ name: 'get_status', category: 'Query', description: 'Read state.' }],
  });
  expect(stdout).toContain('=== Commands ===');
  expect(stdout).toContain('Query');
});

test('get_commands actions without endpoint still prints Tool and omits Endpoint', () => {
  const stdout = renderStatusTable('get_commands', {
    actions: [{ tool: 'spacemolt', action: 'get_status', description: 'Read state.' }],
  });
  expect(stdout).toContain('Tool');
  const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Action')) ?? '';
  expect(header).toContain('Tool');
  expect(header).not.toContain('Endpoint');
});

function renderPoi(fixture: Record<string, unknown>): string {
  return renderStructuredResult('get_poi', fixture, options, context).stdout.join('\n');
}

function renderInteractPoi(fixture: Record<string, unknown>): string {
  return renderStructuredResult('interact_poi', fixture, options, context).stdout.join('\n');
}

test('interact_poi prints the archive receipt, boarded passengers, offer, and completion item', () => {
  const stdout = renderInteractPoi(structuredClone(interactPoiFixture));
  const messageAt = stdout.indexOf('Observation record copied. Return to the originating archive.');
  const poiAt = stdout.indexOf('POI: sol_archive');
  const copiedAt = stdout.indexOf('Data copied: yes');
  const itemsAt = stdout.indexOf('Items recovered: blank_slip x0, archive_shard x2');
  const passengersAt = stdout.indexOf('=== Passengers boarded ===');
  const offerAt = stdout.indexOf('Archive Comparison (mission-archive-1)');
  const acceptAt = stdout.indexOf('Accept it with mission accept.');
  const completeAt = stdout.indexOf('=== Mission Complete: Archive Comparison ===');
  const receivedAt = stdout.indexOf('Items received: navigation_chip x1');

  expect(messageAt).toBeGreaterThanOrEqual(0);
  expect(poiAt).toBeGreaterThan(messageAt);
  expect(copiedAt).toBeGreaterThan(poiAt);
  expect(itemsAt).toBeGreaterThan(copiedAt);
  expect(passengersAt).toBeGreaterThan(itemsAt);
  expect(stdout).toContain('Lyra Vale');
  expect(stdout).toContain('Name');
  expect(stdout).toContain('Base Fare');
  expect(stdout).toContain('citizen-lyra');
  expect(offerAt).toBeGreaterThan(passengersAt);
  expect(acceptAt).toBeGreaterThan(offerAt);
  expect(completeAt).toBeGreaterThan(acceptAt);
  expect(receivedAt).toBeGreaterThan(completeAt);
  expect(stdout).toContain('Comparison complete.');
  expect(stdout).not.toContain('Notes received');
  expect(stdout).not.toContain('=== Response ===');
});

test('interact_poi completion prints notes received through the mission formatter', () => {
  const fixture = structuredClone(interactPoiFixture);
  const details = fixture.details as Record<string, unknown>;
  const completion = details.completion as Record<string, unknown>;
  completion.notes_received = [{ title: 'Archive copy', note_id: 'note-archive' }];
  completion.recipes_unlocked = ['archive_recipe'];
  const stdout = renderInteractPoi(fixture);
  expect(stdout).toContain('Recipes unlocked: archive_recipe');
  expect(stdout).toContain('Notes received:');
  expect(stdout).toContain('Archive copy (note-archive)');
  expect(stdout.indexOf('=== Mission Complete:')).toBeLessThan(stdout.indexOf('Notes received:'));
  expect(stdout).not.toContain('=== Response ===');
});

test('interact_poi omits a false copy, empty recoveries, empty passengers, and a missing offer', () => {
  const stdout = renderInteractPoi({
    details: {
      message: 'Nothing new here.',
      poi_id: 'sol_archive',
      data_copied: false,
      items_recovered: {},
      passengers_boarded: [],
    },
  });
  expect(stdout).toContain('Nothing new here.');
  expect(stdout).toContain('POI: sol_archive');
  expect(stdout).not.toContain('Data copied');
  expect(stdout).not.toContain('Items recovered');
  expect(stdout).not.toContain('Passengers boarded');
  expect(stdout).not.toContain('accept_mission');
  expect(stdout).not.toContain('Mission Complete');
});

test('interact_poi keeps an explicit zero and does not print an omitted poi id', () => {
  const zero = renderInteractPoi({
    message: 'Recovered.',
    items_recovered: { blank_slip: 0 },
  });
  expect(zero).toContain('Items recovered: blank_slip x0');
  expect(zero).not.toContain('POI:');
  expect(zero).not.toContain('Data copied');

  const omitted = renderInteractPoi({ message: 'Still here.' });
  expect(omitted).toBe('Still here.');
});

test('get_poi prints an archive interaction and does not tell the pilot to accept', () => {
  const stdout = renderPoi({
    ...poiInfoFixture,
    interaction: {
      command: 'interact_poi',
      message: 'A private prompt.\nSecond line.',
      mission: {
        mission_id: 'mission-archive-1',
        title: 'Archive Comparison',
      },
    },
  });
  const interactionAt = stdout.indexOf('Interaction: interact_poi');
  const messageAt = stdout.indexOf('A private prompt.\nSecond line.');
  const missionAt = stdout.indexOf('Archive Comparison (mission-archive-1)');
  expect(interactionAt).toBeGreaterThan(stdout.indexOf('Dense mining field'));
  expect(messageAt).toBeGreaterThan(interactionAt);
  expect(missionAt).toBeGreaterThan(messageAt);
  expect(stdout).not.toContain('accept_mission');
  expect(stdout).not.toContain('Data copied');
});

test('poi mission offers print piloting_xp and skip the other rewards', () => {
  const poi = renderPoi({
    ...poiInfoFixture,
    interaction: {
      command: 'interact_poi',
      message: 'A private prompt.',
      mission: {
        mission_id: 'mission-archive-1',
        title: 'Archive Comparison',
        rewards: { credits: 10, skill_xp: { piloting: 25 }, piloting_xp: 8 },
        piloting_xp: 99,
      },
    },
  });
  const titleAt = poi.indexOf('Archive Comparison (mission-archive-1)');
  const xpAt = poi.indexOf('Piloting XP: 8');
  expect(titleAt).toBeGreaterThan(poi.indexOf('A private prompt.'));
  expect(xpAt).toBeGreaterThan(titleAt);
  expect(poi).not.toContain('accept_mission');
  expect(poi).not.toContain('10 cr');
  expect(poi).not.toContain('piloting XP');
  expect(poi).not.toContain('99');

  const zero = renderInteractPoi({
    message: 'Offer.',
    poi_id: 'sol_archive',
    mission: { title: 'Archive Comparison', mission_id: 'mission-archive-1', rewards: { piloting_xp: 0 } },
  });
  expect(zero.indexOf('Archive Comparison (mission-archive-1)')).toBeGreaterThanOrEqual(0);
  expect(zero.indexOf('Piloting XP: 0')).toBeGreaterThan(zero.indexOf('Archive Comparison (mission-archive-1)'));
  expect(zero.indexOf('Piloting XP: 0')).toBeLessThan(zero.indexOf('Accept it with mission accept.'));

  const negativeZero = renderPoi({
    ...poiInfoFixture,
    interaction: {
      message: 'Prompt.',
      mission: { mission_id: 'mission-neg', title: 'Neg', rewards: { piloting_xp: -0 } },
    },
  });
  expect(negativeZero).toContain('Piloting XP: 0');
  expect(negativeZero).not.toContain('Piloting XP: -0');
  expect(negativeZero).not.toContain('accept_mission');

  const big = renderInteractPoi({
    message: 'Offer.',
    mission: { title: 'Big', mission_id: 'mission-big', rewards: { piloting_xp: 9007199254740993n } },
  });
  expect(big).toContain('Piloting XP: 9007199254740993');
  expect(big.indexOf('Piloting XP: 9007199254740993')).toBeLessThan(big.indexOf('Accept it with mission accept.'));

  const omitted = renderInteractPoi({
    message: 'Offer.',
    mission: {
      title: 'Archive Comparison',
      mission_id: 'mission-archive-1',
      rewards: { credits: 10, skill_xp: { piloting: 25 } },
    },
  });
  expect(omitted).toContain('Archive Comparison (mission-archive-1)');
  expect(omitted).toContain('Accept it with mission accept.');
  expect(omitted).not.toContain('Piloting XP');
  expect(omitted).not.toContain('10 cr');
  expect(omitted).not.toContain('piloting');

  const xpOnly = renderPoi({
    ...poiInfoFixture,
    interaction: { message: 'Prompt.', mission: { rewards: { piloting_xp: 2 } } },
  });
  expect(xpOnly).toContain('Piloting XP: 2');
  expect(xpOnly).not.toContain('accept_mission');

  for (const piloting_xp of [Number.NaN, Number.POSITIVE_INFINITY, '8', null, true] as const) {
    const stdout = renderInteractPoi({
      message: 'Offer.',
      mission: { title: 'T', mission_id: 'm', rewards: { piloting_xp } },
    });
    expect(stdout).toContain('T (m)');
    expect(stdout).toContain('Accept it with mission accept.');
    expect(stdout).not.toContain('Piloting XP');
  }

  const completion = renderInteractPoi({
    message: 'Done.',
    poi_id: 'sol_archive',
    completion: {
      mission_id: 'mission-done',
      title: 'Done',
      credits_earned: 1,
      message: 'Complete.',
      skill_xp_gained: { piloting: 9 },
      piloting_xp: 40,
      rewards: { piloting_xp: 40 },
    },
  });
  expect(completion).toContain('Skill XP: piloting +9');
  expect(completion).not.toContain('Piloting XP:');
});

test('get_poi prints nothing for an omitted interaction and skips an empty command', () => {
  expect(renderPoi(structuredClone(poiInfoFixture))).not.toContain('Interaction:');

  const emptyCommand = renderPoi({
    ...poiInfoFixture,
    interaction: { command: '', message: 'Prompt only.' },
  });
  expect(emptyCommand).not.toContain('Interaction:');
  expect(emptyCommand).toContain('Prompt only.');

  const notAnObject = renderPoi({ ...poiInfoFixture, interaction: 'interact_poi' });
  expect(notAnObject).not.toContain('Interaction:');
  expect(notAnObject).not.toContain('interact_poi');
});

const repeaterQuiet = {
  repeater_id: 'rep-sliver-1',
  name: 'Repeater Sliver',
  ship_class: 'sliver',
  hull: 0,
  max_hull: 40,
  shield: 0,
  max_shield: 12,
  in_battle: false,
};
const repeaterFighting = {
  repeater_id: 'rep-pane-2',
  name: 'Repeater Pane',
  ship_class: 'pane',
  hull: 80,
  max_hull: 80,
  shield: 20,
  max_shield: 20,
  in_battle: true,
};
const repeaterQuietLine = '  Repeater Sliver (sliver) - hull 0/40 - shield 0/12 - in battle no [rep-sliver-1]';
const repeaterFightingLine = '  Repeater Pane (pane) - hull 80/80 - shield 20/20 - in battle yes [rep-pane-2]';

test('get_nearby prints repeaters with an explicit 0 and yes or no', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    prizes: [{ prize_id: 'prize-1', ship_name: 'Dust', ship_class: 'skiff', status: 'available' }],
    prize_count: 1,
    repeaters: [repeaterQuiet, repeaterFighting],
    repeater_count: 2,
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).toContain('Repeaters (2):');
  expect(stdout).toContain(repeaterQuietLine);
  expect(stdout).toContain(repeaterFightingLine);
  expect(stdout.indexOf(repeaterFightingLine)).toBeGreaterThan(stdout.indexOf(repeaterQuietLine));
  expect(stdout.indexOf('Repeaters (2):')).toBeGreaterThan(stdout.indexOf('Prizes (1):'));
  expect(stdout).not.toContain('... and');
  expect(stdout).not.toContain('loot');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_nearby uses a larger finite repeater_count and says the list is shorter', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    repeaters: [repeaterQuiet],
    repeater_count: 4,
  });

  expect(stdout).toContain('Repeaters (4):');
  expect(stdout).toContain(repeaterQuietLine);
  expect(stdout).toContain('... and 3 more');
});

test('get_nearby keeps listed repeaters when repeater_count is smaller or not a finite total', () => {
  const smaller = renderNearbyTable('get_nearby', {
    nearby: [],
    repeaters: [repeaterQuiet, repeaterFighting],
    repeater_count: 1,
  });
  expect(smaller).toContain('Repeaters (2):');
  expect(smaller).not.toContain('Repeaters (1):');
  expect(smaller).toContain(repeaterQuietLine);
  expect(smaller).toContain(repeaterFightingLine);
  expect(smaller).not.toContain('... and');

  for (const repeater_count of ['4', Number.NaN, Number.POSITIVE_INFINITY, -1]) {
    const stdout = renderNearbyTable('get_nearby', {
      nearby: [],
      repeaters: [repeaterQuiet],
      repeater_count,
    });
    expect(stdout).toContain('Repeaters (1):');
    expect(stdout).not.toContain('Repeaters (4)');
    expect(stdout).not.toContain('Repeaters (-1)');
    expect(stdout).not.toContain('... and');
  }
});

test('get_nearby prints a positive repeater_count when repeaters is not an array', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    repeater_count: 3,
    repeaters: 'not-an-array',
  });

  expect(stdout).toContain('Repeaters (3):');
  expect(stdout).toContain('... and 3 more');
  expect(stdout).not.toContain('[');
});

test('get_nearby stays quiet when repeaters is empty and repeater_count is 0', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    repeaters: [],
    repeater_count: 0,
  });

  expectNearbyFormatterEngaged(stdout);
  expect(stdout).not.toContain('Repeaters');
});

test('get_nearby prints listed repeaters when repeater_count is omitted', () => {
  const stdout = renderNearbyTable('get_nearby', {
    nearby: [],
    repeaters: [repeaterQuiet],
  });

  expect(stdout).toContain('Repeaters (1):');
  expect(stdout).toContain(repeaterQuietLine);
  expect(stdout).not.toContain('... and');
});

test('subscribe_observation prints repeaters only when the array is non-empty', () => {
  const present = renderNearbyTable('subscribe_observation', {
    nearby: [],
    repeaters: [repeaterQuiet, repeaterFighting],
  });
  expect(present).toContain('Repeaters (2):');
  expect(present).toContain(repeaterQuietLine);
  expect(present).toContain(repeaterFightingLine);
  expect(present).not.toContain('... and');

  const empty = renderNearbyTable('subscribe_observation', { nearby: [], repeaters: [] });
  expectNearbyFormatterEngaged(empty);
  expect(empty).not.toContain('Repeaters');

  const omitted = renderNearbyTable('subscribe_observation', { nearby: [] });
  expect(omitted).not.toContain('Repeaters');
});

test('location snapshot prints nearby_repeaters and skips an omitted or empty array', () => {
  const withRepeaters = structuredClone(getLocationFixture) as {
    location: { nearby_repeaters?: unknown };
  };
  withRepeaters.location.nearby_repeaters = [repeaterQuiet];
  const printed = renderStructuredResult('get_location', withRepeaters, options, context).stdout.join('\n');
  expect(printed).toContain('Nearby Repeaters (1):');
  expect(printed).toContain(repeaterQuietLine);
  expect(printed.indexOf('Nearby Repeaters')).toBeGreaterThan(printed.indexOf('Nearby Pirates'));
  expect(printed.indexOf('Nearby NPCs')).toBeGreaterThan(printed.indexOf('Nearby Repeaters'));
  expect(printed).not.toContain('... and');
  expect(printed).not.toContain('loot');

  const empty = structuredClone(getLocationFixture) as { location: { nearby_repeaters?: unknown } };
  empty.location.nearby_repeaters = [];
  const emptyOut = renderStructuredResult('get_location', empty, options, context).stdout.join('\n');
  expect(emptyOut).not.toContain('Repeaters');

  const omitted = renderStructuredResult(
    'get_location',
    structuredClone(getLocationFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).not.toContain('Repeaters');
});

test('get_state location snapshot prints nearby_repeaters and get_status does not', () => {
  const state = structuredClone(getStateSnapshotFixture) as { location: { nearby_repeaters?: unknown } };
  state.location.nearby_repeaters = [repeaterFighting];
  const stateOut = renderStructuredResult('get_state', state, options, context).stdout.join('\n');
  expect(stateOut).toContain('Nearby Repeaters (1):');
  expect(stateOut).toContain(repeaterFightingLine);
  expect(stateOut.indexOf('Nearby Repeaters')).toBeGreaterThan(stateOut.indexOf('Nearby Leviathans'));
  expect(stateOut.indexOf('Nearby Empire NPCs')).toBeGreaterThan(stateOut.indexOf('Nearby Repeaters'));

  const status = structuredClone(getStatusFixture) as { location: { nearby_repeaters?: unknown } };
  status.location.nearby_repeaters = [repeaterQuiet, repeaterFighting];
  const statusOut = renderStructuredResult('get_status', status, options, context).stdout.join('\n');
  expect(statusOut).not.toContain('Repeaters');
  expect(statusOut).not.toContain('rep-sliver-1');
});

test('get_location prints star sightings after transit and before the unknown signature', () => {
  const location = {
    system_id: 'sol',
    system_name: 'Sol',
    poi_id: 'sol_belt',
    poi_name: 'Belt',
    in_transit: true,
    transit_type: 'pathfinder',
    transit_bearing: 270,
    transit_ticks_elapsed: 3,
    void_message: 'Stars thin out behind you.',
    unknown_signature: true,
    star_sightings: [
      { bearing: 11.25, temperature: 4100, brightness: 0.25 },
      { bearing: 0, temperature: -0, brightness: 8.5 },
      { bearing: 45 },
      { temperature: 'hot', bearing: Number.NaN, brightness: 0 },
      null,
      'skip',
    ],
  };
  const stdout = renderStructuredResult('get_location', { location }, options, context).stdout.join('\n');
  const transit = stdout.indexOf('Transit: pathfinder');
  const bearing = stdout.indexOf('Bearing: 270°');
  const voidLine = stdout.indexOf('Stars thin out behind you.');
  const sightings = stdout.indexOf('=== Star sightings ===');
  const unknown = stdout.indexOf('Unknown cloaked signature (not identified).');
  expect(transit).toBeGreaterThan(-1);
  expect(bearing).toBeGreaterThan(transit);
  expect(voidLine).toBeGreaterThan(bearing);
  expect(sightings).toBeGreaterThan(voidLine);
  expect(unknown).toBeGreaterThan(sightings);
  const header = stdout.split('\n').find((line) => line.includes('Bearing') && line.includes('Temperature'));
  expect(header).toBeDefined();
  expect(header?.indexOf('Bearing')).toBeLessThan(header?.indexOf('Temperature') ?? -1);
  expect(header?.indexOf('Temperature')).toBeLessThan(header?.indexOf('Brightness') ?? -1);
  expect(header).not.toContain('Name');
  expect(header).not.toContain('Distance');
  const block = stdout.slice(sightings, unknown);
  expect(block).not.toContain('°');
  expect(block).not.toContain('Name');
  expect(block).not.toContain('Distance');
  expect(stdout.indexOf('0.25')).toBeLessThan(stdout.indexOf('8.5'));
  expect(stdout).toContain('4100');
  expect(stdout).toContain('8.5');
  expect(stdout).not.toContain('hot');
  expect(stdout).not.toContain('NaN');
  expect(stdout).not.toContain('skip');
  expect(stdout).not.toContain('Stellar');
  expect(stdout).not.toContain('kelvin');
  const rows = stdout.split('=== Star sightings ===')[1]?.split('Unknown cloaked')[0] ?? '';
  const dataRows = rows.split('\n').filter((line) => line.includes('|') && !line.includes('Bearing'));
  expect(dataRows).toHaveLength(4);
  expect(dataRows[2]).toContain('45');
  expect(dataRows[3]).toContain('0');
  expect(dataRows[3]).not.toContain('hot');
});

test('get_location prints nothing for an omitted, empty, or non-array star_sightings', () => {
  const base = {
    system_id: 'sol',
    system_name: 'Sol',
    poi_id: 'sol_earth',
    poi_name: 'Earth',
  };
  const omitted = renderStructuredResult(
    'get_location',
    structuredClone(getLocationFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('=== Location ===');
  expect(omitted).not.toContain('Star sightings');

  for (const star_sightings of [[], { bearing: 1, temperature: 2, brightness: 3 }, '1', 0, null]) {
    const stdout = renderStructuredResult(
      'get_location',
      { location: { ...base, star_sightings } },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout).toContain('=== Location ===');
    expect(stdout).not.toContain('Star sightings');
  }

  const junk = renderStructuredResult(
    'get_location',
    { location: { ...base, star_sightings: [null, 'skip', 1] } },
    options,
    context,
  ).stdout.join('\n');
  expect(junk).not.toContain('Star sightings');

  const rootOnly = renderStructuredResult(
    'get_location',
    { location: base, star_sightings: [{ bearing: 1, temperature: 2, brightness: 3 }] },
    options,
    context,
  ).stdout.join('\n');
  expect(rootOnly).not.toContain('Star sightings');
});

test('get_state without star_sightings prints nothing and travel arrival ignores the key', () => {
  const state = renderStructuredResult('get_state', structuredClone(getStatusFixture), options, context).stdout.join(
    '\n',
  );
  expect(state).toContain('=== Location ===');
  expect(state).not.toContain('Star sightings');

  const sightings = [{ bearing: 10, temperature: 5000, brightness: 1 }];
  const travel = renderArrival('travel', {
    details: {
      action: 'travel',
      poi: 'Earth',
      poi_id: 'sol_earth',
      online_players: [],
      star_sightings: sightings,
    },
    location: {
      system_id: 'sol',
      poi_id: 'sol_earth',
      poi_name: 'Earth',
      nearby_players: [],
      star_sightings: sightings,
    },
  });
  expect(travel).toContain('Arrived at Earth');
  expect(travel).not.toContain('Star sightings');
  expect(travel).not.toContain('5000');

  const jump = renderArrival('jump', {
    details: schemaJumpDetails,
    location: {
      poi_id: 'procyon_a',
      poi_name: 'Procyon A',
      nearby_players: [],
      star_sightings: sightings,
    },
  });
  expect(jump).toContain('Arrived at Procyon A');
  expect(jump).not.toContain('Star sightings');
  expect(jump).not.toContain('5000');
});

test('get_location star sightings fixture keeps array order including 0', () => {
  const stdout = renderStructuredResult(
    'get_location',
    structuredClone(getLocationStarSightingsFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Star sightings ===');
  expect(stdout.indexOf('12.5')).toBeLessThan(stdout.indexOf('4.2'));
  expect(stdout.indexOf('4.2')).toBeLessThan(stdout.indexOf('3200.5'));
  expect(stdout).toContain('5800');
  expect(stdout).not.toContain('Star sightings (0)');
});
