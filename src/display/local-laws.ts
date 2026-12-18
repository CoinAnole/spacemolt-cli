import {
  c,
  emitLine,
  emitSystemClaimsList,
  isRecord,
  namedFormatter,
  type ResultFormatter,
  systemClaimsListLines,
} from './helpers.ts';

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

/** ClaimLaw lines. An omitted key, an empty array, or an array with no object prints nothing. respect_declared_wars prints only when boolean. Omission is not no. */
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
    // Sent boolean only. Do not infer an exemption from the law type or from an omitted key.
    if (law.respect_declared_wars === true) parts.push('War exempt: yes');
    else if (law.respect_declared_wars === false) parts.push('War exempt: no');
    lines.push(parts.length > 0 ? `  - ${parts.join(', ')}` : '  -');
  }
  return lines;
}

function claimTextLines(claim: Record<string, unknown>, indent: string): string[] {
  const lines: string[] = [];
  const head: string[] = [];
  const tag = nonBlank(claim.faction_tag);
  const id = nonBlank(claim.faction_id);
  if (tag !== undefined) head.push(`Tag: ${tag}`);
  if (id !== undefined) head.push(`ID: ${id}`);
  lines.push(head.length > 0 ? `${indent}- ${head.join(', ')}` : `${indent}-`);
  const body = `${indent}  `;
  if (typeof claim.right === 'string') {
    lines.push(claim.right === '' ? `${body}Right:` : `${body}Right: ${claim.right}`);
  }
  for (const [label, key] of [
    ['Laws', 'laws'],
    ['Scheduled', 'scheduled'],
    ['Licenses', 'licenses'],
  ] as const) {
    const lawLines = claimLawListLines(label, claim[key]);
    if (!lawLines) continue;
    for (const line of lawLines) lines.push(`${body}${line}`);
  }
  const exemptions = nonBlankStrings(claim.exemptions);
  if (exemptions) lines.push(`${body}Exemptions: ${exemptions.join(', ')}`);
  if (isRecord(claim.enforcement)) {
    lines.push(`${body}Enforcement:`);
    const control = finiteIntegerText(claim.enforcement.control);
    if (control !== undefined) lines.push(`${body}  Control: ${control}`);
    const helping = nonBlankStrings(claim.enforcement.helping);
    if (helping) lines.push(`${body}  Helping: ${helping.join(', ')}`);
    const hurting = nonBlankStrings(claim.enforcement.hurting);
    if (hurting) lines.push(`${body}  Hurting: ${hurting.join(', ')}`);
  }
  return lines;
}

function emitClaim(claim: Record<string, unknown>, indent: string): void {
  for (const line of claimTextLines(claim, indent)) emitLine(line);
}

function emitClaimList(claims: readonly Record<string, unknown>[], indent: string): void {
  for (const claim of claims) emitClaim(claim, indent);
}

/** Local laws block lines, including the heading. Empty when no claim object remains. */
export function localLawViewLines(claims: unknown, claimIndent = '  '): string[] {
  const objects = recordItems(claims);
  if (!objects) return [];
  const lines = ['Local laws:'];
  for (const claim of objects) lines.push(...claimTextLines(claim, claimIndent));
  return lines;
}

/** One Local laws block. An omitted, empty, or non-object list prints nothing. */
export function emitLocalLawsBlock(
  claims: unknown,
  options?: { leadingNewline?: boolean; claimIndent?: string },
): boolean {
  const lines = localLawViewLines(claims, options?.claimIndent ?? '  ');
  if (lines.length === 0) return false;
  const heading = `${c.bright}${lines[0]}${c.reset}`;
  emitLine(options?.leadingNewline ? `\n${heading}` : heading);
  for (const line of lines.slice(1)) emitLine(line);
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
export function localLawsEtagLine(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return `Local laws etag: ${value}`;
}

/** Sent string, including none. A blank or non-string prints nothing. */
export function emitLocalLawsEtag(value: unknown, options?: { leadingNewline?: boolean }): boolean {
  const line = localLawsEtagLine(value);
  if (line === undefined) return false;
  emitLine(options?.leadingNewline ? `\n${line}` : line);
  return true;
}

/** Claims, then the etag line, then local laws. Same rules as get_system. */
export function jumpArrivalLawLines(record: Record<string, unknown>): string[] {
  const lines = [...systemClaimsListLines(record.claims)];
  const etag = localLawsEtagLine(record.local_laws_etag);
  if (etag !== undefined) lines.push(etag);
  lines.push(...localLawViewLines(record.local_laws));
  return lines;
}

/** Claims, then the etag line, then local laws. An omitted key prints nothing. */
export function emitJumpArrivalLawBlocks(record: Record<string, unknown>): void {
  emitSystemClaimsList(record.claims);
  emitLocalLawsEtag(record.local_laws_etag, { leadingNewline: true });
  emitLocalLawsBlock(record.local_laws, { leadingNewline: true });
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
