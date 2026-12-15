import { c, emitLine, isRecord, namedFormatter, type ResultFormatter } from './helpers.ts';

function nonBlank(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

function finiteIntegerText(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined;
  return Object.is(value, -0) ? '0' : String(value);
}

function nonBlankStrings(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
  return items.length > 0 ? items : undefined;
}

function recordItems(value: unknown): Record<string, unknown>[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter(isRecord);
  return items.length > 0 ? items : undefined;
}

function emitRight(indent: string, claim: Record<string, unknown>): void {
  if (typeof claim.right !== 'string') return;
  emitLine(claim.right === '' ? `${indent}Right:` : `${indent}Right: ${claim.right}`);
}

/** ClaimLaw lines. An omitted key, an empty array, or an array with no object prints nothing. */
export function claimLawListLines(label: string, value: unknown): string[] | undefined {
  const laws = recordItems(value);
  if (!laws) return undefined;
  const lines = [`${label}:`];
  for (const law of laws) {
    const parts: string[] = [];
    const type = nonBlank(law.type);
    if (type !== undefined) parts.push(`Type: ${type}`);
    const fine = finiteIntegerText(law.fine);
    if (fine !== undefined) parts.push(`Fine: ${fine}`);
    const effective = nonBlank(law.effective_at);
    if (effective !== undefined) parts.push(`Effective: ${effective}`);
    if (law.all_wild === true) parts.push('All wild: yes');
    for (const [partLabel, key] of [
      ['Cargo', 'cargo'],
      ['Fitted', 'fitted'],
      ['Species', 'species'],
      ['Brands', 'brands'],
    ] as const) {
      const items = nonBlankStrings(law[key]);
      if (items) parts.push(`${partLabel}: ${items.join(', ')}`);
    }
    const maxGuns = finiteIntegerText(law.max_guns);
    if (maxGuns !== undefined) parts.push(`Max guns: ${maxGuns}`);
    lines.push(parts.length > 0 ? `  - ${parts.join(', ')}` : '  -');
  }
  return lines;
}

function emitLawList(indent: string, label: string, value: unknown): void {
  const lines = claimLawListLines(label, value);
  if (!lines) return;
  for (const line of lines) emitLine(`${indent}${line}`);
}

function emitEnforcement(indent: string, value: unknown): void {
  if (!isRecord(value)) return;
  emitLine(`${indent}Enforcement:`);
  const control = finiteIntegerText(value.control);
  if (control !== undefined) emitLine(`${indent}  Control: ${control}`);
  const helping = nonBlankStrings(value.helping);
  if (helping) emitLine(`${indent}  Helping: ${helping.join(', ')}`);
  const hurting = nonBlankStrings(value.hurting);
  if (hurting) emitLine(`${indent}  Hurting: ${hurting.join(', ')}`);
}

function emitClaim(claim: Record<string, unknown>, indent: string): void {
  const head: string[] = [];
  const tag = nonBlank(claim.faction_tag);
  const id = nonBlank(claim.faction_id);
  if (tag !== undefined) head.push(`Tag: ${tag}`);
  if (id !== undefined) head.push(`ID: ${id}`);
  emitLine(head.length > 0 ? `${indent}- ${head.join(', ')}` : `${indent}-`);
  const body = `${indent}  `;
  emitRight(body, claim);
  emitLawList(body, 'Laws', claim.laws);
  emitLawList(body, 'Scheduled', claim.scheduled);
  emitLawList(body, 'Licenses', claim.licenses);
  const exemptions = nonBlankStrings(claim.exemptions);
  if (exemptions) emitLine(`${body}Exemptions: ${exemptions.join(', ')}`);
  emitEnforcement(body, claim.enforcement);
}

function emitClaimList(claims: readonly Record<string, unknown>[], indent: string): void {
  for (const claim of claims) emitClaim(claim, indent);
}

/** One Local laws block. An omitted, empty, or non-object list prints nothing. */
export function emitLocalLawsBlock(
  claims: unknown,
  options?: { leadingNewline?: boolean; claimIndent?: string },
): boolean {
  const objects = recordItems(claims);
  if (!objects) return false;
  const heading = `${c.bright}Local laws:${c.reset}`;
  emitLine(options?.leadingNewline ? `\n${heading}` : heading);
  emitClaimList(objects, options?.claimIndent ?? '  ');
  return true;
}

/** After the route table. A step that omits local_laws, or sends no claim object, prints no laws. */
export function emitRouteStepLocalLaws(route: unknown): boolean {
  if (!Array.isArray(route)) return false;
  const steps: Array<{ label?: string; claims: Record<string, unknown>[] }> = [];
  for (const step of route) {
    if (!isRecord(step)) continue;
    const claims = recordItems(step.local_laws);
    if (!claims) continue;
    steps.push({ label: nonBlank(step.name) ?? nonBlank(step.system_id), claims });
  }
  if (steps.length === 0) return false;
  emitLine(`\n${c.bright}Local laws:${c.reset}`);
  for (const step of steps) {
    if (step.label !== undefined) emitLine(`  ${step.label}`);
    emitClaimList(step.claims, '    ');
  }
  return true;
}

/** Sent string, including none. A blank or non-string prints nothing. */
export function emitLocalLawsEtag(value: unknown, options?: { leadingNewline?: boolean }): boolean {
  if (typeof value !== 'string' || value.trim() === '') return false;
  const line = `Local laws etag: ${value}`;
  emitLine(options?.leadingNewline ? `\n${line}` : line);
  return true;
}

function formatGetLocalLaws(result: Record<string, unknown>): boolean {
  const systemId = nonBlank(result.system_id);
  if (systemId !== undefined) emitLine(`System: ${systemId}`);
  const printedEtag = emitLocalLawsEtag(result.local_laws_etag);
  emitLocalLawsBlock(result.claims, { leadingNewline: systemId !== undefined || printedEtag });
  return true;
}

export const localLawsFormatters: ResultFormatter[] = [
  namedFormatter('get_local_laws', ['system_id', 'claims'], formatGetLocalLaws, {
    commands: ['get_local_laws'],
  }),
];
