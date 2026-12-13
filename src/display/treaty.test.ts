import { expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
import { renderStructuredResult } from './index.ts';
import { treatyAcceptFixture, treatyListFixture, treatyViewFixture } from './treaty.fixtures.ts';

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
  clock: { now: () => new Date('2026-05-29T00:00:00.000Z') },
  output: { json: false, quiet: false, plain: true, format: 'table' as const, compact: false },
};

function render(command: string, fixture: Record<string, unknown>): string {
  return renderStructuredResult(command, fixture, options, context).stdout.join('\n');
}

test('faction treaty_view prints sent fields, history, amendment, and rendered text', () => {
  const stdout = render('faction_treaty_view', structuredClone(treatyViewFixture));
  expect(stdout).toContain('action: view');
  expect(stdout).toContain('id: treaty_harbor');
  expect(stdout).toContain('kind: treaty');
  expect(stdout).toContain('name: Harbor Pact');
  expect(stdout).toContain('public: no');
  expect(stdout).toContain('version: 2');
  expect(stdout).toContain('duration_days: 30');
  expect(stdout).toContain('preamble: Shared harbors.');
  expect(stdout).toContain('label: Drift Matrix [DMX]');
  expect(stdout).toContain('faction_id: fac_dmx');
  expect(stdout).toContain('label: Wardens [WRD]');
  expect(stdout).toContain('type: market_fee');
  expect(stdout).toContain('grantor: fac_dmx');
  expect(stdout).toContain('text: Harbor rates.');
  expect(stdout).toContain('base_id: aurora_freeport');
  expect(stdout).toContain('gate_id: gate_far');
  expect(stdout).toContain('credits: 0');
  expect(stdout).toContain('fee_bps: 25');
  expect(stdout).toContain('price: 0');
  expect(stdout).toContain('mode: price');
  expect(stdout).toContain('intel: both');
  expect(stdout).toContain('services: market, repair');
  expect(stdout).toContain('war_id: war_1');
  expect(stdout).toContain('type: defense_pact');
  expect(stdout).toContain('amendment:');
  expect(stdout).toContain('version: 3');
  expect(stdout).toContain('public: yes');
  expect(stdout).toContain('type: tribute');
  expect(stdout).toContain('credits: 100');
  expect(stdout).toContain('history:');
  expect(stdout).toContain('version: 1');
  expect(stdout).toContain('rendered_text:');
  expect(stdout).toContain('The parties agree.');
  expect(stdout).toContain('Second line.');
  expect(stdout).not.toContain('declaration_type');
  expect(stdout).not.toContain('Article');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction treaty_list prints treaties and omits history and rendered text when those keys are absent', () => {
  const stdout = render('faction_treaty_list', structuredClone(treatyListFixture));
  expect(stdout).toContain('action: list');
  expect(stdout).toContain('id: treaty_harbor');
  expect(stdout).toContain('id: treaty_second');
  expect(stdout).toContain('name: Second Pact');
  expect(stdout).toContain('public: yes');
  expect(stdout).not.toContain('history:');
  expect(stdout).not.toContain('rendered_text:');
  expect(stdout).not.toContain('amendment:');
  expect(stdout).not.toContain('Ended wars');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout.indexOf('id: treaty_second')).toBeGreaterThan(stdout.indexOf('id: treaty_harbor'));
});

test('faction treaty_public prints an empty treaties array as action only', () => {
  const stdout = render('faction_treaty_public', { action: 'public', treaties: [] });
  expect(stdout).toContain('action: public');
  expect(stdout).not.toContain('Treaty:');
  expect(stdout).not.toContain('=== Response ===');
});

test('a mutating treaty action prints message, wars, and payments, including credits 0', () => {
  const stdout = render('faction_treaty_accept', structuredClone(treatyAcceptFixture));
  expect(stdout).toContain('action: accept');
  expect(stdout).toContain('message: Signed the treaty.');
  expect(stdout).toContain('status: active');
  expect(stdout).toContain('signed_at: 2026-05-02T00:00:00Z');
  expect(stdout).toContain('Ended wars:');
  expect(stdout).toContain('war_id: war_old');
  expect(stdout).toContain('enemy_label: Wardens [WRD]');
  expect(stdout).toContain('Joined wars:');
  expect(stdout).toContain('war_id: war_join');
  expect(stdout).toContain('enemy_label: Rim Compact [RIM]');
  expect(stdout).toContain('Payments:');
  expect(stdout).toContain('kind: signing_payment');
  expect(stdout).toContain('credits: 0');
  expect(stdout).not.toContain('history:');
  expect(stdout).not.toContain('=== Response ===');
});

