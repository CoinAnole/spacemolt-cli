import { describe, expect, test } from 'bun:test';
import type { SpaceMoltClient } from './api.ts';
import type { CliEnv, CliRuntimeContext } from './cli-context.ts';
import { type RunnerDependencies, runInvocation } from './runner.ts';
import { deduplicatedNotifications } from './subscription-follow.ts';
import type { APIResponse } from './types.ts';

type FollowKind = 'market' | 'observation' | 'battle';
type SignalName = 'SIGINT' | 'SIGTERM';

interface FollowHarnessOptions {
  kind?: FollowKind;
  /** Observation tests still pass the flat command name. */
  command?: 'subscribe_observation';
  argv?: string[];
  baseline?: APIResponse;
  poll?: (pollIndex: number) => APIResponse | Promise<APIResponse>;
  cleanup?: APIResponse | Error;
  stopOnSleep?: number;
  signal?: SignalName;
  /** 0-based get_notifications index that fires `signal` without rejecting or aborting the poll. */
  signalOnPoll?: number;
  env?: CliEnv;
  holdStoppedSleepUntilAbort?: boolean;
}

async function runFollowHarness(options: FollowHarnessOptions = {}) {
  const kind: FollowKind = options.kind ?? (options.command === 'subscribe_observation' ? 'observation' : 'market');
  const baselineAction =
    kind === 'market' ? 'subscribe_market' : kind === 'battle' ? 'subscribe_battles' : 'subscribe_observation';
  const baselineMessage =
    kind === 'market'
      ? 'Subscribed baseline market.'
      : kind === 'battle'
        ? 'Battle baseline ready.'
        : 'Observation baseline ready.';
  const stdout: string[] = [];
  const stderr: string[] = [];
  const calls: Array<{ command: string; payload: Record<string, unknown> }> = [];
  const sleeps: number[] = [];
  const registered = { SIGINT: [] as Array<() => void>, SIGTERM: [] as Array<() => void> };
  const removed = { SIGINT: [] as Array<() => void>, SIGTERM: [] as Array<() => void> };
  let pollIndex = 0;
  let pollsCompleted = 0;
  let abortedSleeps = 0;
  const events: string[] = [];
  const signal = options.signal ?? 'SIGINT';

  const client = {
    config: { profile: 'pilot' },
    async executeCommandConfig(name: string, _config: unknown, payload: Record<string, unknown>) {
      calls.push({ command: name, payload });
      const baselineContent: Record<string, unknown> = {
        action: baselineAction,
        message: baselineMessage,
      };
      if (kind === 'battle') baselineContent.active = [];
      return structuredClone(
        options.baseline ?? {
          structuredContent: baselineContent,
        },
      );
    },
    async execute(name: string, payload: Record<string, unknown>) {
      calls.push({ command: name, payload });
      if (name === 'get_notifications') {
        const index = pollIndex++;
        if (options.signalOnPoll === index) {
          const listener = registered[signal][0];
          if (!listener) throw new Error('signal listener was not registered before the poll');
          events.push('signal');
          listener();
        }
        const response = (await options.poll?.(index)) ?? {
          structuredContent: { notifications: [], count: 0, remaining: 0 },
        };
        pollsCompleted += 1;
        events.push('poll-settled');
        return response;
      }
      if (name === 'market_unsubscribe' || name === 'unsubscribe_observation' || name === 'battle_unsubscribe') {
        events.push('unsubscribe');
        if (options.cleanup instanceof Error) throw options.cleanup;
        return options.cleanup ?? { structuredContent: { ok: true } };
      }
      throw new Error(`unexpected command ${name}`);
    },
  } as unknown as SpaceMoltClient;

  const context: CliRuntimeContext = {
    env: { SPACEMOLT_PROFILE: 'pilot', SPACEMOLT_UPDATE_CHECK: 'false', ...options.env },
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
    clock: { now: () => new Date('2026-08-15T12:00:00.000Z') },
    async sleep(milliseconds, abortSignal) {
      sleeps.push(milliseconds);
      if (options.signalOnPoll !== undefined && options.stopOnSleep === undefined) {
        if (sleeps.length > options.signalOnPoll + 2) {
          throw new Error('subscription follow kept sleeping after the in-poll signal');
        }
        return;
      }
      if (sleeps.length !== (options.stopOnSleep ?? 2)) return;
      if (!options.holdStoppedSleepUntilAbort) {
        registered[signal][0]?.();
        return;
      }
      await new Promise<void>((resolve) => {
        abortSignal?.addEventListener(
          'abort',
          () => {
            abortedSleeps += 1;
            resolve();
          },
          { once: true },
        );
        registered[signal][0]?.();
      });
    },
  };
  const dependencies: RunnerDependencies = {
    async checkForUpdates() {
      throw new Error('follow mode must skip update checks');
    },
    onSigint(listener) {
      registered.SIGINT.push(listener);
      return () => removed.SIGINT.push(listener);
    },
    onSigterm(listener) {
      registered.SIGTERM.push(listener);
      return () => removed.SIGTERM.push(listener);
    },
  };

  const exitCode = await runInvocation(
    options.argv ??
      (kind === 'market'
        ? ['--plain', '--no-timestamp', 'market', 'subscribe', '--follow']
        : kind === 'battle'
          ? ['--plain', '--no-timestamp', 'battle', 'subscribe', '--follow']
          : ['--plain', '--no-timestamp', 'subscribe_observation', '--follow']),
    client,
    context,
    dependencies,
  );
  return {
    exitCode,
    stdout,
    stderr,
    calls,
    sleeps,
    registered,
    removed,
    polls: pollIndex,
    pollsCompleted,
    abortedSleeps,
    events,
  };
}

