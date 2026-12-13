import { emitLine, formatter, isRecord, type ResultFormatter } from './helpers.ts';

type FieldKind = 'string' | 'number' | 'boolean' | 'strings';

const TREATY_COMMANDS = [
  'faction_treaty_accept',
  'faction_treaty_amend',
  'faction_treaty_cancel',
  'faction_treaty_counter',
  'faction_treaty_declare',
  'faction_treaty_decline',
  'faction_treaty_list',
  'faction_treaty_propose',
  'faction_treaty_public',
  'faction_treaty_revoke',
  'faction_treaty_view',
  'faction_treaty_withdraw',
] as const;

const TREATY_FIELDS: ReadonlyArray<readonly [string, FieldKind]> = [
  ['id', 'string'],
  ['kind', 'string'],
  ['name', 'string'],
  ['status', 'string'],
  ['version', 'number'],
  ['public', 'boolean'],
  ['proposed_by', 'string'],
  ['created_at', 'string'],
  ['declaration_type', 'string'],
  ['duration_days', 'number'],
  ['preamble', 'string'],
  ['closing', 'string'],
  ['signed_at', 'string'],
  ['ends_at', 'string'],
  ['ended_at', 'string'],
  ['ended_by', 'string'],
  ['end_reason', 'string'],
  ['next_tribute_at', 'string'],
  ['war_id', 'string'],
  ['signed_by', 'strings'],
];

const PARTY_FIELDS: ReadonlyArray<readonly [string, FieldKind]> = [
  ['label', 'string'],
  ['faction_id', 'string'],
];

const CLAUSE_FIELDS: ReadonlyArray<readonly [string, FieldKind]> = [
  ['type', 'string'],
  ['grantor', 'string'],
  ['recipients', 'strings'],
  ['systems', 'strings'],
  ['system_names', 'strings'],
  ['text', 'string'],
  ['base_id', 'string'],
  ['gate_id', 'string'],
  ['credits', 'number'],
  ['fee_bps', 'number'],
  ['price', 'number'],
  ['mode', 'string'],
  ['intel', 'string'],
  ['services', 'strings'],
  ['war_id', 'string'],
];

const VERSION_FIELDS: ReadonlyArray<readonly [string, FieldKind]> = [
  ['version', 'number'],
  ['proposed_by', 'string'],
  ['at', 'string'],
  ['name', 'string'],
  ['public', 'boolean'],
  ['add_parties', 'strings'],
  ['left_parties', 'strings'],
];

const WAR_FIELDS: ReadonlyArray<readonly [string, FieldKind]> = [
  ['war_id', 'string'],
  ['faction_id', 'string'],
  ['enemy_faction_id', 'string'],
  ['enemy_label', 'string'],
];

const PAYMENT_FIELDS: ReadonlyArray<readonly [string, FieldKind]> = [
  ['kind', 'string'],
  ['from_faction_id', 'string'],
  ['to_faction_id', 'string'],
  ['credits', 'number'],
];

function sentNumber(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

function fieldLines(record: Record<string, unknown>, fields: ReadonlyArray<readonly [string, FieldKind]>): string[] {
  const lines: string[] = [];
  for (const [key, kind] of fields) {
    if (!Object.hasOwn(record, key)) continue;
    const value = record[key];
    if (kind === 'boolean') {
      if (typeof value === 'boolean') lines.push(`${key}: ${value ? 'yes' : 'no'}`);
      continue;
    }
    if (kind === 'number') {
      const text = sentNumber(value);
      if (text !== undefined) lines.push(`${key}: ${text}`);
      continue;
    }
    if (kind === 'strings') {
      if (!Array.isArray(value)) continue;
      const items = value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
      if (items.length > 0) lines.push(`${key}: ${items.join(', ')}`);
      continue;
    }
    if (typeof value !== 'string' || value.trim() === '') continue;
    const parts = value.split(/\r?\n/);
    if (parts.length === 1) {
      lines.push(`${key}: ${value}`);
      continue;
    }
    lines.push(`${key}:`);
    for (const part of parts) lines.push(`  ${part}`);
  }
  return lines;
}

function emitBlock(indent: string, lines: string[]): void {
  if (lines.length === 0) return;
  emitLine(`${indent}- ${lines[0]}`);
  const pad = `${indent}  `;
  for (const line of lines.slice(1)) emitLine(`${pad}${line}`);
}

function clauseBlocks(value: unknown): string[][] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .map((clause) => fieldLines(clause, CLAUSE_FIELDS))
    .filter((lines) => lines.length > 0);
}

function versionLines(record: Record<string, unknown>): string[] {
  const lines = fieldLines(record, VERSION_FIELDS);
  if (!Object.hasOwn(record, 'clauses') || !Array.isArray(record.clauses)) return lines;
  lines.push('clauses:');
  for (const block of clauseBlocks(record.clauses)) {
    lines.push(`  - ${block[0]}`);
    for (const line of block.slice(1)) lines.push(`    ${line}`);
  }
  return lines;
}

