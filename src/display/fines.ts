import { emitCompactTable, emitLine, isRecord, namedFormatter, type ResultFormatter } from './helpers.ts';

function nonBlank(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

function finiteIntegerText(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined;
  return Object.is(value, -0) ? '0' : String(value);
}

function recordItems(value: unknown): Record<string, unknown>[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter(isRecord);
  return items.length > 0 ? items : undefined;
}

const TEXT_KEYS = [
  'fine_id',
  'faction_id',
  'officer_id',
  'player_id',
  'system_id',
  'law',
  'alleged_at',
  'issued_at',
  'status',
  'closed_at',
] as const;

const FINE_COLUMNS: Array<[string, string[]]> = [
  ['Fine', ['fine_id']],
  ['Faction', ['faction_id']],
  ['Officer', ['officer_id']],
  ['Player', ['player_id']],
  ['System', ['system_id']],
  ['Law', ['law']],
  ['Credits', ['credits']],
  ['Alleged', ['alleged_at']],
  ['Issued', ['issued_at']],
  ['Status', ['status']],
  ['Closed', ['closed_at']],
];

function fineDisplayRow(fine: Record<string, unknown>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const key of TEXT_KEYS) {
    const text = nonBlank(fine[key]);
    if (text !== undefined) row[key] = text;
  }
  const credits = finiteIntegerText(fine.credits);
  if (credits !== undefined) row.credits = credits;
  return row;
}

function emitFineTable(title: string, fines: readonly Record<string, unknown>[]): void {
  if (fines.length === 0) return;
  emitCompactTable(
    title,
    fines.map((fine) => fineDisplayRow(fine)),
    FINE_COLUMNS,
    { maxCellWidth: Number.POSITIVE_INFINITY },
  );
}

const TREATY_TEXT_KEYS = ['treaty_id', 'debtor', 'promise', 'evidence', 'remedy', 'deadline'] as const;

/** Treaty object only. Blank strings, omitted keys, and non-integers print nothing. */
function emitTreatyBlocks(fines: readonly Record<string, unknown>[]): void {
  for (const fine of fines) {
    if (!isRecord(fine.treaty)) continue;
    const treaty = fine.treaty;
    const fineId = nonBlank(fine.fine_id);
    emitLine('');
    emitLine(fineId !== undefined ? `Treaty ${fineId}:` : 'Treaty:');
    for (const key of TREATY_TEXT_KEYS) {
      const text = nonBlank(treaty[key]);
      if (text !== undefined) emitLine(`  ${key}: ${text}`);
    }
    const version = finiteIntegerText(treaty.version);
    if (version !== undefined) emitLine(`  version: ${version}`);
    const defaultedAt = nonBlank(treaty.defaulted_at);
    if (defaultedAt !== undefined) emitLine(`  defaulted_at: ${defaultedAt}`);
  }
}

function emitGetFinesHeader(result: Record<string, unknown>): void {
  if (typeof result.issued === 'boolean') emitLine(`Issued: ${result.issued ? 'yes' : 'no'}`);
  const page = finiteIntegerText(result.page);
  if (page !== undefined) emitLine(`Page: ${page}`);
  const total = finiteIntegerText(result.total);
  if (total !== undefined) emitLine(`Total: ${total}`);
}

/** Always claims the command so an empty notice list does not fall through to the raw payload. */
function formatGetFines(result: Record<string, unknown>): boolean {
  emitGetFinesHeader(result);
  const fines = recordItems(result.fines) ?? [];
  emitFineTable('Fines', fines);
  emitTreatyBlocks(fines);
  return true;
}

/** Always claims the command. An omitted fine prints nothing, including no server result prose. */
function formatFineAction(result: Record<string, unknown>): boolean {
  if (isRecord(result.fine)) {
    emitFineTable('Fine', [result.fine]);
    emitTreatyBlocks([result.fine]);
  }
  return true;
}

export const fineFormatters: ResultFormatter[] = [
  namedFormatter('faction_get_fines', ['fines', 'issued', 'page', 'total'], formatGetFines, {
    commands: ['faction_get_fines'],
  }),
  namedFormatter('faction_fine', ['fine'], formatFineAction, {
    commands: ['faction_issue_fine', 'faction_pay_fine', 'faction_waive_fine'],
  }),
];