function notification(id: string, type: string, msgType: string, message: string) {
  return {
    id,
    type,
    msg_type: msgType,
    timestamp: '2026-08-15T12:00:10.000Z',
    data: { message },
  };
}

describe('subscription follow runner integration', () => {
  test('subscribes and renders once, polls market only, emits nothing for an empty poll, and unsubscribes', async () => {
    const result = await runFollowHarness();

    expect(result.exitCode).toBe(0);
    expect(result.calls).toEqual([
      { command: 'market_subscribe', payload: {} },
      { command: 'get_notifications', payload: { clear: true, limit: 100, types: ['market'] } },
      { command: 'market_unsubscribe', payload: {} },
    ]);
    expect(result.stdout.join('\n')).toContain('following market');
    expect(result.stdout.filter((line) => line.includes('Subscribed baseline market.'))).toHaveLength(1);
    expect(result.stdout.join('\n')).not.toContain('No new notifications');
    expect(result.sleeps).toEqual([10_000, 10_000]);
  });

  test('observation polling filters observation notifications and displays them', async () => {
    const result = await runFollowHarness({
      command: 'subscribe_observation',
      poll: () => ({
        structuredContent: {
          notifications: [
            {
              id: 'obs-1',
              type: 'observation',
              msg_type: 'observation_update',
              timestamp: '2026-08-15T12:00:10.000Z',
              data: { poi_id: 'sol_earth', system_id: 'sol', tick: 901501, active_scan: true },
            },
          ],
        },
      }),
    });

    expect(result.calls[1]).toEqual({
      command: 'get_notifications',
      payload: { clear: true, limit: 100, types: ['observation'] },
    });
    expect(result.calls.filter((call) => call.command === 'unsubscribe_observation')).toHaveLength(1);
    expect(result.calls.filter((call) => call.command === 'market_unsubscribe')).toHaveLength(0);
    expect(result.stdout.join('\n')).toContain(
      'Observation at sol_earth in sol (tick 901501): 0 changed, 0 departed; active scan: true',
    );
    expect(result.stderr.join('\n')).not.toContain('drains the shared notification queue');
  });

  test('observation polling prints arena knockout as a hull-0 change, not a departure', async () => {
    const result = await runFollowHarness({
      command: 'subscribe_observation',
      poll: () => ({
        structuredContent: {
          notifications: [
            {
              id: 'obs-knockout-1',
              type: 'observation',
              msg_type: 'observation_update',
              timestamp: '2026-08-15T12:00:10.000Z',
              data: {
                poi_id: 'sol_arena',
                system_id: 'sol',
                tick: 901600,
                unknown_signature: false,
                active_scan: false,
                arena_npcs_changed: [
                  {
                    npc_id: 'arena-cleaver-1',
                    name: 'Ring Cleaver',
                    hull: 0,
                    max_hull: 180,
                    shield: 0,
                    max_shield: 60,
                  },
                ],
              },
            },
          ],
        },
      }),
    });
    const output = result.stdout.join('\n');

    expect(output).toContain('1 changed, 0 departed');
    expect(output).toContain('Arena NPCs');
    expect(output).toContain('knocked out');
    expect(output).toContain('hull 0');
    expect(output).not.toContain('1 departed');
  });

  test('observation polling prints active scan: false when the sweep is off', async () => {
    const result = await runFollowHarness({
      command: 'subscribe_observation',
      poll: () => ({
        structuredContent: {
          notifications: [
            {
              id: 'obs-1',
              type: 'observation',
              msg_type: 'observation_update',
              timestamp: '2026-08-15T12:00:10.000Z',
              data: { poi_id: 'sol_earth', system_id: 'sol', tick: 901501, active_scan: false },
            },
          ],
        },
      }),
    });

    expect(result.stdout.join('\n')).toContain(
      'Observation at sol_earth in sol (tick 901501): 0 changed, 0 departed; active scan: false',
    );
    expect(result.stderr.join('\n')).not.toContain('drains the shared notification queue');
  });

  test('deduplicates overlapping structured, result, and top-level notification envelopes by id', async () => {
    const one = notification('n-1', 'system', 'unique_event', 'First unique');
    const two = notification('n-2', 'system', 'unique_event', 'Second unique');
    const three = notification('n-3', 'system', 'unique_event', 'Third unique');
    const result = await runFollowHarness({
      poll: () =>
        ({
          structuredContent: { notifications: [one] },
          result: { notifications: [one, two] },
          notifications: [two, three],
        }) as APIResponse,
    });
    const output = result.stdout.join('\n');

    for (const text of ['First unique', 'Second unique', 'Third unique']) {
      expect(output.split(text)).toHaveLength(2);
    }
  });

  test('keeps an empty string id once per response', () => {
    const first = { type: 'market', id: '', mark: 'first' };
    const second = { type: 'market', id: '', mark: 'second' };
    const kept = deduplicatedNotifications({
      notifications: [first, second],
    } as unknown as APIResponse) as unknown as Array<typeof first>;

    expect(kept).toHaveLength(1);
    expect(kept[0]).toBe(first);
  });

  test('keeps a note with no id beside a note with an empty string id', () => {
    const missing = { type: 'market', mark: 'missing' };
    const empty = { type: 'market', id: '', mark: 'empty' };
    const kept = deduplicatedNotifications({
      notifications: [missing, empty],
    } as unknown as APIResponse) as unknown as Array<typeof missing | typeof empty>;

    expect(kept).toEqual([missing, empty]);
  });

  test('does not dedupe false, null, or 0, and keeps the string 0 once', () => {
    const falsy = { type: 'market', id: false, mark: 'bool' };
    const falsyLater = { type: 'market', id: false, mark: 'bool2' };
    const missing = { type: 'market', id: null, mark: 'null' };
    const zero = { type: 'market', id: 0, mark: 'zero' };
    const textZero = { type: 'market', id: '0', mark: 'text-zero' };
    const textZeroLater = { type: 'market', id: '0', mark: 'text-zero-2' };
    const kept = deduplicatedNotifications({
      notifications: [falsy, falsyLater, missing, zero, textZero, textZeroLater],
    } as unknown as APIResponse) as unknown as Array<typeof falsy | typeof missing | typeof zero | typeof textZero>;

    expect(kept).toEqual([falsy, falsyLater, missing, zero, textZero]);
  });

  test('keeps a spaced string id distinct from the unspaced id', () => {
    const spaced = { type: 'market', id: ' a ', mark: 'spaced' };
    const plain = { type: 'market', id: 'a', mark: 'plain' };
    const kept = deduplicatedNotifications({
      notifications: [spaced, plain],
    } as unknown as APIResponse) as unknown as Array<typeof spaced>;

    expect(kept).toEqual([spaced, plain]);
  });

  test('a later call with a new set keeps the same string id again', () => {
    const note = { type: 'market', id: 'a', mark: 'again' };
    const first = deduplicatedNotifications({
      notifications: [note],
    } as unknown as APIResponse) as unknown as Array<typeof note>;
    const second = deduplicatedNotifications({
      notifications: [note],
    } as unknown as APIResponse) as unknown as Array<typeof note>;

    expect(first).toEqual([note]);
    expect(second).toEqual([note]);
  });

  test('bounds deduplication to one poll while suppressing envelope overlap in every poll', async () => {
    const repeated = notification('n-repeated', 'system', 'repeated_event', 'Repeated update');
    const result = await runFollowHarness({
      stopOnSleep: 3,
      poll: () =>
        ({
          structuredContent: { notifications: [repeated] },
          result: { notifications: [repeated] },
        }) as APIResponse,
    });

    expect(result.polls).toBe(2);
    expect(result.stdout.join('\n').split('Repeated update')).toHaveLength(3);
  });

  test('honors successful throttling retry_after delays', async () => {
    const result = await runFollowHarness({
      poll: () => ({ structuredContent: { throttled: true, retry_after: 7, notifications: [] } }),
    });

    expect(result.sleeps).toEqual([10_000, 7_000]);
  });

  test('uses capped transient retry delays continuously', async () => {
    const result = await runFollowHarness({
      stopOnSleep: 7,
      poll() {
        throw new Error('temporary network failure');
      },
    });

    expect(result.exitCode).toBe(0);
    expect(result.sleeps).toEqual([10_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]);
    expect(result.stderr.join('\n')).toContain('Retrying in 30s');
    expect(result.calls.filter((call) => call.command === 'market_unsubscribe')).toHaveLength(1);
  });

  test('resets transient retry backoff after a successful poll', async () => {
    const result = await runFollowHarness({
      stopOnSleep: 4,
      poll(index) {
        if (index === 0 || index === 2) throw new Error('temporary network failure');
        return { structuredContent: { notifications: [] } };
      },
    });

    expect(result.sleeps).toEqual([10_000, 2_000, 10_000, 2_000]);
  });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    test(`${signal} interrupts sleep, unsubscribes once, and removes both signal listeners`, async () => {
      const result = await runFollowHarness({ signal, stopOnSleep: 1 });

      expect(result.exitCode).toBe(0);
      expect(result.polls).toBe(0);
      expect(result.calls.filter((call) => call.command === 'market_unsubscribe')).toHaveLength(1);
      expect(result.removed.SIGINT).toEqual(result.registered.SIGINT);
      expect(result.removed.SIGTERM).toEqual(result.registered.SIGTERM);
    });
  }

  test('SIGINT inside get_notifications unsubscribes once after that poll settles', async () => {
    let pollCompleted = false;
    const result = await runFollowHarness({
      signalOnPoll: 0,
      poll() {
        pollCompleted = true;
        return { structuredContent: { notifications: [], count: 0, remaining: 0 } };
      },
    });

    expect(result.exitCode).toBe(0);
    expect(result.sleeps).toEqual([10_000]);
    expect(result.calls.filter((call) => call.command === 'get_notifications')).toHaveLength(1);
    expect(pollCompleted).toBe(true);
    expect(result.pollsCompleted).toBe(1);
    expect(result.calls.filter((call) => call.command === 'market_unsubscribe')).toHaveLength(1);
    expect(result.events).toEqual(['signal', 'poll-settled', 'unsubscribe']);
  });

  test('signal aborts the pending delay instead of leaving its timer alive', async () => {
    const result = await runFollowHarness({
      stopOnSleep: 1,
      holdStoppedSleepUntilAbort: true,
    });

    expect(result.exitCode).toBe(0);
    expect(result.abortedSleeps).toBe(1);
    expect(result.polls).toBe(0);
  });

  test('a failed initial subscription exits nonzero without polling or cleanup', async () => {
    const result = await runFollowHarness({
      baseline: { error: { code: 'not_authenticated', message: 'Login required' } },
    });

    expect(result.exitCode).toBe(1);
    expect(result.calls).toEqual([{ command: 'market_subscribe', payload: {} }]);
    expect(result.stderr.join('\n')).toContain('Login required');
  });

  test('fatal poll API errors exit nonzero after one cleanup request', async () => {
    const result = await runFollowHarness({
      poll: () => ({ error: { code: 'not_authenticated', message: 'Session expired' } }),
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr.join('\n')).toContain('Session expired');
    expect(result.calls.filter((call) => call.command === 'market_unsubscribe')).toHaveLength(1);
  });

  test('failed signal cleanup still exits successfully and prints the manual command', async () => {
    const result = await runFollowHarness({
      stopOnSleep: 1,
      cleanup: new Error('connection closed'),
    });

    expect(result.exitCode).toBe(0);
    expect(result.stderr.join('\n')).toContain('automatic cleanup failed: connection closed');
    expect(result.stderr.join('\n')).toContain('spacemolt market unsubscribe');
  });

  test('raw and timestamp controls are honored for followed notifications', async () => {
    const result = await runFollowHarness({
      argv: ['--plain', '--no-timestamp', '--raw-notifications', 'market', 'subscribe', '--follow'],
      poll: () => ({
        structuredContent: {
          notifications: [notification('market-1', 'market', 'market_follow_event', 'Ore prices changed')],
        },
      }),
    });
    const update = result.stdout.find((line) => line.includes('Ore prices changed')) ?? '';

    expect(update).not.toContain('[12:00:10');
    expect(update).toContain('Ore prices changed');
  });
});

