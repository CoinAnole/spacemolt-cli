import { describe, expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
import {
  getFinesFixture,
  issueFineFixture,
  openFactionFine,
  payFineFixture,
  waiveFineFixture,
} from './fines.fixtures.ts';
import { renderStructuredResult } from './index.ts';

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
      return new Date('2026-12-14T00:00:00.000Z');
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

function stdoutOf(
  command: string,
  result: Record<string, unknown>,
  renderOptions: Partial<GlobalOptions> = {},
): string {
  return renderStructuredResult(
    command,
    structuredClone(result),
    { ...options, ...renderOptions },
    context,
  ).stdout.join('\n');
}

function cells(line: string): string[] {
  return line
    .trimStart()
    .split(' | ')
    .map((cell) => cell.trim());
}

function tableRow(stdout: string, needle: string): string[] {
  const line = stdout.split('\n').find((item) => item.includes(needle) && item.includes('|'));
  return line ? cells(line) : [];
}

const columns = [
  'Fine',
  'Faction',
  'Officer',
  'Player',
  'System',
  'Law',
  'Credits',
  'Alleged',
  'Issued',
  'Status',
  'Closed',
];

describe('faction fines', () => {
  test('get_fines prints issued no, page, total, and the notice table', () => {
    const stdout = stdoutOf('faction get_fines', getFinesFixture);
    expect(stdout).toContain('Issued: no');
    expect(stdout).not.toContain('Issued: yes');
    expect(stdout).toContain('Page: 1');
    expect(stdout).toContain('Total: 1');
    expect(stdout.indexOf('Issued: no')).toBeLessThan(stdout.indexOf('=== Fines ==='));
    const header = stdout.split('\n').find((line) => line.includes('Fine') && line.includes('Closed')) ?? '';
    expect(cells(header)).toEqual(columns);
    expect(tableRow(stdout, openFactionFine.fine_id)).toEqual([
      openFactionFine.fine_id,
      openFactionFine.faction_id,
      openFactionFine.officer_id,
      openFactionFine.player_id,
      openFactionFine.system_id,
      'entry',
      '5000',
      openFactionFine.alleged_at,
      openFactionFine.issued_at,
      'open',
      '',
    ]);
    expect(stdout).not.toContain('5,000');
    expect(stdout).not.toContain('proves');
    expect(stdout).not.toContain('Treaty');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_fines prints issued yes, zero page and total, credits 0, and closed_at', () => {
    const stdout = stdoutOf('faction_get_fines', {
      issued: true,
      page: 0,
      total: -0,
      fines: [
        null,
        'skip',
        {
          fine_id: 'fine-zero',
          faction_id: '   ',
          credits: 0,
          status: 'written_off',
          closed_at: '2026-12-15T10:10:00Z',
          law: ' written_off ',
        },
      ],
    });
    expect(stdout).toContain('Issued: yes');
    expect(stdout).toContain('Page: 0');
    expect(stdout).toContain('Total: 0');
    expect(stdout).not.toContain('skip');
    const row = tableRow(stdout, 'fine-zero');
    expect(row[0]).toBe('fine-zero');
    expect(row[1]).toBe('');
    expect(row[6]).toBe('0');
    expect(row[5]).toBe('written_off');
    expect(stdout).toContain(' written_off ');
    expect(row[9]).toBe('written_off');
    expect(row[10]).toBe('2026-12-15T10:10:00Z');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_fines prints no table for an empty array and skips non-integers', () => {
    const stdout = stdoutOf('faction get_fines', {
      issued: false,
      page: 1.5,
      total: '0',
      fines: [],
      result: 'Your fines prove an offense',
    });
    expect(stdout).toBe('Issued: no');
    expect(stdout).not.toContain('Page:');
    expect(stdout).not.toContain('Total:');
    expect(stdout).not.toContain('=== Fines ===');
    expect(stdout).not.toContain('prove an offense');
    expect(stdout).not.toContain('=== Response ===');
  });

  test('get_fines prints nothing when issued, page, total, and fines are omitted or unusable', () => {
    expect(stdoutOf('faction get_fines', {})).toBe('');
    expect(stdoutOf('faction get_fines', { issued: 'false', page: 1n, total: null, fines: { fine_id: 'nope' } })).toBe(
      '',
    );
    expect(stdoutOf('faction get_fines', { fines: [null, 'nope'] })).toBe('');
    const negative = stdoutOf('faction get_fines', { page: -2, total: 0, fines: [{ credits: 1.5, status: '' }] });
    expect(negative).toContain('Page: -2');
    expect(negative).toContain('Total: 0');
    expect(negative).toContain('=== Fines ===');
    const row = negative.split('\n').filter((line) => line.includes('|') && !line.includes('Fine'));
    expect(row).toHaveLength(1);
    expect(cells(row[0] ?? '')[6]).toBe('');
    expect(cells(row[0] ?? '')[9]).toBe('');
  });

  test('issue_fine, pay_fine, and waive_fine print the fine object and omit a missing fine', () => {
    const issued = stdoutOf('faction issue_fine', issueFineFixture);
    expect(issued).toContain('=== Fine ===');
    expect(issued).not.toContain('=== Fines ===');
    expect(tableRow(issued, openFactionFine.fine_id)[9]).toBe('open');
    expect(tableRow(issued, openFactionFine.fine_id)[10]).toBe('');
    expect(issued).not.toContain('payment voluntary');

    const paid = stdoutOf('faction pay_fine', {
      ...payFineFixture,
      result: 'Paid. This notice proves an offense.',
      player: { credits: 10 },
    });
    expect(tableRow(paid, openFactionFine.fine_id)[9]).toBe('paid');
    expect(tableRow(paid, openFactionFine.fine_id)[10]).toBe('2026-12-15T10:10:00Z');
    expect(paid).not.toContain('proves an offense');
    expect(paid).not.toContain('=== Response ===');

    const waived = stdoutOf('faction waive_fine', waiveFineFixture);
    expect(tableRow(waived, openFactionFine.fine_id)[9]).toBe('waived');

    for (const command of ['faction issue_fine', 'faction_pay_fine', 'faction waive_fine']) {
      const stdout = stdoutOf(command, { details: {}, result: 'The notice proves an offense' });
      expect(stdout, command).toBe('');
      expect(stdoutOf(command, { fine: null, result: 'prose' }), command).toBe('');
    }

    const flat = stdoutOf('faction_issue_fine', { fine: { fine_id: 'flat-fine', credits: -0, status: 'open' } });
    expect(tableRow(flat, 'flat-fine')[0]).toBe('flat-fine');
    expect(tableRow(flat, 'flat-fine')[6]).toBe('0');
    expect(tableRow(flat, 'flat-fine')[9]).toBe('open');
  });

  test('json, yaml, and compact output stay the raw payload', () => {
    const payload = {
      ...getFinesFixture,
      fines: [{ ...openFactionFine, credits: 0, status: 'paid', closed_at: '2026-12-15T10:10:00Z' }],
    };
    const json = stdoutOf('faction get_fines', payload, { format: 'json' });
    expect(json).toContain('"issued": false');
    expect(json).toContain('"credits": 0');
    expect(json).not.toContain('Issued:');
    expect(json).not.toContain('=== Fines ===');
    const yaml = stdoutOf('faction get_fines', payload, { format: 'yaml' });
    expect(yaml).toContain('issued:');
    expect(yaml).not.toContain('Issued:');
    const compact = stdoutOf('faction get_fines', payload, { compact: true });
    expect(compact).toContain('"status":"paid"');
    expect(compact).not.toContain('Issued:');
    const paid = stdoutOf('faction pay_fine', payFineFixture, { format: 'json' });
    expect(paid).toContain('"status": "paid"');
    expect(paid).not.toContain('=== Fine ===');

    const withTreaty = {
      fines: [
        {
          fine_id: 'fine-treaty',
          player_id: '',
          officer_id: '',
          treaty: { treaty_id: 'treaty-1', version: 0, debtor: 'crew:pirate_voss' },
        },
      ],
    };
    const treatyJson = stdoutOf('faction get_fines', withTreaty, { format: 'json' });
    expect(treatyJson).toContain('"treaty_id": "treaty-1"');
    expect(treatyJson).toContain('"version": 0');
    expect(treatyJson).not.toContain('Treaty fine-treaty:');
    const treatyYaml = stdoutOf('faction get_fines', withTreaty, { format: 'yaml' });
    expect(treatyYaml).toContain('treaty_id:');
    expect(treatyYaml).not.toContain('Treaty fine-treaty:');
    const treatyCompact = stdoutOf('faction get_fines', withTreaty, { compact: true });
    expect(treatyCompact).toContain('"treaty_id":"treaty-1"');
    expect(treatyCompact).not.toContain('Treaty fine-treaty:');
  });

  test('prints a treaty block for an object and skips a missing or non-object treaty', () => {
    const full = {
      treaty_id: ' treaty-1 ',
      debtor: 'crew:pirate_voss',
      promise: 'non_aggression',
      evidence: 'witnessed boarding',
      remedy: 'pay the installment',
      deadline: 'not-a-date',
      version: 0,
      defaulted_at: '2026-12-01T00:00:00Z',
      hidden: 'do not print',
    };
    const stdout = stdoutOf('faction get_fines', {
      issued: false,
      fines: [
        {
          ...openFactionFine,
          fine_id: 'fine-crew',
          player_id: '',
          officer_id: '   ',
          treaty: full,
        },
        { ...openFactionFine, fine_id: 'fine-personal' },
        { fine_id: 'fine-string', treaty: 'treaty-text' },
        { fine_id: 'fine-array', treaty: [{ treaty_id: 'nope' }] },
        { fine_id: 'fine-null', treaty: null },
        { fine_id: 'fine-blank', treaty: { treaty_id: '   ', debtor: '', version: 1.5, defaulted_at: ' ' } },
        { treaty: { version: -0, promise: 'only-promise' } },
      ],
    });
    const crew = tableRow(stdout, 'fine-crew');
    expect(crew[2]).toBe('');
    expect(crew[3]).toBe('');
    expect(stdout).not.toContain('unknown pilot');
    expect(stdout).not.toContain('pilot-');
    const blockStart = stdout.indexOf('Treaty fine-crew:');
    expect(blockStart).toBeGreaterThan(stdout.indexOf('fine-crew'));
    const block = stdout.slice(blockStart, stdout.indexOf('Treaty fine-blank:'));
    expect(block).toBe(
      [
        'Treaty fine-crew:',
        '  treaty_id:  treaty-1 ',
        '  debtor: crew:pirate_voss',
        '  promise: non_aggression',
        '  evidence: witnessed boarding',
        '  remedy: pay the installment',
        '  deadline: not-a-date',
        '  version: 0',
        '  defaulted_at: 2026-12-01T00:00:00Z',
        '',
        '',
      ].join('\n'),
    );
    expect(block).not.toContain('hidden');
    expect(block).not.toContain('do not print');
    expect(block).not.toContain('defaulted:');
    expect(stdout).not.toContain('Default');
    expect(stdout).not.toContain('Treaty fine-personal:');
    expect(stdout).not.toContain('treaty-text');
    expect(stdout).not.toContain('Treaty fine-string:');
    expect(stdout).not.toContain('Treaty fine-array:');
    expect(stdout).not.toContain('Treaty fine-null:');
    const blank = stdout.slice(stdout.indexOf('Treaty fine-blank:'));
    expect(blank.startsWith('Treaty fine-blank:\n\nTreaty:')).toBe(true);
    expect(blank).not.toContain('treaty_id:');
    expect(blank).not.toContain('debtor:');
    expect(blank).not.toContain('version: 1.5');
    expect(blank).not.toContain('defaulted_at:');
    expect(blank).toContain('Treaty:\n  promise: only-promise\n  version: 0');
    expect(stdout).not.toContain('version: -0');

    for (const [command, fixture] of [
      [
        'faction issue_fine',
        { fine: { fine_id: 'issued-fine', status: 'open', treaty: { version: 2, deadline: 'later' } } },
      ],
      [
        'faction pay_fine',
        { fine: { fine_id: 'paid-fine', status: 'paid', treaty: { version: '2', treaty_id: 'paid-treaty' } } },
      ],
      ['faction waive_fine', { fine: { fine_id: 'waived-fine', status: 'waived', treaty: {} } }],
    ] as const) {
      const action = stdoutOf(command, fixture);
      expect(action, command).toContain('=== Fine ===');
      expect(action, command).not.toContain('=== Fines ===');
    }
    const issued = stdoutOf('faction issue_fine', {
      fine: { fine_id: 'issued-fine', status: 'open', treaty: { version: 2, deadline: 'later' } },
    });
    expect(issued).toContain('Treaty issued-fine:\n  deadline: later\n  version: 2');
    expect(issued).not.toContain('treaty_id:');
    const paid = stdoutOf('faction_pay_fine', {
      fine: {
        fine_id: 'paid-fine',
        status: 'paid',
        treaty: { version: '2', treaty_id: 'paid-treaty', defaulted_at: 0 },
      },
    });
    expect(paid).toContain('Treaty paid-fine:\n  treaty_id: paid-treaty');
    expect(paid).not.toContain('version:');
    expect(paid).not.toContain('defaulted_at:');
    const waived = stdoutOf('faction waive_fine', { fine: { fine_id: 'waived-fine', status: 'waived', treaty: {} } });
    expect(waived.trimEnd().endsWith('Treaty waived-fine:')).toBe(true);
    expect(waived).not.toContain('treaty_id:');

    const omittedVersion = stdoutOf('faction get_fines', {
      fines: [{ fine_id: 'no-version', treaty: { debtor: 'faction-a', version: 1n, deadline: '' } }],
    });
    expect(omittedVersion).toContain('Treaty no-version:\n  debtor: faction-a');
    expect(omittedVersion).not.toContain('\n  version:');
    expect(omittedVersion).not.toContain('deadline:');
  });
});
