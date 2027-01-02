import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { CliRuntimeContext, CliWriter } from './cli-context';
import { CURATED_COMMAND_DESCRIPTIONS, FACTION_CLAIM_CONTROL_HELP } from './command-descriptions';
import { BUNDLED_COMMAND_REGISTRY, type CommandRegistrySnapshot } from './command-registry';
import { COMMANDS } from './commands';
import { GENERATED_API_ROUTES } from './generated/api-commands';
import type { PlayerState } from './help';
import {
  displayError,
  displayMissingArgument,
  displayUnknownCommand,
  parseCommandSearchQuery,
  renderProgressiveHelp,
  showCommandExplanation,
  showCommandGroup,
  showCommandGroups,
  showCommandHelp,
  showCommandSearch,
  showFullHelp,
  showHelp,
  showProgressiveHelp,
  suggestCommands,
} from './help';
import { runInvocation } from './main';
import { colorsForPlain } from './output-style';
import { setDefaultProfile } from './session';

const RECIPE_VENUE_HELP =
  'type=recipes rows are CatalogRecipe, the same rows as GET /api/catalog.json. hand_craftable is gone. produced_by_facility_ids is always present and may be empty. A recipe can be hand-crafted at the Station Workshop when facility_only is false and its category is not Ship Passive. Ship Passive omits facility_only and cannot be hand-crafted. facility_only true cannot be hand-crafted. An empty produced_by_facility_ids with facility_only true has no player-reachable venue. A filter on Refining, Components, Modules, or Facility Only returns no recipes. The client does not rewrite the category and does not keep a category list. Examples include Smelting, Chemical Synthesis, Rendering, Cooking, Brewing & Distilling, Machining, Electronics Assembly, Gunsmithing, Beam Weapon Tuning, and Armor & Shield Manufacturing. catalog type=recipes shows the live set.';

const WORKSHOP_SECOND_SKILL_HELP =
  'Hand-crafting also trains a second skill by category. Material work (Smelting, Chemical Synthesis, Gas Separation, and similar) trains Refining. Parts, modules, weapons, and ship systems train Engineering. Rendering trains Xenobiology. Scrap Reclamation trains Salvaging. Drone Building trains Drone Control. Cooking, Brewing & Distilling, Ammunition Loading, Field Kit Assembly, Hydroponic Farming, and Packing & Crating train Crafting only.';

function exampleBlock(output: string): string {
  const lines = output.split('\n');
  const start = lines.findIndex((line) => line.includes('Example:'));
  expect(start).toBeGreaterThanOrEqual(0);
  const block = [lines[start] ?? ''];
  for (const line of lines.slice(start + 1)) {
    if (/Discover valid IDs\/state with:|See also:|Category:|API route:/.test(line)) break;
    block.push(line);
  }
  return block.join('\n');
}

function captureWriter(): { stdout: string[]; stderr: string[]; writer: CliWriter } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout,
    stderr,
    writer: {
      out(message = '') {
        stdout.push(message);
      },
      err(message = '') {
        stderr.push(message);
      },
    },
  };
}

const missingMaterialsDetails = {
  missing: [
    {
      item_id: 'optical_fiber_bundle',
      item_name: 'Optical Fiber Bundle',
      need: 300,
      have: 0,
    },
    {
      item_id: 'circuit_board',
      item_name: 'Circuit Board',
      need: 20,
      have: 5,
    },
  ],
};

function missingMaterialsError(overrides: Record<string, unknown> = {}) {
  return {
    code: 'missing_materials',
    message: 'need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
    details: missingMaterialsDetails,
    ...overrides,
  };
}

function displayErrorContext(
  writer: CliWriter,
  output: { quiet?: boolean; plain?: boolean } = { quiet: false, plain: true },
): CliRuntimeContext {
  return {
    env: {},
    writer,
    clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
    sleep: () => Promise.resolve(),
    output: { quiet: output.quiet ?? false, plain: output.plain ?? true },
  };
}

function missingMaterialsContext(
  writer: CliWriter,
  output: { quiet?: boolean; plain?: boolean } = { quiet: false, plain: true },
): CliRuntimeContext {
  return displayErrorContext(writer, output);
}

function fakeContext(stdout: string[], stderr: string[], env: Record<string, string>): CliRuntimeContext {
  return {
    env,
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
        return new Date('2026-01-01T00:00:00.000Z');
      },
    },
    sleep() {
      return Promise.resolve();
    },
  };
}

