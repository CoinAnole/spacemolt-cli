import { describe, test } from 'bun:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { SpaceMoltClient } from './api';
import type { CliRuntimeContext } from './cli-context';
import { renderStructuredResult } from './display';
import {
  catalogDumpRecipeVenuesFixture,
  getStatusFixture,
  highValueCommandFixtures,
  viewMarketFixture,
} from './display/formatter-fixtures';
import { subscribeMarketFixture } from './display/market.fixtures';
import { getNotificationsFixture } from './display/notifications.fixtures';
import { subscribeObservationFixture } from './display/status.fixtures';
import type { GeneratedApiRoute } from './openapi-metadata';
import { type RunnerDependencies, runInvocation } from './runner';
import { ACTIVE_PROFILE, setActiveProfile } from './session';
import {
  assertFixtureSchemaBaseline,
  compareHighValueFixturesToSpec,
  formatComparisonReport,
} from './test-support/fixture-schema-compare.ts';
import {
  assertGoldenFileSet,
  assertGoldenOutput,
  type GoldenManifestEntry,
  type GoldenOutput,
  type GoldenStdoutFormat,
  normalizeOutputLines,
} from './test-support/output-golden';
import type { APIResponse, GlobalOptions } from './types';

const baseOptions: GlobalOptions = {
  args: [],
  json: false,
  quiet: false,
  plain: true,
  allowUnknown: false,
  dryRun: false,
  noTimestamp: true,
  compact: false,
};

