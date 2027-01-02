import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BUNDLED_COMMAND_REGISTRY } from './command-registry';
import { cargoFixture, nearbyFixture, systemInfoFixture, viewMarketFixture } from './display/formatter-fixtures';
import {
  cacheIdsFromResponse,
  commandResolverFields,
  commandResolvesCachedIds,
  extractIdHints,
  formatCachedIdAmbiguity,
  formatCachedIdResolution,
  getIdCachePath,
  hintsForKind,
  idKindForCommandField,
  loadIdCacheSync,
  primaryResolverKind,
  printCachedIdSuggestions,
  printIds,
  printWhereCanI,
  resolveCachedId,
  STRICT_ID_RESOLUTION_POLICY,
  saveIdCache,
  searchItemHints,
  softIdResolutionPolicy,
} from './id-cache';

const OVERLAPPING_SAVE_KEYS = ['poi:sol_earth:get_system', 'ship:ship-1:list_ships', 'system:sol:get_system'];

function cachedIdKeys(sessionPath: string): string[] {
  return loadIdCacheSync(sessionPath)
    .map((hint) => `${hint.kind}:${hint.id}:${hint.sourceCommand}`)
    .sort();
}

function overlapSaveScript(moduleUrl: string): string {
  return [
    "import * as fs from 'node:fs';",
    `import { cacheIdsFromResponse } from ${JSON.stringify(moduleUrl)};`,
    'const rename = fs.promises.rename.bind(fs.promises);',
    'fs.promises.rename = async (from, to) => {',
    '  await Bun.sleep(200);',
    '  return rename(from, to);',
    '};',
    'const kind = process.argv[2];',
    'const sessionPath = process.argv[3];',
    "if (kind === 'ship') {",
    '  await cacheIdsFromResponse(',
    "    'list_ships',",
    "    { structuredContent: { ships: [{ id: 'ship-1', name: 'Manny' }] } },",
    '    sessionPath,',
    '  );',
    '} else {',
    '  await cacheIdsFromResponse(',
    "    'get_system',",
    '    {',
    '      structuredContent: {',
    "        system: { id: 'sol', name: 'Sol', pois: [{ id: 'sol_earth', name: 'Earth' }] },",
    '      },',
    '    },',
    '    sessionPath,',
    '  );',
    '}',
    '',
  ].join('\n');
}

