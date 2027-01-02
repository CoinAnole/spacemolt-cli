import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { COMMANDS } from './commands';
import { cargoFixture, systemInfoFixture } from './display/formatter-fixtures';
import { cacheIdsFromResponse, getIdCachePath } from './id-cache';
import { preparePayload } from './main';
import type { GlobalOptions } from './types';

const internalCommandRegistry = { commands: COMMANDS };

function options(overrides: Partial<GlobalOptions> = {}): GlobalOptions {
  return {
    json: false,
    quiet: false,
    plain: false,
    allowUnknown: false,
    dryRun: false,
    fields: undefined,
    noTimestamp: false,
    compact: false,
    args: [],
    ...overrides,
  };
}

function useTempSession(): string {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-id-resolver-'));
  const sessionPath = path.join(tempDir, 'sessions', 'pilot.json');
  fs.mkdirSync(path.dirname(sessionPath), { recursive: true });
  return sessionPath;
}

function writer(stdout: string[] = [], stderr: string[] = []) {
  return {
    out(message = '') {
      stdout.push(message);
    },
    err(message = '') {
      stderr.push(message);
    },
  };
}

function prepareInternalPayload(
  command: string,
  rawPayload: Record<string, unknown>,
  globalOptions: GlobalOptions,
  sessionPath?: string,
) {
  return preparePayload(command, rawPayload, globalOptions, sessionPath, undefined, internalCommandRegistry);
}