test('battle follow polls combat notices and unsubscribes', async () => {
  const result = await runFollowHarness({
    kind: 'battle',
    argv: ['--plain', '--no-timestamp', 'battle', 'subscribe', 'categories=pvp,pirate', '--follow'],
    poll: () => ({
      structuredContent: {
        notifications: [
          notification('combat-1', 'combat', 'damage', 'Hull hit'),
          {
            id: 'combat-2',
            type: 'combat',
            msg_type: 'battle_feed_update',
            timestamp: '2026-08-15T12:00:10.000Z',
            data: {
              tick: 4,
              updates: [{ event: 'started', battle: { battle_id: 'battle_1', system_name: 'Sol' } }],
            },
          },
        ],
      },
    }),
  });

  expect(result.exitCode).toBe(0);
  expect(result.calls[0]).toEqual({ command: 'battle_subscribe', payload: { categories: 'pvp,pirate' } });
  expect(result.calls[1]).toEqual({
    command: 'get_notifications',
    payload: { clear: true, limit: 100, types: ['combat'] },
  });
  expect(result.calls.filter((call) => call.command === 'battle_unsubscribe')).toEqual([
    { command: 'battle_unsubscribe', payload: {} },
  ]);
  expect(result.calls.filter((call) => call.command === 'market_unsubscribe')).toHaveLength(0);
  expect(result.calls.filter((call) => call.command === 'unsubscribe_observation')).toHaveLength(0);
  expect(result.stdout.join('\n')).toContain('following battle');
  expect(result.stdout.join('\n')).toContain('Battle baseline ready.');
  expect(result.stdout.join('\n')).toContain('No battles are in progress.');
  expect(result.stdout.join('\n')).toContain('Hull hit');
  expect(result.stdout.join('\n')).toContain('1 battle update (tick 4)');
  expect(result.stdout.join('\n')).toContain('started battle_1 in Sol');
  expect(result.sleeps).toEqual([10_000, 10_000]);
});