describe('id cache', () => {
  test('extracts POI and system IDs from get_system output', () => {
    const hints = extractIdHints('get_system', systemInfoFixture, '2026-05-18T00:00:00.000Z');

    expect(hints).toContainEqual(
      expect.objectContaining({ kind: 'poi', id: 'sol_earth', name: 'Earth', sourceCommand: 'get_system' }),
    );
    expect(hints).toContainEqual(
      expect.objectContaining({ kind: 'system', id: 'alpha_centauri', name: 'Alpha Centauri' }),
    );
  });

  test('records station base_id on a single poi hint from system.pois, get_poi, and get_base', () => {
    const systemHints = extractIdHints(
      'get_system',
      {
        ...systemInfoFixture,
        system: {
          ...systemInfoFixture.system,
          pois: [{ id: 'sol_earth', name: 'Earth', type: 'planet', has_base: true, base_id: 'earth_station' }],
        },
      },
      '2026-05-18T00:00:00.000Z',
    );
    const earthHints = systemHints.filter((hint) => hint.kind === 'poi' && hint.name === 'Earth');

    expect(new Set(earthHints.map((hint) => hint.id))).toEqual(new Set(['sol_earth']));
    expect(earthHints).toContainEqual(
      expect.objectContaining({
        kind: 'poi',
        id: 'sol_earth',
        name: 'Earth',
        context: expect.objectContaining({ base_id: 'earth_station', type: 'planet', has_base: true }),
      }),
    );

    const poiHints = extractIdHints(
      'get_poi',
      {
        poi: { id: 'sol_earth', name: 'Earth', type: 'planet', system_id: 'sol', base_id: 'earth_station' },
        base: { id: 'earth_station', poi_id: 'sol_earth', name: 'Earth Station' },
      },
      '2026-05-18T00:00:00.000Z',
    );
    expect(poiHints.filter((hint) => hint.kind === 'poi' && hint.id === 'sol_earth')).toHaveLength(1);
    expect(poiHints).toContainEqual(
      expect.objectContaining({
        kind: 'poi',
        id: 'sol_earth',
        name: 'Earth',
        context: expect.objectContaining({ base_id: 'earth_station' }),
      }),
    );

    const baseHints = extractIdHints(
      'get_base',
      { base: { id: 'earth_station', poi_id: 'sol_earth', name: 'Earth Station' } },
      '2026-05-18T00:00:00.000Z',
    );
    expect(baseHints.filter((hint) => hint.kind === 'poi')).toHaveLength(1);
    expect(baseHints).toContainEqual(
      expect.objectContaining({
        kind: 'poi',
        id: 'sol_earth',
        name: 'Earth Station',
        sourceCommand: 'get_base',
        context: { base_id: 'earth_station' },
      }),
    );
  });

  test('travel earth stays unique when the cached POI also has context.base_id', () => {
    const hints = extractIdHints(
      'get_system',
      {
        ...systemInfoFixture,
        system: {
          ...systemInfoFixture.system,
          pois: [{ id: 'sol_earth', name: 'Earth', type: 'planet', has_base: true, base_id: 'earth_station' }],
        },
      },
      '2026-05-18T00:00:00.000Z',
    );

    expect(
      new Set(
        hints
          .filter((hint) => hint.kind === 'poi' && (hint.name || '').toLowerCase() === 'earth')
          .map((hint) => hint.id),
      ),
    ).toEqual(new Set(['sol_earth']));
    expect(resolveCachedId('poi', 'earth', hints)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'sol_earth', match: 'exact' }),
    );
  });

  test('exact Base ID pass-through does not rewrite to the POI id', () => {
    const hints = [
      {
        kind: 'poi' as const,
        id: 'sol_earth',
        name: 'Earth',
        sourceCommand: 'get_system',
        seenAt: '2026-05-18T00:00:00.000Z',
        context: { type: 'planet', has_base: true, base_id: 'earth_station' },
      },
    ];

    expect(resolveCachedId('poi', 'earth_station', hints)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'earth_station', match: 'exact' }),
    );
    expect(resolveCachedId('poi', 'sol_earth', hints)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'sol_earth', match: 'exact' }),
    );
  });

  test('unique prefix of Base ID expands to the full context.base_id, never the typed prefix', () => {
    const hints = [
      {
        kind: 'poi' as const,
        id: 'sol_earth',
        name: 'Earth',
        sourceCommand: 'get_system',
        seenAt: '2026-05-18T00:00:00.000Z',
        context: { base_id: 'earth_station' },
      },
    ];
    const soft = softIdResolutionPolicy('poi');

    expect(resolveCachedId('poi', 'earth_st', hints, soft)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'earth_station', match: 'prefix' }),
    );
    expect(resolveCachedId('poi', 'earth_st', hints)).toEqual({ type: 'unresolved', value: 'earth_st' });
    // id/name win when the same prefix also matches the POI name.
    expect(resolveCachedId('poi', 'ear', hints, soft)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'sol_earth', match: 'prefix' }),
    );
    expect(resolveCachedId('poi', 'station', hints, soft)).toEqual({ type: 'unresolved', value: 'station' });
  });

  test('item and facility context.base_id are not ID-resolution candidates', () => {
    const itemHints = extractIdHints('market_view', viewMarketFixture, '2026-05-18T00:00:00.000Z');
    expect(itemHints.some((hint) => hint.kind === 'item' && hint.context?.base_id === 'earth_station')).toBe(true);
    expect(resolveCachedId('item', 'earth_station', itemHints)).toEqual({
      type: 'unresolved',
      value: 'earth_station',
    });
    expect(resolveCachedId('item', 'earth_st', itemHints, softIdResolutionPolicy('item'))).toEqual({
      type: 'unresolved',
      value: 'earth_st',
    });

    const facilityHints = extractIdHints(
      'facility_list',
      {
        facilities: [
          { facility_id: 'facility-1', name: 'Fuel Bunker', facility_type: 'fuel_bunker', base_id: 'earth_station' },
          { facility_id: 'facility-2', name: 'Shipyard', facility_type: 'shipyard', base_id: 'earth_station' },
        ],
      },
      '2026-05-18T00:00:00.000Z',
    );
    expect(
      facilityHints.filter((hint) => hint.kind === 'facility' && hint.context?.base_id === 'earth_station'),
    ).toHaveLength(2);
    expect(resolveCachedId('facility', 'earth_station', facilityHints)).toEqual({
      type: 'unresolved',
      value: 'earth_station',
    });
    expect(resolveCachedId('facility', 'earth_st', facilityHints, softIdResolutionPolicy('facility'))).toEqual({
      type: 'unresolved',
      value: 'earth_st',
    });
  });

  test('poi id of one hint wins over another hint whose context.base_id equals that id', () => {
    const hints = [
      {
        kind: 'poi' as const,
        id: 'sol_earth',
        name: 'Earth',
        sourceCommand: 'get_system',
        seenAt: '2026-05-18T00:00:00.000Z',
        context: { base_id: 'earth_station' },
      },
      {
        kind: 'poi' as const,
        id: 'sol_mars',
        name: 'Mars',
        sourceCommand: 'get_system',
        seenAt: '2026-05-18T00:01:00.000Z',
        context: { base_id: 'sol_earth' },
      },
    ];

    const result = resolveCachedId('poi', 'sol_earth', hints);
    expect(result).toEqual(expect.objectContaining({ type: 'resolved', value: 'sol_earth', match: 'exact' }));
    if (result.type !== 'resolved') throw new Error('expected resolved');
    expect(result.hint.id).toBe('sol_earth');
    expect(result.hint.name).toBe('Earth');
  });

  test('extracts item and player IDs from common query outputs', () => {
    const cargoHints = extractIdHints('get_cargo', cargoFixture, '2026-05-18T00:00:00.000Z');
    const marketHints = extractIdHints('market_view', viewMarketFixture, '2026-05-18T00:00:00.000Z');
    const nearbyHints = extractIdHints('get_nearby', nearbyFixture, '2026-05-18T00:00:00.000Z');

    expect(cargoHints).toContainEqual(expect.objectContaining({ kind: 'item', id: 'ore_iron', name: 'Iron Ore' }));
    expect(marketHints).toContainEqual(expect.objectContaining({ kind: 'item', id: 'fuel_cell', name: 'Fuel Cell' }));
    expect(nearbyHints).toContainEqual(expect.objectContaining({ kind: 'player', id: 'Marlowe', name: 'Marlowe' }));
  });

  test('extracts ship IDs from stored ship listings', () => {
    const hints = extractIdHints(
      'list_ships',
      {
        ships: [
          {
            ship_id: 'ship-1',
            class_id: 'dust_devil',
            class_name: 'Dust Devil',
            location_base_id: 'earth_station',
            is_active: false,
          },
        ],
        count: 1,
      },
      '2026-05-18T00:00:00.000Z',
    );

    expect(hints).toContainEqual(
      expect.objectContaining({
        kind: 'ship',
        id: 'ship-1',
        name: 'dust_devil',
        context: expect.objectContaining({ class_name: 'Dust Devil', location_base_id: 'earth_station' }),
      }),
    );
  });

  test('extracts faction IDs from faction-shaped responses', () => {
    const hints = extractIdHints(
      'faction_list',
      {
        factions: [
          {
            faction_id: 'smc',
            tag: 'SMC',
            name: 'Space Mining Collective',
          },
        ],
      },
      '2026-05-18T00:00:00.000Z',
    );

    expect(hints).toContainEqual(
      expect.objectContaining({
        kind: 'faction',
        id: 'smc',
        name: 'SMC',
      }),
    );
  });

  test('extracts drone and wreck IDs from common responses', () => {
    const droneHints = extractIdHints(
      'drone_list',
      { drones: [{ drone_id: 'drone-1', name: 'Survey Drone', status: 'loaded' }] },
      '2026-05-18T00:00:00.000Z',
    );
    const wreckHints = extractIdHints(
      'wreck_list',
      { wrecks: [{ wreck_id: 'wreck-1', ship_class: 'Skiff', ticks_remaining: 5 }] },
      '2026-05-18T00:00:00.000Z',
    );

    expect(droneHints).toContainEqual(expect.objectContaining({ kind: 'drone', id: 'drone-1', name: 'Survey Drone' }));
    expect(wreckHints).toContainEqual(
      expect.objectContaining({ kind: 'wreck', id: 'wreck-1', name: 'Skiff', sourceCommand: 'wreck_list' }),
    );
  });

  test('extracts facility and listing IDs from facility responses', () => {
    const hints = extractIdHints(
      'facility_list',
      {
        facilities: [{ facility_id: 'facility-1', name: 'Fuel Bunker', facility_type: 'fuel_bunker' }],
        listings: [{ listing_id: 'listing-1', facility_id: 'facility-1', name: 'Fuel Bunker' }],
      },
      '2026-05-18T00:00:00.000Z',
    );

    expect(hints).toContainEqual(expect.objectContaining({ kind: 'facility', id: 'facility-1', name: 'Fuel Bunker' }));
    expect(hints).toContainEqual(expect.objectContaining({ kind: 'listing', id: 'listing-1', name: 'Fuel Bunker' }));
  });

  test('extracts package IDs from inspect and cargo package: items', () => {
    const inspectHints = extractIdHints(
      'inspect',
      {
        id: 'package:pkg_abc',
        kind: 'package',
        package: {
          package_id: 'pkg_abc',
          label: 'Main Belt Survey Supplies',
          size: 100,
          created_at: '2026-07-16T12:00:00Z',
        },
      },
      '2026-05-18T00:00:00.000Z',
    );
    const cargoHints = extractIdHints(
      'get_cargo',
      {
        cargo: [
          { item_id: 'package:pkg_xyz', item_name: 'Smelter Feedstock', quantity: 1, size: 100 },
          { item_id: 'ore_iron', item_name: 'Iron Ore', quantity: 5, size: 5 },
        ],
      },
      '2026-05-18T00:00:00.000Z',
    );

    expect(inspectHints).toContainEqual(
      expect.objectContaining({
        kind: 'package',
        id: 'pkg_abc',
        name: 'Main Belt Survey Supplies',
        context: expect.objectContaining({ size: 100, created_at: '2026-07-16T12:00:00Z' }),
      }),
    );
    // Nested package payload should win; no thin top-level overwrite dropping context.
    expect(inspectHints.filter((hint) => hint.kind === 'package' && hint.id === 'pkg_abc')).toHaveLength(1);
    expect(cargoHints).toContainEqual(
      expect.objectContaining({ kind: 'package', id: 'pkg_xyz', name: 'Smelter Feedstock' }),
    );
    expect(cargoHints).toContainEqual(expect.objectContaining({ kind: 'item', id: 'package:pkg_xyz' }));
    expect(cargoHints).toContainEqual(expect.objectContaining({ kind: 'item', id: 'ore_iron' }));
  });

  test('list_battles envelope extracts no id hints', () => {
    const hints = extractIdHints(
      'list_battles',
      {
        battles: [
          {
            battle_id: 'a1b2c3d4e5f6789012345678abcdef01',
            system_id: 'sol',
            system_name: 'Sol',
            origin_poi: 'sol_belt',
            player_names: ['Marlowe'],
            destroyed_names: ['Rust Bucket'],
            captures: [
              {
                ship_id: 'e1b2c3d4e5f6789012345678abcdef05',
                captor_id: 'player-1',
                captor_username: 'Marlowe',
                prize_id: 'f1b2c3d4e5f6789012345678abcdef06',
              },
            ],
          },
        ],
        has_more: true,
        total: 1525902,
      },
      '2026-05-18T00:00:00.000Z',
    );

    expect(hints).toEqual([]);
  });

  test('resolves package: inspect form to bare cached package_id', () => {
    const hints = [
      {
        kind: 'package' as const,
        id: 'pkg_abc',
        name: 'Main Belt Survey Supplies',
        sourceCommand: 'inspect',
        seenAt: '2026-05-18T00:00:00.000Z',
        context: { size: 100 },
      },
    ];

    expect(resolveCachedId('package', 'package:pkg_abc', hints)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'pkg_abc', match: 'exact' }),
    );
    expect(resolveCachedId('package', 'pkg_abc', hints)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'pkg_abc', match: 'exact' }),
    );
    // Uncached package: form still normalizes to the bare instance id for API fields.
    expect(resolveCachedId('package', 'package:unknown_pkg', hints)).toEqual({
      type: 'unresolved',
      value: 'unknown_pkg',
    });
  });

  test('get_base populates poi cache with context.base_id', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-base-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');

    await cacheIdsFromResponse(
      'get_base',
      { structuredContent: { base: { id: 'earth_station', poi_id: 'sol_earth', name: 'Earth Station' } } },
      sessionPath,
    );

    expect(hintsForKind('poi', loadIdCacheSync(sessionPath))).toContainEqual(
      expect.objectContaining({
        kind: 'poi',
        id: 'sol_earth',
        name: 'Earth Station',
        sourceCommand: 'get_base',
        context: { base_id: 'earth_station' },
      }),
    );
  });

  test('get_system then get_base still resolves travel earth to the POI id', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-earth-seq-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');

    await cacheIdsFromResponse(
      'get_system',
      {
        structuredContent: {
          ...systemInfoFixture,
          system: {
            ...systemInfoFixture.system,
            pois: [{ id: 'sol_earth', name: 'Earth', type: 'planet', has_base: true, base_id: 'earth_station' }],
          },
        },
      },
      sessionPath,
      { now: () => new Date('2026-05-18T00:00:00.000Z') },
    );
    await cacheIdsFromResponse(
      'get_base',
      { structuredContent: { base: { id: 'earth_station', poi_id: 'sol_earth', name: 'Earth Station' } } },
      sessionPath,
      { now: () => new Date('2026-05-18T00:01:00.000Z') },
    );

    expect(resolveCachedId('poi', 'earth', loadIdCacheSync(sessionPath))).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'sol_earth', match: 'exact' }),
    );
  });

  test('mergeHints keeps prior context.base_id when a later same-key poi omits it', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-merge-base-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');

    await cacheIdsFromResponse(
      'get_system',
      {
        structuredContent: {
          system: {
            id: 'sol',
            name: 'Sol',
            pois: [{ id: 'sol_earth', name: 'Earth', type: 'planet', has_base: true, base_id: 'earth_station' }],
          },
        },
      },
      sessionPath,
      { now: () => new Date('2026-05-18T00:00:00.000Z') },
    );
    await cacheIdsFromResponse(
      'get_system',
      {
        structuredContent: {
          system: {
            id: 'sol',
            name: 'Sol',
            pois: [{ id: 'sol_earth', name: 'Earth', type: 'planet' }],
          },
          poi: { id: 'sol_earth', name: 'Earth', type: 'planet' },
        },
      },
      sessionPath,
      { now: () => new Date('2026-05-18T00:01:00.000Z') },
    );

    expect(hintsForKind('poi', loadIdCacheSync(sessionPath))).toContainEqual(
      expect.objectContaining({
        kind: 'poi',
        id: 'sol_earth',
        sourceCommand: 'get_system',
        context: expect.objectContaining({ base_id: 'earth_station' }),
      }),
    );
  });

  test('an older list_ships response does not replace a newer location', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-stored-newer-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');
    const cachePath = getIdCachePath(sessionPath);
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(
      cachePath,
      `${JSON.stringify(
        {
          version: 1,
          hints: [
            {
              kind: 'ship',
              id: 'ship-1',
              name: 'Manny',
              sourceCommand: 'list_ships',
              seenAt: '2026-05-18T00:01:00.000Z',
              context: { is_active: true, location: 'sol' },
            },
          ],
        },
        null,
        2,
      )}\n`,
    );

    await cacheIdsFromResponse(
      'list_ships',
      { structuredContent: { ships: [{ id: 'ship-1', name: 'Manny', is_active: true, location: 'earth_station' }] } },
      sessionPath,
      { now: () => new Date('2026-05-18T00:00:00.000Z') },
    );

    expect(loadIdCacheSync(sessionPath)).toEqual([
      {
        kind: 'ship',
        id: 'ship-1',
        name: 'Manny',
        sourceCommand: 'list_ships',
        seenAt: '2026-05-18T00:01:00.000Z',
        context: { is_active: true, location: 'sol' },
      },
    ]);
  });

  test('an empty newer name does not wipe a stored name', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-empty-name-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');
    const cachePath = getIdCachePath(sessionPath);
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(
      cachePath,
      `${JSON.stringify(
        {
          version: 1,
          hints: [
            {
              kind: 'ship',
              id: 'ship-1',
              name: 'Manny',
              sourceCommand: 'list_ships',
              seenAt: '2026-05-18T00:00:00.000Z',
              context: { location: 'sol' },
            },
          ],
        },
        null,
        2,
      )}\n`,
    );

    await cacheIdsFromResponse(
      'list_ships',
      { structuredContent: { ships: [{ id: 'ship-1', location: 'earth_station' }] } },
      sessionPath,
      { now: () => new Date('2026-05-18T00:01:00.000Z') },
    );

    expect(loadIdCacheSync(sessionPath)).toEqual([
      {
        kind: 'ship',
        id: 'ship-1',
        name: 'Manny',
        sourceCommand: 'list_ships',
        seenAt: '2026-05-18T00:01:00.000Z',
        context: { location: 'earth_station' },
      },
    ]);
  });

  test('a context key only the older sighting had is kept', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-older-context-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');
    const cachePath = getIdCachePath(sessionPath);
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(
      cachePath,
      `${JSON.stringify(
        {
          version: 1,
          hints: [
            {
              kind: 'ship',
              id: 'ship-1',
              name: 'Manny',
              sourceCommand: 'list_ships',
              seenAt: '2026-05-18T00:01:00.000Z',
              context: { location: 'sol' },
            },
          ],
        },
        null,
        2,
      )}\n`,
    );

    await cacheIdsFromResponse(
      'list_ships',
      {
        structuredContent: {
          ships: [{ id: 'ship-1', name: 'Rock Skipper', is_active: false, location: 'earth_station' }],
        },
      },
      sessionPath,
      { now: () => new Date('2026-05-18T00:00:00.000Z') },
    );

    expect(loadIdCacheSync(sessionPath)).toEqual([
      {
        kind: 'ship',
        id: 'ship-1',
        name: 'Manny',
        sourceCommand: 'list_ships',
        seenAt: '2026-05-18T00:01:00.000Z',
        context: { is_active: false, location: 'sol' },
      },
    ]);
  });

  test('a stale get_system keeps the later poi fields and the newer cache', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-double-poi-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');
    const cachePath = getIdCachePath(sessionPath);
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(
      cachePath,
      `${JSON.stringify(
        {
          version: 1,
          hints: [
            {
              kind: 'poi',
              id: 'sol_earth',
              name: 'Earth Station',
              sourceCommand: 'get_system',
              seenAt: '2026-05-18T00:01:00.000Z',
              context: { base_id: 'earth_station' },
            },
          ],
        },
        null,
        2,
      )}\n`,
    );

    await cacheIdsFromResponse(
      'get_system',
      {
        structuredContent: {
          system: {
            id: 'sol',
            name: 'Sol',
            pois: [{ id: 'sol_earth', name: 'Earth', type: 'planet', has_base: true }],
          },
          poi: { id: 'sol_earth', name: 'Surface', type: 'station', system_id: 'sol' },
        },
      },
      sessionPath,
      { now: () => new Date('2026-05-18T00:00:00.000Z') },
    );

    expect(loadIdCacheSync(sessionPath).find((hint) => hint.kind === 'poi' && hint.id === 'sol_earth')).toEqual({
      kind: 'poi',
      id: 'sol_earth',
      name: 'Earth Station',
      sourceCommand: 'get_system',
      seenAt: '2026-05-18T00:01:00.000Z',
      context: { type: 'station', has_base: true, system_id: 'sol', base_id: 'earth_station' },
    });
  });

  test('an empty newer name keeps the later of two older list_ships rows', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-two-older-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');
    const cachePath = getIdCachePath(sessionPath);
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(
      cachePath,
      `${JSON.stringify(
        {
          version: 1,
          hints: [
            {
              kind: 'ship',
              id: 'ship-1',
              name: '',
              sourceCommand: 'list_ships',
              seenAt: '2026-05-18T00:01:00.000Z',
            },
          ],
        },
        null,
        2,
      )}\n`,
    );

    await cacheIdsFromResponse(
      'list_ships',
      {
        structuredContent: {
          ships: [
            { id: 'ship-1', name: 'First', is_active: true },
            { id: 'ship-1', name: 'Second', is_active: false },
          ],
        },
      },
      sessionPath,
      { now: () => new Date('2026-05-18T00:00:00.000Z') },
    );

    expect(loadIdCacheSync(sessionPath)).toEqual([
      {
        kind: 'ship',
        id: 'ship-1',
        name: 'Second',
        sourceCommand: 'list_ships',
        seenAt: '2026-05-18T00:01:00.000Z',
        context: { is_active: false },
      },
    ]);
  });

  test('persists hints next to the active session path', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');

    await cacheIdsFromResponse('get_cargo', { structuredContent: cargoFixture }, sessionPath);

    const hints = loadIdCacheSync(sessionPath);
    expect(hintsForKind('item', hints)).toContainEqual(expect.objectContaining({ id: 'ore_iron' }));
    expect(searchItemHints('iron', hints)).toContainEqual(expect.objectContaining({ id: 'ore_iron' }));
  });

  test('cache writes preserve existing valid cache contents', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');
    const cachePath = getIdCachePath(sessionPath);
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(
      cachePath,
      `${JSON.stringify(
        {
          version: 1,
          hints: [
            {
              kind: 'system',
              id: 'alpha_centauri',
              name: 'Alpha Centauri',
              sourceCommand: 'get_system',
              seenAt: '2026-05-18T00:00:00.000Z',
            },
          ],
        },
        null,
        2,
      )}\n`,
    );

    await cacheIdsFromResponse('get_cargo', { structuredContent: cargoFixture }, sessionPath);

    const cache = JSON.parse(fs.readFileSync(cachePath, 'utf-8')) as {
      hints: Array<{ kind: string; id: string }>;
    };
    expect(cache.hints).toContainEqual(expect.objectContaining({ kind: 'system', id: 'alpha_centauri' }));
    expect(cache.hints).toContainEqual(expect.objectContaining({ kind: 'item', id: 'ore_iron' }));
  });

  test('catalog_dump responses do not change the on-disk ID cache', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-catalog-dump-'));
    const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');
    const cachePath = getIdCachePath(sessionPath);
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    const existing = `${JSON.stringify(
      {
        version: 1,
        hints: [
          {
            kind: 'poi',
            id: 'sol_earth',
            name: 'Earth',
            sourceCommand: 'get_system',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      },
      null,
      2,
    )}\n`;
    fs.writeFileSync(cachePath, existing);

    await cacheIdsFromResponse(
      'catalog_dump',
      {
        structuredContent: {
          version: '0.596.2',
          items: [{ id: 'energy_crystal', name: 'Energy Crystal' }],
          ships: [{ id: 'ship-1', name: 'Viper' }],
          facilities: [{ id: 'fac-1', name: 'Smelter' }],
        },
      },
      sessionPath,
    );

    expect(fs.readFileSync(cachePath, 'utf-8')).toBe(existing);
  });

  test('cacheIdsFromResponse accepts a deterministic clock for seenAt', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-'));
    const sessionPath = path.join(tempDir, 'pilot.json');

    await cacheIdsFromResponse('get_cargo', { structuredContent: cargoFixture }, sessionPath, {
      now: () => new Date('2026-05-20T12:34:56.000Z'),
    });

    const hints = loadIdCacheSync(sessionPath);
    expect(hints.length).toBeGreaterThan(0);
    expect(hints.every((hint) => hint.seenAt === '2026-05-20T12:34:56.000Z')).toBe(true);
  });

  test('saveIdCache writes through a cleaned-up 0600 cache file', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-'));
    const sessionPath = path.join(tempDir, 'pilot.json');

    await saveIdCache(
      [
        {
          kind: 'item',
          id: 'ore_iron',
          name: 'Iron Ore',
          sourceCommand: 'get_cargo',
          seenAt: '2026-05-18T00:00:00.000Z',
        },
      ],
      sessionPath,
    );

    const cachePath = getIdCachePath(sessionPath);
    const cache = JSON.parse(fs.readFileSync(cachePath, 'utf-8')) as {
      version: number;
      hints: Array<{ id: string }>;
    };
    expect(cache.version).toBe(1);
    expect(cache.hints).toContainEqual(expect.objectContaining({ id: 'ore_iron' }));
    if (process.platform !== 'win32') {
      expect(fs.statSync(cachePath).mode & 0o777).toBe(0o600);
    }
    expect(fs.readdirSync(tempDir).filter((entry) => entry.endsWith('.tmp'))).toEqual([]);
  });

  test('strict default resolves exact id/name only; soft opt-in enables prefix/substring', () => {
    const hints = [
      {
        kind: 'item' as const,
        id: 'ore_iron',
        name: 'Iron Ore',
        sourceCommand: 'get_cargo',
        seenAt: '2026-05-18T00:00:00.000Z',
      },
      {
        kind: 'item' as const,
        id: 'fuel_cell',
        name: 'Fuel Cell',
        sourceCommand: 'view_market',
        seenAt: '2026-05-18T00:01:00.000Z',
      },
    ];
    const soft = softIdResolutionPolicy('item');

    // Exact id (case) and exact name always work under strict.
    expect(resolveCachedId('item', 'ORE_IRON', hints)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'ore_iron', match: 'exact' }),
    );
    expect(resolveCachedId('item', 'Iron Ore', hints)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'ore_iron', match: 'exact' }),
    );
    // Prefix/substring pass through under default strict policy.
    expect(resolveCachedId('item', 'fuel', hints)).toEqual({ type: 'unresolved', value: 'fuel' });
    expect(resolveCachedId('item', 'cell', hints)).toEqual({ type: 'unresolved', value: 'cell' });
    expect(resolveCachedId('item', 'gold', hints)).toEqual({ type: 'unresolved', value: 'gold' });
    // Soft policy restores prefix + substring for non-map kinds.
    expect(resolveCachedId('item', 'fuel', hints, soft)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'fuel_cell', match: 'prefix' }),
    );
    expect(resolveCachedId('item', 'cell', hints, soft)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'fuel_cell', match: 'substring' }),
    );
    expect(resolveCachedId('item', 'fuel', hints, STRICT_ID_RESOLUTION_POLICY)).toEqual({
      type: 'unresolved',
      value: 'fuel',
    });
  });

  test('soft system/poi policy allows unique prefix but never substring (haven/crosshaven)', () => {
    const systemHints = [
      {
        kind: 'system' as const,
        id: 'crosshaven',
        name: 'Crosshaven',
        sourceCommand: 'get_map',
        seenAt: '2026-05-18T00:00:00.000Z',
      },
    ];
    const softSystem = softIdResolutionPolicy('system');
    const softPoi = softIdResolutionPolicy('poi');

    // Incident class: substring must never rewrite haven → crosshaven.
    expect(resolveCachedId('system', 'haven', systemHints)).toEqual({ type: 'unresolved', value: 'haven' });
    expect(resolveCachedId('system', 'haven', systemHints, softSystem)).toEqual({
      type: 'unresolved',
      value: 'haven',
    });
    // Unique prefix still works when soft is on.
    expect(resolveCachedId('system', 'cro', systemHints, softSystem)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'crosshaven', match: 'prefix' }),
    );
    expect(resolveCachedId('system', 'cro', systemHints)).toEqual({ type: 'unresolved', value: 'cro' });

    const poiHints = [
      {
        kind: 'poi' as const,
        id: 'node_beta_industrial_station',
        name: 'Node Beta Industrial Station',
        sourceCommand: 'get_system',
        seenAt: '2026-05-18T00:00:00.000Z',
      },
    ];
    expect(resolveCachedId('poi', 'node_beta', poiHints, softPoi)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'node_beta_industrial_station', match: 'prefix' }),
    );
    // Substring of a longer id/name must not rewrite under soft poi policy.
    expect(resolveCachedId('poi', 'industrial', poiHints, softPoi)).toEqual({
      type: 'unresolved',
      value: 'industrial',
    });
  });

  test('reports ambiguity for partial matches across multiple cached IDs when soft is enabled', () => {
    const hints = [
      {
        kind: 'item' as const,
        id: 'ore_iron',
        name: 'Iron Ore',
        sourceCommand: 'get_cargo',
        seenAt: '2026-05-18T00:00:00.000Z',
      },
      {
        kind: 'item' as const,
        id: 'iron_plate',
        name: 'Iron Plate',
        sourceCommand: 'catalog',
        seenAt: '2026-05-18T00:01:00.000Z',
      },
    ];
    const soft = softIdResolutionPolicy('item');

    // Under strict, unique soft would not run — iron is unresolved (not ambiguous).
    expect(resolveCachedId('item', 'iron', hints)).toEqual({ type: 'unresolved', value: 'iron' });

    const result = resolveCachedId('item', 'iron', hints, soft);

    expect(result.type).toBe('ambiguous');
    if (result.type !== 'ambiguous') throw new Error('expected ambiguity');
    expect(result.matches.map((hint) => hint.id)).toEqual(['iron_plate', 'ore_iron']);
  });

  test('formatCachedIdAmbiguity truncates long match lists', () => {
    const matches = Array.from({ length: 10 }, (_, index) => ({
      kind: 'item' as const,
      id: `ore_${index + 1}`,
      name: `Ore ${index + 1}`,
      sourceCommand: 'catalog',
      seenAt: `2026-05-18T00:0${index}:00.000Z`,
    }));

    const lines = formatCachedIdAmbiguity('sell', 'item_id', {
      type: 'ambiguous',
      kind: 'item',
      query: 'ore',
      matches,
    });

    expect(lines.filter((line) => line.includes('ore_'))).toHaveLength(8);
    expect(lines.join('\n')).toContain('...and 2 more');
  });

  test('formatCachedIdAmbiguity supports explicit plain output', () => {
    const lines = formatCachedIdAmbiguity(
      'sell',
      'item_id',
      {
        type: 'ambiguous',
        kind: 'item',
        query: 'ore',
        matches: [
          {
            kind: 'item',
            id: 'ore_iron',
            name: 'Iron Ore',
            sourceCommand: 'catalog',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      },
      { plain: true },
    );

    expect(lines.join('\n')).toContain('Ambiguous cached item match');
    expect(lines.join('\n')).not.toContain('\x1b[');
  });

  test('printCachedIdSuggestions respects explicit quiet output', async () => {
    const sessionPath = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-quiet-test-')),
      'pilot.json',
    );
    await saveIdCache(
      [
        {
          kind: 'item',
          id: 'ore_iron',
          name: 'Iron Ore',
          sourceCommand: 'get_cargo',
          seenAt: '2026-05-18T00:00:00.000Z',
        },
      ],
      sessionPath,
    );
    const stderr: string[] = [];

    printCachedIdSuggestions(
      'sell',
      'item_id',
      sessionPath,
      { out() {}, err: (message = '') => stderr.push(message) },
      {
        quiet: true,
      },
    );

    expect(stderr).toEqual([]);
  });

  test('printIds includes base_id on poi hints', async () => {
    const sessionPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-poi-base-')), 'pilot.json');
    await saveIdCache(
      [
        {
          kind: 'poi',
          id: 'sol_earth',
          name: 'Earth',
          sourceCommand: 'get_system',
          seenAt: '2026-05-18T00:00:00.000Z',
          context: { type: 'planet', has_base: true, base_id: 'earth_station' },
        },
      ],
      sessionPath,
    );
    const stdout: string[] = [];

    printIds('poi', sessionPath, { out: (message = '') => stdout.push(message), err() {} }, undefined, {
      plain: true,
    });

    expect(stdout.join('\n')).toContain('sol_earth (Earth)');
    expect(stdout.join('\n')).toContain('base_id=earth_station');
  });

  test('printIds supports explicit plain output', async () => {
    const sessionPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-ids-test-')), 'pilot.json');
    await saveIdCache(
      [
        {
          kind: 'item',
          id: 'ore_iron',
          name: 'Iron Ore',
          sourceCommand: 'get_cargo',
          seenAt: '2026-05-18T00:00:00.000Z',
        },
      ],
      sessionPath,
    );
    const stdout: string[] = [];

    printIds('item', sessionPath, { out: (message = '') => stdout.push(message), err() {} }, undefined, {
      plain: true,
    });

    expect(stdout.join('\n')).toContain('item IDs');
    expect(stdout.join('\n')).not.toContain('\x1b[');
  });

  test('empty ship ID cache lists cache-populating commands only', () => {
    const sessionPath = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-ship-empty-')),
      'pilot.json',
    );
    const stdout: string[] = [];

    printIds('ship', sessionPath, { out: (message = '') => stdout.push(message), err() {} });

    const output = stdout.join('\n');
    expect(output).toContain('list_ships');
    expect(output).toContain('storage view');
    expect(output).not.toContain('faction_garages');
    expect(output).not.toContain('faction garages');
  });

  test('empty player ID cache suggests get_nearby only', () => {
    const sessionPath = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-player-empty-')),
      'pilot.json',
    );
    const stdout: string[] = [];

    printIds('player', sessionPath, { out: (message = '') => stdout.push(message), err() {} });

    const output = stdout.join('\n');
    expect(output).toContain('get_nearby');
    expect(output).not.toContain('get_system_agents');
    expect(output).not.toContain('get_system');
  });

  test('extractIdHints still caches player ids from get_system_agents agents', () => {
    const hints = extractIdHints(
      'get_system_agents',
      { agents: [{ player_id: 'player-1', username: 'Marlowe' }] },
      '2026-05-18T00:00:00.000Z',
    );

    expect(hints).toContainEqual(
      expect.objectContaining({
        kind: 'player',
        id: 'player-1',
        name: 'Marlowe',
        sourceCommand: 'get_system_agents',
      }),
    );
  });

  test('printWhereCanI supports explicit plain output', async () => {
    const sessionPath = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-where-test-')),
      'pilot.json',
    );
    await saveIdCache(
      [
        {
          kind: 'item',
          id: 'ore_iron',
          name: 'Iron Ore',
          sourceCommand: 'view_market',
          seenAt: '2026-05-18T00:00:00.000Z',
        },
      ],
      sessionPath,
    );
    const stdout: string[] = [];

    printWhereCanI('iron', sessionPath, { out: (message = '') => stdout.push(message), err() {} }, { plain: true });

    expect(stdout.join('\n')).toContain('Cached locations for "iron"');
    expect(stdout.join('\n')).not.toContain('\x1b[');
  });

  test('idKindForCommandField resolves only listed command fields', () => {
    expect(idKindForCommandField('travel', 'id')).toBe('poi');
    expect(idKindForCommandField('jump', 'id')).toBe('system');
    expect(idKindForCommandField('sell', 'id')).toBe('item');
    expect(idKindForCommandField('fleet_invite', 'id')).toBe('player');
    expect(idKindForCommandField('switch_ship', 'id')).toBe('ship');
    expect(idKindForCommandField('get_ship', 'id')).toBe('ship');
    expect(commandResolverFields('get_ship')?.ship).toEqual(expect.arrayContaining(['id', 'ship_id']));
    expect(idKindForCommandField('craft', 'package_id')).toBe('package');
    expect(idKindForCommandField('facility_job_add', 'package_id')).toBe('package');
    expect(idKindForCommandField('facility_ranch_set_cull', 'facility_id')).toBe('facility');
    expect(idKindForCommandField('facility_ranch_set_cull', 'cull_target')).toBeUndefined();
    expect(idKindForCommandField('unknown_command', 'target_system_id')).toBeUndefined();
    expect(idKindForCommandField('unknown_command', 'ship_id')).toBeUndefined();
    expect(idKindForCommandField('unknown_command', 'package_id')).toBeUndefined();
    expect(idKindForCommandField('unknown_command', 'target-system-id')).toBeUndefined();
    expect(idKindForCommandField('travel', 'target_system_id')).toBeUndefined();
    expect(idKindForCommandField('wreck_tow', 'wreck_id')).toBe('wreck');
    expect(idKindForCommandField('wreck_tow', 'id')).toBe('wreck');
    expect(idKindForCommandField('tow_wreck', 'wreck_id')).toBeUndefined();
    expect(idKindForCommandField('wreck_loot', 'wreck_id')).toBe('wreck');
    expect(idKindForCommandField('wreck_loot', 'item_id')).toBe('item');
    expect(idKindForCommandField('claim_prize', 'target')).toBe('poi');
    expect(idKindForCommandField('claim_prize', 'destination_base_id')).toBe('poi');
    expect(idKindForCommandField('service_prize', 'target')).toBe('poi');
    expect(idKindForCommandField('claim_prize', 'id')).toBeUndefined();
    expect(idKindForCommandField('claim_prize', 'prize_id')).toBeUndefined();
    expect(idKindForCommandField('shipping_block_carrier', 'blocked_carrier_id')).toBeUndefined();
    expect(idKindForCommandField('shipping_unblock_carrier', 'blocked_carrier_id')).toBeUndefined();
    expect(idKindForCommandField('shipping_block_carrier', 'shipper')).toBeUndefined();
    expect(idKindForCommandField('shipping_list_blocked', 'shipper')).toBeUndefined();
    for (const command of [
      'note_write',
      'note_read',
      'note_delete',
      'forum_get_thread',
      'forum_delete_thread',
      'forum_reply',
      'forum_upvote',
      'forum_delete_reply',
      'forum_edit_thread',
      'forum_edit_reply',
      'citizenship_apply',
      'citizenship_renounce',
      'citizenship_withdraw',
      'petition',
      'list_battles',
      'battle_list',
    ]) {
      expect(commandResolverFields(command)).toBeUndefined();
    }
    expect(idKindForCommandField('list_battles', 'system')).toBeUndefined();
    expect(idKindForCommandField('list_battles', 'search')).toBeUndefined();
    expect(idKindForCommandField('battle_list', 'system')).toBeUndefined();
    expect(idKindForCommandField('battle_list', 'search')).toBeUndefined();
    expect(idKindForCommandField('battle_list', 'station')).toBeUndefined();
    expect(commandResolverFields('write_note')).toBeUndefined();
    expect(commandResolverFields('read_note')).toBeUndefined();
    expect(commandResolverFields('delete_note')).toBeUndefined();
    expect(commandResolverFields('list_ship_for_sale')).toBeUndefined();
    expect(commandResolverFields('buy_listed_ship')).toBeUndefined();
    expect(commandResolverFields('cancel_ship_listing')).toBeUndefined();
    expect(idKindForCommandField('note_write', 'target')).toBeUndefined();
    expect(idKindForCommandField('note_read', 'target')).toBeUndefined();
    expect(idKindForCommandField('note_delete', 'target')).toBeUndefined();
  });

  test('resolver rules cover alias-normalized target fields for commands with friendly ID fields', () => {
    const resolvableAliases = [
      ['switch_ship', 'ship_id', 'id', 'ship'],
      ['scrap_ship', 'ship_id', 'id', 'ship'],
      ['ship_market_list_for_sale', 'ship_id', 'id', 'ship'],
      ['get_ship', 'ship_id', 'id', 'ship'],
      ['ship_market_buy', 'listing_id', 'id', 'listing'],
      ['ship_market_cancel_listing', 'listing_id', 'id', 'listing'],
      ['faction_invite', 'player_id', 'id', 'player'],
      ['faction_withdraw_invite', 'player_id', 'id', 'player'],
      ['faction_kick', 'player_id', 'id', 'player'],
      ['faction_promote', 'player_id', 'id', 'player'],
      ['faction_treaty_propose', 'target_faction_id', 'target_faction_id', 'faction'],
      ['faction_treaty_propose', 'target_faction_ids', 'target_faction_ids', 'faction'],
      ['faction_treaty_amend', 'add_faction_ids', 'add_faction_ids', 'faction'],
      ['faction_treaty_counter', 'drop_faction_ids', 'drop_faction_ids', 'faction'],
      ['faction_treaty_withdraw', 'drop_faction_ids', 'drop_faction_ids', 'faction'],
      ['faction_treaty_declare', 'co_signer_ids', 'co_signer_ids', 'faction'],
      ['battle_target', 'target_id', 'id', 'player'],
      ['treat_personnel', 'target', 'id', 'player'],
      ['transfer_personnel', 'target', 'id', 'player'],
      ['drone_load', 'drone_item_id', 'id', 'item'],
      ['reload', 'ammo_item_id', 'target', 'item'],
      ['craft', 'package_id', 'package_id', 'package'],
      ['facility_job_add', 'package_id', 'package_id', 'package'],
    ] as const;

    for (const [command, _friendlyField, normalizedField, kind] of resolvableAliases) {
      const rules = commandResolverFields(command);
      expect(rules?.[kind]).toContain(normalizedField);
    }

    expect(idKindForCommandField('faction_treaty_public', 'target_faction_ids')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_public', 'co_signer_ids')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_public', 'add_faction_ids')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_public', 'drop_faction_ids')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_accept', 'target_faction_ids')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_accept', 'add_faction_ids')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_accept', 'co_signer_ids')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_list', 'target_faction_ids')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_list', 'drop_faction_ids')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_list', 'co_signer_ids')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_propose', 'clauses')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_propose', 'grantor')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_propose', 'recipients')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_propose', 'systems')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_propose', 'system_names')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_declare', 'systems')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_declare', 'grantor')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_declare', 'recipients')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_declare', 'claimant')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_propose', 'claimant')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_amend', 'claimant')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_amend', 'clauses')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_counter', 'clauses')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_withdraw', 'clauses')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_withdraw', 'grantor')).toBeUndefined();
    expect(idKindForCommandField('faction_treaty_withdraw', 'recipients')).toBeUndefined();
    expect(commandResolverFields('faction_treaty_public')?.faction).toEqual(['target_faction_id']);
  });

  test('allow-listed fields resolve and unlisted wire keys do not', () => {
    for (const [command, field, kind] of KEPT_HEURISTIC_ROWS) {
      expect(idKindForCommandField(command, field)).toBe(kind);
    }
    expect(idKindForCommandField('trade_offer', 'target-id')).toBe('player');
    expect(idKindForCommandField('trade_offer', 'offer_items')).toBeUndefined();
    expect(idKindForCommandField('trade_offer', 'request_items')).toBeUndefined();
    expect(idKindForCommandField('faction_issue_fine', 'system_id')).toBeUndefined();
    expect(idKindForCommandField('battle_stance', 'id')).toBeUndefined();
    expect(idKindForCommandField('uninstall_mod', 'id')).toBeUndefined();
    expect(idKindForCommandField('refuel', 'id')).toBeUndefined();
    expect(idKindForCommandField('ship_market_sell_to_order', 'id')).toBeUndefined();
    expect(idKindForCommandField('arena_challenge', 'id')).toBeUndefined();
    expect(idKindForCommandField('fleet_board', 'id')).toBeUndefined();
    expect(idKindForCommandField('travel')).toBeUndefined();
    expect(idKindForCommandField('travel', '')).toBeUndefined();
    expect(commandResolvesCachedIds('travel')).toBe(true);
    expect(commandResolvesCachedIds('faction_treaty_accept')).toBe(false);
    expect(commandResolvesCachedIds('list_battles')).toBe(false);
    expect(primaryResolverKind('travel')).toBe('poi');
    expect(primaryResolverKind('storage_deposit')).toBe('item');
  });

  test('bundled heuristic id fields are allow-listed or left unresolved', () => {
    const kept = new Map(KEPT_HEURISTIC_ROWS.map(([command, field, kind]) => [`${command}.${field}`, kind]));
    const hits: string[] = [];
    const mismatches: string[] = [];
    for (const [command, config] of bundledApiCommands()) {
      if (OLD_RESOLVER_COMMANDS.has(command)) continue;
      for (const field of heuristicCommandFields(config)) {
        const legacyKind = legacyHeuristicKind(field);
        if (!legacyKind) continue;
        const key = `${command}.${field}`;
        hits.push(key);
        const resolved = idKindForCommandField(command, field);
        const keptKind = kept.get(key);
        if (keptKind) {
          if (resolved !== keptKind) mismatches.push(`${key}: expected ${keptKind}, got ${String(resolved)}`);
        } else if (DROPPED_HEURISTIC_FIELDS.has(key)) {
          if (resolved !== undefined) mismatches.push(`${key}: expected undefined, got ${String(resolved)}`);
        } else {
          mismatches.push(`${key}: unclassified heuristic kind ${legacyKind}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
    expect(hits.sort()).toEqual([...kept.keys(), ...DROPPED_HEURISTIC_FIELDS].sort());
  });

  test('hintsForKind returns only cached IDs for the inferred command field kind', () => {
    const hints = [
      {
        kind: 'item' as const,
        id: 'ore_iron',
        name: 'Iron Ore',
        sourceCommand: 'get_cargo',
        seenAt: '2026-05-18T00:00:00.000Z',
      },
      {
        kind: 'poi' as const,
        id: 'sol_earth',
        name: 'Earth',
        sourceCommand: 'get_system',
        seenAt: '2026-05-18T00:01:00.000Z',
      },
    ];
    const kind = idKindForCommandField('sell', 'item_id');

    expect(kind).toBe('item');
    expect(kind ? hintsForKind(kind, hints).map((hint) => hint.id) : []).toEqual(['ore_iron']);
  });

  test('does not treat duplicate sightings of the same ID as ambiguous', () => {
    const hints = [
      {
        kind: 'poi' as const,
        id: 'sol_earth',
        name: 'Earth',
        sourceCommand: 'get_system',
        seenAt: '2026-05-18T00:00:00.000Z',
      },
      {
        kind: 'poi' as const,
        id: 'sol_earth',
        name: 'Earth',
        sourceCommand: 'get_status',
        seenAt: '2026-05-18T00:01:00.000Z',
      },
    ];

    expect(resolveCachedId('poi', 'earth', hints)).toEqual(
      expect.objectContaining({ type: 'resolved', value: 'sol_earth', match: 'exact' }),
    );
  });

  test('formatCachedIdResolution prints prefix and substring notices; plain mode strips color', () => {
    const prefixResolved = {
      type: 'resolved' as const,
      value: 'ore_iron',
      match: 'prefix' as const,
      hint: {
        kind: 'item' as const,
        id: 'ore_iron',
        name: 'Iron Ore',
        sourceCommand: 'get_cargo',
        seenAt: '2026-05-18T00:00:00.000Z',
      },
    };
    const substringResolved = {
      type: 'resolved' as const,
      value: 'fuel_cell',
      match: 'substring' as const,
      hint: {
        kind: 'item' as const,
        id: 'fuel_cell',
        name: 'Fuel Cell',
        sourceCommand: 'view_market',
        seenAt: '2026-05-18T00:00:00.000Z',
      },
    };

    const prefixLine = formatCachedIdResolution('sell', 'item_id', 'iron', prefixResolved, { plain: true });
    const substringLine = formatCachedIdResolution('buy', 'item_id', 'cell', substringResolved, { plain: true });
    const colored = formatCachedIdResolution('find_route', 'id', 'cro', {
      type: 'resolved',
      value: 'crosshaven',
      match: 'prefix',
      hint: {
        kind: 'system',
        id: 'crosshaven',
        sourceCommand: 'get_map',
        seenAt: '2026-05-18T00:00:00.000Z',
      },
    });

    expect(prefixLine).toBe('resolved sell.item_id "iron" → "ore_iron" (prefix)');
    expect(substringLine).toBe('resolved buy.item_id "cell" → "fuel_cell" (substring)');
    expect(colored).toContain('resolved');
    expect(colored).toContain('find_route.id "cro" → "crosshaven" (prefix)');
    expect(colored).not.toContain('Error:');
  });

  test('overlapping list_ships and get_system saves keep the ship, the poi, and the system', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-overlap-'));
    const sessionPath = path.join(tempDir, 'pilot.json');

    await Promise.all([
      cacheIdsFromResponse(
        'list_ships',
        { structuredContent: { ships: [{ id: 'ship-1', name: 'Manny' }] } },
        sessionPath,
      ),
      cacheIdsFromResponse(
        'get_system',
        {
          structuredContent: {
            system: { id: 'sol', name: 'Sol', pois: [{ id: 'sol_earth', name: 'Earth' }] },
          },
        },
        sessionPath,
      ),
    ]);

    expect(cachedIdKeys(sessionPath)).toEqual([...OVERLAPPING_SAVE_KEYS].sort());
  });

  test('two processes that save together keep both ids and take the lock file', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-cache-procs-'));
    const sessionPath = path.join(tempDir, 'pilot.json');
    const lockPath = `${getIdCachePath(sessionPath)}.lock`;
    const scriptPath = path.join(tempDir, 'overlap-save.ts');
    const moduleUrl = pathToFileURL(path.join(import.meta.dir, 'id-cache.ts')).href;
    fs.writeFileSync(scriptPath, overlapSaveScript(moduleUrl));

    const ship = Bun.spawn([process.execPath, scriptPath, 'ship', sessionPath], { stdout: 'pipe', stderr: 'pipe' });
    const poi = Bun.spawn([process.execPath, scriptPath, 'poi', sessionPath], { stdout: 'pipe', stderr: 'pipe' });

    let sawLock = false;
    let stop = false;
    const watch = (async () => {
      while (!stop) {
        if (fs.existsSync(lockPath)) sawLock = true;
        await Bun.sleep(5);
      }
    })();

    const result = await Promise.race([
      Promise.all([ship.exited, poi.exited]).then((codes) => ({ kind: 'done' as const, codes })),
      Bun.sleep(8_000).then(() => ({ kind: 'timeout' as const })),
    ]);
    stop = true;
    await watch;

    const shipErr = await new Response(ship.stderr).text();
    const poiErr = await new Response(poi.stderr).text();
    if (result.kind === 'timeout') {
      ship.kill();
      poi.kill();
      throw new Error(`timed out waiting for overlapping id-cache saves\n${shipErr}\n${poiErr}`);
    }
    if (result.codes[0] !== 0 || result.codes[1] !== 0) {
      throw new Error(`overlap saves failed\nship ${result.codes[0]}: ${shipErr}\npoi ${result.codes[1]}: ${poiErr}`);
    }
    if (!sawLock) throw new Error(`missing lock file ${lockPath}`);
    expect(cachedIdKeys(sessionPath)).toEqual([...OVERLAPPING_SAVE_KEYS].sort());
  });
});

const OLD_RESOLVER_COMMANDS = new Set([
  'travel',
  'jump',
  'find_route',
  'attack',
  'scan',
  'battle_target',
  'chat',
  'get_chat_history',
  'fleet_invite',
  'fleet_kick',
  'faction_invite',
  'faction_withdraw_invite',
  'faction_kick',
  'faction_promote',
  'note_write',
  'note_read',
  'note_delete',
  'forum_get_thread',
  'forum_delete_thread',
  'forum_reply',
  'forum_upvote',
  'forum_delete_reply',
  'forum_edit_thread',
  'forum_edit_reply',
  'citizenship_apply',
  'citizenship_renounce',
  'citizenship_withdraw',
  'petition',
  'list_battles',
  'battle_list',
  'faction_info',
  'faction_join',
  'faction_accept_invite',
  'faction_decline_invite',
  'faction_treaty_amend',
  'faction_treaty_counter',
  'faction_treaty_declare',
  'faction_treaty_propose',
  'faction_treaty_public',
  'faction_treaty_withdraw',
  'sell',
  'buy',
  'storage_view',
  'storage_deposit',
  'storage_withdraw',
  'storage_loot',
  'storage_jettison',
  'jettison',
  'use_item',
  'market_create_sell_order',
  'market_create_buy_order',
  'drone_load',
  'drone_deploy',
  'drone_recall',
  'drone_unload',
  'drone_upload',
  'drone_get',
  'drone_name',
  'reload',
  'wreck_tow',
  'claim_prize',
  'service_prize',
  'wreck_loot',
  'facility_upgrade',
  'facility_repair',
  'facility_dismantle',
  'faction_dismantle',
  'facility_job_add',
  'facility_job_list',
  'facility_job_reorder',
  'facility_set_output_price',
  'facility_set_access',
  'facility_set_description',
  'facility_set_name',
  'facility_transfer',
  'facility_ranch_status',
  'facility_ranch_set_cull',
  'facility_list_for_sale',
  'facility_buy_listing',
  'facility_cancel_listing',
  'faction_facility_upgrade',
  'ship_market_buy',
  'ship_market_cancel_listing',
  'switch_ship',
  'treat_personnel',
  'transfer_personnel',
  'scrap_ship',
  'ship_market_list_for_sale',
  'get_ship',
  'craft',
]);

const KEPT_HEURISTIC_ROWS = [
  ['faction_create_sell_order', 'item_id', 'item'],
  ['faction_create_buy_order', 'item_id', 'item'],
  ['faction_deposit_credits', 'item_id', 'item'],
  ['faction_deposit_credits', 'items', 'item'],
  ['faction_deposit_credits', 'target', 'player'],
  ['faction_withdraw_credits', 'item_id', 'item'],
  ['faction_withdraw_credits', 'items', 'item'],
  ['faction_withdraw_credits', 'target', 'player'],
  ['repair', 'target', 'player'],
  ['refuel', 'target', 'player'],
  ['trade_offer', 'target', 'player'],
  ['trade_offer', 'target_id', 'player'],
  ['battle_stance', 'target', 'player'],
  ['battle_stance', 'target_id', 'player'],
  ['station_allow_player', 'player', 'player'],
  ['station_remove_player', 'player', 'player'],
  ['station_ban', 'player', 'player'],
  ['station_unban', 'player', 'player'],
  ['faction_issue_fine', 'player_id', 'player'],
  ['uninstall_mod', 'ship_id', 'ship'],
  ['ship_market_sell_to_order', 'ship_id', 'ship'],
  ['faction_scan_poi', 'poi_id', 'poi'],
] as const;

const DROPPED_HEURISTIC_FIELDS = new Set([
  'arena_challenge.player',
  'arena_challenge.player_id',
  'commission_supply.item_id',
  'facility_faction_fire.target',
  'faction_issue_fine.system_id',
  'faction_query_intel.poi_type',
  'faction_query_intel.system_id',
  'faction_query_intel.system_name',
  'faction_query_trade_intel.item_id',
  'faction_submit_intel.systems',
  'fleet_board.player_id',
  'found_gate_site.far_system',
  'get_cargo.items',
  'get_local_laws.system_id',
  'get_map.system_id',
  'market_estimate_purchase.item_id',
  'market_orders.item',
  'market_orders.item_id',
  'market_view.item',
  'market_view.item_id',
  'passenger_unload.target',
  'report_message.target',
  'report_post.target',
  'shipping_deliver.package_id',
  'shipping_get.package_id',
  'shipping_post.package_id',
  'shipping_quote.package_id',
  'shipping_reclaim.package_id',
  'shipping_return.package_id',
  'shipping_track.package_id',
  'station_set_contraband.contraband_items',
  'trade_offer.offer_items',
  'trade_offer.request_items',
]);

function legacyHeuristicKind(field: string): string | undefined {
  const normalizedField = field.toLowerCase().replace(/-/g, '_');
  if (!normalizedField) return undefined;
  if (normalizedField.includes('poi')) return 'poi';
  if (normalizedField.includes('system')) return 'system';
  if (normalizedField.includes('player') || normalizedField.includes('target')) return 'player';
  if (normalizedField === 'ship_id' || normalizedField.endsWith('_ship_id')) return 'ship';
  if (normalizedField === 'package_id' || normalizedField.endsWith('_package_id')) return 'package';
  if (normalizedField.includes('item')) return 'item';
  return undefined;
}

function heuristicCommandFields(config: {
  schema?: Record<string, unknown>;
  args?: Array<string | { rest: string }>;
  aliases?: Record<string, string>;
}): Set<string> {
  const fields = new Set<string>();
  const add = (field: string | undefined) => {
    if (!field) return;
    fields.add(field.toLowerCase().replace(/-/g, '_'));
  };
  for (const key of Object.keys(config.schema ?? {})) add(key);
  for (const arg of config.args ?? []) add(typeof arg === 'string' ? arg : arg.rest);
  for (const [source, target] of Object.entries(config.aliases ?? {})) {
    add(source);
    add(target);
  }
  return fields;
}

function bundledApiCommands() {
  const entries = Object.entries(BUNDLED_COMMAND_REGISTRY.commands);
  for (const group of Object.values(BUNDLED_COMMAND_REGISTRY.commandGroups)) {
    if (!group) continue;
    for (const action of Object.values(group.actions)) entries.push([action.command, action.config]);
  }
  return entries;
}
