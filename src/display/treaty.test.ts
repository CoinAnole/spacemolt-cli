import { expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
import { renderStructuredResult } from './index.ts';
import { treatyAcceptFixture, treatyDiffFixture, treatyListFixture, treatyViewFixture } from './treaty.fixtures.ts';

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
  expect(stdout).not.toContain('systems:');
  expect(stdout).not.toContain('system_names:');
  expect(stdout).not.toContain('signed_by');
  expect(stdout).not.toContain('invited:');
  expect(stdout).not.toContain('recipients:');
  expect(stdout).not.toContain('add_parties');
  expect(stdout).not.toContain('left_parties');
  expect(stdout).not.toContain('every other party');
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

test('treaty output prints signers, invitees, clause recipients, and version party changes', () => {
  const stdout = render('faction_treaty_view', {
    action: 'view',
    treaty: {
      id: 'treaty_1',
      kind: 'treaty',
      name: 'Pact',
      parties: [{ label: 'Drift Matrix [DMX]', faction_id: 'fac_dmx' }],
      public: false,
      clauses: [
        { type: 'tribute', grantor: 'fac_dmx', recipients: ['fac_wrd', '  ', 1], credits: 10 },
        { type: 'defense_pact', recipients: [] },
        { type: 'embargo' },
      ],
      status: 'proposed',
      version: 1,
      proposed_by: 'fac_dmx',
      created_at: '2026-05-01T00:00:00Z',
      signed_by: ['fac_dmx', '', 'fac_rim'],
      invited: [{ label: '   ', faction_id: '' }, { label: 'Wardens [WRD]', faction_id: 'fac_wrd' }, { extra: 'nope' }],
      amendment: {
        version: 2,
        proposed_by: 'fac_wrd',
        at: '2026-06-01T00:00:00Z',
        name: 'Pact',
        public: false,
        add_parties: ['fac_new'],
        left_parties: [],
        signed_by: ['fac_secret'],
        clauses: [{ type: 'tribute', grantor: 'fac_dmx', recipients: ['fac_new'] }],
      },
      history: [
        {
          version: 1,
          proposed_by: 'fac_dmx',
          at: '2026-05-01T00:00:00Z',
          name: 'Pact',
          public: false,
          add_parties: ['   '],
          left_parties: ['fac_old', 'fac_gone'],
          invited: [{ label: 'Not a version invite', faction_id: 'fac_nope' }],
          clauses: [{ type: 'defense_pact', recipients: 'fac_wrd' }],
        },
      ],
    },
  });
  expect(stdout).toContain('signed_by: fac_dmx, fac_rim');
  expect(stdout.indexOf('signed_by:')).toBeLessThan(stdout.indexOf('parties:'));
  expect(stdout.indexOf('parties:')).toBeLessThan(stdout.indexOf('invited:'));
  expect(stdout.indexOf('invited:')).toBeLessThan(stdout.indexOf('clauses:'));
  expect(stdout).toContain('label: Wardens [WRD]');
  expect(stdout).toContain('faction_id: fac_wrd');
  expect(stdout).not.toContain('extra:');
  expect(stdout).not.toContain('Not a version invite');
  expect(stdout).not.toContain('fac_nope');
  expect(stdout).not.toContain('fac_secret');

  const tribute = stdout.slice(stdout.indexOf('type: tribute'), stdout.indexOf('type: defense_pact'));
  expect(tribute.indexOf('grantor: fac_dmx')).toBeLessThan(tribute.indexOf('recipients: fac_wrd'));
  expect(tribute).toContain('recipients: fac_wrd');
  expect(tribute).not.toContain('recipients: fac_wrd,');
  expect(tribute).not.toContain(', 1');
  const defense = stdout.slice(stdout.indexOf('- type: defense_pact'), stdout.indexOf('type: embargo'));
  expect(defense).not.toContain('recipients:');
  const embargo = stdout.slice(stdout.indexOf('type: embargo'), stdout.indexOf('amendment:'));
  expect(embargo).not.toContain('recipients:');
  expect(embargo).not.toContain('every other party');
  expect(stdout).not.toContain('Article');

  const amendment = stdout.slice(stdout.indexOf('amendment:'), stdout.indexOf('history:'));
  expect(amendment).toContain('add_parties: fac_new');
  expect(amendment).not.toContain('left_parties');
  expect(amendment).not.toContain('signed_by');
  expect(amendment.indexOf('add_parties:')).toBeLessThan(amendment.indexOf('clauses:'));
  expect(amendment).toContain('recipients: fac_new');
  expect(amendment.indexOf('grantor: fac_dmx')).toBeLessThan(amendment.indexOf('recipients: fac_new'));

  const history = stdout.slice(stdout.indexOf('history:'));
  expect(history).toContain('left_parties: fac_old, fac_gone');
  expect(history).not.toContain('add_parties');
  expect(history).not.toContain('invited:');
  expect(history).not.toContain('recipients:');
  expect(history.indexOf('left_parties:')).toBeLessThan(history.indexOf('clauses:'));
});

test('treaty output prints systems and system_names after recipients and omits empty arrays', () => {
  const stdout = render('faction_treaty_view', {
    action: 'view',
    treaty: {
      id: 'treaty_1',
      kind: 'treaty',
      name: 'Pact',
      parties: [],
      public: false,
      clauses: [
        {
          type: 'acknowledge_claim',
          grantor: 'fac_beta',
          recipients: ['fac_alph'],
          systems: ['lhs_1140', 1, '  ', 'gsc_0026'],
          system_names: ['LHS 1140', 'GSC-0026'],
          article: 'Article 1. LHS 1140 (lhs_1140)',
        },
        { type: 'claim', systems: [], system_names: ['', '   '] },
        { type: 'free_text', text: 'No systems.' },
      ],
      status: 'proposed',
      version: 1,
      proposed_by: 'fac_dmx',
      created_at: '2026-05-01T00:00:00Z',
      amendment: {
        version: 2,
        proposed_by: 'fac_wrd',
        at: '2026-06-01T00:00:00Z',
        name: 'Pact',
        public: false,
        clauses: [{ type: 'acknowledge_claim', recipients: ['fac_alph'], system_names: ['Blackthorn'] }],
      },
      history: [
        {
          version: 1,
          proposed_by: 'fac_dmx',
          at: '2026-05-01T00:00:00Z',
          name: 'Pact',
          public: false,
          clauses: [{ type: 'claim', systems: ['sol'], system_names: [] }],
        },
      ],
    },
  });

  const acknowledged = stdout.slice(stdout.indexOf('type: acknowledge_claim'), stdout.indexOf('type: claim'));
  expect(acknowledged.indexOf('grantor: fac_beta')).toBeLessThan(acknowledged.indexOf('recipients: fac_alph'));
  expect(acknowledged.indexOf('recipients: fac_alph')).toBeLessThan(
    acknowledged.indexOf('systems: lhs_1140, gsc_0026'),
  );
  expect(acknowledged.indexOf('systems: lhs_1140, gsc_0026')).toBeLessThan(
    acknowledged.indexOf('system_names: LHS 1140, GSC-0026'),
  );
  expect(acknowledged).not.toContain('LHS 1140 (lhs_1140)');
  expect(acknowledged).not.toContain('Article');
  expect(acknowledged).not.toContain('article:');
  expect(acknowledged).not.toContain(', 1');

  const empty = stdout.slice(stdout.indexOf('type: claim'), stdout.indexOf('type: free_text'));
  expect(empty).not.toContain('systems:');
  expect(empty).not.toContain('system_names:');

  const free = stdout.slice(stdout.indexOf('type: free_text'), stdout.indexOf('amendment:'));
  expect(free).toContain('text: No systems.');
  expect(free).not.toContain('systems:');
  expect(free).not.toContain('system_names:');

  const amendment = stdout.slice(stdout.indexOf('amendment:'), stdout.indexOf('history:'));
  expect(amendment).toContain('system_names: Blackthorn');
  expect(amendment).not.toContain('systems:');
  expect(amendment.indexOf('recipients: fac_alph')).toBeLessThan(amendment.indexOf('system_names: Blackthorn'));
  expect(amendment).not.toContain('Article');

  const history = stdout.slice(stdout.indexOf('history:'));
  expect(history).toContain('systems: sol');
  expect(history).not.toContain('system_names:');
  expect(history).not.toContain('sol (');
});

test('empty signer, invite, and version party arrays print nothing, including no heading', () => {
  const listed = render('faction_treaty_list', {
    action: 'list',
    treaties: [
      {
        id: 'treaty_1',
        kind: 'treaty',
        name: 'Pact',
        parties: [],
        public: true,
        clauses: [{ type: 'embargo', recipients: ['', '   '] }],
        status: 'active',
        version: 1,
        proposed_by: 'fac_dmx',
        created_at: '2026-05-01T00:00:00Z',
        signed_by: [],
        invited: [{}, { label: '  ', faction_id: '' }, 'fac_wrd'],
      },
    ],
  });
  expect(listed).toContain('Treaty:');
  expect(listed).toContain('parties:');
  expect(listed).toContain('clauses:');
  expect(listed).not.toContain('signed_by');
  expect(listed).not.toContain('invited');
  expect(listed).not.toContain('recipients');
  expect(listed).not.toContain('every other party');

  const accepted = render('faction_treaty_accept', {
    action: 'accept',
    message: 'Signed.',
    treaty: {
      id: 'treaty_1',
      kind: 'treaty',
      name: 'Pact',
      parties: [{ faction_id: 'fac_dmx' }],
      public: false,
      clauses: [],
      status: 'proposed',
      version: 1,
      proposed_by: 'fac_dmx',
      created_at: '2026-05-01T00:00:00Z',
      signed_by: 'fac_dmx',
      invited: { label: 'Wardens [WRD]', faction_id: 'fac_wrd' },
      history: [
        {
          version: 1,
          proposed_by: 'fac_dmx',
          at: '2026-05-01T00:00:00Z',
          name: 'Pact',
          public: false,
          add_parties: [],
          left_parties: [1, ''],
          clauses: [],
        },
      ],
      amendment: {
        version: 2,
        proposed_by: 'fac_wrd',
        at: '2026-06-01T00:00:00Z',
        name: 'Pact',
        public: true,
        add_parties: ['  '],
        left_parties: [],
        clauses: [{ type: 'tribute', recipients: [] }],
      },
    },
  });
  expect(accepted).toContain('message: Signed.');
  expect(accepted).toContain('faction_id: fac_dmx');
  expect(accepted).toContain('history:');
  expect(accepted).toContain('amendment:');
  expect(accepted).not.toContain('signed_by');
  expect(accepted).not.toContain('invited');
  expect(accepted).not.toContain('add_parties');
  expect(accepted).not.toContain('left_parties');
  expect(accepted).not.toContain('recipients');
  expect(accepted).not.toContain('Wardens');

  const published = render('faction_treaty_public', {
    action: 'public',
    treaties: [
      {
        id: 'treaty_1',
        signed_by: ['fac_dmx', 'fac_wrd'],
        invited: [{ label: 'Rim Compact [RIM]' }],
        clauses: [{ type: 'market_fee', grantor: 'fac_dmx', recipients: ['fac_rim', 'fac_wrd'] }],
      },
    ],
  });
  expect(published).toContain('signed_by: fac_dmx, fac_wrd');
  expect(published).toContain('invited:');
  expect(published).toContain('label: Rim Compact [RIM]');
  expect(published).toContain('recipients: fac_rim, fac_wrd');
  expect(published.indexOf('grantor: fac_dmx')).toBeLessThan(published.indexOf('recipients: fac_rim, fac_wrd'));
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

test('faction treaty_diff prints the structured diff and not the server result prose', () => {
  const stdout = render('faction_treaty_diff', {
    result:
      'Treaty 15cbaa958009401fab1fc347aa3c7516 v1 → v2 (pending amendment)\nname: "Treaty of Alpha and Beta" → "Alpha and Beta Trade Accord"',
    ...structuredClone(treatyDiffFixture),
  });
  expect(stdout).toBe(
    [
      'action: diff',
      'treaty_id: 15cbaa958009401fab1fc347aa3c7516',
      'from_version: 1',
      'to_version: 2',
      'pending: yes',
      'changes:',
      '  - field: name',
      '    before: Treaty of Alpha and Beta',
      '    after: Alpha and Beta Trade Accord',
      'added_clauses:',
      '  - type: free_text',
      '    text: Both parties will post weekly freight schedules.',
    ].join('\n'),
  );
  expect(stdout).not.toContain('pending amendment');
  expect(stdout).not.toContain('"Treaty of Alpha and Beta"');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('systems gained');
  expect(stdout).not.toContain('systems lost');
  expect(stdout).not.toContain('open amendment');
  expect(stdout).not.toContain('took effect');
});

test('faction treaty_diff prints sent change text, clause lines, and party ids', () => {
  const stdout = render('faction_treaty_diff', {
    action: 'compare',
    treaty_id: 'treaty_1',
    from_version: 0,
    to_version: -0,
    pending: false,
    changes: [
      { field: 'duration_days', before: '', after: '0' },
      { field: 'ends_at', before: '2026-01-01T00:00:00Z', after: '' },
      { field: 'tribute_order', before: 'fac_a, fac_b', after: 'fac_b' },
      { field: '   ', before: 'hidden', after: 'hidden' },
      { before: 'no field', after: 'no field' },
      'skip',
      { field: 'preamble', before: 1, after: false },
    ],
    added_clauses: [
      {
        type: 'claim',
        systems: ['sol', '', 'sirius'],
        system_names: ['Sol', 'Sirius'],
        article: 'Article 1. Sol (sol)',
      },
      { type: 'free_text', text: '' },
      'skip',
    ],
    removed_clauses: [
      {
        type: 'acknowledge_claim',
        grantor: 'fac_b',
        recipients: ['fac_a', '  '],
        systems: ['lhs_1140'],
        system_names: [],
      },
    ],
    added_parties: ['fac_new', '', '  ', 'fac_rim'],
    removed_parties: ['fac_old'],
  });
  expect(stdout).toBe(
    [
      'action: compare',
      'treaty_id: treaty_1',
      'from_version: 0',
      'to_version: 0',
      'pending: no',
      'changes:',
      '  - field: duration_days',
      '    before:',
      '    after: 0',
      '  - field: ends_at',
      '    before: 2026-01-01T00:00:00Z',
      '    after:',
      '  - field: tribute_order',
      '    before: fac_a, fac_b',
      '    after: fac_b',
      '  - field: preamble',
      'added_clauses:',
      '  - type: claim',
      '    systems: sol, sirius',
      '    system_names: Sol, Sirius',
      '  - type: free_text',
      'removed_clauses:',
      '  - type: acknowledge_claim',
      '    grantor: fac_b',
      '    recipients: fac_a',
      '    systems: lhs_1140',
      'added_parties: fac_new, fac_rim',
      'removed_parties: fac_old',
    ].join('\n'),
  );
  expect(stdout).not.toContain('absent');
  expect(stdout).not.toContain('indefinite');
  expect(stdout).not.toContain('hidden');
  expect(stdout).not.toContain('no field');
  expect(stdout).not.toContain('Article');
  expect(stdout).not.toContain('Sol (sol)');
  expect(stdout).not.toContain('systems gained');
  expect(stdout).not.toContain('systems lost');
  expect(stdout.indexOf('added_clauses:')).toBeLessThan(stdout.indexOf('removed_clauses:'));
  expect(stdout.indexOf('removed_clauses:')).toBeLessThan(stdout.indexOf('added_parties:'));
});

test('faction treaty_diff omits unsent, non-integer, and empty sections', () => {
  const omitted = render('faction_treaty_diff', {
    action: '   ',
    treaty_id: '',
    from_version: '1',
    to_version: 1.5,
    changes: [],
    added_clauses: ['skip', { extra: 'nope' }],
    removed_clauses: [],
    added_parties: [],
    removed_parties: [1, '', '   '],
  });
  expect(omitted).toBe('');
  expect(omitted).not.toContain('action:');
  expect(omitted).not.toContain('diff');
  expect(omitted).not.toContain('from_version');
  expect(omitted).not.toContain('to_version');
  expect(omitted).not.toContain('pending');
  expect(omitted).not.toContain('changes:');
  expect(omitted).not.toContain('added_clauses');
  expect(omitted).not.toContain('removed_clauses');
  expect(omitted).not.toContain('added_parties');
  expect(omitted).not.toContain('removed_parties');
  expect(omitted).not.toContain('=== Response ===');

  const unrecognized = render('faction_treaty_diff', {
    result: 'Treaty diff prose that is not structured.',
  });
  expect(unrecognized).toContain('=== Response ===');
  expect(unrecognized).toContain('Treaty diff prose');
});

test('treaty clauses print right, laws, and law_schedule and skip empty values', () => {
  const stdout = render('faction_treaty_view', {
    action: 'view',
    treaty: {
      id: 'treaty_1',
      kind: 'proclamation',
      name: 'Code',
      parties: [],
      public: true,
      clauses: [
        {
          type: 'territorial_access',
          grantor: 'fac_haul',
          recipients: ['fac_ores', '  '],
          systems: ['sol'],
          system_names: ['Sol'],
          right: ' entry ',
          laws: [],
          law_schedule: [null, 'skip'],
          intel: 'both',
          article: 'Article 1. Sol (sol)',
        },
        {
          type: 'law_code',
          right: '   ',
          laws: [
            { type: 'aggression', fine: 0, effective_at: '2026-12-14T10:00:00Z' },
            { type: '   ', fine: 1.5, effective_at: '' },
            { fine: -3 },
            { type: 'entry', fine: 0n },
            null,
          ],
          law_schedule: [{ type: 'extraction', effective_at: '2026-12-16T10:00:00Z' }, {}],
        },
        { type: 'intel_sharing', intel: 'mines', right: '', laws: 'nope', law_schedule: [] },
      ],
      status: 'active',
      version: 1,
      proposed_by: 'fac_haul',
      created_at: '2026-05-01T00:00:00Z',
      amendment: {
        version: 2,
        proposed_by: 'fac_haul',
        at: '2026-06-01T00:00:00Z',
        name: 'Code',
        public: true,
        clauses: [{ type: 'law_code', laws: [{ type: 'piracy', fine: -0 }] }],
      },
      history: [
        {
          version: 1,
          proposed_by: 'fac_haul',
          at: '2026-05-01T00:00:00Z',
          name: 'Code',
          public: true,
          clauses: [{ type: 'territorial_access', right: 'mine_placement', laws: [{}] }],
        },
      ],
    },
  });

  const access = stdout.slice(stdout.indexOf('type: territorial_access'), stdout.indexOf('type: law_code'));
  expect(access.indexOf('grantor: fac_haul')).toBeLessThan(access.indexOf('recipients: fac_ores'));
  expect(access.indexOf('recipients: fac_ores')).toBeLessThan(access.indexOf('systems: sol'));
  expect(access.indexOf('systems: sol')).toBeLessThan(access.indexOf('system_names: Sol'));
  expect(access.indexOf('system_names: Sol')).toBeLessThan(access.indexOf('right:  entry '));
  expect(access.indexOf('right:  entry ')).toBeLessThan(access.indexOf('intel: both'));
  expect(access).not.toContain('laws:');
  expect(access).not.toContain('law_schedule:');
  expect(access).not.toContain('Article');
  expect(access).not.toContain('Sol (sol)');
  expect(access).not.toContain('Right:');

  const code = stdout.slice(stdout.indexOf('type: law_code'), stdout.indexOf('type: intel_sharing'));
  expect(code).not.toContain('right:');
  expect(code).toContain('    laws:');
  expect(code).toContain('      - Type: aggression, Fine: 0, Effective: 2026-12-14T10:00:00Z');
  expect(code).toContain('      -');
  expect(code).toContain('      - Fine: -3');
  expect(code).toContain('      - Type: entry');
  expect(code).not.toContain('Fine: 0n');
  expect(code).not.toContain('0n');
  expect(code.indexOf('laws:')).toBeLessThan(code.indexOf('law_schedule:'));
  expect(code).toContain('    law_schedule:');
  expect(code).toContain('      - Type: extraction, Effective: 2026-12-16T10:00:00Z');
  expect(code).toContain('      -');
  expect(code).not.toContain('Article');

  const intel = stdout.slice(stdout.indexOf('type: intel_sharing'), stdout.indexOf('amendment:'));
  expect(intel).toContain('intel: mines');
  expect(intel).not.toContain('right:');
  expect(intel).not.toContain('laws:');
  expect(intel).not.toContain('law_schedule:');

  const amendment = stdout.slice(stdout.indexOf('amendment:'), stdout.indexOf('history:'));
  expect(amendment).toContain('laws:');
  expect(amendment).toContain('Type: piracy, Fine: 0');
  expect(amendment).not.toContain('law_schedule:');

  const history = stdout.slice(stdout.indexOf('history:'));
  expect(history).toContain('right: mine_placement');
  expect(history).toContain('laws:');
  expect(history).toContain('      -');
  expect(history.indexOf('right: mine_placement')).toBeLessThan(history.indexOf('laws:'));
  expect(history).not.toContain('Article');

  const diff = render('faction_treaty_diff', {
    action: 'diff',
    treaty_id: 'treaty_1',
    added_clauses: [
      {
        type: 'law_code',
        laws: [{ type: 'murder', fine: 100 }],
        law_schedule: [],
        systems: ['sol'],
        system_names: ['Sol'],
        article: 'Article 1. The code.',
      },
      { type: 'territorial_access', right: '' },
    ],
    removed_clauses: [{ type: 'chart_sharing', right: 1, laws: [], intel: 'both' }],
  });
  expect(diff).toContain('  - type: law_code');
  expect(diff).toContain('    laws:');
  expect(diff).toContain('      - Type: murder, Fine: 100');
  expect(diff).toContain('    systems: sol');
  expect(diff).toContain('    system_names: Sol');
  expect(diff.indexOf('systems: sol')).toBeLessThan(diff.indexOf('system_names: Sol'));
  expect(diff.indexOf('system_names: Sol')).toBeLessThan(diff.indexOf('laws:'));
  expect(diff).not.toContain('law_schedule:');
  expect(diff).not.toContain('Article');
  expect(diff).not.toContain('Sol (sol)');
  expect(diff).toContain('  - type: territorial_access');
  expect(diff).not.toContain('right:');
  expect(diff).toContain('intel: both');
  expect(diff).not.toContain('right: 1');

  const json = renderStructuredResult(
    'faction_treaty_view',
    { treaty: { clauses: [{ type: 'law_code', laws: [{ type: 'entry', fine: 0 }], right: 'entry' }] } },
    { ...options, format: 'json' },
    context,
  ).stdout.join('\n');
  expect(json).toContain('"laws"');
  expect(json).toContain('"right": "entry"');
  expect(json).not.toContain('Laws:');
  expect(json).not.toContain('Type:');
});

test('treaty laws and law_schedule use the same ClaimLaw detail line', () => {
  const stdout = render('faction_treaty_view', {
    treaty: {
      id: 'treaty_1',
      clauses: [
        {
          type: 'law_code',
          laws: [
            {
              type: 'hunting',
              fine: 10,
              effective_at: '2026-12-14T10:00:00Z',
              all_wild: true,
              species: ['glintfin'],
            },
            { type: 'fleet_passage', max_guns: 0, cargo: ['  ', 'standard_mines'], fitted: [], brands: 'fac' },
          ],
          law_schedule: [{ type: 'livestock', brands: ['fac_a', 'fac_b'], all_wild: false }],
        },
      ],
    },
  });
  expect(stdout).toContain(
    'Type: hunting, Fine: 10, Effective: 2026-12-14T10:00:00Z, All wild: yes, Species: glintfin',
  );
  expect(stdout).toContain('Type: fleet_passage, Cargo: standard_mines, Max guns: 0');
  expect(stdout).not.toContain('Fitted:');
  expect(stdout).not.toContain('All wild: false');
  expect(stdout).toContain('Type: livestock, Brands: fac_a, fac_b');
  expect(stdout.indexOf('laws:')).toBeLessThan(stdout.indexOf('law_schedule:'));
});

test('treaty clauses print permit id lists after right and before laws', () => {
  const stdout = render('faction_treaty_view', {
    treaty: {
      id: 'treaty_1',
      clauses: [
        {
          type: 'territorial_access',
          right: 'contraband',
          cargo: ['standard_mines', '  ', 'ore_iron'],
          fitted: ['mine_launcher_i'],
          species: ['glintfin', ''],
          brands: ['fac_ranch'],
          all_wild: true,
          max_guns: 4,
          laws: [{ type: 'fleet_passage', max_guns: 4, all_wild: true }],
        },
        {
          type: 'territorial_access',
          right: 'hunting',
          cargo: 'standard_mines',
          fitted: [],
          species: ['   '],
          brands: [1, null, ''],
        },
        { type: 'territorial_access', right: 'entry' },
      ],
    },
  });

  const permit = stdout.slice(stdout.indexOf('right: contraband'), stdout.indexOf('right: hunting'));
  expect(permit.indexOf('right: contraband')).toBeLessThan(permit.indexOf('cargo: standard_mines, ore_iron'));
  expect(permit.indexOf('cargo: standard_mines, ore_iron')).toBeLessThan(permit.indexOf('fitted: mine_launcher_i'));
  expect(permit.indexOf('fitted: mine_launcher_i')).toBeLessThan(permit.indexOf('species: glintfin'));
  expect(permit.indexOf('species: glintfin')).toBeLessThan(permit.indexOf('brands: fac_ranch'));
  expect(permit.indexOf('brands: fac_ranch')).toBeLessThan(permit.indexOf('laws:'));
  expect(permit).toContain('Type: fleet_passage, All wild: yes, Max guns: 4');
  expect(permit).not.toContain('max_guns:');
  expect(permit).not.toContain('all_wild:');
  expect(permit.match(/Max guns: 4/g)?.length).toBe(1);
  expect(permit.match(/All wild: yes/g)?.length).toBe(1);

  const empty = stdout.slice(stdout.indexOf('right: hunting'), stdout.indexOf('right: entry'));
  expect(empty).not.toContain('cargo:');
  expect(empty).not.toContain('fitted:');
  expect(empty).not.toContain('species:');
  expect(empty).not.toContain('brands:');
  expect(empty).not.toContain('standard_mines');

  const omitted = stdout.slice(stdout.lastIndexOf('right: entry'));
  expect(omitted).not.toContain('cargo:');
  expect(omitted).not.toContain('fitted:');
  expect(omitted).not.toContain('species:');
  expect(omitted).not.toContain('brands:');

  const diff = render('faction_treaty_diff', {
    added_clauses: [
      {
        type: 'territorial_access',
        right: 'livestock',
        brands: ['fac_a', '  ', 'fac_b'],
        cargo: [],
      },
    ],
  });
  expect(diff.indexOf('right: livestock')).toBeLessThan(diff.indexOf('brands: fac_a, fac_b'));
  expect(diff).not.toContain('cargo:');

  const json = renderStructuredResult(
    'faction_treaty_view',
    { treaty: { clauses: [{ type: 'territorial_access', right: 'hunting', species: ['glintfin'] }] } },
    { ...options, format: 'json' },
    context,
  ).stdout.join('\n');
  expect(json).toContain('"species"');
  expect(json).toContain('glintfin');
  expect(json).not.toContain('species: glintfin');
});

test('treaty clauses print a sent non-blank claimant and claimant_label', () => {
  const stdout = render('faction_treaty_view', {
    treaty: {
      id: 'treaty_1',
      clauses: [
        {
          type: 'object_claim',
          claimant: ' fac_beta ',
          claimant_label: 'Beta [BETA]',
          systems: ['lhs_1140', '  '],
          system_names: ['LHS 1140'],
        },
        {
          type: 'object_claim',
          claimant: '   ',
          claimant_label: '',
          systems: ['sol'],
        },
        {
          type: 'construction_permit',
          grantor: 'fac_alph',
          recipients: ['fac_beta'],
          systems: ['lhs_1140'],
          claimant: 1,
          claimant_label: '   ',
        },
      ],
      amendment: {
        version: 2,
        clauses: [{ type: 'object_claim', claimant: 'fac_haul', claimant_label: 'Haulers [HAUL]' }],
      },
    },
  });

  const objection = stdout.slice(stdout.indexOf('type: object_claim'), stdout.indexOf('systems: sol'));
  expect(objection.indexOf('claimant:  fac_beta ')).toBeLessThan(objection.indexOf('claimant_label: Beta [BETA]'));
  expect(objection.indexOf('claimant_label: Beta [BETA]')).toBeLessThan(objection.indexOf('systems: lhs_1140'));
  expect(objection.indexOf('systems: lhs_1140')).toBeLessThan(objection.indexOf('system_names: LHS 1140'));
  expect(objection).not.toContain('grantor:');
  expect(objection).not.toContain('recipients:');

  const blank = stdout.slice(stdout.indexOf('systems: sol'), stdout.indexOf('type: construction_permit'));
  expect(blank).not.toContain('claimant:');
  expect(blank).not.toContain('claimant_label:');

  const permit = stdout.slice(stdout.indexOf('type: construction_permit'), stdout.indexOf('amendment:'));
  expect(permit.indexOf('grantor: fac_alph')).toBeLessThan(permit.indexOf('recipients: fac_beta'));
  expect(permit.indexOf('recipients: fac_beta')).toBeLessThan(permit.indexOf('systems: lhs_1140'));
  expect(permit).not.toContain('claimant:');
  expect(permit).not.toContain('claimant_label:');
  expect(permit).not.toContain('suspend');

  const amendment = stdout.slice(stdout.indexOf('amendment:'));
  expect(amendment.indexOf('claimant: fac_haul')).toBeLessThan(amendment.indexOf('claimant_label: Haulers [HAUL]'));

  const diff = render('faction_treaty_diff', {
    added_clauses: [{ type: 'object_claim', claimant: 'fac_beta', claimant_label: 'Beta [BETA]', systems: ['sol'] }],
    removed_clauses: [{ type: 'object_claim', claimant: '  ', claimant_label: '' }],
  });
  expect(diff).toContain('claimant: fac_beta');
  expect(diff).toContain('claimant_label: Beta [BETA]');
  expect(diff.indexOf('claimant: fac_beta')).toBeLessThan(diff.indexOf('claimant_label: Beta [BETA]'));
  expect(diff.indexOf('claimant_label: Beta [BETA]')).toBeLessThan(diff.indexOf('systems: sol'));
  expect(diff).not.toContain('claimant:  ');
  expect(diff.match(/claimant_label:/g)?.length).toBe(1);
});

test('treaty commands print a sent missed tribute count and timestamp and skip omitted or unusable values', () => {
  const listed = render('faction_treaty_list', {
    action: 'list',
    treaties: [
      {
        id: 'treaty_paid',
        kind: 'treaty',
        name: 'Paid',
        next_tribute_at: '2026-12-21T00:00:00Z',
        missed_tributes: 0,
        last_missed_tribute_at: '2026-12-20T00:00:00Z',
      },
      {
        id: 'treaty_missed',
        kind: 'treaty',
        name: 'Missed',
        missed_tributes: -0,
        last_missed_tribute_at: ' not-a-date ',
      },
    ],
  });
  const paid = listed.slice(listed.indexOf('id: treaty_paid'), listed.indexOf('id: treaty_missed'));
  expect(paid.indexOf('next_tribute_at: 2026-12-21T00:00:00Z')).toBeLessThan(paid.indexOf('missed_tributes: 0'));
  expect(paid.indexOf('missed_tributes: 0')).toBeLessThan(paid.indexOf('last_missed_tribute_at: 2026-12-20T00:00:00Z'));
  expect(paid.match(/missed_tributes:/g)?.length).toBe(1);
  const missed = listed.slice(listed.indexOf('id: treaty_missed'));
  expect(missed).toContain('missed_tributes: 0');
  expect(missed).toContain('last_missed_tribute_at:  not-a-date ');
  expect(missed).not.toContain('next_tribute_at');
  expect(missed).not.toContain('Invalid Date');

  const omitted = render('faction_treaty_view', {
    action: 'view',
    treaty: {
      id: 'treaty_clear',
      kind: 'treaty',
      name: 'Clear',
      next_tribute_at: '2026-12-21T00:00:00Z',
    },
  });
  expect(omitted).toContain('next_tribute_at: 2026-12-21T00:00:00Z');
  expect(omitted).not.toContain('missed_tributes');
  expect(omitted).not.toContain('last_missed_tribute_at');

  const skipped = render('faction_treaty_public', {
    action: 'public',
    treaties: [
      {
        id: 'treaty_skip',
        missed_tributes: 1.5,
        last_missed_tribute_at: '   ',
        next_tribute_at: '',
      },
      {
        id: 'treaty_types',
        missed_tributes: '0',
        last_missed_tribute_at: 1,
      },
    ],
  });
  expect(skipped).toContain('id: treaty_skip');
  expect(skipped).toContain('id: treaty_types');
  expect(skipped).not.toContain('missed_tributes');
  expect(skipped).not.toContain('last_missed_tribute_at');
  expect(skipped).not.toContain('next_tribute_at');
  expect(skipped).not.toContain('1.5');

  const other = render('faction_treaty_cancel', {
    action: 'cancel',
    treaty: {
      id: 'treaty_cancel',
      missed_tributes: 2,
      last_missed_tribute_at: '2026-12-19T00:00:00Z',
    },
  });
  expect(other.indexOf('missed_tributes: 2')).toBeLessThan(
    other.indexOf('last_missed_tribute_at: 2026-12-19T00:00:00Z'),
  );

  const payload = {
    treaty: {
      id: 'treaty_paid',
      missed_tributes: 0,
      last_missed_tribute_at: '2026-12-20T00:00:00Z',
    },
  };
  const json = renderStructuredResult(
    'faction_treaty_view',
    payload,
    { ...options, format: 'json' },
    context,
  ).stdout.join('\n');
  expect(json).toBe(JSON.stringify(payload, null, 2));
});
