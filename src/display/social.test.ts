import { expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
import { hexColor } from './ansi.ts';
import { facilityBillingPaused, withPausedRentSuffix } from './helpers.ts';
import { renderStructuredResult } from './index.ts';
import {
  actionLogCursorFixture,
  actionLogFactionRefuelFixture,
  actionLogFixture,
  actionLogFreightEscrowFixture,
  actionLogPersonnelCaptureFixture,
  actionLogPirateDestroyedFixture,
  battleListFixture,
  battleLogArenaFixture,
  battleLogBoardingFixture,
  battleLogFixture,
  battleLogHuntFixture,
  battleLogInterruptedFixture,
  battleLogPlunderedFixture,
  battleLogSnapshotsFixture,
  battleLogZoneMovesFixture,
  battleStatusBoardingFixture,
  battleStatusCombatStateFixture,
  battleStatusFixture,
  battleStatusLatchStatusFixture,
  battleSubscribeFixture,
  battleSummaryArenaFixture,
  battleSummaryCapturesFixture,
  battleSummaryCapturesKindFixture,
  battleSummaryCapturesPrizeFixture,
  battleSummaryFixture,
  battleSummaryHuntFixture,
  battleSummaryInterruptedFixture,
  battleUnsubscribeFixture,
  facilityListFixture,
  facilityListSimpleFixture,
  facilityOwnedFixture,
  facilityTypesDetailFixture,
  facilityTypesFixture,
  factionDecommissionMobileBaseFixture,
  factionFacilityListFixture,
  factionFacilityOwnedFixture,
  factionGetMobileBaseFixture,
  factionGetMobileBaseIsolatedFixture,
  factionGetMobileBasePreparingFixture,
  factionInfoFixture,
  factionJumpMobileBaseFixture,
  factionScanPoiDetails,
  factionScanPoiEmptyFixture,
  factionScanPoiFixture,
  factionScanPoiLeviathansFixture,
  factionScanPoiPartialFixture,
  fleetArenaOnlyFixture,
  fleetFixture,
  forumEditReplyFixture,
  forumEditThreadFixture,
  forumThreadFixture,
  listBattlesArenaCaptureFixture,
  listBattlesEmptyFixture,
  listBattlesFixture,
  listBattlesPastEndFixture,
  listBattlesWildlifeFixture,
  ranchSetCullFixture,
  ranchStatusFixture,
} from './social.fixtures.ts';
import { adultLeviathanContact, juvenileLeviathanContact } from './status.fixtures.ts';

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

function sectionAfter(stdout: string, title: string, nextTitle?: string): string {
  const start = stdout.split(`=== ${title} ===`)[1] ?? '';
  return nextTitle ? (start.split(`=== ${nextTitle} ===`)[0] ?? start) : start;
}

function tableCell(section: string, rowNeedle: string, column: string): string | undefined {
  const lines = section.split('\n');
  const header = lines.find((line) => line.includes('|') && line.includes(column) && line.includes('Name'));
  const row = lines.find((line) => line.includes('|') && line.includes(rowNeedle) && !line.includes('---'));
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

function captureHeader(section: string): string | undefined {
  return section
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Captor') && line.includes('Former owner'));
}

function captureCell(section: string, rowNeedle: string, column: string): string | undefined {
  const header = captureHeader(section);
  const row = section
    .split('\n')
    .find((line) => line.includes('|') && line.includes(rowNeedle) && !line.includes('---'));
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

function expectCaptorThenKindThenFormerOwner(header: string | undefined): void {
  expect(header).toBeDefined();
  expect(header).toContain('Kind');
  expect(header?.indexOf('Captor') ?? -1).toBeLessThan(header?.indexOf('Kind') ?? -1);
  expect(header?.indexOf('Kind') ?? -1).toBeLessThan(header?.indexOf('Former owner') ?? -1);
}

function expectHeaderColumnsInOrder(header: string | undefined, columns: string[]): void {
  expect(header).toBeDefined();
  if (header === undefined) return;
  let last = -1;
  for (const column of columns) {
    expect(header).toContain(column);
    const index = header.indexOf(column);
    expect(index).toBeGreaterThan(last);
    last = index;
  }
}

function actionLogHeader(stdout: string): string | undefined {
  return stdout
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Timestamp') && line.includes('Summary'));
}

function actionLogHeaderColumns(stdout: string): string[] {
  const header = actionLogHeader(stdout);
  expect(header).toBeDefined();
  return (header ?? '')
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);
}

function actionLogCell(stdout: string, rowNeedle: string, column: string): string | undefined {
  const header = actionLogHeader(stdout);
  const row = stdout
    .split('\n')
    .find((line) => line.includes('|') && line.includes(rowNeedle) && !line.includes('---'));
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

function actionLogDataIdCells(stdout: string): string[] {
  const header = actionLogHeader(stdout);
  if (header === undefined) return [];
  const idIndex = header
    .split('|')
    .map((part) => part.trim())
    .indexOf('ID');
  if (idIndex < 0) return [];
  const cells: string[] = [];
  for (const line of stdout.split('\n')) {
    if (line === header || !line.includes('|') || line.includes('---')) continue;
    cells.push(line.split('|').map((part) => part.trim())[idIndex] ?? '');
  }
  return cells;
}

function renderActionLog(fixture: Record<string, unknown>): string {
  const rendered = renderStructuredResult('get_action_log', fixture, options, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toMatch(/NaN|undefined|\[object Object\]/);
  return stdout;
}

function actionLogPage(entries: Array<Record<string, unknown>>, category = 'shipping'): Record<string, unknown> {
  return {
    category,
    has_more: false,
    page: 1,
    page_size: 50,
    total: entries.length,
    total_pages: 1,
    entries,
  };
}

function claimEntry(
  data: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 401,
    created_at: '2026-09-23T12:00:00.000Z',
    event_type: 'shipping.claim_paid',
    category: 'shipping',
    summary: 'Insurer paid the claim in full.',
    ...(data === undefined ? {} : { data }),
    ...extra,
  };
}

function pirateEntry(
  data: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 501,
    created_at: '2026-09-24T16:00:00.000Z',
    event_type: 'combat.pirate_destroyed',
    category: 'combat',
    summary: 'Destroyed pirate Corsair.',
    ...(data === undefined ? {} : { data }),
    ...extra,
  };
}

function craftingLogEntry(
  eventType: string,
  data: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 941,
    created_at: '2026-11-24T12:00:00.000Z',
    event_type: eventType,
    category: 'crafting',
    summary: 'Faction craft receipt.',
    ...(data === undefined ? {} : { data }),
    ...extra,
  };
}

function rentEntry(
  eventType: string,
  data: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 601,
    created_at: '2026-10-12T08:00:00.000Z',
    event_type: eventType,
    category: eventType.startsWith('faction.') ? 'faction' : 'other',
    summary: 'Rent overdue at Earth Station.',
    ...(data === undefined ? {} : { data }),
    ...extra,
  };
}

function missionEntry(
  data: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 701,
    created_at: '2026-10-14T12:00:00.000Z',
    event_type: 'mission.completed',
    category: 'mission',
    summary: 'Shipyard procurement payout.',
    ...(data === undefined ? {} : { data }),
    ...extra,
  };
}

function fillEntry(
  data: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 801,
    created_at: '2026-10-16T12:00:00.000Z',
    event_type: 'trading.exchange_fill',
    category: 'trading',
    summary: 'Sell order filled at Haven Exchange.',
    ...(data === undefined ? {} : { data }),
    ...extra,
  };
}

function salvageEntry(
  data: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 911,
    created_at: '2026-11-11T12:00:00.000Z',
    event_type: 'salvage.ship_recovered',
    category: 'salvage',
    summary: 'Tug dispatched.',
    ...(data === undefined ? {} : { data }),
    ...extra,
  };
}

function expectNoPrizeOrLocation(header: string | undefined): void {
  expect(header).toBeDefined();
  expect(header).not.toContain('Prize');
  expect(header).not.toContain('Location');
}

function renderBattleSummary(fixture: Record<string, unknown>): string {
  const rendered = renderStructuredResult('get_battle_summary', fixture, options, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('=== Response ===');
  return stdout;
}

function captureRow(rows: Array<Record<string, unknown>>, index = 0): Record<string, unknown> {
  const row = rows[index];
  if (!row) throw new Error(`expected capture row ${index}`);
  return row;
}

function battleSummaryCapturesClone(overrides: Record<string, unknown>): Record<string, unknown> {
  const fixture = structuredClone(battleSummaryCapturesFixture) as Record<string, unknown>;
  Object.assign(captureRow(fixture.captures as Array<Record<string, unknown>>), overrides);
  return fixture;
}

test('renders cursor action-log entries in server order with the next polling cursor', () => {
  const rendered = renderStructuredResult('get_action_log', structuredClone(actionLogCursorFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout.indexOf('Faction production cycle completed.')).toBeLessThan(
    stdout.indexOf('Prospector buy order filled at Nova Terra Central.'),
  );
  expect(actionLogHeaderColumns(stdout)[0]).toBe('ID');
  expect(actionLogDataIdCells(stdout)).toEqual(['101', '105']);
  expect(actionLogCell(stdout, '101', 'ID')).toBe('101');
  expect(actionLogCell(stdout, '105', 'ID')).toBe('105');
  expect(stdout).toContain('Timestamp');
  expect(stdout).toContain('Summary');
  expect(stdout).toContain('Category');
  expect(stdout).toContain('Event');
  expect(stdout).toContain('Runs');
  expect(stdout).toContain('Venue');
  expect(stdout).toContain('4');
  expect(stdout).toContain('alloy-foundry');
  expect(stdout).toContain('Ship');
  expect(stdout).toContain('ship-prospector-42');
  expect(stdout).toContain('Base');
  expect(stdout).toContain('nova-terra-central');
  expect(stdout).toContain('More entries available.');
  expect(stdout).toContain('Next since_id: 105');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toMatch(/NaN|undefined|\[object Object\]/);
});

test('renders a valid next cursor even when the current cursor page has no more entries', () => {
  const fixture = structuredClone(actionLogCursorFixture);
  fixture.has_more = false;
  fixture.next_since_id = 0;
  const stdout = renderStructuredResult('get_action_log', fixture, options, context).stdout.join('\n');

  expect(stdout).not.toContain('More entries available.');
  expect(stdout).toContain('Next since_id: 0');
});

test('omits malformed action-log cursors from human output', () => {
  for (const cursor of [-1, 1.5, Number.POSITIVE_INFINITY, Number.NaN, '105', undefined]) {
    const fixture = structuredClone(actionLogCursorFixture) as Record<string, unknown>;
    fixture.next_since_id = cursor;
    const stdout = renderStructuredResult('get_action_log', fixture, options, context).stdout.join('\n');
    expect(stdout).not.toContain('Next since_id:');
    expect(stdout).toContain('Faction production cycle completed.');
  }
});

test('prints action-log entry ids in server order', () => {
  const stdout = renderActionLog(structuredClone(actionLogFixture));
  expect(actionLogHeaderColumns(stdout)[0]).toBe('ID');
  expect(actionLogDataIdCells(stdout)).toEqual(['1', '4', '2', '3', '5']);
  const summaries = ['iron smelting', 'Queued 10', 'Ore Refinery', 'Drone Control', 'Prospector completed'];
  let last = -1;
  for (const summary of summaries) {
    const index = stdout.indexOf(summary);
    expect(index).toBeGreaterThan(last);
    last = index;
  }
  expect(actionLogCell(stdout, 'iron smelting', 'ID')).toBe('1');
  expect(actionLogCell(stdout, 'Queued 10', 'ID')).toBe('4');
  expect(actionLogCell(stdout, 'Ore Refinery', 'ID')).toBe('2');
  expect(actionLogCell(stdout, 'Drone Control', 'ID')).toBe('3');
  expect(actionLogCell(stdout, 'Prospector completed', 'ID')).toBe('5');
  expect(stdout).not.toContain('Next since_id:');
});

test('puts ID first on action-log fixtures that carry integer ids', () => {
  for (const fixture of [
    actionLogFixture,
    actionLogCursorFixture,
    actionLogPersonnelCaptureFixture,
    actionLogFactionRefuelFixture,
    actionLogFreightEscrowFixture,
    actionLogPirateDestroyedFixture,
  ]) {
    const stdout = renderActionLog(structuredClone(fixture));
    expect(actionLogHeaderColumns(stdout)[0]).toBe('ID');
  }
});

test('omits the ID column when no action-log entry has an integer id', () => {
  const fixture = structuredClone(actionLogFixture);
  for (const entry of fixture.entries) {
    delete (entry as { id?: unknown }).id;
  }
  const stdout = renderActionLog(fixture);
  expect(actionLogHeaderColumns(stdout)).not.toContain('ID');
  expect(stdout).toContain('Completed basic iron smelting.');
  expect(stdout).toContain('Queued 10 runs of steel_plate at personal facility.');
});

test('leaves a blank ID cell when only a sibling entry has an integer id', () => {
  const fixture = structuredClone(actionLogFixture);
  delete (fixture.entries[1] as { id?: unknown }).id;
  const stdout = renderActionLog(fixture);
  expect(actionLogHeaderColumns(stdout)[0]).toBe('ID');
  expect(actionLogCell(stdout, 'Queued 10', 'ID')).toBe('');
  expect(actionLogCell(stdout, 'iron smelting', 'ID')).toBe('1');
  expect(actionLogDataIdCells(stdout)).toEqual(['1', '', '2', '3', '5']);
});

function actionLogIdRow(id: unknown, summary: string, includeId = true): Record<string, unknown> {
  const row: Record<string, unknown> = {
    created_at: '2026-09-24T16:00:00.000Z',
    event_type: 'skill.level_up',
    category: 'skill',
    summary,
  };
  if (includeId) row.id = id;
  return row;
}

test('prints canonical ungrouped digits for action-log entry ids', () => {
  const cases: Array<{ id: unknown; expected: string; summary: string }> = [
    { id: 1500, expected: '1500', summary: 'Safe fifteen hundred.' },
    { id: 0, expected: '0', summary: 'Zero entry id.' },
    { id: -1500, expected: '-1500', summary: 'Negative fifteen hundred.' },
    { id: -0, expected: '0', summary: 'Negative zero number.' },
    { id: 9007199254740993n, expected: '9007199254740993', summary: 'Bigint past the safe range.' },
    { id: 0n, expected: '0', summary: 'Zero bigint id.' },
    { id: -1n, expected: '-1', summary: 'Negative bigint id.' },
    { id: '9007199254740993', expected: '9007199254740993', summary: 'Digit string past the safe range.' },
    { id: '  105  ', expected: '105', summary: 'Padded digit string.' },
    { id: '+1500', expected: '1500', summary: 'Plus digit string.' },
    { id: '007', expected: '7', summary: 'Padded zeros digit string.' },
    { id: '-0', expected: '0', summary: 'Negative zero digit string.' },
    { id: '000', expected: '0', summary: 'Zero digit string.' },
    { id: '-1500', expected: '-1500', summary: 'Negative digit string.' },
  ];
  for (const { id, expected, summary } of cases) {
    const stdout = renderActionLog(actionLogPage([actionLogIdRow(id, summary)], 'skill'));
    expect(actionLogHeaderColumns(stdout)[0], summary).toBe('ID');
    expect(actionLogCell(stdout, summary, 'ID'), summary).toBe(expected);
    expect(stdout, summary).not.toContain('9007199254740992');
    expect(actionLogCell(stdout, summary, 'ID'), summary).not.toContain(',');
  }
});

test('prints an ungrouped entry id beside grouped credits', () => {
  const stdout = renderActionLog(
    actionLogPage(
      [pirateEntry({ credits_earned: 1500 }, { id: 1500, summary: 'Bounty beside its entry id.' })],
      'combat',
    ),
  );
  const idCell = actionLogCell(stdout, 'Bounty beside its entry id.', 'ID');
  expect(idCell).toBe('1500');
  expect(idCell).not.toContain(',');
  expect(idCell).not.toContain('1,500');
  expect(actionLogCell(stdout, 'Bounty beside its entry id.', 'Credits')).toBe('1,500cr');
});

test('omits the ID column for missing and non-integer action-log ids', () => {
  const junk: unknown[] = [
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    true,
    false,
    'nope',
    '1e3',
    '1,500',
    '1.0',
    Number('9007199254740993'),
    { bad: true },
    ['bad-id'],
    null,
    '',
    '   ',
  ];
  for (const value of junk) {
    const stdout = renderActionLog(actionLogPage([actionLogIdRow(value, 'Non-integer id is omitted.')], 'skill'));
    expect(actionLogHeaderColumns(stdout), String(value)).not.toContain('ID');
    expect(stdout, String(value)).not.toContain('1.5');
    expect(stdout, String(value)).not.toContain('true');
    expect(stdout, String(value)).not.toContain('false');
    expect(stdout, String(value)).not.toContain('1,000');
    expect(stdout, String(value)).not.toContain('1,500');
    expect(stdout, String(value)).not.toContain('9007199254740992');
    expect(stdout, String(value)).not.toContain('9007199254740993');
    expect(stdout, String(value)).not.toContain('NaN');
    expect(stdout, String(value)).not.toContain('[object Object]');
    expect(stdout, String(value)).not.toContain('nope');
    expect(stdout, String(value)).not.toContain('1e3');
    expect(stdout, String(value)).not.toContain('1.0');
    expect(stdout, String(value)).not.toContain('bad-id');
    expect(stdout, String(value)).not.toContain('Infinity');
  }

  const missing = renderActionLog(actionLogPage([actionLogIdRow(undefined, 'Missing entry id.', false)], 'skill'));
  expect(actionLogHeaderColumns(missing)).not.toContain('ID');
  expect(missing).toContain('Missing entry id.');
});

test('drops a spread id_display that is not the entry id', () => {
  for (const id of [undefined, 'nope'] as const) {
    for (const idDisplay of ['1|2', { bad: true }] as const) {
      const entry = actionLogIdRow(id, 'Poisoned display row.', id !== undefined);
      entry.id_display = idDisplay;
      const stdout = renderActionLog(actionLogPage([entry], 'skill'));
      expect(actionLogHeaderColumns(stdout), `${String(id)} ${JSON.stringify(idDisplay)}`).not.toContain('ID');
      expect(stdout).not.toContain('1|2');
      expect(stdout).not.toContain('[object Object]');
      if (id === 'nope') expect(stdout).not.toContain('nope');
    }
  }

  const valid = actionLogIdRow(7, 'Valid id drops poisoned display.');
  valid.id_display = '1|2';
  const stdout = renderActionLog(actionLogPage([valid], 'skill'));
  expect(actionLogCell(stdout, 'Valid id drops poisoned display.', 'ID')).toBe('7');
  expect(stdout).not.toContain('1|2');
  expect(stdout).not.toContain('[object Object]');
});

test('does not lift data.id into the action-log ID column', () => {
  const absent = renderActionLog(
    actionLogPage(
      [
        {
          created_at: '2026-09-24T16:00:00.000Z',
          event_type: 'skill.level_up',
          category: 'skill',
          summary: 'Nested id is not the entry.',
          data: { id: 99 },
        },
      ],
      'skill',
    ),
  );
  expect(actionLogHeaderColumns(absent)).not.toContain('ID');
  expect(absent).not.toContain('99');

  const empty = renderActionLog(
    actionLogPage(
      [
        {
          id: '',
          created_at: '2026-09-24T16:00:00.000Z',
          event_type: 'skill.level_up',
          category: 'skill',
          summary: 'Empty string id ignores nested id.',
          data: { id: 99 },
        },
      ],
      'skill',
    ),
  );
  expect(actionLogHeaderColumns(empty)).not.toContain('ID');
  expect(empty).not.toContain('99');

  const wins = renderActionLog(
    actionLogPage(
      [
        {
          id: 7,
          created_at: '2026-09-24T16:00:00.000Z',
          event_type: 'skill.level_up',
          category: 'skill',
          summary: 'Entry id wins over nested id.',
          data: { id: 99 },
        },
      ],
      'skill',
    ),
  );
  expect(actionLogCell(wins, 'Entry id wins over nested id.', 'ID')).toBe('7');
  expect(wins).not.toContain('99');
});

test('prints a negative entry id and still omits a negative next cursor', () => {
  const row = actionLogIdRow(-1500, 'Negative entry id stays visible.');
  const stdout = renderActionLog(actionLogPage([row], 'skill'));
  expect(actionLogCell(stdout, 'Negative entry id stays visible.', 'ID')).toBe('-1500');
  expect(stdout).not.toContain('Next since_id:');

  const withCursor = renderActionLog({
    ...actionLogPage([row], 'skill'),
    next_since_id: -1n,
  });
  expect(actionLogCell(withCursor, 'Negative entry id stays visible.', 'ID')).toBe('-1500');
  expect(withCursor).not.toContain('Next since_id:');
});

test('prints non-negative bigint action-log cursors and still omits malformed ones', () => {
  const printed: Array<{ cursor: unknown; line: string }> = [
    { cursor: 105n, line: 'Next since_id: 105' },
    { cursor: 0n, line: 'Next since_id: 0' },
    { cursor: 9007199254740993n, line: 'Next since_id: 9007199254740993' },
  ];
  for (const { cursor, line } of printed) {
    const fixture = structuredClone(actionLogCursorFixture) as Record<string, unknown>;
    fixture.next_since_id = cursor;
    const stdout = renderActionLog(fixture);
    expect(stdout, String(cursor)).toContain(line);
    expect(stdout, String(cursor)).not.toContain('9007199254740992');
  }

  for (const cursor of [-1n, Number('9007199254740993'), '105', '  105  ', '+105']) {
    const fixture = structuredClone(actionLogCursorFixture) as Record<string, unknown>;
    fixture.next_since_id = cursor;
    const stdout = renderActionLog(fixture);
    expect(stdout, String(cursor)).not.toContain('Next since_id:');
    expect(stdout, String(cursor)).toContain('Faction production cycle completed.');
    expect(stdout, String(cursor)).not.toContain('9007199254740992');
  }
});

test('prints a zero bigint next cursor when the action log has no entries', () => {
  const stdout = renderActionLog({
    ...actionLogPage([], 'all'),
    next_since_id: 0n,
  });
  expect(stdout).toContain('(None)');
  expect(stdout).toContain('Next since_id: 0');
  expect(stdout).not.toContain('ID');
});

test('lifts nested craft receipt fields into action-log table columns', () => {
  const rendered = renderStructuredResult('get_action_log', structuredClone(actionLogFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Job');
  expect(stdout).toContain('Mode');
  expect(stdout).toContain('Runs');
  expect(stdout).toContain('Venue');
  expect(stdout).toContain('Storage');
  expect(stdout).toContain('job-craft-1');
  expect(stdout).toContain('job-craft-42');
  expect(stdout).toContain('craft');
  expect(stdout).toContain('10');
  expect(stdout).toContain('player-refinery');
  expect(stdout).toContain('faction');
  expect(stdout).toContain('Commission');
  expect(stdout).toContain('commission-1');
  expect(stdout).toContain('Ship');
  expect(stdout).toContain('ship-42');
  expect(stdout).toContain('Class');
  expect(stdout).toContain('prospector');
  expect(stdout).toContain('Base');
  expect(stdout).toContain('Earth Station');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders recruit/treat costs and capture insurance from action-log data', () => {
  const rendered = renderStructuredResult(
    'get_action_log',
    structuredClone(actionLogPersonnelCaptureFixture),
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('ship.recruit_personnel');
  expect(stdout).toContain('ship.treat_personnel');
  expect(stdout).toContain('combat.ship_captured');
  expect(stdout).toContain('combat.ship_lost_to_capture');
  expect(stdout).toContain('Crew');
  expect(stdout).toContain('Marines');
  expect(stdout).toContain('Cost');
  expect(stdout).toContain('Base');
  expect(stdout).toContain('Source');
  expect(stdout).toContain('Insurance');
  expect(stdout).toContain('4');
  expect(stdout).toContain('2');
  expect(stdout).toContain('900cr');
  expect(stdout).toContain('125cr');
  expect(stdout).toContain('Earth Station');
  expect(stdout).toContain('station');
  expect(stdout).toContain('ship-skiff-7');
  expect(stdout).toContain('skiff');
  expect(stdout).toContain('ship-42');
  expect(stdout).toContain('prospector');
  const capturedRow = stdout.split('\n').find((line) => line.includes('combat.ship_captured'));
  const lostRow = stdout.split('\n').find((line) => line.includes('combat.ship_lost_to_capture'));
  expect(capturedRow).toMatch(/\bno\b/);
  expect(lostRow).toMatch(/\byes\b/);
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toMatch(/NaN|undefined|\[object Object\]/);
});

test('renders faction.refuel pilot, base, and fuel from action-log data', () => {
  const rendered = renderStructuredResult(
    'get_action_log',
    structuredClone(actionLogFactionRefuelFixture),
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expectHeaderColumnsInOrder(actionLogHeader(stdout), ['Event', 'Pilot', 'Base', 'Fuel']);
  expect(actionLogCell(stdout, 'Marlowe', 'Pilot')).toBe('Marlowe (player-1)');
  expect(actionLogCell(stdout, 'Marlowe', 'Fuel')).toBe('120');
  expect(actionLogCell(stdout, 'Marlowe', 'Base')).toBe('Earth Station');
  expect(actionLogCell(stdout, 'Ibis', 'Fuel')).toBe('45');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toMatch(/NaN|undefined|\[object Object\]/);
});

test('omits Pilot, Fuel, Station paid, and Shortfall when existing action-log fixtures lack those fields', () => {
  for (const fixture of [actionLogFixture, actionLogCursorFixture, actionLogPersonnelCaptureFixture]) {
    const stdout = renderActionLog(structuredClone(fixture));
    const columns = actionLogHeaderColumns(stdout);
    expect(columns).not.toContain('Pilot');
    expect(columns).not.toContain('Fuel');
    expect(columns).not.toContain('Station paid');
    expect(columns).not.toContain('Shortfall');
    expect(columns).not.toContain('Credits');
    expect(columns).not.toContain('Escrow');
    expect(columns).not.toContain('Refunded');
    expect(columns).not.toContain('Owed');
    expect(columns).not.toContain('Missed');
    expect(columns).not.toContain('Grace');
    expect(columns).not.toContain('Facilities');
  }

  for (const fixture of [actionLogFactionRefuelFixture, actionLogFreightEscrowFixture]) {
    const stdout = renderActionLog(structuredClone(fixture));
    const columns = actionLogHeaderColumns(stdout);
    expect(columns).not.toContain('Credits');
    expect(columns).not.toContain('Escrow');
    expect(columns).not.toContain('Refunded');
    expect(columns).not.toContain('Owed');
    expect(columns).not.toContain('Missed');
    expect(columns).not.toContain('Grace');
    expect(columns).not.toContain('Facilities');
  }

  const personnel = renderActionLog(structuredClone(actionLogPersonnelCaptureFixture));
  const personnelColumns = actionLogHeaderColumns(personnel);
  expect(personnelColumns).toContain('Base');
  expect(personnelColumns).toContain('Cost');
  expect(personnelColumns).toContain('Insurance');
});

test('omits Pilot, Fuel, and Base when faction.refuel data has no those keys', () => {
  const fixture = structuredClone(actionLogFactionRefuelFixture);
  for (const entry of fixture.entries) {
    const data = entry.data as Record<string, unknown>;
    delete data.username;
    delete data.player_id;
    delete data.fuel;
    delete data.base_id;
    delete data.base_name;
  }
  const stdout = renderStructuredResult('get_action_log', fixture, options, context).stdout.join('\n');
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).not.toContain('Pilot');
  expect(columns).not.toContain('Fuel');
  expect(columns).not.toContain('Base');
  expect(actionLogCell(stdout, 'Marlowe', 'Event')).toBe('faction.refuel');
});

test('renders id-only Pilot when faction.refuel data has player_id without username', () => {
  const fixture = structuredClone(actionLogFactionRefuelFixture);
  for (const entry of fixture.entries) {
    delete (entry.data as Record<string, unknown>).username;
  }
  const stdout = renderStructuredResult('get_action_log', fixture, options, context).stdout.join('\n');
  expect(actionLogHeaderColumns(stdout)).toContain('Pilot');
  expect(actionLogCell(stdout, 'player-1', 'Pilot')).toBe('player-1');
});

test('renders Fuel 0 when faction.refuel data has fuel zero', () => {
  const fixture = structuredClone(actionLogFactionRefuelFixture);
  for (const entry of fixture.entries) {
    (entry.data as Record<string, unknown>).fuel = 0;
  }
  const stdout = renderStructuredResult('get_action_log', fixture, options, context).stdout.join('\n');
  expect(actionLogHeaderColumns(stdout)).toContain('Fuel');
  expect(actionLogCell(stdout, 'Marlowe', 'Fuel')).toBe('0');
});

test('renders Fuel from faction_fuel when fuel is absent', () => {
  const fixture = structuredClone(actionLogFactionRefuelFixture);
  for (const entry of fixture.entries) {
    const data = entry.data as Record<string, unknown>;
    delete data.fuel;
    data.faction_fuel = 80;
  }
  const stdout = renderStructuredResult('get_action_log', fixture, options, context).stdout.join('\n');
  expect(actionLogHeaderColumns(stdout)).toContain('Fuel');
  expect(actionLogCell(stdout, 'Marlowe', 'Fuel')).toBe('80');
});

test('renders Fuel from ally_fuel when fuel and faction_fuel are absent', () => {
  const fixture = structuredClone(actionLogFactionRefuelFixture);
  for (const entry of fixture.entries) {
    const data = entry.data as Record<string, unknown>;
    delete data.fuel;
    delete data.faction_fuel;
    data.ally_fuel = 12;
  }
  const stdout = renderStructuredResult('get_action_log', fixture, options, context).stdout.join('\n');
  expect(actionLogHeaderColumns(stdout)).toContain('Fuel');
  expect(actionLogCell(stdout, 'Marlowe', 'Fuel')).toBe('12');
});

test('keeps Pilot and Fuel columns on mixed action-log pages', () => {
  const fixture = structuredClone(actionLogFactionRefuelFixture);
  const mixed = {
    ...fixture,
    entries: [
      fixture.entries[0],
      {
        id: 1,
        created_at: '2026-05-23T15:04:05.000Z',
        summary: 'Completed basic iron smelting.',
        category: 'crafting',
        event_type: 'crafting.completed',
        data: {
          job_id: 'job-craft-1',
          mode: 'craft',
          storage: 'faction',
        },
      },
    ],
  };
  const stdout = renderStructuredResult('get_action_log', mixed, options, context).stdout.join('\n');
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).toContain('Pilot');
  expect(columns).toContain('Fuel');
  expect(actionLogCell(stdout, 'crafting.completed', 'Pilot')?.trim()).toBe('');
  expect(actionLogCell(stdout, 'crafting.completed', 'Fuel')?.trim()).toBe('');
});

test('renders combat.pirate_destroyed credits from action-log data', () => {
  const stdout = renderActionLog(structuredClone(actionLogPirateDestroyedFixture));
  expect(actionLogHeaderColumns(stdout)).toEqual(['ID', 'Timestamp', 'Summary', 'Category', 'Event', 'Credits']);
  expect(actionLogCell(stdout, 'Corsair', 'Credits')).toBe('1,500cr');
  expect(actionLogCell(stdout, 'Skiff', 'Credits')).toBe('0cr');
});

test('omits Credits when combat.pirate_destroyed data has no credits_earned', () => {
  const fixture = structuredClone(actionLogPirateDestroyedFixture);
  for (const entry of fixture.entries) {
    delete (entry.data as { credits_earned?: unknown }).credits_earned;
  }
  const deleted = renderActionLog(fixture);
  expect(actionLogHeaderColumns(deleted)).not.toContain('Credits');
  expect(actionLogCell(deleted, 'Corsair', 'Event')).toBe('combat.pirate_destroyed');

  const noData = renderActionLog(actionLogPage([pirateEntry(undefined)], 'combat'));
  expect(actionLogHeaderColumns(noData)).not.toContain('Credits');
  expect(actionLogCell(noData, 'Corsair', 'Event')).toBe('combat.pirate_destroyed');
});

test('renders Credits 0 when combat.pirate_destroyed data has credits_earned zero', () => {
  const zero = renderActionLog(actionLogPage([pirateEntry({ credits_earned: 0 })], 'combat'));
  expect(actionLogHeaderColumns(zero)).toContain('Credits');
  expect(actionLogCell(zero, 'Corsair', 'Credits')).toBe('0cr');

  const zeroBigint = renderActionLog(actionLogPage([pirateEntry({ credits_earned: 0n })], 'combat'));
  expect(actionLogHeaderColumns(zeroBigint)).toContain('Credits');
  expect(actionLogCell(zeroBigint, 'Corsair', 'Credits')).toBe('0cr');
});

test('keeps Credits on a mixed action-log page with faction.refuel', () => {
  const pirate = structuredClone(actionLogPirateDestroyedFixture);
  const refuel = structuredClone(actionLogFactionRefuelFixture);
  const corsair = pirate.entries[0];
  const marlowe = refuel.entries[0];
  if (!corsair || !marlowe) throw new Error('expected pirate and refuel rows');
  const stdout = renderActionLog(actionLogPage([corsair, marlowe], 'combat'));
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).toContain('Credits');
  expect(columns).toContain('Pilot');
  expect(columns).toContain('Base');
  expect(columns).toContain('Fuel');
  expect(actionLogCell(stdout, 'Corsair', 'Pilot')).toBe('');
  expect(actionLogCell(stdout, 'Corsair', 'Base')).toBe('');
  expect(actionLogCell(stdout, 'Corsair', 'Fuel')).toBe('');
  expect(actionLogCell(stdout, 'Marlowe', 'Credits')).toBe('');
  expect(actionLogCell(stdout, 'Marlowe', 'Fuel')).toBe('120');
  expect(actionLogCell(stdout, 'Corsair', 'Credits')).toBe('1,500cr');
});

test('does not lift credits_earned off a non-pirate event', () => {
  const stdout = renderActionLog(
    actionLogPage(
      [
        {
          id: 410,
          created_at: '2026-09-23T12:20:00.000Z',
          summary: 'Crafted a plate.',
          category: 'crafting',
          event_type: 'crafting.completed',
          data: { credits_earned: 1500 },
        },
      ],
      'crafting',
    ),
  );
  expect(actionLogHeaderColumns(stdout)).not.toContain('Credits');
  expect(actionLogCell(stdout, 'crafting.completed', 'Event')).toBe('crafting.completed');
  expect(stdout).not.toContain('1,500cr');
});

test('prints freight action-log receipts without a credits or party column', () => {
  const freight = [
    ['shipping.posted', 'Posted shipment for 400 credits.'],
    ['shipping.payout', 'Carrier paid 250 credits.'],
    ['shipping.refund', 'Escrow refunded 400 credits to the shipper.'],
    ['shipping.debt_paid', 'Paid freight debt of 80 credits.'],
  ] as const;
  const entries: Array<Record<string, unknown>> = freight.map(([eventType, summary], index) => ({
    id: 730 + index,
    created_at: '2026-11-21T12:00:00.000Z',
    summary,
    category: 'trading',
    event_type: eventType,
    data: {
      credits: 400,
      credits_earned: 1500,
      contract_id: 'contract-freight-9',
      package_id: 'package-freight-9',
      shipper: 'shipper-ada',
      carrier: 'carrier-bob',
    },
  }));
  entries.push({
    id: 734,
    created_at: '2026-11-21T12:05:00.000Z',
    summary: 'Destroyed pirate Corsair.',
    category: 'combat',
    event_type: 'combat.pirate_destroyed',
    data: {
      credits: 400,
      credits_earned: 1500,
      contract_id: 'contract-freight-9',
      package_id: 'package-freight-9',
      shipper: 'shipper-ada',
      carrier: 'carrier-bob',
    },
  });
  const stdout = renderActionLog(actionLogPage(entries, 'trading'));
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).toContain('Credits');
  expect(columns).not.toContain('Contract');
  expect(columns).not.toContain('Package');
  expect(columns).not.toContain('Party');
  expect(columns).not.toContain('Shipper');
  expect(columns).not.toContain('Carrier');
  for (const [eventType, summary] of freight) {
    expect(actionLogCell(stdout, summary, 'Event')).toBe(eventType);
    expect(actionLogCell(stdout, summary, 'Summary')).toBe(summary);
    expect(actionLogCell(stdout, summary, 'Credits')).toBe('');
  }
  expect(actionLogCell(stdout, 'Destroyed pirate Corsair.', 'Credits')).toBe('1,500cr');
  expect(stdout).toContain('Posted shipment for 400 credits.');
  expect(stdout).toContain('Carrier paid 250 credits.');
  expect(stdout).toContain('Escrow refunded 400 credits to the shipper.');
  expect(stdout).toContain('Paid freight debt of 80 credits.');
  expect(stdout).not.toContain('400cr');
  expect(stdout).not.toContain('contract-freight-9');
  expect(stdout).not.toContain('package-freight-9');
  expect(stdout).not.toContain('shipper-ada');
  expect(stdout).not.toContain('carrier-bob');
});

test('does not treat a prefix, different case, data event_type, or losing type as pirate_destroyed', () => {
  const rejected = [
    { event_type: 'combat.pirate_destroyed.extra' },
    { event_type: 'COMBAT.PIRATE_DESTROYED' },
    {
      event_type: 'crafting.completed',
      data: { event_type: 'combat.pirate_destroyed', credits_earned: 1500 },
    },
    {
      event_type: 'crafting.completed',
      type: 'combat.pirate_destroyed',
      data: { credits_earned: 1500 },
    },
  ];
  for (const extra of rejected) {
    const stdout = renderActionLog(actionLogPage([pirateEntry({ credits_earned: 1500 }, extra)], 'combat'));
    expect(actionLogHeaderColumns(stdout), JSON.stringify(extra)).not.toContain('Credits');
    expect(stdout, JSON.stringify(extra)).not.toContain('1,500cr');
  }
});

test('lifts pirate credits from type when event_type is absent', () => {
  const stdout = renderActionLog(
    actionLogPage(
      [
        {
          id: 511,
          created_at: '2026-09-24T16:10:00.000Z',
          summary: 'Typed pirate.',
          category: 'combat',
          type: 'combat.pirate_destroyed',
          data: { credits_earned: 1500 },
        },
      ],
      'combat',
    ),
  );
  expect(actionLogCell(stdout, 'Typed pirate.', 'Event')).toBe('combat.pirate_destroyed');
  expect(actionLogCell(stdout, 'Typed pirate.', 'Credits')).toBe('1,500cr');
});

test('prefers entry-level credits_earned over data.credits_earned', () => {
  const stdout = renderActionLog(
    actionLogPage([pirateEntry({ credits_earned: 99 }, { credits_earned: 10 })], 'combat'),
  );
  expect(actionLogCell(stdout, 'Corsair', 'Credits')).toBe('10cr');
  expect(stdout).not.toContain('99');
});

test('does not fall through a whitespace entry credits_earned to data', () => {
  const stdout = renderActionLog(
    actionLogPage([pirateEntry({ credits_earned: 1500 }, { credits_earned: '   ' })], 'combat'),
  );
  expect(actionLogHeaderColumns(stdout)).not.toContain('Credits');
  expect(stdout).not.toContain('1,500cr');
});

test('formats out-of-range bigint credits_earned without rounding', () => {
  const stdout = renderActionLog(actionLogPage([pirateEntry({ credits_earned: 9007199254740993n })], 'combat'));
  const cell = actionLogCell(stdout, 'Corsair', 'Credits');
  expect(cell).toBe(`${(9007199254740993n).toLocaleString()}cr`);
  expect(cell?.replace(/\D/g, '')).toContain('9007199254740993');
  expect(cell).not.toContain('9007199254740992');
});

test('formats digit-string credits_earned without rounding', () => {
  const cases: Array<{ raw: unknown; expected: string; digits?: string }> = [
    {
      raw: '9007199254740993',
      expected: `${BigInt('9007199254740993').toLocaleString()}cr`,
      digits: '9007199254740993',
    },
    { raw: '0', expected: '0cr' },
    { raw: '+1500', expected: '1,500cr' },
    { raw: '007', expected: '7cr' },
    { raw: '-1500', expected: `${BigInt('-1500').toLocaleString()}cr` },
    { raw: '000', expected: '0cr' },
    { raw: '-0', expected: '0cr' },
    { raw: '+0', expected: '0cr' },
    { raw: '  1500  ', expected: '1,500cr' },
    { raw: -1500, expected: '-1,500cr' },
  ];
  for (const { raw, expected, digits } of cases) {
    const stdout = renderActionLog(actionLogPage([pirateEntry({ credits_earned: raw })], 'combat'));
    const cell = actionLogCell(stdout, 'Corsair', 'Credits');
    expect(cell, String(raw)).toBe(expected);
    if (digits) expect(cell?.replace(/\D/g, '')).toContain(digits);
    expect(cell).not.toContain('9007199254740992');
  }
});

test('does not format non-integer credits_earned as credits', () => {
  const badValues: unknown[] = [
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    true,
    false,
    'nope',
    '1e3',
    Number('9007199254740993'),
    null,
    { amount: 1 },
  ];
  for (const value of badValues) {
    const stdout = renderActionLog(actionLogPage([pirateEntry({ credits_earned: value })], 'combat'));
    expect(actionLogHeaderColumns(stdout), String(value)).not.toContain('Credits');
    expect(actionLogCell(stdout, 'Corsair', 'Event')).toBe('combat.pirate_destroyed');
    expect(stdout).not.toContain('1.5');
    expect(stdout).not.toContain('1,000cr');
    expect(stdout).not.toContain('9007199254740992');
    expect(stdout).not.toContain('NaN');
    expect(stdout).not.toContain('[object Object]');
  }
});

test('does not parse credits out of the summary', () => {
  const summaryOnly = renderActionLog(
    actionLogPage([pirateEntry(undefined, { summary: 'Paid 9999 credits.' })], 'combat'),
  );
  expect(actionLogHeaderColumns(summaryOnly)).not.toContain('Credits');
  expect(summaryOnly).toContain('Paid 9999 credits.');
  expect(summaryOnly).not.toContain('9,999');

  const withField = renderActionLog(
    actionLogPage(
      [
        pirateEntry(undefined, { summary: 'Paid 9999 credits.', id: 501 }),
        pirateEntry({ credits_earned: 1500 }, { summary: 'Bounty was 100.', id: 502 }),
      ],
      'combat',
    ),
  );
  expect(withField).toContain('Paid 9999 credits.');
  expect(withField).toContain('Bounty was 100.');
  expect(actionLogCell(withField, 'Paid 9999 credits.', 'Credits')).toBe('');
  expect(actionLogCell(withField, 'Bounty was 100.', 'Credits')).toBe('1,500cr');
  expect(withField).not.toContain('9,999');
  expect(withField).not.toContain('100cr');
});

test('inserts Credits after Shortfall and before Base', () => {
  const stdout = renderActionLog(
    actionLogPage([
      {
        id: 201,
        created_at: '2026-09-03T10:00:00.000Z',
        summary: 'Hired 4 crew and 2 marines at Earth Station.',
        category: 'ship',
        event_type: 'ship.recruit_personnel',
        data: { cost: 900, base_name: 'Earth Station' },
      },
      claimEntry({ station_paid: 8000, shortfall: 0 }, { id: 402 }),
      pirateEntry({ credits_earned: 1500 }, { id: 503 }),
    ]),
  );
  expectHeaderColumnsInOrder(actionLogHeader(stdout), ['Cost', 'Station paid', 'Shortfall', 'Credits', 'Base']);
  const columns = actionLogHeaderColumns(stdout);
  const cost = columns.indexOf('Cost');
  expect(columns.slice(cost, cost + 5)).toEqual(['Cost', 'Station paid', 'Shortfall', 'Credits', 'Base']);
});

test('renders crafting.queued escrow and crafting completed and cancelled refunds from action-log data', () => {
  const stdout = renderActionLog(
    actionLogPage(
      [
        craftingLogEntry(
          'crafting.queued',
          { escrow_credits: 1500, job_id: 'job-1', mode: 'craft', runs: 2 },
          { id: 941 },
        ),
        craftingLogEntry(
          'crafting.completed',
          { refunded_credits: 0, job_id: 'job-1' },
          { id: 942, summary: 'Craft finished.' },
        ),
        craftingLogEntry(
          'crafting.cancelled',
          { escrow_credits: 1500, refunded_credits: 40, labor: 123456, fee: 654321 },
          {
            id: 943,
            summary: 'Craft cancelled.',
          },
        ),
      ],
      'crafting',
    ),
  );
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).toContain('Escrow');
  expect(columns).toContain('Refunded');
  expect(columns).not.toContain('Credits');
  expect(columns).not.toContain('Labor');
  expect(columns).not.toContain('Fee');
  expect(actionLogCell(stdout, 'Faction craft receipt.', 'Event')).toBe('crafting.queued');
  expect(actionLogCell(stdout, 'Faction craft receipt.', 'Escrow')).toBe('1,500cr');
  expect(actionLogCell(stdout, 'Faction craft receipt.', 'Refunded')).toBe('');
  expect(actionLogCell(stdout, 'Craft finished.', 'Event')).toBe('crafting.completed');
  expect(actionLogCell(stdout, 'Craft finished.', 'Escrow')).toBe('');
  expect(actionLogCell(stdout, 'Craft finished.', 'Refunded')).toBe('0cr');
  expect(actionLogCell(stdout, 'Craft cancelled.', 'Event')).toBe('crafting.cancelled');
  expect(actionLogCell(stdout, 'Craft cancelled.', 'Escrow')).toBe('');
  expect(actionLogCell(stdout, 'Craft cancelled.', 'Refunded')).toBe('40cr');
  expect(stdout).not.toContain('123456');
  expect(stdout).not.toContain('123,456');
  expect(stdout).not.toContain('654321');
  expect(stdout).not.toContain('654,321');
});

test('omits Escrow and Refunded when the crafting receipt omits those keys', () => {
  const queued = renderActionLog(actionLogPage([craftingLogEntry('crafting.queued', {})], 'crafting'));
  expect(actionLogHeaderColumns(queued)).not.toContain('Escrow');
  expect(actionLogHeaderColumns(queued)).not.toContain('Refunded');
  expect(actionLogCell(queued, 'Faction craft receipt.', 'Event')).toBe('crafting.queued');

  const noData = renderActionLog(actionLogPage([craftingLogEntry('crafting.queued', undefined)], 'crafting'));
  expect(actionLogHeaderColumns(noData)).not.toContain('Escrow');

  const completed = renderActionLog(actionLogPage([craftingLogEntry('crafting.completed', undefined)], 'crafting'));
  expect(actionLogHeaderColumns(completed)).not.toContain('Refunded');
  expect(actionLogHeaderColumns(completed)).not.toContain('Escrow');
  expect(actionLogCell(completed, 'Faction craft receipt.', 'Event')).toBe('crafting.completed');

  const cancelled = renderActionLog(actionLogPage([craftingLogEntry('crafting.cancelled', undefined)], 'crafting'));
  expect(actionLogHeaderColumns(cancelled)).not.toContain('Escrow');
  expect(actionLogHeaderColumns(cancelled)).not.toContain('Refunded');
  expect(actionLogHeaderColumns(cancelled)).not.toContain('Credits');
});

test('renders Escrow and Refunded 0 for bigint and digit strings', () => {
  const cases: Array<{ eventType: string; key: string; column: string; raw: unknown; expected: string }> = [
    { eventType: 'crafting.queued', key: 'escrow_credits', column: 'Escrow', raw: 0, expected: '0cr' },
    { eventType: 'crafting.queued', key: 'escrow_credits', column: 'Escrow', raw: 0n, expected: '0cr' },
    { eventType: 'crafting.queued', key: 'escrow_credits', column: 'Escrow', raw: '0', expected: '0cr' },
    { eventType: 'crafting.queued', key: 'escrow_credits', column: 'Escrow', raw: '  1500  ', expected: '1,500cr' },
    {
      eventType: 'crafting.queued',
      key: 'escrow_credits',
      column: 'Escrow',
      raw: 9007199254740993n,
      expected: `${(9007199254740993n).toLocaleString()}cr`,
    },
    { eventType: 'crafting.completed', key: 'refunded_credits', column: 'Refunded', raw: 0, expected: '0cr' },
    { eventType: 'crafting.completed', key: 'refunded_credits', column: 'Refunded', raw: 0n, expected: '0cr' },
    { eventType: 'crafting.completed', key: 'refunded_credits', column: 'Refunded', raw: '+1500', expected: '1,500cr' },
  ];
  for (const { eventType, key, column, raw, expected } of cases) {
    const stdout = renderActionLog(actionLogPage([craftingLogEntry(eventType, { [key]: raw })], 'crafting'));
    expect(actionLogCell(stdout, 'Faction craft receipt.', column), `${eventType} ${String(raw)}`).toBe(expected);
    expect(stdout).not.toContain('9007199254740992');
  }
});

test('leaves a blank Escrow or Refunded cell for a boolean, a non-digit string, or a non-integer', () => {
  const badValues: unknown[] = [true, false, 'nope', '1e3', 1.5, Number.NaN, Number.POSITIVE_INFINITY];
  for (const value of badValues) {
    const queued = renderActionLog(
      actionLogPage([craftingLogEntry('crafting.queued', { escrow_credits: value })], 'crafting'),
    );
    expect(actionLogHeaderColumns(queued), `queued ${String(value)}`).not.toContain('Escrow');
    expect(queued).not.toContain('1.5');
    expect(queued).not.toContain('1,000cr');
    expect(queued).not.toContain('NaN');

    const completed = renderActionLog(
      actionLogPage([craftingLogEntry('crafting.completed', { refunded_credits: value })], 'crafting'),
    );
    expect(actionLogHeaderColumns(completed), `completed ${String(value)}`).not.toContain('Refunded');
    expect(completed).not.toContain('1.5');
    expect(completed).not.toContain('NaN');
  }

  const mixed = renderActionLog(
    actionLogPage(
      [
        craftingLogEntry('crafting.queued', { escrow_credits: 1500 }, { id: 941 }),
        craftingLogEntry('crafting.queued', { escrow_credits: true }, { id: 944, summary: 'Bad escrow.' }),
        craftingLogEntry('crafting.completed', { refunded_credits: 20 }, { id: 942, summary: 'Craft finished.' }),
        craftingLogEntry('crafting.completed', { refunded_credits: 'nope' }, { id: 945, summary: 'Bad refund.' }),
      ],
      'crafting',
    ),
  );
  expect(actionLogCell(mixed, 'Faction craft receipt.', 'Escrow')).toBe('1,500cr');
  expect(actionLogCell(mixed, 'Bad escrow.', 'Escrow')).toBe('');
  expect(actionLogCell(mixed, 'Craft finished.', 'Refunded')).toBe('20cr');
  expect(actionLogCell(mixed, 'Bad refund.', 'Refunded')).toBe('');
  expect(mixed).not.toContain('true');
  expect(mixed).not.toContain('nope');
});

test('does not lift crafting treasury amounts off the wrong event or out of the summary', () => {
  const other = renderActionLog(
    actionLogPage(
      [
        craftingLogEntry(
          'crafting.completed',
          { escrow_credits: 1500, credits_earned: 80, labor: 123456, fee: 654321 },
          { id: 942 },
        ),
        craftingLogEntry(
          'crafting.queued',
          { refunded_credits: 40, credits_earned: 80 },
          { id: 946, summary: 'Queued only.' },
        ),
        pirateEntry({ credits_earned: 1500, escrow_credits: 30, refunded_credits: 30 }, { id: 948 }),
      ],
      'crafting',
    ),
  );
  const columns = actionLogHeaderColumns(other);
  expect(columns).toContain('Credits');
  expect(columns).not.toContain('Escrow');
  expect(columns).not.toContain('Refunded');
  expect(columns).not.toContain('Labor');
  expect(columns).not.toContain('Fee');
  expect(actionLogCell(other, 'Destroyed pirate Corsair.', 'Credits')).toBe('1,500cr');
  expect(other).not.toContain('9,999');
  expect(other).not.toContain('30cr');
  expect(other).not.toContain('40cr');
  expect(other).not.toContain('80');
  expect(other).not.toContain('123456');
  expect(other).not.toContain('123,456');
  expect(other).not.toContain('654321');
  expect(other).not.toContain('654,321');

  const summaryOnly = renderActionLog(
    actionLogPage(
      [
        craftingLogEntry('crafting.queued', undefined, { summary: 'Took 9999 escrow credits from the treasury.' }),
        craftingLogEntry('crafting.completed', undefined, { id: 949, summary: 'Refunded 8888 credits.' }),
      ],
      'crafting',
    ),
  );
  expect(actionLogHeaderColumns(summaryOnly)).not.toContain('Escrow');
  expect(actionLogHeaderColumns(summaryOnly)).not.toContain('Refunded');
  expect(summaryOnly).toContain('Took 9999 escrow credits from the treasury.');
  expect(summaryOnly).toContain('Refunded 8888 credits.');
  expect(summaryOnly).not.toContain('9,999');
  expect(summaryOnly).not.toContain('8,888');
});

test('renders Refunded on crafting.cancelled and trading.escrow_refunded, including 0', () => {
  const stdout = renderActionLog(
    actionLogPage([
      craftingLogEntry(
        'crafting.cancelled',
        { refunded_credits: 0, escrow_credits: 1500 },
        { id: 943, summary: 'Craft cancelled.' },
      ),
      craftingLogEntry('crafting.cancelled', {}, { id: 944, summary: 'Cancel omitted.' }),
      {
        id: 947,
        created_at: '2026-11-24T12:10:00.000Z',
        summary: 'Escrow refunded.',
        category: 'trading',
        event_type: 'trading.escrow_refunded',
        data: { refunded_credits: 9999, escrow_credits: 9999 },
      },
      {
        id: 952,
        created_at: '2026-11-24T12:11:00.000Z',
        summary: 'Zero refund.',
        category: 'trading',
        event_type: 'trading.escrow_refunded',
        data: { refunded_credits: 0 },
      },
      {
        id: 953,
        created_at: '2026-11-24T12:12:00.000Z',
        summary: 'Refund omitted.',
        category: 'trading',
        event_type: 'trading.escrow_refunded',
        data: { escrow_credits: 10 },
      },
      pirateEntry({ refunded_credits: 30, escrow_credits: 30 }, { id: 948 }),
      craftingLogEntry(
        'crafting.queued',
        { refunded_credits: 40, escrow_credits: 10 },
        { id: 941, summary: 'Queued only.' },
      ),
    ]),
  );
  expect(actionLogHeaderColumns(stdout)).toContain('Refunded');
  expect(actionLogHeaderColumns(stdout)).toContain('Escrow');
  expect(actionLogCell(stdout, 'Craft cancelled.', 'Refunded')).toBe('0cr');
  expect(actionLogCell(stdout, 'Craft cancelled.', 'Escrow')).toBe('');
  expect(actionLogCell(stdout, 'Cancel omitted.', 'Refunded')).toBe('');
  expect(actionLogCell(stdout, 'Escrow refunded.', 'Refunded')).toBe('9,999cr');
  expect(actionLogCell(stdout, 'Escrow refunded.', 'Escrow')).toBe('');
  expect(actionLogCell(stdout, 'Zero refund.', 'Refunded')).toBe('0cr');
  expect(actionLogCell(stdout, 'Refund omitted.', 'Refunded')).toBe('');
  expect(actionLogCell(stdout, 'Destroyed pirate Corsair.', 'Refunded')).toBe('');
  expect(actionLogCell(stdout, 'Queued only.', 'Refunded')).toBe('');
  expect(actionLogCell(stdout, 'Queued only.', 'Escrow')).toBe('10cr');
  expect(stdout).not.toContain('40cr');
  expect(stdout).not.toContain('30cr');
  expect(stdout).not.toContain('1,500cr');

  const omittedTrade = renderActionLog(
    actionLogPage([
      {
        id: 954,
        created_at: '2026-11-24T12:14:00.000Z',
        summary: 'Trade omitted.',
        category: 'trading',
        event_type: 'trading.escrow_refunded',
      },
    ]),
  );
  expect(actionLogHeaderColumns(omittedTrade)).not.toContain('Refunded');
  expect(actionLogHeaderColumns(omittedTrade)).not.toContain('Escrow');

  const otherEvents = [
    'crafting.cancelled.extra',
    'CRAFTING.CANCELLED',
    'trading.escrow_refunded.extra',
    'shipping.refund',
  ];
  for (const eventType of otherEvents) {
    const missed = renderActionLog(
      actionLogPage([
        {
          id: 960,
          created_at: '2026-11-24T12:13:00.000Z',
          summary: 'Near miss.',
          category: 'trading',
          event_type: eventType,
          data: { refunded_credits: 77, escrow_credits: 77 },
        },
      ]),
    );
    expect(actionLogHeaderColumns(missed), eventType).not.toContain('Refunded');
    expect(actionLogHeaderColumns(missed), eventType).not.toContain('Escrow');
    expect(missed, eventType).not.toContain('77');
  }
});

test('prefers entry-level crafting treasury amounts and does not treat a near event type as a match', () => {
  const entryWins = renderActionLog(
    actionLogPage([craftingLogEntry('crafting.queued', { escrow_credits: 99 }, { escrow_credits: 10 })], 'crafting'),
  );
  expect(actionLogCell(entryWins, 'Faction craft receipt.', 'Escrow')).toBe('10cr');
  expect(entryWins).not.toContain('99');

  const refundWins = renderActionLog(
    actionLogPage(
      [craftingLogEntry('crafting.completed', { refunded_credits: 99 }, { refunded_credits: 0 })],
      'crafting',
    ),
  );
  expect(actionLogCell(refundWins, 'Faction craft receipt.', 'Refunded')).toBe('0cr');
  expect(refundWins).not.toContain('99');

  const whitespace = renderActionLog(
    actionLogPage(
      [craftingLogEntry('crafting.queued', { escrow_credits: 1500 }, { escrow_credits: '   ' })],
      'crafting',
    ),
  );
  expect(actionLogHeaderColumns(whitespace)).not.toContain('Escrow');
  expect(whitespace).not.toContain('1,500cr');

  const nullFallsThrough = renderActionLog(
    actionLogPage(
      [craftingLogEntry('crafting.completed', { refunded_credits: 20 }, { refunded_credits: null })],
      'crafting',
    ),
  );
  expect(actionLogCell(nullFallsThrough, 'Faction craft receipt.', 'Refunded')).toBe('20cr');

  const rejected = [
    { event_type: 'crafting.queued.extra' },
    { event_type: 'CRAFTING.QUEUED' },
    {
      event_type: 'crafting.completed',
      data: { event_type: 'crafting.queued', escrow_credits: 1500 },
    },
    {
      event_type: 'crafting.completed',
      type: 'crafting.queued',
      data: { escrow_credits: 1500 },
    },
  ];
  for (const extra of rejected) {
    const stdout = renderActionLog(
      actionLogPage([craftingLogEntry('crafting.queued', { escrow_credits: 1500 }, extra)], 'crafting'),
    );
    expect(actionLogHeaderColumns(stdout), JSON.stringify(extra)).not.toContain('Escrow');
    expect(stdout, JSON.stringify(extra)).not.toContain('1,500cr');
  }

  const typed = renderActionLog(
    actionLogPage(
      [
        {
          id: 950,
          created_at: '2026-11-24T12:20:00.000Z',
          summary: 'Typed queue.',
          category: 'crafting',
          type: 'crafting.queued',
          data: { escrow_credits: 1500 },
        },
        {
          id: 951,
          created_at: '2026-11-24T12:21:00.000Z',
          summary: 'Typed finish.',
          category: 'crafting',
          type: 'crafting.completed',
          data: { refunded_credits: 4 },
        },
      ],
      'crafting',
    ),
  );
  expect(actionLogCell(typed, 'Typed queue.', 'Event')).toBe('crafting.queued');
  expect(actionLogCell(typed, 'Typed queue.', 'Escrow')).toBe('1,500cr');
  expect(actionLogCell(typed, 'Typed finish.', 'Event')).toBe('crafting.completed');
  expect(actionLogCell(typed, 'Typed finish.', 'Refunded')).toBe('4cr');
});

test('inserts Escrow and Refunded after Credits', () => {
  const stdout = renderActionLog(
    actionLogPage([
      pirateEntry({ credits_earned: 1500 }, { id: 503 }),
      craftingLogEntry('crafting.queued', { escrow_credits: 10 }, { id: 941 }),
      craftingLogEntry('crafting.completed', { refunded_credits: 2 }, { id: 942, summary: 'Craft finished.' }),
      rentEntry('other.rent_warning', { credits_owed: 5 }, { id: 601 }),
    ]),
  );
  expectHeaderColumnsInOrder(actionLogHeader(stdout), ['Credits', 'Escrow', 'Refunded', 'Owed']);
});

const rentCounters = {
  credits_owed: 12000,
  missed_cycles: 3,
  grace_cycles: 260,
  facilities_behind: 2,
};

test('lifts missed-rent counters for other.rent_warning and faction.rent_warning', () => {
  const stdout = renderActionLog(
    actionLogPage([
      rentEntry('other.rent_warning', {
        base_id: 'earth_station',
        base_name: 'Earth Station',
        credits_owed: 12000,
        missed_cycles: 3,
        grace_cycles: 260,
        facilities_behind: 2,
        message: 'DETAIL_MESSAGE_TOKEN',
        faction_id: 'fac_personal_should_not_print',
      }),
      rentEntry(
        'faction.rent_warning',
        {
          base_id: 'haven_exchange',
          credits_owed: 45000,
          missed_cycles: 8,
          grace_cycles: 260,
          facilities_behind: 4,
          faction_id: 'fac_wardens_token',
          message: 'FACTION_MESSAGE_TOKEN',
        },
        { id: 602 },
      ),
    ]),
  );
  expectHeaderColumnsInOrder(actionLogHeader(stdout), ['Owed', 'Missed', 'Grace', 'Facilities', 'Base']);
  const columns = actionLogHeaderColumns(stdout);
  const owed = columns.indexOf('Owed');
  expect(columns.slice(owed, owed + 5)).toEqual(['Owed', 'Missed', 'Grace', 'Facilities', 'Base']);
  expect(columns).not.toContain('Fuel');
  expect(actionLogCell(stdout, 'other.rent_warning', 'Owed')).toBe('12,000cr');
  expect(actionLogCell(stdout, 'other.rent_warning', 'Missed')).toBe('3');
  expect(actionLogCell(stdout, 'other.rent_warning', 'Grace')).toBe('260');
  expect(actionLogCell(stdout, 'other.rent_warning', 'Facilities')).toBe('2');
  expect(actionLogCell(stdout, 'other.rent_warning', 'Base')).toBe('Earth Station');
  expect(actionLogCell(stdout, 'faction.rent_warning', 'Owed')).toBe('45,000cr');
  expect(actionLogCell(stdout, 'faction.rent_warning', 'Missed')).toBe('8');
  expect(actionLogCell(stdout, 'faction.rent_warning', 'Grace')).toBe('260');
  expect(actionLogCell(stdout, 'faction.rent_warning', 'Facilities')).toBe('4');
  expect(actionLogCell(stdout, 'faction.rent_warning', 'Base')).toBe('haven_exchange');
  expect(stdout.match(/Rent overdue at Earth Station\./g)?.length).toBe(2);
  expect(stdout).not.toContain('DETAIL_MESSAGE_TOKEN');
  expect(stdout).not.toContain('FACTION_MESSAGE_TOKEN');
  expect(stdout).not.toContain('fac_wardens_token');
  expect(stdout).not.toContain('fac_personal_should_not_print');
});

test('does not lift rent counters off a non-rent event', () => {
  const stdout = renderActionLog(
    actionLogPage(
      [
        rentEntry('crafting.completed', {
          credits_owed: 12000,
          missed_cycles: 3,
          grace_cycles: 260,
          facilities_behind: 2,
        }),
      ],
      'crafting',
    ),
  );
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).not.toContain('Owed');
  expect(columns).not.toContain('Missed');
  expect(columns).not.toContain('Grace');
  expect(columns).not.toContain('Facilities');
  expect(stdout).not.toContain('12,000cr');
  expect(actionLogCell(stdout, 'crafting.completed', 'Event')).toBe('crafting.completed');
});

test('does not treat a prefix, different case, data event_type, or losing type as a rent warning', () => {
  const rejected = [
    rentEntry('other.rent_warning.extra', rentCounters),
    rentEntry('OTHER.RENT_WARNING', rentCounters),
    rentEntry('faction.rent_warning.extra', rentCounters),
    rentEntry('FACTION.RENT_WARNING', rentCounters),
    rentEntry('other.rent_warning', rentCounters, {
      event_type: 'crafting.completed',
      data: { event_type: 'other.rent_warning', ...rentCounters },
    }),
    rentEntry('faction.rent_warning', rentCounters, {
      event_type: 'crafting.completed',
      type: 'faction.rent_warning',
    }),
  ];
  for (const entry of rejected) {
    const stdout = renderActionLog(actionLogPage([entry]));
    const columns = actionLogHeaderColumns(stdout);
    expect(columns, JSON.stringify(entry.event_type)).not.toContain('Owed');
    expect(columns, JSON.stringify(entry.event_type)).not.toContain('Missed');
    expect(columns, JSON.stringify(entry.event_type)).not.toContain('Grace');
    expect(columns, JSON.stringify(entry.event_type)).not.toContain('Facilities');
    expect(stdout, JSON.stringify(entry.event_type)).not.toContain('12,000cr');
  }
});

test('lifts rent warnings from type when event_type is absent', () => {
  for (const eventType of ['other.rent_warning', 'faction.rent_warning'] as const) {
    const entry = rentEntry(eventType, {
      credits_owed: 12000,
      missed_cycles: 1,
      grace_cycles: 260,
      facilities_behind: 1,
    });
    delete entry.event_type;
    entry.type = eventType;
    const stdout = renderActionLog(actionLogPage([entry]));
    expect(actionLogCell(stdout, eventType, 'Event')).toBe(eventType);
    expect(actionLogCell(stdout, eventType, 'Owed')).toBe('12,000cr');
  }
});

test('lifts a trimmed rent-warning event type', () => {
  const stdout = renderActionLog(actionLogPage([rentEntry(' other.rent_warning ', { credits_owed: 5 })]));
  expect(actionLogCell(stdout, 'other.rent_warning', 'Owed')).toBe('5cr');
});

test('prints zero rent-warning counters', () => {
  const zeros = renderActionLog(
    actionLogPage([
      rentEntry('other.rent_warning', {
        credits_owed: 0,
        missed_cycles: 0,
        grace_cycles: 0,
        facilities_behind: 0,
      }),
    ]),
  );
  const columns = actionLogHeaderColumns(zeros);
  expect(columns).toContain('Owed');
  expect(columns).toContain('Missed');
  expect(columns).toContain('Grace');
  expect(columns).toContain('Facilities');
  expect(actionLogCell(zeros, 'other.rent_warning', 'Owed')).toBe('0cr');
  expect(actionLogCell(zeros, 'other.rent_warning', 'Missed')).toBe('0');
  expect(actionLogCell(zeros, 'other.rent_warning', 'Grace')).toBe('0');
  expect(actionLogCell(zeros, 'other.rent_warning', 'Facilities')).toBe('0');

  const zeroBigint = renderActionLog(
    actionLogPage([
      rentEntry('other.rent_warning', {
        credits_owed: 0n,
        missed_cycles: 0,
        grace_cycles: 0,
        facilities_behind: 0n,
      }),
    ]),
  );
  expect(actionLogCell(zeroBigint, 'other.rent_warning', 'Owed')).toBe('0cr');
  expect(actionLogCell(zeroBigint, 'other.rent_warning', 'Missed')).toBe('0');
  expect(actionLogCell(zeroBigint, 'other.rent_warning', 'Grace')).toBe('0');
  expect(actionLogCell(zeroBigint, 'other.rent_warning', 'Facilities')).toBe('0');
});

test('omits rent-warning columns when their keys are missing', () => {
  const bare = renderActionLog(actionLogPage([rentEntry('other.rent_warning', {})]));
  const bareColumns = actionLogHeaderColumns(bare);
  expect(actionLogCell(bare, 'other.rent_warning', 'Event')).toBe('other.rent_warning');
  expect(bareColumns).not.toContain('Owed');
  expect(bareColumns).not.toContain('Missed');
  expect(bareColumns).not.toContain('Grace');
  expect(bareColumns).not.toContain('Facilities');

  const owedOnly = renderActionLog(actionLogPage([rentEntry('other.rent_warning', { credits_owed: 0 })]));
  const owedColumns = actionLogHeaderColumns(owedOnly);
  expect(actionLogCell(owedOnly, 'other.rent_warning', 'Owed')).toBe('0cr');
  expect(owedColumns).not.toContain('Missed');
  expect(owedColumns).not.toContain('Grace');
  expect(owedColumns).not.toContain('Facilities');

  const missedOnly = renderActionLog(actionLogPage([rentEntry('other.rent_warning', { missed_cycles: 3 })]));
  const missedColumns = actionLogHeaderColumns(missedOnly);
  expect(actionLogCell(missedOnly, 'other.rent_warning', 'Missed')).toBe('3');
  expect(missedColumns).not.toContain('Owed');
  expect(missedColumns).not.toContain('Grace');
  expect(missedColumns).not.toContain('Facilities');
});

test('prefers entry-level rent counters over data', () => {
  const stdout = renderActionLog(
    actionLogPage([rentEntry('other.rent_warning', { credits_owed: 99 }, { credits_owed: 10 })]),
  );
  expect(actionLogCell(stdout, 'other.rent_warning', 'Owed')).toBe('10cr');
  expect(stdout).not.toContain('99');

  const blocked = renderActionLog(
    actionLogPage([rentEntry('other.rent_warning', { credits_owed: 1500 }, { credits_owed: '   ' })]),
  );
  expect(actionLogHeaderColumns(blocked)).not.toContain('Owed');
  expect(blocked).not.toContain('1,500cr');
});

test('formats rent-warning int64 and digit strings with the shared integer policy', () => {
  const bigintOwed = renderActionLog(
    actionLogPage([rentEntry('other.rent_warning', { credits_owed: 9007199254740993n })]),
  );
  const owedCell = actionLogCell(bigintOwed, 'other.rent_warning', 'Owed');
  expect(owedCell).toBe(`${(9007199254740993n).toLocaleString()}cr`);
  expect(owedCell?.replace(/\D/g, '')).toContain('9007199254740993');
  expect(owedCell).not.toContain('9007199254740992');

  const stringOwed = renderActionLog(
    actionLogPage([rentEntry('faction.rent_warning', { credits_owed: '9007199254740993' })]),
  );
  const stringCell = actionLogCell(stringOwed, 'faction.rent_warning', 'Owed');
  expect(stringCell).toBe(`${BigInt('9007199254740993').toLocaleString()}cr`);
  expect(stringCell?.replace(/\D/g, '')).toContain('9007199254740993');
  expect(stringCell).not.toContain('9007199254740992');

  const cases: Array<{ raw: unknown; expected: string }> = [
    { raw: '0', expected: '0cr' },
    { raw: '+1500', expected: '1,500cr' },
    { raw: '007', expected: '7cr' },
    { raw: '-1500', expected: `${BigInt('-1500').toLocaleString()}cr` },
    { raw: '  1500  ', expected: '1,500cr' },
  ];
  for (const { raw, expected } of cases) {
    const stdout = renderActionLog(actionLogPage([rentEntry('other.rent_warning', { credits_owed: raw })]));
    expect(actionLogCell(stdout, 'other.rent_warning', 'Owed'), String(raw)).toBe(expected);
  }

  const missed = renderActionLog(
    actionLogPage([rentEntry('other.rent_warning', { missed_cycles: 9007199254740993n })]),
  );
  const missedCell = actionLogCell(missed, 'other.rent_warning', 'Missed');
  expect(missedCell).toBe(9007199254740993n.toLocaleString());
  expect(missedCell).not.toContain('cr');
  expect(missedCell?.replace(/\D/g, '')).toContain('9007199254740993');
  expect(missedCell).not.toContain('9007199254740992');
});

test('omits rent-warning cells for rejected scalars', () => {
  const badValues: unknown[] = [
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    true,
    false,
    'nope',
    '1e3',
    Number('9007199254740993'),
    { amount: 1 },
  ];
  for (const key of ['credits_owed', 'missed_cycles'] as const) {
    const header = key === 'credits_owed' ? 'Owed' : 'Missed';
    for (const value of badValues) {
      const label = `${key}=${String(value)}`;
      const stdout = renderActionLog(actionLogPage([rentEntry('other.rent_warning', { [key]: value })]));
      expect(actionLogHeaderColumns(stdout), label).not.toContain(header);
      expect(stdout, label).not.toContain('1.5');
      expect(stdout, label).not.toContain('NaN');
      expect(stdout, label).not.toContain('[object Object]');
      expect(stdout, label).not.toContain('9007199254740992');
    }
  }
});

test('does not parse rent counters out of the summary', () => {
  const summary = 'Owed 9999 credits, 7 cycles, 4 facilities.';
  const summaryOnly = renderActionLog(actionLogPage([rentEntry('other.rent_warning', undefined, { summary })]));
  const summaryColumns = actionLogHeaderColumns(summaryOnly);
  expect(summaryColumns).not.toContain('Owed');
  expect(summaryColumns).not.toContain('Missed');
  expect(summaryColumns).not.toContain('Grace');
  expect(summaryColumns).not.toContain('Facilities');
  expect(summaryOnly).toContain(summary);
  expect(summaryOnly).not.toContain('9,999');

  const withField = renderActionLog(
    actionLogPage([
      rentEntry('other.rent_warning', undefined, { summary, id: 601 }),
      rentEntry('other.rent_warning', { credits_owed: 1500 }, { summary: 'Rent warning with owed.', id: 602 }),
    ]),
  );
  expect(withField).toContain(summary);
  expect(withField).toContain('Rent warning with owed.');
  expect(actionLogCell(withField, summary, 'Owed')).toBe('');
  expect(actionLogCell(withField, 'Rent warning with owed.', 'Owed')).toBe('1,500cr');
  expect(actionLogHeaderColumns(withField)).not.toContain('Missed');
  expect(actionLogHeaderColumns(withField)).not.toContain('Grace');
  expect(actionLogHeaderColumns(withField)).not.toContain('Facilities');
  expect(withField).not.toContain('9,999');
});

test('keeps rent columns beside Credits on a mixed action-log page', () => {
  const refuel = structuredClone(actionLogFactionRefuelFixture);
  const marlowe = refuel.entries[0];
  if (!marlowe) throw new Error('expected refuel row');
  const stdout = renderActionLog(
    actionLogPage([
      pirateEntry({ credits_earned: 1500 }),
      marlowe,
      rentEntry('other.rent_warning', {
        base_id: 'earth_station',
        base_name: 'Earth Station',
        ...rentCounters,
      }),
    ]),
  );
  const columns = actionLogHeaderColumns(stdout);
  for (const header of ['Credits', 'Owed', 'Missed', 'Grace', 'Facilities', 'Pilot', 'Base', 'Fuel']) {
    expect(columns).toContain(header);
  }
  expectHeaderColumnsInOrder(actionLogHeader(stdout), ['Credits', 'Owed', 'Missed', 'Grace', 'Facilities', 'Base']);
  const credits = columns.indexOf('Credits');
  expect(columns.slice(credits, credits + 6)).toEqual(['Credits', 'Owed', 'Missed', 'Grace', 'Facilities', 'Base']);
  for (const header of ['Owed', 'Missed', 'Grace', 'Facilities', 'Pilot', 'Base', 'Fuel']) {
    expect(actionLogCell(stdout, 'Corsair', header)).toBe('');
  }
  expect(actionLogCell(stdout, 'Marlowe', 'Credits')).toBe('');
  expect(actionLogCell(stdout, 'Marlowe', 'Owed')).toBe('');
  expect(actionLogCell(stdout, 'Rent overdue', 'Credits')).toBe('');
  expect(actionLogCell(stdout, 'Rent overdue', 'Pilot')).toBe('');
  expect(actionLogCell(stdout, 'Rent overdue', 'Fuel')).toBe('');
  expect(actionLogCell(stdout, 'Rent overdue', 'Owed')).toBe('12,000cr');
});

test('keeps rent-warning data on json output', () => {
  const fixture = actionLogPage([
    rentEntry('other.rent_warning', {
      credits_owed: 12000,
      missed_cycles: 3,
      grace_cycles: 260,
      facilities_behind: 2,
      message: 'DETAIL_MESSAGE_TOKEN',
      faction_id: 'fac_personal_should_not_print',
    }),
  ]);
  const rendered = renderStructuredResult('get_action_log', fixture, { ...options, format: 'json' }, context);
  expect(rendered.success).toBe(true);
  const parsed = JSON.parse(rendered.stdout.join('\n')) as {
    entries: Array<{ data: Record<string, unknown> }>;
  };
  expect(parsed.entries[0]?.data).toEqual({
    credits_owed: 12000,
    missed_cycles: 3,
    grace_cycles: 260,
    facilities_behind: 2,
    message: 'DETAIL_MESSAGE_TOKEN',
    faction_id: 'fac_personal_should_not_print',
  });
  expect(rendered.stdout.join('\n')).not.toContain('owed_display');
  expect(rendered.stdout.join('\n')).not.toContain('missed_display');
  expect(rendered.stdout.join('\n')).not.toContain('grace_display');
  expect(rendered.stdout.join('\n')).not.toContain('facilities_display');
  const human = renderActionLog(fixture);
  expect(actionLogCell(human, 'other.rent_warning', 'Owed')).toBe('12,000cr');
});

test('lifts direct_supplied yes for mission.completed', () => {
  const stdout = renderActionLog(
    actionLogPage([missionEntry({ direct_supplied: true, base_name: 'Earth Station', commission_id: 'comm-1' })]),
  );
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).toContain('Direct supplied');
  expect(columns).not.toContain('Facilities');
  expect(actionLogCell(stdout, 'mission.completed', 'Direct supplied')).toBe('yes');
  expect(actionLogCell(stdout, 'mission.completed', 'Event')).toBe('mission.completed');
  expect(actionLogCell(stdout, 'Shipyard procurement payout.', 'Summary')).toBe('Shipyard procurement payout.');
  expect(actionLogCell(stdout, 'mission.completed', 'Commission')).toBe('comm-1');
  expect(actionLogCell(stdout, 'mission.completed', 'Base')).toBe('Earth Station');
  const direct = columns.indexOf('Direct supplied');
  expect(columns[direct + 1]).toBe('Base');
  expectHeaderColumnsInOrder(actionLogHeader(stdout), ['Direct supplied', 'Base']);

  const withRent = renderActionLog(
    actionLogPage([
      rentEntry('other.rent_warning', { facilities_behind: 2 }),
      missionEntry({ direct_supplied: true, base_name: 'Earth Station' }),
    ]),
  );
  const rentColumns = actionLogHeaderColumns(withRent);
  const facilities = rentColumns.indexOf('Facilities');
  expect(rentColumns.slice(facilities, facilities + 3)).toEqual(['Facilities', 'Direct supplied', 'Base']);
  expect(actionLogCell(withRent, 'Shipyard', 'Direct supplied')).toBe('yes');
});

test('omits Direct supplied when mission.completed direct_supplied is not boolean true', () => {
  const pages = [
    missionEntry(undefined, { direct_supplied: false }),
    missionEntry(undefined),
    missionEntry({}),
    missionEntry({ direct_supplied: false }),
    missionEntry({ direct_supplied: null }),
  ];
  for (const entry of pages) {
    const stdout = renderActionLog(actionLogPage([entry]));
    const label = JSON.stringify(entry.direct_supplied ?? entry.data ?? null);
    expect(actionLogHeaderColumns(stdout), label).not.toContain('Direct supplied');
    expect(actionLogCell(stdout, 'mission.completed', 'Event'), label).toBe('mission.completed');
  }
});

test('does not lift direct_supplied off other events', () => {
  for (const eventType of ['ship.commission_completed', 'crafting.completed'] as const) {
    const stdout = renderActionLog(
      actionLogPage([
        missionEntry({ direct_supplied: true }, { event_type: eventType, summary: `${eventType} summary` }),
      ]),
    );
    expect(actionLogHeaderColumns(stdout), eventType).not.toContain('Direct supplied');
    expect(stdout, eventType).not.toContain('yes');
    expect(actionLogCell(stdout, eventType, 'Event'), eventType).toBe(eventType);
  }

  const commissionEntry = renderActionLog(
    actionLogPage([
      missionEntry(undefined, {
        event_type: 'ship.commission_completed',
        category: 'ship',
        summary: 'Hull delivered.',
        direct_supplied: true,
      }),
    ]),
  );
  expect(actionLogHeaderColumns(commissionEntry)).not.toContain('Direct supplied');
  expect(commissionEntry).not.toContain('yes');
  expect(actionLogCell(commissionEntry, 'Hull delivered.', 'Event')).toBe('ship.commission_completed');

  const pirate = renderActionLog(
    actionLogPage([pirateEntry({ direct_supplied: true, credits_earned: 1500 })], 'combat'),
  );
  expect(actionLogHeaderColumns(pirate)).not.toContain('Direct supplied');
  expect(actionLogHeaderColumns(pirate)).toContain('Credits');
  expect(actionLogCell(pirate, 'Corsair', 'Credits')).toBe('1,500cr');
  expect(pirate).not.toContain('yes');
});

test('prints mission.cancelled as sent and does not print Direct supplied', () => {
  const summary = 'Shipyard got the materials. Cargo kept.';
  const entry = missionEntry(
    {
      direct_supplied: true,
      commission_id: 'comm-cancel',
      base_name: 'Earth Station',
      item_id: 'iron_ore',
      mission_id: 'msn-1',
      reward: 500,
    },
    { event_type: 'mission.cancelled', summary },
  );
  const stdout = renderActionLog(actionLogPage([entry]));
  expect(actionLogHeaderColumns(stdout)).toEqual([
    'ID',
    'Timestamp',
    'Summary',
    'Category',
    'Event',
    'Commission',
    'Base',
    'Item ID',
  ]);
  expect(actionLogCell(stdout, 'mission.cancelled', 'Event')).toBe('mission.cancelled');
  expect(actionLogCell(stdout, 'mission.cancelled', 'Summary')).toBe(summary);
  expect(actionLogCell(stdout, 'mission.cancelled', 'Commission')).toBe('comm-cancel');
  expect(actionLogCell(stdout, 'mission.cancelled', 'Base')).toBe('Earth Station');
  expect(actionLogCell(stdout, 'mission.cancelled', 'Item ID')).toBe('iron_ore');
  expect(stdout).not.toContain('Direct supplied');
  expect(stdout).not.toContain('yes');
  expect(stdout).not.toContain('msn-1');

  const baseId = renderActionLog(
    actionLogPage([
      missionEntry(
        { commission_id: 'comm-9', base_id: 'base-9', item_id: 'steel' },
        { event_type: 'mission.cancelled', summary: 'Partial delivery. Mission unchanged.' },
      ),
    ]),
  );
  expect(actionLogHeaderColumns(baseId)).not.toContain('Direct supplied');
  expect(actionLogCell(baseId, 'mission.cancelled', 'Base')).toBe('base-9');
  expect(actionLogCell(baseId, 'mission.cancelled', 'Item ID')).toBe('steel');
  expect(actionLogCell(baseId, 'Partial delivery. Mission unchanged.', 'Summary')).toBe(
    'Partial delivery. Mission unchanged.',
  );

  const mixed = renderActionLog(
    actionLogPage([missionEntry({ direct_supplied: true, commission_id: 'comm-done', base_id: 'base-1' }), entry]),
  );
  expect(actionLogCell(mixed, 'mission.completed', 'Direct supplied')).toBe('yes');
  expect(actionLogCell(mixed, 'mission.cancelled', 'Direct supplied')).toBe('');
  expect(actionLogCell(mixed, 'mission.cancelled', 'Summary')).toBe(summary);
  expect(actionLogCell(mixed, 'mission.cancelled', 'Item ID')).toBe('iron_ore');
  expect(actionLogCell(mixed, 'mission.completed', 'Item ID')).toBe('');
});

test('does not treat a prefix, different case, data event_type, or losing type as mission.completed', () => {
  const rejected = [
    missionEntry({ direct_supplied: true }, { event_type: 'mission.completed.extra' }),
    missionEntry({ direct_supplied: true }, { event_type: 'MISSION.COMPLETED' }),
    missionEntry(
      { direct_supplied: true },
      {
        event_type: 'crafting.completed',
        data: { event_type: 'mission.completed', direct_supplied: true },
      },
    ),
    missionEntry(
      { direct_supplied: true },
      {
        event_type: 'crafting.completed',
        type: 'mission.completed',
      },
    ),
  ];
  for (const entry of rejected) {
    const stdout = renderActionLog(actionLogPage([entry]));
    expect(actionLogHeaderColumns(stdout), JSON.stringify(entry.event_type)).not.toContain('Direct supplied');
    expect(stdout, JSON.stringify(entry.event_type)).not.toContain('yes');
  }
});

test('lifts direct_supplied from type when event_type is absent and from a trimmed event type', () => {
  const fromType = missionEntry({ direct_supplied: true }, { type: 'mission.completed' });
  delete fromType.event_type;
  const typeStdout = renderActionLog(actionLogPage([fromType]));
  expect(actionLogCell(typeStdout, 'mission.completed', 'Event')).toBe('mission.completed');
  expect(actionLogCell(typeStdout, 'mission.completed', 'Direct supplied')).toBe('yes');

  for (const eventType of ['', '   ']) {
    const entry = missionEntry({ direct_supplied: true }, { type: 'mission.completed', event_type: eventType });
    const stdout = renderActionLog(actionLogPage([entry]));
    expect(actionLogCell(stdout, 'Shipyard', 'Direct supplied'), JSON.stringify(eventType)).toBe('yes');
  }

  const trimmed = renderActionLog(
    actionLogPage([missionEntry({ direct_supplied: true }, { event_type: ' mission.completed ' })]),
  );
  expect(actionLogCell(trimmed, 'mission.completed', 'Direct supplied')).toBe('yes');
  expect(actionLogCell(trimmed, 'mission.completed', 'Event')).toBe('mission.completed');
});

test('prefers entry-level direct_supplied over data except for null and empty string', () => {
  const entryWins = renderActionLog(
    actionLogPage([missionEntry({ direct_supplied: false }, { direct_supplied: true })]),
  );
  expect(actionLogCell(entryWins, 'mission.completed', 'Direct supplied')).toBe('yes');
  expect(entryWins).not.toContain('false');

  const dataBlocked = renderActionLog(
    actionLogPage([missionEntry({ direct_supplied: true }, { direct_supplied: false })]),
  );
  expect(actionLogHeaderColumns(dataBlocked)).not.toContain('Direct supplied');

  const emptyFallsThrough = renderActionLog(
    actionLogPage([missionEntry({ direct_supplied: true }, { direct_supplied: '' })]),
  );
  expect(actionLogCell(emptyFallsThrough, 'mission.completed', 'Direct supplied')).toBe('yes');

  const whitespaceBlocks = renderActionLog(
    actionLogPage([missionEntry({ direct_supplied: true }, { direct_supplied: '   ' })]),
  );
  expect(actionLogHeaderColumns(whitespaceBlocks)).not.toContain('Direct supplied');

  const nullFallsThrough = renderActionLog(
    actionLogPage([missionEntry({ direct_supplied: true }, { direct_supplied: null })]),
  );
  expect(actionLogCell(nullFallsThrough, 'mission.completed', 'Direct supplied')).toBe('yes');
});

test('omits Direct supplied for non-boolean direct_supplied values', () => {
  const badValues: unknown[] = ['true', 'yes', ' TRUE ', '1', 1, 1n, 1.5, {}, []];
  for (const value of badValues) {
    const label = typeof value === 'bigint' ? `${value}n` : JSON.stringify(value);
    const onData = renderActionLog(actionLogPage([missionEntry({ direct_supplied: value })]));
    expect(actionLogHeaderColumns(onData), label).not.toContain('Direct supplied');
    expect(onData, label).not.toContain('[object Object]');

    const onEntry = renderActionLog(
      actionLogPage([missionEntry({ direct_supplied: true }, { direct_supplied: value })]),
    );
    expect(actionLogHeaderColumns(onEntry), `entry ${label}`).not.toContain('Direct supplied');
    expect(onEntry, `entry ${label}`).not.toContain('[object Object]');
  }
});

test('does not parse direct supplied out of the summary', () => {
  const summary = 'Direct supplied: true';
  const summaryOnly = renderActionLog(actionLogPage([missionEntry(undefined, { summary })]));
  expect(actionLogHeaderColumns(summaryOnly)).not.toContain('Direct supplied');
  expect(summaryOnly).toContain(summary);

  const withField = renderActionLog(
    actionLogPage([
      missionEntry(undefined, { summary, id: 701 }),
      missionEntry({ direct_supplied: true }, { id: 702, summary: 'Procurement payout, owner sourced.' }),
    ]),
  );
  expect(withField).toContain(summary);
  expect(withField).toContain('Procurement payout, owner sourced.');
  expect(actionLogCell(withField, summary, 'Direct supplied')).toBe('');
  expect(actionLogCell(withField, 'owner sourced', 'Direct supplied')).toBe('yes');
  expect(actionLogHeaderColumns(withField).filter((column) => column === 'Direct supplied')).toEqual([
    'Direct supplied',
  ]);
});

test('prints Requested yes or no for salvage.ship_recovered, including false', () => {
  const yes = renderActionLog(actionLogPage([salvageEntry({ requested: true })]));
  expect(actionLogHeaderColumns(yes)).toContain('Requested');
  expect(actionLogHeaderColumns(yes)).not.toContain('Fee');
  expect(actionLogCell(yes, 'salvage.ship_recovered', 'Requested')).toBe('yes');
  expect(actionLogCell(yes, 'Tug dispatched.', 'Event')).toBe('salvage.ship_recovered');

  const no = renderActionLog(actionLogPage([salvageEntry({ requested: false, fee: 500 })]));
  expect(actionLogCell(no, 'salvage.ship_recovered', 'Requested')).toBe('no');
  expect(actionLogHeaderColumns(no)).not.toContain('Fee');
  expect(no).not.toContain('500');
  expect(no).not.toContain('requested_display');

  const fromEntry = renderActionLog(actionLogPage([salvageEntry(undefined, { requested: false })]));
  expect(actionLogCell(fromEntry, 'salvage.ship_recovered', 'Requested')).toBe('no');

  const zero = renderActionLog(actionLogPage([salvageEntry({ requested: false }, { id: 0 })]));
  expect(actionLogCell(zero, 'salvage.ship_recovered', 'ID')).toBe('0');
  expect(actionLogCell(zero, 'salvage.ship_recovered', 'Requested')).toBe('no');
});

test('omits Requested when salvage.ship_recovered sends no boolean', () => {
  const pages = [
    salvageEntry(undefined),
    salvageEntry({}),
    salvageEntry({ requested: null }),
    salvageEntry({ fee: 500 }),
  ];
  for (const entry of pages) {
    const stdout = renderActionLog(actionLogPage([entry]));
    expect(actionLogHeaderColumns(stdout), JSON.stringify(entry.data ?? null)).not.toContain('Requested');
    expect(actionLogHeaderColumns(stdout), JSON.stringify(entry.data ?? null)).not.toContain('Fee');
    expect(stdout).not.toContain('500');
  }
});

test('does not lift requested off other event types', () => {
  for (const eventType of ['combat.pirate_destroyed', 'mission.completed', 'salvage.ship_recovered.extra'] as const) {
    const stdout = renderActionLog(
      actionLogPage([salvageEntry({ requested: true }, { event_type: eventType, summary: `${eventType} summary` })]),
    );
    expect(actionLogHeaderColumns(stdout), eventType).not.toContain('Requested');
    expect(stdout, eventType).not.toContain('yes');
  }

  const wrongCase = renderActionLog(
    actionLogPage([salvageEntry({ requested: true }, { event_type: 'SALVAGE.SHIP_RECOVERED' })]),
  );
  expect(actionLogHeaderColumns(wrongCase)).not.toContain('Requested');
});

test('lifts requested from the entry or data, including a trimmed event type', () => {
  const entryWins = renderActionLog(actionLogPage([salvageEntry({ requested: true }, { requested: false })]));
  expect(actionLogCell(entryWins, 'salvage.ship_recovered', 'Requested')).toBe('no');

  const dataWins = renderActionLog(actionLogPage([salvageEntry({ requested: false }, { requested: true })]));
  expect(actionLogCell(dataWins, 'salvage.ship_recovered', 'Requested')).toBe('yes');

  const nullFallsThrough = renderActionLog(actionLogPage([salvageEntry({ requested: false }, { requested: null })]));
  expect(actionLogCell(nullFallsThrough, 'salvage.ship_recovered', 'Requested')).toBe('no');

  const emptyFallsThrough = renderActionLog(actionLogPage([salvageEntry({ requested: true }, { requested: '' })]));
  expect(actionLogCell(emptyFallsThrough, 'salvage.ship_recovered', 'Requested')).toBe('yes');

  const whitespaceBlocks = renderActionLog(actionLogPage([salvageEntry({ requested: true }, { requested: '   ' })]));
  expect(actionLogHeaderColumns(whitespaceBlocks)).not.toContain('Requested');

  const fromType = salvageEntry({ requested: true }, { type: 'salvage.ship_recovered' });
  delete fromType.event_type;
  const typeStdout = renderActionLog(actionLogPage([fromType]));
  expect(actionLogCell(typeStdout, 'salvage.ship_recovered', 'Requested')).toBe('yes');

  const trimmed = renderActionLog(
    actionLogPage([salvageEntry({ requested: false }, { event_type: ' salvage.ship_recovered ' })]),
  );
  expect(actionLogCell(trimmed, 'salvage.ship_recovered', 'Requested')).toBe('no');
});

test('omits Requested for non-boolean requested values and does not parse the summary', () => {
  const badValues: unknown[] = ['true', 'false', 'yes', 'no', 1, 0, 1n, 0n, 1.5, {}, []];
  for (const value of badValues) {
    const label = typeof value === 'bigint' ? `${value}n` : JSON.stringify(value);
    const onData = renderActionLog(actionLogPage([salvageEntry({ requested: value })]));
    expect(actionLogHeaderColumns(onData), label).not.toContain('Requested');
    const onEntry = renderActionLog(actionLogPage([salvageEntry({ requested: true }, { requested: value })]));
    expect(actionLogHeaderColumns(onEntry), `entry ${label}`).not.toContain('Requested');
  }

  const summary = 'requested: true';
  const summaryOnly = renderActionLog(actionLogPage([salvageEntry(undefined, { summary })]));
  expect(actionLogHeaderColumns(summaryOnly)).not.toContain('Requested');
  expect(summaryOnly).toContain(summary);

  const mixed = renderActionLog(
    actionLogPage([
      salvageEntry({ requested: false }, { id: 911, summary }),
      salvageEntry(undefined, { id: 912, summary: 'Idle recovery.' }),
      salvageEntry({ requested: true }, { id: 913, event_type: 'mission.completed', summary: 'Not a tow.' }),
    ]),
  );
  expect(actionLogHeaderColumns(mixed)).toContain('Requested');
  expect(actionLogHeaderColumns(mixed)).not.toContain('Fee');
  expect(actionLogCell(mixed, summary, 'Requested')).toBe('no');
  expect(actionLogCell(mixed, 'Idle recovery.', 'Requested')).toBe('');
  expect(actionLogCell(mixed, 'Not a tow.', 'Requested')).toBe('');

  const poisoned = renderActionLog(actionLogPage([salvageEntry({ requested: true }, { requested_display: 'poison' })]));
  expect(actionLogCell(poisoned, 'salvage.ship_recovered', 'Requested')).toBe('yes');
  expect(poisoned).not.toContain('poison');
});

const CUSTOMS_COLUMNS = ['Outcome', 'Bounty', 'Officer', 'Empire', 'System', 'POI'] as const;

function customsEntry(
  data: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 921,
    created_at: '2026-11-13T12:00:00.000Z',
    event_type: 'combat.customs_inspection',
    category: 'combat',
    summary: 'Customs inspected the hold.',
    ...(data === undefined ? {} : { data }),
    ...extra,
  };
}

function expectNoCustomsColumns(stdout: string): void {
  const columns = actionLogHeaderColumns(stdout);
  for (const column of CUSTOMS_COLUMNS) expect(columns, column).not.toContain(column);
}

test('prints customs inspection columns from the entry or its data, including bounty 0', () => {
  const full = renderActionLog(
    actionLogPage([
      customsEntry({
        outcome: '  clean  ',
        bounty: 0,
        officer_name: '  Cutter Ada  ',
        empire_id: 'sol_empire',
        system_id: 'sol',
        poi_id: 'earth_station',
      }),
    ]),
  );
  expect(actionLogHeaderColumns(full)).toEqual(expect.arrayContaining([...CUSTOMS_COLUMNS, 'Summary']));
  expectHeaderColumnsInOrder(actionLogHeader(full), [...CUSTOMS_COLUMNS]);
  expect(actionLogCell(full, 'combat.customs_inspection', 'Outcome')).toBe('clean');
  expect(full).toContain('  clean  ');
  expect(actionLogCell(full, 'Customs inspected', 'Bounty')).toBe('0');
  expect(full).toContain('  Cutter Ada  ');
  expect(actionLogCell(full, 'Customs inspected', 'Officer')).toBe('Cutter Ada');
  expect(actionLogCell(full, 'Customs inspected', 'Empire')).toBe('sol_empire');
  expect(actionLogCell(full, 'Customs inspected', 'System')).toBe('sol');
  expect(actionLogCell(full, 'Customs inspected', 'POI')).toBe('earth_station');
  expect(actionLogCell(full, 'Customs inspected', 'Summary')).toBe('Customs inspected the hold.');
  expect(actionLogHeaderColumns(full)).not.toContain('Credits');
  expect(full).not.toContain('0cr');
  expect(full).not.toContain('outcome_display');

  const fromEntry = renderActionLog(
    actionLogPage([
      customsEntry(undefined, {
        outcome: false,
        bounty: 1500n,
        officer_name: 7,
        empire_id: 0,
        system_id: -0,
        poi_id: true,
      }),
    ]),
  );
  expect(actionLogCell(fromEntry, 'Customs inspected', 'Outcome')).toBe('false');
  expect(fromEntry).not.toContain('no');
  expect(actionLogCell(fromEntry, 'Customs inspected', 'Bounty')).toBe('1500');
  expect(fromEntry).not.toContain('1,500');
  expect(fromEntry).not.toContain('cr');
  expect(actionLogCell(fromEntry, 'Customs inspected', 'Officer')).toBe('7');
  expect(actionLogCell(fromEntry, 'Customs inspected', 'Empire')).toBe('0');
  expect(actionLogCell(fromEntry, 'Customs inspected', 'System')).toBe('0');
  expect(actionLogCell(fromEntry, 'Customs inspected', 'POI')).toBe('true');
});

test('prints a fractional or bigint customs bounty as sent, including 0', () => {
  const fraction = renderActionLog(actionLogPage([customsEntry({ bounty: 1.5, outcome: 'fine' })]));
  expect(actionLogCell(fraction, 'fine', 'Bounty')).toBe('1.5');
  expect(actionLogHeaderColumns(fraction)).not.toContain('Credits');

  const huge = 9007199254740993n;
  const big = renderActionLog(actionLogPage([customsEntry({ bounty: huge })]));
  expect(actionLogCell(big, 'Customs inspected', 'Bounty')).toBe(huge.toString());
  expect(actionLogHeaderColumns(big)).not.toContain('Outcome');

  const negativeZero = renderActionLog(actionLogPage([customsEntry({ bounty: -0 })]));
  expect(actionLogCell(negativeZero, 'Customs inspected', 'Bounty')).toBe('0');

  const zeroN = renderActionLog(actionLogPage([customsEntry({ bounty: 0n })]));
  expect(actionLogCell(zeroN, 'Customs inspected', 'Bounty')).toBe('0');
});

test('omits a customs inspection column when that row does not send it', () => {
  const pages = [
    customsEntry(undefined),
    customsEntry({}),
    customsEntry({ outcome: null, bounty: null, officer_name: '', empire_id: undefined }),
    customsEntry({ bounty: '0', outcome: '', officer_name: null }),
  ];
  for (const entry of pages) {
    const stdout = renderActionLog(actionLogPage([entry]));
    expectNoCustomsColumns(stdout);
    expect(stdout).toContain('Customs inspected the hold.');
  }

  const partial = renderActionLog(
    actionLogPage([
      customsEntry({ outcome: 'seized' }, { id: 1, summary: 'First inspection.' }),
      customsEntry({ bounty: 0 }, { id: 2, summary: 'Second inspection.' }),
      customsEntry({ officer_name: 'Ada' }, { id: 3, summary: 'Third inspection.' }),
    ]),
  );
  expect(actionLogHeaderColumns(partial)).toEqual(expect.arrayContaining(['Outcome', 'Bounty', 'Officer']));
  expect(actionLogHeaderColumns(partial)).not.toContain('Empire');
  expect(actionLogHeaderColumns(partial)).not.toContain('System');
  expect(actionLogHeaderColumns(partial)).not.toContain('POI');
  expect(actionLogCell(partial, 'First inspection.', 'Outcome')).toBe('seized');
  expect(actionLogCell(partial, 'First inspection.', 'Bounty')).toBe('');
  expect(actionLogCell(partial, 'Second inspection.', 'Outcome')).toBe('');
  expect(actionLogCell(partial, 'Second inspection.', 'Bounty')).toBe('0');
  expect(actionLogCell(partial, 'Third inspection.', 'Officer')).toBe('Ada');
  expect(actionLogCell(partial, 'Third inspection.', 'Bounty')).toBe('');
  expect(partial).not.toContain('Customs seized');
});

test('does not lift customs inspection columns off other events, including seizure', () => {
  const fields = {
    outcome: 'seized',
    bounty: 9,
    officer_name: 'Ada',
    empire_id: 'sol_empire',
    system_id: 'sol',
    poi_id: 'gate',
    credits: 4242,
    fine_assessed: 5151,
  };
  for (const eventType of [
    'combat.customs_seizure',
    'combat.pirate_destroyed',
    'combat.hold_started',
    'combat.customs_inspection.extra',
    'COMBAT.CUSTOMS_INSPECTION',
  ]) {
    const stdout = renderActionLog(
      actionLogPage([customsEntry(fields, { event_type: eventType, summary: `${eventType} summary` })]),
    );
    expectNoCustomsColumns(stdout);
    expect(stdout, eventType).toContain(`${eventType} summary`);
    expect(stdout, eventType).not.toContain('seized');
    expect(stdout, eventType).not.toContain('4242');
    expect(stdout, eventType).not.toContain('5151');
    expect(stdout, eventType).not.toContain('sol_empire');
    expect(actionLogHeaderColumns(stdout), eventType).not.toContain('Credits');
  }
});

test('lifts customs inspection fields from the entry or data, including a trimmed event type', () => {
  const entryWins = renderActionLog(
    actionLogPage([
      customsEntry(
        { outcome: 'clean', bounty: 80, officer_name: 'Data', empire_id: 'data', system_id: 'data', poi_id: 'data' },
        {
          outcome: 'seized',
          bounty: 0,
          officer_name: 'Entry',
          empire_id: 'entry',
          system_id: 'entry',
          poi_id: 'entry',
        },
      ),
    ]),
  );
  expect(actionLogCell(entryWins, 'Customs inspected', 'Outcome')).toBe('seized');
  expect(actionLogCell(entryWins, 'Customs inspected', 'Bounty')).toBe('0');
  expect(actionLogCell(entryWins, 'Customs inspected', 'Officer')).toBe('Entry');
  expect(actionLogCell(entryWins, 'Customs inspected', 'Empire')).toBe('entry');
  expect(actionLogCell(entryWins, 'Customs inspected', 'System')).toBe('entry');
  expect(actionLogCell(entryWins, 'Customs inspected', 'POI')).toBe('entry');

  const nullFallsThrough = renderActionLog(
    actionLogPage([
      customsEntry(
        { outcome: 'clean', bounty: 0, officer_name: 'Ada', empire_id: 'sol', system_id: 'sol', poi_id: 'poi' },
        { outcome: null, bounty: null, officer_name: '', empire_id: null, system_id: '', poi_id: null },
      ),
    ]),
  );
  expect(actionLogCell(nullFallsThrough, 'Customs inspected', 'Outcome')).toBe('clean');
  expect(actionLogCell(nullFallsThrough, 'Customs inspected', 'Bounty')).toBe('0');
  expect(actionLogCell(nullFallsThrough, 'Customs inspected', 'Officer')).toBe('Ada');
  expect(actionLogCell(nullFallsThrough, 'Customs inspected', 'Empire')).toBe('sol');
  expect(actionLogCell(nullFallsThrough, 'Customs inspected', 'System')).toBe('sol');
  expect(actionLogCell(nullFallsThrough, 'Customs inspected', 'POI')).toBe('poi');

  const whitespaceBlocks = renderActionLog(
    actionLogPage([customsEntry({ outcome: 'clean', bounty: 5 }, { outcome: '   ', bounty: '   ' })]),
  );
  expect(actionLogHeaderColumns(whitespaceBlocks)).toContain('Outcome');
  expect(actionLogCell(whitespaceBlocks, 'Customs inspected', 'Outcome')).toBe('');
  expect(whitespaceBlocks).toContain('   ');
  expect(actionLogHeaderColumns(whitespaceBlocks)).not.toContain('Bounty');
  expect(whitespaceBlocks).not.toContain('clean');

  const fromType = customsEntry({ outcome: 'clean' }, { type: 'combat.customs_inspection' });
  delete fromType.event_type;
  const typeStdout = renderActionLog(actionLogPage([fromType]));
  expect(actionLogCell(typeStdout, 'combat.customs_inspection', 'Event')).toBe('combat.customs_inspection');
  expect(actionLogCell(typeStdout, 'Customs inspected', 'Outcome')).toBe('clean');

  const trimmed = renderActionLog(
    actionLogPage([customsEntry({ bounty: 0 }, { event_type: ' combat.customs_inspection ' })]),
  );
  expect(actionLogCell(trimmed, 'Customs inspected', 'Bounty')).toBe('0');
  expect(actionLogCell(trimmed, 'Customs inspected', 'Event')).toBe('combat.customs_inspection');
});

test('omits customs bounty for non-numeric bounty and does not parse the summary', () => {
  const badBounties: unknown[] = ['0', '1500', true, false, 'true', {}, [], Number.NaN, Number.POSITIVE_INFINITY];
  for (const value of badBounties) {
    const label = typeof value === 'bigint' ? `${value}n` : JSON.stringify(value);
    const onData = renderActionLog(actionLogPage([customsEntry({ bounty: value, outcome: 'clean' })]));
    expect(actionLogHeaderColumns(onData), label).not.toContain('Bounty');
    expect(actionLogCell(onData, 'Customs inspected', 'Outcome'), label).toBe('clean');

    const onEntry = renderActionLog(actionLogPage([customsEntry({ bounty: 0, outcome: 'clean' }, { bounty: value })]));
    expect(actionLogHeaderColumns(onEntry), `entry ${label}`).not.toContain('Bounty');
    expect(actionLogCell(onEntry, 'Customs inspected', 'Outcome'), `entry ${label}`).toBe('clean');
  }

  const sentOutcome = renderActionLog(actionLogPage([customsEntry({ outcome: '0', bounty: '0' })]));
  expect(actionLogCell(sentOutcome, 'Customs inspected', 'Outcome')).toBe('0');
  expect(actionLogHeaderColumns(sentOutcome)).not.toContain('Bounty');

  const badOutcomes: unknown[] = [{}, [], Number.NaN, Number.POSITIVE_INFINITY];
  for (const value of badOutcomes) {
    const label = typeof value === 'number' ? String(value) : JSON.stringify(value);
    const onData = renderActionLog(actionLogPage([customsEntry({ outcome: value, bounty: 0 })]));
    expect(actionLogHeaderColumns(onData), label).not.toContain('Outcome');
    expect(actionLogCell(onData, 'Customs inspected', 'Bounty'), label).toBe('0');
    expect(onData, label).not.toContain('[object Object]');

    const onEntry = renderActionLog(actionLogPage([customsEntry({ outcome: 'clean', bounty: 1 }, { outcome: value })]));
    expect(actionLogHeaderColumns(onEntry), `entry ${label}`).not.toContain('Outcome');
    expect(actionLogCell(onEntry, 'Customs inspected', 'Bounty'), `entry ${label}`).toBe('1');
    expect(onEntry, `entry ${label}`).not.toContain('clean');
  }

  const summary = 'outcome: seized bounty 99 officer Ada';
  const summaryOnly = renderActionLog(actionLogPage([customsEntry(undefined, { summary })]));
  expectNoCustomsColumns(summaryOnly);
  expect(summaryOnly).toContain(summary);

  const poisoned = renderActionLog(
    actionLogPage([
      customsEntry(
        { outcome: 'clean', bounty: 0 },
        { outcome_display: 'poison', bounty_display: '1,500cr', officer_display: 'nope' },
      ),
    ]),
  );
  expect(actionLogCell(poisoned, 'Customs inspected', 'Outcome')).toBe('clean');
  expect(actionLogCell(poisoned, 'Customs inspected', 'Bounty')).toBe('0');
  expect(poisoned).not.toContain('poison');
  expect(poisoned).not.toContain('1,500cr');
  expect(poisoned).not.toContain('nope');
});

test('keeps customs columns off seizure, credits, and a player hold source', () => {
  const stdout = renderActionLog(
    actionLogPage([
      pirateEntry({ credits_earned: 1500, outcome: 'seized', bounty: 1500 }),
      customsEntry({
        outcome: 'seized',
        bounty: 0,
        officer_name: 'Ada',
        empire_id: 'sol_empire',
        system_id: 'sol',
        poi_id: 'border',
        credits_earned: 99,
      }),
      customsEntry(
        {
          outcome: 'seized',
          bounty: 9,
          credits: 4242,
          fine_assessed: 5151,
          officer_name: 'Ada',
          empire_id: 'sol_empire',
          system_id: 'sol',
          poi_id: 'border',
        },
        { id: 922, event_type: 'combat.customs_seizure', summary: 'Customs seized the cargo.' },
      ),
      customsEntry(
        { source: 'customs', reason: 'scan_over', outcome: 'clean', bounty: 4 },
        { id: 923, event_type: 'combat.hold_ended', summary: 'Hold ended.' },
      ),
    ]),
  );
  const columns = actionLogHeaderColumns(stdout);
  for (const header of ['Credits', ...CUSTOMS_COLUMNS, 'Source', 'Summary']) {
    expect(columns).toContain(header);
  }
  expectHeaderColumnsInOrder(actionLogHeader(stdout), ['Credits', 'Source', ...CUSTOMS_COLUMNS]);
  expect(actionLogCell(stdout, 'Corsair', 'Credits')).toBe('1,500cr');
  expect(actionLogCell(stdout, 'Corsair', 'Bounty')).toBe('');
  expect(actionLogCell(stdout, 'Corsair', 'Outcome')).toBe('');
  expect(actionLogCell(stdout, 'Customs inspected', 'Bounty')).toBe('0');
  expect(actionLogCell(stdout, 'Customs inspected', 'Credits')).toBe('');
  expect(actionLogCell(stdout, 'Customs inspected', 'Outcome')).toBe('seized');
  expect(actionLogCell(stdout, 'Customs inspected', 'Summary')).toBe('Customs inspected the hold.');
  expect(actionLogCell(stdout, 'Customs seized', 'Outcome')).toBe('');
  expect(actionLogCell(stdout, 'Customs seized', 'Bounty')).toBe('');
  expect(actionLogCell(stdout, 'Customs seized', 'Officer')).toBe('');
  expect(actionLogCell(stdout, 'Customs seized', 'Summary')).toBe('Customs seized the cargo.');
  expect(actionLogCell(stdout, 'Hold ended.', 'Source')).toBe('customs');
  expect(actionLogCell(stdout, 'Hold ended.', 'Outcome')).toBe('');
  expect(actionLogCell(stdout, 'Hold ended.', 'Bounty')).toBe('');
  expect(stdout).not.toContain('scan_over');
  expect(stdout).not.toContain('4242');
  expect(stdout).not.toContain('5151');
  expect(stdout).not.toContain('99');
});

const MINE_COLUMNS = ['Mines', 'Module', 'Rounds', 'Placer', 'Damage', 'Reason'] as const;

function mineLogEntry(
  eventType: string,
  data: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 981,
    created_at: '2026-12-09T12:00:00.000Z',
    event_type: eventType,
    category: 'combat',
    summary: 'Minefield log.',
    ...(data === undefined ? {} : { data }),
    ...extra,
  };
}

function expectNoMineColumns(stdout: string): void {
  const columns = actionLogHeaderColumns(stdout);
  for (const column of MINE_COLUMNS) expect(columns, column).not.toContain(column);
}

test('prints mine columns on the three mine events, including 0', () => {
  const stdout = renderActionLog(
    actionLogPage(
      [
        mineLogEntry(
          'combat.mine_placed',
          {
            item_id: 'scrap_mine',
            quantity: 0,
            mines: 0,
            poi_id: '  belt-1  ',
            module_instance_id: '  mod-1  ',
            rounds_remaining: 0n,
          },
          { id: 1, summary: 'Placed mines.' },
        ),
        mineLogEntry(
          'combat.mine_clear',
          {
            outcome: '  recovered  ',
            item_id: 'scrap_mine',
            quantity: 1,
            poi_id: 'belt-2',
            placer_id: '  placer-9  ',
            damage: 0,
          },
          { id: 2, summary: 'Cleared a mine.' },
        ),
        mineLogEntry(
          'combat.mine_lost',
          {
            item_id: 'scrap_mine',
            mines: 9007199254740993n,
            reason: '  swept  ',
            poi_id: 'belt-3',
          },
          { id: 3, summary: 'Lost a mine.' },
        ),
      ],
      'combat',
    ),
  );
  expectHeaderColumnsInOrder(actionLogHeader(stdout), [
    'Item ID',
    'Quantity',
    'Mines',
    'Module',
    'Rounds',
    'Outcome',
    'Placer',
    'Damage',
    'Reason',
    'POI',
  ]);
  expect(actionLogHeaderColumns(stdout).filter((column) => column === 'Item ID')).toEqual(['Item ID']);
  expect(actionLogHeaderColumns(stdout).filter((column) => column === 'Quantity')).toEqual(['Quantity']);
  expect(actionLogHeaderColumns(stdout)).not.toContain('Credits');
  expect(actionLogHeaderColumns(stdout)).not.toContain('Bounty');
  expect(actionLogCell(stdout, 'Placed mines.', 'Item ID')).toBe('scrap_mine');
  expect(actionLogCell(stdout, 'Placed mines.', 'Quantity')).toBe('0');
  expect(actionLogCell(stdout, 'Placed mines.', 'Mines')).toBe('0');
  expect(actionLogCell(stdout, 'Placed mines.', 'Module')).toBe('mod-1');
  expect(stdout).toContain('  mod-1  ');
  expect(actionLogCell(stdout, 'Placed mines.', 'Rounds')).toBe('0');
  expect(actionLogCell(stdout, 'Placed mines.', 'Outcome')).toBe('');
  expect(actionLogCell(stdout, 'Placed mines.', 'Placer')).toBe('');
  expect(actionLogCell(stdout, 'Placed mines.', 'Damage')).toBe('');
  expect(actionLogCell(stdout, 'Placed mines.', 'Reason')).toBe('');
  expect(actionLogCell(stdout, 'Placed mines.', 'POI')).toBe('belt-1');
  expect(stdout).toContain('  belt-1  ');
  expect(actionLogCell(stdout, 'Cleared a mine.', 'Quantity')).toBe('1');
  expect(actionLogCell(stdout, 'Cleared a mine.', 'Mines')).toBe('');
  expect(actionLogCell(stdout, 'Cleared a mine.', 'Module')).toBe('');
  expect(actionLogCell(stdout, 'Cleared a mine.', 'Rounds')).toBe('');
  expect(actionLogCell(stdout, 'Cleared a mine.', 'Outcome')).toBe('recovered');
  expect(stdout).toContain('  recovered  ');
  expect(stdout).not.toContain('Mine recovered');
  expect(actionLogCell(stdout, 'Cleared a mine.', 'Placer')).toBe('placer-9');
  expect(stdout).toContain('  placer-9  ');
  expect(actionLogCell(stdout, 'Cleared a mine.', 'Damage')).toBe('0');
  expect(actionLogCell(stdout, 'Cleared a mine.', 'Reason')).toBe('');
  expect(actionLogCell(stdout, 'Cleared a mine.', 'POI')).toBe('belt-2');
  expect(stdout).not.toContain('0cr');
  expect(actionLogCell(stdout, 'Lost a mine.', 'Mines')).toBe('9007199254740993');
  expect(stdout).not.toContain('9007199254740992');
  expect(stdout).not.toContain('9,007');
  expect(actionLogCell(stdout, 'Lost a mine.', 'Reason')).toBe('swept');
  expect(stdout).toContain('  swept  ');
  expect(stdout).not.toContain('empire sweeper');
  expect(actionLogCell(stdout, 'Lost a mine.', 'Outcome')).toBe('');
  expect(actionLogCell(stdout, 'Lost a mine.', 'Placer')).toBe('');
  expect(actionLogCell(stdout, 'Lost a mine.', 'Damage')).toBe('');
  expect(actionLogCell(stdout, 'Lost a mine.', 'Module')).toBe('');
  expect(actionLogCell(stdout, 'Lost a mine.', 'Rounds')).toBe('');
  expect(actionLogCell(stdout, 'Lost a mine.', 'POI')).toBe('belt-3');
  expect(stdout).not.toContain('mines_display');
});

test('omits a mine column when no qualifying row sends a printable value', () => {
  const blank = renderActionLog(
    actionLogPage(
      [
        mineLogEntry('combat.mine_placed', {}),
        mineLogEntry('combat.mine_clear', {}, { id: 2 }),
        mineLogEntry('combat.mine_lost', {}, { id: 3 }),
      ],
      'combat',
    ),
  );
  expectNoMineColumns(blank);
  expect(actionLogHeaderColumns(blank)).not.toContain('Outcome');
  expect(actionLogHeaderColumns(blank)).not.toContain('POI');
  expect(blank).toContain('Minefield log.');
  expect(blank).not.toContain('sweeper');

  const summary = 'mines 4 outcome recovered damage 80';
  const summaryOnly = renderActionLog(
    actionLogPage(
      [
        mineLogEntry('combat.mine_placed', undefined, { summary }),
        mineLogEntry('combat.mine_clear', undefined, { id: 2, summary }),
        mineLogEntry('combat.mine_lost', undefined, { id: 3, summary: 'Mine left the field.' }),
      ],
      'combat',
    ),
  );
  expectNoMineColumns(summaryOnly);
  expect(actionLogHeaderColumns(summaryOnly)).not.toContain('Outcome');
  expect(actionLogHeaderColumns(summaryOnly)).not.toContain('POI');
  expect(summaryOnly).toContain(summary);
  expect(summaryOnly).not.toContain('sweeper');

  const partial = renderActionLog(
    actionLogPage(
      [
        mineLogEntry('combat.mine_placed', { mines: 2 }, { id: 1, summary: 'Has mines.' }),
        mineLogEntry('combat.mine_placed', { module_instance_id: 'mod-2' }, { id: 2, summary: 'Has module.' }),
        mineLogEntry('combat.mine_lost', {}, { id: 3, summary: 'No poi.' }),
      ],
      'combat',
    ),
  );
  expect(actionLogHeaderColumns(partial)).toEqual(expect.arrayContaining(['Mines', 'Module']));
  expect(actionLogHeaderColumns(partial)).not.toContain('Rounds');
  expect(actionLogHeaderColumns(partial)).not.toContain('POI');
  expect(actionLogHeaderColumns(partial)).not.toContain('Reason');
  expect(actionLogCell(partial, 'Has mines.', 'Mines')).toBe('2');
  expect(actionLogCell(partial, 'Has module.', 'Mines')).toBe('');
  expect(actionLogCell(partial, 'No poi.', 'Mines')).toBe('');
  expect(partial).not.toContain('sweeper');
});

test('prints mine outcome and reason as sent, including 0', () => {
  const stdout = renderActionLog(
    actionLogPage(
      [
        mineLogEntry('combat.mine_clear', { outcome: false, damage: 0n }, { summary: 'Boolean outcome.' }),
        mineLogEntry('combat.mine_clear', { outcome: 0 }, { id: 2, summary: 'Zero outcome.' }),
        mineLogEntry('combat.mine_lost', { reason: false }, { id: 3, summary: 'Boolean reason.' }),
        mineLogEntry('combat.mine_lost', { reason: 0 }, { id: 4, summary: 'Zero reason.' }),
      ],
      'combat',
    ),
  );
  expect(actionLogCell(stdout, 'Boolean outcome.', 'Outcome')).toBe('false');
  expect(actionLogCell(stdout, 'Zero outcome.', 'Outcome')).toBe('0');
  expect(actionLogCell(stdout, 'Boolean outcome.', 'Damage')).toBe('0');
  expect(actionLogCell(stdout, 'Zero outcome.', 'Damage')).toBe('');
  expect(actionLogCell(stdout, 'Boolean reason.', 'Reason')).toBe('false');
  expect(actionLogCell(stdout, 'Zero reason.', 'Reason')).toBe('0');
  expect(stdout).not.toContain('The mine');
});

test('does not lift mine cells off other events or non-printable values', () => {
  const fields = {
    mines: 3,
    module_instance_id: 'mod-1',
    rounds_remaining: 4,
    outcome: 'recovered',
    placer_id: 'placer-1',
    damage: 12,
    reason: 'swept',
    poi_id: 'belt',
    item_id: 'scrap_mine',
    quantity: 1,
    credits_earned: 12,
  };
  for (const eventType of [
    'combat.customs_seizure',
    'combat.pirate_destroyed',
    'crafting.completed',
    'combat.mine_placed.extra',
    'COMBAT.MINE_PLACED',
    'combat.mine_clear.extra',
    'combat.mine_lost.extra',
  ]) {
    const stdout = renderActionLog(
      actionLogPage([mineLogEntry(eventType, fields, { summary: `${eventType} summary` })], 'combat'),
    );
    expectNoMineColumns(stdout);
    expect(actionLogHeaderColumns(stdout), eventType).not.toContain('Outcome');
    expect(actionLogHeaderColumns(stdout), eventType).not.toContain('POI');
    if (eventType === 'combat.pirate_destroyed') {
      expect(actionLogCell(stdout, eventType, 'Credits'), eventType).toBe('12cr');
    } else {
      expect(actionLogHeaderColumns(stdout), eventType).not.toContain('Credits');
    }
    expect(stdout, eventType).toContain(`${eventType} summary`);
    expect(actionLogCell(stdout, eventType, 'Item ID'), eventType).toBe('scrap_mine');
    expect(actionLogCell(stdout, eventType, 'Quantity'), eventType).toBe('1');
  }

  const badIntegers: unknown[] = ['0', '3', true, false, 1.5, Number.NaN, Number.POSITIVE_INFINITY, {}, [], null];
  for (const value of badIntegers) {
    const label = typeof value === 'number' ? String(value) : JSON.stringify(value);
    const placed = renderActionLog(
      actionLogPage([mineLogEntry('combat.mine_placed', { mines: value, rounds_remaining: value })], 'combat'),
    );
    expect(actionLogHeaderColumns(placed), label).not.toContain('Mines');
    expect(actionLogHeaderColumns(placed), label).not.toContain('Rounds');
    expect(actionLogHeaderColumns(placed), label).not.toContain('Module');

    const cleared = renderActionLog(
      actionLogPage(
        [
          mineLogEntry('combat.mine_clear', {
            damage: value,
            placer_id: value,
            outcome: value === 1.5 ? 'recovered' : '',
          }),
        ],
        'combat',
      ),
    );
    expect(actionLogHeaderColumns(cleared), `damage ${label}`).not.toContain('Damage');
    if (typeof value === 'string' && value.trim() !== '') {
      expect(actionLogCell(cleared, 'Minefield log.', 'Placer'), label).toBe(value);
    } else {
      expect(actionLogHeaderColumns(cleared), `placer ${label}`).not.toContain('Placer');
    }
  }

  const zeroIds = renderActionLog(
    actionLogPage(
      [
        mineLogEntry('combat.mine_placed', { module_instance_id: '0', mines: 1 }),
        mineLogEntry('combat.mine_clear', { placer_id: '0', damage: 2 }, { id: 2, summary: 'Zero ids.' }),
      ],
      'combat',
    ),
  );
  expect(actionLogCell(zeroIds, 'Minefield log.', 'Module')).toBe('0');
  expect(actionLogCell(zeroIds, 'Zero ids.', 'Placer')).toBe('0');
  expect(actionLogCell(zeroIds, 'Zero ids.', 'Damage')).toBe('2');

  for (const value of [7, true, false, '   ', '', null, {}, []] as const) {
    const label = typeof value === 'string' ? JSON.stringify(value) : String(value);
    const placed = renderActionLog(
      actionLogPage([mineLogEntry('combat.mine_placed', { module_instance_id: value, mines: 1 })], 'combat'),
    );
    expect(actionLogHeaderColumns(placed), label).toContain('Mines');
    expect(actionLogHeaderColumns(placed), label).not.toContain('Module');
  }

  const negativeZero = renderActionLog(
    actionLogPage(
      [
        mineLogEntry('combat.mine_placed', { mines: -0, rounds_remaining: -0 }),
        mineLogEntry('combat.mine_clear', { damage: -0, outcome: 'detonated' }, { id: 2, summary: 'Detonated.' }),
        mineLogEntry('combat.mine_lost', { mines: 0n }, { id: 3, summary: 'Zero lost.' }),
      ],
      'combat',
    ),
  );
  expect(actionLogCell(negativeZero, 'Minefield log.', 'Mines')).toBe('0');
  expect(actionLogCell(negativeZero, 'Minefield log.', 'Rounds')).toBe('0');
  expect(actionLogCell(negativeZero, 'Detonated.', 'Damage')).toBe('0');
  expect(actionLogCell(negativeZero, 'Detonated.', 'Outcome')).toBe('detonated');
  expect(negativeZero).not.toContain('The mine detonated');
  expect(actionLogCell(negativeZero, 'Zero lost.', 'Mines')).toBe('0');

  const whitespace = renderActionLog(
    actionLogPage(
      [
        mineLogEntry('combat.mine_placed', { module_instance_id: '   ', mines: 1 }),
        mineLogEntry('combat.mine_clear', { placer_id: '   ', outcome: '   ' }, { id: 2, summary: 'Blank placer.' }),
        mineLogEntry('combat.mine_lost', { reason: '' }, { id: 3, summary: 'Blank reason.' }),
      ],
      'combat',
    ),
  );
  expect(actionLogHeaderColumns(whitespace)).toContain('Mines');
  expect(actionLogHeaderColumns(whitespace)).not.toContain('Module');
  expect(actionLogHeaderColumns(whitespace)).not.toContain('Placer');
  expect(actionLogHeaderColumns(whitespace)).toContain('Outcome');
  expect(actionLogCell(whitespace, 'Blank placer.', 'Outcome')).toBe('');
  expect(whitespace).toContain('   ');
  expect(actionLogHeaderColumns(whitespace)).not.toContain('Reason');
});

test('lifts mine fields from the entry or its data, including a trimmed event type', () => {
  const entryWins = renderActionLog(
    actionLogPage(
      [
        mineLogEntry(
          'combat.mine_placed',
          {
            mines: 1,
            module_instance_id: 'data-mod',
            rounds_remaining: 1,
            poi_id: 'data-poi',
            item_id: 'data-item',
            quantity: 1,
          },
          {
            mines: 0,
            module_instance_id: '  entry-mod  ',
            rounds_remaining: 0n,
            poi_id: 'entry-poi',
            item_id: 'entry-item',
            quantity: 0,
          },
        ),
      ],
      'combat',
    ),
  );
  expect(actionLogCell(entryWins, 'Minefield log.', 'Mines')).toBe('0');
  expect(actionLogCell(entryWins, 'Minefield log.', 'Module')).toBe('entry-mod');
  expect(entryWins).toContain('  entry-mod  ');
  expect(actionLogCell(entryWins, 'Minefield log.', 'Rounds')).toBe('0');
  expect(actionLogCell(entryWins, 'Minefield log.', 'POI')).toBe('entry-poi');
  expect(actionLogCell(entryWins, 'Minefield log.', 'Item ID')).toBe('entry-item');
  expect(actionLogCell(entryWins, 'Minefield log.', 'Quantity')).toBe('0');

  const nullFalls = renderActionLog(
    actionLogPage(
      [
        mineLogEntry(
          'combat.mine_clear',
          {
            outcome: 'recovered',
            placer_id: 'data-placer',
            damage: 8,
            poi_id: 'data-poi',
          },
          {
            outcome: null,
            placer_id: '',
            damage: null,
            poi_id: null,
            summary: 'Clear fell through.',
          },
        ),
      ],
      'combat',
    ),
  );
  expect(actionLogCell(nullFalls, 'Clear fell through.', 'Outcome')).toBe('recovered');
  expect(actionLogCell(nullFalls, 'Clear fell through.', 'Placer')).toBe('data-placer');
  expect(actionLogCell(nullFalls, 'Clear fell through.', 'Damage')).toBe('8');
  expect(actionLogCell(nullFalls, 'Clear fell through.', 'POI')).toBe('data-poi');

  const whitespaceBlocks = renderActionLog(
    actionLogPage(
      [
        mineLogEntry(
          'combat.mine_lost',
          { mines: 44, reason: 'data-reason', poi_id: 'data-poi' },
          { mines: '   ', reason: '   ', poi_id: '   ' },
        ),
      ],
      'combat',
    ),
  );
  expect(actionLogHeaderColumns(whitespaceBlocks)).not.toContain('Mines');
  expect(actionLogHeaderColumns(whitespaceBlocks)).toContain('Reason');
  expect(actionLogCell(whitespaceBlocks, 'Minefield log.', 'Reason')).toBe('');
  expect(actionLogHeaderColumns(whitespaceBlocks)).toContain('POI');
  expect(actionLogCell(whitespaceBlocks, 'Minefield log.', 'POI')).toBe('');
  expect(whitespaceBlocks).toContain('   ');
  expect(whitespaceBlocks).not.toContain('data-reason');
  expect(whitespaceBlocks).not.toContain('data-poi');
  expect(whitespaceBlocks).not.toContain('44');

  const fromType = mineLogEntry('combat.mine_placed', { mines: 2, poi_id: 'type-poi' }, { type: 'combat.mine_placed' });
  delete fromType.event_type;
  const typeStdout = renderActionLog(actionLogPage([fromType], 'combat'));
  expect(actionLogCell(typeStdout, 'combat.mine_placed', 'Event')).toBe('combat.mine_placed');
  expect(actionLogCell(typeStdout, 'Minefield log.', 'Mines')).toBe('2');
  expect(actionLogCell(typeStdout, 'Minefield log.', 'POI')).toBe('type-poi');

  const trimmed = renderActionLog(
    actionLogPage(
      [mineLogEntry('combat.mine_lost', { reason: 'gone', mines: -1 }, { event_type: ' combat.mine_lost ' })],
      'combat',
    ),
  );
  expect(actionLogCell(trimmed, 'Minefield log.', 'Event')).toBe('combat.mine_lost');
  expect(actionLogCell(trimmed, 'Minefield log.', 'Reason')).toBe('gone');
  expect(actionLogCell(trimmed, 'Minefield log.', 'Mines')).toBe('-1');
});

test('keeps customs outcome and poi beside mine cells and ignores poisoned display keys', () => {
  const stdout = renderActionLog(
    actionLogPage(
      [
        pirateEntry({
          credits_earned: 1500,
          damage: 1500,
          mines: 9,
          outcome: 'seized',
          poi_id: 'pirate-poi',
          reason: 'nope',
        }),
        customsEntry({
          outcome: 'seized',
          bounty: 0,
          poi_id: 'customs-poi',
          mines: 3,
          damage: 4,
          module_instance_id: 'mod-customs',
          reason: 'customs-reason',
          placer_id: 'customs-placer',
        }),
        mineLogEntry(
          'combat.mine_clear',
          {
            outcome: 'detonated',
            damage: 40,
            poi_id: 'mine-poi',
            credits_earned: 40,
            item_id: 'scrap_mine',
            quantity: 0,
          },
          { id: 982, summary: 'Mine detonated on the ship.' },
        ),
        mineLogEntry(
          'combat.mine_placed',
          {
            mines: 1,
            module_instance_id: 'mod-placed',
            rounds_remaining: 5,
            poi_id: 'placed-poi',
            outcome: 'recovered',
            damage: 9,
            placer_id: 'should-not-print',
            reason: 'should-not-print',
          },
          { id: 983, summary: 'Placed only.' },
        ),
      ],
      'combat',
    ),
  );
  expect(actionLogHeaderColumns(stdout)).not.toContain('Reason');
  expect(actionLogHeaderColumns(stdout)).not.toContain('Placer');
  expect(actionLogCell(stdout, 'Corsair', 'Credits')).toBe('1,500cr');
  expect(actionLogCell(stdout, 'Corsair', 'Damage')).toBe('');
  expect(actionLogCell(stdout, 'Corsair', 'Mines')).toBe('');
  expect(actionLogCell(stdout, 'Corsair', 'Outcome')).toBe('');
  expect(actionLogCell(stdout, 'Corsair', 'POI')).toBe('');
  expect(actionLogCell(stdout, 'Customs inspected', 'Outcome')).toBe('seized');
  expect(actionLogCell(stdout, 'Customs inspected', 'POI')).toBe('customs-poi');
  expect(actionLogCell(stdout, 'Customs inspected', 'Bounty')).toBe('0');
  expect(actionLogCell(stdout, 'Customs inspected', 'Mines')).toBe('');
  expect(actionLogCell(stdout, 'Customs inspected', 'Damage')).toBe('');
  expect(actionLogCell(stdout, 'Customs inspected', 'Module')).toBe('');
  expect(stdout).not.toContain('mod-customs');
  expect(stdout).not.toContain('customs-reason');
  expect(stdout).not.toContain('customs-placer');
  expect(actionLogCell(stdout, 'Mine detonated', 'Outcome')).toBe('detonated');
  expect(actionLogCell(stdout, 'Mine detonated', 'Damage')).toBe('40');
  expect(actionLogCell(stdout, 'Mine detonated', 'Credits')).toBe('');
  expect(actionLogCell(stdout, 'Mine detonated', 'Quantity')).toBe('0');
  expect(stdout).not.toContain('40cr');
  expect(actionLogCell(stdout, 'Placed only.', 'Mines')).toBe('1');
  expect(actionLogCell(stdout, 'Placed only.', 'Module')).toBe('mod-placed');
  expect(actionLogCell(stdout, 'Placed only.', 'Rounds')).toBe('5');
  expect(actionLogCell(stdout, 'Placed only.', 'Outcome')).toBe('');
  expect(actionLogCell(stdout, 'Placed only.', 'Damage')).toBe('');
  expect(stdout).not.toContain('should-not-print');

  const poisoned = renderActionLog(
    actionLogPage(
      [
        mineLogEntry(
          'combat.mine_placed',
          { mines: 2, module_instance_id: 'mod-real', rounds_remaining: 3, poi_id: 'poi-real' },
          {
            mines_display: 'poison-mines',
            module_display: 'poison-module',
            rounds_display: 'poison-rounds',
            poi_display: 'poison-poi',
            damage_display: 'poison-damage',
          },
        ),
        mineLogEntry(
          'combat.mine_clear',
          { outcome: 'failed', placer_id: 'placer-real', damage: 1 },
          {
            id: 984,
            summary: 'Clear display.',
            outcome_display: 'poison-outcome',
            placer_display: 'poison-placer',
            damage_display: 'poison-damage',
          },
        ),
        mineLogEntry(
          'combat.mine_lost',
          { reason: 'gone', mines: 1 },
          { id: 985, summary: 'Lost display.', reason_display: 'poison-reason' },
        ),
      ],
      'combat',
    ),
  );
  expect(actionLogCell(poisoned, 'Minefield log.', 'Mines')).toBe('2');
  expect(actionLogCell(poisoned, 'Minefield log.', 'Module')).toBe('mod-real');
  expect(actionLogCell(poisoned, 'Minefield log.', 'Rounds')).toBe('3');
  expect(actionLogCell(poisoned, 'Minefield log.', 'POI')).toBe('poi-real');
  expect(actionLogCell(poisoned, 'Clear display.', 'Outcome')).toBe('failed');
  expect(actionLogCell(poisoned, 'Clear display.', 'Placer')).toBe('placer-real');
  expect(actionLogCell(poisoned, 'Clear display.', 'Damage')).toBe('1');
  expect(actionLogCell(poisoned, 'Lost display.', 'Reason')).toBe('gone');
  expect(poisoned).not.toContain('poison');
});

test('keeps Direct supplied beside rent columns on a mixed action-log page', () => {
  const refuel = structuredClone(actionLogFactionRefuelFixture);
  const marlowe = refuel.entries[0];
  if (!marlowe) throw new Error('expected refuel row');
  const stdout = renderActionLog(
    actionLogPage([
      pirateEntry({ credits_earned: 1500 }),
      marlowe,
      rentEntry('other.rent_warning', rentCounters),
      missionEntry({ direct_supplied: true, base_name: 'Earth Station' }),
      missionEntry({ direct_supplied: false }, { id: 702, summary: 'Procurement payout, owner sourced.' }),
      missionEntry(
        { direct_supplied: true },
        {
          id: 801,
          event_type: 'ship.commission_completed',
          category: 'ship',
          summary: 'Commission hull delivered.',
        },
      ),
    ]),
  );
  const columns = actionLogHeaderColumns(stdout);
  for (const header of ['Credits', 'Owed', 'Missed', 'Grace', 'Facilities', 'Direct supplied', 'Base']) {
    expect(columns).toContain(header);
  }
  expectHeaderColumnsInOrder(actionLogHeader(stdout), [
    'Credits',
    'Owed',
    'Missed',
    'Grace',
    'Facilities',
    'Direct supplied',
    'Base',
  ]);
  const credits = columns.indexOf('Credits');
  expect(columns.slice(credits, credits + 7)).toEqual([
    'Credits',
    'Owed',
    'Missed',
    'Grace',
    'Facilities',
    'Direct supplied',
    'Base',
  ]);
  expect(actionLogCell(stdout, 'Shipyard', 'Direct supplied')).toBe('yes');
  expect(actionLogCell(stdout, 'owner sourced', 'Direct supplied')).toBe('');
  expect(actionLogCell(stdout, 'Corsair', 'Direct supplied')).toBe('');
  expect(actionLogCell(stdout, 'Marlowe', 'Direct supplied')).toBe('');
  expect(actionLogCell(stdout, 'Rent overdue', 'Direct supplied')).toBe('');
  expect(actionLogCell(stdout, 'Commission hull', 'Direct supplied')).toBe('');
  expect(actionLogCell(stdout, 'Rent overdue', 'Owed')).toBe('12,000cr');
  expect(actionLogCell(stdout, 'Corsair', 'Credits')).toBe('1,500cr');
});

test('lifts direct_supplied for mission.completed regardless of category', () => {
  const stdout = renderActionLog(
    actionLogPage([missionEntry({ direct_supplied: true }, { category: 'ship' })], 'ship'),
  );
  expect(actionLogCell(stdout, 'mission.completed', 'Direct supplied')).toBe('yes');
  expect(actionLogCell(stdout, 'mission.completed', 'Category')).toBe('ship');
});

test('keeps direct_supplied on json, yaml, structured, and compact output', () => {
  const fixture = actionLogPage([missionEntry({ direct_supplied: true, message: 'DETAIL_MESSAGE_TOKEN' })]);
  const cases = [
    { ...options, format: 'json' as const },
    { ...options, format: 'yaml' as const },
    { ...options, structured: true },
    { ...options, format: 'json' as const, compact: true },
  ];
  for (const renderOptions of cases) {
    const rendered = renderStructuredResult('get_action_log', fixture, renderOptions, context);
    expect(rendered.success).toBe(true);
    const stdout = rendered.stdout.join('\n');
    expect(stdout).not.toContain('direct_supplied_display');
    expect(stdout).not.toContain('Direct supplied');
    expect(stdout).toContain('DETAIL_MESSAGE_TOKEN');
    if (renderOptions.format === 'yaml') {
      expect(stdout).toContain('direct_supplied: true');
    } else {
      const parsed = JSON.parse(stdout) as {
        entries: Array<{ data: { direct_supplied?: unknown; message?: unknown } }>;
      };
      expect(parsed.entries[0]?.data.direct_supplied).toBe(true);
      expect(parsed.entries[0]?.data.message).toBe('DETAIL_MESSAGE_TOKEN');
      expect(stdout).toContain(renderOptions.compact ? '"direct_supplied":true' : '"direct_supplied": true');
    }
  }
  const human = renderActionLog(fixture);
  expect(actionLogCell(human, 'mission.completed', 'Direct supplied')).toBe('yes');
  expect(human).not.toContain('DETAIL_MESSAGE_TOKEN');
  expect(human).not.toContain('direct_supplied_display');
});

test('lifts order_id for trading.exchange_fill', () => {
  const stdout = renderActionLog(
    actionLogPage([fillEntry({ order_id: 'ord_resting_1', base_id: 'haven_exchange', base_name: 'Haven Exchange' })]),
  );
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).toContain('Order');
  expect(columns).toContain('Base');
  expect(columns[0]).toBe('ID');
  expect(actionLogCell(stdout, 'trading.exchange_fill', 'Order')).toBe('ord_resting_1');
  expect(actionLogCell(stdout, 'trading.exchange_fill', 'Base')).toBe('Haven Exchange');
  expect(actionLogCell(stdout, 'trading.exchange_fill', 'Event')).toBe('trading.exchange_fill');
  expect(actionLogCell(stdout, 'trading.exchange_fill', 'ID')).toBe('801');
  expect(columns[columns.indexOf('Order') + 1]).toBe('Base');
  expect(stdout).not.toContain('order_display');
});

test('lifts base_id when trading.exchange_fill has no base_name', () => {
  const stdout = renderActionLog(actionLogPage([fillEntry({ order_id: 'ord_resting_1', base_id: 'haven_exchange' })]));
  expect(actionLogCell(stdout, 'trading.exchange_fill', 'Base')).toBe('haven_exchange');
  expect(actionLogCell(stdout, 'trading.exchange_fill', 'Order')).toBe('ord_resting_1');
});

test('omits Order when trading.exchange_fill has no printable order_id', () => {
  const deleted = fillEntry(undefined);
  delete deleted.data;
  const pages = [
    fillEntry(undefined),
    fillEntry({}),
    deleted,
    fillEntry({ order_id: null }),
    fillEntry({ order_id: '' }),
  ];
  for (const entry of pages) {
    const stdout = renderActionLog(actionLogPage([entry]));
    const label = JSON.stringify(entry.data ?? null);
    expect(actionLogHeaderColumns(stdout), label).not.toContain('Order');
    expect(actionLogCell(stdout, 'trading.exchange_fill', 'Event'), label).toBe('trading.exchange_fill');
  }
});

test('leaves a blank Order cell beside a fill that omits order_id', () => {
  const stdout = renderActionLog(
    actionLogPage([
      fillEntry({ order_id: 'ord_resting_1' }),
      fillEntry(undefined, { id: 802, summary: 'Spot sell filled at Haven Exchange.' }),
    ]),
  );
  expect(actionLogHeaderColumns(stdout)).toContain('Order');
  expect(actionLogCell(stdout, 'Sell order filled', 'Order')).toBe('ord_resting_1');
  expect(actionLogCell(stdout, 'Spot sell', 'Order')).toBe('');
});

test('does not lift order_id off other events', () => {
  const events = [
    {
      event_type: 'trading.order_filled',
      category: 'trading',
      summary: 'Faction repair procurement filled.',
    },
    {
      event_type: 'trading.escrow_refunded',
      category: 'trading',
      summary: 'Modify-order buy-cross refund.',
    },
    {
      event_type: 'ship.buy_order_filled',
      category: 'ship',
      summary: 'Prospector buy order filled at Nova Terra Central.',
    },
    {
      event_type: 'combat.pirate_destroyed',
      category: 'combat',
      summary: 'Destroyed pirate Corsair.',
    },
  ] as const;
  for (const event of events) {
    const baseId = event.event_type === 'ship.buy_order_filled' ? 'nova-terra-central' : 'haven_exchange';
    for (const placement of ['data', 'entry'] as const) {
      const data = placement === 'data' ? { order_id: 'ord_resting_1', base_id: baseId } : { base_id: baseId };
      const entry = fillEntry(data, {
        event_type: event.event_type,
        category: event.category,
        summary: event.summary,
        ...(placement === 'entry' ? { order_id: 'ord_resting_1' } : {}),
      });
      const stdout = renderActionLog(actionLogPage([entry], event.category));
      const label = `${event.event_type} ${placement}`;
      expect(actionLogHeaderColumns(stdout), label).not.toContain('Order');
      expect(stdout, label).not.toContain('ord_resting_1');
      expect(actionLogCell(stdout, event.event_type, 'Event'), label).toBe(event.event_type);
      if (event.event_type === 'ship.buy_order_filled') {
        expect(actionLogCell(stdout, event.event_type, 'Base'), label).toBe('nova-terra-central');
      }
      if (event.event_type === 'trading.order_filled') {
        expect(actionLogCell(stdout, event.event_type, 'Base'), label).toBe('haven_exchange');
        expect(actionLogCell(stdout, event.event_type, 'Summary'), label).toBe(event.summary);
      }
    }
  }

  for (const entry of [
    pirateEntry({ order_id: 'ord_resting_1', credits_earned: 1500 }),
    pirateEntry({ credits_earned: 1500 }, { order_id: 'ord_resting_1' }),
  ]) {
    const pirate = renderActionLog(actionLogPage([entry], 'combat'));
    expect(actionLogHeaderColumns(pirate)).not.toContain('Order');
    expect(actionLogHeaderColumns(pirate)).toContain('Credits');
    expect(actionLogCell(pirate, 'Corsair', 'Credits')).toBe('1,500cr');
    expect(pirate).not.toContain('ord_resting_1');
  }
});

test('does not treat a prefix, different case, data event_type, or losing type as trading.exchange_fill', () => {
  const rejected = [
    fillEntry({ order_id: 'ord_resting_1' }, { event_type: 'trading.exchange_fill.extra' }),
    fillEntry({ order_id: 'ord_resting_1' }, { event_type: 'TRADING.EXCHANGE_FILL' }),
    fillEntry(
      { order_id: 'ord_resting_1' },
      {
        event_type: 'crafting.completed',
        data: { event_type: 'trading.exchange_fill', order_id: 'ord_resting_1' },
      },
    ),
    fillEntry(
      { order_id: 'ord_resting_1' },
      {
        event_type: 'crafting.completed',
        type: 'trading.exchange_fill',
      },
    ),
  ];
  for (const entry of rejected) {
    const stdout = renderActionLog(actionLogPage([entry]));
    expect(actionLogHeaderColumns(stdout), JSON.stringify(entry.event_type)).not.toContain('Order');
    expect(stdout, JSON.stringify(entry.event_type)).not.toContain('ord_resting_1');
  }
});

test('lifts order_id from type when event_type is absent and from a trimmed event type', () => {
  const order = { order_id: 'ord_resting_1' };
  const fromType = fillEntry(order, { type: 'trading.exchange_fill' });
  delete fromType.event_type;
  const typeStdout = renderActionLog(actionLogPage([fromType]));
  expect(actionLogCell(typeStdout, 'Sell order filled', 'Order')).toBe('ord_resting_1');
  expect(actionLogCell(typeStdout, 'Sell order filled', 'Event')).toBe('trading.exchange_fill');

  const emptyEvent = fillEntry(order, { type: 'trading.exchange_fill', event_type: '' });
  const emptyStdout = renderActionLog(actionLogPage([emptyEvent]));
  expect(actionLogCell(emptyStdout, 'Sell order filled', 'Order')).toBe('ord_resting_1');
  expect(actionLogCell(emptyStdout, 'Sell order filled', 'Event')).toBe('trading.exchange_fill');

  const whitespaceEvent = fillEntry(order, { type: 'trading.exchange_fill', event_type: '   ' });
  const whitespaceStdout = renderActionLog(actionLogPage([whitespaceEvent]));
  expect(actionLogCell(whitespaceStdout, 'Sell order filled', 'Order')).toBe('ord_resting_1');
  expect(actionLogCell(whitespaceStdout, 'Sell order filled', 'Event')).toBe('');

  const trimmed = renderActionLog(actionLogPage([fillEntry(order, { event_type: ' trading.exchange_fill ' })]));
  expect(actionLogCell(trimmed, 'Sell order filled', 'Order')).toBe('ord_resting_1');
  expect(actionLogCell(trimmed, 'Sell order filled', 'Event')).toBe('trading.exchange_fill');
});

test('prefers entry-level order_id over data except for null and empty string', () => {
  const entryWins = renderActionLog(actionLogPage([fillEntry({ order_id: 'ord_data' }, { order_id: 'ord_entry' })]));
  expect(actionLogCell(entryWins, 'Sell order filled', 'Order')).toBe('ord_entry');
  expect(entryWins).not.toContain('ord_data');

  const nullFallsThrough = renderActionLog(actionLogPage([fillEntry({ order_id: 'ord_data' }, { order_id: null })]));
  expect(actionLogCell(nullFallsThrough, 'Sell order filled', 'Order')).toBe('ord_data');

  const emptyFallsThrough = renderActionLog(actionLogPage([fillEntry({ order_id: 'ord_data' }, { order_id: '' })]));
  expect(actionLogCell(emptyFallsThrough, 'Sell order filled', 'Order')).toBe('ord_data');

  const whitespaceBlocks = renderActionLog(actionLogPage([fillEntry({ order_id: 'ord_data' }, { order_id: '   ' })]));
  expect(actionLogHeaderColumns(whitespaceBlocks)).not.toContain('Order');
  expect(whitespaceBlocks).not.toContain('ord_data');

  const numberBlocks = renderActionLog(actionLogPage([fillEntry({ order_id: 'ord_data' }, { order_id: 12 })]));
  expect(actionLogHeaderColumns(numberBlocks)).not.toContain('Order');
  expect(numberBlocks).not.toContain('ord_data');
});

test('omits Order for non-string order_id values', () => {
  const badValues: unknown[] = [
    0,
    12,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number('9007199254740993'),
    0n,
    9007199254740993n,
    true,
    false,
    { bad: true },
    ['ord_resting_1'],
  ];
  for (const value of badValues) {
    const label =
      typeof value === 'bigint' ? `${value}n` : typeof value === 'number' ? String(value) : JSON.stringify(value);
    const onData = renderActionLog(actionLogPage([fillEntry({ order_id: value })]));
    expect(actionLogHeaderColumns(onData), label).not.toContain('Order');
    expect(onData, label).not.toContain('9007199254740992');
    expect(onData, label).not.toContain('9007199254740993');
    expect(onData, label).not.toContain('[object Object]');
    expect(onData, label).not.toContain('true');
    expect(onData, label).not.toContain('false');
    expect(onData, label).not.toContain('ord_resting_1');

    const onEntry = renderActionLog(actionLogPage([fillEntry({ order_id: 'ord_data' }, { order_id: value })]));
    expect(actionLogHeaderColumns(onEntry), `entry ${label}`).not.toContain('Order');
    expect(onEntry, `entry ${label}`).not.toContain('ord_data');
    expect(onEntry, `entry ${label}`).not.toContain('9007199254740992');
    expect(onEntry, `entry ${label}`).not.toContain('9007199254740993');
    expect(onEntry, `entry ${label}`).not.toContain('[object Object]');
    expect(onEntry, `entry ${label}`).not.toContain('true');
    expect(onEntry, `entry ${label}`).not.toContain('false');
    expect(onEntry, `entry ${label}`).not.toContain('ord_resting_1');
  }
});

test('prints order_id strings without rewriting digits or extra lines', () => {
  const padded = renderActionLog(actionLogPage([fillEntry({ order_id: '  ord_resting_1  ' })]));
  expect(actionLogCell(padded, 'Sell order filled', 'Order')).toBe('ord_resting_1');

  const digits = renderActionLog(actionLogPage([fillEntry({ order_id: '007' })]));
  expect(actionLogCell(digits, 'Sell order filled', 'Order')).toBe('007');

  const unsafe = renderActionLog(actionLogPage([fillEntry({ order_id: '9007199254740993' })]));
  const unsafeCell = actionLogCell(unsafe, 'Sell order filled', 'Order');
  expect(unsafeCell).toBe('9007199254740993');
  expect(unsafeCell).not.toContain(',');

  const multiline = renderActionLog(actionLogPage([fillEntry({ order_id: 'ord_resting_1\nmore' })]));
  expect(actionLogCell(multiline, 'Sell order filled', 'Order')).toBe('ord_resting_1');
  expect(multiline).not.toContain('more');

  const crlf = renderActionLog(actionLogPage([fillEntry({ order_id: 'ord_resting_1\r\nmore' })]));
  expect(actionLogCell(crlf, 'Sell order filled', 'Order')).toBe('ord_resting_1');
  expect(crlf).not.toContain('more');

  for (const raw of ['ord 1', '0', 'false', '+1500', '1,500', '1e3'] as const) {
    const stdout = renderActionLog(actionLogPage([fillEntry({ order_id: raw })]));
    expect(actionLogCell(stdout, 'Sell order filled', 'Order'), raw).toBe(raw);
  }

  for (const raw of ['\nord_resting_1', '\r\nord_resting_1']) {
    const stdout = renderActionLog(actionLogPage([fillEntry({ order_id: raw })]));
    const label = JSON.stringify(raw);
    expect(actionLogHeaderColumns(stdout), label).not.toContain('Order');
    expect(stdout, label).not.toContain('ord_resting_1');
  }
});

test('does not parse order id out of the summary', () => {
  const summary = 'Order: ord_from_summary';
  const summaryOnly = renderActionLog(actionLogPage([fillEntry(undefined, { summary })]));
  expect(actionLogHeaderColumns(summaryOnly)).not.toContain('Order');
  expect(summaryOnly).toContain(summary);

  const withField = renderActionLog(
    actionLogPage([
      fillEntry(undefined, { summary, id: 801 }),
      fillEntry({ order_id: 'ord_resting_1' }, { id: 802, summary: 'Sell order filled at Haven Exchange.' }),
    ]),
  );
  expect(withField).toContain(summary);
  expect(actionLogCell(withField, summary, 'Order')).toBe('');
  expect(actionLogCell(withField, 'Sell order filled', 'Order')).toBe('ord_resting_1');
});

test('drops a poisoned order_display unless the fill order_id qualifies', () => {
  const poisonOnly = renderActionLog(actionLogPage([fillEntry(undefined, { order_display: 'poison' })]));
  expect(actionLogHeaderColumns(poisonOnly)).not.toContain('Order');
  expect(poisonOnly).not.toContain('poison');

  const poisonWithId = renderActionLog(
    actionLogPage([fillEntry({ order_id: 'ord_resting_1' }, { order_display: 'poison' })]),
  );
  expect(actionLogCell(poisonWithId, 'Sell order filled', 'Order')).toBe('ord_resting_1');
  expect(poisonWithId).not.toContain('poison');

  const otherEvent = renderActionLog(
    actionLogPage([
      fillEntry(
        { order_id: 'ord_resting_1' },
        {
          event_type: 'trading.order_filled',
          summary: 'Faction repair procurement filled.',
          order_display: 'poison',
          order_id: 'ord_resting_1',
        },
      ),
    ]),
  );
  expect(actionLogHeaderColumns(otherEvent)).not.toContain('Order');
  expect(otherEvent).not.toContain('poison');
  expect(otherEvent).not.toContain('ord_resting_1');
});

test('places Order after Direct supplied and before Base on a mixed action-log page', () => {
  const stdout = renderActionLog(
    actionLogPage([
      pirateEntry({ credits_earned: 1500 }),
      rentEntry('other.rent_warning', rentCounters),
      missionEntry({ direct_supplied: true, base_name: 'Earth Station' }),
      fillEntry({ order_id: 'ord_resting_1', base_id: 'haven_exchange' }),
      fillEntry(undefined, { id: 802, summary: 'Spot sell filled at Haven Exchange.' }),
      fillEntry(
        { order_id: 'ord_resting_1', base_id: 'nova-terra-central' },
        {
          id: 803,
          event_type: 'ship.buy_order_filled',
          category: 'ship',
          summary: 'Prospector buy order filled at Nova Terra Central.',
        },
      ),
    ]),
  );
  const columns = actionLogHeaderColumns(stdout);
  expectHeaderColumnsInOrder(actionLogHeader(stdout), [
    'Credits',
    'Owed',
    'Missed',
    'Grace',
    'Facilities',
    'Direct supplied',
    'Order',
    'Base',
  ]);
  const credits = columns.indexOf('Credits');
  expect(columns.slice(credits, credits + 8)).toEqual([
    'Credits',
    'Owed',
    'Missed',
    'Grace',
    'Facilities',
    'Direct supplied',
    'Order',
    'Base',
  ]);
  expect(actionLogCell(stdout, 'Corsair', 'Order')).toBe('');
  expect(actionLogCell(stdout, 'Rent overdue', 'Order')).toBe('');
  expect(actionLogCell(stdout, 'Shipyard', 'Order')).toBe('');
  expect(actionLogCell(stdout, 'Sell order filled', 'Order')).toBe('ord_resting_1');
  expect(actionLogCell(stdout, 'Spot sell', 'Order')).toBe('');
  expect(actionLogCell(stdout, 'Prospector', 'Order')).toBe('');
  expect(actionLogCell(stdout, 'Prospector', 'Base')).toBe('nova-terra-central');
  expect(actionLogDataIdCells(stdout)).toEqual(['501', '601', '701', '801', '802', '803']);
});

test('lifts order_id for trading.exchange_fill regardless of category', () => {
  const stdout = renderActionLog(
    actionLogPage([fillEntry({ order_id: 'ord_resting_1' }, { category: 'ship' })], 'ship'),
  );
  expect(actionLogCell(stdout, 'trading.exchange_fill', 'Order')).toBe('ord_resting_1');
  expect(actionLogCell(stdout, 'trading.exchange_fill', 'Category')).toBe('ship');
});

test('keeps order_id on json, yaml, structured, and compact output', () => {
  const fixture = actionLogPage([fillEntry({ order_id: 'ord_resting_1', message: 'DETAIL_MESSAGE_TOKEN' })]);
  const cases = [
    { ...options, format: 'json' as const },
    { ...options, format: 'yaml' as const },
    { ...options, structured: true },
    { ...options, format: 'json' as const, compact: true },
  ];
  for (const renderOptions of cases) {
    const rendered = renderStructuredResult('get_action_log', fixture, renderOptions, context);
    expect(rendered.success).toBe(true);
    const stdout = rendered.stdout.join('\n');
    expect(stdout).not.toContain('order_display');
    expect(stdout).not.toContain('Order');
    expect(stdout).toContain('DETAIL_MESSAGE_TOKEN');
    if (renderOptions.format === 'yaml') {
      expect(stdout).toContain('order_id: ord_resting_1');
    } else {
      const parsed = JSON.parse(stdout) as {
        entries: Array<{ data: { order_id?: unknown; message?: unknown } }>;
      };
      expect(parsed.entries[0]?.data.order_id).toBe('ord_resting_1');
      expect(parsed.entries[0]?.data.message).toBe('DETAIL_MESSAGE_TOKEN');
      expect(stdout).toContain(renderOptions.compact ? '"order_id":"ord_resting_1"' : '"order_id": "ord_resting_1"');
    }
  }
  const human = renderActionLog(fixture);
  expect(actionLogCell(human, 'trading.exchange_fill', 'Order')).toBe('ord_resting_1');
  expect(human).not.toContain('DETAIL_MESSAGE_TOKEN');
  expect(human).not.toContain('order_display');
});

test('renders the Order column for format text', () => {
  const fixture = actionLogPage([fillEntry({ order_id: 'ord_resting_1', base_id: 'haven_exchange' })]);
  const table = renderStructuredResult('get_action_log', structuredClone(fixture), options, context).stdout.join('\n');
  const text = renderStructuredResult(
    'get_action_log',
    structuredClone(fixture),
    { ...options, format: 'text' },
    context,
  ).stdout.join('\n');
  expect(text).toBe(table);
  expect(actionLogCell(text, 'Sell order filled', 'Order')).toBe('ord_resting_1');
});

test('truncates an order id longer than 80 characters', () => {
  const raw = 'o'.repeat(81);
  const stdout = renderActionLog(actionLogPage([fillEntry({ order_id: raw })]));
  const cell = actionLogCell(stdout, 'Sell order filled', 'Order');
  expect(cell).toBe(`${'o'.repeat(77)}...`);
  expect(cell).not.toBe(raw);
});

function roundsEntry(
  data: Record<string, unknown> | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 901,
    created_at: '2026-11-01T12:00:00.000Z',
    event_type: 'skill.level_up',
    category: 'skill',
    summary: 'Loaded rounds returned.',
    ...(data === undefined ? {} : { data }),
    ...extra,
  };
}

test('prints action-log item_id and quantity from data, including an explicit 0', () => {
  const stdout = renderActionLog(
    actionLogPage([
      roundsEntry({ item_id: 'ammo_kinetic', quantity: 0, item_name: 'Kinetic Rounds' }),
      roundsEntry({ item_id: 'ammo_siege', quantity: 1500 }, { id: 902, summary: 'Second battery returned rounds.' }),
    ]),
  );
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).toContain('Item ID');
  expect(columns).toContain('Quantity');
  expect(columns.indexOf('Quantity')).toBe(columns.indexOf('Item ID') + 1);
  expect(columns.indexOf('Item ID')).toBeGreaterThan(columns.indexOf('Event'));
  expect(actionLogCell(stdout, 'Loaded rounds returned.', 'Item ID')).toBe('ammo_kinetic');
  expect(actionLogCell(stdout, 'Loaded rounds returned.', 'Quantity')).toBe('0');
  expect(actionLogCell(stdout, 'Second battery', 'Item ID')).toBe('ammo_siege');
  expect(actionLogCell(stdout, 'Second battery', 'Quantity')).toBe('1,500');
  expect(actionLogCell(stdout, 'Loaded rounds returned.', 'Event')).toBe('skill.level_up');
  expect(actionLogCell(stdout, 'Loaded rounds returned.', 'ID')).toBe('901');
  expect(stdout).not.toContain('Kinetic Rounds');
  expect(columns).not.toContain('Ammo');
  expect(columns).not.toContain('Destination');
  expect(columns).not.toContain('Name');
  expect(stdout).not.toContain('item_id_display');
  expect(stdout).not.toContain('quantity_display');
});

test('prints action-log item_id and quantity from the entry when data omits them', () => {
  const stdout = renderActionLog(actionLogPage([roundsEntry(undefined, { item_id: 'ammo_kinetic', quantity: 0 })]));
  expect(actionLogCell(stdout, 'Loaded rounds returned.', 'Item ID')).toBe('ammo_kinetic');
  expect(actionLogCell(stdout, 'Loaded rounds returned.', 'Quantity')).toBe('0');
  expect(actionLogCell(stdout, 'Loaded rounds returned.', 'Event')).toBe('skill.level_up');
});

test('prefers entry item_id and quantity over data except for null and empty string', () => {
  const entryWins = renderActionLog(
    actionLogPage([roundsEntry({ item_id: 'from_data', quantity: 4 }, { item_id: 'from_entry', quantity: 0 })]),
  );
  expect(actionLogCell(entryWins, 'Loaded rounds returned.', 'Item ID')).toBe('from_entry');
  expect(actionLogCell(entryWins, 'Loaded rounds returned.', 'Quantity')).toBe('0');

  const emptyFallsThrough = renderActionLog(
    actionLogPage([roundsEntry({ item_id: 'from_data', quantity: 4 }, { item_id: '', quantity: '' })]),
  );
  expect(actionLogCell(emptyFallsThrough, 'Loaded rounds returned.', 'Item ID')).toBe('from_data');
  expect(actionLogCell(emptyFallsThrough, 'Loaded rounds returned.', 'Quantity')).toBe('4');

  const nullFallsThrough = renderActionLog(
    actionLogPage([roundsEntry({ item_id: 'from_data', quantity: 4 }, { item_id: null, quantity: null })]),
  );
  expect(actionLogCell(nullFallsThrough, 'Loaded rounds returned.', 'Item ID')).toBe('from_data');
  expect(actionLogCell(nullFallsThrough, 'Loaded rounds returned.', 'Quantity')).toBe('4');

  const whitespaceBlocks = renderActionLog(
    actionLogPage([roundsEntry({ item_id: 'from_data', quantity: 4 }, { item_id: '   ', quantity: '   ' })]),
  );
  expect(actionLogHeaderColumns(whitespaceBlocks)).not.toContain('Item ID');
  expect(actionLogHeaderColumns(whitespaceBlocks)).not.toContain('Quantity');
  expect(whitespaceBlocks).not.toContain('from_data');
});

test('omits Item ID and Quantity independently when a row does not send that key', () => {
  const itemOnly = renderActionLog(actionLogPage([roundsEntry({ item_id: 'ammo_kinetic' })]));
  expect(actionLogHeaderColumns(itemOnly)).toContain('Item ID');
  expect(actionLogHeaderColumns(itemOnly)).not.toContain('Quantity');

  const quantityOnly = renderActionLog(actionLogPage([roundsEntry({ quantity: 0 })]));
  expect(actionLogHeaderColumns(quantityOnly)).not.toContain('Item ID');
  expect(actionLogHeaderColumns(quantityOnly)).toContain('Quantity');
  expect(actionLogCell(quantityOnly, 'Loaded rounds returned.', 'Quantity')).toBe('0');

  const mixed = renderActionLog(
    actionLogPage([
      roundsEntry({ item_id: 'ammo_kinetic', quantity: 12 }),
      roundsEntry(undefined, { id: 902, summary: 'No round fields.' }),
      roundsEntry({ quantity: 0 }, { id: 903, summary: 'Quantity only.' }),
    ]),
  );
  expect(actionLogHeaderColumns(mixed)).toContain('Item ID');
  expect(actionLogHeaderColumns(mixed)).toContain('Quantity');
  expect(actionLogCell(mixed, 'No round fields.', 'Item ID')).toBe('');
  expect(actionLogCell(mixed, 'No round fields.', 'Quantity')).toBe('');
  expect(actionLogCell(mixed, 'Quantity only.', 'Item ID')).toBe('');
  expect(actionLogCell(mixed, 'Quantity only.', 'Quantity')).toBe('0');
  expect(actionLogCell(mixed, 'Loaded rounds returned.', 'Quantity')).toBe('12');
});

test('omits Item ID and Quantity when no action-log row sends them', () => {
  for (const fixture of [
    actionLogFixture,
    actionLogCursorFixture,
    actionLogPersonnelCaptureFixture,
    actionLogFactionRefuelFixture,
    actionLogFreightEscrowFixture,
    actionLogPirateDestroyedFixture,
  ]) {
    const columns = actionLogHeaderColumns(renderActionLog(structuredClone(fixture)));
    expect(columns).not.toContain('Item ID');
    expect(columns).not.toContain('Quantity');
  }

  const absent = renderActionLog(actionLogPage([roundsEntry(undefined), roundsEntry({})]));
  expect(actionLogHeaderColumns(absent)).not.toContain('Item ID');
  expect(actionLogHeaderColumns(absent)).not.toContain('Quantity');
  expect(absent).toContain('Loaded rounds returned.');
});

test('prints action-log quantity 0 for bigint and digit strings and skips values that are not a quantity', () => {
  const printed: Array<{ quantity: unknown; expected: string }> = [
    { quantity: 0n, expected: '0' },
    { quantity: 9007199254740993n, expected: 9007199254740993n.toLocaleString() },
    { quantity: '0', expected: '0' },
    { quantity: '  12  ', expected: '12' },
    { quantity: 1.5, expected: (1.5).toLocaleString() },
  ];
  for (const { quantity, expected } of printed) {
    const stdout = renderActionLog(actionLogPage([roundsEntry({ item_id: 'ammo_kinetic', quantity })]));
    expect(actionLogCell(stdout, 'Loaded rounds returned.', 'Quantity'), String(quantity)).toBe(expected);
    expect(stdout, String(quantity)).not.toContain('9007199254740992');
  }

  const junk: unknown[] = [
    null,
    '',
    '   ',
    'nope',
    '1.5',
    true,
    false,
    {},
    [],
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number('9007199254740993'),
  ];
  for (const quantity of junk) {
    const label = typeof quantity === 'bigint' ? `${quantity}n` : JSON.stringify(quantity);
    const stdout = renderActionLog(actionLogPage([roundsEntry({ quantity })]));
    expect(actionLogHeaderColumns(stdout), label).not.toContain('Quantity');
    expect(stdout, label).not.toContain('[object Object]');
    expect(stdout, label).not.toContain('9007199254740992');
    expect(stdout, label).not.toContain('9007199254740993');
    expect(stdout, label).not.toContain('NaN');
    expect(stdout, label).not.toContain('Infinity');
  }
});

test('does not parse item_id or quantity out of the action-log summary', () => {
  const summary = 'Returned item_id=ammo_kinetic quantity=12';
  const stdout = renderActionLog(actionLogPage([roundsEntry(undefined, { summary })]));
  expect(actionLogHeaderColumns(stdout)).not.toContain('Item ID');
  expect(actionLogHeaderColumns(stdout)).not.toContain('Quantity');
  expect(stdout).toContain(summary);
});

test('drops poisoned item and quantity display fields unless the sent keys qualify', () => {
  const poisonOnly = renderActionLog(
    actionLogPage([roundsEntry(undefined, { item_id_display: 'poison', quantity_display: 'poison' })]),
  );
  expect(actionLogHeaderColumns(poisonOnly)).not.toContain('Item ID');
  expect(actionLogHeaderColumns(poisonOnly)).not.toContain('Quantity');
  expect(poisonOnly).not.toContain('poison');

  const withKeys = renderActionLog(
    actionLogPage([
      roundsEntry(
        { item_id: 'ammo_kinetic', quantity: 0 },
        { item_id_display: 'poison-item', quantity_display: 'poison-qty' },
      ),
    ]),
  );
  expect(actionLogCell(withKeys, 'Loaded rounds returned.', 'Item ID')).toBe('ammo_kinetic');
  expect(actionLogCell(withKeys, 'Loaded rounds returned.', 'Quantity')).toBe('0');
  expect(withKeys).not.toContain('poison');
});

test('trims an action-log item id and keeps quantity beside a sibling without those keys', () => {
  const stdout = renderActionLog(
    actionLogPage([
      roundsEntry({ item_id: '  ammo_kinetic  \nignored', quantity: 0 }),
      pirateEntry({ credits_earned: 1500 }),
    ]),
  );
  expect(actionLogCell(stdout, 'Loaded rounds returned.', 'Item ID')).toBe('ammo_kinetic');
  expect(actionLogCell(stdout, 'Loaded rounds returned.', 'Quantity')).toBe('0');
  expect(actionLogCell(stdout, 'Corsair', 'Item ID')).toBe('');
  expect(actionLogCell(stdout, 'Corsair', 'Quantity')).toBe('');
  expect(actionLogCell(stdout, 'Corsair', 'Credits')).toBe('1,500cr');
  expect(stdout).not.toContain('ignored');
  const columns = actionLogHeaderColumns(stdout);
  expect(columns.indexOf('Quantity')).toBeGreaterThan(columns.indexOf('Credits'));
});

test('keeps action-log item_id and quantity on json, yaml, structured, and compact output', () => {
  const fixture = actionLogPage([
    roundsEntry({ item_id: 'ammo_kinetic', quantity: 0, message: 'DETAIL_MESSAGE_TOKEN' }),
  ]);
  const cases = [
    { ...options, format: 'json' as const },
    { ...options, format: 'yaml' as const },
    { ...options, structured: true },
    { ...options, format: 'json' as const, compact: true },
  ];
  for (const renderOptions of cases) {
    const rendered = renderStructuredResult('get_action_log', fixture, renderOptions, context);
    expect(rendered.success).toBe(true);
    const stdout = rendered.stdout.join('\n');
    expect(stdout).not.toContain('item_id_display');
    expect(stdout).not.toContain('quantity_display');
    expect(stdout).not.toContain('Item ID');
    expect(stdout).not.toContain('Quantity');
    expect(stdout).toContain('DETAIL_MESSAGE_TOKEN');
    if (renderOptions.format === 'yaml') {
      expect(stdout).toContain('item_id: ammo_kinetic');
      expect(stdout).toContain('quantity: 0');
    } else {
      const parsed = JSON.parse(stdout) as {
        entries: Array<{ data: { item_id?: unknown; quantity?: unknown; message?: unknown } }>;
      };
      expect(parsed.entries[0]?.data.item_id).toBe('ammo_kinetic');
      expect(parsed.entries[0]?.data.quantity).toBe(0);
      expect(parsed.entries[0]?.data.message).toBe('DETAIL_MESSAGE_TOKEN');
    }
  }
  const human = renderActionLog(fixture);
  expect(actionLogCell(human, 'Loaded rounds returned.', 'Item ID')).toBe('ammo_kinetic');
  expect(actionLogCell(human, 'Loaded rounds returned.', 'Quantity')).toBe('0');
  expect(human).not.toContain('DETAIL_MESSAGE_TOKEN');
});

test('truncates an action-log item id longer than 80 characters', () => {
  const raw = `ammo_${'k'.repeat(80)}`;
  const stdout = renderActionLog(actionLogPage([roundsEntry({ item_id: raw, quantity: 1 })]));
  const cell = actionLogCell(stdout, 'Loaded rounds returned.', 'Item ID');
  expect(cell).toBe(`${raw.slice(0, 77)}...`);
  expect(cell).not.toBe(raw);
  expect(actionLogCell(stdout, 'Loaded rounds returned.', 'Quantity')).toBe('1');
});

test('renders shipping.claim_paid station paid and shortfall from action-log data', () => {
  const stdout = renderActionLog(structuredClone(actionLogFreightEscrowFixture));
  expect(actionLogHeaderColumns(stdout)).toEqual([
    'ID',
    'Timestamp',
    'Summary',
    'Category',
    'Event',
    'Station paid',
    'Shortfall',
  ]);
  expect(actionLogCell(stdout, 'claim in full', 'Station paid')).toBe('8,000cr');
  expect(actionLogCell(stdout, 'claim in full', 'Shortfall')).toBe('0cr');
  expect(actionLogCell(stdout, 'part of the claim', 'Station paid')).toBe('1,500cr');
  expect(actionLogCell(stdout, 'part of the claim', 'Shortfall')).toBe('6,500cr');
  expect(actionLogCell(stdout, 'trading.escrow_refunded', 'Event')).toBe('trading.escrow_refunded');
  expect(actionLogCell(stdout, 'trading.escrow_refunded', 'Station paid')).toBe('');
  expect(actionLogCell(stdout, 'trading.escrow_refunded', 'Shortfall')).toBe('');
});

test('omits Station paid and Shortfall when shipping.claim_paid data lacks both keys', () => {
  const fixture = structuredClone(actionLogFreightEscrowFixture);
  for (const entry of fixture.entries) {
    if (!('data' in entry) || entry.data === undefined) continue;
    const data = entry.data as { station_paid?: unknown; shortfall?: unknown };
    delete data.station_paid;
    delete data.shortfall;
  }
  const stdout = renderActionLog(fixture);
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).not.toContain('Station paid');
  expect(columns).not.toContain('Shortfall');
  expect(actionLogCell(stdout, 'claim in full', 'Event')).toBe('shipping.claim_paid');
});

test('omits Station paid and Shortfall for faction freight events', () => {
  const events = [
    'faction.freight_fee_earned',
    'faction.freight_premium_earned',
    'faction.freight_claim_paid',
    'faction.freight_debt_repaid',
  ] as const;
  const stdout = renderActionLog(
    actionLogPage(
      events.map((eventType, index) => ({
        id: 500 + index,
        created_at: `2026-09-23T13:0${index}:00.000Z`,
        category: 'faction',
        event_type: eventType,
        summary: eventType,
      })),
      'faction',
    ),
  );
  const columns = actionLogHeaderColumns(stdout);
  expect(columns).not.toContain('Station paid');
  expect(columns).not.toContain('Shortfall');
  for (const eventType of events) {
    expect(actionLogCell(stdout, eventType, 'Event')).toBe(eventType);
  }
});

test('does not lift shortfall or station_paid off a non-claim event', () => {
  const stdout = renderActionLog(
    actionLogPage(
      [
        {
          id: 410,
          created_at: '2026-09-23T12:20:00.000Z',
          summary: 'Crafted a plate.',
          category: 'crafting',
          event_type: 'crafting.completed',
          data: { shortfall: 5, station_paid: 10 },
        },
      ],
      'crafting',
    ),
  );
  expect(actionLogHeaderColumns(stdout)).not.toContain('Station paid');
  expect(actionLogHeaderColumns(stdout)).not.toContain('Shortfall');
  expect(actionLogCell(stdout, 'crafting.completed', 'Event')).toBe('crafting.completed');
  expect(stdout).not.toContain('10cr');
  expect(stdout).not.toContain('5cr');
});

test('does not treat a prefix, different case, data event_type, or losing type as a claim', () => {
  const rejected = [
    { event_type: 'shipping.claim_paid.extra' },
    { event_type: 'SHIPPING.CLAIM_PAID' },
    {
      event_type: 'crafting.completed',
      data: { event_type: 'shipping.claim_paid', station_paid: 10, shortfall: 5 },
    },
    {
      event_type: 'crafting.completed',
      type: 'shipping.claim_paid',
      data: { station_paid: 10, shortfall: 5 },
    },
  ];
  for (const extra of rejected) {
    const stdout = renderActionLog(actionLogPage([claimEntry({ station_paid: 10, shortfall: 5 }, extra)]));
    expect(actionLogHeaderColumns(stdout), JSON.stringify(extra)).not.toContain('Station paid');
    expect(actionLogHeaderColumns(stdout), JSON.stringify(extra)).not.toContain('Shortfall');
  }
});

test('lifts claim credits from type when event_type is absent', () => {
  const stdout = renderActionLog(
    actionLogPage([
      {
        id: 411,
        created_at: '2026-09-23T12:25:00.000Z',
        summary: 'Typed claim.',
        category: 'shipping',
        type: 'shipping.claim_paid',
        data: { station_paid: 8000, shortfall: 0 },
      },
    ]),
  );
  expect(actionLogCell(stdout, 'Typed claim.', 'Event')).toBe('shipping.claim_paid');
  expect(actionLogCell(stdout, 'Typed claim.', 'Station paid')).toBe('8,000cr');
  expect(actionLogCell(stdout, 'Typed claim.', 'Shortfall')).toBe('0cr');
});

test('keeps Station paid and Shortfall on a mixed action-log page', () => {
  const fixture = structuredClone(actionLogFreightEscrowFixture);
  const claim = fixture.entries[0];
  if (!claim) throw new Error('expected claim row');
  const stdout = renderActionLog(
    actionLogPage([
      claim,
      {
        id: 1,
        created_at: '2026-05-23T15:04:05.000Z',
        summary: 'Completed basic iron smelting.',
        category: 'crafting',
        event_type: 'crafting.completed',
        data: { job_id: 'job-craft-1', mode: 'craft', storage: 'faction' },
      },
    ]),
  );
  expect(actionLogHeaderColumns(stdout)).toContain('Station paid');
  expect(actionLogHeaderColumns(stdout)).toContain('Shortfall');
  expect(actionLogCell(stdout, 'crafting.completed', 'Station paid')).toBe('');
  expect(actionLogCell(stdout, 'crafting.completed', 'Shortfall')).toBe('');
  expect(actionLogCell(stdout, 'claim in full', 'Station paid')).toBe('8,000cr');
});

test('inserts Station paid and Shortfall after Cost and before Base', () => {
  const stdout = renderActionLog(
    actionLogPage([
      {
        id: 201,
        created_at: '2026-09-03T10:00:00.000Z',
        summary: 'Hired 4 crew and 2 marines at Earth Station.',
        category: 'ship',
        event_type: 'ship.recruit_personnel',
        data: { cost: 900, base_name: 'Earth Station' },
      },
      claimEntry({ station_paid: 8000, shortfall: 0 }, { id: 402 }),
    ]),
  );
  expectHeaderColumnsInOrder(actionLogHeader(stdout), ['Cost', 'Station paid', 'Shortfall', 'Base']);
  const columns = actionLogHeaderColumns(stdout);
  const cost = columns.indexOf('Cost');
  expect(columns.slice(cost, cost + 4)).toEqual(['Cost', 'Station paid', 'Shortfall', 'Base']);
});

test('renders Station paid and Shortfall 0 as 0cr', () => {
  const fixture = structuredClone(actionLogFreightEscrowFixture);
  for (const entry of fixture.entries) {
    if (!('data' in entry) || entry.data === undefined) continue;
    entry.data.station_paid = 0;
    entry.data.shortfall = 0;
  }
  const stdout = renderActionLog(fixture);
  expect(actionLogCell(stdout, 'claim in full', 'Station paid')).toBe('0cr');
  expect(actionLogCell(stdout, 'claim in full', 'Shortfall')).toBe('0cr');
  expect(actionLogCell(stdout, 'part of the claim', 'Station paid')).toBe('0cr');
  expect(actionLogCell(stdout, 'part of the claim', 'Shortfall')).toBe('0cr');

  const zeroBigint = renderActionLog(actionLogPage([claimEntry({ station_paid: 0n, shortfall: 0n })]));
  expect(actionLogCell(zeroBigint, 'shipping.claim_paid', 'Station paid')).toBe('0cr');
  expect(actionLogCell(zeroBigint, 'shipping.claim_paid', 'Shortfall')).toBe('0cr');
});

test('shows Station paid and Shortfall only for the key that formatted', () => {
  const paidOnly = renderActionLog(actionLogPage([claimEntry({ station_paid: 0 })]));
  expect(actionLogHeaderColumns(paidOnly)).toContain('Station paid');
  expect(actionLogHeaderColumns(paidOnly)).not.toContain('Shortfall');
  expect(actionLogCell(paidOnly, 'shipping.claim_paid', 'Station paid')).toBe('0cr');

  const shortOnly = renderActionLog(actionLogPage([claimEntry({ shortfall: 6500 })]));
  expect(actionLogHeaderColumns(shortOnly)).not.toContain('Station paid');
  expect(actionLogHeaderColumns(shortOnly)).toContain('Shortfall');
  expect(actionLogCell(shortOnly, 'shipping.claim_paid', 'Shortfall')).toBe('6,500cr');
});

test('prefers entry-level station_paid over data.station_paid', () => {
  const fixture = structuredClone(actionLogFreightEscrowFixture);
  const entry = fixture.entries[0];
  if (!entry || !('data' in entry) || entry.data === undefined) throw new Error('expected claim row');
  Object.assign(entry, { station_paid: 10 });
  entry.data.station_paid = 99;
  const stdout = renderActionLog(fixture);
  expect(actionLogCell(stdout, 'claim in full', 'Station paid')).toBe('10cr');
  expect(actionLogCell(stdout, 'claim in full', 'Shortfall')).toBe('0cr');
  expect(stdout).not.toContain('99');
});

test('does not fall through a whitespace entry station_paid to data', () => {
  const stdout = renderActionLog(
    actionLogPage([
      claimEntry({ station_paid: 8000, shortfall: 0 }, { station_paid: '   ', summary: 'Whitespace beats data.' }),
    ]),
  );
  expect(actionLogHeaderColumns(stdout)).not.toContain('Station paid');
  expect(actionLogCell(stdout, 'Whitespace beats data.', 'Shortfall')).toBe('0cr');
  expect(stdout).not.toContain('8,000cr');
});

test('formats out-of-range bigint station_paid without rounding', () => {
  const stdout = renderActionLog(actionLogPage([claimEntry({ station_paid: 9007199254740993n, shortfall: 0n })]));
  const cell = actionLogCell(stdout, 'shipping.claim_paid', 'Station paid');
  expect(cell).toBe(`${(9007199254740993n).toLocaleString()}cr`);
  expect(cell?.replace(/\D/g, '')).toContain('9007199254740993');
  expect(cell).not.toContain('9007199254740992');
  expect(actionLogCell(stdout, 'shipping.claim_paid', 'Shortfall')).toBe('0cr');
});

test('formats digit-string claim credits without rounding', () => {
  const cases: Array<{ raw: unknown; expected: string; digits?: string }> = [
    {
      raw: '9007199254740993',
      expected: `${BigInt('9007199254740993').toLocaleString()}cr`,
      digits: '9007199254740993',
    },
    { raw: '0', expected: '0cr' },
    { raw: '+1500', expected: '1,500cr' },
    { raw: '007', expected: '7cr' },
    { raw: '-1500', expected: `${BigInt('-1500').toLocaleString()}cr` },
    { raw: '000', expected: '0cr' },
    { raw: '-0', expected: '0cr' },
    { raw: '+0', expected: '0cr' },
    { raw: '  1500  ', expected: '1,500cr' },
    { raw: -1500, expected: '-1,500cr' },
  ];
  for (const { raw, expected, digits } of cases) {
    const stdout = renderActionLog(actionLogPage([claimEntry({ station_paid: raw, shortfall: raw })]));
    const cell = actionLogCell(stdout, 'shipping.claim_paid', 'Station paid');
    expect(cell, String(raw)).toBe(expected);
    expect(actionLogCell(stdout, 'shipping.claim_paid', 'Shortfall'), String(raw)).toBe(expected);
    if (digits) expect(cell?.replace(/\D/g, '')).toContain(digits);
    expect(cell).not.toContain('9007199254740992');
  }
});

test('does not format non-integer station_paid or shortfall as credits', () => {
  const badValues: unknown[] = [
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    true,
    false,
    '',
    '   ',
    'nope',
    '1e3',
    '0x10',
    '1.5',
    '15 00',
    '+',
    Number('9007199254740993'),
    null,
    undefined,
    { amount: 1 },
  ];
  for (const value of badValues) {
    const stdout = renderActionLog(actionLogPage([claimEntry({ station_paid: value, shortfall: value })]));
    const columns = actionLogHeaderColumns(stdout);
    expect(columns, String(value)).not.toContain('Station paid');
    expect(columns, String(value)).not.toContain('Shortfall');
    expect(actionLogCell(stdout, 'shipping.claim_paid', 'Event')).toBe('shipping.claim_paid');
    expect(stdout).not.toContain('1.5');
    expect(stdout).not.toContain('1,000cr');
    expect(stdout).not.toContain('9007199254740992');
  }

  const mixed = renderActionLog(
    actionLogPage([
      claimEntry({ station_paid: 1.5, shortfall: 6500 }, { id: 401, summary: 'Partial numbers.' }),
      claimEntry({ station_paid: 8000, shortfall: 'nope' }, { id: 402, summary: 'Whole station paid.' }),
    ]),
  );
  expect(actionLogHeaderColumns(mixed)).toContain('Station paid');
  expect(actionLogHeaderColumns(mixed)).toContain('Shortfall');
  expect(actionLogCell(mixed, 'Partial numbers.', 'Station paid')).toBe('');
  expect(actionLogCell(mixed, 'Partial numbers.', 'Shortfall')).toBe('6,500cr');
  expect(actionLogCell(mixed, 'Whole station paid.', 'Station paid')).toBe('8,000cr');
  expect(actionLogCell(mixed, 'Whole station paid.', 'Shortfall')).toBe('');
  expect(mixed).not.toContain('1.5');
  expect(mixed).not.toContain('nope');
});

test('renders ranch status as a dashboard with feed and production tables', () => {
  const rendered = renderStructuredResult(
    'facility_ranch_status',
    structuredClone(ranchStatusFixture),
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Wildlife Ranch ===');
  expect(stdout).toContain('Facility: Ember Grazer Corral (ranch-ember-1)');
  expect(stdout).toContain('Location: Cinder Outpost (cinder_outpost)');
  expect(stdout).toContain('Habitat: Cinder Iron Belt (cinder_iron_belt)');
  expect(stdout).toContain('Species: Ember Grazer (ember_grazer)');
  expect(stdout).toContain('Herd: 18 / 24');
  expect(stdout).toContain('Range health: 75% | Fed: 50% | Supplies: no');
  expect(stdout).toContain('Growth: 1.5/cycle | Cull target: disabled (0) | Cull cap: 4/cycle');
  expect(stdout).toContain('Domestication: inactive | Reserve: 0');
  expect(stdout).toContain('=== Feed ===');
  expect(stdout).toContain('iron_ore');
  expect(stdout).toContain('Cycles Left');
  expect(stdout).not.toContain('Deposit covers');
  expect(stdout).toContain('=== Production ===');
  expect(stdout).toContain('ember_grazer_meat');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toMatch(/NaN|undefined|\[object Object\]/);
});

function ranchFeedHeader(stdout: string): string | undefined {
  return stdout
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Resource') && line.includes('Cycles Left'));
}

function ranchFeedColumns(stdout: string): string[] {
  const header = ranchFeedHeader(stdout);
  expect(header).toBeDefined();
  return (header ?? '')
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);
}

function ranchFeedCell(stdout: string, resource: string, column: string): string | undefined {
  const header = ranchFeedHeader(stdout);
  const row = stdout
    .split('\n')
    .find(
      (line) => line.includes('|') && line.includes(resource) && !line.includes('---') && !line.includes('Resource'),
    );
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

function ranchFeedFixture(
  rows: Array<Record<string, unknown>>,
  patch: { supplies_ok?: boolean; message?: string } = {},
): typeof ranchStatusFixture {
  const fixture = structuredClone(ranchStatusFixture);
  if (patch.supplies_ok !== undefined) fixture.supplies_ok = patch.supplies_ok;
  if (patch.message !== undefined) fixture.message = patch.message;
  fixture.feed = rows as typeof fixture.feed;
  return fixture;
}

function renderRanchStatus(fixture: typeof ranchStatusFixture): string {
  return renderStructuredResult('facility_ranch_status', fixture, options, context).stdout.join('\n');
}

test('prints Deposit covers yes or no after Cycles Left and does not copy other fields', () => {
  const stdout = renderRanchStatus(
    ranchFeedFixture(
      [
        {
          resource: 'iron_ore',
          per_cycle: 2,
          stocked: 10,
          cycles_left: 5,
          deposit_covers_next_cycle: true,
        },
        {
          resource: 'water',
          per_cycle: 0,
          stocked: 0,
          cycles_left: -1,
          deposit_covers_next_cycle: false,
        },
        { resource: 'grain', per_cycle: 4, stocked: 8, cycles_left: 2 },
        { resource: 'dust', per_cycle: 1, stocked: 3, cycles_left: 3, deposit_covers_next_cycle: 'yes' },
        { resource: 'silicate', per_cycle: 7, stocked: 9, cycles_left: 1, deposit_covers_next_cycle: 1 },
      ],
      { supplies_ok: true, message: 'The deposit covers the next cycle: yes.' },
    ),
  );
  const columns = ranchFeedColumns(stdout);

  expect(stdout).toContain('=== Wildlife Ranch ===');
  expect(stdout).toContain('Supplies: yes');
  expect(stdout).toContain('The deposit covers the next cycle: yes.');
  expect(columns.indexOf('Deposit covers')).toBe(columns.indexOf('Cycles Left') + 1);
  expect(ranchFeedCell(stdout, 'iron_ore', 'Deposit covers')).toBe('yes');
  expect(ranchFeedCell(stdout, 'iron_ore', 'Per Cycle')).toBe('2');
  expect(ranchFeedCell(stdout, 'iron_ore', 'Stocked')).toBe('10');
  expect(ranchFeedCell(stdout, 'water', 'Deposit covers')).toBe('no');
  expect(ranchFeedCell(stdout, 'water', 'Per Cycle')).toBe('0');
  expect(ranchFeedCell(stdout, 'grain', 'Deposit covers')).toBe('');
  expect(ranchFeedCell(stdout, 'dust', 'Deposit covers')).toBe('');
  expect(ranchFeedCell(stdout, 'silicate', 'Deposit covers')).toBe('');
  expect(stdout).not.toContain('true');
  expect(stdout).not.toContain('false');
  expect(stdout).not.toContain('grazed');
});

test('opens Deposit covers when the only sent boolean is false', () => {
  const stdout = renderRanchStatus(
    ranchFeedFixture([
      { resource: 'iron_ore', per_cycle: 2, stocked: 100, cycles_left: 50, deposit_covers_next_cycle: false },
    ]),
  );

  expect(ranchFeedColumns(stdout)).toContain('Deposit covers');
  expect(ranchFeedCell(stdout, 'iron_ore', 'Deposit covers')).toBe('no');
  expect(ranchFeedCell(stdout, 'iron_ore', 'Stocked')).toBe('100');
  expect(stdout).toContain('Supplies: no');
});

test('omitted and non-boolean deposit_covers_next_cycle do not open the column', () => {
  const badValues = ['true', 'false', 'yes', 'no', '', '   ', 0, 1, 1.5, Number.NaN, null, { covered: true }, [true]];
  for (const value of badValues) {
    const row: Record<string, unknown> = { resource: 'iron_ore', per_cycle: 2, stocked: 10, cycles_left: 5 };
    if (value !== undefined) row.deposit_covers_next_cycle = value;
    const stdout = renderRanchStatus(ranchFeedFixture([row], { supplies_ok: false, message: '' }));
    expect(ranchFeedColumns(stdout), String(value)).not.toContain('Deposit covers');
    expect(stdout, String(value)).toContain('=== Wildlife Ranch ===');
    expect(stdout, String(value)).toContain('iron_ore');
    expect(stdout, String(value)).not.toContain('=== Response ===');
  }

  const omitted = renderRanchStatus(
    ranchFeedFixture([{ resource: 'iron_ore', per_cycle: 0, stocked: 0, cycles_left: 0 }], { message: '' }),
  );
  expect(ranchFeedColumns(omitted)).not.toContain('Deposit covers');
  expect(omitted).toContain('=== Wildlife Ranch ===');
  expect(omitted).not.toContain('yes');
});

test('renders explicit empty ranch feed and production states', () => {
  const fixture = structuredClone(ranchStatusFixture);
  fixture.feed = [];
  fixture.produces = [];

  const rendered = renderStructuredResult('facility_ranch_status', fixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(stdout).toContain('No feed requirements.');
  expect(stdout).toContain('No expected ranch products.');
});

test('omits a whitespace ranch status message', () => {
  const fixture = structuredClone(ranchStatusFixture);
  fixture.message = '   ';

  const stdout = renderStructuredResult('facility_ranch_status', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Wildlife Ranch ===');
  expect(stdout.split('\n')).not.toContain('   ');
  expect(stdout).not.toContain('=== Response ===');
});

test('omits an empty ranch status message', () => {
  const fixture = structuredClone(ranchStatusFixture);
  fixture.message = '';

  const stdout = renderStructuredResult('facility_ranch_status', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Wildlife Ranch ===');
  expect(stdout).toContain('Herd: 18 / 24');
  expect(stdout).toContain('Range health: 75% | Fed: 50% | Supplies: no');
  expect(stdout).toContain('Wild population: 12');
  expect(stdout).toContain('Domestication: inactive | Reserve: 0');
  expect(stdout).not.toContain('The herd is healthy');
  expect(stdout).not.toContain('Reason');
  expect(stdout).not.toContain('unsupplied');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders ranch supplies_ok true as Supplies: yes', () => {
  const fixture = structuredClone(ranchStatusFixture);
  fixture.supplies_ok = true;

  const stdout = renderStructuredResult('facility_ranch_status', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Supplies: yes');
  expect(stdout).not.toContain('Supplies: no');
});

test('renders ranch domestication active', () => {
  const fixture = structuredClone(ranchStatusFixture);
  fixture.domestication_active = true;

  const stdout = renderStructuredResult('facility_ranch_status', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Domestication: active');
});

test('renders a numeric ranch cull target', () => {
  const fixture = structuredClone(ranchStatusFixture);
  fixture.cull_target = 12;

  const stdout = renderStructuredResult('facility_ranch_status', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Cull target: 12');
  expect(stdout).not.toContain('disabled (0)');
});

test('omits ranch production when produces is omitted', () => {
  const fixture = structuredClone(ranchStatusFixture) as Record<string, unknown>;
  delete fixture.produces;

  const stdout = renderStructuredResult('facility_ranch_status', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Wildlife Ranch ===');
  expect(stdout).not.toContain('=== Production ===');
  expect(stdout).not.toContain('No expected ranch products.');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders a ranch facility name equal to its id without a parenthetical', () => {
  const fixture = structuredClone(ranchStatusFixture);
  fixture.facility_name = fixture.facility_id;

  const stdout = renderStructuredResult('facility_ranch_status', fixture, options, context).stdout.join('\n');
  const facilityLine = stdout.split('\n').find((line) => line.startsWith('Facility:'));

  expect(facilityLine).toBe('Facility: ranch-ember-1');
});

test('renders cull target zero as disabled while preserving zero herd', () => {
  const fixture = structuredClone(ranchSetCullFixture);
  fixture.details.herd = 0;

  const rendered = renderStructuredResult('facility_ranch_set_cull', fixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(stdout).toContain('=== Ranch Cull Policy Updated ===');
  expect(stdout).toContain('Facility: ranch-ember-1');
  expect(stdout).toContain('Current herd: 0');
  expect(stdout).toContain('Cull target: disabled (0)');
  expect(stdout).toContain('Automatic culling disabled.');
  expect(stdout).not.toContain('=== Response ===');
});

test('omits a whitespace ranch cull message', () => {
  const fixture = structuredClone(ranchSetCullFixture);
  fixture.details.message = '   ';

  const stdout = renderStructuredResult('facility_ranch_set_cull', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Ranch Cull Policy Updated ===');
  expect(stdout).toContain('Current herd');
  expect(stdout.split('\n')).not.toContain('   ');
  expect(stdout).not.toContain('=== Response ===');
});

test('declines malformed required ranch fields to the raw response fallback', () => {
  const fixture = structuredClone(ranchStatusFixture) as Record<string, unknown>;
  fixture.range_health = 2;

  const rendered = renderStructuredResult('facility_ranch_status', fixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Wildlife Ranch ===');
});

test('declines malformed ranch cull fields to the raw response fallback', () => {
  const fixture = structuredClone(ranchSetCullFixture) as Record<string, unknown>;
  const details = fixture.details as Record<string, unknown>;
  details.herd = 'many';

  const rendered = renderStructuredResult('facility_ranch_set_cull', fixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Ranch Cull Policy Updated ===');
});

test('renders faction-owned facility rent summary and delinquency fields', () => {
  const rendered = renderStructuredResult(
    'faction_facility_owned',
    structuredClone(factionFacilityOwnedFixture),
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  const rentIdx = stdout.indexOf('Faction rent bill:');
  const header = stdout
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Name') && line.includes('Type'));

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Faction rent bill: 1,200cr/cycle');
  expect(stdout).toContain('Facilities: 1');
  expect(stdout).toContain('Faction arrears: 2,400cr');
  expect(stdout).toContain('Grace remaining: 1 cycle');
  expect(stdout).toContain('Estimated rent/day: 7,200cr');
  expect(stdout).toContain('Faction facilities pay rent from the treasury each cycle.');
  expect(stdout).toContain("Use action 'faction_list' while docked for full per-facility detail at that station.");
  expect(stdout).toContain('Missed');
  expect(stdout).toContain('Arrears');
  expect(stdout).toContain('2,400cr');
  expect(rentIdx).toBeGreaterThan(-1);
  expect(stdout.slice(rentIdx)).toContain('Facilities: 1');
  expect(header).toBeDefined();
  expect(header).not.toContain('Facilities: 1');
});

test('faction_facility_owned ignores legacy top-level rent fields', () => {
  const fixture = structuredClone(factionFacilityOwnedFixture) as Record<string, unknown>;
  delete fixture.faction_rent;
  fixture.total_rent_per_cycle = 1200;
  fixture.arrears_owed = 2400;
  fixture.grace_cycles = 1;
  fixture.note = 'Faction facilities pay rent from the treasury each cycle.';

  const stdout = renderStructuredResult('faction_facility_owned', fixture, options, context).stdout.join('\n');

  expect(stdout).not.toContain('Faction rent bill');
  expect(stdout).toContain("Use action 'faction_list' while docked for full per-facility detail at that station.");
});

test('renders station service pools after construction and before facility tables', () => {
  const rendered = renderStructuredResult('facility_list', structuredClone(facilityListFixture), options, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Service pools:');
  expect(stdout).toContain('Personnel: 12/20 remaining (+4/cycle, crew_rations)');
  expect(stdout).toContain('Medical: 3/10 remaining (+1/cycle)');
  expect(stdout).not.toContain('cr/crew');
  expect(stdout).not.toContain('cr/marine');
  expect(stdout).toContain('Marine training: 8/8 remaining (+2/cycle, marine_rations)');
  expect(stdout.indexOf('=== Construction ===')).toBeLessThan(stdout.indexOf('Service pools:'));
  expect(stdout.indexOf('Service pools:')).toBeLessThan(stdout.indexOf('=== Station Facilities ==='));
  expect(stdout).not.toContain('service_pool_capacity');
  const stationHeader = stdout
    .split('=== Player Facilities ===')[0]
    ?.split('\n')
    .find((line) => line.includes('Name') && line.includes('ID') && line.includes('Level'));
  expect(stationHeader).toBeDefined();
  expect(stationHeader).not.toContain('Service pool');
});

test('omits station service pools when the list response has none', () => {
  const simple = renderStructuredResult(
    'facility_list',
    structuredClone(facilityListSimpleFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(simple).not.toContain('Service pools:');

  const detailed = structuredClone(facilityListFixture) as Record<string, unknown>;
  delete detailed.service_pools;
  const omitted = renderStructuredResult('facility_list', detailed, options, context).stdout.join('\n');
  expect(omitted).not.toContain('Service pools:');
});

test('prints remaining 0 and next-cycle supply need for station service pools', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.service_pools = {
    personnel: { remaining: 0, capacity: 20, refill_per_cycle: 4, supply_item: 'crew_rations' },
    medical: { remaining: 3, capacity: 10, refill_per_cycle: 1, next_cycle_supply_required: 2 },
  };
  const stdout = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Personnel: 0/20 remaining (+4/cycle, crew_rations)');
  expect(stdout).toContain('Medical: 3/10 remaining (+1/cycle) (need 2 next cycle)');
  expect(stdout).not.toContain('Marine training:');
});

function renderFacilityList(fixture: Record<string, unknown>): string {
  return renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
}

function clonedFacilityList(): Record<string, unknown> {
  return structuredClone(facilityListFixture) as Record<string, unknown>;
}

function servicePoolLine(stdout: string, label: string): string | undefined {
  return stdout.split('\n').find((line) => line.startsWith(`  ${label}:`));
}

const stockPersonnelLine = '  Personnel: 12/20 remaining (+4/cycle, crew_rations)';
const stockMarineLine = '  Marine training: 8/8 remaining (+2/cycle, marine_rations)';
const stockMedicalLine = '  Medical: 3/10 remaining (+1/cycle)';

function withStrayNonMedicalPrices(fixture: Record<string, unknown>): Record<string, unknown> {
  const pools = fixture.service_pools as Record<string, unknown>;
  const personnel = pools.personnel as Record<string, unknown>;
  const marine = pools.marine_training as Record<string, unknown>;
  personnel.crew_treatment_price = 99;
  personnel.marine_treatment_price = 77;
  marine.crew_treatment_price = 99;
  marine.marine_treatment_price = 77;
  return fixture;
}

test('appends exact integer rates only on the Medical service-pool line', () => {
  const both = '  Medical: 3/10 remaining (+1/cycle) — 30 cr/crew, 55 cr/marine';
  const crewOnly = '  Medical: 3/10 remaining (+1/cycle) — 30 cr/crew';
  const marineOnly = '  Medical: 3/10 remaining (+1/cycle) — 55 cr/marine';
  const base = { remaining: 3, capacity: 10, refill_per_cycle: 1 };
  const cases: Array<{ name: string; medical?: Record<string, unknown>; line?: string }> = [
    {
      name: 'both prices, supply, need',
      medical: {
        ...base,
        supply_item: 'medical_supplies',
        next_cycle_supply_required: 2,
        crew_treatment_price: 30,
        marine_treatment_price: 55,
      },
      line: '  Medical: 3/10 remaining (+1/cycle, medical_supplies) (need 2 next cycle) — 30 cr/crew, 55 cr/marine',
    },
    {
      name: 'both prices, supply omitted, need omitted',
      medical: { ...base, crew_treatment_price: 30, marine_treatment_price: 55 },
      line: both,
    },
    { name: 'crew price only', medical: { ...base, crew_treatment_price: 30 }, line: crewOnly },
    { name: 'marine price only', medical: { ...base, marine_treatment_price: 55 }, line: marineOnly },
    {
      name: 'explicit 0 prices',
      medical: { ...base, crew_treatment_price: 0, marine_treatment_price: 0 },
      line: '  Medical: 3/10 remaining (+1/cycle) — 0 cr/crew, 0 cr/marine',
    },
    {
      name: 'negative crew price',
      medical: { ...base, crew_treatment_price: -5, marine_treatment_price: 55 },
      line: '  Medical: 3/10 remaining (+1/cycle) — -5 cr/crew, 55 cr/marine',
    },
    {
      name: 'thousands grouping',
      medical: { ...base, crew_treatment_price: 1250, marine_treatment_price: 50 },
      line: '  Medical: 3/10 remaining (+1/cycle) — 1,250 cr/crew, 50 cr/marine',
    },
    {
      name: 'bigint crew price',
      medical: { ...base, crew_treatment_price: 9007199254740993n },
      line: '  Medical: 3/10 remaining (+1/cycle) — 9,007,199,254,740,993 cr/crew',
    },
    { name: 'prices absent', line: stockMedicalLine },
    {
      name: 'prices null',
      medical: { ...base, crew_treatment_price: null, marine_treatment_price: null },
      line: stockMedicalLine,
    },
    {
      name: 'string crew price',
      medical: { ...base, crew_treatment_price: '30', marine_treatment_price: 55 },
      line: marineOnly,
    },
    {
      name: 'float crew price',
      medical: { ...base, crew_treatment_price: 30.5, marine_treatment_price: 55 },
      line: marineOnly,
    },
    {
      name: 'boolean crew price',
      medical: { ...base, crew_treatment_price: true, marine_treatment_price: 55 },
      line: marineOnly,
    },
    {
      name: 'object crew price',
      medical: { ...base, crew_treatment_price: { n: 30 } },
      line: stockMedicalLine,
    },
    {
      name: 'NaN crew price',
      medical: { ...base, crew_treatment_price: Number.NaN, marine_treatment_price: 55 },
      line: marineOnly,
    },
    {
      name: 'Infinity marine price',
      medical: { ...base, crew_treatment_price: 30, marine_treatment_price: Number.POSITIVE_INFINITY },
      line: crewOnly,
    },
    {
      name: 'unsafe crew price',
      medical: { ...base, crew_treatment_price: 9007199254740992, marine_treatment_price: 55 },
      line: marineOnly,
    },
    {
      name: 'remaining absent',
      medical: { refill_per_cycle: 1, crew_treatment_price: 30, marine_treatment_price: 55 },
      line: '  Medical: ?/? remaining (+1/cycle) — 30 cr/crew, 55 cr/marine',
    },
    {
      name: 'need 0',
      medical: { ...base, next_cycle_supply_required: 0, crew_treatment_price: 30, marine_treatment_price: 55 },
      line: both,
    },
  ];

  for (const entry of cases) {
    const fixture = withStrayNonMedicalPrices(clonedFacilityList());
    const pools = fixture.service_pools as Record<string, unknown>;
    if (entry.medical) pools.medical = entry.medical;
    const stdout = renderFacilityList(fixture);
    expect(servicePoolLine(stdout, 'Personnel'), entry.name).toBe(stockPersonnelLine);
    expect(servicePoolLine(stdout, 'Marine training'), entry.name).toBe(stockMarineLine);
    expect(servicePoolLine(stdout, 'Medical'), entry.name).toBe(entry.line);
    if (entry.name === 'unsafe crew price') {
      expect(stdout, entry.name).not.toContain('9007199254740992');
      expect(stdout, entry.name).not.toContain('9,007,199,254,740,992');
    }
  }
});

test('omits Medical when the pool is not a record and the heading when every pool is skipped', () => {
  for (const medical of ['infirmary', null, [], 3]) {
    const fixture = withStrayNonMedicalPrices(clonedFacilityList());
    (fixture.service_pools as Record<string, unknown>).medical = medical;
    const stdout = renderFacilityList(fixture);
    expect(stdout).toContain('Service pools:');
    expect(servicePoolLine(stdout, 'Medical')).toBeUndefined();
    expect(servicePoolLine(stdout, 'Personnel')).toBe(stockPersonnelLine);
    expect(servicePoolLine(stdout, 'Marine training')).toBe(stockMarineLine);
  }

  const skipped = clonedFacilityList();
  skipped.service_pools = { personnel: 1, medical: null, marine_training: 'x' };
  expect(renderFacilityList(skipped)).not.toContain('Service pools:');

  for (const servicePools of [null, 'pools', []]) {
    const fixture = clonedFacilityList();
    fixture.service_pools = servicePools;
    expect(renderFacilityList(fixture)).not.toContain('Service pools:');
  }
});

test('facility_upgrades prints faction_upgrade_hint when hint is omitted', () => {
  const stdout = renderStructuredResult(
    'facility_upgrades',
    {
      upgrades: [{ current_level: 1 }],
      faction_upgrade_hint: 'Dock at the facility to start an upgrade.',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Dock at the facility to start an upgrade.');
  expect(stdout).not.toContain('=== Response ===');
});

const facilityTypeRentQuote =
  'Your quote at the docked station, per cycle (100 ticks). ' +
  "0 at your own faction's player station or outpost, where members pay no rent. " +
  'An outsider there is quoted the tenant rent paid to the owning faction.';

function facilityTypeDetailLines(fixture: Record<string, unknown>): string[] {
  return renderStructuredResult('facility_types', fixture, options, context).stdout.join('\n').split('\n');
}

test('facility_types detail prints identity and service pool without generic dump', () => {
  const lines = facilityTypeDetailLines(structuredClone(facilityTypesDetailFixture));
  const stdout = lines.join('\n');
  const rentIndex = lines.indexOf('Rent/cycle: 200');
  expect(stdout).toContain('=== Facility type: Crew Office ===');
  expect(stdout).toContain('ID: crew_office');
  expect(stdout).toContain('Category: service');
  expect(stdout).toContain('Level: 1');
  expect(stdout).toContain('Buildable: yes');
  expect(stdout).toContain('Build cost: 12000');
  expect(stdout).toContain('Build time: 40');
  expect(lines.filter((line) => line.startsWith('Labor:'))).toEqual(['Labor: 80 per cycle (100 ticks)']);
  expect(stdout).toContain('Rent/cycle: 200');
  expect(rentIndex).toBeGreaterThanOrEqual(0);
  expect(lines[rentIndex + 1]).toBe(facilityTypeRentQuote);
  expect(lines.filter((line) => line === facilityTypeRentQuote).length).toBe(1);
  expect(stdout).not.toContain('production facility');
  expect(stdout).toContain('Description: Recruits fit crew from the station pool.');
  expect(stdout).toContain('Service pool: 20 cap, +4/cycle, 1x crew_rations');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('=== Categories ===');
});

test('facility_types detail adds labor cadence from the sent category only', () => {
  const laborLine = (extra: Record<string, unknown>, labor: unknown = 80): string[] => {
    const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
    Object.assign(fixture, extra);
    fixture.labor_cost = labor;
    return facilityTypeDetailLines(fixture).filter((line) => line.startsWith('Labor:'));
  };

  expect(laborLine({ category: 'production' })).toEqual(['Labor: 80 per run']);
  expect(laborLine({ category: 'production', type_id: 'crew_office' }, 0)).toEqual(['Labor: 0 per run']);
  expect(laborLine({ category: 'production' }, 12.5)).toEqual(['Labor: 12.5 per run']);
  expect(laborLine({ category: 'production' }, 0n)).toEqual(['Labor: 0 per run']);
  for (const category of ['infrastructure', 'service', 'defense', 'ranch']) {
    expect(laborLine({ category })).toEqual(['Labor: 80 per cycle (100 ticks)']);
  }
  expect(laborLine({ category: 'infrastructure' }, 0)).toEqual(['Labor: 0 per cycle (100 ticks)']);
  for (const category of ['personal', 'faction', 'Production', ' production', 'production ', ' ', '']) {
    expect(laborLine({ category })).toEqual(['Labor: 80']);
  }
  for (const category of [null, 1, true, { id: 'ore_refinery' }, ['production']]) {
    expect(laborLine({ category, type_id: 'ore_refinery' })).toEqual(['Labor: 80']);
  }

  const omitted = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  delete omitted.labor_cost;
  omitted.category = 'production';
  omitted.type_id = 'ore_refinery';
  const omittedOut = facilityTypeDetailLines(omitted).join('\n');
  expect(omittedOut).toContain('=== Facility type: Crew Office ===');
  expect(omittedOut).not.toContain('Labor:');
  expect(omittedOut).not.toContain('per run');

  for (const labor_cost of ['', null, { amount: 1 }, [80]]) {
    const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
    fixture.labor_cost = labor_cost;
    fixture.category = 'production';
    const stdout = facilityTypeDetailLines(fixture).join('\n');
    expect(stdout).toContain('=== Facility type: Crew Office ===');
    expect(stdout).not.toContain('Labor:');
    expect(stdout).not.toContain('per run');
  }

  const listed = renderFacilityTypes(
    facilityTypeListFixture([
      {
        id: 'ore_refinery',
        name: 'Ore Refinery',
        category: 'production',
        level: 1,
        build_cost: 10,
        labor_cost: 80,
      },
      {
        id: 'crew_office',
        name: 'Crew Office',
        category: 'service',
        level: 1,
        build_cost: 11,
        labor_cost: 0,
      },
    ]),
  );
  const listSection = sectionAfter(listed, 'Facility types');
  const listHeader = listSection.split('\n').find((line) => line.includes('|') && line.includes('Name'));
  expect(listHeader).toBeDefined();
  expect(listHeader).not.toContain('Labor');
  expect(listSection).not.toContain('per run');
  expect(listSection).not.toContain('per cycle');
  expect(listSection).not.toContain('80');
  expect(listSection).not.toMatch(/\b0\b/);

  const json = renderStructuredResult(
    'facility_types',
    structuredClone(facilityTypesDetailFixture),
    { ...options, format: 'json' },
    context,
  ).stdout.join('\n');
  expect(json).not.toContain('per cycle');
  expect(json).not.toContain('per run');
  expect(JSON.parse(json).labor_cost).toBe(80);
  expect(JSON.parse(json).category).toBe('service');
});

test('facility upgrades keeps labor as a number and does not add a cadence', () => {
  const stdout = renderStructuredResult(
    'facility_upgrades',
    {
      upgrades: [
        {
          current_level: 1,
          upgrade_to: { name: 'Ore Refinery II', category: 'production', labor_cost: 0, type_id: 'ore_refinery' },
        },
        {
          current_level: 2,
          upgrade_to: { name: 'Crew Office II', category: 'service', labor_cost: 80 },
        },
        {
          current_level: 3,
          upgrade_to: { name: 'Quarters', category: 'personal' },
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  const section = sectionAfter(stdout, 'Available Upgrades');
  const lines = section.split('\n');
  const header = lines.find((line) => line.includes('|') && line.includes('Labor'));
  expect(header).toBeDefined();
  const laborIndex = header
    ?.split('|')
    .map((part) => part.trim())
    .indexOf('Labor');
  const cell = (needle: string): string | undefined => {
    const row = lines.find((line) => line.includes('|') && line.includes(needle) && !line.includes('---'));
    return row?.split('|').map((part) => part.trim())[laborIndex ?? -1];
  };
  expect(cell('Ore Refinery II')).toBe('0');
  expect(cell('Crew Office II')).toBe('80');
  expect(cell('Quarters')).toBe('');
  expect(section).not.toContain('per run');
  expect(section).not.toContain('per cycle');
  expect(section).not.toContain('100 ticks');
});

test('facility_types detail prints Service pool capacity 0 beside the other pool fields', () => {
  const fixture = structuredClone(facilityTypesDetailFixture);
  fixture.service_pool_capacity = 0;
  const poolLine = facilityTypeDetailLines(fixture).find((line) => line.startsWith('Service pool:'));
  expect(poolLine).toBe('Service pool: 0 cap, +4/cycle, 1x crew_rations');
});

test('facility_types detail prints service pool refill 0 as +0/cycle', () => {
  const fixture = structuredClone(facilityTypesDetailFixture);
  fixture.service_pool_refill_per_cycle = 0;
  const poolLine = facilityTypeDetailLines(fixture).find((line) => line.startsWith('Service pool:'));
  expect(poolLine).toContain('+0/cycle');
});

test('facility_types detail prints the supply item when service pool units are omitted', () => {
  const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  delete fixture.service_pool_units_per_item;
  const lines = facilityTypeDetailLines(fixture);
  const stdout = lines.join('\n');
  const poolLine = lines.find((line) => line.startsWith('Service pool:'));
  expect(poolLine).toBe('Service pool: 20 cap, +4/cycle, crew_rations');
  expect(poolLine).not.toContain('1x');
  expect(stdout).not.toContain('1x');
});

test('facility_types detail prints service pool units 0 as 0x crew_rations', () => {
  const fixture = structuredClone(facilityTypesDetailFixture);
  fixture.service_pool_units_per_item = 0;
  const poolLine = facilityTypeDetailLines(fixture).find((line) => line.startsWith('Service pool:'));
  expect(poolLine).toContain('0x crew_rations');
});

test('facility_types detail prints an explicit false buildable and skips an omitted key', () => {
  const denied = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  denied.buildable = false;
  denied.unique = true;
  const deniedOut = facilityTypeDetailLines(denied).join('\n');
  expect(deniedOut).toContain('Buildable: no');
  expect(deniedOut).not.toContain('Unique');
  expect(deniedOut).not.toMatch(/\bunique\b/i);
  expect(deniedOut).not.toContain('=== Response ===');

  const omitted = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  delete omitted.buildable;
  omitted.unique = false;
  const omittedOut = facilityTypeDetailLines(omitted).join('\n');
  expect(omittedOut).toContain('=== Facility type: Crew Office ===');
  expect(omittedOut).not.toContain('Buildable');
  expect(omittedOut).not.toContain('Unique');
  expect(omittedOut).not.toMatch(/\bunique\b/i);
});

test('facility_types detail falls back to type_id when the name is whitespace', () => {
  const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  fixture.name = '   ';
  const stdout = facilityTypeDetailLines(fixture).join('\n');
  expect(stdout).toContain('=== Facility type: crew_office ===');
  expect(stdout).toContain('ID: crew_office');
});

test('facility_types detail keeps an explicit 0 rent quote and the same gloss', () => {
  const fixture = structuredClone(facilityTypesDetailFixture);
  fixture.rent_per_cycle = 0;
  const lines = facilityTypeDetailLines(fixture);
  const rentIndex = lines.indexOf('Rent/cycle: 0');
  expect(rentIndex).toBeGreaterThanOrEqual(0);
  expect(lines[rentIndex + 1]).toBe(facilityTypeRentQuote);
  expect(lines.join('\n')).not.toBe(facilityTypeRentQuote);
  expect(lines.join('\n')).toContain('=== Facility type: Crew Office ===');
});

test('facility_types detail prints the rent gloss for false and non-finite values', () => {
  for (const rent_per_cycle of [false, Number.NaN, Number.POSITIVE_INFINITY]) {
    const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
    fixture.rent_per_cycle = rent_per_cycle;
    const lines = facilityTypeDetailLines(fixture);
    const rentIndex = lines.indexOf(`Rent/cycle: ${rent_per_cycle}`);
    expect(rentIndex).toBeGreaterThanOrEqual(0);
    expect(lines[rentIndex + 1]).toBe(facilityTypeRentQuote);
  }
});

test('facility_types detail omits rent and gloss when rent_per_cycle is absent', () => {
  const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  delete fixture.rent_per_cycle;
  const stdout = facilityTypeDetailLines(fixture).join('\n');
  expect(stdout).toContain('=== Facility type: Crew Office ===');
  expect(stdout).not.toContain('Rent/cycle');
  expect(stdout).not.toContain('owning faction');
});

test('facility_types detail omits rent when rent_per_cycle is blank, null, a record, or an array', () => {
  for (const rent_per_cycle of ['', null, { amount: 1 }, [1]]) {
    const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
    fixture.rent_per_cycle = rent_per_cycle;
    const stdout = facilityTypeDetailLines(fixture).join('\n');
    expect(stdout).toContain('=== Facility type: Crew Office ===');
    expect(stdout).not.toContain('Rent/cycle');
    expect(stdout).not.toContain('owning faction');
  }
});

test('facility_types detail rent quote stays off json, yaml, structured, and compact output', () => {
  const cases = [
    { ...options, format: 'json' as const },
    { ...options, format: 'yaml' as const },
    { ...options, structured: true },
    { ...options, format: 'json' as const, compact: true },
  ];
  for (const renderOptions of cases) {
    const stdout = renderStructuredResult(
      'facility_types',
      structuredClone(facilityTypesDetailFixture),
      renderOptions,
      context,
    ).stdout.join('\n');
    expect(stdout).not.toContain(facilityTypeRentQuote);
    expect(stdout).not.toContain('owning faction');
    if (renderOptions.format === 'yaml') {
      expect(stdout).toContain('rent_per_cycle: 200');
    } else {
      expect(JSON.parse(stdout).rent_per_cycle).toBe(200);
    }
  }
});

test('facility_types omits Service pool when definition pool fields are absent', () => {
  const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  delete fixture.service_pool_capacity;
  delete fixture.service_pool_refill_per_cycle;
  delete fixture.service_pool_supply_item;
  delete fixture.service_pool_units_per_item;
  const stdout = renderStructuredResult('facility_types', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('=== Facility type: Crew Office ===');
  expect(stdout).not.toContain('Service pool:');
  expect(stdout).not.toContain('=== Response ===');
});

test('facility_types detail prints service pool units when the supply item is omitted', () => {
  const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  delete fixture.service_pool_supply_item;
  fixture.service_pool_units_per_item = 1;
  const poolLine = facilityTypeDetailLines(fixture).find((line) => line.startsWith('Service pool:'));
  expect(poolLine).toBe('Service pool: 20 cap, +4/cycle, 1x');
});

test('facility_types detail omits an empty-string service_pool_supply_item the same way as a deleted item', () => {
  const deleted = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  delete deleted.service_pool_supply_item;
  deleted.service_pool_units_per_item = 1;
  const empty = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  empty.service_pool_supply_item = '';
  empty.service_pool_units_per_item = 1;
  const deletedLine = facilityTypeDetailLines(deleted).find((line) => line.startsWith('Service pool:'));
  const emptyLine = facilityTypeDetailLines(empty).find((line) => line.startsWith('Service pool:'));
  expect(emptyLine).toBe(deletedLine);
  expect(emptyLine).toBe('Service pool: 20 cap, +4/cycle, 1x');
});

test('facility_types shapeFallback does not claim catalog-shaped type_id objects', () => {
  const stdout = renderStructuredResult(
    'inspect',
    { type_id: 'crew_office', name: 'Crew Office' },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).not.toContain('=== Facility type:');
  expect(stdout).not.toContain('Service pool:');
});

test('facility_types declines detail payloads with a non-types action', () => {
  const stdout = renderStructuredResult(
    'facility_types',
    { ...facilityTypesDetailFixture, action: 'list' },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).not.toContain('=== Facility type:');
  expect(stdout).not.toContain('Service pool: 20 cap');
});

test('facility_types detail declines a whitespace type_id', () => {
  const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  fixture.type_id = '   ';
  const stdout = facilityTypeDetailLines(fixture).join('\n');
  expect(stdout).not.toContain('=== Facility type:');
  expect(stdout).not.toContain('Service pool:');
});

test('facility_types detail prints maintenance rows, including quantity 0, and ignores maintenance_fuel', () => {
  const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  fixture.name = 'Trade Concourse';
  fixture.type_id = 'trade_concourse';
  fixture.description = 'Its upkeep grows with trade volume.';
  fixture.maintenance_per_cycle = [
    { item_id: 'trade_authenticator', name: 'Trade Authenticator', quantity: 0 },
    { item_id: 'fuel_cell', name: 'Fuel Cell', quantity: 3 },
    null,
  ];
  fixture.maintenance_fuel = 55;
  const lines = facilityTypeDetailLines(fixture);
  const stdout = lines.join('\n');
  const descriptionIndex = lines.indexOf('Description: Its upkeep grows with trade volume.');
  const stockIndex = lines.findIndex((line) => line.includes('=== Req. stock ==='));
  const poolIndex = lines.findIndex((line) => line.startsWith('Service pool:'));
  const section = sectionAfter(stdout, 'Req. stock');
  expect(descriptionIndex).toBeGreaterThanOrEqual(0);
  expect(stockIndex).toBeGreaterThan(descriptionIndex);
  expect(poolIndex).toBeGreaterThan(stockIndex);
  expect(tableCell(section, 'Trade Authenticator', 'Item ID')).toBe('trade_authenticator');
  expect(tableCell(section, 'Trade Authenticator', 'Qty')).toBe('0');
  expect(tableCell(section, 'Fuel Cell', 'Item ID')).toBe('fuel_cell');
  expect(tableCell(section, 'Fuel Cell', 'Qty')).toBe('3');
  expect(stdout).not.toContain('fuel stock');
  expect(stdout).not.toContain('55');
  expect(stdout).not.toContain('=== Response ===');
});

test('facility_types detail prints nothing for an omitted or non-array maintenance_per_cycle', () => {
  const omitted = facilityTypeDetailLines(structuredClone(facilityTypesDetailFixture) as Record<string, unknown>);
  expect(omitted.join('\n')).not.toContain('Req. stock');

  for (const maintenance_per_cycle of [null, 'fuel_cell', { item_id: 'fuel_cell', quantity: 1 }]) {
    const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
    fixture.maintenance_per_cycle = maintenance_per_cycle;
    fixture.maintenance_fuel = 55;
    const stdout = facilityTypeDetailLines(fixture).join('\n');
    expect(stdout).toContain('=== Facility type: Crew Office ===');
    expect(stdout).not.toContain('Req. stock');
    expect(stdout).not.toContain('fuel stock');
    expect(stdout).not.toContain('55');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('facility_types detail prints Req. stock and (None) for an empty maintenance array', () => {
  const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  fixture.maintenance_per_cycle = [];
  fixture.maintenance_fuel = 55;
  const stdout = facilityTypeDetailLines(fixture).join('\n');
  expect(stdout).toContain('=== Req. stock ===\n(None)');
  expect(stdout).not.toContain('fuel stock');
  expect(stdout).not.toContain('55');
});

function averageBurnCell(stdout: string, itemId: string): string | undefined {
  const section = sectionAfter(stdout, 'Avg burn');
  const lines = section.split('\n');
  const header = lines.find((line) => line.includes('Item ID') && line.includes('|') && line.includes('Avg'));
  const row = lines.find((line) => line.includes('|') && line.includes(itemId) && !line.includes('---'));
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf('Avg');
  return index >= 0 ? cells[index] : undefined;
}

test('facility_types detail prints average burn next to Req. stock as item id and number', () => {
  const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  fixture.maintenance_per_cycle = [{ item_id: 'fuel', name: 'Station Tank Fuel', quantity: 3 }];
  fixture.maintenance_average_burn_per_cycle = { fuel: 0.033, oxygen: 0 };
  const lines = facilityTypeDetailLines(fixture);
  const stdout = lines.join('\n');
  const stockIndex = lines.findIndex((line) => line.includes('=== Req. stock ==='));
  const burnIndex = lines.findIndex((line) => line.includes('=== Avg burn ==='));
  const poolIndex = lines.findIndex((line) => line.startsWith('Service pool:'));
  expect(stockIndex).toBeGreaterThanOrEqual(0);
  expect(burnIndex).toBeGreaterThan(stockIndex);
  expect(poolIndex).toBeGreaterThan(burnIndex);
  expect(averageBurnCell(stdout, 'fuel')).toBe('0.033');
  expect(averageBurnCell(stdout, 'oxygen')).toBe('0');
  const burnSection = sectionAfter(stdout, 'Avg burn', 'Service pool:');
  expect(burnSection).not.toContain('Station Tank Fuel');
  expect(burnSection).not.toContain('example_key');
  expect(stdout).not.toContain('0.03\n');
});

test('facility_types detail prints nothing for an omitted, empty, or non-object average burn', () => {
  const omitted = facilityTypeDetailLines(structuredClone(facilityTypesDetailFixture) as Record<string, unknown>).join(
    '\n',
  );
  expect(omitted).not.toContain('Avg burn');
  expect(omitted).not.toContain('example_key');

  for (const maintenance_average_burn_per_cycle of [{}, null, 'fuel', [], { fuel: Number.NaN, oxygen: '0' }]) {
    const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
    fixture.maintenance_average_burn_per_cycle = maintenance_average_burn_per_cycle;
    const stdout = facilityTypeDetailLines(fixture).join('\n');
    expect(stdout).toContain('=== Facility type: Crew Office ===');
    expect(stdout).not.toContain('Avg burn');
    expect(stdout).not.toContain('example_key');
  }
});

test('facility_types detail upkeep stays off json, yaml, structured, and compact output', () => {
  const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  fixture.maintenance_per_cycle = [{ item_id: 'trade_authenticator', name: 'Trade Authenticator', quantity: 0 }];
  const cases = [
    { ...options, format: 'json' as const },
    { ...options, format: 'yaml' as const },
    { ...options, structured: true },
    { ...options, format: 'json' as const, compact: true },
  ];
  for (const renderOptions of cases) {
    const stdout = renderStructuredResult(
      'facility_types',
      structuredClone(fixture),
      renderOptions,
      context,
    ).stdout.join('\n');
    expect(stdout).not.toContain('Req. stock');
    if (renderOptions.format === 'yaml') {
      expect(stdout).toContain('item_id: trade_authenticator');
      expect(stdout).toContain('quantity: 0');
    } else {
      const row = JSON.parse(stdout).maintenance_per_cycle[0];
      expect(row.item_id).toBe('trade_authenticator');
      expect(row.quantity).toBe(0);
    }
  }
});

function facilityTypeListFixture(
  types: Array<Record<string, unknown>>,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    action: 'types',
    kind: 'list',
    page: 1,
    per_page: 20,
    total: types.length,
    total_pages: 1,
    hint: 'Pass facility_type for one type.',
    types,
    ...extra,
  };
}

function renderFacilityTypes(fixture: Record<string, unknown>, renderOptions = options): string {
  return renderStructuredResult('facility_types', fixture, renderOptions, context).stdout.join('\n');
}

test('facility_types list prints buildable yes and no instead of the generic table', () => {
  const fixture = facilityTypeListFixture([
    {
      id: 'faction_storage',
      name: 'Faction Storage',
      category: 'faction',
      level: 1,
      build_cost: 50000,
      buildable: true,
    },
    {
      id: 'life_support',
      name: 'Life Support',
      category: 'infrastructure',
      level: 1,
      build_cost: 0,
      buildable: true,
    },
    {
      id: 'ore_refinery',
      name: 'Ore Refinery',
      category: 'production',
      level: 2,
      build_cost: 12000,
      buildable: false,
    },
  ]);
  const stdout = renderFacilityTypes(fixture);
  const section = sectionAfter(stdout, 'Facility types');
  expect(stdout).toContain('=== Facility types ===');
  expect(stdout).not.toContain('=== Types ===');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('=== Categories ===');
  expect(tableCell(section, 'Faction Storage', 'Buildable')).toBe('yes');
  expect(tableCell(section, 'Life Support', 'Buildable')).toBe('yes');
  expect(tableCell(section, 'Life Support', 'Build cost')).toBe('0');
  expect(tableCell(section, 'Ore Refinery', 'Buildable')).toBe('no');
  expect(tableCell(section, 'Ore Refinery', 'ID')).toBe('ore_refinery');
  expect(tableCell(section, 'Ore Refinery', 'Category')).toBe('production');
  expect(tableCell(section, 'Ore Refinery', 'Level')).toBe('2');
  expect(tableCell(section, 'Faction Storage', 'Build cost')).toBe('50000');
  expect(stdout).toContain('page 1/1 | total 3');
  expect(stdout).toContain('Pass facility_type for one type.');
  expect(stdout).not.toContain('true');
  expect(stdout).not.toContain('false');
});

test('facility_types list omits the page line when total_pages is omitted', () => {
  const fixture = facilityTypeListFixture(
    [
      {
        id: 'crew_office',
        name: 'Crew Office',
        category: 'service',
        level: 1,
        build_cost: 12000,
        buildable: true,
      },
    ],
    { page: 1 },
  );
  delete fixture.total_pages;
  const stdout = renderFacilityTypes(fixture);
  expect(stdout).toContain('=== Facility types ===');
  expect(tableCell(sectionAfter(stdout, 'Facility types'), 'Crew Office', 'Name')).toBe('Crew Office');
  expect(stdout).not.toContain('page 1/');
});

test('facility_types list keeps Buildable when every sent value is false and ignores unique', () => {
  const stdout = renderFacilityTypes(
    facilityTypeListFixture([
      {
        id: 'flat_effect',
        name: 'Flat Effect',
        category: 'infrastructure',
        level: 1,
        build_cost: 10,
        buildable: false,
        unique: true,
      },
      {
        id: 'stacking_supply',
        name: 'Stacking Supply',
        category: 'infrastructure',
        level: 1,
        build_cost: 20,
      },
    ]),
  );
  const section = sectionAfter(stdout, 'Facility types');
  expect(tableCell(section, 'Flat Effect', 'Buildable')).toBe('no');
  expect(tableCell(section, 'Stacking Supply', 'Buildable')).toBe('');
  expect(stdout).not.toContain('Unique');
  expect(stdout).not.toMatch(/\bunique\b/i);
  expect(stdout).not.toContain('true');
  expect(stdout).not.toContain('false');
});

test('facility_types list omits Buildable when no row has a boolean', () => {
  const stdout = renderFacilityTypes(
    facilityTypeListFixture([
      { id: 'ore_refinery', name: 'Ore Refinery', category: 'production', level: 2, build_cost: 12000 },
      {
        id: 'life_support',
        name: 'Life Support',
        category: 'infrastructure',
        level: 2,
        build_cost: 8000,
        buildable: 1,
      },
    ]),
  );
  expect(stdout).toContain('=== Facility types ===');
  expect(stdout).not.toContain('Buildable');
  expect(stdout).not.toContain('yes');
  expect(stdout).not.toContain('no');
  expect(tableCell(sectionAfter(stdout, 'Facility types'), 'Ore Refinery', 'Build cost')).toBe('12000');
});

test('facility_types list prints none for an empty types array and keeps an explicit 0 total', () => {
  const stdout = renderFacilityTypes(
    facilityTypeListFixture([], { total: 0, hint: 'No matches.', page: 2, total_pages: 2 }),
  );
  expect(stdout).toContain('=== Facility types ===');
  expect(stdout).toContain('(None)');
  expect(stdout).toContain('page 2/2 | total 0');
  expect(stdout).toContain('No matches.');
  expect(stdout).not.toContain('Buildable');
  expect(stdout).not.toContain('=== Response ===');
});

test('facility_types list prints total 0 from total_count when total is omitted', () => {
  const fixture = facilityTypeListFixture(
    [
      {
        id: 'crew_office',
        name: 'Crew Office',
        category: 'service',
        level: 1,
        build_cost: 12000,
      },
    ],
    { total_count: 0 },
  );
  delete fixture.total;
  const stdout = renderFacilityTypes(fixture);
  expect(stdout).toContain('total 0');
});

test('facility_types list skips a non-string hint and still prints the table', () => {
  const stdout = renderFacilityTypes(
    facilityTypeListFixture(
      [
        {
          id: 'faction_storage',
          name: 'Faction Storage',
          category: 'faction',
          level: 1,
          build_cost: 1,
          buildable: true,
        },
      ],
      { hint: { text: 'hidden' } },
    ),
  );
  expect(tableCell(sectionAfter(stdout, 'Facility types'), 'Faction Storage', 'Buildable')).toBe('yes');
  expect(stdout).not.toContain('hidden');
  expect(stdout).not.toContain('[object Object]');
});

test('facility_types list declines a non-types action and a non-record row', () => {
  const row = {
    id: 'faction_storage',
    name: 'Faction Storage',
    category: 'faction',
    level: 1,
    build_cost: 1,
    buildable: true,
  };
  const wrongAction = renderFacilityTypes(facilityTypeListFixture([row], { action: 'build' }));
  expect(wrongAction).not.toContain('=== Facility types ===');
  expect(wrongAction).toContain('=== Types ===');
  expect(wrongAction).not.toContain('Buildable');

  const mixed = renderFacilityTypes(facilityTypeListFixture([row, 'nope'] as Array<Record<string, unknown>>));
  expect(mixed).not.toContain('=== Facility types ===');
  expect(mixed).not.toContain('Buildable');
  expect(mixed).not.toContain('yes');
});

test('facility_types list buildable stays off json, yaml, structured, and compact output', () => {
  const fixture = facilityTypeListFixture([
    {
      id: 'faction_storage',
      name: 'Faction Storage',
      category: 'faction',
      level: 1,
      build_cost: 50000,
      buildable: true,
    },
  ]);
  const cases = [
    { ...options, format: 'json' as const },
    { ...options, format: 'yaml' as const },
    { ...options, structured: true },
    { ...options, format: 'json' as const, compact: true },
  ];
  for (const renderOptions of cases) {
    const stdout = renderFacilityTypes(structuredClone(fixture), renderOptions);
    expect(stdout).not.toContain('=== Facility types ===');
    expect(stdout).not.toContain('Buildable');
    expect(stdout).not.toContain('buildable_display');
    if (renderOptions.format === 'yaml') {
      expect(stdout).toContain('buildable: true');
    } else {
      expect(JSON.parse(stdout).types[0].buildable).toBe(true);
    }
  }
});

test('facility_types list format text matches the table', () => {
  const fixture = facilityTypeListFixture([
    {
      id: 'life_support',
      name: 'Life Support',
      category: 'infrastructure',
      level: 1,
      build_cost: 0,
      buildable: false,
    },
  ]);
  const table = renderFacilityTypes(structuredClone(fixture));
  const text = renderFacilityTypes(structuredClone(fixture), { ...options, format: 'text' });
  expect(text).toBe(table);
  expect(tableCell(sectionAfter(text, 'Facility types'), 'Life Support', 'Buildable')).toBe('no');
  expect(tableCell(sectionAfter(text, 'Facility types'), 'Life Support', 'Build cost')).toBe('0');
});

test('facility_types discovery still prints category buildable counts', () => {
  const stdout = renderFacilityTypes(structuredClone(facilityTypesFixture) as Record<string, unknown>);
  expect(stdout).toContain('=== Categories ===');
  expect(stdout).toContain('Buildable');
  expect(stdout).not.toContain('=== Facility types ===');
});

test('facility_types list and discovery do not add an upkeep column', () => {
  const listed = renderFacilityTypes(
    facilityTypeListFixture([
      {
        id: 'trade_concourse',
        name: 'Trade Concourse',
        category: 'service',
        level: 1,
        build_cost: 1000,
        buildable: true,
        maintenance_per_cycle: [{ item_id: 'trade_authenticator', name: 'Trade Authenticator', quantity: 4 }],
        maintenance_fuel: 55,
      },
    ]),
  );
  const listSection = sectionAfter(listed, 'Facility types');
  expect(listSection).toContain('Trade Concourse');
  expect(listSection).not.toContain('Req. stock');
  expect(listSection).not.toContain('Upkeep');
  expect(listSection).not.toContain('trade_authenticator');
  expect(listSection).not.toContain('Trade Authenticator');
  expect(listSection).not.toContain('55');
  expect(listSection).not.toContain('fuel stock');

  const discovery = structuredClone(facilityTypesFixture) as Record<string, unknown>;
  const categories = discovery.categories as Record<string, Record<string, unknown>>;
  categories.service = {
    count: 2,
    description: 'Markets',
    maintenance_per_cycle: [{ item_id: 'trade_authenticator', name: 'Trade Authenticator', quantity: 4 }],
    maintenance_fuel: 77,
  };
  const discovered = renderFacilityTypes(discovery);
  const categorySection = sectionAfter(discovered, 'Categories');
  expect(categorySection).toContain('Markets');
  expect(discovered).not.toContain('Req. stock');
  expect(discovered).not.toContain('Upkeep');
  expect(discovered).not.toContain('trade_authenticator');
  expect(discovered).not.toContain('Trade Authenticator');
  expect(discovered).not.toContain('fuel stock');
  expect(discovered).not.toContain('77');
});

test('facility_types list does not print an average-burn column', () => {
  const listed = renderFacilityTypes(
    facilityTypeListFixture([
      {
        id: 'trade_concourse',
        name: 'Trade Concourse',
        category: 'service',
        level: 1,
        build_cost: 1000,
        buildable: true,
        maintenance_average_burn_per_cycle: { fuel: 0.033, example_key: 1 },
      },
    ]),
  );
  const listSection = sectionAfter(listed, 'Facility types');
  expect(listSection).toContain('Trade Concourse');
  expect(listSection).not.toContain('Avg burn');
  expect(listSection).not.toContain('fuel');
  expect(listSection).not.toContain('example_key');
  expect(listSection).not.toContain('0.033');
});

test('renders facility list item req. stock and labor per cycle', () => {
  const rendered = renderStructuredResult('facility_list', structuredClone(facilityListFixture), options, context);
  const stdout = rendered.stdout.join('\n');
  const stationSection = stdout.split('=== Player Facilities ===')[0] ?? stdout;
  const stationTableHeader = stationSection
    .split('\n')
    .find((line) => line.includes('Name') && line.includes('ID') && line.includes('Level'));

  expect(rendered.success).toBe(true);
  expect(stationTableHeader).toBeDefined();
  expect(stationTableHeader).toContain('Req. stock');
  expect(stdout).toContain('Labor/cycle');
  expect(stdout).toContain('12 Fuel Cell');
  expect(stdout).toContain('320cr');
});

test('renders repair completion ticks in shared facility tables', () => {
  const facilityList = structuredClone(facilityListFixture) as Record<string, unknown>;
  const playerFacilities = facilityList.player_facilities as Array<Record<string, unknown>>;
  if (!playerFacilities[0]) throw new Error('Player facility fixture is incomplete.');
  playerFacilities[0].repair_complete_tick = 901500;

  const rendered = renderStructuredResult('facility_list', facilityList, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Repair Tick');
  expect(stdout).toContain('901500');
});

test('omits repair completion ticks from shared facility tables when absent', () => {
  const rendered = renderStructuredResult('facility_list', structuredClone(facilityListFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('Repair Tick');
});

test('renders facility maintenance_fuel as fuel stock in Req. stock', () => {
  const facilityList = structuredClone(facilityListFixture) as Record<string, unknown>;
  const stationFacilities = facilityList.station_facilities as Array<Record<string, unknown>>;
  stationFacilities.push({
    facility_id: 'station-reactor',
    type: 'bunker_fed_reactor',
    name: 'Bunker-Fed Reactor',
    description: 'Station power from bunker fuel.',
    category: 'infrastructure',
    level: 2,
    maintenance_satisfied: true,
    maintenance_fuel: 55,
  });

  const rendered = renderStructuredResult('facility_list', facilityList, options, context);
  const stdout = rendered.stdout.join('\n');
  const stationSection = stdout.split('=== Player Facilities ===')[0] ?? stdout;
  const stationTableHeader = stationSection
    .split('\n')
    .find((line) => line.includes('Name') && line.includes('ID') && line.includes('Level'));

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Bunker-Fed Reactor');
  expect(stationTableHeader).toBeDefined();
  expect(stationTableHeader).toContain('Req. stock');
  expect(stdout).toContain('55 fuel stock');
  expect(stdout).not.toContain('fuel/cycle');
});

test('renders facility req. stock with fuel plus item maintenance together', () => {
  const facilityList = structuredClone(facilityListFixture) as Record<string, unknown>;
  const stationFacilities = facilityList.station_facilities as Array<Record<string, unknown>>;
  stationFacilities.push({
    facility_id: 'hybrid-plant',
    type: 'hybrid_plant',
    name: 'Hybrid Plant',
    category: 'infrastructure',
    level: 1,
    maintenance_fuel: 10,
    maintenance_per_cycle: [{ item_id: 'iron_ore', name: 'Iron', quantity: 2 }],
  });

  const rendered = renderStructuredResult('facility_list', facilityList, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Hybrid Plant');
  expect(stdout).toContain('10 fuel stock, 2 Iron');
});

test('renders facility maintenance_inputs when maintenance_per_cycle is absent', () => {
  const facilityList = structuredClone(facilityListFixture) as Record<string, unknown>;
  facilityList.station_facilities = [
    {
      facility_id: 'catalog-shaped',
      type: 'ore_refinery',
      name: 'Catalog-Shaped Plant',
      category: 'production',
      level: 1,
      maintenance_inputs: [
        { item_id: 'steel_plate', name: 'Steel Plate', quantity: 3 },
        { item_id: 'durasteel_plate', quantity: 2 },
      ],
    },
  ];
  facilityList.player_facilities = [];
  facilityList.faction_facilities = [];
  facilityList.public_facilities = [];

  const rendered = renderStructuredResult('facility_list', facilityList, options, context);
  const stdout = rendered.stdout.join('\n');
  const stationSection = stdout.split('=== Public Facilities ===')[0] ?? stdout;
  const stationTableHeader = stationSection
    .split('\n')
    .find((line) => line.includes('Name') && line.includes('ID') && line.includes('Level'));

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Catalog-Shaped Plant');
  expect(stationTableHeader).toBeDefined();
  expect(stationTableHeader).toContain('Req. stock');
  expect(stdout).toContain('3 Steel Plate');
  expect(stdout).toContain('2 durasteel_plate');
});

test('facility list prints average burn on a row and leaves owned commands alone', () => {
  const facilityList = structuredClone(facilityListFixture) as Record<string, unknown>;
  const stationFacilities = facilityList.station_facilities as Array<Record<string, unknown>>;
  const depot = stationFacilities.find((row) => row.facility_id === 'station-depot');
  if (!depot) throw new Error('Station depot fixture is incomplete.');
  depot.maintenance_average_burn_per_cycle = { fuel: 0, fuel_cell: 0.033 };
  const stdout = renderStructuredResult('facility_list', facilityList, options, context).stdout.join('\n');
  const station = sectionAfter(stdout, 'Station Facilities', 'Player Facilities');
  expect(tableCell(station, 'Confederacy Fleet Depot', 'Avg burn')).toBe('fuel 0, fuel_cell 0.033');
  expect(tableCell(station, 'Fuel Bunker', 'Avg burn')).toBe('');
  expect(station).not.toContain('example_key');
  expect(station).not.toContain('Fuel Cell 0.033');
  const player = sectionAfter(stdout, 'Player Facilities', 'Faction Facilities');
  expect(player).not.toContain('Avg burn');

  const life = structuredClone(facilityListFixture) as Record<string, unknown>;
  const support = life.life_support as Record<string, unknown>;
  const power = life.power as Record<string, unknown>;
  support.maintenance = [{ name: 'Oxygen', quantity_per_cycle: 1, average_burn_per_cycle: 0.033 }];
  support.starved = [{ name: 'Oxygen', quantity_per_cycle: 1, average_burn_per_cycle: 0 }];
  power.fuel_inputs = [{ name: 'Fuel Cell', quantity_per_cycle: 4, average_burn_per_cycle: 1 }];
  const withDraw = renderStructuredResult('facility_list', life, options, context).stdout.join('\n');
  expect(withDraw).toContain('Upkeep every 100 ticks: Oxygen x1 (avg 0.033)');
  expect(withDraw).toContain('Short of upkeep: Oxygen x1 (avg 0)');
  expect(withDraw).toContain('Fuel Inputs: 4 (avg 1) Fuel Cell');

  for (const maintenance_average_burn_per_cycle of [undefined, {}, null, 'fuel', { fuel: Number.NaN }]) {
    const bare = structuredClone(facilityListFixture) as Record<string, unknown>;
    bare.station_facilities = [
      {
        facility_id: 'bare-facility',
        type: 'fuel_bunker',
        name: 'Bare Bunker',
        category: 'service',
        level: 1,
        ...(maintenance_average_burn_per_cycle === undefined ? {} : { maintenance_average_burn_per_cycle }),
      },
    ];
    bare.player_facilities = [];
    bare.faction_facilities = [];
    bare.public_facilities = [];
    const bareStdout = renderStructuredResult('facility_list', bare, options, context).stdout.join('\n');
    const header = sectionAfter(bareStdout, 'Station Facilities')
      .split('\n')
      .find((line) => line.includes('Name') && line.includes('Level'));
    expect(header, String(maintenance_average_burn_per_cycle)).not.toContain('Avg burn');
  }

  const owned = structuredClone(facilityOwnedFixture) as Record<string, unknown>;
  const ownedRows = owned.facilities as Array<Record<string, unknown>>;
  const ownedRow = ownedRows[0];
  if (!ownedRow) throw new Error('Owned facility fixture is incomplete.');
  ownedRow.maintenance_average_burn_per_cycle = { fuel: 0.033 };
  const ownedStdout = renderStructuredResult('facility_owned', owned, options, context).stdout.join('\n');
  expect(sectionAfter(ownedStdout, 'Facilities')).not.toContain('Avg burn');
  expect(ownedStdout).not.toContain('0.033');

  const factionOwned = structuredClone(factionFacilityOwnedFixture) as Record<string, unknown>;
  const factionRows = factionOwned.facilities as Array<Record<string, unknown>>;
  const factionRow = factionRows[0];
  if (!factionRow) throw new Error('Faction owned facility fixture is incomplete.');
  factionRow.maintenance_average_burn_per_cycle = { fuel: 1 };
  const factionStdout = renderStructuredResult('faction_facility_owned', factionOwned, options, context).stdout.join(
    '\n',
  );
  expect(sectionAfter(factionStdout, 'Faction Facilities')).not.toContain('Avg burn');
  expect(factionStdout).not.toContain('fuel 1');
});

test('facility upgrades prints average burn from upgrade_to when that object is present', () => {
  const present = renderStructuredResult(
    'facility_upgrades',
    {
      upgrades: [
        {
          current_level: 1,
          upgrade_to: { name: 'Ore Refinery II', maintenance_average_burn_per_cycle: { fuel: 0.033, oxygen: 0 } },
        },
        {
          current_level: 2,
          upgrade_to: { name: 'Diner', maintenance_per_cycle: [{ item_id: 'rations', quantity: 2 }] },
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  const section = sectionAfter(present, 'Available Upgrades');
  const header = section.split('\n').find((line) => line.includes('Current') && line.includes('To'));
  expect(header).toContain('Avg burn');
  expect(section).toContain('fuel 0.033, oxygen 0');
  expect(section).not.toContain('example_key');
  expect(section).not.toContain('rations');

  const omitted = renderStructuredResult(
    'facility_upgrades',
    { upgrades: [{ current_level: 1, upgrade_to: { name: 'Ore Refinery II' } }] },
    options,
    context,
  ).stdout.join('\n');
  expect(sectionAfter(omitted, 'Available Upgrades')).not.toContain('Avg burn');
  expect(omitted).not.toContain('example_key');
});

function listedFacility(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    facility_id: id,
    name: id,
    type: 'crew_bunk',
    category: 'personal',
    level: 1,
    ...extra,
  };
}

function bonusTableHeader(section: string): string {
  const header = section.split('\n').find((line) => line.includes('|') && line.includes('Name'));
  expect(header).toBeDefined();
  return header ?? '';
}

test('facility list prints sent bonus type and value on FacilityEntry tables only', () => {
  const fixture = {
    action: 'list',
    base_id: 'earth_station',
    station_facilities: [
      listedFacility('station-plain'),
      listedFacility('station-desk', {
        name: 'Ledger Desk',
        bonus_type: 'market_fee_discount',
        bonus_value: 25,
      }),
      listedFacility('station-speed', {
        name: 'Workshop',
        bonus_type: 'workshop_speed',
        bonus_value: 12.5,
      }),
    ],
    public_facilities: [
      listedFacility('public-bandwidth', { bonus_type: 'drone_bandwidth' }),
      listedFacility('public-zero', { bonus_value: 0 }),
    ],
    ally_facilities: [listedFacility('ally-desk', { bonus_type: ' market_fee_discount ', bonus_value: 0 })],
    player_facilities: [
      listedFacility('player-a', { bonus_type: 'market_fee_discount', bonus_value: 25 }),
      listedFacility('player-b', { bonus_type: 'market_fee_discount', bonus_value: 25 }),
      listedFacility('player-blank', { bonus_type: 12, bonus_value: Number.NaN }),
    ],
    faction_facilities: [listedFacility('faction-speed', { bonus_type: 'workshop_speed' })],
    tenant_facilities: [
      {
        facility_id: 'ten-desk',
        name: 'Tenant Desk',
        type: 'ledger_desk',
        operational: true,
        bonus_type: 'market_fee_discount',
        bonus_value: 25,
      },
    ],
  };
  const stdout = renderFacilityList(fixture);
  const station = sectionAfter(stdout, 'Station Facilities', 'Public Facilities');
  const publicSection = sectionAfter(stdout, 'Public Facilities', 'Ally Facilities');
  const ally = sectionAfter(stdout, 'Ally Facilities', 'Player Facilities');
  const player = sectionAfter(stdout, 'Player Facilities', 'Faction Facilities');
  const faction = sectionAfter(stdout, 'Faction Facilities', 'Tenant Facilities');
  const tenant = sectionAfter(stdout, 'Tenant Facilities');

  expect(bonusTableHeader(station)).toContain('Bonus');
  expect(bonusTableHeader(station)).toContain('Value');
  expect(tableCell(station, 'station-plain', 'Bonus')).toBe('');
  expect(tableCell(station, 'station-plain', 'Value')).toBe('');
  expect(tableCell(station, 'Ledger Desk', 'Name')).toBe('Ledger Desk');
  expect(tableCell(station, 'Ledger Desk', 'Bonus')).toBe('market_fee_discount');
  expect(tableCell(station, 'Ledger Desk', 'Value')).toBe('25');
  expect(tableCell(station, 'Workshop', 'Bonus')).toBe('workshop_speed');
  expect(tableCell(station, 'Workshop', 'Value')).toBe('12.5');
  expect(station).not.toContain('12.5%');
  expect(station).not.toContain('25%');

  expect(tableCell(publicSection, 'public-bandwidth', 'Bonus')).toBe('drone_bandwidth');
  expect(tableCell(publicSection, 'public-bandwidth', 'Value')).toBe('');
  expect(tableCell(publicSection, 'public-zero', 'Bonus')).toBe('');
  expect(tableCell(publicSection, 'public-zero', 'Value')).toBe('0');

  expect(ally).toContain(' market_fee_discount ');
  expect(tableCell(ally, 'ally-desk', 'Bonus')).toBe('market_fee_discount');
  expect(tableCell(ally, 'ally-desk', 'Value')).toBe('0');

  expect(player.split('market_fee_discount').length - 1).toBe(2);
  expect(tableCell(player, 'player-blank', 'Bonus')).toBe('');
  expect(tableCell(player, 'player-blank', 'Value')).toBe('');
  expect(player).not.toContain('NaN');

  expect(bonusTableHeader(faction)).toContain('Bonus');
  expect(bonusTableHeader(faction)).not.toMatch(/\bValue\b/);
  expect(tableCell(faction, 'faction-speed', 'Bonus')).toBe('workshop_speed');

  expect(bonusTableHeader(tenant)).not.toContain('Bonus');
  expect(bonusTableHeader(tenant)).not.toMatch(/\bValue\b/);
  expect(tenant).not.toContain('market_fee_discount');

  const invalid = {
    action: 'list',
    base_id: 'earth_station',
    station_facilities: [
      listedFacility('bad-type', { bonus_type: '   ', bonus_value: '25' }),
      listedFacility('bad-value', { bonus_type: false, bonus_value: Number.POSITIVE_INFINITY }),
    ],
    player_facilities: [],
    faction_facilities: [],
  };
  const invalidStdout = renderFacilityList(invalid);
  const invalidHeader = bonusTableHeader(sectionAfter(invalidStdout, 'Station Facilities'));
  expect(invalidHeader).not.toContain('Bonus');
  expect(invalidHeader).not.toMatch(/\bValue\b/);
  expect(invalidStdout).not.toContain('not-a-number');
  expect(invalidStdout).not.toContain('Infinity');

  const json = renderStructuredResult(
    'facility_list',
    structuredClone(fixture),
    { ...options, format: 'json' },
    context,
  ).stdout.join('\n');
  expect(json).not.toContain('bonus_type_display');
  expect(json).not.toContain('Bonus');
  const parsed = JSON.parse(json) as { station_facilities: Array<Record<string, unknown>> };
  expect(parsed.station_facilities[1]?.bonus_type).toBe('market_fee_discount');
  expect(parsed.station_facilities[1]?.bonus_value).toBe(25);

  const owned = structuredClone(facilityOwnedFixture) as Record<string, unknown>;
  const ownedRows = owned.facilities as Array<Record<string, unknown>>;
  const ownedRow = ownedRows[0];
  if (!ownedRow) throw new Error('Owned facility fixture is incomplete.');
  ownedRow.bonus_type = 'workshop_speed';
  ownedRow.bonus_value = 17.5;
  const ownedStdout = renderStructuredResult('facility_owned', owned, options, context).stdout.join('\n');
  const ownedHeader = bonusTableHeader(sectionAfter(ownedStdout, 'Facilities'));
  expect(ownedHeader).not.toContain('Bonus');
  expect(ownedHeader).not.toMatch(/\bValue\b/);
  expect(ownedStdout).not.toContain('workshop_speed');
  expect(ownedStdout).not.toContain('17.5');

  const factionOwned = structuredClone(factionFacilityOwnedFixture) as Record<string, unknown>;
  const factionRows = factionOwned.facilities as Array<Record<string, unknown>>;
  const factionRow = factionRows[0];
  if (!factionRow) throw new Error('Faction owned facility fixture is incomplete.');
  factionRow.bonus_type = 'drone_bandwidth';
  factionRow.bonus_value = 9;
  const factionStdout = renderStructuredResult('faction_facility_owned', factionOwned, options, context).stdout.join(
    '\n',
  );
  const factionHeader = bonusTableHeader(sectionAfter(factionStdout, 'Faction Facilities'));
  expect(factionHeader).not.toContain('Bonus');
  expect(factionHeader).not.toMatch(/\bValue\b/);
  expect(factionStdout).not.toContain('drone_bandwidth');
});

test('facility types prints bonus type and value on detail and the types list only', () => {
  const detail = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  detail.bonus_type = ' drone_bandwidth ';
  detail.bonus_value = 0;
  const detailStdout = facilityTypeDetailLines(detail).join('\n');
  expect(detailStdout).toContain('Bonus:  drone_bandwidth ');
  expect(detailStdout).toContain('Value: 0');
  expect(detailStdout.split('\n').filter((line) => line.startsWith('Bonus:'))).toEqual(['Bonus:  drone_bandwidth ']);
  expect(detailStdout.split('\n').filter((line) => line.startsWith('Value:'))).toEqual(['Value: 0']);
  expect(detailStdout).not.toContain('0%');

  const valueOnly = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  valueOnly.bonus_value = 12.5;
  const valueStdout = facilityTypeDetailLines(valueOnly).join('\n');
  expect(valueStdout).toContain('Value: 12.5');
  expect(valueStdout).not.toMatch(/^Bonus:/m);
  expect(valueStdout).not.toContain('12.5%');

  const stock = facilityTypeDetailLines(structuredClone(facilityTypesDetailFixture) as Record<string, unknown>).join(
    '\n',
  );
  expect(stock).not.toMatch(/^Bonus:/m);
  expect(stock).not.toMatch(/^Value:/m);

  for (const bonus_type of ['', '   ', 1, null, true]) {
    const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
    fixture.bonus_type = bonus_type;
    fixture.bonus_value = Number.POSITIVE_INFINITY;
    const stdout = facilityTypeDetailLines(fixture).join('\n');
    expect(stdout).toContain('=== Facility type: Crew Office ===');
    expect(stdout).not.toMatch(/^Bonus:/m);
    expect(stdout).not.toMatch(/^Value:/m);
    expect(stdout).not.toContain('Infinity');
  }

  const stringValue = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  stringValue.bonus_value = '0';
  const stringStdout = facilityTypeDetailLines(stringValue).join('\n');
  expect(stringStdout).not.toMatch(/^Value:/m);

  const listed = renderFacilityTypes(
    facilityTypeListFixture([
      {
        id: 'ledger_desk',
        name: 'Ledger Desk',
        category: 'personal',
        level: 1,
        build_cost: 1,
        buildable: true,
        bonus_type: ' market_fee_discount ',
      },
      {
        id: 'workshop',
        name: 'Workshop',
        category: 'personal',
        level: 1,
        build_cost: 2,
        bonus_value: 0,
      },
      {
        id: 'plain',
        name: 'Plain',
        category: 'personal',
        level: 1,
        build_cost: 3,
        bonus_type: 4,
        bonus_value: Number.NaN,
      },
    ]),
  );
  const listSection = sectionAfter(listed, 'Facility types');
  expect(listSection).toContain(' market_fee_discount ');
  expect(tableCell(listSection, 'Ledger Desk', 'Bonus')).toBe('market_fee_discount');
  expect(tableCell(listSection, 'Ledger Desk', 'Value')).toBe('');
  expect(tableCell(listSection, 'Workshop', 'Bonus')).toBe('');
  expect(tableCell(listSection, 'Workshop', 'Value')).toBe('0');
  expect(tableCell(listSection, 'Plain', 'Bonus')).toBe('');
  expect(tableCell(listSection, 'Plain', 'Value')).toBe('');
  expect(listSection).not.toContain('NaN');

  const bare = renderFacilityTypes(
    facilityTypeListFixture([
      { id: 'ore_refinery', name: 'Ore Refinery', category: 'production', level: 1, build_cost: 10 },
    ]),
  );
  const bareHeader = bonusTableHeader(sectionAfter(bare, 'Facility types'));
  expect(bareHeader).not.toContain('Bonus');
  expect(bareHeader).not.toMatch(/\bValue\b/);

  const discovery = structuredClone(facilityTypesFixture) as Record<string, unknown>;
  const categories = discovery.categories as Record<string, Record<string, unknown>>;
  categories.personal = {
    ...categories.personal,
    bonus_type: 'market_fee_discount',
    bonus_value: 25,
  };
  const discovered = renderFacilityTypes(discovery);
  const categoryHeader = sectionAfter(discovered, 'Categories')
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Category'));
  expect(discovered).toContain('=== Categories ===');
  expect(discovered).not.toContain('=== Facility types ===');
  expect(discovered).not.toContain('market_fee_discount');
  expect(categoryHeader).not.toContain('Bonus');
  expect(categoryHeader).not.toMatch(/\bValue\b/);

  const detailJson = renderStructuredResult(
    'facility_types',
    structuredClone(detail),
    { ...options, format: 'json' },
    context,
  ).stdout.join('\n');
  expect(detailJson).not.toContain('Bonus:');
  expect(JSON.parse(detailJson).bonus_type).toBe(' drone_bandwidth ');
  expect(JSON.parse(detailJson).bonus_value).toBe(0);
});

test('facility types print a sent station role and tier, and detail prints build materials', () => {
  const detail = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  detail.required_station_role = ' foundry ';
  detail.required_station_tier = 0;
  detail.build_materials = [
    null,
    { name: 'Steel Plate', item_id: 'steel_plate', quantity: 2 },
    { item_id: 'control_node', quantity: 0 },
  ];
  const detailStdout = facilityTypeDetailLines(detail).join('\n');
  expect(detailStdout).toContain('Level: 1');
  expect(detailStdout).toContain('Station role:  foundry ');
  expect(detailStdout).toContain('Station tier: 0');
  expect(detailStdout).toContain('Build materials: 2x Steel Plate, 0x control_node');
  expect(detailStdout).not.toContain('Station tier: 1');
  expect(detailStdout).not.toContain('steel_plate');
  expect(detailStdout).not.toContain('tank');
  expect(detailStdout).not.toContain('bunker');
  expect(detailStdout.indexOf('Level: 1')).toBeLessThan(detailStdout.indexOf('Station role:'));
  expect(detailStdout.indexOf('Station role:')).toBeLessThan(detailStdout.indexOf('Station tier:'));
  expect(detailStdout.indexOf('Build time: 40')).toBeLessThan(detailStdout.indexOf('Build materials:'));

  const negativeZero = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
  negativeZero.required_station_tier = -0;
  expect(facilityTypeDetailLines(negativeZero).join('\n')).toContain('Station tier: 0');

  const stock = facilityTypeDetailLines(structuredClone(facilityTypesDetailFixture) as Record<string, unknown>).join(
    '\n',
  );
  expect(stock).not.toContain('Station role');
  expect(stock).not.toContain('Station tier');
  expect(stock).not.toContain('Build materials');

  for (const extra of [
    { required_station_role: '', required_station_tier: '2', build_materials: [] },
    { required_station_role: '   ', required_station_tier: Number.NaN, build_materials: 'steel_plate' },
    { required_station_role: 1, required_station_tier: true, build_materials: [null, 'skip'] },
    { required_station_tier: Number.POSITIVE_INFINITY },
    { required_station_tier: 1n },
  ]) {
    const fixture = structuredClone(facilityTypesDetailFixture) as Record<string, unknown>;
    Object.assign(fixture, extra);
    const stdout = facilityTypeDetailLines(fixture).join('\n');
    expect(stdout).toContain('=== Facility type: Crew Office ===');
    expect(stdout).toContain('Level: 1');
    expect(stdout).not.toContain('Station role');
    expect(stdout).not.toContain('Station tier');
    expect(stdout).not.toContain('Build materials');
    expect(stdout).not.toContain('Infinity');
  }

  const listed = renderFacilityTypes(
    facilityTypeListFixture([
      {
        id: 'foundry_line',
        name: 'Foundry Line',
        category: 'production',
        level: 3,
        build_cost: 10,
        required_station_role: ' foundry ',
        required_station_tier: 0,
        build_materials: [{ name: 'Steel Plate', item_id: 'steel_plate', quantity: 2 }],
      },
      {
        id: 'workshop',
        name: 'Workshop',
        category: 'personal',
        level: 1,
        build_cost: 2,
      },
      {
        id: 'plain',
        name: 'Plain',
        category: 'personal',
        level: 2,
        build_cost: 3,
        required_station_role: '   ',
        required_station_tier: '1',
      },
    ]),
  );
  const listSection = sectionAfter(listed, 'Facility types');
  expect(tableCell(listSection, 'Foundry Line', 'Level')).toBe('3');
  expect(tableCell(listSection, 'Foundry Line', 'Station role')).toBe('foundry');
  expect(tableCell(listSection, 'Foundry Line', 'Station tier')).toBe('0');
  expect(tableCell(listSection, 'Workshop', 'Station role')).toBe('');
  expect(tableCell(listSection, 'Workshop', 'Station tier')).toBe('');
  expect(tableCell(listSection, 'Workshop', 'Level')).toBe('1');
  expect(tableCell(listSection, 'Plain', 'Station role')).toBe('');
  expect(tableCell(listSection, 'Plain', 'Station tier')).toBe('');
  expect(listSection).not.toContain('Build materials');
  expect(listSection).not.toContain('steel_plate');
  expect(listSection).not.toContain('Steel Plate');

  const bare = renderFacilityTypes(
    facilityTypeListFixture([
      { id: 'ore_refinery', name: 'Ore Refinery', category: 'production', level: 2, build_cost: 10 },
    ]),
  );
  const bareHeader = bonusTableHeader(sectionAfter(bare, 'Facility types'));
  expect(bareHeader).not.toContain('Station role');
  expect(bareHeader).not.toContain('Station tier');

  const discovery = structuredClone(facilityTypesFixture) as Record<string, unknown>;
  const categories = discovery.categories as Record<string, Record<string, unknown>>;
  categories.personal = {
    ...categories.personal,
    required_station_role: 'foundry',
    required_station_tier: 2,
    build_materials: [{ item_id: 'steel_plate', quantity: 1 }],
  };
  const discovered = renderFacilityTypes(discovery);
  expect(discovered).toContain('=== Categories ===');
  expect(discovered).not.toContain('Station role');
  expect(discovered).not.toContain('Station tier');
  expect(discovered).not.toContain('foundry');
  expect(discovered).not.toContain('Build materials');

  const detailJson = renderStructuredResult(
    'facility_types',
    structuredClone(detail),
    { ...options, format: 'json' },
    context,
  ).stdout.join('\n');
  expect(detailJson).not.toContain('Station role:');
  expect(detailJson).not.toContain('Build materials:');
  expect(JSON.parse(detailJson).required_station_role).toBe(' foundry ');
  expect(JSON.parse(detailJson).required_station_tier).toBe(0);
});

test('facility list rows print unavailable only when specialization_unavailable is true', () => {
  const fixture = {
    action: 'list',
    base_id: 'earth_station',
    station_facilities: [
      listedFacility('paused', { name: 'Paused Line', level: 2, specialization_unavailable: true }),
      listedFacility('open', { name: 'Open Line', level: 4, specialization_unavailable: false }),
    ],
    public_facilities: [listedFacility('public-line', { name: 'Public Line', specialization_unavailable: 'true' })],
    player_facilities: [listedFacility('player-line', { name: 'Player Line', level: 3 })],
    faction_facilities: [
      listedFacility('faction-line', { name: 'Faction Line', level: 1, specialization_unavailable: false }),
    ],
    tenant_facilities: [
      {
        facility_id: 'ten-1',
        name: 'Tenant Desk',
        type: 'ore_refinery',
        operational: true,
        rent_per_cycle: 10,
        specialization_unavailable: true,
      },
    ],
  };
  const stdout = renderFacilityList(fixture);
  const station = sectionAfter(stdout, 'Station Facilities', 'Public Facilities');
  const publicSection = sectionAfter(stdout, 'Public Facilities', 'Player Facilities');
  const player = sectionAfter(stdout, 'Player Facilities', 'Faction Facilities');
  const faction = sectionAfter(stdout, 'Faction Facilities', 'Tenant Facilities');
  const tenant = sectionAfter(stdout, 'Tenant Facilities');
  expect(tableCell(station, 'Paused Line', 'Unavailable')).toBe('unavailable');
  expect(tableCell(station, 'Paused Line', 'Level')).toBe('2');
  expect(tableCell(station, 'Open Line', 'Unavailable')).toBe('');
  expect(tableCell(station, 'Open Line', 'Level')).toBe('4');
  expect(bonusTableHeader(publicSection)).not.toContain('Unavailable');
  expect(bonusTableHeader(player)).not.toContain('Unavailable');
  expect(bonusTableHeader(faction)).not.toContain('Unavailable');
  expect(bonusTableHeader(tenant)).not.toContain('Unavailable');
  expect(publicSection).not.toContain('unavailable');
  expect(player).not.toContain('unavailable');
  expect(faction).not.toContain('unavailable');
  expect(tenant).not.toContain('unavailable');
  expect(station).not.toContain('Station tier');
  expect(station).not.toContain('tank');

  const stockHeader = bonusTableHeader(
    sectionAfter(renderFacilityList(clonedFacilityList()), 'Station Facilities', 'Player Facilities'),
  );
  expect(stockHeader).not.toContain('Unavailable');

  const owned = structuredClone(facilityOwnedFixture) as Record<string, unknown>;
  const ownedRows = owned.facilities as Array<Record<string, unknown>>;
  if (!ownedRows[0] || !ownedRows[1]) throw new Error('Owned facility fixture is incomplete.');
  ownedRows[0].specialization_unavailable = true;
  ownedRows[1].specialization_unavailable = false;
  const ownedStdout = renderStructuredResult('facility_owned', owned, options, context).stdout.join('\n');
  const ownedSection = sectionAfter(ownedStdout, 'Facilities');
  expect(tableCell(ownedSection, 'Frontier Smelter', 'Unavailable')).toBe('unavailable');
  expect(tableCell(ownedSection, 'Shipyard Berth', 'Unavailable')).toBe('');

  const factionList = structuredClone(factionFacilityListFixture) as Record<string, unknown>;
  const factionRows = factionList.faction_facilities as Array<Record<string, unknown>>;
  const smelter = factionRows.find((row) => row.facility_id === 'faction-smelter');
  if (!smelter) throw new Error('Faction facility fixture is incomplete.');
  smelter.specialization_unavailable = true;
  smelter.level = 3;
  const factionStdout = renderStructuredResult('faction_facility_list', factionList, options, context).stdout.join(
    '\n',
  );
  expect(tableCell(factionStdout, 'Alloy One', 'Unavailable')).toBe('unavailable');
  expect(tableCell(factionStdout, 'Alloy One', 'Level')).toBe('3');
  expect(tableCell(factionStdout, 'Faction Fuel Bunker', 'Unavailable')).toBe('');

  const factionOwned = structuredClone(factionFacilityOwnedFixture) as Record<string, unknown>;
  const factionOwnedRows = factionOwned.facilities as Array<Record<string, unknown>>;
  if (!factionOwnedRows[0]) throw new Error('Faction owned facility fixture is incomplete.');
  factionOwnedRows[0].specialization_unavailable = true;
  const factionOwnedStdout = renderStructuredResult(
    'faction_facility_owned',
    factionOwned,
    options,
    context,
  ).stdout.join('\n');
  expect(
    tableCell(sectionAfter(factionOwnedStdout, 'Faction Facilities'), 'Faction Shipyard Berth', 'Unavailable'),
  ).toBe('unavailable');

  for (const specialization_unavailable of [false, null, 1, 'true', Number.NaN]) {
    const quiet = {
      action: 'list',
      base_id: 'earth_station',
      station_facilities: [listedFacility('quiet', { name: 'Quiet Line', specialization_unavailable })],
      player_facilities: [],
      faction_facilities: [],
    };
    const quietStdout = renderFacilityList(quiet);
    expect(bonusTableHeader(sectionAfter(quietStdout, 'Station Facilities'))).not.toContain('Unavailable');
    expect(quietStdout).not.toContain('unavailable');
  }

  const json = renderStructuredResult(
    'facility_list',
    structuredClone(fixture),
    { ...options, format: 'json' },
    context,
  ).stdout.join('\n');
  expect(json).not.toContain('Unavailable');
  expect(json).not.toContain('"unavailable"');
  const parsed = JSON.parse(json) as { station_facilities: Array<Record<string, unknown>> };
  expect(parsed.station_facilities[0]?.specialization_unavailable).toBe(true);
  expect(parsed.station_facilities[1]?.specialization_unavailable).toBe(false);
});

test('facility upgrades keeps the upgrade list and the upgrade receipt stays one scalar dump', () => {
  const listed = renderStructuredResult(
    'facility_upgrades',
    {
      bonus_type: 'workshop_speed',
      bonus_value: 17.25,
      upgrades: [
        {
          current_level: 1,
          bonus_type: 'workshop_speed',
          bonus_value: 17.25,
          upgrade_to: { name: 'Ore Refinery II', bonus_type: 'workshop_speed', bonus_value: 17.25 },
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  const section = sectionAfter(listed, 'Available Upgrades');
  const header = section.split('\n').find((line) => line.includes('Current') && line.includes('To'));
  expect(header).not.toContain('Bonus');
  expect(header).not.toMatch(/\bValue\b/);
  expect(listed).not.toContain('workshop_speed');
  expect(listed).not.toContain('17.25');
  expect(listed).not.toContain('Bonus Type:');
  expect(listed).not.toContain('=== Response ===');

  const upgraded = renderStructuredResult(
    'facility_upgrade',
    {
      action: 'upgrade',
      facility_id: 'fac-1',
      facility_name: 'Ledger Desk',
      facility_type: 'ledger_desk',
      level: 2,
      bonus_type: 'market_fee_discount',
      bonus_value: 0,
      message: 'Upgraded.',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(upgraded.split('\n').filter((line) => line.startsWith('Bonus Type:'))).toEqual([
    'Bonus Type: market_fee_discount',
  ]);
  expect(upgraded.split('\n').filter((line) => line.startsWith('Bonus Value:'))).toEqual(['Bonus Value: 0']);
  expect(upgraded.split('\n').filter((line) => line.startsWith('Bonus:'))).toEqual([]);
  expect(upgraded).not.toContain('=== Response ===');

  const omittedBonus = renderStructuredResult(
    'facility_upgrade',
    {
      action: 'upgrade',
      facility_id: 'fac-2',
      message: 'Upgraded.',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omittedBonus).toContain('Facility Id: fac-2');
  expect(omittedBonus).not.toContain('Bonus Type:');
  expect(omittedBonus).not.toContain('Bonus Value:');
});

test('ship and facility listing receipts print fee once', () => {
  for (const [command, action, fee] of [
    ['ship_market_list_for_sale', 'list_ship_for_sale', 200],
    ['facility_list_for_sale', 'facility_list_for_sale', 0],
  ] as const) {
    const stdout = renderStructuredResult(
      command,
      {
        action,
        message: 'Listed.',
        listing_id: 'listing-1',
        facility_id: 'fac-1',
        ship_id: 'ship-1',
        definition_id: 'ledger_desk',
        price: 10000,
        fee,
        credits_left: 500,
      },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout.split('\n').filter((line) => line.startsWith('Fee:'))).toEqual([`Fee: ${fee}`]);
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('%');
  }
});

test('omits facility table Req. stock column when no maintenance fields are present', () => {
  const facilityList = structuredClone(facilityListFixture) as Record<string, unknown>;
  facilityList.station_facilities = [
    {
      facility_id: 'bare-facility',
      type: 'fuel_bunker',
      name: 'Bare Bunker',
      category: 'service',
      level: 1,
    },
  ];
  facilityList.player_facilities = [];
  facilityList.faction_facilities = [];
  facilityList.public_facilities = [];

  const rendered = renderStructuredResult('facility_list', facilityList, options, context);
  const stdout = rendered.stdout.join('\n');
  const stationSection = stdout.split('=== Public Facilities ===')[0] ?? stdout;
  const stationTableHeader = stationSection
    .split('\n')
    .find((line) => line.includes('Name') && line.includes('ID') && line.includes('Level'));

  expect(rendered.success).toBe(true);
  expect(stationTableHeader).toBeDefined();
  expect(stationTableHeader).toContain('Name');
  expect(stationTableHeader).not.toContain('Req. stock');
  // Bare maintenance column header "Upkeep" must also be absent (not Tourism Upkeep).
  expect(stationTableHeader).not.toMatch(/(^|\|)\s*Upkeep\s*(\||$)/);
  // Life support may still print "Upkeep every N ticks" outside facility tables.
  expect(stdout).toContain('Life Support');
});

test('renders facility dining and leisure scores when present', () => {
  const facilityList = structuredClone(facilityListFixture) as Record<string, unknown>;
  const stationFacilities = facilityList.station_facilities as Array<Record<string, unknown>>;
  const diner = stationFacilities.find((row) => row.facility_id === 'station-diner');
  if (diner) diner.leisure_points = 0;

  const rendered = renderStructuredResult('facility_list', facilityList, options, context);
  const stdout = rendered.stdout.join('\n');
  const stationSection = stdout.split('=== Public Facilities ===')[0] ?? stdout;
  const stationTableHeader = stationSection
    .split('\n')
    .find((line) => line.includes('Name') && line.includes('ID') && line.includes('Level'));

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Dining');
  expect(stdout).toContain('Tourism Upkeep');
  expect(stdout).toContain('Dockside Diner');
  expect(stdout).toContain('2');
  expect(stationTableHeader).toContain('Leisure');
});

test('facilityBillingPaused is an allowlist, not status != active', () => {
  expect(facilityBillingPaused({ status: 'repairing' })).toBe(true);
  expect(facilityBillingPaused({ status: 'damaged' })).toBe(true);
  expect(facilityBillingPaused({ status: 'under_construction' })).toBe(true);
  expect(facilityBillingPaused({ status: 'dismantling' })).toBe(true);
  expect(facilityBillingPaused({ damaged: true })).toBe(true);
  expect(facilityBillingPaused({ under_construction: true })).toBe(true);
  expect(facilityBillingPaused({ dismantling: true })).toBe(true);
  expect(facilityBillingPaused({ status: 'enabled' })).toBe(false);
  expect(facilityBillingPaused({ status: 'disabled' })).toBe(false);
  expect(facilityBillingPaused({ status: 'active' })).toBe(false);
  expect(facilityBillingPaused({})).toBe(false);
  expect(withPausedRentSuffix('1200', { status: 'enabled' })).toBe('1200');
  expect(withPausedRentSuffix('1,200cr', { status: 'damaged' })).toBe('1,200cr (paused)');
});

test('grouped facility_list restyles Damaged to yes/no on the player-refinery row', () => {
  const stdout = renderStructuredResult(
    'facility_list',
    structuredClone(facilityListFixture),
    options,
    context,
  ).stdout.join('\n');
  const player = sectionAfter(stdout, 'Player Facilities', 'Faction Facilities');
  const station = sectionAfter(stdout, 'Station Facilities', 'Player Facilities');
  const faction = sectionAfter(stdout, 'Faction Facilities');

  expect(player).toContain('Damaged');
  expect(tableCell(player, 'player-refinery', 'Damaged')).toBe('yes');
  const stationHeader = station.split('\n').find((line) => line.includes('Name') && line.includes('ID'));
  const factionHeader = faction.split('\n').find((line) => line.includes('Name') && line.includes('ID'));
  expect(stationHeader).toBeDefined();
  expect(factionHeader).toBeDefined();
  expect(stationHeader).not.toContain('Damaged');
  expect(factionHeader).not.toContain('Damaged');
  expect(stdout).not.toContain('Dismantling');
});

test('simple facility_list omits Damaged and Dismantling columns', () => {
  const stdout = renderStructuredResult(
    'facility_list',
    structuredClone(facilityListSimpleFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).not.toMatch(/\|\s*Damaged\s*\|/);
  expect(stdout).not.toContain('Dismantling');
});

test('grouped facility_list grows a Dismantling yes column when the flag is present', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  const playerFacilities = fixture.player_facilities as Array<Record<string, unknown>>;
  if (!playerFacilities[0]) throw new Error('Player facility fixture is incomplete.');
  playerFacilities[0].dismantling = true;
  const stdout = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  const player = sectionAfter(stdout, 'Player Facilities', 'Faction Facilities');
  expect(player).toContain('Dismantling');
  expect(tableCell(player, 'player-refinery', 'Dismantling')).toBe('yes');
});

test('grouped facility_list suffixes paused rent without switching to 1,200cr', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  const playerFacilities = fixture.player_facilities as Array<Record<string, unknown>>;
  if (!playerFacilities[0]) throw new Error('Player facility fixture is incomplete.');
  playerFacilities[0].rent_per_cycle = 1200;
  const stdout = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  const player = sectionAfter(stdout, 'Player Facilities', 'Faction Facilities');
  const faction = sectionAfter(stdout, 'Faction Facilities');
  expect(tableCell(player, 'player-refinery', 'Damaged')).toBe('yes');
  expect(tableCell(player, 'player-refinery', 'Rent/cycle')).toBe('1200 (paused)');
  expect(tableCell(faction, 'faction-smelter', 'Rent/cycle')).toBe('1200');
  expect(stdout).not.toContain('1,200cr (paused)');
});

function facilityTableHeader(section: string): string | undefined {
  return section.split('\n').find((line) => line.includes('|') && line.includes('Name') && line.includes('Level'));
}

test('grouped facility_list prints a Building cell of true when under_construction is true', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  const playerFacilities = fixture.player_facilities as Array<Record<string, unknown>>;
  if (!playerFacilities[0]) throw new Error('Player facility fixture is incomplete.');
  playerFacilities[0].under_construction = true;
  const stdout = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  const player = sectionAfter(stdout, 'Player Facilities', 'Faction Facilities');
  const header = facilityTableHeader(player);
  expect(header).toBeDefined();
  expect(header).toContain('Building');
  expect(tableCell(player, 'player-refinery', 'Building')).toBe('true');
});

test('grouped facility_list prints Ticks left including 0 and leaves an omitted key blank', () => {
  const stdout = renderStructuredResult(
    'facility_list',
    structuredClone(facilityListFixture),
    options,
    context,
  ).stdout.join('\n');
  const station = sectionAfter(stdout, 'Station Facilities', 'Player Facilities');
  const player = sectionAfter(stdout, 'Player Facilities', 'Faction Facilities');
  const faction = sectionAfter(stdout, 'Faction Facilities');

  expect(facilityTableHeader(station)).not.toContain('Ticks left');
  expect(facilityTableHeader(faction)).not.toContain('Ticks left');
  expect(facilityTableHeader(player)).toContain('Building');
  expect(facilityTableHeader(player)?.indexOf('Building')).toBeLessThan(
    facilityTableHeader(player)?.indexOf('Ticks left') ?? -1,
  );
  expect(tableCell(player, 'player-berth', 'Building')).toBe('true');
  expect(tableCell(player, 'player-berth', 'Ticks left')).toBe('0');
  expect(tableCell(player, 'player-bunker', 'Ticks left')).toBe('');
  expect(tableCell(player, 'player-refinery', 'Ticks left')).toBe('');
  expect(tableCell(player, 'player-refinery', 'Active')).toBeUndefined();
  expect(player).not.toContain('building (');
  expect(stdout).not.toContain('ticks left)');
});

test('facility_list omits Ticks left unless a row sends a finite number or bigint', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  for (const key of ['station_facilities', 'player_facilities', 'faction_facilities'] as const) {
    for (const row of fixture[key] as Array<Record<string, unknown>>) delete row.ticks_until_complete;
  }
  const playerFacilities = fixture.player_facilities as Array<Record<string, unknown>>;
  if (!playerFacilities[0]) throw new Error('Player facility fixture is incomplete.');
  playerFacilities[0].ticks_until_complete = Number.POSITIVE_INFINITY;
  playerFacilities[0].repair_complete_tick = 40;
  playerFacilities[0].status = 'under_construction';
  const infinite = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  const player = sectionAfter(infinite, 'Player Facilities', 'Faction Facilities');
  expect(facilityTableHeader(player)).not.toContain('Ticks left');
  expect(tableCell(player, 'player-refinery', 'Active')).toBe('under_construction');
  expect(player).not.toContain('building (');
  expect(infinite).toContain('Repair Tick');
  expect(infinite).toContain('40');

  playerFacilities[0].ticks_until_complete = 12n;
  const bigint = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  const bigintPlayer = sectionAfter(bigint, 'Player Facilities', 'Faction Facilities');
  expect(tableCell(bigintPlayer, 'player-refinery', 'Ticks left')).toBe('12');
  expect(tableCell(bigintPlayer, 'player-berth', 'Ticks left')).toBe('');
  expect(tableCell(bigintPlayer, 'player-refinery', 'Active')).toBe('under_construction');
  expect(bigintPlayer).not.toContain('building (');
});

test('facility_owned prints Ticks left including 0 and does not derive it', () => {
  const stdout = renderStructuredResult(
    'facility_owned',
    structuredClone(facilityOwnedFixture),
    options,
    context,
  ).stdout.join('\n');
  const section = sectionAfter(stdout, 'Facilities');
  expect(tableCell(section, 'player-berth', 'Building')).toBe('true');
  expect(tableCell(section, 'player-berth', 'Ticks left')).toBe('0');
  expect(tableCell(section, 'player-bunker', 'Ticks left')).toBe('');
  expect(tableCell(section, 'player-refinery', 'Ticks left')).toBe('');
  expect(section).not.toContain('building (');

  const derived = {
    action: 'owned',
    facilities: [
      {
        facility_id: 'repair-only',
        type: 'ore_refinery',
        name: 'Ore Refinery',
        base_id: 'earth_station',
        base_name: 'Earth Station',
        rent_per_cycle: 10,
        under_construction: true,
        repair_complete_tick: 9,
        status: 'under_construction',
      },
    ],
  };
  const derivedStdout = renderStructuredResult('facility_owned', derived, options, context).stdout.join('\n');
  const derivedSection = sectionAfter(derivedStdout, 'Facilities');
  expect(derivedSection).not.toContain('Ticks left');
  expect(tableCell(derivedSection, 'repair-only', 'Status')).toBe('under_construction');
  expect(tableCell(derivedSection, 'repair-only', 'Building')).toBe('true');
  expect(derivedStdout).not.toContain('building (');

  const mixed = structuredClone(facilityOwnedFixture) as Record<string, unknown>;
  const facilities = mixed.facilities as Array<Record<string, unknown>>;
  const berth = facilities.find((row) => row.facility_id === 'player-berth');
  const bunker = facilities.find((row) => row.facility_id === 'player-bunker');
  if (!berth || !bunker) throw new Error('Owned facility fixture is incomplete.');
  berth.ticks_until_complete = 7n;
  bunker.ticks_until_complete = '4';
  const mixedStdout = renderStructuredResult('facility_owned', mixed, options, context).stdout.join('\n');
  const mixedSection = sectionAfter(mixedStdout, 'Facilities');
  expect(tableCell(mixedSection, 'player-berth', 'Ticks left')).toBe('7');
  expect(tableCell(mixedSection, 'player-bunker', 'Ticks left')).toBe('');
  expect(tableCell(mixedSection, 'player-refinery', 'Ticks left')).toBe('');
});

test('faction_facility_owned prints Ticks left including 0 and leaves an omitted key blank', () => {
  const stdout = renderStructuredResult(
    'faction_facility_owned',
    structuredClone(factionFacilityOwnedFixture),
    options,
    context,
  ).stdout.join('\n');
  const section = sectionAfter(stdout, 'Faction Facilities');
  const header = section.split('\n').find((line) => line.includes('Name') && line.includes('Building'));
  expect(header).toBeDefined();
  expect(header?.indexOf('Building')).toBeLessThan(header?.indexOf('Ticks left') ?? -1);
  expect(tableCell(section, 'faction-berth-0', 'Building')).toBe('yes');
  expect(tableCell(section, 'faction-berth-0', 'Ticks left')).toBe('0');
  expect(tableCell(section, 'faction-bunker', 'Ticks left')).toBe('');
  expect(tableCell(section, 'faction-yard-1', 'Ticks left')).toBe('');
  expect(section).not.toContain('building (');
  expect(tableCell(section, 'faction-yard-1', 'Active')).toBeUndefined();
});

test('grouped facility_list prints Missed as 0 for player and faction and not from a missing key elsewhere', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.public_facilities = [
    {
      facility_id: 'public-refinery',
      name: 'Public Refinery',
      category: 'production',
      level: 1,
    },
  ];
  fixture.ally_facilities = [
    {
      facility_id: 'ally-tank',
      name: 'Ally Tank',
      category: 'production',
      level: 1,
      faction_id: 'ally_faction',
    },
  ];

  const absent = renderStructuredResult('facility_list', structuredClone(fixture), options, context).stdout.join('\n');
  const station = sectionAfter(absent, 'Station Facilities', 'Public Facilities');
  const publicSection = sectionAfter(absent, 'Public Facilities', 'Ally Facilities');
  const ally = sectionAfter(absent, 'Ally Facilities', 'Player Facilities');
  const player = sectionAfter(absent, 'Player Facilities', 'Faction Facilities');
  const faction = sectionAfter(absent, 'Faction Facilities');

  expect(facilityTableHeader(station)).not.toContain('Missed');
  expect(facilityTableHeader(publicSection)).not.toContain('Missed');
  expect(facilityTableHeader(ally)).not.toContain('Missed');
  expect(tableCell(player, 'player-refinery', 'Missed')).toBe('0');
  expect(tableCell(faction, 'faction-smelter', 'Missed')).toBe('0');

  const stationRows = fixture.station_facilities as Array<Record<string, unknown>>;
  if (!stationRows[0]) throw new Error('Station facility fixture is incomplete.');
  stationRows[0].missed_rent_cycles = 2;
  fixture.public_facilities = [
    {
      facility_id: 'public-zero',
      name: 'Public Zero',
      category: 'production',
      level: 1,
      missed_rent_cycles: 0,
    },
    {
      facility_id: 'public-omitted',
      name: 'Public Omitted',
      category: 'production',
      level: 1,
    },
  ];
  fixture.ally_facilities = [
    {
      facility_id: 'ally-zero',
      name: 'Ally Zero',
      category: 'production',
      level: 1,
      faction_id: 'ally_faction',
      missed_rent_cycles: 0,
    },
  ];
  const playerRows = fixture.player_facilities as Array<Record<string, unknown>>;
  if (!playerRows[0]) throw new Error('Player facility fixture is incomplete.');
  playerRows[0].missed_rent_cycles = 5;

  const present = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  const stationPresent = sectionAfter(present, 'Station Facilities', 'Public Facilities');
  const publicPresent = sectionAfter(present, 'Public Facilities', 'Ally Facilities');
  const allyPresent = sectionAfter(present, 'Ally Facilities', 'Player Facilities');
  const playerPresent = sectionAfter(present, 'Player Facilities', 'Faction Facilities');
  const factionPresent = sectionAfter(present, 'Faction Facilities');

  expect(facilityTableHeader(stationPresent)).toContain('Missed');
  expect(tableCell(stationPresent, 'station-fuel', 'Missed')).toBe('2');
  expect(tableCell(stationPresent, 'station-depot', 'Missed')).toBe('');
  expect(tableCell(publicPresent, 'public-zero', 'Missed')).toBe('0');
  expect(tableCell(publicPresent, 'public-omitted', 'Missed')).toBe('');
  expect(tableCell(allyPresent, 'ally-zero', 'Missed')).toBe('0');
  expect(tableCell(playerPresent, 'player-refinery', 'Missed')).toBe('5');
  expect(tableCell(factionPresent, 'faction-smelter', 'Missed')).toBe('0');
});

test('renders facility list faction rent summary', () => {
  const facilityList = structuredClone(facilityListFixture) as Record<string, unknown>;
  facilityList.faction_rent = {
    facilities: 2,
    total_rent_per_cycle: 1200,
    arrears_owed: 2400,
    grace_cycles: 1,
    est_rent_per_day: 7200,
    note: 'Faction facilities pay rent from the treasury each cycle.',
  };

  const rendered = renderStructuredResult('facility_list', facilityList, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Faction rent bill: 1,200cr/cycle');
  expect(stdout).toContain('Facilities: 2');
  expect(stdout).toContain('Faction arrears: 2,400cr');
  expect(stdout).toContain('Grace remaining: 1 cycle');
  expect(stdout).toContain('Estimated rent/day: 7,200cr');
  expect(stdout).toContain('Faction facilities pay rent from the treasury each cycle.');
});

test('facility_list prints Ally Facilities between Public and Player', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.public_facilities = [
    {
      facility_id: 'public-refinery',
      name: 'Public Refinery',
      category: 'production',
      level: 1,
      production: { rental_fee_per_run: 0 },
    },
  ];
  fixture.ally_facilities = [
    {
      facility_id: 'ally_algae_tank',
      name: 'Algae Cultivation Tank',
      category: 'production',
      level: 1,
      faction_id: 'ally_faction',
    },
  ];

  const rendered = renderStructuredResult('facility_list', fixture, options, context);
  const stdout = rendered.stdout.join('\n');
  const station = stdout.indexOf('=== Station Facilities ===');
  const publicHeading = stdout.indexOf('=== Public Facilities ===');
  const allyHeading = stdout.indexOf('=== Ally Facilities ===');
  const player = stdout.indexOf('=== Player Facilities ===');
  const faction = stdout.indexOf('=== Faction Facilities ===');
  const publicSection = sectionAfter(stdout, 'Public Facilities', 'Ally Facilities');
  const allySection = sectionAfter(stdout, 'Ally Facilities', 'Player Facilities');
  const publicHeader = publicSection.split('\n').find((line) => line.includes('|') && line.includes('Name'));

  expect(rendered.success).toBe(true);
  expect(station).toBeGreaterThanOrEqual(0);
  expect(station).toBeLessThan(publicHeading);
  expect(publicHeading).toBeLessThan(allyHeading);
  expect(allyHeading).toBeLessThan(player);
  expect(player).toBeLessThan(faction);
  expect(allySection).toContain('ally_algae_tank');
  expect(publicSection).not.toContain('ally_algae_tank');
  expect(publicHeader).toBeDefined();
  expect(publicHeader).not.toContain('Rent/run');
  expect(stdout).not.toContain('=== Response ===');
});

test('facility_list prints a nested ally rental fee of 0 without a price', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  const allyRow: Record<string, unknown> = {
    facility_id: 'ally_algae_tank',
    type: 'algae_cultivation_tank',
    name: 'Algae Cultivation Tank',
    description: '',
    category: 'production',
    level: 1,
    recipe_id: 'cultivate_bioluminescent_algae',
    production: {
      recipe: 'Cultivate Bioluminescent Algae',
      queued_runs: 0,
      queued_items: 0,
      backlog_ticks: 0,
      public: true,
      rental_fee_per_run: 0,
    },
    faction_id: 'ally_faction',
  };
  fixture.ally_facilities = [allyRow];

  const rendered = renderStructuredResult('facility_list', fixture, options, context);
  const stdout = rendered.stdout.join('\n');
  const ally = sectionAfter(stdout, 'Ally Facilities', 'Player Facilities');
  const header = ally.split('\n').find((line) => line.includes('|') && line.includes('Name'));

  expect(rendered.success).toBe(true);
  expect(header).toBeDefined();
  expect(header).toContain('Rent/run');
  expect(header).not.toContain('Price/unit');
  expect(header).not.toContain('Public');
  expect(tableCell(ally, 'ally_algae_tank', 'Rent/run')).toBe('0');
  expect(tableCell(ally, 'ally_algae_tank', 'Price/unit')).toBeUndefined();
  expect(tableCell(ally, 'ally_algae_tank', 'Owner')).toBe('ally_faction');
  expect(ally).not.toContain('0cr');
  expect(allyRow.rental_fee_per_run).toBeUndefined();
  expect((allyRow.production as Record<string, unknown>).rental_fee_per_run).toBe(0);
});

test('facility_list prints a Public cell of false for a top-level public flag', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.public_facilities = [
    {
      facility_id: 'public-closed',
      name: 'Closed Yard',
      category: 'production',
      level: 1,
      public: false,
    },
  ];

  const stdout = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  const publicSection = sectionAfter(stdout, 'Public Facilities', 'Player Facilities');
  expect(tableCell(publicSection, 'public-closed', 'Public')).toBe('false');
});

test('facility_list prints a top-level ally rental fee of 0', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  const allyRow = {
    facility_id: 'ally-top-fee',
    name: 'Ally Top Fee',
    category: 'production',
    level: 1,
    rental_fee_per_run: 0,
    faction_id: 'ally_faction',
  };
  fixture.ally_facilities = [allyRow];

  const stdout = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  const ally = sectionAfter(stdout, 'Ally Facilities', 'Player Facilities');

  expect(tableCell(ally, 'ally-top-fee', 'Rent/run')).toBe('0');
  expect(allyRow.rental_fee_per_run).toBe(0);
});

test('facility_list omits Rent/run and Price/unit when an ally fee and price are absent', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  const allyRow: Record<string, unknown> = {
    facility_id: 'ally-omitted',
    name: 'Ally Omitted',
    category: 'production',
    level: 1,
    faction_id: 'ally_faction',
    production: { queued_runs: 0 },
  };
  fixture.ally_facilities = [allyRow];

  const stdout = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  const ally = sectionAfter(stdout, 'Ally Facilities', 'Player Facilities');
  const header = ally.split('\n').find((line) => line.includes('|') && line.includes('Name'));

  expect(header).toBeDefined();
  expect(header).not.toContain('Rent/run');
  expect(header).not.toContain('Price/unit');
  expect(tableCell(ally, 'ally-omitted', 'Rent/run')).toBeUndefined();
  expect(tableCell(ally, 'ally-omitted', 'Price/unit')).toBeUndefined();
  expect(allyRow.rental_fee_per_run).toBeUndefined();
});

test('facility_list prints an explicit ally output price of 0cr', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.ally_facilities = [
    {
      facility_id: 'ally-priced',
      name: 'Ally Priced',
      category: 'production',
      level: 1,
      faction_id: 'ally_faction',
      production: { output_price_per_unit: 0 },
    },
  ];

  const stdout = renderStructuredResult('facility_list', fixture, options, context).stdout.join('\n');
  const ally = sectionAfter(stdout, 'Ally Facilities', 'Player Facilities');

  expect(tableCell(ally, 'ally-priced', 'Price/unit')).toBe('0cr');
});

test('facility_list omits Ally Facilities when ally_facilities is omitted', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  const rendered = renderStructuredResult('facility_list', fixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(fixture.ally_facilities).toBeUndefined();
  expect(stdout).not.toContain('=== Ally Facilities ===');
  expect(stdout).toContain('=== Station Facilities ===');
  expect(stdout).toContain('=== Player Facilities ===');
  expect(stdout).toContain('=== Faction Facilities ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('facility_list omits Ally Facilities when ally_facilities is empty', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.ally_facilities = [];
  const rendered = renderStructuredResult('facility_list', fixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('=== Ally Facilities ===');
  expect(stdout).not.toContain('(None)');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).toContain('Faction rent bill: 1,200cr/cycle');
});

test('facility_list omits Ally Facilities when ally_facilities is null or not an array', () => {
  for (const allyFacilities of [null, { facility_id: 'not-a-list' }]) {
    const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
    fixture.ally_facilities = allyFacilities;
    const rendered = renderStructuredResult('facility_list', fixture, options, context);
    const stdout = rendered.stdout.join('\n');

    expect(rendered.success).toBe(true);
    expect(stdout).not.toContain('=== Ally Facilities ===');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).toContain('=== Station Facilities ===');
    expect(stdout).toContain('=== Player Facilities ===');
    expect(stdout).toContain('=== Faction Facilities ===');
  }
});

test('facility_list prints Tenant Facilities after the other tables and before rent', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.player_rent = {
    facilities: 1,
    total_rent_per_cycle: 11,
    est_rent_per_day: 1,
    arrears_owed: 0,
  };
  fixture.public_facilities = [
    {
      facility_id: 'public-refinery',
      name: 'Public Refinery',
      category: 'production',
      level: 1,
    },
  ];
  fixture.tenant_facilities = [
    null,
    'skip',
    1,
    ['nope'],
    {
      facility_id: 'ten-player',
      type: ' ore_refinery ',
      name: '  Ore Refinery  ',
      operational: false,
      rent_per_cycle: 1200,
      custom_name: '  Glow  ',
      owner_id: 'player-1',
      owner_name: 'Ada',
      missed_rent_cycles: 0,
    },
    {
      facility_id: 'ten-faction',
      type: 'alloy_smelter',
      name: 'Alloy Smelter',
      operational: true,
      rent_per_cycle: 0,
      faction_id: 'fac-9',
      faction_name: 'Drift',
      faction_tag: 'DRF',
      missed_rent_cycles: 2,
    },
    {
      facility_id: 'ten-cover',
      type: '',
      name: 'Cover Cafe',
      operational: true,
      rent_per_cycle: 0,
    },
    {
      facility_id: 'ten-tag',
      type: 'crew_bunk',
      name: 'Crew Bunk',
      operational: true,
      rent_per_cycle: 11,
      faction_tag: 'ZZ',
    },
    {
      facility_id: 'ten-norent',
      type: 'ledger_desk',
      name: 'Ledger Desk',
      operational: true,
    },
    {
      facility_id: 'ten-bad',
      type: 12,
      name: 'Named Tank',
      operational: 'yes',
      rent_per_cycle: Number.POSITIVE_INFINITY,
      missed_rent_cycles: 3n,
      custom_name: '',
      owner_name: '   ',
    },
    {
      facility_id: 'ten-bigint',
      type: 'crew_bunk',
      name: 'Big Bunk',
      operational: true,
      rent_per_cycle: 10n,
    },
  ];

  const stdout = renderFacilityList(fixture);
  const factionAt = stdout.indexOf('=== Faction Facilities ===');
  const tenantAt = stdout.indexOf('=== Tenant Facilities ===');
  const personalAt = stdout.indexOf('Personal rent bill:');
  const rentAt = stdout.indexOf('Faction rent bill:');
  const tenant = sectionAfter(stdout, 'Tenant Facilities').split('Personal rent bill:')[0] ?? '';
  const header = tenant
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Name') && line.includes('Type'));

  expect(factionAt).toBeGreaterThanOrEqual(0);
  expect(tenantAt).toBeGreaterThan(factionAt);
  expect(personalAt).toBeGreaterThan(tenantAt);
  expect(rentAt).toBeGreaterThan(personalAt);
  expect(stdout.split('=== Tenant Facilities ===')[0]).not.toContain('ten-player');
  expect(sectionAfter(stdout, 'Player Facilities', 'Faction Facilities')).not.toContain('ten-player');
  expect(sectionAfter(stdout, 'Faction Facilities', 'Tenant Facilities')).not.toContain('ten-player');
  expect(sectionAfter(stdout, 'Public Facilities', 'Player Facilities')).not.toContain('ten-player');
  expectHeaderColumnsInOrder(header, [
    'Name',
    'Type',
    'ID',
    'Running',
    'Rent',
    'Custom',
    'Owner',
    'Owner ID',
    'Faction',
    'Faction ID',
    'Missed',
  ]);
  expect(header).not.toContain('Disguised');
  expect(tenant).toContain('  Ore Refinery  ');
  expect(tenant).toContain(' ore_refinery ');
  expect(tenant).toContain('  Glow  ');
  expect(tenant).not.toContain('1,200cr');
  expect(tenant).not.toContain('(paused)');
  expect(tableCell(tenant, 'ten-player', 'Name')).toBe('Ore Refinery');
  expect(tableCell(tenant, 'ten-player', 'Type')).toBe('ore_refinery');
  expect(tableCell(tenant, 'ten-player', 'Running')).toBe('no');
  expect(tableCell(tenant, 'ten-player', 'Rent')).toBe('1200');
  expect(tableCell(tenant, 'ten-player', 'Custom')).toBe('Glow');
  expect(tableCell(tenant, 'ten-player', 'Owner')).toBe('Ada');
  expect(tableCell(tenant, 'ten-player', 'Owner ID')).toBe('player-1');
  expect(tableCell(tenant, 'ten-player', 'Faction')).toBe('');
  expect(tableCell(tenant, 'ten-player', 'Missed')).toBe('0');
  expect(tableCell(tenant, 'ten-faction', 'Rent')).toBe('0');
  expect(tableCell(tenant, 'ten-faction', 'Running')).toBe('yes');
  expect(tableCell(tenant, 'ten-faction', 'Owner')).toBe('');
  expect(tableCell(tenant, 'ten-faction', 'Owner ID')).toBe('');
  expect(tableCell(tenant, 'ten-faction', 'Faction')).toBe('Drift (DRF)');
  expect(tableCell(tenant, 'ten-faction', 'Faction ID')).toBe('fac-9');
  expect(tableCell(tenant, 'ten-faction', 'Missed')).toBe('2');
  expect(tableCell(tenant, 'ten-cover', 'Name')).toBe('Cover Cafe');
  expect(tableCell(tenant, 'ten-cover', 'Type')).toBe('');
  expect(tableCell(tenant, 'ten-cover', 'Rent')).toBe('0');
  expect(tableCell(tenant, 'ten-cover', 'Faction')).toBe('');
  expect(tableCell(tenant, 'ten-cover', 'Missed')).toBe('');
  expect(tableCell(tenant, 'ten-tag', 'Faction')).toBe('(ZZ)');
  expect(tableCell(tenant, 'ten-tag', 'Faction ID')).toBe('');
  expect(tableCell(tenant, 'ten-norent', 'Rent')).toBe('');
  expect(tableCell(tenant, 'ten-norent', 'Missed')).toBe('');
  expect(tableCell(tenant, 'ten-bad', 'Type')).toBe('');
  expect(tableCell(tenant, 'ten-bad', 'Name')).toBe('Named Tank');
  expect(tableCell(tenant, 'ten-bad', 'Running')).toBe('');
  expect(tableCell(tenant, 'ten-bad', 'Rent')).toBe('');
  expect(tableCell(tenant, 'ten-bad', 'Missed')).toBe('');
  expect(tableCell(tenant, 'ten-bad', 'Custom')).toBe('');
  expect(tableCell(tenant, 'ten-bad', 'Owner')).toBe('');
  expect(tableCell(tenant, 'ten-bigint', 'Rent')).toBe('');
  expect(tableCell(tenant, 'ten-bigint', 'Missed')).toBe('');
  expect(tenant).not.toContain('(None)');
  expect(tenant).not.toContain('skip');
});

test('facility_list omits Tenant Facilities when nothing is kept', () => {
  const cases: unknown[] = [
    undefined,
    null,
    { facility_id: 'not-a-list' },
    'ten-player',
    0,
    [],
    [null, 'skip', 1, ['x']],
  ];
  for (const tenantFacilities of cases) {
    const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
    if (tenantFacilities !== undefined) fixture.tenant_facilities = tenantFacilities;
    const stdout = renderFacilityList(fixture);
    expect(stdout).not.toContain('=== Tenant Facilities ===');
    expect(stdout).not.toContain('(None)');
    expect(stdout).toContain('=== Faction Facilities ===');
    expect(stdout).toContain('Faction rent bill:');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('facility_list prints a blank Tenant Facilities row for an empty object', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.tenant_facilities = [{}];
  const stdout = renderFacilityList(fixture);
  const tenant = sectionAfter(stdout, 'Tenant Facilities').split('Faction rent bill:')[0] ?? '';
  const header = tenant.split('\n').find((line) => line.includes('|') && line.includes('Name'));
  expect(stdout).toContain('=== Tenant Facilities ===');
  expect(tenant).not.toContain('(None)');
  expect(header).toContain('Type');
  expect(header).toContain('ID');
  expect(header).not.toContain('Running');
  expect(header).not.toContain('Rent');
  expect(header).not.toContain('Custom');
  expect(header).not.toContain('Owner');
  expect(header).not.toContain('Faction');
  expect(header).not.toContain('Missed');
  expect(header).not.toContain('Disguised');
});

test('facility_list tenant columns stay closed when values are not printable', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.tenant_facilities = [
    {
      facility_id: 'plain',
      type: 'ore_refinery',
      name: 'Ore Refinery',
      operational: 'no',
      rent_per_cycle: '0',
      custom_name: '   ',
      missed_rent_cycles: '2',
    },
  ];
  const tenant = sectionAfter(renderFacilityList(fixture), 'Tenant Facilities').split('Faction rent bill:')[0] ?? '';
  const header = tenant.split('\n').find((line) => line.includes('|') && line.includes('Name'));
  expect(header).toBeDefined();
  expect(header).not.toContain('Running');
  expect(header).not.toContain('Rent');
  expect(header).not.toContain('Custom');
  expect(header).not.toContain('Missed');
  expect(tableCell(tenant, 'plain', 'Type')).toBe('ore_refinery');
  expect(tableCell(tenant, 'plain', 'Rent')).toBeUndefined();
  expect(tableCell(tenant, 'plain', 'Running')).toBeUndefined();
  expect(tableCell(tenant, 'plain', 'Missed')).toBeUndefined();
  expect(tenant).not.toContain('(None)');
});

test('facility owned, faction facility_list, get_base, and inspect do not print Tenant Facilities', () => {
  const tenant = [
    {
      facility_id: 'ten-player',
      type: 'ore_refinery',
      name: 'Ore Refinery',
      operational: true,
      rent_per_cycle: 10,
    },
  ];
  const list = structuredClone(facilityListFixture) as Record<string, unknown>;
  list.tenant_facilities = tenant;
  for (const command of ['facility_owned', 'faction_facility_list', 'get_base', 'inspect']) {
    const stdout = renderStructuredResult(command, structuredClone(list), options, context).stdout.join('\n');
    expect(stdout).not.toContain('=== Tenant Facilities ===');
  }

  const owned = structuredClone(facilityOwnedFixture) as Record<string, unknown>;
  owned.tenant_facilities = structuredClone(tenant);
  expect(renderStructuredResult('facility_owned', owned, options, context).stdout.join('\n')).not.toContain(
    '=== Tenant Facilities ===',
  );

  const faction = structuredClone(factionFacilityListFixture) as Record<string, unknown>;
  faction.tenant_facilities = structuredClone(tenant);
  expect(renderStructuredResult('faction_facility_list', faction, options, context).stdout.join('\n')).not.toContain(
    '=== Tenant Facilities ===',
  );

  const base = {
    base: { id: 'earth_station', name: 'Earth Station' },
    tenant_facilities: tenant,
  };
  expect(renderStructuredResult('get_base', base, options, context).stdout.join('\n')).not.toContain(
    '=== Tenant Facilities ===',
  );
  expect(renderStructuredResult('inspect', base, options, context).stdout.join('\n')).not.toContain(
    '=== Tenant Facilities ===',
  );
});

test('facility_list text format prints the same Ally Facilities table', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.ally_facilities = [
    {
      facility_id: 'ally_algae_tank',
      name: 'Algae Cultivation Tank',
      category: 'production',
      level: 1,
      faction_id: 'ally_faction',
      production: { rental_fee_per_run: 0 },
    },
  ];
  const table = renderStructuredResult('facility_list', structuredClone(fixture), options, context).stdout.join('\n');
  const text = renderStructuredResult(
    'facility_list',
    structuredClone(fixture),
    { ...options, format: 'text' },
    context,
  ).stdout.join('\n');

  expect(text).toContain('=== Ally Facilities ===');
  expect(sectionAfter(text, 'Ally Facilities', 'Player Facilities')).toBe(
    sectionAfter(table, 'Ally Facilities', 'Player Facilities'),
  );
});

test('facility_list json, yaml, and structured pass ally_facilities through', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  fixture.ally_facilities = [
    {
      facility_id: 'ally_algae_tank',
      name: 'Algae Cultivation Tank',
      category: 'production',
      level: 1,
      faction_id: 'ally_faction',
    },
  ];
  const cases = [
    { ...options, format: 'json' as const },
    { ...options, format: 'yaml' as const },
    { ...options, structured: true },
  ];
  for (const renderOptions of cases) {
    const stdout = renderStructuredResult(
      'facility_list',
      structuredClone(fixture),
      renderOptions,
      context,
    ).stdout.join('\n');
    expect(stdout).toContain('ally_facilities');
    expect(stdout).toContain('ally_algae_tank');
    expect(stdout).not.toContain('=== Ally Facilities ===');
    if (renderOptions.format !== 'yaml') {
      const parsed = JSON.parse(stdout) as { ally_facilities: Array<{ facility_id: string }> };
      expect(parsed.ally_facilities[0]?.facility_id).toBe('ally_algae_tank');
    }
  }
});

test('faction_facility_list does not print Ally Facilities', () => {
  const stdout = renderStructuredResult(
    'faction_facility_list',
    structuredClone(factionFacilityListFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).not.toContain('Ally Facilities');

  const withAlly = structuredClone(factionFacilityListFixture) as Record<string, unknown>;
  withAlly.ally_facilities = [
    {
      facility_id: 'ally_algae_tank',
      name: 'Algae Cultivation Tank',
      category: 'production',
      level: 1,
      faction_id: 'ally_faction',
    },
  ];
  const extra = renderStructuredResult('faction_facility_list', withAlly, options, context).stdout.join('\n');
  expect(extra).not.toContain('=== Ally Facilities ===');
  expect(extra).toContain('Faction Facilities at earth_station');
});

const factionInfoRentSummary = {
  facilities: 1,
  total_rent_per_cycle: 1200,
  arrears_owed: 2400,
  grace_cycles: 1,
  est_rent_per_day: 7200,
  note: 'Faction facilities pay rent from the treasury each cycle.',
};

function factionInfoWithRent(): Record<string, unknown> {
  const fixture = structuredClone(factionInfoFixture) as Record<string, unknown>;
  fixture.faction_rent = structuredClone(factionInfoRentSummary);
  return fixture;
}

function renderFactionInfo(fixture: Record<string, unknown>, format?: GlobalOptions['format']): string {
  return renderStructuredResult(
    'faction_info',
    fixture,
    format ? { ...options, format } : options,
    context,
  ).stdout.join('\n');
}

test('faction_info prints faction_rent after the facilities table', () => {
  const stdout = renderFactionInfo(factionInfoWithRent());
  const tableTitle = stdout.indexOf('=== Faction Facilities ===');
  const lines = [
    'Faction rent bill: 1,200cr/cycle',
    'Facilities: 1',
    'Faction arrears: 2,400cr',
    'Grace remaining: 1 cycle',
    'Estimated rent/day: 7,200cr',
    'Faction facilities pay rent from the treasury each cycle.',
  ];
  let cursor = tableTitle;
  for (const line of lines) {
    const index = stdout.indexOf(line, cursor);
    expect(index).toBeGreaterThan(cursor);
    cursor = index + line.length;
  }

  expect(stdout.indexOf('Faction rent bill:')).toBeGreaterThan(tableTitle);
  expect(stdout).not.toContain('  Facilities: no');
  expect(stdout).not.toContain('Ally access');
  expect(stdout).toContain('=== Faction:');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('103,200cr');
  expect(stdout).not.toContain('Personal rent bill');
});

test('faction_info omits the rent summary when faction_rent is absent', () => {
  const fixture = structuredClone(factionInfoFixture) as Record<string, unknown>;
  delete fixture.faction_rent;
  const stdout = renderFactionInfo(fixture);

  expect(stdout).not.toContain('Faction rent bill');
  expect(stdout).not.toContain('Faction arrears');
  expect(stdout).not.toContain('Grace remaining');
  expect(stdout).not.toContain('Estimated rent/day');
  expect(stdout).not.toMatch(/^Facilities: /m);
  expect(stdout).toContain('=== Faction:');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info prints nothing for null or non-record faction_rent', () => {
  for (const factionRent of [null, '1200']) {
    const fixture = structuredClone(factionInfoFixture) as Record<string, unknown>;
    fixture.faction_rent = factionRent;
    const stdout = renderFactionInfo(fixture);

    expect(stdout).not.toContain('Faction rent bill');
    expect(stdout).not.toContain('Faction arrears');
    expect(stdout).not.toContain('Grace remaining');
    expect(stdout).not.toContain('Estimated rent/day');
    expect(stdout).not.toMatch(/^Facilities: /m);
    expect(stdout).not.toContain('1200');
    expect(stdout).toContain('=== Faction:');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('faction_info prints explicit zero arrears and skips omitted grace and empty notes', () => {
  const fixture = factionInfoWithRent();
  const rent = fixture.faction_rent as Record<string, unknown>;
  rent.arrears_owed = 0;
  let stdout = renderFactionInfo(fixture);
  expect(stdout).toContain('Faction arrears: 0cr');

  delete rent.arrears_owed;
  stdout = renderFactionInfo(fixture);
  expect(stdout).not.toContain('Faction arrears');

  rent.grace_cycles = 0;
  stdout = renderFactionInfo(fixture);
  expect(stdout).toContain('Grace remaining: 0 cycles');

  delete rent.grace_cycles;
  stdout = renderFactionInfo(fixture);
  expect(stdout).not.toContain('Grace remaining');

  rent.note = '';
  stdout = renderFactionInfo(fixture);
  expect(stdout).not.toContain('Faction facilities pay rent from the treasury each cycle.');
  expect(stdout).toContain('Faction rent bill: 1,200cr/cycle');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info pluralizes grace cycles', () => {
  const singular = factionInfoWithRent();
  (singular.faction_rent as Record<string, unknown>).grace_cycles = 1;
  expect(renderFactionInfo(singular)).toContain('Grace remaining: 1 cycle');

  const plural = factionInfoWithRent();
  (plural.faction_rent as Record<string, unknown>).grace_cycles = 2;
  const stdout = renderFactionInfo(plural);
  expect(stdout).toContain('Grace remaining: 2 cycles');
  expect(stdout).not.toContain('Grace remaining: 2 cycle\n');
});

test('faction_info prints bigint grace including 0 and skips an omitted key', () => {
  const zero = factionInfoWithRent();
  (zero.faction_rent as Record<string, unknown>).grace_cycles = 0n;
  expect(renderFactionInfo(zero)).toContain('Grace remaining: 0 cycles');

  const one = factionInfoWithRent();
  (one.faction_rent as Record<string, unknown>).grace_cycles = 1n;
  expect(renderFactionInfo(one)).toContain('Grace remaining: 1 cycle');

  const omitted = factionInfoWithRent();
  delete (omitted.faction_rent as Record<string, unknown>).grace_cycles;
  expect(renderFactionInfo(omitted)).not.toContain('Grace remaining');
});

test('faction_info prints faction_rent when the facilities array is absent', () => {
  const fixture = factionInfoWithRent();
  delete fixture.facilities;
  const stdout = renderFactionInfo(fixture);

  expect(stdout).toContain('=== Faction:');
  expect(stdout).toContain('Faction rent bill: 1,200cr/cycle');
  expect(stdout).toContain('Facilities: 1');
  expect(stdout).toContain('Faction arrears: 2,400cr');
  expect(stdout).toContain('Grace remaining: 1 cycle');
  expect(stdout).toContain('Estimated rent/day: 7,200cr');
  expect(stdout).toContain('Faction facilities pay rent from the treasury each cycle.');
  expect(stdout).not.toContain('=== Faction Facilities ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info does not invent a personal rent bill from rent or player_rent', () => {
  const fixture = factionInfoWithRent();
  fixture.rent = {
    facilities: 1,
    total_rent_per_cycle: 400,
    arrears_owed: 100,
    est_rent_per_day: 2400,
    note: 'Personal facilities pay rent from your wallet each cycle.',
  };
  fixture.player_rent = {
    facilities: 1,
    total_rent_per_cycle: 400,
    arrears_owed: 100,
    est_rent_per_day: 2400,
    note: 'Personal facilities pay rent from your wallet each cycle.',
  };
  const stdout = renderFactionInfo(fixture);

  expect(stdout).toContain('=== Faction:');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Personal rent bill');
  expect(stdout).toContain('Faction rent bill:');
});

test('faction_info prints Charter for a non-empty string and omits an empty charter', () => {
  const charter = 'We hold the lane.';
  const present = renderFactionInfo({ ...factionInfoFixture, charter } as Record<string, unknown>);
  expect(present).toContain('Charter:');
  expect(present).toContain(charter);

  const absent = renderFactionInfo({ ...factionInfoFixture, charter: '' } as Record<string, unknown>);
  expect(absent).not.toContain('Charter');
});

test('faction_info json passes faction_rent through without the table summary', () => {
  const stdout = renderFactionInfo(factionInfoWithRent(), 'json');
  const parsed = JSON.parse(stdout) as { faction_rent: Record<string, number> };

  expect(stdout).toContain('"faction_rent"');
  expect(parsed.faction_rent.facilities).toBe(1);
  expect(parsed.faction_rent.total_rent_per_cycle).toBe(1200);
  expect(parsed.faction_rent.arrears_owed).toBe(2400);
  expect(parsed.faction_rent.grace_cycles).toBe(1);
  expect(parsed.faction_rent.est_rent_per_day).toBe(7200);
  expect(stdout).not.toContain('Faction rent bill');
});

test('faction_profile prints an Allies table for one ally row', () => {
  const stdout = renderStructuredResult(
    'faction_profile',
    {
      name: 'Drift Matrix',
      tag: 'DMX7',
      allies: [{ name: 'Interstellar Continental', tag: 'NOIR' }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Allies ===');
  expect(stdout).toContain('NOIR');
});

test('faction_profile prints a Stations table for one station row', () => {
  const stdout = renderStructuredResult(
    'faction_profile',
    {
      name: 'Drift Matrix',
      tag: 'DMX7',
      stations: [{ name: 'Earth Station', system_name: 'Sol' }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Stations ===');
  expect(stdout).toContain('Earth Station');
});

test('faction_profile prints an Enemies table for one enemy row', () => {
  const stdout = renderStructuredResult(
    'faction_profile',
    {
      name: 'Drift Matrix',
      tag: 'DMX7',
      enemies: [{ name: 'Raid Compact', tag: 'RAID' }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Enemies ===');
  expect(stdout).toContain('RAID');
});

test('faction_profile prints a Wars table for one war row', () => {
  const stdout = renderStructuredResult(
    'faction_profile',
    {
      name: 'Drift Matrix',
      tag: 'DMX7',
      wars: [
        {
          name: 'Rim War',
          tag: 'RIM',
          counter_name: 'Home War',
          target_faction_name: 'Rim Compact',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('=== Wars ===');
  expect(stdout).toContain('RIM');
  expect(stdout).toContain('Rim War');
  expect(stdout).not.toContain('Counter name');
  expect(stdout).not.toContain('Home War');
  expect(stdout).not.toContain('Rim Compact');
  expect(stdout).not.toContain('Our kills');
});

const factionInfoMobileBase = {
  name: 'Civitas',
  base_id: 'mobile_civitas_example',
  archetype_id: 'civitas',
  poi_id: 'mobile_civitas_example_poi',
  lifecycle: 'stationary',
  wrecked: false,
  current_system_id: 'sol',
  current_position: { x: 2.5, y: 3.25 },
  origin: { system_id: '', position: { x: 0, y: 0 } },
  destination: { system_id: '', position: { x: 0, y: 0 } },
  state_started_tick: 0,
  state_complete_tick: 0,
};

const factionInfoMobileBaseLines = [
  'Mobile base: Civitas (mobile_civitas_example)',
  '  Archetype: civitas',
  '  POI: mobile_civitas_example_poi',
  '  Lifecycle: stationary',
  '  Wrecked: no',
  '  System: sol',
  '  Position: (2.5, 3.25)',
  '  Origin: (empty) (0, 0)',
  '  Destination: (empty) (0, 0)',
  '  Started tick: 0',
  '  Complete tick: 0',
];

function factionInfoWithMobileBase(): Record<string, unknown> {
  const fixture = factionInfoWithRent();
  fixture.mobile_base = structuredClone(factionInfoMobileBase);
  return fixture;
}

function renderCommand(command: string, fixture: Record<string, unknown>, format?: GlobalOptions['format']): string {
  return renderStructuredResult(command, fixture, format ? { ...options, format } : options, context).stdout.join('\n');
}

test('faction_info prints the mobile base snapshot after the rent lines', () => {
  const stdout = renderFactionInfo(factionInfoWithMobileBase());
  const rentNote = stdout.indexOf('Faction facilities pay rent from the treasury each cycle.');
  let cursor = rentNote;
  for (const line of factionInfoMobileBaseLines) {
    const index = stdout.indexOf(line, cursor);
    expect(index).toBeGreaterThan(cursor);
    cursor = index + line.length;
  }
  expect(stdout).not.toContain('Escrow');
  expect(stdout).not.toContain('=== Faction Mobile Base');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_profile prints Description for a non-empty string and omits an empty description', () => {
  const description = 'Traders of the rim.';
  const present = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    description,
  });
  expect(present).toContain(`Description: ${description}`);

  const absent = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    description: '',
  });
  expect(absent).not.toContain('Description');
});

test('faction_info omits mobile base lines when those keys are absent', () => {
  const stdout = renderFactionInfo(structuredClone(factionInfoFixture) as Record<string, unknown>);
  expect(stdout).not.toContain('Mobile base');
  expect(stdout).not.toContain('Archetype:');
  expect(stdout).not.toContain('Wrecked:');
  expect(stdout).not.toContain('Started tick:');
  expect(stdout).not.toContain('Origin:');
  expect(stdout).toContain('=== Faction:');
});

test('faction_profile prints Charter for a non-empty body and omits a whitespace charter', () => {
  const charter = 'Hold the outer lane.';
  const present = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    charter,
  });
  expect(present).toContain('Charter:');
  expect(present).toContain(charter);

  const absent = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    charter: ' \n\t',
  });
  expect(absent).not.toContain('Charter');
});

test('faction_info prints nothing for null or non-record mobile base values', () => {
  for (const mobileBase of [null, 'civitas', [factionInfoMobileBase]]) {
    const fixture = factionInfoWithRent();
    fixture.mobile_base = mobileBase;
    fixture.mobile_base_commission = mobileBase;
    const stdout = renderFactionInfo(fixture);
    expect(stdout).not.toContain('Mobile base');
    expect(stdout).not.toContain('Archetype:');
    expect(stdout).toContain('=== Faction:');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('faction_info prints explicit zero ticks and empty endpoints, and drops only a deleted tick', () => {
  const fixture = factionInfoWithMobileBase();
  const base = fixture.mobile_base as Record<string, unknown>;
  let stdout = renderFactionInfo(fixture);
  expect(stdout).toContain('  Started tick: 0');
  expect(stdout).toContain('  Complete tick: 0');
  expect(stdout).toContain('  Origin: (empty) (0, 0)');
  expect(stdout).toContain('  Destination: (empty) (0, 0)');

  delete base.state_complete_tick;
  stdout = renderFactionInfo(fixture);
  expect(stdout).toContain('  Started tick: 0');
  expect(stdout).not.toContain('Complete tick:');
});

test('faction_info prints an empty system without copying the origin system', () => {
  const fixture = factionInfoWithMobileBase();
  const base = fixture.mobile_base as Record<string, unknown>;
  base.current_system_id = '';
  base.lifecycle = 'jumping';
  base.origin = { system_id: 'sol', position: { x: 1, y: 2 } };
  const stdout = renderFactionInfo(fixture);
  expect(stdout).toContain('  System: (empty)');
  expect(stdout).toContain('  Origin: sol (1, 2)');
  expect(stdout).not.toContain('System: sol');
});

test('faction_info prints a commission without a mobile base snapshot', () => {
  const fixture = factionInfoWithRent();
  fixture.mobile_base_commission = { commission_id: 'comm-1', archetype_id: 'civitas' };
  const stdout = renderFactionInfo(fixture);
  expect(stdout).toContain('Mobile base commission: comm-1');
  expect(stdout).toContain('  Archetype: civitas');
  expect(stdout).not.toContain('Mobile base:');
  expect(stdout).not.toContain('Wrecked:');
  expect(stdout).not.toContain('Escrow');
});

test('faction_info prints a bare mobile base commission line when commission_id is not a string', () => {
  const fixture = factionInfoWithRent();
  fixture.mobile_base_commission = { commission_id: 0, archetype_id: 'civitas' };
  const stdout = renderFactionInfo(fixture);
  expect(stdout.split('\n')).toContain('Mobile base commission:');
  expect(stdout).toContain('Archetype: civitas');
  expect(stdout).not.toContain('Mobile base commission: 0');
});

test('faction_profile prints Earned without a slash or with an unknown earned', () => {
  const earnedOnly = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    achievements: { earned: 4 },
  });
  expect(earnedOnly).toContain('Earned: 4');
  expect(earnedOnly).not.toContain('Earned: 4 /');

  const totalOnly = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    achievements: { total: 9 },
  });
  expect(totalOnly).toContain('Earned: ? / 9');
});

test('faction_profile prints Points: 0 when achievement points are 0', () => {
  const stdout = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    achievements: { points: 0 },
  });
  expect(stdout).toContain('Points: 0');
});

test('faction_profile prints a numeric-string leaderboard value without grouping', () => {
  const stdout = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    ranks: [{ label: 'Standing', rank: 1, value: '1000' }],
  });
  expect(stdout).toContain('1000');
  expect(stdout).not.toContain('1,000');
});

test('faction_profile prints a rank value of 0', () => {
  const stdout = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    ranks: [{ label: 'Standing', rank: 1, value: 0 }],
  });
  const lines = sectionAfter(stdout, 'Leaderboard Ranks').split('\n');
  const header = lines.find((line) => line.includes('|') && line.includes('Value'));
  const row = lines.find((line) => line.includes('|') && line.includes('Standing') && !line.includes('---'));
  const headers = header?.split('|').map((part) => part.trim()) ?? [];
  const cells = row?.split('|').map((part) => part.trim()) ?? [];
  expect(cells[headers.indexOf('Value')]).toBe('0');
});

test('faction_info prints the mobile base snapshot before the commission', () => {
  const fixture = factionInfoWithMobileBase();
  fixture.mobile_base_commission = { commission_id: 'comm-1', archetype_id: 'civitas' };
  const stdout = renderFactionInfo(fixture);
  const baseIndex = stdout.indexOf('Mobile base: Civitas');
  const commissionIndex = stdout.indexOf('Mobile base commission: comm-1');
  expect(baseIndex).toBeGreaterThan(-1);
  expect(commissionIndex).toBeGreaterThan(baseIndex);
});

test('faction_info prints partial mobile base headers and skips absent endpoint or tick keys', () => {
  const nameOnly = factionInfoWithRent();
  nameOnly.mobile_base = { name: 'Civitas' };
  const nameLines = renderFactionInfo(nameOnly).split('\n');
  expect(nameLines).toContain('Mobile base: Civitas');
  expect(nameLines.some((line) => line.startsWith('Mobile base: Civitas ('))).toBe(false);

  const idOnly = factionInfoWithRent();
  idOnly.mobile_base = { base_id: 'mobile_civitas_example' };
  expect(renderFactionInfo(idOnly)).toContain('Mobile base: (mobile_civitas_example)');

  const empty = factionInfoWithRent();
  empty.mobile_base = {};
  expect(renderFactionInfo(empty).split('\n')).toContain('Mobile base:');

  const endpoint = factionInfoWithRent();
  endpoint.mobile_base = {
    origin: { position: { x: 0, y: 0 } },
    destination: { position: { x: 0 } },
  };
  const stdout = renderFactionInfo(endpoint);
  expect(stdout).toContain('  Origin: (0, 0)');
  expect(stdout).not.toContain('Destination:');
  expect(stdout).not.toContain('Started tick:');
  expect(stdout).not.toContain('System:');
});

test('faction_profile prints Treasury: 0 when treasury is 0', () => {
  const stdout = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    treasury: 0,
  });
  expect(stdout).toContain('Treasury: 0');
});

test('faction_profile prints Members: 0 when member_count is 0', () => {
  const stdout = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    member_count: 0,
  });
  expect(stdout).toContain('Members: 0');
});

test('faction_profile prints Colors with an em dash when only primary_color is present', () => {
  const stdout = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    primary_color: '#112233',
  });
  expect(stdout).toContain('Colors: #112233 / —');
  expect(stdout.match(/#[0-9A-Fa-f]+/g)).toEqual(['#112233']);
});

test('faction_profile prints Colors with an em dash when only secondary_color is present', () => {
  const stdout = renderCommand('faction_profile', {
    name: 'Drift Matrix',
    tag: 'DMX7',
    secondary_color: '#ffd700',
  });
  expect(stdout).toContain('Colors: — / #ffd700');
  expect(stdout.match(/#[0-9A-Fa-f]+/g)).toEqual(['#ffd700']);
});

test('faction_info does not print escrow from a mobile base record', () => {
  const fixture = factionInfoWithMobileBase();
  const base = fixture.mobile_base as Record<string, unknown>;
  base.refundable_item_escrow = [{ item_id: 'dark_matter_cell', quantity: 25 }];
  const stdout = renderFactionInfo(fixture);
  expect(stdout).toContain('Mobile base: Civitas');
  expect(stdout).not.toContain('Escrow');
  expect(stdout).not.toContain('dark_matter_cell');
});

test('faction_info json passes mobile base objects through without table labels', () => {
  const fixture = factionInfoWithMobileBase();
  fixture.mobile_base_commission = { commission_id: '', archetype_id: '' };
  const stdout = renderFactionInfo(fixture, 'json');
  const parsed = JSON.parse(stdout) as {
    mobile_base: { current_system_id: string; state_started_tick: number };
    mobile_base_commission: { commission_id: string };
  };
  expect(parsed.mobile_base.current_system_id).toBe('sol');
  expect(parsed.mobile_base.state_started_tick).toBe(0);
  expect(parsed.mobile_base_commission.commission_id).toBe('');
  expect(stdout).not.toContain('Mobile base:');
  expect(stdout).not.toContain('Mobile base commission:');
});

test('faction_info prints empty commission strings', () => {
  const fixture = factionInfoWithRent();
  fixture.mobile_base_commission = { commission_id: '', archetype_id: '' };
  const stdout = renderFactionInfo(fixture);
  expect(stdout).toContain('Mobile base commission: (empty)');
  expect(stdout).toContain('  Archetype: (empty)');
});

test('faction_info prints fuel bunker rows, including an explicit 0', () => {
  const fixture = factionInfoWithRent();
  fixture.fuel_bunkers = [
    { base_id: 'earth_station', fuel_reserve: 0, fuel_capacity: 500 },
    { base_id: 'nova_terra_central', base_name: 'Nova Terra Central', fuel_reserve: 12, fuel_capacity: 0 },
  ];
  const stdout = renderFactionInfo(fixture);
  const facilities = stdout.indexOf('=== Faction Facilities ===');
  const bunkers = stdout.indexOf('=== Fuel bunkers ===');
  const rent = stdout.indexOf('Faction rent bill:');
  expect(facilities).toBeGreaterThan(-1);
  expect(bunkers).toBeGreaterThan(facilities);
  expect(rent).toBeGreaterThan(bunkers);
  expect(stdout).toContain('earth_station');
  expect(stdout).toContain('nova_terra_central');
  expect(stdout).toContain('Nova Terra Central');
  expect(stdout).toContain('| 0');
  expect(stdout).not.toContain('paused');
  expect(stdout).not.toContain('full');
  expect(stdout).not.toContain('=== Response ===');

  const named = stdout.split('=== Fuel bunkers ===')[1]?.split('Faction rent bill:')[0] ?? '';
  expect(named).toContain('Base');
  expect(named).not.toContain('paused');
});

test('faction_info prints nothing when fuel_bunkers is omitted or not an array', () => {
  const omitted = renderFactionInfo(factionInfoWithRent());
  expect(omitted).not.toContain('Fuel bunkers');
  expect(omitted).toContain('=== Faction:');

  for (const fuelBunkers of [null, 'earth_station', { base_id: 'earth_station' }]) {
    const fixture = factionInfoWithRent();
    fixture.fuel_bunkers = fuelBunkers;
    const stdout = renderFactionInfo(fixture);
    expect(stdout).not.toContain('Fuel bunkers');
    expect(stdout).toContain('Faction rent bill:');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('faction_info prints an empty fuel bunker list and skips a missing base name', () => {
  const empty = factionInfoWithRent();
  empty.fuel_bunkers = [];
  expect(renderFactionInfo(empty)).toContain('=== Fuel bunkers ===\n(None)');

  const unnamed = factionInfoWithRent();
  unnamed.fuel_bunkers = [{ base_id: 'earth_station', fuel_reserve: 0, fuel_capacity: 0 }];
  const stdout = renderFactionInfo(unnamed);
  expect(stdout).toContain('earth_station');
  expect(stdout).toContain('0');
  const table = stdout.split('=== Fuel bunkers ===')[1] ?? '';
  expect(table.split('\n')[2]).not.toContain('Base |');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info json passes fuel_bunkers through without the table', () => {
  const fixture = factionInfoWithRent();
  fixture.fuel_bunkers = [{ base_id: 'earth_station', fuel_reserve: 0, fuel_capacity: 500 }];
  const stdout = renderFactionInfo(fixture, 'json');
  const parsed = JSON.parse(stdout) as { fuel_bunkers: Array<{ fuel_reserve: number }> };
  expect(parsed.fuel_bunkers[0]?.fuel_reserve).toBe(0);
  expect(stdout).not.toContain('Fuel bunkers');
});

test('faction_info prints ship licenses in array order with the acquired time as sent', () => {
  const fixture = factionInfoWithRent();
  fixture.is_member = false;
  fixture.mobile_base_commission = { commission_id: 'commission-1', archetype_id: 'civitas' };
  fixture.ship_licenses = [
    {
      ship_name: 'Later Hull',
      ship_class: 'later_hull',
      empire: 'crimson',
      acquired_at: '2026-06-01T00:00:00Z',
    },
    {
      ship_class: 'earlier_hull',
      empire: 'sol',
      acquired_at: '2026-01-01T12:30:45.123456789+00:00',
    },
  ];
  const stdout = renderFactionInfo(fixture);
  const table = stdout.indexOf('=== Ship licenses ===');
  expect(table).toBeGreaterThan(stdout.indexOf('Faction rent bill:'));
  expect(table).toBeGreaterThan(stdout.indexOf('Mobile base commission: commission-1'));
  const body = stdout.slice(table);
  expect(body).toContain('Ship');
  expect(body).toContain('Class ID');
  expect(body).toContain('Empire');
  expect(body).toContain('Acquired');
  expect(body.indexOf('Later Hull')).toBeGreaterThan(-1);
  expect(body.indexOf('later_hull')).toBeGreaterThan(body.indexOf('Later Hull'));
  expect(body.indexOf('earlier_hull')).toBeGreaterThan(body.indexOf('later_hull'));
  expect(body).toContain('crimson');
  expect(body).toContain('sol');
  expect(body).toContain('2026-06-01T00:00:00Z');
  expect(body).toContain('2026-01-01T12:30:45.123456789+00:00');
  expect(body).not.toContain('2026-01-01 12:30:45');
  expect(body).not.toContain('...');
  expect(body).not.toContain('Royalty');
  expect(body).not.toContain('royalty');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info prints nothing for an omitted, empty, or unusable ship_licenses value', () => {
  const omitted = renderFactionInfo(factionInfoWithRent());
  expect(omitted).not.toContain('Ship licenses');
  expect(omitted).toContain('=== Faction:');

  const nonMember = factionInfoWithRent();
  nonMember.is_member = false;
  expect(renderFactionInfo(nonMember)).not.toContain('Ship licenses');

  const empty = factionInfoWithRent();
  empty.ship_licenses = [];
  const emptyStdout = renderFactionInfo(empty);
  expect(emptyStdout).not.toContain('Ship licenses');
  expect(emptyStdout).not.toContain('(None)');
  expect(emptyStdout).toContain('Faction rent bill:');

  for (const shipLicenses of [null, 'later_hull', { ship_class: 'later_hull' }, [null, 'later_hull']]) {
    const fixture = factionInfoWithRent();
    fixture.ship_licenses = shipLicenses;
    const stdout = renderFactionInfo(fixture);
    expect(stdout).not.toContain('Ship licenses');
    expect(stdout).not.toContain('(None)');
    expect(stdout).toContain('Faction rent bill:');
    expect(stdout).not.toContain('=== Response ===');
  }
});

function factionInfoWarsCell(stdout: string, rowNeedle: string, column: string): string | undefined {
  const section = stdout.split('=== Wars ===')[1] ?? '';
  const lines = section.split('\n');
  const header = lines.find((line) => line.split('|').some((part) => part.trim() === column));
  const row = lines.find(
    (line) => line.includes('|') && line.includes(rowNeedle) && !line.includes('---') && line !== header,
  );
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

test('faction_info prints a Wars table after ship licenses, including 0 and an omitted URL', () => {
  const warUrl = 'https://example.test/wars/rim-compact-record-page';
  const fixture = factionInfoWithRent();
  fixture.ship_licenses = [
    { ship_name: 'Later Hull', ship_class: 'later_hull', empire: 'crimson', acquired_at: '2026-06-01T00:00:00Z' },
  ];
  fixture.wars = [
    {
      target_faction_name: 'Rim Compact',
      target_faction_tag: 'RIM',
      our_kills: 0,
      their_kills: 0n,
      war_url: warUrl,
      declared_by: 'declared-by-token',
      reason: 'reason-token',
      started_at: 'started-at-token',
      target_faction_id: 'target-id-token',
      credits: 777001,
    },
    {
      target_faction_name: 'Quiet Reach',
      target_faction_tag: 'QCH',
      our_kills: 9007199254740993n,
      their_kills: 4,
    },
  ];
  const stdout = renderFactionInfo(fixture);
  const wars = stdout.indexOf('=== Wars ===');
  expect(wars).toBeGreaterThan(stdout.indexOf('=== Ship licenses ==='));
  const header = stdout
    .slice(wars)
    .split('\n')
    .find((line) => line.includes('Faction') && line.includes('URL'));
  expectHeaderColumnsInOrder(header, ['Faction', 'Tag', 'Our kills', 'Their kills', 'URL']);
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Faction')).toBe('Rim Compact');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Tag')).toBe('RIM');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Our kills')).toBe('0');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Their kills')).toBe('0');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'URL')).toBe(warUrl);
  expect(factionInfoWarsCell(stdout, 'Quiet Reach', 'Our kills')).toBe('9007199254740993');
  expect(factionInfoWarsCell(stdout, 'Quiet Reach', 'Their kills')).toBe('4');
  expect(factionInfoWarsCell(stdout, 'Quiet Reach', 'URL')).toBe('');
  expect(stdout.indexOf('Quiet Reach')).toBeGreaterThan(stdout.indexOf('Rim Compact'));
  expect(stdout).not.toContain('9007199254740992');
  expect(stdout).not.toContain('...');
  expect(stdout).not.toContain('spacemolt.com');
  expect(stdout).not.toContain('777001');
  expect(stdout).not.toContain('Credits');
  expect(stdout).not.toContain('declared-by-token');
  expect(stdout).not.toContain('reason-token');
  expect(stdout).not.toContain('started-at-token');
  expect(stdout).not.toContain('target-id-token');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info blanks war kills and URLs that are not printable and skips non-objects', () => {
  const fixture = factionInfoWithRent();
  fixture.wars = [
    null,
    'not-a-war',
    {
      target_faction_name: 'Rim Compact',
      target_faction_tag: 'RIM',
      our_kills: '0',
      their_kills: Number.NaN,
      war_url: '   ',
    },
    {
      target_faction_name: 'Quiet Reach',
      target_faction_tag: 'QCH',
      our_kills: -0,
      their_kills: Number.POSITIVE_INFINITY,
      war_url: '',
    },
  ];
  const stdout = renderFactionInfo(fixture);
  expect(stdout).toContain('=== Wars ===');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Our kills')).toBe('');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Their kills')).toBe('');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'URL')).toBe('');
  expect(factionInfoWarsCell(stdout, 'Quiet Reach', 'Our kills')).toBe('0');
  expect(factionInfoWarsCell(stdout, 'Quiet Reach', 'Their kills')).toBe('');
  expect(factionInfoWarsCell(stdout, 'Quiet Reach', 'URL')).toBe('');
  expect(stdout).not.toContain('not-a-war');
  expect(stdout).not.toContain('spacemolt.com');
  expect(stdout).not.toContain('Credits');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info omits the Wars table when wars is absent, empty, or not an array of objects', () => {
  const omitted = renderFactionInfo(factionInfoWithRent());
  expect(omitted).not.toContain('=== Wars ===');
  expect(omitted).not.toContain('(None)');
  expect(omitted).toContain('=== Faction:');

  const empty = factionInfoWithRent();
  empty.wars = [];
  const emptyStdout = renderFactionInfo(empty);
  expect(emptyStdout).not.toContain('=== Wars ===');
  expect(emptyStdout).not.toContain('(None)');
  expect(emptyStdout).toContain('Faction rent bill:');

  for (const wars of [null, 'RIM', { target_faction_name: 'Rim Compact' }, [null, 'RIM']]) {
    const fixture = factionInfoWithRent();
    fixture.wars = wars;
    const stdout = renderFactionInfo(fixture);
    expect(stdout).not.toContain('=== Wars ===');
    expect(stdout).not.toContain('(None)');
    expect(stdout).not.toContain('spacemolt.com');
    expect(stdout).toContain('Faction rent bill:');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('faction_info prints allies, enemies, and relation flags, and ignores leftover ally toggles', () => {
  const fixture = factionInfoWithRent();
  fixture.is_ally = false;
  fixture.is_enemy = true;
  fixture.at_war = false;
  fixture.allies = [
    {
      id: 'fac_wrd',
      name: 'Wardens',
      tag: 'WRD',
      leader_username: 'Ada',
      member_count: 0,
      owned_bases: 2,
      primary_color: '#112233',
      secondary_color: '#445566',
    },
    {
      name: 'Quiet Reach',
      tag: '   ',
      leader_username: '',
      member_count: 4n,
    },
  ];
  fixture.enemies = [
    {
      id: 'fac_rim',
      name: 'Rim Compact',
      tag: 'RIM',
      leader_username: 'Bo',
      member_count: 3,
      owned_bases: 0,
    },
  ];
  const stdout = renderFactionInfo(fixture);
  expect(stdout).toContain('is_ally: no');
  expect(stdout).toContain('is_enemy: yes');
  expect(stdout).toContain('at_war: no');
  expect(stdout.indexOf('is_ally: no')).toBeLessThan(stdout.indexOf('=== Allies ==='));
  expect(stdout.indexOf('=== Allies ===')).toBeLessThan(stdout.indexOf('=== Enemies ==='));
  expect(stdout.indexOf('=== Enemies ===')).toBeLessThan(stdout.indexOf('=== Faction Facilities ==='));
  expect(stdout).toContain('Wardens');
  expect(stdout).toContain('WRD');
  expect(stdout).toContain('fac_wrd');
  expect(stdout).toContain('Ada');
  expect(stdout).toContain('Quiet Reach');
  expect(stdout).toContain('Rim Compact');
  expect(stdout).not.toContain('#112233');
  expect(stdout).not.toContain('Ally access');
  expect(stdout).not.toContain('ally_fuel_access');
  const allies = stdout.slice(stdout.indexOf('=== Allies ==='), stdout.indexOf('=== Enemies ==='));
  expect(allies).toContain('Name');
  expect(allies).toContain('Tag');
  expect(allies).toContain('ID');
  expect(allies).toContain('Leader');
  expect(allies).toContain('Members');
  expect(allies).toContain('Owned bases');
  expect(allies).toContain('0');
  expect(allies).toContain('4');

  const flagsOnly = factionInfoWithRent();
  flagsOnly.is_ally = true;
  flagsOnly.is_enemy = false;
  flagsOnly.at_war = true;
  const flags = renderFactionInfo(flagsOnly);
  expect(flags).toContain('is_ally: yes');
  expect(flags).toContain('is_enemy: no');
  expect(flags).toContain('at_war: yes');
  expect(flags).not.toContain('=== Allies ===');
  expect(flags).not.toContain('=== Enemies ===');
  expect(flags).not.toContain('Ally access');

  const omitted = factionInfoWithRent();
  const omittedStdout = renderFactionInfo(omitted);
  expect(omittedStdout).not.toContain('is_ally:');
  expect(omittedStdout).not.toContain('is_enemy:');
  expect(omittedStdout).not.toContain('at_war:');
  expect(omittedStdout).not.toContain('=== Allies ===');
  expect(omittedStdout).not.toContain('Ally access');

  for (const value of ['false', 0, null, 'yes']) {
    const bad = factionInfoWithRent();
    bad.is_ally = value;
    bad.is_enemy = value;
    bad.at_war = value;
    const badStdout = renderFactionInfo(bad);
    expect(badStdout).not.toContain('is_ally:');
    expect(badStdout).not.toContain('is_enemy:');
    expect(badStdout).not.toContain('at_war:');
  }

  const partial = factionInfoWithRent();
  partial.allies = [{ name: 'Wardens' }, 'not-an-object'];
  partial.enemies = [];
  const partialStdout = renderFactionInfo(partial);
  const partialAllies = partialStdout.slice(
    partialStdout.indexOf('=== Allies ==='),
    partialStdout.indexOf('=== Faction Facilities ==='),
  );
  expect(partialAllies).toContain('Name');
  expect(partialAllies).toContain('Wardens');
  expect(partialAllies).not.toContain('Tag');
  expect(partialAllies).not.toContain('ID');
  expect(partialAllies).not.toContain('Leader');
  expect(partialAllies).not.toContain('Members');
  expect(partialAllies).not.toContain('Owned bases');
  expect(partialStdout).not.toContain('=== Enemies ===');
  expect(partialStdout).not.toContain('not-an-object');

  const colorsOnly = factionInfoWithRent();
  colorsOnly.allies = [{ primary_color: '#abcdef', secondary_color: '#000000' }];
  colorsOnly.enemies = [null, 'RIM'];
  const colors = renderFactionInfo(colorsOnly);
  expect(colors).not.toContain('=== Allies ===');
  expect(colors).not.toContain('=== Enemies ===');
  expect(colors).not.toContain('#abcdef');
});

test('faction_info prints the unpaid-fine docking policy from the boolean', () => {
  const yes = factionInfoWithRent();
  yes.deny_docking_unpaid_fines = true;
  const yesStdout = renderFactionInfo(yes);
  expect(yesStdout).toContain('Deny docking for unpaid fines: yes');
  expect(yesStdout.indexOf('Treasury:')).toBeLessThan(yesStdout.indexOf('Deny docking for unpaid fines: yes'));
  expect(yesStdout.indexOf('Deny docking for unpaid fines: yes')).toBeLessThan(
    yesStdout.indexOf('=== Faction Facilities ==='),
  );
  expect(yesStdout).not.toContain('outstanding');
  expect(yesStdout).not.toContain('fines owed');

  const no = factionInfoWithRent();
  no.deny_docking_unpaid_fines = false;
  const noStdout = renderFactionInfo(no);
  expect(noStdout).toContain('Deny docking for unpaid fines: no');
  expect(noStdout).not.toContain('Deny docking for unpaid fines: yes');

  const omitted = renderFactionInfo(factionInfoWithRent());
  expect(omitted).not.toContain('Deny docking for unpaid fines');

  for (const value of ['false', 'true', 0, 1, null, 'yes']) {
    const bad = factionInfoWithRent();
    bad.deny_docking_unpaid_fines = value;
    expect(renderFactionInfo(bad)).not.toContain('Deny docking for unpaid fines');
  }

  const raw = factionInfoWithRent();
  raw.deny_docking_unpaid_fines = false;
  const json = renderFactionInfo(raw, 'json');
  expect(json).toContain('"deny_docking_unpaid_fines": false');
  expect(json).not.toContain('Deny docking for unpaid fines');
  const yaml = renderFactionInfo(raw, 'yaml');
  expect(yaml).toContain('deny_docking_unpaid_fines: false');
  expect(yaml).not.toContain('Deny docking for unpaid fines');
  const compact = renderStructuredResult('faction_info', raw, { ...options, compact: true }, context).stdout.join('\n');
  expect(compact).toContain('"deny_docking_unpaid_fines":false');
  expect(compact).not.toContain('Deny docking for unpaid fines');
  expect(compact).not.toContain('\n');
});

test('faction_info prints recruitment upkeep after the unpaid-fine docking line', () => {
  const full = factionInfoWithRent();
  full.deny_docking_unpaid_fines = false;
  full.recruitment_upkeep = {
    active_agents: 0,
    boards_per_day: 0,
    boards_available: 0,
    grace_seconds: 0,
    recruitment_blocked: false,
    penalty_percent: -0,
  };
  const stdout = renderFactionInfo(full);
  const lines = [
    'Recruitment upkeep:',
    'Active agents: 0',
    'Boards per day: 0',
    'Boards available: 0',
    'Grace seconds: 0',
    'Recruitment blocked: no',
    'Penalty percent: 0',
  ];
  let cursor = stdout.indexOf('Deny docking for unpaid fines: no');
  expect(cursor).toBeGreaterThanOrEqual(0);
  for (const line of lines) {
    const index = stdout.indexOf(line, cursor);
    expect(index).toBeGreaterThan(cursor);
    cursor = index;
  }
  expect(cursor).toBeLessThan(stdout.indexOf('=== Faction Facilities ==='));
  expect(stdout).not.toContain('86400');
  expect(stdout).not.toContain('24 hours');
  expect(stdout).not.toContain('Boards per day: 75');

  const sent = factionInfoWithRent();
  sent.recruitment_upkeep = {
    active_agents: 300,
    boards_per_day: 10.5,
    boards_available: 150,
    grace_seconds: 100,
    recruitment_blocked: true,
    penalty_percent: 12.5,
  };
  const sentStdout = renderFactionInfo(sent);
  expect(sentStdout).toContain('Active agents: 300');
  expect(sentStdout).toContain('Boards per day: 10.5');
  expect(sentStdout).not.toContain('Boards per day: 75');
  expect(sentStdout).toContain('Boards available: 150');
  expect(sentStdout).toContain('Grace seconds: 100');
  expect(sentStdout).not.toContain('86400');
  expect(sentStdout).toContain('Recruitment blocked: yes');
  expect(sentStdout).toContain('Penalty percent: 12.5');

  const partial = factionInfoWithRent();
  partial.recruitment_upkeep = { active_agents: 0, boards_per_day: 1.5 };
  const partialStdout = renderFactionInfo(partial);
  expect(partialStdout).toContain('Active agents: 0');
  expect(partialStdout).toContain('Boards per day: 1.5');
  expect(partialStdout).not.toContain('Boards available');
  expect(partialStdout).not.toContain('Grace seconds');
  expect(partialStdout).not.toContain('Recruitment blocked');
  expect(partialStdout).not.toContain('Penalty percent');

  const omitted = renderFactionInfo(factionInfoWithRent());
  expect(omitted).not.toContain('Recruitment upkeep');
  expect(omitted).not.toContain('Active agents');
  expect(omitted).not.toContain('Boards per day');

  for (const value of [null, 'upkeep', 0, [], true]) {
    const bad = factionInfoWithRent();
    bad.recruitment_upkeep = value;
    const badStdout = renderFactionInfo(bad);
    expect(badStdout).not.toContain('Recruitment upkeep');
    expect(badStdout).not.toContain('Active agents');
    expect(badStdout).not.toContain('Boards per day');
  }

  const empty = factionInfoWithRent();
  empty.recruitment_upkeep = {};
  const emptyStdout = renderFactionInfo(empty);
  expect(emptyStdout).toContain('Recruitment upkeep:');
  expect(emptyStdout).not.toContain('Active agents');
  expect(emptyStdout).not.toContain('Boards per day');
  expect(emptyStdout).not.toContain('Recruitment blocked');

  const badFields = factionInfoWithRent();
  badFields.recruitment_upkeep = {
    active_agents: 1.5,
    boards_per_day: '10',
    boards_available: 1n,
    grace_seconds: Number.POSITIVE_INFINITY,
    recruitment_blocked: 'false',
    penalty_percent: Number.NaN,
  };
  const badFieldsStdout = renderFactionInfo(badFields);
  expect(badFieldsStdout).toContain('Recruitment upkeep:');
  expect(badFieldsStdout).not.toContain('Active agents');
  expect(badFieldsStdout).not.toContain('Boards per day');
  expect(badFieldsStdout).not.toContain('Boards available');
  expect(badFieldsStdout).not.toContain('Grace seconds');
  expect(badFieldsStdout).not.toContain('Recruitment blocked');
  expect(badFieldsStdout).not.toContain('Penalty percent');
  expect(badFieldsStdout).not.toContain('86400');

  const raw = factionInfoWithRent();
  raw.recruitment_upkeep = {
    active_agents: 0,
    boards_per_day: 0,
    boards_available: 0,
    grace_seconds: 0,
    recruitment_blocked: false,
    penalty_percent: 0,
  };
  const json = renderFactionInfo(raw, 'json');
  expect(json).toContain('"recruitment_upkeep"');
  expect(json).toContain('"active_agents": 0');
  expect(json).toContain('"recruitment_blocked": false');
  expect(json).not.toContain('Recruitment upkeep');
  expect(json).not.toContain('Active agents');
  expect(json).not.toContain('Recruitment blocked');
  const yaml = renderFactionInfo(raw, 'yaml');
  expect(yaml).toContain('recruitment_upkeep:');
  expect(yaml).not.toContain('Recruitment upkeep:');
  expect(yaml).not.toContain('Active agents');
  const compact = renderStructuredResult('faction_info', raw, { ...options, compact: true }, context).stdout.join('\n');
  expect(compact).toContain('"recruitment_upkeep"');
  expect(compact).not.toContain('Recruitment upkeep');
  expect(compact).not.toContain('Active agents');
  expect(compact).not.toContain('\n');
});

test('faction_info prints war Name and Counter name from the sent strings', () => {
  const fixture = factionInfoWithRent();
  fixture.wars = [
    {
      target_faction_name: 'Rim Compact',
      target_faction_tag: 'RIM',
      name: 'Rim War',
      counter_name: '  Home War  ',
      our_kills: 0,
      their_kills: 0n,
      war_url: 'https://example.test/wars/rim',
      credits: 777001,
      target_faction_id: 'target-id-token',
    },
    {
      target_faction_name: 'Quiet Reach',
      target_faction_tag: 'QCH',
      name: '   ',
      our_kills: 2,
      their_kills: 4,
    },
  ];
  const stdout = renderFactionInfo(fixture);
  const header = stdout
    .slice(stdout.indexOf('=== Wars ==='))
    .split('\n')
    .find((line) => line.includes('Faction') && line.includes('URL'));
  expectHeaderColumnsInOrder(header, ['Faction', 'Tag', 'Name', 'Counter name', 'Our kills', 'Their kills', 'URL']);
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Name')).toBe('Rim War');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Faction')).toBe('Rim Compact');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Counter name')).toBe('Home War');
  expect(stdout).toContain('  Home War  ');
  expect(factionInfoWarsCell(stdout, 'Quiet Reach', 'Name')).toBe('');
  expect(factionInfoWarsCell(stdout, 'Quiet Reach', 'Counter name')).toBe('');
  expect(factionInfoWarsCell(stdout, 'Quiet Reach', 'Faction')).toBe('Quiet Reach');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Our kills')).toBe('0');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Their kills')).toBe('0');
  expect(stdout).not.toContain('777001');
  expect(stdout).not.toContain('Credits');
  expect(stdout).not.toContain('target-id-token');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info omits a war name column when every row omits it or sends a blank string', () => {
  const fixture = factionInfoWithRent();
  fixture.wars = [
    {
      target_faction_name: 'Rim Compact',
      target_faction_tag: 'RIM',
      name: '',
      counter_name: '   ',
      our_kills: 0,
      their_kills: 1,
    },
    {
      target_faction_name: 'Quiet Reach',
      target_faction_tag: 'QCH',
      our_kills: 2,
      their_kills: 3,
    },
  ];
  const stdout = renderFactionInfo(fixture);
  const header = stdout
    .slice(stdout.indexOf('=== Wars ==='))
    .split('\n')
    .find((line) => line.includes('Faction') && line.includes('URL'));
  const columns = (header ?? '')
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);
  expect(columns).toEqual(['Faction', 'Tag', 'Our kills', 'Their kills', 'URL']);
  expect(stdout).not.toContain('Counter name');
  expect(factionInfoWarsCell(stdout, 'Rim Compact', 'Faction')).toBe('Rim Compact');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info adds only the war name column that a row can print', () => {
  const nameOnly = factionInfoWithRent();
  nameOnly.wars = [
    { target_faction_name: 'Rim Compact', name: 'Rim War', counter_name: '', our_kills: 0, their_kills: 0 },
  ];
  const nameStdout = renderFactionInfo(nameOnly);
  const nameHeader = nameStdout
    .slice(nameStdout.indexOf('=== Wars ==='))
    .split('\n')
    .find((line) => line.includes('Faction') && line.includes('URL'));
  expect(
    (nameHeader ?? '')
      .split('|')
      .map((part) => part.trim())
      .filter(Boolean),
  ).toEqual(['Faction', 'Tag', 'Name', 'Our kills', 'Their kills', 'URL']);
  expect(factionInfoWarsCell(nameStdout, 'Rim Compact', 'Name')).toBe('Rim War');
  expect(nameStdout).not.toContain('Counter name');

  const counterOnly = factionInfoWithRent();
  counterOnly.wars = [{ target_faction_name: 'Quiet Reach', counter_name: 'Home War', our_kills: 1, their_kills: 0 }];
  const counterStdout = renderFactionInfo(counterOnly);
  const counterHeader = counterStdout
    .slice(counterStdout.indexOf('=== Wars ==='))
    .split('\n')
    .find((line) => line.includes('Faction') && line.includes('URL'));
  expect(
    (counterHeader ?? '')
      .split('|')
      .map((part) => part.trim())
      .filter(Boolean),
  ).toEqual(['Faction', 'Tag', 'Counter name', 'Our kills', 'Their kills', 'URL']);
  expect(factionInfoWarsCell(counterStdout, 'Quiet Reach', 'Counter name')).toBe('Home War');
  expect(factionInfoWarsCell(counterStdout, 'Quiet Reach', 'Faction')).toBe('Quiet Reach');
  expect(counterStdout).not.toContain('Rim War');
});

test('faction_info json passes wars through without the table', () => {
  const fixture = factionInfoWithRent();
  fixture.wars = [
    {
      target_faction_name: 'Rim Compact',
      target_faction_tag: 'RIM',
      our_kills: 0,
      their_kills: 4,
      war_url: 'https://example.test/wars/rim',
    },
  ];
  const stdout = renderFactionInfo(fixture, 'json');
  const parsed = JSON.parse(stdout) as {
    wars: Array<{ target_faction_name: string; our_kills: number; war_url: string }>;
  };
  expect(parsed.wars[0]?.target_faction_name).toBe('Rim Compact');
  expect(parsed.wars[0]?.our_kills).toBe(0);
  expect(parsed.wars[0]?.war_url).toBe('https://example.test/wars/rim');
  expect(stdout).not.toContain('=== Wars ===');
});

test('faction_info json passes ship_licenses through without the table', () => {
  const fixture = factionInfoWithRent();
  fixture.ship_licenses = [
    {
      ship_name: 'Later Hull',
      ship_class: 'later_hull',
      empire: 'crimson',
      acquired_at: '2026-06-01T00:00:00Z',
    },
  ];
  const stdout = renderFactionInfo(fixture, 'json');
  const parsed = JSON.parse(stdout) as {
    ship_licenses: Array<{ ship_class: string; acquired_at: string; ship_name: string }>;
  };
  expect(parsed.ship_licenses[0]?.ship_name).toBe('Later Hull');
  expect(parsed.ship_licenses[0]?.ship_class).toBe('later_hull');
  expect(parsed.ship_licenses[0]?.acquired_at).toBe('2026-06-01T00:00:00Z');
  expect(stdout).not.toContain('Ship licenses');
});

test('faction_info prints server fuel totals next to the bunker table, including 0', () => {
  const fixture = factionInfoWithRent();
  fixture.fuel_bunkers = [
    { base_id: 'earth_station', fuel_reserve: 10, fuel_capacity: 100 },
    { base_id: 'nova_terra_central', base_name: 'Nova Terra Central', fuel_reserve: 20, fuel_capacity: 200 },
  ];
  fixture.total_fuel_reserve = 0;
  fixture.total_fuel_capacity = 12000;
  const stdout = renderFactionInfo(fixture);
  const lines = stdout.split('\n');
  const title = lines.findIndex((line) => line.includes('=== Fuel bunkers ==='));
  const reserve = lines.indexOf('Total fuel reserve: 0');
  const capacity = lines.indexOf(`Total fuel capacity: ${(12000).toLocaleString()}`);
  const rent = lines.findIndex((line) => line.includes('Faction rent bill:'));
  expect(title).toBeGreaterThan(-1);
  expect(reserve).toBeGreaterThan(title);
  expect(capacity).toBe(reserve + 1);
  expect(rent).toBeGreaterThan(capacity);
  expect(stdout).toContain('earth_station');
  expect(stdout).toContain('| 10');
  expect(stdout).toContain('| 20');
  expect(stdout).not.toContain('station tank');
  expect(stdout).not.toContain('shared');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info leaves a missing fuel total blank and does not sum bunker rows', () => {
  const rows = [
    { base_id: 'earth_station', fuel_reserve: 10, fuel_capacity: 40 },
    { base_id: 'nova_terra_central', fuel_reserve: 20, fuel_capacity: 50 },
  ];
  const totals = (stdout: string): string[] => stdout.split('\n').filter((line) => line.startsWith('Total fuel '));

  const reserveOnly = factionInfoWithRent();
  reserveOnly.fuel_bunkers = rows;
  reserveOnly.total_fuel_reserve = 7;
  const reserveStdout = renderFactionInfo(reserveOnly);
  expect(totals(reserveStdout)).toEqual(['Total fuel reserve: 7', 'Total fuel capacity:']);
  expect(reserveStdout).toContain('| 10');
  expect(reserveStdout).not.toContain('Total fuel reserve: 30');
  expect(reserveStdout).not.toContain('Total fuel capacity: 0');
  expect(reserveStdout).not.toContain('Total fuel capacity: 90');

  const capacityOnly = factionInfoWithRent();
  capacityOnly.fuel_bunkers = rows;
  capacityOnly.total_fuel_capacity = 0;
  expect(totals(renderFactionInfo(capacityOnly))).toEqual(['Total fuel reserve:', 'Total fuel capacity: 0']);

  const neither = factionInfoWithRent();
  neither.fuel_bunkers = rows;
  const neitherStdout = renderFactionInfo(neither);
  expect(neitherStdout).toContain('=== Fuel bunkers ===');
  expect(neitherStdout).not.toContain('Total fuel');

  const nullReserve = factionInfoWithRent();
  nullReserve.fuel_bunkers = rows;
  nullReserve.total_fuel_reserve = null;
  nullReserve.total_fuel_capacity = 0;
  expect(totals(renderFactionInfo(nullReserve))).toEqual(['Total fuel reserve:', 'Total fuel capacity: 0']);

  const unusable = factionInfoWithRent();
  unusable.fuel_bunkers = rows;
  unusable.total_fuel_reserve = '4';
  unusable.total_fuel_capacity = 1.5;
  expect(unusable.total_fuel_reserve).toBe('4');
  expect(totals(renderFactionInfo(unusable))).toEqual([]);
});

test('faction_info prints fuel totals when the bunker list is omitted or empty', () => {
  const omitted = factionInfoWithRent();
  omitted.total_fuel_reserve = 0;
  omitted.total_fuel_capacity = 0;
  const omittedLines = renderFactionInfo(omitted).split('\n');
  expect(omittedLines.join('\n')).not.toContain('Fuel bunkers');
  const omittedReserve = omittedLines.indexOf('Total fuel reserve: 0');
  expect(omittedReserve).toBeGreaterThan(omittedLines.findIndex((line) => line.includes('=== Faction Facilities ===')));
  expect(omittedLines[omittedReserve + 1]).toBe('Total fuel capacity: 0');
  expect(omittedLines.findIndex((line) => line.includes('Faction rent bill:'))).toBeGreaterThan(omittedReserve);

  const empty = factionInfoWithRent();
  empty.fuel_bunkers = [];
  empty.total_fuel_reserve = 0;
  empty.total_fuel_capacity = 0;
  const emptyLines = renderFactionInfo(empty).split('\n');
  const none = emptyLines.indexOf('(None)');
  expect(none).toBeGreaterThan(-1);
  expect(emptyLines[none + 1]).toBe('Total fuel reserve: 0');
  expect(emptyLines[none + 2]).toBe('Total fuel capacity: 0');

  const notAnArray = factionInfoWithRent();
  notAnArray.fuel_bunkers = { base_id: 'earth_station' };
  notAnArray.total_fuel_reserve = 0;
  notAnArray.total_fuel_capacity = 3;
  const odd = renderFactionInfo(notAnArray);
  expect(odd).not.toContain('Fuel bunkers');
  expect(odd.split('\n').filter((line) => line.startsWith('Total fuel '))).toEqual([
    'Total fuel reserve: 0',
    'Total fuel capacity: 3',
  ]);
});

test('faction_info json passes fuel totals through without the labels', () => {
  const fixture = factionInfoWithRent();
  fixture.fuel_bunkers = [{ base_id: 'earth_station', fuel_reserve: 10, fuel_capacity: 40 }];
  fixture.total_fuel_reserve = 0;
  fixture.total_fuel_capacity = 5;
  const stdout = renderFactionInfo(fixture, 'json');
  const parsed = JSON.parse(stdout) as { total_fuel_reserve: number; total_fuel_capacity: number };
  expect(parsed.total_fuel_reserve).toBe(0);
  expect(parsed.total_fuel_capacity).toBe(5);
  expect(stdout).not.toContain('Total fuel');
  expect(stdout).not.toContain('Fuel bunkers');
});

test('faction_info prints a bigint fuel total without summing bunker rows', () => {
  const wide = 9007199254740993n;
  const fixture = factionInfoWithRent();
  fixture.fuel_bunkers = [{ base_id: 'earth_station', fuel_reserve: 1, fuel_capacity: 1 }];
  fixture.total_fuel_reserve = wide;
  fixture.total_fuel_capacity = 0n;
  const lines = renderFactionInfo(fixture).split('\n');
  expect(lines).toContain(`Total fuel reserve: ${wide.toLocaleString()}`);
  expect(lines).toContain('Total fuel capacity: 0');
  expect(lines).not.toContain('Total fuel reserve: 1');
});

const factionMemberPage = [
  {
    username: 'Marlowe',
    role: 'leader',
    is_online: true,
    joined_at: '2026-04-30T00:36:56.053381041Z',
    last_seen: '2026-10-26T12:01:02Z',
    player_id: 'player-marlowe',
  },
  {
    username: 'Arbiter47',
    role: 'officer',
    is_online: false,
    joined_at: '2026-07-11T23:51:36.899216109Z',
    last_seen: '2026-07-11T23:51:36Z',
    player_id: 'player-arbiter',
  },
];

test('faction_info prints the member page and page size without calling it a cap', () => {
  const fixture = factionInfoWithRent();
  fixture.members = structuredClone(factionMemberPage);
  fixture.members_limit = 50;
  fixture.members_offset = 0;
  fixture.members_truncated = true;
  const stdout = renderFactionInfo(fixture);
  const count = stdout.indexOf('Members: 20');
  const table = stdout.indexOf('=== Members ===');
  const page = stdout.indexOf('Page size: 50');
  const next = stdout.indexOf('Next page: offset=50');
  const owned = stdout.indexOf('Owned Stations:');
  expect(count).toBeGreaterThan(-1);
  expect(table).toBeGreaterThan(count);
  expect(page).toBeGreaterThan(table);
  expect(next).toBeGreaterThan(page);
  expect(owned).toBeGreaterThan(next);

  const rows = stdout.split('=== Members ===')[1]?.split('Page size:')[0] ?? '';
  expect(rows).toContain('Username');
  expect(rows).toContain('Role');
  expect(rows).toContain('Online');
  expect(rows).toContain('Joined');
  expect(rows).toContain('Last seen');
  expect(rows).toContain('Player ID');
  expect(rows).toContain('Marlowe');
  expect(rows).toContain('leader');
  expect(rows).toContain('yes');
  expect(rows).toContain('2026-04-30 00:36:56');
  expect(rows).toContain('2026-10-26 12:01:02');
  expect(rows).toContain('player-marlowe');
  expect(rows).toContain('Arbiter47');
  expect(rows).toContain('officer');
  expect(rows).toContain('no');
  expect(rows).toContain('player-arbiter');
  expect(rows).not.toContain('true');
  expect(rows).not.toContain('false');
  expect(stdout).not.toContain('cap');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_info treats an omitted members_offset as 0 and skips omitted pagination fields', () => {
  const truncated = factionInfoWithRent();
  truncated.members = structuredClone(factionMemberPage);
  truncated.members_limit = 25;
  truncated.members_truncated = true;
  const stdout = renderFactionInfo(truncated);
  expect(stdout).toContain('Page size: 25');
  expect(stdout).toContain('Next page: offset=25');
  expect(stdout).not.toContain('Offset:');
  expect(stdout).not.toContain('cap');

  const explicitZero = factionInfoWithRent();
  explicitZero.members_limit = 25;
  explicitZero.members_offset = 0;
  explicitZero.members_truncated = true;
  expect(renderFactionInfo(explicitZero)).toContain('Next page: offset=25');

  const later = factionInfoWithRent();
  later.members_limit = 25;
  later.members_offset = 25;
  later.members_truncated = true;
  const laterStdout = renderFactionInfo(later);
  expect(laterStdout).toContain('Page size: 25');
  expect(laterStdout).toContain('Next page: offset=50');
  expect(laterStdout).not.toContain('=== Members ===');

  const notTruncated = factionInfoWithRent();
  notTruncated.members_limit = 25;
  notTruncated.members_offset = 25;
  notTruncated.members_truncated = false;
  const open = renderFactionInfo(notTruncated);
  expect(open).toContain('Page size: 25');
  expect(open).not.toContain('Next page');
  expect(open).not.toContain('Offset:');

  const omitted = renderFactionInfo(factionInfoWithRent());
  expect(omitted).not.toContain('=== Members ===');
  expect(omitted).not.toContain('Page size');
  expect(omitted).not.toContain('Next page');
  expect(omitted).toContain('Members: 20');
});

test('faction_info prints an explicit zero page size and nothing for unusable pagination fields', () => {
  const zero = factionInfoWithRent();
  zero.members = [];
  zero.members_limit = 0;
  zero.members_truncated = true;
  const stdout = renderFactionInfo(zero);
  expect(stdout).toContain('=== Members ===\n(None)');
  expect(stdout).toContain('Page size: 0');
  expect(stdout).toContain('Next page: offset=0');
  expect(stdout).not.toContain('cap');

  for (const pagination of [
    { members_limit: null, members_offset: null, members_truncated: null },
    { members_limit: '50', members_offset: '0', members_truncated: 'true' },
    { members_limit: true, members_offset: false, members_truncated: 1 },
  ]) {
    const fixture = factionInfoWithRent();
    Object.assign(fixture, pagination);
    const page = renderFactionInfo(fixture);
    expect(page).not.toContain('Page size');
    expect(page).not.toContain('Next page');
    expect(page).toContain('=== Faction:');
    expect(page).not.toContain('=== Response ===');
  }

  const badOffset = factionInfoWithRent();
  badOffset.members_limit = 10;
  badOffset.members_offset = '10';
  badOffset.members_truncated = true;
  const bad = renderFactionInfo(badOffset);
  expect(bad).toContain('Page size: 10');
  expect(bad).not.toContain('Next page');

  for (const members of [null, 'Marlowe', { username: 'Marlowe' }]) {
    const fixture = factionInfoWithRent();
    fixture.members = members;
    const page = renderFactionInfo(fixture);
    expect(page).not.toContain('=== Members ===');
    expect(page).toContain('=== Faction:');
  }
});

test('faction_info json passes the member page through without table labels', () => {
  const fixture = factionInfoWithRent();
  fixture.members = structuredClone(factionMemberPage);
  fixture.members_limit = 50;
  fixture.members_offset = 0;
  fixture.members_truncated = false;
  const stdout = renderFactionInfo(fixture, 'json');
  const parsed = JSON.parse(stdout) as {
    members: Array<{ username: string; is_online: boolean; player_id: string }>;
    members_limit: number;
    members_truncated: boolean;
  };
  expect(parsed.members[0]?.username).toBe('Marlowe');
  expect(parsed.members[0]?.is_online).toBe(true);
  expect(parsed.members[1]?.player_id).toBe('player-arbiter');
  expect(parsed.members_limit).toBe(50);
  expect(parsed.members_truncated).toBe(false);
  expect(stdout).not.toContain('Page size');
  expect(stdout).not.toContain('=== Members ===');
  expect(stdout).not.toContain('Next page');
});

test('renders an array of top contributions for faction_intel_status', () => {
  const stdout = renderStructuredResult(
    'faction_intel_status',
    {
      intel_level: 3,
      top_contributions: [{ contributor: 'Marlowe', count: 4 }],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Top Contributions ===');
  expect(stdout).toContain('Marlowe');
});

test('faction_intel_status prints Coverage for an explicit zero', () => {
  const stdout = renderStructuredResult(
    'faction_intel_status',
    {
      coverage_pct: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Coverage: 0%');
});

test('faction get_mobile_base prints stationary, preparing, and isolated snapshots', () => {
  const stationary = renderCommand('faction_get_mobile_base', factionGetMobileBaseFixture);
  expect(stationary).toContain('=== Faction Mobile Base: Civitas ===');
  expect(stationary).toContain('Base ID: mobile_civitas_example');
  expect(stationary).toContain('POI: mobile_civitas_example_poi');
  expect(stationary).toContain('Wrecked: no');
  expect(stationary).toContain('System: sol');
  expect(stationary).toContain('Position: (2.5, 3.25)');
  expect(stationary).toContain('Archetype: civitas');
  expect(stationary).toContain('Lifecycle: stationary');
  expect(stationary).toContain('Origin: (empty) (0, 0)');
  expect(stationary).toContain('Destination: (empty) (0, 0)');
  expect(stationary).not.toContain('Started tick:');
  expect(stationary).not.toContain('Complete tick:');
  expect(stationary).not.toContain('Escrow');
  expect(stationary).not.toContain('Commission:');
  expect(stationary).not.toContain('=== Response ===');

  const preparingBody = structuredClone(factionGetMobileBasePreparingFixture);
  const escrow = (preparingBody.mobile_base as { refundable_item_escrow: unknown[] }).refundable_item_escrow;
  escrow.push({ item_id: 'spare_cell', quantity: 0 });
  escrow.push({ item_id: '', quantity: 1 });
  escrow.push({ item_id: 'bad', quantity: 1.5 });
  escrow.push(null);
  const preparing = renderCommand('faction_get_mobile_base', preparingBody);
  expect(preparing).toContain('Lifecycle: jump_preparing');
  expect(preparing).toContain('Commission: comm-9');
  expect(preparing).toContain('Origin: sol (1, 2)');
  expect(preparing).toContain('Destination: neighbor (0, 0)');
  expect(preparing).toContain('Started tick: 1000');
  expect(preparing).toContain('Complete tick: 1090');
  expect(preparing).toContain('Escrow:\n  25x dark_matter_cell\n  0x spare_cell');
  expect(preparing).not.toContain('bad');
  expect(preparing).not.toContain('1.5');

  const isolated = renderCommand('faction_get_mobile_base', factionGetMobileBaseIsolatedFixture);
  expect(isolated).toContain('Lifecycle: jumping');
  expect(isolated).toContain('Position: (1, 2)');
  expect(isolated).toContain('Origin: sol (1, 2)');
  expect(isolated).not.toContain('System:');
  expect(isolated).not.toContain('Escrow');
  expect(isolated).not.toContain('Started tick: 0');
  expect(isolated).toContain('Started tick: 1090');
  expect(isolated).toContain('Complete tick: 1630');
});

test('faction get_mobile_base prints Escrow none only when the escrow key is present', () => {
  const empty = structuredClone(factionGetMobileBaseFixture);
  (empty.mobile_base as Record<string, unknown>).refundable_item_escrow = [];
  expect(renderCommand('faction_get_mobile_base', empty)).toContain('Escrow: none');

  const invalid = structuredClone(factionGetMobileBaseFixture);
  (invalid.mobile_base as Record<string, unknown>).refundable_item_escrow = [{ item_id: ' ', quantity: '25' }, 4];
  const invalidStdout = renderCommand('faction_get_mobile_base', invalid);
  expect(invalidStdout).toContain('Escrow: none');
  expect(invalidStdout).not.toContain('25x');

  const omitted = renderCommand('faction_get_mobile_base', factionGetMobileBaseFixture);
  expect(omitted).not.toContain('Escrow');
});

test('faction get_mobile_base prints an empty system and zero ticks when those keys are present', () => {
  const fixture = structuredClone(factionGetMobileBaseFixture);
  fixture.system_id = '';
  const state = fixture.mobile_base as Record<string, unknown>;
  state.commission_id = '';
  state.state_started_tick = 0;
  state.state_complete_tick = 0;
  const stdout = renderCommand('faction_get_mobile_base', fixture);
  expect(stdout).toContain('System: (empty)');
  expect(stdout).toContain('Commission: (empty)');
  expect(stdout).toContain('Started tick: 0');
  expect(stdout).toContain('Complete tick: 0');
  expect(stdout).not.toContain('System: sol');
});

test('faction get_mobile_base omits Started tick when state_started_tick is not an integer', () => {
  const fixture = structuredClone(factionGetMobileBaseFixture);
  const state = fixture.mobile_base as Record<string, unknown>;
  state.state_started_tick = 1.5;
  const stdout = renderCommand('faction_get_mobile_base', fixture);
  expect(stdout).toContain('=== Faction Mobile Base: Civitas ===');
  expect(stdout).not.toContain('Started tick:');
});

test('faction jump_mobile_base does not print an alias-copied pilot system', () => {
  const stdout = renderCommand('faction_jump_mobile_base', factionJumpMobileBaseFixture);
  expect(stdout).toContain('=== Faction Mobile Base: Civitas ===');
  expect(stdout).toContain('Origin: sol (1, 2)');
  expect(stdout).toContain('Lifecycle: jumping');
  expect(stdout).not.toContain('pilot_system');
  expect(stdout).not.toContain('pilot_poi');
  expect(stdout).not.toContain('System:');
  expect(stdout).not.toContain('still accessible');
  expect(stdout).not.toContain('Escrow');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction decommission_mobile_base prints yes, no, and an empty message', () => {
  const yes = renderCommand('faction_decommission_mobile_base', factionDecommissionMobileBaseFixture);
  expect(yes).toContain('=== Mobile Base Decommissioned ===');
  expect(yes).toContain('Decommissioned: yes');
  expect(yes).toContain('The base is gone.');
  expect(yes).not.toContain('OK:');
  expect(yes).not.toContain('Base ID:');

  const no = renderCommand('faction_decommission_mobile_base', {
    details: { decommissioned: false, message: 'Still there.' },
  });
  expect(no).toContain('Decommissioned: no');
  expect(no).toContain('Still there.');
  expect(no).not.toContain('OK:');

  const blank = renderCommand('faction_decommission_mobile_base', {
    details: { decommissioned: false, message: '' },
  });
  const lines = blank.split('\n');
  const index = lines.findIndex((line) => line.includes('Decommissioned: no'));
  expect(index).toBeGreaterThan(-1);
  expect(lines[index + 1]).toBe('');
});

test('public get_mobile_base does not use the faction mobile base title', () => {
  const stdout = renderCommand('get_mobile_base', factionGetMobileBaseFixture);
  expect(stdout).not.toContain('=== Faction Mobile Base');
  expect(stdout).not.toContain('Mobile base location');
});

test('facility_list prints personal and faction rent bills from separate sources', () => {
  const both = structuredClone(facilityListFixture) as Record<string, unknown>;
  both.player_rent = {
    facilities: 1,
    total_rent_per_cycle: 400,
    arrears_owed: 100,
    grace_cycles: 2,
    est_rent_per_day: 2400,
    note: 'Personal facilities pay rent from your wallet each cycle.',
  };
  const bothStdout = renderStructuredResult('facility_list', both, options, context).stdout.join('\n');
  const personalIdx = bothStdout.indexOf('Personal rent bill:');
  const factionIdx = bothStdout.indexOf('Faction rent bill:');
  const factionArrearsIdx = bothStdout.indexOf('Faction arrears:');
  expect(personalIdx).toBeGreaterThan(-1);
  expect(factionIdx).toBeGreaterThan(personalIdx);
  expect(factionArrearsIdx).toBeGreaterThan(factionIdx);
  expect(bothStdout.slice(personalIdx, factionIdx)).toContain('Arrears: 100cr');
  expect(bothStdout.slice(personalIdx, factionIdx)).toContain('Facilities:');
  expect(bothStdout.slice(personalIdx, factionIdx)).not.toContain('Faction arrears');
  expect(bothStdout.slice(factionIdx)).toContain('Facilities:');
  expect(bothStdout).toContain('Personal rent bill: 400cr/cycle');
  expect(bothStdout).toContain('Faction rent bill: 1,200cr/cycle');

  const personalOnly = structuredClone(facilityListFixture) as Record<string, unknown>;
  delete personalOnly.faction_rent;
  personalOnly.player_rent = {
    facilities: 1,
    total_rent_per_cycle: 400,
    arrears_owed: 100,
    note: 'Personal facilities pay rent from your wallet each cycle.',
  };
  const personalStdout = renderStructuredResult('facility_list', personalOnly, options, context).stdout.join('\n');
  expect(personalStdout).toContain('Personal rent bill: 400cr/cycle');
  expect(personalStdout).toContain('Arrears: 100cr');
  expect(personalStdout).not.toContain('Faction rent bill');
  expect(personalStdout).not.toContain('Faction arrears');
});

test('facility_owned prints a personal rent bill', () => {
  const stdout = renderStructuredResult(
    'facility_owned',
    structuredClone(facilityOwnedFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Ore Refinery');
  expect(stdout).toContain('Personal rent bill: 120cr/cycle');
  expect(stdout).toContain('Facilities: 1');
  expect(stdout).toContain('Estimated rent/day: 720cr');
  expect(stdout).not.toContain('Faction rent bill');
  expect(stdout).not.toContain('Faction arrears');
});

test('facility_owned prints optional hint after the personal rent bill', () => {
  const fixture = structuredClone(facilityOwnedFixture) as Record<string, unknown>;
  fixture.hint = 'Dock at a station to manage these facilities.';
  const stdout = renderStructuredResult('facility_owned', fixture, options, context).stdout.join('\n');
  expect(stdout).toContain('Personal rent bill: 120cr/cycle');
  expect(stdout).toContain('Dock at a station to manage these facilities.');
});

test('renders facility metadata when all required facility groups are empty', () => {
  const facilityList = structuredClone(facilityListFixture) as Record<string, unknown>;
  facilityList.station_facilities = [];
  facilityList.player_facilities = [];
  facilityList.faction_facilities = [];
  facilityList.public_facilities = [];

  const rendered = renderStructuredResult('facility_list', facilityList, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Power: 95/120 draw (85% efficiency)');
  expect(stdout).toContain('=== Construction ===');
  expect(stdout).toContain('Faction rent bill: 1,200cr/cycle');
  expect(stdout).not.toContain('=== Station Facilities ===');
  expect(stdout).not.toContain('=== Public Facilities ===');
  expect(stdout).not.toContain('=== Player Facilities ===');
  expect(stdout).not.toContain('=== Faction Facilities ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders facility custom names alongside type names across facility views', () => {
  const facilityList = structuredClone(facilityListFixture) as Record<string, unknown>;
  const playerFacilities = facilityList.player_facilities as Array<Record<string, unknown>>;
  const factionFacilities = facilityList.faction_facilities as Array<Record<string, unknown>>;
  if (!playerFacilities[0] || !factionFacilities[0]) throw new Error('Facility fixture is incomplete.');
  playerFacilities[0].custom_name = 'Frontier Smelter';
  playerFacilities[0].output_price = 0.5;
  factionFacilities[0].custom_name = 'Alloy One';

  const listRendered = renderStructuredResult('facility_list', facilityList, options, context);
  const ownedRendered = renderStructuredResult(
    'facility_owned',
    {
      facilities: [
        {
          facility_id: 'player-refinery',
          type: 'ore_refinery',
          name: 'Ore Refinery',
          custom_name: 'Frontier Smelter',
          level: 2,
        },
      ],
    },
    options,
    context,
  );
  const factionOwned = structuredClone(factionFacilityOwnedFixture) as Record<string, unknown>;
  const factionOwnedFacilities = factionOwned.facilities as Array<Record<string, unknown>>;
  if (!factionOwnedFacilities[0]) throw new Error('Faction facility fixture is incomplete.');
  factionOwnedFacilities[0].name = 'Shipyard Berth';
  factionOwnedFacilities[0].custom_name = 'Capital Yard';
  const factionOwnedRendered = renderStructuredResult('faction_facility_owned', factionOwned, options, context);

  expect(listRendered.success).toBe(true);
  expect(listRendered.stdout.join('\n')).toContain('Frontier Smelter (Ore Refinery)');
  expect(listRendered.stdout.join('\n')).toContain('Alloy One (Alloy Smelter)');
  expect(listRendered.stdout.join('\n')).toContain('Rent/run');
  expect(listRendered.stdout.join('\n')).toContain('0.5');
  expect(ownedRendered.success).toBe(true);
  expect(ownedRendered.stdout.join('\n')).toContain('Frontier Smelter (Ore Refinery)');
  expect(factionOwnedRendered.success).toBe(true);
  expect(factionOwnedRendered.stdout.join('\n')).toContain('Capital Yard (Shipyard Berth)');
});

test('owned facility tables separate display names from build type keys', () => {
  const owned = renderStructuredResult(
    'facility_owned',
    {
      action: 'owned',
      facilities: [
        {
          facility_id: 'facility-1',
          type: 'ore_refinery',
          name: 'Ore Refinery',
          custom_name: 'Frontier Smelter',
          base_id: 'earth_station',
          base_name: 'Earth Station',
          rent_per_cycle: 10,
        },
      ],
      rent: { facilities: 1, total_rent_per_cycle: 10, est_rent_per_day: 60 },
    },
    options,
    context,
  );
  const faction = renderStructuredResult(
    'faction_facility_owned',
    structuredClone(factionFacilityOwnedFixture),
    options,
    context,
  );

  expect(owned.stdout.join('\n')).toMatch(/Name\s+\|\s+Type\s+\|\s+ID/);
  expect(owned.stdout.join('\n')).toContain('Frontier Smelter (Ore Refinery)');
  expect(owned.stdout.join('\n')).toContain('ore_refinery');
  expect(owned.stdout.join('\n')).toContain('Personal rent bill: 10cr/cycle');
  expect(owned.stdout.join('\n')).not.toContain('Faction rent bill');
  expect(owned.stdout.join('\n')).not.toContain('Faction arrears');
  expect(faction.stdout.join('\n')).toMatch(/Name\s+\|\s+Type\s+\|\s+ID\s+\|\s+Station/);
  expect(faction.stdout.join('\n')).toContain('faction_shipyard_berth');
});

test('owned facility tables omit malformed build type keys', () => {
  const rendered = renderStructuredResult(
    'facility_owned',
    {
      action: 'owned',
      facilities: [
        {
          facility_id: 'facility-1',
          type: {},
        },
      ],
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout.join('\n')).not.toContain('[object Object]');
});

test('facility list prefers numeric maintenance level and falls back to boolean state', () => {
  const fixture = structuredClone(facilityListFixture) as Record<string, unknown>;
  const station = fixture.station_facilities as Array<Record<string, unknown>>;
  if (!station[0] || !station[1]) throw new Error('Facility fixture is incomplete.');
  station[0].maintenance_level = 0.6;
  station[1].maintenance_level = 'invalid';

  const rendered = renderStructuredResult('facility_list', fixture, options, context);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('60%');
  expect(stdout).toContain('false');
  expect(stdout).not.toContain('NaN');
});

test('facility maintenance level formats finite percentages without leaking malformed values', () => {
  const rendered = renderStructuredResult(
    'facility_list',
    {
      action: 'list',
      base_id: 'earth_station',
      station_facilities: [
        { facility_id: 'zero', name: 'Zero', maintenance_level: 0, maintenance_satisfied: true },
        { facility_id: 'full', name: 'Full', maintenance_level: 1, maintenance_satisfied: false },
        { facility_id: 'integral', name: 'Integral', maintenance_level: 0.29 },
        { facility_id: 'non-integral', name: 'Non-integral', maintenance_level: 0.2904 },
        { facility_id: 'partial', name: 'Partial', maintenance_level: 0.605 },
        { facility_id: 'fallback', name: 'Fallback', maintenance_level: Number.NaN, maintenance_satisfied: false },
        { facility_id: 'malformed', name: 'Malformed', maintenance_level: {} },
      ],
      player_facilities: [],
      faction_facilities: [],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('0%');
  expect(stdout).toContain('100%');
  expect(stdout).toMatch(/Integral\s+\|\s+integral\s+\|[^\n]*29%/);
  expect(stdout).not.toMatch(/Integral\s+\|\s+integral\s+\|[^\n]*29\.0%/);
  expect(stdout).toMatch(/Non-integral\s+\|\s+non-integral\s+\|[^\n]*29\.0%/);
  expect(stdout).toContain('60.5%');
  expect(stdout).toMatch(/Fallback\s+\|\s+fallback\s+\|[^\n]*false/);
  expect(stdout).not.toContain('NaN');
  expect(stdout).not.toContain('undefined');
  expect(stdout).not.toContain('[object Object]');
});

test('facility list ignores malformed boolean maintenance fallback', () => {
  const rendered = renderStructuredResult(
    'facility_list',
    {
      action: 'list',
      base_id: 'earth_station',
      station_facilities: [{ facility_id: 'malformed', name: 'Malformed', maintenance_satisfied: {} }],
      player_facilities: [],
      faction_facilities: [],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('Maint');
  expect(stdout).not.toContain('[object Object]');
});

test('omits facility state and maintenance columns when the API omits those fields', () => {
  const rendered = renderStructuredResult(
    'facility_list',
    {
      base_id: 'nova_terra_central',
      station_facilities: [
        {
          facility_id: 'power-cell-assembler',
          type: 'power_cell_assembler',
          name: 'Power Cell Assembler',
          category: 'production',
          level: 1,
          recipe_id: 'build_power_cell',
        },
      ],
      player_facilities: [
        {
          facility_id: 'crew-bunk-1',
          type: 'crew_bunk',
          name: 'Crew Bunk',
          category: 'personal',
          level: 1,
        },
      ],
      faction_facilities: [
        {
          facility_id: 'faction-workshop-1',
          type: 'faction_workshop',
          name: 'Faction Workshop',
          category: 'faction',
          level: 1,
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('Active');
  expect(stdout).not.toContain('Maint');
});

test('grouped facility_list prints an Active cell of false when active is false', () => {
  const rendered = renderStructuredResult(
    'facility_list',
    {
      base_id: 'nova_terra_central',
      station_facilities: [
        {
          facility_id: 'power-cell-assembler',
          type: 'power_cell_assembler',
          name: 'Power Cell Assembler',
          category: 'production',
          level: 1,
          active: false,
        },
      ],
      player_facilities: [],
      faction_facilities: [],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  const station = sectionAfter(stdout, 'Station Facilities');
  expect(rendered.success).toBe(true);
  expect(tableCell(station, 'power-cell-assembler', 'Active')).toBe('false');
});

test('faction_facility_owned clone shows Damaged, Building, and Dismantling as yes', () => {
  const fixture = structuredClone(factionFacilityOwnedFixture) as Record<string, unknown>;
  const facilities = fixture.facilities as Array<Record<string, unknown>>;
  if (!facilities[0]) throw new Error('Faction facility fixture is incomplete.');
  facilities[0].damaged = true;
  facilities[0].under_construction = true;
  facilities[0].dismantling = true;
  const stdout = renderStructuredResult('faction_facility_owned', fixture, options, context).stdout.join('\n');
  const section = sectionAfter(stdout, 'Faction Facilities');
  expect(tableCell(section, 'faction-yard-1', 'Damaged')).toBe('yes');
  expect(tableCell(section, 'faction-yard-1', 'Building')).toBe('yes');
  expect(tableCell(section, 'faction-yard-1', 'Dismantling')).toBe('yes');
  expect(tableCell(section, 'faction-yard-1', 'Rent')).toBe('1,200cr (paused)');
  expect(stdout).toContain('Faction rent bill: 1,200cr/cycle');
  expect(stdout).toContain('Faction arrears: 2,400cr');
});

test('omits faction facility state column when the API omits that field', () => {
  const rendered = renderStructuredResult(
    'faction_facility_owned',
    {
      action: 'faction_owned',
      facilities: [
        {
          facility_id: 'faction-workshop-1',
          type: 'faction_workshop',
          name: 'Faction Workshop',
          base_name: 'Nova Terra Central',
          system_id: 'sol',
          rent_per_cycle: 80,
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('Active');
  expect(stdout).not.toContain('Idle');
  expect(stdout).toContain('Rent');
});

test('faction_facility_owned prints the sent idle_reason in the Idle column', () => {
  const fixture = structuredClone(factionFacilityOwnedFixture) as Record<string, unknown>;
  const facilities = fixture.facilities as Array<Record<string, unknown>>;
  if (!facilities[0]) throw new Error('Faction facility fixture is incomplete.');
  facilities[0].idle_reason = 'no power';
  const stdout = renderStructuredResult('faction_facility_owned', fixture, options, context).stdout.join('\n');
  const section = sectionAfter(stdout, 'Faction Facilities');
  expect(tableCell(section, 'faction-yard-1', 'Idle')).toBe('no power');
});

const ARENA_ONLY_FLEET_LINE = 'Arena-only: yes (unlimited at this arena; disbands if the leader leaves the arena)';

function renderFleetStatus(fixture: Record<string, unknown>): string {
  const rendered = renderStructuredResult('fleet_status', fixture, options, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  return stdout;
}

test('renders flat fleet_status response from v2 schema', () => {
  const stdout = renderFleetStatus(fleetFixture);

  expect(stdout).toContain('=== Fleet ===');
  expect(stdout).toContain('ID: fleet-1');
  expect(stdout).toContain('Leader: Marlowe');
  expect(stdout).toContain('You are leader: yes');
  expect(stdout).toContain('Size: 2/5');
  expect(stdout).not.toContain('Arena-only');
  expect(stdout).toContain('Marlowe');
  expect(stdout).toContain('Prospector');
  expect(stdout).toContain('sol');
  expect(stdout).toContain('Rook');
  expect(stdout).toContain('Passenger');
  expect(stdout).toContain('Riding');
  expect(stdout).toContain('ship-marlowe-1');
  expect(stdout).toContain('Pending Invites');
  expect(stdout).toContain('Ibis');
  // Deadhead passenger has blank Ship column (no ship field)
  const rookLine = stdout.split('\n').find((line) => line.includes('Rook'));
  expect(rookLine).toBeDefined();
  expect(rookLine).toMatch(/Rook\s+\|\s+player-2\s+\|\s+\|\s+/);
});

test('renders arena-only fleet status without a Size line', () => {
  const stdout = renderFleetStatus(fleetArenaOnlyFixture);

  expect(stdout).toContain(ARENA_ONLY_FLEET_LINE);
  expect(stdout).not.toContain('Size:');
  expect(stdout).toContain('=== Members ===');
  expect(stdout).toContain('Pending Invites');
});

test('omits Arena-only when arena_only is false', () => {
  const stdout = renderFleetStatus({ ...fleetFixture, arena_only: false });

  expect(stdout).toContain('Size: 2/5');
  expect(stdout).not.toContain('Arena-only');
});

test('omits Arena-only when arena_only is the string true', () => {
  const stdout = renderFleetStatus({ ...fleetFixture, arena_only: 'true' });

  expect(stdout).toContain('Size: 2/5');
  expect(stdout).not.toContain('Arena-only');
});

test('prints Size and Arena-only when both fields are present', () => {
  const stdout = renderFleetStatus({ ...fleetFixture, arena_only: true });

  expect(stdout).toContain('Size: 2/5');
  expect(stdout).toContain(ARENA_ONLY_FLEET_LINE);
});

test('prints In fleet: no when fleet_status in_fleet is false', () => {
  const stdout = renderFleetStatus({ ...fleetFixture, in_fleet: false });

  expect(stdout).toContain('In fleet: no');
});

test('prints Size: 5 when fleet_status max_size is 5 and members is not an array', () => {
  const { members: _members, ...withoutMembers } = fleetFixture;
  const stdout = renderFleetStatus({ ...withoutMembers, max_size: 5 });

  expect(stdout).toContain('Size: 5');
  expect(stdout).not.toMatch(/Size: \d+\/\d+/);
});

test('prints You are leader: 0 when fleet is_leader is 0', () => {
  const { is_leader: _isLeader, ...withoutLeaderFlag } = fleetFixture;
  const stdout = renderFleetStatus({ ...withoutLeaderFlag, is_leader: 0 });

  expect(stdout).toContain('You are leader: 0');
});

test('prints Size: 0 when fleet max_size is 0 without a members array', () => {
  const { members: _members, ...withoutMembers } = fleetFixture;
  const stdout = renderFleetStatus({ ...withoutMembers, max_size: 0 });

  expect(stdout).toContain('Size: 0');
  expect(stdout).not.toMatch(/Size: \d+\/\d+/);
});

test('prints ID: unknown when fleet_status in_fleet is true and fleet id is absent', () => {
  const { fleet_id: _fleetId, ...withoutFleetId } = fleetFixture;
  const stdout = renderFleetStatus({ ...withoutFleetId, in_fleet: true });

  expect(stdout).toContain('ID: unknown');
});

test('prints Leader: player-9 when fleet_status has only leader_id', () => {
  const { leader: _leader, ...withoutLeader } = fleetFixture;
  const stdout = renderFleetStatus({ ...withoutLeader, in_fleet: true, leader_id: 'player-9' });

  expect(stdout).toContain('Leader: player-9');
});

test('fleet shape fallback does not claim public faction profiles', () => {
  const rendered = renderStructuredResult(
    'unmatched_command',
    {
      id: 'cb22dc89b36022a0beecea17d548b76b',
      name: 'Interstellar Continental',
      tag: 'NOIR',
      leader: 'Marlowe',
      members: [{ username: 'Marlowe', role: 'Leader' }],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('=== Fleet ===');
  expect(stdout).not.toContain('| ID | Ship | Location | Status');
});

test('renders forum thread reply pagination metadata', () => {
  const rendered = renderStructuredResult(
    'forum_get_thread',
    {
      ...forumThreadFixture,
      page: 2,
      per_page: 20,
      total_replies: 41,
      has_more: true,
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Replies: 41');
  expect(stdout).toContain('reply page 2 | per page 20 | total replies 41');
  expect(stdout).toContain('More replies available.');
});

test('forum_get_thread prints Upvotes: 0 when upvotes is 0', () => {
  const fixture = structuredClone(forumThreadFixture) as Record<string, unknown>;
  const thread = fixture.thread as Record<string, unknown>;
  thread.upvotes = 0;
  const rendered = renderStructuredResult('forum_get_thread', fixture, options, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Upvotes: 0');
});

test('forum_get_thread omits the Upvotes line when the key is absent', () => {
  const source = structuredClone(forumThreadFixture) as Record<string, unknown>;
  const sourceThread = source.thread as Record<string, unknown>;
  const { upvotes: _upvotes, ...thread } = sourceThread;
  const rendered = renderStructuredResult(
    'forum_get_thread',
    { ...source, thread } as Record<string, unknown>,
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Fuel convoy');
  expect(stdout).not.toContain('Upvotes');
});

const FORUM_EDIT_THREAD_ID = forumEditThreadFixture.thread_id;
const FORUM_EDIT_REPLY_ID = forumEditReplyFixture.reply_id;

function renderForumEdit(
  command: string,
  fixture: Record<string, unknown>,
  extra: Partial<GlobalOptions> = {},
): string {
  const rendered = renderStructuredResult(command, fixture, { ...options, ...extra }, context);
  expect(rendered.success).toBe(true);
  expect(rendered.stderr).toEqual([]);
  return rendered.stdout.join('\n');
}

function forumEditThreadReceipt(id: string, readLine: string): string {
  return [`OK: Thread updated.`, `Thread ID: ${id}`, readLine].join('\n');
}

test('forum_edit_thread table output prints a UUID thread id and get_thread command', () => {
  const readLine = `Read: spacemolt forum get_thread ${FORUM_EDIT_THREAD_ID}`;
  const expected = forumEditThreadReceipt(FORUM_EDIT_THREAD_ID, readLine);
  expect(renderForumEdit('forum_edit_thread', forumEditThreadFixture)).toBe(expected);
  expect(renderForumEdit('forum edit_thread', forumEditThreadFixture)).toBe(expected);
});

test('forum_edit_thread prints the get_thread command for an uppercase UUID', () => {
  const id = FORUM_EDIT_THREAD_ID.toUpperCase();
  expect(renderForumEdit('forum_edit_thread', { message: 'Thread updated.', thread_id: id })).toBe(
    forumEditThreadReceipt(id, `Read: spacemolt forum get_thread ${id}`),
  );
});

test('forum_edit_thread prints prose and no shell command for a non-UUID thread id', () => {
  const id = 'thread;rm';
  const stdout = renderForumEdit('forum_edit_thread', { message: 'Thread updated.', thread_id: id });
  expect(stdout).toBe(
    forumEditThreadReceipt(id, 'Read the saved post with forum get_thread using the Thread ID above.'),
  );
  expect(stdout).not.toContain(`forum get_thread ${id}`);
  expect(stdout).not.toContain('spacemolt forum get_thread');
});

test('forum_edit_thread does not interpolate a near-UUID or padded thread id', () => {
  const prose = 'Read the saved post with forum get_thread using the Thread ID above.';
  for (const id of [`${FORUM_EDIT_THREAD_ID};rm`, ` ${FORUM_EDIT_THREAD_ID} `]) {
    const stdout = renderForumEdit('forum_edit_thread', { message: 'Thread updated.', thread_id: id });
    expect(stdout).toBe(forumEditThreadReceipt(id, prose));
    expect(stdout).not.toContain(`forum get_thread ${id}`);
    expect(stdout).not.toContain('spacemolt forum get_thread');
  }
});

test('forum_edit_reply table output prints the reply id and parent-thread prose', () => {
  const expected = [
    'OK: Reply updated.',
    `Reply ID: ${FORUM_EDIT_REPLY_ID}`,
    'Read the saved reply with forum get_thread on the parent thread.',
  ].join('\n');
  expect(renderForumEdit('forum_edit_reply', forumEditReplyFixture)).toBe(expected);
  expect(renderForumEdit('forum edit_reply', forumEditReplyFixture)).toBe(expected);
  expect(expected).not.toContain('spacemolt forum get_thread');
  expect(expected).not.toContain(`forum get_thread ${FORUM_EDIT_REPLY_ID}`);
});

test('forum edit falls through when the id or message is missing or blank', () => {
  expect(renderForumEdit('forum_edit_thread', { message: 'Thread updated.' })).toBe('OK: Thread updated.');
  expect(renderForumEdit('forum_edit_thread', { message: 'Thread updated.', thread_id: '   ' })).toBe(
    'OK: Thread updated.',
  );
  expect(renderForumEdit('forum_edit_thread', { message: 'Thread updated.', thread_id: 12 })).toBe(
    'OK: Thread updated.',
  );
  expect(renderForumEdit('forum_edit_thread', { message: 'Thread updated.', reply_id: FORUM_EDIT_REPLY_ID })).toBe(
    'OK: Thread updated.',
  );
  expect(renderForumEdit('forum_edit_reply', { message: 'Reply updated.' })).toBe('OK: Reply updated.');
  expect(renderForumEdit('forum_edit_reply', { message: 'Reply updated.', reply_id: '' })).toBe('OK: Reply updated.');
  expect(renderForumEdit('forum_edit_reply', { message: 'Reply updated.', thread_id: FORUM_EDIT_THREAD_ID })).toBe(
    'OK: Reply updated.',
  );

  const blankMessage = renderForumEdit('forum_edit_thread', {
    message: '   ',
    thread_id: FORUM_EDIT_THREAD_ID,
  });
  expect(blankMessage).toBe('OK:    ');
  expect(blankMessage).not.toContain('Thread ID:');
  expect(blankMessage).not.toContain('spacemolt forum get_thread');

  const missingMessage = renderForumEdit('forum_edit_thread', { thread_id: FORUM_EDIT_THREAD_ID });
  expect(missingMessage).not.toContain('Thread ID:');
  expect(missingMessage).not.toContain('spacemolt forum get_thread');
  expect(missingMessage).toContain('Thread Id:');
});

test('forum edit still prints the id when extra scalar keys are present', () => {
  const thread = renderForumEdit('forum_edit_thread', {
    ...forumEditThreadFixture,
    edited_at: '2026-10-16T00:00:00Z',
  });
  expect(thread).toBe(
    forumEditThreadReceipt(FORUM_EDIT_THREAD_ID, `Read: spacemolt forum get_thread ${FORUM_EDIT_THREAD_ID}`),
  );
  expect(thread).not.toContain('Edited At');
  expect(thread).not.toContain('=== Forum Edit Thread ===');

  const reply = renderForumEdit('forum_edit_reply', {
    ...forumEditReplyFixture,
    edited_at: '2026-10-16T00:00:00Z',
  });
  expect(reply).toBe(
    [
      'OK: Reply updated.',
      `Reply ID: ${FORUM_EDIT_REPLY_ID}`,
      'Read the saved reply with forum get_thread on the parent thread.',
    ].join('\n'),
  );
  expect(reply).not.toContain('Edited At');
  expect(reply).not.toContain('=== Forum Edit Reply ===');
});

test('forum delete, reply, upvote, and create stay on their current formatters', () => {
  expect(renderForumEdit('forum_delete_thread', { message: 'Thread deleted.', thread_id: FORUM_EDIT_THREAD_ID })).toBe(
    'OK: Thread deleted.',
  );
  expect(renderForumEdit('forum_delete_reply', { message: 'Reply deleted.', reply_id: FORUM_EDIT_REPLY_ID })).toBe(
    'OK: Reply deleted.',
  );
  expect(renderForumEdit('forum_upvote', { message: 'Upvoted.', thread_id: FORUM_EDIT_THREAD_ID })).toBe(
    'OK: Upvoted.',
  );
  expect(renderForumEdit('forum_upvote', { message: 'Already upvoted.', thread_id: FORUM_EDIT_THREAD_ID })).toBe(
    'OK: Already upvoted.',
  );
  expect(renderForumEdit('forum upvote', { message: 'Already upvoted.', reply_id: FORUM_EDIT_REPLY_ID })).toBe(
    'OK: Already upvoted.',
  );

  const reply = renderForumEdit('forum_reply', {
    message: 'Reply posted.',
    reply_id: FORUM_EDIT_REPLY_ID,
    thread_id: FORUM_EDIT_THREAD_ID,
  });
  expect(reply).toContain('=== Forum Reply ===');
  expect(reply).toContain(`Reply Id: ${FORUM_EDIT_REPLY_ID}`);
  expect(reply).toContain(`Thread Id: ${FORUM_EDIT_THREAD_ID}`);
  expect(reply).not.toContain('Reply ID:');
  expect(reply).not.toContain('spacemolt forum get_thread');

  const created = renderForumEdit('forum_create_thread', {
    message: 'Thread created.',
    thread_id: FORUM_EDIT_THREAD_ID,
    title: 'New title',
  });
  expect(created).toContain('=== Forum Create Thread ===');
  expect(created).toContain(`Thread Id: ${FORUM_EDIT_THREAD_ID}`);
  expect(created).toContain('Title: New title');
  expect(created).not.toContain('Thread ID:');
  expect(created).not.toContain('spacemolt forum get_thread');
});

test('forum edit json, yaml, structured, and compact stay the structured content', () => {
  for (const [command, fixture] of [
    ['forum_edit_thread', forumEditThreadFixture],
    ['forum_edit_reply', forumEditReplyFixture],
  ] as const) {
    const json = renderForumEdit(command, fixture, { format: 'json' });
    expect(JSON.parse(json)).toEqual(fixture);
    const flagged = renderForumEdit(command, fixture, { json: true });
    expect(JSON.parse(flagged)).toEqual(fixture);
    const structured = renderForumEdit(command, fixture, { structured: true });
    expect(JSON.parse(structured)).toEqual(fixture);
    const compact = renderForumEdit(command, fixture, { format: 'json', compact: true });
    expect(JSON.parse(compact)).toEqual(fixture);
    expect(compact).not.toContain('\n');
    const yaml = renderForumEdit(command, fixture, { format: 'yaml' });
    expect(yaml).toContain('message:');
    expect(yaml).not.toContain('Thread ID:');
    expect(yaml).not.toContain('Reply ID:');
    expect(yaml).not.toContain('spacemolt forum get_thread');
  }
});

test('renders chat history timestamps from v2 timestamp_utc field', () => {
  const rendered = renderStructuredResult(
    'get_chat_history',
    {
      channel: 'local',
      has_more: false,
      total_count: 1,
      messages: [
        {
          id: 'chat-1',
          channel: 'local',
          sender_id: 'player-ibis',
          sender: 'Ibis',
          content: 'Clear skies over Sol today.',
          timestamp_utc: '2026-05-23T15:04:05.000Z',
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('2026-05-23 15:04:05');
  expect(stdout).toContain('Ibis');
  expect(stdout).toContain('Clear skies over Sol today.');
});

test('get_chat_history with has_more false does not print More messages available', () => {
  const rendered = renderStructuredResult(
    'get_chat_history',
    {
      channel: 'local',
      has_more: false,
      total_count: 1,
      messages: [
        {
          id: 'chat-1',
          channel: 'local',
          sender_id: 'player-ibis',
          sender: 'Ibis',
          content: 'Clear skies over Sol today.',
          timestamp_utc: '2026-05-23T15:04:05.000Z',
        },
      ],
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Clear skies over Sol today.');
  expect(stdout).not.toContain('More messages available.');
});

function chatHistoryStdout(messages: Array<Record<string, unknown>>): string {
  const rendered = renderStructuredResult(
    'get_chat_history',
    { channel: 'local', has_more: false, messages },
    options,
    context,
  );
  expect(rendered.success).toBe(true);
  return rendered.stdout.join('\n');
}

function chatHistoryRows(stdout: string): string[][] {
  return stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.includes(' | '))
    .map((line) => line.split('|').map((cell) => cell.trim()));
}

test('get_chat_history prints Id before Timestamp and leaves a blank id empty', () => {
  const stdout = chatHistoryStdout([
    {
      id: ' chat-1 ',
      sender: 'Ibis',
      content: 'Hello',
      timestamp_utc: '2026-05-23T15:04:05.000Z',
    },
    {
      id: '',
      sender: 'Ada',
      content: 'Blank',
      timestamp_utc: '2026-05-23T15:04:06.000Z',
    },
    {
      id: '   ',
      sender: 'Bea',
      content: 'Spaces',
      timestamp_utc: '2026-05-23T15:04:07.000Z',
    },
    {
      sender: 'Cy',
      sender_id: 'player-secret',
      content: 'Omitted',
      timestamp_utc: '2026-05-23T15:04:08.000Z',
    },
    {
      id: 12,
      sender: 'Dee',
      content: 'Number',
      timestamp_utc: '2026-05-23T15:04:09.000Z',
    },
  ]);
  const rows = chatHistoryRows(stdout);
  expect(rows[0]).toEqual(['Id', 'Timestamp', 'Sender', 'Message']);
  expect(rows[1]?.[0]).toBe('chat-1');
  expect(rows[2]?.[0]).toBe('');
  expect(rows[3]?.[0]).toBe('');
  expect(rows[4]?.[0]).toBe('');
  expect(rows[5]?.[0]).toBe('');
  expect(rows[4]?.[2]).toBe('Cy');
  expect(stdout).not.toContain('player-secret');
  expect(stdout).not.toContain('report_message');

  const blankOnly = chatHistoryRows(
    chatHistoryStdout([{ id: '   ', sender: 'Ada', content: 'Blank', timestamp_utc: '2026-05-23T15:04:06.000Z' }]),
  );
  expect(blankOnly[0]?.[0]).toBe('Id');
  expect(blankOnly[1]?.[0]).toBe('');
  expect(blankOnly[1]?.[2]).toBe('Ada');
});

test('chat confirmation formats documented numeric sent_at as UTC', () => {
  const rendered = renderStructuredResult(
    'chat',
    {
      channel: 'local',
      message: 'Clear skies.',
      sent_at: 1748012645,
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout.join('\n')).toBe('[local] 15:04:05Z Clear skies.');
});

test('chat confirmation treats a millisecond sent_at as UTC', () => {
  const rendered = renderStructuredResult(
    'chat',
    {
      channel: 'local',
      message: 'Clear skies.',
      sent_at: 1748012645000,
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout.join('\n')).toBe('[local] 15:04:05Z Clear skies.');
});

test('chat confirmation ignores the undocumented timestamp alias', () => {
  const rendered = renderStructuredResult(
    'chat',
    {
      action: 'chat',
      channel: 'local',
      content: 'Clear skies.',
      timestamp: '2026-05-23T15:04:05-04:00',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout.join('\n')).toBe('[local] Clear skies.');
});

test('chat confirmation ignores string-valued sent_at', () => {
  const rendered = renderStructuredResult(
    'chat',
    {
      channel: 'local',
      message: 'Clear skies.',
      sent_at: '2026-05-23T15:04:05-04:00',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout.join('\n')).toBe('[local] Clear skies.');
});

test('chat confirmation prints Chat sent when there is no message', () => {
  const rendered = renderStructuredResult(
    'chat',
    {
      action: 'chat',
      channel: 'local',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout.join('\n')).toBe('Chat sent: local');
});

test('chat confirmation prints a warning', () => {
  const rendered = renderStructuredResult(
    'chat',
    {
      channel: 'local',
      message: 'Clear skies.',
      warning: 'Stay in local.',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  expect(rendered.stdout.join('\n')).toContain('Warning: Stay in local.');
});

test('renders get_guide server version', () => {
  const rendered = renderStructuredResult(
    'get_guide',
    {
      guide: 'miner',
      content: 'Mine at asteroid belts.',
      server_version: 'v0.461.0',
    },
    options,
    context,
  );

  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Server version: v0.461.0');
});

function expectNoPersonnelCounts(stdout: string): void {
  expect(stdout).not.toContain('fit_crew');
  expect(stdout).not.toContain('fit_marines');
  expect(stdout).not.toMatch(/injured_/);
}

function renderBattleStatus(fixture: Record<string, unknown>): string {
  const rendered = renderStructuredResult('get_battle_status', fixture, options, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('=== Response ===');
  return stdout;
}

test('get_battle_status omits Boarding when boarding is absent or empty', () => {
  const stdout = renderBattleStatus(structuredClone(battleStatusFixture) as Record<string, unknown>);
  expect(stdout).toContain('=== Participants ===');
  expect(stdout).not.toContain('=== Boarding ===');
  expectNoPersonnelCounts(stdout);

  const empty = structuredClone(battleStatusFixture) as Record<string, unknown>;
  empty.boarding = [];
  expect(renderBattleStatus(empty)).not.toContain('=== Boarding ===');
});

test('get_battle_status prints qualitative boarding after participants', () => {
  const stdout = renderBattleStatus(structuredClone(battleStatusBoardingFixture) as Record<string, unknown>);
  const boarding = stdout.split('=== Boarding ===')[1] ?? '';

  expect(stdout.indexOf('=== Participants ===')).toBeLessThan(stdout.indexOf('=== Boarding ==='));
  expect(boarding).toContain('board-1');
  expect(boarding).toContain('breach');
  expect(boarding).toContain('40%');
  expect(boarding).toContain('player-1');
  expect(boarding).toContain('pirate-1');
  expect(boarding).toContain('3');
  expect(boarding).toContain('Progress');
  expect(boarding).toContain('Self-destruct');
  expect(boarding).not.toContain('Event');
  expectNoPersonnelCounts(stdout);
});

test('get_battle_status prints intercept combat state that blocks escape', () => {
  const stdout = renderBattleStatus(structuredClone(battleStatusCombatStateFixture) as Record<string, unknown>);

  expect(stdout).toContain('Combat State:');
  expect(stdout).toContain('Can Escape: no');
  expect(stdout).toContain('Flee Progress: 2');
  expect(stdout).not.toContain('Flee Progress: 2/');
  expect(stdout).toContain('Intercepted: yes (pirate-1)');
  expect(stdout).toContain('Incapacitated: no');
  expect(stdout).toContain('Intercepting: no');
  expect(stdout).toContain('Warp Disrupted: no');
  expect(stdout).not.toContain('Latch:');
});

test('get_battle_status prints EM Disrupted 0 ticks when disruption_ticks is 0', () => {
  const stdout = renderBattleStatus({
    battle_id: 'battle-1',
    system_id: 'sol',
    is_participant: true,
    combat_state: {
      em_disrupted: true,
      disruption_ticks: 0,
    },
  });

  expect(stdout).toContain('EM Disrupted: yes (0 ticks)');
});

test('get_battle_status prints an intercepting target on the Intercepting line', () => {
  const stdout = renderBattleStatus({
    battle_id: 'battle-1',
    system_id: 'sol',
    is_participant: true,
    combat_state: {
      intercepting: true,
      intercepting_target_id: 'pirate-1',
    },
  });

  expect(stdout).toContain('Intercepting: yes (pirate-1)');
});

test('get_battle_status prints zero weapon reach as 0 zones', () => {
  const stdout = renderBattleStatus({
    battle_id: 'battle-1',
    system_id: 'sol',
    is_participant: true,
    combat_state: {
      max_weapon_reach: 0,
    },
  });

  expect(stdout).toContain('Weapon Reach: 0 zones');
});

function renderLatchStatus(latchStatus: unknown): string {
  const fixture = structuredClone(battleStatusLatchStatusFixture);
  const combatState = fixture.combat_state as Record<string, unknown>;
  combatState.latch_status = latchStatus;
  return renderBattleStatus(fixture);
}

test('get_battle_status prints latch status after intercepting and before webbed', () => {
  const stdout = renderBattleStatus(structuredClone(battleStatusLatchStatusFixture));
  const lines = stdout.split('\n');
  const latchLine = 'Latch: shields_holding (keep shields down)';
  const intercepting = lines.findIndex((line) => line.startsWith('Intercepting:'));
  const latch = lines.indexOf(latchLine);
  const webbed = lines.findIndex((line) => line.startsWith('Webbed:'));
  const participants = sectionAfter(stdout, 'Participants', 'Boarding');
  const boarding = sectionAfter(stdout, 'Boarding');

  expect(intercepting).toBeGreaterThanOrEqual(0);
  expect(latch).toBeGreaterThan(intercepting);
  expect(webbed).toBeGreaterThan(latch);
  expect(boarding).toContain('closing');
  expect(boarding).toContain('latching');
  expect(boarding).not.toContain('shields_holding');
  expect(boarding).not.toContain('Latch:');
  expect(tableCell(participants, 'Marlowe', 'Stance')).toBe('board');
  expect(tableCell(participants, 'Pirate Skiff', 'Distance')).toBe('0');
});

test('get_battle_status prints known latch statuses and omits unrecognized values', () => {
  const accruing = renderLatchStatus('accruing');
  expect(accruing.split('\n')).toContain('Latch: accruing');
  expect(accruing).not.toContain('keep shields down');
  expect(accruing).not.toContain('close to point-blank');

  expect(renderLatchStatus('out_of_range').split('\n')).toContain('Latch: out_of_range (close to point-blank)');
  expect(renderLatchStatus('  shields_holding  ').split('\n')).toContain('Latch: shields_holding (keep shields down)');

  for (const latchStatus of [
    'OUT_OF_RANGE',
    'out-of-range',
    '',
    '   ',
    null,
    1,
    true,
    { status: 'accruing' },
    ['accruing'],
    'constructor',
    '__proto__',
    'toString',
    'valueOf',
    'hasOwnProperty',
    'toLocaleString',
  ]) {
    expect(renderLatchStatus(latchStatus)).not.toContain('Latch:');
  }

  const omitted = structuredClone(battleStatusLatchStatusFixture);
  delete (omitted.combat_state as Record<string, unknown>).latch_status;
  const omittedStdout = renderBattleStatus(omitted);
  expect(omittedStdout).not.toContain('Latch:');
  expect(omittedStdout).toContain('Combat State:');
});

test('get_battle_status prints combat state when latch status is the only recognized field', () => {
  const stdout = renderBattleStatus({
    battle_id: 'battle-1',
    system_id: 'sol',
    is_participant: true,
    combat_state: { latch_status: 'accruing' },
  });

  expect(stdout).toContain('Combat State:');
  expect(stdout.split('\n')).toContain('Latch: accruing');
  expect(stdout).not.toContain('Can Escape:');
});

test('get_battle_status omits combat state when latch status is unrecognized', () => {
  for (const latchStatus of [
    'nope',
    'constructor',
    '__proto__',
    'toString',
    'valueOf',
    'hasOwnProperty',
    'toLocaleString',
  ]) {
    const stdout = renderBattleStatus({
      battle_id: 'battle-1',
      system_id: 'sol',
      is_participant: true,
      combat_state: { latch_status: latchStatus },
    });

    expect(stdout).toContain('=== Battle ===');
    expect(stdout).toContain('ID: battle-1');
    expect(stdout).not.toContain('Combat State:');
    expect(stdout).not.toContain('Latch:');
  }
});

test('get_battle_status prints latch status nested under battle', () => {
  const clone = structuredClone(battleStatusLatchStatusFixture);
  const stdout = renderBattleStatus({ battle: { ...clone } });

  expect(stdout.split('\n')).toContain('Latch: shields_holding (keep shields down)');
});

test('get_battle_status ignores a synthetic boarding event and still has no Event column', () => {
  const fixture = structuredClone(battleStatusBoardingFixture) as Record<string, unknown>;
  fixture.boarding = [
    {
      ...(battleStatusBoardingFixture.boarding[0] as Record<string, unknown>),
      event: 'plundered',
    },
  ];
  const boarding = renderBattleStatus(fixture).split('=== Boarding ===')[1] ?? '';

  expect(boarding).toContain('board-1');
  expect(boarding).toContain('breach');
  expect(boarding).not.toContain('Event');
  expect(boarding).not.toContain('plundered');
});

test('get_battle_status reads boarding nested on battle and ignores personnel counts', () => {
  const fixture = {
    battle: {
      ...(structuredClone(battleStatusFixture) as Record<string, unknown>),
      boarding: [
        {
          operation_id: 'board-nested',
          phase: 'latch',
          attacker_id: 'player-1',
          target_id: 'pirate-1',
          fit_crew: 4,
          fit_marines: 2,
          injured_crew: 1,
          injured_marines: 0,
        },
      ],
    },
  };
  const stdout = renderBattleStatus(fixture);
  const boarding = stdout.split('=== Boarding ===')[1] ?? '';

  expect(boarding).toContain('board-nested');
  expect(boarding).toContain('latch');
  expect(boarding).not.toContain('Progress');
  expect(boarding).not.toContain('Self-destruct');
  expectNoPersonnelCounts(stdout);
  expect(boarding).not.toContain('4');
  expect(boarding).not.toContain('2');
});

test('get_battle_status omits optional boarding columns when those fields are absent', () => {
  const fixture = structuredClone(battleStatusFixture) as Record<string, unknown>;
  fixture.boarding = [{ operation_id: 'board-lean', phase: 'hold' }];
  const boarding = renderBattleStatus(fixture).split('=== Boarding ===')[1] ?? '';

  expect(boarding).toContain('board-lean');
  expect(boarding).toContain('hold');
  expect(boarding).not.toContain('Progress');
  expect(boarding).not.toContain('Attacker');
  expect(boarding).not.toContain('Target');
  expect(boarding).not.toContain('Self-destruct');
});

function battleParticipants(fixture: Record<string, unknown>): Array<Record<string, unknown>> {
  const participants = fixture.participants as Array<Record<string, unknown>> | undefined;
  if (!participants) throw new Error('Battle status fixture is missing participants.');
  return participants;
}

function participantsHeader(stdout: string): string | undefined {
  return sectionAfter(stdout, 'Participants')
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Name') && line.includes('ID'));
}

test('get_battle_status prints NPC yes/no after Kind and never a Boss column', () => {
  const stdout = renderBattleStatus(structuredClone(battleStatusFixture) as Record<string, unknown>);
  const section = sectionAfter(stdout, 'Participants');
  const header = participantsHeader(stdout);

  expect(header).toBeDefined();
  expect(header).toContain('Kind');
  expect(header).toContain('NPC');
  expect(header).not.toContain('Boss');
  expect(header?.indexOf('Kind') ?? -1).toBeLessThan(header?.indexOf('NPC') ?? -1);
  expect(tableCell(section, 'Marlowe', 'Kind')).toBe('player');
  expect(tableCell(section, 'Marlowe', 'NPC')).toBe('no');
  expect(tableCell(section, 'Pirate Skiff', 'NPC')).toBe('yes');
  expect(tableCell(section, 'Pilot Whale', 'NPC')).toBe('yes');
  expect(tableCell(section, 'Earth Station', 'NPC')).toBe('yes');
  expect(stdout).not.toMatch(/\bfalse\b/);
});

test('get_battle_status prints the participant Faction column from faction_tag', () => {
  const fixture = structuredClone(battleStatusFixture) as Record<string, unknown>;
  const marlowe = battleParticipants(fixture).find((row) => row.player_id === 'player-1');
  if (!marlowe) throw new Error('Marlowe participant is missing.');
  marlowe.faction_tag = 'SMC';
  const section = sectionAfter(renderBattleStatus(fixture), 'Participants');

  expect(tableCell(section, 'Marlowe', 'Faction')).toBe('SMC');
});

test('get_battle_status prints a zero shield percent in the Shield cell', () => {
  const fixture = structuredClone(battleStatusFixture) as Record<string, unknown>;
  const pirate = battleParticipants(fixture).find((row) => row.player_id === 'pirate-1');
  if (!pirate) throw new Error('Pirate participant is missing.');
  pirate.shield_pct = 0;
  const section = sectionAfter(renderBattleStatus(fixture), 'Participants');

  expect(tableCell(section, 'Pirate Skiff', 'Shield')).toBe('0%');
});

test('get_battle_status ignores rogue is_boss on a participant', () => {
  const fixture = structuredClone(battleStatusFixture) as Record<string, unknown>;
  const pirate = battleParticipants(fixture).find((row) => row.player_id === 'pirate-1');
  if (!pirate) throw new Error('Pirate participant is missing.');
  pirate.is_boss = true;
  const stdout = renderBattleStatus(fixture);
  const section = sectionAfter(stdout, 'Participants');
  const header = participantsHeader(stdout);

  expect(header).toContain('NPC');
  expect(header).not.toContain('Boss');
  expect(tableCell(section, 'Pirate Skiff', 'NPC')).toBe('yes');
  expect(tableCell(section, 'Marlowe', 'NPC')).toBe('no');
});

test('get_battle_status omits NPC when every participant lacks is_npc', () => {
  const fixture = structuredClone(battleStatusFixture) as Record<string, unknown>;
  for (const row of battleParticipants(fixture)) delete row.is_npc;
  const header = participantsHeader(renderBattleStatus(fixture));

  expect(header).toContain('Kind');
  expect(header).not.toContain('NPC');
  expect(header).not.toContain('Boss');
});

test('get_battle_status mixed is_npc page blanks omitted rows instead of no', () => {
  const fixture = structuredClone(battleStatusFixture) as Record<string, unknown>;
  for (const row of battleParticipants(fixture)) {
    if (row.player_id === 'pirate-1') row.is_npc = true;
    else delete row.is_npc;
  }
  const stdout = renderBattleStatus(fixture);
  const section = sectionAfter(stdout, 'Participants');
  const header = participantsHeader(stdout);

  expect(header).toContain('NPC');
  expect(tableCell(section, 'Pirate Skiff', 'NPC')).toBe('yes');
  expect(tableCell(section, 'Marlowe', 'NPC')).toBe('');
  expect(tableCell(section, 'Pilot Whale', 'NPC')).toBe('');
  expect(tableCell(section, 'Earth Station', 'NPC')).toBe('');
});

test('get_battle_status prize row shows Kind prize and NPC yes', () => {
  const fixture = structuredClone(battleStatusFixture) as Record<string, unknown>;
  battleParticipants(fixture).push({
    player_id: 'prize-1',
    username: 'Abandoned Skiff',
    side_id: 2,
    kind: 'prize',
    is_npc: true,
    auto_pilot: true,
  });
  const section = sectionAfter(renderBattleStatus(fixture), 'Participants');

  expect(tableCell(section, 'prize-1', 'Kind')).toBe('prize');
  expect(tableCell(section, 'prize-1', 'NPC')).toBe('yes');
});

test('get_battle_status JSON passthrough keeps is_npc false', () => {
  const rendered = renderStructuredResult(
    'get_battle_status',
    structuredClone(battleStatusFixture),
    { ...options, format: 'json' },
    context,
  );
  const parsed = JSON.parse(rendered.stdout.join('\n')) as Record<string, unknown>;
  const participants = parsed.participants as Array<Record<string, unknown>>;

  expect(participants[0]?.is_npc).toBe(false);
  expect(participants[1]?.is_npc).toBe(true);
});

test('get_battle_summary shows Has Station yes when has_station is true', () => {
  const rendered = renderStructuredResult(
    'get_battle_summary',
    structuredClone(battleSummaryFixture),
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Has Station: yes');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_battle_summary shows Has Station no when has_station is false', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  fixture.has_station = false;
  const stdout = renderStructuredResult('get_battle_summary', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Has Station: no');
});

test('get_battle_summary omits Has Station when has_station is absent', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  delete fixture.has_station;
  const stdout = renderStructuredResult('get_battle_summary', fixture, options, context).stdout.join('\n');

  expect(stdout).not.toContain('Has Station:');
});

test('get_battle_summary prints origin id, name, and type when they are non-blank strings', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  fixture.origin_poi = 'sol_belt';
  fixture.origin_poi_name = 'Sol Belt';
  fixture.origin_poi_type = 'asteroid_belt';
  const stdout = renderBattleSummary(fixture);
  const origin = stdout.indexOf('Origin: sol_belt');
  const name = stdout.indexOf('Origin name: Sol Belt');
  const type = stdout.indexOf('Origin type: asteroid_belt');

  expect(origin).toBeGreaterThan(stdout.indexOf('System:'));
  expect(name).toBeGreaterThan(origin);
  expect(type).toBeGreaterThan(name);
  expect(type).toBeLessThan(stdout.indexOf('Status:'));
  expect(stdout).not.toContain('an uncharted location');
});

test('get_battle_summary prints a hidden POI name as sent and omits a missing origin id', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  fixture.origin_poi_name = 'an uncharted location';
  fixture.origin_poi_type = 'gas_cloud';
  const stdout = renderBattleSummary(fixture);

  expect(stdout).toContain('Origin name: an uncharted location');
  expect(stdout).toContain('Origin type: gas_cloud');
  expect(stdout.split('\n').filter((line) => line.startsWith('Origin:'))).toEqual([]);
});

test('get_battle_summary omits origin lines when the keys are absent, blank, or not strings', () => {
  const absent = renderBattleSummary(structuredClone(battleSummaryFixture) as Record<string, unknown>);
  expect(absent).not.toContain('Origin');

  for (const value of ['', '   ', 1, true, null]) {
    const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
    fixture.origin_poi = value;
    fixture.origin_poi_name = value;
    fixture.origin_poi_type = value;
    const stdout = renderBattleSummary(fixture);
    expect(stdout).not.toContain('Origin:');
    expect(stdout).not.toContain('Origin name:');
    expect(stdout).not.toContain('Origin type:');
  }
});

test('get_battle_summary JSON passthrough keeps origin fields', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  fixture.origin_poi = 'sol_belt';
  fixture.origin_poi_name = 'an uncharted location';
  fixture.origin_poi_type = 'asteroid_belt';
  const rendered = renderStructuredResult('get_battle_summary', fixture, { ...options, format: 'json' }, context);
  const parsed = JSON.parse(rendered.stdout.join('\n')) as Record<string, unknown>;

  expect(parsed.origin_poi).toBe('sol_belt');
  expect(parsed.origin_poi_name).toBe('an uncharted location');
  expect(parsed.origin_poi_type).toBe('asteroid_belt');
});

test('get_battle_summary interrupted fixture prints Outcome and omits Winning Side and Destroyed', () => {
  const stdout = renderStructuredResult(
    'get_battle_summary',
    structuredClone(battleSummaryInterruptedFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Outcome: interrupted');
  expect(stdout).not.toContain('Winning Side:');
  expect(stdout).not.toContain('\nDestroyed:');
  expect(stdout).not.toContain('-1');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_battle_summary interrupted JSON passthrough keeps winning_side -1', () => {
  const rendered = renderStructuredResult(
    'get_battle_summary',
    structuredClone(battleSummaryInterruptedFixture),
    { ...options, format: 'json' },
    context,
  );
  const parsed = JSON.parse(rendered.stdout.join('\n')) as Record<string, unknown>;

  expect(parsed.winning_side).toBe(-1);
  expect(parsed.outcome).toBe('interrupted');
  expect(parsed.ships_destroyed).toBe(0);
  expect(parsed).not.toHaveProperty('destroyed_names');
});

test('get_battle_summary omits Winning Side on stalemate winning_side -1', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  fixture.outcome = 'stalemate';
  fixture.winning_side = -1;
  fixture.ships_destroyed = 0;
  delete fixture.destroyed_names;
  const stdout = renderStructuredResult('get_battle_summary', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Outcome: stalemate');
  expect(stdout).not.toContain('Winning Side:');
  expect(stdout).not.toContain('-1');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_battle_summary omits Winning Side when winning_side is -1n', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  fixture.outcome = 'stalemate';
  fixture.winning_side = -1n;
  fixture.ships_destroyed = 0;
  delete fixture.destroyed_names;
  const stdout = renderStructuredResult('get_battle_summary', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Outcome: stalemate');
  expect(stdout).not.toContain('Winning Side:');
  expect(stdout).not.toContain('-1');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_battle_summary still prints Winning Side: 1 on victory', () => {
  const stdout = renderStructuredResult(
    'get_battle_summary',
    structuredClone(battleSummaryFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Winning Side: 1');
});

test('get_battle_summary prints Winning Side: 0', () => {
  const fixture = structuredClone(battleSummaryFixture);
  fixture.winning_side = 0;
  const stdout = renderStructuredResult('get_battle_summary', fixture, options, context).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Winning Side: 0');
});

test("get_battle_summary omits Winning Side when winning_side is the string '-1'", () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  fixture.outcome = 'stalemate';
  fixture.winning_side = '-1';
  const stdout = renderStructuredResult('get_battle_summary', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Outcome: stalemate');
  expect(stdout).not.toContain('Winning Side:');
});

test('get_battle_summary JSON passthrough keeps winning_side -1', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  fixture.outcome = 'stalemate';
  fixture.winning_side = -1;
  const rendered = renderStructuredResult('get_battle_summary', fixture, { ...options, format: 'json' }, context);
  const parsed = JSON.parse(rendered.stdout.join('\n')) as Record<string, unknown>;

  expect(parsed.winning_side).toBe(-1);
  expect(parsed.outcome).toBe('stalemate');
});

test('get_battle_summary omits Winning Side on mutual_destruction with winning_side -1', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  fixture.outcome = 'mutual_destruction';
  fixture.winning_side = -1;
  const stdout = renderStructuredResult('get_battle_summary', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Outcome: mutual_destruction');
  expect(stdout).not.toContain('Winning Side:');
});

test('get_battle_summary omits Winning Side on -1 without fabricating Outcome: stalemate', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  delete fixture.outcome;
  fixture.winning_side = -1;
  const stdout = renderStructuredResult('get_battle_summary', fixture, options, context).stdout.join('\n');

  expect(stdout).not.toContain('Winning Side:');
  expect(stdout).not.toContain('Outcome: stalemate');
});

test('get_battle_summary prints Ships Captured 0 from the default fixture', () => {
  const stdout = renderStructuredResult(
    'get_battle_summary',
    structuredClone(battleSummaryFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Ships Captured: 0');
  expect(stdout).not.toContain('=== Captures ===');
  expectNoPersonnelCounts(stdout);
});

test('get_battle_summary omits Ships Captured when ships_captured is absent', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  delete fixture.ships_captured;
  const stdout = renderStructuredResult('get_battle_summary', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Ships Destroyed:');
  expect(stdout).not.toContain('Ships Captured:');
  expect(stdout).not.toContain('=== Captures ===');
});

test('get_battle_summary prints Captures identities after Ships Captured', () => {
  const stdout = renderStructuredResult(
    'get_battle_summary',
    structuredClone(battleSummaryCapturesFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Ships Captured: 1');
  expect(stdout.indexOf('Ships Captured: 1')).toBeLessThan(stdout.indexOf('=== Captures ==='));
  expect(stdout).toContain('ship-skiff-1');
  expect(stdout).toContain('skiff');
  expect(stdout).toContain('Marlowe (player-1)');
  expect(stdout).toContain('Corsair-7 (pirate-1)');
  expect(stdout).toContain('board-1');
  expect(stdout).not.toContain('Kind');
  expectNoPrizeOrLocation(captureHeader(sectionAfter(stdout, 'Captures', 'Sides')));
  expectNoPersonnelCounts(stdout);
});

test('get_battle_summary Captures prints Prize and Location after Boarding for mixed prize rows', () => {
  const stdout = renderBattleSummary(structuredClone(battleSummaryCapturesPrizeFixture) as Record<string, unknown>);
  const captures = sectionAfter(stdout, 'Captures', 'Sides');
  const header = captureHeader(captures);

  expect(stdout).toContain('Ships Captured: 3');
  expectHeaderColumnsInOrder(header, ['Ship', 'Class', 'Captor', 'Former owner', 'Boarding', 'Prize', 'Location']);
  expect(header).not.toContain('Kind');
  expect(captureCell(captures, 'ship-skiff-1', 'Prize')).toBe('prize-1');
  expect(captureCell(captures, 'ship-skiff-1', 'Location')).toBe('Cloudbank (Sol)');
  expect(captureCell(captures, 'ship-skiff-2', 'Prize')).toBe('prize-2');
  expect(captureCell(captures, 'ship-skiff-2', 'Location')).toBe('Sol');
  expect(captureCell(captures, 'ship-skiff-3', 'Prize')).toBe('');
  expect(captureCell(captures, 'ship-skiff-3', 'Location')).toBe('');
  expect(captures).not.toContain(' at ');
  expect(captures).not.toContain(' in Sol');
  expectNoPersonnelCounts(stdout);
});

test('get_battle_summary Captures omits Location when prize rows have no poi or system', () => {
  const stdout = renderBattleSummary(battleSummaryCapturesClone({ prize_id: 'prize-1' }));
  const captures = sectionAfter(stdout, 'Captures', 'Sides');
  const header = captureHeader(captures);

  expect(header).toContain('Prize');
  expect(header).not.toContain('Location');
  expect(header).not.toContain('Kind');
  expect(captureCell(captures, 'ship-skiff-1', 'Prize')).toBe('prize-1');
});

test('get_battle_summary Captures omits Prize for non-string and whitespace prize_id', () => {
  for (const prize_id of ['   ', 1, true, null]) {
    const stdout = renderBattleSummary(battleSummaryCapturesClone({ prize_id }));
    expectNoPrizeOrLocation(captureHeader(sectionAfter(stdout, 'Captures', 'Sides')));
  }
});

test('get_battle_summary Captures prints Kind after Captor for mixed captor_kind rows', () => {
  const stdout = renderBattleSummary(structuredClone(battleSummaryCapturesKindFixture) as Record<string, unknown>);
  const captures = sectionAfter(stdout, 'Captures', 'Sides');
  const header = captureHeader(captures);

  expect(stdout).toContain('Ships Captured: 4');
  expectCaptorThenKindThenFormerOwner(header);
  expectNoPrizeOrLocation(header);
  expect(captureCell(captures, 'ship-skiff-1', 'Kind')).toBe('player');
  expect(captureCell(captures, 'ship-skiff-2', 'Kind')).toBe('pirate');
  expect(captureCell(captures, 'ship-skiff-3', 'Kind')).toBe('npc');
  expect(captureCell(captures, 'ship-skiff-4', 'Kind')).toBe('');
  expect(captureCell(captures, 'ship-skiff-1', 'Captor')).toBe('Marlowe (player-1)');
  expect(captureCell(captures, 'ship-skiff-2', 'Captor')).toBe('Corsair (pirate-1)');
  expect(captureCell(captures, 'ship-skiff-3', 'Captor')).toBe('Sentinel (npc-1)');
  expect(captureCell(captures, 'ship-skiff-4', 'Captor')).toBe('Marlowe (player-1)');
  expectNoPersonnelCounts(stdout);
});

test('get_battle_summary Captures prints PLAYER as player and unknown herald as-is', () => {
  const playerStdout = renderBattleSummary(battleSummaryCapturesClone({ captor_kind: 'PLAYER' }));
  const playerCaptures = sectionAfter(playerStdout, 'Captures', 'Sides');
  expectCaptorThenKindThenFormerOwner(captureHeader(playerCaptures));
  expect(captureCell(playerCaptures, 'ship-skiff-1', 'Kind')).toBe('player');
  expect(captureCell(playerCaptures, 'ship-skiff-1', 'Captor')).toBe('Marlowe (player-1)');

  const pirateStdout = renderBattleSummary(battleSummaryCapturesClone({ captor_kind: ' Pirate ' }));
  expect(captureCell(sectionAfter(pirateStdout, 'Captures', 'Sides'), 'ship-skiff-1', 'Kind')).toBe('pirate');

  const heraldStdout = renderBattleSummary(battleSummaryCapturesClone({ captor_kind: 'herald' }));
  expect(captureCell(sectionAfter(heraldStdout, 'Captures', 'Sides'), 'ship-skiff-1', 'Kind')).toBe('herald');
});

test('get_battle_summary Captures blanks whitespace and non-string captor_kind cells', () => {
  const fixture = structuredClone(battleSummaryCapturesKindFixture) as Record<string, unknown>;
  const captures = fixture.captures as Array<Record<string, unknown>>;
  captureRow(captures, 0).captor_kind = '   ';
  captureRow(captures, 1).captor_kind = { kind: 'pirate' };
  captureRow(captures, 2).captor_kind = 1;
  captureRow(captures, 3).captor_kind = 'player';
  const stdout = renderBattleSummary(fixture);
  const section = sectionAfter(stdout, 'Captures', 'Sides');
  expectCaptorThenKindThenFormerOwner(captureHeader(section));
  expect(captureCell(section, 'ship-skiff-1', 'Kind')).toBe('');
  expect(captureCell(section, 'ship-skiff-2', 'Kind')).toBe('');
  expect(captureCell(section, 'ship-skiff-3', 'Kind')).toBe('');
  expect(captureCell(section, 'ship-skiff-4', 'Kind')).toBe('player');
});

test('get_battle_summary Captures omits Kind when every row lacks captor_kind', () => {
  const stdout = renderBattleSummary(structuredClone(battleSummaryCapturesFixture) as Record<string, unknown>);
  const header = captureHeader(sectionAfter(stdout, 'Captures', 'Sides'));
  expect(header).toBeDefined();
  expect(header).toContain('Captor');
  expect(header).not.toContain('Kind');
  expectNoPrizeOrLocation(header);
  expectNoPersonnelCounts(stdout);
});

test('get_battle_summary omits empty captures table', () => {
  const fixture = structuredClone(battleSummaryFixture) as Record<string, unknown>;
  fixture.ships_captured = 0;
  fixture.captures = [];
  const stdout = renderStructuredResult('get_battle_summary', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Ships Captured: 0');
  expect(stdout).not.toContain('=== Captures ===');
});

test('get_battle_summary arena uses knockout labels and does not claim ammo restore', () => {
  const stdout = renderBattleSummary(structuredClone(battleSummaryArenaFixture) as Record<string, unknown>);
  expect(stdout).toContain('Category: arena');
  expect(stdout).toContain('Arena match: knockouts restore ships, drones, and personnel');
  expect(stdout).toContain('Ammo, fuel, and consumables stay spent');
  expect(stdout).toContain('Ships Knocked Out: 1');
  expect(stdout).toContain('Knocked out: Kestrel');
  expect(stdout).not.toContain('Ships Destroyed');
  expect(stdout).not.toContain('Destroyed:');
});

test('get_battle_summary hunt uses wildlife labels and does not use knockout copy', () => {
  const stdout = renderBattleSummary(structuredClone(battleSummaryHuntFixture) as Record<string, unknown>);
  expect(stdout).toContain('Category: wildlife');
  expect(stdout).toContain(
    'Wildlife hunt: creatures have hull and armor but no shields; kills drop carcass wrecks. Wildlife never dogpiles. Most creatures flee when badly hurt; some apex never flee.',
  );
  expect(stdout).toContain('Destroyed: 1');
  expect(stdout).toContain('Killed: Pilot Whale');
  expect(stdout).toContain('=== Sides ===');
  expect(stdout).not.toContain('Ships Destroyed');
  expect(stdout).not.toContain('Destroyed: Pilot Whale');
  expect(stdout).not.toContain('Ships Knocked Out');
  expect(stdout).not.toContain('Knocked out');
});

function renderBattleLog(fixture: Record<string, unknown>): string {
  const rendered = renderStructuredResult('get_battle_log', fixture, options, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('=== Response ===');
  return stdout;
}

function leftoverDefenseComponent(): Record<string, unknown> {
  return {
    weapon_instance_id: 'w-leftover',
    weapon_name: 'Ghost Cannon',
    damage_type: 'energy',
    incoming_damage: 400,
    shield_resist_pct: 5,
    after_shield_resist: 380,
    type_resist_pct: 5,
    after_type_resist: 360,
    flat_reduction_pct: 3,
    after_flat_reduction: 350,
    shield_bypass_pct: 0,
    armor_bypass_pct: 0,
    ignore_all_defense: false,
    final_damage: 350,
    shield_damage: 200,
    hull_damage: 150,
  };
}

test('get_battle_log renders shield/hull ticks, defense legend, and attacks without falling back', () => {
  const stdout = renderBattleLog(structuredClone(battleLogFixture) as Record<string, unknown>);

  expect(stdout).toContain('=== Battle Log ===');
  expect(stdout).toContain('=== Ticks ===');
  expect(stdout).toContain('Shield');
  expect(stdout).toContain('Hull');
  expect(stdout).toContain('=== Attacks ===');
  expect(stdout).toContain(
    'Defense: incoming→shield resist→typed resist→flat/adaptive (S# T# F#). S/H = shield/hull. Trailing flags may truncate.',
  );
  expect(stdout).toContain('Pulse Laser kinetic 500→470→455→440 (S6 T3 F3)');
  expect(stdout).toContain('Scatter Cannon chance 12% roll 81');
  expect(stdout).toContain('hit 2/3');
  expect(stdout).toContain('Mining Laser chance 35% roll 61');
  expect(stdout).toContain('Railgun energy 400→380→360→350 (S5 T5 F3)');
  expect(stdout).toContain('Pulse Cannon kinetic 200→190→180→170 (S5 T5 F6)');
});

test('get_battle_log mixed-age tick-1 historical miss prints chance 12% without roll', () => {
  const stdout = renderBattleLog(structuredClone(battleLogFixture) as Record<string, unknown>);
  const ticks = battleLogTicksSection(stdout);
  const attacks = sectionAfter(stdout, 'Attacks');

  expect(ticks).toMatch(/^\s*1\s*\|\s*3\s*\|\s*1\s*\|\s*520\s*\|/m);
  expect(attacks).toContain('Scatter Cannon chance 12% roll 81');
  expect(attacks).toMatch(/^\s*1\s*\|\s*pirate-1\s*\|\s*player-1\s*\|\s*miss\s*\|\s*\|\s*chance 12%\s*$/m);
  expect(attacks).not.toContain('Light Blaster');
});

function battleLogTicksSection(stdout: string): string {
  return stdout.split('=== Ticks ===')[1]?.split('=== Attacks ===')[0] ?? '';
}

function battleLogColumnCell(section: string, rowNeedle: string, column: string): string | undefined {
  const lines = section.split('\n');
  const header = lines.find((line) => line.split('|').some((part) => part.trim() === column));
  const row = lines.find(
    (line) => line.includes('|') && line.includes(rowNeedle) && !line.includes('---') && line !== header,
  );
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

function withBattleEnded(
  fixture: Record<string, unknown>,
  battleEnded: Record<string, unknown>,
): Record<string, unknown> {
  const entries = fixture.entries as Array<Record<string, unknown>>;
  const entry = entries.at(1);
  if (!entry) throw new Error('expected ending battle log entry');
  entry.battle_ended = battleEnded;
  return fixture;
}

test('get_battle_log Ticks Ended prints fixture outcome instead of yes', () => {
  const stdout = renderBattleLog(structuredClone(battleLogFixture) as Record<string, unknown>);
  const ticks = battleLogTicksSection(stdout);

  expect(ticks).toContain('side_1_victory');
  expect(ticks).not.toMatch(/\|\s*yes\s*$/m);
  expect(ticks).not.toContain('| yes');
});

test('get_battle_log Ticks Ended prints stalemate outcome and not winning_side -1', () => {
  const fixture = withBattleEnded(structuredClone(battleLogFixture) as Record<string, unknown>, {
    outcome: 'stalemate',
    winning_side: -1,
  });
  const ticks = battleLogTicksSection(renderBattleLog(fixture));

  expect(ticks).toContain('stalemate');
  expect(ticks).not.toContain('-1');
});

test('get_battle_log Ticks Ended falls back to yes when battle_ended has no outcome', () => {
  const fixture = withBattleEnded(structuredClone(battleLogFixture) as Record<string, unknown>, {
    winning_side: -1,
  });
  const ticks = battleLogTicksSection(renderBattleLog(fixture));

  expect(ticks).toContain('yes');
});

test('get_battle_log Ticks Ended falls back to yes when battle_ended outcome is blank', () => {
  const fixture = withBattleEnded(structuredClone(battleLogFixture) as Record<string, unknown>, {
    outcome: '   ',
  });
  const ticks = battleLogTicksSection(renderBattleLog(fixture));

  expect(ticks).toMatch(/\|\s*yes\s*$/m);
});

test('get_battle_log JSON passthrough keeps nested winning_side -1', () => {
  const fixture = withBattleEnded(structuredClone(battleLogFixture) as Record<string, unknown>, {
    outcome: 'stalemate',
    winning_side: -1,
    total_damage: 8420,
  });
  const rendered = renderStructuredResult('get_battle_log', fixture, { ...options, format: 'json' }, context);
  const parsed = JSON.parse(rendered.stdout.join('\n')) as {
    entries: Array<{ battle_ended?: { winning_side?: unknown; outcome?: unknown } }>;
  };
  const ended = parsed.entries.at(1)?.battle_ended;

  expect(ended?.winning_side).toBe(-1);
  expect(ended?.outcome).toBe('stalemate');
});

test('get_battle_log miss with leftover defense_components stays one miss row', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-miss',
    status: 'completed',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 0,
        attacks: [
          {
            attacker_id: 'pirate-1',
            target_id: 'player-1',
            hit_success: false,
            final_damage: 0,
            shield_damage: 200,
            hull_damage: 150,
            hit_chance: 12,
            hit_roll: 81,
            defense_components: [leftoverDefenseComponent()],
          },
        ],
      },
    ],
  });

  const ticksSection = stdout.split('=== Ticks ===')[1]?.split('=== Attacks ===')[0] ?? '';

  expect(stdout).toContain('miss');
  expect(stdout).toContain('chance 12% roll 81');
  expect(stdout).not.toContain('Ghost Cannon');
  expect(stdout).not.toContain('400→380→360→350');
  expect(stdout).not.toContain('200/150');
  expect(stdout.match(/\| miss \|/g)?.length).toBe(1);
  expect(ticksSection).not.toContain('Shield');
  expect(ticksSection).not.toContain('Hull');
  expect(ticksSection).not.toContain('200');
  expect(ticksSection).not.toContain('150');
});

test('get_battle_log attack-level resist percents skip fabricated stage hops', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-fallback',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 3,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            raw_damage: 900,
            landed_damage: 800,
            final_damage: 420,
            shield_damage: 300,
            hull_damage: 120,
            damage_type: 'kinetic',
            shield_resist_pct: 6,
            type_resist_pct: 3,
            flat_reduction_pct: 3,
          },
        ],
      },
    ],
  });

  expect(stdout).toContain('kinetic (S6 T3 F3)');
  expect(stdout).toContain('300/120');
  expect(stdout).not.toContain('900→');
  expect(stdout).not.toContain('800→');
  expect(stdout).not.toContain('→420');
});

test('get_battle_log live partial volley prints hit N/M, missed-gun rolls, and omits leftover Ghost Cannon', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-partial',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 1,
        snapshots: [
          { player_id: 'player-1', username: 'Ace' },
          { player_id: 'pirate-1', username: 'Raider' },
        ],
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            final_damage: 520,
            shield_damage: 340,
            hull_damage: 180,
            landed_damage: 600,
            hit_chance: 0.65,
            weapons: [
              {
                instance_id: 'w-rail',
                name: 'Railgun',
                damage_type: 'energy',
                hit_chance: 0.65,
                hit_roll: 0.2,
                hit_success: true,
              },
              {
                instance_id: 'w-cannon',
                name: 'Pulse Cannon',
                damage_type: 'kinetic',
                hit_chance: 0.65,
                hit_roll: 0.3,
                hit_success: true,
              },
              {
                instance_id: 'w-mining',
                name: 'Mining Laser',
                damage_type: 'kinetic',
                hit_chance: 0.35,
                hit_roll: 0.61,
              },
            ],
            defense_components: [
              {
                weapon_instance_id: 'w-rail',
                weapon_name: 'Railgun',
                damage_type: 'energy',
                incoming_damage: 400,
                shield_resist_pct: 5,
                after_shield_resist: 380,
                type_resist_pct: 5,
                after_type_resist: 360,
                flat_reduction_pct: 3,
                after_flat_reduction: 350,
                shield_bypass_pct: 0,
                armor_bypass_pct: 0,
                ignore_all_defense: false,
                final_damage: 350,
                shield_damage: 200,
                hull_damage: 150,
              },
              {
                weapon_instance_id: 'w-cannon',
                weapon_name: 'Pulse Cannon',
                damage_type: 'kinetic',
                incoming_damage: 200,
                shield_resist_pct: 5,
                after_shield_resist: 190,
                type_resist_pct: 5,
                after_type_resist: 180,
                flat_reduction_pct: 6,
                after_flat_reduction: 170,
                shield_bypass_pct: 0,
                armor_bypass_pct: 0,
                ignore_all_defense: false,
                final_damage: 170,
                shield_damage: 140,
                hull_damage: 30,
              },
              leftoverDefenseComponent(),
            ],
          },
        ],
      },
    ],
  });

  const ticks = battleLogTicksSection(stdout);
  const attacks = sectionAfter(stdout, 'Attacks', 'Combatants');

  expect(ticks).toMatch(/\|\s*1\s*\|\s*1\s*\|\s*520\s*\|\s*340\s*\|\s*180\s*\|/);
  expect(attacks.match(/hit 2\/3/g)?.length).toBe(3);
  expect(attacks).toContain('Railgun energy 400→380→360→350 (S5 T5 F3)');
  expect(attacks).toContain('Pulse Cannon kinetic 200→190→180→170 (S5 T5 F6)');
  expect(attacks).toContain('Mining Laser chance 35% roll 61');
  expect(attacks).not.toContain('Ghost Cannon');
  expect(attacks).not.toContain('| miss |');
  expect(stdout).not.toContain('600→');
});

test('get_battle_log live full miss prints per-gun chance/roll and omits leftover Ghost Cannon', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-full-miss',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 1,
        snapshots: [
          { player_id: 'player-1', username: 'Ace' },
          { player_id: 'pirate-1', username: 'Raider' },
        ],
        attacks: [
          {
            attacker_id: 'pirate-1',
            target_id: 'player-1',
            hit_success: false,
            final_damage: 0,
            shield_damage: 200,
            hull_damage: 150,
            landed_damage: 0,
            hit_chance: 0.12,
            weapons: [
              {
                instance_id: 'w-scatter',
                name: 'Scatter Cannon',
                damage_type: 'kinetic',
                hit_chance: 0.12,
                hit_roll: 0.81,
              },
              {
                instance_id: 'w-blaster',
                name: 'Light Blaster',
                damage_type: 'kinetic',
                hit_chance: 0.12,
                hit_roll: 0.9,
              },
            ],
            defense_components: [leftoverDefenseComponent()],
          },
        ],
      },
    ],
  });

  const ticks = battleLogTicksSection(stdout);
  const attacks = sectionAfter(stdout, 'Attacks', 'Combatants');

  expect(ticks).toMatch(/\|\s*1\s*\|\s*0\s*\|/);
  expect(ticks).not.toContain('Shield');
  expect(ticks).not.toContain('Hull');
  expect(ticks).not.toContain('200');
  expect(ticks).not.toContain('150');
  expect(attacks.match(/\| miss \|/g)?.length).toBe(2);
  expect(attacks).toContain('Scatter Cannon chance 12% roll 81');
  expect(attacks).toContain('Light Blaster chance 12% roll 90');
  expect(attacks).not.toContain('Ghost Cannon');
  expect(attacks).not.toContain('400→380→360→350');
  expect(attacks).not.toContain('200/150');
});

test('get_battle_log Ticks Hits still counts a volley when every fired weapon omitted hit_success', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-disagree',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 1,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            final_damage: 10,
            shield_damage: 7,
            hull_damage: 3,
            landed_damage: 12,
            weapons: [
              {
                instance_id: 'w-scatter',
                name: 'Scatter Cannon',
                damage_type: 'kinetic',
                hit_chance: 0.12,
                hit_roll: 0.81,
              },
              {
                instance_id: 'w-blaster',
                name: 'Light Blaster',
                damage_type: 'kinetic',
                hit_chance: 0.12,
                hit_roll: 0.9,
              },
            ],
          },
        ],
      },
    ],
  });

  const ticks = battleLogTicksSection(stdout);
  const attacks = sectionAfter(stdout, 'Attacks');

  expect(ticks).toMatch(/\|\s*1\s*\|\s*1\s*\|\s*10\s*\|/);
  expect(attacks.match(/\| miss \|/g)?.length).toBe(2);
  expect(attacks).toContain('Scatter Cannon chance 12% roll 81');
  expect(attacks).toContain('Light Blaster chance 12% roll 90');
  expect(attacks).not.toContain('| hit |');
});

test('get_battle_log uses weapons[0].name when defense_components are absent', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-weapon-name',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 2,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            final_damage: 90,
            shield_damage: 60,
            hull_damage: 30,
            damage_type: 'energy',
            weapons: [{ name: 'Ion Lance', instance_id: 'w-ion' }],
          },
        ],
      },
    ],
  });

  expect(stdout).toContain('Ion Lance energy');
  expect(stdout).toContain('60/30');
});

test('get_battle_log maps snapshot usernames and falls back to id when username is empty', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-names',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 0,
        snapshots: [
          { player_id: 'player-1', username: 'Ace' },
          { player_id: 'pirate-1', username: '' },
        ],
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            final_damage: 10,
            shield_damage: 7,
            hull_damage: 3,
          },
        ],
      },
    ],
  });

  const attacks = sectionAfter(stdout, 'Attacks', 'Combatants');

  expect(attacks).toContain('Ace');
  expect(attacks).toContain('pirate-1');
  expect(attacks).not.toContain('player-1');
});

test('get_battle_log blanks Hit when hit_success is missing', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-no-hit-flag',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 4,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            final_damage: 50,
            shield_damage: 20,
            hull_damage: 30,
            shield_resist_pct: 4,
          },
        ],
      },
    ],
  });

  expect(stdout).toContain('|     |');
  expect(stdout).toContain('20/30');
  expect(stdout).toContain('(S4)');
  expect(stdout).not.toContain('| hit |');
  expect(stdout).not.toContain('| miss |');
});

test('get_battle_log ticks do not double-count mixed-weapon component final_damage', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-mixed',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 1,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            final_damage: 520,
            shield_damage: 340,
            hull_damage: 180,
            defense_components: [
              leftoverDefenseComponent(),
              {
                ...leftoverDefenseComponent(),
                weapon_instance_id: 'w-cannon',
                weapon_name: 'Pulse Cannon',
                damage_type: 'kinetic',
                incoming_damage: 200,
                after_shield_resist: 190,
                after_type_resist: 180,
                after_flat_reduction: 170,
                flat_reduction_pct: 6,
                final_damage: 170,
                shield_damage: 140,
                hull_damage: 30,
              },
            ],
          },
        ],
      },
    ],
  });

  expect(stdout).toMatch(/\|\s*520\s*\|\s*340\s*\|\s*180\s*\|/);
  expect(stdout).not.toContain('1040');
  expect(stdout).toContain('200/150');
  expect(stdout).toContain('140/30');
});

test('get_battle_log keeps Shield/Hull 0 on a full absorb with blank Damage', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-absorb',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 0,
        attacks: [
          {
            attacker_id: 'pirate-1',
            target_id: 'player-1',
            hit_success: true,
            final_damage: 0,
            shield_damage: 0,
            hull_damage: 0,
            defense_components: [
              {
                ...leftoverDefenseComponent(),
                incoming_damage: 100,
                after_shield_resist: 0,
                after_type_resist: 0,
                after_flat_reduction: 0,
                final_damage: 0,
                shield_damage: 0,
                hull_damage: 0,
              },
            ],
          },
        ],
      },
    ],
  });

  expect(stdout).toMatch(/\|\s*1\s*\|\s*1\s*\|\s+\|\s*0\s*\|\s*0\s*\|/);
  expect(stdout).toContain('0/0');
});

test('get_battle_log prints Has More: yes when has_more is true', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-more',
    has_more: true,
  });

  expect(stdout).toContain('Has More: yes');
  expect(stdout).not.toContain('Has More: no');
});

test('get_battle_log prints Private: yes once when any entry sets private true', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-private',
    status: 'completed',
    total_ticks: 2,
    has_more: false,
    entries: [
      { tick: 0, private: true },
      { tick: 1, attacks: [{ attacker_id: 'a', target_id: 'b', hit_success: false }] },
    ],
  });
  const ticks = battleLogTicksSection(stdout);

  expect(stdout).toContain('Private: yes');
  expect(stdout.match(/Private:/g)).toEqual(['Private:']);
  expect(stdout.indexOf('=== Battle Log ===')).toBeLessThan(stdout.indexOf('Private: yes'));
  expect(stdout.indexOf('Has More: no')).toBeLessThan(stdout.indexOf('Private: yes'));
  expect(stdout.indexOf('Private: yes')).toBeLessThan(stdout.indexOf('=== Ticks ==='));
  expect(ticks).toMatch(/^\s*0\s*\|/m);
  expect(ticks).toMatch(/^\s*1\s*\|/m);
  expect(stdout).not.toContain('Private: no');
});

test('get_battle_log omits Private when private is omitted or not true', () => {
  const omitted = renderBattleLog({
    battle_id: 'battle-public',
    status: 'completed',
    total_ticks: 1,
    has_more: false,
    entries: [{ tick: 4 }],
  });
  expect(omitted).not.toContain('Private:');
  expect(battleLogTicksSection(omitted)).toMatch(/^\s*4\s*\|/m);

  for (const privateValue of [false, 'true', 1, null]) {
    const stdout = renderBattleLog({
      battle_id: 'battle-not-private',
      status: 'completed',
      total_ticks: 1,
      has_more: false,
      entries: [{ tick: 5, private: privateValue }],
    });
    expect(stdout).not.toContain('Private:');
    expect(battleLogTicksSection(stdout)).toMatch(/^\s*5\s*\|/m);
  }
});

test('get_battle_log blanks tick Damage when bigint final_damage sits beside a finite final_damage', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-bigint-damage',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 0,
        attacks: [
          {
            attacker_id: 'pirate-1',
            target_id: 'player-1',
            hit_success: true,
            final_damage: 10n,
            shield_damage: 0,
            hull_damage: 0,
          },
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            final_damage: 40,
            shield_damage: 0,
            hull_damage: 0,
          },
        ],
      },
    ],
  });
  const ticks = battleLogTicksSection(stdout);

  expect(ticks).toMatch(/\|\s*2\s*\|\s*2\s*\|\s+\|\s*0\s*\|\s*0\s*\|/);
  expect(ticks).not.toContain('40');
});

test('get_battle_log omits Board Captures Casualties columns without those arrays', () => {
  const stdout = renderBattleLog(structuredClone(battleLogFixture) as Record<string, unknown>);
  const ticks = battleLogTicksSection(stdout);

  expect(ticks).not.toContain('Board');
  expect(ticks).not.toContain('Moves');
  expect(ticks).not.toContain('Captures');
  expect(ticks).not.toContain('Casualties');
  expect(ticks).not.toContain('Mines');
  expect(stdout).not.toContain('=== Mines ===');
  expect(stdout).not.toContain('=== Boarding ===');
  expect(stdout).not.toContain('=== Zone moves ===');
  expect(stdout).not.toContain('=== Captures ===');
  expect(stdout).not.toContain('=== Personnel casualties ===');
});

test('get_battle_log prints zone moves after ticks with retreat_intercepted gloss', () => {
  const stdout = renderBattleLog(structuredClone(battleLogZoneMovesFixture) as Record<string, unknown>);
  const ticks = battleLogTicksSection(stdout);
  const zoneMoves = sectionAfter(stdout, 'Zone moves');

  expect(stdout).not.toContain('=== Attacks ===');
  expect(stdout).not.toContain('=== Boarding ===');
  expect(ticks).toContain('Moves');
  expect(ticks).not.toContain('Board');
  expect(stdout.indexOf('=== Ticks ===')).toBeLessThan(stdout.indexOf('=== Zone moves ==='));
  expect(zoneMoves).toContain('player-1');
  expect(zoneMoves).toContain('outer');
  expect(zoneMoves).toContain('middle');
  expect(zoneMoves).toContain('retreat_intercepted (retreat cancelled by interceptor)');
  expect(zoneMoves).toContain('pirate-1');
  expect(zoneMoves).toContain('pulled_closer');
  expect(zoneMoves).not.toContain('pulled_closer (');
});

test('get_battle_log places Zone moves between Boarding and Captures', () => {
  const fixture = structuredClone(battleLogBoardingFixture) as Record<string, unknown>;
  const entries = fixture.entries as Array<Record<string, unknown>>;
  const firstEntry = entries[0];
  expect(firstEntry).toBeDefined();
  if (!firstEntry) return;
  firstEntry.zone_moves = [
    {
      player_id: 'player-1',
      old_zone: 'outer',
      new_zone: 'middle',
      reason: 'retreat_intercepted',
    },
  ];
  const stdout = renderBattleLog(fixture);
  const ticks = battleLogTicksSection(stdout);

  expect(ticks).toContain('Board');
  expect(ticks).toContain('Moves');
  expect(ticks).toContain('Captures');
  expect(stdout.indexOf('=== Boarding ===')).toBeLessThan(stdout.indexOf('=== Zone moves ==='));
  expect(stdout.indexOf('=== Zone moves ===')).toBeLessThan(stdout.indexOf('=== Captures ==='));
});

test('get_battle_log prints boarding detail tables after ticks when there are no attacks', () => {
  const stdout = renderBattleLog(structuredClone(battleLogBoardingFixture) as Record<string, unknown>);
  const ticks = battleLogTicksSection(stdout);

  expect(stdout).not.toContain('=== Attacks ===');
  expect(ticks).toContain('Board');
  expect(ticks).toContain('Captures');
  expect(ticks).toContain('Casualties');
  expect(stdout.indexOf('=== Ticks ===')).toBeLessThan(stdout.indexOf('=== Boarding ==='));
  expect(stdout.indexOf('=== Boarding ===')).toBeLessThan(stdout.indexOf('=== Captures ==='));
  expect(stdout.indexOf('=== Captures ===')).toBeLessThan(stdout.indexOf('=== Personnel casualties ==='));
  expect(stdout).toContain('board-1');
  expect(stdout).toContain('progress');
  expect(stdout).not.toContain('plundered (cargo taken, hull left)');
  expect(stdout).toContain('breach');
  expect(stdout).toContain('marines_committed');
  expect(stdout).toContain('yes attacker defender');
  expect(stdout).toContain('Marlowe (player-1)');
  expect(stdout).toContain('Corsair-7 (pirate-1)');
  expect(stdout).toContain('applied');
  expect(stdout).not.toContain('converted');
  expect(stdout).toContain('player-1 / ship-marlowe-1');
  expect(stdout).not.toContain('Kind');
  expectNoPrizeOrLocation(captureHeader(sectionAfter(stdout, 'Captures', 'Personnel casualties')));
  expectNoPersonnelCounts(stdout);
});

function boardingLogFixture(event: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    battle_id: 'battle-42',
    status: 'completed',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 3,
        boarding: [{ operation_id: 'board-1', event, phase: 'hold', ...extra }],
      },
    ],
  };
}

test('get_battle_log arena uses KOs and glosses boarding reasons', () => {
  const stdout = renderBattleLog(structuredClone(battleLogArenaFixture) as Record<string, unknown>);
  expect(stdout).toContain('Arena match: knockouts restore ships, drones, and personnel');
  expect(stdout).toContain('Ammo, fuel, and consumables stay spent');
  expect(stdout).toContain('| KOs |');
  expect(stdout).not.toContain('| Kills |');
  const boarding = sectionAfter(stdout, 'Boarding');
  expect(boarding).toContain('closing_stalled (latch made no progress; withdrawn so the battle can end)');
  expect(boarding).toContain('boarding_rejected (attempt refused; see Reason)');
  expect(boarding).not.toContain('...');
});

test('get_battle_log recovered arena summary uses knockout labels', () => {
  const fixture = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  const summary = recoveredSummaryOf(fixture);
  summary.category = 'arena';
  summary.ships_destroyed = 1;
  summary.destroyed_names = ['Kestrel'];
  const stdout = renderBattleLog(fixture);
  const recovered = sectionAfter(stdout, 'Recovered Summary');
  expect(recovered).toContain('Category: arena');
  expect(recovered).toContain('Arena match: knockouts restore ships, drones, and personnel');
  expect(recovered).toContain('Ships Knocked Out: 1');
  expect(recovered).toContain('Knocked out: Kestrel');
  expect(recovered).not.toContain('Ships Destroyed');
});

test('get_battle_log hunt prints the hunt note and keeps Kills', () => {
  const stdout = renderBattleLog(structuredClone(battleLogHuntFixture) as Record<string, unknown>);
  expect(stdout).toContain(
    'Wildlife hunt: creatures have hull and armor but no shields; kills drop carcass wrecks. Wildlife never dogpiles. Most creatures flee when badly hurt; some apex never flee.',
  );
  expect(stdout).toContain('| Kills |');
  expect(stdout).not.toContain('| KOs |');
  expect(stdout).toContain('victory');
  expect(stdout).not.toContain('| Board |');
  expect(stdout).not.toContain('=== Boarding ===');
});

test('get_battle_log recovered hunt summary uses hunt labels', () => {
  // Header also shows the hunt note (unlike the arena recovered clone); assert recovered only.
  const fixture = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  const summary = recoveredSummaryOf(fixture);
  summary.category = 'wildlife';
  summary.ships_destroyed = 1;
  summary.destroyed_names = ['Pilot Whale'];
  const stdout = renderBattleLog(fixture);
  const recovered = sectionAfter(stdout, 'Recovered Summary');
  expect(recovered).toContain('Category: wildlife');
  expect(recovered).toContain(
    'Wildlife hunt: creatures have hull and armor but no shields; kills drop carcass wrecks. Wildlife never dogpiles. Most creatures flee when badly hurt; some apex never flee.',
  );
  expect(recovered).toContain('Destroyed: 1');
  expect(recovered).toContain('Killed: Pilot Whale');
  expect(recovered).not.toContain('Ships Destroyed');
});

test('get_battle_log mixed arena flag and hunt recovered category splits', () => {
  const fixture = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  const entry = (fixture.entries as Array<Record<string, unknown>>)[0];
  if (!entry) throw new Error('expected log entry');
  entry.arena = true;
  recoveredSummaryOf(fixture).category = 'wildlife';
  const stdout = renderBattleLog(fixture);
  const beforeRecovered = stdout.split('=== Recovered Summary ===')[0] ?? '';
  const ticks = battleLogTicksOnly(stdout);
  const recovered = sectionAfter(stdout, 'Recovered Summary');
  expect(beforeRecovered).toContain('Arena match: knockouts restore ships, drones, and personnel');
  expect(beforeRecovered).not.toContain('Wildlife hunt');
  expect(ticks).toContain('| KOs |');
  expect(ticks).not.toContain('| Kills |');
  expect(recovered).toContain('Category: wildlife');
  expect(recovered).toContain('Wildlife hunt:');
  expect(recovered).not.toContain('Arena match');
  expect(recovered).not.toContain('Ships Knocked Out');
});

test('get_battle_log Event glosses plundered without truncating', () => {
  const stdout = renderBattleLog(structuredClone(battleLogPlunderedFixture) as Record<string, unknown>);
  const boarding = sectionAfter(stdout, 'Boarding');

  expect(boarding).toContain('plundered (cargo taken, hull left)');
  expect(boarding).not.toContain('hul...');
  expect(stdout).not.toContain('=== Captures ===');
  expect(stdout).not.toContain('=== Personnel casualties ===');
});

test('get_battle_log Event uses event_type when event is absent', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-42',
    status: 'completed',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 3,
        boarding: [{ operation_id: 'board-1', event_type: 'plundered', phase: 'hold' }],
      },
    ],
  });

  expect(sectionAfter(stdout, 'Boarding')).toContain('plundered (cargo taken, hull left)');
});

test('get_battle_log Event prints target_self_destructed without a gloss', () => {
  const boarding = sectionAfter(renderBattleLog(boardingLogFixture('target_self_destructed')), 'Boarding');

  expect(boarding).toContain('target_self_destructed');
  expect(boarding).not.toContain('(');
});

test('get_battle_log Event prints unknown live tokens as-is', () => {
  const boarding = sectionAfter(renderBattleLog(boardingLogFixture('weird_live_token')), 'Boarding');

  expect(boarding).toContain('weird_live_token');
});

test('get_battle_log boarding reason of 40 characters is not clipped', () => {
  const reason = 'x'.repeat(40);
  expect(reason.length).toBe(40);
  const boarding = sectionAfter(renderBattleLog(boardingLogFixture('progress', { reason })), 'Boarding');

  expect(boarding).toContain(reason);
  expect(boarding).not.toContain('...');
});

test('get_battle_log Captures prints Tick and Kind when a capture has captor_kind', () => {
  const fixture = structuredClone(battleLogBoardingFixture) as Record<string, unknown>;
  const entries = fixture.entries as Array<Record<string, unknown>>;
  const captures = entries[0]?.captures as Array<Record<string, unknown>>;
  captureRow(captures).captor_kind = 'pirate';
  const stdout = renderBattleLog(fixture);
  const section = sectionAfter(stdout, 'Captures', 'Personnel casualties');
  const header = captureHeader(section);

  expect(header).toContain('Tick');
  expectCaptorThenKindThenFormerOwner(header);
  expect(captureCell(section, 'ship-skiff-1', 'Kind')).toBe('pirate');
  expect(captureCell(section, 'ship-skiff-1', 'Captor')).toBe('Marlowe (player-1)');
  expectNoPrizeOrLocation(header);
  expectNoPersonnelCounts(stdout);
});

test('get_battle_log Captures keeps Kind after Captor and Prize after Boarding', () => {
  const fixture = structuredClone(battleLogBoardingFixture) as Record<string, unknown>;
  const entries = fixture.entries as Array<Record<string, unknown>>;
  const captures = entries[0]?.captures as Array<Record<string, unknown>>;
  Object.assign(captureRow(captures), {
    captor_kind: 'pirate',
    prize_id: 'prize-1',
    prize_poi_id: 'sol_cloudbank',
    prize_poi_name: 'Cloudbank',
    prize_system_id: 'sol',
    prize_system_name: 'Sol',
  });
  const stdout = renderBattleLog(fixture);
  const section = sectionAfter(stdout, 'Captures', 'Personnel casualties');
  const header = captureHeader(section);

  expectHeaderColumnsInOrder(header, [
    'Tick',
    'Ship',
    'Class',
    'Captor',
    'Kind',
    'Former owner',
    'Boarding',
    'Prize',
    'Location',
  ]);
  expect(captureCell(section, 'ship-skiff-1', 'Kind')).toBe('pirate');
  expect(captureCell(section, 'ship-skiff-1', 'Prize')).toBe('prize-1');
  expect(captureCell(section, 'ship-skiff-1', 'Location')).toBe('Cloudbank (Sol)');
  expect(section).not.toContain('moving');
  expectNoPersonnelCounts(stdout);
});

test('get_battle_log prints boarding tables after Attacks when both are present', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-board-attacks',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 4,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            final_damage: 50,
            shield_damage: 20,
            hull_damage: 30,
          },
        ],
        boarding: [
          { operation_id: 'board-2', event: 'latch', phase: 'latch', actor_id: 'player-1', target_id: 'pirate-1' },
        ],
        captures: [],
        personnel_casualties: [],
      },
    ],
  });

  expect(stdout.indexOf('=== Attacks ===')).toBeLessThan(stdout.indexOf('=== Boarding ==='));
  expect(stdout).toContain('board-2');
  expect(stdout).toContain('latch');
  const ticks = battleLogTicksSection(stdout);
  expect(ticks).toContain('Board');
  expect(ticks).not.toContain('Captures');
  expect(ticks).not.toContain('Casualties');
  expect(stdout).not.toContain('=== Captures ===');
  expect(stdout).not.toContain('=== Personnel casualties ===');
});

test('get_battle_log prints detonated mines after Attacks without adding their damage', () => {
  const mineDamage = 9007199254740993n;
  const stdout = renderBattleLog({
    battle_id: 'battle-mines',
    status: 'active',
    total_ticks: 4,
    has_more: false,
    entries: [
      {
        tick: 4,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'whale-1',
            hit_success: true,
            final_damage: 40,
            shield_damage: 10,
            hull_damage: 30,
          },
        ],
        snapshots: [
          { player_id: 'player-1', username: 'Marlowe', faction_tag: 'NOFACTION' },
          { player_id: 'whale-1', username: 'Pilot Whale', is_boss: true, faction_tag: 'NOFACTION' },
        ],
        mines: [
          null,
          'skip-me',
          {
            target_id: 'whale-1',
            mine_type: 'scrap_mine',
            damage: 0,
            damage_type: 'kinetic',
            destroyed: true,
            placer: 'hidden-placer',
            poi_id: 'hidden-poi',
          },
          {
            target_id: 'gone-1',
            mine_type: '  spaced_mine  ',
            damage: mineDamage,
            damage_type: '   ',
            destroyed: false,
          },
          {
            target_id: 'player-1',
            mine_type: '',
            damage: 1.5,
            damage_type: 4,
          },
          { placer: 'hidden-placer' },
        ],
        boarding: [
          {
            operation_id: 'board-mine',
            event: 'latch',
            phase: 'latch',
            actor_id: 'player-1',
            target_id: 'whale-1',
          },
        ],
      },
      {
        battle_tick: 8,
        mines: [{ target_id: 'raw-id', mine_type: 'tick_mine', damage: 2, damage_type: ' energy ' }],
      },
      {
        mines: [
          {
            target_id: 'index-id',
            mine_type: 'index_mine',
            damage: 7,
            damage_type: 'thermal',
            destroyed: false,
          },
        ],
      },
      { tick: 11, mines: [] },
      { tick: 12, mines: [null, 1, 'nope'] },
    ],
  });

  const ticks = battleLogTicksSection(stdout);
  const attacks = sectionAfter(stdout, 'Attacks', 'Mines');
  const mines = sectionAfter(stdout, 'Mines', 'Boarding');
  const mineHeaders = mines
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Damage type'))
    ?.split('|')
    .map((part) => part.trim());

  expect(stdout.indexOf('=== Attacks ===')).toBeLessThan(stdout.indexOf('=== Mines ==='));
  expect(stdout.indexOf('=== Mines ===')).toBeLessThan(stdout.indexOf('=== Boarding ==='));
  expect(ticks).toMatch(/Board\s*\|\s*Mines\s*\|\s*Ended/);
  expect(ticks).toMatch(/^\s*4\s*\|\s*1\s*\|\s*1\s*\|\s*40\s*\|/m);
  expect(ticks).not.toContain(mineDamage.toString());
  expect(ticks).not.toContain('1.5');
  expect(battleLogColumnCell(ticks, '4', 'Mines')).toBe('4');
  expect(battleLogColumnCell(ticks, '8', 'Mines')).toBe('1');
  expect(battleLogColumnCell(ticks, '2', 'Mines')).toBe('1');
  expect(battleLogColumnCell(ticks, '11', 'Mines')).toBe('');
  expect(battleLogColumnCell(ticks, '12', 'Mines')).toBe('');
  expect(mineHeaders).toEqual(['Tick', 'Target', 'Type', 'Damage', 'Damage type', 'Destroyed']);
  expect(battleLogColumnCell(mines, 'scrap_mine', 'Tick')).toBe('4');
  expect(battleLogColumnCell(mines, 'scrap_mine', 'Target')).toBe('Boss Pilot Whale');
  expect(battleLogColumnCell(mines, 'scrap_mine', 'Damage')).toBe('0');
  expect(battleLogColumnCell(mines, 'scrap_mine', 'Damage type')).toBe('kinetic');
  expect(battleLogColumnCell(mines, 'scrap_mine', 'Destroyed')).toBe('yes');
  expect(battleLogColumnCell(attacks, 'Boss Pilot Whale', 'To')).toBe('Boss Pilot Whale');
  expect(mines).toContain('  spaced_mine  ');
  expect(battleLogColumnCell(mines, 'spaced_mine', 'Tick')).toBe('4');
  expect(battleLogColumnCell(mines, 'spaced_mine', 'Target')).toBe('gone-1');
  expect(battleLogColumnCell(mines, 'spaced_mine', 'Damage')).toBe(mineDamage.toString());
  expect(battleLogColumnCell(mines, 'spaced_mine', 'Damage type')).toBe('');
  expect(battleLogColumnCell(mines, 'spaced_mine', 'Destroyed')).toBe('no');
  expect(battleLogColumnCell(mines, 'Marlowe', 'Type')).toBe('');
  expect(battleLogColumnCell(mines, 'Marlowe', 'Damage')).toBe('');
  expect(battleLogColumnCell(mines, 'Marlowe', 'Damage type')).toBe('');
  expect(battleLogColumnCell(mines, 'Marlowe', 'Destroyed')).toBe('');
  expect(battleLogColumnCell(mines, 'tick_mine', 'Tick')).toBe('8');
  expect(battleLogColumnCell(mines, 'tick_mine', 'Target')).toBe('raw-id');
  expect(mines).toContain(' energy ');
  expect(battleLogColumnCell(mines, 'tick_mine', 'Destroyed')).toBe('');
  expect(battleLogColumnCell(mines, 'index_mine', 'Tick')).toBe('2');
  expect(battleLogColumnCell(mines, 'index_mine', 'Target')).toBe('index-id');
  expect(battleLogColumnCell(mines, 'index_mine', 'Damage')).toBe('7');
  expect(battleLogColumnCell(mines, 'index_mine', 'Damage type')).toBe('thermal');
  expect(battleLogColumnCell(mines, 'index_mine', 'Destroyed')).toBe('no');
  expect(mines.indexOf('scrap_mine')).toBeLessThan(mines.indexOf('spaced_mine'));
  expect(mines.indexOf('spaced_mine')).toBeLessThan(mines.indexOf('tick_mine'));
  expect(mines.indexOf('tick_mine')).toBeLessThan(mines.indexOf('index_mine'));
  expect(attacks).not.toContain('scrap_mine');
  expect(attacks).not.toContain(mineDamage.toString());
  expect(mines).not.toContain('hidden-placer');
  expect(mines).not.toContain('hidden-poi');
  expect(mines).not.toContain('NOFACTION');
  expect(mines).not.toContain('skip-me');
  expect(mines).not.toContain('Placer');
  expect(mines).not.toContain('Faction');
  expect(mines).not.toContain('station');
  expect(mines).not.toContain('gate');
  expect(stdout).not.toContain('hidden-placer');
  expect(stdout).not.toContain('1.5');
});

test('get_battle_log prints a Mines table when the tick has no attacks', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-mines-only',
    entries: [
      {
        tick: 3,
        mines: [
          {
            target_id: 'pirate-1',
            mine_type: 'foam_mine',
            damage: 80,
            damage_type: 'explosive',
            destroyed: true,
          },
        ],
      },
    ],
  });
  const ticks = stdout.split('=== Ticks ===')[1]?.split('===')[0] ?? '';
  const mines = sectionAfter(stdout, 'Mines');

  expect(stdout).not.toContain('=== Attacks ===');
  expect(stdout.indexOf('=== Ticks ===')).toBeLessThan(stdout.indexOf('=== Mines ==='));
  expect(ticks).toContain('Mines');
  expect(ticks).not.toContain('80');
  expect(battleLogColumnCell(ticks, '3', 'Damage')).toBe('');
  expect(battleLogColumnCell(ticks, '3', 'Mines')).toBe('1');
  expect(battleLogColumnCell(mines, 'foam_mine', 'Target')).toBe('pirate-1');
  expect(battleLogColumnCell(mines, 'foam_mine', 'Damage')).toBe('80');
  expect(battleLogColumnCell(mines, 'foam_mine', 'Destroyed')).toBe('yes');
});

test('get_battle_log omits Mines when no mine object detonated', () => {
  for (const mines of [undefined, [], [null, 'nope', 4]] as const) {
    const entry: Record<string, unknown> = { tick: 1 };
    if (mines !== undefined) entry.mines = mines;
    const stdout = renderBattleLog({
      battle_id: 'battle-no-mines',
      entries: [entry, { tick: 2, mines: [] }],
    });
    const ticks = stdout.split('=== Ticks ===')[1]?.split('===')[0] ?? '';
    expect(ticks).not.toContain('Mines');
    expect(stdout).not.toContain('=== Mines ===');
  }
});

test('get_battle_log prints station gun status without inventing one', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-guns',
    status: 'active',
    total_ticks: 3,
    has_more: false,
    entries: [
      {
        tick: 4,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'station-1',
            hit_success: true,
            final_damage: 40,
            shield_damage: 10,
            hull_damage: 30,
          },
        ],
        snapshots: [
          {
            player_id: 'station-1',
            username: '  Fort Alpha  ',
            is_boss: true,
            modules: [
              null,
              'skip-me',
              { name: 'Pulse Laser', category: 'weapon', cooldown: 2, current_ammo: 44 },
              { name: '  Flak  ', category: 'weapon', status: 'ready', cooldown: 4, current_ammo: 3 },
              { name: 'Beam', status: 'out_of_reach' },
              { name: 'Empty Rack', status: 'no_ammo' },
              { status: 'unmaintained', category: 'weapon' },
              { name: 'Cracked', status: 'damaged' },
              { name: 7, status: 'offline' },
              { name: 'Spaced', status: ' ready ' },
              { name: 'Blank', status: '   ' },
              { name: 'BoolGun', status: true },
              { name: 'Missing' },
            ],
          },
          {
            player_id: 'base-9',
            username: '   ',
            modules: [{ name: 'Lance', status: 'damaged' }],
          },
          {
            username: '',
            player_id: 'id-only',
            modules: [{ name: 'Rail', status: 'no_ammo' }],
          },
          {
            username: ' ',
            player_id: 0,
            modules: [{ name: 'Zero Gun', status: 'offline' }],
          },
        ],
        mines: [{ target_id: 'station-1', mine_type: 'scrap_mine', damage: 1, destroyed: false }],
        boarding: [
          {
            operation_id: 'board-gun',
            event: 'latch',
            phase: 'latch',
            actor_id: 'player-1',
            target_id: 'station-1',
          },
        ],
      },
      {
        battle_tick: 8,
        snapshots: [{ player_id: 'tick-station', modules: [{ name: 'Late Gun', status: 'offline' }] }],
      },
      {
        snapshots: [
          {
            username: 'Index Fort',
            player_id: 'index-station',
            modules: [{ name: 'Index Gun', status: 'ready' }],
          },
        ],
      },
    ],
  });

  const ticks = battleLogTicksSection(stdout);
  const guns = sectionAfter(stdout, 'Guns', 'Boarding');
  const gunHeaders = guns
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Status'))
    ?.split('|')
    .map((part) => part.trim());
  const combatants = sectionAfter(stdout, 'Combatants');

  expect(stdout.indexOf('=== Attacks ===')).toBeLessThan(stdout.indexOf('=== Mines ==='));
  expect(stdout.indexOf('=== Mines ===')).toBeLessThan(stdout.indexOf('=== Guns ==='));
  expect(stdout.indexOf('=== Guns ===')).toBeLessThan(stdout.indexOf('=== Boarding ==='));
  expect(ticks).not.toContain('Guns');
  expect(gunHeaders).toEqual(['Tick', 'Station', 'Gun', 'Status']);
  expect(guns).toContain('|   Fort Alpha  ');
  expect(guns).toContain('|   Flak  ');
  expect(guns).toContain('|  ready');
  expect(battleLogColumnCell(guns, 'Flak', 'Tick')).toBe('4');
  expect(battleLogColumnCell(guns, 'Flak', 'Station')).toBe('Fort Alpha');
  expect(battleLogColumnCell(guns, 'Flak', 'Status')).toBe('ready');
  expect(battleLogColumnCell(guns, 'Beam', 'Status')).toBe('out_of_reach');
  expect(battleLogColumnCell(guns, 'Empty Rack', 'Status')).toBe('no_ammo');
  expect(battleLogColumnCell(guns, 'unmaintained', 'Gun')).toBe('');
  expect(battleLogColumnCell(guns, 'unmaintained', 'Status')).toBe('unmaintained');
  expect(battleLogColumnCell(guns, 'Cracked', 'Status')).toBe('damaged');
  expect(battleLogColumnCell(guns, 'Spaced', 'Status')).toBe('ready');
  expect(battleLogColumnCell(guns, 'Lance', 'Station')).toBe('base-9');
  expect(battleLogColumnCell(guns, 'Rail', 'Station')).toBe('id-only');
  expect(battleLogColumnCell(guns, 'Zero Gun', 'Station')).toBe('0');
  expect(battleLogColumnCell(guns, 'Zero Gun', 'Status')).toBe('offline');
  expect(battleLogColumnCell(guns, 'Late Gun', 'Tick')).toBe('8');
  expect(battleLogColumnCell(guns, 'Late Gun', 'Station')).toBe('tick-station');
  expect(battleLogColumnCell(guns, 'Index Gun', 'Tick')).toBe('2');
  expect(battleLogColumnCell(guns, 'Index Gun', 'Station')).toBe('Index Fort');
  expect(guns.indexOf('Flak')).toBeLessThan(guns.indexOf('Beam'));
  expect(guns.indexOf('Beam')).toBeLessThan(guns.indexOf('Empty Rack'));
  expect(guns.indexOf('Empty Rack')).toBeLessThan(guns.indexOf('unmaintained'));
  expect(guns.indexOf('Cracked')).toBeLessThan(guns.indexOf('Spaced'));
  expect(guns.indexOf('Spaced')).toBeLessThan(guns.indexOf('Lance'));
  expect(guns.indexOf('Lance')).toBeLessThan(guns.indexOf('Rail'));
  expect(guns.indexOf('Rail')).toBeLessThan(guns.indexOf('Zero Gun'));
  expect(guns.indexOf('Zero Gun')).toBeLessThan(guns.indexOf('Late Gun'));
  expect(guns.indexOf('Late Gun')).toBeLessThan(guns.indexOf('Index Gun'));
  expect(guns).not.toContain('station-1');
  expect(guns).not.toContain('Boss');
  expect(guns).not.toContain('Pulse Laser');
  expect(guns).not.toContain('Blank');
  expect(guns).not.toContain('BoolGun');
  expect(guns).not.toContain('Missing');
  expect(guns).not.toContain('44');
  expect(guns).not.toContain('weapon');
  expect(guns).not.toContain('cooldown');
  expect(guns).not.toContain('cannot reach');
  expect(guns).not.toContain('loaded and working');
  expect(combatants).not.toContain('Flak');
  expect(combatants).not.toContain('ready');
});

test('get_battle_log omits Guns when no module sends status', () => {
  const snapshots = [
    undefined,
    [],
    [null, 'nope'],
    [{ player_id: 'station-1', username: 'Fort', modules: [] }],
    [{ player_id: 'station-1', username: 'Fort' }],
    [
      {
        player_id: 'station-1',
        username: 'Fort',
        modules: [null, 'x', { name: 'Pulse Laser', category: 'weapon', cooldown: 3 }],
      },
    ],
    [
      {
        player_id: 'station-1',
        username: 'Fort',
        modules: [
          { name: 'Blank', status: '' },
          { name: 'Spaces', status: '   ' },
          { name: 'BoolGun', status: false },
        ],
      },
    ],
  ];
  for (const snapshotList of snapshots) {
    const entry: Record<string, unknown> = { tick: 1 };
    if (snapshotList !== undefined) entry.snapshots = snapshotList;
    const stdout = renderBattleLog({
      battle_id: 'battle-no-guns',
      entries: [entry, { tick: 2, snapshots: [] }],
    });
    expect(stdout).not.toContain('=== Guns ===');
    expect(stdout).not.toContain('out_of_reach');
    expect(stdout).not.toContain('Pulse Laser');
  }
});

test('get_battle_log prints artillery shells after Guns without adding their damage', () => {
  const shellDamage = 9007199254740993n;
  const stdout = renderBattleLog({
    battle_id: 'battle-artillery',
    status: 'active',
    total_ticks: 5,
    has_more: false,
    entries: [
      {
        tick: 4,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'whale-1',
            hit_success: true,
            final_damage: 40,
            shield_damage: 10,
            hull_damage: 30,
          },
        ],
        snapshots: [
          { player_id: 'whale-1', username: 'Pilot Whale', is_boss: true, faction_tag: 'NOFACTION' },
          {
            player_id: 'station-1',
            username: 'Fort Alpha',
            modules: [{ name: 'Flak', status: 'ready' }],
          },
        ],
        mines: [{ target_id: 'whale-1', mine_type: 'scrap_mine', damage: 1, destroyed: false }],
        kills: [{ victim_id: 'whale-1', killer_username: 'Marlowe' }],
        boarding: [
          {
            operation_id: 'board-shell',
            event: 'latch',
            phase: 'latch',
            actor_id: 'player-1',
            target_id: 'whale-1',
          },
        ],
        artillery: [
          null,
          'skip-me',
          {
            station_id: 'station-hidden',
            station_name: '  Fort Alpha  ',
            battery: '  Heavy Battery  ',
            target_id: 'whale-1',
            damage: 0,
            damage_type: 'kinetic',
            hit: true,
            destroyed: true,
            poi_id: 'hidden-poi',
          },
          {
            station_id: 'base-9',
            station_name: '   ',
            battery: 'Light Battery',
            target_id: 'gone-1',
            damage: shellDamage,
            damage_type: '   ',
            destroyed: false,
          },
          {
            station_id: 'id-only',
            battery: '',
            target_id: 'player-1',
            damage: 1.5,
            damage_type: 4,
            hit: false,
          },
          {
            station_id: 0,
            battery: 9,
            target_id: 3,
            damage: 'not-a-number',
            damage_type: 'thermal',
            hit: 'true',
            destroyed: 1,
          },
          {
            station_name: 'Bare Fort',
            battery: 'Bare Battery',
            target_id: 'bare-shell',
            damage: Number.POSITIVE_INFINITY,
          },
        ],
      },
      {
        battle_tick: 8,
        artillery: [
          {
            station_name: 'Late Fort',
            station_id: 'late-hidden',
            battery: 'Late Battery',
            target_id: 'late-target',
            damage: -0,
            damage_type: ' energy ',
            hit: true,
          },
        ],
      },
      {
        artillery: [
          {
            station_id: 'index-fort',
            battery: 'Index Battery',
            target_id: 'index-target',
            damage: 7,
            damage_type: 'thermal',
            hit: false,
            destroyed: false,
          },
        ],
      },
      { tick: 11, artillery: [] },
      { tick: 12, artillery: [null, 1, 'nope'] },
    ],
  });

  const ticks = battleLogTicksSection(stdout);
  const attacks = sectionAfter(stdout, 'Attacks', 'Mines');
  const artillery = sectionAfter(stdout, 'Artillery', 'Kills');
  const artilleryHeaders = artillery
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Damage type'))
    ?.split('|')
    .map((part) => part.trim());

  expect(stdout.indexOf('=== Guns ===')).toBeLessThan(stdout.indexOf('=== Artillery ==='));
  expect(stdout.indexOf('=== Artillery ===')).toBeLessThan(stdout.indexOf('=== Kills ==='));
  expect(stdout.indexOf('=== Kills ===')).toBeLessThan(stdout.indexOf('=== Boarding ==='));
  expect(ticks).toMatch(/Mines\s*\|\s*Artillery\s*\|\s*Ended/);
  expect(battleLogColumnCell(ticks, '4', 'Damage')).toBe('40');
  expect(battleLogColumnCell(ticks, '4', 'Artillery')).toBe('5');
  expect(battleLogColumnCell(ticks, '8', 'Artillery')).toBe('1');
  expect(battleLogColumnCell(ticks, '2', 'Artillery')).toBe('1');
  expect(battleLogColumnCell(ticks, '11', 'Artillery')).toBe('');
  expect(battleLogColumnCell(ticks, '12', 'Artillery')).toBe('');
  expect(ticks).not.toContain(shellDamage.toString());
  expect(ticks).not.toContain('1.5');
  expect(artilleryHeaders).toEqual([
    'Tick',
    'Station',
    'Battery',
    'Target',
    'Damage',
    'Damage type',
    'Hit',
    'Destroyed',
  ]);
  expect(artillery).toContain('|   Fort Alpha  ');
  expect(artillery).toContain('|   Heavy Battery  ');
  expect(battleLogColumnCell(artillery, 'Heavy Battery', 'Tick')).toBe('4');
  expect(battleLogColumnCell(artillery, 'Heavy Battery', 'Station')).toBe('Fort Alpha');
  expect(battleLogColumnCell(artillery, 'Heavy Battery', 'Target')).toBe('whale-1');
  expect(battleLogColumnCell(artillery, 'Heavy Battery', 'Damage')).toBe('0');
  expect(battleLogColumnCell(artillery, 'Heavy Battery', 'Damage type')).toBe('kinetic');
  expect(battleLogColumnCell(artillery, 'Heavy Battery', 'Hit')).toBe('yes');
  expect(battleLogColumnCell(artillery, 'Heavy Battery', 'Destroyed')).toBe('yes');
  expect(battleLogColumnCell(artillery, 'Light Battery', 'Station')).toBe('base-9');
  expect(battleLogColumnCell(artillery, 'Light Battery', 'Target')).toBe('gone-1');
  expect(battleLogColumnCell(artillery, 'Light Battery', 'Damage')).toBe(shellDamage.toString());
  expect(battleLogColumnCell(artillery, 'Light Battery', 'Damage type')).toBe('');
  expect(battleLogColumnCell(artillery, 'Light Battery', 'Hit')).toBe('');
  expect(battleLogColumnCell(artillery, 'Light Battery', 'Destroyed')).toBe('no');
  expect(battleLogColumnCell(artillery, 'player-1', 'Battery')).toBe('');
  expect(battleLogColumnCell(artillery, 'player-1', 'Station')).toBe('id-only');
  expect(battleLogColumnCell(artillery, 'player-1', 'Damage')).toBe('1.5');
  expect(battleLogColumnCell(artillery, 'player-1', 'Damage type')).toBe('');
  expect(battleLogColumnCell(artillery, 'player-1', 'Hit')).toBe('no');
  expect(battleLogColumnCell(artillery, 'player-1', 'Destroyed')).toBe('');
  expect(battleLogColumnCell(artillery, 'thermal', 'Station')).toBe('');
  expect(battleLogColumnCell(artillery, 'thermal', 'Battery')).toBe('');
  expect(battleLogColumnCell(artillery, 'thermal', 'Target')).toBe('');
  expect(battleLogColumnCell(artillery, 'thermal', 'Damage')).toBe('');
  expect(battleLogColumnCell(artillery, 'thermal', 'Hit')).toBe('');
  expect(battleLogColumnCell(artillery, 'thermal', 'Destroyed')).toBe('');
  expect(battleLogColumnCell(artillery, 'Bare Battery', 'Station')).toBe('Bare Fort');
  expect(battleLogColumnCell(artillery, 'Bare Battery', 'Target')).toBe('bare-shell');
  expect(battleLogColumnCell(artillery, 'Bare Battery', 'Damage')).toBe('');
  expect(battleLogColumnCell(artillery, 'Bare Battery', 'Hit')).toBe('');
  expect(battleLogColumnCell(artillery, 'Bare Battery', 'Destroyed')).toBe('');
  expect(battleLogColumnCell(artillery, 'Late Battery', 'Tick')).toBe('8');
  expect(battleLogColumnCell(artillery, 'Late Battery', 'Station')).toBe('Late Fort');
  expect(battleLogColumnCell(artillery, 'Late Battery', 'Damage')).toBe('0');
  expect(artillery).toContain(' energy ');
  expect(battleLogColumnCell(artillery, 'Late Battery', 'Hit')).toBe('yes');
  expect(battleLogColumnCell(artillery, 'Late Battery', 'Destroyed')).toBe('');
  expect(battleLogColumnCell(artillery, 'Index Battery', 'Tick')).toBe('2');
  expect(battleLogColumnCell(artillery, 'Index Battery', 'Station')).toBe('index-fort');
  expect(battleLogColumnCell(artillery, 'Index Battery', 'Target')).toBe('index-target');
  expect(battleLogColumnCell(artillery, 'Index Battery', 'Damage')).toBe('7');
  expect(battleLogColumnCell(artillery, 'Index Battery', 'Hit')).toBe('no');
  expect(battleLogColumnCell(artillery, 'Index Battery', 'Destroyed')).toBe('no');
  expect(artillery.indexOf('Heavy Battery')).toBeLessThan(artillery.indexOf('Light Battery'));
  expect(artillery.indexOf('Light Battery')).toBeLessThan(artillery.indexOf('player-1'));
  expect(artillery.indexOf('player-1')).toBeLessThan(artillery.indexOf('Bare Battery'));
  expect(artillery.indexOf('Bare Battery')).toBeLessThan(artillery.indexOf('Late Battery'));
  expect(artillery.indexOf('Late Battery')).toBeLessThan(artillery.indexOf('Index Battery'));
  expect(attacks).not.toContain(shellDamage.toString());
  expect(attacks).not.toContain('Heavy Battery');
  expect(artillery).not.toContain('Pilot Whale');
  expect(artillery).not.toContain('Boss');
  expect(artillery).not.toContain('station-hidden');
  expect(artillery).not.toContain('late-hidden');
  expect(artillery).not.toContain('skip-me');
  expect(artillery).not.toContain('hidden-poi');
  expect(artillery).not.toContain('miss');
  expect(artillery).not.toContain('not-a-number');
  expect(artillery).not.toContain('Infinity');
  expect(artillery).not.toContain('NOFACTION');
});

test('get_battle_log prints an Artillery table when the tick has no attacks', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-artillery-only',
    entries: [
      {
        tick: 3,
        artillery: [
          {
            station_id: 'fort-1',
            station_name: 'Fort One',
            battery: 'Bombardment Battery',
            target_id: 'pirate-1',
            damage: 80,
            damage_type: 'explosive',
            hit: true,
            destroyed: true,
          },
        ],
      },
    ],
  });
  const ticks = stdout.split('=== Ticks ===')[1]?.split('===')[0] ?? '';
  const artillery = sectionAfter(stdout, 'Artillery');

  expect(stdout).not.toContain('=== Attacks ===');
  expect(stdout).not.toContain('=== Guns ===');
  expect(stdout.indexOf('=== Ticks ===')).toBeLessThan(stdout.indexOf('=== Artillery ==='));
  expect(ticks).toContain('Artillery');
  expect(ticks).not.toContain('80');
  expect(battleLogColumnCell(ticks, '3', 'Damage')).toBe('');
  expect(battleLogColumnCell(ticks, '3', 'Artillery')).toBe('1');
  expect(battleLogColumnCell(artillery, 'Bombardment Battery', 'Target')).toBe('pirate-1');
  expect(battleLogColumnCell(artillery, 'Bombardment Battery', 'Damage')).toBe('80');
  expect(battleLogColumnCell(artillery, 'Bombardment Battery', 'Hit')).toBe('yes');
  expect(battleLogColumnCell(artillery, 'Bombardment Battery', 'Destroyed')).toBe('yes');
  expect(artillery).not.toContain('miss');
});

test('get_battle_log omits Artillery when no shell object was fired', () => {
  for (const artillery of [undefined, [], [null, 'nope', 4]] as const) {
    const entry: Record<string, unknown> = { tick: 1 };
    if (artillery !== undefined) entry.artillery = artillery;
    const stdout = renderBattleLog({
      battle_id: 'battle-no-artillery',
      entries: [entry, { tick: 2, artillery: [] }],
    });
    const ticks = stdout.split('=== Ticks ===')[1]?.split('===')[0] ?? '';
    expect(ticks).not.toContain('Artillery');
    expect(stdout).not.toContain('=== Artillery ===');
    expect(stdout).not.toContain('miss');
  }
});

test('get_battle_log prints kill objects and leaves a blank killer blank', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-kills',
    status: 'active',
    total_ticks: 4,
    has_more: false,
    entries: [
      {
        tick: 4,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'whale-1',
            hit_success: true,
            final_damage: 40,
            shield_damage: 10,
            hull_damage: 30,
          },
        ],
        snapshots: [
          { player_id: 'hidden-placer', username: 'Visible Pilot', faction_tag: 'NOFACTION' },
          { player_id: 'whale-1', username: 'Pilot Whale', is_boss: true, faction_tag: 'NOFACTION' },
        ],
        kills: [
          null,
          'skip-me',
          {
            victim_id: 'whale-1',
            victim_username: '',
            killer_id: 'hidden-placer',
            killer_username: '',
          },
          {
            victim_id: 'gone-1',
            victim_username: '   ',
            killer_id: 'hidden-placer',
            killer_username: '   ',
          },
          {
            victim_id: 'id-only',
            killer_id: 'hidden-placer',
            killer_username: 'destroyed by a mine',
          },
          {
            victim_username: '  spaced victim  ',
            victim_id: 'not-used',
            killer_username: '  spaced killer  ',
            killer_id: 'hidden-placer',
          },
          { victim_id: 7, killer_id: 'hidden-placer', killer_username: 4 },
        ],
        mines: [{ target_id: 'whale-1', mine_type: 'scrap_mine', damage: 1, destroyed: false }],
        boarding: [
          {
            operation_id: 'board-kill',
            event: 'latch',
            phase: 'latch',
            actor_id: 'player-1',
            target_id: 'whale-1',
          },
        ],
      },
      {
        battle_tick: 8,
        kills: [{ victim_id: 'raw-id', killer_username: 'Raider' }],
      },
      {
        kills: [{ victim_username: 'Index Pilot', victim_id: 'index-id', killer_username: 'Index Killer' }],
      },
      { tick: 11, kills: [] },
      { tick: 12, kills: [null, 1, 'nope'] },
    ],
  });

  const ticks = battleLogTicksSection(stdout);
  const kills = sectionAfter(stdout, 'Kills', 'Boarding');
  const killHeaders = kills
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Victim'))
    ?.split('|')
    .map((part) => part.trim());

  expect(stdout.indexOf('=== Guns ===')).toBe(-1);
  expect(stdout.indexOf('=== Mines ===')).toBeLessThan(stdout.indexOf('=== Kills ==='));
  expect(stdout.indexOf('=== Kills ===')).toBeLessThan(stdout.indexOf('=== Boarding ==='));
  expect(ticks).toMatch(/Mines\s*\|\s*Ended/);
  expect(battleLogColumnCell(ticks, '4', 'Kills')).toBe('7');
  expect(battleLogColumnCell(ticks, '8', 'Kills')).toBe('1');
  expect(battleLogColumnCell(ticks, '2', 'Kills')).toBe('1');
  expect(battleLogColumnCell(ticks, '11', 'Kills')).toBe('');
  expect(battleLogColumnCell(ticks, '12', 'Kills')).toBe('3');
  expect(killHeaders).toEqual(['Tick', 'Victim', 'Killer']);
  expect(kills).not.toContain('Cause');
  expect(battleLogColumnCell(kills, 'whale-1', 'Tick')).toBe('4');
  expect(battleLogColumnCell(kills, 'whale-1', 'Victim')).toBe('whale-1');
  expect(battleLogColumnCell(kills, 'whale-1', 'Killer')).toBe('');
  expect(battleLogColumnCell(kills, 'gone-1', 'Victim')).toBe('gone-1');
  expect(battleLogColumnCell(kills, 'gone-1', 'Killer')).toBe('');
  expect(battleLogColumnCell(kills, 'id-only', 'Victim')).toBe('id-only');
  expect(battleLogColumnCell(kills, 'id-only', 'Killer')).toBe('destroyed by a mine');
  expect(kills).toContain('  spaced victim  ');
  expect(kills).toContain('  spaced killer  ');
  expect(battleLogColumnCell(kills, 'spaced victim', 'Victim')).toBe('spaced victim');
  expect(battleLogColumnCell(kills, 'spaced victim', 'Killer')).toBe('spaced killer');
  expect(kills).not.toContain('not-used');
  expect(battleLogColumnCell(kills, 'raw-id', 'Tick')).toBe('8');
  expect(battleLogColumnCell(kills, 'raw-id', 'Killer')).toBe('Raider');
  expect(battleLogColumnCell(kills, 'Index Pilot', 'Tick')).toBe('2');
  expect(battleLogColumnCell(kills, 'Index Pilot', 'Killer')).toBe('Index Killer');
  expect(kills).not.toContain('index-id');
  expect(kills.indexOf('whale-1')).toBeLessThan(kills.indexOf('gone-1'));
  expect(kills.indexOf('gone-1')).toBeLessThan(kills.indexOf('id-only'));
  expect(kills.indexOf('id-only')).toBeLessThan(kills.indexOf('spaced victim'));
  expect(kills.indexOf('spaced victim')).toBeLessThan(kills.indexOf('raw-id'));
  expect(kills.indexOf('raw-id')).toBeLessThan(kills.indexOf('Index Pilot'));
  expect(kills).not.toContain('hidden-placer');
  expect(kills).not.toContain('Visible Pilot');
  expect(kills).not.toContain('unknown');
  expect(kills).not.toContain('Boss');
  expect(kills).not.toContain('skip-me');
  expect(kills).not.toContain('NOFACTION');
  expect(kills).not.toContain('7');
});

test('get_battle_log adds Cause only when a kill sends a non-blank cause string', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-kill-cause',
    entries: [
      {
        tick: 3,
        kills: [
          { victim_id: 'pirate-1', killer_username: 'Raider', cause: 'hazard' },
          { victim_id: 'pirate-2', killer_username: '', cause: '   ' },
          { victim_id: 'pirate-3', cause: '  not_an_enum  ' },
          { victim_id: 'pirate-4', cause: 4 },
          { victim_username: 'Blank Cause' },
        ],
      },
    ],
  });
  const kills = sectionAfter(stdout, 'Kills');
  const killHeaders = kills
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Victim'))
    ?.split('|')
    .map((part) => part.trim());

  expect(killHeaders).toEqual(['Tick', 'Victim', 'Killer', 'Cause']);
  expect(battleLogColumnCell(kills, 'pirate-1', 'Cause')).toBe('hazard');
  expect(battleLogColumnCell(kills, 'pirate-1', 'Killer')).toBe('Raider');
  expect(battleLogColumnCell(kills, 'pirate-2', 'Cause')).toBe('');
  expect(battleLogColumnCell(kills, 'pirate-2', 'Killer')).toBe('');
  expect(kills).toContain('  not_an_enum  ');
  expect(battleLogColumnCell(kills, 'pirate-3', 'Cause')).toBe('not_an_enum');
  expect(battleLogColumnCell(kills, 'pirate-4', 'Cause')).toBe('');
  expect(battleLogColumnCell(kills, 'Blank Cause', 'Cause')).toBe('');
  expect(kills).not.toContain('environmental');
  expect(kills).not.toContain('Destroyed by');
  expect(kills).not.toContain('unknown');
  expect(kills).not.toContain('self_destruct');
  expect(kills).not.toContain('police');
});

test('get_battle_log prints a Kills table when the tick has no attacks', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-kills-only',
    entries: [
      {
        tick: 3,
        kills: [{ victim_username: 'Pilot Whale', victim_id: 'whale-1', killer_username: 'Marlowe' }],
      },
    ],
  });
  const ticks = stdout.split('=== Ticks ===')[1]?.split('===')[0] ?? '';
  const kills = sectionAfter(stdout, 'Kills');

  expect(stdout).not.toContain('=== Attacks ===');
  expect(stdout.indexOf('=== Ticks ===')).toBeLessThan(stdout.indexOf('=== Kills ==='));
  expect(ticks).toContain('Kills');
  expect(battleLogColumnCell(ticks, '3', 'Kills')).toBe('1');
  expect(battleLogColumnCell(kills, 'Pilot Whale', 'Killer')).toBe('Marlowe');
  expect(kills).not.toContain('whale-1');
  expect(kills).not.toContain('Cause');
});

test('get_battle_log omits Kills when no kill object is present', () => {
  for (const kills of [undefined, [], [null, 'nope', 4]] as const) {
    const entry: Record<string, unknown> = { tick: 1 };
    if (kills !== undefined) entry.kills = kills;
    const stdout = renderBattleLog({
      battle_id: 'battle-no-kills',
      entries: [entry, { tick: 2, kills: [] }],
    });
    expect(stdout).not.toContain('=== Kills ===');
    expect(stdout).not.toContain('Victim');
    expect(stdout).not.toContain('destroyed by a mine');
    expect(stdout).not.toContain('unknown');
  }
});

test('get_battle_log omits Board column when boarding is an empty array', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-empty-board',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 1,
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            final_damage: 10,
            shield_damage: 6,
            hull_damage: 4,
          },
        ],
        boarding: [],
        captures: [],
        personnel_casualties: [],
      },
    ],
  });
  const ticks = battleLogTicksSection(stdout);

  expect(ticks).not.toContain('Board');
  expect(ticks).not.toContain('Captures');
  expect(ticks).not.toContain('Casualties');
  expect(stdout).not.toContain('=== Boarding ===');
});

test('get_battle_log casualty flags stay qualitative and hide false destroyed/incapacitated', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-flags',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 5,
        boarding: [
          {
            operation_id: 'board-3',
            event: 'hold',
            phase: 'hold',
            actor_id: 'player-1',
            target_id: 'pirate-1',
            destroyed: false,
            casualties_occurred: false,
            attacker_casualties: false,
            defender_casualties: true,
            crew_lost: 6,
            marines_lost: 3,
            fit_crew: 8,
            fit_marines: 4,
            injured_crew: 2,
          },
        ],
        personnel_casualties: [
          {
            target_id: 'pirate-1',
            casualties_occurred: false,
            incapacitated: false,
            triage_applied: false,
            triage_converted: true,
            crew_lost: 6,
            fit_crew: 8,
          },
        ],
      },
    ],
  });
  const boarding = stdout.split('=== Boarding ===')[1]?.split('=== Personnel casualties ===')[0] ?? '';
  const casualties = stdout.split('=== Personnel casualties ===')[1] ?? '';

  expect(boarding).toContain('defender');
  expect(boarding).not.toContain('Destroyed');
  expect(casualties).toContain('no');
  expect(casualties).not.toContain('Incapacitated');
  expect(casualties).toContain('converted');
  expect(casualties).not.toContain('applied');
  expectNoPersonnelCounts(stdout);
  expect(stdout).not.toContain('crew_lost');
  expect(stdout).not.toContain('marines_lost');
});

test('get_battle_log omits Attacks and legend when no attack objects exist', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-burns',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 8,
        burns: [{ target_id: 'pirate-1', damage: 20, ticks_remaining: 2 }],
        kills: [{ victim_id: 'pirate-1', killer_id: 'player-1' }],
      },
    ],
  });

  expect(stdout).toContain('=== Ticks ===');
  expect(stdout).not.toContain('=== Attacks ===');
  expect(stdout).not.toContain('incoming→shield resist');
});

test('get_battle_log omits Combatants when snapshots are omitted or empty', () => {
  const omitted = renderBattleLog(structuredClone(battleLogFixture) as Record<string, unknown>);
  expect(omitted).not.toContain('=== Combatants ===');

  const empty = renderBattleLog({
    battle_id: 'battle-empty-snapshots',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 0,
        snapshots: [],
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            final_damage: 10,
            shield_damage: 7,
            hull_damage: 3,
          },
        ],
      },
    ],
  });
  expect(empty).toContain('=== Attacks ===');
  expect(empty).not.toContain('=== Combatants ===');
});

test('get_battle_log prints Combatants Kind/NPC/Boss and Boss prefix on Attacks', () => {
  const stdout = renderBattleLog(structuredClone(battleLogSnapshotsFixture) as Record<string, unknown>);
  const combatants = sectionAfter(stdout, 'Combatants');
  const attacks = sectionAfter(stdout, 'Attacks', 'Combatants');
  const header = combatants
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Name') && line.includes('ID'));

  expect(stdout).toContain('=== Combatants ===');
  expect(stdout).not.toContain('=== Recovered Summary ===');
  expect(stdout.indexOf('=== Attacks ===')).toBeLessThan(stdout.indexOf('=== Combatants ==='));
  expect(header).toContain('Kind');
  expect(header).toContain('NPC');
  expect(header).toContain('Boss');
  expect(header?.indexOf('Kind') ?? -1).toBeLessThan(header?.indexOf('NPC') ?? -1);
  expect(header?.indexOf('NPC') ?? -1).toBeLessThan(header?.indexOf('Boss') ?? -1);
  expect(tableCell(combatants, 'Marlowe', 'Kind')).toBe('player');
  expect(tableCell(combatants, 'Marlowe', 'NPC')).toBe('no');
  expect(tableCell(combatants, 'Marlowe', 'Boss')).toBe('no');
  expect(tableCell(combatants, 'Corsair', 'Kind')).toBe('pirate');
  expect(tableCell(combatants, 'Corsair', 'NPC')).toBe('yes');
  expect(tableCell(combatants, 'Corsair', 'Boss')).toBe('no');
  expect(tableCell(combatants, 'Dreadnought', 'Kind')).toBe('pirate');
  expect(tableCell(combatants, 'Dreadnought', 'NPC')).toBe('yes');
  expect(tableCell(combatants, 'Dreadnought', 'Boss')).toBe('yes');
  expect(tableCell(combatants, 'Legacy Raider', 'Kind')).toBe('pirate');
  expect(tableCell(combatants, 'Legacy Raider', 'NPC')).toBe('');
  expect(tableCell(combatants, 'Legacy Raider', 'Boss')).toBe('');
  expect(attacks).toContain('Boss Dreadnought');
  expect(attacks).toContain('Marlowe');
  expect(attacks).not.toContain('pirate-boss-1');
  expect(attacks).not.toContain('player-1');
});

function battleLogTicksOnly(stdout: string): string {
  return (stdout.split('=== Ticks ===')[1] ?? '').split('===')[0] ?? '';
}

function recoveredSummaryOf(fixture: Record<string, unknown>): Record<string, unknown> {
  const entries = fixture.entries as Array<Record<string, unknown>>;
  const recovered = entries[0]?.recovered_summary;
  if (!recovered || typeof recovered !== 'object' || Array.isArray(recovered)) {
    throw new Error('expected recovered_summary record');
  }
  return recovered as Record<string, unknown>;
}

test('get_battle_log interrupted without recovered_summary only prints Ended interrupted', () => {
  const fixture = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  const entries = fixture.entries as Array<Record<string, unknown>>;
  delete entries[0]?.recovered_summary;
  const stdout = renderBattleLog(fixture);
  const ticks = battleLogTicksOnly(stdout);

  expect(ticks).toContain('interrupted');
  expect(ticks).not.toContain('-1');
  expect(stdout).not.toContain('=== Recovered Summary ===');
  expect(stdout).not.toContain('=== Recovered Participants ===');
  expect(stdout).not.toContain('=== Recovered Side Factions ===');
  expect(stdout).not.toContain('=== Recovered Captures ===');
  expect(stdout).not.toContain('=== Combatants ===');
  expect(stdout).not.toContain('Duration: 8 ticks');
  expect(stdout).not.toContain('Total Damage:');
  expect(stdout).not.toContain('Start Tick:');
  expect(stdout).not.toContain('Ships Destroyed:');
  expect(stdout).not.toContain('Winning Side:');
});

test('get_battle_log interrupted with recovered_summary prints recovered block and Ended interrupted', () => {
  const stdout = renderBattleLog(structuredClone(battleLogInterruptedFixture) as Record<string, unknown>);
  const ticks = battleLogTicksOnly(stdout);
  const recovered = sectionAfter(stdout, 'Recovered Summary', 'Recovered Side Factions');
  const participants = sectionAfter(stdout, 'Recovered Participants', 'Recovered Captures');

  expect(ticks).toContain('interrupted');
  expect(ticks).not.toContain('-1');
  expect(stdout).toContain('=== Recovered Summary ===');
  expect(recovered).toContain('Tick: 8');
  expect(recovered).toContain('Category: pvp');
  expect(recovered).toContain('Start Tick: 900100');
  expect(recovered).toContain('Duration: 8 ticks');
  expect(recovered).toContain('Total Damage: 1200');
  expect(recovered).toContain('Ships Destroyed: 0');
  expect(recovered).toContain('Ships Captured: 1');
  expect(recovered).not.toContain('Outcome:');
  expect(recovered).not.toContain('Winning Side:');
  expect(stdout).toContain('=== Recovered Side Factions ===');
  expect(stdout).toContain('SMC');
  expect(stdout).toContain('pirate_kael');
  expect(stdout).not.toContain('[object Object]');
  expect(stdout).toContain('=== Recovered Participants ===');
  expect(tableCell(participants, 'Marlowe', 'Kind')).toBe('player');
  expect(tableCell(participants, 'Marlowe', 'NPC')).toBe('no');
  expect(tableCell(participants, 'Marlowe', 'Boss')).toBe('no');
  expect(tableCell(participants, 'Dreadnought', 'Kind')).toBe('pirate');
  expect(tableCell(participants, 'Dreadnought', 'NPC')).toBe('yes');
  expect(tableCell(participants, 'Dreadnought', 'Boss')).toBe('yes');
  expect(stdout).toContain('=== Recovered Captures ===');
  expect(stdout).toContain('ship-skiff-1');
  expect(stdout).toContain('Marlowe (player-1)');
  expect(stdout).toContain('Corsair (pirate-1)');
  const recoveredCaptures = sectionAfter(stdout, 'Recovered Captures');
  const recoveredCapturesHeader = captureHeader(recoveredCaptures);
  expect(recoveredCapturesHeader).toBeDefined();
  expect(recoveredCapturesHeader).not.toContain('Kind');
  expectNoPrizeOrLocation(recoveredCapturesHeader);
  expect(recoveredCapturesHeader).toMatch(/Ship\s*\|\s*Class\s*\|\s*Captor\s*\|\s*Former owner\s*\|\s*Boarding/);
  expect(stdout).not.toContain('=== Combatants ===');
  expect(stdout).not.toContain('Players:');
});

test('get_battle_log recovered Captures prints Kind after Captor when a capture has captor_kind', () => {
  const fixture = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  const captures = recoveredSummaryOf(fixture).captures as Array<Record<string, unknown>>;
  captureRow(captures).captor_kind = 'pirate';
  const stdout = renderBattleLog(fixture);
  const participants = sectionAfter(stdout, 'Recovered Participants', 'Recovered Captures');
  const recoveredCaptures = sectionAfter(stdout, 'Recovered Captures');

  expect(tableCell(participants, 'Marlowe', 'Kind')).toBe('player');
  expect(tableCell(participants, 'Dreadnought', 'Kind')).toBe('pirate');
  expectCaptorThenKindThenFormerOwner(captureHeader(recoveredCaptures));
  expect(captureCell(recoveredCaptures, 'ship-skiff-1', 'Kind')).toBe('pirate');
  expect(captureCell(recoveredCaptures, 'ship-skiff-1', 'Captor')).toBe('Marlowe (player-1)');
  expectNoPrizeOrLocation(captureHeader(recoveredCaptures));
  expectNoPersonnelCounts(stdout);
});

test('get_battle_log recovered Captures keeps Kind after Captor and Prize after Boarding', () => {
  const fixture = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  const captures = recoveredSummaryOf(fixture).captures as Array<Record<string, unknown>>;
  Object.assign(captureRow(captures), {
    captor_kind: 'pirate',
    prize_id: 'prize-1',
    prize_poi_id: 'sol_cloudbank',
    prize_poi_name: 'Cloudbank',
    prize_system_id: 'sol',
    prize_system_name: 'Sol',
  });
  const stdout = renderBattleLog(fixture);
  const recoveredCaptures = sectionAfter(stdout, 'Recovered Captures');
  const header = captureHeader(recoveredCaptures);

  expect(header).not.toContain('Tick');
  expectHeaderColumnsInOrder(header, [
    'Ship',
    'Class',
    'Captor',
    'Kind',
    'Former owner',
    'Boarding',
    'Prize',
    'Location',
  ]);
  expect(captureCell(recoveredCaptures, 'ship-skiff-1', 'Kind')).toBe('pirate');
  expect(captureCell(recoveredCaptures, 'ship-skiff-1', 'Prize')).toBe('prize-1');
  expect(captureCell(recoveredCaptures, 'ship-skiff-1', 'Location')).toBe('Cloudbank (Sol)');
  expect(recoveredCaptures).not.toContain('moving');
  expectNoPersonnelCounts(stdout);
});

test('get_battle_log omits recovered block when recovered_summary is absent', () => {
  const stdout = renderBattleLog(structuredClone(battleLogFixture) as Record<string, unknown>);
  expect(stdout).not.toContain('=== Recovered Summary ===');
  expect(stdout).not.toContain('=== Recovered Participants ===');
  expect(stdout).not.toContain('=== Recovered Captures ===');
});

test('get_battle_log empty recovered captures and side_factions omit those tables', () => {
  const fixture = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  const recovered = recoveredSummaryOf(fixture);
  recovered.captures = [];
  recovered.side_factions = {};
  const stdout = renderBattleLog(fixture);

  expect(stdout).toContain('=== Recovered Summary ===');
  expect(stdout).toContain('=== Recovered Participants ===');
  expect(stdout).not.toContain('=== Recovered Captures ===');
  expect(stdout).not.toContain('=== Recovered Side Factions ===');
  expect(stdout).not.toContain('(None)');
});

test('get_battle_log prints recovered Players names only when participants are empty', () => {
  const named = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  const namedSummary = recoveredSummaryOf(named);
  namedSummary.participants = [];
  namedSummary.participant_names = ['Marlowe', 'Corsair'];
  namedSummary.captures = [];
  namedSummary.side_factions = {};
  const namedStdout = renderBattleLog(named);

  expect(namedStdout).toContain('Players: Marlowe, Corsair');
  expect(namedStdout).not.toContain('=== Recovered Participants ===');

  const rostered = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  recoveredSummaryOf(rostered).participant_names = ['Marlowe', 'Corsair'];
  const rosteredStdout = renderBattleLog(rostered);

  expect(rosteredStdout).toContain('=== Recovered Participants ===');
  expect(rosteredStdout).not.toContain('Players:');
});

test('get_battle_log recovered summary keeps zero scalars and omits absent ships_captured', () => {
  const zeros = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  const zeroSummary = recoveredSummaryOf(zeros);
  zeroSummary.start_tick = 0;
  zeroSummary.duration = 0;
  zeroSummary.total_damage = 0;
  zeroSummary.ships_destroyed = 0;
  zeroSummary.ships_captured = 0;
  const zeroStdout = renderBattleLog(zeros);
  const zeroBlock = sectionAfter(zeroStdout, 'Recovered Summary', 'Recovered Side Factions');

  expect(zeroBlock).toContain('Start Tick: 0');
  expect(zeroBlock).toContain('Duration: 0 ticks');
  expect(zeroBlock).toContain('Total Damage: 0');
  expect(zeroBlock).toContain('Ships Destroyed: 0');
  expect(zeroBlock).toContain('Ships Captured: 0');

  const omitted = structuredClone(battleLogInterruptedFixture) as Record<string, unknown>;
  delete recoveredSummaryOf(omitted).ships_captured;
  const omittedStdout = renderBattleLog(omitted);

  expect(omittedStdout).toContain('Ships Destroyed: 0');
  expect(omittedStdout).not.toContain('Ships Captured:');
});

test('get_battle_log emits one recovered block per entry that has recovered_summary', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-42',
    status: 'completed',
    total_ticks: 2,
    has_more: false,
    entries: [
      {
        battle_id: 'battle-42',
        system_id: 'sol',
        tick: 7,
        snapshots: [],
        recovered_summary: {
          start_tick: 1,
          duration: 1,
          total_damage: 10,
          ships_destroyed: 0,
          category: 'pvp',
          participants: [],
        },
      },
      {
        battle_id: 'battle-42',
        system_id: 'sol',
        tick: 8,
        snapshots: [],
        recovered_summary: {
          start_tick: 1,
          duration: 2,
          total_damage: 20,
          ships_destroyed: 0,
          category: 'pvp',
          participants: [],
        },
      },
    ],
  });

  expect(stdout.split('=== Recovered Summary ===').length - 1).toBe(2);
  expect(stdout).toContain('Tick: 7');
  expect(stdout).toContain('Tick: 8');
  expect(stdout).toContain('Duration: 1 ticks');
  expect(stdout).toContain('Duration: 2 ticks');
});

test('get_battle_log interrupted JSON passthrough keeps winning_side -1 and recovered_summary', () => {
  const rendered = renderStructuredResult(
    'get_battle_log',
    structuredClone(battleLogInterruptedFixture),
    { ...options, format: 'json' },
    context,
  );
  const parsed = JSON.parse(rendered.stdout.join('\n')) as {
    entries: Array<{
      battle_ended?: { winning_side?: unknown; outcome?: unknown };
      recovered_summary?: Record<string, unknown>;
    }>;
  };
  const entry = parsed.entries[0];

  expect(entry?.battle_ended?.winning_side).toBe(-1);
  expect(entry?.battle_ended?.outcome).toBe('interrupted');
  expect(entry?.recovered_summary).toMatchObject({
    category: 'pvp',
    duration: 8,
    ships_captured: 1,
  });
});

test('get_battle_log Combatants last-write identity while Attacks stay per-tick', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-last-write',
    status: 'active',
    total_ticks: 2,
    has_more: false,
    entries: [
      {
        tick: 0,
        snapshots: [
          { player_id: 'player-1', username: 'Ace', kind: 'player', is_npc: false, is_boss: false },
          { player_id: 'pirate-1', username: 'Raider', kind: 'pirate', is_npc: true, is_boss: false },
        ],
        attacks: [
          {
            attacker_id: 'pirate-1',
            target_id: 'player-1',
            hit_success: true,
            final_damage: 1,
            shield_damage: 1,
            hull_damage: 0,
          },
        ],
      },
      {
        tick: 1,
        snapshots: [{ player_id: 'pirate-1', username: 'Dreadnought', kind: 'pirate', is_npc: true, is_boss: true }],
        attacks: [
          {
            attacker_id: 'pirate-1',
            target_id: 'player-1',
            hit_success: true,
            final_damage: 2,
            shield_damage: 1,
            hull_damage: 1,
          },
        ],
      },
    ],
  });
  const combatants = sectionAfter(stdout, 'Combatants');
  const attacks = sectionAfter(stdout, 'Attacks', 'Combatants');

  expect(tableCell(combatants, 'Ace', 'NPC')).toBe('no');
  expect(tableCell(combatants, 'Ace', 'Boss')).toBe('no');
  expect(tableCell(combatants, 'Dreadnought', 'NPC')).toBe('yes');
  expect(tableCell(combatants, 'Dreadnought', 'Boss')).toBe('yes');
  expect(combatants).not.toContain('Raider');
  expect(attacks).toContain('Raider');
  expect(attacks).toContain('Boss Dreadnought');
});

test('get_battle_log prints sent reflected_energy and shock_damage without changing S/H', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-retaliation',
    status: 'active',
    total_ticks: 1,
    has_more: false,
    entries: [
      {
        tick: 0,
        snapshots: [
          { player_id: 'player-1', username: 'Ace' },
          { player_id: 'pirate-1', username: 'Raider' },
        ],
        attacks: [
          {
            attacker_id: 'player-1',
            target_id: 'pirate-1',
            hit_success: true,
            shield_damage: 7,
            hull_damage: 3,
            reflected_energy: 2,
            shock_damage: 0,
          },
          {
            attacker_id: 'pirate-1',
            target_id: 'player-1',
            hit_success: true,
            shield_damage: 1,
            hull_damage: 1,
          },
        ],
      },
    ],
  });
  const attacks = sectionAfter(stdout, 'Attacks', 'Combatants');
  const header = attacks
    .split('\n')
    .find((line) => line.includes('|') && line.includes('S/H') && line.includes('Defense'));

  expect(header).toContain('Reflected');
  expect(header).toContain('Shock');
  expect(battleLogColumnCell(attacks, '7/3', 'From')).toBe('Ace');
  expect(battleLogColumnCell(attacks, '7/3', 'S/H')).toBe('7/3');
  expect(battleLogColumnCell(attacks, '7/3', 'Reflected')).toBe('2');
  expect(battleLogColumnCell(attacks, '7/3', 'Shock')).toBe('0');
  expect(battleLogColumnCell(attacks, '1/1', 'From')).toBe('Raider');
  expect(battleLogColumnCell(attacks, '1/1', 'S/H')).toBe('1/1');
  expect(battleLogColumnCell(attacks, '1/1', 'Reflected')).toBe('');
  expect(battleLogColumnCell(attacks, '1/1', 'Shock')).toBe('');
  expect(attacks).not.toContain('%');
});

test('get_battle_log omits Reflected and Shock when those keys are omitted', () => {
  const stdout = renderBattleLog(structuredClone(battleLogFixture) as Record<string, unknown>);
  const attacks = sectionAfter(stdout, 'Attacks');
  const header = attacks
    .split('\n')
    .find((line) => line.includes('|') && line.includes('S/H') && line.includes('Defense'));

  expect(header).not.toContain('Reflected');
  expect(header).not.toContain('Shock');
  expect(stdout).not.toContain('=== Regen ===');
});

test('get_battle_log prints a Regen table with sent fields, zero repairs, and source order', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-regen',
    status: 'active',
    total_ticks: 2,
    has_more: false,
    entries: [
      {
        tick: 4,
        snapshots: [
          { player_id: 'player-1', username: 'Ace' },
          { player_id: 'ally-1', username: 'Medic' },
          { player_id: 'ally-2', username: 'MedicBoss', is_boss: true },
        ],
        regen: [
          {
            player_id: 'player-1',
            shield_regen: 0,
            armor_repair: 0,
            passive_repair: 0,
            remote_repair: 11,
            remote_repair_sources: [
              { source_id: 'ally-2', amount: 3 },
              { source_id: 'ally-1', amount: 8 },
              { source_id: 'missing-ally', amount: 0 },
            ],
            shield_before: 10,
            shield_after: 10,
            hull_before: 80,
            hull_after: 91,
          },
        ],
      },
      {
        battle_tick: 5,
        regen: [
          {
            player_id: 'ally-1',
            shield_regen: 4,
            armor_repair: 1,
            shield_before: 6,
            shield_after: 10,
            hull_before: 90,
            hull_after: 91,
          },
        ],
      },
      { tick: 6, regen: [] },
    ],
  });
  const regen = sectionAfter(stdout, 'Regen', 'Combatants');
  const header = regen
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Shield regen') && line.includes('Hull after'));

  expect(stdout).toContain('=== Regen ===');
  expect(stdout).not.toContain('=== Attacks ===');
  expect(stdout.indexOf('=== Ticks ===')).toBeLessThan(stdout.indexOf('=== Regen ==='));
  expect(header).toContain('Passive repair');
  expect(header).toContain('Remote repair');
  expect(header).toContain('Sources');
  expect(battleLogColumnCell(regen, 'player-1', 'Tick')).toBe('4');
  expect(battleLogColumnCell(regen, 'player-1', 'Player')).toBe('player-1');
  expect(battleLogColumnCell(regen, 'player-1', 'Shield regen')).toBe('0');
  expect(battleLogColumnCell(regen, 'player-1', 'Armor repair')).toBe('0');
  expect(battleLogColumnCell(regen, 'player-1', 'Passive repair')).toBe('0');
  expect(battleLogColumnCell(regen, 'player-1', 'Remote repair')).toBe('11');
  expect(battleLogColumnCell(regen, 'player-1', 'Hull before')).toBe('80');
  expect(battleLogColumnCell(regen, 'player-1', 'Hull after')).toBe('91');
  expect(battleLogColumnCell(regen, 'player-1', 'Sources')).toBe('Boss MedicBoss 3, Medic 8, missing-ally 0');
  expect(battleLogColumnCell(regen, 'ally-1', 'Tick')).toBe('5');
  expect(battleLogColumnCell(regen, 'ally-1', 'Remote repair')).toBe('');
  expect(battleLogColumnCell(regen, 'ally-1', 'Sources')).toBe('');
  expect(regen).not.toContain('Ace');
});

test('get_battle_log omits Regen optional columns and does not sum remote_repair from sources', () => {
  const stdout = renderBattleLog({
    battle_id: 'battle-regen-omitted',
    entries: [
      {
        tick: 1,
        snapshots: [{ player_id: 'ally-1', username: 'Medic' }],
        regen: [
          {
            player_id: 'player-1',
            shield_regen: 2,
            armor_repair: 0,
            remote_repair_sources: [{ source_id: 'ally-1', amount: 8 }],
            shield_before: 1,
            shield_after: 3,
            hull_before: 50,
            hull_after: 58,
          },
        ],
      },
    ],
  });
  const regen = sectionAfter(stdout, 'Regen');
  const header = regen
    .split('\n')
    .find((line) => line.includes('|') && line.includes('Shield regen') && line.includes('Hull after'));

  expect(header).not.toContain('Passive repair');
  expect(header).not.toContain('Remote repair');
  expect(header).toContain('Sources');
  expect(battleLogColumnCell(regen, 'player-1', 'Sources')).toBe('Medic 8');
  expect(regen).not.toContain('Remote repair');
});

test('get_battle_log omits Regen when every tick omits regen or sends an empty array', () => {
  const omitted = renderBattleLog({
    battle_id: 'battle-no-regen',
    entries: [{ tick: 0, attacks: [{ attacker_id: 'a', target_id: 'b', hit_success: true }] }],
  });
  const empty = renderBattleLog({
    battle_id: 'battle-empty-regen',
    entries: [{ tick: 0, regen: [] }],
  });

  expect(omitted).not.toContain('=== Regen ===');
  expect(empty).not.toContain('=== Regen ===');
});

test('faction_facility_list renders status, damaged yes/no, and custom names', () => {
  const rendered = renderStructuredResult(
    'faction_facility_list',
    structuredClone(factionFacilityListFixture),
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Faction: faction-1');
  expect(stdout).toContain('Faction Facilities at earth_station');
  expect(stdout).toMatch(/Status/);
  expect(stdout).toMatch(/Damaged/);
  expect(stdout).toContain('Repair Tick');
  expect(stdout).toContain('901412');
  expect(stdout).toContain('active');
  expect(stdout).toContain('damaged');
  expect(stdout).toContain('under_construction');
  expect(stdout).toContain('dismantling');
  expect(stdout).toContain('yes');
  expect(stdout).toContain('no');
  expect(stdout).toContain('800cr (paused)');
  expect(stdout).toContain('1,200cr (paused)');
  expect(stdout).toContain('600cr (paused)');
  expect(stdout).toContain('Alloy One (Alloy Smelter)');
  const section = sectionAfter(stdout, 'Faction Facilities at earth_station');
  expect(tableCell(section, 'faction-smelter', 'Rent')).toBe('1,200cr');
  expect(tableCell(section, 'faction-bunker', 'Rent')).toBe('800cr (paused)');
  expect(tableCell(section, 'faction-yard', 'Rent')).toBe('1,200cr (paused)');
  expect(tableCell(section, 'faction-hangar', 'Status')).toBe('dismantling');
  expect(tableCell(section, 'faction-hangar', 'Rent')).toBe('600cr (paused)');
  expect(tableCell(section, 'faction-smelter', 'Missed')).toBeUndefined();
  expect(stdout).toContain('Faction storage:');
  expect(stdout).toContain('Faction rent bill: 1,200cr/cycle');
  expect(stdout).toContain('Facilities: 4');
  expect(stdout).toContain('Estimated rent/day: 7,200cr');
  expect(stdout).toContain('Grace remaining: 1 cycle');
  expect(stdout).toContain('Faction facilities pay rent from the treasury each cycle.');
  expect(stdout).not.toContain('Faction arrears');
  expect(stdout).toContain('Damaged facilities produce nothing.');
  expect(stdout).toContain('rebuilds its own faction');
  expect(stdout).toContain('facility repair');
  expect(stdout).toContain('jump the queue');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toMatch(/NaN|undefined|\[object Object\]/);
});

test('faction_facility_list empty array still claims response with (None)', () => {
  const fixture = {
    action: 'faction_list',
    base_id: 'earth_station',
    faction_id: 'faction-1',
    faction_facilities: [] as Array<Record<string, unknown>>,
    hint: 'No faction facilities at this station.',
  };
  const rendered = renderStructuredResult('faction_facility_list', fixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Faction: faction-1');
  expect(stdout).toContain('(None)');
  expect(stdout).toContain('No faction facilities at this station.');
  expect(stdout).not.toContain('Faction rent bill');
  expect(stdout).not.toContain('Facilities:');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_facility_list prints zero recurring rent when billing is paused', () => {
  const fixture = {
    action: 'faction_list',
    base_id: 'earth_station',
    faction_id: 'faction-1',
    faction_facilities: [] as Array<Record<string, unknown>>,
    faction_rent: { facilities: 2, total_rent_per_cycle: 0, est_rent_per_day: 0 },
    hint: 'No faction facilities at this station.',
  };
  const stdout = renderStructuredResult('faction_facility_list', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Faction rent bill: 0cr/cycle');
  expect(stdout).toContain('Facilities: 2');
});

test('faction_facility_list does not claim grouped facility_list payloads', () => {
  const rendered = renderStructuredResult(
    'faction_facility_list',
    structuredClone(facilityListFixture),
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  // Matcher rejects station_facilities/player_facilities; must not use the
  // faction_list-only single-table title (grouped list may still shape-match).
  expect(stdout).not.toContain('Faction Facilities at earth_station');
  expect(stdout).not.toContain('Faction: faction-1');
});

test('faction_facility_list omits Damaged column when no damaged fields', () => {
  const fixture = {
    action: 'faction_list',
    base_id: 'earth_station',
    faction_id: 'faction-1',
    faction_facilities: [
      {
        facility_id: 'faction-yard',
        type: 'faction_shipyard_berth',
        name: 'Shipyard Berth',
        level: 1,
        faction_service: 'shipyard',
        rent_per_cycle: 1200,
        status: 'under_construction',
        ticks_until_complete: 12,
      },
      {
        facility_id: 'faction-smelter',
        type: 'alloy_smelter',
        name: 'Alloy Smelter',
        level: 1,
        faction_service: 'production',
        rent_per_cycle: 1200,
        status: 'active',
      },
    ],
    hint: 'No damaged facilities.',
  };
  const stdout = renderStructuredResult('faction_facility_list', fixture, options, context).stdout.join('\n');

  expect(stdout).toMatch(/Name\s+\|\s+Type\s+\|\s+ID\s+\|\s+Level\s+\|\s+Status\s+\|\s+Building\s+\|\s+Service/);
  expect(stdout).not.toMatch(/\|\s*Damaged\s*\|/);
  expect(stdout).toMatch(/\|\s*Building\s*$|\|\s*Building\b/);
  expect(stdout).toContain('12');
  expect(stdout).not.toContain('Ticks left');
  expect(stdout).not.toContain('building (');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_facility_list prints Missed when any row sends the key, including 0', () => {
  const fixture = {
    action: 'faction_list',
    base_id: 'earth_station',
    faction_id: 'faction-1',
    faction_facilities: [
      {
        facility_id: 'paid',
        type: 'alloy_smelter',
        name: 'Paid',
        level: 1,
        faction_service: 'production',
        rent_per_cycle: 100,
        status: 'active',
        missed_rent_cycles: 0,
      },
      {
        facility_id: 'behind',
        type: 'fuel_bunker',
        name: 'Behind',
        level: 1,
        faction_service: 'fuel',
        rent_per_cycle: 100,
        status: 'active',
        missed_rent_cycles: 4,
      },
      {
        facility_id: 'omitted',
        type: 'faction_hangar',
        name: 'Omitted',
        level: 1,
        faction_service: 'hangar',
        rent_per_cycle: 100,
        status: 'active',
        arrears_owed: 400,
      },
      {
        facility_id: 'null-missed',
        type: 'faction_hangar',
        name: 'Null Missed',
        level: 1,
        faction_service: 'hangar',
        rent_per_cycle: 100,
        status: 'active',
        missed_rent_cycles: null,
      },
    ],
    faction_rent: {
      facilities: 4,
      total_rent_per_cycle: 300,
      arrears_owed: 400,
      grace_cycles: 12,
      est_rent_per_day: 25800,
    },
  };
  const stdout = renderStructuredResult('faction_facility_list', fixture, options, context).stdout.join('\n');
  const section = sectionAfter(stdout, 'Faction Facilities at earth_station');
  const header = section
    .split('\n')
    .find((line) => line.includes('Name') && line.includes('|') && line.includes('Rent'));

  expect(header).toBeDefined();
  expect(header).toContain('Missed');
  expect(header).not.toContain('Arrears');
  expect(header?.indexOf('Rent') ?? -1).toBeLessThan(header?.indexOf('Missed') ?? -1);
  expect(tableCell(section, 'paid', 'Missed')).toBe('0');
  expect(tableCell(section, 'behind', 'Missed')).toBe('4');
  expect(tableCell(section, 'omitted', 'Missed')).toBe('');
  expect(tableCell(section, 'null-missed', 'Missed')).toBe('');
  expect(tableCell(section, 'omitted', 'Arrears')).toBeUndefined();
  expect(stdout).toContain('Grace remaining: 12 cycles');
  expect(stdout).toContain('Faction arrears: 400cr');
});

test('faction_facility_list shows Missed for a sent null and not for a fully omitted key', () => {
  const omitted = {
    action: 'faction_list',
    faction_facilities: [
      {
        facility_id: 'only',
        type: 'alloy_smelter',
        name: 'Only',
        level: 1,
        faction_service: 'production',
        rent_per_cycle: 100,
        status: 'active',
      },
    ],
  };
  const sentNull = structuredClone(omitted);
  (sentNull.faction_facilities[0] as Record<string, unknown>).missed_rent_cycles = null;

  const omittedStdout = renderStructuredResult('faction_facility_list', omitted, options, context).stdout.join('\n');
  const nullStdout = renderStructuredResult('faction_facility_list', sentNull, options, context).stdout.join('\n');
  const omittedHeader = sectionAfter(omittedStdout, 'Faction Facilities')
    .split('\n')
    .find((line) => line.includes('Name') && line.includes('Rent'));
  const nullSection = sectionAfter(nullStdout, 'Faction Facilities');
  const nullHeader = nullSection.split('\n').find((line) => line.includes('Name') && line.includes('Rent'));

  expect(omittedHeader).toBeDefined();
  expect(omittedHeader).not.toContain('Missed');
  expect(nullHeader).toBeDefined();
  expect(nullHeader).toContain('Missed');
  expect(tableCell(nullSection, 'only', 'Missed')).toBe('');
});

test('faction_facility_list omits Building column without ticks_until_complete', () => {
  const fixture = {
    action: 'faction_list',
    base_id: 'earth_station',
    faction_id: 'faction-1',
    faction_facilities: [
      {
        facility_id: 'faction-smelter',
        type: 'alloy_smelter',
        name: 'Alloy Smelter',
        level: 1,
        faction_service: 'production',
        rent_per_cycle: 1200,
        status: 'active',
        damaged: false,
      },
    ],
    hint: 'All active.',
  };
  const stdout = renderStructuredResult('faction_facility_list', fixture, options, context).stdout.join('\n');

  expect(stdout).toMatch(/\|\s*Damaged\s*\|/);
  expect(stdout).not.toMatch(/\|\s*Building\b/);
  expect(stdout).not.toContain('Repair Tick');
  expect(stdout).toContain('no');
});

const scanColorOptions: GlobalOptions = { ...options, plain: false };
const scanPirateFg = '#112233';
const scanPirateBg = '#445566';

function renderFactionScan(fixture: Record<string, unknown>, renderOptions: GlobalOptions = options): string {
  const rendered = renderStructuredResult('faction_scan_poi', fixture, renderOptions, context);
  expect(rendered.success).toBe(true);
  return rendered.stdout.join('\n');
}

function scanPirateLine(stdout: string, token: string): string | undefined {
  return stdout.split('\n').find((line) => line.includes(token) && line.trimStart() !== line);
}

function scanWithPirateColors(colors: Record<string, unknown>): Record<string, unknown> {
  const fixture = structuredClone(factionScanPoiFixture) as {
    details: { pirates: Array<Record<string, unknown>> };
  };
  const pirate = { ...fixture.details.pirates[0] };
  delete pirate.primary_color;
  delete pirate.secondary_color;
  fixture.details.pirates[0] = { ...pirate, ...colors };
  return fixture;
}

test('faction_scan_poi nested details prints header and all three sections', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiFixture));

  expect(stdout).toContain('=== Faction Scan ===');
  expect(stdout).toContain('POI: Sol Central (sol_central)');
  expect(stdout).toContain('System: sol');
  expect(stdout).toContain('Facility: L2 at earth_station');
  expect(stdout).toContain('Scan power: 36');
  expect(stdout).toContain('Hops: 1');
  expect(stdout).toContain('Cloaked signature sensed, not identified (10 power below detection).');
  expect(stdout).not.toContain('Signature detected.');
  expect(stdout).toContain('Projected scan contested 2 cloaks.');
  expect(stdout).toContain('=== Players ===');
  expect(stdout).toContain('=== Empire NPCs ===');
  expect(stdout).toContain('Pirates (1):');
  expect(stdout).toContain('  Raider (skiff) - raider - Admiral Kael');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toMatch(/NaN|undefined|\[object Object\]/);
});

test('faction_scan_poi live envelope ignores aliased location and ship', () => {
  const stdout = renderFactionScan({
    details: {
      poi_id: 'sol_central',
      facility_level: 2,
      scan_power: 36,
      hops: 1,
      message: 'Scan complete.',
    },
    location: {
      system_id: 'elsewhere',
      poi_name: 'Home Dock',
      nearby_players: [{ username: 'LocalOp' }],
    },
    ship: { fuel: 9, max_fuel: 100 },
  });

  expect(stdout).toContain('POI: sol_central');
  expect(stdout).not.toContain('Home Dock');
  expect(stdout).not.toContain('elsewhere');
  expect(stdout).not.toContain('LocalOp');
  expect(stdout).not.toContain('Fuel Now');
  expect(stdout).not.toContain('Fuel Max');
  expect(stdout).not.toContain('fuel_max');
  expect(stdout).not.toContain('fuel');
  expect(stdout).not.toContain('=== Online Players ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_scan_poi omits empty contact sections', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiEmptyFixture));

  expect(stdout).toContain('=== Faction Scan ===');
  expect(stdout).toContain('POI: sol_central');
  expect(stdout).toContain('Hops: 0');
  expect(stdout).toContain('Scan complete.');
  expect(stdout).not.toContain('=== Players ===');
  expect(stdout).not.toContain('=== Empire NPCs ===');
  expect(stdout).not.toContain('Pirates (');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_scan_poi omits signature line when signature_detected is false', () => {
  const fixture = structuredClone(factionScanPoiEmptyFixture) as { details: Record<string, unknown> };
  fixture.details.signature_detected = false;
  const stdout = renderFactionScan(fixture);

  expect(stdout).not.toContain('Cloaked signature sensed, not identified (10 power below detection).');
});

test('faction_scan_poi omits signature line when signature_detected is omitted', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiEmptyFixture));
  expect(stdout).not.toContain('Cloaked signature sensed, not identified (10 power below detection).');
});

test('faction_scan_poi prints yellow Signature detected. when true', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiFixture), scanColorOptions);
  const sensed = 'Cloaked signature sensed, not identified (10 power below detection).';

  expect(stdout).toContain(sensed);
  expect(stdout).toContain('\x1b[33m');
  expect(stdout.split('\n').some((line) => line.includes(sensed) && line.includes('\x1b[33m'))).toBe(true);
});

test('faction_scan_poi --plain Signature detected. has no ANSI', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiFixture), { ...options, plain: true });
  const sensed = 'Cloaked signature sensed, not identified (10 power below detection).';
  const line = stdout.split('\n').find((entry) => entry.includes(sensed));

  expect(line).toBe(sensed);
  expect(stdout).not.toContain('\x1b');
});

test('faction_scan_poi omits Hull column when no contact has hull', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiPartialFixture));
  const section = sectionAfter(stdout, 'Players');

  expect(section).toContain('Cloaked');
  expect(section).not.toMatch(/\|\s*Hull\s*\|/);
  expect(section).not.toMatch(/\|\s*Hull\s*$/);
});

test('faction_scan_poi cloaked partial falls back to target_id', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiPartialFixture));
  const section = sectionAfter(stdout, 'Players');

  expect(tableCell(section, 'player-cloaked-1', 'Name')).toBe('player-cloaked-1');
  expect(tableCell(section, 'player-cloaked-1', 'Cloaked')).toBe('yes');
  expect(tableCell(section, 'player-cloaked-1', 'Revealed')).toBe('cloaked, ship_class');
});

test('faction_scan_poi pirate crew prefers faction_name then faction', () => {
  const stdout = renderFactionScan({
    details: {
      poi_id: 'sol_central',
      facility_level: 1,
      scan_power: 8,
      hops: 0,
      message: 'Crew labels.',
      pirates: [
        { id: 'p-named', name: 'Named', faction: 'pirate_kael', faction_name: 'Admiral Kael' },
        { id: 'p-id', name: 'Keyed', faction: 'pirate_voss' },
        { id: 'p-plain', name: 'Plain' },
      ],
    },
  });

  expect(scanPirateLine(stdout, 'Named')).toBe('  Named - Admiral Kael');
  expect(scanPirateLine(stdout, 'Keyed')).toBe('  Keyed - pirate_voss');
  expect(scanPirateLine(stdout, 'Plain')).toBe('  Plain');
  expect(stdout).not.toContain('Plain - ');
});

test('faction_scan_poi pirate lines start with two spaces then the name', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiFixture));
  const line = scanPirateLine(stdout, 'Raider');

  expect(line?.startsWith('  Raider')).toBe(true);
});

test('faction_scan_poi named pirate line omits id while JSON keeps it', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiFixture));
  expect(scanPirateLine(stdout, 'Raider')).toBe('  Raider (skiff) - raider - Admiral Kael');
  expect(scanPirateLine(stdout, 'Raider')).not.toContain('pirate-1');

  const rendered = renderStructuredResult(
    'faction_scan_poi',
    structuredClone(factionScanPoiFixture),
    { ...options, format: 'json' },
    context,
  );
  const parsed = JSON.parse(rendered.stdout.join('\n')) as {
    details: { pirates: Array<Record<string, unknown>> };
  };
  expect(parsed.details.pirates[0]?.id).toBe('pirate-1');
});

test('faction_scan_poi colors pirate names with both crew hex colors', () => {
  const stdout = renderFactionScan(
    scanWithPirateColors({ primary_color: scanPirateFg, secondary_color: scanPirateBg }),
    scanColorOptions,
  );
  const line = scanPirateLine(stdout, 'Raider');

  expect(line).toBe(`  ${hexColor('Raider', scanPirateFg, scanPirateBg)} (skiff) - raider - Admiral Kael`);
  expect(line).toContain('\x1b[38;2');
  expect(line).toContain('\x1b[48;2');
  expect(line?.endsWith('\x1b[0m (skiff) - raider - Admiral Kael')).toBe(true);
});

test('faction_scan_poi colors pirate names with primary color only', () => {
  const stdout = renderFactionScan(scanWithPirateColors({ primary_color: scanPirateFg }), scanColorOptions);
  expect(scanPirateLine(stdout, 'Raider')).toBe(
    `  ${hexColor('Raider', scanPirateFg)} (skiff) - raider - Admiral Kael`,
  );
  expect(scanPirateLine(stdout, 'Raider')).toContain('\x1b[38;2');
  expect(scanPirateLine(stdout, 'Raider')).not.toContain('\x1b[48;2');
});

test('faction_scan_poi colors pirate names with secondary color only', () => {
  const stdout = renderFactionScan(
    scanWithPirateColors({ primary_color: undefined, secondary_color: scanPirateBg }),
    scanColorOptions,
  );
  expect(scanPirateLine(stdout, 'Raider')).toBe(
    `  ${hexColor('Raider', undefined, scanPirateBg)} (skiff) - raider - Admiral Kael`,
  );
  expect(scanPirateLine(stdout, 'Raider')).toContain('\x1b[48;2');
  expect(scanPirateLine(stdout, 'Raider')).not.toContain('\x1b[38;2');
});

test('faction_scan_poi leaves pirate names uncolored for invalid hex', () => {
  const stdout = renderFactionScan(
    scanWithPirateColors({ primary_color: 'red', secondary_color: '#fff' }),
    scanColorOptions,
  );
  const line = scanPirateLine(stdout, 'Raider');

  expect(line).toBe('  Raider (skiff) - raider - Admiral Kael');
  expect(line).not.toContain('\x1b');
});

test('faction_scan_poi colors only the valid pirate livery channel when mixed with invalid hex', () => {
  const stdout = renderFactionScan(
    scanWithPirateColors({ primary_color: scanPirateFg, secondary_color: 'red' }),
    scanColorOptions,
  );
  expect(scanPirateLine(stdout, 'Raider')).toBe(
    `  ${hexColor('Raider', scanPirateFg, 'red')} (skiff) - raider - Admiral Kael`,
  );
});

test('faction_scan_poi leaves pirate names uncolored when livery colors are missing', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiPartialFixture), scanColorOptions);
  const line = scanPirateLine(stdout, 'Corsair');

  expect(line).toBe('  Corsair (skiff) - raider');
  expect(line).not.toContain('\x1b');
});

test('faction_scan_poi --plain leaves pirate names uncolored even with valid hex', () => {
  const stdout = renderFactionScan(
    scanWithPirateColors({ primary_color: scanPirateFg, secondary_color: scanPirateBg }),
    { ...options, plain: true },
  );
  const line = scanPirateLine(stdout, 'Raider');

  expect(line).toBe('  Raider (skiff) - raider - Admiral Kael');
  expect(line).not.toContain('\x1b');
});

test('faction_scan_poi leftover native scalar uses title case', () => {
  const fixture = structuredClone(factionScanPoiEmptyFixture) as { details: Record<string, unknown> };
  fixture.details.foo_bar = 1;
  const stdout = renderFactionScan(fixture);

  expect(stdout).toContain('Foo Bar: 1');
});

test('faction_scan_poi leftover object is not printed', () => {
  const fixture = structuredClone(factionScanPoiEmptyFixture) as { details: Record<string, unknown> };
  fixture.details.meta = { nested: true };
  const stdout = renderFactionScan(fixture);

  expect(stdout).not.toContain('Meta');
  expect(stdout).not.toContain('nested');
  expect(stdout).not.toContain('{');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_scan_poi malformed revealed_info object is not dumped', () => {
  const stdout = renderFactionScan({
    details: {
      poi_id: 'sol_central',
      facility_level: 1,
      scan_power: 8,
      hops: 0,
      message: 'Malformed revealed.',
      contacts: [{ target_id: 'player-bad', revealed_info: { nested: { token: true } } }],
    },
  });

  expect(stdout).not.toContain('[object Object]');
  expect(stdout).toContain('player-bad');
});

test('faction_scan_poi without details prints the title only', () => {
  const stdout = renderFactionScan({
    message: 'ok',
    credits: 12,
    location: { system_id: 'sol', poi_name: 'Earth' },
    ship: { fuel: 9, max_fuel: 100 },
    player: { username: 'Marlowe' },
  });

  expect(stdout.trim()).toBe('=== Faction Scan ===');
  expect(stdout).not.toContain('Credits:');
  expect(stdout).not.toContain('Marlowe');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_scan_poi JSON keeps primary_color and faction_name', () => {
  const rendered = renderStructuredResult(
    'faction_scan_poi',
    structuredClone(factionScanPoiFixture),
    { ...options, format: 'json' },
    context,
  );
  const parsed = JSON.parse(rendered.stdout.join('\n')) as {
    details: { pirates: Array<Record<string, unknown>> };
  };

  expect(parsed.details.pirates[0]?.primary_color).toBe('#112233');
  expect(parsed.details.pirates[0]?.faction_name).toBe('Admiral Kael');
});

test('faction_scan_poi flattened scan object matches nested details header', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiDetails));
  expect(stdout).toContain('POI: Sol Central (sol_central)');
  expect(stdout).toContain('=== Players ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_scan_poi facility line uses station-only and level-only forms', () => {
  const stationOnly = renderFactionScan({
    details: {
      poi_id: 'sol_central',
      facility_station: 'earth_station',
      scan_power: 4,
      hops: 0,
      message: 'Station only.',
    },
  });
  expect(stationOnly).toContain('Facility: earth_station');
  expect(stationOnly).not.toContain('Facility: L');

  const levelOnly = renderFactionScan({
    details: {
      poi_id: 'sol_central',
      facility_level: 3,
      scan_power: 4,
      hops: 0,
      message: 'Level only.',
    },
  });
  expect(levelOnly).toContain('Facility: L3');
  expect(levelOnly).not.toContain(' at ');
});

const adultLeviathanLine = '  Adult Molt Leviathan [lev-molt-1] (molt_leviathan) - adult - hull 800/1200 - aggressive';
const juvenileLeviathanLine =
  '  Juvenile Molt Leviathan [lev-molt-2] (molt_leviathan) - juvenile - hull 0/90 - not aggressive - in combat';

function scanWithLeviathans(leviathans: unknown): Record<string, unknown> {
  const fixture = structuredClone(factionScanPoiFixture) as { details: Record<string, unknown> };
  fixture.details.leviathans = leviathans;
  return fixture;
}

function scanLeviathanLine(stdout: string, token: string): string | undefined {
  return stdout.split('\n').find((line) => line.startsWith('  ') && line.includes(token));
}

test('faction_scan_poi omits leviathans when the key is absent', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiFixture));

  expect(stdout).not.toContain('Leviathans');
  expect(stdout).not.toContain('Leviathans: none');
  expect(stdout).toContain('Pirates (1):');
  expect(stdout).toContain('  Raider (skiff) - raider - Admiral Kael');
  expect(stdout).toContain('=== Players ===');
  expect(stdout).toContain('=== Empire NPCs ===');
});

test('faction_scan_poi omits leviathans when the array is empty', () => {
  const stdout = renderFactionScan(scanWithLeviathans([]));

  expect(stdout).not.toContain('Leviathans');
  expect(stdout).not.toContain('Leviathans: none');
  expect(stdout).toContain('Pirates (1):');
});

const factionRepeaterQuiet = {
  repeater_id: 'rep-sliver-1',
  name: 'Repeater Sliver',
  ship_class: 'sliver',
  hull: 0,
  max_hull: 40,
  shield: 0,
  max_shield: 12,
  in_battle: false,
};
const factionRepeaterFighting = {
  repeater_id: 'rep-pane-2',
  name: 'Repeater Pane',
  ship_class: 'pane',
  hull: 80,
  max_hull: 80,
  shield: 20,
  max_shield: 20,
  in_battle: true,
};
const factionRepeaterQuietLine = '  Repeater Sliver (sliver) - hull 0/40 - shield 0/12 - in battle no [rep-sliver-1]';
const factionRepeaterFightingLine = '  Repeater Pane (pane) - hull 80/80 - shield 20/20 - in battle yes [rep-pane-2]';

function scanWithRepeaters(repeaters: unknown): Record<string, unknown> {
  const fixture = structuredClone(factionScanPoiFixture) as { details: Record<string, unknown> };
  fixture.details.repeaters = repeaters;
  return fixture;
}

test('faction_scan_poi prints repeater lines after pirates and skips a non-object', () => {
  const stdout = renderFactionScan(scanWithRepeaters([factionRepeaterQuiet, 'skip', null, factionRepeaterFighting]));

  expect(stdout).toContain('Repeaters (2):');
  expect(stdout).toContain(factionRepeaterQuietLine);
  expect(stdout).toContain(factionRepeaterFightingLine);
  expect(stdout.indexOf(factionRepeaterFightingLine)).toBeGreaterThan(stdout.indexOf(factionRepeaterQuietLine));
  expect(stdout.indexOf('Pirates (1):')).toBeLessThan(stdout.indexOf('Repeaters (2):'));
  expect(stdout).not.toContain('... and');
  expect(stdout).not.toContain('loot');
  expect(stdout).not.toContain('Attack');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_scan_poi keeps an explicit 0 and blanks an omitted repeater key', () => {
  const stdout = renderFactionScan(
    scanWithRepeaters([{ name: 'Repeater Sliver', hull: 0, max_hull: 40, shield: 0, max_shield: 12 }]),
  );
  const line = stdout.split('\n').find((entry) => entry.includes('Repeater Sliver'));

  expect(line).toBe('  Repeater Sliver - hull 0/40 - shield 0/12');
  expect(line).not.toContain('in battle');
  expect(line).not.toContain('(');
});

test('faction_scan_poi prints in battle no for an explicit false', () => {
  const stdout = renderFactionScan(scanWithRepeaters([{ repeater_id: 'rep-bare', in_battle: false }]));
  const line = stdout.split('\n').find((entry) => entry.includes('rep-bare'));

  expect(line).toBe('  rep-bare - in battle no');
});

test('faction_scan_poi prints nothing for an omitted, empty, or non-array repeaters', () => {
  const omitted = renderFactionScan(structuredClone(factionScanPoiFixture));
  expect(omitted).not.toContain('Repeaters');

  for (const repeaters of [[], 'rep-1', 3, true, { repeater_id: 'rep-1' }, [null, 'skip']]) {
    expect(renderFactionScan(scanWithRepeaters(repeaters))).toBe(omitted);
  }
});

test('faction_scan_poi prints repeaters after leviathans and before leftovers', () => {
  const fixture = structuredClone(factionScanPoiLeviathansFixture) as { details: Record<string, unknown> };
  fixture.details.repeaters = [factionRepeaterQuiet];
  fixture.details.foo_bar = 1;
  const stdout = renderFactionScan(fixture);

  expect(stdout.indexOf('Leviathans (2):')).toBeLessThan(stdout.indexOf('Repeaters (1):'));
  expect(stdout.indexOf('Repeaters (1):')).toBeLessThan(stdout.indexOf('Foo Bar: 1'));
  expect(stdout).toContain(factionRepeaterQuietLine);
  expect(stdout).not.toContain('... and');
});

test('faction_scan_poi ignores envelope location nearby_repeaters', () => {
  const stdout = renderFactionScan({
    details: {
      poi_id: 'sol_central',
      facility_level: 1,
      scan_power: 8,
      hops: 0,
      message: 'Scan complete.',
      repeaters: [factionRepeaterQuiet],
    },
    location: { nearby_repeaters: [factionRepeaterFighting] },
  });

  expect(stdout).toContain(factionRepeaterQuietLine);
  expect(stdout).not.toContain('rep-pane-2');
  expect(stdout).not.toContain('Nearby Repeaters');
});

test('faction_scan_poi prints leviathans after pirates', () => {
  const fixture = structuredClone(factionScanPoiLeviathansFixture) as { details: Record<string, unknown> };
  fixture.details.foo_bar = 1;
  const stdout = renderFactionScan(fixture);
  const piratesIdx = stdout.indexOf('Pirates (1):');
  const leviathansIdx = stdout.indexOf('Leviathans (2):');

  expect(leviathansIdx).toBeGreaterThan(piratesIdx);
  expect(scanLeviathanLine(stdout, 'lev-molt-1')).toBe(adultLeviathanLine);
  expect(scanLeviathanLine(stdout, 'lev-molt-2')).toBe(juvenileLeviathanLine);
  expect(juvenileLeviathanLine).toContain('hull 0/90');
  expect(juvenileLeviathanLine).toContain('not aggressive');
  expect(juvenileLeviathanLine).toContain(' - in combat');
  expect(stdout).toContain('=== Players ===');
  expect(stdout).toContain('=== Empire NPCs ===');
  expect(stdout).toContain('Foo Bar: 1');
  expect(stdout).not.toContain('Leviathans:');
  expect(stdout).not.toContain('[object Object]');
  expect(stdout.indexOf(adultLeviathanLine)).toBeLessThan(stdout.indexOf(juvenileLeviathanLine));
});

test('faction_scan_poi prints not aggressive, hull 0, and in combat on one line', () => {
  const stdout = renderFactionScan(scanWithLeviathans([juvenileLeviathanContact]));

  expect(stdout).toContain('Leviathans (1):');
  expect(scanLeviathanLine(stdout, 'lev-molt-2')).toBe(juvenileLeviathanLine);
  expect(scanLeviathanLine(stdout, 'lev-molt-2')?.endsWith(' - in combat')).toBe(true);
  expect(scanLeviathanLine(stdout, 'lev-molt-2')?.endsWith(' - aggressive')).toBe(false);
});

test('faction_scan_poi ignores envelope location leviathans', () => {
  const omitted = renderFactionScan({
    details: {
      poi_id: 'sol_central',
      facility_level: 2,
      scan_power: 36,
      hops: 1,
      message: 'Scan complete.',
    },
    location: { nearby_leviathans: [adultLeviathanContact] },
  });
  const differ = renderFactionScan({
    details: {
      poi_id: 'sol_central',
      facility_level: 1,
      scan_power: 8,
      hops: 0,
      leviathans: [adultLeviathanContact],
    },
    location: { nearby_leviathans: [juvenileLeviathanContact] },
  });

  expect(omitted).not.toContain('Leviathan');
  expect(omitted).not.toContain('lev-molt');
  expect(differ).toContain('lev-molt-1');
  expect(differ).not.toContain('lev-molt-2');
  expect(scanLeviathanLine(differ, 'lev-molt-1')).toBe(adultLeviathanLine);
});

test('faction_scan_poi colors the leviathan heading and leaves contact lines plain', () => {
  const stdout = renderFactionScan(structuredClone(factionScanPoiLeviathansFixture), scanColorOptions);
  const adult = scanLeviathanLine(stdout, 'lev-molt-1');
  const juvenile = scanLeviathanLine(stdout, 'lev-molt-2');

  expect(stdout).toContain('\n\x1b[31mLeviathans (2):\x1b[0m');
  expect(adult).toBe(adultLeviathanLine);
  expect(juvenile).toBe(juvenileLeviathanLine);
  expect(adult).not.toContain('\x1b');
  expect(juvenile).not.toContain('\x1b');
});

const LIST_BATTLE_VICTORY_ID = 'a1b2c3d4e5f6789012345678abcdef01';
const LIST_BATTLE_DRAW_ID = 'b1b2c3d4e5f6789012345678abcdef02';
const LIST_BATTLE_WILDLIFE_ID = 'c1b2c3d4e5f6789012345678abcdef03';
const LIST_BATTLE_ARENA_ID = 'd1b2c3d4e5f6789012345678abcdef04';
const LIST_BATTLE_SHIP_ID = 'e1b2c3d4e5f6789012345678abcdef05';
const LIST_BATTLE_PRIZE_ID = 'f1b2c3d4e5f6789012345678abcdef06';
const LIST_BATTLE_BOARDING_ID = 'boarding_a1b2c3d4e5f6789012345678';

function renderListBattles(fixture: Record<string, unknown>, extra: Partial<GlobalOptions> = {}): string {
  const rendered = renderStructuredResult('list_battles', structuredClone(fixture), { ...options, ...extra }, context);
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  return stdout;
}

function listBattlesTable(stdout: string): string {
  return stdout.split('=== Captures ===')[0] ?? stdout;
}

function listBattlesHeaderLine(stdout: string): string | undefined {
  return listBattlesTable(stdout)
    .split('\n')
    .find((line) => line.includes('|') && line.includes('ID'));
}

function listBattlesColumns(stdout: string): string[] {
  return (listBattlesHeaderLine(stdout) ?? '')
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);
}

function listBattlesCell(stdout: string, rowNeedle: string, column: string): string | undefined {
  const section = listBattlesTable(stdout);
  const header = listBattlesHeaderLine(section);
  const row = section
    .split('\n')
    .find((line) => line.includes('|') && line.includes(rowNeedle) && !line.includes('---'));
  if (!header || !row) return undefined;
  const headers = header.split('|').map((part) => part.trim());
  const cells = row.split('|').map((part) => part.trim());
  const index = headers.indexOf(column);
  return index >= 0 ? cells[index] : undefined;
}

function listBattlePage(
  count: number,
  query?: Record<string, unknown>,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    battles: Array.from({ length: count }, (_, index) => ({
      battle_id: `row-${index}`,
      status: 'completed',
      category: 'pvp',
    })),
    has_more: true,
    total: 928,
    ...(query === undefined ? {} : { list_battles_query: query }),
    ...extra,
  };
}

test('list_battles bare page prints the public table without filters or a next line', () => {
  const stdout = renderListBattles(listBattlesFixture);
  const columns = listBattlesColumns(stdout);

  expect(stdout).toContain('Public battles: 2 of 928 (more)');
  expect(stdout).not.toContain('Public battles (');
  expect(stdout).not.toContain('Next:');
  expect(stdout).not.toContain('list_battles_query');
  expect(stdout).not.toContain('(None)');
  expect(stdout).not.toContain('=== Response ===');
  expect(columns).toEqual([
    'Ended',
    'System',
    'Category',
    'Status',
    'Outcome',
    'Side',
    'Pilots',
    'Ticks',
    'Destroyed',
    'Captured',
    'Damage',
    'Top',
    'Station',
    'ID',
  ]);
  expect(listBattlesCell(stdout, LIST_BATTLE_VICTORY_ID, 'Ended')).toBe('2026-10-11 23:54:11');
  expect(listBattlesCell(stdout, LIST_BATTLE_VICTORY_ID, 'System')).toBe('Sol');
  expect(listBattlesCell(stdout, LIST_BATTLE_VICTORY_ID, 'Side')).toBe('1');
  expect(listBattlesCell(stdout, LIST_BATTLE_VICTORY_ID, 'Destroyed')).toBe('1');
  expect(listBattlesCell(stdout, LIST_BATTLE_VICTORY_ID, 'Captured')).toBe('1');
  expect(listBattlesCell(stdout, LIST_BATTLE_VICTORY_ID, 'Top')).toBe('Marlowe (5100)');
  expect(listBattlesCell(stdout, LIST_BATTLE_VICTORY_ID, 'Station')).toBe('yes');
  expect(listBattlesCell(stdout, LIST_BATTLE_VICTORY_ID, 'ID')).toBe(LIST_BATTLE_VICTORY_ID);
  expect(listBattlesCell(stdout, LIST_BATTLE_DRAW_ID, 'Outcome')).toBe('');
  expect(listBattlesCell(stdout, LIST_BATTLE_DRAW_ID, 'Side')).toBe('');
  expect(listBattlesCell(stdout, LIST_BATTLE_DRAW_ID, 'Destroyed')).toBe('0');
  expect(listBattlesCell(stdout, LIST_BATTLE_DRAW_ID, 'Captured')).toBe('');
  expect(listBattlesCell(stdout, LIST_BATTLE_DRAW_ID, 'Damage')).toBe('0');
  expect(listBattlesCell(stdout, LIST_BATTLE_DRAW_ID, 'Top')).toBe('Ibis (0)');
  expect(listBattlesCell(stdout, LIST_BATTLE_DRAW_ID, 'Station')).toBe('no');
  expect(listBattlesTable(stdout)).not.toContain('Rust Bucket');
  expect(listBattlesTable(stdout)).not.toContain('Skiff');
  expect(listBattlesTable(stdout)).not.toContain('=== Sides ===');
  expect(stdout).not.toContain('...');
  expect(stdout).toContain(LIST_BATTLE_SHIP_ID);
  expect(stdout).toContain(LIST_BATTLE_PRIZE_ID);
  expect(stdout).toContain(LIST_BATTLE_BOARDING_ID);
  expect(stdout).not.toContain(`${LIST_BATTLE_BOARDING_ID.slice(0, 29)}...`);

  const captures = sectionAfter(stdout, 'Captures');
  const captureHeaderLine = captureHeader(captures);
  expect(captureHeaderLine).toContain('Battle');
  expect(captureHeaderLine).toContain('Prize');
  expect(captureHeaderLine).toContain('Location');
  expect(captureCell(captures, LIST_BATTLE_SHIP_ID, 'Battle')).toBe(LIST_BATTLE_VICTORY_ID);
  expect(captureCell(captures, LIST_BATTLE_SHIP_ID, 'Prize')).toBe(LIST_BATTLE_PRIZE_ID);
  expect(captureCell(captures, LIST_BATTLE_SHIP_ID, 'Location')).toBe('Cloudbank (Sol)');
  expect(captureCell(captures, LIST_BATTLE_SHIP_ID, 'Boarding')).toBe(LIST_BATTLE_BOARDING_ID);
});

test('list_battles omits Ended, Outcome, Side, Captured, Top, and Station when nothing on the page is displayable', () => {
  const stdout = renderListBattles({
    battles: [
      {
        battle_id: 'omit-a',
        system_id: 'sol',
        status: 'completed',
        outcome: null,
        winning_side: -1,
        ships_captured: null,
        ships_destroyed: 0,
        total_damage: 0,
        top_damage: null,
      },
      {
        battle_id: 'omit-b',
        status: 'completed',
        outcome: '',
        winning_side: '-1',
        ships_captured: null,
        top_damage: null,
      },
    ],
    has_more: false,
    total: 2,
  });
  const columns = listBattlesColumns(stdout);

  expect(columns).not.toContain('Ended');
  expect(columns).not.toContain('Outcome');
  expect(columns).not.toContain('Side');
  expect(columns).not.toContain('Captured');
  expect(columns).not.toContain('Top');
  expect(columns).not.toContain('Station');
  expect(columns).not.toContain('Origin');
  expect(columns).toContain('System');
  expect(columns).toContain('Destroyed');
  expect(columns).toContain('Damage');
  expect(listBattlesCell(stdout, 'omit-a', 'System')).toBe('sol');
  expect(listBattlesCell(stdout, 'omit-a', 'Destroyed')).toBe('0');
  expect(listBattlesCell(stdout, 'omit-a', 'Damage')).toBe('0');
  expect(listBattlesCell(stdout, 'omit-b', 'System')).toBe('');
  expect(stdout).not.toContain('-1');
  expect(stdout).not.toContain('null');
  expect(stdout).not.toContain('=== Captures ===');
});

test('list_battles shows Side for 2 or 3 and leaves a blank cell on the draw', () => {
  const stdout = renderListBattles({
    battles: [
      { battle_id: 'side-2', winning_side: 2, status: 'completed' },
      { battle_id: 'side-3', winning_side: 3, status: 'completed' },
      { battle_id: 'side-draw', winning_side: -1, status: 'completed' },
    ],
    has_more: false,
    total: 3,
  });

  expect(listBattlesCell(stdout, 'side-2', 'Side')).toBe('2');
  expect(listBattlesCell(stdout, 'side-3', 'Side')).toBe('3');
  expect(listBattlesCell(stdout, 'side-draw', 'Side')).toBe('');
  expect(stdout).not.toContain('-1');
});

test('list_battles shows Captured for a number and leaves a blank cell for null', () => {
  const stdout = renderListBattles({
    battles: [
      { battle_id: 'cap-num', ships_captured: 2, status: 'completed' },
      { battle_id: 'cap-zero', ships_captured: 0, status: 'completed' },
      { battle_id: 'cap-blank', ships_captured: null, status: 'completed' },
    ],
    has_more: false,
    total: 3,
  });

  expect(listBattlesCell(stdout, 'cap-num', 'Captured')).toBe('2');
  expect(listBattlesCell(stdout, 'cap-zero', 'Captured')).toBe('0');
  expect(listBattlesCell(stdout, 'cap-blank', 'Captured')).toBe('');
  expect(stdout).not.toContain('null');
});

test('list_battles prefers system_name and formats Top with missing username or damage', () => {
  const named = renderListBattles({
    battles: [
      {
        battle_id: 'sys-name',
        system_id: 'sol',
        system_name: 'Sol',
        status: 'completed',
        top_damage: { username: 'Marlowe' },
      },
    ],
    has_more: false,
    total: 1,
  });
  expect(listBattlesCell(named, 'sys-name', 'System')).toBe('Sol');
  expect(listBattlesCell(named, 'sys-name', 'Top')).toBe('Marlowe (?)');

  const idOnly = renderListBattles({
    battles: [{ battle_id: 'sys-id', system_id: 'sol', status: 'completed', top_damage: { damage: 12 } }],
    has_more: false,
    total: 1,
  });
  expect(listBattlesCell(idOnly, 'sys-id', 'System')).toBe('sol');
  expect(listBattlesCell(idOnly, 'sys-id', 'Top')).toBe('? (12)');
});

test('list_battles keeps a row that sends private true', () => {
  const stdout = renderListBattles({
    battles: [
      { battle_id: 'frontier-battle', status: 'completed', private: true },
      { battle_id: 'public-battle', status: 'completed' },
    ],
    has_more: false,
    total: 2,
  });

  expect(stdout).toContain('Public battles: 2 of 2');
  expect(stdout).toContain('frontier-battle');
  expect(stdout).toContain('public-battle');
  expect(listBattlesColumns(stdout)).not.toContain('Private');
  expect(stdout).not.toContain('Private:');
});

test('list_battles prints station yes or no and omits the column when the key is absent', () => {
  const shown = renderListBattles({
    battles: [
      { battle_id: 'station-yes', has_station: true, status: 'completed' },
      { battle_id: 'station-no', has_station: false, status: 'completed' },
      { battle_id: 'station-missing', status: 'completed' },
    ],
    has_more: false,
    total: 3,
  });
  expect(listBattlesCell(shown, 'station-yes', 'Station')).toBe('yes');
  expect(listBattlesCell(shown, 'station-no', 'Station')).toBe('no');
  expect(listBattlesCell(shown, 'station-missing', 'Station')).toBe('');

  const omitted = renderListBattles({
    battles: [{ battle_id: 'station-none', status: 'completed' }],
    has_more: false,
    total: 1,
  });
  expect(listBattlesColumns(omitted)).not.toContain('Station');
});

test('list_battles wildlife row prints origin and active status without Ended', () => {
  const stdout = renderListBattles(listBattlesWildlifeFixture);
  const columns = listBattlesColumns(stdout);

  expect(stdout).toContain('Public battles: 1 of 1');
  expect(stdout).not.toContain('(more)');
  expect(stdout).not.toContain('Next:');
  expect(columns).not.toContain('Ended');
  expect(columns).not.toContain('Outcome');
  expect(columns).not.toContain('Side');
  expect(columns).not.toContain('Captured');
  expect(columns).toContain('Origin');
  expect(listBattlesCell(stdout, LIST_BATTLE_WILDLIFE_ID, 'Status')).toBe('active');
  expect(listBattlesCell(stdout, LIST_BATTLE_WILDLIFE_ID, 'Category')).toBe('wildlife');
  expect(listBattlesCell(stdout, LIST_BATTLE_WILDLIFE_ID, 'Origin')).toBe('aster_deep_belt');
  expect(columns).not.toContain('Origin name');
  expect(columns).not.toContain('Origin type');
  expect(listBattlesCell(stdout, LIST_BATTLE_WILDLIFE_ID, 'Destroyed')).toBe('0');
  expect(listBattlesCell(stdout, LIST_BATTLE_WILDLIFE_ID, 'Damage')).toBe('0');
  expect(stdout).not.toContain('=== Captures ===');
  expect(stdout).not.toContain('(None)');
});

test('list_battles adds Origin name and Origin type when any row sends a non-blank string', () => {
  const stdout = renderListBattles({
    battles: [
      {
        battle_id: 'named-poi',
        status: 'completed',
        origin_poi: 'sol_belt',
        origin_poi_name: 'Sol Belt',
        origin_poi_type: 'asteroid_belt',
      },
      {
        battle_id: 'hidden-poi',
        status: 'completed',
        origin_poi_name: 'an uncharted location',
        origin_poi_type: 'gas_cloud',
      },
      {
        battle_id: 'older-poi',
        status: 'completed',
      },
    ],
    has_more: false,
    total: 3,
  });
  const columns = listBattlesColumns(stdout);
  const origin = columns.indexOf('Origin');

  expect(origin).toBeGreaterThanOrEqual(0);
  expect(columns.indexOf('Origin name')).toBe(origin + 1);
  expect(columns.indexOf('Origin type')).toBe(origin + 2);
  expect(columns.indexOf('ID')).toBe(origin + 3);
  expect(columns).not.toContain('Participants');
  expect(listBattlesCell(stdout, 'named-poi', 'Origin')).toBe('sol_belt');
  expect(listBattlesCell(stdout, 'named-poi', 'Origin name')).toBe('Sol Belt');
  expect(listBattlesCell(stdout, 'named-poi', 'Origin type')).toBe('asteroid_belt');
  expect(listBattlesCell(stdout, 'hidden-poi', 'Origin')).toBe('');
  expect(listBattlesCell(stdout, 'hidden-poi', 'Origin name')).toBe('an uncharted location');
  expect(listBattlesCell(stdout, 'hidden-poi', 'Origin type')).toBe('gas_cloud');
  expect(listBattlesCell(stdout, 'older-poi', 'Origin')).toBe('');
  expect(listBattlesCell(stdout, 'older-poi', 'Origin name')).toBe('');
  expect(listBattlesCell(stdout, 'older-poi', 'Origin type')).toBe('');
});

test('list_battles prints Origin name and type without an Origin id column', () => {
  const stdout = renderListBattles({
    battles: [
      {
        battle_id: 'hidden-only',
        status: 'completed',
        origin_poi_name: 'an uncharted location',
        origin_poi_type: 'asteroid_belt',
      },
    ],
    has_more: false,
    total: 1,
  });
  const columns = listBattlesColumns(stdout);

  expect(columns).not.toContain('Origin');
  expect(columns).toContain('Origin name');
  expect(columns).toContain('Origin type');
  expect(columns).not.toContain('Participants');
  expect(listBattlesCell(stdout, 'hidden-only', 'Origin name')).toBe('an uncharted location');
  expect(listBattlesCell(stdout, 'hidden-only', 'Origin type')).toBe('asteroid_belt');
});

test('list_battles omits Origin name and Origin type when no row has a non-blank string', () => {
  const stdout = renderListBattles({
    battles: [
      {
        battle_id: 'blank-name',
        status: 'completed',
        origin_poi: 'sol_belt',
        origin_poi_name: '   ',
        origin_poi_type: 1,
      },
      { battle_id: 'missing-name', status: 'completed', origin_poi_name: '', origin_poi_type: null },
    ],
    has_more: false,
    total: 2,
  });
  const columns = listBattlesColumns(stdout);

  expect(columns).toContain('Origin');
  expect(columns).not.toContain('Origin name');
  expect(columns).not.toContain('Origin type');
  expect(columns).not.toContain('Participants');
  expect(listBattlesCell(stdout, 'blank-name', 'Origin')).toBe('sol_belt');
  expect(stdout).not.toContain('an uncharted location');
});

test('list_battles arena capture table omits Prize and Location', () => {
  const stdout = renderListBattles(listBattlesArenaCaptureFixture);
  const captures = sectionAfter(stdout, 'Captures');
  const header = captureHeader(captures);

  expect(listBattlesCell(stdout, LIST_BATTLE_ARENA_ID, 'Side')).toBe('3');
  expect(listBattlesCell(stdout, LIST_BATTLE_ARENA_ID, 'Destroyed')).toBe('0');
  expect(listBattlesCell(stdout, LIST_BATTLE_ARENA_ID, 'Top')).toBe('Probe (400)');
  expect(listBattlesTable(stdout)).not.toContain('Kestrel');
  expectNoPrizeOrLocation(header);
  expect(header).not.toContain('Kind');
  expect(header).toContain('Battle');
  expect(captureCell(captures, LIST_BATTLE_SHIP_ID, 'Boarding')).toBe(LIST_BATTLE_BOARDING_ID);
  expect(stdout).not.toContain('claim_prize');
  expect(stdout).not.toContain('...');
  expect(stdout).not.toContain('Next:');
});

test('list_battles empty and past-the-end pages do not print an empty table', () => {
  const empty = renderListBattles(listBattlesEmptyFixture);
  expect(empty).toContain('Public battles: 0 of 0');
  expect(empty).toContain('No battles.');
  expect(empty).not.toContain('No battles on this page.');
  expect(empty).not.toContain('(None)');
  expect(empty).not.toContain('=== Battles ===');
  expect(empty).not.toContain('=== Captures ===');
  expect(empty).not.toContain('Next:');

  const past = renderListBattles(listBattlesPastEndFixture);
  expect(past).toContain('Public battles: 0 of 4');
  expect(past).toContain('No battles on this page.');
  expect(past).not.toContain('No battles.\n');
  expect(past).not.toContain('(None)');
  expect(past).not.toContain('=== Battles ===');

  const noTotal = renderListBattles({ battles: [], has_more: false });
  expect(noTotal).toContain('Public battles: 0');
  expect(noTotal).toContain('No battles.');
  expect(noTotal).not.toContain(' of ');
  expect(noTotal).not.toContain('(None)');
});

test('list_battles echoes filters in parenthesis order and computes the next offset from returned rows', () => {
  const bare = renderListBattles(listBattlePage(2));
  expect(bare).toContain('Public battles: 2 of 928 (more)');
  expect(bare).not.toContain('Public battles (');
  expect(bare).not.toContain('Next:');

  const liveEmpty = renderListBattles(listBattlePage(2, {}));
  expect(liveEmpty).toContain('Public battles: 2 of 928 (more)');
  expect(liveEmpty).not.toContain('Public battles (');
  expect(liveEmpty).toContain('Next: spacemolt list_battles offset=2');

  const captured = renderListBattles(listBattlePage(1, { captured: true }));
  expect(captured).toContain('Public battles (captured): 1 of 928 (more)');
  expect(captured).toContain('Next: spacemolt list_battles offset=1 captured=true');
  expect(captured).not.toContain('limit=');

  const filtered = renderListBattles(
    listBattlePage(20, {
      search: 'Probe',
      category: 'arena',
      captured: true,
      limit: 20,
      offset: 20,
    }),
  );
  expect(filtered).toContain('Public battles (captured, category=arena, search=Probe): 20 of 928 (more)');
  expect(filtered.split('\n')[0]).not.toContain('limit=');
  expect(filtered.split('\n')[0]).not.toContain('offset=');
  expect(filtered).toContain(
    'Next: spacemolt list_battles search=Probe category=arena limit=20 offset=40 captured=true',
  );
  expect(filtered).not.toContain('list_battles_query');

  const systemFiltered = renderListBattles(
    listBattlePage(2, {
      search: 'Probe',
      category: 'arena',
      system: 'SoL',
      captured: true,
      limit: 20,
      offset: 20,
    }),
  );
  expect(systemFiltered).toContain(
    'Public battles (captured, category=arena, search=Probe, system=SoL): 2 of 928 (more)',
  );
  expect(systemFiltered).toContain(
    'Next: spacemolt list_battles search=Probe category=arena system=SoL limit=20 offset=22 captured=true',
  );
  expect(systemFiltered).not.toContain('system=sol');

  const shortPage = renderListBattles(listBattlePage(1, { limit: 20, offset: 0 }));
  expect(shortPage).toContain('Next: spacemolt list_battles limit=20 offset=1');
  expect(shortPage).not.toContain('offset=20');

  const negativeOffset = renderListBattles(listBattlePage(2, { offset: -5, limit: 20 }));
  expect(negativeOffset).toContain('Next: spacemolt list_battles limit=20 offset=2');

  const done = renderListBattles(listBattlePage(1, { captured: true, category: 'arena' }, { has_more: false }));
  expect(done).toContain('Public battles (captured, category=arena): 1 of 928');
  expect(done).not.toContain('(more)');
  expect(done).not.toContain('Next:');

  const nullPage = renderListBattles({
    battles: null,
    has_more: true,
    total: 0,
    list_battles_query: { captured: true, offset: 40 },
  });
  expect(nullPage).toContain('Public battles (captured): 0 of 0 (more)');
  expect(nullPage).toContain('No battles.');
  expect(nullPage).not.toContain('Next:');
  expect(nullPage).not.toContain('(None)');
});

test('list_battles prints an ungrouped total and keeps battles null in json and yaml', () => {
  const stdout = renderListBattles({
    battles: [{ battle_id: 'big', status: 'active', category: 'wildlife' }],
    has_more: true,
    total: 1525902,
  });
  expect(stdout).toContain('Public battles: 1 of 1525902 (more)');
  expect(stdout).not.toContain('1,525,902');

  const json = renderStructuredResult(
    'list_battles',
    structuredClone(listBattlesEmptyFixture),
    { ...options, format: 'json' },
    context,
  );
  expect(JSON.parse(json.stdout.join('\n'))).toEqual({ battles: null, has_more: false, total: 0 });

  const yaml = renderStructuredResult(
    'list_battles',
    structuredClone(listBattlesPastEndFixture),
    { ...options, format: 'yaml' },
    context,
  );
  const yamlText = yaml.stdout.join('\n');
  expect(yamlText).toContain('battles: null');
  expect(yamlText).not.toContain('list_battles_query');
  expect(yamlText).not.toContain('[]');
});

test('list_battles formatter ignores a dry-run preview and other commands that share has_more', () => {
  const preview = renderListBattles({
    dry_run: true,
    command: 'list_battles',
    method: 'GET',
    url: 'https://game.spacemolt.com/api/battles',
    payload: { captured: true, limit: 20 },
    server_request_sent: false,
    notes: ['No mutation was sent. This is a client-side route and payload preview.'],
  });
  expect(preview).toContain('=== Response ===');
  expect(preview).toContain('https://game.spacemolt.com/api/battles');
  expect(preview).not.toContain('Public battles');
  expect(preview).not.toContain('No battles');

  const log = renderStructuredResult('get_battle_log', { battles: null, has_more: true, total: 4 }, options, context);
  expect(log.stdout.join('\n')).not.toContain('Public battles');
});

function renderBattleList(fixture: Record<string, unknown>, extra: Partial<GlobalOptions> = {}): string {
  const rendered = renderStructuredResult('battle_list', structuredClone(fixture), { ...options, ...extra }, context);
  expect(rendered.success).toBe(true);
  return rendered.stdout.join('\n');
}

test('battle list reuses public columns and prints total as sent', () => {
  const stdout = renderBattleList(battleListFixture);
  expect(stdout).toContain('Battles: 2 of 928 (more)');
  expect(stdout).not.toContain('Public battles');
  expect(stdout).not.toContain('Next:');
  expect(stdout).not.toContain('list_battles');
  expect(stdout).not.toContain('your_ships');
  expect(stdout).not.toContain('unknown system');
  expect(listBattlesColumns(stdout)).toEqual([
    'Ended',
    'System',
    'Category',
    'Status',
    'Outcome',
    'Side',
    'Pilots',
    'Ticks',
    'Destroyed',
    'Captured',
    'Damage',
    'Top',
    'Station',
    'Origin',
    'Origin name',
    'Origin type',
    'ID',
  ]);
  expect(listBattlesCell(stdout, LIST_BATTLE_VICTORY_ID, 'System')).toBe('Sol');
  expect(listBattlesCell(stdout, LIST_BATTLE_VICTORY_ID, 'Origin')).toBe('sol_belt');
  expect(listBattlesCell(stdout, LIST_BATTLE_DRAW_ID, 'System')).toBe('');
  expect(listBattlesCell(stdout, LIST_BATTLE_DRAW_ID, 'Side')).toBe('');
  expect(listBattlesCell(stdout, LIST_BATTLE_DRAW_ID, 'Captured')).toBe('');
  expect(stdout).not.toContain('your_ships');
});

test('battle list empty page names this page and does not recompute total', () => {
  const empty = renderBattleList({ battles: [], has_more: false, total: 0 });
  expect(empty).toContain('Battles: 0 of 0');
  expect(empty).toContain('No battles on this page.');
  expect(empty).not.toContain('No battles.');
  expect(empty).not.toContain('=== Battles ===');
  expect(empty).not.toContain('Next:');

  const stale = renderBattleList({
    battles: [{ battle_id: 'one', status: 'active', category: 'pvp', system_id: '' }],
    has_more: false,
    total: 0,
  });
  expect(stale).toContain('Battles: 1 of 0');
  expect(stale).not.toContain('unknown system');
  expect(stale).not.toContain('1 of 1');

  const big = renderBattleList({
    battles: [{ battle_id: 'big', status: 'active', category: 'pvp' }],
    has_more: true,
    total: 100000,
  });
  expect(big).toContain('Battles: 1 of 100000 (more)');
  expect(big).not.toContain('100,000');
  expect(big).not.toContain('minute');
});

test('battle list next line uses sent filters and the spec page, not the row count', () => {
  const omitted = renderBattleList({
    battles: [{ battle_id: 'row-0', status: 'active', category: 'pvp' }],
    has_more: true,
    total: 40,
    battle_list_query: {},
  });
  expect(omitted).toContain('Next: spacemolt battle list offset=20');
  expect(omitted).not.toContain('offset=1');
  expect(omitted).not.toContain('list_battles');
  expect(omitted).not.toContain('status=');

  const filtered = renderBattleList({
    battles: [{ battle_id: 'row-0', status: 'completed', category: 'pvp' }],
    has_more: true,
    total: 80,
    battle_list_query: {
      status: 'all',
      category: 'pvp',
      search: ' Probe ',
      system: 'SoL',
      station: false,
      captured: false,
      limit: 50,
      offset: 10,
    },
  });
  expect(filtered).toContain(
    'Next: spacemolt battle list status=all category=pvp search= Probe  system=SoL station=false captured=false limit=50 offset=60',
  );
  expect(filtered).not.toContain('offset=11');
  expect(filtered).not.toContain('offset=10');
  expect(filtered).not.toContain('system=sol');
  expect(filtered).not.toContain('list_battles');

  const emptyMore = renderBattleList({
    battles: [],
    has_more: true,
    total: 4,
    battle_list_query: { limit: 20, offset: 40 },
  });
  expect(emptyMore).toContain('No battles on this page.');
  expect(emptyMore).toContain('Next: spacemolt battle list limit=20 offset=60');

  const done = renderBattleList({
    battles: [],
    has_more: false,
    total: 0,
    battle_list_query: { captured: false },
  });
  expect(done).not.toContain('Next:');

  const ships = renderBattleList({
    battles: [
      {
        battle_id: 'owned',
        status: 'active',
        category: 'pvp',
        system_id: '',
        your_ships: [{ id: 'ship-secret', name: 'NotYourShipColumn', kind: 'player', status: 'fighting' }],
      },
    ],
    has_more: false,
    total: 1,
  });
  expect(ships).not.toContain('Your ships');
  expect(ships).not.toContain('NotYourShipColumn');
  expect(ships).not.toContain('unknown system');
  expect(listBattlesColumns(ships)).not.toContain('Your ships');
});

function renderBattleSubscribe(fixture: Record<string, unknown>): string {
  const rendered = renderStructuredResult('battle_subscribe', structuredClone(fixture), options, context);
  expect(rendered.success).toBe(true);
  return rendered.stdout.join('\n');
}

test('battle subscribe prints the message, battle list columns, and your ships', () => {
  const stdout = renderBattleSubscribe(battleSubscribeFixture);
  expect(stdout).toContain('Subscribed to your battles.');
  expect(stdout).not.toContain('OK:');
  expect(stdout).not.toContain('No battles are in progress.');
  expect(listBattlesColumns(stdout)).toEqual([
    'System',
    'Category',
    'Status',
    'Outcome',
    'Pilots',
    'Ticks',
    'Destroyed',
    'Captured',
    'Damage',
    'Top',
    'Station',
    'Origin',
    'Origin name',
    'Origin type',
    'ID',
  ]);
  expect(stdout).toContain('=== Your ships ===');
  expect(stdout).toContain('Marlowe');
  expect(stdout).toContain('pilot-1');
  expect(stdout).toContain('station-1');
  expect(stdout).toContain('faction-1');
  expect(stdout).toContain('yes');
  expect(stdout).toContain('no');
  const ships = stdout.split('=== Your ships ===')[1] ?? '';
  expect(ships).toContain('Pilot');
  expect(ships).toContain('Faction');
  expect(ships).not.toContain('unknown system');
});

test('battle subscribe prints an empty feed and does not require a fixed action', () => {
  const empty = renderBattleSubscribe({
    action: 'not_subscribe_battles',
    message: '  Watching.  ',
    active: [],
  });
  expect(empty).toContain('  Watching.  ');
  expect(empty).toContain('No battles are in progress.');
  expect(empty).not.toContain('OK:');
  expect(empty).not.toContain('=== Battles ===');
  expect(empty).not.toContain('=== Your ships ===');

  const blank = renderBattleSubscribe({ action: 'subscribe_battles', message: '   ', active: [] });
  expect(blank).toBe('No battles are in progress.');
  expect(blank).not.toContain('OK:');

  const omittedPilot = renderBattleSubscribe({
    action: 'other',
    message: 'One battle.',
    active: [
      {
        battle_id: 'owned',
        status: 'active',
        category: 'pvp',
        system_id: 'sol',
        system_name: 'Sol',
        your_ships: [{ id: 'drone-1', name: 'Scout', kind: 'drone', side_id: 0, status: 'left', own: false }],
      },
    ],
  });
  expect(omittedPilot).toContain('One battle.');
  expect(omittedPilot).toContain('Scout');
  expect(omittedPilot).not.toContain('Pilot');
  expect(omittedPilot).not.toContain('Faction');
  expect(omittedPilot.split('=== Your ships ===')[1]).toContain('no');

  const dry = renderStructuredResult(
    'battle_subscribe',
    { dry_run: true, command: 'battle_subscribe', payload: {}, active: [], message: 'hidden' },
    options,
    context,
  );
  expect(dry.stdout.join('\n')).toContain('=== Response ===');
  expect(dry.stdout.join('\n')).not.toContain('No battles are in progress.');
});

test('battle unsubscribe prints the message as sent', () => {
  const stdout = renderStructuredResult(
    'battle_unsubscribe',
    structuredClone(battleUnsubscribeFixture),
    options,
    context,
  );
  expect(stdout.success).toBe(true);
  expect(stdout.stdout.join('\n')).toBe('Battle feed stopped.');
  expect(stdout.stdout.join('\n')).not.toContain('OK:');

  const spaced = renderStructuredResult(
    'battle unsubscribe',
    { action: 'nope', message: '  Stopped.  ' },
    options,
    context,
  );
  expect(spaced.stdout.join('\n')).toBe('  Stopped.  ');

  const blank = renderStructuredResult(
    'battle_unsubscribe',
    { action: 'unsubscribe_battles', message: '' },
    options,
    context,
  );
  expect(blank.success).toBe(true);
  expect(blank.stdout.join('\n')).toBe('');
  expect(blank.stdout.join('\n')).not.toContain('OK:');
});

test('read_note prints the author and does not print value or a derived length', () => {
  const stdout = renderCommand('note_read', {
    note_id: 'note-1',
    title: 'Ore contract',
    content: 'abc',
    created_by: 'Ada Vale',
    created_at: '2026-05-28T12:00:00Z',
    updated_at: '2026-05-29T12:00:00Z',
    value: 250,
    content_length: 3,
  });
  expect(stdout).toContain('Author: Ada Vale');
  expect(stdout).toContain('Content:');
  expect(stdout).toContain('abc');
  expect(stdout).not.toContain('Value');
  expect(stdout).not.toContain('250');
  expect(stdout).not.toContain('Length');
  expect(stdout).not.toContain('content_length');
});

test('get_notes prints rows in array order, including length 0 and a false has_more', () => {
  const stdout = renderCommand('note_list', {
    notes: [
      {
        title: 'Second later',
        note_id: 'note-b',
        created_by: 'Ada',
        content_length: 0,
        created_at: '2026-05-29T08:15:00Z',
        value: 9,
        content: 'secret body',
      },
      {
        title: 'First kept',
        note_id: 'note-a',
        created_by: 'Marlowe',
        content_length: 12,
        created_at: '',
      },
      {
        note_id: 'note-c',
        created_by: 'Ibis',
        content_length: 4,
        created_at: 12,
      },
    ],
    page: 0,
    page_size: 0,
    total_count: 0,
    has_more: false,
  });
  const lines = stdout.split('\n');
  const header = lines.find((line) => line.includes('Title') && line.includes('Length')) ?? '';
  const row = (id: string) => lines.find((line) => line.includes(id)) ?? '';
  expect(stdout.indexOf('Second later')).toBeLessThan(stdout.indexOf('First kept'));
  expect(stdout.indexOf('First kept')).toBeLessThan(stdout.indexOf('note-c'));
  expect(header).toContain('Note ID');
  expect(header).toContain('Author');
  expect(header).toContain('Created');
  expect(row('note-b')).toContain('Ada');
  expect(row('note-b')).toContain('2026-05-29T08:15:00Z');
  expect(row('note-b')).toMatch(/\|\s*0\s*\|/);
  expect(row('note-b')).not.toContain('secret body');
  expect(row('note-b')).not.toContain('| 9');
  expect(row('note-a')).not.toContain('T');
  expect(row('note-c')).not.toContain('12');
  expect(stdout).toContain('Page: 0');
  expect(stdout).toContain('Page size: 0');
  expect(stdout).toContain('Total count: 0');
  expect(stdout).toContain('Has more: no');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_notes leaves an omitted page key and an omitted created column blank', () => {
  const stdout = renderCommand('note_list', {
    notes: [{ title: 'Bare', note_id: 'note-z', content_length: 1 }],
    page_size: 20,
    has_more: true,
  });
  const header = stdout.split('\n').find((line) => line.includes('Title')) ?? '';
  expect(stdout).not.toContain('Page:');
  expect(stdout).not.toContain('Total count');
  expect(stdout).toContain('Page size: 20');
  expect(stdout).toContain('Has more: yes');
  expect(header).not.toContain('Created');
  expect(stdout).toContain('Bare');
  expect(stdout).toContain('note-z');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_notes does not format a dry-run preview notes array', () => {
  const stdout = renderCommand('note_list', {
    dry_run: true,
    command: 'note_list',
    url: 'https://game.spacemolt.com/api/v2/spacemolt_social/get_notes',
    notes: ['No mutation was sent. This is a client-side route and payload preview.'],
  });
  expect(stdout).toContain('=== Response ===');
  expect(stdout).toContain('No mutation was sent');
  expect(stdout).not.toContain('=== Notes ===');
});

test('note read and note list match the spaced display name', () => {
  const read = renderCommand('note read', {
    note_id: 'note-1',
    title: 'Ore contract',
    content: 'abc',
    created_by: 'Ada Vale',
  });
  expect(read).toContain('Author: Ada Vale');
  expect(read).toContain('=== Note: Ore contract ===');
  expect(read).not.toContain('=== Response ===');

  const list = renderCommand('note list', {
    notes: [{ title: 'Bare', note_id: 'note-z', content_length: 0 }],
    has_more: false,
  });
  expect(list).toContain('Bare');
  expect(list).toContain('note-z');
  expect(list).toContain('| 0');
  expect(list).toContain('Has more: no');
  expect(list).not.toContain('=== Response ===');
});