const rendererContext = {
  clock: {
    now() {
      return new Date('2026-05-29T00:00:00.000Z');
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

interface RendererGoldenCase {
  name: string;
  command: string;
  fixture: Record<string, unknown>;
  options?: Partial<GlobalOptions>;
  stdoutFormat?: GoldenStdoutFormat;
  expectedYamlKeys?: string[];
  allowFallback?: boolean;
}

function globalOptions(overrides: Partial<GlobalOptions> = {}): GlobalOptions {
  return { ...baseOptions, ...overrides };
}

function renderRendererCase(testCase: RendererGoldenCase): GoldenOutput {
  const rendered = renderStructuredResult(
    testCase.command,
    structuredClone(testCase.fixture),
    globalOptions(testCase.options),
    rendererContext,
  );

  return {
    exitCode: rendered.success ? 0 : 1,
    stdout: normalizeOutputLines(rendered.stdout),
    stderr: normalizeOutputLines(rendered.stderr),
  };
}

interface CliGoldenCase {
  name: string;
  argv: string[];
  generatedRoutes?: Record<string, GeneratedApiRoute>;
  response?: APIResponse;
  expectedExitCode?: number;
  stdoutFormat?: GoldenStdoutFormat;
  stderrFormat?: GoldenStdoutFormat;
  expectedYamlKeys?: string[];
  responsesByCommand?: Record<string, APIResponse[]>;
  stopFollowAfterPoll?: boolean;
}

function fakeClient(response: APIResponse, responsesByCommand?: Record<string, APIResponse[]>): SpaceMoltClient {
  const responseQueues = Object.fromEntries(
    Object.entries(responsesByCommand ?? {}).map(([command, responses]) => [command, [...responses]]),
  );
  const responseFor = (command: string): APIResponse => {
    const queued = responseQueues[command]?.shift();
    return structuredClone(queued ?? response);
  };
  return {
    config: {},
    async execute(command: string) {
      return responseFor(command);
    },
    async executeCommandConfig(command: string) {
      return responseFor(command);
    },
  } as unknown as SpaceMoltClient;
}

interface CliStreamCapture {
  stdout: string;
  stderr: string;
}

function cliContext(tempDir: string, capture: CliStreamCapture, onSleep?: () => void): CliRuntimeContext {
  return {
    env: {
      XDG_CONFIG_HOME: path.join(tempDir, 'config'),
      SPACEMOLT_PROFILE: 'golden',
      SPACEMOLT_UPDATE_CHECK: 'false',
    },
    writer: {
      out(message = '') {
        capture.stdout += `${message}\n`;
      },
      err(message = '') {
        capture.stderr += `${message}\n`;
      },
      writeOut(chunk) {
        capture.stdout += chunk;
      },
    },
    clock: {
      now() {
        return new Date('2026-05-29T00:00:00.000Z');
      },
    },
    sleep() {
      onSleep?.();
      return Promise.resolve();
    },
    output: {
      json: false,
      quiet: false,
      plain: true,
      format: 'table',
      compact: false,
    },
  };
}

async function renderCliCase(testCase: CliGoldenCase): Promise<GoldenOutput> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-output-golden-'));
  const capture: CliStreamCapture = { stdout: '', stderr: '' };
  const originalActiveProfile = ACTIVE_PROFILE;
  const originalConfigHome = process.env.XDG_CONFIG_HOME;
  const configHome = path.join(tempDir, 'config');
  let sigintListener: (() => void) | undefined;
  let sleepCount = 0;

  try {
    process.env.XDG_CONFIG_HOME = configHome;
    const dependencies: RunnerDependencies = {
      createClient() {
        throw new Error('unexpected real client creation in golden test');
      },
      loadCachedGeneratedRoutes() {
        return testCase.generatedRoutes;
      },
      loadOpenApiCacheVersion() {
        return testCase.generatedRoutes
          ? { status: 'valid', gameserverVersion: 'v999.0.0', fetchedAt: '2026-01-01T00:00:00.000Z' }
          : { status: 'not_synced' };
      },
      defaultOpenApiCacheDir() {
        return path.join(tempDir, 'openapi-cache');
      },
      async checkForUpdates() {},
      getDefaultProfile() {
        return undefined;
      },
      onSigint(listener) {
        sigintListener = listener;
        return () => {
          sigintListener = undefined;
        };
      },
      onSigterm() {
        return () => undefined;
      },
    };
    const exitCode = await runInvocation(
      testCase.argv,
      fakeClient(testCase.response ?? { structuredContent: { ok: true } }, testCase.responsesByCommand),
      cliContext(tempDir, capture, () => {
        sleepCount += 1;
        if (testCase.stopFollowAfterPoll && sleepCount === 2) sigintListener?.();
      }),
      dependencies,
    );

    return {
      exitCode,
      stdout: capture.stdout,
      stderr: capture.stderr,
    };
  } finally {
    setActiveProfile(originalActiveProfile);
    if (originalConfigHome === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = originalConfigHome;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

const rendererMatrixCases: RendererGoldenCase[] = Object.entries(highValueCommandFixtures).flatMap(
  ([label, { command, fixture }]) => [
    {
      name: `${label}.table`,
      command,
      fixture,
      stdoutFormat: 'text',
    },
    {
      name: `${label}.json`,
      command,
      fixture,
      options: { format: 'json' },
      stdoutFormat: 'json',
    },
    {
      name: `${label}.yaml`,
      command,
      fixture,
      options: { format: 'yaml' },
      stdoutFormat: 'yaml',
      expectedYamlKeys: Object.keys(fixture),
    },
    {
      name: `${label}.compact-json`,
      command,
      fixture,
      options: { format: 'json', compact: true },
      stdoutFormat: 'json',
    },
  ],
);

const rendererProjectionCases: RendererGoldenCase[] = [
  {
    name: 'get_status.text',
    command: 'get_status',
    fixture: getStatusFixture,
    options: { format: 'text' },
    stdoutFormat: 'text',
  },
  {
    name: 'get_status.field-ship-fuel',
    command: 'get_status',
    fixture: getStatusFixture,
    options: { field: 'ship.fuel' },
    stdoutFormat: 'text',
  },
  {
    name: 'get_status.fields-player-ship-json',
    command: 'get_status',
    fixture: getStatusFixture,
    options: { format: 'json', fields: ['player.username', 'ship.fuel'] },
    stdoutFormat: 'json',
  },
  {
    name: 'view_market.jq-first-item-id',
    command: 'market_view',
    fixture: viewMarketFixture,
    options: { jq: '.items[0].item_id' },
    stdoutFormat: 'text',
  },
  {
    name: 'view_market.jq-items-length',
    command: 'market_view',
    fixture: viewMarketFixture,
    options: { jq: '.items | length' },
    stdoutFormat: 'text',
  },
  {
    name: 'catalog_dump.jq-recipe-venues',
    command: 'catalog_dump',
    fixture: catalogDumpRecipeVenuesFixture,
    options: { jq: '.recipes[] | {id,hand_craftable,produced_by_facility_ids}', format: 'json', compact: true },
    stdoutFormat: 'json',
  },
];

const getStatusSummaryFixture = {
  player: {
    username: 'Marlowe',
    credits: 1853248,
  },
  system: {
    name: 'Nova Terra',
  },
  station: {
    name: 'Nova Terra Central',
  },
  ship: {
    name: 'Wayfarer',
    class_name: 'Dust Devil',
    personnel: {
      fit_crew: 4,
      injured_crew: 0,
      fit_marines: 2,
      injured_marines: 0,
    },
    effective_crew_capacity: 6,
    effective_marine_capacity: 4,
    minimum_crew: 3,
    crew_efficiency: 0.67,
    operational_speed: 8,
    incapacitated: false,
  },
  skills: {
    crafting: { name: 'Crafting', level: 11, xp: 4000, next_level_xp: 5000 },
    engineering: { name: 'Engineering', level: 0, xp: 0, next_level_xp: 100 },
    mining: { name: 'Mining', level: 21, xp: 18000, next_level_xp: 20000 },
    piloting: { name: 'Piloting', level: 14, xp: 9000, next_level_xp: 10000 },
    trading: { name: 'Trading', level: 15, xp: 12000, next_level_xp: 13000 },
  },
};

const cliCases: CliGoldenCase[] = [
  {
    name: 'get_status.--json',
    argv: ['--plain', '--json', 'get_status'],
    response: { structuredContent: getStatusFixture },
    stdoutFormat: 'json',
  },
  {
    name: 'get_status.--structured',
    argv: ['--plain', '--structured', 'get_status'],
    response: { result: 'server rendered status', structuredContent: getStatusFixture },
    stdoutFormat: 'json',
  },
  {
    name: 'get_status.--format-yaml',
    argv: ['--plain', '--format', 'yaml', 'get_status'],
    response: { structuredContent: getStatusFixture },
    stdoutFormat: 'yaml',
    expectedYamlKeys: Object.keys(getStatusFixture),
  },
  {
    name: 'get_status.--summary',
    argv: ['--plain', 'get_status', '--summary'],
    response: { structuredContent: getStatusSummaryFixture },
    stdoutFormat: 'text',
  },
  {
    name: 'validation-error.table',
    argv: ['--plain', 'travel'],
    expectedExitCode: 1,
  },
  {
    name: 'validation-error.--json',
    argv: ['--plain', '--json', 'travel'],
    expectedExitCode: 1,
    stderrFormat: 'json',
  },
  {
    name: 'unknown-command.table',
    argv: ['--plain', 'trvel'],
    expectedExitCode: 1,
  },
  {
    name: 'unknown-command.--json',
    argv: ['--plain', '--json', 'trvel'],
    expectedExitCode: 1,
    stderrFormat: 'json',
  },
  {
    name: 'structured-api-error.--structured',
    argv: ['--plain', '--structured', 'get_status'],
    response: {
      error: {
        code: 'missing_materials',
        message: 'need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
      },
    },
    expectedExitCode: 1,
    stderrFormat: 'json',
  },
  {
    name: 'missing-materials-error.table',
    argv: [
      '--quiet',
      '--plain',
      '--no-timestamp',
      'facility',
      'upgrade',
      '--facility-id',
      '3f67',
      '--facility-type',
      'intel_center',
    ],
    response: {
      error: {
        code: 'missing_materials',
        message: 'need 300 x optical_fiber_bundle, have 0 in faction storage + 0 in cargo',
        details: {
          missing: [
            {
              item_id: 'optical_fiber_bundle',
              item_name: 'Optical Fiber Bundle',
              need: 300,
              have: 0,
            },
          ],
        },
      },
    },
    expectedExitCode: 1,
  },
  {
    name: 'dynamic-generated-command.table',
    argv: ['--plain', 'experimental_ping', 'alpha'],
    generatedRoutes: {
      'POST /api/v2/spacemolt_experimental/ping': {
        operationId: 'spacemolt_experimental_ping',
        summary: 'Exercise a dynamically generated command',
        route: {
          tool: 'spacemolt_experimental',
          action: 'ping',
          method: 'POST',
        },
        required: ['target'],
        schema: {
          target: {
            type: 'string',
            positionalIndex: 0,
            description: 'Target identifier',
          },
        },
      },
    },
    response: {
      structuredContent: {
        items: [{ id: 'alpha', name: 'Alpha Probe', type: 'experimental' }],
        total: 1,
      },
    },
  },
  {
    name: 'subscribe-market-follow.table',
    argv: ['--plain', '--no-timestamp', 'market', 'subscribe', '--follow'],
    stopFollowAfterPoll: true,
    responsesByCommand: {
      market_subscribe: [{ structuredContent: subscribeMarketFixture }],
      get_notifications: [
        {
          structuredContent: {
            count: 1,
            notifications: [getNotificationsFixture.notifications[2]],
            remaining: 0,
          },
        },
      ],
      market_unsubscribe: [{ structuredContent: { action: 'unsubscribe_market', message: 'Unsubscribed.' } }],
    },
  },
  {
    name: 'subscribe-observation-follow.table',
    argv: ['--plain', '--no-timestamp', 'subscribe_observation', '--follow'],
    stopFollowAfterPoll: true,
    responsesByCommand: {
      subscribe_observation: [{ structuredContent: subscribeObservationFixture }],
      get_notifications: [
        {
          structuredContent: {
            count: 1,
            notifications: [
              {
                id: 'notif-observation-follow-1',
                type: 'observation',
                msg_type: 'observation_update',
                timestamp: '2026-05-23T19:05:02.000Z',
                data: {
                  active_scan: false,
                  arena_npcs_changed: [
                    {
                      npc_id: 'arena-cleaver-1',
                      name: 'Ring Cleaver',
                      primary_color: '#c45a2a',
                      secondary_color: '#1a1a1a',
                      is_boss: false,
                      flees: false,
                      ship_class: 'fighter',
                      ship_class_name: 'Fighter',
                      hull: 0,
                      max_hull: 180,
                      shield: 0,
                      max_shield: 60,
                      battle_id: 'btl-first-blood',
                      status: 'ready',
                    },
                  ],
                  poi_id: 'sol_arena',
                  system_id: 'sol',
                  tick: 901600,
                  unknown_signature: false,
                },
              },
            ],
            remaining: 0,
          },
        },
      ],
      unsubscribe_observation: [{ structuredContent: { action: 'unsubscribe_observation', message: 'Unsubscribed.' } }],
    },
  },
];

const goldenManifest: GoldenManifestEntry[] = [
  ...rendererMatrixCases.map((testCase) => ({ group: 'renderer' as const, name: testCase.name })),
  ...rendererProjectionCases.map((testCase) => ({ group: 'renderer' as const, name: testCase.name })),
  ...cliCases.map((testCase) => ({ group: 'cli' as const, name: testCase.name })),
];

describe('golden output manifest', () => {
  test('all committed golden files are referenced by active cases', () => {
    assertGoldenFileSet(goldenManifest);
  });
});

describe('renderer golden output', () => {
  for (const testCase of [...rendererMatrixCases, ...rendererProjectionCases]) {
    test(testCase.name, () => {
      assertGoldenOutput(
        {
          group: 'renderer',
          name: testCase.name,
          stdoutFormat: testCase.stdoutFormat,
          expectedYamlKeys: testCase.expectedYamlKeys,
          allowFallback: testCase.allowFallback,
        },
        renderRendererCase(testCase),
      );
    });
  }
});

describe('CLI golden output', () => {
  for (const testCase of cliCases) {
    test(testCase.name, async () => {
      assertGoldenOutput(
        {
          group: 'cli',
          name: testCase.name,
          expectedExitCode: testCase.expectedExitCode,
          stdoutFormat: testCase.stdoutFormat,
          stderrFormat: testCase.stderrFormat,
          expectedYamlKeys: testCase.expectedYamlKeys,
        },
        await renderCliCase(testCase),
      );
    });
  }
});

// Optional schema divergence report (awareness only, never fails the suite)
if (process.env.SHOW_FIXTURE_SCHEMA_DIVERGENCES === '1') {
  // Run after module load so it prints once when the golden test file is executed
  // (Bun test loads the module before running describes).
  // Using queueMicrotask so it appears after the test runner header output.
  queueMicrotask(() => {
    try {
      const comparisons = compareHighValueFixturesToSpec();
      console.log(`\n${formatComparisonReport(comparisons)}\n`);
    } catch (err) {
      console.error('[fixture-schema-compare] failed to generate report:', err);
    }
  });
}

if (process.env.STRICT_FIXTURE_SCHEMA_DIVERGENCES === '1') {
  describe('fixture schema drift baseline', () => {
    test('blocking fixture/schema divergences match the reviewed baseline', () => {
      assertFixtureSchemaBaseline();
    });
  });
}
