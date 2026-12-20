import { emitLine, formatter, isRecord, type ResultFormatter } from './helpers.ts';
import { claimLawListLines } from './local-laws.ts';

type FieldKind = 'string' | 'number' | 'integer' | 'boolean' | 'strings' | 'claim_laws';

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
  ['missed_tributes', 'integer'],
  ['last_missed_tribute_at', 'string'],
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
  ['claimant', 'string'],
  ['claimant_label', 'string'],
  ['systems', 'strings'],
  ['system_names', 'strings'],
  ['right', 'string'],
  ['cargo', 'strings'],
  ['fitted', 'strings'],
  ['species', 'strings'],
  ['brands', 'strings'],
  ['laws', 'claim_laws'],
  ['law_schedule', 'claim_laws'],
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

function finiteIntegerText(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined;
  return Object.is(value, -0) ? '0' : String(value);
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
    if (kind === 'number' || kind === 'integer') {
      const text = kind === 'integer' ? finiteIntegerText(value) : sentNumber(value);
      if (text !== undefined) lines.push(`${key}: ${text}`);
      continue;
    }
    if (kind === 'strings') {
      if (!Array.isArray(value)) continue;
      const items = value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
      if (items.length > 0) lines.push(`${key}: ${items.join(', ')}`);
      continue;
    }
    if (kind === 'claim_laws') {
      const lawLines = claimLawListLines(key, value);
      if (lawLines) lines.push(...lawLines);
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

const DIFF_KEYS = [
  'action',
  'treaty_id',
  'from_version',
  'to_version',
  'pending',
  'changes',
  'added_clauses',
  'removed_clauses',
  'added_parties',
  'removed_parties',
] as const;

function sentStringLines(key: string, value: string): string[] {
  const parts = value.split(/\r?\n/);
  if (parts.length === 1) return [value === '' ? `${key}:` : `${key}: ${value}`];
  return [`${key}:`, ...parts.map((part) => `  ${part}`)];
}

function emitNonBlankString(key: string, value: unknown): void {
  if (typeof value !== 'string' || value.trim() === '') return;
  for (const line of sentStringLines(key, value)) emitLine(line);
}

function emitFiniteInteger(key: string, value: unknown): void {
  const text = finiteIntegerText(value);
  if (text !== undefined) emitLine(`${key}: ${text}`);
}

function emitBooleanYesNo(key: string, value: unknown): void {
  if (typeof value === 'boolean') emitLine(`${key}: ${value ? 'yes' : 'no'}`);
}

function emitStringList(key: string, value: unknown): void {
  if (!Array.isArray(value)) return;
  const items = value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
  if (items.length > 0) emitLine(`${key}: ${items.join(', ')}`);
}

function changeBlocks(value: unknown): string[][] {
  if (!Array.isArray(value)) return [];
  const blocks: string[][] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const field = item.field;
    if (typeof field !== 'string' || field.trim() === '') continue;
    const lines = sentStringLines('field', field);
    if (Object.hasOwn(item, 'before') && typeof item.before === 'string') {
      lines.push(...sentStringLines('before', item.before));
    }
    if (Object.hasOwn(item, 'after') && typeof item.after === 'string') {
      lines.push(...sentStringLines('after', item.after));
    }
    blocks.push(lines);
  }
  return blocks;
}

function emitChangeSection(value: unknown): void {
  const blocks = changeBlocks(value);
  if (blocks.length === 0) return;
  emitLine('changes:');
  for (const block of blocks) emitBlock('  ', block);
}

function emitClauseSection(title: string, value: unknown): void {
  const blocks = clauseBlocks(value);
  if (blocks.length === 0) return;
  emitLine(`${title}:`);
  for (const block of blocks) emitBlock('  ', block);
}

function formatTreatyDiff(result: Record<string, unknown>): boolean {
  if (!DIFF_KEYS.some((key) => Object.hasOwn(result, key))) return false;

  if (Object.hasOwn(result, 'action')) emitNonBlankString('action', result.action);
  if (Object.hasOwn(result, 'treaty_id')) emitNonBlankString('treaty_id', result.treaty_id);
  if (Object.hasOwn(result, 'from_version')) emitFiniteInteger('from_version', result.from_version);
  if (Object.hasOwn(result, 'to_version')) emitFiniteInteger('to_version', result.to_version);
  if (Object.hasOwn(result, 'pending')) emitBooleanYesNo('pending', result.pending);
  if (Object.hasOwn(result, 'changes')) emitChangeSection(result.changes);
  if (Object.hasOwn(result, 'added_clauses')) emitClauseSection('added_clauses', result.added_clauses);
  if (Object.hasOwn(result, 'removed_clauses')) emitClauseSection('removed_clauses', result.removed_clauses);
  if (Object.hasOwn(result, 'added_parties')) emitStringList('added_parties', result.added_parties);
  if (Object.hasOwn(result, 'removed_parties')) emitStringList('removed_parties', result.removed_parties);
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

export const treatyFormatters: ResultFormatter[] = [
  formatter(formatTreatyResult, { commands: TREATY_COMMANDS }),
  formatter(formatTreatyDiff, { commands: ['faction_treaty_diff'] }),
];