test('treaty output omits unsent clause fields and does not print history fields outside the version list', () => {
  const stdout = render('faction_treaty_view', {
    action: 'view',
    message: 'Opened.\nSecond message line.',
    treaty: {
      id: 'treaty_1',
      kind: 'treaty',
      name: 'Pact',
      parties: [{ label: 'Only Label' }, { faction_id: 'fac_only' }],
      public: false,
      clauses: [
        { type: 'free_text', text: 'Keep this.', article: 'Article 1. The parties agree.' },
        { type: 'embargo' },
      ],
      status: 'proposed',
      version: 1,
      proposed_by: 'fac_dmx',
      created_at: '2026-05-01T00:00:00Z',
      history: [
        {
          version: 1,
          proposed_by: 'fac_dmx',
          at: '2026-05-01T00:00:00Z',
          name: 'Pact',
          public: false,
          clauses: [{ type: 'free_text' }],
          closing: 'Secret closing',
          duration_days: 9,
          keep_ends_at: true,
          preamble: 'Secret preamble',
          signed_at: '2026-05-02T00:00:00Z',
        },
      ],
      rendered_text: '   ',
    },
  });
  expect(stdout).toContain('message:');
  expect(stdout).toContain('Opened.');
  expect(stdout).toContain('Second message line.');
  expect(stdout).toContain('type: free_text');
  expect(stdout).toContain('text: Keep this.');
  expect(stdout).toContain('type: embargo');
  expect(stdout).not.toContain('grantor:');
  expect(stdout).not.toContain('services:');
  expect(stdout).not.toContain('article:');
  expect(stdout).not.toContain('Article 1');
  expect(stdout).not.toContain('Secret closing');
  expect(stdout).not.toContain('duration_days');
  expect(stdout).not.toContain('keep_ends_at');
  expect(stdout).not.toContain('Secret preamble');
  expect(stdout).not.toContain('signed_at');
  expect(stdout).not.toContain('rendered_text:');
  expect(stdout).toContain('label: Only Label');
  expect(stdout).toContain('faction_id: fac_only');
});

test('omitted war and payment arrays print nothing, and an empty history key still prints', () => {
  const omitted = render('faction_treaty_propose', {
    details: {
      action: 'propose',
      message: 'Proposed.',
      treaty: {
        id: 'treaty_1',
        kind: 'treaty',
        name: 'Pact',
        parties: [],
        public: true,
        clauses: [],
        status: 'proposed',
        version: 0,
        proposed_by: 'fac_dmx',
        created_at: '2026-05-01T00:00:00Z',
      },
    },
  });
  expect(omitted).toContain('public: yes');
  expect(omitted).toContain('version: 0');
  expect(omitted).toContain('parties:');
  expect(omitted).toContain('clauses:');
  expect(omitted).not.toContain('Ended wars');
  expect(omitted).not.toContain('Joined wars');
  expect(omitted).not.toContain('Payments');
  expect(omitted).not.toContain('history:');
  expect(omitted).not.toContain('amendment:');

  const emptyHistory = render('faction_treaty_view', {
    action: 'view',
    treaty: {
      id: 'treaty_1',
      kind: 'treaty',
      name: 'Pact',
      parties: [],
      public: false,
      clauses: [{ type: 'tribute', credits: 0n, services: [] }],
      status: 'proposed',
      version: 1,
      proposed_by: 'fac_dmx',
      created_at: '2026-05-01T00:00:00Z',
      history: [],
      amendment: {
        version: 2,
        proposed_by: 'fac_wrd',
        at: '2026-06-01T00:00:00Z',
        name: 'Pact',
        public: false,
        clauses: [],
      },
    },
  });
  expect(emptyHistory).toContain('history:');
  expect(emptyHistory).toContain('amendment:');
  expect(emptyHistory).toContain('credits: 0');
  expect(emptyHistory).not.toContain('services:');
  expect(emptyHistory).not.toContain('Ended wars');
});

test('treaty json output still passes the payload through', () => {
  const stdout = renderStructuredResult(
    'faction_treaty_list',
    structuredClone(treatyListFixture),
    {
      ...options,
      format: 'json',
    },
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('"action": "list"');
  expect(stdout).toContain('"treaty_harbor"');
  expect(stdout).not.toContain('Treaty:');
});