describe('subscription follow validation', () => {
  const rejectedArgv = [
    ['--follow', 'get_status'],
    ['--follow', 'subscribe_market'],
    ['--follow', '--watch=10', 'market', 'subscribe'],
    ['--follow', '--dry-run', 'market', 'subscribe'],
    ['--follow', '--quiet', 'market', 'subscribe'],
    ['--follow', '--json', 'market', 'subscribe'],
    ['--follow', '--format=yaml', 'market', 'subscribe'],
    ['--follow', '--structured', 'market', 'subscribe'],
    ['--follow', '--field=message', 'market', 'subscribe'],
    ['--follow', '--fields=message', 'market', 'subscribe'],
    ['--follow', '--jq=.message', 'market', 'subscribe'],
    ['--follow', '--keys', 'market', 'subscribe'],
    ['--follow', '--search=message', 'market', 'subscribe'],
    ['--follow', '--search-keys=message', 'market', 'subscribe'],
    ['--follow', '--search-values=message', 'market', 'subscribe'],
    ['--follow', '--search-regex=message', 'market', 'subscribe'],
  ];

  for (const argv of rejectedArgv) {
    test(`rejects ${argv.join(' ')} before client creation`, async () => {
      let clientCreations = 0;
      let updateChecks = 0;
      const stdout: string[] = [];
      const stderr: string[] = [];
      const exitCode = await runInvocation(
        ['--plain', ...argv],
        undefined,
        {
          env: { SPACEMOLT_PROFILE: 'pilot', SPACEMOLT_UPDATE_CHECK: 'true' },
          writer: { out: (message = '') => stdout.push(message), err: (message = '') => stderr.push(message) },
          clock: { now: () => new Date('2026-08-15T12:00:00.000Z') },
          sleep: async () => {},
        },
        {
          createClient() {
            clientCreations += 1;
            throw new Error('must not create a client');
          },
          async checkForUpdates() {
            updateChecks += 1;
          },
        },
      );

      expect(exitCode).toBe(1);
      expect(clientCreations).toBe(0);
      expect(updateChecks).toBe(0);
      expect(stderr.join('\n')).toContain('--follow');
    });
  }

  test('rejects SPACEMOLT_OUTPUT=json before network access', async () => {
    const result = await runFollowHarness({
      env: { SPACEMOLT_OUTPUT: 'json' },
      argv: ['--plain', 'market', 'subscribe', '--follow'],
    });
    expect(result.exitCode).toBe(1);
    expect(result.calls).toEqual([]);
    expect(JSON.parse(result.stderr.join('\n')).error.code).toBe('invalid_follow_mode');
  });

  test('string notification envelopes preserve integers above 2^53', () => {
    const notes = deduplicatedNotifications({
      structuredContent: '{"notifications":[{"type":"system","id":"n1","credits":9007199254740993}]}',
    } as unknown as APIResponse);

    expect(notes).toHaveLength(1);
    expect((notes[0] as { credits?: unknown }).credits).toBe(9007199254740993n);
    expect(String((notes[0] as { credits?: unknown }).credits)).not.toBe('9007199254740992');
  });
});