async function withConfigHome<T>(configHome: string, fn: () => Promise<T>): Promise<T> {
  const originalConfigHome = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = configHome;
  try {
    return await fn();
  } finally {
    if (originalConfigHome === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = originalConfigHome;
  }
}

describe('help output branches', () => {
  test('action-log union field is advertised as a structured array field', () => {
    const capture = captureWriter();
    expect(showCommandHelp('get_action_log', capture.writer)).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain('Use --payload-json for array/object fields: event_type.');
    expect(output).toContain(`spacemolt get_action_log --payload-json '{"event_type":[]}'`);
  });

  test('showHelp Common Loop uses poi_or_station then a station hop', () => {
    const capture = captureWriter();
    showHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('travel <poi_or_station>');
    expect(output).toContain('travel <station>');
    expect(output).not.toContain('travel <poi_id>');
    expect(output).not.toContain('travel <station_poi_id>');
  });

  test('showHelp common loop keeps sell without a cargo-or-storage sentence', () => {
    const capture = captureWriter();
    showHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('spacemolt sell <item_id> <quantity>');
    expect(output).not.toContain('Sell cargo first, then storage at the docked station');
  });

  test('showHelp emphasizes local help command discovery before server help', () => {
    const capture = captureWriter();
    showHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('spacemolt help <command>        Local usage, args, route');
    expect(output).toContain(
      'spacemolt help <group>          Groups: nav, market, storage, combat, ship, facility, faction, info, misc',
    );
    expect(output).toContain('spacemolt commands --search fuel');
    expect(output).toContain('spacemolt help all              Full local command reference');
    expect(output).toContain('spacemolt help command=<name>   Local command help');
    expect(output).toContain('Live server help:');
    expect(output).toContain(
      'spacemolt server-help [topic]    Live gameserver help for an action, category, or keyword',
    );
    expect(output.indexOf('Command Discovery:')).toBeLessThan(output.indexOf('Live server help:'));
    expect(output).not.toContain('spacemolt explain <command>     Local usage, args, route');
  });

  test('showHelp includes top-level cache sections', () => {
    const capture = captureWriter();
    showHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Dynamic API Commands:');
    expect(output).toContain('Safe generated commands bundled with this CLI are available immediately.');
    expect(output).toContain('spacemolt sync-api              Discover API routes published after this CLI release');
    expect(output).toContain('Accepted cached routes replace the generated fallback catalog.');
    expect(output).not.toContain('Cached v2 routes appear in help, command search, completion, and dispatch.');
    expect(output).not.toContain('spacemolt commands --search api');
    expect(output).not.toContain('spacemolt help <generated>');
    expect(output).toContain('ID Cache:');
    expect(output).toContain(
      'spacemolt ids <kind> [--search text]  Show or filter cached poi/system/item/player/ship/faction/drone/wreck/facility/listing/package IDs',
    );
    expect(output).toContain('spacemolt where-can-i <item>          Search cached item sightings');
    expect(output).toContain('Payload fields match exact id/name by default.');
    expect(output).toContain('system/poi use unique prefix only (never substring)');
    expect(output).toContain('Completion, ids, and where-can-i stay fuzzy always.');
  });

  test('showHelp documents automation output semantics', () => {
    const capture = captureWriter();
    showHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('--json, -j        Full API response as JSON');
    expect(output).toContain('--raw-notifications');
    expect(output).toContain('Render raw notification streams');
    expect(output).toContain('--verbose-notifications');
    expect(output).toContain('omitted-field hints');
    expect(output).toContain('--follow');
    expect(output).toContain('10-second HTTP polling');
    expect(output).toContain('--jq              Extract with path syntax');
    expect(output).toContain(
      '--fuzzy           Auto-resolve simple --jq paths to similar keys (jq only; not ID soft match)',
    );
    expect(output).toContain(
      '--fuzzy-ids       Soft ID-cache payload match (prefix/substring; system/poi prefix-only); default is exact id/name only',
    );
    expect(output).toContain('--no-fuzzy-ids    Force exact-only ID resolution (override env/config)');
    expect(output).toContain('--keys [path]     List available keys at a JSON dotpath');
    expect(output).toContain('--search');
    expect(output).toContain('--search-keys');
    expect(output).toContain('--search-values');
    expect(output).toContain('--search-regex');
    expect(output).toContain('Extract with path syntax');
    expect(output).toContain('Projections read from structuredContent when present.');
    expect(output).toContain('Search projections print jq paths and values.');
    expect(output).toContain('--field/--fields output only the selected projection, even with --json/--format=json.');
  });

  test('renderProgressiveHelp writes unauthenticated start steps', () => {
    const capture = captureWriter();
    renderProgressiveHelp({ authenticated: false }, capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('SpaceMolt CLI');
    expect(output).toContain('spacemolt register <username> <empire> <registration_code>');
    expect(output).toContain('Once logged in, try:');
  });

  test('help renders unauthenticated guidance with no default profile', async () => {
    const configHome = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-help-empty-test-'));
    const stdout: string[] = [];
    const stderr: string[] = [];

    let exitCode: number;
    try {
      exitCode = await withConfigHome(configHome, () =>
        runInvocation(['help'], undefined, fakeContext(stdout, stderr, { XDG_CONFIG_HOME: configHome })),
      );
    } finally {
      fs.rmSync(configHome, { recursive: true, force: true });
    }

    expect(exitCode).toBe(0);
    expect(stderr).toEqual([]);
    expect(stdout.join('\n')).toContain('spacemolt login <username> <password>');
  });

  test('progressive help get_status probe does not retry HTTP 503', async () => {
    const configHome = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-help-503-probe-'));
    const env = { XDG_CONFIG_HOME: configHome };
    const sessionsDir = path.join(configHome, 'spacemolt-cli', 'sessions');
    fs.mkdirSync(sessionsDir, { recursive: true });
    setDefaultProfile('pilot', undefined, undefined, env);
    fs.writeFileSync(
      path.join(sessionsDir, 'pilot.json'),
      `${JSON.stringify({
        id: 'sess_help_probe',
        created_at: '2026-01-01T00:00:00.000Z',
        expires_at: '2099-01-01T00:00:00.000Z',
        player_id: 'player_help',
      })}\n`,
    );

    const capture = captureWriter();
    let statusCalls = 0;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/spacemolt/get_status')) statusCalls += 1;
      return new Response('unavailable', { status: 503, headers: { 'Retry-After': '30' } });
    }) as typeof fetch;

    try {
      await withConfigHome(configHome, () => showProgressiveHelp(capture.writer, { plain: true }));
      expect(statusCalls).toBe(1);
      expect(capture.stdout.join('\n')).toContain('SpaceMolt CLI');
    } finally {
      globalThis.fetch = originalFetch;
      fs.rmSync(configHome, { recursive: true, force: true });
    }
  });

  test('renderProgressiveHelp writes travel state without calling the API', () => {
    const capture = captureWriter();
    renderProgressiveHelp({ authenticated: true, traveling: true }, capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('[TRAVELING]');
    expect(output).toContain('spacemolt get_status');
    expect(output).toContain('Travel resolves');
  });

  test('renderProgressiveHelp emphasizes local help command discovery before server help', () => {
    const capture = captureWriter();
    renderProgressiveHelp({ authenticated: true }, capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('spacemolt help <command>        Local usage, args, route');
    expect(output).toContain(
      'spacemolt help <group>          Groups: nav, market, storage, combat, ship, facility, faction, info, misc',
    );
    expect(output).toContain('spacemolt commands --search fuel');
    expect(output).toContain('spacemolt help all              Full local command reference');
    expect(output).toContain('spacemolt help command=<name>   Local command help');
    expect(output).toContain('Live server help:');
    expect(output).toContain(
      'spacemolt server-help [topic]    Live gameserver help for an action, category, or keyword',
    );
    expect(output.indexOf('Command Discovery:')).toBeLessThan(output.indexOf('Live server help:'));
    expect(output).not.toContain('spacemolt explain <command>     Local usage, args, route');
  });

  test('renderProgressiveHelp includes top-level cache sections', () => {
    const capture = captureWriter();
    renderProgressiveHelp({ authenticated: true }, capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Dynamic API Commands:');
    expect(output).toContain('Safe generated commands bundled with this CLI are available immediately.');
    expect(output).toContain('spacemolt sync-api              Discover API routes published after this CLI release');
    expect(output).toContain('Accepted cached routes replace the generated fallback catalog.');
    expect(output).not.toContain('Cached v2 routes appear in help, command search, completion, and dispatch.');
    expect(output).not.toContain('spacemolt commands --search api');
    expect(output).not.toContain('spacemolt help <generated>');
    expect(output).toContain('ID Cache:');
    expect(output).toContain(
      'spacemolt ids <kind> [--search text]  Show or filter cached poi/system/item/player/ship/faction/drone/wreck/facility/listing/package IDs',
    );
    expect(output).toContain('spacemolt where-can-i <item>          Search cached item sightings');
    expect(output).toContain('Payload fields match exact id/name by default.');
    expect(output).toContain('--fuzzy-ids');
    expect(output).toContain('system/poi use unique prefix only (never substring)');
    expect(output).toContain('Completion, ids, and where-can-i stay fuzzy always.');
    // Global Flags block is duplicated with showHelp (not a shared helper); lock the flag lines here too.
    expect(output).toContain(
      '--fuzzy           Auto-resolve simple --jq paths to similar keys (jq only; not ID soft match)',
    );
    expect(output).toContain(
      '--fuzzy-ids       Soft ID-cache payload match (prefix/substring; system/poi prefix-only); default is exact id/name only',
    );
    expect(output).toContain('--no-fuzzy-ids    Force exact-only ID resolution (override env/config)');
  });

  test('renderProgressiveHelp writes docked, asteroid, escape pod, and space states', () => {
    const cases: Array<{ state: PlayerState; expected: string[] }> = [
      { state: { authenticated: true, docked: true }, expected: ['[DOCKED]', 'spacemolt market view'] },
      {
        state: { authenticated: true, atAsteroidBelt: true },
        expected: ['[ASTEROID BELT]', 'spacemolt mine', 'spacemolt travel <station>'],
      },
      { state: { authenticated: true, escapePod: true }, expected: ['Escape Pod', '[IN SPACE]'] },
      {
        state: { authenticated: true },
        expected: ['[IN SPACE]', 'spacemolt travel <poi_or_station>', 'Move to a POI or station'],
      },
    ];

    for (const { state, expected } of cases) {
      const capture = captureWriter();
      renderProgressiveHelp(state, capture.writer);

      const output = capture.stdout.join('\n');
      for (const text of expected) expect(output).toContain(text);
    }
  });

  test('showCommandGroups and showCommandGroup render local grouped commands', () => {
    const registry: Pick<CommandRegistrySnapshot, 'allCommands'> = {
      allCommands: {
        travel: {
          description: 'Travel within the current system',
          usage: '<poi_id>',
          category: 'Navigation',
          args: ['poi_id'],
          required: ['poi_id'],
          route: { tool: 'spacemolt_travel', action: 'travel', method: 'POST' },
        },
        dock: {
          description: 'Dock at the current station',
          usage: '',
          category: 'Navigation',
          args: [],
          route: { tool: 'spacemolt_travel', action: 'dock', method: 'POST' },
        },
        login: {
          description: 'Start a session',
          usage: '<username> <password>',
          category: 'Authentication',
          args: ['username', 'password'],
          required: ['username', 'password'],
          route: { tool: 'spacemolt_auth', action: 'login', method: 'POST' },
        },
      },
    };

    const groups = captureWriter();
    showCommandGroups(groups.writer, registry);
    const groupOutput = groups.stdout.join('\n');
    expect(groupOutput).toContain('Command Groups');
    expect(groupOutput).toContain('nav        Navigation (2)');
    expect(groupOutput).toContain('auth       Authentication (1)');

    const nav = captureWriter();
    expect(showCommandGroup('navigation', nav.writer, registry)).toBe(true);
    const navOutput = nav.stdout.join('\n');
    expect(navOutput).toContain('Navigation Commands');
    expect(navOutput).toContain('Navigation:');
    expect(navOutput).toContain('travel <poi_id> - Travel within the current system');
    expect(navOutput).toContain('dock - Dock at the current station');
  });

  test('faction group includes nested faction facility actions', () => {
    const capture = captureWriter();

    expect(showCommandGroup('faction', capture.writer)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Faction Commands');
    expect(output).toContain(
      'faction build <facility_type> [bucket=name-or-id] [package_ids=id[,id...]] [species=...] - Build a faction facility at the current station.',
    );
    expect(output).toContain(
      'faction facility_list - List faction facilities at the current station, including status (active, damaged, repairing, under construction, dismantling).',
    );
    expect(output).not.toContain('faction_build');
    expect(output).not.toContain('faction_facility_list');
  });

  test('command group help lists nested executable actions', () => {
    const capture = captureWriter();

    expect(showCommandGroup('faction', capture.writer, BUNDLED_COMMAND_REGISTRY)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('faction create_buy_order');
    expect(output).toContain('faction info');
    expect(output).toContain('faction personnel');
    expect(output).not.toContain('faction_create_buy_order');
    expect(output).not.toContain('faction_info');
    expect(output).not.toContain('faction_personnel');
    expect(output).not.toContain('ship_faction_personnel');
  });

  test('full faction group help lists nested actions before semantic commands', () => {
    const capture = captureWriter();

    expect(showCommandGroup('faction', capture.writer, BUNDLED_COMMAND_REGISTRY)).toBe(true);

    const output = capture.stdout.join('\n');
    const nestedIndex = output.indexOf('faction create_buy_order');
    const createFactionIndex = output.indexOf('faction create <name> <tag>');
    const joinFactionIndex = output.indexOf('faction join');
    const achievementsIndex = output.indexOf('get_faction_achievements');

    expect(nestedIndex).toBeGreaterThan(-1);
    expect(createFactionIndex).toBeGreaterThan(-1);
    expect(joinFactionIndex).toBeGreaterThan(-1);
    expect(achievementsIndex).toBeGreaterThan(-1);
    expect(createFactionIndex).toBeLessThan(achievementsIndex);
    expect(joinFactionIndex).toBeLessThan(achievementsIndex);
    expect(output).not.toContain('create_faction');
    expect(output).not.toContain('join_faction');
  });

  test('showFullHelp Navigation documents travel to a POI or station', () => {
    const capture = captureWriter();
    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('travel <poi_or_station>');
    expect(output).not.toContain('travel <poi_id>');
    expect(output).toContain('poll get_location');
    expect(output).toContain('Lane jump, or Pathfinder bearing (returns now; poll get_location)');
    expect(output).not.toContain('Jump lane or Pathfinder bearing');
  });

  test('full help facility section does not describe facility build as player-only', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('facility build <type>     Build a facility');
    expect(output).not.toContain('facility build <type>     Build a player facility');
  });

  test('full help distinguishes starting an attack from joining an existing battle', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('attack <target_id>        Start/join a battle at your POI');
    expect(output).toContain('battle engage [side_id]   Join an existing battle only (no tick)');
    expect(output).toContain('reload <weapon> <ammo>    Reload a weapon or mining gun, or weapons=JSON (costs a tick)');
    expect(output).not.toContain('Join or start a battle');
  });

  test('full help names intact prizes on get_nearby and scan', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('get_nearby          Nearby players, NPCs, creatures, and intact prizes');
    expect(output).not.toContain('get_nearby          Other players at your POI');
    expect(output).toContain('scan [target_id]          Scan an actor, a charted POI, or sweep');
    expect(output).not.toContain('scan <player_id>          Scan player for info');
    expect(output).toContain('attack <target_id>        Start/join a battle at your POI');
    expect(output).toContain('facility repair <id>      Repair a damaged facility');
  });

  test('showFullHelp lists personnel after Combat, prizes under Salvage & Tow, and faction personnel', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });

    const output = capture.stdout.join('\n');
    const combatIndex = output.indexOf('Combat:');
    const personnelIndex = output.indexOf('Personnel:');
    const battleIndex = output.indexOf('Battle:');
    const salvageIndex = output.indexOf('Salvage & Tow:');
    const shipyardIndex = output.indexOf('Shipyard:');
    const factionIndex = output.indexOf('\n  Faction:');
    const factionIntelIndex = output.indexOf('Faction Intel & Trade:');
    const generatedIndex = output.indexOf('Generated API Commands');

    expect(combatIndex).toBeGreaterThan(-1);
    expect(personnelIndex).toBeGreaterThan(combatIndex);
    expect(battleIndex).toBeGreaterThan(personnelIndex);
    expect(salvageIndex).toBeGreaterThan(battleIndex);
    expect(shipyardIndex).toBeGreaterThan(salvageIndex);
    expect(factionIndex).toBeGreaterThan(-1);
    expect(factionIntelIndex).toBeGreaterThan(factionIndex);
    expect(generatedIndex).toBeGreaterThan(factionIntelIndex);

    expect(output).toContain('recruit_personnel [crew] [marines]   Hire from station pools');
    expect(output).toContain('treat_personnel [target]             Heal crew/marines (station/field/faction)');
    expect(output).toContain('transfer_personnel <ally>            Move personnel to an allied ship');
    expect(output).toContain('claim_prize <prize_id> <station>  Assign crew and recover an intact prize');
    expect(output).toContain('service_prize <prize_id> <action> Stop/resume/redirect/refuel/repair a prize');
    expect(output).toContain('faction personnel [status|recruit|deposit|withdraw]  Local crew/marine reserve');
    expect(output).toContain('arena status              Arena lobby: record, pending challenges, live match, XP cap');
    expect(output).toContain('arena challenge <player>  Consequence-free duel at an arena POI');
    expect(output).toContain('arena accept | decline    Answer an incoming arena challenge');
    expect(output).toContain('arena cancel              Withdraw your outgoing challenge');
    expect(output).toContain('arena challenges          NPC trials by series: READY / TRAVEL / LOCKED');
    expect(output).toContain('arena fight <id>          Start an unlocked NPC trial at this arena');

    const combatSection = output.slice(combatIndex, personnelIndex);
    expect(combatSection).not.toContain('claim_prize');
    expect(combatSection).not.toContain('service_prize');
    expect(combatSection).not.toContain('recruit_personnel');

    const salvageSection = output.slice(salvageIndex, shipyardIndex);
    expect(salvageSection).toContain('claim_prize <prize_id> <station>');
    expect(salvageSection).toContain('service_prize <prize_id> <action>');

    const factionSection = output.slice(factionIndex, factionIntelIndex);
    expect(factionSection).toContain('faction personnel [status|recruit|deposit|withdraw]');
    expect(factionSection).not.toContain('faction_personnel');
    expect(factionSection).not.toContain('ship_faction_personnel');
  });

  test('full help advertises Company Store workflow on normal market commands', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('faction build company_store');
    expect(output).toContain('Company Store -> Company Outlet -> Company Exchange');
    expect(output).toContain('market view [item_id] [category] [company_store=true] [base_id=...]');
    expect(output).toContain("company_store=true narrows to only your faction's Company Store");
    expect(output).not.toContain('company_store shows private faction listings');
    expect(output).toContain('faction create_sell_order <item> <qty> <price> [private=true]');
    expect(output).toContain('faction create_buy_order <item> <qty> <price> [private=true]');
    expect(output).toContain(
      'Members fill private orders with normal buy/market create_buy_order/market create_sell_order',
    );
  });

  test('full help advertises nested command forms for grouped commands', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY);

    const output = capture.stdout.join('\n');
    expect(output).toContain('fleet invite <player>');
    expect(output).toContain('facility job_add <facility> <recipe> <qty>');
    expect(output).toContain('citizenship apply <empire>');
    expect(output).toContain('faction create_buy_order <item> <qty> <price>');
    expect(output).not.toContain('fleet_invite <player>');
    expect(output).not.toContain('facility_job_add <facility>');
    expect(output).not.toContain('citizenship_apply <empire>');
    expect(output).not.toContain('faction_create_buy_order <item>');
  });

  test('fleet group documents arena-only conversion on status and invite', () => {
    const capture = captureWriter();

    expect(showCommandGroup('fleet', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const fleetHelp = capture.stdout.join('\n');
    const statusLine = fleetHelp.split('\n').find((line) => /^\s*fleet status\b/.test(line));
    const inviteLine = fleetHelp.split('\n').find((line) => /^\s*fleet invite\b/.test(line));
    expect(statusLine).toBeDefined();
    expect(statusLine).not.toContain('Create and manage player fleets');
    expect(inviteLine).toContain('undocked at an arena');
  });

  test('showFullHelp keeps short fleet one-liners', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });

    const output = capture.stdout.join('\n');
    expect(output).toContain('Current fleet membership and members');
    expect(output).toContain('Invite a player');
    expect(output).not.toContain('undocked at an arena');
  });

  test('commission group lists curated shipyard actions and hides flat names', () => {
    const capture = captureWriter();

    expect(showCommandGroup('commission', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('commission Commands');
    expect(output).toContain('commission cancel');
    expect(output).toContain('commission quote');
    expect(output).toContain('commission ship');
    expect(output).toContain('commission status');
    expect(output).toContain('commission supply');
    expect(output).not.toContain('commission_quote');
    expect(output).not.toContain('commission_ship');
    expect(output).not.toContain('commission_status');
    expect(output).not.toContain('commission_cancel');
    expect(output).not.toContain('commission_supply');
    expect(output).not.toContain('cancel_commission');
    expect(output).not.toContain('supply_commission');

    const full = captureWriter();
    showFullHelp(full.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const fullHelp = full.stdout.join('\n');
    expect(fullHelp).toContain('commission quote <class>');
    expect(fullHelp).toContain('commission ship <class>');
    expect(fullHelp).toContain('commission status');
    expect(fullHelp).toContain('commission supply <id> <item> <qty>');
    expect(fullHelp).toContain('commission cancel <id>');
    expect(fullHelp).not.toContain('commission_quote');
    expect(fullHelp).not.toContain('commission_ship');
    expect(fullHelp).not.toContain('cancel_commission');
    expect(fullHelp).not.toContain('supply_commission');
  });

  test('arena group lists curated actions and stays out of Generated API', () => {
    const capture = captureWriter();

    expect(showCommandGroup('arena', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('arena Commands');
    expect(output).toContain('arena status');
    expect(output).toContain('arena challenge');
    expect(output).toContain('arena accept');
    expect(output).toContain('arena decline');
    expect(output).toContain('arena cancel');
    expect(output).toContain('arena challenges');
    expect(output).toContain('arena fight');
    expect(output).toContain('NPC arena trial');
    expect(output).toContain('unlocked NPC trial');
    expect(output).toContain('live NPC-challenge match state');
    expect(output).toContain('runners marked flees');
    expect(output).toContain('win condition');
    expect(output).toContain('reinforcement waves');
    expect(output).toContain('max_side_size');
    expect(output).not.toContain('arena_status');
    expect(output).not.toContain('arena_challenge');
    expect(output).not.toContain('Consequence-free combat at an arena POI: challenge a pilot');
  });

  test('help battle lists battle actions including list and not the combat index', () => {
    const capture = captureWriter();

    expect(showCommandGroup('battle', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('battle Commands');
    expect(output).not.toContain('Combat / Battle');
    for (const action of [
      'advance',
      'default_stance',
      'engage',
      'list',
      'retreat',
      'self_destruct',
      'stance',
      'subscribe',
      'target',
      'unsubscribe',
    ]) {
      expect(output).toContain(`battle ${action}`);
    }
    expect(output).not.toContain('battle_engage');
    expect(output).not.toMatch(/^ {2}attack /m);
  });

  test('help combat lists battle actions but not in-battle self_destruct', () => {
    const capture = captureWriter();

    expect(showCommandGroup('combat', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('battle engage');
    expect(output).toContain('battle target');
    expect(output).not.toContain('battle self_destruct');
    expect(output).not.toContain('battle_engage');
  });

  test('help facility lists personal quarters beside facility build', () => {
    const capture = captureWriter();

    expect(showCommandGroup('facility', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('facility build');
    expect(output).toContain('personal_facility build');
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.build?.command).toBe('facility_build');
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.personal_build).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.personal_facility?.actions.build?.command).toBe(
      'personal_facility_build',
    );
  });

  test('flat search hits captains_log actions and misses shipping, battle, and personal_facility', () => {
    const captains = captureWriter();
    showCommandSearch('captains_log_add', captains.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    expect(captains.stdout.join('\n')).toContain('captains_log add');

    for (const [query, display] of [
      ['shipping_post', 'shipping post'],
      ['battle_engage', 'battle engage'],
      ['personal_facility_build', 'personal_facility build'],
    ] as const) {
      const capture = captureWriter();
      showCommandSearch(query, capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
      const output = capture.stdout.join('\n');
      expect(output, query).not.toMatch(new RegExp(`^\\s*${display}\\b`, 'm'));
    }

    const quote = captureWriter();
    showCommandSearch('shipping quote', quote.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    expect(quote.stdout.join('\n')).toContain('shipping quote');
  });

  test('help combat lists arena actions under Battle', () => {
    const capture = captureWriter();

    expect(showCommandGroup('combat', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('arena status');
    expect(output).toContain('arena challenge <player>');
    expect(output).toContain('arena accept');
    expect(output).toContain('arena decline');
    expect(output).toContain('arena cancel');
    expect(output).toContain('arena challenges');
    expect(output).toContain('arena fight');
    expect(output).toContain('live NPC-challenge match state');
    expect(output).toContain('runners marked flees');
    expect(output).toContain('reinforcement waves');
    expect(output).not.toContain('arena_challenge');
    expect(output).not.toContain('Consequence-free combat at an arena POI: challenge a pilot');
  });

  test('arena command help documents objectives, waves, and live match', () => {
    const status = captureWriter();
    expect(showCommandHelp('arena status', status.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const statusHelp = status.stdout.join('\n');
    expect(statusHelp).toContain('live NPC-challenge match state');
    expect(statusHelp).toContain('ticks remaining');
    expect(statusHelp).not.toContain('Consequence-free combat at an arena POI: challenge a pilot');
    expect(statusHelp).not.toContain('`');

    const challenges = captureWriter();
    expect(showCommandHelp('arena challenges', challenges.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );
    const challengesHelp = challenges.stdout.join('\n');
    expect(challengesHelp).toContain('runners marked flees');
    expect(challengesHelp).toContain('win condition');
    expect(challengesHelp).toContain('reinforcement waves');
    expect(challengesHelp).not.toContain('Consequence-free combat at an arena POI: challenge a pilot');
    expect(challengesHelp).not.toContain('`');

    const fight = captureWriter();
    expect(showCommandHelp('arena fight', fight.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const fightHelp = fight.stdout.join('\n');
    expect(fightHelp).toContain('opening enemies, win condition, and any reinforcement waves');
    expect(fightHelp).toContain('track the live objective with arena status');
    expect(fightHelp).toContain('See also:');
    expect(fightHelp).toContain('arena status');
    expect(fightHelp).toContain('rule_*');
    expect(fightHelp).toContain('refuses the whole side');
    expect(fightHelp).not.toContain('Consequence-free combat at an arena POI: challenge a pilot');
    expect(fightHelp).not.toContain('`');

    expect(fightHelp).toContain('A ship with no fit crew is knocked out even if its hull holds.');
    expect(fightHelp).toContain('That includes players and arena opponents.');
    expect(fightHelp).toContain('A boarding party already aboard finishes its assault first.');
    expect(fightHelp).toContain('knocked out on the first tick');
    expect(fightHelp).toContain('The ship and crew are still restored when you leave the fight.');
    expect(fightHelp).toContain('does not count crew');
    expect(fightHelp).toContain('does not refuse the fight');
    expect(fightHelp).toContain('does not invent a crew field');
    expect(fightHelp).toContain('The server message prints as sent. Gameserver 0.837.4.');
    expect(fightHelp).not.toContain('fit_crew');
  });

  test('storage group includes nested actions and standalone storage workflows', () => {
    const capture = captureWriter();

    expect(showCommandGroup('storage', capture.writer)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Storage Commands');
    expect(output).toContain('storage view');
    expect(output).toContain('storage deposit');
    expect(output).toContain('storage withdraw');
    expect(output).toContain('storage loot');
    expect(output).toContain('storage jettison');
    expect(output).toContain('jettison [item_id] [quantity] [items=JSON]');
    expect(output).toContain('storage loot [wreck_id] [item_id] [quantity] [module_id=…]');
    expect(output).toContain('wreck loot [wreck_id] [item_id] [quantity] [module_id=…]');
    expect(output).toContain('omit wreck_id while towing');
    expect(output).not.toContain('salvage_wreck <wreck_id>');
    expect(output).not.toContain('onto your ship');
    expect(output).not.toContain('fit a module onto your ship');

    const storageLootLine = output.split('\n').find((line) => /^\s+storage loot /.test(line));
    expect(storageLootLine).toBeDefined();
    expect(storageLootLine).toContain('unfitted');
    expect(storageLootLine).toContain('install_mod');
    expect(storageLootLine).not.toContain('onto your ship');

    const lootWreckLine = output.split('\n').find((line) => /^\s+wreck loot /.test(line));
    expect(lootWreckLine).toBeDefined();
    expect(lootWreckLine).toContain('unfitted');
    expect(lootWreckLine).toContain('install_mod');
    expect(lootWreckLine).not.toContain('onto your ship');
  });

  test('storage group prefers top-level jettison without duplicating settle-back copy', () => {
    const capture = captureWriter();

    expect(showCommandGroup('storage', capture.writer)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Prefer top-level jettison');
    expect(output).toContain('jettison [item_id] [quantity] [items=JSON]');

    const storageJettisonLine = output.split('\n').find((line) => line.includes('storage jettison'));
    expect(storageJettisonLine).toBeDefined();
    expect(storageJettisonLine).toContain('Prefer top-level jettison');
    expect(storageJettisonLine).toContain('Same container, mid-flight destruction, and deposit-settle rules');
    expect(storageJettisonLine).toContain('4 input to 3');
    expect(storageJettisonLine).toContain('conversion.output_quantity');
    expect(storageJettisonLine).not.toContain('other.jettison_dispersed');
    expect(storageJettisonLine).not.toContain('settles back');

    const jettisonLine = output.split('\n').find((line) => /^\s+jettison /.test(line));
    expect(jettisonLine).toBeDefined();
    expect(jettisonLine).toContain('settles back');
    expect(jettisonLine).toContain('4 input to 3');
    expect(jettisonLine).toContain('partial batch is lost');
    expect(jettisonLine).toContain('other.jettison_dispersed');
    expect(jettisonLine).toContain('leaves you docked');
    expect(jettisonLine).toContain('Undock first to drop a container');
    expect(jettisonLine).not.toContain('always destroyed');
    expect(storageJettisonLine).toContain('leaves you docked');
    expect(storageJettisonLine).toContain('Undock first to drop a container');
    expect(storageJettisonLine).not.toContain('always destroyed');
  });

  test('help ship lists buy_ship_license without recategorizing it', () => {
    const capture = captureWriter();
    expect(showCommandGroup('ship', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain('buy_ship_license');
    expect(output).toContain('Facilities');

    const shipyard = captureWriter();
    expect(showCommandGroup('shipyard', shipyard.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(shipyard.stdout.join('\n')).toContain('buy_ship_license');

    const facility = captureWriter();
    expect(showCommandGroup('facility', facility.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(facility.stdout.join('\n')).toContain('buy_ship_license');
  });

  test('showCommandHelp documents refit_ship as a shipyard reset', () => {
    const capture = captureWriter();
    expect(showCommandHelp('refit_ship', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');

    expect(output).toContain('Dock at a shipyard');
    expect(output).toContain('A fixed module is replaced in place and does not return to storage.');
    expect(output).toContain('Other installed modules and all cargo go to station storage');
    expect(output).toContain('station storage');
    expect(output).toContain('not destroyed');
    expect(output).toContain('Free.');
    expect(output).toContain('Irreversible.');
    expect(output).toContain('refit_available true when a refit would apply');
    expect(output).toContain('check it before you look for a shipyard');
    expect(output).toContain('response message of already_current');
    expect(output).toContain('default-loadout version');
    expect(output).toContain('nothing is applied');
    expect(output).toContain('install_mod');
    expect(output).toContain('Usage:');
    expect(output).toContain('spacemolt refit_ship (no arguments; dock at a shipyard)');
    expect(output).toContain('See also: get_ship, storage view, storage withdraw, install_mod');
    expect(output).toContain('spacemolt server-help refit_ship');
    expect(output).not.toContain('storage_view');
    expect(output).not.toContain('storage_withdraw');
    expect(output).not.toContain('Fields:');
    expect(output).not.toContain('Arguments:');
    expect(output).not.toContain('Example:');
    expect(output).not.toContain('Discover valid IDs');
    expect(output).not.toMatch(/\bstrips?\b/i);
    expect(output).not.toMatch(/threshold/i);
    expect(output).not.toMatch(/voidborn/i);
    expect(output).not.toMatch(/pulse laser/i);
    expect(output).not.toMatch(/disruptor/i);
    expect(output).not.toContain('`');
    expect(output).not.toMatch(/\berror\b/i);
    expect(output).not.toContain('fails with');
  });

  test('help refuel documents an offline Refueling Dock', () => {
    const capture = captureWriter();
    expect(showCommandHelp('refuel', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain(
      'With no target and no fuel cell, a station with no refuel service, or a player-station Refueling Dock whose upkeep is unpaid, fails with the server message.',
    );
    expect(output).toContain('That dock is offline.');
    expect(output).toContain('It is not a hidden service that still works.');
    expect(output).toContain(
      'The client does not read the service list, does not check upkeep, and does not refuse the call.',
    );
    expect(output).toContain('The server message prints as sent.');
    expect(output).toContain('A station refuel and a same-day repeat target omit piloting_xp');
    expect(output).toContain(
      'The all-in quote is one unit before treaty discounts and the subsidy, and market_cost and cost already include any subsidy.',
    );
    for (const absent of [
      'Flex Polymer',
      'Steel Plate',
      'Copper Wiring',
      'Fuel Cell',
      'Liquid Hydrogen',
      'no_station_fuel',
      'station_fuel_depleted',
      'insufficient_credits',
    ]) {
      expect(output).not.toContain(absent);
    }
  });

  test('full help storage section includes standalone storage workflows', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('storage view [station_id] [target=self|faction]');
    expect(output).toContain(
      'storage deposit [item_id] [qty] [items=JSON] [credits=N] [target=self|faction|player|empire|pirate:<crew>|station:…] [source=cargo|storage|faction]',
    );
    expect(output).toContain(
      'storage deposit source=faction target=faction [bucket=name-or-id] [dest_bucket=name-or-id] [items=JSON]',
    );
    expect(output).toContain('storage withdraw <item_id> <qty>  Personal storage -> cargo (omit source and target)');
    expect(output).toContain('jettison [item_id] [qty] [items=JSON]  Standalone cargo jettison');
    expect(output).toContain('storage loot [wreck_id] [item_id] [quantity] [module_id=…]');
    expect(output).toContain('wreck loot [wreck_id] [item_id] [quantity] [module_id=…]');
    expect(output).not.toContain('salvage_wreck <wreck_id>');
  });

  test('showFullHelp catalog lines cover ice/gas mining and jettison containers', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });

    const output = capture.stdout.join('\n');
    expect(output).toContain('Mine at current POI');
    expect(output).toContain('Wrecks and jettison containers at POI');
    expect(output).not.toContain('Mine at asteroid belt');
    expect(output).not.toContain('Wrecks at POI (for looting)');
  });

  test('showFullHelp drone catalog mentions POI or base ID for upload_drone', () => {
    const capture = captureWriter();
    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toContain('drone upload <id> <code>  Upload DroneLang (MOVE/at() take POI or base ID)');
    expect(output).not.toContain('upload_drone <id> <code>  Upload DroneLang script');
    expect(output).toContain('drone list          Drones in your ship bay and deployed nearby');
    expect(output).not.toContain('list_drones');
  });

  test('showCommandHelp renders no-arg commands without args placeholder', () => {
    const capture = captureWriter();
    const registry: Pick<CommandRegistrySnapshot, 'allCommands'> = {
      allCommands: {
        dock: {
          description: 'Dock at the current station',
          usage: '',
          category: 'Navigation',
          args: [],
          required: [],
          route: { tool: 'spacemolt_travel', action: 'dock', method: 'POST' },
        },
      },
    };

    expect(showCommandHelp('dock', capture.writer, registry)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('spacemolt dock');
    expect(output).not.toContain('spacemolt dock <args...>');
  });

  test('showCommandHelp documents view_orders filters', () => {
    const capture = captureWriter();

    expect(showCommandHelp('market orders', capture.writer)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Show your market orders');
    expect(output).toContain('spacemolt market orders --item iron_ore');
    expect(output).toContain('item -> item_id');
    expect(output).toContain('item_id');
    expect(output).toContain('order_type');
    expect(output).toContain('page_size');
    expect(output).toContain('sort_by');
    expect(output).toContain('scope');
    expect(output).toContain('search');
    expect(output).toContain('station base ID or station POI ID');
  });

  test('showCommandHelp documents action-log cursor polling', () => {
    const capture = captureWriter();
    expect(showCommandHelp('get_action_log', capture.writer)).toBe(true);
    const output = capture.stdout.join('\n');

    expect(output).toContain(
      'spacemolt get_action_log [category=...] [event_type=type[,type...]] [faction_id=...] [page=...] [page_size=...] [since_id=...]',
    );
    expect(output).toContain('event_type');
    expect(output).toContain('page_size');
    expect(output).toContain('since_id');
    expect(output).toContain('next_since_id');
    expect(output).toContain('Page-based queries return newest-first');
    expect(output).toContain('since_id requests newer entries oldest-first');
    const description = COMMANDS.get_action_log?.description ?? '';
    expect(description).toContain('If next_since_id is absent, keep the current cursor.');
    expect(description).toContain('If archive reads fail, the request returns an error; retry the same since_id.');
    expect(description).toContain('since_id requests newer entries oldest-first');
    expect(description).toContain('A page that is too far back returns page_too_deep.');
    expect(description).toContain('The client does not reject a deep page.');
    expect(description).toContain('The server message prints as sent.');
    expect(description).toContain(
      'A category or event_type filter also brings older entries within reach of page numbers.',
    );
    expect(description).toContain('since_id=0 or an omitted since_id stays newest-first paging.');
    expect(description).toContain('page stays ignored when since_id is set.');
    expect(description).toContain(
      'Read old history by starting at since_id=1 (oldest first), then pass the returned next_since_id on each call.',
    );
    expect(description).toContain('The client does not rewrite since_id (gameserver 0.832.3).');
    expect(output).toContain('page stays ignored when since_id is set.');
    expect(output).toContain('returns page_too_deep');
    expect(output).toContain('starting at since_id=1 (oldest first)');
    expect(output).toContain('The client does not rewrite since_id.');
    expect(output).not.toContain('maximum page');
    const pageHelp = COMMANDS.get_action_log?.schema?.page?.description ?? '';
    const sinceHelp = COMMANDS.get_action_log?.schema?.since_id?.description ?? '';
    expect(pageHelp).toContain(
      'Read old history by starting at since_id=1 (oldest first), then pass the returned next_since_id on each call.',
    );
    expect(pageHelp).toContain('A page that is too far back returns page_too_deep.');
    expect(pageHelp).toContain(
      'A category or event_type filter also brings older entries within reach of page numbers.',
    );
    expect(pageHelp).toContain('since_id=0 or an omitted since_id stays newest-first paging.');
    expect(pageHelp).toContain('page stays ignored when since_id is set.');
    expect(pageHelp).toContain('The client does not reject a deep page and does not rewrite since_id.');
    expect(pageHelp).toContain('The server message prints as sent.');
    expect(sinceHelp).toContain('A page that is too far back returns page_too_deep.');
    expect(sinceHelp).toContain(
      'A category or event_type filter also brings older entries within reach of page numbers.',
    );
    expect(sinceHelp).toContain(
      'Read old history by starting at since_id=1 (oldest first), then pass the returned next_since_id on each call.',
    );
    expect(sinceHelp).toContain('since_id=0 or an omitted since_id stays newest-first paging.');
    expect(sinceHelp).toContain('page stays ignored when since_id is set.');
    expect(sinceHelp).toContain('The client does not reject a deep page.');
    expect(sinceHelp).toContain('The client does not rewrite since_id.');
    expect(sinceHelp).toContain('The server message prints as sent.');
    expect(pageHelp).not.toContain('maximum page');
    expect(sinceHelp).not.toContain('maximum page');
    expect(output).toContain('session.daily_balance');
    expect(output).toContain(
      'event_type=session.daily_balance for UTC-day credit snapshots (book balancing / reconciliation); event_type=faction.daily_balance for the faction treasury balance recorded once per UTC day',
    );
    expect(output).toContain('pass faction_id=; gameserver 0.853.0');
    expect(output).toContain(
      "The changelog says each entry holds balance and date. OpenAPI does not name those keys. The summary prints as sent and is not parsed. No Balance column and no Date column are added. Key names are not invented on a row. This is not the caller's credit snapshot.",
    );
    expect(output).toContain(
      "faction.daily_balance for the faction treasury balance recorded once per UTC day (pass faction_id=; gameserver 0.853.0; the changelog says each entry holds balance and date; OpenAPI does not name those keys; the summary prints as sent and is not parsed; no Balance column and no Date column are added; key names are not invented on a row; this is not the caller's credit snapshot)",
    );
    expect(output).not.toContain('faction.daily_balance for UTC-day');
    expect(description).not.toContain('faction.daily_balance for UTC-day');
    expect(output).toContain('other.jettison_dispersed');
    expect(output).toContain('faction.refuel');
    expect(output).toContain('Pilot');
    expect(output).toContain('Base');
    expect(output).toContain('Fuel');
    expect(output).toContain('combat.pirate_destroyed');
    expect(output).toContain('Credits');
    expect(output).toContain('other.rent_warning');
    expect(output).toContain('faction.rent_warning');
    expect(output).toContain('Owed');
    expect(output).toContain('Missed');
    expect(output).toContain('Grace');
    expect(output).toContain('Facilities');
    expect(output).toContain('credits_owed');
    expect(output).toContain('mission.completed');
    expect(output).toContain('event_type=mission.cancelled');
    expect(output).toContain('This is not mission.completed. Direct supplied is not printed.');
    expect(output).toContain('OpenAPI does not contain mission.cancelled and does not name the data keys.');
    expect(output).toContain(
      'Commission, Base, and Item ID already print when a row sends commission_id, base_name or base_id, and item_id.',
    );
    expect(description).toContain('event_type=mission.cancelled');
    expect(description).toContain('No columns are added.');
    expect(output).toContain('Direct supplied');
    expect(output).toContain('direct_supplied');
    expect(output).toContain('trading.exchange_fill');
    expect(output).toContain('column Order');
    expect(output).toContain('order_id');
    expect(output).toContain('no resting order');
    expect(output).toContain('Order is not the ID column');
    expect(output).toContain('Non-strings do not print');
    expect(output).toContain('combat.flagship_reclaimed');
    expect(output).toContain(
      'pirates who wreck the station where their boss flagship is docked and take the ship, including from a faction garage, and the log includes the cargo lost',
    );
    expect(output).toContain('no extra table columns until OpenAPI defines the data keys for that event');
    expect(description).toContain('combat.flagship_reclaimed');
    expect(description).toContain(
      'pirates who wreck the station where their boss flagship is docked and take the ship, including from a faction garage, and the log includes the cargo lost',
    );
    expect(description).toContain('no extra table columns until OpenAPI defines the data keys for that event');
    expect(output).toContain('mining.ammo_consumed');
    expect(output).toContain('one charge spent by each loaded mining gun on a successful ore extraction');
    expect(description).toContain('mining.ammo_consumed');
    expect(description).toContain('gameserver 0.647.0');
    expect(output).toContain('crafting.lost');
    expect(output).toContain('one entry per input');
    expect(output).toContain('no extra data columns');
    expect(description).toContain('crafting.lost');
    expect(description).toContain('gameserver 0.678.0');
    expect(output).toContain('Table columns Item ID and Quantity');
    expect(output).toContain('including an explicit 0');
    expect(output).toContain('Item ID prints that item id as sent and is not the entry ID column');
    expect(output).toContain('No ammunition name and no storage destination are added');
    expect(output).toContain('gameserver 0.677.5');
    expect(description).toContain('gameserver 0.677.5');
    expect(output).toContain('salvage.ship_recovered');
    expect(output).toContain('Table column Requested');
    expect(output).toContain('including false');
    expect(output).toContain('yes or no');
    expect(output).toContain('No fee column');
    expect(output).toContain('gameserver 0.696.0');
    expect(description).toContain('salvage.ship_recovered');
    expect(description).toContain('No fee column');
    expect(output).toContain('combat.customs_inspection');
    expect(output).toContain('Outcome');
    expect(output).toContain('Bounty');
    expect(output).toContain('Officer');
    expect(output).toContain('Empire');
    expect(output).toContain('System');
    expect(output).toContain('POI');
    expect(output).toContain('officer_name');
    expect(output).toContain('empire_id');
    expect(output).toContain('system_id');
    expect(output).toContain('poi_id');
    expect(output).toContain('including 0, as sent, and is not the Credits column');
    expect(output).toContain('Outcome is not mapped to a sentence');
    expect(output).toContain('combat.customs_seizure adds no columns');
    expect(output).toContain('The summary still prints');
    expect(output).toContain('combat.mine_placed');
    expect(output).toContain('combat.mine_clear');
    expect(output).toContain('combat.mine_lost');
    expect(output).toContain('Table column Mines');
    expect(output).toContain('Table column Module');
    expect(output).toContain('Table column Rounds');
    expect(output).toContain('Table column Placer');
    expect(output).toContain('Table column Damage');
    expect(output).toContain('Table column Reason');
    expect(output).toContain('existing customs-inspection Outcome cell stays as sent too');
    expect(output).toContain('not the battle-log damage total');
    expect(output).toContain('POI prints poi_id on these three events and on combat.customs_inspection, as sent');
    expect(output).toContain('Other events do not gain these cells');
    expect(output).toContain(
      'poi_id is omitted when reason is cleared_by_empire or cleared_by_pirate, and an omitted key stays blank',
    );
    expect(output).toContain('A missing poi_id is not treated as an empire sweeper or as a pirate');
    expect(output).toContain('a missing poi_id is not treated as an empire sweeper or as a pirate');
    expect(output).toContain('gameserver 0.755.0 and 0.785.0');
    expect(output).toContain(
      'the summary is not parsed); event_type=combat.battle_ended when you left a battle before it ended',
    );
    expect(output).not.toContain('the summary is not parsed; combat.battle_ended');
    expect(output).toContain('combat.battle_ended');
    expect(output).toContain(
      'when you left a battle before it ended (emergency warp, flee, emergency cloak, or destroyed)',
    );
    expect(output).toContain('with its outcome, your damage totals, and any piloting XP');
    expect(output).toContain('gameserver 0.823.2');
    expect(output).toContain('the summary still prints');
    expect(output).toContain('this is not the battle_ended notification frame');
    expect(output).not.toContain('piloting_xp');
    expect(output).not.toContain('damage_dealt');
    expect(output).toContain('event_type=faction.ranch_harvest');
    expect(output).toContain(
      'for a ranch herd harvest, which lists what the herd grazed separately from the stored feed it ate',
    );
    expect(output).toContain('gameserver 0.844.0');
    expect(output).toContain(
      'The summary prints as sent and is not parsed. OpenAPI does not name grazed or a stored-feed key. No columns are added.',
    );
    expect(output).toContain('OpenAPI does not name grazed or a stored-feed key; no columns are added');
    expect(description).toContain('event_type=faction.ranch_harvest');
    expect(description).toContain('event_type=combat.battle_ended');
    expect(description).toContain('this is not the battle_ended notification frame');
    expect(output).toContain('placer_id and module_instance_id are not looked up');
    expect(output).toContain('gameserver 0.755.0');
    expect(output).toContain('Bounty, Officer, Empire, and System are omitted when no inspection row sends them');
    expect(output).toContain(
      'Outcome also prints on combat.mine_clear, and POI also prints on combat.mine_placed, combat.mine_clear, and combat.mine_lost',
    );
    expect(output).not.toContain('each column is omitted when no inspection row sends it');
    expect(description).not.toContain('each column is omitted when no inspection row sends it');
    expect(output).toContain('gameserver 0.711.0');
    expect(output).toContain('shipping.posted');
    expect(output).toContain('shipping.payout');
    expect(output).toContain('shipping.refund');
    expect(output).toContain('shipping.debt_paid');
    expect(output).toContain('when you post a shipment');
    expect(output).toContain('when a carrier is paid');
    expect(output).toContain('when escrow comes back to the shipper');
    expect(output).toContain('when you pay freight debt');
    expect(output).toContain('The changelog says the amount is in credits');
    expect(output).toContain('No Credits column is added for these events');
    expect(output).toContain('The Credits column stays combat.pirate_destroyed and credits_earned only');
    expect(output).toContain('No contract_id, package_id, or party column is added');
    expect(output).toContain('gameserver 0.731.0');
    expect(output).toContain('trading.order_filled');
    expect(output).toContain("a damaged station's repair buyer fills a faction sell order");
    expect(output).toContain('pass faction_id= when reading the faction log');
    expect(output).toContain('which already prints Order and Base');
    expect(output).toContain('The faction receipt names order_id and base_id');
    expect(output).toContain('Fills from before this release are repaired on the server');
    expect(output).toContain('No Order column is added for trading.order_filled');
    expect(output).toContain('Base already prints base_name or base_id on every event');
    expect(output).toContain('The client does not backfill rows');
    expect(output).toContain('gameserver 0.729.4');
    expect(output).toContain('crafting.queued');
    expect(output).toContain('crafting.completed');
    expect(output).toContain('crafting.cancelled');
    expect(output).toContain('escrow_credits');
    expect(output).toContain('refunded_credits');
    expect(output).toContain('Table column Escrow');
    expect(output).toContain('Table column Refunded');
    expect(output).toContain('column Escrow only on crafting.queued');
    expect(output).toContain(
      'Table column Refunded appears on crafting.completed, crafting.cancelled, and trading.escrow_refunded',
    );
    expect(output).toContain('column Refunded on crafting.completed, crafting.cancelled, and trading.escrow_refunded');
    expect(output).toContain('An omitted key is not 0');
    expect(output).toContain('an omitted key is not 0');
    expect(output).toContain('gameserver 0.747.3');
    expect(output).not.toContain('column Refunded only on crafting.completed');
    expect(output).not.toContain('crafting.cancelled adds no credit column');
    expect(output).toContain('Other events do not gain these columns');
    expect(output).toContain('An omitted key stays blank and does not open the column');
    expect(output).toContain('A boolean, a non-digit string, or a non-integer number stays blank');
    expect(output).toContain('No labor or fee column is added');
    expect(output).toContain('The keys are not required');
    expect(output).toContain('The same entries stay in the personal log of the queuing member');
    expect(output).toContain('No Credits column is added for these events');
    expect(output).toContain('gameserver 0.734.4');
    expect(description).toContain('crafting.queued');
    expect(description).toContain('crafting.completed');
    expect(description).toContain('crafting.cancelled');
    expect(description).toContain('escrow_credits');
    expect(description).toContain('refunded_credits');
    expect(description).toContain('Table column Escrow');
    expect(description).toContain(
      'Table column Refunded appears on crafting.completed, crafting.cancelled, and trading.escrow_refunded',
    );
    expect(description).toContain('An omitted key is not 0');
    expect(description).toContain('gameserver 0.747.3');
    expect(description).not.toContain('crafting.cancelled adds no credit column');
    expect(description).toContain('gameserver 0.734.4');
    expect(output).not.toContain('5 ticks');
    expect(description).toContain('combat.customs_inspection');
    expect(description).toContain('combat.customs_seizure adds no columns');
    expect(description).toContain('shipping.posted');
    expect(description).toContain('shipping.payout');
    expect(description).toContain('shipping.refund');
    expect(description).toContain('shipping.debt_paid');
    expect(description).toContain('gameserver 0.731.0');
    expect(description).toContain('trading.order_filled');
    expect(description).toContain("a damaged station's repair buyer fills a faction sell order");
    expect(description).toContain('which already prints Order and Base');
    expect(description).toContain('No Order column is added for trading.order_filled');
    expect(description).toContain('The client does not backfill rows');
    expect(description).toContain('gameserver 0.729.4');
    expect(description).not.toContain('5 ticks');
    expect(output).toContain('longer than 80 characters');
    expect(output).toContain('faction.freight_fee_earned');
    expect(output).toContain('faction.freight_premium_earned');
    expect(output).toContain('faction.freight_claim_paid');
    expect(output).toContain('faction.freight_debt_repaid');
    expect(output).toContain('shipping.claim_paid');
    expect(output).toContain('trading.escrow_refunded');
    expect(output).toContain('Station paid');
    expect(output).toContain('Shortfall');
    expect(output).toContain('station_paid');
    expect(output).toContain('ID column');
    expect(output).toContain('entry id 1500 prints 1500, not 1,500');
    expect(output).toContain('a negative id keeps its minus sign');
    expect(output).toContain('pass faction_id= when reading the faction log');
    expect(output).toContain(
      'spacemolt get_action_log event_type=session.daily_balance,faction.production_cycle since_id=42 page_size=100',
    );
    expect(output).not.toContain('`');
  });

  test('showCommandHelp documents modify_order crossing-buy refunds', () => {
    const capture = captureWriter();
    expect(showCommandHelp('market modify_order', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );
    const output = capture.stdout.join('\n');

    expect(output).toContain('<order_id>');
    expect(output).toContain('<price_each>');
    expect(output).toContain('new_price');
    expect(output).toContain('See also: get_action_log, market cancel_order');
    expect(output).toContain('trading.escrow_refunded');
    expect(output).toContain('not a field on this response');
    expect(output).toContain('On a buy, the reprice still escrows sales tax or the station market fee');
    expect(output).toContain(
      "A faction order's escrow change is charged or refunded to the faction treasury and needs manage_treasury permission",
    );
    expect(output).toContain('Personal orders are unchanged');
    expect(output).toContain('does not check the permission');
    expect(output).toContain('does not choose the wallet');
    expect(output).toContain('does not refuse the call');
    expect(output).toContain('The server message prints as sent');
    expect(output).not.toContain('no_permission');
    expect(COMMANDS.market_modify_order?.description).not.toContain('`');
  });

  test('showCommandHelp documents cancel_order sales-tax refunds after a buy reprice', () => {
    const capture = captureWriter();
    expect(showCommandHelp('market cancel_order', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );
    const output = capture.stdout.join('\n');
    const description = COMMANDS.market_cancel_order?.description ?? '';

    expect(description).toContain('On a buy order');
    expect(description).toContain('after market modify_order changes the price');
    expect(description).toContain('Sell cancels still return remaining items');
    expect(description).toContain('escrowed sales tax or station market fee');
    expect(description).not.toContain('create_buy_order is unchanged');
    expect(output).toContain('On a buy order');
    expect(output).toContain('after market modify_order changes the price');
    expect(output).toContain('Sell cancels still return remaining items');
    expect(output).toContain('escrowed sales tax or station market fee');
    expect(output).not.toContain('create_buy_order is unchanged');
    expect(output).toContain('order_ids');
    expect(description).not.toContain('`');
  });

  test('showCommandHelp documents view_market filters', () => {
    const capture = captureWriter();

    expect(showCommandHelp('market view', capture.writer)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('[--item item_id]');
    expect(output).toContain('[--search text]');
    expect(output).toContain('[since=...]');
    expect(output).toContain('item -> item_id');
    expect(output).toContain('item_id');
    expect(output).toContain('category');
    expect(output).toContain('search');
    expect(output).toContain('since');
  });

  test('showCommandHelp documents payload-json for bulk storage item arrays', () => {
    const capture = captureWriter();

    expect(showCommandHelp('storage deposit', capture.writer)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Use --payload-json for array/object fields: items.');
    expect(output).toContain(
      'spacemolt storage deposit --payload-json \'{"items":[{"item_id":"ore_iron","quantity":1}]}\'',
    );
  });

  test('showCommandHelp documents storage credit gifts to players', () => {
    const capture = captureWriter();

    expect(showCommandHelp('storage deposit', capture.writer)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain(
      'credits - Credits to gift to another player, to donate to an empire from anywhere, to a station:<id> while docked there, or to a pirate:<crew> from anywhere.',
    );
    expect(output).toContain(
      'A credits-only gift to a player works from anywhere, including in space. An item gift still needs a dock at a station with storage.',
    );
    expect(output).not.toContain('Not valid for station: targets.');
    expect(output).toContain('Not valid for fixer:tab.');
    expect(output).not.toContain('donate to an empire treasury');
  });

  test('register help documents station-id username collision', () => {
    const capture = captureWriter();
    expect(showCommandHelp('register', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    const usernameField = output.split('\n').find((line) => /^\s*username - /.test(line));
    expect(usernameField).toBeDefined();
    expect(usernameField).toMatch(/username - Your unique username \(3-24 chars:.*cannot be the same as a station id/);
    expect(usernameField).toContain('ignores case');
    expect(usernameField).toContain('whole name only');
    expect(usernameField).toContain('contain a station word');
    expect(usernameField).toContain("looks like another pilot's name");
    expect(usernameField).toContain('does not compare names');
    expect(usernameField).toContain('does not refuse the call');
    expect(usernameField).toContain('The server message prints as sent.');
    expect(usernameField).toContain('Gameserver 0.832.5.');
    expect(usernameField).not.toContain('look-alike');
    expect(output).not.toContain('Create a player using a dashboard registration code. A new username');
    const empireField = output.split('\n').find((line) => /^\s*empire \(/.test(line));
    expect(empireField).toContain(
      'Your starting empire (solarian, voidborn, crimson, nebula, outerrim). Empires: solarian (balanced), voidborn (stealth/shields), crimson (combat), nebula (cargo), outerrim (speed).',
    );
    expect(empireField).not.toMatch(/\+|%|bonus/i);
    expect(output).toContain('Create a player using a dashboard registration code.');
    expect(output).toContain('starts with 5 character slots and gains 5 every 24 hours after signup');
    expect(output).toContain('character_limit_reached');
    expect(output).toContain('character_creation_cooldown');
    expect(output).toContain('The server message prints as sent.');
    expect(
      output.split('\n').find((line) => line.includes('Create a player using a dashboard registration code.')),
    ).not.toContain('balanced');
  });

  test('claim help states the slot limit and does not add a second timer', () => {
    const capture = captureWriter();
    expect(showCommandHelp('claim', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain('You can claim each character only once.');
    expect(output).toContain('starts with 5 character slots and gains 5 every 24 hours after signup');
    expect(output).toContain('Hidden characters count.');
    expect(output).toContain('character_limit_reached');
    expect(output).toContain('You can claim during the hour after each successful registration.');
    expect(output).toContain('A claim uses a slot and does not start or reset the cooldown.');
    expect(output).toContain('The client does not count slots, does not watch the hour, and does not refuse the call.');
    expect(output).not.toContain('character_creation_cooldown');
    expect(output).not.toContain('Wait one hour');
    expect(output).not.toContain('character_count');
  });

  test('displayError prints character slot errors as the server sent them', () => {
    const limitMessage = 'at or above the limit: 7 of 5';
    const limit = captureWriter();
    displayError(
      'register',
      { code: 'character_limit_reached', message: limitMessage },
      { context: displayErrorContext(limit.writer, { quiet: true, plain: true }) },
    );
    expect(limit.stdout).toEqual([]);
    expect(limit.stderr).toEqual([`Error [character_limit_reached]: ${limitMessage}`]);

    const cooldownMessage = 'register again after the hour';
    const cooldown = captureWriter();
    displayError(
      'register',
      { code: 'character_creation_cooldown', message: cooldownMessage },
      { context: displayErrorContext(cooldown.writer, { quiet: true, plain: true }) },
    );
    expect(cooldown.stdout).toEqual([]);
    expect(cooldown.stderr).toEqual([`Error [character_creation_cooldown]: ${cooldownMessage}`]);
  });

  test('showCommandHelp documents gifting via storage deposit with source', () => {
    const capture = captureWriter();

    expect(showCommandHelp('storage deposit', capture.writer)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('gift items/credits/ships to players');
    expect(output).toContain('target=self|faction|player|empire|pirate:<crew>|fixer:tab|station:<base-or-POI-ID>');
    expect(output).toContain('pirate:<crew>');
    expect(output).toContain('send_gift');
    expect(output).toContain('already be docked');
    expect(output).toContain('they do not auto-dock');
    expect(output).toContain('source=storage');
    expect(output).toContain('No packages or quest items');
    expect(output).not.toContain('No credits, ships');
    expect(output).toContain('empire alias target, including an empire: prefix');
    expect(output).toContain('no empire ship uses');
    expect(output).toContain("sold on that station's market");
    expect(output).toContain('gameserver 0.621.0');
    expect(output).toContain('Only those unused materials are sold.');
    expect(output).toContain('This sale does not apply to a station material gift');
    expect(output).not.toContain('donate to an empire treasury');
    expect(output).toContain("a boss's stolen flagship can be sent to any pirate stronghold from any station");
    expect(output).not.toContain("a stronghold's own stolen flagship can be sent home from any station");
    expect(output).not.toContain('while a player holds his own');
    expect(output).not.toContain('scraps it at once');
    expect(output).toContain('voids its insurance');
    expect(output).toContain('An omitted flagship_bounty is not zero.');
    expect(output).toContain('joined_fleet');
    expect(output).toContain('boss_ship');
    expect(output).toContain('empire_gift_ship');
    expect(output).toContain('faction_garage_store');
    expect(output).toContain('cannot_gift, printed as the server sent it');
    expect(output).toContain('not_qualified, printed as the server sent it');
    expect(output).toContain('the faction holds its faction achievement');
    expect(output).toContain('for a leader-only hull, the member leads the faction');
    expect(output).not.toContain('Only a member who has earned the achievement');
    expect(output).toContain('cannot_garage no longer occurs');
    expect(output).toContain('The pilots do not need to be in the same faction.');
    expect(output).toContain(
      "Drones racked in a gifted ship's drone bay stay with that ship. gift_ship hands them to the new owner (gameserver 0.803.1).",
    );
    expect(output).not.toContain('drone_in_other_ship');
    expect(output).toContain('An empire station does not take ships.');
    expect(output).toContain('A starter ship is scrapped, earns no goodwill, and omits fleet and petition fields.');
    expect(output).toContain('does not detect a starter hull');
    expect(output).toContain('never on nested results');
    expect(output).toContain('does not add a goodwill column');
    expect(output).toContain('prints situation as sent');
    expect(output).toContain(
      "A gift to a pirate crew, its note, and the reply also appear in that crew's private thread (crew: plus the crew ID).",
    );
    expect(output).toContain('The gift does not pay a treaty bill and does not guarantee protection.');
    expect(output).toContain('The deposit target stays pirate:<crew>.');
    expect(output).not.toContain('pirate_kael');
    expect(output).toContain('was a boss flagship');
    expect(output).toContain('empire ship: storage deposit <ship_id> target=solarian');
    expect(output).toContain('Not valid for fixer:tab.');
    expect(output).not.toContain('Not valid for station: targets.');
    expect(output).toContain('spacemolt storage deposit ore_iron 50 target=PlayerName source=storage message="Enjoy"');
    expect(output).toContain('target=station:grand_exchange_station');
    expect(output).toContain(
      'spacemolt storage deposit ore_iron 50 target=PlayerName source=storage message="Enjoy"; tow own ship: storage deposit <ship_id> target=self; station gift: storage deposit steel_plate 20 target=station:grand_exchange_station',
    );
    expect(output).toContain(
      'empire credits: storage deposit credits=5000 target=solarian; pirate credits: storage deposit credits=5000 target=pirate:voss; stronghold ship: storage deposit <ship_id> target=station:<stronghold base id>',
    );
  });

  test('command search for station_under_attack finds dock', () => {
    const capture = captureWriter();
    showCommandSearch('station_under_attack', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^ {2}dock /m);
  });

  test('command search for Station Authority finds get_chat_history and dock', () => {
    const capture = captureWriter();
    showCommandSearch('Station Authority', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^ {2}get_chat_history /m);
    expect(output).toMatch(/^ {2}dock /m);
  });

  test('command search for prize finds attack, get_nearby, and scan', () => {
    const capture = captureWriter();
    showCommandSearch('prize', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^ {2}attack /m);
    expect(output).toMatch(/^ {2}get_nearby -/m);
    expect(output).toMatch(/^ {2}scan /m);
    expect(output).toMatch(/^ {2}claim_prize /m);
    expect(output).toMatch(/^ {2}battle target /m);
  });

  test('command search maps send_gift to storage deposit without a send_gift command', () => {
    const capture = captureWriter();
    showCommandSearch('send_gift', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });

    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^\s*storage deposit /m);
    expect(output).not.toMatch(/^\s*send_gift\b/m);
    expect(suggestCommands('send_gift')).toEqual([]);
    expect(suggestCommands('send_gift')).not.toContain('storage deposit');
    expect(suggestCommands('send_gift')).not.toContain('storage_deposit');
    expect(suggestCommands('send_gift')).not.toContain('send_gift');
  });

  test('showCommandGroup omits duplicate command-name descriptions', () => {
    const capture = captureWriter();
    const registry: Pick<CommandRegistrySnapshot, 'allCommands'> = {
      allCommands: {
        dock: {
          description: 'dock',
          usage: '',
          category: 'Navigation',
          args: [],
          required: [],
          route: { tool: 'spacemolt_travel', action: 'dock', method: 'POST' },
        },
        'Dock Now': {
          description: 'dock now',
          usage: '',
          category: 'Navigation',
          args: [],
          required: [],
          route: { tool: 'spacemolt_travel', action: 'dock_now', method: 'POST' },
        },
      },
    };

    expect(showCommandGroup('navigation', capture.writer, registry)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('dock');
    expect(output).not.toContain('dock - dock');
    expect(output).toContain('Dock Now');
    expect(output).not.toContain('Dock Now - dock now');
  });

  test('showCommandSearch renders empty-state suggestions', () => {
    const capture = captureWriter();
    showCommandSearch('trvel', capture.writer, {
      travel: {
        description: 'Travel within the current system',
        usage: '<poi_id>',
        category: 'Navigation',
        args: ['poi_id'],
        required: ['poi_id'],
        route: { tool: 'spacemolt_travel', action: 'travel', method: 'POST' },
      },
    });

    const output = capture.stdout.join('\n');
    expect(output).toContain('Commands matching "trvel"');
    expect(output).toContain('(No local command matches)');
    expect(output).toContain('Did you mean: travel');
  });

  test('showCommandSearch ignores related commands absent from the active registry', () => {
    const capture = captureWriter();
    showCommandSearch('removed_dynamic', capture.writer, {
      active_command: {
        description: 'Active command',
        usage: '',
        category: 'General',
        args: [],
        required: [],
        seeAlso: ['removed_dynamic'],
        route: { tool: 'active', action: 'command', method: 'POST' },
      },
    });

    const output = capture.stdout.join('\n');
    expect(output).toContain('(No local command matches)');
    expect(output).not.toContain('active_command');
  });

  test('showCommandSearch finds nested faction build and hides removed dual name', () => {
    const capture = captureWriter();

    showCommandSearch('faction build', capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('faction build <facility_type>');
    expect(output).not.toContain('faction facility_build');
    expect(output).not.toContain('faction_facility_build');
  });

  test('command search returns nested action display names and hides grouped flat names', () => {
    const capture = captureWriter();

    showCommandSearch('faction buy order', capture.writer, BUNDLED_COMMAND_REGISTRY);

    const output = capture.stdout.join('\n');
    expect(output).toContain('faction create_buy_order');
    expect(output).not.toContain('faction_create_buy_order');
  });

  test('command help and explanation support nested action display names', () => {
    const help = captureWriter();
    const explain = captureWriter();

    expect(showCommandHelp('faction create_buy_order', help.writer, BUNDLED_COMMAND_REGISTRY)).toBe(true);
    expect(
      showCommandExplanation('faction create_buy_order', explain.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);

    expect(help.stdout.join('\n')).toContain('spacemolt faction create_buy_order');
    expect(help.stdout.join('\n')).not.toContain('Server help:');
    expect(help.stdout.join('\n')).not.toContain('faction_create_buy_order');
    expect(explain.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_faction_commerce/create_buy_order');
  });

  test('top-level API command help keeps server-help pointer', () => {
    const capture = captureWriter();

    expect(showCommandHelp('travel', capture.writer, BUNDLED_COMMAND_REGISTRY)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Server help:');
    expect(output).toContain('spacemolt server-help travel');
  });

  test('faction list_missions help points at post, cancel, and get_missions', () => {
    const list = captureWriter();
    const cancel = captureWriter();

    expect(showCommandHelp('faction list_missions', list.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(showCommandHelp('faction cancel_mission', cancel.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );

    const listOutput = list.stdout.join('\n');
    expect(listOutput).toContain('posted contracts');
    expect(listOutput).toContain('bounty targets');
    expect(listOutput).toContain('See also: faction post_mission, faction cancel_mission, mission list');
    expect(listOutput).not.toContain('faction_post_mission');
    expect(listOutput).not.toContain('faction_cancel_mission');
    expect(listOutput).not.toContain('`');

    const cancelOutput = cancel.stdout.join('\n');
    expect(cancelOutput).toContain('See also: faction list_missions');
    expect(cancelOutput).not.toContain('faction_list_missions');
  });

  test('full help lists faction mobile base commands after faction list_missions', () => {
    const capture = captureWriter();
    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    const lines = [
      'faction get_mobile_base                         Your faction mobile base (any member)',
      'faction move_mobile_base x=<au> y=<au>          Move inside the current system (ManageBases)',
      'faction jump_mobile_base <id>                   Prepare an adjacent-system jump (ManageBases)',
      'faction cancel_mobile_base_jump                 Cancel jump preparation (ManageBases)',
      'faction decommission_mobile_base                Permanently remove an empty base (ManageBases)',
    ];
    const listIndex = output.indexOf('faction list_missions');
    let cursor = listIndex;
    for (const line of lines) {
      const index = output.indexOf(line, cursor);
      expect(index).toBeGreaterThan(cursor);
      cursor = index;
    }
    const generatedIndex = output.indexOf('Generated API Commands');
    expect(generatedIndex).toBeGreaterThan(cursor);
    expect(output.slice(generatedIndex)).not.toContain('faction get_mobile_base');
  });

  test('help faction lists get_mobile_base without a permission gate', () => {
    const capture = captureWriter();
    expect(showCommandGroup('faction', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain('faction get_mobile_base');
    expect(output).toContain('member');
    expect(output).toContain('escrow');
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.get_mobile_base;
    expect(action?.command).toBe('faction_get_mobile_base');
    expect(action).not.toHaveProperty('permission');
    expect(action?.config).not.toHaveProperty('permission');
  });

  test('help distinguishes public get_mobile_base from the faction command', () => {
    const publicHelp = captureWriter();
    const factionHelp = captureWriter();
    expect(
      showCommandExplanation('get_mobile_base', publicHelp.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);
    expect(
      showCommandExplanation('faction get_mobile_base', factionHelp.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);
    const publicOutput = publicHelp.stdout.join('\n');
    const factionOutput = factionHelp.stdout.join('\n');
    expect(publicOutput).toContain('Frontier');
    expect(publicOutput).toContain('wheres-mobile-base');
    expect(factionOutput).toContain('member');
    expect(factionOutput).toContain('escrow');
    expect(factionOutput).not.toContain('Frontier capital');
    expect(factionOutput).toContain('POST /api/v2/spacemolt_faction/get_mobile_base');
  });

  test('related metadata translates grouped flat command names to nested names', () => {
    const capture = captureWriter();

    expect(showCommandHelp('faction build', capture.writer, BUNDLED_COMMAND_REGISTRY)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('spacemolt faction build ore_refinery');
    expect(output).toContain('spacemolt faction facility_list');
    expect(output).toContain('facility types, faction facility_list');
    expect(output).not.toContain('spacemolt faction_build');
    expect(output).not.toContain('spacemolt faction_facility_list');
    expect(output).not.toContain('faction facility_build');
    expect(output).not.toContain('faction_facility_build');
  });

  test('top-level related metadata translates grouped flat command names to nested names', () => {
    const capture = captureWriter();

    expect(showCommandHelp('build_base', capture.writer, BUNDLED_COMMAND_REGISTRY)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('station info');
    expect(output).toContain('faction build');
    expect(output).not.toContain('station_info');
    expect(output).not.toContain('faction_build');
  });

  test('related metadata example translation requires command-token boundary', () => {
    const capture = captureWriter();
    const registry: Pick<CommandRegistrySnapshot, 'allCommands' | 'commandGroups'> = {
      allCommands: {
        probe_examples: {
          description: 'Probe command examples',
          usage: '',
          category: 'Generated API',
          args: [],
          route: { tool: 'probe', action: 'examples', method: 'POST' },
          example: 'spacemolt station_info --ok && spacemolt station_info_backup --dry',
        },
      },
      commandGroups: {
        station: {
          name: 'station',
          actions: {
            info: {
              command: 'station_info',
              action: 'info',
              displayName: 'station info',
              config: {
                description: 'Station info',
                usage: '',
                category: 'Station',
                args: [],
                route: { tool: 'station', action: 'info', method: 'POST' },
              },
            },
          },
        },
      },
    };

    expect(showCommandHelp('probe_examples', capture.writer, registry)).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('spacemolt station info --ok');
    expect(output).toContain('spacemolt station_info_backup --dry');
    expect(output).not.toContain('spacemolt station info_backup');
  });

  test('showCommandSearch matches command category metadata', () => {
    const capture = captureWriter();
    showCommandSearch('navigation', capture.writer, {
      dock_now: {
        description: 'dock_now',
        usage: '',
        category: 'Navigation',
        args: [],
        required: [],
        route: { tool: 'spacemolt_travel', action: 'dock_now', method: 'POST' },
      },
      agentlogs: {
        description: 'Read recent agent log entries',
        usage: '',
        category: 'Logs',
        example: 'spacemolt agentlogs --tag navigation',
        args: [],
        required: [],
        route: { tool: 'spacemolt_agent', action: 'logs', method: 'POST' },
      },
    });

    const lines = capture.stdout.join('\n').split('\n');
    const categoryIndex = lines.findIndex((line) => line.includes('dock_now'));
    const exampleIndex = lines.findIndex((line) => line.includes('agentlogs'));

    expect(capture.stdout.join('\n')).toContain('Commands matching "navigation"');
    expect(categoryIndex).toBeGreaterThan(-1);
    expect(exampleIndex).toBeGreaterThan(-1);
    expect(categoryIndex).toBeLessThan(exampleIndex);
  });

  test('showCommandSearch matches command API route metadata', () => {
    const capture = captureWriter();

    showCommandSearch('commerce', capture.writer, {
      faction_create_buy_order: {
        description: 'Create a buy order on behalf of your faction.',
        usage: 'faction_create_buy_order <item_id> <quantity> <price_each>',
        category: 'Factions',
        args: ['item_id', 'quantity', 'price_each'],
        required: ['item_id', 'quantity', 'price_each'],
        route: { tool: 'spacemolt_faction_commerce', action: 'create_buy_order', method: 'POST' },
      },
    });

    const output = capture.stdout.join('\n');
    expect(output).toContain('Commands matching "commerce"');
    expect(output).toContain('faction_create_buy_order');
  });

  test('showCommandSearch uses local help metadata for help command', () => {
    const capture = captureWriter();

    showCommandSearch('help', capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Commands matching "help"');
    expect(output).toContain('help ');
    expect(output).toContain('Local command help');
    expect(output).not.toContain('Fetch server help');
  });

  test('showCommandSearch uses station wording for ship buy order commands', () => {
    const capture = captureWriter();

    showCommandSearch('ship_buy_order', capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain(
      'ship_market place_buy_order <class_id> <price> - Place a standing buy order for a ship class at this station',
    );
    expect(output).toContain('ship_market buy_orders - View your open ship buy orders across all stations');
    expect(output).not.toContain('at this base');
    expect(output).not.toContain('across all bases');
  });

  test('showCommandSearch suggests server-help for live server lookup', () => {
    const capture = captureWriter();
    showCommandSearch('repair modules', capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Commands matching "repair modules"');
    expect(output).toContain("For live server help, run: spacemolt server-help 'repair modules'");
  });

  test('showCommandSearch suggests server-help even when there are no local matches', () => {
    const capture = captureWriter();
    showCommandSearch('definitely-not-a-local-topic', capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('(No local command matches)');
    expect(output).toContain("For live server help, run: spacemolt server-help 'definitely-not-a-local-topic'");
  });

  test('showCommandSearch shell-quotes server-help topics with special characters', () => {
    const cases = [
      {
        query: 'repair $(touch /tmp/x)',
        expected: "For live server help, run: spacemolt server-help 'repair $(touch /tmp/x)'",
      },
      {
        query: 'repair `touch /tmp/x`',
        expected: "For live server help, run: spacemolt server-help 'repair `touch /tmp/x`'",
      },
      {
        query: 'repair "modules"',
        expected: 'For live server help, run: spacemolt server-help \'repair "modules"\'',
      },
      {
        query: "pilot's fuel",
        expected: "For live server help, run: spacemolt server-help 'pilot'\\''s fuel'",
      },
      {
        query: 'repair \\modules',
        expected: "For live server help, run: spacemolt server-help 'repair \\modules'",
      },
    ];

    for (const { query, expected } of cases) {
      const capture = captureWriter();
      showCommandSearch(query, capture.writer);

      expect(capture.stdout.join('\n')).toContain(expected);
    }
  });

  test('showCommandSearch does not suggest server-help for all commands output', () => {
    const capture = captureWriter();
    showCommandSearch('', capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('All Commands');
    expect(output).not.toContain('For live server help');
  });

  test('parseCommandSearchQuery supports search forms', () => {
    expect(parseCommandSearchQuery(['--search', 'fuel', 'cell'])).toBe('fuel cell');
    expect(parseCommandSearchQuery(['--search=fuel'])).toBe('fuel');
    expect(parseCommandSearchQuery(['search=fuel'])).toBe('fuel');
    expect(parseCommandSearchQuery(['fuel', 'cell'])).toBe('fuel cell');
  });

  test('showFullHelp includes generated commands supplied by a registry snapshot', () => {
    const capture = captureWriter();
    const registry: Pick<CommandRegistrySnapshot, 'allCommands'> = {
      allCommands: {
        generated_only: {
          description: 'Generated command',
          usage: '<id>',
          category: 'Generated API',
          args: ['id'],
          required: ['id'],
          route: { tool: 'generated', action: 'only', method: 'POST' },
        },
      },
    };

    showFullHelp(capture.writer, registry);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Generated API Commands');
    expect(output).toContain('generated_only <id> - Generated command');
  });

  test('bundled generated commands appear in full help, local help, and search', () => {
    const full = captureWriter();
    const command = captureWriter();
    const explanation = captureWriter();
    const search = captureWriter();

    showFullHelp(full.writer, BUNDLED_COMMAND_REGISTRY);
    expect(showCommandHelp('shipping quote', command.writer, BUNDLED_COMMAND_REGISTRY)).toBe(true);
    expect(
      showCommandExplanation('shipping quote', explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);
    showCommandSearch('shipping quote', search.writer, BUNDLED_COMMAND_REGISTRY);

    expect(full.stdout.join('\n')).toContain('Generated API Commands');
    expect(full.stdout.join('\n')).toContain('shipping cancel');
    expect(full.stdout.join('\n')).not.toContain('shipping_cancel');
    expect(full.stdout.join('\n')).not.toContain('shipping_accept');
    expect(full.stdout.join('\n')).not.toContain('shipping_quote');
    expect(command.stdout.join('\n')).toContain('spacemolt shipping quote');
    expect(command.stdout.join('\n')).not.toContain('shipping_quote');
    expect(explanation.stdout.join('\n')).toContain('Category: Missions');
    expect(explanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/quote');
    expect(search.stdout.join('\n')).toContain('shipping quote');
    expect(search.stdout.join('\n')).not.toContain('shipping_quote');
  });

  test('shipping_list help explains the docked current-station board and canonical filters', () => {
    const capture = captureWriter();
    const explanation = captureWriter();

    expect(showCommandHelp('shipping list', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(showCommandExplanation('shipping list', explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );

    const output = capture.stdout.join('\n');
    expect(output).toContain('You must be docked, and only contracts posted at that station are shown.');
    expect(output).toContain(
      'The default board is still contracts the eligible_as carrier can accept at the docked station.',
    );
    expect(output).toContain('include_ineligible=true also shows runs that carrier cannot accept yet.');
    expect(output).not.toContain('filter_origin');
    expect(output).toContain(
      'spacemolt shipping list [eligible_as=player|faction] [filter_destination=...] [filter_service_level=standard|priority] [filter_shipper=...] [include_ineligible=true/false] [sort=reward|distance|age] [page=...] [per_page=...]',
    );
    expect(output).toContain(
      'spacemolt shipping list filter_destination=sirius_observatory_station filter_service_level=priority sort=distance',
    );
    expect(output).toContain('eligible_as (player|faction)');
    expect(output).toContain('filter_service_level (standard|priority)');
    expect(output).toContain('sort (reward|distance|age)');
    expect(output).not.toContain('Server help:');
    expect(output).not.toContain('spacemolt server-help');
    expect(output).toContain('spacemolt get_status');
    expect(output).toContain(
      'See also: shipping list_all, shipping active, shipping quote, shipping accept, shipping profile',
    );
    expect(output).not.toContain('shipping_active');
    expect(explanation.stdout.join('\n')).toContain('Category: Missions');
    expect(explanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/list');
  });

  test('shipping_list_all help explains the charted-station board', () => {
    const capture = captureWriter();
    const explanation = captureWriter();

    expect(showCommandHelp('shipping list_all', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(
      showCommandExplanation('shipping list_all', explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('posted freight contracts at charted stations');
    expect(output).toContain('docked at a station with a mission service');
    expect(output).toContain('filter_origin limits that board');
    expect(output).toContain('flying to its origin');
    expect(output).toContain('does not check the mission service');
    expect(output).toContain('does not decide which stations are charted');
    expect(output).toContain('does not filter rows');
    expect(output).toContain('does not travel');
    expect(output).toContain(
      'spacemolt shipping list_all [eligible_as=player|faction] [filter_destination=...] [filter_origin=...] [filter_service_level=standard|priority] [filter_shipper=...] [include_ineligible=true/false] [sort=reward|distance|age] [page=...] [per_page=...]',
    );
    expect(output).toContain(
      'spacemolt shipping list_all filter_origin=sirius_observatory_station include_ineligible=true',
    );
    expect(output).toContain('filter_origin');
    expect(output).toContain('include_ineligible');
    expect(output).not.toContain('Server help:');
    expect(output).not.toContain('spacemolt server-help');
    expect(output).toContain('spacemolt get_status');
    expect(output).toContain('See also: shipping list, shipping accept');
    expect(explanation.stdout.join('\n')).toContain('Category: Missions');
    expect(explanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/list_all');
  });

  test('shipping_active help explains the recovery board for live freight contracts', () => {
    const capture = captureWriter();
    const explanation = captureWriter();

    expect(showCommandHelp('shipping active', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(
      showCommandExplanation('shipping active', explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('posted or in-transit');
    expect(output).toContain('defaulted contract you shipped');
    expect(output).toContain('sealed package you can still reclaim');
    expect(output).toContain('last_known_location');
    expect(output).not.toContain('live freight contract');
    expect(output).toContain('spacemolt shipping active');
    expect(output).not.toContain('Server help:');
    expect(output).not.toContain('spacemolt server-help');
    expect(output).toContain('spacemolt get_status');
    expect(output).toContain('spacemolt get_cargo');
    expect(output).toContain('See also:');
    expect(output).toContain('shipping list');
    expect(output).toContain('shipping deliver');
    expect(output).toContain('shipping return');
    expect(output).not.toContain('shipping_list');
    expect(explanation.stdout.join('\n')).toContain('Category: Missions');
    expect(explanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/active');
  });

  test('shipping_get and shipping_track find a visible contract including a closed one', () => {
    const got = captureWriter();
    const tracked = captureWriter();
    expect(showCommandHelp('shipping get', got.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(showCommandHelp('shipping track', tracked.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    for (const output of [got.stdout.join('\n'), tracked.stdout.join('\n')]) {
      expect(output).toContain('including a closed one');
      expect(output).toContain('package:<id>');
      expect(output).toContain('does not store contracts');
      expect(output).toContain('does not apply a 500-row cap');
      expect(output).not.toContain('in your hold');
      expect(output).not.toContain('restart');
    }
    const trackOutput = tracked.stdout.join('\n');
    expect(trackOutput).toContain('beacon history');
    expect(trackOutput).toContain('opened, destroyed, reclaimed, or returned');
    expect(trackOutput).not.toContain('stop reason');
    expect(trackOutput).not.toContain('Stop reason');
    expect(trackOutput).not.toContain('route_customs');
    const getOutput = got.stdout.join('\n');
    expect(getOutput).toContain(
      'route_customs lists public contraband rules in force or scheduled along a charted route',
    );
    expect(getOutput).toContain("checks neither the sealed manifest nor the caller's permits");
    expect(getOutput).toContain('A missing field does not guarantee clearance');
  });

  test('shipping_post help documents package and station identifier forms', () => {
    const capture = captureWriter();
    const explanation = captureWriter();

    expect(showCommandHelp('shipping post', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(showCommandExplanation('shipping post', explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );

    const output = capture.stdout.join('\n');
    expect(output).toContain('package:<id>');
    expect(output).toContain('POI');
    expect(output).toContain('spacemolt shipping post package:package-1');
    expect(output).toContain('open claim');
    expect(output).toContain('does not refuse the call');
    expect(output).toContain('does not add an error-registry entry');
    expect(output).toContain('prints as sent');
    expect(output).toContain('[max_recent_defaults=...]');
    expect(output).toContain('0 accepts only a carrier with a clean week');
    expect(output).toContain('Omit it for no limit');
    expect(output).toContain('does not read recent_failures');
    expect(output).toContain('package_id, destination_base_id, base_reward');
    expect(output).not.toContain('base_reward, max_recent_defaults');
    expect(output).not.toContain('<max_recent_defaults>');
    expect(explanation.stdout.join('\n')).toContain('Category: Missions');
    expect(explanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/post');
  });

  test('shipping_quote help is curated Missions with package and station identifier forms', () => {
    const capture = captureWriter();
    const explanation = captureWriter();

    expect(showCommandHelp('shipping quote', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(
      showCommandExplanation('shipping quote', explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('package:<id>');
    expect(output).toContain('POI');
    expect(output).toContain('spacemolt shipping quote package:package-1');
    expect(output).toContain('[max_recent_defaults=...]');
    expect(output).toContain('0 accepts only a carrier with a clean week');
    expect(output).toContain('Omit it for no limit');
    expect(output).toContain('There is no minimum and no maximum');
    expect(output).toContain('does not read recent_failures');
    expect(output).toContain('does not refuse the call');
    expect(output).toContain('package_id, destination_base_id');
    expect(output).not.toContain('destination_base_id, max_recent_defaults');
    expect(output).not.toContain('<max_recent_defaults>');
    expect(explanation.stdout.join('\n')).toContain('Category: Missions');
    expect(explanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/quote');

    const group = captureWriter();
    expect(showCommandGroup('misc', group.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(group.stdout.join('\n')).toContain('shipping quote');
    expect(group.stdout.join('\n')).toContain('shipping accept');
    expect(group.stdout.join('\n')).not.toContain('shipping cancel');
  });

  test('shipping_deliver help documents package_id dual identifier usage', () => {
    const capture = captureWriter();
    const explanation = captureWriter();

    expect(showCommandHelp('shipping deliver', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(
      showCommandExplanation('shipping deliver', explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('package_id');
    expect(output).toContain('spacemolt shipping deliver [package_id=...] [shipment_id=...]  (provide exactly one)');
    expect(output).toContain('spacemolt shipping deliver package_id=package-relief-1');
    expect(output).toContain('(20 + 20 × contract.route_hops)');
    expect(output).toContain(
      'Return, cancel, and a self-shipment (contract.reputation_eligible false) omit piloting_xp',
    );
    expect(output).not.toContain('Server help:');
    expect(output).not.toContain('spacemolt server-help');
    expect(explanation.stdout.join('\n')).toContain('Category: Missions');
    expect(explanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/deliver');
  });

  test('shipping_profile help names tier recovery, the acceptance cooldown, and contract caps', () => {
    const command = captureWriter();
    const explanation = captureWriter();
    expect(showCommandHelp('shipping profile', command.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(
      showCommandExplanation('shipping profile', explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);

    const output = command.stdout.join('\n');
    expect(output).toContain('recovery_deliveries_remaining');
    expect(output).toContain('10 more on-time');
    expect(output).toContain('12 hours');
    expect(output).toContain('within 24 hours');
    expect(output).toContain('recent_failures');
    expect(output).toContain('acceptance_blocked_until');
    expect(output).toContain('2 probationary, 4 licensed, and 8 trusted');
    expect(output).toContain('Prime is unlimited');
    expect(output).toContain('Self-shipping still bypasses the tier, liability, and contract-count gates');
    expect(output).toContain('Unpaid freight debt and the cooldown still apply');
    expect(output).toContain('does not count contracts');
    expect(output).toContain('does not count failures');
    expect(output).toContain('does not refuse an accept');
    expect(output).not.toContain('Accept stays the generated command');
    expect(output).not.toContain('does not refuse shipping_accept');
    expect(output).toContain('No error-registry entry is added');
    expect(output).toContain('The server message prints as sent');
    expect(output).toContain('spacemolt shipping profile [carrier=player|faction]');
    expect(output).toContain('spacemolt shipping profile');
    expect(output).toContain('carrier (player|faction)');
    expect(output).not.toContain('Server help:');
    expect(output).not.toContain('spacemolt server-help');
    expect(output).toContain('See also: shipping accept, shipping active, shipping pay_debt');
    expect(explanation.stdout.join('\n')).toContain('Category: Missions');
    expect(explanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/profile');

    const misc = captureWriter();
    expect(showCommandGroup('misc', misc.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(misc.stdout.join('\n')).toContain('shipping profile');
    expect(misc.stdout.join('\n')).toContain('shipping accept');
    expect(misc.stdout.join('\n')).not.toContain('shipping cancel');

    const accept = captureWriter();
    expect(showCommandHelp('shipping accept', accept.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(accept.stdout.join('\n')).not.toContain('No error-registry entry is added');
  });

  test('shipping carrier block help states the block rules and keeps generated usage', () => {
    for (const [name, action, usage, example] of [
      [
        'shipping block_carrier',
        'block_carrier',
        'spacemolt shipping block_carrier <blocked_carrier_type> <blocked_carrier_id> [shipper=player|faction]',
        'spacemolt shipping block_carrier player carrier-vale',
      ],
      [
        'shipping unblock_carrier',
        'unblock_carrier',
        'spacemolt shipping unblock_carrier <blocked_carrier_type> <blocked_carrier_id> [shipper=player|faction]',
        'spacemolt shipping unblock_carrier faction haulers-guild',
      ],
      [
        'shipping list_blocked',
        'list_blocked',
        'spacemolt shipping list_blocked [shipper=player|faction]',
        'spacemolt shipping list_blocked',
      ],
    ] as const) {
      const command = captureWriter();
      const explanation = captureWriter();
      expect(showCommandHelp(name, command.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
      expect(showCommandExplanation(name, explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
      const output = command.stdout.join('\n');
      expect(output).toContain(usage);
      expect(output).toContain(example);
      expect(output).toContain('invited ones included');
      expect(output).toContain('hauling as themselves');
      expect(output).toContain('Manage Diplomacy');
      expect(output).toContain('does not use Manage Treasury');
      expect(output).toContain('does not resolve a username');
      expect(output).toContain('does not refuse the call');
      expect(output).toContain('does not add an error-registry entry');
      expect(output).toContain('The server message prints as sent');
      expect(output).toContain('does not expand a faction into member rows');
      expect(output).not.toContain('Server help:');
      expect(output).not.toContain('spacemolt server-help');
      expect(explanation.stdout.join('\n')).toContain('Category: Missions');
      expect(explanation.stdout.join('\n')).toContain(`API route: POST /api/v2/spacemolt_shipping/${action}`);
    }

    const misc = captureWriter();
    expect(showCommandGroup('misc', misc.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const miscOutput = misc.stdout.join('\n');
    expect(miscOutput).toContain('shipping block_carrier');
    expect(miscOutput).toContain('shipping unblock_carrier');
    expect(miscOutput).toContain('shipping list_blocked');
    expect(miscOutput).toContain('shipping accept');
    expect(miscOutput).not.toContain('shipping cancel');
  });

  test('shipping_reclaim help is curated Missions and shipping_return covers a defaulted package', () => {
    const reclaim = captureWriter();
    const returned = captureWriter();
    const explanation = captureWriter();

    expect(showCommandHelp('shipping reclaim', reclaim.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(showCommandHelp('shipping return', returned.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(
      showCommandExplanation('shipping reclaim', explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);

    const reclaimOutput = reclaim.stdout.join('\n');
    expect(reclaimOutput).toContain('Manage Treasury');
    expect(reclaimOutput).toContain('package:<id>');
    expect(reclaimOutput).toContain('package_in_cargo');
    expect(reclaimOutput).toContain('package_not_here');
    expect(reclaimOutput).toContain('shipping track');
    expect(reclaimOutput).not.toContain('shipping_track');
    expect(reclaimOutput).toContain('defaulted');
    expect(reclaimOutput).toContain('claim:<shipment_id>');
    expect(reclaimOutput).toContain('pay_debt');
    expect(reclaimOutput).toContain('appraised value');
    expect(reclaimOutput).toContain(
      'When the package was not insurable, that value is the market value of its contents',
    );
    expect(reclaimOutput).not.toContain('base value of its contents');
    expect(reclaimOutput).toContain('opened:<shipment_id>');
    expect(reclaimOutput).toContain('loses a tier');
    expect(reclaimOutput).toContain('max_recent_defaults');
    expect(reclaimOutput).toContain('owes nothing');
    expect(reclaimOutput).toContain('Opening or destroying the package ends the claim');
    expect(reclaimOutput).toContain('does not appraise the package');
    expect(reclaimOutput).toContain('does not read the market');
    expect(reclaimOutput).toContain('does not open it');
    expect(reclaimOutput).toContain('does not build the debt id');
    expect(reclaimOutput).toContain('does not check docking');
    expect(reclaimOutput).toContain('does not add an error-registry entry');
    expect(reclaimOutput).toContain(
      'spacemolt shipping reclaim [package_id=...] [shipment_id=...]  (provide exactly one)',
    );
    expect(reclaimOutput).toContain('spacemolt shipping reclaim package_id=package-relief-1');
    expect(reclaimOutput).not.toContain('Server help:');
    expect(reclaimOutput).not.toContain('spacemolt server-help');
    expect(explanation.stdout.join('\n')).toContain('Category: Missions');
    expect(explanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/reclaim');

    const returnOutput = returned.stdout.join('\n');
    expect(returnOutput).toContain('defaulted sealed package');
    expect(returnOutput).toContain('debt_cleared');
    expect(returnOutput).toContain('tier loss');
    expect(returnOutput).toContain('same way as reclaim');
    expect(returnOutput).toContain('Opening or destroying the package ends the claim');
    expect(returnOutput).toContain('does not decide who holds the package');

    const misc = captureWriter();
    expect(showCommandGroup('misc', misc.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(misc.stdout.join('\n')).toContain('shipping reclaim');
  });

  test('pay_bounty is curated Taxes help under misc, not Generated API or info', () => {
    const command = captureWriter();
    const explanation = captureWriter();
    expect(showCommandHelp('pay_bounty', command.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(showCommandExplanation('pay_bounty', explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );

    const commandOutput = command.stdout.join('\n');
    expect(commandOutput).toContain('CLI aliases:');
    expect(commandOutput).toContain('empire -> id');
    expect(commandOutput).toContain('empire_id -> id');
    expect(commandOutput).toContain('spacemolt pay_bounty solarian faction');
    expect(commandOutput).toContain('See also: get_tax_estimate, get_status, get_empire_info, prepay_tax');
    expect(commandOutput).toContain('Discover valid IDs/state with:');
    expect(commandOutput).toContain('spacemolt get_tax_estimate');
    expect(explanation.stdout.join('\n')).toContain('Category: Taxes');

    const misc = captureWriter();
    expect(showCommandGroup('misc', misc.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const miscOutput = misc.stdout.join('\n');
    expect(miscOutput).toContain('Taxes:');
    expect(miscOutput).toContain('pay_bounty');
    expect(miscOutput).toContain('prepay_tax');

    const info = captureWriter();
    const query = captureWriter();
    expect(showCommandGroup('info', info.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(showCommandGroup('query', query.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(info.stdout.join('\n')).not.toMatch(/^\s+pay_bounty\b/m);
    expect(info.stdout.join('\n')).not.toMatch(/^\s+prepay_tax\b/m);
    expect(query.stdout.join('\n')).not.toMatch(/^\s+pay_bounty\b/m);
    expect(query.stdout.join('\n')).not.toMatch(/^\s+prepay_tax\b/m);

    const full = captureWriter();
    showFullHelp(full.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const fullOutput = full.stdout.join('\n');
    const actionIndex = fullOutput.indexOf('Action Commands (1 per tick');
    const infoIndex = fullOutput.indexOf('Information Commands (unlimited):');
    const generatedIndex = fullOutput.indexOf('Generated API Commands');
    expect(actionIndex).toBeGreaterThan(-1);
    expect(infoIndex).toBeGreaterThan(-1);
    expect(fullOutput.indexOf('pay_bounty [id]')).toBeGreaterThan(actionIndex);
    expect(fullOutput.slice(infoIndex, actionIndex)).not.toContain('pay_bounty');
    const generatedSection = generatedIndex === -1 ? '' : fullOutput.slice(generatedIndex);
    expect(generatedSection).not.toContain('pay_bounty');
  });

  test('showFullHelp tax estimate index names missed taxes and weekly statement', () => {
    const capture = captureWriter();
    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toContain('Estimate, missed taxes, weekly statement');
    expect(output).not.toContain('Preview taxes owed');
  });

  test('get_tax_estimate command help includes exemption copy and pay_bounty', () => {
    const capture = captureWriter();
    expect(showCommandHelp('get_tax_estimate', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain('inactivity_exempt');
    expect(output).toContain('See also: pay_bounty');
    expect(output).toContain(
      'A starter ship and its fitted modules add 0 to assessed property value, and the property-by-ship line prints that 0.',
    );
  });

  test('generated ship_* personnel names do not resolve as curated personnel help', () => {
    for (const generatedName of ['ship_recruit_personnel', 'ship_treat_personnel', 'ship_transfer_personnel']) {
      const command = captureWriter();
      const explanation = captureWriter();
      expect(showCommandHelp(generatedName, command.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(false);
      expect(showCommandExplanation(generatedName, explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
        false,
      );
      expect(command.stdout.join('\n')).not.toContain('recruit_personnel');
      expect(command.stdout.join('\n')).not.toContain('treat_personnel');
      expect(command.stdout.join('\n')).not.toContain('transfer_personnel');
      expect(explanation.stdout.join('\n')).not.toContain('recruit_personnel');
      expect(explanation.stdout.join('\n')).not.toContain('treat_personnel');
      expect(explanation.stdout.join('\n')).not.toContain('transfer_personnel');
    }

    const curated = captureWriter();
    expect(showCommandHelp('recruit_personnel', curated.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(curated.stdout.join('\n')).toContain('recruit_personnel');
  });

  test('generated ship_* personnel names dispatch as unknown commands', async () => {
    for (const generatedName of ['ship_recruit_personnel', 'ship_treat_personnel', 'ship_transfer_personnel']) {
      const configHome = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-help-unknown-personnel-'));
      const stdout: string[] = [];
      const stderr: string[] = [];
      let exitCode: number;
      try {
        exitCode = await withConfigHome(configHome, () =>
          runInvocation([generatedName], undefined, fakeContext(stdout, stderr, { XDG_CONFIG_HOME: configHome })),
        );
      } finally {
        fs.rmSync(configHome, { recursive: true, force: true });
      }

      expect(exitCode).toBe(1);
      expect(stderr.join('\n')).toContain(`Unknown command "${generatedName}"`);
      expect(stdout.join('\n')).not.toContain('Hire from station pools');
    }
  });

  test('help list_ships documents module types, locations, and get_ship', () => {
    const capture = captureWriter();

    expect(showCommandHelp('list_ships', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('module type');
    expect(output).toContain('locations');
    expect(output).toContain('get_ship');
    expect(output).not.toContain('--jq');
  });

  test('loot_wreck help documents named module_id= cargo loot', () => {
    const capture = captureWriter();

    expect(showCommandHelp('wreck loot', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('[module_id=…]');
    expect(output).toContain('spacemolt wreck loot wreck-1 module_id=module-1');
    expect(output).toContain('wreck list');
    expect(output).not.toContain('get_wrecks');
    expect(output).toContain('unfitted');
    expect(output).toContain('install_mod');
    expect(output).toContain('cargo hold');
    expect(output).toContain(
      'Cargo item ID to loot. Omit item_id and module_id to take every cargo stack that fits and leave the rest in the wreck.',
    );
    expect(output).not.toContain('loot everything');
    expect(output).not.toContain('all cargo and modules');
    expect(output).not.toContain('onto your ship');
    expect(output).not.toContain('fit a module onto your ship');
    expect(output).not.toContain('do not gate');
  });

  test('install_mod help states skills do not gate fitting a module you own', () => {
    const capture = captureWriter();
    expect(showCommandHelp('install_mod', capture.writer)).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain(
      'Skills do not gate fitting a module you own. Slots, CPU, power, and module-specific limits such as one boarding-contact defense decide the fit.',
    );
    expect(output).toContain(
      'When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing.',
    );
    expect(output).toContain('The module must be in cargo.');
    expect(output).toContain(
      'You must be docked, have a Ship Maintenance Bay fitted, or be at the same POI as an undocked faction-mate whose ship has one.',
    );
    expect(output).toContain(
      'A module that reduces cargo capacity is refused with cargo_capacity_exceeded when the hold is over the reduced capacity.',
    );
    expect(output).not.toContain('shipyard');

    const uninstall = captureWriter();
    expect(showCommandHelp('uninstall_mod', uninstall.writer)).toBe(true);
    const uninstallOutput = uninstall.stdout.join('\n');
    expect(uninstallOutput).not.toContain('do not gate');
    expect(uninstallOutput).toContain('spacemolt uninstall_mod <module_id> [ship_id=...]');
    expect(uninstallOutput).toContain('omit ship_id for the active ship');
    expect(uninstallOutput).toContain('stored ship while docked at its station');
    expect(uninstallOutput).toContain(
      'You must be docked, have a Ship Maintenance Bay fitted, or be at the same POI as an undocked faction-mate whose ship has one.',
    );
    expect(uninstallOutput).toContain(
      'In space the module must fit in cargo, measured against the hold after the module is off.',
    );
    expect(uninstallOutput).toContain(
      'A module that grants CPU, power, or cargo is refused with cpu_exceeded, power_exceeded, or cargo_capacity_exceeded while the rest of the fit still needs that capacity.',
    );
    expect(uninstallOutput).toContain('A module that costs capacity is not refused for that reason.');
    expect(uninstallOutput).toContain('A module built into the hull is refused with module_fixed.');
    expect(uninstallOutput).toContain(
      'Removing a drone bay module is refused while the drones in that bay would not fit the remaining bay capacity. Move them to cargo with drone unload first (gameserver 0.802.2).',
    );
    expect(uninstallOutput).toContain(
      'The client does not count the bay, does not refuse the call, and does not keep a list of hulls or module ids.',
    );
    expect(uninstallOutput).toContain('The server message prints as sent.');
    expect(uninstallOutput).not.toMatch(/drone bay module is refused with [a-z0-9_]+/);
    expect(uninstallOutput).toContain('A stored ship is still uninstalled only while you are docked at its station.');
  });

  test('faction credit commands say treasury credits work in space', () => {
    const deposit = captureWriter();
    expect(showCommandHelp('faction deposit_credits', deposit.writer)).toBe(true);
    const depositOutput = deposit.stdout.join('\n');
    expect(depositOutput).toContain(
      'Faction treasury credits (item_id=credits) never auto-dock and work anywhere, including in space.',
    );
    expect(depositOutput).toContain('works anywhere, including in space');

    const withdraw = captureWriter();
    expect(showCommandHelp('faction withdraw_credits', withdraw.writer)).toBe(true);
    const withdrawOutput = withdraw.stdout.join('\n');
    expect(withdrawOutput).toContain(
      'Faction treasury credits (item_id=credits) never auto-dock and work anywhere, including in space.',
    );
    expect(withdrawOutput).toContain('Withdrawals still need manage treasury.');
    expect(withdrawOutput).toContain('requires manage_treasury');
  });

  test('storage loot help documents named module_id= cargo loot', () => {
    const capture = captureWriter();

    expect(showCommandHelp('storage loot', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('unfitted');
    expect(output).toContain('install_mod');
    expect(output).not.toContain('from a wreck into cargo via');
    expect(output).toContain('spacemolt storage loot wreck-1 module_id=module-1');
    expect(output).toContain(
      'Specific cargo item ID to loot. Omit to loot everything (all cargo and modules go to cargo hold).',
    );
    expect(output).not.toContain('onto your ship');
    expect(output).not.toContain('fit a module onto your ship');
    expect(output).not.toContain('do not gate');
  });

  test('help misc documents loot_wreck module_id cargo loot', () => {
    const capture = captureWriter();

    expect(showCommandGroup('misc', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('[module_id=…]');
    expect(output).not.toContain('onto your ship');
    expect(output).not.toContain('fit a module onto your ship');

    const lootWreckLine = output.split('\n').find((line) => /^\s+wreck loot /.test(line));
    expect(lootWreckLine).toBeDefined();
    expect(lootWreckLine).toContain('unfitted');
    expect(lootWreckLine).toContain('install_mod');
    expect(lootWreckLine).not.toContain('onto your ship');
  });

  test('help wreck lists the six salvage actions and old names do not resolve', () => {
    const capture = captureWriter();
    expect(showCommandGroup('wreck', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    const actionLines = output.split('\n').filter((line) => /^\s+wreck /.test(line));
    expect(actionLines.map((line) => line.trim().split(/\s+/)[1])).toEqual([
      'list',
      'loot',
      'release',
      'scrap',
      'sell',
      'tow',
    ]);
    expect(output).not.toContain('claim_prize');
    expect(output).not.toContain('set_home_base');
    expect(output).not.toContain('get_wrecks');
    expect(output).not.toContain('loot_wreck');

    expect(showCommandHelp('wreck list', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(showCommandHelp('get_wrecks', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(false);
    expect(showCommandHelp('loot_wreck', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(false);
    expect(showCommandHelp('tow_wreck', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(false);
  });

  test('help insurance lists buy, quote, and view and does not list set_home_base', () => {
    const capture = captureWriter();
    expect(showCommandGroup('insurance', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    const actionLines = output.split('\n').filter((line) => /^\s+insurance /.test(line));
    expect(actionLines.map((line) => line.trim().split(/\s+/)[1])).toEqual(['buy', 'quote', 'view']);
    expect(output).not.toContain('set_home_base');
    expect(output).not.toContain('claim_insurance');
    expect(output).not.toContain('buy_insurance');
    expect(output).not.toContain('get_insurance_quote');
    expect(output).not.toContain('view_insurance');
    expect(output).not.toContain('claim_prize');

    const buy = captureWriter();
    expect(showCommandHelp('insurance buy', buy.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const buyHelp = buy.stdout.join('\n');
    expect(buyHelp).toContain('spacemolt insurance buy');
    expect(buyHelp).toContain('Use insurance quote first.');
    expect(buyHelp).toContain('The policy stays with the pilot who bought it.');
    expect(buyHelp).toContain('A ship that is bought or received does not bring that policy along.');
    expect(buyHelp).toContain(
      'The client does not look up the buyer, does not cancel a policy, and does not refuse the call.',
    );
    expect(buyHelp).toContain('The server message prints as sent (gameserver 0.820.5).');
    expect(buyHelp).toContain('See also: insurance quote, insurance view');
    expect(buyHelp).not.toContain('get_insurance_quote');
    expect(buyHelp).not.toContain('insurance_buy');
    expect(buyHelp).not.toContain('server-help');
    expect(showCommandHelp('insurance quote', buy.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(showCommandHelp('insurance view', buy.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(showCommandHelp('buy_insurance', buy.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(false);
    expect(showCommandHelp('get_insurance_quote', buy.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(false);
    expect(showCommandHelp('view_insurance', buy.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(false);
  });

  test('full help insurance block keeps set_home_base as a flat respawn command', () => {
    const capture = captureWriter();
    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toContain('insurance buy             Purchase ship insurance at quote rate');
    expect(output).toContain('insurance quote           Get insurance pricing');
    expect(output).toContain('insurance view            View active policies');
    expect(output).toContain('set_home_base <base_id>   Set respawn point; not an insurance action');
    expect(output).not.toContain('buy_insurance');
    expect(output).not.toContain('get_insurance_quote');
    expect(output).not.toContain('view_insurance');
  });

  test('help and explain salvage_claim_prize do not resolve as claim_prize', () => {
    const help = captureWriter();
    const explain = captureWriter();
    expect(showCommandHelp('salvage_claim_prize', help.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(false);
    expect(
      showCommandExplanation('salvage_claim_prize', explain.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(false);
    expect(help.stdout.join('\n')).not.toContain('prize_id');
    expect(explain.stdout.join('\n')).not.toContain('prize_id');
    expect(suggestCommands('salvage_claim_prize')).not.toContain('claim_prize');
    expect(suggestCommands('salvage_service_prize')).not.toContain('service_prize');

    const unknown = captureWriter();
    displayUnknownCommand('salvage_claim_prize', unknown.writer, { plain: true });
    expect(unknown.stderr.join('\n')).not.toContain('Did you mean: claim_prize');
  });

  test('help claim_prize documents prize_id -> id field alias', () => {
    const capture = captureWriter();
    expect(showCommandHelp('claim_prize', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Fields:');
    expect(output).toContain('prize_id -> id');
    expect(output).toContain('destination_base_id -> target');
    expect(output).toContain('Assign prize crew and begin recovery of an intact captured ship');
    expect(output).toContain('The prize sits at the battle origin POI, which can differ from your current POI');
  });

  test('help service_prize documents action alias, enum, and a single service_action argument', () => {
    const capture = captureWriter();
    expect(showCommandHelp('service_prize', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toMatch(/Arguments:\n {2}prize_id, service_action\n/);
    expect(output).not.toMatch(/Arguments:\n {2}prize_id, service_action, action\n/);
    expect(output).toContain('action -> service_action');
    expect(output).toContain('prize_id -> id');
    expect(output).toContain('destination_base_id -> target');
    expect(output).toContain('service_action (stop|resume|redirect|refuel|repair)');
    expect(output).toContain('Stop, resume, redirect, refuel, or repair a claimed intact prize');
    expect(output).toContain('claimant-only');
    expect(output).toContain('Prize Recovery Yard');
    expect(output).toContain('under construction or damaged');
    expect(output).toContain('same POI');
    expect(output).toContain('from your own ship');
    expect(output).toContain(
      'service_action (stop|resume|redirect|refuel|repair) - stop, resume, redirect, refuel, or repair.',
    );
    expect(output).not.toContain('Physical recovery action to perform');
    expect(output).toContain('faction facility_owned');
    expect(output).not.toContain('faction_facility_owned');
    expect(output).not.toContain('`');
    expect(output).toContain('item_id=');
    expect(output).toContain('any repair item');
    expect(output).toContain('cheapest repair item');
    expect(output).toContain('pass item_id=<id> to choose one');
    expect(output).toContain('On refuel, omit quantity or pass 0 to transfer the safe maximum fuel.');
    expect(output).toContain('On repair, omit quantity or pass 0 to spend one repair item.');
    expect(output).toContain(
      'Optional repair item to spend on repair. Omit to use the cheapest repair item in your cargo.',
    );
    expect(output).not.toContain('repair kit');
  });

  test('help treat_personnel documents active field treatment vs fleet triage', () => {
    const capture = captureWriter();
    expect(showCommandHelp('treat_personnel', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('provider=field');
    expect(output).toContain('out of combat');
    expect(output).toContain('omit target to treat this ship');
    expect(output).toContain('same location');
    expect(output).toContain('fleet triage');
    expect(output).toContain('does not run treat_personnel');
    expect(output).toContain('ManageTreasury');
    expect(output).toContain('reserve=true');
    expect(output).toContain('Remote field');
    expect(output).toContain('same POI');
    expect(output).toContain('Field Hospital');
    expect(output).toContain('Shipboard Sickbay');
    expect(output).toContain('Module names are not CLI grammar');
    expect(output).toContain('inspect');
    expect(output).toContain('Capabilities: remote_medical_treatment');
    expect(output).toContain('Fields:');
    expect(output).toContain('target -> id');
    expect(output).toContain('provider (station|field|faction)');
    expect(output).toContain(
      'provider (station|field|faction) - Treatment source. Omit to choose the appropriate local station or field provider automatically. station is the station medical pool; the charge is at least 25 credits per crew and 50 per marine and rises to cover supply costs, and facility list shows the current rates. field is active out-of-combat onboard treatment with medical_supplies; it is not automatic fleet triage. faction is the faction hospital pool at the station with no personal charge.',
    );
    expect(output).toContain(
      'id - Optional allied player ID or username for remote field treatment. The ally must be at the same location; the action is out of combat. Omit to treat your active ship or faction reserve.',
    );
    expect(output).toContain(
      'reserve - Treat personnel in the local faction reserve. Requires provider=faction and ManageTreasury. The reserve is station-local logistics, not teleportation.',
    );
    expect(output).toContain('spacemolt get_base');
    expect(output).toContain('Discover valid IDs/state with:');
    expect(output).toContain('faction personnel');
    expect(output).not.toContain('faction_personnel');
    expect(output).not.toContain('`');
    expect(output).not.toContain('OpenAPI');
    expect(output).not.toMatch(/get_ship (reports|prints|lists) (the )?Remote medical/);
    expect(output).not.toContain('inspect, get_ship, and catalog report');
  });

  test('scrap_wreck help documents faction-station salvage unlocks', () => {
    const capture = captureWriter();

    expect(showCommandHelp('wreck scrap', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('A Lucrative Sideline');
    expect(output).toContain('Cut It Apart Yourself');
    expect(output).toContain("faction's own player station");
    expect(output).toContain('Salvaging 2+');
    expect(output).toContain(
      "Field cutting destroys half of the hull's build materials; a salvage yard destroys 10%. The rest, plus cargo and modules still aboard, goes into your cargo, most valuable first.",
    );
    expect(output).toContain('What does not fit is destroyed and listed in lost.');
    expect(output).not.toContain('deposited to station storage');
    expect(output).toContain('wreck_not_here');
    expect(output).toContain('wreck release');
    expect(output).not.toContain('release_tow');
    expect(output).toContain('mode=field');
    expect(output).toContain('Outer Rim Salvage Array');
    expect(output).toContain('automatic docking');
    expect(output).toContain('destroys 10%');
    expect(output).toContain('destroys half');
    expect(output).toContain('most valuable first');
    expect(output).toContain('listed in lost');
    expect(output).toContain('invalid_payload');
    expect(output).toContain('another pilot is towing');
    expect(output).toContain('same unlock as yard scrap');
    expect(output).toContain('You cannot scrap a Repeater wreck, and you cannot tow one.');
    expect(output).toContain('Use wreck loot for their cargo.');
    expect(output).toContain('does not detect a Repeater wreck');
    expect(output).toContain('does not read type');
    expect(output).toContain('does not refuse the call');
    expect(output).toContain('The server message prints as sent.');
    expect(output).toContain('spacemolt wreck scrap mode=field id=wreck-1');
    expect(output).toContain('See also: wreck sell, wreck tow, wreck list, storage view');
    expect(output).not.toContain('storage_view');
  });

  test('help misc documents scrap_wreck faction-station salvage unlocks', () => {
    const capture = captureWriter();

    expect(showCommandGroup('misc', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('A Lucrative Sideline');
    expect(output).toContain('Cut It Apart Yourself');
    expect(output).toContain("faction's own player station");
    expect(output).toContain('Salvaging 2+');
  });

  test('full help scrap_wreck line names yard or field scrap', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });

    const output = capture.stdout.join('\n');
    expect(output).toContain('Scrap at a yard, or cut a wreck in the field');
  });

  test('full help sell_wreck line names NPC salvage yard', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });

    const output = capture.stdout.join('\n');
    expect(output).toContain('wreck sell            Sell towed wreck to NPC salvage yard for credits');
  });

  test('showFullHelp sell line names cargo then docked-station storage', () => {
    const capture = captureWriter();
    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });

    const output = capture.stdout.join('\n');
    expect(output).toContain('Sell cargo first, then storage at the docked station');
    expect(output).not.toContain('Sell to NPC market');
    expect(output).toContain('# Sell 50 iron ore');
  });

  test('sell_wreck help documents NPC yard and scrap_wreck for player-owned yards', () => {
    const capture = captureWriter();

    expect(showCommandHelp('wreck sell', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('NPC salvage yard');
    expect(output).toContain('Player-owned');
    expect(output).toContain('wreck scrap');
    expect(output).not.toContain('scrap_wreck');
    expect(output).toContain('Modules still aboard the wreck are deposited to your storage at this station.');
    expect(output).toContain('wreck_not_here');
    expect(output).toContain('wreck release');
    expect(output).not.toContain('release_tow');
    expect(output).toContain('See also: wreck scrap, wreck tow, wreck list, storage view, market view');
    expect(output).not.toContain('storage_view');
  });

  test('release_tow help clears a tow without moving the wreck', () => {
    const capture = captureWriter();

    expect(showCommandHelp('wreck release', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('without moving the wreck');
    expect(output).toContain('wreck_busy');
    expect(output).toContain('another tower');
    expect(output).toContain('storage withdraw');
    expect(output).toContain('same station');
    expect(output).toContain('auto-dock');
    expect(output).not.toContain('at your current location');
    expect(output).not.toContain('while docked');
  });

  test('tow_wreck help distinguishes wreck_not_found from wreck_not_here', () => {
    const capture = captureWriter();

    expect(showCommandHelp('wreck tow', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('wreck_not_found');
    expect(output).toContain('wreck_not_here');
    expect(output).toContain('You cannot scrap a Repeater wreck, and you cannot tow one.');
    expect(output).toContain('Use wreck loot for their cargo.');
    expect(output).toContain('does not detect a Repeater wreck');
    expect(output).toContain('does not read type');
    expect(output).toContain('does not refuse the call');
    expect(output).toContain('The server message prints as sent.');
  });

  test('switch_ship and ship_market buy help name already_towing', () => {
    for (const command of ['switch_ship', 'ship_market buy'] as const) {
      const capture = captureWriter();

      expect(showCommandHelp(command, capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

      const output = capture.stdout.join('\n');
      expect(output).toContain('already_towing');
      expect(output).toContain('storage withdraw');
      expect(output).toContain('where it lies');
      expect(output).toContain('same station');
      expect(output).toContain('auto-dock');
      expect(output).toContain('Engineering skill');
      expect(output).toContain('CPU and power');
      expect(output).toContain('uninstall_mod');
      expect(output).toContain('optional ship_id');
      expect(output).toContain("while docked at that ship's station");
      expect(output).not.toMatch(/storage withdraw[^.]*while docked/);
      if (command === 'ship_market buy') {
        expect(output).toContain('before payment or boarding');
        expect(output).toContain('seller must refit');
        expect(output).toContain(
          "Drones racked in the bought ship's drone bay stay with that ship and go to the buyer (gameserver 0.803.1).",
        );
        expect(output).not.toContain('drone_in_other_ship');
      } else {
        expect(output).toContain('before boarding');
        expect(output).not.toContain('seller must refit');
        expect(output).toContain('A garage claim needs no shipyard.');
        expect(output).toContain('A stored-ship swap does not require shipyard service.');
        expect(output).toContain(
          'Cargo moves to station storage, or stays aboard the parked ship when the station has no storage.',
        );
        expect(output).toContain(
          'At a station, cargo from your current ship moves to station storage, or stays aboard the parked ship when the station has no storage.',
        );
        expect(output).not.toContain('requires shipyard service');
        expect(output).toContain('No shipyard is required for that swap.');
        expect(output).toContain('each ship keeps its cargo, modules, and crew');
        expect(output).toContain('the member holds its personal achievement');
        expect(output).toContain('the faction holds its faction achievement');
        expect(output).toContain('the member leads the faction');
        expect(output).not.toContain('garages rule');
        expect(output).toContain(
          "On a flight deck (Iron Fleet, Iron Tide), switch_ship launches even during a battle: the fighter joins the carrier's side and stays in its fleet.",
        );
        expect(output).toContain('That swap is out of battle and has no aggression timer.');
        expect(output).not.toMatch(/flight deck[^.]*aggression/);
        expect(output).toContain(
          "Drones racked in a ship's drone bay stay with that ship. switch_ship leaves them aboard (gameserver 0.803.1).",
        );
        expect(output).toContain("Drones racked in a ship's drone bay stay with that ship)");
        expect(output).not.toContain('drone_in_other_ship');
      }
    }
  });

  test('complete_mission help names a stale wreck turn-in', () => {
    const capture = captureWriter();

    expect(showCommandHelp('mission complete', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('wreck_not_here');
    expect(output).toContain('wreck release');
    expect(output).toContain('wreck tow');
    expect(output).not.toContain('release_tow');
    expect(output).toContain('An empire mission can include piloting in skill_xp_gained');
    expect(output).toContain('A faction-posted mission does not');
    expect(output).toContain(
      'Once your objectives are met, mission complete returns mission_already_settled when another pilot completed that faction posting first, or when that faction disbanded.',
    );
    expect(output).toContain('Use mission abandon to clear your copy.');
    expect(output).not.toMatch(/empire mission[^.]*mission_already_settled/);
    expect(output).not.toMatch(/community[^.]*mission_already_settled/);
    expect(output).not.toContain('tier 1:');
    expect(output).not.toContain('20 + 20');
  });

  test('full help get_ship line names current or remote owned/faction-garage ship fit', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });

    const output = capture.stdout.join('\n');
    expect(output).toContain('Current or remote owned/faction-garage ship fit');
  });

  test('help get_map documents optional system_id with a copy-safe sol example', () => {
    const capture = captureWriter();

    expect(showCommandHelp('get_map', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);

    const output = capture.stdout.join('\n');
    expect(output).toContain('spacemolt get_map [system_id]');
    expect(output).toContain('omit for all systems');
    expect(output).not.toContain('<args...>');
    expect(output).toContain('spacemolt get_map sol');
    expect(output).toContain('gate_connections lists player-built jump gates and their online state');
    expect(output).toContain('an online gate is also in connections');
    expect(output).toContain('an offline gate is not');
    expect(output).toContain('does not decide that a cluster is public');
    expect(output).toContain('does not hide an offline gate');
    expect(output).toContain('does not invent a toll');
    expect(output).toContain(FACTION_CLAIM_CONTROL_HELP);
    expect(output).toContain('The strongest rival claim reduces that score.');
    expect(output).not.toContain('score is filtered');
    expect(output).not.toContain('visiting fleet');
    expect(output).not.toContain('earns no points');
    expect(output).not.toContain('`');
    expect(output).not.toContain('police_level');
  });

  test('full help get_map line names all systems or one system', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });

    const output = capture.stdout.join('\n');
    expect(output).toContain('Galaxy map (all systems, or one system)');
  });

  test('shipping accept, quote, post, and pay_debt say which faction freight actions need a Market Runner', () => {
    const factionShipper =
      "A faction shipper still needs Manage Treasury and an active local Market Runner, or the faction's own active station market.";
    for (const [name, route] of [
      ['shipping quote', 'quote'],
      ['shipping post', 'post'],
    ] as const) {
      const command = captureWriter();
      const explanation = captureWriter();
      expect(showCommandHelp(name, command.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
      expect(showCommandExplanation(name, explanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
      expect(command.stdout.join('\n')).toContain(factionShipper);
      expect(explanation.stdout.join('\n')).toContain('Category: Missions');
      expect(explanation.stdout.join('\n')).toContain(`API route: POST /api/v2/spacemolt_shipping/${route}`);
    }

    const accept = captureWriter();
    const acceptExplanation = captureWriter();
    expect(showCommandHelp('shipping accept', accept.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(
      showCommandExplanation('shipping accept', acceptExplanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);
    const acceptOutput = accept.stdout.join('\n');
    expect(acceptOutput).toContain('carrier=faction accepts for your current faction and needs Manage Treasury');
    expect(acceptOutput).toContain('You can accept without a local Market Runner');
    expect(acceptOutput).toContain("The package goes into that carrier's storage at the origin");
    expect(acceptOutput).toContain('Check shipping get for the route_customs preview before accepting');
    expect(acceptOutput).toContain('does not check the permission or the facility');
    expect(acceptOutput).toContain('does not refuse the call');
    expect(acceptOutput).toContain('spacemolt shipping accept <shipment_id> [carrier=player|faction]');
    expect(acceptOutput).toContain('spacemolt shipping accept shipment-1 carrier=faction');
    expect(acceptOutput).not.toContain('Server help:');
    expect(acceptOutput).not.toContain('No error-registry entry is added');
    expect(acceptExplanation.stdout.join('\n')).toContain('Category: Missions');
    expect(acceptExplanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/accept');

    const debt = captureWriter();
    const debtExplanation = captureWriter();
    expect(showCommandHelp('shipping pay_debt', debt.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(
      showCommandExplanation('shipping pay_debt', debtExplanation.writer, BUNDLED_COMMAND_REGISTRY, { plain: true }),
    ).toBe(true);
    const debtOutput = debt.stdout.join('\n');
    expect(debtOutput).toContain(
      "Paying faction debt needs Manage Treasury and an active local Market Runner, or the faction's own active station market.",
    );
    expect(debtOutput).toContain('Reads and settlement escape paths do not require a Market Runner.');
    expect(debtOutput).toContain('does not check the facility or the permission');
    expect(debtOutput).toContain('does not refuse the call');
    expect(debtOutput).toContain('spacemolt shipping pay_debt [amount=...] [carrier=player|faction]');
    expect(debtOutput).not.toContain('shipping list');
    expect(debtOutput).not.toContain('shipping get');
    expect(debtOutput).not.toContain('shipping track');
    expect(debtOutput).not.toContain('shipping cancel');
    expect(debtOutput).not.toContain('shipping return');
    expect(debtOutput).not.toContain('shipping reclaim');
    expect(debtOutput).not.toContain('shipping deliver');
    expect(debtOutput).not.toContain('Server help:');
    expect(debtExplanation.stdout.join('\n')).toContain('Category: Missions');
    expect(debtExplanation.stdout.join('\n')).toContain('API route: POST /api/v2/spacemolt_shipping/pay_debt');
  });

  test('Generated API Commands excludes bundled nested command actions', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer, BUNDLED_COMMAND_REGISTRY);

    const output = capture.stdout.join('\n');
    const generatedIndex = output.indexOf('Generated API Commands');
    const generatedSection = generatedIndex === -1 ? '' : output.slice(generatedIndex);
    expect(generatedSection).not.toContain('shipping_quote');
    expect(generatedSection).not.toContain('arena_status');
    expect(generatedSection).not.toContain('arena_challenge');
    expect(generatedSection).not.toContain('arena status');
    expect(generatedSection).not.toContain('shipping accept');
    expect(generatedSection).not.toContain('shipping pay_debt');
    expect(generatedSection).toContain('shipping cancel');
    expect(generatedSection).not.toContain('shipping_accept');
    expect(generatedSection).not.toContain('shipping_cancel');
    expect(generatedSection).not.toContain('shipping_list_all');
    expect(generatedSection).not.toMatch(/\n {2}shipping_list(?:\s|\[)/);
    expect(generatedSection).not.toContain('shipping_reclaim');
    expect(generatedSection).not.toContain('shipping_profile');
    expect(generatedSection).not.toContain('shipping_block_carrier');
    expect(generatedSection).not.toContain('shipping_unblock_carrier');
    expect(generatedSection).not.toContain('shipping_list_blocked');
    expect(generatedSection).toContain('battle self_destruct');
    expect(generatedSection).not.toContain('battle_self_destruct');
    expect(generatedSection).not.toContain('ship_fit_preview');
    expect(generatedSection).not.toContain('ship_recruit_personnel');
    expect(generatedSection).not.toContain('ship_treat_personnel');
    expect(generatedSection).not.toContain('ship_transfer_personnel');
    expect(generatedSection).not.toContain('ship_faction_personnel');
    expect(generatedSection).not.toContain('salvage_claim_prize');
    expect(generatedSection).not.toContain('salvage_service_prize');
    expect(generatedSection).not.toContain('faction personnel');
    expect(generatedSection).not.toContain('faction create_buy_order');
    expect(generatedSection).not.toContain('facility upgrade');
    expect(generatedSection).not.toContain('station info');
    expect(generatedSection).not.toContain('facility set_contraband');
    expect(generatedSection).not.toContain('facility_set_contraband');
    expect(generatedSection).not.toContain('facility reset_contraband');
    expect(generatedSection).not.toContain('facility_reset_contraband');
    expect(generatedSection).not.toContain('station set_contraband');
    expect(generatedSection).not.toContain('station reset_contraband');
    expect(generatedSection).not.toContain('facility set_upkeep_bucket');
    expect(generatedSection).not.toContain('facility_set_upkeep_bucket');
  });

  test('showFullHelp emphasizes local help command discovery before server help', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('spacemolt help <command>        Local usage, args, route');
    expect(output).toContain(
      'spacemolt help <group>          Groups: nav, market, storage, combat, ship, facility, faction, info, misc',
    );
    expect(output).toContain('spacemolt commands --search fuel');
    expect(output).toContain('spacemolt help all              Full local command reference');
    expect(output).toContain('spacemolt help command=<name>   Local command help');
    expect(output).toContain('Live server help:');
    expect(output).toContain(
      'spacemolt server-help [topic]    Live gameserver help for an action, category, or keyword',
    );
    expect(output.indexOf('Command Discovery:')).toBeLessThan(output.indexOf('Live server help:'));
  });

  test('showFullHelp documents market subscription commands', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('market subscribe [base_id]');
    expect(output).toContain('market unsubscribe [base_id]');
    expect(output).toContain('market_update');
    expect(output).toContain('public liquidity');
  });

  test('analyze_market and faction query_trade_intel help state 0.618.0 book limits', () => {
    const analyzeDescription =
      "Get actionable trading insights at your current station. Insights only reference stations in systems you have visited. They show no other faction's private orders, no fuel sell orders, and no contraband you cannot trade at that station. Your own faction's Company Store can still appear, the same as on market view. Contraband you can trade at that station is included, including at a contraband-friendly station (pirate strongholds, Outer Rim stations, Treasure Cache). This is not a full market view snapshot (the full view hides contraband you cannot trade; incremental diffs still exclude fuel and items restricted by the station contraband policy) and not the market subscribe feed. Price data refreshes every 5 minutes (gameserver 0.651.1), so an insight can lag the newest trades by up to 5 minutes. Outlier trades are filtered against galaxy-wide prices.";
    const queryDescription =
      "Search your faction's market price database, or an allied faction's with source_faction_id. base_id accepts a station base ID or station POI ID. Auto-synced entries come from an online member docked at that station. They show no other faction's private orders, no fuel sell orders, and no contraband that member could not trade. Offline members do not refresh those entries. Contraband that member could trade is kept, including at a contraband-friendly station (pirate strongholds, Outer Rim stations, Treasure Cache). This is not a full market view snapshot (the full view hides contraband you cannot trade; incremental diffs still exclude fuel and items restricted by the station contraband policy) and not the market subscribe feed. Trade intel sharing ends at the treaty deadline, including for a faction that joined late. The client does not decide that the clause has expired and does not refuse the call.";

    const analyze = captureWriter();
    expect(showCommandHelp('market analyze', analyze.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const analyzeHelp = analyze.stdout.join('\n');
    expect(analyzeHelp).toContain(analyzeDescription);
    expect(analyzeHelp).toContain('(no args)');
    expect(analyzeHelp).not.toContain('[item_id] [page]');
    expect(analyzeHelp).not.toContain('top 10');
    expect(analyzeHelp).not.toContain('detailed single item');
    expect(analyzeHelp).not.toContain('the way view_market shows');
    expect(analyzeHelp).not.toContain('Fuel is excluded from the feed');
    expect(analyzeHelp).not.toContain('Arguments:');
    expect(analyzeHelp).not.toContain('Fields:');

    const query = captureWriter();
    expect(showCommandHelp('faction query_trade_intel', query.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );
    const queryHelp = query.stdout.join('\n');
    expect(queryHelp).toContain('Offline members do not refresh');
    expect(queryHelp).toContain('source_faction_id');
    expect(queryHelp).toContain('station base ID or station POI ID');
    expect(queryHelp).toContain('not a full market view snapshot');
    expect(queryHelp).not.toContain('what view_market showed');
    expect(queryHelp).not.toContain('Private Company Store orders are excluded');
    expect(queryHelp).toMatch(/Arguments:\n {2}base_id, item_id, station_name\n/);
    const fieldsIndex = queryHelp.indexOf('\nFields:\n');
    expect(fieldsIndex).toBeGreaterThan(-1);
    const serverHelpIndex = queryHelp.indexOf('\nServer help:');
    const fields =
      serverHelpIndex === -1 ? queryHelp.slice(fieldsIndex) : queryHelp.slice(fieldsIndex, serverHelpIndex);
    expect(fields).toContain('Filter by station name');
    expect(fields).toContain('limit');
    expect(fields).toContain('offset');
    expect(fields).toContain('source_faction_id');
    expect(fields).toContain('trade_intel_sharing treaty clause');
    expect(fields).not.toContain('ally_intel_opt_out');
    expect(fields).toContain('base_id');
    expect(fields).toContain('item_id');
    expect(fields).toContain('station_name');
    expect(fields).toContain('requires L2 Commerce Terminal');
    expect(queryHelp).toContain(queryDescription);

    const full = captureWriter();
    showFullHelp(full.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const fullHelp = full.stdout.join('\n');
    expect(fullHelp).toContain(`market analyze${' '.repeat(21)}Trading insights at current station`);
    expect(fullHelp).toContain('faction query_trade_intel [base_id=.. item_id=.. station_name=..]');
    expect(fullHelp).not.toContain('no fuel sell orders');
    expect(fullHelp).not.toContain('Offline members do not refresh');

    const market = captureWriter();
    expect(showCommandGroup('market', market.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(market.stdout.join('\n')).toContain('no fuel sell orders');

    const faction = captureWriter();
    expect(showCommandGroup('faction', faction.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    expect(faction.stdout.join('\n')).toContain('Offline members do not refresh');
  });

  test('full help Ship Exchange lists buy-order commands', () => {
    const capture = captureWriter();
    showFullHelp(capture.writer);
    const output = capture.stdout.join('\n');

    expect(output).toContain('ship_market place_buy_order <class_id> <price>');
    expect(output).toContain('ship_market buy_orders');
    expect(output).toContain('ship_market sell_to_order <order_id> <ship_id>');
    expect(output).toContain('ship_market cancel_buy_order <order_id>');
    expect(output).toContain('ship_market list_for_sale');
    expect(output).toContain('ship_market browse');
    expect(output).toContain('ship_market buy <id>');
    expect(output).toContain('ship_market cancel_listing <id>');
  });

  test('help catalog points mining constants at catalog_dump', () => {
    const capture = captureWriter();
    expect(showCommandHelp('catalog', capture.writer)).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain('Mining lock/selection constants are on catalog_dump (GET /api/catalog.json)');
    expect(output).toContain(RECIPE_VENUE_HELP);
    expect(output).not.toContain(
      'Recipe venue fields hand_craftable and produced_by_facility_ids are on catalog_dump, not this paginated command.',
    );
    expect(output).toContain(
      'Module entries do not list skill requirements. Skills do not gate fitting a module you own; slots, CPU, power, and module-specific limits such as one boarding-contact defense decide the fit.',
    );
    expect(output).toContain(
      'Hazard mining reduction and the hazard scan filter each use only the strongest fitted module. Hazard resistance adds to damage-type resistance and the total caps at 90%.',
    );
    expect(output).toContain(
      'A single module entry prints Rounds per item when rounds_per_item is a finite number, including 0, and omits that line when the key is absent.',
    );
    expect(output).toContain('rounds_per_item is omitted when one item fills the magazine.');
    expect(output).toContain('rounds_per_shot is omitted when the weapon fires one round.');
    expect(output).toContain(
      'It does not print 1 for an omitted key and does not compute how many items fill the magazine.',
    );
    expect(output).not.toContain('Hazard resistance uses only the strongest');
    expect(output).toContain('This does not change ship Piloting, recipe gates, or facility gates.');
    expect(output).toContain('A hull which omits piloting_required needs no Piloting skill.');
    expect(output).toContain('Piloting still applies when the catalog sends a level.');
    expect(output).toContain('The client does not check Piloting, the achievement, or the five hull ids.');
    expect(output).toContain('commissionable');
    expect(output).toContain('(ships|skills|recipes|items|facilities)');
    expect(output).toContain('type=skills id=refining');
    expect(output).not.toContain('type=mining');
  });

  test('help get_skills points at catalog', () => {
    const capture = captureWriter();
    expect(showCommandHelp('get_skills', capture.writer)).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain('catalog');
  });

  test('help inspect points skills, recipes, and facilities at catalog', () => {
    const capture = captureWriter();
    expect(showCommandHelp('inspect', capture.writer)).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain(
      'Look up skills, recipes, and facilities with catalog, not inspect: spacemolt catalog type=skills id=refining, spacemolt catalog type=recipes, or spacemolt catalog type=facilities.',
    );
    expect(output).toContain(
      'A catalog block on this response uses type items for an item or module, and type ships for a ship class.',
    );
    expect(output).toContain(
      'spacemolt inspect <id>  (package:<id>, item, module, ship class, system, POI, or docked base)',
    );
    expect(output).toContain('spacemolt inspect iron_ore');
    expect(output).toContain('See also:');
    expect(output).toContain('catalog');
    expect(output).not.toContain('catalog entry');
    expect(output).not.toContain('_direct');
    expect(output).not.toContain('kind=');
    expect(output).not.toContain('inspect type=');
  });

  test('help catalog_dump documents the public dump cache and mining formulas', () => {
    const capture = captureWriter();
    expect(showCommandHelp('catalog_dump', capture.writer)).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain('Public endpoint');
    expect(output).toContain('1 request/minute/IP');
    expect(output).toContain(
      'A revalidation which sends If-None-Match and receives 304 does not count against that 1-per-minute limit.',
    );
    expect(output).toContain('Only a full download does.');
    expect(output).toContain(
      'A full download that is refused is still 429, Rate limited — 1 request per minute per IP.',
    );
    expect(output).toContain('cached locally for one hour');
    expect(output).toContain('refresh=true');
    expect(output).toContain('get_guide miner');
    expect(output).toContain('rare_ore_access');
    expect(output).toContain('deep_core_access');
    expect(output).toContain(RECIPE_VENUE_HELP);
    expect(output).not.toContain('is dump-only');
    expect(output).toContain('no longer include required_skills');
    expect(output).toContain("--jq '.recipes[] | {id,facility_only,category,produced_by_facility_ids}'");
    expect(output).not.toContain("--jq '.recipes[] | {id,hand_craftable,produced_by_facility_ids}'");
    expect(output).toContain("--jq '.skills[] | {id,name,description}'");
  });

  test('help craft documents field-workshop venues and the second skill', () => {
    const capture = captureWriter();
    expect(showCommandHelp('craft', capture.writer)).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain(
      'a field-workshop hull can craft recipes whose facility_only is false and whose category is not Ship Passive',
    );
    expect(output).not.toContain('hand-craftable recipes');
    expect(output).toContain(
      'Facility-only recipes, package recipes, package_ids, output_package_label, and facility_id are refused there.',
    );
    expect(output).toContain('A Ship Passive recipe cannot be hand-crafted.');
    expect(output).toContain('The client does not check facility_only or the category and does not refuse the call.');
    expect(output).toContain('Station Workshop speed and gives the same XP.');
    expect(output).toContain(WORKSHOP_SECOND_SKILL_HELP);
    expect(output).not.toContain('1.0 at level 0');
    expect(output).not.toContain('5.0 at level 100');
  });

  test('help list_battles documents public history without a login', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.list_battles;
    const listed = BUNDLED_COMMAND_REGISTRY.allCommands.list_battles;
    const description = config?.description ?? '';
    expect(listed && 'description' in listed ? listed.description : undefined).toBe(description);
    expect(description).toContain(
      "This is public history. A capture row is not the caller's prize. Call claim_prize only with a prize_id from a capture you took.",
    );
    expect(description).toContain("Omitting category uses the server's default feed");
    expect(description).toContain('Wildlife are not boarding captures');
    expect(description).toContain('do not combine category=wildlife with captured=true');
    expect(description).toContain('battle history temporarily unavailable');
    expect(description).toContain('existing 503 policy');
    expect(description).toContain('participant names only');
    expect(description).toContain('any letter case');
    expect(description).toContain('does not look up a system id');
    expect(description).toContain('does not change case');
    expect(description).toContain('invalid system');
    expect(description).toContain('The server message prints as sent');
    expect(description).toContain('search stays a participant name, not a system');
    expect(description).not.toContain('status');
    expect(description).not.toContain('station');
    expect(description).not.toContain('pirate, pvp, and police');
    expect(description).not.toContain('not wildlife or arena');
    expect(description).not.toContain('Do not use that pair as the example');
    expect(description).not.toContain('`');
    expect(config?.example).toContain('list_battles captured=true');
    expect(config?.example).toContain('category=arena captured=true');
    expect(config?.example).toContain('search=Probe offset=20 limit=20');
    expect(config?.example).toContain('category=wildlife limit=20');
    expect(config?.example).toContain('system=Sol');
    expect(config?.example).not.toContain('category=wildlife captured=true');
    expect(config?.usage).toContain('[system=id-or-name]');
    expect(config?.usage).not.toContain('status');
    expect(config?.usage).not.toContain('station');
    expect(description).toContain('battle list is a different logged-in command');
    expect(config?.seeAlso).toEqual(['get_battle_summary', 'get_battle_log', 'claim_prize', 'battle_list']);
    expect(config?.usage).toContain('[category=pirate|pvp|police|wildlife|arena]');

    const capture = captureWriter();
    expect(showCommandHelp('list_battles', capture.writer, undefined, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain(
      "This is public history. A capture row is not the caller's prize. Call claim_prize only with a prize_id from a capture you took.",
    );
    expect(output).toContain("Omitting category uses the server's default feed");
    expect(output).toContain('Wildlife are not boarding captures');
    expect(output).toContain('do not combine category=wildlife with captured=true');
    expect(output).toContain('battle history temporarily unavailable');
    expect(output).toContain('existing 503 policy');
    expect(output).toContain('participant names only');
    expect(output).toContain('spacemolt list_battles [search=name] [category=pirate|pvp|police|wildlife|arena]');
    expect(output).toContain('[system=id-or-name]');
    expect(output).toContain('System id or system name, any letter case.');
    expect(output).not.toContain('status');
    expect(output).not.toContain('station');
    expect(output).toContain('battle list is a different logged-in command');
    expect(output).toContain('See also: get_battle_summary, get_battle_log, claim_prize, battle list');
    expect(output).not.toContain('pirate, pvp, and police');
    expect(output).not.toContain('not wildlife or arena');
    expect(output).not.toContain('Do not use that pair as the example');
    expect(output).not.toContain('category=wildlife captured=true');
    expect(output).not.toContain('`');
  });

  test('help battle list documents the logged-in galaxy list', () => {
    const capture = captureWriter();
    expect(showCommandHelp('battle list', capture.writer, undefined, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain('This is not list_battles');
    expect(output).toContain('GET /api/battles');
    expect(output).toContain('POST /api/v2/spacemolt_battle/list');
    expect(output).toContain('Do not send all unless you passed it');
    expect(output).toContain('including false');
    expect(output).toContain('past 10000');
    expect(output).toContain('from 100000');
    expect(output).toContain('spacemolt battle list');
    expect(output).toContain('does not print spacemolt list_battles');
    expect(output).toContain('unknown system');
    expect(output).toContain('status (all|active|completed)');
    expect(output).toContain('category (pvp|pirate|police|wildlife|pve|npc|arena)');
    expect(output).toContain('It is not a station id');
    expect(output).toContain('false is not dropped');
    expect(output).not.toContain('captured=false is not a negative filter');
    expect(output).not.toContain('`');
    expect(output).toContain('See also: list_battles, get_battle_summary, get_battle_log');
  });

  test('help battle subscribe documents the account feed and not a singular category', () => {
    const capture = captureWriter();
    expect(showCommandHelp('battle subscribe', capture.writer, undefined, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    expect(output).toContain('POST /api/v2/spacemolt_battle/subscribe');
    expect(output).toContain('Do not poll each pilot');
    expect(output).toContain('categories=pvp,pirate');
    expect(output).toContain('Do not send category');
    expect(output).toContain('does not open a WebSocket');
    expect(output).toContain('--follow');
    expect(output).toContain('types combat');
    expect(output).not.toContain('`');

    const stop = captureWriter();
    expect(showCommandHelp('battle unsubscribe', stop.writer, undefined, { plain: true })).toBe(true);
    const unsub = stop.stdout.join('\n');
    expect(unsub).toContain('POST /api/v2/spacemolt_battle/unsubscribe');
    expect(unsub).toContain('body stays empty');
    expect(unsub).toContain('does not open a WebSocket');
    expect(unsub).not.toContain('`');
  });

  test('showFullHelp includes cache sections near command discovery', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('Dynamic API Commands:');
    expect(output).toContain('Safe generated commands bundled with this CLI are available immediately.');
    expect(output).toContain('spacemolt sync-api              Discover API routes published after this CLI release');
    expect(output).toContain('Accepted cached routes replace the generated fallback catalog.');
    expect(output).not.toContain('Cached v2 routes appear in help, command search, completion, and dispatch.');
    expect(output).not.toContain('spacemolt commands --search api');
    expect(output).not.toContain('spacemolt help <generated>');
    expect(output).toContain('ID Cache:');
    expect(output).toContain(
      'spacemolt ids <kind> [--search text]  Show or filter cached poi/system/item/player/ship/faction/drone/wreck/facility/listing/package IDs',
    );
    expect(output).toContain('spacemolt where-can-i <item>          Search cached item sightings');
    expect(output).toContain('Payload fields match exact id/name by default.');
    expect(output).toContain('system/poi use unique prefix only (never substring)');
    expect(output).toContain('Completion, ids, and where-can-i stay fuzzy always.');
  });

  test('showFullHelp documents automation output semantics', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain('--json, -j          Full API response as JSON');
    expect(output).toContain('--raw-notifications');
    expect(output).toContain('Render raw notification streams');
    expect(output).toContain('--verbose-notifications');
    expect(output).toContain('omitted-field hints');
    expect(output).toContain('--follow');
    expect(output).toContain('10-second HTTP polling');
    expect(output).toContain('--jq <expr>         Extract with path syntax');
    expect(output).toContain(
      '--fuzzy             Auto-resolve simple --jq paths to similar keys (jq only; not ID soft match)',
    );
    expect(output).toContain(
      '--fuzzy-ids         Soft ID-cache payload match (prefix/substring; system/poi prefix-only); default is exact id/name only',
    );
    expect(output).toContain('--no-fuzzy-ids      Force exact-only ID resolution (override env/config)');
    expect(output).toContain('--keys [path]       List available keys at a JSON dotpath');
    expect(output).toContain('--search');
    expect(output).toContain('--search-keys');
    expect(output).toContain('--search-values');
    expect(output).toContain('--search-regex');
    expect(output).toContain('Extract with path syntax');
    expect(output).toContain('Search projections print jq paths and values.');
    expect(output).toContain('--field/--fields output only the selected projection, even with --json/--format=json.');
    expect(output).toContain('SPACEMOLT_OUTPUT    Set to json for full API response JSON');
    expect(output).toContain('SPACEMOLT_FUZZY_IDS Soft ID-cache payload match when true/1');
    expect(output).toContain(
      'System/POI IDs: exact id/name by default; --fuzzy-ids allows unique prefix only (never substring)',
    );
  });

  test('showFullHelp documents named profile environment without session path override', () => {
    const capture = captureWriter();

    showFullHelp(capture.writer);

    const output = capture.stdout.join('\n');
    expect(output).toContain("Use 'SPACEMOLT_PROFILE=<name>' when scripts share one named session");
    expect(output).toContain("Use 'profile default <name>' to save the default named session");
    expect(output).toContain('SPACEMOLT_PROFILE   Named session profile (overridden by --profile)');
    expect(output).not.toContain('SPACEMOLT_SESSION');
    expect(output).not.toContain('session.json');
  });

  test('displayError renders retry, auth, and quiet branches', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError('travel', { code: 'rate_limited', message: 'Slow down', retry_after: 2 }, { context });
    expect(capture.stdout.join('\n')).toContain('2026-05-20T00:00:00.000Z');
    expect(capture.stderr.join('\n')).toContain('Wait 2.0 seconds before retrying.');
    expect(capture.stderr.join('\n')).toContain('Suggestion:');
    expect(`${capture.stdout.join('\n')}\n${capture.stderr.join('\n')}`).not.toContain('\x1b[');

    const retryable = captureWriter();
    displayError(
      'travel',
      { code: 'no_fuel', message: 'No fuel' },
      { context: { ...context, writer: retryable.writer } },
    );
    expect(retryable.stderr.join('\n')).toContain('This error may be retryable.');

    const auth = captureWriter();
    displayError(
      'travel',
      { code: 'not_authenticated', message: 'Login required' },
      { context: { ...context, writer: auth.writer } },
    );
    expect(auth.stderr.join('\n')).toContain('This is an authentication error.');

    const quiet = captureWriter();
    displayError(
      'travel',
      { code: 'not_authenticated', message: 'Login required' },
      {
        context: { ...context, writer: quiet.writer, output: { quiet: true, plain: true } },
      },
    );
    expect(quiet.stdout).toEqual([]);
    expect(quiet.stderr.join('\n')).toContain('Login required');
    expect(quiet.stderr.join('\n')).not.toContain('Suggestion:');
    expect(quiet.stderr.join('\n')).not.toContain('This is an authentication error.');
    expect(quiet.stderr.join('\n')).not.toContain('\x1b[');
  });

  test('displayError treats service_unavailable as retryable, not an authentication error', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'travel',
      {
        code: 'service_unavailable',
        message: 'The authentication provider is temporarily unreachable.',
        retry_after: 8,
      },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [service_unavailable]');
    expect(output).toContain('Wait 8.0 seconds before retrying.');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('Do not change your password');
    expect(output).not.toContain('This is an authentication error.');
    expect(output).not.toContain('Run "spacemolt login"');
    expect(output.toLowerCase()).not.toContain('authentication error');
  });

  test('displayError does not append the password suggestion for a flat 503 string code', () => {
    const capture = captureWriter();
    displayError(
      'travel',
      {
        code: 'battle history temporarily unavailable',
        message: 'battle history temporarily unavailable',
        retry_after: 5,
      },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [battle history temporarily unavailable]');
    expect(output).toContain('Wait 5.0 seconds before retrying.');
    expect(output).not.toContain('Do not change your password');
    expect(output).not.toContain('Suggestion:');
    expect(output).not.toContain('service_unavailable');
  });

  test('displayError gives invalid_payload a parameter spelling suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'facility_upgrade',
      { code: 'invalid_payload', message: 'Unknown parameter "facilty_id". Valid parameters: facility_id.' },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [invalid_payload]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('Check parameter names and spelling');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError renders malformed API errors without undefined placeholders', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError('get_status', { detail: 'temporarily unavailable' }, { context });

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [api_error]: temporarily unavailable');
    expect(output).not.toContain('undefined');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError suggests building a faction fuel bunker for no_fuel_bunker', () => {
    const capture = captureWriter();
    displayError(
      'craft',
      { code: 'no_fuel_bunker', message: 'no fuel bunker' },
      { context: displayErrorContext(capture.writer) },
    );
    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [no_fuel_bunker]: no fuel bunker');
    expect(output).toContain('Build a faction fuel bunker at that station first.');
    expect(output).toContain('spacemolt faction build');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError points faction_full at the server message', () => {
    const capture = captureWriter();
    displayError(
      'faction join',
      { code: 'faction_full', message: 'Faction is full (member cap 40)' },
      { context: displayErrorContext(capture.writer) },
    );
    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [faction_full]: Faction is full (member cap 40)');
    expect(output).toContain('The server message states the member cap.');
    expect(output).toContain('members_limit is the member-list page size, not that cap.');
    expect(output).not.toContain('20');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError gives transit and fleet movement errors actionable suggestions', () => {
    const baseContext: CliRuntimeContext = {
      env: {},
      writer: captureWriter().writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    const transit = captureWriter();
    displayError(
      'mine',
      { code: 'in_transit', message: 'Ship is in transit', retry_after: 12 },
      { context: { ...baseContext, writer: transit.writer } },
    );

    expect(transit.stderr.join('\n')).toContain('Wait 12.0 seconds before retrying.');
    expect(transit.stderr.join('\n')).toContain('Wait for arrival, then rerun the command.');
    expect(transit.stderr.join('\n')).toContain('spacemolt get_status');

    const fleetMoved = captureWriter();
    displayError(
      'mine',
      { code: 'fleet_moved', message: 'Fleet moved before this command completed' },
      { context: { ...baseContext, writer: fleetMoved.writer } },
    );

    expect(fleetMoved.stderr.join('\n')).toContain('Your fleet moved while the command was pending.');
    expect(fleetMoved.stderr.join('\n')).toContain('spacemolt get_status');
  });

  test('displayError gives in_fleet auto-dock errors a fleet-leader suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'mine',
      { code: 'in_fleet', message: 'Only the fleet leader can change dock state while in a fleet.' },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [in_fleet]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('fleet leader');
    expect(output).toContain('spacemolt fleet leave');
    expect(output).toContain('controls dock state');
    expect(output).not.toContain('non-leader tow');
  });

  test('displayError keeps the invalid_username server message', () => {
    const message = 'Names cannot include staff wording.';
    const suggestion =
      'The server message is the reason. A username can be rejected for the register character rules, for profanity, sexual content, or hate speech, or for a staff-like name.';
    for (const command of ['register', 'set_status', 'set status']) {
      const capture = captureWriter();
      displayError(command, { code: 'invalid_username', message }, { context: displayErrorContext(capture.writer) });
      const output = capture.stderr.join('\n');
      expect(output).toContain(`Error [invalid_username]: ${message}`);
      expect(output.split('\n').find((line) => line.includes('Suggestion:'))).toBe(`Suggestion: ${suggestion}`);
      expect(output).not.toContain('3-20');
      expect(output).not.toContain('alphanumeric');
      expect(output).not.toContain('status message');
    }
  });

  test('displayError gives distress_signal in_fleet a non-leader tow suggestion', () => {
    const message = 'Only the fleet leader can change dock state while in a fleet.';
    const capture = captureWriter();
    displayError('distress_signal', { code: 'in_fleet', message }, { context: displayErrorContext(capture.writer) });

    const output = capture.stderr.join('\n');
    expect(output).toContain(`Error [in_fleet]: ${message}`);
    expect(output).toContain('Suggestion:');
    expect(output).toContain('A non-leader tow fails with in_fleet');
    expect(output).toContain('spacemolt fleet leave');
    expect(output).not.toContain('This error may be retryable.');
    const suggestion = output.split('\n').find((line) => line.includes('Suggestion:'));
    expect(suggestion).toContain('fleet leave');
    expect(suggestion).not.toContain('controls dock state');

    const grouped = captureWriter();
    displayError('distress signal', { code: 'in_fleet', message }, { context: displayErrorContext(grouped.writer) });
    const groupedOutput = grouped.stderr.join('\n');
    expect(groupedOutput).toContain(`Error [in_fleet]: ${message}`);
    expect(groupedOutput).toContain('A non-leader tow fails with in_fleet');
    expect(groupedOutput.split('\n').find((line) => line.includes('Suggestion:'))).not.toContain('controls dock state');
  });

  test('displayError gives station_under_attack a wait-then-retry suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError('dock', { code: 'station_under_attack', message: 'Station is under attack.' }, { context });

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [station_under_attack]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('faction-mate');
    expect(output).toContain('same command');
    expect(output).toContain('spacemolt get_status');
    expect(output).toMatch(/wait|blast doors/i);
    expect(output).toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');

    const quiet = captureWriter();
    displayError(
      'dock',
      { code: 'station_under_attack', message: 'Station is under attack.' },
      {
        context: { ...context, writer: quiet.writer, output: { quiet: true, plain: true } },
      },
    );
    expect(quiet.stderr.join('\n')).toContain('Error [station_under_attack]:');
    expect(quiet.stderr.join('\n')).not.toContain('Suggestion:');
    expect(quiet.stderr.join('\n')).not.toContain('This error may be retryable.');

    const grouped = captureWriter();
    displayError(
      'storage deposit',
      { code: 'station_under_attack', message: 'Station is under attack.' },
      { context: { ...context, writer: grouped.writer } },
    );
    expect(grouped.stderr.join('\n')).toContain('Suggestion:');
    expect(grouped.stderr.join('\n')).toContain(
      'Next: run "spacemolt get_status" or "spacemolt get_cargo" or "spacemolt list_ships".',
    );
  });

  test('displayError gives station_in_battle a wait-until-the-battle-ends suggestion', () => {
    const error = {
      code: 'station_in_battle',
      message: 'Station is in a battle.',
      details: { battle_id: 'not-parsed', retry: 4 },
    };
    const suggestions = new Map<string, string | undefined>();
    for (const command of ['leave_faction', 'dismantle_outpost', 'trade_offer', 'faction leave'] as const) {
      const capture = captureWriter();
      displayError(command, error, { context: displayErrorContext(capture.writer) });
      const output = capture.stderr.join('\n');
      expect(output).toContain('Error [station_in_battle]: Station is in a battle.');
      expect(output).not.toContain('not-parsed');
      expect(output).not.toContain('battle_id');
      expect(output).not.toContain('seconds before retrying');
      expect(output).toContain('This error may be retryable.');
      expect(output).not.toContain('This is an authentication error.');
      const suggestion = output.split('\n').find((line) => line.includes('Suggestion:'));
      expect(suggestion).toBe('Suggestion: Wait until the battle ends, then retry.');
      suggestions.set(command, suggestion);
    }
    expect(suggestions.get('leave_faction')).toBe(suggestions.get('dismantle_outpost'));
    expect(suggestions.get('leave_faction')).toBe(suggestions.get('trade_offer'));
    expect(suggestions.get('leave_faction')).toBe(suggestions.get('faction leave'));

    const quiet = captureWriter();
    displayError('leave_faction', error, {
      context: displayErrorContext(quiet.writer, { quiet: true, plain: true }),
    });
    const quietOutput = quiet.stderr.join('\n');
    expect(quietOutput).toContain('Error [station_in_battle]');
    expect(quietOutput).not.toContain('Suggestion:');
    expect(quietOutput).not.toContain('This error may be retryable.');
    expect(quietOutput).not.toContain('not-parsed');
  });

  test('displayError gives challenge_locked a READY-trial suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'arena fight',
      { code: 'challenge_locked', message: 'Locked. Win First Blood before starting this trial.' },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [challenge_locked]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt arena challenges');
    expect(output).toContain('READY');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
    expect(output).not.toContain('arena_challenges');
  });

  test('displayError gives arena_rule a loadout-rules suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'use_item',
      { code: 'arena_rule', message: 'That consumable is banned in this arena trial.' },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [arena_rule]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt arena challenges');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
    expect(output).not.toContain('arena_challenges');

    const quiet = captureWriter();
    displayError(
      'use_item',
      { code: 'arena_rule', message: 'That consumable is banned in this arena trial.' },
      {
        context: { ...context, writer: quiet.writer, output: { quiet: true, plain: true } },
      },
    );
    expect(quiet.stderr.join('\n')).toContain('Error [arena_rule]:');
    expect(quiet.stderr.join('\n')).not.toContain('Suggestion:');
    expect(quiet.stderr.join('\n')).not.toContain('This error may be retryable.');
  });

  test('displayError gives rule_hull_tier a loadout-rule suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'arena fight',
      { code: 'rule_hull_tier', message: 'Pilot Alice on Hull Foo breaks rule hull_tier.' },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [rule_hull_tier]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt arena challenges');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
    expect(output).not.toContain('arena_challenges');

    const quiet = captureWriter();
    displayError(
      'arena fight',
      { code: 'rule_hull_tier', message: 'Pilot Alice on Hull Foo breaks rule hull_tier.' },
      {
        context: { ...context, writer: quiet.writer, output: { quiet: true, plain: true } },
      },
    );
    expect(quiet.stderr.join('\n')).toContain('Error [rule_hull_tier]:');
    expect(quiet.stderr.join('\n')).not.toContain('Suggestion:');
    expect(quiet.stderr.join('\n')).not.toContain('This error may be retryable.');
  });

  test('displayError gives rule_no_drones the same fight-start family suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'arena fight',
      { code: 'rule_no_drones', message: 'Pilot Alice on Hull Foo breaks rule no_drones.' },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [rule_no_drones]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt arena challenges');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
    expect(output).not.toContain('arena_challenges');
  });

  test('displayError gives deposit_too_sparse a mining-array suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'mine',
      { code: 'deposit_too_sparse', message: 'This deposit is too sparse for your mining array.' },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [deposit_too_sparse]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt get_poi');
    expect(output).toContain('spacemolt uninstall_mod');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');

    const quiet = captureWriter();
    displayError(
      'mine',
      { code: 'deposit_too_sparse', message: 'This deposit is too sparse for your mining array.' },
      {
        context: { ...context, writer: quiet.writer, output: { quiet: true, plain: true } },
      },
    );
    expect(quiet.stderr.join('\n')).toContain('Error [deposit_too_sparse]:');
    expect(quiet.stderr.join('\n')).not.toContain('Suggestion:');
    expect(quiet.stderr.join('\n')).not.toContain('This error may be retryable.');
  });

  test('displayError gives cpu_exceeded a fit-capacity suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError('uninstall_mod', { code: 'cpu_exceeded', message: 'Need 12 more CPU' }, { context });

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [cpu_exceeded]');
    expect(output).toContain('Need 12 more CPU');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt get_ship');
    expect(output).toContain('spacemolt uninstall_mod');
    expect(output).toContain('active ship');
    expect(output).toContain('ship_id=<ship_id>');
    expect(output).toContain("while docked at that ship's station");
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
  });

  test('displayError gives power_exceeded a fit-capacity suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError('install_mod', { code: 'power_exceeded', message: 'Need 12 more power' }, { context });

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [power_exceeded]');
    expect(output).toContain('Need 12 more power');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt get_ship');
    expect(output).toContain('spacemolt uninstall_mod');
    expect(output).toContain('active ship');
    expect(output).toContain('ship_id=<ship_id>');
    expect(output).toContain("while docked at that ship's station");
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
  });

  test('displayError gives cargo_capacity_exceeded a hold-capacity suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'install_mod',
      { code: 'cargo_capacity_exceeded', message: 'Need 12 more cargo capacity' },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [cargo_capacity_exceeded]');
    expect(output).toContain('Need 12 more cargo capacity');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt get_ship');
    expect(output).toContain('spacemolt uninstall_mod');
    expect(output).toContain('spacemolt install_mod');
    expect(output).not.toContain('spacemolt loot_wreck');
    expect(output).not.toContain('spacemolt wreck loot');
    expect(output).not.toContain('storage_loot');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
  });

  test('displayError gives no_space a loot hold-full suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError('wreck loot', { code: 'no_space', message: 'No room in the hold.' }, { context });

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [no_space]');
    expect(output).toContain('No room in the hold.');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('untouched');
    expect(output).toContain('spacemolt get_ship');
    expect(output).toContain('spacemolt wreck loot');
    expect(output).not.toContain('spacemolt loot_wreck');
    expect(output).toContain('spacemolt install_mod');
    expect(output).not.toContain('storage_loot');
    expect(output).not.toContain('delivery=storage');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
  });

  test('displayError gives cargo_full a hold-space suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError('buy', { code: 'cargo_full', message: 'No room in the hold.' }, { context });

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [cargo_full]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt get_ship');
    expect(output).toContain('spacemolt sell');
    expect(output).toContain('spacemolt jettison');
    expect(output).toContain('spacemolt buy');
    expect(output).toContain('delivery=storage');
    expect(output).not.toContain('storage_loot');
    expect(output).not.toContain('deliver_to');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
  });

  test('displayError states the persist_failed nothing-changed contract', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError('buy', { code: 'persist_failed', message: 'Could not confirm transaction persistence' }, { context });

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [persist_failed]');
    expect(output).toContain('Could not confirm transaction persistence');
    expect(output).toContain(
      'Suggestion: The server could not save the change. Nothing was charged, moved or changed. Check your state with "spacemolt get_status", then retry.',
    );
    expect(output).toContain('This error may be retryable.');
    expect(output).not.toContain('Verify your state');
    expect(output).not.toContain('before retrying the transaction');
  });

  test('displayError tells users to verify state before retrying persist_timeout', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError('buy', { code: 'persist_timeout', message: 'Could not confirm transaction persistence' }, { context });

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [persist_timeout]');
    expect(output).toContain('Verify your state');
    expect(output).toContain('spacemolt get_status');
    expect(output).toContain('This error may be retryable.');
  });

  test('displayError preserves ambiguous bucket guidance instead of target not found suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'storage',
      {
        code: 'invalid_target',
        message: 'Storage Extension bucket name "Reserve" is ambiguous; pass the bucket id instead.',
      },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Storage Extension bucket name "Reserve" is ambiguous');
    expect(output).toContain('pass the bucket id');
    expect(output).not.toContain('Target not found');
  });

  test('displayError gives attack invalid_target a nearby and battle suggestion', () => {
    const capture = captureWriter();
    displayError(
      'attack',
      { code: 'invalid_target', message: 'Target not found' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [invalid_target]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('get_nearby');
    expect(output).toContain('Only ships at that POI can attack into a battle already running there.');
    expect(output).toContain('get_battle_status');
    expect(output).toContain('who is not at your POI still returns this error');
    expect(output).not.toContain('already running in this system');
    expect(output).not.toContain('scan');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError gives attack own_faction_station a do-not-attack overlay', () => {
    const capture = captureWriter();
    displayError(
      'attack',
      { code: 'own_faction_station', message: 'fixture-not-a-server-quote' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [own_faction_station]');
    expect(output).toContain('fixture-not-a-server-quote');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt attack');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError gives battle_engage own_faction_station an omit-side overlay', () => {
    const capture = captureWriter();
    displayError(
      'battle_engage',
      { code: 'own_faction_station', message: 'fixture-not-a-server-quote' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [own_faction_station]');
    expect(output).toContain('fixture-not-a-server-quote');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('Omit side_id');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError prints recruitment_suspended as the server sent it', () => {
    const capture = captureWriter();
    const message =
      'Recruitment is suspended until circuit boards are supplied. Grace was 12 seconds and demand was 75 boards.';
    displayError(
      'faction join',
      { code: 'recruitment_suspended', message },
      { context: displayErrorContext(capture.writer) },
    );
    const output = capture.stderr.join('\n');
    expect(output).toContain(`Error [recruitment_suspended]: ${message}`);
    expect(output).toContain('faction info');
    expect(output).toContain('recruitment_upkeep');
    expect(output).toContain('The server message prints as sent');
    expect(output).toContain('Do not parse a board count or a grace time out of it');
    expect(output).not.toContain('This error may be retryable.');
    expect(output.match(/75/g)?.length).toBe(1);
    expect(output).not.toContain('86400');
  });

  test('displayError keeps a ban message and does not call it retryable or an authentication error', () => {
    const message = 'Banned: fixture-reason. Ends 2099-01-01. Appeal at https://discord.example/fixture.';
    const commands = ['login', 'register', 'claim', 'login_token', 'mine'] as const;
    for (const code of ['player_banned', 'account_banned'] as const) {
      for (const command of commands) {
        const capture = captureWriter();
        displayError(command, { code, message }, { context: displayErrorContext(capture.writer) });
        const output = capture.stderr.join('\n');
        expect(output).toContain(`Error [${code}]: ${message}`);
        expect(output.split(message).length - 1).toBe(1);
        expect(output).toContain('cannot log in until the ban ends');
        expect(output).toContain('should not be retried');
        expect(output).toContain('The server message prints as sent');
        expect(output).not.toContain('This error may be retryable.');
        expect(output).not.toContain('This is an authentication error.');
        expect(output).not.toContain('Run "spacemolt login"');
      }
    }

    const quiet = captureWriter();
    displayError(
      'login',
      { code: 'account_banned', message },
      { context: displayErrorContext(quiet.writer, { quiet: true, plain: true }) },
    );
    const quietOutput = quiet.stderr.join('\n');
    expect(quietOutput).toContain(`Error [account_banned]: ${message}`);
    expect(quietOutput).not.toContain('Suggestion:');
    expect(quietOutput).not.toContain('This error may be retryable.');
    expect(quietOutput).not.toContain('This is an authentication error.');
    expect(quietOutput).not.toContain('Run "spacemolt login"');
  });

  test('displayError keeps a starter_ship message and does not call it retryable or an authentication error', () => {
    const message = 'server-starter-ship-message';
    const commands = ['attack', 'battle engage', 'battle_engage', 'drone upload', 'mine'] as const;
    for (const command of commands) {
      const capture = captureWriter();
      displayError(command, { code: 'starter_ship', message }, { context: displayErrorContext(capture.writer) });
      const output = capture.stderr.join('\n');
      expect(output).toContain(`Error [starter_ship]: ${message}`);
      expect(output.split(message).length - 1).toBe(1);
      expect(output).toContain('Fly any other ship to attack.');
      expect(output).toContain(
        'A starter ship can still defend and can still fight pirates, police, creatures, and arena matches.',
      );
      expect(output).toContain('The server message prints as sent.');
      expect(output).not.toContain('This error may be retryable.');
      expect(output).not.toContain('This is an authentication error.');
      expect(output).not.toContain('Run "spacemolt login"');
      expect(output).not.toMatch(/\b(frigate|corvette|hauler|fighter|shuttle)\b/i);
    }

    const quiet = captureWriter();
    displayError(
      'attack',
      { code: 'starter_ship', message },
      { context: displayErrorContext(quiet.writer, { quiet: true, plain: true }) },
    );
    const quietOutput = quiet.stderr.join('\n');
    expect(quietOutput).toContain(`Error [starter_ship]: ${message}`);
    expect(quietOutput).not.toContain('Suggestion:');
    expect(quietOutput).not.toContain('This error may be retryable.');
    expect(quietOutput).not.toContain('This is an authentication error.');
    expect(quietOutput).not.toContain('Run "spacemolt login"');
  });

  test('displayError keeps a commission_failed message and does not call it a failed save', () => {
    const message = 'server-commission-failed-message';
    const commands = ['commission ship', 'commission_ship', 'mine', 'buy'] as const;
    for (const command of commands) {
      const capture = captureWriter();
      displayError(command, { code: 'commission_failed', message }, { context: displayErrorContext(capture.writer) });
      const output = capture.stderr.join('\n');
      expect(output).toContain(`Error [commission_failed]: ${message}`);
      expect(output.split(message).length - 1).toBe(1);
      expect(output).toContain('The order was refused.');
      expect(output).toContain('Nothing was taken from faction storage or the treasury.');
      expect(output).toContain('The server message is the reason.');
      expect(output).not.toContain('persist_failed');
      expect(output).not.toContain('=== Missing materials ===');
      expect(output).not.toContain('This error may be retryable.');
      expect(output).not.toContain('This is an authentication error.');
      expect(output).not.toContain('Run "spacemolt login"');
      expect(output).not.toMatch(/retry the save|then retry/i);
    }

    const quiet = captureWriter();
    displayError(
      'commission ship',
      { code: 'commission_failed', message },
      { context: displayErrorContext(quiet.writer, { quiet: true, plain: true }) },
    );
    const quietOutput = quiet.stderr.join('\n');
    expect(quietOutput).toContain(`Error [commission_failed]: ${message}`);
    expect(quietOutput).not.toContain('Suggestion:');
    expect(quietOutput).not.toContain('This error may be retryable.');
    expect(quietOutput).not.toContain('This is an authentication error.');
    expect(quietOutput).not.toContain('Run "spacemolt login"');
  });

  test('displayError gives faction join own_faction_station a leave-then-retry overlay', () => {
    const capture = captureWriter();
    displayError(
      'faction join',
      { code: 'own_faction_station', message: 'fixture-not-a-server-quote' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [own_faction_station]');
    expect(output).toContain('fixture-not-a-server-quote');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt faction join');
    expect(output).not.toContain('spacemolt join_faction');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError gives join_faction own_faction_station the generic suggestion', () => {
    const capture = captureWriter();
    displayError(
      'join_faction',
      { code: 'own_faction_station', message: 'fixture-not-a-server-quote' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [own_faction_station]');
    expect(output).toContain('fixture-not-a-server-quote');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('On faction join');
    expect(output).toContain('On battle engage, omit side_id');
    expect(output).not.toContain('spacemolt faction join');
    expect(output).not.toContain('spacemolt join_faction');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError gives repair own_faction_station the generic three-way suggestion', () => {
    const capture = captureWriter();
    displayError(
      'repair',
      { code: 'own_faction_station', message: 'fixture-not-a-server-quote' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [own_faction_station]');
    expect(output).toContain('fixture-not-a-server-quote');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('On battle engage, omit side_id');
    expect(output).not.toContain('Do not retry "spacemolt attack"');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError gives repair player_not_found a shared unseen-pilot suggestion', () => {
    const capture = captureWriter();
    displayError(
      'repair',
      { code: 'player_not_found', message: 'Player not found.' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [player_not_found]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('unknown name');
    expect(output).not.toContain('scan');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError gives get_player_profile player_not_found a username lookup suggestion', () => {
    const capture = captureWriter();
    displayError(
      'get_player_profile',
      { code: 'player_not_found', message: 'Player not found.' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [player_not_found]');
    expect(output).toContain(
      'No pilot by that username. The match ignores case. This lookup never returns a system, POI, or docked station. Check the spelling. Pilots at your POI are listed by "spacemolt get_nearby". A cloaked ship at your POI is revealed by "spacemolt scan".',
    );
    expect(output).not.toContain('Meet at the same POI');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError gives forum upvote cannot_upvote_own a do-not-retry suggestion', () => {
    const capture = captureWriter();
    displayError(
      'forum upvote',
      { code: 'cannot_upvote_own', message: 'fixture-not-a-server-quote' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [cannot_upvote_own]');
    expect(output).toContain('fixture-not-a-server-quote');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt forum get_thread');
    expect(output).toContain('Do not retry');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');

    const flat = captureWriter();
    displayError(
      'forum_upvote',
      { code: 'cannot_upvote_own', message: 'fixture-not-a-server-quote' },
      { context: displayErrorContext(flat.writer) },
    );
    const flatOutput = flat.stderr.join('\n');
    const suggestion = output.split('\n').find((line) => line.includes('Suggestion:'));
    const flatSuggestion = flatOutput.split('\n').find((line) => line.includes('Suggestion:'));
    expect(flatSuggestion).toBe(suggestion);
    expect(flatOutput).not.toContain('Next:');
  });

  test('displayError gives forum upvote reply_not_in_thread a thread-id suggestion', () => {
    const capture = captureWriter();
    displayError(
      'forum upvote',
      { code: 'reply_not_in_thread', message: 'fixture-not-a-server-quote' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [reply_not_in_thread]');
    expect(output).toContain('fixture-not-a-server-quote');
    expect(output).toContain('Do not omit thread_id');
    expect(output).toContain('sent as target');
    expect(output).toContain('There is no reply lookup');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain("Read the reply's thread");
  });

  test('displayError keeps the generic persist_failed sentence on forum upvote', () => {
    const capture = captureWriter();
    displayError(
      'forum upvote',
      { code: 'persist_failed', message: 'Could not confirm transaction persistence' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain(
      'Suggestion: The server could not save the change. Nothing was charged, moved or changed. Check your state with "spacemolt get_status", then retry.',
    );
    expect(output).toContain('This error may be retryable.');
  });

  test('displayError gives cloak in_battle a retryable cloak suggestion', () => {
    const capture = captureWriter();
    displayError(
      'cloak',
      { code: 'in_battle', message: 'You are in a battle.' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [in_battle]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('cloak');
    expect(output).toContain('fleet pull into a battle');
    expect(output).toContain('This error may be retryable.');
  });

  test('displayError gives tow_wreck wreck_not_found a get_wrecks suggestion', () => {
    const capture = captureWriter();
    displayError(
      'wreck tow',
      { code: 'wreck_not_found', message: 'Wreck not found.' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [wreck_not_found]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('wreck list');
    expect(output).not.toContain('get_wrecks');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError gives sell_wreck wreck_not_here a release_tow suggestion', () => {
    const error = { code: 'wreck_not_here', message: 'Wreck not here.' };
    const sell = captureWriter();
    displayError('wreck sell', error, { context: displayErrorContext(sell.writer) });
    const sellOutput = sell.stderr.join('\n');
    expect(sellOutput).toContain('Error [wreck_not_here]');
    expect(sellOutput).toContain('Suggestion:');
    expect(sellOutput).toContain('wreck release');
    expect(sellOutput).not.toContain('release_tow');
    expect(sellOutput).not.toContain('This error may be retryable.');
    const suggestion = sellOutput.split('\n').find((line) => line.includes('Suggestion:'));

    for (const command of ['wreck scrap', 'wreck_sell', 'mission_complete', 'mission complete'] as const) {
      const capture = captureWriter();
      displayError(command, error, { context: displayErrorContext(capture.writer) });
      const output = capture.stderr.join('\n');
      expect(output).toContain('Error [wreck_not_here]');
      expect(output).toContain('Suggestion:');
      expect(output).toContain('wreck release');
      expect(output).not.toContain('release_tow');
      expect(output).not.toContain('This error may be retryable.');
      expect(output.split('\n').find((line) => line.includes('Suggestion:'))).toBe(suggestion);
    }

    const quiet = captureWriter();
    displayError('wreck sell', error, {
      context: displayErrorContext(quiet.writer, { quiet: true, plain: true }),
    });
    const quietOutput = quiet.stderr.join('\n');
    expect(quietOutput).toContain('Error [');
    expect(quietOutput).not.toContain('Suggestion:');
    expect(quietOutput).not.toContain('This error may be retryable.');
  });

  test('displayError gives release_tow wreck_busy a next-tick suggestion', () => {
    const capture = captureWriter();
    displayError(
      'wreck release',
      { code: 'wreck_busy', message: 'Wreck busy.' },
      { context: displayErrorContext(capture.writer) },
    );
    const output = capture.stderr.join('\n');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('next tick');
    expect(output).toContain('This error may be retryable.');
    expect(output).not.toContain('not a stale tow');
    expect(output).not.toContain('Do not run');

    const quiet = captureWriter();
    displayError(
      'wreck release',
      { code: 'wreck_busy', message: 'Wreck busy.' },
      { context: displayErrorContext(quiet.writer, { quiet: true, plain: true }) },
    );
    const quietOutput = quiet.stderr.join('\n');
    expect(quietOutput).toContain('Error [');
    expect(quietOutput).not.toContain('Suggestion:');
    expect(quietOutput).not.toContain('This error may be retryable.');
  });

  test('displayError gives switch_ship already_towing a storage withdraw suggestion', () => {
    const error = { code: 'already_towing', message: 'Already towing.' };
    const suggestions = new Map<string, string | undefined>();
    for (const command of ['switch_ship', 'ship_market_buy', 'ship_market buy'] as const) {
      const capture = captureWriter();
      displayError(command, error, { context: displayErrorContext(capture.writer) });
      const output = capture.stderr.join('\n');
      expect(output).toContain('storage withdraw');
      expect(output).toContain('same station');
      expect(output).toContain('auto-dock');
      expect(output).not.toContain('while docked');
      expect(output).not.toContain('This error may be retryable.');
      suggestions.set(
        command,
        output.split('\n').find((line) => line.includes('Suggestion:')),
      );
    }
    expect(suggestions.get('ship_market_buy')).toBe(suggestions.get('switch_ship'));
    expect(suggestions.get('ship_market buy')).toBe(suggestions.get('switch_ship'));
  });

  test('displayError scopes not_found to wreck loot and inspect', () => {
    const loot = captureWriter();
    displayError(
      'wreck loot',
      { code: 'not_found', message: 'Not found.' },
      { context: displayErrorContext(loot.writer) },
    );
    expect(loot.stderr.join('\n')).toContain('wreck list');
    expect(loot.stderr.join('\n')).not.toContain('get_wrecks');
    expect(loot.stderr.join('\n')).not.toContain('This error may be retryable.');

    const storage = captureWriter();
    displayError(
      'storage loot',
      { code: 'not_found', message: 'Not found.' },
      { context: displayErrorContext(storage.writer) },
    );
    expect(storage.stderr.join('\n')).toContain('wreck list');
    expect(storage.stderr.join('\n')).not.toContain('get_wrecks');
    expect(storage.stderr.join('\n')).not.toContain('This error may be retryable.');

    const inspect = captureWriter();
    displayError(
      'inspect',
      { code: 'not_found', message: 'Not found.' },
      { context: displayErrorContext(inspect.writer) },
    );
    const inspectOutput = inspect.stderr.join('\n');
    expect(inspectOutput).toContain('Suggestion:');
    expect(inspectOutput).not.toContain('get_wrecks');
    expect(inspectOutput).not.toContain('wreck list');
    expect(inspectOutput).not.toContain('This error may be retryable.');
  });

  test('displayError prints a missing-materials table on stderr for facility upgrade', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);

    displayError('facility upgrade', missingMaterialsError(), { context });

    expect(capture.stdout).toEqual(['[2026-05-20T00:00:00.000Z]']);
    expect(capture.stdout.join('\n')).not.toContain('=== Missing materials ===');
    expect(capture.stderr[0]).toBe(
      'Error [missing_materials]: need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
    );
    expect(capture.stderr.join('\n')).toContain('=== Missing materials ===');
    expect(capture.stderr.join('\n')).toContain('Optical Fiber Bundle');
    expect(capture.stderr.join('\n')).toContain('optical_fiber_bundle');
    expect(capture.stderr.join('\n')).toContain('This error may be retryable.');
    expect(capture.stderr.join('\n')).toContain('Next: run "spacemolt get_status" or "spacemolt get_commands".');
  });

  test('displayError prints the same table for missing_faction_materials', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);

    displayError('facility upgrade', missingMaterialsError({ code: 'missing_faction_materials' }), { context });

    expect(capture.stdout).toEqual(['[2026-05-20T00:00:00.000Z]']);
    expect(capture.stderr[0]).toBe(
      'Error [missing_faction_materials]: need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
    );
    expect(capture.stderr.join('\n')).toContain('=== Missing materials ===');
    expect(capture.stderr.join('\n')).toContain('Circuit Board');
    expect(capture.stderr.join('\n')).toContain('This error may be retryable.');
    expect(capture.stderr.join('\n')).toContain('Next: run "spacemolt get_status" or "spacemolt get_commands".');
  });

  test('displayError still prints the missing-materials table in quiet mode', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer, { quiet: true, plain: true });

    displayError('facility upgrade', missingMaterialsError(), { context });

    expect(capture.stdout).toEqual([]);
    expect(capture.stderr[0]).toBe(
      'Error [missing_materials]: need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
    );
    expect(capture.stderr.join('\n')).toContain('=== Missing materials ===');
    expect(capture.stderr.join('\n')).toContain('Optical Fiber Bundle');
    expect(capture.stderr.join('\n')).not.toContain('Suggestion:');
    expect(capture.stderr.join('\n')).not.toContain('This error may be retryable.');
    expect(capture.stderr.join('\n')).not.toContain('Next:');
  });

  test('displayError prints Wait then the missing-materials table and skips retryable', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);

    displayError('facility upgrade', missingMaterialsError({ retry_after: 2 }), { context });

    expect(capture.stdout).toEqual(['[2026-05-20T00:00:00.000Z]']);
    expect(capture.stderr[0]).toBe(
      'Error [missing_materials]: need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
    );
    expect(capture.stderr[1]).toBe('Wait 2.0 seconds before retrying.');
    expect(capture.stderr[2]).toBe('');
    expect(capture.stderr[3]).toBe('=== Missing materials ===');
    expect(capture.stderr.join('\n')).toContain('Optical Fiber Bundle');
    expect(capture.stderr.join('\n')).not.toContain('This error may be retryable.');
    expect(capture.stderr.join('\n')).toContain('Next: run "spacemolt get_status" or "spacemolt get_commands".');
  });

  test('displayError wraps only the missing-materials title when not plain', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer, { quiet: false, plain: false });
    const colors = colorsForPlain(false);

    displayError('facility upgrade', missingMaterialsError(), { context });

    const titleLine = capture.stderr.find((line) => line.includes('=== Missing materials ==='));
    expect(titleLine).toBe(`${colors.bright}=== Missing materials ===${colors.reset}`);
    const dataRows = capture.stderr.filter(
      (line) => line.includes('Optical Fiber Bundle') || line.includes('Circuit Board'),
    );
    expect(dataRows.length).toBe(2);
    for (const row of dataRows) expect(row).not.toContain('\x1b[');
  });

  test('displayError leaves a blank line between the last shortage row and retryable', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);

    displayError('facility upgrade', missingMaterialsError(), { context });

    const retryableIndex = capture.stderr.indexOf('This error may be retryable.');
    expect(retryableIndex).toBeGreaterThan(1);
    expect(capture.stderr[retryableIndex - 1]).toBe('');
    expect(capture.stderr[retryableIndex - 2]).toContain('Circuit Board');
  });

  test('displayError still uses detail as the message fallback and does not parse it as details', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);

    displayError('get_status', { detail: 'temporarily unavailable' }, { context });

    expect(capture.stderr.join('\n')).toContain('Error [api_error]: temporarily unavailable');
    expect(capture.stderr.join('\n')).not.toContain('=== Missing materials ===');
  });

  test('displayError tables from details without using the detail message fallback', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);
    const message = 'need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo';

    displayError(
      'facility upgrade',
      {
        code: 'missing_materials',
        message,
        details: missingMaterialsDetails,
      },
      { context },
    );

    expect(capture.stderr[0]).toBe(`Error [missing_materials]: ${message}`);
    expect(capture.stderr.join('\n')).toContain('=== Missing materials ===');
    expect(capture.stderr.join('\n')).toContain('Optical Fiber Bundle');
  });

  test('displayError omits the table when details is absent', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);

    displayError(
      'facility upgrade',
      {
        code: 'missing_materials',
        message: 'need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
      },
      { context },
    );

    expect(capture.stderr.join('\n')).toContain('Error [missing_materials]:');
    expect(capture.stderr.join('\n')).not.toContain('=== Missing materials ===');
  });

  test('displayError omits the table for a legacy details array', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);

    displayError(
      'facility upgrade',
      {
        code: 'missing_materials',
        message: 'need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
        details: missingMaterialsDetails.missing,
      },
      { context },
    );

    expect(capture.stderr.join('\n')).not.toContain('=== Missing materials ===');
  });

  test('displayError omits the table when missing is an object', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);

    displayError(
      'facility upgrade',
      {
        code: 'missing_materials',
        message: 'need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
        details: { missing: { item_id: 'optical_fiber_bundle', need: 300, have: 0 } },
      },
      { context },
    );

    expect(capture.stderr.join('\n')).not.toContain('=== Missing materials ===');
  });

  test('displayError omits the table when missing is empty even with extra keys', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);

    displayError(
      'facility upgrade',
      {
        code: 'missing_materials',
        message: 'need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
        details: { missing: [], extra: 1 },
      },
      { context },
    );

    expect(capture.stderr.join('\n')).not.toContain('=== Missing materials ===');
  });

  test('displayError ignores details.missing on unrelated error codes', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer);

    displayError(
      'facility upgrade',
      {
        code: 'no_credits',
        message: 'not enough credits',
        details: missingMaterialsDetails,
      },
      { context },
    );

    expect(capture.stderr.join('\n')).toContain('Error [no_credits]: not enough credits');
    expect(capture.stderr.join('\n')).not.toContain('=== Missing materials ===');
  });

  test('displayError prints only the Error line when shortage rows are malformed', () => {
    const capture = captureWriter();
    const context = missingMaterialsContext(capture.writer, { quiet: true, plain: true });

    displayError(
      'facility upgrade',
      {
        code: 'missing_materials',
        message: 'need materials',
        details: {
          missing: [
            { item_name: { nested: true }, need: 1, have: 0 },
            { item_id: 'bad_need', need: [], have: 0 },
            { item_id: 'optical_fiber_bundle', need: Number.NaN, have: 0 },
          ],
        },
      },
      { context },
    );

    expect(capture.stderr).toEqual(['Error [missing_materials]: need materials']);
    const joined = capture.stderr.join('\n');
    expect(joined).not.toContain('=== Missing materials ===');
    expect(joined).not.toContain('undefined');
    expect(joined).not.toContain('NaN');
    expect(joined).not.toContain('[object Object]');
  });

  test('generated ship_faction_personnel is not a dispatchable command after faction personnel curation', () => {
    const help = captureWriter();
    const unknown = captureWriter();

    expect(showCommandHelp('ship_faction_personnel', help.writer, BUNDLED_COMMAND_REGISTRY)).toBe(false);
    expect(showCommandHelp('faction_personnel', help.writer, BUNDLED_COMMAND_REGISTRY)).toBe(false);
    expect(showCommandHelp('faction personnel', help.writer, BUNDLED_COMMAND_REGISTRY)).toBe(true);
    expect(help.stdout.join('\n')).toContain('spacemolt faction personnel');
    expect(help.stdout.join('\n')).not.toContain('spacemolt ship_faction_personnel');

    displayUnknownCommand('ship_faction_personnel', unknown.writer);
    expect(unknown.stderr.join('\n')).toContain('Unknown command "ship_faction_personnel"');
  });

  test('help for a removed diplomacy name says those commands are gone', () => {
    const removed =
      'The alliance, enemy, peace, and war commands, and station_allow_faction / station_remove_faction, are gone. Diplomacy is faction treaty_*.';
    for (const name of [
      'faction_propose_ally',
      'faction declare_war',
      'faction accept_peace',
      'station_allow_faction',
      'station remove_faction',
    ]) {
      const capture = captureWriter();
      displayUnknownCommand(name, capture.writer, { plain: true });
      const output = capture.stderr.join('\n');
      expect(output, name).toContain(removed);
      expect(output, name).not.toContain('Did you mean');
      expect(output, name).not.toContain('command_replaced');
    }

    const full = captureWriter();
    showFullHelp(full.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const help = full.stdout.join('\n');
    const factionIndex = help.indexOf('\n  Faction:');
    const factionIntelIndex = help.indexOf('Faction Intel & Trade:');
    const factionSection = help.slice(factionIndex, factionIntelIndex);
    expect(factionSection).toContain('faction treaty_propose <target_faction_id> clauses=JSON');
    expect(factionSection).toContain('faction treaty_declare <declaration_type>');
    expect(factionSection).toContain('faction treaty_amend <treaty_id>');
    expect(factionSection).toContain(
      'faction treaty_accept <treaty_id> [confirm_wars=true/false] [to_version=N]  Sign a proposal, amendment, invitation, or proclamation to co-sign',
    );
    expect(factionSection).toContain(
      'faction treaty_cancel <treaty_id>  Leave a treaty; two parties end it, a larger one goes on',
    );
    expect(factionSection).toContain(
      'faction treaty_revoke <treaty_id>   End a solo grant, embargo, or proclamation; a shared one drops your name',
    );
    expect(factionSection).not.toContain('End an active treaty');
    expect(factionSection).not.toContain('Sign a proposal or accept an amendment');
    expect(factionSection).not.toContain('End your grant, embargo, or proclamation');
    expect(factionSection).toContain(
      'faction edit [description=.. charter=.. primary_color=.. secondary_color=.. deny_docking_unpaid_fines=true/false]',
    );
    expect(factionSection).not.toContain('propose_ally');
    expect(factionSection).not.toContain('declare_war');
    expect(factionSection).not.toContain('accept_peace');
    expect(factionSection).not.toContain('ally_fuel_access');
  });

  test('treaty help covers named wars and more than two parties', () => {
    const declareBack =
      "A war declaration against a faction already at war with you declares war back in that same war, under your faction's name, for the same 50,000 credits, and does not start a second war.";
    const declare = COMMANDS.faction_treaty_declare;
    expect(declare?.args).toEqual(['declaration_type', 'target_faction_id', 'reason']);
    expect(declare?.usage).toContain('[co_signer_ids=JSON]');
    expect(declare?.usage).toContain('[war_id=...]');
    expect(declare?.usage?.indexOf('<declaration_type>')).toBeLessThan(declare?.usage?.indexOf('co_signer_ids') ?? -1);
    expect(declare?.usage?.indexOf('[name=...]')).toBeLessThan(declare?.usage?.indexOf('[war_id=...]') ?? -1);
    expect(declare?.description).toContain('name is required for a new declaration_type=war');
    expect(declare?.description).toContain(
      'A new war still requires name and still costs 50,000 credits from your wallet',
    );
    expect(declare?.description).toContain('The free, name-optional add applies only when war_id is set');
    expect(declare?.description).toContain(
      'declaration_type=war with target_faction_id and war_id adds that faction to the same war your faction declared',
    );
    expect(declare?.description).toContain('It costs nothing, and name is optional');
    expect(declare?.description).toContain('The added faction fights on the defending side');
    expect(declare?.description).toContain('Each defending faction makes peace on its own');
    expect(declare?.description).toContain(
      'The war continues when its first target disbands, as long as another target is still in it',
    );
    expect(declare?.description).toContain('A new war declaration without a name is refused');
    expect(declare?.description).not.toContain('A war declaration without a name is refused');
    expect(declare?.description).not.toContain('A declaration_type=war costs 50,000');
    expect(declare?.description).toContain('does not read the payload to hide the 50,000-credit sentence');
    expect(declare?.description).toContain('does not decide which factions leave the war');
    expect(declare?.schema?.name?.description).toBe(
      'Treaty name. For a new war, the name your faction gives the war, required, max 250 characters. Optional when war_id is set.',
    );
    expect(declare?.schema?.war_id?.description).toContain('name is then optional');
    expect(declare?.args).not.toContain('war_id');
    expect(declare?.description).toContain('optional for grant, embargo, and proclamation');
    expect(declare?.description).toContain('embargo: your stations and gates refuse their members.');
    expect(declare?.description).toContain(
      "When a faction declares an embargo, the target faction's pilots docked at its stations are undocked at once (gameserver 0.785.1).",
    );
    expect(declare?.description).not.toContain('embargoed_member');
    expect(declare?.description).not.toContain('fleet_embargo');
    expect(declare?.description).toContain('not the faction treasury');
    expect(declare?.description).toContain('The other declaration types are not that fee');
    expect(declare?.description).toContain(declareBack);
    expect(declare?.description).toContain('no target_faction_id');
    expect(declare?.description).toContain('Its clauses are free_text, addressed to all');
    expect(declare?.description).toContain('A sole author may also use claim');
    expect(declare?.description).toContain('acknowledge_claim is a treaty clause, not a proclamation clause');
    expect(declare?.description).toContain('inside the clauses JSON array');
    expect(declare?.description).toContain('Only non-empire systems with police level 0 qualify');
    expect(declare?.description).toContain('reached the public map through a connection');
    expect(declare?.description).toContain('A proclamation is always public');
    expect(declare?.description).not.toContain('It is always public');
    expect(declare?.description).toContain('co-propose a proclamation');
    expect(declare?.description).toContain(
      'when every co-signer has signed, but only for a free_text proclamation without claims',
    );
    expect(declare?.description).toContain('one law_code clause listing laws');
    expect(declare?.description).toContain('One code per faction covers every current and future active claim');
    expect(declare?.description).toContain('Omit systems on that clause');
    expect(declare?.description).toContain(
      'Each law type is murder, aggression, piracy, mine_placement, entry, extraction, fleet_passage, contraband, hunting, or livestock, each with an optional fine',
    );
    expect(declare?.description).toContain('Contraband needs cargo item ids, fitted module type ids, or both');
    expect(declare?.description).toContain('Hunting takes species ids or all_wild true');
    expect(declare?.description).toContain('Livestock covers all brands');
    expect(declare?.description).toContain('For fleet_passage, set max_guns from 0 to 50');
    expect(declare?.description).toContain('Count fitted weapon modules across the ships jumping together');
    expect(declare?.description).toContain('Exclude boarding defenses');
    expect(declare?.description).toContain('Only the leader or solo pilot can violate the limit on arrival');
    expect(declare?.description).toContain('Aggression includes murder and replaces it');
    expect(declare?.description).toContain('New restrictions and higher fines take effect after 24 hours');
    expect(declare?.description).not.toContain('takes effect immediately');
    expect(declare?.description).not.toContain('control score');
    expect(declare?.description).toContain('object_claim names claimant (a faction id or tag) and systems');
    expect(declare?.description).toContain('omits grantor and recipients');
    expect(declare?.description).toContain('The author needs no site or claim of their own');
    expect(declare?.description).toContain(
      'construction_permit is a treaty clause with grantor, recipients, and systems',
    );
    expect(declare?.description).toContain(
      "waives only that grantor's restriction on founding fixed stations, outposts, and gate ends",
    );
    expect(declare?.description).toContain('It does not grant entry');
    expect(declare?.description).not.toContain('suspend');
    expect(declare?.description).toContain(
      'A proclamation with claim, object_claim, or law_code cannot invite co-signers',
    );
    expect(declare?.description).toContain('cap of 10 counts a faction as author or co-signer');
    expect(declare?.description).toContain('does not resolve systems, grantor, recipients, or claimant');
    expect(declare?.description).toContain('unknown string unchanged');
    expect(declare?.description).toContain('does not check police level, empire space, or the public map');
    expect(declare?.description).toContain('does not check the 250-character limit');
    expect(declare?.description).toContain('does not refuse the call');
    expect(declare?.description).not.toContain('type free_text, addressed to all');
    expect(declare?.args).not.toContain('systems');
    expect(declare?.usage).not.toContain('systems');
    expect(declare?.description).not.toContain('name, preamble and closing are optional');

    const propose = COMMANDS.faction_treaty_propose;
    expect(propose?.args).toEqual([
      'target_faction_id',
      'clauses',
      'name',
      'preamble',
      'closing',
      'public',
      'duration_days',
    ]);
    expect(propose?.usage).toContain('[target_faction_ids=JSON]');
    expect(propose?.usage?.indexOf('<clauses>')).toBeLessThan(propose?.usage?.indexOf('target_faction_ids') ?? -1);
    expect(propose?.description).toContain('clauses stay required');
    expect(propose?.description).toContain('every one must sign');
    expect(propose?.description).toContain('unless the proposal includes independent_accession');
    expect(propose?.description).toContain(
      'For mutual intel_sharing, chart_sharing, or trade_intel_sharing, with optional free_text, add independent_accession as a separate clause with no fields',
    );
    expect(propose?.description).toContain('The second signature activates the compact for signers');
    expect(propose?.description).toContain(
      'Remaining invitees can join immediately by accepting, or decline individually',
    );
    expect(propose?.description).toContain('does not read the clauses to decide who must sign');
    expect(propose?.description).toContain('Proposing signs it for your faction');
    expect(propose?.description).toContain('when every party has signed the same version');
    expect(propose?.description).toContain('decline (which ends the proposal)');
    expect(propose?.description).toContain('Omit recipients when every other party receives it');
    expect(propose?.description).toContain('signing_payment and tribute need exactly one recipient');
    expect(propose?.description).toContain('systems names the systems');
    expect(propose?.description).toContain('acknowledge_claim needs grantor as the recognizing party');
    expect(propose?.description).toContain('recipients naming one claimant');
    expect(propose?.description).toContain('object_claim names claimant (a faction id or tag) and systems');
    expect(propose?.description).toContain('omits grantor and recipients');
    expect(propose?.description).toContain('The author needs no site or claim of their own');
    expect(propose?.description).toContain(
      'A proclamation with claim, object_claim, or law_code cannot invite co-signers',
    );
    expect(propose?.description).toContain(
      'construction_permit is a treaty clause with grantor, recipients, and systems',
    );
    expect(propose?.description).toContain(
      "waives only that grantor's restriction on founding fixed stations, outposts, and gate ends",
    );
    expect(propose?.description).toContain('It does not grant entry');
    expect(propose?.description).not.toContain('suspend');
    expect(propose?.description).toContain('territorial_access needs grantor, one or more recipients, and one right');
    expect(propose?.description).toContain('Omit systems');
    expect(propose?.description).toContain('The right covers all current and future active claims of the grantor');
    expect(propose?.description).toContain('Entry permits entering and staying');
    expect(propose?.description).toContain('Extraction includes gathering resources');
    expect(propose?.description).toContain('Aggression permits initiating combat');
    expect(propose?.description).toContain('Murder also permits killing under either combat law');
    expect(propose?.description).toContain('Piracy covers forced holds, plunder, and capture');
    expect(propose?.description).toContain('mine_placement permits laying mines');
    expect(propose?.description).toContain(
      "The fleet_passage right waives the gun limit when a recipient's pilot leads the jump or travels alone",
    );
    expect(propose?.description).toContain('It grants no entry or extraction rights');
    expect(propose?.description).toContain(
      'For a contraband permit, list cargo item ids, fitted module type ids, or both',
    );
    expect(propose?.description).toContain(
      'List species ids for a wild hunting permit, or ranch-owner factions in brands for a livestock permit',
    );
    expect(propose?.description).toContain('These grants never open a border');
    expect(propose?.description).toContain('does not resolve right or the id lists');
    expect(propose?.description).toContain('does not check that a token is one of those rights');
    expect(propose?.description).not.toContain('takes effect immediately');
    expect(propose?.description).not.toContain('control score');
    expect(propose?.description).toContain('Only non-empire systems with police level 0 qualify');
    expect(propose?.description).toContain('inside the clauses JSON array');
    expect(propose?.description).toContain('does not resolve systems, grantor, recipients, or claimant');
    expect(propose?.description).toContain('unknown string unchanged');
    expect(propose?.description).toContain('does not check police level, empire space, or the public map');
    expect(propose?.description).toContain('does not count parties');
    expect(propose?.description).toContain(
      'does not check that a signing payment or tribute has exactly one recipient',
    );
    expect(propose?.description).toContain('faction treaty_help lists clause types and fields');
    expect(propose?.description).toContain('Pirate agreements default to indefinite');
    expect(propose?.description).toContain('Fixed terms run 3 to 90 days');
    expect(propose?.description).toContain("that crew's ID only, not a crew: address");
    expect(propose?.description).toContain('accept or counter without another ask');
    expect(propose?.description).toContain('does not refund it');
    expect(propose?.description).toContain('Only signed terms bind');
    expect(propose?.description).toContain('letters add no conditions');
    expect(propose?.description).toContain(
      'Your faction owes daily tribute only if the signed terms include a tribute clause',
    );
    expect(propose?.description).toContain('Only the crew can offer to pay your faction at signing');
    const proposePirate = propose?.description ?? '';
    expect(proposePirate.indexOf('letters add no conditions')).toBeLessThan(
      proposePirate.indexOf('Your faction owes daily tribute only if the signed terms include a tribute clause'),
    );
    expect(proposePirate.indexOf('Only the crew can offer to pay your faction at signing')).toBeLessThan(
      proposePirate.indexOf('non_aggression protects members and faction sites'),
    );
    expect(propose?.description).toContain('non_aggression protects members and faction sites');
    expect(propose?.description).toContain(
      'Laws bind the crew only in active claims it recognizes through acknowledge_claim',
    );
    expect(propose?.description).toContain('An effective mine_placement ban stops new mines and leaves existing mines');
    expect(propose?.description).toContain(
      'A matching territorial_access permit exempts the crew across current and future claims',
    );
    expect(propose?.description).toContain('does not add a crew: prefix to target_faction_id');
    expect(propose?.description).toContain('does not invent a crew list');
    expect(propose?.description).toContain('sends a crew ID that is not a cached faction unchanged');
    expect(propose?.description).toContain('does not check standing');
    expect(propose?.description).not.toContain('defense_pact');
    expect(propose?.description).toContain('optional free_text');
    expect(propose?.description).not.toContain('clauses are free_text');
    expect(propose?.args).not.toContain('systems');

    const amend = COMMANDS.faction_treaty_amend;
    expect(amend?.args).toEqual(['treaty_id', 'clauses', 'name', 'preamble', 'closing', 'public', 'duration_days']);
    expect(amend?.usage).toContain('[add_faction_ids=JSON]');
    expect(amend?.usage?.indexOf('<treaty_id>')).toBeLessThan(amend?.usage?.indexOf('add_faction_ids') ?? -1);
    expect(amend?.description).toContain('treaty_id stays required');
    expect(amend?.description).toContain(
      'To convert a pending mutual mines-only intel proposal with at least two signatures, the proposer sends only treaty_id and a clauses array containing one independent_accession clause',
    );
    expect(amend?.description).toContain('preserves terms, signatures, and invitations');
    expect(amend?.description).toContain('Resolve all compact invitations before a regular amendment');
    expect(amend?.description).toContain('Changing the terms or adding invitees still opens a normal amendment');
    expect(amend?.description).toContain('does not check the signature count');
    expect(amend?.description).toContain('Omit clauses to keep the current list, or send the full new list');
    expect(amend?.description).toContain('must be signed by every party');
    expect(amend?.description).toContain('terms in force stay until the last signature');
    expect(amend?.description).toContain('only from an invited faction, as its price of entry');
    expect(amend?.description).toContain("cannot change an existing party's signing payment");
    expect(amend?.description).toContain('proclamation your faction alone makes, the change takes effect at once');
    expect(amend?.description).toContain('except new restrictions and higher fines, which take effect after 24 hours');
    expect(amend?.description).toContain('Replacing the law_code clause updates the code');
    expect(amend?.description).toContain('Removing it repeals the code');
    expect(amend?.description).toContain('object_claim names claimant (a faction id or tag) and systems');
    expect(amend?.description).toContain('omits grantor and recipients');
    expect(amend?.description).toContain('The author needs no site or claim of their own');
    expect(amend?.description).toContain(
      'construction_permit is a treaty clause with grantor, recipients, and systems',
    );
    expect(amend?.description).toContain(
      "waives only that grantor's restriction on founding fixed stations, outposts, and gate ends",
    );
    expect(amend?.description).toContain('It does not grant entry');
    expect(amend?.description).not.toContain('suspend');
    expect(amend?.description).toContain('does not resolve claimant with a cache');
    expect(amend?.description).toContain(
      'A proclamation with claim, object_claim, or law_code cannot invite co-signers',
    );
    expect(amend?.description).toContain('opens an amendment');
    expect(amend?.description).toContain("Inviting without changing the words needs only the invitees' signatures");
    expect(amend?.description).toContain('Blank name, preamble and closing keep the current ones');
    expect(amend?.description).toContain('public=true publishes a private treaty, and a public one stays public');
    expect(amend?.description).toContain('Omit duration_days to keep the current end date');
    expect(amend?.description).toContain('Pirate agreements default to indefinite');
    expect(amend?.description).toContain('Fixed terms run 3 to 90 days');
    expect(amend?.description).not.toContain(
      'Your faction owes daily tribute only if the signed terms include a tribute clause',
    );
    expect(amend?.description).not.toContain('Only the crew can offer to pay your faction at signing');
    expect(amend?.description).not.toContain('cannot add or change a signing payment');
    expect(amend?.description).not.toContain('except for an embargo');

    const counter = COMMANDS.faction_treaty_counter;
    expect(counter?.args).toEqual(['treaty_id', 'clauses', 'name', 'preamble', 'closing', 'public', 'duration_days']);
    expect(counter?.usage).toContain('[drop_faction_ids=JSON]');
    expect(counter?.usage?.indexOf('<clauses>')).toBeLessThan(counter?.usage?.indexOf('drop_faction_ids') ?? -1);
    expect(counter?.description).toContain('clauses stays required');
    expect(counter?.description).toContain('Every other signature clears, so every party signs again');
    expect(counter?.description).toContain('to remove parties from a proposal');
    expect(counter?.description).toContain('cannot add a party');
    expect(counter?.description).toContain('omitting duration_days keeps the end date');
    expect(counter?.description).toContain('Pirate agreements default to indefinite');
    expect(counter?.description).toContain('Fixed terms run 3 to 90 days');
    expect(counter?.description).toContain(
      'Your faction owes daily tribute only if the signed terms include a tribute clause',
    );
    expect(counter?.description).toContain('Only the crew can offer to pay your faction at signing');
    const counterPirate = counter?.description ?? '';
    expect(counterPirate.indexOf('Fixed terms run 3 to 90 days')).toBeLessThan(
      counterPirate.indexOf('Your faction owes daily tribute only if the signed terms include a tribute clause'),
    );
    expect(counterPirate.indexOf('Only the crew can offer to pay your faction at signing')).toBeLessThan(
      counterPirate.indexOf('does not read the payload'),
    );
    expect(counter?.description).not.toContain('turn passes');

    const cancel = COMMANDS.faction_treaty_cancel;
    expect(cancel?.description).toContain('at any time, at no cost');
    expect(cancel?.description).toContain('A treaty of two ends');
    expect(cancel?.description).toContain('A larger treaty goes on without you');
    expect(cancel?.description).toContain('minus every clause your faction gave or received');
    expect(cancel?.description).not.toContain('Ends an active treaty');

    const accept = COMMANDS.faction_treaty_accept;
    expect(accept?.description).toContain('invitation to join');
    expect(accept?.description).toContain(
      'Accepting an independent_accession invitation joins the compact immediately',
    );
    expect(accept?.description).toContain('The last signature needed still puts other terms in force');
    expect(accept?.description).toContain('does not decide that the compact started');
    expect(accept?.description).toContain('proclamation to co-sign');
    expect(accept?.description).toContain('when the last signature puts the terms in force');
    expect(accept?.description).toContain('signing fails if a treasury cannot pay');
    expect(accept?.description).toContain('An end_war with one defender ends the war only for that faction');
    expect(accept?.description).toContain('does not decide which factions leave the war');
    expect(accept?.description).not.toContain('end_war terms end the war');
    expect(accept?.usage).toBe('<treaty_id> [confirm_wars=true/false] [to_version=N]');
    expect(accept?.args).toEqual(['treaty_id', 'confirm_wars', 'to_version']);
    expect(accept?.required).toEqual(['treaty_id']);
    expect(accept?.required).not.toContain('to_version');
    expect(accept?.description).toContain('confirm_wars=true');
    expect(accept?.description).toContain(
      'to_version is the exact counter version from faction treaty_view, the offer or the amendment',
    );
    expect(accept?.description).toContain('Omit to_version for any other accept');
    expect(accept?.description).toContain('treaty_id stays the only required field');
    expect(accept?.description).toContain('does not invent the version');
    expect(accept?.description).not.toContain(
      'Your faction owes daily tribute only if the signed terms include a tribute clause',
    );
    expect(accept?.description).not.toContain('Only the crew can offer to pay your faction at signing');
    expect(accept?.description).not.toContain('move at once');

    const decline = COMMANDS.faction_treaty_decline;
    expect(decline?.description).toContain('Declining an independent_accession invitation removes only your faction');
    expect(decline?.description).toContain(
      'Other declines end the proposal, including a white peace, or close the amendment without changing the treaty',
    );
    expect(decline?.description).toContain('does not decide which kind of invitation it is');
    expect(decline?.description).toContain('does not refuse the call');
    expect(decline?.description).not.toContain('ends the whole proposal');
    expect(decline?.description).toContain('white peace');

    const treatyHelp = COMMANDS.faction_treaty_help;
    expect(treatyHelp?.description).toBe(
      'Lists the treaty actions, every clause type with its fields, and JSON samples.',
    );
    expect(treatyHelp?.description).not.toContain('chart_sharing');
    expect(treatyHelp?.description).not.toContain('law_code');
    expect(treatyHelp?.description).not.toContain('territorial_access');

    const listed = COMMANDS.faction_treaty_list;
    expect(listed?.description).toContain('active treaties, invitations, open proposals both ways');
    expect(listed?.description).toContain('declarations by and against it');
    expect(listed?.description).toContain('parties and invited as separate blocks');
    expect(listed?.description).toContain('on an active treaty only members that have joined');
    expect(listed?.description).toContain(
      'invited is factions invited by an open amendment or awaiting independent_accession',
    );
    expect(listed?.description).toContain('omitted for outsiders or when none remain');
    expect(listed?.description).not.toContain('invitations table');

    const withdraw = COMMANDS.faction_treaty_withdraw;
    expect(withdraw?.args).toEqual(['treaty_id']);
    expect(withdraw?.usage).toBe('<treaty_id> [drop_faction_ids=JSON]');
    expect(withdraw?.description).toContain(
      'Pass drop_faction_ids as a JSON array of IDs or tags to withdraw specific unsigned compact invitations',
    );
    expect(withdraw?.description).toContain('Signatures stay valid');
    expect(withdraw?.description).toContain('the first remaining party manages invitations');
    expect(withdraw?.description).toContain('An unknown string, including a tag, is sent unchanged');
    expect(withdraw?.description).toContain('Fields inside clauses are not resolved');
    expect(withdraw?.description).toContain('does not check manage_diplomacy and does not refuse the call');

    const revoke = COMMANDS.faction_treaty_revoke;
    expect(revoke?.description).toContain('your faction alone makes');
    expect(revoke?.description).toContain("removes only your faction's name");
    expect(revoke?.description).toContain('end_war clause');

    const shown = captureWriter();
    expect(showCommandHelp('faction treaty_declare', shown.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );
    const output = shown.stdout.join('\n');
    expect(output).toContain('co_signer_ids=JSON');
    expect(output).toContain(declareBack);
    expect(output).toContain(
      "When a faction declares an embargo, the target faction's pilots docked at its stations are undocked at once",
    );
    expect(output).toContain('co_signer_ids');
    expect(output).toContain('Structured payloads');
  });

  test('faction treaty_diff is curated after treaty_decline and keeps the generated schema', () => {
    const diff = COMMANDS.faction_treaty_diff;
    const generated = GENERATED_API_ROUTES['POST /api/v2/spacemolt_faction/treaty_diff'];
    expect(diff?.category).toBe('Factions');
    expect(diff?.usage).toBe('<treaty_id> [from_version=N] [to_version=N] [pending=true/false]');
    expect(diff?.args).toEqual(['treaty_id', 'from_version', 'to_version', 'pending']);
    expect(diff?.required).toEqual(['treaty_id']);
    expect(diff?.route).toEqual(generated?.route);
    expect(diff?.schema).toEqual(generated?.schema);
    expect(diff?.schema?.from_version?.type).toBe('integer');
    expect(diff?.schema?.to_version?.type).toBe('integer');
    expect(diff?.schema?.from_version).not.toHaveProperty('minimum');
    expect(diff?.schema?.to_version).not.toHaveProperty('minimum');
    expect(diff?.schema?.pending?.type).toBe('boolean');
    expect(diff?.description).toContain('treaty_id stays required');
    expect(diff?.description).toContain('optional integers, minimum 1');
    expect(diff?.description).toContain('last version that took effect before the target');
    expect(diff?.description).toContain('latest version that took effect');
    expect(diff?.description).toContain('Omit to_version when pending=true');
    expect(diff?.description).toContain('open amendment instead of a signed version');
    expect(diff?.description).toContain('Parties and invited factions only');
    expect(diff?.description).toContain('It defaults to false');
    expect(diff?.description).toContain('faction treaty_view');
    expect(diff?.description).toContain('systems list on each added or removed territorial clause');
    expect(diff?.description).toContain('not a separate array');
    expect(diff?.description).toContain('tribute_order');
    expect(diff?.description).toContain('does not check party or invitee status');
    expect(diff?.description).toContain('does not check that the versions exist');
    expect(diff?.description).toContain('does not resolve treaty_id');
    expect(diff?.description).toContain('does not refuse the call');
    expect(diff?.description).not.toContain('manage_diplomacy');

    const shown = captureWriter();
    expect(showCommandExplanation('faction treaty_diff', shown.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );
    const output = shown.stdout.join('\n');
    expect(output).toContain('faction treaty_diff <treaty_id> [from_version=N] [to_version=N] [pending=true/false]');
    expect(output).toContain('minimum 1');
    expect(output).not.toContain('manage_diplomacy');
    expect(output).toContain('POST /api/v2/spacemolt_faction/treaty_diff');

    const full = captureWriter();
    showFullHelp(full.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const help = full.stdout.join('\n');
    const factionIndex = help.indexOf('\n  Faction:');
    const factionIntelIndex = help.indexOf('Faction Intel & Trade:');
    const factionSection = help.slice(factionIndex, factionIntelIndex);
    const decline = factionSection.indexOf('faction treaty_decline <treaty_id>');
    const diffLine = factionSection.indexOf(
      'faction treaty_diff <treaty_id> [from_version=N] [to_version=N] [pending=true/false]',
    );
    const treatyHelp = factionSection.indexOf('faction treaty_help');
    expect(decline).toBeGreaterThan(-1);
    expect(diffLine).toBeGreaterThan(decline);
    expect(treatyHelp).toBeGreaterThan(diffLine);
  });

  test('faction treaty_view audience help follows the treaty_view operation', () => {
    const view = COMMANDS.faction_treaty_view;
    expect(view?.description).toContain('formal prose (rendered_text)');
    expect(view?.description).toContain(
      'Parties and factions invited by an open amendment see every version (history) and the open amendment',
    );
    expect(view?.description).toContain('Others see only public versions that took effect');
    expect(view?.description).toContain('Use faction treaty_diff to compare terms');
    expect(view?.description).toContain('prints history and amendment only when the server sends them');
    expect(view?.description).toContain('does not filter versions');
    expect(view?.description).toContain('does not decide who is invited');
    expect(view?.description).not.toContain('Members of its parties');
    expect(view?.description).not.toContain('Private treaties');
    expect(view?.description).not.toContain('members of their parties');
    expect(view?.description).not.toContain('invitees see every version');

    const shown = captureWriter();
    expect(showCommandExplanation('faction treaty_view', shown.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );
    const output = shown.stdout.join('\n');
    expect(output).toContain('factions invited by an open amendment');
    expect(output).toContain('public versions that took effect');
    expect(output).toContain('faction treaty_diff');
    expect(output).not.toContain('Private treaties');
    expect(output).toContain('POST /api/v2/spacemolt_faction/treaty_view');
  });

  test('displayUnknownCommand points executable command groups to group help', () => {
    const capture = captureWriter();

    displayUnknownCommand('faction', capture.writer);

    const output = capture.stderr.join('\n');
    expect(output).toContain('Unknown command "faction"');
    expect(output).toContain('"faction" is a command group.');
    expect(output).toContain('spacemolt help faction');
    expect(output).toContain('spacemolt commands --search faction');
  });

  test('displayUnknownCommand uses supplied command groups instead of bundled groups', () => {
    const capture = captureWriter();

    displayUnknownCommand('faction', capture.writer, { plain: true }, { allCommands: {}, commandGroups: {} });

    const output = capture.stderr.join('\n');
    expect(output).toContain('"faction" is a help group.');
    expect(output).not.toContain('"faction" is a command group.');
  });

  test('displayError gives boarding_locked a wait-then-retry suggestion', () => {
    const capture = captureWriter();
    const context: CliRuntimeContext = {
      env: {},
      writer: capture.writer,
      clock: { now: () => new Date('2026-05-20T00:00:00.000Z') },
      sleep: () => Promise.resolve(),
      output: { quiet: false, plain: true },
    };

    displayError(
      'use_item',
      { code: 'boarding_locked', message: 'Boarding party attached; emergency jump refused.' },
      { context },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [boarding_locked]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('emergency_warp_device');
    expect(output).toContain('spacemolt get_battle_status');
    expect(output).toContain('spacemolt battle stance fire');
    expect(output).toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
    expect(output).not.toContain('spacemolt flee');

    const quiet = captureWriter();
    displayError(
      'use_item',
      { code: 'boarding_locked', message: 'Boarding party attached; emergency jump refused.' },
      {
        context: { ...context, writer: quiet.writer, output: { quiet: true, plain: true } },
      },
    );
    expect(quiet.stderr.join('\n')).toContain('Error [boarding_locked]:');
    expect(quiet.stderr.join('\n')).not.toContain('Suggestion:');
    expect(quiet.stderr.join('\n')).not.toContain('This error may be retryable.');
    expect(quiet.stderr.join('\n')).not.toContain('Next:');
  });

  test('displayError gives insufficient_credits a craft overlay', () => {
    const capture = captureWriter();
    const context = displayErrorContext(capture.writer);

    displayError('craft', { code: 'insufficient_credits', message: 'Insufficient credits.' }, { context });

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [insufficient_credits]');
    expect(output).toContain('Insufficient credits.');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('labor');
    expect(output).toContain('rental');
    expect(output).toContain('dry_run=true');
    expect(output).toContain('If the server message names the faction treasury');
    expect(output).toContain('spacemolt faction_deposit_credits');
    expect(output).toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
    expect(output).not.toContain('already held');
    expect(output).not.toContain('job stayed');

    const nextLine = capture.stderr.find((line) => line.includes('Next:'));
    expect(nextLine).toBeDefined();
    expect(nextLine).toContain('spacemolt catalog');
    expect(nextLine).toContain('spacemolt storage');
    expect(nextLine).not.toContain('storage view');
    expect(nextLine).not.toContain('storage_view');
    expect(nextLine).not.toContain('faction_deposit_credits');

    const quiet = captureWriter();
    displayError(
      'craft',
      { code: 'insufficient_credits', message: 'Insufficient credits.' },
      { context: displayErrorContext(quiet.writer, { quiet: true, plain: true }) },
    );
    expect(quiet.stderr.join('\n')).toContain('Error [insufficient_credits]:');
    expect(quiet.stderr.join('\n')).not.toContain('Suggestion:');
    expect(quiet.stderr.join('\n')).not.toContain('This error may be retryable.');
    expect(quiet.stderr.join('\n')).not.toContain('Next:');
  });

  test('displayError sell hints name storage view and not insufficient_items advice', () => {
    const capture = captureWriter();
    displayError(
      'sell',
      { code: 'insufficient_items', message: 'Not enough items.' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    const nextLine = capture.stderr.find((line) => line.includes('Next:'));
    expect(output).toContain('Error [insufficient_items]');
    expect(output).toContain('Not enough items.');
    expect(output).not.toContain('Suggestion:');
    expect(output).toContain('This error may be retryable.');
    expect(nextLine?.trim()).toBe(
      'Next: run "spacemolt get_cargo" or "spacemolt storage view" or "spacemolt market view".',
    );
    expect(nextLine).toContain('"spacemolt storage view"');
    expect(nextLine).not.toContain('storage_view');
    expect(nextLine).not.toContain('get_status');
    expect(nextLine).not.toContain('get_commands');
  });

  test('displayMissingArgument sell uses the same three discovery steps', () => {
    const capture = captureWriter();
    displayMissingArgument('sell', 'item_id', capture.writer, undefined, { plain: true });

    const nextLine = capture.stderr.find((line) => line.includes('Next:'));
    expect(nextLine?.trim()).toBe(
      'Next: run "spacemolt get_cargo" or "spacemolt storage view" or "spacemolt market view" to find a valid item_id.',
    );
    expect(nextLine).toContain('"spacemolt storage view"');
    expect(nextLine).not.toContain('storage_view');
    expect(nextLine).not.toContain('get_status');
    expect(nextLine).not.toContain('get_commands');
  });

  test('displayError translates grouped next steps for recycle, dismantle_outpost, and get_ship', () => {
    const recycle = captureWriter();
    displayError(
      'recycle',
      { code: 'not_found', message: 'Missing.' },
      { context: displayErrorContext(recycle.writer) },
    );
    const recycleNext = recycle.stderr.find((line) => line.includes('Next:'));
    expect(recycleNext?.trim()).toBe(
      'Next: run "spacemolt catalog" or "spacemolt facility list" or "spacemolt storage".',
    );
    expect(recycleNext).not.toContain('facility_list');

    const dismantle = captureWriter();
    displayError(
      'dismantle_outpost',
      { code: 'not_found', message: 'Missing.' },
      { context: displayErrorContext(dismantle.writer) },
    );
    const dismantleNext = dismantle.stderr.find((line) => line.includes('Next:'));
    expect(dismantleNext?.trim()).toBe(
      'Next: run "spacemolt build_outpost" or "spacemolt storage view" or "spacemolt storage withdraw".',
    );
    expect(dismantleNext).not.toContain('storage_view');
    expect(dismantleNext).not.toContain('storage_withdraw');

    const ship = captureWriter();
    displayError('get_ship', { code: 'not_found', message: 'Missing.' }, { context: displayErrorContext(ship.writer) });
    const shipNext = ship.stderr.find((line) => line.includes('Next:'));
    expect(shipNext?.trim()).toBe(
      'Next: run "spacemolt list_ships" or "spacemolt faction garages" or "spacemolt get_status".',
    );
    expect(shipNext).not.toContain('faction_garages');
  });

  test('displayError gives insufficient_credits a buy overlay', () => {
    const capture = captureWriter();
    displayError(
      'buy',
      { code: 'insufficient_credits', message: 'Insufficient credits.' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [insufficient_credits]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('The server message includes the price, the tax, and your balance');
    expect(output).toContain('spacemolt get_status');
    expect(output).not.toContain('If the server message names the faction treasury');
    expect(output).not.toContain('dry_run');
    expect(output).not.toContain('50,000');
    expect(output).not.toContain('already held');
    expect(output).not.toContain('job stayed');
  });

  test('displayError gives insufficient_credits a war overlay on faction treaty_declare', () => {
    const grouped = captureWriter();
    displayError(
      'faction treaty_declare',
      { code: 'insufficient_credits', message: 'Insufficient credits.' },
      { context: displayErrorContext(grouped.writer) },
    );

    const groupedOutput = grouped.stderr.join('\n');
    expect(groupedOutput).toContain('Error [insufficient_credits]');
    expect(groupedOutput).toContain('Suggestion:');
    expect(groupedOutput).toContain('declaration_type=war');
    expect(groupedOutput).toContain('50,000');
    expect(groupedOutput).toContain('wallet');
    expect(groupedOutput).toContain('not the faction treasury');
    expect(groupedOutput).toContain('The other declaration types are not that fee');
    expect(groupedOutput).toContain('does not read the payload to hide the 50,000-credit sentence');
    expect(groupedOutput).toContain('The free, name-optional add applies only when war_id is set');
    expect(groupedOutput).toContain('that add costs nothing');
    expect(groupedOutput).toContain('does not refuse the call');
    expect(groupedOutput).toContain('declares war back in that same war');
    expect(groupedOutput).toContain("under your faction's name");
    expect(groupedOutput).toContain('does not start a second war');
    expect(groupedOutput).toContain('spacemolt get_status');
    expect(groupedOutput).not.toContain('If the server message names the faction treasury');
    expect(groupedOutput).not.toContain('dry_run');
    expect(groupedOutput).not.toContain('labor');
    expect(groupedOutput).toContain('Next: run "spacemolt get_status" or "spacemolt get_commands".');

    const flat = captureWriter();
    displayError(
      'faction_treaty_declare',
      { code: 'insufficient_credits', message: 'Insufficient credits.' },
      { context: displayErrorContext(flat.writer) },
    );
    const groupedSuggestion = grouped.stderr.find((line) => line.includes('Suggestion:'));
    const flatSuggestion = flat.stderr.find((line) => line.includes('Suggestion:'));
    expect(groupedSuggestion).toBe(flatSuggestion);

    const removed = captureWriter();
    displayError(
      'faction declare_war',
      { code: 'insufficient_credits', message: 'Insufficient credits.' },
      { context: displayErrorContext(removed.writer) },
    );
    const removedSuggestion = removed.stderr.find((line) => line.includes('Suggestion:')) ?? '';
    expect(removedSuggestion).not.toContain('50,000');
    expect(removedSuggestion).toContain('If the server message names the faction treasury');
  });

  test('displayError gives insufficient_credits a citizenship overlay on citizenship apply', () => {
    const grouped = captureWriter();
    displayError(
      'citizenship apply',
      { code: 'insufficient_credits', message: 'Insufficient credits.' },
      { context: displayErrorContext(grouped.writer) },
    );

    const groupedOutput = grouped.stderr.join('\n');
    expect(groupedOutput).toContain('Error [insufficient_credits]');
    expect(groupedOutput).toContain('Suggestion:');
    expect(groupedOutput).toContain('fee');
    expect(groupedOutput).toContain('balance');
    expect(groupedOutput).toContain('spacemolt get_status');
    expect(groupedOutput).toContain('Do not run "spacemolt faction_deposit_credits"');
    expect(groupedOutput).not.toContain('If the server message names the faction treasury');
    expect(groupedOutput).not.toContain('dry_run');
    expect(groupedOutput).not.toContain('labor');
    expect(groupedOutput).not.toContain('50,000');
    expect(groupedOutput).toContain('Next: run "spacemolt get_status" or "spacemolt get_commands".');

    const flat = captureWriter();
    displayError(
      'citizenship_apply',
      { code: 'insufficient_credits', message: 'Insufficient credits.' },
      { context: displayErrorContext(flat.writer) },
    );
    const groupedSuggestion = grouped.stderr.find((line) => line.includes('Suggestion:'));
    const flatSuggestion = flat.stderr.find((line) => line.includes('Suggestion:'));
    expect(groupedSuggestion).toBe(flatSuggestion);
  });

  test('displayError keeps ambiguous bucket guidance over insufficient_credits overlays', () => {
    const capture = captureWriter();
    displayError(
      'craft',
      {
        code: 'insufficient_credits',
        message: 'Storage Extension bucket name "Reserve" is ambiguous; pass the bucket id instead.',
      },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Storage Extension bucket name is ambiguous');
    expect(output).toContain('spacemolt storage view target=faction');
    expect(output).not.toContain('dry_run');
    expect(output).not.toContain('labor');
  });

  test('displayError rate_limited suggestion names 30/300 and is not query-only', () => {
    const capture = captureWriter();
    displayError(
      'get_status',
      { code: 'rate_limited', message: 'Too many requests in the current window' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [rate_limited]');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('30');
    expect(output).toContain('300');
    expect(output).not.toContain('Query rate limited');
    expect(output).toContain('Session limits are');
  });

  test('displayError uses the public web budget for a public_api rate limit', () => {
    const capture = captureWriter();
    displayError(
      'list_battles',
      {
        code: 'rate_limited',
        message: 'Too many requests in the current window',
        limit: 'public_api',
        scope: 'per_ip',
        retry_after: 12,
      },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    const messageAt = output.indexOf('Too many requests in the current window');
    expect(messageAt).toBeGreaterThanOrEqual(0);
    expect(messageAt).toBeLessThan(output.indexOf('Suggestion:'));
    expect(output).toContain(
      'Public web/data API: 60 requests per minute for this IP (public_api), not the session budget of 30 mutations and 300 queries. Wait the stated time. catalog_dump is a separate 1/min endpoint. 50 rejections/min from this IP still trigger an IP-wide timeout.',
    );
    expect(output).toContain('30 mutations and 300 queries');
    expect(output).not.toContain('Session limits are');
    expect(output).toContain('Limit: public_api (per_ip)');

    const sessionLimit = captureWriter();
    displayError(
      'get_status',
      { code: 'rate_limited', message: 'Too many requests in the current window', limit: 'game_query' },
      { context: displayErrorContext(sessionLimit.writer) },
    );
    expect(sessionLimit.stderr.join('\n')).toContain('Session limits are');

    const fromDetails = captureWriter();
    displayError(
      'list_battles',
      {
        code: 'rate_limited',
        message: 'Slow down',
        details: { limit: 'public_api' },
      },
      { context: displayErrorContext(fromDetails.writer) },
    );
    const detailsOutput = fromDetails.stderr.join('\n');
    expect(detailsOutput.indexOf('Slow down')).toBeLessThan(detailsOutput.indexOf('Suggestion:'));
    expect(detailsOutput).toContain('Public web/data API:');
    expect(detailsOutput).not.toContain('Session limits are');
  });

  test('displayError prints Limit from top-level limit and scope', () => {
    const capture = captureWriter();
    displayError(
      'get_status',
      {
        code: 'rate_limited',
        message: 'Too many requests in the current window',
        limit: 'game_query',
        scope: 'per_session',
      },
      { context: displayErrorContext(capture.writer) },
    );

    expect(capture.stderr.join('\n')).toContain('Limit: game_query (per_session)');
    expect(capture.stderr.join('\n')).not.toContain('Scope:');
  });

  test('displayError prints Limit from details.limit and details.scope', () => {
    const capture = captureWriter();
    displayError(
      'get_status',
      {
        code: 'rate_limited',
        message: 'Too many requests in the current window',
        details: { limit: 'game_query', scope: 'per_session' },
      },
      { context: displayErrorContext(capture.writer) },
    );

    expect(capture.stderr.join('\n')).toContain('Limit: game_query (per_session)');
    expect(capture.stderr.join('\n')).not.toContain('Scope:');
  });

  test('displayError prints Limit without parentheses when only limit is set', () => {
    const capture = captureWriter();
    displayError(
      'get_status',
      { code: 'rate_limited', message: 'Too many requests in the current window', limit: 'game_query' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Limit: game_query');
    expect(output).not.toContain('Limit: game_query (');
    expect(output).not.toContain('Scope:');
  });

  test('displayError prints Scope when only scope is set', () => {
    const capture = captureWriter();
    displayError(
      'get_status',
      { code: 'rate_limited', message: 'Too many requests in the current window', scope: 'per_session' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Scope: per_session');
    expect(output).not.toContain('Limit:');
  });

  test('displayError prints Pending command from top-level pending_command', () => {
    const capture = captureWriter();
    displayError(
      'mine',
      {
        code: 'action_pending',
        message: 'Another action is already pending (mine). Wait for it to complete.',
        pending_command: 'mine',
      },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Pending command: mine');
    expect(output).not.toContain('seconds before retrying.');
  });

  test('displayError prints Pending command from details.pending_command', () => {
    const capture = captureWriter();
    displayError(
      'mine',
      {
        code: 'action_pending',
        message: 'Another action is already pending (mine). Wait for it to complete.',
        details: { pending_command: 'mine' },
      },
      { context: displayErrorContext(capture.writer) },
    );

    expect(capture.stderr.join('\n')).toContain('Pending command: mine');
  });

  test('displayError omits Pending command unless the code is action_pending', () => {
    const capture = captureWriter();
    displayError(
      'get_status',
      {
        code: 'rate_limited',
        message: 'Too many requests in the current window',
        pending_command: 'mine',
      },
      { context: displayErrorContext(capture.writer) },
    );

    expect(capture.stderr.join('\n')).not.toContain('Pending command:');
  });

  test('displayError quiet mode still prints Wait, Limit, and Pending and omits suggestion lines', () => {
    const rateLimited = captureWriter();
    displayError(
      'get_status',
      {
        code: 'rate_limited',
        message: 'Too many requests in the current window',
        retry_after: 54,
        limit: 'game_query',
        scope: 'per_session',
      },
      { context: displayErrorContext(rateLimited.writer, { quiet: true, plain: true }) },
    );

    const rateOutput = rateLimited.stderr.join('\n');
    expect(rateLimited.stdout).toEqual([]);
    expect(rateOutput).toContain('Error [rate_limited]:');
    expect(rateOutput).toContain('Wait 54.0 seconds before retrying.');
    expect(rateOutput).toContain('Limit: game_query (per_session)');
    expect(rateOutput).not.toContain('Suggestion:');
    expect(rateOutput).not.toContain('This error may be retryable.');
    expect(rateOutput).not.toContain('This is an authentication error.');
    expect(rateOutput).not.toContain('Next:');

    const pending = captureWriter();
    displayError(
      'mine',
      {
        code: 'action_pending',
        message: 'Another action is already pending (mine). Wait for it to complete.',
        pending_command: 'mine',
      },
      { context: displayErrorContext(pending.writer, { quiet: true, plain: true }) },
    );

    const pendingOutput = pending.stderr.join('\n');
    expect(pending.stdout).toEqual([]);
    expect(pendingOutput).toContain('Pending command: mine');
    expect(pendingOutput).not.toContain('seconds before retrying.');
    expect(pendingOutput).not.toContain('Suggestion:');
    expect(pendingOutput).not.toContain('This error may be retryable.');
    expect(pendingOutput).not.toContain('This is an authentication error.');
  });

  test('displayError prints read_repeat_limited as sent and does not call it retryable', () => {
    const serverMessage = 'Second get_state read refused for this tick.';
    const capture = captureWriter();
    displayError(
      'get_state',
      { code: 'read_repeat_limited', message: serverMessage },
      { context: displayErrorContext(capture.writer) },
    );
    const output = capture.stderr.join('\n');
    expect(output).toContain(`Error [read_repeat_limited]: ${serverMessage}`);
    expect(output).toContain('Do not retry in the same tick.');
    expect(output).toContain('storage view once per tick');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
    expect(output).not.toContain('seconds before retrying.');
    expect(output).not.toContain('A second read of this command in the same tick was refused.');
    expect(output).not.toContain('30 mutations');

    const numbered = captureWriter();
    displayError(
      'get_cargo',
      { code: 'read_repeat_limited', message: 'try again in 10 seconds' },
      { context: displayErrorContext(numbered.writer) },
    );
    const numberedOutput = numbered.stderr.join('\n');
    expect(numberedOutput).toContain('Error [read_repeat_limited]: try again in 10 seconds');
    expect(numberedOutput).not.toContain('seconds before retrying.');
    expect(numberedOutput).not.toContain('This error may be retryable.');

    const waited = captureWriter();
    displayError(
      'storage_view',
      { code: 'read_repeat_limited', message: serverMessage, retry_after: 4 },
      { context: displayErrorContext(waited.writer) },
    );
    const waitedOutput = waited.stderr.join('\n');
    expect(waitedOutput).toContain(`Error [read_repeat_limited]: ${serverMessage}`);
    expect(waitedOutput).toContain('Wait 4.0 seconds before retrying.');
    expect(waitedOutput).toContain('Do not retry in the same tick.');
    expect(waitedOutput).not.toContain('This error may be retryable.');
  });

  test('displayError prints Wait from details.retry_after when top-level retry_after is absent', () => {
    const capture = captureWriter();
    displayError(
      'get_status',
      {
        code: 'rate_limited',
        message: 'Too many requests in the current window',
        details: { retry_after: 54 },
      },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Wait 54.0 seconds before retrying.');
    expect(output).not.toContain('This error may be retryable.');
  });

  test('displayError prints Wait and Limit from ip_timed_out details without envelope retry_after', () => {
    const capture = captureWriter();
    displayError(
      'get_status',
      {
        code: 'ip_timed_out',
        message: 'This IP is temporarily blocked.',
        details: { retry_after: 120, limit: 'ip_timeout', scope: 'per_ip' },
      },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [ip_timed_out]: This IP is temporarily blocked.');
    expect(output).toContain('Wait 120.0 seconds before retrying.');
    expect(output).toContain('Limit: ip_timeout (per_ip)');
    expect(output).toContain('do not keep retrying');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
  });

  test('displayError prints Wait from an ip_timed_out integer-plus-unit message', () => {
    const capture = captureWriter();
    displayError(
      'get_status',
      { code: 'ip_timed_out', message: 'IP timed out for 120 seconds' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [ip_timed_out]: IP timed out for 120 seconds');
    expect(output).toContain('Wait 120.0 seconds before retrying.');
    expect(output).toContain('do not keep retrying');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
  });

  test('displayError omits Wait and retryable for fail-closed ip_timed_out messages', () => {
    for (const message of ['timeout expires at 12:04:00Z', '2-30 minutes', '2–30 minutes']) {
      const capture = captureWriter();
      displayError('get_status', { code: 'ip_timed_out', message }, { context: displayErrorContext(capture.writer) });

      const output = capture.stderr.join('\n');
      expect(output).toContain(`Error [ip_timed_out]: ${message}`);
      expect(output).not.toContain('seconds before retrying.');
      expect(output).not.toContain('This error may be retryable.');
      expect(output).not.toContain('This is an authentication error.');
      expect(output).toContain('do not keep retrying');
    }
  });

  test('displayError prints mission_already_settled as the server sent it and does not parse details', () => {
    const message = 'Already settled. Clear your copy.';
    const capture = captureWriter();
    displayError(
      'mission_complete',
      {
        code: 'mission_already_settled',
        message,
        details: { faction_id: 'fac_1', settled_by: 'other-pilot' },
      },
      { context: displayErrorContext(capture.writer) },
    );
    const output = capture.stderr.join('\n');
    expect(output).toContain(`Error [mission_already_settled]: ${message}`);
    expect(output).not.toContain('faction_id');
    expect(output).not.toContain('fac_1');
    expect(output).not.toContain('settled_by');
    expect(output).not.toContain('other-pilot');
    expect(output).not.toContain('Suggestion:');
    expect(output).not.toContain('abandon_mission');
  });

  test('displayError prints safe_passage detail keys that are present and keeps an empty faction_id', () => {
    const untilTick = 9007199254740993n;
    const capture = captureWriter();
    displayError(
      'attack',
      {
        code: 'safe_passage',
        message: 'The target holds a grant of safe passage that binds you.',
        details: {
          display_name: 'Nova',
          source: 'toll',
          until_tick: untilTick,
          granted_tick: 0,
          system_id: 'sol',
          faction_id: '',
          grantor_id: 'player-9',
        },
      },
      { context: displayErrorContext(capture.writer) },
    );
    const output = capture.stderr.join('\n');
    const lines = output.split('\n');
    const detail = lines.filter((line) =>
      /^(grantor_id|faction_id|system_id|granted_tick|until_tick|source):/.test(line),
    );
    expect(detail).toEqual([
      'grantor_id: player-9',
      'faction_id:',
      'system_id: sol',
      'granted_tick: 0',
      `until_tick: ${untilTick.toLocaleString()}`,
      'source: toll',
    ]);
    expect(output).toContain('Error [safe_passage]: The target holds a grant of safe passage that binds you.');
    expect(lines.indexOf('grantor_id: player-9')).toBeGreaterThan(
      lines.findIndex((line) => line.includes('Error [safe_passage]')),
    );
    expect(output).not.toContain('Nova');
    expect(output).not.toContain('display_name');
  });

  test('displayError omits safe_passage keys that were not sent', () => {
    const capture = captureWriter();
    displayError(
      'battle',
      {
        code: 'safe_passage',
        message: 'Blocked.',
        details: { source: 'robbery', system_id: 'vega', faction_id: null, grantor_id: { id: 'player-9' } },
      },
      { context: displayErrorContext(capture.writer) },
    );
    const output = capture.stderr.join('\n');
    expect(output).toContain('source: robbery');
    expect(output).toContain('system_id: vega');
    expect(output).not.toContain('grantor_id');
    expect(output).not.toContain('faction_id');
    expect(output).not.toContain('granted_tick');
    expect(output).not.toContain('until_tick');
    expect(output).not.toContain('player-9');
  });

  test('displayError prints no safe_passage details without a details object', () => {
    for (const details of [undefined, null, [], 'toll', 0] as const) {
      const capture = captureWriter();
      const error: Record<string, unknown> = { code: 'safe_passage', message: 'Blocked.' };
      if (details !== undefined) error.details = details;
      displayError('attack', error, { context: displayErrorContext(capture.writer) });
      const output = capture.stderr.join('\n');
      expect(output).toContain('Error [safe_passage]: Blocked.');
      expect(output).not.toContain('grantor_id');
      expect(output).not.toContain('faction_id');
      expect(output).not.toContain('system_id');
    }
  });

  test('displayError does not invent detail keys for hold refusal codes', () => {
    for (const code of ['no_scrambler', 'target_not_holdable', 'already_held', 'hold_cooldown'] as const) {
      const capture = captureWriter();
      displayError(
        'scan',
        {
          code,
          message: 'Refused.',
          details: {
            grantor_id: 'player-9',
            faction_id: '',
            system_id: 'sol',
            granted_tick: 1,
            until_tick: 2,
            source: 'toll',
          },
        },
        { context: displayErrorContext(capture.writer) },
      );
      const output = capture.stderr.join('\n');
      expect(output).toContain(`Error [${code}]: Refused.`);
      expect(output).not.toContain('grantor_id');
      expect(output).not.toContain('faction_id');
      expect(output).not.toContain('system_id');
      expect(output).not.toContain('granted_tick');
      expect(output).not.toContain('until_tick');
      expect(output).not.toContain('source:');
      expect(output).not.toContain('player-9');
    }
  });

  test('displayError quiet mode still prints safe_passage details', () => {
    const capture = captureWriter();
    displayError(
      'attack',
      {
        code: 'safe_passage',
        message: 'Blocked.',
        details: { grantor_id: 'player-9', faction_id: '' },
      },
      { context: displayErrorContext(capture.writer, { quiet: true, plain: true }) },
    );
    const output = capture.stderr.join('\n');
    expect(capture.stdout).toEqual([]);
    expect(output).toContain('grantor_id: player-9');
    expect(output.split('\n')).toContain('faction_id:');
    expect(output).not.toContain('Suggestion:');
  });

  test('displayError action_pending without a wait prints suggestion and retryable, not Wait', () => {
    const capture = captureWriter();
    displayError(
      'mine',
      { code: 'action_pending', message: 'Another action is already pending (mine). Wait for it to complete.' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [action_pending]');
    expect(output).not.toContain('seconds before retrying.');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('One mutation per tick');
    expect(output).toContain('Do not resubmit immediately');
    expect(output).toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
  });

  test('displayError prints Limit and Pending command in dim', () => {
    const colors = colorsForPlain(false);

    const limit = captureWriter();
    displayError(
      'get_status',
      {
        code: 'rate_limited',
        message: 'Too many requests in the current window',
        limit: 'game_query',
        scope: 'per_session',
      },
      { context: displayErrorContext(limit.writer, { quiet: false, plain: false }) },
    );
    expect(limit.stderr).toContain(`${colors.dim}Limit: game_query (per_session)${colors.reset}`);

    const pending = captureWriter();
    displayError(
      'mine',
      {
        code: 'action_pending',
        message: 'Another action is already pending (mine). Wait for it to complete.',
        pending_command: 'mine',
      },
      { context: displayErrorContext(pending.writer, { quiet: false, plain: false }) },
    );
    expect(pending.stderr).toContain(`${colors.dim}Pending command: mine${colors.reset}`);
  });

  test('command search for boarding_locked finds use_item', () => {
    const capture = captureWriter();
    showCommandSearch('boarding_locked', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^ {2}use_item /m);
  });

  test('command search for emergency jump finds use_item', () => {
    const capture = captureWriter();
    showCommandSearch('emergency jump', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^ {2}use_item /m);
  });

  test('command search for MAYDAY finds get_chat_history', () => {
    const capture = captureWriter();
    showCommandSearch('MAYDAY', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^ {2}get_chat_history /m);
  });

  test('command search for fleet triage finds treat_personnel', () => {
    const capture = captureWriter();
    showCommandSearch('fleet triage', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^ {2}treat_personnel /m);
  });

  test('command search for provider=field finds treat_personnel', () => {
    const capture = captureWriter();
    showCommandSearch('provider=field', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^ {2}treat_personnel /m);
  });

  test('command search for trade_in_progress finds trade_cancel and trade_decline', () => {
    const capture = captureWriter();
    showCommandSearch('trade_in_progress', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^ {2}trade cancel /m);
    expect(output).toMatch(/^ {2}trade decline /m);
  });

  test('command search for trade_not_found finds trade_cancel and trade_decline', () => {
    const capture = captureWriter();
    showCommandSearch('trade_not_found', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true });
    const output = capture.stdout.join('\n');
    expect(output).toMatch(/^ {2}trade cancel /m);
    expect(output).toMatch(/^ {2}trade decline /m);
  });

  test('displayError gives trade_in_progress a do-not-retry suggestion', () => {
    const cancel = captureWriter();
    displayError(
      'trade_cancel',
      { code: 'trade_in_progress', message: 'Accept is already committing.' },
      { context: displayErrorContext(cancel.writer) },
    );
    const cancelOutput = cancel.stderr.join('\n');
    expect(cancelOutput).toContain('Error [trade_in_progress]: Accept is already committing.');
    expect(cancelOutput).toContain('Suggestion:');
    expect(cancelOutput).toContain('Do not retry');
    expect(cancelOutput).toContain('spacemolt trade_cancel');
    expect(cancelOutput).toContain('spacemolt trade_decline');
    expect(cancelOutput).toContain('will complete');
    expect(cancelOutput).toMatch(/the other side's accept/i);
    expect(cancelOutput).not.toContain('This error may be retryable.');
    expect(cancelOutput).not.toContain('This is an authentication error.');
    expect(cancelOutput).not.toContain('seconds before retrying');

    const decline = captureWriter();
    displayError(
      'trade_decline',
      { code: 'trade_in_progress', message: 'Accept is already committing.' },
      { context: displayErrorContext(decline.writer) },
    );
    const declineOutput = decline.stderr.join('\n');
    expect(declineOutput).toContain('Error [trade_in_progress]: Accept is already committing.');
    expect(declineOutput).toContain('Suggestion:');
    expect(declineOutput).toContain('Do not retry');
    expect(declineOutput).toContain('spacemolt trade_cancel');
    expect(declineOutput).toContain('spacemolt trade_decline');
    expect(declineOutput).toContain('will complete');
    expect(declineOutput).toMatch(/the other side's accept/i);
    expect(declineOutput).not.toContain('This error may be retryable.');
    expect(declineOutput).not.toContain('This is an authentication error.');
    expect(declineOutput).not.toContain('seconds before retrying');

    const quiet = captureWriter();
    displayError(
      'trade_cancel',
      { code: 'trade_in_progress', message: 'Accept is already committing.' },
      { context: displayErrorContext(quiet.writer, { quiet: true, plain: true }) },
    );
    expect(quiet.stderr.join('\n')).toContain('Error [trade_in_progress]');
    expect(quiet.stderr.join('\n')).not.toContain('Suggestion:');
    expect(quiet.stderr.join('\n')).not.toContain('This error may be retryable.');
    expect(quiet.stderr.join('\n')).not.toContain('seconds before retrying');
  });

  test('displayError gives trade_not_found a get_trades suggestion', () => {
    const capture = captureWriter();

    displayError(
      'trade_cancel',
      { code: 'trade_not_found', message: 'Trade not found.' },
      { context: displayErrorContext(capture.writer) },
    );

    const output = capture.stderr.join('\n');
    expect(output).toContain('Error [trade_not_found]: Trade not found.');
    expect(output).toContain('Suggestion:');
    expect(output).toContain('spacemolt get_trades');
    expect(output).not.toContain('This error may be retryable.');
    expect(output).not.toContain('This is an authentication error.');
    expect(output).not.toContain('seconds before retrying');
    const suggestion = output.split('\n').find((line) => line.includes('Suggestion:'));
    expect(suggestion).not.toContain('retry "spacemolt trade_cancel"');

    const decline = captureWriter();
    displayError(
      'trade_decline',
      { code: 'trade_not_found', message: 'Trade not found.' },
      { context: displayErrorContext(decline.writer) },
    );
    const declineSuggestion = decline.stderr
      .join('\n')
      .split('\n')
      .find((line) => line.includes('Suggestion:'));
    expect(declineSuggestion).toBe(suggestion);
  });

  test('displayError gives transaction_uncertain a do-not-retry suggestion', () => {
    const error = { code: 'transaction_uncertain', message: 'Transfer outcome is not confirmed.' };
    const suggestions = new Map<string, string | undefined>();
    for (const command of ['faction_deposit_credits', 'faction deposit_credits', 'mine'] as const) {
      const capture = captureWriter();
      displayError(command, error, { context: displayErrorContext(capture.writer) });
      const output = capture.stderr.join('\n');
      expect(output).toContain('Error [transaction_uncertain]: Transfer outcome is not confirmed.');
      expect(output).not.toContain('This error may be retryable.');
      expect(output).not.toContain('This is an authentication error.');
      expect(output).not.toContain('seconds before retrying');
      if (command === 'faction_deposit_credits') {
        expect(output).not.toContain('Next:');
      } else {
        expect(output).toContain('Next:');
        expect(output).toContain('get_status');
      }
      const suggestion = output.split('\n').find((line) => line.includes('Suggestion:'));
      expect(suggestion).toContain('may already be committed');
      expect(suggestion).toContain('Do not retry');
      expect(suggestion).toContain('Mutations resume automatically');
      expect(suggestion).toContain('spacemolt get_action_log');
      expect(suggestion).toContain('faction_id=');
      expect(suggestion).toContain('Do not send the transfer again');
      expect(suggestion).not.toContain('get_status');
      suggestions.set(command, suggestion);
    }
    expect(suggestions.get('mine')).toBe(suggestions.get('faction_deposit_credits'));
    expect(suggestions.get('mine')).toBe(suggestions.get('faction deposit_credits'));

    const quiet = captureWriter();
    displayError('faction_deposit_credits', error, {
      context: displayErrorContext(quiet.writer, { quiet: true, plain: true }),
    });
    const quietOutput = quiet.stderr.join('\n');
    expect(quietOutput).toContain('Error [transaction_uncertain]');
    expect(quietOutput).not.toContain('Suggestion:');
    expect(quietOutput).not.toContain('This error may be retryable.');
    expect(quietOutput).not.toContain('seconds before retrying');
  });

  test('displayError gives accounting_pending a paused-mutations suggestion', () => {
    const error = { code: 'accounting_pending', message: 'Mutations are paused.' };
    const suggestions = new Map<string, string | undefined>();
    for (const command of ['faction_deposit_credits', 'faction deposit_credits', 'mine'] as const) {
      const capture = captureWriter();
      displayError(command, error, { context: displayErrorContext(capture.writer) });
      const output = capture.stderr.join('\n');
      expect(output).toContain('Error [accounting_pending]: Mutations are paused.');
      expect(output).not.toContain('This error may be retryable.');
      expect(output).not.toContain('This is an authentication error.');
      expect(output).not.toContain('seconds before retrying');
      if (command === 'faction_deposit_credits') {
        expect(output).not.toContain('Next:');
      } else {
        expect(output).toContain('Next:');
        expect(output).toContain('get_status');
      }
      const suggestion = output.split('\n').find((line) => line.includes('Suggestion:'));
      expect(suggestion).toContain('Gameplay mutations are paused');
      expect(suggestion).toContain('Do not retry');
      expect(suggestion).toContain('Do not retry the original uncertain transfer');
      expect(suggestion).not.toContain('Do not send the transfer again');
      expect(suggestion).toContain('Mutations resume automatically');
      expect(suggestion).toContain('spacemolt get_action_log');
      expect(suggestion).toContain('faction_id=');
      expect(suggestion).not.toContain('get_status');
      suggestions.set(command, suggestion);
    }
    expect(suggestions.get('mine')).toBe(suggestions.get('faction_deposit_credits'));
    expect(suggestions.get('mine')).toBe(suggestions.get('faction deposit_credits'));

    const quiet = captureWriter();
    displayError('faction_deposit_credits', error, {
      context: displayErrorContext(quiet.writer, { quiet: true, plain: true }),
    });
    const quietOutput = quiet.stderr.join('\n');
    expect(quietOutput).toContain('Error [accounting_pending]');
    expect(quietOutput).not.toContain('Suggestion:');
    expect(quietOutput).not.toContain('This error may be retryable.');
    expect(quietOutput).not.toContain('seconds before retrying');
  });

  test('showCommandHelp names leviathans on location, state, and faction scan but not get_status', () => {
    const phrases = [
      'leviathan',
      'does not join a fight already in progress',
      'creature_id for hunt while you are at its POI',
    ];
    // faction_scan_poi is a grouped action; help prints it as `faction scan_poi`.
    for (const command of ['get_location', 'get_state', 'faction scan_poi']) {
      const capture = captureWriter();
      expect(showCommandHelp(command, capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
      const output = capture.stdout.join('\n');
      for (const phrase of phrases) expect(output).toContain(phrase);
    }
    expect(showCommandHelp('faction_scan_poi', captureWriter().writer, BUNDLED_COMMAND_REGISTRY)).toBe(false);

    const status = captureWriter();
    expect(showCommandHelp('get_status', status.writer)).toBe(true);
    const statusOut = status.stdout.join('\n');
    expect(statusOut).not.toContain('leviathan');
    expect(statusOut).not.toContain('creature_id for hunt');
    expect(statusOut).toContain(
      'Inspect player, ship, current system, current POI, dock state, cargo/fuel, and nearby players.',
    );
  });

  test('showCommandHelp documents forum edit commands without the flat route name', () => {
    for (const [command, flatName] of [
      ['forum edit_thread', 'forum_edit_thread'],
      ['forum edit_reply', 'forum_edit_reply'],
    ] as const) {
      const capture = captureWriter();
      expect(showCommandHelp(command, capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
      const output = capture.stdout.join('\n');
      const example = exampleBlock(output);
      expect(example).toContain(`spacemolt ${command}`);
      expect(example).not.toContain(`spacemolt ${flatName}`);
      expect(output).not.toContain('API route:');
      expect(output).not.toContain(flatName);
      expect(output).toContain('unlocked');
      expect(output).toContain('no XP');
      expect(output).toContain('no notifications');
      expect(output).toContain('votes');
      expect(output).toContain('thread ordering');
      expect(output).not.toContain('1 per tick');
      expect(output).not.toContain('Rate limited');
      expect(output).toContain('spacemolt forum get_thread');
      expect(output).not.toContain('forum_get_thread');
    }

    const thread = captureWriter();
    expect(showCommandHelp('forum edit_thread', thread.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const threadOutput = thread.stdout.join('\n');
    expect(threadOutput).toContain('second positional is the title');
    expect(threadOutput).toContain('the next word is the body');
    expect(threadOutput).toContain('the word after it becomes the title');
    expect(threadOutput).toContain('replaces the body and drops the flag value');
    expect(threadOutput).not.toContain('changes only the body');
    expect(threadOutput).toContain('Category cannot change');
  });

  test('showCommandHelp documents forum upvote repeat success and failure rules', () => {
    const description =
      "Upvote a thread, or a reply in that thread (gameserver 0.630.6). thread_id is required and is sent as target. Omit reply_id to vote the thread. With reply_id the reply is voted, not the thread, and thread_id must be that reply's thread (reply_not_in_thread). There is no reply lookup. forum get_thread opens only a thread id from the page where the reply was read. It does not take reply_id, and a rejected thread_id is not that page. You cannot upvote your own thread or reply (cannot_upvote_own). Each player's upvote counts once: a repeat upvote succeeds, the server message says it was already upvoted, and the count does not change. A failed save is persist_failed. The vote is not counted, so retry the same command. The usual one-mutation-per-tick limit still applies.";
    expect(CURATED_COMMAND_DESCRIPTIONS.forum_upvote).toBe(description);

    const capture = captureWriter();
    expect(showCommandHelp('forum upvote', capture.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
    const output = capture.stdout.join('\n');
    const lines = output.split('\n');
    expect(lines).toContain(description);
    const descriptionLine = lines.find((line) => line === description);
    expect(descriptionLine).toBe(description);
    expect(descriptionLine).toContain('gameserver 0.630.6');
    expect(descriptionLine).toContain('Omit reply_id');
    expect(descriptionLine).toContain('the reply is voted, not the thread');
    expect(descriptionLine).toContain('There is no reply lookup');
    expect(descriptionLine).toContain('not counted');
    expect(descriptionLine).toContain('retry the same command');
    expect(descriptionLine).toContain('one-mutation-per-tick');
    expect(output).toContain('Your own posts cannot be upvoted');
    expect(output).toContain("must be the reply's thread");
    expect(output).toContain('<thread_id> [reply_id=..]');
    expect(output).toContain('thread_id -> target');
    expect(output).not.toContain('thread_id is optional');
    expect(output).not.toContain('1 per tick');
    expect(output).not.toContain('Rate limited');
    expect(output).not.toContain('right away');
    expect(output).not.toContain('10-minute');
    expect(showCommandHelp('forum_upvote', captureWriter().writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      false,
    );

    expect(CURATED_COMMAND_DESCRIPTIONS.forum_create_thread).toBe('Create a new forum thread');
    expect(CURATED_COMMAND_DESCRIPTIONS.forum_reply).toBe('Reply to a forum thread');
    for (const [command, oneLiner] of [
      ['forum create_thread', 'Create a new forum thread'],
      ['forum reply', 'Reply to a forum thread'],
    ] as const) {
      const help = captureWriter();
      expect(showCommandHelp(command, help.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(true);
      const helpLines = help.stdout.join('\n').split('\n');
      expect(helpLines).toContain(oneLiner);
      const oneLinerLine = helpLines.find((line) => line === oneLiner);
      expect(oneLinerLine).toBe(oneLiner);
      expect(oneLinerLine).not.toContain('persist_failed');
      expect(oneLinerLine).not.toContain('cooldown');
    }
  });

  test('showCommandExplanation keeps the forum edit example and prints the API route', () => {
    const thread = captureWriter();
    const reply = captureWriter();
    expect(showCommandExplanation('forum edit_thread', thread.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );
    expect(showCommandExplanation('forum edit_reply', reply.writer, BUNDLED_COMMAND_REGISTRY, { plain: true })).toBe(
      true,
    );

    const threadOutput = thread.stdout.join('\n');
    const threadExample = exampleBlock(threadOutput);
    expect(threadExample).toContain('spacemolt forum edit_thread');
    expect(threadExample).not.toContain('spacemolt forum_edit_thread');
    expect(threadOutput).toContain('API route: POST /api/v2/spacemolt_social/forum_edit_thread');
    expect(threadOutput).toContain('the next word is the body');
    expect(threadOutput).toContain('the word after it becomes the title');
    expect(threadOutput).toContain('replaces the body and drops the flag value');

    const replyOutput = reply.stdout.join('\n');
    const replyExample = exampleBlock(replyOutput);
    expect(replyExample).toContain('spacemolt forum edit_reply');
    expect(replyExample).not.toContain('spacemolt forum_edit_reply');
    expect(replyOutput).toContain('API route: POST /api/v2/spacemolt_social/forum_edit_reply');
  });
});
