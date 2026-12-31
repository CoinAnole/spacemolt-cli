import { describe, expect, test } from 'bun:test';
import type { CliRuntimeContext } from './cli-context';
import { displayStructuredResult } from './client';
import { renderResult, renderStructuredResult } from './display';
import { getFinesFixture, issueFineFixture } from './display/fines.fixtures';
import {
  abandonMissionPostActionFixture,
  acceptMissionPostActionFixture,
  activeMissionsBountyFixture,
  activeMissionsCommunityFixture,
  activeMissionsExchangeFixture,
  activeMissionsFixture,
  arrivalFixture,
  baseFixture,
  baseRepairsFixture,
  baseSovereignMintInputsFixture,
  baseSovereignMintInternalFixture,
  baseSovereignMintPriceLimitedFixture,
  browseShipsFixture,
  buyFixture,
  cargoFixture,
  catalogItemsFixture,
  completedMissionBountyFixture,
  completedMissionDetailFixture,
  completedMissionsFixture,
  completeMissionFixture,
  createBuyOrderBulkFixture,
  createSellOrderBulkFixture,
  createSellOrderFixture,
  declineMissionFixture,
  distressSignalFixture,
  distressSignalNoRespondersFixture,
  dronesFixture,
  EXCHANGE_MISSION_DESCRIPTION,
  empireInfoFixture,
  factionCreateBuyOrderBulkFixture,
  factionCreateSellOrderBulkFixture,
  factionListMissionsEmptyFixture,
  factionListMissionsFixture,
  factionQueryIntelFixture,
  formatterFixtureCases,
  getLocationFixture,
  getNotificationsFixture,
  getPlayerProfileFixture,
  getPlayerProfileSparseFixture,
  getStatusFixture,
  highValueCommandFixtures,
  jumpFixture,
  jumpSurveyMissionsEnvelope,
  listPassengersFixture,
  listStationPassengersFixture,
  listStationPassengersWithLoungeFixture,
  loadPassengerConnectingFixture,
  loadPassengerFixture,
  mineYieldFixture,
  missionsBountyFixture,
  missionsCommunityFixture,
  missionsExchangeFixture,
  missionsFixture,
  nearbyBossFixture,
  nearbyFixture,
  poiInfoFixture,
  publicPlayerProfileFixture,
  repairFixture,
  repairFleetFixture,
  repairStationFixture,
  repairTargetFixture,
  scrapWreckFixture,
  sellFixture,
  shipDroneBayFixture,
  shipFixture,
  shipRemoteFixture,
  stationInfoContrabandFixture,
  stationInfoContrabandScalarsFixture,
  storageDepositAutoDockedFixture,
  storageFixture,
  storageViewGiftsFixture,
  storageViewUndockedFixture,
  subscribeMarketFixture,
  subscribeObservationArenaFixture,
  subscribeObservationFixture,
  systemInfoFixture,
  unloadPassengerBulkFixture,
  unloadPassengerLoungeFixture,
  unloadPassengerTransferFixture,
  viewMarketFixture,
  viewMarketSingleItemFixture,
  viewShipBuyOrdersFixture,
} from './display/formatter-fixtures';
import { resultFormatters } from './display/formatters';
import { getLocalLawsFixture } from './display/local-laws.fixtures';
import {
  analyzeMarketFixture,
  cancelCommissionFixture,
  commissionQuoteCreditsOnlyFixture,
  commissionQuoteFixture,
  commissionShipCreditsOnlyFixture,
  commissionShipDetailsFixture,
  commissionShipFixture,
  commissionStatusFixture,
  commissionStatusSourcingFixture,
  emptyAnalyzeMarketFixture,
  emptyCommissionStatusFixture,
  supplyCommissionFixture,
} from './display/market.fixtures';
import { facilityListFixture, factionInfoFixture, factionScanPoiFixture } from './display/social.fixtures';
import { parseApiJson } from './json-number';
import { renderResponse } from './main';
import { formatNotificationPreview, tableMessageFromPreview } from './notification-format-shared';
import type { GlobalOptions } from './types';

const ANSI_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

function trimLineEndSpaces(value: string): string {
  return value.replace(/[ \t]+$/gm, '');
}

function captureStructuredOutput(
  command: string,
  fixture: Record<string, unknown>,
  options?: Partial<GlobalOptions>,
): { stdout: string; stderr: string } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const context = captureContext(stdout, stderr, options ? globalOptions(options) : undefined);

  displayStructuredResult(command, structuredClone(fixture), options ? globalOptions(options) : undefined, context);

  return {
    stdout: stdout.join('\n').replace(ANSI_PATTERN, ''),
    stderr: stderr.join('\n').replace(ANSI_PATTERN, ''),
  };
}

function globalOptions(overrides: Partial<GlobalOptions> = {}): GlobalOptions {
  return {
    json: false,
    quiet: false,
    plain: false,
    allowUnknown: false,
    dryRun: false,
    noTimestamp: false,
    compact: false,
    args: [],
    ...overrides,
  };
}

const outputModeFixture = {
  player: { name: 'Marlowe' },
  ship: { fuel: 42 },
  items: [{ id: 'ore_iron', quantity: 5 }],
};

const queueFixture = {
  queue: { has_pending: true },
};

const {
  create_sell_order: createMarketOrderFixtureCase,
  facility_owned: _facilityOwnedFixtureCase,
  ...otherFormatterFixtureCases
} = formatterFixtureCases;
const namedFormatterFixtureCases = {
  ...otherFormatterFixtureCases,
  commission_quote: {
    command: 'commission_quote',
    fixture: commissionQuoteFixture,
  },
  commission_ship: {
    command: 'commission_ship',
    fixture: commissionShipFixture,
  },
  supply_commission: {
    command: 'commission_supply',
    fixture: supplyCommissionFixture,
  },
  create_market_order: createMarketOrderFixtureCase,
  faction_bulk_orders: {
    command: 'faction_create_buy_order',
    fixture: factionCreateBuyOrderBulkFixture,
  },
  player_bulk_sell_orders: {
    command: 'market_create_sell_order',
    fixture: createSellOrderBulkFixture,
  },
  player_bulk_buy_orders: {
    command: 'market_create_buy_order',
    fixture: createBuyOrderBulkFixture,
  },
  faction_scan_poi: {
    command: 'faction_scan_poi',
    fixture: factionScanPoiFixture,
  },
  direct_buy: {
    command: 'buy',
    fixture: {
      action: 'buy',
      item: 'Fuel',
      item_id: 'fuel',
      quantity: 10,
      total_cost: 21,
      unfilled: 3,
      delivered_to_cargo: 7,
      fills: [
        { quantity: 4, price_each: 3, subtotal: 12, source: 'station' },
        { quantity: 3, price_each: 3, subtotal: 9, source: 'player' },
      ],
      auto_listed: {
        order_id: 'auto-buy-1',
        quantity: 3,
        price_each: 4,
        escrow: 12,
        listing_fee: 1,
      },
      level_up: false,
      message: 'Bought items.',
    },
  },
  direct_sell: {
    command: 'sell',
    fixture: {
      action: 'sell',
      item: 'Iron Ore',
      item_id: 'iron_ore',
      quantity_sold: 6,
      total_earned: 90,
      unsold: 4,
      fills: [
        { quantity: 5, price_each: 15, subtotal: 75, source: 'station' },
        { quantity: 1, price_each: 15, subtotal: 15, source: 'player' },
      ],
      auto_listed: {
        order_id: 'auto-sell-1',
        quantity: 4,
        price_each: 20,
        listing_fee: 2,
      },
      level_up: false,
      from_cargo: 5,
      from_storage: 1,
      message: 'Sold items.',
    },
  },
  get_local_laws: {
    command: 'get_local_laws',
    fixture: getLocalLawsFixture,
  },
  faction_get_fines: {
    command: 'faction_get_fines',
    fixture: getFinesFixture,
  },
  faction_fine: {
    command: 'faction_issue_fine',
    fixture: issueFineFixture,
  },
};

const playerProfileFixture = {
  player: {
    username: 'Marlowe',
    credits: 4242,
    empire: 'Terran',
    citizenships: ['solarian', 'nebula'],
    faction_id: 'smc',
    clan_tag: 'SMC',
    home_base: 'earth_station',
    standings: {
      crimson: { baseline: 10, outstanding_bounty: 0, reputation: 94 },
      nebula: { baseline: 20, outstanding_bounty: 0, reputation: 20 },
      pirate_voss: { baseline: 0, outstanding_bounty: 2500, reputation: -30 },
      pirate_kael: { baseline: 0, outstanding_bounty: 0, reputation: 5 },
    },
    stats: {
      piloting: { level: 5, xp: 1200 },
      crafting: { level: 2, xp: 175 },
    },
  },
};

const chatHistoryFixture = {
  channel: 'local',
  has_more: true,
  messages: [
    {
      id: 'chat-1',
      sender: 'Ibis',
      content: 'Clear skies over Sol today.',
      timestamp: '2026-05-23T15:04:05.000Z',
    },
    {
      id: 'chat-2',
      sender: 'Solarian Confederacy',
      sender_id: 'solarian',
      empire_official: true,
      content: 'Treasury payment processed.',
      timestamp: '2026-05-23T15:05:05.000Z',
    },
  ],
};

const captainsLogListFixture = {
  entry: {
    index: 0,
    created_at: '2026-05-23T15:04:05.000Z',
    entry: 'Found an old beacon.\nThe signal repeats every seven ticks.',
  },
  has_next: true,
};

const actionLogFixture = {
  category: 'crafting',
  has_more: true,
  entries: [
    {
      id: 'event-1',
      created_at: '2026-05-23T15:04:05.000Z',
      summary: 'Completed basic iron smelting.',
      category: 'crafting',
      event_type: 'crafting.completed',
      job_id: 'job-craft-1',
      mode: 'craft',
      storage: 'faction',
    },
    {
      id: 'event-4',
      created_at: '2026-06-24T09:15:00.000Z',
      summary: 'Queued 10 runs of steel_plate at personal facility.',
      category: 'crafting',
      event_type: 'crafting.queued',
      job_id: 'job-craft-42',
      mode: 'craft',
      runs: 10,
      venue: 'player-refinery',
      storage: 'storage',
    },
    {
      id: 'event-2',
      created_at: '2026-06-22T11:30:00.000Z',
      summary: 'Marlowe rented your Ore Refinery: 5 runs, 250 credits earned.',
      category: 'other',
      event_type: 'other.facility_rented',
    },
    {
      id: 'event-3',
      created_at: '2026-06-22T12:00:00.000Z',
      summary: 'Drone Control reached level 15.',
      category: 'skill',
      event_type: 'skill.level_up',
    },
    {
      id: 5,
      created_at: '2026-07-17T20:00:01.000Z',
      summary: 'Prospector completed at Earth Station.',
      category: 'ship',
      event_type: 'ship.commission_completed',
      data: {
        commission_id: 'commission-1',
        ship_id: 'ship-42',
        ship_class: 'prospector',
        ship_name: 'Prospector',
        base_id: 'earth_station',
        base_name: 'Earth Station',
      },
    },
  ],
};

const emptyNotificationsFixture = {
  count: 0,
  current_tick: 900683,
  notifications: null,
  remaining: 0,
  timestamp: 1779562779,
};

const notificationsFixture = {
  count: 2,
  current_tick: 900684,
  notifications: [
    {
      type: 'system',
      msg_type: 'system',
      data: { message: 'Server maintenance scheduled.' },
      timestamp: '2026-05-23T18:59:39.049Z',
    },
    {
      type: 'chat',
      msg_type: 'chat_message',
      data: { channel: 'local', sender: 'Ibis', content: 'Clear skies over Sol today.' },
      timestamp: '2026-05-23T19:01:02.000Z',
    },
  ],
  remaining: 0,
  timestamp: 1779562862,
};

const marketNotificationsFixture = {
  count: 1,
  current_tick: 901337,
  notifications: [
    {
      type: 'market',
      msg_type: 'market_update',
      data: {
        base_id: 'haven_exchange',
        base_name: 'Haven Exchange',
        tick: 901337,
        items: [
          {
            item_id: 'ore_iron',
            item_name: 'Iron Ore',
            category: 'ore',
            sell_orders: [{ price_each: 12, quantity: 40, source: 'station' }],
            buy_orders: [{ price_each: 9, quantity: 25 }],
          },
        ],
      },
      timestamp: '2026-05-23T19:03:02.000Z',
    },
  ],
  remaining: 0,
  timestamp: 1779562982,
};

const craftingNotificationsFixture = {
  count: 4,
  current_tick: 901337,
  notifications: [
    {
      type: 'crafting',
      msg_type: 'crafting_progress',
      data: { tick: 901335, job_id: 'job-a', message: 'Crafting steel plate.' },
      timestamp: '2026-06-29T00:00:00.000Z',
    },
    {
      type: 'crafting',
      msg_type: 'crafting_progress',
      data: { tick: 901336, job_id: 'job-a', message: 'Crafting steel plate.' },
      timestamp: '2026-06-29T00:00:20.000Z',
    },
    {
      type: 'trade',
      msg_type: 'trade_offer_received',
      data: { from_name: 'Dockmaster', trade_id: 'trade-1' },
      timestamp: '2026-06-29T00:00:30.000Z',
    },
    {
      type: 'crafting',
      msg_type: 'crafting_completed',
      data: { event_type: 'crafting.completed', message: 'Completed steel plate.' },
      timestamp: '2026-06-29T00:00:40.000Z',
    },
  ],
  remaining: 0,
};

function nearbyPlayers(count: number): Array<Record<string, unknown>> {
  return Array.from({ length: count }, (_, index) => ({
    username: `Pilot ${index + 1}`,
    player_id: `player_${index + 1}`,
    ship_class: 'prospector',
  }));
}

function nearbyNpcs(count: number): Array<Record<string, unknown>> {
  return Array.from({ length: count }, (_, index) => ({
    name: `Patrol ${index + 1}`,
    npc_id: `npc_${index + 1}`,
    ship_class: 'interceptor',
  }));
}

async function captureRenderedOutput(
  response: Parameters<typeof renderResponse>[0]['response'],
  options: Partial<GlobalOptions>,
  commandRunOverrides: Partial<Parameters<typeof renderResponse>[0]> = {},
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const context = captureContext(stdout, stderr, globalOptions({ dryRun: true, ...options }));

  const exitCode = await renderResponse(
    {
      command: 'get_status',
      displayCommand: 'get_status',
      response,
      ...commandRunOverrides,
    },
    globalOptions({ dryRun: true, ...options }),
    undefined,
    context,
  );

  return {
    stdout: stdout.join('\n').replace(ANSI_PATTERN, ''),
    stderr: stderr.join('\n').replace(ANSI_PATTERN, ''),
    exitCode,
  };
}

function captureContext(
  stdout: string[],
  stderr: string[],
  output: GlobalOptions = globalOptions(),
): CliRuntimeContext {
  return {
    env: {},
    writer: {
      out(message = '') {
        stdout.push(message);
      },
      err(message = '') {
        stderr.push(message);
      },
      writeOut(chunk) {
        stdout.push(chunk);
      },
    },
    clock: {
      now() {
        return new Date('2026-05-19T12:34:56.000Z');
      },
    },
    sleep() {
      return Promise.resolve();
    },
    output,
  };
}

describe('structuredContent output mode precedence', () => {
  test('--jq wins over --fields', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      jq: '.ship.fuel',
      fields: ['player.name'],
    });

    expect(stderr).toBe('');
    expect(stdout).toBe('42');
  });

  test('--search filters structured output and renders matching branches', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'get_status',
      {
        ship: { fuel: 13, max_fuel: 700, name: 'Fuel Runner' },
        player: { username: 'Marlowe' },
      },
      { outputSearch: 'fuel' },
    );

    expect(stderr).toBe('');
    expect(stdout).toContain('Fuel Runner');
    expect(stdout).not.toContain('Marlowe');
    expect(stdout).not.toContain('.ship.fuel = 13');
  });

  test('--search-keys and --search-values restrict match scopes', () => {
    const keyOnly = captureStructuredOutput(
      'get_status',
      { ship: { fuel: 13, name: 'Fuel Runner', max_fuel: 700 } },
      { outputSearchKeys: 'fuel' },
    );
    const valueOnly = captureStructuredOutput(
      'get_status',
      { ship: { fuel: 13, name: 'Fuel Runner', max_fuel: 700 } },
      { outputSearchValues: '700' },
    );

    expect(keyOnly.stderr).toBe('');
    expect(keyOnly.stdout).toBe(['.ship.fuel = 13', '.ship.max_fuel = 700'].join('\n'));
    expect(valueOnly.stderr).toBe('');
    expect(valueOnly.stdout).toBe('.ship.max_fuel = 700');
  });

  test('--search-regex prints matches or exits nonzero for invalid regex', () => {
    const valid = renderStructuredResult(
      'get_status',
      { ship: { hull: 480, max_hull: 480, armor: 0, fuel: 13 } },
      globalOptions({ outputSearchRegex: '^(max_)?hull$|^armor$' }),
    );

    expect(valid.success).toBe(true);
    expect(valid.stderr).toEqual([]);
    expect(valid.stdout).toEqual(['.ship.hull = 480', '.ship.max_hull = 480', '.ship.armor = 0']);

    const invalid = renderStructuredResult(
      'get_status',
      { ship: { fuel: 13 } },
      globalOptions({ outputSearchRegex: '[' }),
    );

    expect(invalid.success).toBe(false);
    expect(invalid.stdout).toEqual([]);
    expect(invalid.stderr.join('\n').replace(ANSI_PATTERN, '')).toContain('Invalid --search-regex pattern');
  });

  test('--jq scopes output search filter to the selected subtree', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'get_status',
      {
        ship: { fuel: 13, max_fuel: 700, name: 'Fuel Runner' },
        station: { fuel: 999 },
      },
      { jq: '.ship', outputSearch: 'fuel' },
    );

    expect(stderr).toBe('');
    expect(stdout).toContain('Fuel Runner');
    expect(stdout).not.toContain('999');
    expect(stdout).not.toContain('.fuel = 13');
  });

  test('--field extracts one scalar without a JSON object wrapper', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      field: 'ship.fuel',
    });

    expect(stderr).toBe('');
    expect(stdout).toBe('42');
  });

  test('--field supports --format=json for scalar extraction', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      field: 'ship.fuel',
      format: 'json',
    });

    expect(stderr).toBe('');
    expect(stdout).toBe('42');
  });

  test('--field comma-separated paths extracts an object like --fields', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      field: 'player.name,ship.fuel',
    });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual({ 'player.name': 'Marlowe', 'ship.fuel': 42 });
  });

  test('--field resolves unique bare names one level under structured content', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'get_status',
      { ...outputModeFixture, player: { name: 'Marlowe', credits: 4242 } },
      {
        field: 'credits',
      },
    );

    expect(stderr).toBe('');
    expect(stdout).toBe('4242');
  });

  test('--field prefers exact top-level matches before bare-name fallback', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'get_status',
      { ...outputModeFixture, credits: 99 },
      {
        field: 'credits',
      },
    );

    expect(stderr).toBe('');
    expect(stdout).toBe('99');
  });

  test('--field fails on ambiguous bare-name fallback matches', () => {
    const rendered = renderStructuredResult(
      'get_status',
      {
        player: { credits: 4242 },
        faction: { credits: 9000 },
      },
      globalOptions({ field: 'credits' }),
    );

    expect(rendered.success).toBe(false);
    expect(rendered.stdout).toEqual([]);
    expect(rendered.stderr.join('\n').replace(ANSI_PATTERN, '')).toContain(
      'Ambiguous field "credits". Use one of: faction.credits, player.credits',
    );
  });

  test('--field missing top-level path hints available keys without failing', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: outputModeFixture },
      { field: 'fuel_capacity' },
    );

    expect(exitCode).toBe(0);
    expect(stdout).toBe('null');
    expect(stderr).toContain('Field not found: "fuel_capacity"');
    expect(stderr).toContain('Available keys: player, ship, items');
  });

  test('--field missing dotted path hints available keys without failing', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: outputModeFixture },
      { field: 'ship.fuel_capacity' },
    );

    expect(exitCode).toBe(0);
    expect(stdout).toBe('null');
    expect(stderr).toContain('Field not found: "ship.fuel_capacity"');
    expect(stderr).toContain('Available keys: player, ship, items');
  });

  test('--fields all missing emits one available-keys hint without failing', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: outputModeFixture },
      { fields: ['fuel_capacity', 'cargo.used'] },
    );

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout)).toEqual({});
    expect(stderr).toContain('Fields not found: fuel_capacity, cargo.used');
    expect(stderr).toContain('Available keys: player, ship, items');
  });

  test('--fields overrides --json for successful structured output', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      json: true,
      fields: ['player.name'],
    });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual({ 'player.name': 'Marlowe' });
  });

  test('--fields overrides --format=json for successful structured output', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      format: 'json',
      fields: ['ship.fuel'],
    });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual({ 'ship.fuel': 42 });
  });

  test('--jq overrides --json for successful structured output', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      json: true,
      jq: '.ship',
    });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual({ fuel: 42 });
  });

  test('--jq supports simple object construction from paths', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      jq: '{name: .player.name, fuel: .ship.fuel}',
    });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual({ name: 'Marlowe', fuel: 42 });
  });

  test('--jq object construction supports quoted keys', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      jq: `{"pilot name": .player.name, 'ship fuel': .ship.fuel}`,
    });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual({ 'pilot name': 'Marlowe', 'ship fuel': 42 });
  });

  test('--jq supports array index bracket notation', () => {
    const { stdout, stderr } = captureStructuredOutput('market_view', outputModeFixture, {
      jq: '.items[0].quantity',
    });

    expect(stderr).toBe('');
    expect(stdout).toBe('5');
  });

  test('--jq supports string slice bracket notation', () => {
    const fixture = {
      commissions: [
        { commission_id: 'commission-1', status: 'active', ticks_remaining: 3 },
        { commission_id: 'commission-2', status: 'complete', ticks_remaining: 0 },
      ],
    };

    const barePath = captureStructuredOutput('commission_status', fixture, {
      jq: '.commissions[0].commission_id[0:8]',
    });
    const mappedObject = captureStructuredOutput('commission_status', fixture, {
      compact: true,
      jq: '.commissions[] | {id: .commission_id[0:8], status}',
    });

    expect(barePath.stderr).toBe('');
    expect(barePath.stdout).toBe('commissi');
    expect(mappedObject.stderr).toBe('');
    expect(JSON.parse(mappedObject.stdout)).toEqual([
      { id: 'commissi', status: 'active' },
      { id: 'commissi', status: 'complete' },
    ]);
  });

  test('--jq maps array item object construction into a JSON array', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'commission_status',
      {
        commissions: [
          { commission_id: 'commission-1', status: 'active', ticks_remaining: 3 },
          { commission_id: 'commission-2', status: 'complete', ticks_remaining: 0 },
        ],
      },
      {
        compact: true,
        jq: '.commissions[] | {id: .commission_id, status, ticks: .ticks_remaining}',
      },
    );

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual([
      { id: 'commission-1', status: 'active', ticks: 3 },
      { id: 'commission-2', status: 'complete', ticks: 0 },
    ]);
  });

  test('--search filters faction intel to matching resources and renders table output', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_query_intel', factionQueryIntelFixture, {
      outputSearch: 'hydrogen',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Intel ===');
    expect(stdout).toContain('hydrogen_gas');
    expect(stdout).not.toContain('argon_gas');
  });

  test('--jq supports select and array construction for nested intel resources', () => {
    const fixture = {
      entries: [
        {
          pois: [
            {
              name: 'Sol Gas Cloud',
              resources: [
                { id: 'hydrogen_gas', resource_id: 'hydrogen_gas', richness: 4, remaining: 500 },
                { id: 'argon_gas', resource_id: 'argon_gas', richness: 2, remaining: 200 },
              ],
            },
            { name: 'Empty POI' },
          ],
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('faction_query_intel', fixture, {
      compact: true,
      jq: '.entries[0].pois[] | select(.resources) | {name: .name, h2: [.resources[] | select(.id == "hydrogen_gas") | {richness, remaining}]}',
    });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual([
      {
        name: 'Sol Gas Cloud',
        h2: [{ richness: 4, remaining: 500 }],
      },
    ]);
  });

  test('--jq suggests object keys when bracket notation targets an object', () => {
    const rendered = renderStructuredResult(
      'get_skills',
      {
        skills: {
          Combat: [{ name: 'Gunnery' }],
          Commerce: [{ name: 'Trading' }],
          Industry: [{ name: 'Mining' }],
        },
      },
      globalOptions({ jq: '.skills[0]' }),
    );

    expect(rendered.success).toBe(false);
    expect(rendered.stdout).toEqual([]);
    expect(rendered.stderr.join('\n').replace(ANSI_PATTERN, '')).toContain(
      'Error: Expected array at path "skills", got object with keys: Combat, Commerce, Industry',
    );
  });

  test('--jq collects comma-separated expression values into a JSON array', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      compact: true,
      jq: '.ship.fuel, .player.name',
    });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual([42, 'Marlowe']);
  });

  test('--jq rejects whitespace-separated expressions instead of silently returning null', () => {
    const rendered = renderStructuredResult(
      'get_status',
      outputModeFixture,
      globalOptions({ jq: '.ship.fuel .ship.class_name' }),
    );

    expect(rendered.success).toBe(false);
    expect(rendered.stdout).toEqual([]);
    expect(rendered.stderr.join('\n').replace(ANSI_PATTERN, '')).toContain('Unsupported jq expression');
  });

  test('--jq reports missing paths while preserving existing null values', () => {
    const missing = renderStructuredResult(
      'get_status',
      outputModeFixture,
      globalOptions({ jq: '.ship.fuel_capacity' }),
    );
    const existingNull = renderStructuredResult(
      'get_status',
      { ...outputModeFixture, ship: { ...outputModeFixture.ship, fuel_capacity: null } },
      globalOptions({ jq: '.ship.fuel_capacity' }),
    );

    expect(missing.success).toBe(false);
    expect(missing.stdout).toEqual([]);
    expect(missing.stderr.join('\n').replace(ANSI_PATTERN, '')).toContain('Path not found: ".ship.fuel_capacity"');
    expect(missing.stderr.join('\n').replace(ANSI_PATTERN, '')).toContain('Available keys: player, ship, items');
    expect(existingNull.success).toBe(true);
    expect(existingNull.stderr).toEqual([]);
    expect(existingNull.stdout).toEqual(['null']);
  });

  test('--jq warns when projection output is empty', () => {
    const rendered = renderStructuredResult(
      'get_status',
      { ...outputModeFixture, items: [] },
      globalOptions({ jq: '.items[]' }),
    );

    expect(rendered.success).toBe(false);
    expect(rendered.stdout).toEqual([]);
    expect(rendered.stderr.join('\n').replace(ANSI_PATTERN, '')).toBe(
      '[warning] --jq produced no output. Path may not exist in structuredContent.\n' +
        'Use --keys to explore available fields, or add --fuzzy for auto-resolution.',
    );
  });

  test('--jq hints when user starts from structuredContent', () => {
    const rendered = renderStructuredResult(
      'get_status',
      outputModeFixture,
      globalOptions({ jq: '.structuredContent.ship.fuel' }),
    );

    expect(rendered.success).toBe(false);
    expect(rendered.stdout).toEqual([]);
    expect(rendered.stderr.join('\n').replace(ANSI_PATTERN, '')).toContain(
      'Hint: --jq operates on structuredContent (not the full API response). Try: .ship.fuel',
    );
  });

  test('--jq length returns array element count via pipe', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'get_status',
      { items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
      {
        jq: '.items | length',
      },
    );

    expect(stderr).toBe('');
    expect(stdout).toBe('3');
  });

  test('--jq length on empty array returns 0', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'get_status',
      { items: [] },
      {
        jq: '.items | length',
      },
    );

    expect(stderr).toBe('');
    expect(stdout).toBe('0');
  });

  test('--jq length works on objects and strings', () => {
    const obj = captureStructuredOutput(
      'get_status',
      { meta: { a: 1, b: 2 } },
      { compact: true, jq: '.meta | length' },
    );
    const str = captureStructuredOutput('get_status', { name: 'hello' }, { jq: '.name | length' });

    expect(obj.stderr).toBe('');
    expect(obj.stdout).toBe('2');
    expect(str.stderr).toBe('');
    expect(str.stdout).toBe('5');
  });

  test('--jq length produces bare number under json output', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'market_view',
      { items: [1, 2] },
      {
        format: 'json',
        compact: true,
        jq: '.items | length',
      },
    );

    expect(stderr).toBe('');
    expect(stdout).toBe('2');
  });

  test('--jq length errors on non-container scalars', () => {
    const rendered = renderStructuredResult(
      'get_status',
      outputModeFixture,
      globalOptions({ jq: '.ship.fuel | length' }),
    );

    expect(rendered.success).toBe(false);
    expect(rendered.stdout).toEqual([]);
    expect(rendered.stderr.join('\n').replace(ANSI_PATTERN, '')).toContain('length is not defined for: number');
  });

  test('--compact compacts projected JSON', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      json: true,
      compact: true,
      fields: ['player.name', 'ship.fuel'],
    });

    expect(stderr).toBe('');
    expect(stdout).toBe('{"player.name":"Marlowe","ship.fuel":42}');
  });

  test('--plain does not change --fields structure', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', outputModeFixture, {
      plain: true,
      fields: ['player.name'],
    });

    expect(stderr).toBe('');
    expect(stdout).toBe('{"player.name":"Marlowe"}');
    expect(stdout).not.toContain('player.name=');
  });

  test('context output options apply when explicit options are omitted', () => {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const context = captureContext(stdout, stderr, globalOptions({ format: 'json', compact: true }));

    displayStructuredResult('get_status', structuredClone(outputModeFixture), undefined, context);

    expect(stderr.join('\n')).toBe('');
    expect(stdout.join('\n')).toBe(
      '{"player":{"name":"Marlowe"},"ship":{"fuel":42},"items":[{"id":"ore_iron","quantity":5}]}',
    );
  });

  test('--compact compacts successful full-response JSON', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: outputModeFixture },
      { json: true, compact: true },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toBe(
      '{"structuredContent":{"player":{"name":"Marlowe"},"ship":{"fuel":42},"items":[{"id":"ore_iron","quantity":5}]}}',
    );
  });

  test('--structured outputs only structuredContent as JSON', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        result: 'large rendered table',
        structuredContent: outputModeFixture,
        session: {
          id: 'session-1',
          player_id: 'player-1',
          created_at: '2026-05-19T12:00:00.000Z',
          expires_at: '2026-05-19T12:30:00.000Z',
        },
        notifications: [
          {
            type: 'info',
            msg_type: 'notice',
            data: { message: 'hello' },
            timestamp: '2026-05-19T12:01:00.000Z',
          },
        ],
      },
      { structured: true },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual(outputModeFixture);
    expect(stdout).not.toContain('large rendered table');
    expect(stdout).not.toContain('session-1');
    expect(stdout).not.toContain('notifications');
  });

  test('--structured --compact outputs compact structuredContent JSON', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { result: 'large rendered table', structuredContent: outputModeFixture },
      { structured: true, compact: true },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toBe('{"player":{"name":"Marlowe"},"ship":{"fuel":42},"items":[{"id":"ore_iron","quantity":5}]}');
  });

  test('--structured --fields projects from structuredContent', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { result: 'large rendered table', structuredContent: outputModeFixture },
      { structured: true, fields: ['player'] },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual({ player: { name: 'Marlowe' } });
  });

  test('--json errors remain full response envelopes', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { error: { code: 'validation_error', message: 'Bad field' } },
      { json: true, fields: ['player.name'] },
    );

    expect(exitCode).toBe(1);
    expect(stdout).toBe('');
    expect(JSON.parse(stderr)).toEqual({ error: { code: 'validation_error', message: 'Bad field' } });
  });

  test('ambiguous --field projection exits nonzero without stdout', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          player: { credits: 4242 },
          faction: { credits: 9000 },
        },
      },
      { field: 'credits' },
    );

    expect(exitCode).toBe(1);
    expect(stdout).toBe('');
    expect(stderr).toContain('Ambiguous field "credits". Use one of: faction.credits, player.credits');
  });

  test('storage view item filter narrows displayed rows without wrapping output', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          ...storageFixture,
          items: [
            { item_id: 'iron_ore', item_name: 'Iron Ore', quantity: 718, size: 1 },
            { item_id: 'fuel_cell', item_name: 'Fuel Cell', quantity: 12, size: 1 },
          ],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: { item_id: 'iron_ore' } },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('Iron Ore');
    expect(stdout).toContain('iron_ore');
    expect(stdout).toContain('718');
    expect(stdout).not.toContain('Fuel Cell');
  });

  test('storage view undocked empty base_id renders locations table', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: storageViewUndockedFixture },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Storage Locations ===');
    expect(stdout).toContain('Earth Station');
    expect(stdout).toContain('Nova Terra Central');
    expect(stdout).toContain('Sol');
    expect(stdout).toContain('Sirius');
    expect(stdout).toContain('12');
    expect(stdout).toContain('3');
    expect(stdout).toContain('earth_station');
    expect(stdout).toContain('nova_terra_central');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('=== Storage at');
    expect(stdout).not.toContain('Gifts');
  });

  test('storage view docked response includes locations table', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: storageFixture },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Storage at earth_station ===');
    expect(stdout).toContain('=== Locations ===');
    expect(stdout).toContain('earth_station');
    expect(stdout).toContain('Earth Station');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('Gifts');
  });

  test('storage view faction without locations keeps faction heading', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          base_id: 'earth_station',
          target: 'faction',
          credits: 12345,
          items: [{ item_id: 'fuel_cell', item_name: 'Fuel Cell', quantity: 12, size: 1 }],
          ships: [],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: { target: 'faction' } },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Storage at earth_station ===');
    expect(stdout).toContain('Faction credits: 12,345');
    expect(stdout).not.toContain('=== Locations ===');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('Gifts');
  });

  test('storage view undocked faction uses locations-only heading', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          ...storageViewUndockedFixture,
          target: 'faction',
          credits: 12345,
          faction_fuel_reserve: 320,
          faction_fuel_capacity: 500,
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: { target: 'faction' } },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Storage Locations ===');
    expect(stdout).toContain('Faction credits: 12,345');
    expect(stdout).toContain('Fuel bunker: 320 / 500 units');
    expect(stdout).toContain('=== Locations ===');
    expect(stdout).not.toContain('=== Faction Storage');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('storage view item filter keeps locations rows', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          ...storageFixture,
          items: [
            { item_id: 'iron_ore', item_name: 'Iron Ore', quantity: 718, size: 1 },
            { item_id: 'fuel_cell', item_name: 'Fuel Cell', quantity: 12, size: 1 },
          ],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: { item_id: 'iron_ore' } },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('Iron Ore');
    expect(stdout).toContain('iron_ore');
    expect(stdout).not.toContain('Fuel Cell');
    expect(stdout).toContain('=== Locations ===');
    expect(stdout).toContain('Earth Station');
    expect(stdout).toContain('earth_station');
  });

  test('storage view displays stored ship custom names', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          ...storageFixture,
          ships: [
            {
              ship_id: 'ship-1',
              class_id: 'prospector',
              class_name: 'Prospector',
              custom_name: 'Rock Skipper',
              modules: 3,
              cargo_used: 10,
            },
          ],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('Rock Skipper');
    expect(stdout).toContain('prospector');
  });

  test('storage deposit with a ship UUID and self target renders carrier bay load confirmation', async () => {
    const shipId = '0ceb2c65-cc4b-4797-a8f0-baec04dab000';
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          action: 'deposit',
          item_id: shipId,
          quantity: 1,
          storage_total: 3,
          cargo_remaining: 0,
          cargo_space: 5,
          bay_capacity: 8,
          class_name: 'Dust Devil',
          class_id: 'dust_devil',
          base_id: 'grand_exchange_station',
        },
      },
      {},
      {
        command: 'storage_deposit',
        displayCommand: 'storage deposit',
        payload: { item_id: shipId, quantity: 1, target: 'self' },
      },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Load Ship Into Carrier Bay ===');
    expect(stdout).toContain('Ship: Dust Devil (dust_devil)');
    expect(stdout).toContain('Bay Slots Used: 3/8 (5 remaining)');
    expect(stdout).toContain('Station: grand_exchange_station');
    expect(stdout).not.toContain('Cargo Remaining: 0');
    expect(stdout).not.toContain('Cargo Space: 5');
    expect(stdout).not.toContain('Storage Total: 3');
  });

  test('legacy deposit_items command name does not trigger carrier bay load display', async () => {
    const shipId = '0ceb2c65-cc4b-4797-a8f0-baec04dab000';
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          action: 'deposit',
          item_id: shipId,
          quantity: 1,
          storage_total: 3,
          cargo_remaining: 0,
          cargo_space: 5,
        },
      },
      {},
      {
        command: 'deposit_items',
        displayCommand: 'deposit_items',
        payload: { item_id: shipId, quantity: 1, target: 'self' },
      },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Load Ship Into Carrier Bay ===');
  });

  test('storage deposit carrier bay load falls back to remaining slots when capacity is absent', async () => {
    const shipId = '0ceb2c65-cc4b-4797-a8f0-baec04dab000';
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          action: 'deposit',
          item_id: shipId,
          quantity: 1,
          storage_total: 3,
          cargo_remaining: 0,
          cargo_space: 5,
        },
      },
      {},
      {
        command: 'storage_deposit',
        displayCommand: 'storage deposit',
        payload: { item_id: shipId, quantity: 1, target: 'self' },
      },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Load Ship Into Carrier Bay ===');
    expect(stdout).toContain(`Ship: ${shipId}`);
    expect(stdout).toContain('Bay Slots Remaining: 5');
    expect(stdout).not.toContain('Storage Total: 3');
  });

  test('storage deposit carrier bay display specialization does not alter structured output', async () => {
    const shipId = '0ceb2c65-cc4b-4797-a8f0-baec04dab000';
    const structuredContent = {
      action: 'deposit',
      item_id: shipId,
      quantity: 1,
      storage_total: 3,
      cargo_remaining: 0,
      cargo_space: 5,
    };
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent },
      { structured: true },
      {
        command: 'storage_deposit',
        displayCommand: 'storage deposit',
        payload: { item_id: shipId, quantity: 1, target: 'self' },
      },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual(structuredContent);
  });

  test('storage view faction search filter narrows displayed rows', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          base_id: 'earth_station',
          items: [
            { item_id: 'iron_ore', item_name: 'Iron Ore', quantity: 718, size: 1 },
            { item_id: 'copper_ore', item_name: 'Copper Ore', quantity: 12, size: 1 },
          ],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: { target: 'faction', search: 'iron' } },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('Iron Ore');
    expect(stdout).not.toContain('Copper Ore');
  });

  test('storage view faction prints bunker fuel and station-local storage hint', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          base_id: 'earth_station',
          target: 'faction',
          hint: "2,162,917 items in faction storage at crimson_war_citadel, nova_terra_central Fuel bunker here: deposit fuel from your ship's tank with storage deposit target=faction item_id=fuel.",
          credits: 12345,
          faction_fuel_reserve: 320,
          faction_fuel_capacity: 500,
          items: [{ item_id: 'fuel_cell', item_name: 'Fuel Cell', quantity: 12, size: 1 }],
          ships: [],
        },
      },
      {},
      {
        command: 'storage_view',
        displayCommand: 'storage view',
        payload: { target: 'faction', station_id: 'earth_station' },
      },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Storage at earth_station ===');
    expect(stdout).toContain('Faction credits: 12,345');
    expect(stdout).toContain('Fuel bunker: 320 / 500 units');
    expect(stdout).toContain(
      "12 items in faction storage at earth_station (2,162,917 total across 2 stations)\nFuel bunker here: deposit fuel from your ship's tank with storage deposit target=faction item_id=fuel.",
    );
  });

  test('storage view prints a faction deposit block from action or target and skips an omitted key', async () => {
    const blocked = await captureRenderedOutput(
      {
        structuredContent: {
          action: 'view_faction_storage',
          base_id: 'earth_station',
          items: [{ item_id: 'fuel_cell', item_name: 'Fuel Cell', quantity: 1, size: 1 }],
          deposits_blocked: true,
          deposits_blocked_reason: 'dismantling',
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );
    expect(blocked.exitCode).toBe(0);
    expect(blocked.stderr).toBe('');
    expect(blocked.stdout).toContain('Deposits blocked: yes');
    expect(blocked.stdout).toContain('Deposits blocked reason: dismantling');
    expect(blocked.stdout).not.toContain('being dismantled');

    const omitted = await captureRenderedOutput(
      {
        structuredContent: {
          action: 'view_faction_storage',
          base_id: 'earth_station',
          items: [],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: { target: 'faction' } },
    );
    expect(omitted.exitCode).toBe(0);
    expect(omitted.stdout).toContain('=== Faction Storage at earth_station ===');
    expect(omitted.stdout).not.toContain('Deposits blocked');

    const explicitNo = await captureRenderedOutput(
      {
        structuredContent: {
          base_id: 'earth_station',
          items: [],
          deposits_blocked: false,
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: { target: 'faction' } },
    );
    expect(explicitNo.exitCode).toBe(0);
    expect(explicitNo.stdout).toContain('Deposits blocked: no');
    expect(explicitNo.stdout).not.toContain('Deposits blocked reason:');
  });

  test('storage view empty gifts array prints Gifts: none and skips messages', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: { ...storageFixture, gifts: [], messages: [] } },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('\n\nGifts: none\n\n=== Locations ===');
    expect(stdout).not.toContain('Messages');
    expect(stdout).not.toContain('Gifts (0):');
  });

  test('storage view non-empty messages stay unprinted', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          ...storageFixture,
          gifts: [],
          messages: [{ from: 'Ada', body: 'message-body-should-hide', timestamp: '2026-09-23T14:05:00Z' }],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('Gifts: none');
    expect(stdout).not.toContain('message-body-should-hide');
    expect(stdout).not.toContain('Messages');
  });

  test('storage view gifts print between ships and locations', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: storageViewGiftsFixture },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    const ships = stdout.indexOf('Ships (');
    const gifts = stdout.indexOf('Gifts (3):');
    const ada = stdout.indexOf('From: Ada');
    const bo = stdout.indexOf('From: Bo');
    const cleo = stdout.indexOf('From: Cleo');
    const locations = stdout.indexOf('=== Locations ===');
    expect(ships).toBeGreaterThanOrEqual(0);
    expect(ships).toBeLessThan(gifts);
    expect(gifts).toBeLessThan(ada);
    expect(ada).toBeLessThan(bo);
    expect(bo).toBeLessThan(cleo);
    expect(cleo).toBeLessThan(locations);
    const boSlice = stdout.slice(bo, cleo);
    expect(boSlice).toContain('ship-9');
    expect(boSlice).toContain('Rock Skipper');
    const cleoSlice = stdout.slice(cleo, locations);
    expect(cleoSlice).not.toContain('Items:');
    expect(cleoSlice).not.toContain('Ships:');
  });

  test('storage view gift heading counts skipped records', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          ...storageFixture,
          gifts: [{ sender: 'Ada', sender_id: 'player-ada', timestamp: '2026-09-23T14:05:00Z', credits: 10 }, {}],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('Gifts (2):');
    expect(stdout.split('\n').filter((line) => line.includes('From:'))).toHaveLength(1);
  });

  test('storage view non-array gifts print nothing', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: { ...storageFixture, gifts: { sender: 'Ada' } } },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).not.toContain('Gifts');
    expect(stdout).not.toContain('From: Ada');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('locations-only storage view prints gifts after the locations index', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          ...storageViewUndockedFixture,
          gifts: [{ sender: 'Ada', sender_id: 'player-ada', timestamp: '2026-09-23T14:05:00Z', credits: 10 }],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Storage Locations ===');
    const locations = stdout.indexOf('=== Locations ===');
    const from = stdout.indexOf('From:');
    expect(locations).toBeGreaterThanOrEqual(0);
    expect(locations).toBeLessThan(from);
    expect(stdout).not.toContain('=== Storage at');
    const giftBlock = stdout.slice(stdout.indexOf('Gifts ('));
    expect(giftBlock).not.toContain('Station');
    expect(giftBlock).not.toContain('earth_station');
  });

  test('locations-only empty gifts array prints Gifts: none after locations', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: { ...storageViewUndockedFixture, gifts: [] } },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: {} },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    const locations = stdout.indexOf('=== Locations ===');
    const none = stdout.indexOf('Gifts: none');
    expect(locations).toBeGreaterThanOrEqual(0);
    expect(none).toBeGreaterThan(locations);
    expect(stdout).toContain('=== Storage Locations ===');
    expect(stdout).not.toContain('=== Storage at');
  });

  test('storage view item filter narrows the items table and keeps gifts', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          ...storageFixture,
          items: [
            { item_id: 'iron_ore', item_name: 'Iron Ore', quantity: 718, size: 1 },
            { item_id: 'fuel_cell', item_name: 'Fuel Cell', quantity: 12, size: 1 },
          ],
          gifts: [
            {
              sender: 'Ada',
              sender_id: 'player-ada',
              timestamp: '2026-09-23T14:05:00Z',
              items: [{ item_id: 'quest_token', name: 'Quest Token', quantity: 1 }],
            },
          ],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: { item_id: 'iron_ore' } },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    const itemsStart = stdout.indexOf('Items (');
    const giftsStart = stdout.indexOf('Gifts');
    expect(itemsStart).toBeGreaterThanOrEqual(0);
    expect(giftsStart).toBeGreaterThan(itemsStart);
    const itemsTable = stdout.slice(itemsStart, giftsStart);
    expect(itemsTable).toContain('Iron Ore');
    expect(itemsTable).not.toContain('Fuel Cell');
    expect(stdout).toContain('Quest Token');
    expect(stdout).toContain('From:');
  });

  test('faction storage with a credit gift still prints the faction heading', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      {
        structuredContent: {
          base_id: 'earth_station',
          target: 'faction',
          credits: 12345,
          items: [{ item_id: 'fuel_cell', item_name: 'Fuel Cell', quantity: 12, size: 1 }],
          ships: [],
          gifts: [{ sender: 'Ada', sender_id: 'player-ada', timestamp: '2026-09-23T14:05:00Z', credits: 40 }],
        },
      },
      {},
      { command: 'storage_view', displayCommand: 'storage view', payload: { target: 'faction' } },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Storage');
    expect(stdout).toContain('From: Ada');
    expect(stdout).toContain('Credits: 40 cr');
    expect(stdout.indexOf('=== Faction Storage')).toBeLessThan(stdout.indexOf('From: Ada'));
  });

  test('storage view gifts json output is the structured content', () => {
    const rendered = renderStructuredResult('storage_view', storageViewGiftsFixture, globalOptions({ format: 'json' }));

    expect(rendered.success).toBe(true);
    expect(rendered.stderr).toEqual([]);
    expect(JSON.parse(rendered.stdout.join('\n'))).toEqual(storageViewGiftsFixture);
    expect(rendered.stdout.join('\n')).not.toContain('Gifts:');
  });

  test('rendered text output uses context clock for timestamps', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput({ result: 'OK' }, {});

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toBe('[2026-05-19T12:34:56.000Z]\nOK');
  });

  test('--jq evaluation errors exit with non-zero code', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: outputModeFixture },
      { jq: '.non_existent_key[]' },
    );

    expect(exitCode).toBe(1);
    expect(stderr).toContain('Error: Expected array at "non_existent_key"');
    expect(stdout).toBe('');
  });

  test('pure structured renderer formats yaml without writing', () => {
    const rendered = renderStructuredResult('get_status', outputModeFixture, globalOptions({ format: 'yaml' }), {
      clock: captureContext([], []).clock,
    });

    expect(rendered.success).toBe(true);
    expect(rendered.stderr).toEqual([]);
    expect(rendered.stdout.join('\n')).toBe(
      '\nplayer:\n  name: Marlowe\nship:\n  fuel: 42\nitems:\n  - id: ore_iron\n    quantity: 5',
    );
  });

  test('yaml output preserves nearby player and NPC collections', () => {
    const result = {
      ...getStatusFixture,
      location: {
        ...getStatusFixture.location,
        nearby_players: nearbyPlayers(12),
        count: 12,
        nearby_empire_npcs: nearbyNpcs(13),
        empire_npc_count: 13,
      },
    };

    const rendered = renderStructuredResult('get_status', result, globalOptions({ format: 'yaml' }));
    const yaml = rendered.stdout.join('\n');

    expect(rendered.success).toBe(true);
    expect(yaml).toContain('username: "Pilot 12"');
    expect(yaml).toContain('name: "Patrol 13"');
    expect(yaml).toContain('count: 12');
    expect(yaml).toContain('empire_npc_count: 13');
    expect(yaml).not.toContain('nearby_player_count:');
    expect(yaml).not.toContain('nearby_empire_npc_count:');
  });

  test('pure structured renderer formats text as table output and compact output', () => {
    const text = renderStructuredResult('get_status', outputModeFixture, globalOptions({ format: 'text' }));
    const table = renderStructuredResult('get_status', outputModeFixture, globalOptions({ format: 'table' }));
    const compact = renderStructuredResult('get_status', outputModeFixture, globalOptions({ compact: true }));

    expect(text.stdout).toEqual(table.stdout);
    expect(compact.stdout.join('\n')).toBe(
      '{"player":{"name":"Marlowe"},"ship":{"fuel":42},"items":[{"id":"ore_iron","quantity":5}]}',
    );
  });

  test('get_commands renders v2 actions response', () => {
    const rendered = renderStructuredResult(
      'get_commands',
      {
        actions: [
          {
            tool: 'spacemolt',
            action: 'get_status',
            endpoint: '/api/v2/spacemolt/get_status',
            description: 'Inspect player, ship, and location.',
          },
        ],
      },
      globalOptions(),
    );
    const stdout = rendered.stdout.join('\n').replace(ANSI_PATTERN, '');

    expect(rendered.success).toBe(true);
    expect(stdout).toContain('Actions');
    expect(stdout).toContain('get_status');
    expect(stdout).toContain('spacemolt');
    expect(stdout).toContain('/api/v2/spacemolt/get_status');
    expect(stdout).toContain('Inspect player, ship, and location.');
  });

  test('pure renderer respects projection, quiet, timestamp, and drift warning paths', () => {
    const projected = renderStructuredResult('get_status', outputModeFixture, globalOptions({ fields: ['ship.fuel'] }));
    const quiet = renderResult(
      'get_status',
      { structuredContent: { ...outputModeFixture, auto_docked: true } },
      globalOptions({ quiet: true }),
      { clock: captureContext([], []).clock },
    );
    const autoDocked = renderResult(
      'get_status',
      { structuredContent: { ...outputModeFixture, auto_docked: true } },
      globalOptions({ plain: true }),
      { clock: captureContext([], []).clock },
    );
    const autoUndocked = renderResult(
      'get_status',
      { structuredContent: { ...outputModeFixture, auto_undocked: true } },
      globalOptions({ plain: true }),
      { clock: captureContext([], []).clock },
    );
    const timed = renderResult('get_status', { result: 'OK' }, globalOptions({ plain: true }), {
      clock: captureContext([], []).clock,
    });
    const drift = renderStructuredResult('unmatched_command', { items: 'not-an-array' }, globalOptions());

    expect(projected.stdout).toEqual(['{"ship.fuel":42}']);
    expect(quiet.stdout.join('\n')).not.toContain('[AUTO-DOCKED]');
    expect(autoDocked.stdout.join('\n')).toContain(
      '[AUTO-DOCKED] Automatically docked at station (instant / same tick; no extra tick)',
    );
    expect(autoDocked.stdout.join('\n')).not.toContain('cost 1 extra tick');
    expect(autoUndocked.stdout.join('\n')).toContain(
      '[AUTO-UNDOCKED] Automatically undocked from station (instant / same tick; no extra tick)',
    );
    expect(autoUndocked.stdout.join('\n')).not.toContain('cost 1 extra tick');
    expect(timed.stdout).toEqual(['[2026-05-19T12:34:56.000Z]', 'OK']);
    expect(drift.stderr.join('\n')).not.toContain('[DRIFT WARNING]');
  });

  test('pure structured renderer emits drift warnings when debug is enabled', () => {
    const drift = renderStructuredResult('unmatched_command', { items: 'not-an-array' }, globalOptions(), {
      clock: captureContext([], []).clock,
      config: {
        apiBase: 'https://example.test/api/v2',
        jsonOutput: false,
        debug: true,
        plain: false,
        quiet: false,
        format: 'table',
        compact: false,
      },
    });

    expect(drift.stderr.join('\n')).toContain('[DRIFT WARNING]');
  });
});

describe('structuredContent formatters', () => {
  test('formats get_location before the simple message formatter', () => {
    const { stdout, stderr } = captureStructuredOutput('get_location', getLocationFixture);

    expect(stderr).toBe('');
    expect(stdout).toMatchInlineSnapshot(`
      "
      === Location ===
      Credits: 12,345
      System: Sol (sol)
      Empire: Terran
      Security: high security
      Connections: alpha_centauri
      POI: Earth (planet)
      Docked at: earth_station

      Nearby Players (1):
        Marlowe [SMC] (prospector)

      Nearby Prizes (1):

      === Nearby Prizes ===

        Prize ID     | Actor         | Name       | Class   | Status    | Hull  | Shield | Combat
        -------------+---------------+------------+---------+-----------+-------+--------+-------
        prize-dust-1 | actor-prize-1 | Dust Devil | frigate | available | 40/80 | 10/20  |       

      Nearby Pirates (1):
        Raider (skiff) - Admiral Kael - hostile

      Nearby NPCs: 1"
    `);
  });

  test('lean query formatters show current credit balance', () => {
    const cargo = captureStructuredOutput('get_cargo', {
      cargo: [],
      used: 0,
      capacity: 100,
      credits: 12345,
    });
    const ship = captureStructuredOutput('get_ship', {
      credits: 12345,
      ship: {
        id: 'ship-1',
        class_id: 'skiff',
        hull: 100,
        max_hull: 100,
        shield: 50,
        max_shield: 50,
        fuel: 80,
        max_fuel: 100,
        cargo_used: 0,
        cargo_capacity: 100,
        cpu_used: 0,
        cpu_capacity: 10,
        power_used: 0,
        power_capacity: 10,
      },
    });
    const location = captureStructuredOutput('get_location', {
      credits: 12345,
      location: {
        system_id: 'sol',
      },
    });

    expect(cargo.stdout).toContain('Credits: 12,345');
    expect(ship.stdout).toContain('Credits: 12,345');
    expect(location.stdout).toContain('Credits: 12,345');
  });

  test('formats queue state without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('get_queue', queueFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Queue ===');
    expect(stdout).toContain('Queue: 1 action pending');
    expect(stdout).not.toContain('=== Response ===');

    const empty = captureStructuredOutput('get_queue', { queue: { has_pending: false } });
    expect(empty.stderr).toBe('');
    expect(empty.stdout).toContain('Queue: empty');
    expect(empty.stdout).not.toContain('=== Response ===');
  });

  test('formats player profile summary without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('get_player', playerProfileFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Player ===');
    expect(stdout).toContain('Username: Marlowe');
    expect(stdout).toContain('Credits: 4,242');
    expect(stdout).toContain('Citizenships: solarian, nebula');
    expect(stdout).toContain('Faction: smc [SMC]');
    expect(stdout).toContain('Home Station: earth_station');
    expect(stdout).toContain('Piloting: Level 5 (1200 XP)');
    expect(stdout).toContain('Crafting: Level 2 (175 XP)');
    expect(stdout).toContain('crimson: 94');
    expect(stdout).toContain('nebula: 20');
    expect(stdout).toContain('pirate_voss: -30 (bounty 2,500)');
    expect(stdout).toContain('pirate_kael: 5');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('renders active trading restrictions and omits the zero timestamp', () => {
    const active = captureStructuredOutput('get_player', {
      player: { username: 'Marlowe', trading_restricted_until: '2026-07-18T12:34:56Z' },
    });
    const zeroFixture = structuredClone(getStatusFixture);
    zeroFixture.player.trading_restricted_until = '0001-01-01T00:00:00Z';
    const zero = captureStructuredOutput('get_status', {
      ...zeroFixture,
    });
    const empty = captureStructuredOutput('get_player', {
      player: { username: 'Marlowe', trading_restricted_until: '' },
    });
    const malformed = captureStructuredOutput('get_player', {
      player: { username: 'Marlowe', trading_restricted_until: { timestamp: 'invalid' } },
    });

    expect(active.stdout).toContain('Trading restricted until: 2026-07-18T12:34:56Z');
    expect(zero.stdout).not.toContain('Trading restricted until');
    expect(empty.stdout).not.toContain('Trading restricted until');
    expect(malformed.stdout).not.toContain('Trading restricted until');
    expect(malformed.stdout).not.toContain('[object Object]');
  });

  test('renders base type in get_base and embedded get_poi base details', () => {
    const base = captureStructuredOutput('get_base', {
      base: { id: 'forward-cache', name: 'Forward Cache', type: 'outpost', empire: '' },
      services: [],
    });
    const poi = captureStructuredOutput('get_poi', {
      kind: 'normal',
      poi: { id: 'cache-poi', name: 'Cache POI', type: 'station', system_id: 'sol' },
      base: { id: 'forward-cache', name: 'Forward Cache', type: 'outpost', empire: '' },
    });
    const absent = captureStructuredOutput('get_base', {
      base: { id: 'forward-cache', name: 'Forward Cache', empire: '' },
      services: [],
    });
    const malformed = captureStructuredOutput('get_base', {
      base: { id: 'forward-cache', name: 'Forward Cache', type: { id: 'outpost' }, empire: '' },
      services: [],
    });

    expect(base.stdout).toContain('Type: outpost');
    expect(poi.stdout).toContain('  Type: outpost');
    expect(absent.stdout).not.toContain('Type:');
    expect(malformed.stdout).not.toContain('Type:');
    expect(malformed.stdout).not.toContain('[object Object]');
  });

  test('formats public player_profile without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('player_profile', {
      username: 'Arbiter47',
      empire: 'voidborn',
      empire_name: 'Voidborn Collective',
      online: true,
      created_at: '2026-07-11T23:34:42.753280018Z',
      faction: { name: 'Interstellar Continental', tag: 'NOIR', role: 'Officer' },
      location: {
        system_name: "Trader's Rest",
        docked_station_name: "Trader's Rest Resort Station",
      },
      stats: { credits_earned: 385586, jumps_completed: 313 },
      ranks: [{ category: 'jumps_completed', label: 'Jumps Completed', rank: 12, value: 1500000 }],
      ranks_top_n: 30,
      achievements: { earned: 6, total: 62, points: 65 },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Public Player Profile ===');
    expect(stdout).toContain('Username: Arbiter47');
    expect(stdout).toContain('Empire: Voidborn Collective (voidborn)');
    expect(stdout).toContain('Online: yes');
    expect(stdout).toContain('Created: 2026-07-11 23:34:42');
    expect(stdout).not.toContain('753280018');
    expect(stdout).toContain('Faction: Interstellar Continental [NOIR] (Officer)');
    expect(stdout).not.toContain('Location:');
    expect(stdout).not.toContain("System: Trader's Rest");
    expect(stdout).not.toContain("Station: Trader's Rest Resort Station");
    expect(stdout).toContain('Credits Earned');
    expect(stdout).toContain('385,586');
    expect(stdout).toContain('Jumps Completed');
    expect(stdout).toContain('1,500,000');
    expect(stdout).toContain('Earned: 6 / 62');
    expect(stdout).toContain('Points: 65');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('public player_profile prints a whitespace username and skips v2-only lines', () => {
    const whitespace = captureStructuredOutput('player_profile', { username: '   ' });
    expect(whitespace.stdout).toContain('=== Public Player Profile ===');
    expect(whitespace.stdout).toContain('Username:');
    expect(whitespace.stdout).not.toContain('=== Response ===');

    const { stdout, stderr } = captureStructuredOutput('player_profile', publicPlayerProfileFixture);
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Public Player Profile ===');
    expect(stdout).not.toContain('Location:');
    expect(stdout).not.toContain("System: Trader's Rest");
    expect(stdout).not.toContain("Station: Trader's Rest Resort Station");
    const json = captureStructuredOutput('player_profile', publicPlayerProfileFixture, { format: 'json' });
    const yaml = captureStructuredOutput('player_profile', publicPlayerProfileFixture, { format: 'yaml' });
    expect(json.stdout).toContain('"location"');
    expect(json.stdout).toContain("Trader's Rest");
    expect(yaml.stdout).toContain('location:');
    expect(yaml.stdout).toContain("Trader's Rest");
    expect(stdout).not.toContain('Joined:');
    expect(stdout).not.toContain('Leaderboard snapshot');
    expect(stdout).not.toContain('Titles:');
    expect(stdout).not.toContain('23:51:36');
    expect(stdout).not.toContain('2026-07-14');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats get_player_profile from the OpenAPI example without location', () => {
    const { stdout, stderr } = captureStructuredOutput('get_player_profile', getPlayerProfileFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Pilot Profile ===');
    expect(stdout).not.toContain('=== Public Player Profile ===');
    expect(stdout).toContain('Username: Vex Caldera');
    expect(stdout).toContain('Empire: Voidborn Collective (voidborn)');
    expect(stdout).toContain('Online: yes');
    expect(stdout).toContain('Clan tag: WOLF');
    expect(stdout).toContain('Status: Hiring miners. DM me.');
    expect(stdout).toContain('Colors: #00d4ff / #0a0e17');
    expect(stdout).toContain('Created: 2026-03-02 09:30:00');
    expect(stdout).toContain('Faction: Wolfpack [WOLF] (Officer)');
    expect(stdout).toContain('Joined: 2026-04-01 00:00:00');
    expect(stdout).toContain('Titles: Gastronome, Master Distiller');
    expect(stdout).toContain('=== Lifetime Stats ===');
    expect(stdout).toContain('Credits Earned');
    expect(stdout).toContain('4,200,000');
    expect(stdout).toContain('Ships Destroyed');
    expect(stdout).toMatch(/Pirates Destroyed\s+\|\s+0/);
    expect(stdout).toContain('Leaderboard snapshot: 2026-10-17 12:00:00');
    expect(stdout).toContain('=== Leaderboard Ranks ===');
    expect(stdout).toContain('Ore Mined');
    expect(stdout).toContain('250,000');
    expect(stdout).toContain('Earned: 2 / 72');
    expect(stdout).toContain('Points: 90');
    expect(stdout).not.toContain('Location:');
    expect(stdout).not.toContain('System:');
    expect(stdout).not.toContain('Docked at:');
    expect(stdout).not.toContain("Trader's Rest");
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats a sparse get_player_profile without optional lines', () => {
    const { stdout, stderr } = captureStructuredOutput('get_player_profile', getPlayerProfileSparseFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Pilot Profile ===');
    expect(stdout).toContain('Username: Ada');
    expect(stdout).toContain('Empire: solarian');
    expect(stdout).not.toContain('Empire: solarian (');
    expect(stdout).toContain('Online: no');
    expect(stdout).toContain('Created: 2026-01-01 00:00:00');
    expect(stdout).toContain('=== Lifetime Stats ===');
    expect(stdout).toMatch(/Credits Earned\s+\|\s+0/);
    expect(stdout).toMatch(/Arena Knockouts\s+\|\s+0/);
    expect(stdout).toContain('No top-30 leaderboard placements.');
    expect(stdout).toContain('Earned: 0 / 0');
    expect(stdout).toContain('Points: 0');
    expect(stdout).not.toContain('Clan tag:');
    expect(stdout).not.toContain('Status:');
    expect(stdout).not.toContain('Colors:');
    expect(stdout).not.toContain('Faction:');
    expect(stdout).not.toContain('Joined:');
    expect(stdout).not.toContain('Titles:');
    expect(stdout).not.toContain('Leaderboard snapshot');
    expect(stdout).not.toContain('Location:');
    expect(stdout).not.toContain('System:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('omits empty get_player_profile titles and prints trimmed ones', () => {
    const empty = captureStructuredOutput('get_player_profile', { ...getPlayerProfileFixture, titles: [] });
    const blank = captureStructuredOutput('get_player_profile', { ...getPlayerProfileFixture, titles: ['  ', ''] });
    const single = captureStructuredOutput('get_player_profile', {
      ...getPlayerProfileFixture,
      titles: ['Gastronome'],
    });
    const mixed = captureStructuredOutput('get_player_profile', {
      ...getPlayerProfileFixture,
      titles: ['  Gastronome  ', '  ', 3, null, 'Master Distiller'],
    });

    expect(empty.stdout).not.toContain('Titles:');
    expect(blank.stdout).not.toContain('Titles:');
    expect(empty.stdout).not.toContain('Titles: (none)');
    expect(single.stdout).toContain('Titles: Gastronome');
    expect(mixed.stdout).toContain('Titles: Gastronome, Master Distiller');
    expect(mixed.stdout).not.toContain('null');
    for (const output of [empty, blank, single, mixed]) {
      expect(output.stdout).not.toContain('=== Response ===');
    }
  });

  test('omits a whitespace get_player_profile username without raw fallback', () => {
    const blank = captureStructuredOutput('get_player_profile', { username: '   ' });
    const padded = captureStructuredOutput('get_player_profile', { username: ' Ada ' });
    const missing = captureStructuredOutput('get_player_profile', {});

    expect(blank.stdout).toContain('=== Pilot Profile ===');
    expect(blank.stdout).not.toContain('Username:');
    expect(blank.stdout).not.toContain('=== Response ===');
    expect(padded.stdout).toContain('Username:  Ada ');
    expect(padded.stdout).not.toContain('=== Response ===');
    expect(missing.stdout).toContain('=== Pilot Profile ===');
    expect(missing.stdout).not.toContain('Username:');
    expect(missing.stdout).not.toContain('=== Response ===');
  });

  test('omits non-boolean get_player_profile online values', () => {
    const text = captureStructuredOutput('get_player_profile', { ...getPlayerProfileFixture, online: 'yes' });
    const number = captureStructuredOutput('get_player_profile', { ...getPlayerProfileFixture, online: 1 });

    expect(text.stdout).not.toContain('Online:');
    expect(number.stdout).not.toContain('Online:');
    expect(text.stdout).not.toContain('=== Response ===');
    expect(number.stdout).not.toContain('=== Response ===');
  });

  test('prints get_player_profile top-n only for a finite number', () => {
    const zero = captureStructuredOutput('get_player_profile', { username: 'Ada', ranks: [], ranks_top_n: 0 });
    const text = captureStructuredOutput('get_player_profile', { username: 'Ada', ranks: [], ranks_top_n: '30' });
    const bigint = captureStructuredOutput('get_player_profile', { username: 'Ada', ranks: [], ranks_top_n: 30n });

    expect(zero.stdout).toContain('No top-0 leaderboard placements.');
    expect(text.stdout).not.toContain('No top-');
    expect(bigint.stdout).not.toContain('No top-');
    expect(bigint.stdout).not.toContain('30');
    expect(text.stdout).not.toContain('=== Response ===');
    expect(bigint.stdout).not.toContain('=== Response ===');
  });

  test('prints get_player_profile colors and status without raw objects', () => {
    const colors = captureStructuredOutput('get_player_profile', {
      username: 'Ada',
      primary_color: { hex: '#fff' },
      secondary_color: '#0a0e17',
    });
    const blankColors = captureStructuredOutput('get_player_profile', {
      username: 'Ada',
      primary_color: '   ',
      secondary_color: { hex: '#fff' },
    });
    const oneSide = captureStructuredOutput('get_player_profile', { username: 'Ada', primary_color: '#00d4ff' });
    const status = captureStructuredOutput('get_player_profile', {
      username: 'Ada',
      status_message: ' Hiring\r\nminers. ',
    });
    const blankStatus = captureStructuredOutput('get_player_profile', { username: 'Ada', status_message: ' \n ' });
    const clan = captureStructuredOutput('get_player_profile', {
      username: 'Ada',
      clan_tag: ' WOLF ',
      faction: { name: 'Wolfpack', tag: 'PACK', role: 'Officer' },
    });

    expect(colors.stdout).toContain('Colors: — / #0a0e17');
    expect(colors.stdout).not.toContain('[object Object]');
    expect(blankColors.stdout).not.toContain('Colors:');
    expect(blankColors.stdout).not.toContain('[object Object]');
    expect(oneSide.stdout).toContain('Colors: #00d4ff / —');
    expect(status.stdout).toContain('Status: Hiring miners.');
    expect(status.stdout).not.toContain('"Hiring');
    expect(blankStatus.stdout).not.toContain('Status:');
    expect(clan.stdout).toContain('Clan tag:  WOLF ');
    expect(clan.stdout).toContain('Faction: Wolfpack [PACK] (Officer)');
    expect(clan.stdout).not.toContain('[WOLF]');
    expect(clan.stdout).not.toContain('[ WOLF ]');
  });

  test('does not print place names on get_player_profile tables', () => {
    const placed = {
      ...getPlayerProfileFixture,
      auto_docked: true,
      location: {
        system_name: "Trader's Rest",
        poi_name: 'Hidden Belt',
        docked_at: 'traders_rest_resort_station',
      },
    };
    const withoutUsername: Record<string, unknown> = { ...getPlayerProfileFixture };
    delete withoutUsername.username;
    const missingUsername = {
      ...withoutUsername,
      location: {
        system_name: "Trader's Rest",
        poi_name: 'Hidden Belt',
        docked_at: 'traders_rest_resort_station',
      },
    };

    const table = captureStructuredOutput('get_player_profile', placed);
    const missing = captureStructuredOutput('get_player_profile', missingUsername);
    const json = captureStructuredOutput('get_player_profile', placed, { format: 'json' });

    expect(table.stderr).toBe('');
    expect(table.stdout).toContain('=== Pilot Profile ===');
    expect(table.stdout).toContain('Username: Vex Caldera');
    for (const token of ['Docked at:', 'Undocked at:', "Trader's Rest", 'Hidden Belt', 'Location:', 'System:']) {
      expect(table.stdout, token).not.toContain(token);
    }
    expect(missing.stdout).not.toContain('=== Response ===');
    for (const token of ['Docked at:', 'Undocked at:', "Trader's Rest", 'Hidden Belt']) {
      expect(missing.stdout, token).not.toContain(token);
    }
    expect(json.stdout).toContain("Trader's Rest");
  });

  test('formats public faction_profile without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_profile', {
      id: 'faction-1',
      name: 'Interstellar Continental',
      tag: 'NOIR',
      leader: 'Marlowe',
      founder: 'Marlowe',
      treasury: 17265270,
      member_count: 2,
      members: [
        { username: 'Marlowe', role: 'Leader', joined_at: '2026-04-30T00:36:56Z' },
        { username: 'Arbiter47', role: 'Officer', joined_at: '2026-07-11T23:51:36Z' },
      ],
      titles: ['Lean Operator'],
      emblems: ['ore_sample'],
      ranks: [{ category: 'total_wealth', label: 'Total Wealth', rank: 4, value: 822440818 }],
      achievements: { earned: 10, total: 19, points: 345 },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Public Faction Profile ===');
    expect(stdout).toContain('Interstellar Continental [NOIR]');
    expect(stdout).toContain('Leader: Marlowe');
    expect(stdout).toContain('Treasury: 17,265,270');
    expect(stdout).toContain('Marlowe');
    expect(stdout).toContain('Arbiter47');
    expect(stdout).toContain('Titles: Lean Operator');
    expect(stdout).toContain('Emblems: ore_sample');
    expect(stdout).toContain('Total Wealth');
    expect(stdout).toContain('822,440,818');
    expect(stdout).toContain('Earned: 10 / 19');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats faction profile using grouped display command name', () => {
    // Grouped handlers pass displayCommand "faction profile" (space) to the renderer.
    const fixture = {
      id: 'faction-1',
      name: 'Interstellar Continental',
      tag: 'NOIR',
      leader: 'Marlowe',
      founder: 'Marlowe',
      treasury: 17265270,
      member_count: 2,
      members: [
        { username: 'Marlowe', role: 'Leader', joined_at: '2026-04-30T00:36:56Z' },
        { username: 'Arbiter47', role: 'Officer', joined_at: '2026-07-11T23:51:36Z' },
      ],
      titles: ['Lean Operator'],
      emblems: ['ore_sample'],
      ranks: [{ category: 'total_wealth', label: 'Total Wealth', rank: 4, value: 822440818 }],
      achievements: { earned: 10, total: 19, points: 345 },
    };

    const { stdout, stderr } = captureStructuredOutput('faction profile', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Public Faction Profile ===');
    expect(stdout).toContain('Interstellar Continental [NOIR]');
    expect(stdout).toContain('Treasury: 17,265,270');
    expect(stdout).toContain('Role');
    expect(stdout).toContain('Leader');
    expect(stdout).toContain('Officer');
    expect(stdout).not.toContain('=== Fleet ===');
    expect(stdout).not.toContain('| ID | Ship | Location | Status');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats refuel transfers without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('refuel', {
      action: 'refuel',
      fuel: -697,
      fuel_max: 4000,
      fuel_now: 3046,
      source: 'ship_transfer',
      target_fuel_max: 700,
      target_fuel_now: 700,
      target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
      target_player_name: 'Fabrini',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Refuel Complete ===');
    expect(stdout).toContain('Source: ship_transfer');
    expect(stdout).toContain('Ship fuel: 3046/4000 (-697)');
    expect(stdout).toContain('Target: Fabrini (9c8913b2cf825728a2404c9e4c4d7afb)');
    expect(stdout).toContain('Target fuel: 700/700');
    expect(stdout).not.toContain('Fuel cost:');
    expect(stdout).not.toContain('Fuel tax:');
    expect(stdout).not.toContain('Total spent:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats station refuel cost and tax when present', () => {
    const { stdout, stderr } = captureStructuredOutput('refuel', {
      action: 'refuel',
      source: 'station',
      fuel: 3998,
      fuel_now: 4000,
      fuel_max: 4000,
      market_cost: 7996,
      tax_amount: 7996,
      cost: 15992,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Refuel Complete ===');
    expect(stdout).toContain('Source: station');
    expect(stdout).toContain('Ship fuel: 4000/4000 (+3998)');
    expect(stdout).toContain('Fuel added: 3,998');
    expect(stdout).toContain('Market cost: 7,996 cr (2 cr/fuel)');
    expect(stdout).toContain('Fuel tax: 7,996 cr (2 cr/fuel)');
    expect(stdout).toContain('Total spent: 15,992 cr (4 cr/fuel)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats kit repair hull restored without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('repair', repairFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Repair Complete ===');
    expect(stdout).toContain('Source: kits');
    expect(stdout).toContain('Hull restored: 8');
    expect(stdout).toContain('Kits used: 1');
    expect(stdout).not.toContain('item(s)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats station repair restored hull when hull is already full', () => {
    const { stdout, stderr } = captureStructuredOutput('repair', repairStationFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Repair Complete ===');
    expect(stdout).toContain('Source: station');
    expect(stdout).toContain('Hull restored: 3');
    expect(stdout).toContain('Hull: 100/100');
    expect(stdout).toContain('Cost: 1,200 cr');
    expect(stdout).not.toContain('Kits used:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats target repair hull without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('repair', repairTargetFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Repair Complete ===');
    expect(stdout).toContain('Target: Alice (player-id)');
    expect(stdout).toContain('Target hull: 92/100');
    expect(stdout).toContain('Hull restored: 8');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats fleet repair members without hull-restored lines', () => {
    const { stdout, stderr } = captureStructuredOutput('repair', repairFleetFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Repair Complete ===');
    expect(stdout).toContain('Source: repair_arm');
    expect(stdout).toContain('Has arm: yes');
    expect(stdout).toContain('=== Fleet Hull ===');
    expect(stdout).toContain('Alice');
    expect(stdout).toContain('Bob');
    expect(stdout).not.toContain('Hull restored:');
    expect(stdout).not.toContain('Kits used:');
    expect(stdout).not.toContain('item(s)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats chat history as a chat log without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('get_chat_history', chatHistoryFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('channel local');
    expect(stdout).toContain('=== Messages ===');
    expect(stdout).toContain('Timestamp');
    expect(stdout).toContain('2026-05-23 15:04:05');
    expect(stdout).toContain('Ibis');
    expect(stdout).toContain('Solarian Confederacy [empire_official]');
    expect(stdout).toContain('Clear skies over Sol today.');
    expect(stdout).toContain('More messages available.');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats captain log list entries without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('captains_log_list', captainsLogListFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('log captain');
    expect(stdout).toContain('=== Entries ===');
    expect(stdout).toContain('Index');
    expect(stdout).toContain('2026-05-23 15:04:05');
    expect(stdout).toContain('Found an old beacon.');
    expect(stdout).toContain('More entries available.');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats action log entries without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('get_action_log', actionLogFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('category crafting');
    expect(stdout).toContain('=== Entries ===');
    expect(stdout).toContain('Timestamp');
    expect(stdout).toContain('2026-05-23 15:04:05');
    expect(stdout).toContain('Completed basic iron smelting.');
    expect(stdout).toContain('crafting');
    expect(stdout).toContain('crafting.completed');
    expect(stdout).toContain('job-craft-1');
    expect(stdout).toContain('craft');
    expect(stdout).toContain('faction');
    expect(stdout).toContain('job-craft-42');
    expect(stdout).toContain('10');
    expect(stdout).toContain('player-refinery');
    expect(stdout).toContain('other.facility_rented');
    expect(stdout).toContain('Marlowe rented your Ore Refinery');
    expect(stdout).toContain('skill.level_up');
    expect(stdout).toContain('Drone Control reached level 15');
    expect(stdout).toContain('ship.commission_completed');
    expect(stdout).toContain('Commission');
    expect(stdout).toContain('commission-1');
    expect(stdout).toContain('Ship');
    expect(stdout).toContain('ship-42');
    expect(stdout).toContain('More entries available.');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('Credits');
  });

  test('formats empty notifications without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('notifications', emptyNotificationsFixture);

    expect(stderr).toBe('');
    expect(stdout).toBe('No new notifications.');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats notifications as text when --format=text is used', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { result: notificationsFixture },
      { format: 'text' },
      { command: 'notifications', displayCommand: 'notifications' },
    );

    expect(exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('count 2');
    expect(stdout).toContain('=== Notifications ===');
    expect(stdout).toContain('2026-05-23 18:59:39');
    expect(stdout).toContain('system');
    expect(stdout).toContain('Server maintenance scheduled.');
    expect(stdout).toContain('chat_message');
    expect(stdout).toContain('Ibis: Clear skies over Sol today.');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats market update notifications as a readable summary', () => {
    const { stdout, stderr } = captureStructuredOutput('get_notifications', marketNotificationsFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('market_update');
    expect(stdout).toContain('Haven Exchange');
    expect(stdout).toContain('1 item update');
    expect(stdout).toContain('Iron Ore (ore)');
    expect(stdout).not.toContain('"sell_orders"');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats ship commission completion as a readable notification receipt', () => {
    const { stdout, stderr } = captureStructuredOutput('get_notifications', getNotificationsFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('ship_commission_complete');
    expect(stdout).toContain('Commission commission-1');
    expect(stdout).toContain('ship ship-42');
    expect(stdout).toContain('Prospector (prospector)');
    expect(stdout).toContain('Earth Station (earth_station)');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test('falls back safely for malformed polled ship commission receipts', () => {
    const fixture = {
      count: 3,
      notifications: [
        {
          type: 'system',
          msg_type: 'ship_commission_complete',
          data: {
            commission_id: 'commission-object',
            sender: { malformed: true },
            content: { malformed: true },
          },
          timestamp: '2026-07-17T20:00:00.000Z',
        },
        {
          type: 'system',
          msg_type: 'ship_commission_complete',
          data: {
            commission_id: 'commission-nan',
            command: Number.NaN,
            code: 'E_SAFE',
          },
          timestamp: '2026-07-17T20:00:01.000Z',
        },
        {
          type: 'system',
          msg_type: 'ship_commission_complete',
          data: {
            commission_id: { malformed: true },
            ship_id: 'ship-infinite',
            message: Number.POSITIVE_INFINITY,
          },
          timestamp: '2026-07-17T20:00:02.000Z',
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('get_notifications', fixture);

    expect(stderr).toBe('');
    // Type column stays raw msg_type (K13).
    expect(stdout).toContain('ship_commission_complete');
    // Message uses Policy 5 scalar bag / last resort — never nested JSON dumps (PR4).
    expect(stdout).toContain('commission_id=commission-object');
    expect(stdout).toContain('commission_id=commission-nan');
    expect(stdout).toContain('code=E_SAFE');
    expect(stdout).toContain('ship_id=ship-infinite');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('Infinity');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('{"commission_id"');
    expect(stdout).not.toContain('"malformed"');
  });

  test('formats residual action_result notifications without nested ship JSON', () => {
    const notification = {
      type: 'action_result',
      msg_type: 'action_result',
      timestamp: '2026-07-24T19:05:05.000Z',
      data: {
        command: 'undock',
        tick: 1433948,
        result: {
          message: 'Left berth 3.',
          ship: { id: 'ship-1', name: 'Dust Devil', hull: 130 },
          location: {
            system_id: 'sol',
            system_name: 'Sol',
            poi_id: 'earth_station',
            poi_name: 'Earth Station',
            docked_at: null,
            nearby_players: [{ username: 'ILC Knurl' }],
            nearby_player_count: 88,
          },
        },
      },
    };
    const fixture = {
      count: 1,
      notifications: [notification],
    };

    const { stdout, stderr } = captureStructuredOutput('get_notifications', fixture);

    expect(stderr).toBe('');
    // Type stays raw msg_type (K13) — not the display tag ACTION RESULT.
    expect(stdout).toContain('action_result');
    expect(stdout).not.toMatch(/\|\s*ACTION RESULT\s*\|/);
    expect(stdout).toContain('undock completed (tick 1433948); Left berth 3.');
    expect(stdout).not.toContain('Undocked at:');
    expect(stdout).not.toContain('Docked at:');
    expect(stdout).not.toContain('Dust Devil');
    expect(stdout).not.toContain('ILC Knurl');
    expect(stdout).not.toContain('"hull"');
    expect(stdout).not.toContain('nearby_players');
    expect(stdout).not.toContain('null');
    expect(stdout).not.toContain('=== Response ===');

    const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
    expect(preview.details[0]).toBe('Left berth 3.');
    expect(preview.details.slice(1)).toContain('Undocked at: Earth Station (earth_station), Sol (sol)');
    expect(tableMessageFromPreview(preview)).toBe('undock completed (tick 1433948); Left berth 3.');
  });

  test('formats crafting progress notifications as a summary row', () => {
    const { stdout, stderr } = captureStructuredOutput('get_notifications', craftingNotificationsFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('count 4');
    expect(stdout).toContain('crafting_summary');
    expect(stdout).toContain('2 crafting progress updates summarized');
    expect(stdout).toContain('latest tick 901336');
    expect(stdout).toContain('trade_offer_received');
    expect(stdout).toContain('crafting_completed');
    expect(stdout.match(/Crafting steel plate\./g)?.length ?? 0).toBe(1);
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats crafting update rental and escrow details', () => {
    const fixture = {
      count: 1,
      notifications: [
        {
          type: 'crafting',
          msg_type: 'crafting_update',
          timestamp: '2026-06-29T00:00:00.000Z',
          data: {
            tick: 901500,
            jobs: [
              {
                job_id: 'rental-job',
                recipe: 'Assemble Power Cell',
                mode: 'facility',
                venue: 'Public Assembler',
                storage: 'storage',
                deposited: [],
                runs_done: 1,
                runs_remaining: 2,
                escrowed_credits: 300,
                external: true,
                completed: true,
                output_package_id: 'pkg-out-9',
                output_package_label: 'Cell Pack',
              },
            ],
          },
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('get_notifications', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('crafting_update');
    expect(stdout).toContain('Assemble Power Cell');
    expect(stdout).toContain('rental');
    expect(stdout).toContain('300cr escrowed');
    expect(stdout).toContain('2 runs left');
    expect(stdout).toContain('out Cell Pack (pkg-out-9)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats crafting update single-job output package fields', () => {
    // Keep completed:true so notification-summary does not collapse this into a crafting_summary.
    const fixture = {
      count: 1,
      notifications: [
        {
          type: 'crafting',
          msg_type: 'crafting_update',
          timestamp: '2026-06-29T00:00:00.000Z',
          data: {
            message: 'Job completed',
            completed: true,
            tick: 901510,
            output_package_id: 'pkg-solo-1',
            output_package_label: 'Solo Pack',
          },
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('get_notifications', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('crafting_update');
    expect(stdout).toContain('Job completed');
    expect(stdout).toContain('out Solo Pack (pkg-solo-1)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats crafting update job preview with output package label only', () => {
    const fixture = {
      count: 1,
      notifications: [
        {
          type: 'crafting',
          msg_type: 'crafting_update',
          timestamp: '2026-06-29T00:00:00.000Z',
          data: {
            tick: 901520,
            jobs: [
              {
                job_id: 'rental-label-only',
                recipe: 'Assemble Power Cell',
                mode: 'facility',
                venue: 'Public Assembler',
                runs_done: 0,
                runs_remaining: 1,
                escrowed_credits: 120,
                external: true,
                completed: true,
                output_package_label: 'Label Only Pack',
              },
            ],
          },
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('get_notifications', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('crafting_update');
    expect(stdout).toContain('Assemble Power Cell');
    expect(stdout).toContain('rental');
    expect(stdout).toContain('120cr escrowed');
    expect(stdout).toContain('out Label Only Pack');
    expect(stdout).not.toContain('out Label Only Pack (');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats crafting update single-job output package id only', () => {
    const fixture = {
      count: 1,
      notifications: [
        {
          type: 'crafting',
          msg_type: 'crafting_update',
          timestamp: '2026-06-29T00:00:00.000Z',
          data: {
            message: 'Job completed',
            completed: true,
            tick: 901530,
            output_package_id: 'pkg-id-only',
          },
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('get_notifications', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('crafting_update');
    expect(stdout).toContain('Job completed');
    expect(stdout).toContain('out pkg-id-only');
    expect(stdout).not.toContain('out  (');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats crafting summary rental and escrow fields', () => {
    const fixture = {
      count: 1,
      notifications: [
        {
          type: 'crafting',
          msg_type: 'crafting_summary',
          timestamp: '2026-06-29T00:00:00.000Z',
          data: {
            count: 3,
            jobs: 2,
            rental_jobs: 1,
            escrowed_credits: 300,
            latest_tick: 901501,
            latest_message: 'Still running on rental.',
          },
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('get_notifications', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('3 crafting progress updates summarized');
    expect(stdout).toContain('1 on rented facility');
    expect(stdout).toContain('300cr still escrowed');
    expect(stdout).toContain('latest tick 901501');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats malformed notification arrays without crashing', () => {
    const fixture = {
      count: 2,
      notifications: [
        null,
        {
          type: 'system',
          msg_type: 'system',
          data: { message: 'Still here.' },
          timestamp: '2026-06-29T00:00:00.000Z',
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('get_notifications', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Still here.');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats malformed crafting summary fields without diagnostic tokens', () => {
    const fixture = {
      count: 1,
      notifications: [
        {
          type: 'crafting',
          msg_type: 'crafting_summary',
          timestamp: '2026-06-29T00:00:00.000Z',
          data: {
            count: Number.NaN,
            jobs: Number.POSITIVE_INFINITY,
            latest_tick: { bad: true },
            latest_message: { text: 'bad' },
          },
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('get_notifications', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('crafting_summary');
    expect(stdout).toContain('0 crafting progress updates summarized');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('Infinity');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('latest tick');
    expect(stdout).not.toContain('latest:');
  });

  test('formats system_progress_summary with arrival tick in table message preview', () => {
    const fixture = {
      count: 1,
      notifications: [
        {
          type: 'system',
          msg_type: 'system_progress_summary',
          timestamp: '2026-07-24T19:05:35.000Z',
          data: {
            count: 2,
            actions: { jump: 2 },
            latest_action: 'jump',
            latest_destination: 'grumium',
            latest_arrival_tick: 1433952,
          },
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('get_notifications', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('system_progress_summary');
    expect(stdout).toContain('2 travel progress updates summarized');
    expect(stdout).toContain('jump×2');
    expect(stdout).toContain('latest jump → grumium');
    expect(stdout).toContain('arrival tick 1433952');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats ship listings before generic market listings', () => {
    for (const command of ['ship_market_browse', 'ship_market browse']) {
      const { stdout, stderr } = captureStructuredOutput(command, browseShipsFixture);

      expect(stderr).toBe('');
      expect(stdout).toContain('=== Ships for Sale @ Earth Station ===');
      expect(stdout).toContain('Lucky Strike (prospector) (Scale 1)');
      expect(stdout).toContain('Listing ID: listing-1');
      expect(stdout).toContain('=== Ship Buy Orders @ Earth Station ===');
      expect(stdout).toContain('Order ID: ship-order-1');
      expect(stdout).not.toContain('=== Response ===');
    }
    const { stdout, stderr } = captureStructuredOutput('ship_market_browse', browseShipsFixture);

    expect(stderr).toBe('');
    expect(stdout).toMatchInlineSnapshot(`
      "
      === Ships for Sale @ Earth Station ===

      Lucky Strike (prospector) (Scale 1)
        Mining - T2
        Price: 125,000 credits
        Hull: 80/100, Shield: 20
        Seller: Marlowe
        Listing ID: listing-1

      === Ship Buy Orders @ Earth Station ===

      Prospector (prospector)
        Price: 115,000 credits
        Buyer: Ibis
        Building: yes
        Tax escrow: 5,750 credits
        Order ID: ship-order-1"
    `);
  });

  test('formats ship buy order list responses before generic item order fallback', () => {
    for (const command of ['ship_market_buy_orders', 'ship_market buy_orders']) {
      const { stdout, stderr } = captureStructuredOutput(command, viewShipBuyOrdersFixture);

      expect(stderr).toBe('');
      expect(stdout).toContain('=== Ship Buy Orders @ Earth Station ===');
      expect(stdout).toContain('Order ID: ship-order-1');
      expect(stdout).not.toContain('=== Orders ===');
      expect(stdout).not.toContain('=== Response ===');
    }
    const { stdout, stderr } = captureStructuredOutput('ship_market_buy_orders', viewShipBuyOrdersFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Ship Buy Orders @ Earth Station ===');
    expect(stdout).toContain('Prospector (prospector)');
    expect(stdout).toContain('Price: 115,000 credits');
    expect(stdout).toContain('Building: yes');
    expect(stdout).toContain('Tax escrow: 5,750 credits');
    expect(stdout).toContain('Order ID: ship-order-1');
    expect(stdout).not.toContain('Open/Qty');
    expect(stdout).not.toContain('=== Orders ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats market order books before generic item table formatters', () => {
    const { stdout, stderr } = captureStructuredOutput('market_view', viewMarketFixture);

    expect(stderr).toBe('');
    expect(stdout).toMatchInlineSnapshot(`
      "
      === Market at earth_station ===
      Market at Earth Station


      === Items ===

        Item      | ID        | Category | Best Buy | Buy Depth | Best Sell | Sell Depth
        ----------+-----------+----------+----------+-----------+-----------+-----------
        Iron Ore  | ore_iron  | ore      | 15 cr    | 575 / 2   | 18 cr     | 15 / 2    
        Fuel Cell | fuel_cell | fuel     |          |           |           |           

      Depth columns show quantity / orders at the best price.
      Use spacemolt market view <item_id> for full order depth."
    `);
    expect(stdout).toContain('Depth columns show quantity / orders at the best price.');
    expect(stdout).toContain('Use spacemolt market view <item_id> for full order depth.');
    expect(stdout).toContain('Category');
    expect(stdout).not.toContain('unknown');
  });

  test('formats view_orders with context and fill progress', () => {
    const { stdout, stderr } = captureStructuredOutput('market_orders', {
      action: 'view_orders',
      base: 'Earth Station',
      scope: 'personal',
      orders: [
        {
          order_id: 'order-1',
          order_type: 'limit',
          side: 'buy',
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          quantity: 100,
          remaining: 75,
          filled_quantity: 25,
          price_each: 12,
          listing_fee: 25,
          created_at: '2026-05-29T00:00:00Z',
        },
      ],
      total: 1,
      page: 1,
      page_size: 20,
      total_pages: 1,
      has_more: false,
      hint: 'Showing personal market orders.',
      sort_by: 'newest',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Orders ===');
    expect(stdout).toContain('Earth Station | personal | newest | 1 order | page 1/1');
    expect(stdout).toContain('Showing personal market orders.');
    expect(stdout).toContain('Item     | Side | Open/Qty | Filled | Price | Fee   | Created          | ID');
    expect(stdout).toContain('Iron Ore | buy  | 75/100   | 25     | 12 cr | 25 cr | 2026-05-29 00:00 | order-1');
    expect(stdout).not.toContain('ore_iron | order-1 | buy');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats empty view_orders with context and no rows', () => {
    const { stdout, stderr } = captureStructuredOutput('market_orders', {
      action: 'view_orders',
      base: 'Earth Station',
      scope: 'faction',
      orders: [],
      total: 0,
      page: 1,
      page_size: 20,
      total_pages: 1,
      has_more: false,
      hint: 'Showing faction market orders.',
      sort_by: 'price_desc',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Orders ===');
    expect(stdout).toContain('Earth Station | faction | price_desc | 0 orders | page 1/1');
    expect(stdout).toContain('Showing faction market orders.');
    expect(stdout).toContain('(None)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats view_orders fallbacks without NaN', () => {
    const { stdout, stderr } = captureStructuredOutput('market_orders', {
      orders: [
        {
          id: 'fallback-order',
          type: 'sell',
          item_id: 'nickel_ore',
          remaining: 3,
          filled_quantity: 'bad-filled',
          price: 'market-maker',
          listing_fee: 'fee-waived',
          created_at: 'not-a-date',
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain(
      'nickel_ore | sell | 3        | bad-filled | market-maker | fee-waived | not-a-date | fallback-order',
    );
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('undefined');
  });

  test('formats view_orders missing numeric fields as blanks instead of zeroes', () => {
    const { stdout, stderr } = captureStructuredOutput('market_orders', {
      base: 'Earth Station',
      scope: 'personal',
      sort_by: 'newest',
      total: null,
      page: '',
      total_pages: null,
      orders: [
        {
          id: 'missing-order',
          side: 'buy',
          item_id: 'void_ore',
          remaining: null,
          quantity: '',
          filled_quantity: null,
          listing_fee: '',
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Earth Station | personal | newest');
    expect(stdout).toContain('void_ore');
    expect(stdout).not.toContain('0 orders');
    expect(stdout).not.toContain('page 0/0');
    expect(stdout).not.toContain('0/0');
    expect(stdout).not.toContain('0 cr');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('undefined');
  });

  test('formats view_orders out-of-range numeric timestamps as raw values', () => {
    const createdAt = 1e20;

    const { stdout, stderr } = captureStructuredOutput('market_orders', {
      orders: [
        {
          id: 'far-future-order',
          side: 'sell',
          item_id: 'nickel_ore',
          created_at: createdAt,
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain(String(createdAt));
    expect(stdout).not.toContain('RangeError');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('undefined');
  });

  test('formats single-item market lookups with full order depth', () => {
    const { stdout, stderr } = captureStructuredOutput('market_view', viewMarketSingleItemFixture);

    expect(stderr).toBe('');
    expect(stdout).toMatchInlineSnapshot(`
      "
      === Market at earth_station ===

      Iron Ore (ore)
        Buy orders (3):
          15 cr x 500
          15 cr x 75
          12 cr x 900
        Sell orders (3):
          18 cr x 5
          18 cr x 10
          75 cr x 1,000
      "
    `);
  });

  test('formats subscribe_market snapshots with market depth', () => {
    const { stdout, stderr } = captureStructuredOutput('market_subscribe', subscribeMarketFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Market at Haven Exchange (haven_exchange) ===');
    expect(stdout).toContain('Iron Ore (ore)');
    expect(stdout).toContain('Buy orders (1):');
    expect(stdout).toContain('9 cr');
    expect(stdout).toContain('Sell orders (1):');
    expect(stdout).toContain('12 cr');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('subscribe_market header prints one label when base_name matches base_id', () => {
    const { stdout, stderr } = captureStructuredOutput('market_subscribe', {
      action: 'subscribe_market',
      base_id: 'haven_exchange',
      base_name: 'haven_exchange',
      items: [],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Market at haven_exchange ===');
    expect(stdout).not.toContain('haven_exchange (haven_exchange)');
  });

  test('subscribe_market header keeps base_id when base_name is blank or not a string', () => {
    for (const baseName of ['   ', 4]) {
      const { stdout, stderr } = captureStructuredOutput('market_subscribe', {
        action: 'subscribe_market',
        base_id: 'haven_exchange',
        base_name: baseName,
        items: [],
      });

      expect(stderr).toBe('');
      expect(stdout.split('\n').find((line) => line.includes('Market at'))).toBe('=== Market at haven_exchange ===');
    }
  });

  test('view_market header ignores base_name', () => {
    const { stdout, stderr } = captureStructuredOutput('market_view', {
      ...viewMarketSingleItemFixture,
      base_name: 'Earth Station',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Market at earth_station ===');
    expect(stdout).not.toContain('Earth Station');
  });

  test('formats a mixed subscribe_market summary with a blank category cell', () => {
    const { stdout, stderr } = captureStructuredOutput('market_subscribe', {
      action: 'subscribe_market',
      base_id: 'haven_exchange',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          category: 'ore',
          sell_orders: [{ price_each: 12, quantity: 40 }],
          buy_orders: [{ price_each: 9, quantity: 25 }],
        },
        {
          item_id: 'mod_laser',
          item_name: 'Laser',
          sell_orders: [{ price_each: 100, quantity: 1 }],
          buy_orders: [{ price_each: 80, quantity: 2 }],
        },
      ],
    });

    expect(stderr).toBe('');
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Category'));
    expect(header).toBeDefined();
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const headers = cells(header ?? '');
    expect(headers).toEqual(['Item', 'ID', 'Category', 'Best Buy', 'Buy Depth', 'Best Sell', 'Sell Depth']);
    const categoryIndex = headers.indexOf('Category');
    const first = stdout.split('\n').find((line) => line.includes('|') && line.includes('Iron Ore'));
    const second = stdout.split('\n').find((line) => line.includes('|') && line.includes('Laser'));
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(cells(first ?? '')[categoryIndex]).toBe('ore');
    expect(cells(second ?? '')[categoryIndex]).toBe('');
    expect(stdout).not.toContain('unknown');
    expect(stdout).toContain('Depth columns show quantity / orders at the best price.');
    expect(stdout).toContain('Use spacemolt market view <item_id> for full order depth.');
  });

  test('omits the Category column when no subscribe_market summary row has one', () => {
    const { stdout, stderr } = captureStructuredOutput('market_subscribe', {
      action: 'subscribe_market',
      base_id: 'haven_exchange',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          sell_orders: [{ price_each: 12, quantity: 40 }],
          buy_orders: [{ price_each: 9, quantity: 25 }],
        },
        {
          item_id: 'mod_laser',
          item_name: 'Laser',
          sell_orders: [{ price_each: 100, quantity: 1 }],
          buy_orders: [{ price_each: 80, quantity: 2 }],
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Iron Ore');
    expect(stdout).toContain('Laser');
    expect(stdout).toContain('Best Buy');
    expect(stdout).not.toContain('Category');
    expect(stdout).not.toContain('unknown');
    expect(stdout).not.toContain('Iron Ore (');
  });

  test('omits a missing category on a one-item subscribe book', () => {
    const { stdout, stderr } = captureStructuredOutput('market_subscribe', {
      action: 'subscribe_market',
      base_id: 'haven_exchange',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          sell_orders: [{ price_each: 12, quantity: 40 }],
          buy_orders: [{ price_each: 9, quantity: 25 }],
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Iron Ore');
    expect(stdout).not.toContain('Iron Ore (');
    expect(stdout).toContain('Buy orders (1):');
    expect(stdout).toContain('Sell orders (1):');
  });

  test.each([
    ['blank', '  '],
    ['non-string', 1],
  ])('omits a %s category on a one-item subscribe book', (_label, category) => {
    const { stdout, stderr } = captureStructuredOutput('market_subscribe', {
      action: 'subscribe_market',
      base_id: 'haven_exchange',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          category,
          sell_orders: [{ price_each: 12, quantity: 40 }],
          buy_orders: [{ price_each: 9, quantity: 25 }],
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Iron Ore');
    expect(stdout).not.toContain('Iron Ore (');
    expect(stdout).toContain('Buy orders (1):');
    expect(stdout).toContain('Sell orders (1):');
  });

  test('trims a one-item subscribe category before printing it', () => {
    const { stdout, stderr } = captureStructuredOutput('market_subscribe', {
      action: 'subscribe_market',
      base_id: 'haven_exchange',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          category: '  ore  ',
          sell_orders: [{ price_each: 12, quantity: 40 }],
          buy_orders: [{ price_each: 9, quantity: 25 }],
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Iron Ore (ore)');
    expect(stdout).not.toContain('Iron Ore (  ');
    expect(stdout).toContain('Buy orders (1):');
    expect(stdout).toContain('Sell orders (1):');
  });

  test('omits malformed single-item market depth numbers instead of printing NaN', () => {
    const { stdout, stderr } = captureStructuredOutput('market_view', {
      action: 'view_market',
      base_id: 'earth_station',
      items: [
        {
          item_name: 'Iron Ore',
          item_id: 'iron_ore',
          buy_orders: [{ price_each: 'not-a-number', quantity: 5 }],
          sell_orders: [{ price_each: 18, quantity: 'bad-quantity' }],
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Buy orders (1):');
    expect(stdout).toContain('? cr x 5');
    expect(stdout).toContain('Sell orders (1):');
    expect(stdout).toContain('18 cr x ?');
    expect(stdout).not.toContain('NaN');
  });

  test('formats created sell order with listing fee', () => {
    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', createSellOrderFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sell Order Created ===');
    expect(stdout).toContain('Item: Nickel Ore (nickel_ore)');
    expect(stdout).toContain('Requested: 1');
    expect(stdout).toContain('Price each: 999,999 cr');
    expect(stdout).toContain('Listing fee: 10,000 cr');
    expect(stdout).toContain('Order ID: order-sell-1');
  });

  test('formats created sell order with partial instant fills', () => {
    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', {
      action: 'create_sell_order',
      item: 'Contained Enriched Uranium Rod',
      item_id: 'contained_enriched_uranium_rod',
      quantity: 14,
      price_each: 24001,
      quantity_filled: 13,
      quantity_listed: 1,
      total_earned: 430000,
      listing_fee: 360,
      order_id: 'order-sell-partial',
      message: 'Created sell order.',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Requested: 14');
    expect(stdout).toContain('Instant fills: 13 (earned: 430,000 cr)');
    expect(stdout).toContain('Remaining listed: 1');
    expect(stdout).not.toContain('Quantity listed:');
  });

  test('formats created sell order with full instant fill without treating requested quantity as listed', () => {
    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', {
      action: 'create_sell_order',
      item: 'Contained Enriched Uranium Rod',
      item_id: 'contained_enriched_uranium_rod',
      quantity: 20,
      price_each: 24001,
      quantity_filled: 20,
      listing_fee: 0,
      order_id: 'order-sell-full',
      message: 'Created sell order.',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Requested: 20');
    expect(stdout).toContain('Instant fills: 20');
    expect(stdout).toContain('Remaining listed: 0');
    expect(stdout).not.toContain('Quantity listed: 20');
  });

  test('formats created buy order with buy-specific instant fill output', () => {
    const { stdout, stderr } = captureStructuredOutput('market_create_buy_order', {
      action: 'create_buy_order',
      item: 'Iron Ore',
      item_id: 'iron_ore',
      quantity: 10,
      price_each: 5,
      quantity_filled: 4,
      quantity_listed: 6,
      total_spent: 20,
      total_escrowed: 30,
      remaining_escrowed: 30,
      listing_fee: 1,
      delivered_to_cargo: 4,
      order_id: 'order-buy-1',
      fills: [{ quantity: 4, subtotal: 20, price_each: 5 }],
      message: 'Created buy order.',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Buy Order Created ===');
    expect(stdout).toContain('Item: Iron Ore (iron_ore)');
    expect(stdout).toContain('Requested: 10');
    expect(stdout).toContain('Instant fills: 4 (spent: 20 cr)');
    expect(stdout).toContain('Delivered to cargo: 4');
    expect(stdout).toContain('Remaining open: 6');
    expect(stdout).toContain('Total escrowed: 30 cr');
    expect(stdout).toContain('Remaining escrowed: 30 cr');
    expect(stdout).toContain('Listing fee: 1 cr');
    expect(stdout).toContain('Order ID: order-buy-1');
    expect(stdout).not.toContain('Sell Order Created');
    expect(stdout).not.toContain('earned:');
    expect(stdout).not.toContain('Created buy order.');
  });

  test('prints create_buy_order storage delivery counts and drops the server message', () => {
    const message = 'A hazardous instant fill went to station storage.';
    const { stdout, stderr } = captureStructuredOutput('market_create_buy_order', {
      action: 'create_buy_order',
      item: 'Iron Ore',
      item_id: 'iron_ore',
      order_id: 'order-buy-storage',
      delivered_to_cargo: 0,
      delivered_to_storage: 10,
      message,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Buy Order Created ===');
    expect(stdout).toContain('Delivered to cargo: 0');
    expect(stdout).toContain('Delivered to storage: 10');
    expect(stdout).not.toContain(message);
    expect(stdout).not.toContain('hazmat');
    expect(stdout).not.toContain('hazardous');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats faction_query_intel with searchable resource ids', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_query_intel', factionQueryIntelFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Intel ===');
    expect(stdout).toContain('Sol');
    expect(stdout).toContain('Sol Gas Cloud');
    expect(stdout).toContain('[deep core]');
    expect(stdout).toContain('hydrogen_gas');
    expect(stdout).toContain('argon_gas');
    expect(stdout).toContain('richness 4');
  });

  test('formats faction_query_trade_intel v2 entries with nested items', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_query_trade_intel', {
      entries: [
        {
          base_id: 'earth_station',
          station_name: 'Earth Station',
          system_id: 'sol',
          submitted_by: 'player-ibis',
          submitter_name: 'Ibis',
          submitted_at_tick: 12050,
          items: [
            {
              item_id: 'fuel_cell',
              item_name: 'Fuel Cell',
              best_buy: 25,
              best_sell: 31,
              buy_volume: 140,
              sell_volume: 80,
            },
          ],
        },
      ],
      intel_level: 2,
      showing: 1,
      total: 1,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Trade Intel ===');
    expect(stdout).toContain('Earth Station');
    expect(stdout).toContain('Fuel Cell');
    expect(stdout).toContain('25 cr');
    expect(stdout).toContain('31 cr');
    expect(stdout).toContain('140');
    expect(stdout).toContain('tick 12,050');
  });

  test('faction_query_trade_intel --json deep-equals entries that include auto_synced', () => {
    const payload = {
      entries: [
        {
          base_id: 'earth_station',
          station_name: 'Earth Station',
          system_id: 'sol',
          submitted_by: 'player-ibis',
          submitter_name: 'Ibis',
          submitted_at_tick: 12050,
          auto_synced: true,
          items: [
            {
              item_id: 'fuel',
              item_name: 'Fuel',
              best_buy: 3,
              best_sell: 5,
              buy_volume: 40,
              sell_volume: 12,
            },
          ],
        },
      ],
    };

    const { stdout, stderr } = captureStructuredOutput('faction_query_trade_intel', payload, { json: true });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual(payload);
  });

  test('formats faction created buy order without sell wording', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_create_buy_order', {
      action: 'create_buy_order',
      faction_id: 'faction-1',
      faction_tag: 'MOLT',
      item: 'Fuel',
      item_id: 'fuel',
      quantity: 100,
      price_each: 3,
      quantity_filled: 0,
      quantity_listed: 100,
      total_spent: 0,
      total_escrowed: 300,
      listing_fee: 6,
      order_id: 'faction-buy-1',
      message: 'Created buy order.',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Buy Order Created ===');
    expect(stdout).toContain('Remaining open: 100');
    expect(stdout).toContain('Total escrowed: 300 cr');
    expect(stdout).not.toContain('Remaining escrowed');
    expect(stdout).not.toContain('Sell Order Created');
    expect(stdout).not.toContain('earned:');
  });

  test('formats faction created sell order with sell wording', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_create_sell_order', {
      action: 'create_sell_order',
      faction_id: 'faction-1',
      faction_tag: 'MOLT',
      item: 'Fuel',
      item_id: 'fuel',
      quantity: 100,
      price_each: 4,
      quantity_filled: 25,
      quantity_listed: 75,
      total_earned: 100,
      listing_fee: 8,
      order_id: 'faction-sell-1',
      message: 'Created sell order.',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sell Order Created ===');
    expect(stdout).toContain('Instant fills: 25 (earned: 100 cr)');
    expect(stdout).toContain('Remaining listed: 75');
  });

  test('formats faction bulk buy results in server order with mixed outcomes', () => {
    const fixture = structuredClone(factionCreateBuyOrderBulkFixture);
    const [firstResult, secondResult] = fixture.details.results;
    if (!firstResult || !secondResult) throw new Error('Expected two faction bulk buy fixture results.');
    firstResult.index = 7;
    secondResult.index = 3;

    const { stdout, stderr } = captureStructuredOutput('faction_create_buy_order', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Buy Orders ===');
    expect(stdout).toContain('2 requested | 1 succeeded | 1 failed');
    expect(stdout).toContain('spent 0 cr; escrow 50 cr; refund 0 cr; fee 1 cr');
    expect(stdout).toContain('Procurement (separate)');
    expect(stdout).toContain('faction-buy-bulk-1');
    expect(stdout).toContain('listing_limit_reached: The faction listing');
    expect(stdout.indexOf('7')).toBeLessThan(stdout.indexOf('3'));
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toMatch(/NaN|undefined|\[object Object\]/);
  });

  test('formats faction bulk sell financials and consolidated bucket', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_create_sell_order', factionCreateSellOrderBulkFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Sell Orders ===');
    expect(stdout).toContain('earned 40 cr; fee 2 cr');
    expect(stdout).toContain('Sales (consolidated)');
    expect(stdout).toContain('insufficient_storage: Faction storage');
    expect(stdout).not.toContain('spent');
  });

  test('renders an explicit empty faction bulk result state', () => {
    const fixture = structuredClone(factionCreateBuyOrderBulkFixture);
    fixture.details.results = [];
    fixture.details.summary = { total: 0, succeeded: 0, failed: 0 };

    const { stdout } = captureStructuredOutput('faction_create_buy_order', fixture);

    expect(stdout).toContain('0 requested | 0 succeeded | 0 failed');
    expect(stdout).toContain('No order results.');
  });

  test('declines malformed faction bulk core fields to raw fallback', () => {
    const fixture = structuredClone(factionCreateBuyOrderBulkFixture) as Record<string, unknown>;
    const details = fixture.details as Record<string, unknown>;
    const results = details.results as Array<Record<string, unknown>>;
    const firstResult = results[0];
    if (!firstResult) throw new Error('Expected a faction bulk buy fixture result.');
    firstResult.success = 'yes';

    const { stdout } = captureStructuredOutput('faction_create_buy_order', fixture);

    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('=== Faction Buy Orders ===');
  });

  test('declines malformed faction bulk responses with single-order bait to raw fallback', () => {
    const fixture = structuredClone(factionCreateBuyOrderBulkFixture) as Record<string, unknown>;
    const details = fixture.details as Record<string, unknown>;
    const results = details.results as Array<Record<string, unknown>>;
    const firstResult = results[0];
    if (!firstResult) throw new Error('Expected a faction bulk buy fixture result.');
    firstResult.success = 'yes';
    details.order_id = 'single-order-bait';
    details.listing_fee = 1;

    const { stdout } = captureStructuredOutput('faction_create_buy_order', fixture);

    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('=== Faction Buy Orders ===');
    expect(stdout).not.toContain('=== Buy Order Created ===');
  });

  test('formats player bulk sell orders with summary, smuggling, and mixed outcomes', () => {
    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', createSellOrderBulkFixture);
    const headerLine = stdout.split('\n').find((line) => line.includes('Smuggling XP') && line.includes('Level up'));
    const headers = headerLine?.split('|').map((cell) => cell.trim()) ?? [];
    const xpIndex = headers.indexOf('Smuggling XP');
    const levelIndex = headers.indexOf('Level up');
    const cells = (item: string) => {
      const line = stdout.split('\n').find((entry) => entry.includes(item));
      expect(line, item).toBeDefined();
      return line?.split('|').map((cell) => cell.trim()) ?? [];
    };
    const salt = cells('Void Salt');
    const iron = cells('Iron Ore');
    const fuel = cells('Fuel (fuel)');

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sell Orders ===');
    expect(stdout).toContain('3 requested | 2 succeeded | 1 failed');
    expect(stdout).not.toContain('=== Intel ===');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('Mara');
    expect(stdout).not.toContain('Created sell order.');
    expect(stdout).not.toContain('from_cargo');
    expect(stdout).not.toContain('From cargo');
    expect(stdout).not.toContain('From storage');
    expect(stdout).not.toContain('Bucket');
    expect(stdout).not.toContain('Smuggling XP:');
    expect(stdout).not.toContain('Smuggling level up');
    expect(headers).not.toContain('Bucket');
    expect(xpIndex).toBeGreaterThan(0);
    expect(levelIndex).toBeGreaterThan(xpIndex);
    expect(salt).toContain('created');
    expect(salt).toContain('20/0');
    expect(salt).toContain('500 cr');
    expect(salt).toContain('earned 10,000 cr; fee 100 cr');
    expect(salt[xpIndex]).toBe('50');
    expect(salt[levelIndex]).toBe('yes');
    expect(salt).toContain('order-salt-1');
    expect(iron).toContain('fee 2 cr');
    expect(iron).toContain('0/10');
    expect(iron).toContain('order-iron-1');
    expect(iron[xpIndex]).toBe('');
    expect(iron[levelIndex]).toBe('');
    expect(fuel).toContain('failed');
    expect(fuel).toContain('3 cr');
    expect(fuel).toContain('insufficient_items: Not enough Fuel.');
    expect(fuel[xpIndex]).toBe('');
    expect(fuel[levelIndex]).toBe('');
    expect(stdout.indexOf('Void Salt')).toBeLessThan(stdout.indexOf('Iron Ore'));
    expect(stdout.indexOf('Iron Ore')).toBeLessThan(stdout.indexOf('Fuel (fuel)'));
  });

  test('player bulk sell leaves smuggling cells blank when the fields are absent', () => {
    const fixture = structuredClone(createSellOrderBulkFixture);
    const iron = fixture.details.results[1];
    if (!iron) throw new Error('Expected the iron ore bulk sell row.');
    iron.index = 0;
    fixture.details.results = [iron];
    fixture.details.summary = { total: 1, succeeded: 1, failed: 0 };

    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sell Orders ===');
    expect(stdout).toContain('1 requested | 1 succeeded | 0 failed');
    expect(stdout).toContain('Smuggling XP');
    expect(stdout).toContain('Level up');
    expect(stdout).toContain('Iron Ore (ore_iron)');
    expect(stdout).toContain('fee 2 cr');
    expect(stdout).toContain('order-iron-1');
    expect(stdout).toContain('=== Results ===');
    expect(stdout).not.toContain('yes');
    expect(stdout).not.toContain('Smuggling XP:');
    expect(stdout).not.toContain('Smuggling XP: 0');
    expect(stdout).not.toContain('=== Intel ===');
  });

  test('player bulk sell with no result rows prints the summary and no table', () => {
    const fixture = structuredClone(createSellOrderBulkFixture);
    fixture.details.results = [];
    fixture.details.summary = { total: 0, succeeded: 0, failed: 0 };

    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sell Orders ===');
    expect(stdout).toContain('0 requested | 0 succeeded | 0 failed');
    expect(stdout).toContain('No order results.');
    expect(stdout).not.toContain('=== Results ===');
    expect(stdout).not.toContain('=== Intel ===');
  });

  test('declines malformed player bulk sell to raw fallback instead of Intel', () => {
    const fixture = structuredClone(createSellOrderBulkFixture) as Record<string, unknown>;
    const details = fixture.details as Record<string, unknown>;
    const results = details.results as Array<Record<string, unknown>>;
    const firstResult = results[0];
    if (!firstResult) throw new Error('Expected a player bulk sell fixture result.');
    firstResult.success = 'yes';

    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('=== Intel ===');
    expect(stdout).not.toContain('=== Results ===');
    expect(stdout).not.toContain('=== Sell Order Created ===');
    expect(stdout).not.toContain('=== Sell Orders ===');
  });

  test('declines player bulk sell with single-order bait to raw fallback', () => {
    const fixture = structuredClone(createSellOrderBulkFixture) as Record<string, unknown>;
    const details = fixture.details as Record<string, unknown>;
    const results = details.results as Array<Record<string, unknown>>;
    const firstResult = results[0];
    if (!firstResult) throw new Error('Expected a player bulk sell fixture result.');
    firstResult.success = 'yes';
    details.order_id = 'single-order-bait';
    details.listing_fee = 1;

    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('=== Sell Order Created ===');
    expect(stdout).not.toContain('=== Intel ===');
    expect(stdout).not.toContain('=== Sell Orders ===');
  });

  test('player bulk sell --json deep-equals smuggling fields', () => {
    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', createSellOrderBulkFixture, {
      json: true,
    });
    const parsed = JSON.parse(stdout) as {
      details?: {
        results?: Array<Record<string, unknown>>;
      };
    };
    const first = parsed.details?.results?.[0];

    expect(stderr).toBe('');
    expect(parsed).toEqual(createSellOrderBulkFixture);
    expect(first?.smuggling_xp).toBe(50);
    expect(first?.smuggling_level_up).toBe(true);
    expect(first?.from_cargo).toBe(20);
    expect(first?.message).toBe('Created sell order.');
    expect(first?.fills).toEqual([{ quantity: 20, price_each: 500, subtotal: 10000, counterparty: 'Mara' }]);
    expect(stdout).not.toContain('=== Sell Orders ===');
  });

  test('player bulk sell --quiet matches the table and omits the auto-dock banner', () => {
    const fixture = { ...structuredClone(createSellOrderBulkFixture), auto_docked: true };
    const quiet = captureStructuredOutput('market_create_sell_order', fixture, { quiet: true });
    const loud = captureStructuredOutput('market_create_sell_order', fixture);

    expect(quiet.stderr).toBe('');
    expect(loud.stderr).toBe('');
    expect(quiet.stdout).toContain('=== Sell Orders ===');
    expect(quiet.stdout).not.toContain('[AUTO-DOCKED]');
    expect(loud.stdout).toContain('=== Sell Orders ===');
    expect(loud.stdout).toContain('[AUTO-DOCKED] Automatically docked at station (instant / same tick; no extra tick)');
  });

  test('player bulk sell --format text matches the table lines', () => {
    const text = captureStructuredOutput('market_create_sell_order', createSellOrderBulkFixture, { format: 'text' });
    const table = captureStructuredOutput('market_create_sell_order', createSellOrderBulkFixture, { format: 'table' });

    expect(text.stderr).toBe('');
    expect(text.stdout).toBe(table.stdout);
    expect(text.stdout).toContain('=== Sell Orders ===');
    expect(text.stdout).toContain('Smuggling XP');
  });

  test('v2_create_sell_order renders the player bulk sell table', () => {
    const { stdout, stderr } = captureStructuredOutput('v2_market_create_sell_order', createSellOrderBulkFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sell Orders ===');
    expect(stdout).toContain('3 requested | 2 succeeded | 1 failed');
    expect(stdout).not.toContain('=== Intel ===');
  });

  test('faction bulk sell does not gain smuggling columns', () => {
    const fixture = structuredClone(factionCreateSellOrderBulkFixture);
    const row = fixture.details.results[1];
    if (!row) throw new Error('Expected a faction bulk sell fixture result.');
    Object.assign(row, { smuggling_xp: 50, smuggling_level_up: true });

    const { stdout, stderr } = captureStructuredOutput('faction_create_sell_order', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Sell Orders ===');
    expect(stdout).toContain('Sales (consolidated)');
    expect(stdout).not.toContain('Smuggling XP');
    expect(stdout).not.toContain('Level up');
  });

  test('legacy trade-intel results still render as Intel', () => {
    const payload = {
      results: [{ system_id: 'sol', poi_id: 'sol_belt', item_id: 'ore_iron', quantity: 12, confidence: 0.8 }],
    };

    for (const command of ['faction_query_trade_intel', 'some_other_command']) {
      const { stdout, stderr } = captureStructuredOutput(command, payload);

      expect(stderr, command).toBe('');
      expect(stdout, command).toContain('=== Intel ===');
      expect(stdout, command).toContain('ore_iron');
      expect(stdout, command).toContain('12');
      expect(stdout, command).not.toContain('=== Sell Orders ===');
      expect(stdout, command).not.toContain('=== Buy Orders ===');
    }
  });

  test('player bulk sell body is not Intel under faction_query_trade_intel', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_query_trade_intel', createSellOrderBulkFixture);

    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Intel ===');
    expect(stdout).not.toContain('=== Sell Orders ===');
  });

  test('summary-less player bulk sell is not an Intel table', () => {
    const source = structuredClone(createSellOrderBulkFixture);
    const { summary: _summary, ...details } = source.details;
    const fixture = { ...source, details };
    const onCommand = captureStructuredOutput('market_create_sell_order', fixture);
    const onIntel = captureStructuredOutput('faction_query_trade_intel', fixture);

    expect(onCommand.stderr).toBe('');
    expect(onIntel.stderr).toBe('');
    expect(onCommand.stdout).toContain('=== Response ===');
    expect(onCommand.stdout).not.toContain('=== Intel ===');
    expect(onCommand.stdout).not.toContain('=== Sell Orders ===');
    expect(onIntel.stdout).not.toContain('=== Intel ===');
    expect(onIntel.stdout).not.toContain('=== Sell Orders ===');
  });

  test('player bulk sell declines a bigint summary count', () => {
    const fixture = structuredClone(createSellOrderBulkFixture);
    (fixture.details.summary as { total: number | bigint }).total = 3n;

    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('=== Intel ===');
    expect(stdout).not.toContain('=== Sell Orders ===');
  });

  test('player bulk sell formats explicit, zero, and non-integer smuggling XP', () => {
    const { stdout, stderr } = captureStructuredOutput('market_create_sell_order', {
      details: {
        action: 'create_sell_order',
        kind: 'bulk',
        mode: 'bulk',
        summary: { total: 9, succeeded: 9, failed: 0 },
        results: [
          {
            index: 0,
            success: true,
            item: 'Explicit Zero',
            item_id: 'explicit_zero',
            quantity: 1,
            price_each: 1,
            order_id: 'order-zero',
            smuggling_xp: 0,
            smuggling_level_up: false,
          },
          {
            index: 1,
            success: true,
            item: 'Bigint Zero',
            item_id: 'bigint_zero',
            quantity: 1,
            price_each: 1,
            order_id: 'order-bigint-zero',
            smuggling_xp: 0n,
            smuggling_level_up: false,
          },
          {
            index: 2,
            success: true,
            item: 'Float XP',
            item_id: 'float_xp',
            quantity: 1,
            price_each: 1,
            order_id: 'order-float',
            smuggling_xp: 1.5,
          },
          {
            index: 3,
            success: true,
            item: 'Level Only',
            item_id: 'level_only',
            quantity: 1,
            price_each: 1,
            order_id: 'order-level',
            smuggling_level_up: true,
          },
          {
            index: 4,
            success: true,
            item: 'Negative XP',
            item_id: 'negative_xp',
            quantity: 1,
            price_each: 1,
            order_id: 'order-neg',
            smuggling_xp: -40,
          },
          {
            index: 5,
            success: true,
            item: 'Huge XP',
            item_id: 'huge_xp',
            quantity: 1,
            price_each: 1,
            order_id: 'order-huge',
            smuggling_xp: 9007199254740993n,
          },
          {
            index: 6,
            success: true,
            item: 'Null XP',
            item_id: 'null_xp',
            quantity: 1,
            price_each: 1,
            order_id: 'order-null',
            smuggling_xp: null,
            smuggling_level_up: false,
          },
          {
            index: 7,
            success: true,
            item: 'Blank XP',
            item_id: 'blank_xp',
            quantity: 1,
            price_each: 1,
            order_id: 'order-blank',
            smuggling_xp: '',
          },
          {
            index: 8,
            success: true,
            item: 'String Level',
            item_id: 'string_level',
            quantity: 1,
            price_each: 1,
            order_id: 'order-string-level',
            smuggling_level_up: 'yes',
          },
        ],
      },
    });
    const headerLine = stdout.split('\n').find((line) => line.includes('Smuggling XP') && line.includes('Level up'));
    const headers = headerLine?.split('|').map((cell) => cell.trim()) ?? [];
    const xpIndex = headers.indexOf('Smuggling XP');
    const levelIndex = headers.indexOf('Level up');
    const cells = (item: string) => {
      const line = stdout.split('\n').find((entry) => entry.includes(item));
      expect(line, item).toBeDefined();
      return line?.split('|').map((cell) => cell.trim()) ?? [];
    };

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sell Orders ===');
    expect(stdout).not.toContain('Smuggling XP:');
    expect(stdout).not.toContain('Smuggling level up');
    expect(stdout).not.toContain('1.5');
    expect(cells('Explicit Zero')[xpIndex]).toBe('0');
    expect(cells('Explicit Zero')[levelIndex]).toBe('');
    expect(cells('Bigint Zero')[xpIndex]).toBe('0');
    expect(cells('Bigint Zero')[levelIndex]).toBe('');
    expect(cells('Float XP')[xpIndex]).toBe('');
    expect(cells('Level Only')[xpIndex]).toBe('');
    expect(cells('Level Only')[levelIndex]).toBe('yes');
    expect(cells('Negative XP')[xpIndex]).toBe('-40');
    expect(cells('Huge XP')[xpIndex]).toBe(9007199254740993n.toLocaleString());
    expect(cells('Null XP')[xpIndex]).toBe('');
    expect(cells('Null XP')[levelIndex]).toBe('');
    expect(cells('Blank XP')[xpIndex]).toBe('');
    expect(cells('String Level')[levelIndex]).toBe('');
    expect(cells('String Level').join(' ')).not.toContain('yes');
  });

  test('formats player bulk buy orders with spent, escrow, refund, and fee', () => {
    const { stdout, stderr } = captureStructuredOutput('market_create_buy_order', createBuyOrderBulkFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Buy Orders ===');
    expect(stdout).toContain('2 requested | 1 succeeded | 1 failed');
    expect(stdout).toContain('spent 20 cr; escrow 30 cr; refund 0 cr; fee 1 cr');
    expect(stdout).toContain('order-buy-1');
    expect(stdout).toContain('insufficient_credits: Not enough credits.');
    expect(stdout.indexOf('Nickel Ore')).toBeLessThan(stdout.indexOf('Fuel (fuel)'));
    expect(stdout).not.toContain('Intel');
    expect(stdout).not.toContain('Sell Orders');
    expect(stdout).not.toContain('Smuggling');
    expect(stdout).not.toContain('Created buy order.');
    expect(stdout).not.toContain('Bucket');
    expect(stdout).not.toContain('Delivered to storage');
    expect(stdout).not.toContain('Delivered to cargo');
    expect(stdout).not.toContain('Remaining');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('player bulk buy with no result rows prints the summary and no table', () => {
    const fixture = structuredClone(createBuyOrderBulkFixture);
    fixture.details.results = [];
    fixture.details.summary = { total: 0, succeeded: 0, failed: 0 };

    const { stdout, stderr } = captureStructuredOutput('market_create_buy_order', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Buy Orders ===');
    expect(stdout).toContain('0 requested | 0 succeeded | 0 failed');
    expect(stdout).toContain('No order results.');
    expect(stdout).not.toContain('=== Results ===');
    expect(stdout).not.toContain('Intel');
  });

  test('declines malformed player bulk buy to raw fallback instead of Intel', () => {
    const fixture = structuredClone(createBuyOrderBulkFixture) as Record<string, unknown>;
    const details = fixture.details as Record<string, unknown>;
    const results = details.results as Array<Record<string, unknown>>;
    const firstResult = results[0];
    if (!firstResult) throw new Error('Expected a player bulk buy fixture result.');
    firstResult.success = 'yes';

    const { stdout } = captureStructuredOutput('market_create_buy_order', fixture);

    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('=== Intel ===');
    expect(stdout).not.toContain('=== Buy Orders ===');
    expect(stdout).not.toContain('=== Buy Order Created ===');
    expect(stdout).not.toContain('=== Results ===');
  });

  test('declines player bulk buy with single-order bait to raw fallback', () => {
    const fixture = structuredClone(createBuyOrderBulkFixture) as Record<string, unknown>;
    const details = fixture.details as Record<string, unknown>;
    const results = details.results as Array<Record<string, unknown>>;
    const firstResult = results[0];
    if (!firstResult) throw new Error('Expected a player bulk buy fixture result.');
    firstResult.success = 'yes';
    details.order_id = 'single-order-bait';
    details.listing_fee = 1;

    const { stdout } = captureStructuredOutput('market_create_buy_order', fixture);

    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('=== Intel ===');
    expect(stdout).not.toContain('=== Buy Orders ===');
    expect(stdout).not.toContain('=== Buy Order Created ===');
  });

  test('player bulk buy --json deep-equals the body and keeps remaining_escrowed', () => {
    const { stdout, stderr } = captureStructuredOutput('market_create_buy_order', createBuyOrderBulkFixture, {
      json: true,
    });
    const parsed = JSON.parse(stdout) as {
      details: { results: Array<{ remaining_escrowed?: number; message?: string; escrow_refunded?: number }> };
    };

    expect(stderr).toBe('');
    expect(parsed).toEqual(createBuyOrderBulkFixture);
    expect(parsed.details.results[0]?.remaining_escrowed).toBe(30);
    expect(parsed.details.results[0]?.message).toBe('Created buy order.');
    expect(parsed.details.results[0]?.escrow_refunded).toBe(0);
    expect(stdout).not.toContain('=== Buy Orders ===');
  });

  test('player bulk buy --quiet matches the table and omits the auto-dock banner', () => {
    const fixture = { ...structuredClone(createBuyOrderBulkFixture), auto_docked: true };
    const quiet = captureStructuredOutput('market_create_buy_order', fixture, { quiet: true });
    const loud = captureStructuredOutput('market_create_buy_order', fixture);

    expect(quiet.stderr).toBe('');
    expect(loud.stderr).toBe('');
    expect(quiet.stdout).toContain('=== Buy Orders ===');
    expect(quiet.stdout).toContain('spent 20 cr; escrow 30 cr; refund 0 cr; fee 1 cr');
    expect(quiet.stdout).not.toContain('[AUTO-DOCKED]');
    expect(loud.stdout).toContain('=== Buy Orders ===');
    expect(loud.stdout).toContain('spent 20 cr; escrow 30 cr; refund 0 cr; fee 1 cr');
    expect(loud.stdout).toContain('[AUTO-DOCKED]');
  });

  test('player bulk buy ignores injected smuggling fields', () => {
    const fixture = structuredClone(createBuyOrderBulkFixture);
    const firstResult = fixture.details.results[0] as Record<string, unknown> | undefined;
    if (!firstResult) throw new Error('Expected a player bulk buy fixture result.');
    firstResult.smuggling_xp = 50;
    firstResult.smuggling_level_up = true;

    const { stdout, stderr } = captureStructuredOutput('market_create_buy_order', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Buy Orders ===');
    expect(stdout).toContain('25');
    expect(stdout).not.toContain('Smuggling XP');
    expect(stdout).not.toContain('Level up');
    expect(stdout).not.toContain('50');
  });

  test('faction bulk buy does not gain smuggling columns', () => {
    const fixture = structuredClone(factionCreateBuyOrderBulkFixture);
    const firstResult = fixture.details.results[0] as Record<string, unknown> | undefined;
    if (!firstResult) throw new Error('Expected a faction bulk buy fixture result.');
    firstResult.smuggling_xp = 50;
    firstResult.smuggling_level_up = true;

    const { stdout, stderr } = captureStructuredOutput('faction_create_buy_order', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Buy Orders ===');
    expect(stdout).toContain('spent 0 cr; escrow 50 cr; refund 0 cr; fee 1 cr');
    expect(stdout).not.toContain('Smuggling');
  });

  test('v2_create_buy_order renders the player bulk buy table', () => {
    const { stdout, stderr } = captureStructuredOutput('v2_market_create_buy_order', createBuyOrderBulkFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Buy Orders ===');
    expect(stdout).not.toContain('=== Intel ===');
  });

  test('player bulk buy body is not Intel under faction_query_trade_intel', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_query_trade_intel', createBuyOrderBulkFixture);

    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Intel ===');
    expect(stdout).not.toContain('=== Buy Orders ===');
  });

  test('formats analyze_market insights as a table instead of a scalar dump', () => {
    const { stdout, stderr } = captureStructuredOutput('market_analyze', analyzeMarketFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Market Analysis: Earth Station ===');
    expect(stdout).toContain('Trading skill: 4');
    expect(stdout).toContain('Top insights at Earth Station');
    expect(stdout).toContain('Buy here, sell at Mars');
    expect(stdout).toContain('Station is buying fuel above regional average');
    expect(stdout).toContain('arbitrage');
    expect(stdout).toContain('iron_ore');
    expect(stdout).not.toContain('Insights: 2 item(s)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats empty analyze_market insights as (None)', () => {
    const { stdout, stderr } = captureStructuredOutput('market_analyze', emptyAnalyzeMarketFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Market Analysis: Earth Station ===');
    expect(stdout).toContain('=== Insights ===');
    expect(stdout).toContain('(None)');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('Insights: 0 item(s)');
  });

  test.each([
    ['string insights', { ...analyzeMarketFixture, insights: 'not-an-array' }],
    ['numeric insight rows', { ...analyzeMarketFixture, insights: [1, 2] }],
  ])('declines malformed analyze_market %s to raw fallback', (_label, fixture) => {
    const { stdout, stderr } = captureStructuredOutput('market_analyze', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Response ===');
    expect(stdout).not.toContain('=== Market Analysis');
  });

  test('analyze_market --json equals the fixture object', () => {
    const { stdout, stderr } = captureStructuredOutput('market_analyze', analyzeMarketFixture, { json: true });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual(analyzeMarketFixture);
  });

  test('analyze_market keeps server insight order when priorities are unsorted', () => {
    const { stdout, stderr } = captureStructuredOutput('market_analyze', {
      ...analyzeMarketFixture,
      insights: [
        {
          category: 'demand',
          item: 'Fuel Cell',
          item_id: 'fuel_cell',
          message: 'Later priority first',
          priority: 5,
        },
        {
          category: 'arbitrage',
          item: 'Iron Ore',
          item_id: 'iron_ore',
          message: 'Earlier priority second',
          priority: 1,
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout.indexOf('Later priority first')).toBeLessThan(stdout.indexOf('Earlier priority second'));
    expect(stdout).not.toContain('Insights: 2 item(s)');
  });

  test('analyze_market auto_docked uses the envelope banner, not a table field', () => {
    const { stdout, stderr } = captureStructuredOutput('market_analyze', {
      ...analyzeMarketFixture,
      auto_docked: true,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('[AUTO-DOCKED]');
    expect(stdout).toContain('=== Market Analysis: Earth Station ===');
    expect(stdout).not.toContain('Auto Docked:');
    expect(stdout).not.toContain('Auto-docked:');
  });

  test('analyze_market omits skill and uses a generic title when header fields are absent', () => {
    const { stdout, stderr } = captureStructuredOutput('market_analyze', {
      insights: analyzeMarketFixture.insights,
      message: '',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Market Analysis ===');
    expect(stdout).not.toContain('=== Market Analysis:');
    expect(stdout).not.toContain('Trading skill:');
    expect(stdout).toContain('Buy here, sell at Mars');
  });

  test.each([
    [
      'buy',
      {
        action: 'buy',
        item: 'Liquid Hydrogen',
        item_id: 'liquid_hydrogen',
        quantity: 1,
        total_cost: 25,
        unfilled: 0,
        fills: [{ quantity: 1, price_each: 25, subtotal: 25, source: 'player', counterparty: 'AetherWraith' }],
      },
      'Instant fills: 1 (spent: 25 cr) from AetherWraith',
    ],
    [
      'sell',
      {
        action: 'sell',
        item: 'Liquid Hydrogen',
        item_id: 'liquid_hydrogen',
        quantity_sold: 1,
        total_earned: 25,
        unsold: 0,
        fills: [{ quantity: 1, price_each: 25, subtotal: 25, source: 'player', counterparty: 'AetherWraith' }],
      },
      'Instant fills: 1 (earned: 25 cr) from AetherWraith',
    ],
    [
      'market_create_buy_order',
      {
        action: 'create_buy_order',
        item: 'Liquid Hydrogen',
        item_id: 'liquid_hydrogen',
        quantity: 1,
        price_each: 25,
        quantity_filled: 1,
        quantity_listed: 0,
        total_spent: 25,
        listing_fee: 1,
        order_id: 'order-buy-fill',
        fills: [{ quantity: 1, price_each: 25, subtotal: 25, source: 'player', counterparty: 'AetherWraith' }],
      },
      'Instant fills: 1 (spent: 25 cr) from AetherWraith',
    ],
    [
      'market_create_sell_order',
      {
        action: 'create_sell_order',
        item: 'Liquid Hydrogen',
        item_id: 'liquid_hydrogen',
        quantity: 1,
        price_each: 25,
        quantity_filled: 1,
        quantity_listed: 0,
        total_earned: 25,
        listing_fee: 1,
        order_id: 'order-sell-fill',
        fills: [{ quantity: 1, price_each: 25, subtotal: 25, source: 'player', counterparty: 'AetherWraith' }],
      },
      'Instant fills: 1 (earned: 25 cr) from AetherWraith',
    ],
    [
      'faction_create_buy_order',
      {
        action: 'create_buy_order',
        item: 'Liquid Hydrogen',
        item_id: 'liquid_hydrogen',
        quantity: 1,
        price_each: 25,
        quantity_filled: 1,
        quantity_listed: 0,
        total_spent: 25,
        listing_fee: 1,
        order_id: 'faction-buy-fill',
        fills: [{ quantity: 1, price_each: 25, subtotal: 25, source: 'player', counterparty: 'AetherWraith' }],
      },
      'Instant fills: 1 (spent: 25 cr) from AetherWraith',
    ],
    [
      'faction_create_sell_order',
      {
        action: 'create_sell_order',
        item: 'Liquid Hydrogen',
        item_id: 'liquid_hydrogen',
        quantity: 1,
        price_each: 25,
        quantity_filled: 1,
        quantity_listed: 0,
        total_earned: 25,
        listing_fee: 1,
        order_id: 'faction-sell-fill',
        fills: [{ quantity: 1, price_each: 25, subtotal: 25, source: 'player', counterparty: 'AetherWraith' }],
      },
      'Instant fills: 1 (earned: 25 cr) from AetherWraith',
    ],
  ] as const)('formats %s fill counterparties', (command, fixture, expectedFillLine) => {
    const { stdout, stderr } = captureStructuredOutput(command, fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain(expectedFillLine);
    expect(stdout).not.toContain('=== Response ===');
  });

  test('keeps fill counterparty reachable in structured details output', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'buy',
      {
        details: {
          action: 'buy',
          item: 'Liquid Hydrogen',
          item_id: 'liquid_hydrogen',
          quantity: 1,
          total_cost: 25,
          unfilled: 0,
          fills: [{ quantity: 1, price_each: 25, subtotal: 25, source: 'player', counterparty: 'AetherWraith' }],
        },
      },
      { format: 'json', jq: '.details.fills[0].counterparty' },
    );

    expect(stderr).toBe('');
    expect(stdout).toBe('"AetherWraith"');
  });

  test('formats direct sell fills and auto-listed leftovers', () => {
    const { stdout, stderr } = captureStructuredOutput('sell', {
      action: 'sell',
      item: 'Iron Ore',
      item_id: 'iron_ore',
      quantity_sold: 6,
      total_earned: 90,
      unsold: 4,
      fills: [
        { quantity: 5, price_each: 15, subtotal: 75, source: 'station' },
        { quantity: 1, price_each: 15, subtotal: 15, source: 'player' },
      ],
      auto_listed: {
        order_id: 'auto-sell-1',
        quantity: 4,
        price_each: 20,
        listing_fee: 2,
      },
      level_up: false,
      message: 'Sold items.',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sell Complete ===');
    expect(stdout).toContain('Item: Iron Ore (iron_ore)');
    expect(stdout).toContain('Sold: 6');
    expect(stdout).toContain('Instant fills: 6 (earned: 90 cr)');
    expect(stdout).toContain('Unsold: 4');
    expect(stdout).toContain('Auto-listed: 4 @ 20 cr');
    expect(stdout).toContain('Listing fee: 2 cr');
    expect(stdout).toContain('Order ID: auto-sell-1');
    expect(stdout).not.toContain('From cargo');
    expect(stdout).not.toContain('From storage');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats v0.372 post-action sell envelopes from nested details', () => {
    const { stdout, stderr } = captureStructuredOutput('sell', {
      details: {
        action: 'sell',
        item: 'Iron Ore',
        item_id: 'iron_ore',
        quantity_sold: 6,
        total_earned: 90,
        unsold: 0,
        fills: [{ quantity: 6, price_each: 15, subtotal: 90, source: 'station' }],
      },
      ship: { cargo_used: 4, cargo_capacity: 50 },
      cargo: { items: [{ item_id: 'copper_ore', quantity: 4 }] },
      location: { system_id: 'sol', system_name: 'Sol', poi_id: 'sol_earth', poi_name: 'Earth' },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sell Complete ===');
    expect(stdout).toContain('Item: Iron Ore (iron_ore)');
    expect(stdout).toContain('Instant fills: 6 (earned: 90 cr)');
    expect(stdout).not.toContain('From cargo');
    expect(stdout).not.toContain('From storage');
    expect(stdout).not.toContain('=== Location ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats v0.372 post-action jump envelopes from nested details', () => {
    const { stdout, stderr } = captureStructuredOutput('jump', {
      details: {
        action: 'jump',
        message: 'Jumped to Alpha Centauri.',
        fuel_now: 72,
        fuel_max: 100,
        system_id: 'alpha_centauri',
        system_name: 'Alpha Centauri',
        poi_id: 'alpha_beacon',
        poi: 'Beacon',
        online_players: [],
        online_players_count: 0,
      },
      ship: { fuel: 72, max_fuel: 100 },
      cargo: { items: [] },
      location: {
        system_id: 'alpha_centauri',
        system_name: 'Alpha Centauri',
        poi_id: 'alpha_beacon',
        poi_name: 'Beacon',
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Arrived at Beacon');
    expect(stdout).toContain('(No other players here)');
    expect(stdout).not.toContain('=== Location ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats post-action accept mission envelopes from returned mission state', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_accept', acceptMissionPostActionFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Active Missions ===');
    expect(stdout).toContain('mission-delivery-1');
    expect(stdout).toContain('Food Delivery (mission-delivery-1): Deliver Food Rations to the contract issuer.');
    expect(stdout).toContain('missions 1/5');
    expect(stdout.indexOf('Food Delivery (mission-delivery-1):')).toBeLessThan(stdout.indexOf('missions 1/5'));
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats post-action abandon mission envelopes from returned mission state', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_abandon', abandonMissionPostActionFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Active Missions ===');
    expect(stdout).toContain('mission-survey-2');
    expect(stdout).toContain('Survey Run (mission-survey-2): Chart the listed survey systems.');
    expect(stdout).toContain('missions 1/5');
    expect(stdout.indexOf('Survey Run (mission-survey-2):')).toBeLessThan(stdout.indexOf('missions 1/5'));
    expect(stdout).not.toContain('mission-delivery-1');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission formats reward envelope without active-missions re-list', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-delivery-1',
        title: 'Food Delivery',
        credits_earned: 2500,
        message: 'Mission complete. Rewards claimed.',
        items_received: { food_rations: 5, repair_patch: 1 },
        reputation_changes: { solarian: 3, pirate_voss: -1, voidborn: 0 },
        skill_xp_gained: { piloting: 25, hauling: 10 },
        chain_next: 'mission-refinery-check',
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Mission Complete: Food Delivery ===');
    expect(stdout).toContain('ID: mission-delivery-1');
    expect(stdout).toContain('Credits earned: 2,500');
    expect(stdout).not.toContain('promised');
    expect(stdout).not.toContain('shortfall');
    expect(stdout).toContain('Items received: food_rations x5, repair_patch x1');
    expect(stdout).toContain('Reputation changes: solarian +3, pirate_voss -1, voidborn 0');
    expect(stdout).toContain('Skill XP: piloting +25, hauling +10');
    expect(stdout).not.toContain('Piloting XP:');
    expect(stdout.indexOf('Items received:')).toBeLessThan(stdout.indexOf('Reputation changes:'));
    expect(stdout.indexOf('Reputation changes:')).toBeLessThan(stdout.indexOf('Skill XP:'));
    expect(stdout).toContain('Next: mission-refinery-check');
    expect(stdout).toContain('Mission complete. Rewards claimed.');
    expect(stdout).not.toContain('=== Active Missions ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission formats community partial reward fields when present', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-community-1',
        title: 'Community Ore Drive',
        credits_earned: 100,
        message: 'Contribution recorded.',
        community_percent: 12.5,
        community_progress: { ore_iron: '90/720' },
        community_contributed: { ore_iron: 40 },
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Mission Complete: Community Ore Drive ===');
    expect(stdout).toContain('Credits earned: 100');
    expect(stdout).not.toContain('promised');
    expect(stdout).not.toContain('shortfall');
    expect(stdout).toContain('Community: 12.5% (ore_iron: 90/720; contributed ore_iron x40)');
    expect(stdout).toContain('Contribution recorded.');
    expect(stdout).not.toContain('Reputation changes:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission omits empty reputation changes', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-no-reputation',
        title: 'Routine Delivery',
        credits_earned: 100,
        message: 'Mission complete.',
        reputation_changes: {},
      },
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('Reputation changes:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission shows promised and shortfall when the treasury underpays', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-empire-1',
        title: 'Empire Escort',
        credits_earned: 1000,
        credits_promised: 2500,
        credits_shortfall: 1500,
        message:
          'Mission complete. Empire treasury could not cover the full reward; you were paid 1000 of 2500 credits.',
        items_received: { repair_patch: 1 },
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Credits earned: 1,000 of 2,500 promised (shortfall 1,500)');
    expect(stdout).toContain(
      'Mission complete. Empire treasury could not cover the full reward; you were paid 1000 of 2500 credits.',
    );
    expect(stdout).toContain('Items received: repair_patch x1');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission keeps zero earned visible with promised and shortfall', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-zero-pay',
        title: 'Empty Treasury',
        credits_earned: 0,
        credits_promised: 2500,
        credits_shortfall: 2500,
        message: 'Mission complete. Empire treasury paid nothing.',
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Credits earned: 0 of 2,500 promised (shortfall 2,500)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission appends only finite promised without shortfall', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-promised-only',
        title: 'Partial Fields',
        credits_earned: 1000,
        credits_promised: 2500,
        message: 'Mission complete.',
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Credits earned: 1,000 of 2,500 promised');
    expect(stdout).not.toContain('shortfall');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission appends only finite shortfall without promised', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-shortfall-only',
        title: 'Partial Fields',
        credits_earned: 1000,
        credits_shortfall: 1500,
        message: 'Mission complete.',
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Credits earned: 1,000 (shortfall 1,500)');
    expect(stdout).not.toContain('promised');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission shows finite shortfall of zero', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-zero-shortfall',
        title: 'Exact Pay',
        credits_earned: 2500,
        credits_promised: 2500,
        credits_shortfall: 0,
        message: 'Mission complete.',
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Credits earned: 2,500 of 2,500 promised (shortfall 0)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission ignores malformed promised and shortfall values', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-malformed-credits',
        title: 'Malformed Credits',
        credits_earned: 1000,
        credits_promised: { n: 1 },
        credits_shortfall: '1500',
        message: 'Mission complete.',
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Credits earned: 1,000');
    expect(stdout).not.toContain('promised');
    expect(stdout).not.toContain('shortfall');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission ignores NaN and Infinity promised and shortfall', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-nan-credits',
        title: 'Non-finite Credits',
        credits_earned: 1000,
        credits_promised: Number.NaN,
        credits_shortfall: Number.POSITIVE_INFINITY,
        message: 'Mission complete.',
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Credits earned: 1,000');
    expect(stdout).not.toContain('promised');
    expect(stdout).not.toContain('shortfall');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('Infinity');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission omits credits line when earned is missing', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-no-earned',
        title: 'No Earned',
        credits_promised: 2500,
        credits_shortfall: 1500,
        message: 'Mission complete without a recorded payout.',
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Mission Complete: No Earned ===');
    expect(stdout).toContain('ID: mission-no-earned');
    expect(stdout).toContain('Mission complete without a recorded payout.');
    expect(stdout).not.toContain('Credits earned:');
    expect(stdout).not.toContain('promised');
    expect(stdout).not.toContain('shortfall');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('jump envelope V2Missions prints Active Missions after arrival', () => {
    const { stdout, stderr } = captureStructuredOutput('jump', {
      ...jumpFixture,
      missions: jumpSurveyMissionsEnvelope,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Arrived at Procyon A');
    expect(stdout).toContain('=== Active Missions ===');
    expect(stdout).toContain('Local Sector Survey');
    expect(stdout).toContain('2/3');
    expect(stdout.indexOf('Arrived at Procyon A')).toBeLessThan(stdout.indexOf('=== Active Missions ==='));
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout).not.toContain('=== Response ===');
  });

  test('jump without missions omits Active Missions', () => {
    const { stdout, stderr } = captureStructuredOutput('jump', jumpFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Arrived at Procyon A');
    expect(stdout).toContain('offline collapsed 0');
    expect(stdout).not.toContain('=== Active Missions ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('jump empty active missions still prints (None)', () => {
    const withCapacity = captureStructuredOutput('jump', {
      ...jumpFixture,
      missions: { active: [], max_missions: 5 },
    });
    const withoutCapacity = captureStructuredOutput('jump', {
      ...jumpFixture,
      missions: { active: [] },
    });

    expect(withCapacity.stderr).toBe('');
    expect(withoutCapacity.stderr).toBe('');
    expect(withCapacity.stdout).toContain('Arrived at Procyon A');
    expect(withCapacity.stdout).toContain('=== Active Missions ===');
    expect(withCapacity.stdout).toContain('(None)');
    expect(withCapacity.stdout).toContain('missions 0/5');
    expect(withoutCapacity.stdout).toContain('=== Active Missions ===');
    expect(withoutCapacity.stdout).toContain('(None)');
    expect(withoutCapacity.stdout).not.toContain('missions 0/');
    expect(withCapacity.stdout).not.toContain('=== Response ===');
  });

  test('jump malformed missions object does not dump [object Object]', () => {
    const { stdout, stderr } = captureStructuredOutput('jump', {
      ...jumpFixture,
      missions: { title: 'x' },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Arrived at Procyon A');
    expect(stdout).not.toContain('=== Active Missions ===');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('jump board-style missions array does not print Active Missions', () => {
    const { stdout, stderr } = captureStructuredOutput('jump', {
      ...jumpFixture,
      missions: [{ title: 'Board listing' }],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Arrived at Procyon A');
    expect(stdout).not.toContain('=== Active Missions ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test('travel envelope V2Missions does not print Active Missions', () => {
    const { stdout, stderr } = captureStructuredOutput('travel', {
      ...arrivalFixture,
      missions: jumpSurveyMissionsEnvelope,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Arrived at Earth');
    expect(stdout).toContain('offline collapsed 0');
    expect(stdout).not.toContain('=== Active Missions ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('accept_mission envelope prints one Active Missions table and no cargo hold', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_accept', acceptMissionPostActionFixture);

    expect(stderr).toBe('');
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout).not.toContain('=== Cargo ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('abandon_mission envelope prints one Active Missions table', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_abandon', abandonMissionPostActionFixture);

    expect(stderr).toBe('');
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout).not.toContain('=== Cargo ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('faction_list_missions and get_missions keep board tables without Active Missions', () => {
    const faction = captureStructuredOutput('faction_list_missions', factionListMissionsFixture);
    const board = captureStructuredOutput('mission_list', missionsFixture);

    expect(faction.stderr).toBe('');
    expect(board.stderr).toBe('');
    expect(faction.stdout).toContain('=== Faction Missions ===');
    expect(board.stdout).toContain('=== Missions ===');
    expect(faction.stdout).not.toContain('=== Active Missions ===');
    expect(board.stdout).not.toContain('=== Active Missions ===');
  });

  test('get_status with V2Missions omits the Active Missions appendix', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', {
      ...getStatusFixture,
      missions: jumpSurveyMissionsEnvelope,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Standings:');
    expect(stdout).not.toContain('=== Active Missions ===');
  });

  test('get_state with V2Missions prints one Active Missions table', () => {
    const { stdout, stderr } = captureStructuredOutput('get_state', {
      ...getStatusFixture,
      missions: jumpSurveyMissionsEnvelope,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Standings:');
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout).not.toContain('=== Response ===');
  });

  test('scrap_wreck envelope cargo does not print a cargo hold', () => {
    const { stdout, stderr } = captureStructuredOutput('wreck_scrap', scrapWreckFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Wreck Scrapped ===');
    expect(stdout).not.toContain('=== Cargo ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('faction_create_buy_order bulk envelope does not print cargo hold stats', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_create_buy_order', factionCreateBuyOrderBulkFixture);

    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Cargo ===');
    expect(stdout).not.toContain('Used: 0/500');
    expect(stdout).not.toContain('=== Active Missions ===');
  });

  test('buy and sell envelope cargo arrays do not print a cargo hold', () => {
    const cargo = [{ item_id: 'fuel_cell', item_name: 'Fuel Cell', quantity: 7, size: 1 }];
    const buy = captureStructuredOutput('buy', { ...buyFixture, cargo });
    const sell = captureStructuredOutput('sell', { ...sellFixture, cargo });

    expect(buy.stderr).toBe('');
    expect(sell.stderr).toBe('');
    expect(buy.stdout).toContain('=== Buy Complete ===');
    expect(sell.stdout).toContain('=== Sell Complete ===');
    expect(sell.stdout).toContain('From cargo: 5');
    expect(sell.stdout).toContain('From storage: 1');
    expect(buy.stdout).not.toContain('=== Cargo ===');
    expect(sell.stdout).not.toContain('=== Cargo ===');
  });

  test('complete_mission remaining V2Missions prints after Mission Complete', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      ...completeMissionFixture,
      missions: {
        active: [
          {
            mission_id: 'mission-survey-2',
            title: 'Survey Run',
            type: 'survey',
          },
        ],
        max_missions: 5,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Mission Complete: Food Delivery ===');
    expect(stdout).toContain('=== Active Missions ===');
    expect(stdout).toContain('Survey Run');
    expect(stdout.indexOf('=== Mission Complete: Food Delivery ===')).toBeLessThan(
      stdout.indexOf('=== Active Missions ==='),
    );
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout).not.toContain('=== Response ===');
  });

  test('mine envelope V2Missions prints yield then one Active Missions table', () => {
    const { stdout, stderr } = captureStructuredOutput('mine', {
      ...mineYieldFixture,
      missions: jumpSurveyMissionsEnvelope,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Mine ===');
    expect(stdout).toContain('Mined 42 Iron Ore');
    expect(stdout).toContain('=== Active Missions ===');
    expect(stdout.indexOf('=== Mine ===')).toBeLessThan(stdout.indexOf('=== Active Missions ==='));
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout).not.toContain('=== Response ===');
  });

  const partialCargoStorageMissions = {
    active: [
      {
        mission_id: 'mission-delivery-partial',
        title: 'Food Delivery',
        type: 'delivery',
        objectives: [
          {
            description: 'Deliver Food Rations',
            current: 2,
            required: 5,
            in_cargo: 2,
            in_storage: 3,
          },
        ],
        rewards: {},
      },
    ],
    max_missions: 5,
  };

  function cargoStorageCommandBody(command: string, missions?: unknown): Record<string, unknown> {
    const normalized = command.replaceAll(' ', '_');
    const details =
      normalized === 'craft' || normalized === 'recycle'
        ? {
            action: normalized,
            job_id: `${normalized}-job-1`,
            recipe: 'Build Power Cell',
            runs: 1,
            message: 'Queued.',
          }
        : {
            action: normalized === 'storage_loot' ? 'loot_wreck' : normalized,
            item_id: 'ore_iron',
            quantity: 12,
          };
    const body: Record<string, unknown> = { details };
    if (missions !== undefined) body.missions = missions;
    return body;
  }

  const cargoStorageMissionCommands = [
    'storage_deposit',
    'storage deposit',
    'storage_withdraw',
    'storage withdraw',
    'storage_loot',
    'storage loot',
    'wreck_loot',
    'wreck loot',
    'craft',
    'recycle',
    'jettison',
    'storage_jettison',
    'storage jettison',
    'use_item',
    'install_mod',
    'uninstall_mod',
  ];

  test.each(
    cargoStorageMissionCommands,
  )('%s prints one Active Missions table when envelope missions is present', (command) => {
    const { stdout, stderr } = captureStructuredOutput(
      command,
      cargoStorageCommandBody(command, partialCargoStorageMissions),
    );
    const normalized = command.replaceAll(' ', '_');
    const marker = normalized === 'craft' || normalized === 'recycle' ? 'Build Power Cell' : 'Item Id: ore_iron';

    expect(stderr).toBe('');
    expect(stdout).toContain(marker);
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout).toContain('Food Delivery');
    expect(stdout).toContain('Deliver Food Rations 2/5 cargo:2 storage:3');
    expect(stdout.indexOf(marker)).toBeLessThan(stdout.indexOf('=== Active Missions ==='));
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test.each([
    ['missing', undefined],
    ['malformed', { title: 'x' }],
    ['board-array', [{ title: 'Board listing' }]],
  ] as const)('cargo and storage commands omit Active Missions for %s missions', (_label, missions) => {
    for (const command of cargoStorageMissionCommands) {
      const { stdout, stderr } = captureStructuredOutput(command, cargoStorageCommandBody(command, missions));

      expect(stderr, command).toBe('');
      expect(stdout, command).not.toContain('=== Active Missions ===');
      expect(stdout, command).not.toContain('=== Response ===');
      expect(stdout, command).not.toContain('[object Object]');
    }
  });

  test('storage deposit empty active missions still prints (None)', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'storage deposit',
      cargoStorageCommandBody('storage deposit', { active: [], max_missions: 5 }),
    );

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Storage Deposit ===');
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout).toContain('(None)');
    expect(stdout).toContain('missions 0/5');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('storage deposit prints the body and dock line before one Active Missions table', () => {
    const { stdout, stderr } = captureStructuredOutput('storage deposit', {
      ...storageDepositAutoDockedFixture,
      missions: partialCargoStorageMissions,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Deposit Items ===');
    expect(stdout).toContain('Docked at: Earth Station (earth_station)');
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout).toContain('Deliver Food Rations 2/5 cargo:2 storage:3');
    expect(stdout.indexOf('=== Deposit Items ===')).toBeLessThan(stdout.indexOf('Docked at:'));
    expect(stdout.indexOf('Docked at:')).toBeLessThan(stdout.indexOf('=== Active Missions ==='));
    expect(stdout).not.toContain('=== Response ===');
  });

  test('craft missions nested only in details does not print Active Missions', () => {
    const { stdout, stderr } = captureStructuredOutput('craft', {
      details: {
        action: 'craft',
        job_id: 'craft-job-1',
        recipe: 'Build Power Cell',
        missions: partialCargoStorageMissions,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Build Power Cell');
    expect(stdout).not.toContain('=== Active Missions ===');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test.each([
    ['storage view', { ...storageFixture, missions: partialCargoStorageMissions }, '=== Storage'],
    ['storage_view', { ...storageFixture, missions: partialCargoStorageMissions }, '=== Storage'],
    ['get_status', { ...getStatusFixture, missions: partialCargoStorageMissions }, 'Standings:'],
    ['travel', { ...arrivalFixture, missions: partialCargoStorageMissions }, 'Arrived at Earth'],
    [
      'faction_deposit_credits',
      {
        details: { action: 'deposit_credits', item_id: 'credits', quantity: 100 },
        missions: partialCargoStorageMissions,
      },
      'Item Id: credits',
    ],
    [
      'faction deposit_credits',
      {
        details: { action: 'deposit_credits', item_id: 'credits', quantity: 100 },
        missions: partialCargoStorageMissions,
      },
      'Item Id: credits',
    ],
    [
      'faction_withdraw_credits',
      {
        details: { action: 'withdraw_credits', item_id: 'credits', quantity: 40 },
        missions: partialCargoStorageMissions,
      },
      'Item Id: credits',
    ],
    [
      'faction withdraw_credits',
      {
        details: { action: 'withdraw_credits', item_id: 'credits', quantity: 40 },
        missions: partialCargoStorageMissions,
      },
      'Item Id: credits',
    ],
    [
      'attack',
      {
        details: {
          action: 'attack',
          kind: 'npc',
          target: 'creature-ember-1',
          target_name: 'Belt-Grazer',
        },
        missions: partialCargoStorageMissions,
      },
      '=== Attack ===',
    ],
    [
      'hunt',
      {
        details: {
          action: 'attack',
          kind: 'npc',
          target: 'creature-ember-1',
          target_name: 'Belt-Grazer',
        },
        missions: partialCargoStorageMissions,
      },
      '=== Hunt ===',
    ],
  ] as const)('%s omits Active Missions when envelope missions is present', (command, fixture, marker) => {
    const { stdout, stderr } = captureStructuredOutput(command, fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain(marker);
    expect(stdout).not.toContain('=== Active Missions ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_state prints one Active Missions table when envelope missions is present', () => {
    const { stdout, stderr } = captureStructuredOutput('get_state', {
      ...getStatusFixture,
      missions: partialCargoStorageMissions,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Standings:');
    expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(stdout).toContain('Food Delivery');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('storage deposit envelope missions stays pass-through for json, yaml, structured, and compact, and prints on format text', () => {
    const body = cargoStorageCommandBody('storage_deposit', partialCargoStorageMissions);
    const json = captureStructuredOutput('storage_deposit', body, { json: true });
    const yaml = captureStructuredOutput('storage_deposit', body, { format: 'yaml' });
    const structured = captureStructuredOutput('storage_deposit', body, { structured: true });
    const compact = captureStructuredOutput('storage_deposit', body, { compact: true });
    const text = captureStructuredOutput('storage_deposit', body, { format: 'text' });

    expect(json.stderr).toBe('');
    expect(yaml.stderr).toBe('');
    expect(structured.stderr).toBe('');
    expect(compact.stderr).toBe('');
    expect(text.stderr).toBe('');
    expect(JSON.parse(json.stdout)).toEqual(body);
    expect(JSON.parse(structured.stdout)).toEqual(body);
    expect(JSON.parse(compact.stdout)).toEqual(body);
    expect(json.stdout).not.toContain('=== Active Missions ===');
    expect(yaml.stdout).toContain('missions:');
    expect(yaml.stdout).not.toContain('=== Active Missions ===');
    expect(structured.stdout).not.toContain('=== Active Missions ===');
    expect(compact.stdout).not.toContain('=== Active Missions ===');
    expect(text.stdout.split('=== Active Missions ===').length - 1).toBe(1);
    expect(text.stdout).toContain('Deliver Food Rations 2/5 cargo:2 storage:3');
    expect(text.stdout).not.toContain('=== Response ===');
  });

  test.each([
    [
      'travel',
      {
        details: {
          action: 'travel',
          poi_id: 'sol_earth',
          poi: 'Earth',
          online_players: [],
          online_players_count: 0,
          online_players_truncated: false,
          offline_collapsed: 0,
          message: 'Arrived.',
        },
        ship: { fuel: 92, max_fuel: 100 },
        location: { system_id: 'sol', system_name: 'Sol', poi_id: 'sol_earth', poi_name: 'Earth' },
      },
      'Arrived at Earth',
    ],
    [
      'reload',
      {
        details: {
          action: 'reload',
          weapon_id: 'weapon-1',
          weapon_name: 'Pulse Laser',
          ammo_id: 'ammo-cell',
          ammo_name: 'Laser Cell',
          current_ammo: 8,
          magazine_size: 8,
        },
        cargo: [{ item_id: 'ammo-cell', item_name: 'Laser Cell', quantity: 2 }],
        ship: { fuel: 92, max_fuel: 100 },
      },
      '=== Reloaded ===',
    ],
    [
      'wreck_tow',
      {
        details: {
          action: 'tow_wreck',
          wreck_id: 'wreck-1',
          message: 'Tow line attached.',
          insured: false,
          cargo_count: 2,
          module_count: 1,
          salvage_value: 1250,
          ship_class: 'skiff',
          speed_penalty: '25%',
        },
        ship: { fuel: 92, max_fuel: 100 },
        location: { system_id: 'sol', system_name: 'Sol', poi_id: 'sol_belt', poi_name: 'Belt' },
      },
      'Wreck Id: wreck-1',
    ],
    [
      'wreck_release',
      {
        details: {
          action: 'release_tow',
          wreck_id: 'wreck-1',
          message: 'Tow released.',
        },
        ship: { fuel: 92, max_fuel: 100 },
      },
      'Wreck Id: wreck-1',
    ],
    [
      'wreck_sell',
      {
        details: {
          action: 'sell_wreck',
          wreck_id: 'wreck-1',
          message: 'Sold wreck.',
          new_balance: 2400,
          offer: 500,
          total_payout: 500,
          salvage_value: 400,
          ship_class: 'skiff',
        },
        player: { credits: 2400 },
      },
      'Paid: 500 cr',
    ],
    [
      'wreck_scrap',
      {
        details: {
          action: 'scrap_wreck',
          wreck_id: 'wreck-1',
          message: 'Scrapped wreck.',
          materials: [{ item: 'scrap_metal', name: 'Scrap Metal', quantity: 4 }],
          total_value: 1250,
          stored_at: 'sol_yard',
          ship_class: 'skiff',
        },
        cargo: [{ item_id: 'scrap_metal', item_name: 'Scrap Metal', quantity: 4 }],
        skills: { salvaging: { level: 2, xp: 140 } },
      },
      '=== Wreck Scrapped ===',
    ],
    [
      'commission_ship',
      {
        details: {
          commission_id: 'commission-1',
          ship_class: 'prospector',
          ship_name: 'Prospector',
          status: 'pending',
          credits_paid: 15000,
          credits_left: 5000,
          material_cost: 12000,
          labor_cost: 3000,
          build_time: 18,
          message: 'Commission created.',
        },
        player: { credits: 5000 },
      },
      'ID: commission-1',
    ],
    [
      'commission_cancel',
      {
        details: {
          refund: 7500,
          credits_total: 12500,
          materials_returned: [{ item_id: 'steel_plate', quantity: 12 }],
          materials_note: 'Materials returned to storage.',
          message: 'Commission cancelled.',
        },
        player: { credits: 12500 },
      },
      'Refund: 7500',
    ],
    [
      'commission_supply',
      {
        details: supplyCommissionFixture,
        player: { credits: 5000 },
        cargo: [],
      },
      'Nanite Hull Coating',
    ],
    [
      'ship_market_list_for_sale',
      {
        details: {
          listing_id: 'listing-1',
          ship_id: 'ship-1',
          price: 20000,
          fee: 200,
          credits_left: 4800,
          message: 'Ship listed.',
        },
        player: { credits: 4800 },
      },
      'Listing Id: listing-1',
    ],
    [
      'ship_market_buy',
      {
        details: {
          ship_id: 'ship-2',
          old_ship_id: 'ship-1',
          class_id: 'prospector',
          price: 20000,
          credits_left: 30000,
          message: 'Ship purchased.',
        },
        player: { credits: 30000 },
        ship: { id: 'ship-2', class_id: 'prospector', fuel: 100, max_fuel: 100 },
      },
      'Ship Id: ship-2',
    ],
  ] as const)('formats v0.378 post-action %s envelopes without raw JSON fallback', (command, fixture, expected) => {
    const { stdout, stderr } = captureStructuredOutput(command, fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain(expected);
    if (command === 'travel') expect(stdout).toContain('offline collapsed 0');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats supply_commission materials by name with needed and gathered', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_supply', {
      details: supplyCommissionFixture,
      player: { credits: 5000 },
      cargo: [],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Nanite Hull Coating');
    expect(stdout).toContain('=== Materials ===');
    expect(stdout).not.toContain('Materials: 2 item(s)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats a cancel_commission receipt without deciding who received the refund', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_cancel', cancelCommissionFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('  Commission cancelled.  ');
    expect(stdout).toContain('Refund: 0');
    expect(stdout).toContain('Refunded to: Voidborn Collective');
    expect(stdout).toContain('Your credits: 0');
    expect(stdout).not.toContain('99999');
    expect(stdout).not.toContain('caller');
    expect(stdout).not.toContain('received');
    expect(stdout).toContain('Name');
    expect(stdout).toContain('Item ID');
    expect(stdout).toContain('Quantity');
    expect(stdout).toMatch(/Hull Plate\s+\|\s+steel_plate\s+\|\s+0/);
    expect(stdout).toMatch(/\|\s+circuit_board\s+\|\s+12/);
    expect(stdout).not.toContain('Unit Size');
    expect(stdout).toContain('Materials note: Returned to station storage.');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('cancel_commission omits an empty materials array and an omitted note', () => {
    const omitted = captureStructuredOutput('commission_cancel', {
      details: {
        message: 'Cancelled.',
        refund: 7500n,
        refunded_to: '',
        credits_total: 12500n,
      },
    });
    expect(omitted.stderr).toBe('');
    expect(omitted.stdout).toContain('Cancelled.');
    expect(omitted.stdout).toContain('Refund: 7500');
    expect(omitted.stdout).toContain('Refunded to: ');
    expect(omitted.stdout).toContain('Your credits: 12500');
    expect(omitted.stdout).not.toContain('Materials returned');
    expect(omitted.stdout).not.toContain('Materials note');
    expect(omitted.stdout).not.toContain('(None)');
    expect(omitted.stdout).not.toContain('=== Response ===');

    const empty = captureStructuredOutput('commission_cancel', {
      details: {
        message: 'Cancelled.',
        refund: 1,
        refunded_to: 'pilot',
        credits_total: 2,
        materials_returned: [],
        materials_note: '',
      },
    });
    expect(empty.stderr).toBe('');
    expect(empty.stdout).not.toContain('Materials returned');
    expect(empty.stdout).not.toContain('Materials note');
    expect(empty.stdout).not.toContain('(None)');
    expect(empty.stdout).not.toContain('item(s)');

    const blank = captureStructuredOutput('commission_cancel', {
      details: { materials_returned: [] },
    });
    expect(blank.stderr).toBe('');
    expect(blank.stdout).not.toContain('Materials returned');
    expect(blank.stdout).not.toContain('item(s)');
    expect(blank.stdout).not.toContain('=== Response ===');

    const note = captureStructuredOutput('commission_cancel', {
      details: {
        refund: 3,
        credits_total: 3,
        materials_note: '  keep spaces  ',
        materials_returned: [{ name: 1, item_id: 'ore', quantity: null }, 'nope'],
      },
    });
    expect(note.stderr).toBe('');
    expect(note.stdout).toContain('Materials note:   keep spaces  ');
    expect(note.stdout).toContain('ore');
    expect(note.stdout).not.toContain('nope');
    expect(note.stdout).not.toContain('null');
    expect(note.stdout).not.toContain('=== Response ===');
  });

  test('formats a full 19-key commission_ship details receipt', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_ship', {
      details: commissionShipDetailsFixture,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Created ===');
    expect(stdout).toContain('Commission created.');
    expect(stdout).toContain('Ship: Lucky Strike (prospector)');
    expect(stdout).toContain('ID: commission-1');
    expect(stdout).toContain('Status: pending');
    expect(stdout).toContain('Bare hull: no');
    expect(stdout).toContain('Source missing materials: yes');
    expect(stdout).toContain('Build time: 18 ticks');
    expect(stdout).toContain('Materials: 8,000 cr');
    expect(stdout).toContain('Labor: 3,000 cr');
    expect(stdout).toContain('Yard fee: 1,500 cr');
    expect(stdout).toContain('Sales tax: 200 cr');
    expect(stdout).toContain('Sourcing cost: 4,000 cr');
    expect(stdout).toContain('Credits paid: 16,700 cr');
    expect(stdout).toContain('Credits left: 5,000 cr');
    expect(stdout).toContain('Auto-docked: yes');
    expect(stdout).toContain('Auto-undocked: no');
    expect(stdout).toContain('=== Materials Supplied ===');
    expect(stdout).toContain('Hull Plate');
    expect(stdout).toContain('=== Materials To Source ===');
    expect(stdout).toContain('Circuit Board');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('[object Object]');
  });

  test('formats a credits-only sparse commission_ship receipt', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_ship', commissionShipCreditsOnlyFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Created ===');
    expect(stdout).toContain('Ship: Prospector (prospector)');
    expect(stdout).toContain('ID: commission-1');
    expect(stdout).toContain('Bare hull: no');
    expect(stdout).toContain('Source missing materials: no');
    expect(stdout).toContain('Materials: 12,000 cr');
    expect(stdout).toContain('Labor: 3,000 cr');
    expect(stdout).toContain('Credits paid: 15,000 cr');
    expect(stdout).toContain('Credits left: 5,000 cr');
    expect(stdout).not.toContain('Yard fee:');
    expect(stdout).not.toContain('Sales tax:');
    expect(stdout).not.toContain('Sourcing cost:');
    expect(stdout).not.toContain('=== Materials Supplied ===');
    expect(stdout).not.toContain('=== Materials To Source ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats provide-materials commission_ship with supplied table only', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_ship', {
      details: {
        message: 'Commission created.',
        commission_id: 'commission-1',
        ship_class: 'prospector',
        ship_name: 'Lucky Strike',
        status: 'pending',
        credits_paid: 4500,
        credits_left: 5000,
        bare_hull: false,
        source_missing_materials: false,
        build_time: 18,
        labor_cost: 3000,
        material_cost: 0,
        yard_margin: 1500,
        materials_supplied: [{ item_id: 'hull_plate', name: 'Hull Plate', quantity: 40, size: 2 }],
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Source missing materials: no');
    expect(stdout).toContain('=== Materials Supplied ===');
    expect(stdout).toContain('Hull Plate');
    expect(stdout).not.toContain('=== Materials To Source ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('omits empty commission_ship material arrays instead of printing (None)', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_ship', {
      details: {
        commission_id: 'commission-1',
        ship_class: 'prospector',
        materials_supplied: [],
        materials_to_source: [],
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Created ===');
    expect(stdout).not.toContain('=== Materials Supplied ===');
    expect(stdout).not.toContain('=== Materials To Source ===');
    expect(stdout).not.toContain('(None)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('ignores non-record commission_ship material entries', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_ship', {
      details: {
        commission_id: 'commission-1',
        ship_class: 'prospector',
        materials_supplied: ['skip', null, { item_id: 'hull_plate', name: 'Hull Plate', quantity: 40, size: 2 }, 12],
        materials_to_source: [null, 'circuit_board'],
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Materials Supplied ===');
    expect(stdout).toContain('Hull Plate');
    expect(stdout).not.toContain('=== Materials To Source ===');
    expect(stdout).not.toContain('skip');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('omits nested objects and non-finite values in commission_ship scalar slots', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_ship', {
      details: {
        commission_id: 'commission-1',
        ship_class: 'prospector',
        message: '',
        status: '',
        ship_name: { nested: true },
        build_time: '',
        credits_paid: { nested: true },
        labor_cost: Number.NaN,
        yard_margin: Number.POSITIVE_INFINITY,
        credits_left: undefined,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Created ===');
    expect(stdout).toContain('ID: commission-1');
    expect(stdout).toContain('Ship: prospector');
    expect(stdout).not.toContain('Build time:');
    expect(stdout).not.toContain('Credits paid:');
    expect(stdout).not.toContain('Labor:');
    expect(stdout).not.toContain('Yard fee:');
    expect(stdout).not.toContain('Credits left:');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats nested commission_ship envelope details rather than the outer player state', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_ship', commissionShipFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Created ===');
    expect(stdout).toContain('Ship: Lucky Strike (prospector)');
    expect(stdout).toContain('ID: commission-1');
    expect(stdout).toContain('Credits paid: 16,700 cr');
    expect(stdout).toContain('=== Materials Supplied ===');
    expect(stdout).toContain('=== Materials To Source ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints details-level commission_ship auto-dock lines without envelope banners', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_ship', {
      details: {
        commission_id: 'commission-1',
        ship_class: 'prospector',
        auto_docked: true,
        auto_undocked: true,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Auto-docked: yes');
    expect(stdout).toContain('Auto-undocked: yes');
    expect(stdout).not.toContain('[AUTO-DOCKED]');
    expect(stdout).not.toContain('[AUTO-UNDOCKED]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats a full 0.569 commission_quote', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_quote', commissionQuoteFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Quote ===');
    expect(stdout).toContain('Commission quote ready.');
    expect(stdout).toContain('Ship: Lucky Strike (prospector)');
    expect(stdout).toContain('Shipyard tier: 2/1');
    expect(stdout).toContain('Bare hull: no');
    expect(stdout).toContain('Source missing materials: yes');
    expect(stdout).toContain('Faction funded only: no');
    expect(stdout).toContain('Build time: 48 ticks');
    expect(stdout).toContain('Materials: 70,000 cr');
    expect(stdout).toContain('Labor: 40,000 cr');
    expect(stdout).toContain('Yard fee: 15,000 cr');
    expect(stdout).toContain('Sales tax: 2,500 cr');
    expect(stdout).toContain('Credits-only total: 127,500 cr');
    expect(stdout).toContain('Provide-materials total: 57,500 cr');
    expect(stdout).toContain('Sourcing cost: 18,000 cr');
    expect(stdout).toContain('Partial-sourcing total: 75,500 cr');
    expect(stdout).toContain('Your credits: 200,000 cr');
    expect(stdout).toContain('Can commission: yes');
    expect(stdout).toContain('Credits-only available: yes');
    expect(stdout).toContain('Afford credits-only: yes');
    expect(stdout).toContain('Afford provide-materials: yes');
    expect(stdout).toContain('Afford partial-sourcing: yes');
    expect(stdout).toContain('=== Build Materials ===');
    expect(stdout).toContain('Hull Plate');
    expect(stdout).toContain('=== Materials Supplied ===');
    expect(stdout).toContain('=== Materials To Source ===');
    expect(stdout).toContain('Circuit Board');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('[object Object]');
  });

  test('formats a credits-only sparse commission_quote', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_quote', commissionQuoteCreditsOnlyFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Quote ===');
    expect(stdout).toContain('Ship: Prospector (prospector)');
    expect(stdout).toContain('Bare hull: no');
    expect(stdout).toContain('Source missing materials: no');
    expect(stdout).toContain('Afford partial-sourcing: no');
    expect(stdout).toContain('Credits-only total: 125,000 cr');
    expect(stdout).toContain('Provide-materials total: 45,000 cr');
    expect(stdout).toContain('=== Build Materials ===');
    expect(stdout).not.toContain('Sales tax:');
    expect(stdout).not.toContain('Sourcing cost:');
    expect(stdout).not.toContain('Partial-sourcing total:');
    expect(stdout).not.toContain('Faction funded only:');
    expect(stdout).not.toContain('=== Materials Supplied ===');
    expect(stdout).not.toContain('=== Materials To Source ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('omits empty commission_quote material arrays instead of printing (None)', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_quote', {
      ship_class: 'prospector',
      can_commission: true,
      credits_only_total: 125000,
      build_materials: [],
      materials_supplied: [],
      materials_to_source: [],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Quote ===');
    expect(stdout).not.toContain('=== Build Materials ===');
    expect(stdout).not.toContain('=== Materials Supplied ===');
    expect(stdout).not.toContain('=== Materials To Source ===');
    expect(stdout).not.toContain('(None)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('ignores non-record commission_quote material entries', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_quote', {
      ship_class: 'prospector',
      can_commission: true,
      credits_only_total: 125000,
      build_materials: ['skip', null, { item_id: 'hull_plate', name: 'Hull Plate', quantity: 40, size: 2 }, 12],
      materials_supplied: [
        'skip',
        null,
        { item_id: 'circuit_board', name: 'Circuit Board', quantity: 20, size: 1 },
        12,
      ],
      materials_to_source: [null, 'circuit_board'],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Build Materials ===');
    expect(stdout).toContain('Hull Plate');
    expect(stdout).toContain('=== Materials Supplied ===');
    expect(stdout).toContain('Circuit Board');
    expect(stdout).not.toContain('=== Materials To Source ===');
    expect(stdout).not.toContain('skip');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('omits nested objects and non-finite values in commission_quote scalar slots', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_quote', {
      ship_class: 'prospector',
      can_commission: true,
      credits_only_total: { nested: true },
      provide_materials_total: Number.NaN,
      material_cost: Number.POSITIVE_INFINITY,
      labor_cost: { nested: true },
      yard_margin: Number.NaN,
      sales_tax: { nested: true },
      sourcing_material_cost: Number.POSITIVE_INFINITY,
      partial_sourcing_total: { nested: true },
      player_credits: Number.NaN,
      message: { nested: true },
      ship_name: { nested: true },
      build_time: { nested: true },
      shipyard_tier_here: { nested: true },
      shipyard_tier_required: 1,
      blockers: [{ nested: true }, 'hull plates missing', 3],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Quote ===');
    expect(stdout).toContain('Ship: prospector');
    expect(stdout).toContain('Shipyard tier: ?/1');
    expect(stdout).toContain('Blockers: hull plates missing; 3');
    expect(stdout).not.toContain('Commission quote ready.');
    expect(stdout).not.toContain('Build time:');
    expect(stdout).not.toContain('Credits-only total:');
    expect(stdout).not.toContain('Provide-materials total:');
    expect(stdout).not.toContain('Materials:');
    expect(stdout).not.toContain('Labor:');
    expect(stdout).not.toContain('Yard fee:');
    expect(stdout).not.toContain('Sales tax:');
    expect(stdout).not.toContain('Sourcing cost:');
    expect(stdout).not.toContain('Partial-sourcing total:');
    expect(stdout).not.toContain('Your credits:');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('omits object message, ship name, build time, and can_commission on commission_quote', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_quote', {
      ship_class: 'prospector',
      credits_only_total: 125000,
      can_commission: { nested: true },
      message: { nested: true },
      ship_name: { nested: true },
      build_time: { nested: true },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Quote ===');
    expect(stdout).toContain('Ship: prospector');
    expect(stdout).toContain('Credits-only total: 125,000 cr');
    expect(stdout).not.toContain('Can commission:');
    expect(stdout).not.toContain('Build time:');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints faction_funded_only on commission_quote without sourcing tables when arrays are absent', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_quote', {
      ship_class: 'prospector',
      can_commission: true,
      credits_only_total: 125000,
      faction_funded_only: true,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Faction funded only: yes');
    expect(stdout).not.toContain('=== Materials Supplied ===');
    expect(stdout).not.toContain('=== Materials To Source ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints faction_funded_only with commission_quote supplied and to-source tables when sent', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_quote', {
      ship_class: 'prospector',
      can_commission: true,
      credits_only_total: 125000,
      faction_funded_only: true,
      materials_supplied: [{ item_id: 'hull_plate', name: 'Hull Plate', quantity: 40, size: 2 }],
      materials_to_source: [{ item_id: 'circuit_board', name: 'Circuit Board', quantity: 20, size: 1 }],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Faction funded only: yes');
    expect(stdout).toContain('=== Materials Supplied ===');
    expect(stdout).toContain('Hull Plate');
    expect(stdout).toContain('=== Materials To Source ===');
    expect(stdout).toContain('Circuit Board');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints commission_quote bare_hull yes', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_quote', {
      ship_class: 'prospector',
      can_commission: true,
      credits_only_total: 125000,
      bare_hull: true,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Bare hull: yes');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats a pre-0.569 commission_quote without new labels', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_quote', {
      ship_class: 'prospector',
      can_commission: true,
      credits_only_total: 125000,
      provide_materials_total: 45000,
      material_cost: 70000,
      labor_cost: 40000,
      yard_margin: 15000,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commission Quote ===');
    expect(stdout).toContain('Credits-only total: 125,000 cr');
    expect(stdout).toContain('Can commission: yes');
    expect(stdout).not.toContain('Bare hull:');
    expect(stdout).not.toContain('Source missing materials:');
    expect(stdout).not.toContain('Faction funded only:');
    expect(stdout).not.toContain('Sales tax:');
    expect(stdout).not.toContain('Sourcing cost:');
    expect(stdout).not.toContain('Partial-sourcing total:');
    expect(stdout).not.toContain('Afford partial-sourcing:');
    expect(stdout).not.toContain('=== Materials Supplied ===');
    expect(stdout).not.toContain('=== Materials To Source ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints commission_status Bare hull no without a Sourcing column', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', commissionStatusFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commissions ===');
    expect(stdout).toContain('Bare hull');
    expect(stdout).not.toContain('Sourcing');
    expect(stdout).toContain('yes');
    expect(stdout).toContain('no');
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Materials'));
    expect(header).toBeDefined();
    expect(header).toContain('Bare hull');
    expect(header).not.toContain('Sourcing');
    const row = stdout.split('\n').find((line) => line.includes('|') && line.includes('Lucky Strike'));
    expect(row).toBeDefined();
    expect(row).toMatch(/yes\s+\|\s+no\s+\|\s+commission-1/);
    expect(stdout).not.toContain('=== Materials:');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints commission_status Sourcing yes or no without material maps', () => {
    const yesFlags = captureStructuredOutput('commission_status', {
      commissions: [
        {
          commission_id: 'commission-2',
          ship_class_id: 'viper',
          ship_name: 'Bare Fang',
          status: 'pending',
          base_name: 'Earth Station',
          ticks_remaining: 48,
          materials_provided: false,
          bare_hull: true,
          source_missing_materials: true,
        },
      ],
      count: 1,
    });
    const noSourcing = captureStructuredOutput('commission_status', {
      commissions: [
        {
          commission_id: 'commission-2',
          ship_class_id: 'viper',
          ship_name: 'Bare Fang',
          status: 'pending',
          base_name: 'Earth Station',
          ticks_remaining: 48,
          materials_provided: false,
          bare_hull: true,
          source_missing_materials: false,
        },
      ],
      count: 1,
    });

    expect(yesFlags.stderr).toBe('');
    expect(noSourcing.stderr).toBe('');
    const yesHeader = yesFlags.stdout.split('\n').find((line) => line.includes('|') && line.includes('Sourcing'));
    expect(yesHeader).toBeDefined();
    expect(yesHeader).toContain('Bare hull');
    expect(yesHeader).toContain('Sourcing');
    const yesRow = yesFlags.stdout.split('\n').find((line) => line.includes('|') && line.includes('Bare Fang'));
    expect(yesRow).toBeDefined();
    expect(yesRow).toMatch(/no\s+\|\s+yes\s+\|\s+yes\s+\|\s+commission-2/);
    expect(yesFlags.stdout).not.toContain('=== Materials:');
    expect(yesFlags.stdout).not.toContain('[object Object]');
    expect(yesFlags.stdout).not.toContain('=== Response ===');

    const noHeader = noSourcing.stdout.split('\n').find((line) => line.includes('|') && line.includes('Sourcing'));
    expect(noHeader).toBeDefined();
    expect(noHeader).toContain('Sourcing');
    const noRow = noSourcing.stdout.split('\n').find((line) => line.includes('|') && line.includes('Bare Fang'));
    expect(noRow).toBeDefined();
    expect(noRow).toMatch(/no\s+\|\s+yes\s+\|\s+no\s+\|\s+commission-2/);
    expect(noSourcing.stdout).not.toContain('=== Materials:');
    expect(noSourcing.stdout).not.toContain('=== Response ===');
  });

  test('formats a pre-0.569 commission_status without Bare hull or Sourcing', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', {
      commissions: [
        {
          commission_id: 'commission-1',
          ship_class_id: 'prospector',
          ship_name: 'Lucky Strike',
          status: 'building',
          base_name: 'Earth Station',
          ticks_remaining: 12,
          materials_provided: true,
        },
      ],
      count: 1,
    });

    expect(stderr).toBe('');
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Materials'));
    expect(header).toBeDefined();
    expect(header).not.toContain('Bare hull');
    expect(header).not.toContain('Sourcing');
    const row = stdout.split('\n').find((line) => line.includes('|') && line.includes('Lucky Strike'));
    expect(row).toBeDefined();
    expect(row).toMatch(/yes\s+\|\s+commission-1/);
    expect(stdout).not.toContain('=== Materials:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints empty commission_status as (None) without optional flag columns', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', emptyCommissionStatusFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commissions ===');
    expect(stdout).toContain('(None)');
    expect(stdout).not.toContain('Bare hull');
    expect(stdout).not.toContain('Sourcing');
    expect(stdout).not.toContain('=== Materials:');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('keeps mixed commission_status Bare hull and Sourcing columns with blank sibling cells', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', {
      commissions: [
        {
          commission_id: 'commission-1',
          ship_class_id: 'viper',
          ship_name: 'Bare Fang',
          status: 'pending',
          base_name: 'Earth Station',
          ticks_remaining: 48,
          materials_provided: false,
          bare_hull: true,
          source_missing_materials: true,
        },
        {
          commission_id: 'commission-2',
          ship_class_id: 'prospector',
          ship_name: 'Lucky Strike',
          status: 'building',
          base_name: 'Earth Station',
          ticks_remaining: 12,
          materials_provided: true,
        },
      ],
      count: 2,
    });

    expect(stderr).toBe('');
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Bare hull'));
    expect(header).toBeDefined();
    expect(header).toContain('Sourcing');
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const headers = cells(header ?? '');
    const bareIndex = headers.indexOf('Bare hull');
    const sourcingIndex = headers.indexOf('Sourcing');
    expect(bareIndex).toBeGreaterThan(-1);
    expect(sourcingIndex).toBeGreaterThan(-1);
    const first = stdout.split('\n').find((line) => line.includes('|') && line.includes('Bare Fang'));
    const second = stdout.split('\n').find((line) => line.includes('|') && line.includes('Lucky Strike'));
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(cells(first ?? '')[bareIndex]).toBe('yes');
    expect(cells(first ?? '')[sourcingIndex]).toBe('yes');
    expect(cells(second ?? '')[bareIndex]).toBe('');
    expect(cells(second ?? '')[sourcingIndex]).toBe('');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('skips malformed commission_status array entries and prints remaining rows', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', {
      commissions: [
        'not-a-commission',
        null,
        {
          commission_id: 'commission-1',
          ship_class_id: 'prospector',
          ship_name: 'Lucky Strike',
          status: 'building',
          base_name: 'Earth Station',
          ticks_remaining: 12,
          materials_provided: true,
          bare_hull: false,
        },
      ],
      count: 3,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Lucky Strike');
    expect(stdout).not.toContain('not-a-commission');
    expect(stdout).toContain('Bare hull');
    expect(stdout).toMatch(/yes\s+\|\s+no\s+\|\s+commission-1/);
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints commission_status sourcing materials Required/Supplied/Gathered', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', commissionStatusSourcingFixture);

    expect(stderr).toBe('');
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Sourcing'));
    expect(header).toBeDefined();
    expect(header).toContain('Bare hull');
    expect(header).toContain('Sourcing');
    const row = stdout.split('\n').find((line) => line.includes('|') && line.includes('Bare Fang'));
    expect(row).toBeDefined();
    expect(row).toMatch(/no\s+\|\s+yes\s+\|\s+yes\s+\|\s+commission-2/);
    expect(stdout).toContain('=== Materials: Bare Fang (commission-2) ===');
    const materialsHeader = stdout.split('\n').find((line) => line.includes('|') && line.includes('Required'));
    expect(materialsHeader).toBeDefined();
    expect(materialsHeader).toContain('Item');
    expect(materialsHeader).toContain('Required');
    expect(materialsHeader).toContain('Supplied');
    expect(materialsHeader).toContain('Gathered');
    expect(materialsHeader).not.toContain('Missing');
    expect(stdout).not.toMatch(/\bMissing\b/);
    const circuit = stdout.split('\n').find((line) => line.includes('|') && line.includes('circuit_board'));
    const hull = stdout.split('\n').find((line) => line.includes('|') && line.includes('hull_plate'));
    expect(circuit).toBeDefined();
    expect(hull).toBeDefined();
    expect(stdout.indexOf('circuit_board')).toBeLessThan(stdout.indexOf('hull_plate'));
    expect(circuit).toMatch(/circuit_board\s+\|\s+20\s+\|\s+0\s+\|\s+5/);
    expect(hull).toMatch(/hull_plate\s+\|\s+40\s+\|\s+40\s+\|\s+40/);
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('omits commission_status materials follow-on for empty maps', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', {
      commissions: [
        {
          ...commissionStatusSourcingFixture.commissions[0],
          required_materials: {},
          materials_initially_supplied: {},
          materials_gathered: {},
        },
      ],
      count: 1,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Commissions ===');
    expect(stdout).toContain('Bare Fang');
    expect(stdout).not.toContain('=== Materials:');
    expect(stdout).not.toContain('(None)');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('zero-fills Required from a defined empty required_materials map', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', {
      commissions: [
        {
          commission_id: 'commission-2',
          ship_class_id: 'viper',
          ship_name: 'Bare Fang',
          status: 'pending',
          materials_provided: false,
          bare_hull: true,
          required_materials: {},
          materials_initially_supplied: { hull_plate: 40 },
          materials_gathered: { hull_plate: 40, circuit_board: 5 },
        },
      ],
      count: 1,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Materials: Bare Fang (commission-2) ===');
    const materialsHeader = stdout.split('\n').find((line) => line.includes('|') && line.includes('Required'));
    expect(materialsHeader).toBeDefined();
    expect(materialsHeader).toContain('Item');
    expect(materialsHeader).toContain('Required');
    expect(materialsHeader).toContain('Supplied');
    expect(materialsHeader).toContain('Gathered');
    expect(materialsHeader).not.toContain('Missing');
    expect(stdout).not.toMatch(/\bMissing\b/);
    expect(stdout.indexOf('circuit_board')).toBeLessThan(stdout.indexOf('hull_plate'));
    const circuit = stdout.split('\n').find((line) => line.includes('|') && line.includes('circuit_board'));
    const hull = stdout.split('\n').find((line) => line.includes('|') && line.includes('hull_plate'));
    expect(circuit).toMatch(/circuit_board\s+\|\s+0\s+\|\s+0\s+\|\s+5/);
    expect(hull).toMatch(/hull_plate\s+\|\s+0\s+\|\s+40\s+\|\s+40/);
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('omits commission_status materials follow-on for non-record maps', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', {
      commissions: [
        {
          commission_id: 'commission-2',
          ship_class_id: 'viper',
          ship_name: 'Bare Fang',
          status: 'pending',
          materials_provided: false,
          bare_hull: true,
          required_materials: [],
          materials_initially_supplied: 'hull_plate',
          materials_gathered: 40,
        },
      ],
      count: 1,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Bare Fang');
    expect(stdout).not.toContain('=== Materials:');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('skips non-integer commission_status material map values and prints sibling integers', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', {
      commissions: [
        {
          commission_id: 'commission-2',
          ship_class_id: 'viper',
          ship_name: 'Bare Fang',
          status: 'pending',
          materials_provided: false,
          bare_hull: true,
          required_materials: {
            circuit_board: 20,
            hull_plate: 20.5,
            fuel_cell: -1,
            ore_iron: Number.NaN,
            steel_plate: '40',
            '': 1,
            nested: { qty: 40 },
          },
          materials_initially_supplied: { circuit_board: 0 },
          materials_gathered: { circuit_board: 5 },
        },
      ],
      count: 1,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Materials: Bare Fang (commission-2) ===');
    expect(stdout).toContain('circuit_board');
    expect(stdout).not.toContain('hull_plate');
    expect(stdout).not.toContain('fuel_cell');
    expect(stdout).not.toContain('ore_iron');
    expect(stdout).not.toContain('steel_plate');
    expect(stdout).not.toContain('nested');
    const circuit = stdout.split('\n').find((line) => line.includes('|') && line.includes('circuit_board'));
    expect(circuit).toMatch(/circuit_board\s+\|\s+20\s+\|\s+0\s+\|\s+5/);
    expect(stdout).not.toContain('20.5');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('omits Required column when commission_status required_materials is absent', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', {
      commissions: [
        {
          commission_id: 'commission-2',
          ship_class_id: 'viper',
          ship_name: 'Bare Fang',
          status: 'pending',
          materials_provided: false,
          bare_hull: true,
          materials_initially_supplied: { hull_plate: 40 },
          materials_gathered: { hull_plate: 40, circuit_board: 5 },
        },
      ],
      count: 1,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Materials: Bare Fang (commission-2) ===');
    const materialsHeader = stdout.split('\n').find((line) => line.includes('|') && line.includes('Supplied'));
    expect(materialsHeader).toBeDefined();
    expect(materialsHeader).toContain('Item');
    expect(materialsHeader).toContain('Supplied');
    expect(materialsHeader).toContain('Gathered');
    expect(materialsHeader).not.toContain('Required');
    expect(materialsHeader).not.toContain('Missing');
    expect(stdout.indexOf('circuit_board')).toBeLessThan(stdout.indexOf('hull_plate'));
    const circuit = stdout.split('\n').find((line) => line.includes('|') && line.includes('circuit_board'));
    const hull = stdout.split('\n').find((line) => line.includes('|') && line.includes('hull_plate'));
    expect(circuit).toMatch(/circuit_board\s+\|\s+0\s+\|\s+5/);
    expect(hull).toMatch(/hull_plate\s+\|\s+40\s+\|\s+40/);
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints one commission_status materials follow-on for a mixed list', () => {
    const { stdout, stderr } = captureStructuredOutput('commission_status', {
      commissions: [
        commissionStatusSourcingFixture.commissions[0],
        {
          commission_id: 'commission-1',
          ship_class_id: 'prospector',
          ship_name: 'Lucky Strike',
          status: 'building',
          base_name: 'Earth Station',
          ticks_remaining: 12,
          materials_provided: true,
          bare_hull: false,
        },
      ],
      count: 2,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Materials: Bare Fang (commission-2) ===');
    expect(stdout).not.toContain('=== Materials: Lucky Strike (commission-1) ===');
    expect(stdout.split('=== Materials:').length - 1).toBe(1);
    expect(stdout).toContain('circuit_board');
    expect(stdout).toContain('Lucky Strike');
    expect(stdout).not.toMatch(/\bMissing\b/);
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('does not format sparse sell messages as direct market sells', () => {
    const { stdout, stderr } = captureStructuredOutput('sell', {
      message: 'Sold items.',
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Sell Complete ===');
    expect(stdout).not.toContain('Item: unknown');
    expect(stdout).toContain('Sold items.');
  });

  test('does not format wreck sales as direct market sells', () => {
    const { stdout, stderr } = captureStructuredOutput('wreck_sell', {
      action: 'sell',
      wreck_id: 'wreck-1',
      credits_earned: 500,
      message: 'Sold wreck.',
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Sell Complete ===');
    expect(stdout).not.toContain('Item: unknown');
    expect(stdout).toContain('wreck-1');
  });

  test('sell_wreck table output shows Offer and Paid, not Cargo Value or Total Payout', () => {
    const { stdout, stderr } = captureStructuredOutput('wreck_sell', {
      details: {
        action: 'sell_wreck',
        wreck_id: 'wreck-1',
        message: 'Sold wreck.',
        new_balance: 2400,
        offer: 500,
        total_payout: 500,
        salvage_value: 400,
        ship_class: 'skiff',
      },
      player: { credits: 2400 },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Wreck Sold ===');
    expect(stdout).toContain('Offer: 500 cr');
    expect(stdout).toContain('Paid: 500 cr');
    expect(stdout).not.toContain('Cargo Value');
    expect(stdout).not.toContain('Total Payout');
    expect(stdout).not.toContain('=== Sell Complete ===');
  });

  test('formats direct buy fills, delivery, and auto-listed unfilled quantity', () => {
    const { stdout, stderr } = captureStructuredOutput('buy', {
      action: 'buy',
      item: 'Fuel',
      item_id: 'fuel',
      quantity: 10,
      total_cost: 21,
      unfilled: 3,
      delivered_to_cargo: 7,
      fills: [
        { quantity: 4, price_each: 3, subtotal: 12, source: 'station' },
        { quantity: 3, price_each: 3, subtotal: 9, source: 'player' },
      ],
      auto_listed: {
        order_id: 'auto-buy-1',
        quantity: 3,
        price_each: 4,
        escrow: 12,
        listing_fee: 1,
      },
      level_up: false,
      message: 'Bought items.',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Buy Complete ===');
    expect(stdout).toContain('Item: Fuel (fuel)');
    expect(stdout).toContain('Requested: 10');
    expect(stdout).toContain('Filled: 7');
    expect(stdout).toContain('Instant fills: 7 (spent: 21 cr)');
    expect(stdout).toContain('Delivered to cargo: 7');
    expect(stdout).toContain('Unfilled: 3');
    expect(stdout).toContain('Auto-listed: 3 @ 4 cr');
    expect(stdout).toContain('Escrow: 12 cr');
    expect(stdout).toContain('Listing fee: 1 cr');
    expect(stdout).toContain('Order ID: auto-buy-1');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('Bought items.');
  });

  test('prints buy storage delivery counts and drops the server message', () => {
    const message = 'A hazardous instant fill went to station storage.';
    const { stdout, stderr } = captureStructuredOutput('buy', {
      action: 'buy',
      item: 'Iron Ore',
      item_id: 'iron_ore',
      quantity: 10,
      delivered_to_cargo: 0,
      delivered_to_storage: 10,
      message,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Buy Complete ===');
    expect(stdout).toContain('Delivered to cargo: 0');
    expect(stdout).toContain('Delivered to storage: 10');
    expect(stdout).not.toContain(message);
    expect(stdout).not.toContain('hazmat');
    expect(stdout).not.toContain('hazardous');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('prints split delivery counts for create_buy_order and buy without a hazmat label', () => {
    const created = captureStructuredOutput('market_create_buy_order', {
      action: 'create_buy_order',
      item: 'Iron Ore',
      item_id: 'iron_ore',
      order_id: 'order-buy-split',
      delivered_to_cargo: 3,
      delivered_to_storage: 7,
    });

    expect(created.stderr).toBe('');
    expect(created.stdout).toContain('=== Buy Order Created ===');
    expect(created.stdout).toContain('Delivered to cargo: 3');
    expect(created.stdout).toContain('Delivered to storage: 7');
    expect(created.stdout).not.toContain('hazmat');
    expect(created.stdout).not.toContain('hazardous');
    expect(created.stdout).not.toContain('=== Response ===');

    const bought = captureStructuredOutput('buy', {
      action: 'buy',
      item: 'Iron Ore',
      item_id: 'iron_ore',
      quantity: 10,
      delivered_to_cargo: 3,
      delivered_to_storage: 7,
    });

    expect(bought.stderr).toBe('');
    expect(bought.stdout).toContain('=== Buy Complete ===');
    expect(bought.stdout).toContain('Delivered to cargo: 3');
    expect(bought.stdout).toContain('Delivered to storage: 7');
    expect(bought.stdout).not.toContain('hazmat');
    expect(bought.stdout).not.toContain('hazardous');
    expect(bought.stdout).not.toContain('=== Response ===');
  });

  test('does not format sparse buy messages as direct market buys', () => {
    const { stdout, stderr } = captureStructuredOutput('buy', {
      message: 'Bought items.',
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Buy Complete ===');
    expect(stdout).not.toContain('Item: unknown');
    expect(stdout).toContain('Bought items.');
  });

  test('does not format cancelled orders as created sell orders', () => {
    const { stdout, stderr } = captureStructuredOutput('market_cancel_order', {
      action: 'cancel_order',
      order_id: 'order-sell-1',
      message: 'Order cancelled.',
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Sell Order Created ===');
    expect(stdout).not.toContain('Item: unknown');
    expect(stdout).toContain('cancel_order');
    expect(stdout).toContain('order-sell-1');
  });

  test('prefers command-scoped formatters before shape fallbacks', () => {
    const { stdout, stderr } = captureStructuredOutput('get_trades', {
      listings: [
        {
          listing_id: 'listing-1',
          ship_id: 'incidental-ship-field',
          item_id: 'ore_iron',
          quantity: 100,
          price_each: 15,
          seller_name: 'Marlowe',
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Listings ===');
    expect(stdout).not.toContain('=== Ships for Sale');
  });

  test('formats empty trade offer lists without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('get_trades', {
      incoming: [],
      outgoing: [],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Pending Trade Offers ===');
    expect(stdout).toContain('(No pending trade offers)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats incoming trade offer credit terms', () => {
    const { stdout, stderr } = captureStructuredOutput('get_trades', {
      incoming: [
        {
          trade_id: 'trade-credit-1',
          offerer_name: 'Ada',
          offer_items: [],
          request_items: [],
          offer_credits: 250,
          request_credits: 75,
          expires_at: '2026-06-26T00:00:00Z',
        },
      ],
      outgoing: [],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Pending Trade Offers ===');
    expect(stdout).toContain('trade-credit-1: Ada offers 250 cr for 75 cr');
    expect(stdout).not.toContain('offers  for');
    expect(stdout).not.toContain('Station:');
    expect(stdout).not.toContain('Seller faction:');
    expect(stdout).not.toContain('Buyer faction:');
    expect(stdout).not.toContain('Labor cost:');
    expect(stdout).not.toContain('Transfer tax:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats faction station sale fields on pending trades, including an explicit 0', () => {
    const { stdout, stderr } = captureStructuredOutput('get_trades', {
      incoming: [
        {
          trade_id: 'trade-station-in',
          offerer_name: 'NovaLeader',
          offer_items: [],
          request_items: [],
          offer_credits: 0,
          request_credits: 5000000,
          station_id: ' faction_station_nova\nignored',
          seller_faction_id: 'faction_nova',
          buyer_faction_id: 'faction_orion',
          labor_cost: 0,
          transfer_tax: 3000000,
          expires_at: '2026-10-23T12:00:00Z',
        },
      ],
      outgoing: [
        {
          trade_id: 'trade-station-out',
          target_name: 'OrionLeader',
          offer_items: [],
          request_items: [],
          request_credits: 0,
          station_id: 'faction_station_outpost',
          seller_faction_id: ' ',
          buyer_faction_id: null,
          labor_cost: 1000000n,
          transfer_tax: null,
          expires_at: '2026-10-23T12:05:00Z',
        },
      ],
    });

    expect(stderr).toBe('');
    const outgoing = stdout.split('Outgoing:')[1]?.split('Incoming:')[0] ?? '';
    const incoming = stdout.split('Incoming:')[1] ?? '';
    expect(incoming).toContain(`NovaLeader offers nothing for ${(5000000).toLocaleString()} cr`);
    expect(incoming).toContain('Station: faction_station_nova');
    expect(incoming).not.toContain('ignored');
    expect(incoming).toContain('Seller faction: faction_nova');
    expect(incoming).toContain('Buyer faction: faction_orion');
    expect(incoming).toContain('Labor cost: 0 cr');
    expect(incoming).toContain(`Transfer tax: ${(3000000).toLocaleString()} cr`);
    expect(outgoing).toContain('offering nothing for nothing');
    expect(outgoing).toContain('Station: faction_station_outpost');
    expect(outgoing).toContain(`Labor cost: ${(1000000n).toLocaleString()} cr`);
    expect(outgoing).toContain('To: OrionLeader');
    expect(outgoing).not.toContain('Seller faction:');
    expect(outgoing).not.toContain('Buyer faction:');
    expect(outgoing).not.toContain('Transfer tax:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('generic list fallback formats list-shaped responses', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_list', missionsFixture);
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Title'));

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Missions ===');
    expect(stdout).toContain('Pirate Sweep');
    // Slim pirate_sweep rewards: full parenthetical must fit maxCellWidth 32 (no truncation).
    expect(stdout).toContain('pirate rep +5 (pirate_kael)');
    expect(header).toBeDefined();
    expect(cells(header ?? '')).not.toContain('Description');
    expect(stdout).toContain('Pirate Sweep (pirate_sweep): Clear pirate contacts harassing local shipping lanes.');
    expect(stdout).toContain(
      'Deep Core Prospecting (deep_core_prospecting): Survey deep-core deposits and return ore samples.',
    );
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_nearby shows pirate crew from faction_name', () => {
    const { stdout, stderr } = captureStructuredOutput('get_nearby', nearbyFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Raider (skiff) - Admiral Kael - hostile');
    expect(stdout).not.toContain('Boss ');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_nearby prefixes Boss only when is_boss is true', () => {
    const prefixed = captureStructuredOutput('get_nearby', nearbyBossFixture);
    const explicitFalse = captureStructuredOutput('get_nearby', nearbyFixture);
    const omitted = captureStructuredOutput('get_nearby', {
      nearby: [],
      count: 0,
      pirates: [{ name: 'Raider', tier: 'skiff', status: 'hostile' }],
      pirate_count: 1,
    });
    const roleOnly = captureStructuredOutput('get_nearby', {
      nearby: [],
      count: 0,
      pirates: [{ name: 'Dreadnought', pirate_role: 'boss', tier: 'battleship', status: 'hostile' }],
      pirate_count: 1,
    });

    expect(prefixed.stderr).toBe('');
    expect(prefixed.stdout).toContain('Pirates (2):');
    expect(prefixed.stdout).toContain('Raider (skiff) - Admiral Kael - hostile');
    expect(prefixed.stdout).toContain('Boss Dreadnought (battleship) - Admiral Kael - hostile');
    expect(explicitFalse.stdout).toContain('Raider (skiff) - Admiral Kael - hostile');
    expect(explicitFalse.stdout).not.toContain('Boss ');
    expect(omitted.stdout).toContain('Raider (skiff) - hostile');
    expect(omitted.stdout).not.toContain('Boss ');
    expect(roleOnly.stdout).toContain('Dreadnought (battleship) - hostile');
    expect(roleOnly.stdout).not.toContain('Boss ');
  });

  test('subscribe_observation prefixes Boss when a cloned pirate is_boss is true', () => {
    const fixture = structuredClone(subscribeObservationFixture) as {
      pirates: Array<Record<string, unknown>>;
    };
    fixture.pirates[0] = { ...fixture.pirates[0], is_boss: true };
    const { stdout, stderr } = captureStructuredOutput('subscribe_observation', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Boss Corsair (skiff) - Admiral Kael - hostile');
    expect(stdout).not.toContain('\n  Corsair (skiff)');
  });

  test('get_nearby pirate crew falls back to faction id and omits when absent', () => {
    const factionOnly = captureStructuredOutput('get_nearby', {
      nearby: [],
      count: 0,
      pirates: [{ name: 'Corsair', tier: 'skiff', status: 'hostile', faction: 'pirate_kael' }],
      pirate_count: 1,
    });
    const neither = captureStructuredOutput('get_nearby', {
      nearby: [],
      count: 0,
      pirates: [{ name: 'Raider', tier: 'skiff', status: 'hostile' }],
      pirate_count: 1,
    });
    const whitespaceName = captureStructuredOutput('get_nearby', {
      nearby: [],
      count: 0,
      pirates: [
        {
          name: 'Raider',
          tier: 'skiff',
          status: 'hostile',
          faction_name: '   ',
          faction: 'pirate_voss',
        },
      ],
      pirate_count: 1,
    });

    expect(factionOnly.stderr).toBe('');
    expect(factionOnly.stdout).toContain('Corsair (skiff) - pirate_kael - hostile');
    expect(neither.stdout).toContain('Raider (skiff) - hostile');
    expect(neither.stdout).not.toContain('pirate_');
    expect(whitespaceName.stdout).toContain('Raider (skiff) - pirate_voss - hostile');
  });

  test('subscribe_observation prints Arena NPCs from subscribeObservationArenaFixture', () => {
    expect(subscribeObservationArenaFixture).not.toHaveProperty('arena_npc_count');
    const { stdout, stderr } = captureStructuredOutput('subscribe_observation', subscribeObservationArenaFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Arena NPCs (2):');
    expect(stdout).toContain(
      'Ring Cleaver [arena-cleaver-1] (Fighter) - hull 180/180 - shield 60/60 - battle btl-first-blood - ready',
    );
    expect(stdout).toContain(
      'Boss Trial Master [arena-master-1] (Dreadnought) - hull 900/900 - shield 300/300 - battle btl-first-blood - guarding',
    );
    expect(stdout).not.toContain('=== Response ===');
  });

  test('subscribe_observation formats v0.554 NPC arrays without pirate_count', () => {
    const { stdout, stderr } = captureStructuredOutput('subscribe_observation', subscribeObservationFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Players (1):');
    expect(stdout).toContain('Marlowe');
    expect(stdout).toContain('Pirates (1):');
    expect(stdout).toContain('Corsair (skiff) - Admiral Kael - hostile');
    expect(stdout).toContain('Empire NPCs (1):');
    expect(stdout).toContain('Solarian Patrol (interceptor)');
    expect(stdout).toContain('Creatures (1):');
    expect(stdout).toContain(
      'Pilot-Whale Pod [creature-pilot-whale-7] (pilot_whale) - grazer - hull 80/120 - brand smc, cloudbank-ranch',
    );
    expect(stdout).toContain('Unknown cloaked signature (not identified).');
    expect(stdout).toContain('Active scan: true');
    expect(stdout).not.toContain('Ibis');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('subscribe_observation prints Active scan: true against the schema fixture', () => {
    const { stdout, stderr } = captureStructuredOutput('subscribe_observation', subscribeObservationFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Nearby ===\nActive scan: true\nUnknown cloaked signature (not identified).');
  });

  test('subscribe_observation prints Active scan: false against a cloned fixture', () => {
    const fixture = structuredClone(subscribeObservationFixture) as Record<string, unknown>;
    fixture.active_scan = false;
    const { stdout, stderr } = captureStructuredOutput('subscribe_observation', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Active scan: false');
    expect(stdout).not.toContain('Active scan: true');
  });

  test('subscribe_observation omits Active scan when the field is absent', () => {
    const fixture = structuredClone(subscribeObservationFixture) as Record<string, unknown>;
    delete fixture.active_scan;
    const { stdout, stderr } = captureStructuredOutput('subscribe_observation', fixture);

    expect(stderr).toBe('');
    expect(stdout).not.toContain('Active scan');
  });

  test('get_nearby stays silent when active_scan is planted true or false', () => {
    for (const active_scan of [true, false]) {
      const { stdout, stderr } = captureStructuredOutput('get_nearby', {
        ...nearbyFixture,
        active_scan,
      });

      expect(stderr).toBe('');
      expect(stdout).toContain('=== Nearby ===');
      expect(stdout).not.toContain('Active scan');
    }
  });

  test('get_nearby retains an explicit pirate_count', () => {
    const { stdout, stderr } = captureStructuredOutput('get_nearby', {
      nearby: [],
      pirates: [{ pirate_id: 'pirate-1', name: 'Corsair' }],
      pirate_count: 4,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Pirates (4):');
    expect(stdout).toContain('Corsair');
  });

  test('subscribe_observation safely ignores empty and malformed optional NPC arrays', () => {
    const { stdout, stderr } = captureStructuredOutput('subscribe_observation', {
      action: 'subscribe_observation',
      active_scan: false,
      nearby: [null, 'not-a-player'],
      system_agents: [],
      pirates: { malformed: true },
      empire_npcs: [null, 'not-an-npc'],
      creatures: 'not-an-array',
      poi_id: 'sol_earth',
      system_id: 'sol',
      unknown_signature: false,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Players (0):');
    expect(stdout).toContain('No other players at this location');
    expect(stdout).toContain('Active scan: false');
    expect(stdout).not.toContain('Pirates (');
    expect(stdout).not.toContain('Empire NPCs (');
    expect(stdout).not.toContain('Creatures (');
    expect(stdout).not.toContain('Prizes (');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('nearby pirate rows print every returned pirate', () => {
    const pirates = Array.from({ length: 12 }, (_, index) => ({
      pirate_id: `pirate-${index + 1}`,
      name: `Corsair ${index + 1}`,
    }));
    const { stdout, stderr } = captureStructuredOutput('subscribe_observation', { nearby: [], pirates });

    expect(stderr).toBe('');
    expect(stdout).toContain('Pirates (12):');
    for (let index = 1; index <= 12; index += 1) {
      expect(stdout.split('\n').some((line) => line.trim() === `Corsair ${index}`)).toBe(true);
    }
    expect(stdout).not.toContain('... and');
  });

  test('view_completed_mission includes pirate_faction on pirate rep rewards', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_view', completedMissionDetailFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain(
      'Rewards: 7,500 cr; 25 ore_iron; reputation +3; pirate rep +1 (pirate_kael); piloting +25 XP',
    );
    expect(stdout).not.toContain('=== Response ===');
  });

  test('view_completed_mission omits pirate_faction parenthetical when empty or missing', () => {
    const missing = captureStructuredOutput('mission_view', {
      template_id: 'mission-ore-run',
      title: 'Ore Run',
      rewards: { pirate_rep: 1 },
    });
    const empty = captureStructuredOutput('mission_view', {
      template_id: 'mission-ore-run',
      title: 'Ore Run',
      rewards: { pirate_rep: 2, pirate_faction: '' },
    });
    const whitespace = captureStructuredOutput('mission_view', {
      template_id: 'mission-ore-run',
      title: 'Ore Run',
      rewards: { pirate_rep: 3, pirate_faction: '  ' },
    });

    expect(missing.stdout).toContain('pirate rep +1');
    expect(missing.stdout).not.toContain('pirate rep +1 (');
    expect(empty.stdout).toContain('pirate rep +2');
    expect(empty.stdout).not.toContain('pirate rep +2 (');
    expect(whitespace.stdout).toContain('pirate rep +3');
    expect(whitespace.stdout).not.toContain('pirate rep +3 (');
  });

  // KD-11: prove summarizeRewards pirate_faction via get_active_missions (maxCellWidth 64), not the 32-wide missions list.
  test('get_active_missions summarizeRewards includes pirate_faction parenthetical', () => {
    const withFaction = captureStructuredOutput('mission_active', {
      message: 'Active missions',
      missions: {
        active: [
          {
            mission_id: 'mission-pirate-1',
            title: 'Crew Strike',
            type: 'combat',
            difficulty: 2,
            rewards: { pirate_rep: 5, pirate_faction: 'pirate_kael' },
          },
        ],
        max_missions: 5,
      },
    });
    const missingFaction = captureStructuredOutput('mission_active', {
      message: 'Active missions',
      missions: {
        active: [
          {
            mission_id: 'mission-pirate-2',
            title: 'Open Season',
            type: 'combat',
            difficulty: 1,
            rewards: { pirate_rep: 4 },
          },
        ],
        max_missions: 5,
      },
    });
    const emptyFaction = captureStructuredOutput('mission_active', {
      message: 'Active missions',
      missions: {
        active: [
          {
            mission_id: 'mission-pirate-3',
            title: 'All Crews',
            type: 'combat',
            difficulty: 1,
            rewards: { pirate_rep: 3, pirate_faction: '' },
          },
        ],
        max_missions: 5,
      },
    });

    expect(withFaction.stderr).toBe('');
    expect(withFaction.stdout).toContain('pirate rep +5 (pirate_kael)');
    expect(missingFaction.stdout).toContain('pirate rep +4');
    expect(missingFaction.stdout).not.toContain('pirate rep +4 (');
    expect(emptyFaction.stdout).toContain('pirate rep +3');
    expect(emptyFaction.stdout).not.toContain('pirate rep +3 (');
  });

  test('complete_mission prints unlocks and recipes unlocked without choosing a next mission', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-archive',
        title: 'The Archive',
        credits_earned: 100,
        message: 'Mission complete. Rewards claimed.',
        chain_next: 'chain-mission-id',
        recipes_unlocked: ['alloy_plate', 'field_ration'],
        unlocks: [
          {
            available: false,
            mission: { mission_id: 'zulu_followup', title: 'Zulu Followup' },
            still_requires: [
              {
                mission: { mission_id: 'earlier_zulu', title: 'Earlier Zulu', system_id: 'veiled_reach' },
                next_step: { mission_id: 'earlier_zulu', title: 'Earlier Zulu' },
              },
            ],
          },
          {
            available: true,
            mission: {
              mission_id: 'alpha_followup',
              title: 'Alpha Followup',
              base_id: 'memorial_station',
              base_name: 'First Step Memorial Station',
              system_id: 'first_step',
              system_name: 'First Step',
            },
            still_requires: [
              {
                mission: {
                  mission_id: 'joining_the_investigators',
                  title: 'Joining the Investigators',
                  base_id: 'old_yard',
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
            ],
          },
          {
            available: true,
            mission: { mission_id: 'system_only', title: 'System Only', system_id: 'sol', system_name: 'Sol' },
          },
        ],
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Recipes unlocked: alloy_plate, field_ration');
    expect(stdout).toContain('Next: chain-mission-id');
    expect(stdout).toContain(`Unlocks:
  Zulu Followup (zulu_followup)
    Available: no
    Earlier Zulu (earlier_zulu)
      System: veiled_reach
      Next: Earlier Zulu (earlier_zulu)
  Alpha Followup (alpha_followup)
    Available: yes
    Station: First Step Memorial Station (memorial_station)
    System: First Step (first_step)
    Joining the Investigators (joining_the_investigators)
      Station: old_yard
      Next: First Brief (first_brief)
        Station: First Step Memorial Station (memorial_station)
        System: First Step (first_step)
  System Only (system_only)
    Available: yes
    System: Sol (sol)`);
    expect(stdout.indexOf('Recipes unlocked:')).toBeLessThan(stdout.indexOf('Next: chain-mission-id'));
    expect(stdout.indexOf('Next: chain-mission-id')).toBeLessThan(stdout.indexOf('Unlocks:'));
    expect(stdout.indexOf('Unlocks:')).toBeLessThan(stdout.indexOf('Mission complete. Rewards claimed.'));
    expect(stdout.indexOf('Zulu Followup')).toBeLessThan(stdout.indexOf('Alpha Followup'));
    expect(stdout.indexOf('Alpha Followup')).toBeLessThan(stdout.indexOf('System Only'));
    const systemOnly = stdout.slice(stdout.indexOf('System Only (system_only)'));
    expect(systemOnly).not.toContain('Station:');
    expect(systemOnly).not.toContain('Next:');
    expect(stdout).not.toContain('Next: Alpha Followup');
    expect(stdout).not.toContain('Next: Zulu Followup');
    expect(stdout).not.toContain('recipe_locked');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission prints notes received in order and leaves recipes unlocked', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-docs',
        title: 'Documents',
        credits_earned: 10,
        message: 'Done.',
        recipes_unlocked: ['alloy_plate'],
        chain_next: 'chain-mission-id',
        notes_received: [
          { title: 'Survey log', note_id: 'note-1' },
          { note_id: 'note-2' },
          { title: 'Untitled chart' },
          { content: 'full body', created_by: 'Ada' },
          'nope',
        ],
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Recipes unlocked: alloy_plate');
    expect(stdout).toContain('Notes received:');
    expect(stdout).toContain('  Survey log (note-1)');
    expect(stdout).toContain('\n  note-2\n');
    expect(stdout).toContain('  Untitled chart\n');
    expect(stdout).not.toContain('note-2 (');
    expect(stdout).not.toContain('Untitled chart (');
    expect(stdout).not.toContain('full body');
    expect(stdout).not.toContain('Ada');
    expect(stdout).not.toContain('nope');
    expect(stdout.indexOf('Recipes unlocked:')).toBeLessThan(stdout.indexOf('Notes received:'));
    expect(stdout.indexOf('Notes received:')).toBeLessThan(stdout.indexOf('Next: chain-mission-id'));
    expect(stdout.indexOf('Survey log (note-1)')).toBeLessThan(stdout.indexOf('\n  note-2'));
    expect(stdout.indexOf('\n  note-2')).toBeLessThan(stdout.indexOf('Untitled chart'));
    expect(stdout).not.toContain('=== Response ===');
  });

  test('complete_mission omits an empty or missing notes_received array', () => {
    const extras = [{}, { notes_received: [] }, { notes_received: 'note-1' }, { notes_received: [null, 'nope', {}] }];
    for (const extra of extras) {
      const { stdout, stderr } = captureStructuredOutput('mission_complete', {
        details: {
          mission_id: 'mission-plain',
          title: 'Plain',
          credits_earned: 1,
          message: 'Done.',
          recipes_unlocked: ['alloy_plate'],
          ...extra,
        },
      });
      expect(stderr).toBe('');
      expect(stdout).toContain('Recipes unlocked: alloy_plate');
      expect(stdout).not.toContain('Notes received');
      expect(stdout).not.toContain('=== Response ===');
    }
  });

  test('complete_mission omits empty or missing unlocks and recipe lists', () => {
    const extras = [
      {},
      { unlocks: [], recipes_unlocked: [] },
      { unlocks: 'zulu_followup', recipes_unlocked: 'alloy_plate' },
      { unlocks: [null, 'nope'], recipes_unlocked: [1, null] },
    ];
    for (const extra of extras) {
      const { stdout, stderr } = captureStructuredOutput('mission_complete', {
        details: {
          mission_id: 'mission-plain',
          title: 'Plain',
          credits_earned: 1,
          message: 'Done.',
          chain_next: 'chain-mission-id',
          ...extra,
        },
      });
      expect(stderr).toBe('');
      expect(stdout).toContain('Next: chain-mission-id');
      expect(stdout).not.toContain('Unlocks');
      expect(stdout).not.toContain('Recipes unlocked');
      expect(stdout).not.toContain('recipe_locked');
      expect(stdout).not.toContain('=== Response ===');
    }
  });

  test('view_completed_mission prints unlocks and appends unlock_recipes on the reward summary', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_view', {
      ...completedMissionDetailFixture,
      rewards: {
        ...completedMissionDetailFixture.rewards,
        unlock_recipes: ['alloy_plate', 'field_ration'],
      },
      unlocks: [
        {
          available: false,
          mission: { mission_id: 'zulu_followup', title: 'Zulu Followup' },
        },
      ],
    });
    const empty = captureStructuredOutput('mission_view', {
      ...completedMissionDetailFixture,
      rewards: { ...completedMissionDetailFixture.rewards, unlock_recipes: [] },
      unlocks: [],
    });
    const onlyRecipes = captureStructuredOutput('mission_view', {
      template_id: 'mission-recipes',
      title: 'Recipe Lesson',
      rewards: { unlock_recipes: ['alloy_plate'] },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain(
      'Rewards: 7,500 cr; 25 ore_iron; reputation +3; pirate rep +1 (pirate_kael); piloting +25 XP; unlock recipes alloy_plate, field_ration',
    );
    expect(stdout).toContain('Next: mission-refinery-check');
    expect(stdout.indexOf('Next: mission-refinery-check')).toBeLessThan(stdout.indexOf('Unlocks:'));
    expect(stdout).toContain(`Unlocks:
  Zulu Followup (zulu_followup)
    Available: no`);
    expect(stdout).not.toContain('recipe_locked');
    expect(stdout).not.toContain('=== Response ===');
    expect(empty.stdout).toContain(
      'Rewards: 7,500 cr; 25 ore_iron; reputation +3; pirate rep +1 (pirate_kael); piloting +25 XP',
    );
    expect(empty.stdout).not.toContain('unlock recipes');
    expect(empty.stdout).not.toContain('Unlocks');
    expect(onlyRecipes.stdout).toContain('Rewards: unlock recipes alloy_plate');
    expect(onlyRecipes.stdout).not.toContain('recipe_locked');
  });

  test('mission reward summaries append unlock_recipes and omit an empty or missing list', () => {
    const withRecipes = captureStructuredOutput('mission_active', {
      message: 'Active missions',
      missions: {
        active: [
          {
            mission_id: 'mission-recipes',
            title: 'Recipe Lesson',
            rewards: { credits: 10, unlock_recipes: ['alloy_plate', 'field_ration'] },
          },
        ],
        max_missions: 5,
      },
    });
    const omitted = captureStructuredOutput('mission_active', {
      message: 'Active missions',
      missions: {
        active: [{ mission_id: 'mission-plain', title: 'Plain', rewards: { credits: 10 } }],
        max_missions: 5,
      },
    });
    const empty = captureStructuredOutput('mission_active', {
      message: 'Active missions',
      missions: {
        active: [{ mission_id: 'mission-empty', title: 'Empty', rewards: { credits: 10, unlock_recipes: [] } }],
        max_missions: 5,
      },
    });
    const onlyRecipes = captureStructuredOutput('mission_active', {
      message: 'Active missions',
      missions: {
        active: [{ mission_id: 'mission-only', title: 'Only', rewards: { unlock_recipes: ['alloy_plate'] } }],
        max_missions: 5,
      },
    });

    expect(withRecipes.stderr).toBe('');
    expect(withRecipes.stdout).toContain('10 cr; unlock recipes alloy_plate, field_ration');
    expect(omitted.stdout).toContain('10 cr');
    expect(omitted.stdout).not.toContain('unlock recipes');
    expect(empty.stdout).toContain('10 cr');
    expect(empty.stdout).not.toContain('unlock recipes');
    expect(onlyRecipes.stdout).toContain('unlock recipes alloy_plate');
    expect(onlyRecipes.stdout).not.toContain('recipe_locked');
  });

  function missionColumn(stdout: string, missionId: string, header: string): string {
    const lines = stdout.split('\n');
    const headerLine = lines.find((line) => line.split(' | ').some((cell) => cell.trim() === header));
    const row = lines.find((line) => line.split(' | ').some((cell) => cell.trim() === missionId));
    if (!headerLine || !row) return '';
    const index = headerLine.split(' | ').findIndex((cell) => cell.trim() === header);
    return row.split(' | ')[index]?.trim() ?? '';
  }

  test('mission reward summaries print piloting_xp apart from skill_xp, including 0', () => {
    const boardRewards = '1800 cr; mining XP +55';
    const activeRewards = '1800 cr; mining XP +55; rep +3; pirate rep +1 (pirate_kael)';
    expect(boardRewards.length).toBeLessThanOrEqual(32);
    expect(boardRewards.length + '; Piloting XP: 40'.length).toBeGreaterThan(32);
    expect(activeRewards.length).toBeLessThanOrEqual(64);
    expect(activeRewards.length + '; Piloting XP: 40'.length).toBeGreaterThan(64);

    const board = captureStructuredOutput('mission_list', {
      missions: [
        {
          mission_id: 'mission-route',
          title: 'Route',
          rewards: { credits: 1800, skill_xp: { mining: 55 }, piloting_xp: 40 },
        },
      ],
    });
    const active = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-route',
            title: 'Route',
            rewards: {
              credits: 1800,
              skill_xp: { mining: 55, piloting: 0 },
              reputation: 3,
              pirate_rep: 1,
              pirate_faction: 'pirate_kael',
              piloting_xp: 40,
            },
          },
        ],
        max_missions: 5,
      },
    });
    const accepted = captureStructuredOutput('mission_accept', {
      missions: {
        active: [
          {
            mission_id: 'mission-accept',
            title: 'Accepted',
            rewards: {
              credits: 1800,
              skill_xp: { mining: 55 },
              reputation: 3,
              pirate_rep: 1,
              pirate_faction: 'pirate_kael',
              piloting_xp: 40,
            },
          },
        ],
        max_missions: 5,
      },
    });
    const abandoned = captureStructuredOutput('mission_abandon', {
      missions: {
        active: [
          { mission_id: 'mission-abandon', title: 'Left', rewards: { skill_xp: { hauling: 4 }, piloting_xp: 0 } },
        ],
        max_missions: 5,
      },
    });
    const zeroOnly = captureStructuredOutput('mission_list', {
      missions: [{ mission_id: 'mission-zero', title: 'Zero', rewards: { credits: 0, piloting_xp: 0 } }],
    });
    const negativeZero = captureStructuredOutput('mission_active', {
      missions: {
        active: [{ mission_id: 'mission-neg', title: 'Neg', rewards: { piloting_xp: -0 } }],
        max_missions: 5,
      },
    });
    const fraction = captureStructuredOutput('mission_active', {
      missions: {
        active: [{ mission_id: 'mission-frac', title: 'Frac', rewards: { piloting_xp: 1.5 } }],
        max_missions: 5,
      },
    });
    const big = captureStructuredOutput('mission_active', {
      missions: {
        active: [{ mission_id: 'mission-big', title: 'Big', rewards: { piloting_xp: 9007199254740993n } }],
        max_missions: 5,
      },
    });
    const omitted = captureStructuredOutput('mission_list', {
      missions: [
        {
          mission_id: 'mission-omit',
          title: 'Omit',
          rewards: { credits: 10, skill_xp: { piloting: 25 } },
          piloting_xp: 99,
        },
      ],
    });
    const completed = captureStructuredOutput('mission_view', {
      ...completedMissionDetailFixture,
      rewards: { ...completedMissionDetailFixture.rewards, piloting_xp: 12 },
    });
    const completedZero = captureStructuredOutput('mission_view', {
      template_id: 'mission-zero',
      title: 'Zero',
      rewards: { piloting_xp: 0, skill_xp: { piloting: 25 } },
    });
    const completedOmitted = captureStructuredOutput('mission_view', completedMissionDetailFixture);
    const completedRecipes = captureStructuredOutput('mission_view', {
      template_id: 'mission-recipes',
      title: 'Recipe Lesson',
      rewards: { unlock_recipes: ['alloy_plate'], piloting_xp: 3, skill_xp: { piloting: 1 } },
    });

    expect(board.stderr).toBe('');
    expect(missionColumn(board.stdout, 'mission-route', 'Rewards')).toBe(boardRewards);
    expect(missionColumn(board.stdout, 'mission-route', 'Piloting XP')).toBe('40');
    expect(board.stdout).not.toContain('Pilot...');
    expect(board.stdout).not.toContain('Piloting XP:');
    expect(active.stderr).toBe('');
    expect(missionColumn(active.stdout, 'mission-route', 'Rewards')).toBe(activeRewards);
    expect(missionColumn(active.stdout, 'mission-route', 'Piloting XP')).toBe('40');
    expect(active.stdout).not.toContain('Pilot...');
    expect(active.stdout).not.toContain('piloting XP +40');
    expect(active.stdout).not.toContain('piloting XP +0');
    expect(accepted.stderr).toBe('');
    expect(accepted.stdout).toContain('=== Active Missions ===');
    expect(missionColumn(accepted.stdout, 'mission-accept', 'Rewards')).toBe(activeRewards);
    expect(missionColumn(accepted.stdout, 'mission-accept', 'Piloting XP')).toBe('40');
    expect(accepted.stdout).not.toContain('Pilot...');
    expect(abandoned.stderr).toBe('');
    expect(missionColumn(abandoned.stdout, 'mission-abandon', 'Rewards')).toBe('hauling XP +4');
    expect(missionColumn(abandoned.stdout, 'mission-abandon', 'Piloting XP')).toBe('0');
    expect(abandoned.stdout).not.toContain('Piloting XP:');
    expect(missionColumn(zeroOnly.stdout, 'mission-zero', 'Piloting XP')).toBe('0');
    expect(missionColumn(zeroOnly.stdout, 'mission-zero', 'Rewards')).toBe('');
    expect(zeroOnly.stdout).not.toContain('0 cr');
    expect(zeroOnly.stdout).not.toContain('Piloting XP:');
    expect(missionColumn(negativeZero.stdout, 'mission-neg', 'Piloting XP')).toBe('0');
    expect(negativeZero.stdout).not.toContain('-0');
    expect(missionColumn(fraction.stdout, 'mission-frac', 'Piloting XP')).toBe('1.5');
    expect(missionColumn(big.stdout, 'mission-big', 'Piloting XP')).toBe('9007199254740993');
    expect(big.stdout).not.toContain('...');
    expect(omitted.stdout).toContain('10 cr; piloting XP +25');
    expect(omitted.stdout).not.toContain('Piloting XP');
    expect(omitted.stdout).not.toContain('99');
    expect(completed.stdout).toContain(
      'Rewards: 7,500 cr; 25 ore_iron; reputation +3; pirate rep +1 (pirate_kael); piloting +25 XP; Piloting XP: 12',
    );
    expect(completed.stdout).not.toContain('piloting +12 XP');
    expect(completed.stdout).not.toContain('piloting +37 XP');
    expect(completedZero.stdout).toContain('Rewards: piloting +25 XP; Piloting XP: 0');
    expect(completedOmitted.stdout).toContain(
      'Rewards: 7,500 cr; 25 ore_iron; reputation +3; pirate rep +1 (pirate_kael); piloting +25 XP',
    );
    expect(completedOmitted.stdout).not.toContain('Piloting XP:');
    expect(completedRecipes.stdout).toContain('Rewards: piloting +1 XP; Piloting XP: 3; unlock recipes alloy_plate');

    for (const piloting_xp of [Number.NaN, Number.POSITIVE_INFINITY, '40', null, true] as const) {
      const listed = captureStructuredOutput('mission_active', {
        missions: {
          active: [{ mission_id: 'mission-bad', title: 'Bad', rewards: { credits: 10, piloting_xp } }],
          max_missions: 5,
        },
      });
      const viewed = captureStructuredOutput('mission_view', {
        template_id: 'mission-bad',
        title: 'Bad',
        rewards: { credits: 10, piloting_xp },
      });
      expect(listed.stdout).toContain('10 cr');
      expect(listed.stdout).not.toContain('Piloting XP');
      expect(viewed.stdout).toContain('Rewards: 10 cr');
      expect(viewed.stdout).not.toContain('Piloting XP');
    }
  });

  test('complete_mission receipt has no piloting line and remaining missions keep the column', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_complete', {
      details: {
        mission_id: 'mission-delivery-1',
        title: 'Food Delivery',
        credits_earned: 1,
        message: 'Mission complete. Rewards claimed.',
        skill_xp_gained: { piloting: 25 },
        piloting_xp: 40,
        rewards: { piloting_xp: 40, skill_xp: { piloting: 25 } },
      },
      missions: {
        active: [
          {
            mission_id: 'mission-left',
            title: 'Still Going',
            rewards: { credits: 1800, skill_xp: { mining: 55 }, piloting_xp: 7 },
          },
        ],
        max_missions: 5,
      },
    });
    const tableAt = stdout.indexOf('=== Active Missions ===');
    const receipt = stdout.slice(0, tableAt);

    expect(stderr).toBe('');
    expect(tableAt).toBeGreaterThan(stdout.indexOf('=== Mission Complete: Food Delivery ==='));
    expect(receipt).toContain('Skill XP: piloting +25');
    expect(receipt).not.toContain('Piloting XP');
    expect(receipt).not.toContain('40');
    expect(missionColumn(stdout, 'mission-left', 'Rewards')).toBe('1800 cr; mining XP +55');
    expect(missionColumn(stdout, 'mission-left', 'Piloting XP')).toBe('7');
    expect(stdout).not.toContain('Pilot...');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('formats empire policy snapshots without raw JSON fallback', () => {
    const { stdout, stderr } = captureStructuredOutput('get_empire_info', empireInfoFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Empire Policies ===');
    expect(stdout).toContain('solarian');
    expect(stdout).toContain('voidborn');
    expect(stdout).toContain('Fee 5,000 cr, min balance 25,000 cr, min rep 40');
    expect(stdout).toContain('Auto-approved');
    expect(stdout).toContain('Sales 1%, income 5%, property 0.5%, foreign default 3%');
    expect(stdout).toContain('unstable_core');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test('get_active_missions formats nested active mission state instead of generic OK', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', activeMissionsFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Active Missions ===');
    expect(stdout).toContain('Distress Call: CombatDummy6');
    expect(stdout).toContain('mission-distress-wealthyminer2023');
    expect(stdout).toContain('Rescue WealthyMiner2023 WealthyMiner2023 0/1');
    expect(stdout).toContain('Issuing Base');
    expect(stdout).toContain('Earth Station');
    expect(stdout).toContain('Deliver Food Rations food_rations earth_station 0/5 cargo:2 s...');
    expect(stdout).toContain('piloting XP +50');
    expect(stdout).toContain(
      'Distress Call: CombatDummy6 (mission-distress-combatdummy6): Rescue CombatDummy6 in Markab before the distress signal expires.',
    );
    expect(stdout).toContain(
      'Distress Call: WealthyMiner2023 (mission-distress-wealthyminer2023): Rescue WealthyMiner2023 in Electra before the distress signal expires.',
    );
    expect(stdout).toContain(
      'Faction Supply Delivery (mission-faction-delivery-1): Deliver faction supplies to the contract issuer.',
    );
    expect(stdout).toContain('missions 3/5');
    expect(
      stdout.indexOf(
        'Faction Supply Delivery (mission-faction-delivery-1): Deliver faction supplies to the contract issuer.',
      ),
    ).toBeLessThan(stdout.indexOf('missions 3/5'));
    expect(stdout).not.toContain('OK: Active missions');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');

    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Issuing Base'));
    expect(header).toBeDefined();
    expect(cells(header ?? '')).toEqual([
      'Title',
      'ID',
      'Type',
      'Difficulty',
      'Issuing Base',
      'Objectives',
      'Rewards',
      'Expires',
    ]);
    expect(header).not.toContain('Community');
    expect(header).not.toContain('Description');

    const objectivesIndex = cells(header ?? '').indexOf('Objectives');
    const delivery = stdout.split('\n').find((line) => line.includes('|') && line.includes('Faction Supply Delivery'));
    const distress = stdout.split('\n').find((line) => line.includes('|') && line.includes('CombatDummy6'));
    expect(cells(delivery ?? '')[objectivesIndex]).toBe(
      'Deliver Food Rations food_rations earth_station 0/5 cargo:2 s...',
    );
    expect(cells(distress ?? '')[objectivesIndex]).toBe('Rescue CombatDummy6 CombatDummy6 0/1');
    expect(cells(distress ?? '')[objectivesIndex]).not.toContain('cargo:');
    expect(cells(distress ?? '')[objectivesIndex]).not.toContain('storage:');
  });

  test('get_active_missions prints a counting base name and a differing target_base', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-destination-name',
            title: 'Named Delivery',
            type: 'delivery',
            issuing_base: 'Nova Station',
            objectives: [
              {
                description: 'Deliver Supplies',
                target_base_name: 'Kepler Hub',
                target_base: 'kepler_hub',
                current: 0,
                required: 1,
              },
            ],
            rewards: {},
          },
          {
            mission_id: 'mission-destination-id',
            title: 'ID Delivery',
            type: 'delivery',
            issuing_base_id: 'nova_station',
            objectives: [
              {
                description: 'Deliver Parts',
                target_base: 'frontier_cache',
                current: 0,
                required: 2,
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Deliver Supplies Kepler Hub kepler_hub 0/1');
    expect(stdout).not.toContain('(kepler_hub)');
    expect(stdout).not.toContain('id kepler_hub');
    expect(stdout).toContain('Deliver Parts frontier_cache 0/2');
    expect(stdout).toContain('nova_station');
  });

  test('get_active_missions prints bounty target_player and falls back to target_player_id', () => {
    const named = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-bounty-kestrel-1',
            title: 'Hunt Kestrel',
            type: 'bounty',
            objectives: [
              {
                type: 'kill_player',
                description: 'Destroy Kestrel',
                target_player: 'Kestrel',
                target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
                current: 0,
                required: 1,
              },
            ],
            rewards: {},
          },
          {
            mission_id: 'mission-faction-delivery-1',
            title: 'Faction Supply Delivery',
            type: 'delivery',
            objectives: [
              {
                completed: false,
                current: 0,
                description: 'Deliver Food Rations',
                item_id: 'food_rations',
                required: 5,
                target_base: 'earth_station',
                type: 'deliver_item',
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    const idOnly = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-bounty-id-only',
            title: 'Hunt by ID',
            type: 'bounty',
            objectives: [
              {
                type: 'kill_player',
                description: 'Destroy Kestrel',
                target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
                current: 0,
                required: 1,
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });

    expect(named.stderr).toBe('');
    expect(named.stdout).toContain('Destroy Kestrel Kestrel 0/1');
    expect(named.stdout).not.toContain('9c8913b2cf825728a2404c9e4c4d7afb');
    expect(named.stdout).toContain('Deliver Food Rations food_rations earth_station 0/5');
    expect(named.stdout).not.toContain('cargo:');
    expect(named.stdout).not.toContain('storage:');
    expect(idOnly.stderr).toBe('');
    expect(idOnly.stdout).toContain('9c8913b2cf825728a2404c9e4c4d7afb');
  });

  test('get_active_missions appends cargo and storage counts when present', () => {
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const capture = (objectives: Record<string, unknown>[]) =>
      captureStructuredOutput('mission_active', {
        missions: {
          active: [
            {
              mission_id: 'mission-inventory-1',
              title: 'Inventory Check',
              type: 'delivery',
              objectives,
              rewards: {},
            },
          ],
          max_missions: 5,
        },
      });
    const objectivesCell = (stdout: string) => {
      const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Objectives'));
      const row = stdout.split('\n').find((line) => line.includes('|') && line.includes('Inventory Check'));
      const index = cells(header ?? '').indexOf('Objectives');
      return cells(row ?? '')[index];
    };

    const both = capture([
      {
        description: 'Deliver Food Rations',
        item_id: 'food_rations',
        current: 0,
        required: 5,
        target_base: 'earth_station',
        type: 'deliver_item',
        in_cargo: 2,
        in_storage: 3,
      },
    ]);
    expect(both.stderr).toBe('');
    expect(objectivesCell(both.stdout)).toBe('Deliver Food Rations food_rations earth_station 0/5 cargo:2 s...');
    expect(both.stdout).not.toContain('=== Response ===');
    expect(both.stdout).not.toContain('[object Object]');

    const cargoOnly = capture([
      {
        description: 'Deliver Food Rations',
        current: 0,
        required: 5,
        in_cargo: 2,
      },
    ]);
    expect(objectivesCell(cargoOnly.stdout)).toBe('Deliver Food Rations 0/5 cargo:2');
    expect(cargoOnly.stdout).not.toContain('storage:');

    const storageOnly = capture([
      {
        description: 'Deliver Food Rations',
        current: 0,
        required: 5,
        in_storage: 3,
      },
    ]);
    expect(objectivesCell(storageOnly.stdout)).toBe('Deliver Food Rations 0/5 storage:3');
    expect(storageOnly.stdout).not.toContain('cargo:');

    const zeros = capture([
      {
        description: 'Deliver Food Rations',
        current: 0,
        required: 5,
        in_cargo: 0,
        in_storage: 0,
      },
    ]);
    expect(objectivesCell(zeros.stdout)).toBe('Deliver Food Rations 0/5 cargo:0 storage:0');
  });

  test('get_active_missions omits cargo/storage tokens that are not finite numbers', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-inventory-invalid',
            title: 'Invalid Inventory',
            type: 'delivery',
            objectives: [
              {
                description: 'Deliver cargo',
                current: 0,
                required: 5,
                in_cargo: Number.NaN,
                in_storage: Number.POSITIVE_INFINITY,
              },
              {
                description: 'Pickup cargo',
                current: 1,
                required: 2,
                in_cargo: '2',
                in_storage: { count: 1 },
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Deliver cargo 0/5');
    expect(stdout).toContain('Pickup cargo 1/2');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('cargo:');
    expect(stdout).not.toContain('storage:');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_active_missions reads inventory from the objective, including nested progress', () => {
    const nested = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-distress-nested',
            title: 'Distress Nested',
            type: 'distress',
            objectives: [
              {
                description: 'Rescue CombatDummy6',
                progress: { current: 0, required: 1 },
                target: { name: 'CombatDummy6', system_id: 'markab' },
                type: 'distress_rescue',
                in_cargo: 2,
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    expect(nested.stderr).toBe('');
    expect(nested.stdout).toContain('Rescue CombatDummy6 CombatDummy6 0/1 cargo:2');
    expect(nested.stdout).not.toContain('storage:');
    expect(nested.stdout).not.toContain('=== Response ===');
    expect(nested.stdout).not.toContain('[object Object]');

    const scalar = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-scalar-progress',
            title: 'Scalar Progress',
            type: 'delivery',
            objectives: [
              {
                description: 'Deliver cargo',
                progress: 'halfway',
                in_storage: 4,
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    expect(scalar.stdout).toContain('Deliver cargo halfway storage:4');

    const inventoryOnly = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-inventory-only',
            title: 'Inventory Only',
            type: 'delivery',
            objectives: [
              {
                description: 'Deliver cargo',
                in_cargo: 2,
                in_storage: 3,
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    expect(inventoryOnly.stdout).toContain('Deliver cargo cargo:2 storage:3');

    const mixed = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-multi-objective',
            title: 'Multi Objective',
            type: 'delivery',
            objectives: [
              {
                description: 'Deliver Food Rations',
                current: 0,
                required: 5,
                in_cargo: 2,
              },
              {
                description: 'Rescue CombatDummy6',
                current: 1,
                required: 1,
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    expect(mixed.stdout).toContain('Deliver Food Rations 0/5 cargo:2; Rescue CombatDummy6 1/1');
  });

  test('get_active_missions prefers item_name over item_id when no location target is present', () => {
    const named = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-craft-item-name',
            title: 'Craft Pickup',
            type: 'crafting',
            objectives: [
              {
                description: 'Deliver cargo',
                item_name: 'Iron Ore',
                item_id: 'ore_iron',
                current: 0,
                required: 4,
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    expect(named.stderr).toBe('');
    expect(named.stdout).toContain('Deliver cargo Iron Ore 0/4');
    expect(named.stdout).not.toContain('ore_iron');
    expect(named.stdout).not.toContain('=== Response ===');
    expect(named.stdout).not.toContain('[object Object]');

    const withBase = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-deliver-item-name',
            title: 'Named Delivery',
            type: 'delivery',
            objectives: [
              {
                description: 'Deliver cargo',
                item_name: 'Iron Ore',
                item_id: 'ore_iron',
                target_base: 'earth_station',
                current: 0,
                required: 4,
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    expect(withBase.stdout).toContain('Deliver cargo Iron Ore earth_station 0/4');
    expect(withBase.stdout).not.toContain('ore_iron');
  });

  test('get_active_missions appends the counting base without dropping item, player, or system text', () => {
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const objectiveCell = (command: string, body: Record<string, unknown>, title: string) => {
      const { stdout, stderr } = captureStructuredOutput(command, body);
      expect(stderr).toBe('');
      const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Objectives'));
      const row = stdout.split('\n').find((line) => line.includes('|') && line.includes(title));
      const index = cells(header ?? '').indexOf('Objectives');
      return { stdout, cell: cells(row ?? '')[index] };
    };
    const active = (objectives: Record<string, unknown>[], command = 'mission_active') =>
      objectiveCell(
        command,
        {
          missions: {
            active: [
              {
                mission_id: 'mission-count-base',
                title: 'Count Base',
                type: 'delivery',
                objectives,
                rewards: {},
              },
            ],
            max_missions: 1,
          },
        },
        'Count Base',
      );

    const named = active([
      {
        description: 'Buy ore',
        item_name: 'Iron Ore',
        item_id: 'ore_iron',
        target_base_name: 'Kepler Hub',
        target_base: 'kepler_hub',
        target_base_id: 'ignored_board_id',
        current: 0,
        required: 1,
      },
    ]);
    expect(named.cell).toBe('Buy ore Iron Ore Kepler Hub kepler_hub 0/1');
    expect(named.stdout).not.toContain('ore_iron');
    expect(named.stdout).not.toContain('ignored_board_id');
    expect(named.stdout).not.toContain('(kepler_hub)');
    expect(named.stdout).not.toContain('id kepler_hub');
    expect(named.stdout).not.toContain('station Kepler');

    const same = active([
      {
        description: 'Buy ore',
        item_id: 'ore_iron',
        target_base_name: 'kepler_hub',
        target_base: 'kepler_hub',
        current: 0,
        required: 1,
      },
    ]);
    expect(same.cell).toBe('Buy ore ore_iron kepler_hub 0/1');

    const spaced = active([
      {
        description: 'Buy ore',
        item_name: 'Ore',
        target_base_name: ' Hub ',
        target_base: 'hub',
        current: 1,
        required: 2,
      },
    ]);
    expect(spaced.cell).toBe('Buy ore Ore  Hub  hub 1/2');

    const blank = active([
      {
        description: 'Buy ore',
        item_name: 'Ore',
        target_base_name: '   ',
        target_base: '',
        current: 0,
        required: 1,
      },
    ]);
    expect(blank.cell).toBe('Buy ore Ore 0/1');

    const omitted = active([
      {
        description: 'Buy ore',
        item_name: 'Ore',
        current: 0,
        required: 1,
      },
    ]);
    expect(omitted.cell).toBe('Buy ore Ore 0/1');

    const nonString = active([
      {
        description: 'Buy ore',
        item_name: 'Ore',
        target_base_name: 4,
        target_base: { id: 'hub' },
        current: 0,
        required: 1,
      },
    ]);
    expect(nonString.cell).toBe('Buy ore Ore 0/1');
    expect(nonString.stdout).not.toContain('[object Object]');
    expect(nonString.stdout).not.toContain('hub');

    const player = active([
      {
        description: 'Destroy Kestrel',
        target_player: 'Kestrel',
        target_player_id: 'player_kestrel',
        target_base_name: 'Kepler Hub',
        current: 0,
        required: 1,
      },
    ]);
    expect(player.cell).toBe('Destroy Kestrel Kestrel Kepler Hub 0/1');
    expect(player.stdout).not.toContain('player_kestrel');

    const system = active([
      {
        description: 'Visit',
        system_name: 'Sol',
        item_name: 'Ore',
        target_base: 'earth_station',
        current: 0,
        required: 1,
      },
    ]);
    expect(system.cell).toBe('Visit Sol earth_station 0/1');

    const objectives = [
      {
        description: 'Buy ore',
        item_name: 'Ore',
        target_base_name: 'Kepler Hub',
        target_base: 'kepler_hub',
        current: 0,
        required: 1,
      },
    ];
    const accepted = active(objectives, 'mission_accept');
    const abandoned = active(objectives, 'mission_abandon');
    expect(accepted.cell).toBe('Buy ore Ore Kepler Hub kepler_hub 0/1');
    expect(abandoned.cell).toBe(accepted.cell);

    const board = objectiveCell(
      'mission_list',
      {
        missions: [
          {
            mission_id: 'board-delivery-1',
            title: 'Board Delivery',
            type: 'delivery',
            objectives: [
              {
                description: 'Deliver ore',
                item_id: 'ore_iron',
                target_base_name: 'Kepler Hub',
                target_base: 'kepler_hub',
                target_base_id: 'kepler_id',
              },
            ],
          },
        ],
      },
      'Board Delivery',
    );
    expect(board.cell).toBe('Deliver ore Kepler Hub');
    expect(board.stdout).not.toContain('ore_iron');
    expect(board.stdout).not.toContain('kepler_hub');
    expect(board.stdout).not.toContain('kepler_id');
  });

  test('get_active_missions shows community percent and progress in an optional Community column', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', activeMissionsCommunityFixture);
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community'));
    const row = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community Ore Drive'));
    const communityIndex = cells(header ?? '').indexOf('Community');

    expect(stderr).toBe('');
    expect(header).toBeDefined();
    expect(cells(row ?? '')[communityIndex]).toContain('12.5%');
    expect(cells(row ?? '')[communityIndex]).toContain('ore_iron: 90/720');
    expect(stdout).toContain(
      'Community Ore Drive (mission-community-ore-1): Contribute iron ore to the faction stockpile.',
    );
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test('get_active_missions Community cell is yes when only the boolean is set', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-community-yes',
            title: 'Community Flag',
            type: 'delivery',
            community: true,
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community'));
    const row = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community Flag'));
    const communityIndex = cells(header ?? '').indexOf('Community');

    expect(stderr).toBe('');
    expect(header).toBeDefined();
    expect(cells(row ?? '')[communityIndex]).toBe('yes');
    expect(cells(row ?? '')[communityIndex]).not.toContain('no');
    expect(cells(row ?? '')[communityIndex]).not.toContain('false');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_active_missions hides Community when every row is false or omitted', () => {
    const omitted = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-plain',
            title: 'Ordinary Delivery',
            type: 'delivery',
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    const falseOnly = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-not-community',
            title: 'Private Delivery',
            type: 'delivery',
            community: false,
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });

    expect(omitted.stderr).toBe('');
    expect(omitted.stdout).not.toContain('Community');
    expect(falseOnly.stdout).not.toContain('Community');
    expect(omitted.stdout).not.toContain('=== Response ===');
    expect(falseOnly.stdout).not.toContain('=== Response ===');
  });

  test('get_active_missions hides Community when community is false even with percent and progress', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-openapi-false',
            title: 'Dumped False',
            type: 'delivery',
            community: false,
            community_percent: 1,
            community_progress: { ore_iron: '90/720' },
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('Community');
    expect(stdout).not.toContain('1%');
    expect(stdout).not.toContain('ore_iron: 90/720');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_active_missions shows Community when boolean is omitted but percent or progress is present', () => {
    const both = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-omitted-progress',
            title: 'Omitted Boolean',
            type: 'delivery',
            community_percent: 12.5,
            community_progress: { ore_iron: '90/720' },
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    const zeroPercent = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-zero-percent',
            title: 'Zero Percent',
            type: 'delivery',
            community_percent: 0,
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const bothHeader = both.stdout.split('\n').find((line) => line.includes('|') && line.includes('Community'));
    const bothRow = both.stdout.split('\n').find((line) => line.includes('|') && line.includes('Omitted Boolean'));
    const zeroHeader = zeroPercent.stdout.split('\n').find((line) => line.includes('|') && line.includes('Community'));
    const zeroRow = zeroPercent.stdout.split('\n').find((line) => line.includes('|') && line.includes('Zero Percent'));

    expect(both.stderr).toBe('');
    expect(cells(bothRow ?? '')[cells(bothHeader ?? '').indexOf('Community')]).toBe('12.5% ore_iron: 90/720');
    expect(zeroPercent.stderr).toBe('');
    expect(cells(zeroRow ?? '')[cells(zeroHeader ?? '').indexOf('Community')]).toBe('0%');
    expect(both.stdout).not.toContain('=== Response ===');
    expect(both.stdout).not.toContain('[object Object]');
  });

  test('get_active_missions mixed community and ordinary rows leave ordinary Community cells blank', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-community-ore-1',
            title: 'Community Ore Drive',
            type: 'delivery',
            community: true,
            community_percent: 12.5,
            community_progress: { ore_iron: '90/720' },
            issuing_base: 'Earth Station',
            rewards: {},
          },
          {
            mission_id: 'mission-distress-combatdummy6',
            title: 'Distress Call: CombatDummy6',
            type: 'distress',
            issuing_base: 'Markab Rescue Station',
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community'));
    const headerCells = cells(header ?? '');
    const communityIndex = headerCells.indexOf('Community');
    const communityRow = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community Ore Drive'));
    const distressRow = stdout.split('\n').find((line) => line.includes('|') && line.includes('CombatDummy6'));

    expect(stderr).toBe('');
    expect(headerCells.slice(headerCells.indexOf('Type'), headerCells.indexOf('Objectives') + 1)).toEqual([
      'Type',
      'Community',
      'Difficulty',
      'Issuing Base',
      'Objectives',
    ]);
    expect(cells(communityRow ?? '')[communityIndex]).toBe('12.5% ore_iron: 90/720');
    expect(cells(distressRow ?? '')[communityIndex]).toBe('');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test('get_active_missions no-community header stays Type | Difficulty | Issuing Base | Objectives', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', activeMissionsFixture);
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Issuing Base'));

    expect(stderr).toBe('');
    const headerCells = cells(header ?? '');
    expect(headerCells.slice(headerCells.indexOf('Type'), headerCells.indexOf('Objectives') + 1)).toEqual([
      'Type',
      'Difficulty',
      'Issuing Base',
      'Objectives',
    ]);
    expect(header).not.toContain('Community');
    expect(header).not.toContain('Description');
  });

  test('get_active_missions prints bounty follow-on from mission description', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', activeMissionsBountyFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain("Hunt Kestrel (mission-bounty-kestrel-1): Destroy Kestrel's ship.");
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_active_missions omits follow-on when description is missing', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [{ mission_id: 'mission-omit-1', title: 'Omit Mission', type: 'delivery' }],
        max_missions: 5,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Active Missions ===');
    expect(stdout).toContain('Omit Mission');
    expect(stdout).not.toContain('Omit Mission (mission-omit-1):');
    expect(stdout).not.toContain('[object Object]');
  });

  test('get_active_missions omits follow-on when description is empty', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [{ mission_id: 'mission-omit-empty', title: 'Empty Description', type: 'delivery', description: '' }],
        max_missions: 5,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('Empty Description (mission-omit-empty):');
    expect(stdout).not.toContain('[object Object]');
  });

  test('get_active_missions omits follow-on when description is whitespace', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-omit-ws',
            title: 'Whitespace Description',
            type: 'delivery',
            description: ' \n\t  ',
          },
        ],
        max_missions: 5,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('Whitespace Description (mission-omit-ws):');
    expect(stdout).not.toContain('[object Object]');
  });

  test('get_active_missions omits follow-on when description is a non-string', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-omit-object',
            title: 'Object Description',
            type: 'delivery',
            description: { text: 'nope' },
          },
        ],
        max_missions: 5,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('Object Description (mission-omit-object):');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('nope');
  });

  test('get_active_missions flattens issued description whitespace onto one follow-on', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-flatten-1',
            title: 'Exchange Fill',
            type: 'exchange',
            description: 'Fill, not place.\nEscrow is not cargo.',
          },
        ],
        max_missions: 5,
      },
    });
    const followOns = stdout.split('\n').filter((line) => line.includes('Fill, not place'));

    expect(stderr).toBe('');
    expect(followOns).toEqual(['Exchange Fill (mission-flatten-1): Fill, not place. Escrow is not cargo.']);
    expect(stdout).not.toContain('Fill, not place.\nEscrow is not cargo.');
  });

  test('get_active_missions follow-on uses name when title is absent', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-named-1',
            name: 'Named Contract',
            type: 'delivery',
            description: 'Deliver named cargo to the issuer.',
          },
        ],
        max_missions: 5,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Named Contract (mission-named-1): Deliver named cargo to the issuer.');
  });

  test('get_active_missions_exchange keeps the full issued description past 64 characters', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', activeMissionsExchangeFixture);

    expect(stderr).toBe('');
    expect(EXCHANGE_MISSION_DESCRIPTION.length).toBeGreaterThan(64);
    expect(stdout).toContain(EXCHANGE_MISSION_DESCRIPTION.slice(64));
    expect(stdout).toContain(`Station Buy Order (mission-exchange-buy-1): ${EXCHANGE_MISSION_DESCRIPTION}`);
    expect(stdout).not.toContain(`${EXCHANGE_MISSION_DESCRIPTION.slice(0, 61)}...`);
    expect(stdout).not.toContain('...');
  });

  test('get_active_missions skips nested community_progress objects', () => {
    const omitted = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-nested-progress',
            title: 'Nested Progress',
            type: 'delivery',
            community_progress: { ore_iron: { current: 1 } },
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    const flagged = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-nested-yes',
            title: 'Nested Yes',
            type: 'delivery',
            community: true,
            community_progress: { ore_iron: { current: 1 } },
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const flaggedHeader = flagged.stdout.split('\n').find((line) => line.includes('|') && line.includes('Community'));
    const flaggedRow = flagged.stdout.split('\n').find((line) => line.includes('|') && line.includes('Nested Yes'));

    expect(omitted.stderr).toBe('');
    expect(omitted.stdout).not.toContain('Community');
    expect(omitted.stdout).not.toContain('[object Object]');
    expect(flagged.stderr).toBe('');
    expect(cells(flaggedRow ?? '')[cells(flaggedHeader ?? '').indexOf('Community')]).toBe('yes');
    expect(flagged.stdout).not.toContain('[object Object]');
    expect(omitted.stdout).not.toContain('=== Response ===');
    expect(flagged.stdout).not.toContain('=== Response ===');
  });

  test('get_active_missions shows Community and inventory suffix together', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_active', {
      missions: {
        active: [
          {
            mission_id: 'mission-community-inventory',
            title: 'Community Inventory',
            type: 'delivery',
            community: true,
            community_percent: 12.5,
            community_progress: { ore_iron: '90/720' },
            objectives: [
              {
                description: 'Deliver Iron Ore',
                item_id: 'ore_iron',
                current: 40,
                required: 40,
                in_cargo: 2,
                in_storage: 3,
              },
            ],
            rewards: {},
          },
        ],
        max_missions: 5,
      },
    });
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community'));
    const row = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community Inventory'));
    const headerCells = cells(header ?? '');

    expect(stderr).toBe('');
    expect(header).toBeDefined();
    expect(cells(row ?? '')[headerCells.indexOf('Community')]).toBe('12.5% ore_iron: 90/720');
    expect(cells(row ?? '')[headerCells.indexOf('Objectives')]).toContain('cargo:2');
    expect(cells(row ?? '')[headerCells.indexOf('Objectives')]).toContain('storage:3');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test('get_missions mixed board shows bounty objectives beside existing combat rows', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_list', missionsBountyFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Pirate Sweep');
    expect(stdout).toContain('Hunt Kestrel');
    expect(stdout).toContain('bounty');
    expect(stdout).toContain('Destroy Kestrel');
    expect(stdout).toContain("Hunt Kestrel (bounty-kestrel-1): Destroy Kestrel's ship.");
    expect(stdout).not.toContain('Community');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_missions community board shows Community between Type and Objectives', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_list', missionsCommunityFixture);
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community'));
    const row = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community Ore Drive'));
    const headerCells = cells(header ?? '');

    expect(stderr).toBe('');
    expect(headerCells.slice(headerCells.indexOf('Type'), headerCells.indexOf('Difficulty') + 1)).toEqual([
      'Type',
      'Community',
      'Objectives',
      'Difficulty',
    ]);
    expect(cells(row ?? '')[headerCells.indexOf('Community')]).toBe('12.5% ore_iron: 90/720');
    expect(cells(row ?? '')[headerCells.indexOf('Objectives')]).toBe('Deliver 50 iron ore ore_iron');
    expect(headerCells).not.toContain('Description');
    expect(stdout).toContain(
      'Community Ore Drive (community_ore_drive): Contribute iron ore to the faction stockpile.',
    );
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test('get_missions one-off community row keeps Type | Community | Objectives | Difficulty', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_list', {
      missions: [
        {
          mission_id: 'community_one_off',
          title: 'Community One Off',
          type: 'delivery',
          difficulty: 2,
          community: true,
          community_percent: 12.5,
          community_progress: { ore_iron: '90/720' },
          objectives: [
            {
              type: 'deliver_item',
              description: 'Deliver 50 iron ore',
              item_id: 'ore_iron',
              quantity: 50,
            },
          ],
        },
      ],
    });
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community'));
    const row = stdout.split('\n').find((line) => line.includes('|') && line.includes('Community One Off'));
    const headerCells = cells(header ?? '');

    expect(stderr).toBe('');
    expect(headerCells.slice(headerCells.indexOf('Type'), headerCells.indexOf('Difficulty') + 1)).toEqual([
      'Type',
      'Community',
      'Objectives',
      'Difficulty',
    ]);
    expect(cells(row ?? '')[headerCells.indexOf('Community')]).toBe('12.5% ore_iron: 90/720');
    expect(cells(row ?? '')[headerCells.indexOf('Objectives')]).toBe('Deliver 50 iron ore ore_iron');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test('get_missions ordinary board omits Community', () => {
    const ordinary = captureStructuredOutput('mission_list', missionsFixture);
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = ordinary.stdout.split('\n').find((line) => line.includes('|') && line.includes('Title'));

    expect(ordinary.stderr).toBe('');
    expect(ordinary.stdout).not.toContain('Community');
    expect(cells(header ?? '')).not.toContain('Description');
    expect(ordinary.stdout).toContain(
      'Pirate Sweep (pirate_sweep): Clear pirate contacts harassing local shipping lanes.',
    );
    expect(ordinary.stdout).not.toContain('=== Response ===');
  });

  test('get_missions follow-on uses template_id when mission_id and id are absent', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_list', {
      missions: [
        {
          template_id: 'template-board-1',
          title: 'Board Template',
          type: 'delivery',
          description: 'Deliver template cargo to the issuer.',
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Board Template (template-board-1): Deliver template cargo to the issuer.');
  });

  test('get_missions_exchange keeps the full issued description past 64 characters', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_list', missionsExchangeFixture);
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Title'));

    expect(stderr).toBe('');
    expect(cells(header ?? '')).not.toContain('Description');
    expect(EXCHANGE_MISSION_DESCRIPTION.length).toBeGreaterThan(64);
    expect(stdout).toContain(EXCHANGE_MISSION_DESCRIPTION.slice(64));
    expect(stdout).toContain(`Station Buy Order (mission-exchange-buy-1): ${EXCHANGE_MISSION_DESCRIPTION}`);
    expect(stdout).not.toContain(`${EXCHANGE_MISSION_DESCRIPTION.slice(0, 29)}...`);
    expect(stdout).not.toContain(`${EXCHANGE_MISSION_DESCRIPTION.slice(0, 61)}...`);
    expect(stdout).not.toContain('...');
  });

  function playerFactionMission(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      mission_id: 'faction-haul-1',
      title: 'Faction Haul',
      type: 'delivery',
      difficulty: 2,
      description: 'Deliver 50 iron ore to the issuer.',
      ...overrides,
    };
  }

  function playerFactionBoard(missions: Array<Record<string, unknown>>): Record<string, unknown> {
    return {
      base_id: 'earth_station',
      base_name: 'Earth Station',
      missions,
    };
  }

  function posterLine(name: string): string {
    return `Posted by: ${name} (player-posted contract)`;
  }

  test('get_missions prints a poster line for a player-faction contract', () => {
    const factionId = 'fac_9c8913b2poster';
    const { stdout, stderr } = captureStructuredOutput(
      'mission_list',
      playerFactionBoard([
        playerFactionMission({
          faction_name: 'Iron Syndicate',
          faction_id: factionId,
        }),
      ]),
    );
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Title'));
    const lines = stdout.split('\n');
    const descriptionAt = lines.indexOf('Faction Haul (faction-haul-1): Deliver 50 iron ore to the issuer.');

    expect(stderr).toBe('');
    expect(descriptionAt).toBeGreaterThanOrEqual(0);
    expect(lines[descriptionAt + 1]).toBe(posterLine('Iron Syndicate'));
    expect(lines.filter((line) => line === posterLine('Iron Syndicate'))).toEqual([posterLine('Iron Syndicate')]);
    expect(stdout).not.toContain(factionId);
    expect(header).toBeDefined();
    expect(cells(header ?? '')).not.toContain('Faction');
    expect(cells(header ?? '')).not.toContain('Posted by');
  });

  test('get_missions prints the poster only on the player-faction row of a mixed board', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'mission_list',
      playerFactionBoard([
        {
          mission_id: 'pirate_sweep',
          title: 'Pirate Sweep',
          type: 'combat',
          difficulty: 3,
          description: 'Clear pirate contacts harassing local shipping lanes.',
        },
        playerFactionMission({ faction_name: 'Iron Syndicate', faction_id: 'fac_iron_syndicate' }),
      ]),
    );
    const lines = stdout.split('\n');
    const empire = 'Pirate Sweep (pirate_sweep): Clear pirate contacts harassing local shipping lanes.';
    const faction = 'Faction Haul (faction-haul-1): Deliver 50 iron ore to the issuer.';
    const start = lines.indexOf(empire);

    expect(stderr).toBe('');
    expect(lines[start - 1]).toBe('');
    expect(lines[start - 2]).not.toBe('');
    expect(lines.slice(start, start + 3)).toEqual([empire, faction, posterLine('Iron Syndicate')]);
    expect(lines.filter((line) => line.startsWith('Posted by:'))).toEqual([posterLine('Iron Syndicate')]);
  });

  test('get_missions omits the poster when faction_name is absent', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_list', playerFactionBoard([playerFactionMission()]));

    expect(stderr).toBe('');
    expect(stdout).toContain('Faction Haul (faction-haul-1): Deliver 50 iron ore to the issuer.');
    expect(stdout).not.toContain('Posted by');
    expect(stdout).not.toContain('(player-posted contract)');
  });

  test.each(['', '   ', '\n'])('get_missions omits the poster for blank faction_name %j', (factionName) => {
    const { stdout, stderr } = captureStructuredOutput(
      'mission_list',
      playerFactionBoard([playerFactionMission({ faction_name: factionName })]),
    );

    expect(stderr).toBe('');
    expect(stdout).toContain('Faction Haul (faction-haul-1): Deliver 50 iron ore to the issuer.');
    expect(stdout).not.toContain('Posted by');
    expect(stdout).not.toContain('(player-posted contract)');
  });

  test.each([
    ['number', 404040],
    ['object', { secret_faction_blob: 'not-a-name' }],
    ['array', ['Iron Syndicate']],
    ['boolean', true],
    ['null', null],
  ])('get_missions ignores non-string faction_name (%s)', (_label, factionName) => {
    const { stdout, stderr } = captureStructuredOutput(
      'mission_list',
      playerFactionBoard([playerFactionMission({ faction_name: factionName })]),
    );

    expect(stderr).toBe('');
    expect(stdout).toContain('Faction Haul (faction-haul-1): Deliver 50 iron ore to the issuer.');
    expect(stdout).not.toContain('Posted by');
    expect(stdout).not.toContain('(player-posted contract)');
    expect(stdout).not.toContain('404040');
    expect(stdout).not.toContain('secret_faction_blob');
    expect(stdout).not.toContain('not-a-name');
    expect(stdout).not.toContain('[object Object]');
  });

  test('get_missions does not print a poster from faction_id alone', () => {
    const factionId = 'fac_9c8913b2poster';
    const { stdout, stderr } = captureStructuredOutput(
      'mission_list',
      playerFactionBoard([playerFactionMission({ faction_id: factionId })]),
    );

    expect(stderr).toBe('');
    expect(stdout).toContain('Faction Haul (faction-haul-1): Deliver 50 iron ore to the issuer.');
    expect(stdout).not.toContain('Posted by');
    expect(stdout).not.toContain('(player-posted contract)');
    expect(stdout).not.toContain(factionId);
  });

  test.each([
    [
      'exact parenthetical',
      'Deliver ore. Posted by: Same (player-posted contract)',
      'Same',
      'Faction Haul (faction-haul-1): Deliver ore. Posted by: Same (player-posted contract)',
    ],
    [
      'irregular case and space',
      'Deliver ore. pOsTeD bY:   sAmE.',
      'Same',
      'Faction Haul (faction-haul-1): Deliver ore. pOsTeD bY: sAmE.',
    ],
    [
      'collapsed multi-word name',
      'Deliver ore. posted by:   iron   syndicate.',
      'Iron Syndicate',
      'Faction Haul (faction-haul-1): Deliver ore. posted by: iron syndicate.',
    ],
    [
      'end of description',
      'Deliver ore. Posted by: Same',
      'Same',
      'Faction Haul (faction-haul-1): Deliver ore. Posted by: Same',
    ],
    [
      'earlier longer name then an exact post',
      'Posted by: Iron Syndicate West. Posted by: Iron Syndicate.',
      'Iron Syndicate',
      'Faction Haul (faction-haul-1): Posted by: Iron Syndicate West. Posted by: Iron Syndicate.',
    ],
  ])('get_missions does not repeat a poster the description already contains (%s)', (_label, description, factionName, expectedLine) => {
    const { stdout, stderr } = captureStructuredOutput(
      'mission_list',
      playerFactionBoard([playerFactionMission({ description, faction_name: factionName })]),
    );
    const sentence = posterLine(String(factionName));

    expect(stderr).toBe('');
    expect(stdout).toContain(expectedLine);
    expect(stdout.split('\n').filter((line) => line === sentence)).toEqual([]);
    if (_label === 'exact parenthetical') {
      expect(stdout.split(sentence).length - 1).toBe(1);
    } else {
      expect(stdout).not.toContain(sentence);
    }
  });

  test.each([
    [
      'names the faction without Posted by',
      'Deliver ore for Iron Syndicate.',
      'Iron Syndicate',
      'Faction Haul (faction-haul-1): Deliver ore for Iron Syndicate.',
    ],
    [
      'longer name',
      'Posted by: Iron Syndicate West',
      'Iron Syndicate',
      'Faction Haul (faction-haul-1): Posted by: Iron Syndicate West',
    ],
    ['name prefix', 'Posted by: Ironworks', 'Iron', 'Faction Haul (faction-haul-1): Posted by: Ironworks'],
    [
      'different faction',
      'Posted by: Other Faction (player-posted contract)',
      'Iron Syndicate',
      'Faction Haul (faction-haul-1): Posted by: Other Faction (player-posted contract)',
    ],
  ])('get_missions still prints the poster when the description does not post this faction (%s)', (_label, description, factionName, expectedLine) => {
    const name = String(factionName);
    const { stdout, stderr } = captureStructuredOutput(
      'mission_list',
      playerFactionBoard([playerFactionMission({ description, faction_name: name })]),
    );
    const lines = stdout.split('\n');
    const at = lines.indexOf(expectedLine);

    expect(stderr).toBe('');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(lines[at + 1]).toBe(posterLine(name));
    expect(lines.filter((line) => line === posterLine(name))).toEqual([posterLine(name)]);
  });

  test('get_missions prints the poster under a label when description is omitted', () => {
    const mission = playerFactionMission({ faction_name: 'Iron Syndicate' });
    delete mission.description;
    const { stdout, stderr } = captureStructuredOutput('mission_list', playerFactionBoard([mission]));
    const lines = stdout.split('\n');
    const at = lines.indexOf('Faction Haul (faction-haul-1)');

    expect(stderr).toBe('');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(lines[at + 1]).toBe(posterLine('Iron Syndicate'));
    expect(stdout).not.toContain('Faction Haul (faction-haul-1):');
  });

  test('get_missions collapses whitespace in faction_name onto one poster line', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'mission_list',
      playerFactionBoard([playerFactionMission({ faction_name: '  Iron\nSyndicate  ' })]),
    );

    expect(stderr).toBe('');
    expect(
      stdout.split('\n').filter((line) => line.includes('Syndicate') || line.includes('player-posted contract')),
    ).toEqual([posterLine('Iron Syndicate')]);
  });

  test('get_missions skips a row with no description and no poster', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'mission_list',
      playerFactionBoard([
        {
          mission_id: 'silent-1',
          title: 'Silent Empire',
          type: 'combat',
          difficulty: 1,
        },
        playerFactionMission({ faction_name: 'Iron Syndicate' }),
      ]),
    );

    expect(stderr).toBe('');
    expect(stdout).not.toMatch(/^Silent Empire \(silent-1\)$/m);
    expect(stdout).toContain('Faction Haul (faction-haul-1): Deliver 50 iron ore to the issuer.');
    expect(stdout.split('\n').filter((line) => line === posterLine('Iron Syndicate'))).toEqual([
      posterLine('Iron Syndicate'),
    ]);
  });

  test('get_active_missions does not print a player-faction poster', () => {
    const active = activeMissionsFixture.missions.active;
    const first = active[0];
    if (first === undefined) throw new Error('activeMissionsFixture has no rows');
    const fixture = {
      ...activeMissionsFixture,
      missions: {
        ...activeMissionsFixture.missions,
        active: [{ ...first, faction_name: 'Iron Syndicate', faction_id: 'fac_iron_syndicate' }, ...active.slice(1)],
      },
    };
    const { stdout, stderr } = captureStructuredOutput('mission_active', fixture);

    expect(stderr).toBe('');
    expect(stdout).toContain(
      'Distress Call: CombatDummy6 (mission-distress-combatdummy6): Rescue CombatDummy6 in Markab before the distress signal expires.',
    );
    expect(stdout).not.toContain('Posted by:');
    expect(stdout).not.toContain('(player-posted contract)');
    expect(stdout).not.toContain('fac_iron_syndicate');
  });

  test('faction_list_missions keeps the officer Posted by column without a player-posted contract line', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_list_missions', factionListMissionsFixture);
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Posted by'));
    const officerRow = stdout.split('\n').find((line) => line.includes('Deliver Iron Ore'));

    expect(stderr).toBe('');
    expect(header).toBeDefined();
    expect(cells(officerRow ?? '')[cells(header ?? '').indexOf('Posted by')]).toBe('FactionOfficer');
    expect(stdout).toContain('Marlowe');
    expect(stdout).not.toContain('(player-posted contract)');
    expect(stdout).not.toContain('=== Missions ===');
  });

  test('get_missions json output keeps faction fields and does not synthesize a poster', () => {
    const fixture = playerFactionBoard([
      playerFactionMission({
        faction_name: 'Iron Syndicate',
        faction_id: 'fac_iron_syndicate',
      }),
    ]);
    const { stdout, stderr } = captureStructuredOutput('mission_list', fixture, { json: true });

    expect(stderr).toBe('');
    expect(JSON.parse(stdout)).toEqual(fixture);
    expect(stdout).not.toContain('=== Missions ===');
    expect(stdout).not.toContain('Posted by:');
    expect(stdout).not.toContain('(player-posted contract)');
  });

  test('faction_list_missions mixed board prints officer columns and bounty targets', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_list_missions', factionListMissionsFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Missions ===');
    expect(stdout).toContain('Deliver Iron Ore');
    expect(stdout).toContain('Deliver 50 iron ore iron_ore');
    expect(stdout).toContain('bounty');
    expect(stdout).toContain('Kestrel');
    expect(stdout).toContain('player_unresolved_bounty');
    expect(stdout).not.toContain('9c8913b2cf825728a2404c9e4c4d7afb');
    expect(stdout).toContain('posted 3/3');
    expect(stdout).toContain('Posted by');
    expect(stdout).not.toContain('Community');
    expect(stdout).not.toContain('cargo:');
    expect(stdout).not.toContain('storage:');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('=== Missions ===');
  });

  test('faction_list_missions named bounty prints target_player and hides target_player_id', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_list_missions', {
      missions: [
        {
          template_id: 'faction-bounty-kestrel',
          title: 'Hunt Kestrel',
          type: 'bounty',
          difficulty: 4,
          reward_credits: 50000,
          active_instances: 1,
          objectives: [
            {
              type: 'kill_player',
              description: 'Destroy Kestrel',
              target_player: 'Kestrel',
              target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
            },
          ],
        },
      ],
      count: 1,
      max_posted: 3,
      message: 'Your faction has 1/3 missions posted at this station.',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Kestrel');
    expect(stdout).not.toContain('9c8913b2cf825728a2404c9e4c4d7afb');
    expect(stdout).not.toContain('Posted by');
  });

  test('faction_list_missions unresolved bounty prints target_player_id', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_list_missions', {
      missions: [
        {
          template_id: 'faction-bounty-id-only',
          title: 'Hunt by ID',
          type: 'bounty',
          difficulty: 4,
          reward_credits: 50000,
          active_instances: 1,
          objectives: [
            {
              type: 'kill_player',
              description: 'Destroy Kestrel',
              target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
            },
          ],
        },
      ],
      count: 1,
      max_posted: 3,
      message: 'Your faction has 1/3 missions posted at this station.',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('9c8913b2cf825728a2404c9e4c4d7afb');
  });

  test('faction_list_missions empty board prints None and posted capacity', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_list_missions', factionListMissionsEmptyFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Missions ===');
    expect(stdout).toContain('(None)');
    expect(stdout).toContain('posted 0/3');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('=== Missions ===');
  });

  test('formats faction list_missions using grouped display command name', () => {
    const { stdout, stderr } = captureStructuredOutput('faction list_missions', factionListMissionsFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction Missions ===');
    expect(stdout).toContain('Deliver Iron Ore');
    expect(stdout).not.toContain('=== Missions ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('faction_list_missions keeps a blank Objectives cell when objectives are empty', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_list_missions', {
      missions: [
        {
          template_id: 'faction-empty-objectives',
          title: 'Empty Objectives Run',
          type: 'delivery',
          difficulty: 2,
          reward_credits: 500,
          active_instances: 1,
          posted_by: 'FactionOfficer',
          objectives: [],
        },
      ],
      count: 1,
      max_posted: 3,
      message: 'Your faction has 1/3 missions posted at this station.',
    });

    expect(stderr).toBe('');
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Objectives'));
    expect(header).toBeDefined();
    const objectivesIndex = cells(header ?? '').indexOf('Objectives');
    expect(objectivesIndex).toBeGreaterThanOrEqual(0);
    const dataLine = stdout.split('\n').find((line) => line.includes('Empty Objectives Run'));
    expect(dataLine).toBeDefined();
    expect(cells(dataLine ?? '')[objectivesIndex]).toBe('');
  });

  test('faction_list_missions omits Posted by when no row has a poster', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_list_missions', {
      missions: [
        {
          template_id: 'faction-delivery-iron',
          title: 'Deliver Iron Ore',
          type: 'delivery',
          difficulty: 2,
          reward_credits: 0,
          active_instances: 1,
          objectives: [
            {
              type: 'deliver_item',
              description: 'Deliver 50 iron ore',
              item_id: 'iron_ore',
              quantity: 50,
            },
          ],
        },
      ],
      count: 1,
      max_posted: 3,
      message: 'Your faction has 1/3 missions posted at this station.',
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('Posted by');
    expect(stdout).toContain('0 cr');
  });

  test('faction_list_missions shows Posted by when some rows have a poster', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_list_missions', {
      missions: [
        {
          template_id: 'faction-delivery-iron',
          title: 'Deliver Iron Ore',
          type: 'delivery',
          difficulty: 2,
          reward_credits: 1500,
          active_instances: 2,
          posted_by: 'FactionOfficer',
          objectives: [
            {
              type: 'deliver_item',
              description: 'Deliver 50 iron ore',
              item_id: 'iron_ore',
              quantity: 50,
            },
          ],
        },
        {
          template_id: 'faction-bounty-unresolved',
          title: 'Hunt Unresolved',
          type: 'bounty',
          difficulty: 3,
          reward_credits: 1000,
          active_instances: 0,
          objectives: [
            {
              type: 'kill_player',
              description: 'Destroy the named pilot',
              target_player_id: 'player_unresolved_bounty',
            },
          ],
        },
      ],
      count: 2,
      max_posted: 3,
      message: 'Your faction has 2/3 missions posted at this station.',
    });

    expect(stderr).toBe('');
    const cells = (line: string) => line.split('|').map((cell) => cell.trim());
    const header = stdout.split('\n').find((line) => line.includes('|') && line.includes('Posted by'));
    expect(header).toBeDefined();
    const postedByIndex = cells(header ?? '').indexOf('Posted by');
    expect(postedByIndex).toBeGreaterThanOrEqual(0);
    const postedRow = stdout.split('\n').find((line) => line.includes('Deliver Iron Ore'));
    const blankRow = stdout.split('\n').find((line) => line.includes('Hunt Unresolved'));
    expect(postedRow).toBeDefined();
    expect(blankRow).toBeDefined();
    expect(cells(postedRow ?? '')[postedByIndex]).toBe('FactionOfficer');
    expect(cells(blankRow ?? '')[postedByIndex]).toBe('');
  });

  test('faction_list_missions declines missing or malformed missions arrays', () => {
    const missing = captureStructuredOutput('faction_list_missions', {
      count: 0,
      max_posted: 3,
      message: 'Your faction has 0/3 missions posted at this station.',
    });
    const malformed = captureStructuredOutput('faction_list_missions', {
      missions: ['not-a-record'],
      count: 1,
      max_posted: 3,
      message: 'Your faction has 1/3 missions posted at this station.',
    });

    expect(missing.stdout).not.toContain('=== Faction Missions ===');
    expect(malformed.stdout).not.toContain('=== Faction Missions ===');
  });

  test('view_completed_mission prints bounty target without item or quantity', () => {
    const both = captureStructuredOutput('mission_view', completedMissionBountyFixture);
    const idOnly = captureStructuredOutput('mission_view', {
      template_id: 'faction-bounty-kestrel',
      title: 'Hunt Kestrel',
      type: 'bounty',
      objectives: [
        {
          type: 'kill_player',
          description: 'Destroy Kestrel',
          target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
        },
      ],
    });

    expect(both.stderr).toBe('');
    expect(both.stdout).toContain('target Kestrel');
    expect(both.stdout).toContain('id 9c8913b2cf825728a2404c9e4c4d7afb');
    expect(both.stdout).not.toContain('item');
    expect(both.stdout).not.toContain('quantity');
    expect(idOnly.stderr).toBe('');
    expect(idOnly.stdout).toContain('id 9c8913b2cf825728a2404c9e4c4d7afb');
    expect(idOnly.stdout).not.toContain('target ');
  });

  test('completed_missions formats history table with giver and completion time', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_completed', completedMissionsFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Completed Missions ===');
    expect(stdout).toContain('Ore Run');
    expect(stdout).toContain('mission-ore-run');
    expect(stdout).toContain('Pirate Sweep');
    expect(stdout).toContain('Dockmaster Vale');
    expect(stdout).toContain('2026-05-29T18:00:00Z');
    expect(stdout).toContain('total 2');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('[object Object]');
  });

  test('decline_mission formats dialog-style response with giver', () => {
    const { stdout, stderr } = captureStructuredOutput('mission_decline', declineMissionFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Mission Declined: Pirate Sweep ===');
    expect(stdout).toContain('ID: pirate_sweep');
    expect(stdout).toContain('Giver: Dockmaster Vale');
    expect(stdout).toContain('"Perhaps another time, captain."');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('distress_signal formats nested broadcast envelope without raw dump', () => {
    const { stdout, stderr } = captureStructuredOutput('distress_signal', distressSignalFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Distress Signal ===');
    expect(stdout).toContain('Type: fuel');
    expect(stdout).toContain('Location: Earth Station (earth_station) @ Sol (sol)');
    expect(stdout).toContain('Mission ID: a3f9c21e8b04');
    expect(stdout).toContain('Responders reached: 3');
    expect(stdout).toContain('Expires in: 10800s');
    expect(stdout).toContain(
      'MAYDAY: Phoenix is stranded at Earth Station in Sol with 0/120 fuel! Any pilots nearby, please help!',
    );
    expect(stdout).not.toContain('Missions sent');
    expect(stdout).not.toContain('Tow arrives');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('distress_signal formats 0-heard empty mission_id without raw dump', () => {
    // Expires in: still prints when no rescue was posted; expires_seconds is required.
    const { stdout, stderr } = captureStructuredOutput('distress_signal', distressSignalNoRespondersFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Distress Signal ===');
    expect(stdout).toContain('Type: fuel');
    expect(stdout).toContain('Location: Earth Station (earth_station) @ Sol (sol)');
    expect(stdout).toContain('Mission ID: none');
    expect(stdout).toContain('Responders reached: 0');
    expect(stdout).toContain('Expires in: 10800s');
    expect(stdout).toContain(
      'MAYDAY: Phoenix is stranded at Earth Station in Sol with 0/120 fuel! Any pilots nearby, please help!',
    );
    expect(stdout).not.toContain('Missions sent');
    expect(stdout).not.toContain('Tow arrives');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('distress_signal prints tow_arrives_seconds including 0 and does not print a fee', () => {
    const tow = (towArrives: unknown, extra: Record<string, unknown> = {}) => ({
      details: {
        action: 'distress_signal',
        distress_type: 'tow',
        system: 'sol',
        system_name: 'Sol',
        poi: 'earth_station',
        poi_name: 'Earth Station',
        mission_id: '',
        responders_reached: 0,
        expires_seconds: 0,
        message: 'Salvage Authority tug dispatched.',
        fee: 500,
        hazard: 'radiation',
        pathfinder_fee: 40,
        ...(towArrives === undefined ? {} : { tow_arrives_seconds: towArrives }),
        ...extra,
      },
    });

    const zero = captureStructuredOutput('distress_signal', tow(0));
    expect(zero.stderr).toBe('');
    expect(zero.stdout).toContain('Type: tow');
    expect(zero.stdout).toContain('Location: Earth Station (earth_station) @ Sol (sol)');
    expect(zero.stdout).toContain('Mission ID: none');
    expect(zero.stdout).toContain('Responders reached: 0');
    expect(zero.stdout).toContain('Expires in: 0s');
    expect(zero.stdout).toContain('Tow arrives in: 0s');
    expect(zero.stdout).toContain('Salvage Authority tug dispatched.');
    expect(zero.stdout.indexOf('Expires in: 0s')).toBeLessThan(zero.stdout.indexOf('Tow arrives in: 0s'));
    expect(zero.stdout.indexOf('Tow arrives in: 0s')).toBeLessThan(
      zero.stdout.indexOf('Salvage Authority tug dispatched.'),
    );
    expect(zero.stdout).not.toContain('Fee');
    expect(zero.stdout).not.toContain('500');
    expect(zero.stdout).not.toContain('radiation');
    expect(zero.stdout).not.toContain('Pathfinder');
    expect(zero.stdout).not.toContain('=== Response ===');

    const bigint = captureStructuredOutput('distress_signal', tow(300n));
    expect(bigint.stdout).toContain('Tow arrives in: 300s');
    const negativeZero = captureStructuredOutput('distress_signal', tow(-0));
    expect(negativeZero.stdout).toContain('Tow arrives in: 0s');
    expect(negativeZero.stdout).not.toContain('Tow arrives in: -0s');
    const fraction = captureStructuredOutput('distress_signal', tow(1.5));
    expect(fraction.stdout).toContain('Tow arrives in: 1.5s');

    for (const value of [undefined, null, '300', '0', Number.NaN, Number.POSITIVE_INFINITY, true]) {
      const rendered = captureStructuredOutput('distress_signal', tow(value));
      const label = typeof value === 'number' && !Number.isFinite(value) ? String(value) : JSON.stringify(value);
      expect(rendered.stdout, label).not.toContain('Tow arrives');
      expect(rendered.stdout, label).toContain('Type: tow');
      expect(rendered.stdout, label).toContain('Expires in: 0s');
      expect(rendered.stdout, label).not.toContain('=== Response ===');
    }
  });

  test('view_insurance formats policies list without falling to raw response', () => {
    const policies = {
      message: 'Active policies',
      policies: [{ policy_id: 'policy-1', coverage: 50000 }],
    };
    for (const command of ['insurance_view', 'insurance view']) {
      const { stdout, stderr } = captureStructuredOutput(command, policies);
      expect(stderr, command).toBe('');
      expect(stdout, command).toContain('=== Insurance Policies ===');
      expect(stdout, command).toContain('policy-1');
      expect(stdout, command).not.toContain('=== Response ===');
      expect(stdout, command).not.toContain('OK: Active policies');
    }
  });

  test('passenger tables expose destination system and fare breakdowns', () => {
    const aboard = captureStructuredOutput('passenger_list', listPassengersFixture);
    expect(aboard.stderr).toBe('');
    expect(aboard.stdout).toContain('System');
    expect(aboard.stdout).toContain('Nova');
    expect(aboard.stdout).toContain('Fare');
    expect(aboard.stdout).toContain('Bonus');
    expect(aboard.stdout).toContain('125');
    expect(aboard.stdout).toContain('25');

    const waiting = captureStructuredOutput('passenger_list_station', listStationPassengersFixture);
    expect(waiting.stderr).toBe('');
    expect(waiting.stdout).toContain('System');
    expect(waiting.stdout).toContain('Nova');
    expect(waiting.stdout).toContain('Est. Fare');
    expect(waiting.stdout).toContain('240');
    expect(waiting.stdout).toContain('Fare surge: 1.8x');
    expect(waiting.stdout).toContain('Demand: underserved');
    expect(waiting.stdout).toContain('High demand after long wait times.');

    const aboardSpaced = captureStructuredOutput('passenger list', listPassengersFixture);
    const waitingSpaced = captureStructuredOutput('passenger list_station', listStationPassengersFixture);
    expect(aboardSpaced.stderr).toBe('');
    expect(aboardSpaced.stdout).toContain('=== Passengers Aboard ===');
    expect(aboardSpaced.stdout).not.toContain('=== Response ===');
    expect(waitingSpaced.stderr).toBe('');
    expect(waitingSpaced.stdout).toContain('=== Waiting Passengers');
    expect(waitingSpaced.stdout).not.toContain('=== Response ===');
  });

  test('passenger and ship renderers show canonical berth availability', () => {
    const passengers = captureStructuredOutput('passenger_list', {
      passengers: [],
      count: 0,
      berths: {
        economy: { total: 12, free: 10 },
        business: { total: 2, free: 2 },
        first: { total: 1, free: 0 },
      },
    });
    const ship = captureStructuredOutput('get_ship', {
      ship: {
        id: 'ship-1',
        name: 'Wayfarer',
        class_id: 'liner',
        berths: { economy: { total: 4, free: 3 } },
      },
      modules: [],
    });

    expect(passengers.stdout).toContain('Economy: 10/12 free | Business: 2/2 free | First: 0/1 free');
    expect(ship.stdout).toContain('Berths: Economy: 3/4 free');
  });

  test('list_passengers retains legacy scalar berth fallback without undefined output', () => {
    const rendered = captureStructuredOutput('passenger_list', {
      passengers: [],
      count: 0,
      economy_berths: '1/2',
      business_berths: '0/1',
      first_berths: '0/0',
    });

    expect(rendered.stdout).toContain('Economy: 1/2 | Business: 0/1 | First: 0/0');
    expect(rendered.stdout).not.toContain('undefined');
    expect(rendered.stdout).not.toContain('NaN');
  });

  test('list_passengers ignores malformed legacy berth values', () => {
    const rendered = captureStructuredOutput('passenger_list', {
      passengers: [],
      count: 0,
      economy_berths: Number.NaN,
      business_berths: { total: 1, free: 0 },
      first_berths: undefined,
    });

    expect(rendered.stdout).not.toContain('NaN');
    expect(rendered.stdout).not.toContain('undefined');
    expect(rendered.stdout).not.toContain('[object Object]');
  });

  test('list_passengers rejects malformed legacy berth strings without leaking forbidden tokens', () => {
    const stdout = ['NaN', 'undefined', '[object Object]', ' NaN ', 'undefined/2', 'prefix[object Object]suffix']
      .map(
        (economyBerths) =>
          captureStructuredOutput('passenger_list', {
            passengers: [],
            count: 0,
            economy_berths: economyBerths,
            business_berths: 0,
          }).stdout,
      )
      .join('\n');

    expect(stdout).toContain('Business: 0');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('undefined');
    expect(stdout).not.toContain('[object Object]');
  });

  test('list_passengers normalizes valid whitespace-padded legacy berth ratios', () => {
    const rendered = captureStructuredOutput('passenger_list', {
      passengers: [],
      count: 0,
      economy_berths: ' 1/2 ',
      business_berths: 0,
    });

    expect(rendered.stdout).toContain('Economy: 1/2 | Business: 0');
    expect(rendered.stdout).not.toContain('Economy:  1/2 ');
  });

  test('load_passenger renders skipped unfunded count', () => {
    const { stdout, stderr } = captureStructuredOutput('passenger_load', {
      message: 'Loaded passengers.',
      loaded: [
        {
          citizen_id: 'citizen-lyra',
          name: 'Lyra Vale',
          class: 'economy',
          destination_name: 'Nova Central',
          destination_system: 'Nova',
          base_fare: 125,
          ticks_remaining: 8,
        },
      ],
      count: 1,
      total_fare: 125,
      skipped_unfunded: 2,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Passenger Boarding ===');
    expect(stdout).toContain('Loaded passengers.');
    expect(stdout).toContain('Total fare: 125');
    expect(stdout).toContain('Skipped unfunded: 2');
    expect(stdout).toContain('Lyra Vale');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_cargo renders carrier bay usage and carried ships', () => {
    const { stdout, stderr } = captureStructuredOutput('get_cargo', cargoFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Carrier bay: 1/2');
    expect(stdout).toContain('=== Carried Ships ===');
    expect(stdout).toContain('Rock Skipper');
    expect(stdout).toContain('prospector');
    expect(stdout).toContain('ship-carried-1');
  });

  test('passenger tables do not render removed legacy fare fields', () => {
    const aboard = captureStructuredOutput('passenger_list', {
      ...listPassengersFixture,
      passengers: [
        {
          citizen_id: 'citizen-legacy',
          name: 'Legacy Fare',
          bio: 'A stale fixture from the old passenger API.',
          class: 'economy',
          destination: 'nova_central',
          destination_name: 'Nova Central',
          destination_system: 'Nova',
          fare: 999,
          speed_bonus: 25,
          ticks_remaining: 8,
        },
      ],
    });

    expect(aboard.stderr).toBe('');
    expect(aboard.stdout).toContain('Legacy Fare');
    expect(aboard.stdout).not.toContain('999');
  });

  test('bulk passenger unload renders delivered and stranded base fares', () => {
    const rendered = captureStructuredOutput('passenger_unload', unloadPassengerBulkFixture);

    expect(rendered.stderr).toBe('');
    expect(rendered.stdout).toContain('=== Passenger Unload ===');
    expect(rendered.stdout).toContain('Fare collected: 150');
    expect(rendered.stdout).toContain('=== Delivered Passengers ===');
    expect(rendered.stdout).toContain('Lyra Vale');
    expect(rendered.stdout).toContain('Base Fare');
    expect(rendered.stdout).toContain('125');
    expect(rendered.stdout).toContain('=== Stranded Passengers ===');
    expect(rendered.stdout).toContain('Orin Pax');
    expect(rendered.stdout).toContain('240');
    expect(rendered.stdout).not.toContain('=== Response ===');
  });

  test('list_station_passengers renders faction transit lounge roster', () => {
    const rendered = captureStructuredOutput('passenger_list_station', listStationPassengersWithLoungeFixture);

    expect(rendered.stderr).toBe('');
    expect(rendered.stdout).toContain('=== Waiting Passengers @ Earth Station ===');
    expect(rendered.stdout).toContain('Orin Pax');
    expect(rendered.stdout).toContain('=== Transit Lounge ===');
    expect(rendered.stdout).toContain('Occupancy: 1/20');
    expect(rendered.stdout).toContain('Ada Quill');
    expect(rendered.stdout).toContain('Connecting');
    expect(rendered.stdout).toContain('yes');
    expect(rendered.stdout).not.toContain('Access denied');
    expect(rendered.stdout).not.toContain('=== Response ===');
  });

  test('list_station_passengers prints market_conditions above No passengers waiting when waiting is empty', () => {
    const marketConditions = 'server text';
    const rendered = captureStructuredOutput('passenger_list_station', {
      station: 'Private Station',
      count: 0,
      fare_surge: 1,
      demand_level: 'none',
      market_conditions: marketConditions,
      waiting: [],
    });

    expect(rendered.stderr).toBe('');
    const conditionsAt = rendered.stdout.indexOf(marketConditions);
    const noneAt = rendered.stdout.indexOf('No passengers waiting.');
    expect(conditionsAt).toBeGreaterThanOrEqual(0);
    expect(noneAt).toBeGreaterThan(conditionsAt);
    expect(rendered.stdout).not.toContain('=== Response ===');
    expect(rendered.stdout.split(marketConditions)).toHaveLength(2);
  });

  test('list_station_passengers prints Access denied only when a waiting row sends true', () => {
    const baseWaiting = listStationPassengersFixture.waiting[0];
    if (!baseWaiting) throw new Error('expected waiting passenger');
    const loungePassenger = listStationPassengersWithLoungeFixture.transit_lounge.passengers[0];
    if (!loungePassenger) throw new Error('expected lounge passenger');

    function tableSection(stdout: string, title: string): string {
      const marker = `=== ${title} ===`;
      const start = stdout.indexOf(marker);
      if (start < 0) return '';
      const next = stdout.indexOf('\n=== ', start + marker.length);
      return next < 0 ? stdout.slice(start) : stdout.slice(start, next);
    }

    function columnCell(header: string, row: string, label: string): string {
      const start = header.indexOf(label);
      if (start < 0) throw new Error(`missing column ${label}`);
      const separator = header.indexOf('|', start);
      const end = separator < 0 ? header.length : separator;
      return row.slice(start, Math.min(end, row.length)).trim();
    }

    const omitted = captureStructuredOutput('passenger_list_station', listStationPassengersFixture);
    expect(omitted.stderr).toBe('');
    expect(omitted.stdout).not.toContain('Access denied');

    const sentFalse = captureStructuredOutput('passenger_list_station', {
      ...listStationPassengersFixture,
      waiting: [{ ...baseWaiting, destination_access_denied: false }],
    });
    expect(sentFalse.stdout).not.toContain('Access denied');
    expect(sentFalse.stdout).not.toContain('false');

    const sentOther = captureStructuredOutput('passenger_list_station', {
      ...listStationPassengersFixture,
      waiting: [
        { ...baseWaiting, name: 'String Pax', destination_access_denied: 'true' },
        { ...baseWaiting, citizen_id: 'citizen-one', name: 'Number Pax', destination_access_denied: 1 },
      ],
    });
    expect(sentOther.stdout).not.toContain('Access denied');
    expect(sentOther.stdout).not.toContain('yes');

    const mixed = captureStructuredOutput('passenger_list_station', {
      ...listStationPassengersFixture,
      waiting: [
        {
          ...baseWaiting,
          citizen_id: 'citizen-denied',
          name: 'Denied Pax',
          bio: 'Docking rules bar this destination.',
          destination_access_denied: true,
        },
        {
          ...baseWaiting,
          citizen_id: 'citizen-off',
          name: 'False Pax',
          bio: 'Flag was sent off.',
          destination_name: 'Vega Port',
          destination_system: 'Vega',
          destination_access_denied: false,
        },
        {
          ...baseWaiting,
          citizen_id: 'citizen-omitted',
          name: 'Omitted Pax',
          bio: 'Key was left out.',
          destination_name: 'Vega Port',
          destination_system: 'Vega',
        },
      ],
    });
    expect(mixed.stderr).toBe('');
    expect(mixed.stdout).not.toContain('=== Response ===');
    const passengers = tableSection(mixed.stdout, 'Passengers');
    const header = passengers.split('\n').find((line) => line.includes('Access denied'));
    expect(header).toBeDefined();
    if (!header) return;
    expect(header.indexOf('System')).toBeLessThan(header.indexOf('Access denied'));
    expect(header.indexOf('Access denied')).toBeLessThan(header.indexOf('Est. Fare'));
    const denied = passengers.split('\n').find((line) => line.includes('Denied Pax'));
    const falsy = passengers.split('\n').find((line) => line.includes('False Pax'));
    const omittedRow = passengers.split('\n').find((line) => line.includes('Omitted Pax'));
    expect(denied).toBeDefined();
    expect(falsy).toBeDefined();
    expect(omittedRow).toBeDefined();
    if (!denied || !falsy || !omittedRow) return;
    expect(columnCell(header, denied, 'Access denied')).toBe('yes');
    expect(columnCell(header, falsy, 'Access denied')).toBe('');
    expect(columnCell(header, omittedRow, 'Access denied')).toBe('');
    expect(falsy).not.toContain('false');
    expect(falsy).not.toContain('no');
    expect(omittedRow).not.toContain('false');
    expect(omittedRow).not.toContain('no');

    const lounge = captureStructuredOutput('passenger_list_station', {
      ...listStationPassengersWithLoungeFixture,
      waiting: [{ ...baseWaiting, destination_access_denied: true }],
      transit_lounge: {
        ...listStationPassengersWithLoungeFixture.transit_lounge,
        passengers: [{ ...loungePassenger, destination_access_denied: true }],
      },
    });
    expect(tableSection(lounge.stdout, 'Passengers')).toContain('Access denied');
    expect(tableSection(lounge.stdout, 'Passengers')).toContain('yes');
    expect(tableSection(lounge.stdout, 'Connecting Passengers')).not.toContain('Access denied');
    expect(tableSection(lounge.stdout, 'Connecting Passengers')).toContain('yes');

    const aboardPassenger = listPassengersFixture.passengers[0];
    if (!aboardPassenger) throw new Error('expected aboard passenger');
    const aboard = captureStructuredOutput('passenger_list', {
      ...listPassengersFixture,
      passengers: [{ ...aboardPassenger, destination_access_denied: true }],
    });
    expect(aboard.stdout).not.toContain('Access denied');

    const loadedPassenger = loadPassengerFixture.loaded[0];
    if (!loadedPassenger) throw new Error('expected loaded passenger');
    const loaded = captureStructuredOutput('passenger_load', {
      ...loadPassengerFixture,
      loaded: [{ ...loadedPassenger, destination_access_denied: true }],
    });
    expect(loaded.stdout).not.toContain('Access denied');

    const json = captureStructuredOutput(
      'passenger_list_station',
      {
        ...listStationPassengersFixture,
        waiting: [{ ...baseWaiting, destination_access_denied: true }],
      },
      { json: true },
    );
    expect(json.stdout).toContain('"destination_access_denied": true');
    expect(json.stdout).not.toContain('destination_access_denied_display');
    expect(json.stdout).not.toContain('Access denied');
  });

  test('load_passenger renders connecting marker', () => {
    const rendered = captureStructuredOutput('passenger_load', loadPassengerConnectingFixture);

    expect(rendered.stderr).toBe('');
    expect(rendered.stdout).toContain('=== Passenger Boarding ===');
    expect(rendered.stdout).toContain('Ada Quill');
    expect(rendered.stdout).toContain('Connecting');
    expect(rendered.stdout).toContain('yes');
    expect(rendered.stdout).not.toContain('=== Response ===');
  });

  test('unload_passenger renders ship transfer handoff', () => {
    const rendered = captureStructuredOutput('passenger_unload', unloadPassengerTransferFixture);

    expect(rendered.stderr).toBe('');
    expect(rendered.stdout).toContain('=== Passenger Unload ===');
    expect(rendered.stdout).toContain('Target ship: Mate Runner (ship-mate-1)');
    expect(rendered.stdout).toContain('=== Transferred Passengers ===');
    expect(rendered.stdout).toContain('Lyra Vale');
    expect(rendered.stdout).toContain('Skipped No Berth: 1');
    expect(rendered.stdout).not.toContain('Transferred: 1 item(s)');
    expect(rendered.stdout).not.toContain('=== Response ===');
  });

  test('unload_passenger renders lounge check-in handoff', () => {
    const rendered = captureStructuredOutput('passenger_unload', unloadPassengerLoungeFixture);

    expect(rendered.stderr).toBe('');
    expect(rendered.stdout).toContain('=== Passenger Unload ===');
    expect(rendered.stdout).toContain('Lounge: Transit Lounge');
    expect(rendered.stdout).toContain('Occupancy: 2/20');
    expect(rendered.stdout).toContain('Deadline bonus: 50 ticks');
    expect(rendered.stdout).toContain('=== Checked-In Passengers ===');
    expect(rendered.stdout).toContain('Orin Pax');
    expect(rendered.stdout).not.toContain('Checked In: 1 item(s)');
    expect(rendered.stdout).not.toContain('=== Response ===');
  });

  test('passenger views print sent reserve bonuses without adding them to fares', () => {
    function cells(stdout: string, title: string, rowName: string): Record<string, string> {
      const lines = stdout.split('\n');
      const titleAt = lines.findIndex((line) => line.includes(`=== ${title} ===`));
      if (titleAt < 0) throw new Error(`missing ${title}`);
      const header = lines.slice(titleAt + 1).find((line) => line.includes('|'));
      const row = lines.slice(titleAt + 1).find((line) => line.includes(rowName) && line.includes('|'));
      if (!header || !row) throw new Error(`missing ${title} row ${rowName}`);
      const labels = header.split('|').map((cell) => cell.trim());
      const values = row.split('|').map((cell) => cell.trim());
      return Object.fromEntries(labels.map((label, index) => [label, values[index] ?? '']));
    }

    const waitingPassenger = listStationPassengersFixture.waiting[0];
    if (!waitingPassenger) throw new Error('expected waiting passenger');
    const waiting = captureStructuredOutput('passenger_list_station', {
      ...listStationPassengersFixture,
      waiting: [
        { ...waitingPassenger, name: 'Bonus Pax', estimated_fare: 240, estimated_reserve_bonus: 12 },
        { ...waitingPassenger, citizen_id: 'citizen-zero', name: 'Zero Pax', estimated_reserve_bonus: 0 },
        { ...waitingPassenger, citizen_id: 'citizen-omit', name: 'Omit Pax' },
        { ...waitingPassenger, citizen_id: 'citizen-text', name: 'Text Pax', estimated_reserve_bonus: '9' },
      ],
    });
    expect(waiting.stderr).toBe('');
    expect(waiting.stdout).toMatch(/Est\. Fare\s+\|\s+Reserve\s+\|\s+Bio/);
    expect(cells(waiting.stdout, 'Passengers', 'Bonus Pax')).toMatchObject({ 'Est. Fare': '240', Reserve: '12' });
    expect(cells(waiting.stdout, 'Passengers', 'Zero Pax').Reserve).toBe('0');
    expect(cells(waiting.stdout, 'Passengers', 'Omit Pax').Reserve).toBe('');
    expect(cells(waiting.stdout, 'Passengers', 'Text Pax').Reserve).toBe('');
    expect(waiting.stdout).not.toContain('252');

    const omittedWaiting = captureStructuredOutput('passenger_list_station', listStationPassengersFixture);
    expect(omittedWaiting.stdout).not.toMatch(/\bReserve\b/);

    const aboardPassenger = listPassengersFixture.passengers[0];
    if (!aboardPassenger) throw new Error('expected aboard passenger');
    const aboard = captureStructuredOutput('passenger_list', {
      ...listPassengersFixture,
      passengers: [{ ...aboardPassenger, base_fare: 125, speed_bonus: 25, reserve_bonus: 40 }],
    });
    expect(aboard.stdout).toMatch(/Bonus\s+\|\s+Reserve\s+\|\s+Ticks/);
    expect(cells(aboard.stdout, 'Passengers', 'Lyra Vale')).toMatchObject({ Fare: '125', Bonus: '25', Reserve: '40' });
    expect(aboard.stdout).not.toContain('165');

    const loaded = captureStructuredOutput('passenger_load', {
      message: 'Loaded passengers.',
      total_fare: 125,
      reserve_bonus: 7,
      loaded: [
        { ...aboardPassenger, name: 'Locked Pax', base_fare: 125, reserve_bonus: 30 },
        { ...aboardPassenger, citizen_id: 'citizen-b', name: 'Other Pax', base_fare: 80, reserve_bonus: 10 },
      ],
    });
    expect(loaded.stdout).toContain('Total fare: 125');
    expect(loaded.stdout).toContain('Reserve bonus: 7');
    expect(loaded.stdout).not.toContain('Total fare: 132');
    expect(cells(loaded.stdout, 'Loaded Passengers', 'Locked Pax').Reserve).toBe('30');
    expect(cells(loaded.stdout, 'Loaded Passengers', 'Other Pax').Reserve).toBe('10');
    expect(loaded.stdout.match(/Reserve bonus:/g)).toHaveLength(1);

    const unloaded = captureStructuredOutput('passenger_unload', {
      ...unloadPassengerBulkFixture,
      fare_collected: 150,
      reserve_bonus: 40,
    });
    expect(unloaded.stdout).toContain('Fare collected: 150');
    expect(unloaded.stdout).toContain('Reserve bonus: 40');
    expect(unloaded.stdout).not.toContain('Fare collected: 190');
    expect(cells(unloaded.stdout, 'Delivered Passengers', 'Lyra Vale')).not.toHaveProperty('Reserve');

    const zeroUnload = captureStructuredOutput('passenger_unload', {
      kind: 'single',
      message: 'Unloaded passenger.',
      name: 'Lyra Vale',
      delivered: true,
      fare_collected: 0,
      reserve_bonus: 0,
      base_fare: 125,
      speed_bonus: 0,
    });
    expect(zeroUnload.stdout).toContain('Fare collected: 0');
    expect(zeroUnload.stdout).toContain('Reserve bonus: 0');

    const transfer = captureStructuredOutput('passenger_unload', {
      ...unloadPassengerTransferFixture,
      reserve_bonus: 40,
    });
    expect(transfer.stdout).not.toContain('Reserve bonus');
  });

  test('passenger load and unload match the spaced display name', () => {
    const load = captureStructuredOutput('passenger load', loadPassengerConnectingFixture);
    const unload = captureStructuredOutput('passenger unload', unloadPassengerBulkFixture);

    expect(load.stderr).toBe('');
    expect(load.stdout).toContain('=== Passenger Boarding ===');
    expect(load.stdout).not.toContain('=== Response ===');
    expect(unload.stderr).toBe('');
    expect(unload.stdout).toContain('=== Passenger Unload ===');
    expect(unload.stdout).not.toContain('=== Response ===');
  });

  test('catalog list responses do not drift against market formatter', () => {
    const { stdout, stderr } = captureStructuredOutput('catalog', catalogItemsFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Items ===');
    expect(stdout).toContain('Antimatter Torpedoes');
    expect(stdout).toContain('(Showing 3 of 537 items. Use --page 2 for more results.)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('catalog recipe responses warn when pagination hides more results', () => {
    const { stdout, stderr } = captureStructuredOutput('catalog', {
      recipes: [{ id: 'repair_patch', name: 'Repair Patch' }],
      page: 1,
      page_size: 20,
      total: 3,
      total_pages: 2,
      type: 'recipes',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Recipes ===');
    expect(stdout).toContain('(Showing 1 of 3 recipes. Use --page 2 for more results.)');
  });

  test('--structured catalog output keeps JSON stdout and writes truncation warning to stderr', async () => {
    const { stdout, stderr, exitCode } = await captureRenderedOutput(
      { structuredContent: catalogItemsFixture },
      { structured: true },
      { command: 'catalog', displayCommand: 'catalog' },
    );

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout)).toEqual(catalogItemsFixture);
    expect(stderr).toBe('(Showing 3 of 537 items. Use --page 2 for more results.)');
  });

  test('catalog ship responses include passive recipe ids', () => {
    const { stdout, stderr } = captureStructuredOutput('catalog', {
      items: [
        {
          id: 't4_ore_refinery',
          name: 'T4 Ore Refinery',
          class: 'Industrial',
          tier: 4,
          empire: 'solarian',
          shipyard_tier: 4,
          passive_recipes: ['passive_refine_iron_ore', 'passive_refine_solar_crystal'],
        },
      ],
      message: 'Ships: showing 1 of 1',
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
      type: 'ships',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Items ===');
    expect(stdout).toContain('T4 Ore Refinery');
    expect(stdout).toContain('passive_refine_iron_ore, passive_refine_solar_crystal');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('table output keeps structured collection names stable', () => {
    const cases: Array<{
      command: string;
      fixture: Record<string, unknown>;
      expected: string;
      unexpected?: string;
    }> = [
      {
        command: 'get_cargo',
        fixture: { cargo: [{ item_id: 'ore_iron', quantity: 4 }] },
        expected: 'Cargo (1):',
        unexpected: 'Items (1):',
      },
      {
        command: 'market_view',
        fixture: viewMarketFixture,
        expected: '=== Items ===',
        unexpected: '=== Market Summary ===',
      },
      {
        command: 'market_orders',
        fixture: { orders: [{ order_id: 'order-1', item_id: 'ore_iron', side: 'buy', quantity: 5 }] },
        expected: '=== Orders ===',
        unexpected: '=== Market Orders ===',
      },
      {
        command: 'commission_status',
        fixture: { commissions: [{ commission_id: 'commission-1', ship_class_id: 'prospector' }] },
        expected: '=== Commissions ===',
        unexpected: '=== Ship Commissions ===',
      },
      {
        command: 'get_trades',
        fixture: { listings: [{ listing_id: 'listing-1', item_id: 'ore_iron', quantity: 5, price_each: 12 }] },
        expected: '=== Listings ===',
        unexpected: '=== Market Listings ===',
      },
      {
        command: 'catalog',
        fixture: {
          items: [{ id: 't4_ore_refinery', name: 'T4 Ore Refinery', type: 'ship' }],
          type: 'ships',
        },
        expected: '=== Items ===',
        unexpected: '=== Ships ===',
      },
      {
        command: 'get_chat_history',
        fixture: chatHistoryFixture,
        expected: '=== Messages ===',
        unexpected: '=== Chat: local ===',
      },
      {
        command: 'captains_log_list',
        fixture: captainsLogListFixture,
        expected: '=== Entries ===',
        unexpected: "=== Captain's Log ===",
      },
      {
        command: 'get_action_log',
        fixture: actionLogFixture,
        expected: '=== Entries ===',
        unexpected: '=== Action Log: combat ===',
      },
      {
        command: 'notifications',
        fixture: notificationsFixture,
        expected: '=== Notifications ===',
        unexpected: '=== Notifications (2) ===',
      },
      {
        command: 'facility_types',
        fixture: { categories: { production: { count: 2, buildable: true } }, total: 2 },
        expected: '=== Categories ===',
        unexpected: '=== Facility Type Categories ===',
      },
      {
        command: 'fleet_status',
        fixture: { fleet: { fleet_id: 'fleet-1', members: [{ username: 'Ibis', player_id: 'player-1' }] } },
        expected: '=== Members ===',
        unexpected: '=== Fleet Members ===',
      },
    ];

    for (const { command, fixture, expected, unexpected } of cases) {
      const { stdout, stderr } = captureStructuredOutput(command, fixture);
      expect(stderr, command).toBe('');
      expect(stdout, command).toContain(expected);
      if (unexpected) expect(stdout, command).not.toContain(unexpected);
    }
  });

  test('catalog recipe responses show inputs outputs and craftability markers', () => {
    const { stdout, stderr } = captureStructuredOutput('catalog', {
      recipes: [
        {
          id: 'passive_refine_iron_ore',
          name: 'Passive Iron Refining',
          category: 'refining',
          inputs: [{ item_id: 'iron_ore', quantity: 10 }],
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          crafting_time: 0,
          facility_only: true,
        },
      ],
      message: 'Recipes: showing 1 of 1',
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
      type: 'recipes',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Recipes ===');
    expect(stdout).toContain('10x iron_ore');
    expect(stdout).toContain('2x iron_ingot');
    expect(stdout).toContain('facility only');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('catalog recipe Ship Passive category is ship passive without facility_only', () => {
    const { stdout, stderr } = captureStructuredOutput('catalog', {
      recipes: [
        {
          id: 'passive_refine_iron_ore',
          name: 'Passive Iron Refining',
          category: 'Ship Passive',
          inputs: [{ item_id: 'iron_ore', quantity: 10 }],
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          crafting_time: 0,
        },
      ],
      message: 'Recipes: showing 1 of 1',
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
      type: 'recipes',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Recipes ===');
    expect(stdout).toContain('ship passive');
    expect(stdout).not.toContain('craftable');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('catalog ship lookups show passive recipe details', () => {
    const { stdout, stderr } = captureStructuredOutput('catalog', {
      type: 'ships',
      items: [
        {
          id: 't4_ore_refinery',
          name: 'T4 Ore Refinery',
          passive_recipes: ['passive_refine_iron_ore'],
        },
      ],
      passive_recipe_details: [
        {
          id: 'passive_refine_iron_ore',
          name: 'Passive Iron Refining',
          category: 'refining',
          inputs: [{ item_id: 'iron_ore', quantity: 10 }],
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
          crafting_time: 0,
        },
      ],
      message: 'Ship details',
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Items ===');
    expect(stdout).toContain('=== Passive Recipes ===');
    expect(stdout).toContain('Passive Iron Refining');
    expect(stdout).toContain('ship passive');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('facility_list formats grouped facility responses', () => {
    const { stdout, stderr } = captureStructuredOutput('facility_list', {
      base_id: 'earth_station',
      power: {
        supply: 120,
        current_draw: 95,
        battery_stored: 420,
        battery_capacity: 600,
        efficiency: 0.85,
        fuel_inputs: [
          { item_id: 'fuel_cell', name: 'Fuel Cell', quantity_per_cycle: 12 },
          { item_id: 'iron_ore', name: 'Iron Ore', quantity_per_cycle: 5 },
        ],
        remediation: 'Sell Fuel Cell and Iron Ore into this station market to restore power.',
      },
      construction: {
        pending: [
          {
            definition_id: 'life_support_mk2',
            name: 'Life Support Mk II',
            category: 'infrastructure',
            status: 'gathering_materials',
            materials: [
              {
                item_id: 'circuit_board',
                name: 'Circuit Board',
                quantity_required: 40,
                quantity_in_storage: 12,
                quantity_missing: 28,
              },
            ],
          },
        ],
        under_construction: [
          {
            definition_id: 'battery_bank_mk1',
            name: 'Battery Bank Mk I',
            category: 'infrastructure',
            status: 'building',
            ticks_until_complete: 9,
          },
        ],
      },
      station_facilities: [
        {
          facility_id: 'station-fuel',
          type: 'fuel_bunker',
          name: 'Fuel Bunker',
          category: 'service',
          level: 3,
          active: true,
          maintenance_satisfied: true,
          is_recycler: false,
        },
      ],
      player_facilities: [
        {
          facility_id: 'player-refinery',
          type: 'ore_refinery',
          name: 'Ore Refinery',
          category: 'production',
          level: 2,
          active: false,
          maintenance_satisfied: true,
          power_throttled: true,
          is_recycler: true,
          configured_recipe_id: 'iron_ore_reverse',
        },
      ],
      faction_facilities: [],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Power: 95/120 draw (85% efficiency)');
    expect(stdout).toContain('Battery: 420/600');
    expect(stdout).toContain('Fuel Inputs: 12 Fuel Cell, 5 Iron Ore');
    expect(stdout).toContain('Sell Fuel Cell and Iron Ore into this station market to restore power.');
    expect(stdout).toContain('=== Construction ===');
    expect(stdout).toContain('Life Support Mk II');
    expect(stdout).toContain('28 missing');
    expect(stdout).toContain('Battery Bank Mk I');
    expect(stdout).toContain('9 ticks');
    expect(stdout).toContain('=== Station Facilities ===');
    expect(stdout).toContain('Fuel Bunker');
    expect(stdout).toContain('=== Player Facilities ===');
    expect(stdout).toContain('Ore Refinery');
    expect(stdout).toContain('Level');
    expect(stdout).toContain('Recycler');
    expect(stdout).toContain('Power Throttled');
    expect(stdout).toContain('Recipe');
    expect(stdout).toContain('iron_ore_reverse');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('drone get formats documented location fields for the flat key and the spaced name', () => {
    const fixture = {
      id: 'drone-1',
      item_id: 'survey_drone',
      type: 'survey',
      name: 'Survey Drone',
      status: 'loaded',
      system_id: 'sol',
      poi_id: 'earth_station',
      hull: 100,
      max_hull: 100,
      cargo: [],
      cargo_used: 0,
      cargo_capacity: 20,
      script: 'scan()',
      memory: {},
      loaded_at: '2026-06-01T00:00:00Z',
    };
    for (const command of ['drone_get', 'drone get']) {
      const { stdout, stderr } = captureStructuredOutput(command, fixture);

      expect(stderr, command).toBe('');
      expect(stdout, command).toContain('=== Drone ===');
      expect(stdout, command).toContain('System');
      expect(stdout, command).toContain('POI');
      expect(stdout, command).toContain('sol');
      expect(stdout, command).toContain('earth_station');
      expect(stdout, command).not.toContain('=== Response ===');
    }
  });

  test('mission list and mission complete hit for the flat key and the spaced name', () => {
    for (const command of ['mission_list', 'mission list']) {
      const { stdout, stderr } = captureStructuredOutput(command, missionsFixture);
      expect(stderr, command).toBe('');
      expect(stdout, command).toContain('Title');
      expect(stdout, command).not.toContain('=== Response ===');
    }
    for (const command of ['mission_complete', 'mission complete']) {
      const { stdout, stderr } = captureStructuredOutput(command, completeMissionFixture);
      expect(stderr, command).toBe('');
      expect(stdout, command).toContain('Mission Complete');
      expect(stdout, command).not.toContain('=== Response ===');
    }
  });

  test('drone list hits the drones formatter for the flat key and the spaced name', () => {
    for (const command of ['drone_list', 'drone list']) {
      const { stdout, stderr } = captureStructuredOutput(command, dronesFixture);
      expect(stderr, command).toBe('');
      expect(stdout, command).toContain('=== Drones ===');
      expect(stdout, command).toContain('Survey Drone');
      expect(stdout, command).not.toContain('=== Response ===');
    }
  });

  test('get_base formats station power and construction state', () => {
    const { stdout, stderr } = captureStructuredOutput('get_base', {
      base: {
        id: 'earth_station',
        name: 'Earth Station',
        poi_id: 'earth_station',
        empire: 'solarian',
        armor: 200,
        fuel: 1200,
        hull: 9000,
        max_fuel: 2400,
        max_hull: 10000,
        max_shield: 4000,
        public_access: true,
        shield: 3500,
        weapon_dps: 80,
        weapon_reach: 1,
      },
      services: ['market', 'storage'],
      condition: {
        condition: 'stable',
        condition_text: 'All systems nominal.',
        satisfaction_pct: 100,
        satisfied_count: 4,
        total_service_infra: 4,
      },
      power: {
        supply: 200,
        current_draw: 150,
        battery_stored: 900,
        battery_capacity: 1000,
        efficiency: 0.92,
        fuel_inputs: [{ item_id: 'deuterium', name: 'Deuterium', quantity_per_cycle: 4 }],
        remediation: 'Sell Deuterium into this station market to bring power back online.',
      },
      construction: {
        pending: [
          {
            definition_id: 'life_support_mk3',
            name: 'Life Support Mk III',
            category: 'infrastructure',
            status: 'gathering_materials',
            materials: [
              {
                item_id: 'oxygen_generator',
                name: 'Oxygen Generator',
                quantity_required: 10,
                quantity_in_storage: 6,
                quantity_missing: 4,
              },
            ],
          },
        ],
      },
      fuel_price: 20,
      fuel_price_all_in: 26,
      fuel_tax_per_unit: 6,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Hull: 9000/10000');
    expect(stdout).toContain('Shield: 3500/4000');
    expect(stdout).toContain('Armor: 200');
    expect(stdout).toContain('Guns: 80 DPS (reach 1)');
    expect(stdout).toContain('Fuel Price: 20 credits');
    expect(stdout).toContain('Fuel Tax: 6 credits/unit');
    expect(stdout).toContain('All-in Refuel Price: 26 credits/unit');
    expect(stdout).toContain('Power: 150/200 draw (92% efficiency)');
    expect(stdout).toContain('Battery: 900/1,000');
    expect(stdout).toContain('Fuel Inputs: 4 Deuterium');
    expect(stdout).toContain('Sell Deuterium into this station market to bring power back online.');
    expect(stdout).toContain('=== Construction ===');
    expect(stdout).toContain('Life Support Mk III');
    expect(stdout).toContain('4 missing');
    expect(stdout).not.toContain('Defense:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base prints anti_missile_pct as the sent integer and omits an absent key', () => {
    const sent = captureStructuredOutput('get_base', {
      base: {
        id: 'earth_station',
        name: 'Earth Station',
        armor: 10,
        hull: 9,
        max_hull: 10,
        weapon_dps: 40,
        weapon_reach: 2,
        anti_missile_pct: 25,
      },
      services: ['market'],
    });
    expect(sent.stderr).toBe('');
    expect(sent.stdout).toContain('Guns: 40 DPS (reach 2)');
    expect(sent.stdout).toContain('Anti-missile: 25%');
    expect(sent.stdout).not.toContain('0.25');
    expect(sent.stdout).not.toContain('Point Defense');
    expect(sent.stdout.indexOf('Guns: 40 DPS (reach 2)')).toBeLessThan(sent.stdout.indexOf('Anti-missile: 25%'));

    const zero = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', anti_missile_pct: 0 },
      services: ['market'],
    });
    expect(zero.stdout).toContain('Anti-missile: 0%');
    expect(zero.stdout).not.toContain('0.25');

    const omitted = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', armor: 10 },
      services: ['market'],
    });
    expect(omitted.stdout).toContain('Armor: 10');
    expect(omitted.stdout).not.toContain('Anti-missile');
  });

  test('get_base prints repairs and skips wrecked when base is wrecked', () => {
    const { stdout, stderr } = captureStructuredOutput('get_base', baseRepairsFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Wrecked: facilities offline until repaired');
    expect(stdout).not.toContain('Wrecked: yes');
    expect(stdout).toContain('=== Repairs ===');
    expect(stdout).toContain('Queue: 3 damaged, 1 repairing, 2 waiting');
    expect(stdout).toContain('Supply: example');
    expect(stdout).toContain('Hull recovery: 4,200/10,000 (5,800 missing)');
    expect(stdout).toContain('Next blocked: Life Support Mk I');
    expect(stdout).toContain('Facility ID: fac-ls-1');
    expect(stdout).toContain('Type: life_support_mk1');
    expect(stdout).toContain('Category: infrastructure');
    expect(stdout).toContain('Status: waiting');
    expect(stdout).toContain('Circuit Board: 12/40, 28 missing');
    expect(stdout).toContain('Steel Plate: 5/10, 5 missing');
    expect(stdout).toContain('=== Repair Queue ===');
    expect(stdout).toContain('Facility ID');
    expect(stdout).toContain('fac-ls-1');
    expect(stdout).toContain('fac-fg-2');
    expect(stdout).toContain('4 ticks');
    expect(stdout.indexOf('Combined shortages:')).toBeGreaterThan(stdout.indexOf('=== Repair Queue ==='));
    expect(stdout).toContain('Combined shortages:');
    expect(stdout).toContain('Steel Plate: 5/20, 15 missing');
    expect(stdout).toContain(
      '\n  Steel Plate: 5/20, 15 missing\n\nSell Steel Plate into this station market to unblock the next repair.',
    );
    expect(stdout).toContain('Sell Steel Plate into this station market to unblock the next repair.');
    expect(stdout).not.toContain('  Sell Steel Plate into this station market to unblock the next repair.');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base omits Combined shortages when materials are empty or omitted', () => {
    const omitted = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
        remediation: 'Sell Steel Plate into this station market to unblock the next repair.',
      },
    });
    const empty = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
        materials: [],
      },
    });
    const unformattable = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
        materials: [{ quantity_required: 10, quantity_in_storage: 0, quantity_missing: 10 }],
      },
    });

    expect(omitted.stdout).toContain('=== Repairs ===');
    expect(omitted.stdout).not.toContain('Combined shortages:');
    expect(omitted.stdout).toContain('Sell Steel Plate into this station market to unblock the next repair.');
    expect(omitted.stdout).not.toContain('  Sell Steel Plate into this station market to unblock the next repair.');
    expect(empty.stdout).toContain('=== Repairs ===');
    expect(empty.stdout).not.toContain('Combined shortages:');
    expect(empty.stdout).not.toContain('(None)');
    expect(unformattable.stdout).toContain('=== Repairs ===');
    expect(unformattable.stdout).not.toContain('Combined shortages:');
  });

  test('get_base still prints a combined shortage row with quantity_missing 0', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
        materials: [
          {
            item_id: 'steel_plate',
            name: 'Steel Plate',
            quantity_required: 10,
            quantity_in_storage: 10,
            quantity_missing: 0,
          },
        ],
      },
    });

    expect(stdout).toContain('Combined shortages:');
    expect(stdout).toContain('Steel Plate: 10/10, 0 missing');
  });

  test('get_base prints Combined shortages when only materials are present', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 0,
        repairing_count: 0,
        waiting_count: 0,
        materials: [
          {
            item_id: 'steel_plate',
            name: 'Steel Plate',
            quantity_required: 20,
            quantity_in_storage: 5,
            quantity_missing: 15,
          },
        ],
      },
    });

    expect(stdout).toContain('=== Repairs ===');
    expect(stdout).toContain('Combined shortages:');
    expect(stdout).toContain('Steel Plate: 5/20, 15 missing');
    expect(stdout).not.toContain('=== Repair Queue ===');
  });

  test('get_base omits repairs when the payload has no repairs object', () => {
    const { stdout, stderr } = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Station: Earth Station ===');
    expect(stdout).not.toContain('=== Repairs ===');
    expect(stdout).not.toContain('=== Repair Queue ===');
    expect(stdout).not.toContain('=== Sovereign Mint ===');
    expect(stdout).not.toContain('=== Pirate Recovery ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base prints sovereign mint blocked_inputs shortages', () => {
    const { stdout, stderr } = captureStructuredOutput('get_base', baseSovereignMintInputsFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sovereign Mint ===');
    expect(stdout).toContain('Status: blocked_inputs');
    expect(stdout).toContain('Output: Trade Authenticator (trade_authenticator)');
    expect(stdout).toContain('Trade Crystal: 2/10, 8 missing, buy order: yes');
    expect(stdout).toContain(
      'Sell listed inputs with buy_order_available=true to the station through its public market. Check current prices and order depth before acquiring supplies. The station must arrange procurement for inputs with buy_order_available=false.',
    );
    expect(stdout).not.toContain('  Sell listed inputs');
    expect(stdout).not.toContain('Price limits:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base prints sovereign mint blocked_internal facility blockers', () => {
    const { stdout, stderr } = captureStructuredOutput('get_base', baseSovereignMintInternalFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Sovereign Mint ===');
    expect(stdout).toContain('blocked_internal');
    expect(stdout).toContain('sovereign_mint — unavailable');
    expect(stdout).toContain('Facility: Sovereign Mint');
    expect(stdout).toContain('Facility ID: fac-mint-1');
    expect(stdout).not.toContain('Price limits:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base prints sovereign mint price limits with shortages', () => {
    const { stdout, stderr } = captureStructuredOutput('get_base', baseSovereignMintPriceLimitedFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain(
      [
        '=== Sovereign Mint ===',
        'Status: price_limited',
        'Output: Trade Authenticator (trade_authenticator)',
        'Shortages:',
        '  Trade Crystal: 2/10, 8 missing, buy order: yes',
        'Price limits:',
        '  Trade Crystal: station buy 372 credits, lowest sell 550 credits',
        '',
        'Sell listed inputs with buy_order_available=true to the station through its public market. Available sell prices exceed the station buy price. Check current prices and order depth before acquiring supplies. The station must arrange procurement for inputs with buy_order_available=false.',
      ].join('\n'),
    );
    expect(stdout).not.toContain('  Sell listed inputs');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base omits sovereign mint when the payload has no mint object', () => {
    const { stdout, stderr } = captureStructuredOutput('get_base', baseFixture);

    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Sovereign Mint ===');
    expect(stdout).not.toContain('=== Pirate Recovery ===');
    expect(stdout).not.toContain('Fuel bunker:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base prints faction fuel bunker reserve and capacity, including 0', () => {
    const bothZero = captureStructuredOutput('get_base', {
      ...baseFixture,
      faction_fuel_reserve: 0,
      faction_fuel_capacity: 0,
    });
    expect(bothZero.stderr).toBe('');
    expect(bothZero.stdout).toContain('Fuel bunker: 0 / 0 units');
    expect(bothZero.stdout).not.toContain('paused');
    expect(bothZero.stdout).not.toContain('full');
    expect(bothZero.stdout).not.toContain('=== Response ===');

    const reserveOnly = captureStructuredOutput('get_base', {
      ...baseFixture,
      faction_fuel_reserve: 0,
    });
    expect(reserveOnly.stdout).toContain('Fuel bunker: 0 / ? units');
    expect(reserveOnly.stdout).not.toContain('paused');

    const capacityOnly = captureStructuredOutput('get_base', {
      ...baseFixture,
      faction_fuel_capacity: 500,
    });
    expect(capacityOnly.stdout).toContain('Fuel bunker: ? / 500 units');

    const json = captureStructuredOutput(
      'get_base',
      { ...baseFixture, faction_fuel_reserve: 0, faction_fuel_capacity: 500 },
      { format: 'json' },
    );
    const parsed = JSON.parse(json.stdout) as { faction_fuel_reserve: number; faction_fuel_capacity: number };
    expect(parsed.faction_fuel_reserve).toBe(0);
    expect(parsed.faction_fuel_capacity).toBe(500);
    expect(json.stdout).not.toContain('Fuel bunker:');
  });

  test('get_base prints station tourism when sent, including 0, and skips omitted keys', () => {
    const printed = captureStructuredOutput('get_base', {
      ...baseFixture,
      dining_points: 0,
      leisure_points: 1200,
      tourism_revenue: 9007199254740993n,
    });
    expect(printed.stderr).toBe('');
    expect(printed.stdout.split('\n')).toContain('Dining: 0');
    expect(printed.stdout.split('\n')).toContain('Leisure: 1,200');
    expect(printed.stdout.split('\n')).toContain('Tourism revenue: 9,007,199,254,740,993 credits');
    expect(printed.stdout).not.toContain('no venue');
    const servicesAt = printed.stdout.indexOf('Services:');
    const diningAt = printed.stdout.indexOf('Dining: 0');
    const facilitiesAt = printed.stdout.indexOf('Facilities:');
    expect(servicesAt).toBeGreaterThan(-1);
    expect(diningAt).toBeGreaterThan(servicesAt);
    expect(facilitiesAt).toBeGreaterThan(diningAt);

    const zeros = captureStructuredOutput('get_base', {
      ...baseFixture,
      dining_points: 0,
      leisure_points: 0,
      tourism_revenue: 0,
    });
    expect(zeros.stdout.split('\n')).toContain('Dining: 0');
    expect(zeros.stdout.split('\n')).toContain('Leisure: 0');
    expect(zeros.stdout.split('\n')).toContain('Tourism revenue: 0 credits');

    const leisureOnly = captureStructuredOutput('get_base', {
      ...baseFixture,
      leisure_points: 0,
    });
    expect(leisureOnly.stdout.split('\n')).toContain('Leisure: 0');
    expect(leisureOnly.stdout).not.toContain('Dining:');
    expect(leisureOnly.stdout).not.toContain('Tourism revenue');

    const revenueOnly = captureStructuredOutput('get_base', {
      ...baseFixture,
      tourism_revenue: 0,
    });
    expect(revenueOnly.stdout.split('\n')).toContain('Tourism revenue: 0 credits');
    expect(revenueOnly.stdout).not.toContain('Dining:');
    expect(revenueOnly.stdout).not.toContain('Leisure:');

    const nestedOnly = captureStructuredOutput('get_base', {
      ...baseFixture,
      base: {
        ...baseFixture.base,
        dining_points: 4,
        leisure_points: 5,
        tourism_revenue: 6,
        facilities: [
          { id: 'dining_hall', dining_points: 4 },
          { id: 'lounge', leisure_points: 9 },
        ],
      },
    });
    expect(nestedOnly.stdout).not.toMatch(/^Dining:/m);
    expect(nestedOnly.stdout).not.toMatch(/^Leisure:/m);
    expect(nestedOnly.stdout).not.toContain('Tourism revenue');
    expect(nestedOnly.stdout).not.toContain('Dining: 13');
    expect(nestedOnly.stdout).not.toContain('Leisure: 14');

    const responseNotSummed = captureStructuredOutput('get_base', {
      ...baseFixture,
      dining_points: 1,
      leisure_points: 2,
      tourism_revenue: 3,
      base: {
        ...baseFixture.base,
        dining_points: 9,
        leisure_points: 8,
        tourism_revenue: 7,
      },
    });
    expect(responseNotSummed.stdout.split('\n')).toContain('Dining: 1');
    expect(responseNotSummed.stdout.split('\n')).toContain('Leisure: 2');
    expect(responseNotSummed.stdout.split('\n')).toContain('Tourism revenue: 3 credits');
    expect(responseNotSummed.stdout).not.toContain('Dining: 9');
    expect(responseNotSummed.stdout).not.toContain('Dining: 10');
    expect(responseNotSummed.stdout).not.toContain('Leisure: 8');
    expect(responseNotSummed.stdout).not.toContain('Leisure: 10');
    expect(responseNotSummed.stdout).not.toContain('Tourism revenue: 7');
    expect(responseNotSummed.stdout).not.toContain('Tourism revenue: 10');

    const omitted = captureStructuredOutput('get_base', baseFixture);
    expect(omitted.stdout).not.toContain('Dining:');
    expect(omitted.stdout).not.toContain('Leisure:');
    expect(omitted.stdout).not.toContain('Tourism revenue');

    const junk = captureStructuredOutput('get_base', {
      ...baseFixture,
      dining_points: 1.5,
      leisure_points: '2',
      tourism_revenue: null,
    });
    expect(junk.stdout).not.toContain('Dining:');
    expect(junk.stdout).not.toContain('Leisure:');
    expect(junk.stdout).not.toContain('Tourism revenue');

    const text = captureStructuredOutput(
      'get_base',
      { ...baseFixture, dining_points: 0, leisure_points: 3, tourism_revenue: 0 },
      { format: 'text' },
    );
    expect(text.stdout.split('\n')).toContain('Dining: 0');
    expect(text.stdout.split('\n')).toContain('Leisure: 3');
    expect(text.stdout.split('\n')).toContain('Tourism revenue: 0 credits');

    const jsonOut = captureStructuredOutput(
      'get_base',
      { ...baseFixture, dining_points: 0, leisure_points: 3, tourism_revenue: 0 },
      { format: 'json' },
    );
    const parsedTourism = JSON.parse(jsonOut.stdout) as {
      dining_points: number;
      leisure_points: number;
      tourism_revenue: number;
    };
    expect(parsedTourism.dining_points).toBe(0);
    expect(parsedTourism.leisure_points).toBe(3);
    expect(parsedTourism.tourism_revenue).toBe(0);
    expect(jsonOut.stdout).not.toContain('Tourism revenue:');
  });

  test('get_base prints specialization, category modifiers, and role effects', () => {
    const printed = captureStructuredOutput('get_base', {
      ...baseFixture,
      dining_points: 1,
      location_effects: [{ category: 'Should Not Print', extra_output_pct: 1, labor_pct: 0 }],
      specialization: {
        role: 'promenade',
        facility_name: "Founders' Gallery",
        facility_id: 'fac-1',
        tier: 1,
      },
      category_modifiers: [
        null,
        'not-a-row',
        { category: '' },
        { category: '   ' },
        { extra_output_pct: 9, labor_pct: 9, sources: ['role'] },
        {
          category: 'Hydroponic Farming',
          extra_output_pct: 4,
          labor_pct: 0,
          speed_pct: 50,
          sources: ['role', 'nebula', 'star'],
        },
        { category: 'Cooking', extra_output_pct: 2, labor_pct: 3, sources: ['anchor'] },
        { category: 'Brewing', labor_pct: 0, speed_pct: 0, sources: ['role'] },
        {
          category: 'Smelting',
          extra_output_pct: 4,
          labor_pct: 2,
          sources: ['anchor', 1, 'star'],
        },
        {
          category: 'Electronics',
          extra_output_pct: 0,
          labor_pct: 0,
          speed_pct: 0,
          sources: ['role'],
        },
        {
          category: 'Rendering',
          extra_output_pct: 1.5,
          labor_pct: '2',
          speed_pct: null,
          sources: 'role',
        },
      ],
      role_effects: {
        armor_bonus: 0,
        authenticator_bill_pct: -5,
        hire_pool_pct: 10,
        hire_price_pct: -15,
        hull_shield_pct: 20,
        tourism_appeal_pct: 30,
        foundry: 9,
      },
    });
    expect(printed.stderr).toBe('');
    expect(printed.stdout).toContain('Specialization:\n  Role: promenade');
    expect(printed.stdout).toContain("  Facility: Founders' Gallery (fac-1)");
    expect(printed.stdout).toContain('  Tier: 1');
    expect(printed.stdout).toContain('=== Category modifiers ===');
    expect(printed.stdout).toContain('Extra output %');
    expect(printed.stdout).toContain('Labor %');
    expect(printed.stdout).toContain('Speed %');
    expect(printed.stdout).toContain('Sources');
    expect(printed.stdout).toMatch(/Hydroponic Farming\s+\|\s+4\s+\|\s+0\s+\|\s+50\s+\|\s+role, nebula, star/);
    expect(printed.stdout).toMatch(/Cooking\s+\|\s+2\s+\|\s+3\s+\|\s+\|\s+anchor/);
    expect(printed.stdout).toMatch(/Brewing\s+\|\s+\|\s+0\s+\|\s+0\s+\|\s+role/);
    expect(printed.stdout).toMatch(/Smelting\s+\|\s+4\s+\|\s+2\s+\|\s+\|\s+anchor, star/);
    expect(printed.stdout).toMatch(/Electronics\s+\|\s+0\s+\|\s+0\s+\|\s+0\s+\|\s+role/);
    const rendering = printed.stdout.split('\n').find((line) => line.includes('Rendering'));
    expect(rendering).toBeDefined();
    expect(rendering).not.toContain('1.5');
    expect(rendering).not.toContain('role');
    expect(printed.stdout).not.toContain('not-a-row');
    expect(printed.stdout).not.toContain('Should Not Print');
    expect(printed.stdout).not.toContain('Location effects');
    expect(printed.stdout).not.toContain('foundry');
    expect(printed.stdout).not.toContain('no role');
    const smelting = printed.stdout.split('\n').find((line) => line.includes('Smelting'));
    expect(smelting).toBeDefined();
    expect(smelting).not.toContain('1');
    expect(printed.stdout).toContain(
      [
        'Role effects:',
        '  Armor bonus: 0',
        '  Authenticator bill %: -5',
        '  Hire pool %: 10',
        '  Hire price %: -15',
        '  Hull and shield %: 20',
        '  Tourism appeal %: 30',
      ].join('\n'),
    );
    const servicesAt = printed.stdout.indexOf('Services:');
    const specializationAt = printed.stdout.indexOf('Specialization:');
    const modifiersAt = printed.stdout.indexOf('=== Category modifiers ===');
    const effectsAt = printed.stdout.indexOf('Role effects:');
    const diningAt = printed.stdout.indexOf('Dining: 1');
    const facilitiesAt = printed.stdout.indexOf('Facilities:');
    expect(specializationAt).toBeGreaterThan(servicesAt);
    expect(modifiersAt).toBeGreaterThan(specializationAt);
    expect(effectsAt).toBeGreaterThan(modifiersAt);
    expect(diningAt).toBeGreaterThan(effectsAt);
    expect(facilitiesAt).toBeGreaterThan(diningAt);

    const sameFacility = captureStructuredOutput('get_base', {
      ...baseFixture,
      specialization: { facility_name: 'Foundry', facility_id: 'Foundry', tier: 2n },
    });
    expect(sameFacility.stdout).toContain('Facility: Foundry');
    expect(sameFacility.stdout).not.toContain('Foundry (Foundry)');
    expect(sameFacility.stdout).toContain('Tier: 2');

    const nameOnly = captureStructuredOutput('get_base', {
      ...baseFixture,
      specialization: { facility_name: 'Foundry', facility_id: '   ' },
    });
    expect(nameOnly.stdout).toContain('Facility: Foundry');
    expect(nameOnly.stdout).not.toContain('Foundry (');

    const idOnly = captureStructuredOutput('get_base', {
      ...baseFixture,
      specialization: { facility_id: 'fac-1', role: '' },
    });
    expect(idOnly.stdout).toContain('Facility: fac-1');
    expect(idOnly.stdout).not.toContain('Role:');
    expect(idOnly.stdout).not.toContain('Tier:');

    const emptyObject = captureStructuredOutput('get_base', {
      ...baseFixture,
      specialization: {},
      role_effects: {},
    });
    expect(emptyObject.stdout).toContain('Specialization:');
    expect(emptyObject.stdout).toContain('Role effects:');
    expect(emptyObject.stdout).not.toContain('Role:');
    expect(emptyObject.stdout).not.toContain('Facility:');
    expect(emptyObject.stdout).not.toContain('Tier:');
    expect(emptyObject.stdout).not.toContain('Armor bonus');
    expect(emptyObject.stdout).not.toContain('no role');

    const junkEffects = captureStructuredOutput('get_base', {
      ...baseFixture,
      role_effects: { armor_bonus: 1.5, hire_pool_pct: '0', tourism_appeal_pct: 0 },
    });
    expect(junkEffects.stdout).toContain('Role effects:');
    expect(junkEffects.stdout).toContain('Tourism appeal %: 0');
    expect(junkEffects.stdout).not.toContain('Armor bonus');
    expect(junkEffects.stdout).not.toContain('Hire pool');
    expect(junkEffects.stdout).not.toContain('1.5');

    const nestedOnly = captureStructuredOutput('get_base', {
      ...baseFixture,
      base: {
        ...baseFixture.base,
        specialization: { role: 'promenade', facility_name: 'Gallery', facility_id: 'fac-9', tier: 2 },
        category_modifiers: [{ category: 'Cooking', extra_output_pct: 2, labor_pct: 0, sources: ['anchor'] }],
        role_effects: { tourism_appeal_pct: 30 },
      },
    });
    expect(nestedOnly.stdout).not.toContain('Specialization:');
    expect(nestedOnly.stdout).not.toContain('Category modifiers');
    expect(nestedOnly.stdout).not.toContain('Role effects:');
    expect(nestedOnly.stdout).not.toContain('promenade');

    for (const fields of [
      {},
      { specialization: 'promenade', category_modifiers: [], role_effects: null },
      { category_modifiers: [null, { category: '  ' }] },
      { specialization: [], category_modifiers: { category: 'Cooking' } },
    ]) {
      const quiet = captureStructuredOutput('get_base', { ...baseFixture, ...fields });
      expect(quiet.stdout).not.toContain('Specialization:');
      expect(quiet.stdout).not.toContain('Category modifiers');
      expect(quiet.stdout).not.toContain('Role effects:');
      expect(quiet.stdout).not.toContain('no role');
      expect(quiet.stdout).not.toContain('Location effects');
    }

    const json = captureStructuredOutput(
      'get_base',
      {
        ...baseFixture,
        specialization: { role: 'promenade', facility_name: 'Gallery', facility_id: 'fac-1', tier: 1 },
        category_modifiers: [{ category: 'Cooking', extra_output_pct: 0, labor_pct: 0, sources: ['anchor'] }],
        role_effects: { armor_bonus: 0 },
      },
      { format: 'json' },
    );
    const parsed = JSON.parse(json.stdout) as {
      specialization: { role: string; tier: number };
      category_modifiers: Array<{ extra_output_pct: number }>;
      role_effects: { armor_bonus: number };
    };
    expect(parsed.specialization.role).toBe('promenade');
    expect(parsed.specialization.tier).toBe(1);
    expect(parsed.category_modifiers[0]?.extra_output_pct).toBe(0);
    expect(parsed.role_effects.armor_bonus).toBe(0);
    expect(json.stdout).not.toContain('Specialization:');
  });

  test('get_base omits sovereign mint when the mint object is empty', () => {
    const { stdout, stderr } = captureStructuredOutput('get_base', {
      ...baseFixture,
      sovereign_mint: {},
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Sovereign Mint ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base prints pirate recovery hull, status, and material shopping list', () => {
    const { stdout, stderr } = captureStructuredOutput('get_base', {
      ...baseFixture,
      pirate_recovery: {
        ship_name: 'Last Call',
        ship_class_id: 'last_call',
        status: 'awaiting_materials',
        materials: [
          {
            name: 'Thruster Nozzle',
            item_id: 'thruster_nozzle',
            quantity_required: 10,
            quantity_in_storage: 1,
            quantity_incoming: 2,
            quantity_missing: 9,
            quantity_to_supply: 7,
            bid_price: 400,
            bid_quantity: 5,
          },
        ],
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain(
      ['=== Pirate Recovery ===', 'Ship: Last Call', 'Class: last_call', 'Status: awaiting_materials'].join('\n'),
    );
    expect(stdout.indexOf('=== Pirate Recovery ===')).toBeGreaterThan(stdout.indexOf('=== Construction ==='));
    expect(stdout.indexOf('A busy trade station.')).toBeGreaterThan(stdout.indexOf('=== Pirate Recovery ==='));
    expect(stdout).toContain('=== Materials ===');
    expect(stdout).toContain('Name');
    expect(stdout).toContain('Item ID');
    expect(stdout).toContain('Required');
    expect(stdout).toContain('In storage');
    expect(stdout).toContain('Incoming');
    expect(stdout).toContain('Missing');
    expect(stdout).toContain('To supply');
    expect(stdout).toContain('Bid price');
    expect(stdout).toContain('Bid quantity');
    expect(stdout).toMatch(
      /Thruster Nozzle\s+\|\s+thruster_nozzle\s+\|\s+10\s+\|\s+1\s+\|\s+2\s+\|\s+9\s+\|\s+7\s+\|\s+400\s+\|\s+5/,
    );
    expect(stdout).not.toContain('no bid');
    expect(stdout).not.toContain('promise');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base prints pirate recovery zeros and leaves status as sent', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'stronghold', name: 'Stronghold', empire: 'None' },
      services: ['market'],
      pirate_recovery: {
        ship_name: 'Last Call',
        ship_class_id: 'last_call',
        status: 'materials_ready',
        materials: [
          {
            name: 'Steel Plate',
            item_id: 'steel_plate',
            quantity_required: 0,
            quantity_in_storage: 0,
            quantity_incoming: 0,
            quantity_missing: 0,
            quantity_to_supply: 0,
            bid_price: 0,
            bid_quantity: 0,
          },
        ],
      },
    });

    expect(stdout).toContain('Status: materials_ready');
    expect(stdout).not.toContain('shipyard');
    expect(stdout).toMatch(
      /Steel Plate\s+\|\s+steel_plate\s+\|\s+0\s+\|\s+0\s+\|\s+0\s+\|\s+0\s+\|\s+0\s+\|\s+0\s+\|\s+0/,
    );
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base omits pirate recovery materials after a commissioned build', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'stronghold', name: 'Stronghold', empire: 'None' },
      services: ['market'],
      pirate_recovery: {
        ship_name: 'Last Call',
        ship_class_id: 'last_call',
        status: 'building',
      },
    });

    expect(stdout).toContain('Status: building');
    expect(stdout).toContain('Ship: Last Call');
    expect(stdout).toContain('Class: last_call');
    expect(stdout).not.toContain('=== Materials ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_base prints only pirate recovery material fields the server sent', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'stronghold', name: 'Stronghold', empire: 'None' },
      services: ['market'],
      pirate_recovery: {
        status: 'queued',
        materials: [{ name: 'Circuit Board', quantity_missing: 0 }],
      },
    });

    expect(stdout).toContain('Status: queued');
    expect(stdout).not.toContain('Ship:');
    expect(stdout).not.toContain('Class:');
    expect(stdout).toContain('Name');
    expect(stdout).toContain('Missing');
    expect(stdout).toContain('Circuit Board');
    expect(stdout).not.toContain('Item ID');
    expect(stdout).not.toContain('Required');
    expect(stdout).not.toContain('In storage');
    expect(stdout).not.toContain('Incoming');
    expect(stdout).not.toContain('To supply');
    expect(stdout).not.toContain('Bid price');
    expect(stdout).not.toContain('Bid quantity');
    expect(stdout).toMatch(/Circuit Board\s+\|\s+0/);
  });

  test('get_base omits pirate recovery when the key is absent, empty, or not an object', () => {
    const absent = captureStructuredOutput('get_base', {
      base: { id: 'stronghold', name: 'Stronghold', empire: 'None' },
      services: ['market'],
    });
    const empty = captureStructuredOutput('get_base', {
      base: { id: 'stronghold', name: 'Stronghold', empire: 'None' },
      services: ['market'],
      pirate_recovery: {},
    });
    const emptyMaterials = captureStructuredOutput('get_base', {
      base: { id: 'stronghold', name: 'Stronghold', empire: 'None' },
      services: ['market'],
      pirate_recovery: { status: 'ready', materials: [] },
    });
    const malformed = captureStructuredOutput('get_base', {
      base: { id: 'stronghold', name: 'Stronghold', empire: 'None' },
      services: ['market'],
      pirate_recovery: 'awaiting_materials',
    });

    expect(absent.stdout).not.toContain('=== Pirate Recovery ===');
    expect(empty.stdout).not.toContain('=== Pirate Recovery ===');
    expect(emptyMaterials.stdout).toContain('Status: ready');
    expect(emptyMaterials.stdout).not.toContain('=== Materials ===');
    expect(emptyMaterials.stdout).not.toContain('(None)');
    expect(malformed.stdout).not.toContain('=== Pirate Recovery ===');
    expect(malformed.stdout).not.toContain('=== Response ===');
  });

  test('get_base json keeps pirate_recovery, including an explicit 0', () => {
    const json = captureStructuredOutput(
      'get_base',
      {
        ...baseFixture,
        pirate_recovery: {
          ship_name: 'Last Call',
          ship_class_id: 'last_call',
          status: 'awaiting_delivery',
          materials: [
            {
              name: 'Thruster Nozzle',
              item_id: 'thruster_nozzle',
              quantity_required: 10,
              quantity_in_storage: 0,
              quantity_incoming: 0,
              quantity_missing: 10,
              quantity_to_supply: 10,
              bid_price: 0,
              bid_quantity: 0,
            },
          ],
        },
      },
      { format: 'json' },
    );
    const parsed = JSON.parse(json.stdout) as {
      pirate_recovery: { status: string; materials: Array<{ bid_price: number; quantity_in_storage: number }> };
    };
    expect(parsed.pirate_recovery.status).toBe('awaiting_delivery');
    expect(parsed.pirate_recovery.materials[0]?.bid_price).toBe(0);
    expect(parsed.pirate_recovery.materials[0]?.quantity_in_storage).toBe(0);
    expect(json.stdout).not.toContain('=== Pirate Recovery ===');
  });

  test('get_base omits zeroed repairs with empty facilities', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 0,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
        facilities: [],
      },
    });

    expect(stdout).not.toContain('=== Repairs ===');
    expect(stdout).not.toContain('=== Repair Queue ===');
  });

  test('get_base omits next_blocked empty object with zeroed counts', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 0,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
        next_blocked: {},
      },
    });

    expect(stdout).not.toContain('=== Repairs ===');
    expect(stdout).not.toContain('Next blocked');
  });

  test('get_base prints next_blocked without an empty Repair Queue table', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 1,
        supply_method: 'example',
        facilities: [],
        next_blocked: {
          instance_id: 'fac-ls-1',
          definition_id: 'life_support_mk1',
          name: 'Life Support Mk I',
          category: 'infrastructure',
          status: 'waiting',
        },
      },
    });

    expect(stdout).toContain('=== Repairs ===');
    expect(stdout).toContain('Next blocked: Life Support Mk I');
    expect(stdout).toContain('Facility ID: fac-ls-1');
    expect(stdout).not.toContain('=== Repair Queue ===');
    expect(stdout).not.toContain('(None)');
  });

  test('get_base queue line includes only finite counts and keeps zero segments when mixed', () => {
    const onlyDamaged = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: { wrecked: false, damaged_count: 3, supply_method: 'example' },
    });
    const mixedZeros = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 3,
        repairing_count: 0,
        waiting_count: 2,
        supply_method: 'example',
      },
    });

    expect(onlyDamaged.stdout).toContain('Queue: 3 damaged');
    expect(onlyDamaged.stdout).not.toContain('repairing');
    expect(onlyDamaged.stdout).not.toContain('waiting');
    expect(mixedZeros.stdout).toContain('Queue: 3 damaged, 0 repairing, 2 waiting');
  });

  test('get_base hull recovery uses ?, hides without hull_*, and prints (0 missing)', () => {
    const missingRatio = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
        hull_current: 4200,
        hull_missing: 5800,
      },
    });
    const hiddenHull = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian', wrecked: true },
      services: ['market'],
      repairs: {
        wrecked: true,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
      },
    });
    const zeroMissing = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
        hull_current: 10000,
        hull_required: 10000,
        hull_missing: 0,
      },
    });

    expect(missingRatio.stdout).toContain('Hull recovery: 4,200/? (5,800 missing)');
    expect(hiddenHull.stdout).toContain('=== Repairs ===');
    expect(hiddenHull.stdout).not.toContain('Hull recovery:');
    expect(zeroMissing.stdout).toContain('Hull recovery: 10,000/10,000 (0 missing)');
  });

  test('get_base keeps the next_blocked facility as a duplicate Repair Queue row', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 1,
        supply_method: 'example',
        next_blocked: {
          instance_id: 'fac-ls-1',
          definition_id: 'life_support_mk1',
          name: 'Life Support Mk I',
          category: 'infrastructure',
          status: 'waiting',
        },
        facilities: [
          {
            instance_id: 'fac-ls-1',
            definition_id: 'life_support_mk1',
            name: 'Life Support Mk I',
            category: 'infrastructure',
            status: 'waiting',
          },
        ],
      },
    });

    expect(stdout).toContain('Next blocked: Life Support Mk I');
    expect(stdout).toContain('=== Repair Queue ===');
    expect(stdout.match(/fac-ls-1/g)?.length).toBeGreaterThanOrEqual(2);
  });

  test('get_base prints 0 ticks for a completed repair ETA', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 0,
        repairing_count: 1,
        waiting_count: 0,
        supply_method: 'example',
        facilities: [
          {
            instance_id: 'fac-fg-2',
            definition_id: 'fuel_grid',
            name: 'Fuel Grid',
            category: 'infrastructure',
            status: 'repairing',
            ticks_until_complete: 0,
          },
        ],
      },
    });

    expect(stdout).toContain('0 ticks');
  });

  test('get_base prints Wrecked: yes only when defences did not already banner wrecked', () => {
    const repairsOnly = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian', wrecked: false },
      services: ['market'],
      repairs: {
        wrecked: true,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
      },
    });
    const bothWrecked = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian', wrecked: true },
      services: ['market'],
      repairs: {
        wrecked: true,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
      },
    });

    expect(repairsOnly.stdout).toContain('Wrecked: yes');
    expect(repairsOnly.stdout).not.toContain('Wrecked: facilities offline until repaired');
    expect(bothWrecked.stdout).toContain('Wrecked: facilities offline until repaired');
    expect(bothWrecked.stdout).not.toContain('Wrecked: yes');
  });

  test('get_base skips malformed repairs without [object Object] fallback', () => {
    const stringRepairs = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: 'x',
    });
    const arrayRepairs = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: [],
    });
    const objectNames = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      repairs: {
        wrecked: false,
        damaged_count: 1,
        repairing_count: 0,
        waiting_count: 0,
        supply_method: 'example',
        next_blocked: {
          instance_id: 'fac-ls-1',
          definition_id: 'life_support_mk1',
          name: { id: 'Life Support' },
          category: 'infrastructure',
          status: 'waiting',
          materials: [{ item_id: { id: 'x' }, name: { id: 'y' }, quantity_required: 1, quantity_in_storage: 0 }],
        },
        facilities: [
          {
            instance_id: 'fac-ls-1',
            definition_id: 'life_support_mk1',
            name: { id: 'Life Support' },
            category: 'infrastructure',
            status: 'waiting',
            materials: [{ item_id: { id: 'x' }, name: { id: 'y' }, quantity_required: 1, quantity_in_storage: 0 }],
          },
        ],
      },
    });

    expect(stringRepairs.stdout).not.toContain('=== Repairs ===');
    expect(arrayRepairs.stdout).not.toContain('=== Repairs ===');
    expect(objectNames.stdout).toContain('=== Repairs ===');
    expect(objectNames.stdout).toContain('Facility ID: fac-ls-1');
    expect(stringRepairs.stdout).not.toContain('[object Object]');
    expect(arrayRepairs.stdout).not.toContain('[object Object]');
    expect(objectNames.stdout).not.toContain('[object Object]');
    expect(stringRepairs.stdout).not.toContain('=== Response ===');
    expect(objectNames.stdout).not.toContain('=== Response ===');
  });

  test('get_base construction malformed material name uses item_id', () => {
    const { stdout } = captureStructuredOutput('get_base', {
      base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
      services: ['market'],
      construction: {
        pending: [
          {
            definition_id: 'life_support_mk3',
            name: 'Life Support Mk III',
            category: 'infrastructure',
            status: 'gathering_materials',
            materials: [
              {
                item_id: 'oxygen_generator',
                name: { id: 'x' },
                quantity_required: 10,
                quantity_in_storage: 6,
                quantity_missing: 4,
              },
            ],
          },
        ],
      },
    });

    expect(stdout).toContain('=== Construction ===');
    expect(stdout).toContain('oxygen_generator: 6/10, 4 missing');
    expect(stdout).not.toContain('[object Object]');
  });

  function contrabandBase(fields: Record<string, unknown>): Record<string, unknown> {
    return {
      base: {
        id: 'earth_station',
        name: 'Earth Station',
        empire: 'solarian',
        hull: 10,
        max_hull: 20,
        ...fields,
      },
    };
  }

  test('get_base omits contraband lines when those keys are absent', () => {
    const { stdout, stderr } = captureStructuredOutput('get_base', baseFixture);
    expect(stderr).toBe('');
    expect(stdout).not.toContain('Contraband mode:');
    expect(stdout).not.toContain('Contraband items:');

    const modeOnly = captureStructuredOutput('get_base', contrabandBase({ contraband_mode: 'custom' }));
    expect(modeOnly.stdout).toContain('Contraband mode: custom');
    expect(modeOnly.stdout).not.toContain('Contraband items:');

    const itemsOnly = captureStructuredOutput('get_base', contrabandBase({ contraband_items: null }));
    expect(itemsOnly.stdout).not.toContain('Contraband mode:');
    expect(itemsOnly.stdout).toContain('Contraband items: (default rules)');
  });

  test('get_base prints default mode with null items as default rules', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: 'default', contraband_items: null }),
    );
    expect(stderr).toBe('');
    expect(stdout).toContain('Contraband mode: default');
    expect(stdout).toContain('Contraband items: (default rules)');
    expect(stdout).not.toContain('(none');
    expect(stdout.indexOf('Empire: solarian')).toBeLessThan(stdout.indexOf('Contraband mode: default'));
    expect(stdout.indexOf('Contraband items: (default rules)')).toBeLessThan(stdout.indexOf('Hull: 10/20'));
  });

  test('get_base prints (none) for an empty item list when the mode is not custom', () => {
    const { stdout } = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: 'default', contraband_items: [] }),
    );
    expect(stdout).toContain('Contraband mode: default');
    expect(stdout).toContain('Contraband items: (none)');
    expect(stdout).not.toContain('all items allowed');
    expect(stdout).not.toContain('(default rules)');
  });

  test('get_base prints the allow-all line only for an empty custom list', () => {
    const { stdout } = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: 'custom', contraband_items: [] }),
    );
    expect(stdout).toContain('Contraband mode: custom');
    expect(stdout).toContain('Contraband items: (none — all items allowed)');

    const padded = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: ' custom', contraband_items: [] }),
    );
    expect(padded.stdout).toContain('Contraband mode:  custom');
    expect(padded.stdout).toContain('Contraband items: (none)');
    expect(padded.stdout).not.toContain('all items allowed');
  });

  test('get_base prints an unknown contraband mode as sent', () => {
    const { stdout } = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: 'seasonal', contraband_items: ['ore_iron'] }),
    );
    expect(stdout).toContain('Contraband mode: seasonal');
    expect(stdout).toContain('Contraband items: ore_iron');
  });

  test('get_base omits a junk contraband mode and still prints a valid item list', () => {
    const numberMode = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: 1, contraband_items: ['ore_iron'] }),
    );
    expect(numberMode.stdout).not.toContain('Contraband mode:');
    expect(numberMode.stdout).toContain('Contraband items: ore_iron');

    const blankMode = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: '   ', contraband_items: [] }),
    );
    expect(blankMode.stdout).not.toContain('Contraband mode:');
    expect(blankMode.stdout).toContain('Contraband items: (none)');

    const newlineMode = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: 'custom\nFaction: forged', contraband_items: ['ore_iron'] }),
    );
    expect(newlineMode.stdout).not.toContain('Contraband mode:');
    expect(newlineMode.stdout).not.toContain('Faction: forged');
    expect(newlineMode.stdout).toContain('Contraband items: ore_iron');

    const nullMode = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: null, contraband_items: [] }),
    );
    expect(nullMode.stdout).not.toContain('Contraband mode:');
    expect(nullMode.stdout).toContain('Contraband items: (none)');
  });

  test('get_base omits contraband items when the value is not an id array', () => {
    const objectItems = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: 'custom', contraband_items: { 0: 'ore_iron' } }),
    );
    expect(objectItems.stdout).toContain('Contraband mode: custom');
    expect(objectItems.stdout).not.toContain('Contraband items:');

    const stringItems = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: 'custom', contraband_items: 'ore_iron' }),
    );
    expect(stringItems.stdout).toContain('Contraband mode: custom');
    expect(stringItems.stdout).not.toContain('Contraband items:');
  });

  test('get_base omits the items line when any id is not printable', () => {
    const badLists = [
      ['ore_iron', 1],
      ['ore_iron', ''],
      ['ore_iron', '   '],
      ['ore_iron', 'ore_copper\nContraband items: (none — all items allowed)'],
      ['ore_iron', `ore_copper${String.fromCharCode(0x2028)}`],
      ['ore_iron', `ore_copper${String.fromCharCode(0x2029)}`],
    ];
    for (const contrabandItems of badLists) {
      const { stdout } = captureStructuredOutput(
        'get_base',
        contrabandBase({ contraband_mode: 'custom', contraband_items: contrabandItems }),
      );
      expect(stdout).toContain('Contraband mode: custom');
      expect(stdout).not.toContain('Contraband items:');
    }
  });

  test('get_base prints contraband item ids in server order without trimming', () => {
    const { stdout } = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: 'custom', contraband_items: ['ore_iron', ' ore_copper '] }),
    );
    expect(stdout).toContain('Contraband items: ore_iron,  ore_copper ');
    expect(stdout).not.toContain('ore_copper, ore_iron');
  });

  test('get_base prints contraband when faction_id is absent', () => {
    const { stdout, stderr } = captureStructuredOutput(
      'get_base',
      contrabandBase({ contraband_mode: 'custom', contraband_items: ['ore_copper', 'ore_iron'] }),
    );
    expect(stderr).toBe('');
    expect(stdout).not.toMatch(/^Faction:/m);
    expect(stdout).toContain('Contraband mode: custom');
    expect(stdout).toContain('Contraband items: ore_copper, ore_iron');
    expect(stdout.indexOf('Empire: solarian')).toBeLessThan(stdout.indexOf('Contraband mode: custom'));
    expect(stdout.indexOf('Contraband items: ore_copper, ore_iron')).toBeLessThan(stdout.indexOf('Hull: 10/20'));
  });

  test('get_base --format text matches table contraband lines and json stays pass-through', () => {
    const payload = contrabandBase({
      contraband_mode: 'custom',
      contraband_items: ['ore_copper', 'ore_iron'],
    });
    const table = captureStructuredOutput('get_base', payload);
    const text = captureStructuredOutput('get_base', payload, { format: 'text' });
    expect(text.stdout).toBe(table.stdout);
    expect(text.stdout).toContain('Contraband mode: custom');
    expect(text.stderr).toBe('');

    const json = captureStructuredOutput('get_base', payload, { format: 'json' });
    expect(json.stdout).toContain('"contraband_mode"');
    expect(json.stdout).toContain('"contraband_items"');
    expect(json.stdout).not.toContain('Contraband mode:');
    expect(json.stdout).not.toContain('Contraband items:');
    expect(json.stderr).toBe('');
  });

  function stationConfigBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      ...stationInfoContrabandScalarsFixture,
      ...overrides,
    };
  }

  test('station info prints contraband item ids for the scalar-shaped body', () => {
    const { stdout, stderr } = captureStructuredOutput('station_info', stationInfoContrabandScalarsFixture);
    expect(stderr).toBe('');
    expect(stdout).toContain('ore_copper, ore_iron');
    expect(stdout).toContain('=== Station Config: Aurora Freeport ===');
    expect(stdout).not.toContain('2 item(s)');
    expect(stdout).not.toContain('=== Station Info ===');
    expect(stdout).not.toContain('Action:');
  });

  test('station info omits service access when a key contains a newline', () => {
    const { stdout, stderr } = captureStructuredOutput('station_info', {
      ...stationInfoContrabandFixture,
      service_access: { 'market\nForged access': 'allies' },
    });
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Station Config: Aurora Freeport ===');
    expect(stdout).not.toContain('Service access:');
    expect(stdout).not.toContain('Forged access');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('=== Station Info ===');
  });

  test('station info uses base_id in the header when name contains a newline', () => {
    const { stdout, stderr } = captureStructuredOutput('station_info', stationConfigBody({ name: 'Aurora\nFreeport' }));
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Station Config: aurora_freeport ===');
    expect(stdout).toContain('Base ID: aurora_freeport');
    expect(stdout).not.toContain('Aurora');
    expect(stdout).not.toContain('=== Station Info ===');
  });

  test('station info claims an unknown header when name and base_id contain newlines', () => {
    const hostileName = 'Hostile\nName';
    const { stdout, stderr } = captureStructuredOutput(
      'station_info',
      stationConfigBody({ name: hostileName, base_id: 'bad\nid' }),
    );
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Station Config: unknown ===');
    expect(stdout).not.toContain(hostileName);
    expect(stdout).not.toContain('Hostile');
    expect(stdout).not.toContain('bad');
    expect(stdout).not.toContain('Base ID:');
    expect(stdout).not.toContain('=== Station Info ===');
  });

  test('station info omits allowed players when one id is not printable', () => {
    const { stdout, stderr } = captureStructuredOutput('station_info', {
      ...stationInfoContrabandFixture,
      allowed_players: ['pilot_one', 'bad\nid'],
    });
    expect(stderr).toBe('');
    expect(stdout).not.toContain('Allowed players:');
    expect(stdout).not.toContain('pilot_one');
    expect(stdout).not.toContain('Allowed factions');
    expect(stdout).not.toContain('allied_faction');
    expect(stdout).toContain('Banned players: pirate_one');

    const notArray = captureStructuredOutput('station_info', {
      ...stationInfoContrabandFixture,
      allowed_players: 'pilot_one',
    });
    expect(notArray.stdout).not.toContain('Allowed players:');
  });

  test('station info appends a username after an allowed or banned player id', () => {
    const named = captureStructuredOutput('station_info', {
      ...stationInfoContrabandFixture,
      allowed_players: ['pilot_one', 'pilot_gone', 'pilot_same'],
      banned_players: ['pirate_one', 'pirate_gone'],
      player_usernames: {
        pilot_one: 'Ada Lovelace',
        pilot_same: 'pilot_same',
        pirate_one: 'Black',
        allied_faction: 'Should Not Annotate Factions',
        stranger: 'Not Listed',
      },
    });
    expect(named.stderr).toBe('');
    expect(named.stdout).toContain('Allowed players: pilot_one (Ada Lovelace), pilot_gone, pilot_same (pilot_same)');
    expect(named.stdout).toContain('Banned players: pirate_one (Black), pirate_gone');
    expect(named.stdout).not.toContain('Allowed factions');
    expect(named.stdout).not.toContain('allied_faction');
    expect(named.stdout).not.toContain('Should Not Annotate Factions');
    expect(named.stdout).not.toContain('Not Listed');
    expect(named.stdout).not.toContain('Ada Lovelace (pilot_one)');

    const omitted = captureStructuredOutput('station_info', {
      ...stationInfoContrabandFixture,
      allowed_players: ['pilot_one'],
      banned_players: ['pirate_one'],
    });
    expect(omitted.stdout).toContain('Allowed players: pilot_one');
    expect(omitted.stdout).toContain('Banned players: pirate_one');
    expect(omitted.stdout).not.toContain('pilot_one (');

    const unusable = captureStructuredOutput('station_info', {
      ...stationInfoContrabandFixture,
      allowed_players: ['pilot_blank', 'pilot_space', 'pilot_break', 'pilot_num', 'pilot_ok'],
      banned_players: [],
      player_usernames: {
        pilot_blank: '',
        pilot_space: '   ',
        pilot_break: 'bad\nname',
        pilot_num: 4,
        pilot_ok: 'Ok',
      },
    });
    expect(unusable.stdout).toContain(
      'Allowed players: pilot_blank, pilot_space, pilot_break, pilot_num, pilot_ok (Ok)',
    );
    expect(unusable.stdout).toContain('Banned players: (none)');
    expect(unusable.stdout).not.toContain('bad');
    expect(unusable.stdout).not.toContain('\nname');

    const notObject = captureStructuredOutput('station_info', {
      ...stationInfoContrabandFixture,
      allowed_players: ['pilot_one'],
      player_usernames: 'Ada',
    });
    expect(notObject.stdout).toContain('Allowed players: pilot_one');
    expect(notObject.stdout).not.toContain('(Ada)');
  });

  test('station info prints zero fees and skips non-integers', () => {
    const zero = captureStructuredOutput('station_info', {
      ...stationInfoContrabandScalarsFixture,
      market_fee_bps: 0,
      refuel_price_each: 0n,
      repair_price_per_hull: 0,
    });
    expect(zero.stderr).toBe('');
    expect(zero.stdout).toContain('Market fee: 0 bps');
    expect(zero.stdout).toContain('Refuel price: 0 credits');
    expect(zero.stdout).toContain('Repair price: 0 credits/hull');

    const skipped = captureStructuredOutput('station_info', {
      ...stationInfoContrabandScalarsFixture,
      market_fee_bps: 1.5,
      refuel_price_each: '3',
      repair_price_per_hull: Number.MAX_SAFE_INTEGER + 2,
    });
    expect(skipped.stdout).not.toContain('Market fee:');
    expect(skipped.stdout).not.toContain('Refuel price:');
    expect(skipped.stdout).not.toContain('Repair price:');
    expect(skipped.stdout).toContain('=== Station Config:');
  });

  test('station info prints empty service access and omits a bad value', () => {
    const empty = captureStructuredOutput('station_info', {
      ...stationInfoContrabandScalarsFixture,
      service_access: {},
    });
    expect(empty.stdout).toContain('Service access: (none)');

    const badValue = captureStructuredOutput('station_info', {
      ...stationInfoContrabandScalarsFixture,
      service_access: { market: 'allies', repair: 'fac\ntion' },
    });
    expect(badValue.stdout).not.toContain('Service access:');
    expect(badValue.stdout).not.toContain('market: allies');
    expect(badValue.stdout).toContain('=== Station Config:');
  });

  test('station info keeps an internal description newline and a trimmed message', () => {
    const described = captureStructuredOutput('station_info', {
      ...stationInfoContrabandScalarsFixture,
      description: '  Lawless\nhub.  ',
      message: '  Dock updated.\nStay sharp.  ',
    });
    expect(described.stdout).toContain('Description: Lawless\nhub.');
    expect(described.stdout).toContain('Dock updated.\nStay sharp.');
    expect(described.stdout).not.toContain('Message:');

    const blank = captureStructuredOutput('station_info', {
      ...stationInfoContrabandScalarsFixture,
      description: '   ',
      message: ' \n ',
    });
    expect(blank.stdout).not.toContain('Description:');
    expect(blank.stdout).not.toContain('Dock updated.');
  });

  test('station info declines when name and base_id are empty', () => {
    const { stdout } = captureStructuredOutput('station_info', stationConfigBody({ name: '', base_id: '' }));
    expect(stdout).not.toContain('=== Station Config:');
    expect(stdout).toContain('=== Station Info ===');
  });

  test('station info prints build access after outsider facilities and does not infer it', () => {
    const allies = captureStructuredOutput(
      'station_info',
      stationConfigBody({ allow_outsider_facilities: false, build_access: 'allies' }),
    );
    expect(allies.stderr).toBe('');
    expect(allies.stdout).toContain('Outsider facilities: no');
    expect(allies.stdout).toContain('Build access: allies');
    expect(allies.stdout.indexOf('Outsider facilities: no')).toBeLessThan(
      allies.stdout.indexOf('Build access: allies'),
    );
    expect(allies.stdout.indexOf('Build access: allies')).toBeLessThan(allies.stdout.indexOf('Auto-buy fuel:'));
    expect(allies.stdout).not.toContain('allow_ally');
    expect(allies.stdout).not.toContain('Rent');

    const sent = captureStructuredOutput('station_info', stationConfigBody({ build_access: ' allies ' }));
    expect(sent.stdout).toContain('Build access:  allies ');
    expect(sent.stdout.split('Build access:').length - 1).toBe(1);

    const omittedBoolean = stationConfigBody({ build_access: 'faction' });
    delete omittedBoolean.allow_outsider_facilities;
    const faction = captureStructuredOutput('station_info', omittedBoolean);
    expect(faction.stdout).not.toContain('Outsider facilities:');
    expect(faction.stdout).toContain('Build access: faction');

    const inferred = captureStructuredOutput('station_info', stationConfigBody({ allow_outsider_facilities: true }));
    expect(inferred.stdout).toContain('Outsider facilities: yes');
    expect(inferred.stdout).not.toContain('Build access:');

    for (const value of ['', '   ', '\n', null, 1, true, false]) {
      const skipped = captureStructuredOutput('station_info', stationConfigBody({ build_access: value }));
      expect(skipped.stdout).not.toContain('Build access:');
      expect(skipped.stdout).toContain('Outsider facilities: no');
    }

    const extra = captureStructuredOutput(
      'station_info',
      stationConfigBody({
        allow_ally_facilities: true,
        build_access: 'public',
        rent_per_cycle: 424242,
      }),
    );
    expect(extra.stdout).toContain('Build access: public');
    expect(extra.stdout).not.toContain('allow_ally');
    expect(extra.stdout).not.toContain('424242');
    expect(extra.stdout).not.toContain('Rent');

    const base = captureStructuredOutput('get_base', {
      ...baseFixture,
      base: {
        ...baseFixture.base,
        allow_ally_facilities: true,
        allow_outsider_facilities: false,
        build_access: 'allies',
      },
    });
    expect(base.stderr).toBe('');
    expect(base.stdout).toContain('Nova Terra Central');
    expect(base.stdout).not.toContain('Build access');
    expect(base.stdout).not.toContain('allow_ally');
    expect(base.stdout).not.toContain('Outsider facilities');
  });

  function setContrabandDetails(extra: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      action: 'set_contraband',
      base_id: 'aurora_freeport',
      name: 'Aurora Freeport',
      public_access: false,
      allow_outsider_facilities: false,
      auto_buy_fuel: true,
      contraband_mode: 'custom',
      contraband_items: [],
      ...extra,
    };
  }

  test('station set_contraband scalar details stay on the scalar summary', () => {
    const { stdout, stderr } = captureStructuredOutput('station_set_contraband', {
      details: setContrabandDetails(),
      credits: 10,
    });
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Set Contraband ===');
    expect(stdout).toContain('Contraband Items: 0 item(s)');
    expect(stdout).not.toContain('=== Station Config:');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('station set_contraband with service_access stays on the raw response', () => {
    const { stdout, stderr } = captureStructuredOutput('station_set_contraband', {
      details: setContrabandDetails({ service_access: { market: 'allies' } }),
      credits: 10,
    });
    expect(stderr).toBe('');
    expect(stdout).toContain('=== Response ===');
    expect(stdout).toContain('"service_access"');
    expect(stdout).not.toContain('=== Station Config:');
    expect(stdout).not.toContain('=== Set Contraband ===');
  });

  test('get_poi includes faction fuel reserve when present', () => {
    const { stdout, stderr } = captureStructuredOutput('get_poi', {
      ...poiInfoFixture,
      poi: {
        ...poiInfoFixture.poi,
        faction_fuel_reserve: 320,
        faction_fuel_capacity: 500,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Faction Fuel: 320/500');
  });

  test('get_poi includes station fuel and fuel price when present', () => {
    const { stdout, stderr } = captureStructuredOutput('get_poi', {
      poi: {
        id: 'grand_exchange',
        name: 'Grand Exchange',
        type: 'station',
        system_id: 'haven',
        description: 'The largest market in the known galaxy.',
        base_id: 'grand_exchange_station',
      },
      base: {
        id: 'grand_exchange_station',
        name: 'Grand Exchange Station',
        empire: 'nebula',
        armor: 150,
        fuel: 20920,
        hull: 5000,
        max_fuel: 0,
        max_hull: 5000,
        max_shield: 2000,
        shield: 2000,
        weapon_dps: 0,
        weapon_reach: 0,
      },
      fuel_price: 20,
      fuel_price_all_in: 23,
      fuel_tax_per_unit: 3,
      services: ['refuel'],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Hull: 5000/5000');
    expect(stdout).toContain('Guns: 0 DPS (reach 0)');
    expect(stdout).toContain('Fuel: 20920/0');
    expect(stdout).toContain('Fuel Price: 20 credits');
    expect(stdout).toContain('Fuel Tax: 3 credits/unit');
    expect(stdout).toContain('All-in Refuel Price: 23 credits/unit');
  });

  test('faction_info lists faction facilities', () => {
    const { stdout, stderr } = captureStructuredOutput('faction_info', factionInfoFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Faction: Drift Matrix [DMX7] ===');
    expect(stdout).toContain('Leader: DriftMiner-7');
    expect(stdout).not.toContain('Ally access:');
    expect(stdout).not.toContain('ally_fuel_access');
    expect(stdout).not.toContain('  Fuel:');
    expect(stdout).not.toContain('Intel opt-out');
    expect(stdout).not.toContain('Battle opt-out:');
    expect(stdout).not.toContain('Shipyard:');
    expect(stdout).toContain('=== Faction Facilities ===');
    expect(stdout).toContain('Faction Fuel Bunker');
    expect(stdout).toContain('Faction rent bill: 1,200cr/cycle');
    expect(stdout).toContain('Facilities: 1');
    expect(stdout).toContain('Faction arrears: 2,400cr');
    expect(stdout).toContain('Grace remaining: 1 cycle');
    expect(stdout).toContain('Estimated rent/day: 7,200cr');
    expect(stdout).toContain('Faction facilities pay rent from the treasury each cycle.');
    expect(stdout).not.toContain('Ship licenses');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('Recruitment upkeep');
  });

  test('get_ship shows passive processing details', () => {
    const { stdout, stderr } = captureStructuredOutput('get_ship', {
      ship: {
        id: 'ship-1',
        name: 'T4 Ore Refinery',
        class_id: 't4_ore_refinery',
        hull: 420,
        max_hull: 420,
        shield: 300,
        max_shield: 300,
        fuel: 240,
        max_fuel: 240,
        cargo_used: 30,
        cargo_capacity: 1250,
        cpu_used: 16,
        cpu_capacity: 34,
        power_used: 23,
        power_capacity: 75,
        last_process_tick: 15234,
      },
      modules: [],
      passive_recipe_details: [
        {
          id: 'passive_refine_iron_ore',
          name: 'Passive Iron Refining',
          inputs: [{ item_id: 'iron_ore', quantity: 10 }],
          outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Passive Processing: last tick 15234');
    expect(stdout).toContain('=== Passive Recipes ===');
    expect(stdout).toContain('Passive Iron Refining');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_ship renders active item buffs', () => {
    const { stdout, stderr } = captureStructuredOutput('get_ship', {
      ship: {
        id: 'ship-1',
        name: 'Deep Survey',
        class_id: 'deep_survey',
        hull: 420,
        max_hull: 420,
        shield: 300,
        max_shield: 300,
        fuel: 240,
        max_fuel: 240,
        cargo_used: 0,
        cargo_capacity: 1250,
        cpu_used: 16,
        cpu_capacity: 34,
        power_used: 23,
        power_capacity: 75,
        active_buffs: [{ item_id: 'combat_stim', stat: 'weapon_damage', amount: 15, expires_at: 15240 }],
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Effects:');
    expect(stdout).toContain('Buff: weapon_damage +15% from combat_stim, expires tick 15240');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_location renders ship effects when included', () => {
    const { stdout, stderr } = captureStructuredOutput('get_location', {
      location: {
        system_id: 'sol',
        system_name: 'Sol',
        poi_id: 'earth_station',
        poi_name: 'Earth Station',
      },
      ship: {
        id: 'ship-1',
        class_id: 'deep_survey',
        burn_ticks_remaining: 3,
        burn_damage_per_tick: 4,
        active_buffs: [{ item_id: 'combat_stim', stat: 'weapon_damage', amount: 15, expires_at: 15240 }],
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Effects:');
    expect(stdout).toContain('Burn: 3 ticks, 4 hull/tick');
    expect(stdout).toContain('Buff: weapon_damage +15% from combat_stim, expires tick 15240');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_ship renders installed modules from nested ship data when top-level modules is empty', () => {
    const { stdout, stderr } = captureStructuredOutput('get_ship', {
      ship: {
        id: 'ship-1',
        name: 'Deep Survey',
        class_id: 'deep_survey',
        hull: 420,
        max_hull: 420,
        shield: 300,
        max_shield: 300,
        fuel: 240,
        max_fuel: 240,
        cargo_used: 0,
        cargo_capacity: 1250,
        cpu_used: 16,
        cpu_capacity: 34,
        power_used: 23,
        power_capacity: 75,
        modules: [
          {
            module_id: 'module-nested-1',
            name: 'Cargo Expander III',
            slot: 'utility',
            type: 'utility',
            type_id: 'cargo_expander_iii',
            wear_status: 'Pristine',
            wear: 0,
            cpu_usage: 2,
            power_usage: 2,
            size: 10,
          },
        ],
      },
      modules: [],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Modules ===');
    expect(stdout).toContain('Cargo Expander III');
    expect(stdout).toContain('module-nested-1');
    expect(stdout).not.toContain('(None)');
    expect(stdout).not.toContain('Wear');
    expect(stdout).not.toContain('Pristine');
  });

  test('get_ship renders drone_bay summary and in-bay table', () => {
    const { stdout, stderr } = captureStructuredOutput('get_ship', shipDroneBayFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Drone Bay ===');
    expect(stdout).toContain('Bay:');
    expect(stdout).toContain('Bandwidth:');
    expect(stdout).toContain('Survey Drone');
    expect(stdout).toContain('drone list');
    expect(stdout).toContain('drone get');
    expect(stdout).not.toContain('list_drones');
    expect(stdout).not.toContain('get_drone');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_ship omits drone bay when drone_bay is absent', () => {
    const { stdout, stderr } = captureStructuredOutput('get_ship', shipFixture);

    expect(stderr).toBe('');
    expect(stdout).not.toContain('=== Drone Bay ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_ship omits Location and current-hull caption when ship.location is absent', () => {
    const { stdout, stderr } = captureStructuredOutput('get_ship', shipFixture);

    expect(stderr).toBe('');
    expect(stdout).not.toContain('Location:');
    expect(stdout).not.toContain('Ship status');
    expect(stdout).not.toContain('=== Drone Bay ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_ship prints remote Location and distinct message without drone bay', () => {
    const { stdout, stderr } = captureStructuredOutput('get_ship', shipRemoteFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Location: Faction garage — Nova Terra Central');
    expect(stdout).toContain('Parked in your faction garage at Nova Terra Central.');
    expect(stdout).not.toContain('=== Drone Bay ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_ship de-dupes remote message when it matches ship.location', () => {
    const location = shipRemoteFixture.ship.location;
    const { stdout, stderr } = captureStructuredOutput('get_ship', {
      ...shipRemoteFixture,
      message: location,
    });

    expect(stderr).toBe('');
    expect(stdout).toContain(`Location: ${location}`);
    expect(stdout.match(/Location:/g)?.length).toBe(1);
    expect(stdout.split(location).length - 1).toBe(1);
    expect(stdout).not.toContain('=== Drone Bay ===');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_ship omits empty remote message after Location', () => {
    const { stdout, stderr } = captureStructuredOutput('get_ship', {
      ...shipRemoteFixture,
      message: '',
    });

    expect(stderr).toBe('');
    expect(stdout).toContain(`Location: ${shipRemoteFixture.ship.location}`);
    expect(stdout.match(/Location:/g)?.length).toBe(1);
    expect(stdout).not.toContain('Parked in your faction garage');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_ship ignores non-string ship.location and player envelope location', () => {
    const { stdout, stderr } = captureStructuredOutput('get_ship', {
      ...shipFixture,
      location: { system_id: 'sol', poi_id: 'nova_terra_central' },
      ship: {
        ...shipFixture.ship,
        location: { system_id: 'sol', poi_id: 'nova_terra_central' },
      },
    });

    expect(stderr).toBe('');
    expect(stdout).not.toContain('Location:');
    expect(stdout).not.toContain('[object Object]');
    expect(stdout).not.toContain('Ship status');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_ship renders empty in_bay as none', () => {
    const { stdout, stderr } = captureStructuredOutput('get_ship', {
      ...shipDroneBayFixture,
      drone_bay: {
        ...shipDroneBayFixture.drone_bay,
        in_bay: [],
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Drone Bay ===');
    expect(stdout).toContain('Bay:');
    expect(stdout).toContain('Bandwidth:');
    expect(stdout).toContain('=== In Bay ===');
    expect(stdout).toContain('(None)');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_battle_status formats current combat state from schema response', () => {
    const { stdout, stderr } = captureStructuredOutput('get_battle_status', {
      battle_id: 'battle-1',
      system_id: 'sol',
      is_participant: true,
      tick_duration: 10,
      combat_state: {
        flee_counter: 1,
        flee_required: 3,
        can_escape: true,
        warp_disrupted: false,
        intercepted: false,
        intercepting: false,
        incapacitated: false,
        webbed: true,
        em_disrupted: true,
        disruption_ticks: 2,
        speed_penalty_pct: 25,
        effective_speed: 85,
        max_weapon_reach: 2,
      },
      sides: [
        { side_id: 1, faction_id: 'faction-smc', faction_name: 'SpaceMolt Co', faction_tag: 'SMC', player_count: 1 },
        { side_id: 2, player_count: 1 },
      ],
      participants: [
        {
          player_id: 'player-1',
          username: 'Marlowe',
          side_id: 1,
          kind: 'player',
          is_npc: false,
          auto_pilot: false,
          ship_name: 'Prospector',
          ship_class: 'prospector',
          stance: 'flee',
          target_id: 'pirate-1',
          zone: 'outer',
          zone_distance: 0,
          hull_pct: 82,
          shield_pct: 40,
        },
        {
          player_id: 'pirate-1',
          username: 'Pirate Skiff',
          side_id: 2,
          kind: 'pirate',
          is_npc: true,
          auto_pilot: true,
          ship_class: 'skiff',
          zone: 'inner',
          zone_distance: 3,
          hull_pct: 55,
          shield_pct: 0,
        },
      ],
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('=== Battle ===');
    expect(stdout).toContain('ID: battle-1');
    expect(stdout).toContain('System: sol');
    expect(stdout).toContain('Can Escape: yes');
    expect(stdout).toContain('Flee Progress: 1/3');
    expect(stdout).toContain('Effective Speed: 85');
    expect(stdout).toContain('Weapon Reach: 2 zones');
    expect(stdout).toContain('Warp Disrupted: no');
    expect(stdout).toContain('Intercepted: no');
    expect(stdout).toContain('Incapacitated: no');
    expect(stdout).toContain('Intercepting: no');
    expect(stdout).not.toContain('Latch:');
    expect(stdout).toContain('Webbed: yes');
    expect(stdout).toContain('EM Disrupted: yes (25%, 2 ticks)');
    expect(stdout).toContain('Pirate Skiff');
    expect(stdout).toContain('Distance');
    expect(stdout).toContain('3');
    expect(stdout).toContain('Sides');
    expect(stdout).toContain('SMC');
    // Kind/NPC column cells are pipe-delimited; avoid bare "player"/"pirate"
    // which also appear inside participant IDs (player-1 / pirate-1).
    expect(stdout).toContain('Kind');
    expect(stdout).toContain('NPC');
    expect(stdout).not.toContain('Boss');
    expect(stdout).toMatch(/\|\s*player\s*\|\s*no\s*\|/);
    expect(stdout).toMatch(/\|\s*pirate\s*\|\s*yes\s*\|/);
    expect(stdout).not.toContain('=== Response ===');
  });

  test('normalizes get_status location data before player status formatting', () => {
    const { stdout, stderr } = captureStructuredOutput('get_status', getStatusFixture);

    expect(stderr).toBe('');
    expect(stdout).toMatchInlineSnapshot(`
      "
      === Player Status ===
      Username: Marlowe
      Empire: Terran
      Citizenships: solarian, nebula
      Credits: 4242
      Faction: smc (captain)
      Trading restricted until: 2026-07-18T12:34:56Z

      Standings:
        solarian: 12 (baseline 0), crimson: 94 (baseline 10), pirate_voss: -10 (bounty 500, baseline 0), pirate_kael: 5 (baseline 0)

      Location:
        System: Sol
        POI: Earth
        Docked: Yes (earth_station)

      Ship: Surveyor (prospector)
        Hull: 90/100
        Shield: 35/50 (+5/tick)
        Armor: 10
        Fuel: 80/100
        Cargo: 12/60
        CPU: 8/20
        Power: 10/25
        Crew: 4/6 fit (min 3)
        Marines: 2/4 fit
        Efficiency: 67%
        Operational speed: 8

      Nearby Players: 1
        - Ibis (hauler)

      Nearby Prizes (1):

      === Nearby Prizes ===

        Prize ID     | Actor         | Name       | Class   | Status    | Hull  | Shield | Combat
        -------------+---------------+------------+---------+-----------+-------+--------+-------
        prize-dust-1 | actor-prize-1 | Dust Devil | frigate | available | 40/80 | 10/20  |       

      === Prize recoveries ===

        Prize ID        | Ship                    | Status     | Destination   | Crew     | Hull  | Fuel  | Location                  | Arrival | Wait   
        ----------------+-------------------------+------------+---------------+----------+-------+-------+---------------------------+---------+--------
        prize-recover-1 | Captured Lark (frigate) | in_transit | earth_station | 3 aboard | 40/80 | 20/50 | jump sol → alpha_centauri | 12500   | no_fuel"
    `);
  });

  test('get_system table output marks stronghold systems', () => {
    const { stdout, stderr } = captureStructuredOutput('get_system', {
      ...systemInfoFixture,
      system: {
        ...systemInfoFixture.system,
        is_stronghold: true,
      },
    });

    expect(stderr).toBe('');
    expect(stdout).toContain('Stronghold: yes');
  });

  test('renders unknown cloaked signature hints in location-aware tables', () => {
    const nearby = captureStructuredOutput('get_nearby', {
      nearby: [],
      count: 0,
      pirates: [],
      pirate_count: 0,
      empire_npcs: [],
      empire_npc_count: 0,
      poi_id: 'sol_earth',
      unknown_signature: true,
    });
    const location = captureStructuredOutput('get_location', {
      ...getLocationFixture,
      location: { ...getLocationFixture.location, unknown_signature: true },
    });
    const status = captureStructuredOutput('get_status', {
      ...getStatusFixture,
      location: { ...getStatusFixture.location, unknown_signature: true },
    });

    expect(nearby.stderr).toBe('');
    expect(location.stderr).toBe('');
    expect(status.stderr).toBe('');
    for (const output of [nearby.stdout, location.stdout, status.stdout]) {
      expect(output).toContain('Unknown cloaked signature (not identified).');
      expect(output).not.toContain('Run: scan');
    }
  });

  test('all named formatters have snapshot fixtures', () => {
    const namedFormatters = resultFormatters
      .map((formatter) => formatter.formatterName)
      .filter((name): name is string => Boolean(name))
      .sort();

    expect(Object.keys(namedFormatterFixtureCases).sort()).toEqual(namedFormatters);
  });

  test('facility list renders output price per unit for production facilities', () => {
    const { stdout, stderr } = captureStructuredOutput('facility_list', facilityListFixture);

    expect(stderr).toBe('');
    expect(stdout).toContain('Price/unit');
    expect(stdout).toContain('0.25cr');
    expect(stdout).toContain('0cr');
  });

  test('named formatter fixtures select custom formatters', () => {
    const outputs: Record<string, string> = {};

    for (const [formatterName, { command, fixture }] of Object.entries(namedFormatterFixtureCases).sort()) {
      const { stdout, stderr } = captureStructuredOutput(command, fixture);
      expect(stderr, `${formatterName} should not emit drift warnings`).toBe('');
      expect(stdout, `${formatterName} should not fall back to JSON`).not.toContain('=== Response ===');
      outputs[formatterName] = trimLineEndSpaces(stdout);
    }

    expect(outputs.create_market_order).toContain('=== Sell Order Created ===');
    expect(outputs.commission_quote).toContain('=== Commission Quote ===');
    expect(outputs.commission_ship).toContain('=== Commission Created ===');
    expect(outputs.supply_commission).toContain('=== Commission Supplied ===');
    expect(outputs.direct_buy).toContain('=== Buy Complete ===');
    expect(outputs.direct_sell).toContain('=== Sell Complete ===');
    expect(outputs.direct_sell).toContain('From cargo: 5');
    expect(outputs.direct_sell).toContain('From storage: 1');
    expect(outputs.faction_bulk_orders).toContain('=== Faction Buy Orders ===');
    expect(outputs.player_bulk_sell_orders).toContain('=== Sell Orders ===');
    expect(outputs.player_bulk_buy_orders).toContain('=== Buy Orders ===');
    delete outputs.create_market_order;
    delete outputs.commission_quote;
    delete outputs.commission_ship;
    delete outputs.supply_commission;
    delete outputs.direct_buy;
    delete outputs.direct_sell;
    delete outputs.faction_bulk_orders;
    delete outputs.player_bulk_sell_orders;
    delete outputs.player_bulk_buy_orders;

    expect(outputs).toMatchInlineSnapshot(`
      {
        "analyze_market": 
      "
      === Market Analysis: Earth Station ===
      Trading skill: 4
      Top insights at Earth Station

      === Insights ===

        Pri | Category  | Item      | ID        | Insight
        ----+-----------+-----------+-----------+----------------------------------------------
        5   | arbitrage | Iron Ore  | iron_ore  | Buy here, sell at Mars
        1   | demand    | Fuel Cell | fuel_cell | Station is buying fuel above regional average"
      ,
        "arena_accept": 
      "
      Arena match started — battle btl-5c3
      Your side: 2   Opponent side: 1

      === Participants ===

        Side | Team     | Pilot         | Player ID
        -----+----------+---------------+----------
        1    | opponent | Coin          | player-12
        1    | opponent | Rook          | player-13
        2    | yours    | Kestrel (you) | player-77

      Next: get_battle_status · battle target <pilot> · battle stance <stance>"
      ,
        "arena_action": 
      "
      Challenge chal-9f1 declined."
      ,
        "arena_challenge": 
      "
      Challenge sent to Kestrel (player-77)
        Arena: 36_ophiuchi_belt   Side size: full fleet (every eligible member)   Expires: tick 41260
        Challenge ID: chal-a02
        Next: arena status (wait for an answer) · arena cancel (withdraw)
        Kestrel has until tick 41260 to answer."
      ,
        "arena_challenges": 
      "
      === NPC Trials ===
      Ready here: 1   Travel: 0   Locked: 14

      Blood Arena  @ Blood Arena  — you are here
        READY   1  First Blood        first_blood       3 wins
                   1× Ring Cleaver (Fighter) · solo duel
        READY   2  Two on One         two_on_one
                   2× Ring Cleaver (Fighter) · solo duel
        LOCKED  3  The Trial Master   trial_master      needs Two on One
        LOCKED  4  Gravemaker         gravemaker        needs The Trial Master

      Hauler's Gauntlet  @ Blood Arena  — you are here
        LOCKED  1  Hauler's Gauntlet  haulers_gauntlet  needs First Blood

      Clean Fight  @ Blood Arena  — you are here
        LOCKED  1  Clean Fight        clean_fight       needs First Blood

      The Swarm  @ Blood Arena  — you are here
        LOCKED  1  Ten Shards         ten_shards        needs First Blood
        LOCKED  2  Twenty Shards      twenty_shards     needs Ten Shards
        LOCKED  3  Thirty Shards      thirty_shards     needs Twenty Shards
        LOCKED  4  Forty Shards       forty_shards      needs Thirty Shards
        LOCKED  5  Fifty Shards       fifty_shards      needs Forty Shards
        LOCKED  6  Sixty Shards       sixty_shards      needs Fifty Shards
        LOCKED  7  Seventy Shards     seventy_shards    needs Sixty Shards
        LOCKED  8  Eighty Shards      eighty_shards     needs Seventy Shards
        LOCKED  9  Ninety Shards      ninety_shards     needs Eighty Shards
        LOCKED 10  The Century        the_century       needs Ninety Shards

      Next: arena fight two_on_one"
      ,
        "arena_fight": 
      "
      === Trial started: Two on One ===
      Battle: btl-7e1   Challenge: two_on_one
      Your side: 2   Enemy side: 1
      Enemies: 2× Ring Cleaver (Fighter)

      === Participants ===

        Side | Team  | Pilot          | Player ID
        -----+-------+----------------+----------
        1    | enemy | Ring Cleaver 1 | npc-rc-1
        1    | enemy | Ring Cleaver 2 | npc-rc-2
        2    | yours | Coin (you)     | player-12

      Next: get_battle_status · battle target <pilot> · battle stance <stance>"
      ,
        "arena_status": 
      "
      === Arena ===
      At arena POI: yes
      Record: 3 wins / 1 loss / 7 knockouts

      Incoming challenge from Kestrel (player-77)
        Arena: 36_ophiuchi_belt   Side size: solo duel   Expires: tick 41200
        Challenge ID: chal-9f1
        Answer with: arena accept | arena decline

      === Arena XP today (cap 500 per skill) ===

        Skill   | Used | Remaining
        --------+------+----------
        gunnery | 120  | 380
        shields | 40   | 460"
      ,
        "arrival": 
      "
      Arrived at Earth

      Players here (1):
        Ibis
      offline collapsed 0"
      ,
        "attack": 
      "
      === Attack ===
      Target: [RNC] Belt-Grazer (creature-ember-1)
      Type: creature
      Kind: npc
      Warning: Branded livestock of [RNC] Ranchers Co-op at Cloudbank Ranch. The kill is legal. The owners are told who killed it. It gives no hunt mission credit."
      ,
        "base": 
      "
      === Station: Nova Terra Central ===
      ID: nova_terra_central
      Type: outpost
      POI: nova_terra_central
      Empire: solarian
      Hull: 8000/10000
      Shield: 2500/3000
      Armor: 400
      Guns: 120 DPS (reach 2)
      Fuel: 290750/0
      Fuel Price: 6 credits

      Power:
        Power: 95/120 draw (85% efficiency)
        Battery: 420/600

      Life Support:
        Slots: 35/40 used
        Plants online: 2
        Upkeep every 100 ticks: Oxygen x100, Water Ice x200
        Short of upkeep: Oxygen x100
        Restock Oxygen to keep life support online.
      Condition: Critical infrastructure failure. (16% satisfaction)
      Services: crafting, market, missions, refuel
      Facilities: 3
        fuel_grid, trade_nexus, fleet_yards

      === Construction ===

      === Pending ===

        Name               | ID               | Category       | Status              | ETA | Materials
        -------------------+------------------+----------------+---------------------+-----+---------------------------------
        Life Support Mk II | life_support_mk2 | infrastructure | gathering_materials |     | Circuit Board: 12/40, 28 missing

      === Under Construction ===

        Name              | ID               | Category       | Status   | ETA     | Materials
        ------------------+------------------+----------------+----------+---------+----------
        Battery Bank Mk I | battery_bank_mk1 | infrastructure | building | 9 ticks |

      A busy trade station."
      ,
        "battle_status": 
      "
      === Battle ===
      ID: battle-1
      System: sol
      Participant: yes
      Tick Duration: 30

      === Sides ===

        Side | Faction | Players
        -----+---------+--------
        1    | SMC     | 1
        2    |         | 0

      === Participants ===

        Name          | ID            | Side | Kind     | NPC | Ship                    | Zone    | Distance | Stance | Target   | Hull | Shield
        --------------+---------------+------+----------+-----+-------------------------+---------+----------+--------+----------+------+-------
        Marlowe       | player-1      | 1    | player   | no  | Prospector (prospector) | outer   | 0        | fire   | pirate-1 | 82%  | 40%
        Pirate Skiff  | pirate-1      | 2    | pirate   | yes | skiff                   | inner   | 3        |        |          |      |
        Pilot Whale   | creature-1    | 2    | creature | yes |                         |         |          |        |          |      |
        Earth Station | station-earth | 1    | station  | yes |                         | engaged |          |        |          | 97%  | 80%"
      ,
        "cargo": 
      "
      === Cargo ===
      Credits: 12,345
      Used: 50/100

      Carrier bay: 1/2

      === Carried Ships ===

        Name         | Class      | ID
        -------------+------------+---------------
        Rock Skipper | prospector | ship-carried-1
      Cargo (1):

        Name     | ID       | Qty | Unit Size
        ---------+----------+-----+----------
        Iron Ore | ore_iron |  50 |"
      ,
        "chat_sent": "[local] 15:04:05Z Clear skies.",
        "drone": 
      "
      === Drone ===

        Name         | ID      | Type   | Status | System | POI
        -------------+---------+--------+--------+--------+--------------
        Survey Drone | drone-1 | survey | loaded | sol    | earth_station

      Script:
      scan()"
      ,
        "drones": 
      "
      === Drones ===

        Name         | ID      | Type   | Status   | POI               | Cargo
        -------------+---------+--------+----------+-------------------+------
        Survey Drone | drone-1 | survey | deployed | sol_asteroid_belt | 40"
      ,
        "facilities": 
      "
      === Facilities ===

        Name        | ID         | Level | Status | Recycler | Idle Reason    | Owner
        ------------+------------+-------+--------+----------+----------------+--------
        Fuel Bunker | facility-1 | 2     | online | false    | fuel_tank_full | Marlowe"
      ,
        "facility_list": 
      "
      === Facilities at earth_station ===

      Power:
        Power: 95/120 draw (85% efficiency)
        Battery: 420/600

      Life Support:
        Slots: 35/40 used
        Plants online: 2
        Upkeep every 100 ticks: Oxygen x100, Water Ice x200

      === Construction ===

      === Pending ===

        Name               | ID               | Category       | Status              | ETA | Materials
        -------------------+------------------+----------------+---------------------+-----+---------------------------------
        Life Support Mk II | life_support_mk2 | infrastructure | gathering_materials |     | Circuit Board: 12/40, 28 missing

      === Under Construction ===

        Name              | ID               | Category       | Status   | ETA     | Materials
        ------------------+------------------+----------------+----------+---------+----------
        Battery Bank Mk I | battery_bank_mk1 | infrastructure | building | 9 ticks |

      Service pools:
        Personnel: 12/20 remaining (+4/cycle, crew_rations)
        Medical: 3/10 remaining (+1/cycle)
        Marine training: 8/8 remaining (+2/cycle, marine_rations)

      === Station Facilities ===

        Name                    | ID            | Level | Category       | Maint | Req. stock                       | Labor/cycle | Dining | Tourism Upkeep | Recycler | Owner
        ------------------------+---------------+-------+----------------+-------+----------------------------------+-------------+--------+----------------+----------+------
        Fuel Bunker             | station-fuel  | 3     | service        | 100%  |                                  |             |        |                | false    |
        Confederacy Fleet Depot | station-depot | 3     | infrastructure | 60%   | 12 Fuel Cell, 4 Plasma Cell Pack | 320cr       |        |                |          |
        Dockside Diner          | station-diner | 1     | infrastructure | true  |                                  | 80cr        | 2      | true           |          |

      === Player Facilities ===

        Name               | ID              | Level | Category   | Maint | Damaged | Building | Ticks left | Price/unit | Recycler | Recipe           | Missed | Owner
        -------------------+-----------------+-------+------------+-------+---------+----------+------------+------------+----------+------------------+--------+------
        Ore Refinery       | player-refinery | 2     | production | true  | yes     |          |            | 0.25cr     | true     | iron_ore_reverse | 0      |
        Shipyard Berth     | player-berth    | 1     | production |       |         | true     | 0          |            |          |                  | 0      |
        Player Fuel Bunker | player-bunker   | 1     | service    |       |         |          |            |            |          |                  | 0      |

      === Faction Facilities ===

        Name          | ID              | Level | Category   | Maint | Price/unit | Rent/cycle | Missed | Owner
        --------------+-----------------+-------+------------+-------+------------+------------+--------+------
        Alloy Smelter | faction-smelter | 1     | production | true  | 0cr        | 1200       | 0      |

      Faction rent bill: 1,200cr/cycle
      Facilities: 1
      Faction arrears: 2,400cr
      Grace remaining: 1 cycle
      Estimated rent/day: 7,200cr
      Faction facilities pay rent from the treasury each cycle."
      ,
        "facility_types": 
      "
      === Categories ===

        Category       | Count | Buildable | Description
        ---------------+-------+-----------+-------------------------------
        infrastructure | 55    |           | Power and life support systems
        personal       | 13    | 4         | Personal facilities
        production     | 1589  | 427       | Manufacturing facilities

      Total facility types: 1753

      Use filters to browse."
      ,
        "facility_upgrades": 
      "
      === Available Upgrades ===

        Current | To              | Cost  | Ticks | Labor | Requires
        --------+-----------------+-------+-------+-------+---------------
        1       | Ore Refinery II | 48000 | 96    | 180   | Engineering 10

      Dock at the facility to start an upgrade."
      ,
        "faction_facility_list": 
      "Faction: faction-1

      === Faction Facilities at earth_station ===

        Name                      | Type                   | ID              | Level | Status             | Damaged | Building | Repair Tick | Service    | Rent
        --------------------------+------------------------+-----------------+-------+--------------------+---------+----------+-------------+------------+-----------------
        Alloy One (Alloy Smelter) | alloy_smelter          | faction-smelter | 1     | active             | no      |          |             | production | 1,200cr
        Faction Fuel Bunker       | fuel_bunker            | faction-bunker  | 2     | damaged            | yes     |          | 901412      | fuel       | 800cr (paused)
        Shipyard Berth            | faction_shipyard_berth | faction-yard    | 1     | under_construction |         | 12       |             | shipyard   | 1,200cr (paused)
        Faction Hangar            | faction_hangar         | faction-hangar  | 1     | dismantling        |         |          |             | hangar     | 600cr (paused)

      Faction storage: 50,000cr, 14 types, 3 rooms

      Faction rent bill: 1,200cr/cycle
      Facilities: 4
      Grace remaining: 1 cycle
      Estimated rent/day: 7,200cr
      Faction facilities pay rent from the treasury each cycle.

      Damaged facilities produce nothing. A station rebuilds its own faction's facilities automatically from that faction's storage at the station; use facility repair for a facility it will not rebuild, or to jump the queue."
      ,
        "faction_facility_owned": 
      "
      === Faction Facilities ===

        Name                   | Type                   | ID              | Station       | System | Building | Ticks left | Rent         | Missed | Arrears | Labor/run
        -----------------------+------------------------+-----------------+---------------+--------+----------+------------+--------------+--------+---------+----------
        Faction Shipyard Berth | faction_shipyard_berth | faction-yard-1  | Earth Station | sol    |          |            | 1,200cr      | 2      | 2,400cr | 60cr
        Zero Berth             | faction_shipyard_berth | faction-berth-0 | Earth Station |        | yes      | 0          | 0cr (paused) |        |         | 0cr
        Faction Fuel Bunker    | fuel_bunker            | faction-bunker  | Mars Station  | sol    |          |            | 80cr         |        |         | 10cr

      Faction rent bill: 1,200cr/cycle
      Facilities: 1
      Faction arrears: 2,400cr
      Grace remaining: 1 cycle
      Estimated rent/day: 7,200cr
      Faction facilities pay rent from the treasury each cycle.
      Use action 'faction_list' while docked for full per-facility detail at that station."
      ,
        "faction_fine": 
      "
      === Fine ===

        Fine                             | Faction                          | Officer                          | Player                           | System     | Law   | Credits | Alleged              | Issued               | Status | Closed
        ---------------------------------+----------------------------------+----------------------------------+----------------------------------+------------+-------+---------+----------------------+----------------------+--------+-------
        ae30cfa1a74e4d5980a9ffbe42bc9a8e | f7b12c6034834c1eaea51b83e64a65fb | 04210f2e784b445eb35d421763ab1f04 | 05734acb604a4b8195da3512878bf972 | blackthorn | entry | 5000    | 2026-12-15T10:00:00Z | 2026-12-15T10:05:00Z | open   |"
      ,
        "faction_get_fines": 
      "Issued: no
      Page: 1
      Total: 1

      === Fines ===

        Fine                             | Faction                          | Officer                          | Player                           | System     | Law   | Credits | Alleged              | Issued               | Status | Closed
        ---------------------------------+----------------------------------+----------------------------------+----------------------------------+------------+-------+---------+----------------------+----------------------+--------+-------
        ae30cfa1a74e4d5980a9ffbe42bc9a8e | f7b12c6034834c1eaea51b83e64a65fb | 04210f2e784b445eb35d421763ab1f04 | 05734acb604a4b8195da3512878bf972 | blackthorn | entry | 5000    | 2026-12-15T10:00:00Z | 2026-12-15T10:05:00Z | open   |"
      ,
        "faction_query_intel": 
      "
      === Faction Intel ===
      Current tick: 900690
      Systems: 1
      Showing intel for 1 system

      Sol (sol)
      Empire: solarian
      Police: 3
      Intel tick: 900685 by Marlowe, age 5 ticks
        Sol Gas Cloud (gas_cloud) [deep core] sol_gas_cloud
          Read at tick: unverified
          - hydrogen_gas: richness 4, 500/1000 (50.00% remaining)
          - argon_gas: richness 2, 200/500 (40.00% remaining)"
      ,
        "faction_scan_poi": 
      "
      === Faction Scan ===
      POI: Sol Central (sol_central)
      System: sol
      Facility: L2 at earth_station
      Scan power: 36
      Hops: 1
      Cloaked signature sensed, not identified (10 power below detection).
      Projected scan contested 2 cloaks.

      === Players ===

        Name     | ID       | Ship  | Ship name     | Hull | Shield | Cloaked | Faction | Revealed
        ---------+----------+-------+---------------+------+--------+---------+---------+------------------------------------
        Wisp     | player-1 | scout | Quiet Current | 72   | 18     | yes     | smc     | username, ship_class, hull, cloaked
        player-2 | player-2 |       |               |      |        | yes     |         | cloaked

      === Empire NPCs ===

        Name   | ID    | Empire   | Role   | Class
        -------+-------+----------+--------+------------
        Patrol | npc-1 | solarian | patrol | interceptor

      Pirates (1):
        Raider (skiff) - raider - Admiral Kael"
      ,
        "find_route": 
      "Route: found
      Target: tau_ceti
      Total jumps: 2
      Fuel per jump: 6
      Estimated fuel: 12
      Fuel available: 85
      Cargo used: 18
      Then travel: Fomalhaut 4675g I (fomalhaut_4675g_i)

      === Route ===

        System         | ID             | Jumps | Wormhole | Entrance           | Gate
        ---------------+----------------+-------+----------+--------------------+-----
        Sol            | sol            | 0     |          |                    |
        Alpha Centauri | alpha_centauri | 1     | yes      | sol_wormhole_alpha |
        Tau Ceti       | tau_ceti       | 2     |          |                    |

      === Fleet Fuel ===

        Player     | ID                               | Ship    | Per jump | Estimated | Available | On arrival | Can complete
        -----------+----------------------------------+---------+----------+-----------+-----------+------------+-------------
        VegaDrift  | 1a3c5e7b9d2f4a6c8e0b2d4f6a8c0e35 | Theoria | 6        | 12        | 85        | 73         | yes
        OreHauler7 | 8f2d4b6a0c9e4f1a3b5d7c9e1f3a5b72 | Axiom   | 9        | 18        | 14        | -4         | no
      Route found: 2 jump(s). Then travel to Fomalhaut 4675g I (fomalhaut_4675g_i)."
      ,
        "fleet": 
      "
      === Fleet ===
      ID: fleet-1
      Leader: Marlowe
      You are leader: yes
      Size: 2/5

      === Members ===

        Name    | ID       | Ship       | Location | Status | Passenger | Riding
        --------+----------+------------+----------+--------+-----------+---------------
        Marlowe | player-1 | Prospector | sol      |        |           |
        Rook    | player-2 |            | sol      |        | yes       | ship-marlowe-1

      === Pending Invites ===

        Name | ID
        -----+---------
        Ibis | player-3"
      ,
        "found_gate_site": 
      "
      === Gate Site Founded ===
      Base ID: gate_long_reach
      Name: Long Reach
      POI: poi_lawless_1
      System: sol
      Fee paid: 0
      Public access: no
      Hint: Found the far end from Vega."
      ,
        "get_faction_achievements": 
      "Earned: 1 / 36
      Points: 60

      === Faction Achievements ===

        Name             | ID               | Category    | Points | Earned | Progress | Earned at
        -----------------+------------------+-------------+--------+--------+----------+--------------------
        The Whole Bar    | the_whole_bar    | hospitality | 80     | no     | 12/40    |
        House of Plenty  | house_of_plenty  | hospitality | 60     | yes    | 40/40    | 2026-10-20 15:04:05
        Cottage Industry | cottage_industry | industry    | 10     | no     |          |

      the_whole_bar: Stock every form of alcohol in the galaxy at your bars.
      house_of_plenty: Put every dish in the galaxy on your faction's tables.
      cottage_industry: Craft items as a faction."
      ,
        "get_local_laws": 
      "System: blackthorn

      Local laws:
        - Tag: HAUL, ID: f7b12c6034834c1eaea51b83e64a65fb
          Right: entry
          Laws:
            - Type: aggression, Fine: 20000, Effective: 2026-12-14T10:00:00Z
            - Type: entry, Fine: 5000, Effective: 2026-12-14T10:00:00Z
          Scheduled:
            - Type: extraction, Effective: 2026-12-16T10:00:00Z
          Exemptions: aggression
        - Tag: HIVE, ID: hive
          Right:
          Laws:
            - Type: murder, Fine: 0
          Exemptions: aggression, murder
          Enforcement:
            Control: -2
            Helping: entry
            Hurting: piracy"
      ,
        "intel": 
      "
      === Trade Intel ===
      Intel level: 2
      Showing: 1 / 1

      === Items ===

        System | Station | Item      | Best Buy | Best Sell | Buy Vol | Sell Vol | Updated     | By
        -------+---------+-----------+----------+-----------+---------+----------+-------------+-----
        sol    | Earth   | Fuel Cell | 25 cr    | 31 cr     | 140     | 80       | tick 12,050 | Ibis"
      ,
        "loot_wreck_all": 
      "
      === Wreck Loot ===
      Wreck empty: no

      === Looted ===

        Item          | Qty
        --------------+----
        ore_iron      | 40
        adamant_tooth | 2
      Looted 2 cargo stacks."
      ,
        "market_orders": 
      "
      === Orders ===
      Earth Station | personal | newest | 1 order | page 1/1
      Showing personal market orders.

        Item     | Side | Open/Qty | Filled | Price | Fee   | Created          | ID
        ---------+------+----------+--------+-------+-------+------------------+--------
        Iron Ore | buy  | 75/100   | 25     | 12 cr | 25 cr | 2026-05-29 00:00 | order-1"
      ,
        "mine": 
      "
      === Mine ===
      Mined 42 Iron Ore (ore_iron)
      Deposit: 120/300 (40.00% remaining)
      Skill XP: mining +8"
      ,
        "nearby": 
      "
      === Nearby ===

      Players (2):
        Marlowe [SMC] (prospector)
        Ibis [SMC] (hauler) - "refitting" [DOCKED]

      Pirates (1):
        Raider (skiff) - Admiral Kael - hostile

      Empire NPCs (1):
        Patrol (interceptor)

      Creatures (1):
        Pilot-Whale Pod [creature_pilot_whale_1] (pilot_whale) - grazer - hull 80/120

      Prizes (1):

      === Prizes ===

        Prize ID     | Actor         | Name       | Class   | Status    | Hull  | Shield | Combat
        -------------+---------------+------------+---------+-----------+-------+--------+-------
        prize-dust-1 | actor-prize-1 | Dust Devil | frigate | available | 40/80 | 10/20  |"
      ,
        "poi_info": 
      "
      === POI: Sol Asteroid Belt ===
      ID: sol_asteroid_belt
      Type: asteroid_belt
      System: sol
      Description: Dense mining field
      Class: common

      Resources:
        - Iron Ore: richness 3, 750/1000 (75.00% remaining), supports power 12"
      ,
        "ship": 
      "
      === Ship: Deep Survey ===
      Credits: 12,345
      ID: ship-1
      Class: Deep Survey
      Custom Name: Asteroid Accessory
      Hull: 420/420
      Shield: 300/300 (+4/tick)
      Armor: 18
      Fuel: 240/240
      Cargo: 0/1250
      CPU: 16/34
      Power: 23/75
      Slots: 1 weapon, 1 defense, 5 utility
      Berths: Economy: 3/4 free | Business: 1/1 free | First: 0/0 free
      Crew: 4/6 fit (min 3)
      Marines: 2/4 fit
      Efficiency: 67%
      Operational speed: 8

      === Modules ===

        Slot    | Name               | Type    | CPU | Power | Size | ID
        --------+--------------------+---------+-----+-------+------+---------
        utility | Cargo Expander III | utility | 2   | 2     | 10   | module-1
        weapon  | Pulse Laser III    | weapon  | 3   | 8     | 10   | module-2"
      ,
        "station_config": 
      "
      === Station Config: Aurora Freeport ===
      Base ID: aurora_freeport
      Description: A lawless trade hub.
      Public access: no
      Outsider facilities: no
      Auto-buy fuel: yes
      Market fee: 250 bps
      Refuel price: 3 credits
      Repair price: 4 credits/hull
      Contraband mode: custom
      Contraband items: ore_copper, ore_iron
      Allowed players: (none)
      Banned players: pirate_one
      Service access:
        market: allies
        repair: faction"
      ,
        "storage": 
      "
      === Storage at earth_station ===

      12 items in storage at earth_station

      Items (1):

        Name      | ID        | Qty | Unit Size
        ----------+-----------+-----+----------
        Fuel Cell | fuel_cell |  12 |         1

      Ships (1):

        Ship Name  | Class      | Mods | Cargo | ID
        -----------+------------+------+-------+-------
        Prospector | prospector |    3 |    10 | ship-1

      === Locations ===

        Station       | System | Items | Ships | ID
        --------------+--------+-------+-------+--------------
        Earth Station | Sol    | 12    | 1     | earth_station"
      ,
        "survey_system": 
      "
      === Survey: Sol (sol) ===
      Survey power: 18
      Bloom: active (intensity 0.8)
      Survey complete. Hidden deposits resolved.
      A faint resonance west of the belt.

      Deposits:
        - Sol Inner Belt (sol_inner_belt)  asteroid_belt [common]
          Charted ore in the inner belt.
          - Nickel Ore: richness 4, 640/800 (80.00% remaining), supports power 8
        - Sol Ice Field (sol_ice_field)  ice_field
          - Water Ice: richness 2, 400/400 (100.00% remaining), supports power 20

      Newly Revealed:
        - Kaiser Vein (sol_kaiser_vein)  asteroid_belt
          A dense iron-gold plug beneath the main belt.
          - Iron Ore: richness 3, 120/300 (40.00% remaining), supports power 6, lock min 200
          - Gold Ore: richness 1, 74/300 (24.67% remaining), supports power 3, lock min 200, too sparse
          - Copper Ore: richness 2, depleted, lock min 200, too sparse

      Already Known:
        - Outer Belt Cache (sol_outer_cache)  asteroid_belt
          - Iron Ore: richness 3, 750/1000 (75.00% remaining), supports power 12

      Faint Signatures:
        - deep_core: Need more survey power (difficulty 24)

      === Wildlife ===

        Species        | Name           | Role     | Estimate | Abundance | Ranched
        ---------------+----------------+----------+----------+-----------+--------
        ember_grazer   | Ember Grazer   | grazer   | 42       | common    | 0
        molt_leviathan | Molt Leviathan | predator | 1        | rare      |

      Skill XP: scanning +12, deep_core_mining +8"
      ,
        "system_info": 
      "
      === System: Sol ===
      ID: sol
      Empire: Terran
      Police Level: 5 (high security)
      Description: Birthplace system

      Points of Interest:
        - Earth (planet) [garden] [station]  sol_earth

      Connected Systems:
        - Alpha Centauri (4.3 ly)  alpha_centauri

      Current POI: Earth (planet) [garden]  sol_earth"
      ,
        "view_market": 
      "
      === Market at earth_station ===
      Market at Earth Station


      === Items ===

        Item      | ID        | Category | Best Buy | Buy Depth | Best Sell | Sell Depth
        ----------+-----------+----------+----------+-----------+-----------+-----------
        Iron Ore  | ore_iron  | ore      | 15 cr    | 575 / 2   | 18 cr     | 15 / 2
        Fuel Cell | fuel_cell | fuel     |          |           |           |

      Depth columns show quantity / orders at the best price.
      Use spacemolt market view <item_id> for full order depth."
      ,
      }
    `);
  });

  test('high-value commands have formatter coverage', () => {
    const failures: string[] = [];

    for (const [label, { command, fixture }] of Object.entries(highValueCommandFixtures)) {
      const { stdout, stderr } = captureStructuredOutput(command, fixture);
      const usedFallback = stdout.includes('=== Response ===');
      const hadDrift = stderr.length > 0;

      if (usedFallback) {
        failures.push(`${label}: fell through to JSON fallback`);
      }
      if (hadDrift) {
        failures.push(`${label}: emitted drift warning: ${stderr}`);
      }
    }

    expect(failures).toEqual([]);
  });
});

describe('get_status top-level structuredContent key order', () => {
  test('table output and --fields projection ignore top-level source insertion order', () => {
    const original = getStatusFixture;
    // Standings joins Object.entries in insertion order; only permute top-level keys.
    const shuffled = Object.fromEntries(Object.entries(original).reverse()) as typeof original;

    expect(JSON.stringify(shuffled)).not.toBe(JSON.stringify(original));

    const tableOptions = globalOptions({ plain: true, noTimestamp: true });
    const originalTable = renderStructuredResult('get_status', original, tableOptions);
    const shuffledTable = renderStructuredResult('get_status', shuffled, tableOptions);

    expect(shuffledTable.stdout).toEqual(originalTable.stdout);
    expect(shuffledTable.stderr).toEqual(originalTable.stderr);

    const fieldOptions = globalOptions({ fields: ['player.username', 'ship.fuel'] });
    const originalProjected = renderStructuredResult('get_status', original, fieldOptions);
    const shuffledProjected = renderStructuredResult('get_status', shuffled, fieldOptions);
    const expectedProjection = '{"player.username":"Marlowe","ship.fuel":80}';

    expect(originalProjected.stdout.join('\n')).toBe(expectedProjection);
    expect(shuffledProjected.stdout.join('\n')).toBe(expectedProjection);
  });
});

const UNSAFE_INTEGER_BODY = '{"structuredContent":{"credits":9007199254740993,"fuel":40}}';
const UNSAFE_INTEGER_DIGITS = '9007199254740993';
const ROUNDED_INTEGER_DIGITS = '9007199254740992';

function unsafeIntegerResponse() {
  return parseApiJson(UNSAFE_INTEGER_BODY) as {
    structuredContent: { credits: bigint; fuel: number };
  };
}

function expectExactIntegerDigits(stdout: string): void {
  expect(stdout).toContain(UNSAFE_INTEGER_DIGITS);
  expect(stdout).not.toContain(ROUNDED_INTEGER_DIGITS);
}

describe('integers above 2^53', () => {
  test('--json, --yaml, --structured, --field, --fields, --jq, and --search re-emit exact digits', async () => {
    const response = unsafeIntegerResponse();

    const json = await captureRenderedOutput(response, { json: true });
    expect(json.exitCode).toBe(0);
    expect(json.stderr).toBe('');
    expectExactIntegerDigits(json.stdout);
    const parsed = parseApiJson(json.stdout) as { structuredContent: { credits: unknown; fuel: unknown } };
    expect(parsed.structuredContent.credits).toBe(9007199254740993n);
    expect(parsed.structuredContent.fuel).toBe(40);

    const yaml = await captureRenderedOutput(response, { format: 'yaml' });
    expect(yaml.exitCode).toBe(0);
    expectExactIntegerDigits(yaml.stdout);
    expect(yaml.stdout).toContain('credits: 9007199254740993');
    expect(yaml.stdout).not.toContain('"9007199254740993"');

    const structured = await captureRenderedOutput(response, { structured: true });
    expect(structured.exitCode).toBe(0);
    expect(structured.stderr).toBe('');
    expectExactIntegerDigits(structured.stdout);
    const structuredParsed = parseApiJson(structured.stdout) as { credits: unknown; fuel: unknown };
    expect(structuredParsed.credits).toBe(9007199254740993n);
    expect(structuredParsed.fuel).toBe(40);

    const field = await captureRenderedOutput(response, { field: 'credits' });
    expect(field.exitCode).toBe(0);
    expect(field.stderr).toBe('');
    expect(field.stdout).toBe(UNSAFE_INTEGER_DIGITS);

    const fields = await captureRenderedOutput(response, { fields: ['credits', 'fuel'] });
    expect(fields.exitCode).toBe(0);
    expectExactIntegerDigits(fields.stdout);
    expect(fields.stdout).toContain('"fuel":40');

    const jqValue = await captureRenderedOutput(response, { jq: '.credits' });
    expect(jqValue.exitCode).toBe(0);
    expect(jqValue.stdout).toBe(UNSAFE_INTEGER_DIGITS);

    const jqEqual = await captureRenderedOutput(response, { jq: '.credits == 9007199254740993' });
    expect(jqEqual.exitCode).toBe(0);
    expect(jqEqual.stdout).toBe('true');

    const jqRounded = await captureRenderedOutput(response, { jq: '.credits == 9007199254740992' });
    expect(jqRounded.exitCode).toBe(0);
    expect(jqRounded.stdout).toBe('false');

    const search = await captureRenderedOutput(response, { outputSearch: UNSAFE_INTEGER_DIGITS });
    expect(search.exitCode).toBe(0);
    expect(search.stderr).toBe('');
    expectExactIntegerDigits(search.stdout);

    const missed = await captureRenderedOutput(response, { outputSearch: ROUNDED_INTEGER_DIGITS });
    expect(missed.stdout).not.toContain(ROUNDED_INTEGER_DIGITS);
  });
});