function partyBlocks(value: unknown): string[][] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .map((party) => fieldLines(party, PARTY_FIELDS))
    .filter((lines) => lines.length > 0);
}

function emitParties(indent: string, treaty: Record<string, unknown>): void {
  if (!Object.hasOwn(treaty, 'parties') || !Array.isArray(treaty.parties)) return;
  emitLine(`${indent}parties:`);
  for (const block of partyBlocks(treaty.parties)) emitBlock(`${indent}  `, block);
}

function emitInvited(indent: string, treaty: Record<string, unknown>): void {
  if (!Object.hasOwn(treaty, 'invited')) return;
  const blocks = partyBlocks(treaty.invited);
  if (blocks.length === 0) return;
  emitLine(`${indent}invited:`);
  for (const block of blocks) emitBlock(`${indent}  `, block);
}

function emitClauses(indent: string, treaty: Record<string, unknown>): void {
  if (!Object.hasOwn(treaty, 'clauses') || !Array.isArray(treaty.clauses)) return;
  emitLine(`${indent}clauses:`);
  for (const block of clauseBlocks(treaty.clauses)) emitBlock(`${indent}  `, block);
}

function emitAmendment(indent: string, treaty: Record<string, unknown>): void {
  if (!Object.hasOwn(treaty, 'amendment') || !isRecord(treaty.amendment)) return;
  emitLine(`${indent}amendment:`);
  for (const line of versionLines(treaty.amendment)) emitLine(`${indent}  ${line}`);
}

function emitHistory(indent: string, treaty: Record<string, unknown>): void {
  if (!Object.hasOwn(treaty, 'history') || !Array.isArray(treaty.history)) return;
  emitLine(`${indent}history:`);
  for (const entry of treaty.history) {
    if (!isRecord(entry)) continue;
    emitBlock(`${indent}  `, versionLines(entry));
  }
}

function emitRenderedText(treaty: Record<string, unknown>): void {
  if (!Object.hasOwn(treaty, 'rendered_text')) return;
  const text = treaty.rendered_text;
  if (typeof text !== 'string' || text.trim() === '') return;
  emitLine('rendered_text:');
  for (const line of text.split(/\r?\n/)) emitLine(line);
}

function emitTreaty(treaty: Record<string, unknown>): void {
  emitLine('Treaty:');
  for (const line of fieldLines(treaty, TREATY_FIELDS)) emitLine(`  ${line}`);
  emitParties('  ', treaty);
  emitInvited('  ', treaty);
  emitClauses('  ', treaty);
  emitAmendment('  ', treaty);
  emitHistory('  ', treaty);
  emitRenderedText(treaty);
}

function emitTopString(label: string, value: unknown): boolean {
  if (typeof value !== 'string' || value.trim() === '') return false;
  const lines = value.split(/\r?\n/);
  if (lines.length === 1) {
    emitLine(`${label}: ${value}`);
    return true;
  }
  emitLine(`${label}:`);
  for (const line of lines) emitLine(line);
  return true;
}

function emitRecordSection(
  title: string,
  value: unknown,
  fields: ReadonlyArray<readonly [string, FieldKind]>,
  gap: boolean,
): boolean {
  if (!Array.isArray(value) || value.length === 0) return false;
  const blocks = value
    .filter(isRecord)
    .map((record) => fieldLines(record, fields))
    .filter((lines) => lines.length > 0);
  if (blocks.length === 0) return false;
  if (gap) emitLine('');
  emitLine(`${title}:`);
  for (const lines of blocks) emitBlock('  ', lines);
  return true;
}

function formatTreatyResult(result: Record<string, unknown>): boolean {
  const treaties = result.treaties;
  const hasTreaties = Array.isArray(treaties);
  const hasTreaty = isRecord(result.treaty);
  if (!hasTreaties && !hasTreaty) return false;

  let printed = emitTopString('action', result.action);
  if (emitTopString('message', result.message)) printed = true;

  const items = hasTreaties ? treaties.filter(isRecord) : [result.treaty as Record<string, unknown>];
  for (const item of items) {
    if (printed) emitLine('');
    emitTreaty(item);
    printed = true;
  }

  for (const [title, key, fields] of [
    ['Ended wars', 'ended_wars', WAR_FIELDS],
    ['Joined wars', 'joined_wars', WAR_FIELDS],
    ['Payments', 'payments', PAYMENT_FIELDS],
  ] as const) {
    if (emitRecordSection(title, result[key], fields, printed)) printed = true;
  }
  return true;
}

export const treatyFormatters: ResultFormatter[] = [formatter(formatTreatyResult, { commands: TREATY_COMMANDS })];
