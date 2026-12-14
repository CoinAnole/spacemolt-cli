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
  });
});