describe('cached ID payload resolver', () => {
  test('resolves travel target from cached POI name', async () => {
    const sessionPath = useTempSession();
    await cacheIdsFromResponse('get_system', { structuredContent: systemInfoFixture }, sessionPath);

    const prepared = preparePayload('travel', { target_poi: 'earth' }, options(), sessionPath);

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'sol_earth' } });
  });

  test('travel earth stays unique when get_system POIs include base_id', async () => {
    const sessionPath = useTempSession();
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
    );

    expect(preparePayload('travel', { target_poi: 'earth' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'sol_earth' },
    });
  });

  test('exact cached Base ID is sent unchanged, not rewritten to the POI id', async () => {
    const sessionPath = useTempSession();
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
    );
    const stderr: string[] = [];

    const prepared = preparePayload(
      'travel',
      { target_poi: 'earth_station' },
      options(),
      sessionPath,
      writer([], stderr),
    );

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'earth_station' } });
    expect(stderr).toEqual([]);
  });

  test('fuzzy prefix of Base ID expands to the full context.base_id', async () => {
    const sessionPath = useTempSession();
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
    );
    const stderr: string[] = [];

    expect(preparePayload('travel', { target_poi: 'earth_st' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'earth_st' },
    });

    const prepared = preparePayload(
      'travel',
      { target_poi: 'earth_st' },
      options({ fuzzyIds: true, plain: true }),
      sessionPath,
      writer([], stderr),
    );

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'earth_station' } });
    expect(stderr.join('\n')).toContain('resolved travel.id "earth_st" → "earth_station" (prefix)');
    expect(stderr.join('\n')).not.toContain('"earth_st" → "earth_st"');
  });

  test('get_system then get_base still sends travel earth as the POI id', async () => {
    const sessionPath = useTempSession();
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
    );
    await cacheIdsFromResponse(
      'get_base',
      { structuredContent: { base: { id: 'earth_station', poi_id: 'sol_earth', name: 'Earth Station' } } },
      sessionPath,
    );

    expect(preparePayload('travel', { target_poi: 'earth' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'sol_earth' },
    });
  });

  test('get_base poi cache resolves a Base ID prefix that does not also match the station name', async () => {
    const sessionPath = useTempSession();
    await cacheIdsFromResponse(
      'get_base',
      {
        structuredContent: {
          base: { id: 'nova_terra_central', poi_id: 'sol_earth', name: 'Earth Station' },
        },
      },
      sessionPath,
    );

    expect(preparePayload('travel', { target_poi: 'nova_terra_central' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'nova_terra_central' },
    });

    const stderr: string[] = [];
    expect(
      preparePayload(
        'travel',
        { target_poi: 'nova_t' },
        options({ fuzzyIds: true, plain: true }),
        sessionPath,
        writer([], stderr),
      ),
    ).toEqual({
      type: 'payload',
      payload: { id: 'nova_terra_central' },
    });
    expect(stderr.join('\n')).toContain('resolved travel.id "nova_t" → "nova_terra_central" (prefix)');
  });

  test('keeps numeric jump bearings instead of resolving cached system IDs', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'system',
            id: '90_eridani',
            name: '90 Eridani',
            sourceCommand: 'get_system',
            seenAt: '2026-05-30T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    const prepared = preparePayload('jump', { target_system: '90' }, options(), sessionPath);

    expect(prepared).toEqual({ type: 'payload', payload: { id: '90' } });
  });

  test('strict default does not expand storage view station_id prefix; soft opt-in does', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'poi',
            id: 'node_beta_industrial_station',
            name: 'Node Beta Industrial Station',
            sourceCommand: 'get_system',
            seenAt: '2026-05-21T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(prepareInternalPayload('storage_view', { station_id: 'node_beta' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { station_id: 'node_beta', target: 'self' },
    });

    const stderr: string[] = [];
    const prepared = prepareInternalPayload(
      'storage_view',
      { station_id: 'node_beta' },
      options({ fuzzyIds: true }),
      sessionPath,
    );
    // prepareInternalPayload has no writer — re-run with writer for notice
    const preparedWithNotice = preparePayload(
      'storage_view',
      { station_id: 'node_beta' },
      options({ fuzzyIds: true, plain: true }),
      sessionPath,
      writer([], stderr),
      internalCommandRegistry,
    );

    expect(prepared).toEqual({
      type: 'payload',
      payload: { station_id: 'node_beta_industrial_station', target: 'self' },
    });
    expect(preparedWithNotice).toEqual(prepared);
    expect(stderr.join('\n')).toContain(
      'resolved storage_view.station_id "node_beta" → "node_beta_industrial_station" (prefix)',
    );
  });

  test('bare storage_view empty payload still materializes target=self', () => {
    expect(prepareInternalPayload('storage_view', {}, options())).toEqual({
      type: 'payload',
      payload: { target: 'self' },
    });
  });

  test('strict default passes short sell item fragments; soft opt-in rewrites with notice', async () => {
    const sessionPath = useTempSession();
    await cacheIdsFromResponse('get_cargo', { structuredContent: cargoFixture }, sessionPath);

    expect(preparePayload('sell', { item_id: 'iron', quantity: '50' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'iron', quantity: 50 },
    });

    const stderr: string[] = [];
    const prepared = preparePayload(
      'sell',
      { item_id: 'iron', quantity: '50' },
      options({ fuzzyIds: true, plain: true }),
      sessionPath,
      writer([], stderr),
    );

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'ore_iron', quantity: 50 } });
    // Alias normalization maps item_id → id before cache resolution.
    expect(stderr.join('\n')).toContain('resolved sell.id "iron" → "ore_iron" (prefix)');
  });

  test('use_item resolves an exact cached item id or name and sends any other value unchanged', async () => {
    const sessionPath = useTempSession();
    await cacheIdsFromResponse('get_cargo', { structuredContent: cargoFixture }, sessionPath);

    expect(preparePayload('use_item', { item_id: 'ore_iron' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'ore_iron' },
    });
    expect(preparePayload('use_item', { item_id: 'Iron Ore' }, options({ fuzzyIds: true }), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'ore_iron' },
    });

    for (const fuzzyIds of [false, true]) {
      expect(
        preparePayload('use_item', { item_id: 'iron', quantity: '2' }, options({ fuzzyIds }), sessionPath),
      ).toEqual({
        type: 'payload',
        payload: { id: 'iron', quantity: 2 },
      });
      expect(preparePayload('use_item', { id: 'module-launcher-1' }, options({ fuzzyIds }), sessionPath)).toEqual({
        type: 'payload',
        payload: { id: 'module-launcher-1' },
      });
    }
  });

  test('quiet suppresses soft-resolution notices but still rewrites', async () => {
    const sessionPath = useTempSession();
    await cacheIdsFromResponse('get_cargo', { structuredContent: cargoFixture }, sessionPath);
    const stderr: string[] = [];

    const prepared = preparePayload(
      'sell',
      { item_id: 'iron', quantity: '50' },
      options({ fuzzyIds: true, quiet: true }),
      sessionPath,
      writer([], stderr),
    );

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'ore_iron', quantity: 50 } });
    expect(stderr).toEqual([]);
  });

  test('keeps sell fuel reserved for ship tank fuel even when fuel cells are cached', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'fuel_cell',
            name: 'Fuel Cell',
            sourceCommand: 'catalog',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    const fuel = preparePayload('sell', { item_id: 'fuel', quantity: '100' }, options(), sessionPath);
    const tankFuel = preparePayload('sell', { item_id: 'tank_fuel', quantity: '100' }, options(), sessionPath);

    expect(fuel).toEqual({ type: 'payload', payload: { id: 'fuel', quantity: 100 } });
    expect(tankFuel).toEqual({ type: 'payload', payload: { id: 'fuel', quantity: 100 } });
  });

  test('keeps real fuel item IDs reserved for fuel market and storage gift commands', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'fuel_cell',
            name: 'Fuel Cell',
            sourceCommand: 'catalog',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(
      prepareInternalPayload(
        'faction_create_sell_order',
        { item_id: 'fuel', quantity: '100', price_each: '7' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { item_id: 'fuel', quantity: 100, price_each: 7 },
    });
    expect(
      prepareInternalPayload(
        'faction_create_buy_order',
        { item_id: 'fuel', quantity: '100', price_each: '6' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { item_id: 'fuel', quantity: 100, price_each: 6 },
    });
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { target: 'empire:crimson', item_id: 'fuel', quantity: '50' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'empire:crimson', item_id: 'fuel', quantity: 50 },
    });
  });

  test('soft match resolves storage action item aliases from cached item names', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'ore_iron',
            name: 'Iron Ore',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    for (const action of ['deposit', 'withdraw', 'loot', 'jettison']) {
      expect(
        prepareInternalPayload(
          `storage_${action}`,
          { item_id: 'iron', quantity: '2' },
          options({ fuzzyIds: true }),
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { item_id: 'ore_iron', quantity: 2 },
      });
      // Strict: fragment passes through.
      expect(
        prepareInternalPayload(`storage_${action}`, { item_id: 'iron', quantity: '2' }, options(), sessionPath),
      ).toEqual({
        type: 'payload',
        payload: { item_id: 'iron', quantity: 2 },
      });
    }
  });

  test('soft match resolves storage loot wreck aliases from cached wreck names', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'wreck',
            id: 'wreck_iron',
            name: 'Iron Wreck',
            sourceCommand: 'get_wrecks',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(
      prepareInternalPayload('storage_loot', { wreck_id: 'iron' }, options({ fuzzyIds: true }), sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { wreck_id: 'wreck_iron' },
    });
  });

  test('resolves faction player commands after player_id aliases normalize to id', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-marlowe',
            name: 'Marlowe',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    const prepared = prepareInternalPayload('faction_invite', { player_id: 'marlowe' }, options(), sessionPath);

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'player-marlowe' } });
  });

  test('resolves cached player names on treat_personnel and transfer_personnel', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-marlowe',
            name: 'Marlowe',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(prepareInternalPayload('treat_personnel', { target: 'marlowe' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'player-marlowe' },
    });
    expect(
      prepareInternalPayload('transfer_personnel', { target: 'marlowe', fit_crew: 2 }, options(), sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { id: 'player-marlowe', fit_crew: 2 },
    });
  });

  test('resolves battle_target after target_id alias normalizes to id', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-raider',
            name: 'Raider',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    const prepared = prepareInternalPayload('battle_target', { target_id: 'raider' }, options(), sessionPath);

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'player-raider' } });
  });

  test('soft match resolves drone_load item prefix after drone_item_id alias normalizes to id', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'combat_drone',
            name: 'Combat Drone',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(prepareInternalPayload('drone_load', { drone_item_id: 'combat' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'combat' },
    });

    const prepared = prepareInternalPayload(
      'drone_load',
      { drone_item_id: 'combat' },
      options({ fuzzyIds: true }),
      sessionPath,
    );

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'combat_drone' } });
  });

  test('resolves ship_market list_for_sale after ship_id alias normalizes to id', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'ship',
            id: 'ship-dust-devil',
            name: 'dust_devil',
            sourceCommand: 'list_ships',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    const prepared = prepareInternalPayload(
      'ship_market_list_for_sale',
      { ship_id: 'dust_devil', price: '1000' },
      options(),
      sessionPath,
    );

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'ship-dust-devil', price: 1000 } });
  });

  test('resolves get_ship after ship_id alias normalizes to id', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'ship',
            id: 'ship-dust-devil',
            name: 'dust_devil',
            sourceCommand: 'list_ships',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    const prepared = preparePayload('get_ship', { ship_id: 'dust_devil' }, options(), sessionPath);

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'ship-dust-devil' } });
  });

  test('resolves reload ammo as an item but leaves weapon instance id unchanged', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'laser_cell',
            name: 'Laser Cell',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'player',
            id: 'player-laser',
            name: 'Laser Cell',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:01:00.000Z',
          },
        ],
      })}\n`,
    );

    const prepared = preparePayload(
      'reload',
      { weapon_instance_id: 'weapon-1', ammo_item_id: 'laser cell' },
      options(),
      sessionPath,
    );

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'weapon-1', target: 'laser_cell' } });
  });

  test('resolves reload weapons ammo names and leaves weapon instance ids literal', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'laser_cell',
            name: 'Laser Cell',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    const prepared = preparePayload(
      'reload',
      {
        weapons: [{ weapon_instance_id: 'weapon-1', ammo_item_id: 'Laser Cell' }, { weapon_instance_id: 'Laser Cell' }],
      },
      options(),
      sessionPath,
    );

    expect(prepared).toEqual({
      type: 'payload',
      payload: {
        weapons: [{ weapon_instance_id: 'weapon-1', ammo_item_id: 'laser_cell' }, { weapon_instance_id: 'Laser Cell' }],
      },
    });
  });

  test('resolves reload weapons ammo names from a JSON string and leaves non-objects', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'laser_cell',
            name: 'Laser Cell',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(
      preparePayload(
        'reload',
        { weapons: '[{"weapon_instance_id":"weapon-1","ammo_item_id":"Laser Cell"}]' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        weapons: [{ weapon_instance_id: 'weapon-1', ammo_item_id: 'laser_cell' }],
      },
    });

    expect(
      preparePayload(
        'reload',
        {
          weapons: [null, 'Laser Cell', { weapon_instance_id: 'weapon-1', ammo_item_id: 'Laser Cell' }],
        },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        weapons: [null, 'Laser Cell', { weapon_instance_id: 'weapon-1', ammo_item_id: 'laser_cell' }],
      },
    });
  });

  test('keeps reserved fuel tokens inside reload weapons ammo', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'fuel_cell',
            name: 'Fuel Cell',
            sourceCommand: 'catalog',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    const fuel = preparePayload(
      'reload',
      { weapons: [{ weapon_instance_id: 'weapon-1', ammo_item_id: 'fuel' }] },
      options(),
      sessionPath,
    );
    const tankFuel = preparePayload(
      'reload',
      { weapons: [{ weapon_instance_id: 'weapon-1', ammo_item_id: 'tank_fuel' }] },
      options(),
      sessionPath,
    );

    expect(fuel).toEqual({
      type: 'payload',
      payload: { weapons: [{ weapon_instance_id: 'weapon-1', ammo_item_id: 'fuel' }] },
    });
    expect(tankFuel).toEqual({
      type: 'payload',
      payload: { weapons: [{ weapon_instance_id: 'weapon-1', ammo_item_id: 'fuel' }] },
    });
  });

  test('stops before send when a reload weapons ammo name is ambiguous', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'ore_iron',
            name: 'Iron Ore',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'item',
            id: 'iron_plate',
            name: 'Iron Plate',
            sourceCommand: 'catalog',
            seenAt: '2026-05-18T00:01:00.000Z',
          },
          {
            kind: 'item',
            id: 'laser_cell',
            name: 'Laser Cell',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:02:00.000Z',
          },
        ],
      })}\n`,
    );
    const stderr: string[] = [];
    const raw = {
      weapons: [
        { weapon_instance_id: 'weapon-1', ammo_item_id: 'iron' },
        { weapon_instance_id: 'weapon-2', ammo_item_id: 'Laser Cell' },
      ],
    };

    const prepared = preparePayload('reload', raw, options({ fuzzyIds: true }), sessionPath, writer([], stderr));

    expect(prepared).toEqual({ type: 'exit', exitCode: 1 });
    expect(stderr.join('\n')).toContain('weapons[0].ammo_item_id');
    expect(raw).toEqual({
      weapons: [
        { weapon_instance_id: 'weapon-1', ammo_item_id: 'iron' },
        { weapon_instance_id: 'weapon-2', ammo_item_id: 'Laser Cell' },
      ],
    });
  });

  test('prints JSON error when a reload weapons ammo name is ambiguous', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'ore_iron',
            name: 'Iron Ore',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'item',
            id: 'iron_plate',
            name: 'Iron Plate',
            sourceCommand: 'catalog',
            seenAt: '2026-05-18T00:01:00.000Z',
          },
        ],
      })}\n`,
    );
    const stdout: string[] = [];
    const stderr: string[] = [];
    const raw = {
      weapons: [
        { weapon_instance_id: 'weapon-1', ammo_item_id: 'iron' },
        { weapon_instance_id: 'weapon-2', ammo_item_id: 'laser_cell' },
      ],
    };

    const prepared = preparePayload(
      'reload',
      raw,
      options({ json: true, fuzzyIds: true }),
      sessionPath,
      writer(stdout, stderr),
    );

    expect(prepared).toEqual({ type: 'exit', exitCode: 1 });
    expect(stdout).toEqual([]);
    const parsed = JSON.parse(stderr.join('\n'));
    expect(parsed.error.code).toBe('ambiguous_cached_id');
    expect(parsed.error.message).toContain('weapons[0].ammo_item_id');
    expect(parsed.error.message).toContain('ore_iron');
    expect(parsed.error.message).toContain('iron_plate');
    expect(raw.weapons[0]?.ammo_item_id).toBe('iron');
    expect(raw.weapons[1]?.ammo_item_id).toBe('laser_cell');
  });

  test('does not resolve chat channel target as a player', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-system',
            name: 'system',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    const prepared = preparePayload('chat', { channel: 'system', content: 'hello' }, options(), sessionPath);

    expect(prepared).toEqual({ type: 'payload', payload: { target: 'system', content: 'hello' } });
  });

  test('does not resolve a crew: private address as a player and still sends an unknown crew', () => {
    const sessionPath = useTempSession();

    function writePlayerHints(hints: Array<{ id: string; name: string }>) {
      fs.writeFileSync(
        getIdCachePath(sessionPath),
        `${JSON.stringify({
          version: 1,
          hints: hints.map((hint) => ({
            kind: 'player',
            id: hint.id,
            name: hint.name,
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          })),
        })}\n`,
      );
    }

    writePlayerHints([
      { id: 'player-crew-voss', name: 'crew:pirate_voss' },
      { id: 'player-voss', name: 'voss' },
    ]);
    for (const fuzzyIds of [false, true]) {
      const chatOptions = options({ quiet: true, fuzzyIds });
      expect(
        prepareInternalPayload(
          'chat',
          { channel: 'private', target_id: 'crew:pirate_voss', content: 'terms' },
          chatOptions,
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { target: 'private', target_id: 'crew:pirate_voss', content: 'terms' },
      });
      expect(
        prepareInternalPayload(
          'chat',
          { channel: 'private', target_id: 'Crew:Pirate_Voss', content: 'terms' },
          chatOptions,
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { target: 'private', target_id: 'Crew:Pirate_Voss', content: 'terms' },
      });
      expect(
        prepareInternalPayload(
          'get_chat_history',
          { channel: 'private', target_id: ' crew:not_in_the_books ' },
          chatOptions,
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { target: 'private', target_id: 'crew:not_in_the_books' },
      });
      expect(
        prepareInternalPayload(
          'chat',
          { channel: 'private', target_id: 'voss', content: 'hello' },
          chatOptions,
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { target: 'private', target_id: 'player-voss', content: 'hello' },
      });
    }

    writePlayerHints([{ id: 'player-crew-vossren', name: 'crew:pirate_vossren' }]);
    expect(
      prepareInternalPayload(
        'chat',
        { channel: 'private', target_id: 'crew:pirate_voss', content: 'terms' },
        options({ quiet: true, fuzzyIds: true }),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'private', target_id: 'crew:pirate_voss', content: 'terms' },
    });
    expect(
      prepareInternalPayload(
        'get_chat_history',
        { channel: 'private', target_id: 'crew:pirate_voss' },
        options({ quiet: true, fuzzyIds: true }),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'private', target_id: 'crew:pirate_voss' },
    });

    writePlayerHints([{ id: 'player-pirate-voss', name: 'pirate:voss' }]);
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { target: 'pirate:voss', credits: '200' },
        options({ quiet: true, fuzzyIds: true }),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'pirate:voss', credits: 200 },
    });
  });

  test('does not resolve social target ids as players for note and forum commands', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-note',
            name: 'note-1',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(prepareInternalPayload('note_read', { note_id: 'note-1' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { target: 'note-1' },
    });
    expect(
      prepareInternalPayload('note_write', { note_id: 'note-1', content: 'body' }, options(), sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { target: 'note-1', content: 'body' },
    });
    expect(prepareInternalPayload('note_delete', { note_id: 'note-1' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { target: 'note-1' },
    });
    expect(prepareInternalPayload('forum_get_thread', { thread_id: 'note-1' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { target: 'note-1' },
    });
    expect(prepareInternalPayload('forum_edit_thread', { thread_id: 'note-1' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { target: 'note-1' },
    });
    expect(
      prepareInternalPayload(
        'forum_edit_reply',
        { reply_id: 'note-1', content: 'updated reply' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'note-1', content: 'updated reply' },
    });
  });

  test('does not resolve empire targets as players', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-solarian',
            name: 'solarian',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(preparePayload('petition', { empire_id: 'solarian', message: 'hello' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { target: 'solarian', content: 'hello' },
    });
    expect(prepareInternalPayload('citizenship_apply', { empire: 'solarian' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { target: 'solarian' },
    });
    expect(
      prepareInternalPayload('storage_deposit', { target: 'solarian', credits: '200' }, options(), sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { target: 'solarian', credits: 200 },
    });
  });

  test('preserves storage bulk gift item objects while resolving player target', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-marlowe',
            name: 'Marlowe',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(
      prepareInternalPayload(
        'storage_deposit',
        {
          target: 'Marlowe',
          items: [
            { item_id: 'ore_iron', quantity: 1 },
            { item_id: 'ore_copper', quantity: 2 },
          ],
        },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        target: 'player-marlowe',
        items: [
          { item_id: 'ore_iron', quantity: 1 },
          { item_id: 'ore_copper', quantity: 2 },
        ],
      },
    });
  });

  test('preserves storage reserved targets instead of resolving cached players', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-faction',
            name: 'faction',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'player',
            id: 'player-faction-smc',
            name: 'faction:smc',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:01:00.000Z',
          },
          {
            kind: 'player',
            id: 'player-station-earth',
            name: 'Station:Earth_Station',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:02:00.000Z',
          },
          {
            kind: 'player',
            id: 'player-station-exchange',
            name: 'station:grand_exchange_station',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:03:00.000Z',
          },
          {
            kind: 'player',
            id: 'player-station-explorer',
            name: 'Station:Explorer',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:04:00.000Z',
          },
        ],
      })}\n`,
    );

    for (const target of [
      'self',
      'faction',
      'faction:smc',
      'station:earth_station',
      'station:grand_exchange_station',
      'Station:Earth_Station',
      'Station:Explorer',
    ]) {
      expect(prepareInternalPayload('storage_deposit', { target, credits: '200' }, options(), sessionPath)).toEqual({
        type: 'payload',
        payload: { target, credits: 200 },
      });
    }
  });

  test('does not rewrite station: deposit targets from cached player names', () => {
    const sessionPath = useTempSession();

    function writePlayerHint(id: string, name: string) {
      fs.writeFileSync(
        getIdCachePath(sessionPath),
        `${JSON.stringify({
          version: 1,
          hints: [
            {
              kind: 'player',
              id,
              name,
              sourceCommand: 'get_nearby',
              seenAt: '2026-05-18T00:00:00.000Z',
            },
          ],
        })}\n`,
      );
    }

    writePlayerHint('player-station-earth', 'Station:Earth_Station');
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { target: 'station:earth_station', item_id: 'steel_plate', quantity: '20' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'station:earth_station', item_id: 'steel_plate', quantity: 20 },
    });

    writePlayerHint('player-station-explorer', 'Station:Explorer');
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { target: 'station:e', item_id: 'steel_plate', quantity: '20' },
        options({ fuzzyIds: true }),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'station:e', item_id: 'steel_plate', quantity: 20 },
    });
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { target: 'Station:Explorer', item_id: 'steel_plate', quantity: '20' },
        options({ fuzzyIds: true }),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'Station:Explorer', item_id: 'steel_plate', quantity: 20 },
    });

    writePlayerHint('player-station-earth-fan', 'Station:Earth_Station_Fan');
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { target: 'station:earth_station', item_id: 'steel_plate', quantity: '20' },
        options({ fuzzyIds: true }),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'station:earth_station', item_id: 'steel_plate', quantity: 20 },
    });
  });

  test('does not rewrite pirate: deposit targets and still resolves a bare pirate name', () => {
    const sessionPath = useTempSession();

    function writePlayerHint(id: string, name: string) {
      fs.writeFileSync(
        getIdCachePath(sessionPath),
        `${JSON.stringify({
          version: 1,
          hints: [
            {
              kind: 'player',
              id,
              name,
              sourceCommand: 'get_nearby',
              seenAt: '2026-05-18T00:00:00.000Z',
            },
          ],
        })}\n`,
      );
    }

    writePlayerHint('player-pirate-voss', 'pirate:voss');
    for (const fuzzyIds of [false, true]) {
      expect(
        prepareInternalPayload(
          'storage_deposit',
          { target: 'pirate:voss', credits: '200' },
          options({ fuzzyIds }),
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { target: 'pirate:voss', credits: 200 },
      });
    }

    writePlayerHint('player-pirate-voss-case', 'Pirate:Voss');
    for (const fuzzyIds of [false, true]) {
      expect(
        prepareInternalPayload(
          'storage_deposit',
          { target: 'Pirate:Voss', credits: '200' },
          options({ fuzzyIds }),
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { target: 'Pirate:Voss', credits: 200 },
      });
    }

    writePlayerHint('player-pirate-vossren', 'pirate:vossren');
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { target: 'pirate:voss', credits: '200' },
        options({ fuzzyIds: true }),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'pirate:voss', credits: 200 },
    });

    writePlayerHint('player-pirate', 'pirate');
    expect(
      prepareInternalPayload('storage_deposit', { target: 'pirate', credits: '200' }, options(), sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { target: 'player-pirate', credits: 200 },
    });
  });

  test('sends fixer:tab in lowercase and does not rewrite it from cached players', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-fixer-tab',
            name: 'fixer:tab',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'player',
            id: 'player-fixer',
            name: 'Fixer',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:01:00.000Z',
          },
          {
            kind: 'player',
            id: 'player-fixer-extra',
            name: 'fixer:tab:extra',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:02:00.000Z',
          },
          {
            kind: 'player',
            id: 'player-station-explorer',
            name: 'Station:Explorer',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:03:00.000Z',
          },
        ],
      })}\n`,
    );

    const fuzzy = options({ fuzzyIds: true });
    expect(
      prepareInternalPayload('storage_deposit', { target: 'fixer:tab', credits: '200' }, fuzzy, sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { target: 'fixer:tab', credits: 200 },
    });
    expect(
      prepareInternalPayload('storage_deposit', { target: 'Fixer:TAB', credits: '200' }, fuzzy, sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { target: 'fixer:tab', credits: 200 },
    });
    expect(
      prepareInternalPayload('storage_deposit', { target: ' Fixer:TAB ', credits: '200' }, fuzzy, sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { target: 'fixer:tab', credits: 200 },
    });
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { target: 'Station:Explorer', item_id: 'steel_plate', quantity: '20' },
        fuzzy,
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'Station:Explorer', item_id: 'steel_plate', quantity: 20 },
    });
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { target: 'fixer:tab:extra', item_id: 'steel_plate', quantity: '20' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'player-fixer-extra', item_id: 'steel_plate', quantity: 20 },
    });
  });

  test('does not let a cached item rewrite credits on storage and faction credit commands', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'credit_chit',
            name: 'credits',
            sourceCommand: 'catalog',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'player',
            id: 'player-fixer-tab',
            name: 'fixer:tab',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:01:00.000Z',
          },
        ],
      })}\n`,
    );

    const fuzzy = options({ fuzzyIds: true });
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { item_id: 'credits', quantity: '500', target: 'fixer:tab' },
        fuzzy,
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { item_id: 'credits', quantity: 500, target: 'fixer:tab' },
    });
    expect(
      prepareInternalPayload(
        'storage_deposit',
        { item_id: 'Credits', quantity: '500', target: 'Fixer:TAB' },
        fuzzy,
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { item_id: 'credits', quantity: 500, target: 'fixer:tab' },
    });
    expect(
      prepareInternalPayload('storage_withdraw', { item_id: 'credits', quantity: '10' }, fuzzy, sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { item_id: 'credits', quantity: 10 },
    });
    expect(
      prepareInternalPayload('faction_deposit_credits', { item_id: 'credits', quantity: '10' }, fuzzy, sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { item_id: 'credits', quantity: 10 },
    });
    expect(
      prepareInternalPayload('faction_withdraw_credits', { item_id: 'Credits', quantity: '10' }, fuzzy, sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { item_id: 'credits', quantity: 10 },
    });
    expect(prepareInternalPayload('buy', { item_id: 'credits', quantity: '1' }, fuzzy, sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'credit_chit', quantity: 1 },
    });
    expect(prepareInternalPayload('sell', { item_id: 'credits', quantity: '1' }, fuzzy, sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'credit_chit', quantity: 1 },
    });
  });

  test('still resolves unprefixed station-like player names for storage deposit', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-earth-station',
            name: 'Earth Station',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(
      prepareInternalPayload(
        'storage_deposit',
        { target: 'earth_station', item_id: 'steel_plate', quantity: '20' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target: 'player-earth-station', item_id: 'steel_plate', quantity: 20 },
    });
  });

  test('resolves treaty target faction tags from the cache without renaming the field', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'faction',
            id: 'faction-smc',
            name: 'SMC',
            sourceCommand: 'faction_list',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    const prepared = prepareInternalPayload(
      'faction_treaty_declare',
      { declaration_type: 'war', target_faction_id: 'smc' },
      options(),
      sessionPath,
    );

    expect(prepared).toEqual({
      type: 'payload',
      payload: { declaration_type: 'war', target_faction_id: 'faction-smc' },
    });
  });

  test('resolves cached faction ids in treaty party arrays and leaves unknown strings', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'faction',
            id: 'faction-smc',
            name: 'SMC',
            sourceCommand: 'faction_list',
            seenAt: '2026-05-18T00:00:00.000Z',
            context: { name: 'Space Mining Collective' },
          },
          {
            kind: 'faction',
            id: 'faction-beta',
            name: 'BETA',
            sourceCommand: 'faction_list',
            seenAt: '2026-05-18T00:01:00.000Z',
          },
          {
            kind: 'system',
            id: 'lhs_1140',
            name: 'LHS 1140',
            sourceCommand: 'get_map',
            seenAt: '2026-05-18T00:02:00.000Z',
          },
        ],
      })}\n`,
    );

    const clauses = [
      {
        type: 'tribute',
        grantor: 'SMC',
        recipients: ['BETA', 'unknown-tag', 'Space Mining Collective'],
        systems: ['LHS 1140', 'unknown-system'],
        text: 'pay',
      },
    ];
    expect(
      prepareInternalPayload(
        'faction_treaty_propose',
        {
          target_faction_id: 'SMC',
          name: 'SMC',
          public: 'true',
          duration_days: '7',
          clauses,
          target_faction_ids: '["SMC","BETA","faction-beta","unknown-tag","Space Mining Collective","SM",1,null]',
        },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        target_faction_id: 'faction-smc',
        name: 'SMC',
        public: true,
        duration_days: 7,
        clauses,
        target_faction_ids: [
          'faction-smc',
          'faction-beta',
          'faction-beta',
          'unknown-tag',
          'Space Mining Collective',
          'SM',
          1,
          null,
        ],
      },
    });
    expect(clauses[0]?.grantor).toBe('SMC');
    expect(clauses[0]?.recipients).toEqual(['BETA', 'unknown-tag', 'Space Mining Collective']);
    expect(clauses[0]?.systems).toEqual(['LHS 1140', 'unknown-system']);

    expect(
      prepareInternalPayload(
        'faction_treaty_amend',
        { treaty_id: 'treaty-1', add_faction_ids: ' ["SMC", "nope"] ' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { treaty_id: 'treaty-1', add_faction_ids: ['faction-smc', 'nope'] },
    });
    expect(
      prepareInternalPayload(
        'faction_treaty_amend',
        { treaty_id: 'treaty-1', add_faction_ids: 'SMC', clauses: '[]' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { treaty_id: 'treaty-1', add_faction_ids: 'SMC', clauses: [] },
    });
    expect(
      prepareInternalPayload(
        'faction_treaty_amend',
        { treaty_id: 'treaty-1', add_faction_ids: '[SMC' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { treaty_id: 'treaty-1', add_faction_ids: '[SMC' },
    });

    expect(
      prepareInternalPayload(
        'faction_treaty_counter',
        {
          treaty_id: 'treaty-1',
          clauses: '[{"type":"free_text","text":"x","grantor":"SMC","recipients":["BETA"]}]',
          drop_faction_ids: ['SMC', 'nope', ''],
        },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        treaty_id: 'treaty-1',
        clauses: [{ type: 'free_text', text: 'x', grantor: 'SMC', recipients: ['BETA'] }],
        drop_faction_ids: ['faction-smc', 'nope', ''],
      },
    });

    const withdrawClauses = [{ type: 'independent_accession', grantor: 'SMC', recipients: ['BETA'] }];
    expect(
      prepareInternalPayload(
        'faction_treaty_withdraw',
        {
          treaty_id: 'treaty-1',
          drop_faction_ids: '["SMC","nope",""]',
          clauses: withdrawClauses,
        },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        treaty_id: 'treaty-1',
        drop_faction_ids: ['faction-smc', 'nope', ''],
        clauses: withdrawClauses,
      },
    });
    expect(withdrawClauses[0]?.grantor).toBe('SMC');
    expect(withdrawClauses[0]?.recipients).toEqual(['BETA']);

    expect(
      prepareInternalPayload(
        'faction_treaty_declare',
        { declaration_type: 'proclamation', co_signer_ids: '["SMC","unknown-tag"]' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        declaration_type: 'proclamation',
        co_signer_ids: ['faction-smc', 'unknown-tag'],
      },
    });
    expect(
      prepareInternalPayload(
        'faction_treaty_declare',
        {
          declaration_type: 'proclamation',
          clauses: '[{"type":"object_claim","claimant":"SMC","systems":["LHS 1140"]}]',
        },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        declaration_type: 'proclamation',
        clauses: [{ type: 'object_claim', claimant: 'SMC', systems: ['LHS 1140'] }],
      },
    });

    expect(
      prepareInternalPayload(
        'faction_treaty_public',
        {
          target_faction_id: 'SMC',
          target_faction_ids: ['SMC'],
          add_faction_ids: ['SMC'],
          drop_faction_ids: ['SMC'],
          co_signer_ids: '["SMC"]',
        },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        target_faction_id: 'faction-smc',
        target_faction_ids: ['SMC'],
        add_faction_ids: ['SMC'],
        drop_faction_ids: ['SMC'],
        co_signer_ids: '["SMC"]',
      },
    });
    expect(
      prepareInternalPayload(
        'faction_treaty_accept',
        {
          treaty_id: 'treaty-1',
          target_faction_ids: ['SMC'],
          add_faction_ids: ['SMC'],
          co_signer_ids: '["SMC"]',
        },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        treaty_id: 'treaty-1',
        target_faction_ids: ['SMC'],
        add_faction_ids: ['SMC'],
        co_signer_ids: '["SMC"]',
      },
    });
    expect(
      prepareInternalPayload(
        'faction_treaty_list',
        { target_faction_ids: ['SMC'], drop_faction_ids: ['SMC'], co_signer_ids: ['SMC'] },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { target_faction_ids: ['SMC'], drop_faction_ids: ['SMC'], co_signer_ids: ['SMC'] },
    });

    const stderr: string[] = [];
    expect(
      preparePayload(
        'faction_treaty_propose',
        {
          target_faction_id: 'faction-smc',
          clauses: [],
          target_faction_ids: ['SM'],
        },
        options({ fuzzyIds: true, plain: true }),
        sessionPath,
        writer([], stderr),
        internalCommandRegistry,
      ),
    ).toEqual({
      type: 'payload',
      payload: {
        target_faction_id: 'faction-smc',
        clauses: [],
        target_faction_ids: ['faction-smc'],
      },
    });
    expect(stderr.join('\n')).toContain(
      'resolved faction_treaty_propose.target_faction_ids "SM" → "faction-smc" (prefix)',
    );
  });

  test('refuses an ambiguous cached faction in a treaty party array and still sends an unknown tag', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'faction',
            id: 'faction-smc',
            name: 'SMC',
            sourceCommand: 'faction_list',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'faction',
            id: 'faction-other',
            name: 'SMC',
            sourceCommand: 'faction_info',
            seenAt: '2026-05-18T00:01:00.000Z',
          },
        ],
      })}\n`,
    );
    const stderr: string[] = [];
    const raw = {
      target_faction_id: 'faction-smc',
      clauses: [],
      target_faction_ids: ['SMC', 'unknown-tag'],
    };

    expect(
      preparePayload(
        'faction_treaty_propose',
        raw,
        options(),
        sessionPath,
        writer([], stderr),
        internalCommandRegistry,
      ),
    ).toEqual({ type: 'exit', exitCode: 1 });
    expect(stderr.join('\n')).toContain('Ambiguous cached faction match for "SMC"');
    expect(raw.target_faction_ids).toEqual(['SMC', 'unknown-tag']);

    expect(
      prepareInternalPayload(
        'faction_treaty_declare',
        { declaration_type: 'proclamation', co_signer_ids: '["unknown-tag"]' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { declaration_type: 'proclamation', co_signer_ids: ['unknown-tag'] },
    });
  });

  test('sends a pirate crew id that is not a cached faction unchanged', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'faction',
            id: 'faction-smc',
            name: 'SMC',
            sourceCommand: 'faction_list',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    for (const fuzzyIds of [false, true]) {
      expect(
        prepareInternalPayload(
          'faction_treaty_propose',
          { target_faction_id: 'pirate_kael', clauses: [] },
          options({ fuzzyIds }),
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { target_faction_id: 'pirate_kael', clauses: [] },
      });
    }
  });

  test('resolves drone soft-prefix and wreck exact-name IDs from cache', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'drone',
            id: 'drone-1',
            name: 'Survey Drone',
            sourceCommand: 'list_drones',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'wreck',
            id: 'wreck-1',
            name: 'Skiff',
            sourceCommand: 'get_wrecks',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    // "survey" is prefix of name "Survey Drone" — soft only.
    expect(prepareInternalPayload('drone_deploy', { drone_id: 'survey' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'survey' },
    });
    expect(
      prepareInternalPayload('drone_deploy', { drone_id: 'survey' }, options({ fuzzyIds: true }), sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { id: 'drone-1' },
    });
    // "skiff" is exact name — always on under strict.
    expect(prepareInternalPayload('wreck_tow', { wreck_id: 'skiff' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { id: 'wreck-1' },
    });
  });

  test('resolves claim_prize destinations to station base IDs from get_system / get_base cache', async () => {
    const sessionPath = useTempSession();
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
    );
    await cacheIdsFromResponse(
      'get_base',
      {
        structuredContent: {
          base: { id: 'earth_station', poi_id: 'sol_earth', name: 'Earth Station' },
        },
      },
      sessionPath,
    );

    // Prize target is a station base ID, not the POI id generic name matches would emit.
    expect(
      preparePayload(
        'claim_prize',
        { prize_id: 'prize-1', destination_base_id: 'earth_station' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { id: 'prize-1', target: 'earth_station' },
    });
    expect(
      preparePayload('claim_prize', { prize_id: 'prize-1', destination_base_id: 'Earth' }, options(), sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { id: 'prize-1', target: 'earth_station' },
    });
    expect(preparePayload('claim_prize', { prize_id: 'prize-1', target: 'sol_earth' }, options(), sessionPath)).toEqual(
      {
        type: 'payload',
        payload: { id: 'prize-1', target: 'earth_station' },
      },
    );
    expect(
      preparePayload(
        'service_prize',
        { prize_id: 'prize-1', action: 'redirect', destination_base_id: 'Earth' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { id: 'prize-1', service_action: 'redirect', target: 'earth_station' },
    });

    const stderr: string[] = [];
    expect(
      preparePayload(
        'claim_prize',
        { prize_id: 'prize-1', destination_base_id: 'Ear' },
        options({ fuzzyIds: true, plain: true }),
        sessionPath,
        writer([], stderr),
      ),
    ).toEqual({
      type: 'payload',
      payload: { id: 'prize-1', target: 'earth_station' },
    });
    expect(stderr.join('\n')).toContain('resolved claim_prize.target "Ear" → "earth_station" (prefix)');
    expect(stderr.join('\n')).not.toContain('sol_earth');
  });

  test('resolves facility and listing IDs from cache', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'facility',
            id: 'facility-1',
            name: 'Fuel Bunker',
            sourceCommand: 'facility_list',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'listing',
            id: 'listing-1',
            name: 'Fuel Bunker Listing',
            sourceCommand: 'facility_browse_for_sale',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'item',
            id: 'steel_plate',
            name: 'Steel Plate',
            sourceCommand: 'catalog',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(prepareInternalPayload('facility_job_list', { facility_id: 'fuel bunker' }, options(), sessionPath)).toEqual(
      {
        type: 'payload',
        payload: { facility_id: 'facility-1' },
      },
    );
    expect(
      prepareInternalPayload(
        'facility_set_access',
        { facility_id: 'fuel bunker', access: 'public' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { facility_id: 'facility-1', access: 'public' },
    });
    expect(
      prepareInternalPayload(
        'facility_set_output_price',
        { facility_id: 'fuel bunker', price: '25' },
        options(),
        sessionPath,
      ),
    ).toEqual({
      type: 'payload',
      payload: { facility_id: 'facility-1', price: 25 },
    });
    expect(
      prepareInternalPayload('facility_buy_listing', { listing_id: 'fuel bunker listing' }, options(), sessionPath),
    ).toEqual({
      type: 'payload',
      payload: { listing_id: 'listing-1' },
    });
  });

  test('stops before execution on ambiguous cached item matches under soft match', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify(
        {
          version: 1,
          hints: [
            {
              kind: 'item',
              id: 'ore_iron',
              name: 'Iron Ore',
              sourceCommand: 'get_cargo',
              seenAt: '2026-05-18T00:00:00.000Z',
            },
            {
              kind: 'item',
              id: 'iron_plate',
              name: 'Iron Plate',
              sourceCommand: 'catalog',
              seenAt: '2026-05-18T00:01:00.000Z',
            },
          ],
        },
        null,
        2,
      )}\n`,
    );
    const stderr: string[] = [];

    // Strict: soft stages disabled → pass-through, no ambiguity.
    expect(preparePayload('sell', { item_id: 'iron', quantity: '50' }, options(), sessionPath, writer([], []))).toEqual(
      { type: 'payload', payload: { id: 'iron', quantity: 50 } },
    );

    const prepared = preparePayload(
      'sell',
      { item_id: 'iron', quantity: '50' },
      options({ fuzzyIds: true }),
      sessionPath,
      writer([], stderr),
    );

    expect(prepared).toEqual({ type: 'exit', exitCode: 1 });
    expect(stderr.join('\n')).toContain('Ambiguous cached item match for "iron"');
    expect(stderr.join('\n')).toContain('iron_plate');
    expect(stderr.join('\n')).toContain('ore_iron');
  });

  test('prints JSON error for ambiguous cached ID matches in JSON mode under soft match', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'ore_iron',
            name: 'Iron Ore',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'item',
            id: 'iron_plate',
            name: 'Iron Plate',
            sourceCommand: 'catalog',
            seenAt: '2026-05-18T00:01:00.000Z',
          },
        ],
      })}\n`,
    );
    const stdout: string[] = [];
    const stderr: string[] = [];

    const prepared = preparePayload(
      'sell',
      { item_id: 'iron', quantity: '50' },
      options({ json: true, fuzzyIds: true }),
      sessionPath,
      writer(stdout, stderr),
    );

    expect(prepared).toEqual({ type: 'exit', exitCode: 1 });
    expect(stdout).toEqual([]);
    const parsed = JSON.parse(stderr.join('\n'));
    expect(parsed.error.code).toBe('ambiguous_cached_id');
    expect(parsed.error.message).toContain('ore_iron');
    expect(parsed.error.message).toContain('iron_plate');
  });

  test('stops before send when two cached attack targets match', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify(
        {
          version: 1,
          hints: [
            {
              kind: 'player',
              id: 'raider_1',
              name: 'Raider',
              sourceCommand: 'get_nearby',
              seenAt: '2026-05-18T00:00:00.000Z',
            },
            {
              kind: 'player',
              id: 'raider_2',
              name: 'Raider',
              sourceCommand: 'get_nearby',
              seenAt: '2026-05-18T00:01:00.000Z',
            },
          ],
        },
        null,
        2,
      )}\n`,
    );
    const stderr: string[] = [];

    const prepared = preparePayload('attack', { target_id: 'raider' }, options(), sessionPath, writer([], stderr));

    expect(prepared).toEqual({ type: 'exit', exitCode: 1 });
    expect(prepared).not.toMatchObject({ type: 'payload' });
    expect(JSON.stringify(prepared)).not.toContain('raider_1');
    expect(JSON.stringify(prepared)).not.toContain('raider_2');
    expect(stderr.join('\n')).toContain('Ambiguous cached player match for "raider"');
    expect(stderr.join('\n')).toContain('raider_1');
    expect(stderr.join('\n')).toContain('raider_2');
  });

  test('incident regression: find_route/jump haven never rewrites to crosshaven', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'system',
            id: 'crosshaven',
            name: 'Crosshaven',
            sourceCommand: 'get_map',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    for (const command of ['find_route', 'jump'] as const) {
      // Default strict
      expect(preparePayload(command, { target_system: 'haven' }, options(), sessionPath)).toEqual({
        type: 'payload',
        payload: { id: 'haven' },
      });
      // Soft opt-in still bans system substring
      expect(preparePayload(command, { target_system: 'haven' }, options({ fuzzyIds: true }), sessionPath)).toEqual({
        type: 'payload',
        payload: { id: 'haven' },
      });
    }

    // Soft system prefix still works with notice.
    const stderr: string[] = [];
    expect(
      preparePayload(
        'find_route',
        { target_system: 'cro' },
        options({ fuzzyIds: true, plain: true }),
        sessionPath,
        writer([], stderr),
      ),
    ).toEqual({
      type: 'payload',
      payload: { id: 'crosshaven' },
    });
    expect(stderr.join('\n')).toContain('resolved find_route.id "cro" → "crosshaven" (prefix)');
  });

  test('exact name rewrites stay silent under strict (no soft notice)', async () => {
    const sessionPath = useTempSession();
    await cacheIdsFromResponse('get_system', { structuredContent: systemInfoFixture }, sessionPath);
    const stderr: string[] = [];

    const prepared = preparePayload('travel', { target_poi: 'earth' }, options(), sessionPath, writer([], stderr));

    expect(prepared).toEqual({ type: 'payload', payload: { id: 'sol_earth' } });
    expect(stderr).toEqual([]);
  });

  test('unlisted commands keep typed array values under strict and fuzzy', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'item',
            id: 'ore_iron',
            name: 'Iron Ore',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'item',
            id: 'fuel_cell',
            name: 'Fuel Cell',
            sourceCommand: 'catalog',
            seenAt: '2026-05-18T00:01:00.000Z',
          },
        ],
      })}\n`,
    );

    const syntheticRegistry = {
      commands: {
        batch_probe: {
          args: ['item_ids'],
          route: { tool: 'probe', action: 'batch', method: 'POST' as const },
          schema: { item_ids: { type: 'array' } },
        },
      },
    };
    for (const fuzzyIds of [false, true]) {
      const stderr: string[] = [];
      const prepared = preparePayload(
        'batch_probe',
        { item_ids: ['iron', 'fuel', 'tank_fuel', 'cell'] },
        options(fuzzyIds ? { fuzzyIds: true, plain: true } : {}),
        sessionPath,
        writer([], stderr),
        syntheticRegistry,
      );

      expect(prepared).toEqual({
        type: 'payload',
        payload: { item_ids: ['iron', 'fuel', 'tank_fuel', 'cell'] },
      });
      expect(stderr.filter((line) => line.includes('resolved'))).toHaveLength(0);
    }
  });

  test('unlisted commands keep typed id fields under strict and fuzzy', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'system',
            id: 'crosshaven',
            name: 'Crosshaven',
            sourceCommand: 'get_map',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'ship',
            id: 'ship-1',
            name: 'Dust Devil',
            sourceCommand: 'list_ships',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );
    const syntheticRegistry = {
      commands: {
        unknown_probe: {
          args: ['target_system_id', 'ship_id'],
          route: { tool: 'probe', action: 'unknown', method: 'POST' as const },
          schema: {
            target_system_id: { type: 'string' },
            ship_id: { type: 'string' },
          },
        },
      },
    };

    for (const fuzzyIds of [false, true]) {
      expect(
        preparePayload(
          'unknown_probe',
          { target_system_id: 'haven', ship_id: 'dust' },
          options(fuzzyIds ? { fuzzyIds: true } : {}),
          sessionPath,
          undefined,
          syntheticRegistry,
        ),
      ).toEqual({
        type: 'payload',
        payload: { target_system_id: 'haven', ship_id: 'dust' },
      });
    }
  });

  test('treaty accept and list keep a shared SMC tag while propose still resolves it', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-smc',
            name: 'SMC',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'faction',
            id: 'faction-smc',
            name: 'SMC',
            sourceCommand: 'faction_list',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    for (const fuzzyIds of [false, true]) {
      const policy = options(fuzzyIds ? { fuzzyIds: true } : {});
      expect(
        prepareInternalPayload(
          'faction_treaty_accept',
          { treaty_id: 'treaty-1', target_faction_ids: ['SMC'] },
          policy,
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { treaty_id: 'treaty-1', target_faction_ids: ['SMC'] },
      });
      expect(
        prepareInternalPayload(
          'faction_treaty_list',
          { target_faction_ids: ['SMC'], drop_faction_ids: ['SMC'], co_signer_ids: ['SMC'] },
          policy,
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { target_faction_ids: ['SMC'], drop_faction_ids: ['SMC'], co_signer_ids: ['SMC'] },
      });
      expect(
        prepareInternalPayload(
          'faction_treaty_propose',
          { target_faction_id: 'SMC', clauses: [], target_faction_ids: ['SMC'] },
          policy,
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { target_faction_id: 'faction-smc', clauses: [], target_faction_ids: ['faction-smc'] },
      });
    }
  });

  test('arena challenge and fleet board keep typed player names under strict and fuzzy', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'player',
            id: 'player-kestrel',
            name: 'Kestrel',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'player',
            id: 'player-boarded',
            name: 'player123',
            sourceCommand: 'get_nearby',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    for (const fuzzyIds of [false, true]) {
      const policy = options(fuzzyIds ? { fuzzyIds: true } : {});
      expect(prepareInternalPayload('arena_challenge', { id: 'Kestrel' }, policy, sessionPath)).toEqual({
        type: 'payload',
        payload: { id: 'Kestrel' },
      });
      expect(prepareInternalPayload('fleet_board', { id: 'player123' }, policy, sessionPath)).toEqual({
        type: 'payload',
        payload: { id: 'player123' },
      });
    }
  });

  test('shipping sends package: ids unchanged while craft and facility jobs still strip the prefix', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'package',
            id: 'package-1',
            name: 'Sealed Crate',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
          {
            kind: 'package',
            id: 'pkg_abc',
            name: 'Feedstock',
            sourceCommand: 'get_cargo',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    for (const fuzzyIds of [false, true]) {
      const policy = options(fuzzyIds ? { fuzzyIds: true } : {});
      expect(
        prepareInternalPayload(
          'shipping_post',
          { package_id: 'package:package-1', destination_base_id: 'nova-station', base_reward: '5000' },
          policy,
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { package_id: 'package:package-1', destination_base_id: 'nova-station', base_reward: 5000 },
      });
      expect(prepareInternalPayload('craft', { package_id: 'package:pkg_abc' }, policy, sessionPath)).toEqual({
        type: 'payload',
        payload: { package_id: 'pkg_abc' },
      });
      expect(
        prepareInternalPayload(
          'facility_job_add',
          { facility_id: 'facility-1', recipe_id: 'unpack_package', package_id: 'package:pkg_abc' },
          policy,
          sessionPath,
        ),
      ).toEqual({
        type: 'payload',
        payload: { facility_id: 'facility-1', recipe_id: 'unpack_package', package_id: 'pkg_abc' },
      });
    }
  });

  test('list_battles system is not looked up or lowercased', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'system',
            id: 'sol',
            name: 'Sol',
            sourceCommand: 'get_system',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(prepareInternalPayload('list_battles', { system: 'Sol' }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { system: 'Sol' },
    });
    expect(prepareInternalPayload('list_battles', { system: 'Sol' }, options({ fuzzyIds: true }), sessionPath)).toEqual(
      {
        type: 'payload',
        payload: { system: 'Sol' },
      },
    );
  });

  test('battle list system is not looked up or lowercased', () => {
    const sessionPath = useTempSession();
    fs.writeFileSync(
      getIdCachePath(sessionPath),
      `${JSON.stringify({
        version: 1,
        hints: [
          {
            kind: 'system',
            id: 'sol',
            name: 'Sol',
            sourceCommand: 'get_system',
            seenAt: '2026-05-18T00:00:00.000Z',
          },
        ],
      })}\n`,
    );

    expect(prepareInternalPayload('battle_list', { system: 'Sol', station: true }, options(), sessionPath)).toEqual({
      type: 'payload',
      payload: { system: 'Sol', station: true },
    });
    expect(prepareInternalPayload('battle_list', { system: 'Sol' }, options({ fuzzyIds: true }), sessionPath)).toEqual({
      type: 'payload',
      payload: { system: 'Sol' },
    });
  });
});
