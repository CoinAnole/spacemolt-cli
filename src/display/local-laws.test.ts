import { describe, expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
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
      return new Date('2026-06-19T00:00:00.000Z');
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

function render(command: string, result: Record<string, unknown>, renderOptions: Partial<GlobalOptions> = {}) {
  return renderStructuredResult(command, structuredClone(result), { ...options, ...renderOptions }, context);
}

function stdoutOf(
  command: string,
  result: Record<string, unknown>,
  renderOptions: Partial<GlobalOptions> = {},
): string {
  return render(command, result, renderOptions).stdout.join('\n');
}

function between(stdout: string, start: string, end: string): string {
  const at = stdout.indexOf(start);
  if (at < 0) return '';
  const after = stdout.indexOf(end, at + start.length);
  return stdout.slice(at, after === -1 ? undefined : after);
}

function systemFixture(
  extra: Record<string, unknown> = {},
  systemExtra: Record<string, unknown> = {},
): Record<string, unknown> & { system: Record<string, unknown> } {
  return {
    system: {
      id: 'sol',
      name: 'Sol',
      empire: 'Terran',
      police_level: 5,
      description: 'Birthplace system',
      pois: ['sol_earth'],
      connections: ['alpha'],
      ...systemExtra,
    },
    security_status: 'high security',
    ...extra,
  };
}

function routeFixture(route: unknown, extra: Record<string, unknown> = {}) {
  return {
    found: true,
    route,
    total_jumps: 1,
    target_system: 'tau',
    fuel_per_jump: 1,
    estimated_fuel: 1,
    fuel_available: 10,
    cargo_used: 0,
    fleet_fuel: [
      {
        username: 'Pilot',
        player_id: 'p1',
        ship_class: 'Hull',
        fuel_per_jump: 1,
        estimated_fuel: 1,
        fuel_available: 10,
        fuel_on_arrival: 9,
        can_complete: true,
      },
    ],
    message: 'Route found.',
    ...extra,
  };
}

const haulClaim = {
  faction_tag: 'HAUL',
  faction_id: 'fac_haul',
  right: 'entry',
  laws: [{ type: 'aggression', fine: 0, effective_at: '2026-12-14T10:00:00Z' }],
  scheduled: [{ type: 'extraction', effective_at: '2026-12-16T10:00:00Z' }],
  exemptions: ['', '  ', 'aggression', 1, 'murder'],
  enforcement: { control: -2, helping: ['entry'], hurting: ['piracy'] },
};

describe('local laws', () => {
  test('get_local_laws prints system id and claims in sent order', () => {
    const stdout = stdoutOf('get_local_laws', {
      system_id: '  blackthorn  ',
      claims: [
        null,
        'skip',
        haulClaim,
        { faction_tag: '   ', faction_id: 'hive', right: '', laws: [], scheduled: [null, 'nope', {}], exemptions: [] },
      ],
    });
    const lines = [
      'System:   blackthorn  ',
      'Local laws:',
      '  - Tag: HAUL, ID: fac_haul',
      '    Right: entry',
      '    Laws:',
      '      - Type: aggression, Fine: 0, Effective: 2026-12-14T10:00:00Z',
      '    Scheduled:',
      '      - Type: extraction, Effective: 2026-12-16T10:00:00Z',
      '    Exemptions: aggression, murder',
      '    Enforcement:',
      '      Control: -2',
      '      Helping: entry',
      '      Hurting: piracy',
      '  - ID: hive',
      '    Right:',
      '    Scheduled:',
      '      -',
    ];
    let cursor = -1;
    for (const line of lines) {
      const at = stdout.indexOf(line, cursor + 1);
      expect(at).toBeGreaterThan(cursor);
      cursor = at;
    }
    expect(stdout).not.toContain('no permit');
    expect(stdout).not.toContain('skip');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout.indexOf('System:')).toBeLessThan(stdout.indexOf('Local laws:'));
    expect(stdout.indexOf('Tag: HAUL')).toBeLessThan(stdout.indexOf('ID: hive'));
  });

  test('get_local_laws prints nothing for an omitted, empty, or non-array claims list', () => {
    expect(stdoutOf('get_local_laws', {})).toBe('');
    expect(stdoutOf('get_local_laws', { system_id: '   ', claims: [] })).toBe('');
    expect(stdoutOf('get_local_laws', { system_id: 4, claims: null })).toBe('');
    expect(stdoutOf('get_local_laws', { claims: { faction_tag: 'HAUL' } })).toBe('');
    expect(stdoutOf('get_local_laws', { claims: [null, 'nope'] })).toBe('');
    const systemOnly = stdoutOf('get_local_laws', { system_id: 'sol', claims: [] });
    expect(systemOnly).toBe('System: sol');
    expect(systemOnly).not.toContain('Local laws');
  });

  test('get_local_laws skips omitted law fields and does not invent enforcement', () => {
    const stdout = stdoutOf('get_local_laws', {
      system_id: 'sol',
      claims: [
        {
          faction_tag: 'HAUL',
          right: '   ',
          laws: [{ type: '   ', fine: 1.5, effective_at: '' }, { fine: -3 }, { type: 'entry', fine: 0n }],
          scheduled: [],
        },
        { faction_id: 'other', right: 'extraction' },
      ],
    });
    expect(stdout).toContain('    Right:    ');
    expect(stdout).toContain('    Laws:');
    expect(stdout).toContain('      -');
    expect(stdout).toContain('      - Fine: -3');
    expect(stdout).toContain('      - Type: entry');
    expect(stdout).toContain('    Right: extraction');
    expect(stdout).not.toContain('Scheduled:');
    expect(stdout).not.toContain('Exemptions:');
    expect(stdout).not.toContain('Enforcement:');
    expect(stdout).not.toContain('Control:');
    expect(stdout).not.toContain('Fine: 0');
    expect(stdout).not.toContain('0n');
  });

  test('get_local_laws prints control 0 and keeps json, yaml, and compact raw', () => {
    const payload = {
      system_id: 'sol',
      claims: [
        {
          faction_tag: 'HAUL',
          right: 'entry',
          laws: [{ type: 'entry', fine: 0 }],
          scheduled: [],
          enforcement: { control: -0, helping: [], hurting: ['  ', 'mine_placement'] },
        },
      ],
    };
    const stdout = stdoutOf('get_local_laws', payload);
    expect(stdout).toContain('Fine: 0');
    expect(stdout).toContain('Control: 0');
    expect(stdout).toContain('Hurting: mine_placement');
    expect(stdout).not.toContain('Helping:');

    const json = stdoutOf('get_local_laws', payload, { format: 'json' });
    expect(json).toContain('"faction_tag": "HAUL"');
    expect(json).not.toContain('Local laws:');
    const yaml = stdoutOf('get_local_laws', payload, { format: 'yaml' });
    expect(yaml).toContain('faction_tag:');
    expect(yaml).not.toContain('Local laws:');
    const compact = stdoutOf('get_local_laws', payload, { compact: true });
    expect(compact).toContain('"right":"entry"');
    expect(compact).not.toContain('Local laws:');
  });

  test('get_system prints local laws after Claims and before Points of Interest', () => {
    const stdout = stdoutOf(
      'get_system',
      systemFixture(
        { local_laws: [haulClaim, 'skip'] },
        {
          claims: [{ faction_name: 'Red Nebula', faction_tag: 'RNC', faction_id: 'fac_z', control: 40 }],
        },
      ),
    );
    expect(stdout.indexOf('Claims:')).toBeLessThan(stdout.indexOf('Local laws:'));
    expect(stdout.indexOf('Local laws:')).toBeLessThan(stdout.indexOf('Points of Interest:'));
    expect(stdout).toContain('Tag: HAUL');
    expect(stdout).toContain('Tag: RNC');
    expect(stdout).not.toContain('skip');
    expect(between(stdout, 'Local laws:', 'Points of Interest:')).not.toContain('RNC');
  });

  test('get_system prints no laws heading when local_laws is omitted, empty, or not objects', () => {
    for (const localLaws of [undefined, [], null, 'fac', { faction_tag: 'HAUL' }, [null, 'nope']]) {
      const fixture = systemFixture();
      if (localLaws !== undefined) fixture.local_laws = localLaws;
      fixture.system.claims = [{ faction_tag: 'RNC', faction_id: 'fac_z', control: 1 }];
      const stdout = stdoutOf('get_system', fixture);
      expect(stdout).toContain('Points of Interest:');
      expect(stdout).not.toContain('Local laws');
      expect(stdout).not.toContain('Right:');
    }
  });

  test('get_system does not copy system.claims into local_laws', () => {
    const stdout = stdoutOf(
      'get_system',
      systemFixture(
        {},
        {
          claims: [
            { faction_tag: 'RNC', faction_id: 'fac_z', control: 10, right: 'entry', laws: [{ type: 'murder' }] },
          ],
        },
      ),
    );
    expect(stdout).toContain('Tag: RNC');
    expect(stdout).not.toContain('Local laws');
    expect(stdout).not.toContain('Right:');
    expect(stdout).not.toContain('murder');
  });

  test('find_route prints laws after the route table and does not add a column', () => {
    const stdout = stdoutOf(
      'find_route',
      routeFixture([
        { system_id: 'sol', name: 'Sol', jumps: 0, local_laws: [haulClaim, null] },
        { system_id: 'quiet', name: 'Quiet', jumps: 1 },
        {
          system_id: 'blank',
          name: '   ',
          jumps: 2,
          local_laws: [{ faction_tag: 'HIVE', right: 'extraction', laws: [], scheduled: [] }],
        },
        { jumps: 3, local_laws: [{ faction_id: 'anon', right: '' }] },
      ]),
    );
    const route = between(stdout, '=== Route ===', 'Local laws:');
    expect(route).toContain('Sol');
    expect(route).toContain('Quiet');
    expect(route).toContain('blank');
    expect(route).not.toContain('Laws');
    expect(stdout.indexOf('=== Route ===')).toBeLessThan(stdout.indexOf('Local laws:'));
    expect(stdout.indexOf('Local laws:')).toBeLessThan(stdout.indexOf('=== Fleet Fuel ==='));
    const laws = between(stdout, 'Local laws:', '=== Fleet Fuel ===');
    expect(laws).toContain('  Sol');
    expect(laws).not.toContain('\n  sol');
    expect(laws).not.toContain('Quiet');
    expect(laws).toContain('  blank');
    expect(laws).toContain('Tag: HIVE');
    expect(laws).toContain('ID: anon');
    expect(laws).toContain('Right:');
    expect(stdout).toContain('Pilot');
    expect(stdout).toContain('Route found.');
  });

  test('find_route prints no laws when every step omits the key or sends no claim object', () => {
    const omitted = stdoutOf(
      'find_route',
      routeFixture([
        { system_id: 'sol', name: 'Sol', jumps: 0 },
        { system_id: 'quiet', name: 'Quiet', jumps: 1, local_laws: [] },
        { system_id: 'bad', name: 'Bad', jumps: 2, local_laws: 'nope' },
        { system_id: 'skip', name: 'Skip', jumps: 3, local_laws: [null, 'x'] },
      ]),
    );
    expect(omitted).toContain('Quiet');
    expect(omitted).toContain('Skip');
    expect(omitted).not.toContain('Local laws');
    expect(stdoutOf('find_route', routeFixture([]))).not.toContain('Local laws');
  });

  test('claim lines add wild, cargo, fitted, species, brands, and max guns when sent', () => {
    const stdout = stdoutOf('get_local_laws', {
      system_id: 'sol',
      claims: [
        {
          faction_tag: 'HAUL',
          right: '',
          laws: [
            {
              type: 'hunting',
              fine: 10,
              effective_at: '2026-12-14T10:00:00Z',
              all_wild: true,
              species: ['  glintfin  ', ''],
              cargo: [],
              fitted: 'mine_launcher_i',
              brands: [' ', 'fac_ranch'],
              max_guns: 1.5,
            },
            { type: 'fleet_passage', max_guns: 0, all_wild: false },
            {
              type: 'contraband',
              cargo: ['standard_mines', '  sealed  '],
              fitted: ['mine_launcher_i', '   '],
            },
            { fine: 4, max_guns: -0 },
            null,
            'skip',
          ],
          scheduled: [{ type: 'entry' }],
          licenses: [
            null,
            { type: 'hunting', species: ['glintfin'], all_wild: false },
            { type: 'livestock', brands: ['fac_a', 'fac_b'] },
            { type: 'entry', cargo: ['ore'] },
            { type: '   ' },
          ],
          exemptions: ['fleet_passage'],
        },
      ],
    });
    const lines = [
      '    Right:',
      '    Laws:',
      '      - Type: hunting, Fine: 10, Effective: 2026-12-14T10:00:00Z, All wild: yes, Species:   glintfin  , Brands: fac_ranch',
      '      - Type: fleet_passage, Max guns: 0',
      '      - Type: contraband, Cargo: standard_mines,   sealed  , Fitted: mine_launcher_i',
      '      - Fine: 4, Max guns: 0',
      '    Scheduled:',
      '      - Type: entry',
      '    Licenses:',
      '      - Type: hunting, Species: glintfin',
      '      - Type: livestock, Brands: fac_a, fac_b',
      '      - Type: entry, Cargo: ore',
      '      -',
      '    Exemptions: fleet_passage',
    ];
    let cursor = -1;
    for (const line of lines) {
      const at = stdout.indexOf(line, cursor + 1);
      expect(at).toBeGreaterThan(cursor);
      cursor = at;
    }
    expect(stdout).not.toContain('All wild: no');
    expect(stdout).not.toContain('All wild: false');
    expect(stdout).not.toContain('Max guns: 1.5');
    expect(stdout).not.toContain('skip');
    expect(stdout).not.toContain('Right: entry');
    expect(stdout).not.toContain('Glintfin');
    expect(stdout.split('All wild: yes')).toHaveLength(2);
    expect(stdout.indexOf('Laws:')).toBeLessThan(stdout.indexOf('Scheduled:'));
    expect(stdout.indexOf('Scheduled:')).toBeLessThan(stdout.indexOf('Licenses:'));
    expect(stdout.indexOf('Licenses:')).toBeLessThan(stdout.indexOf('Exemptions:'));

    const noLicense = stdoutOf('get_local_laws', {
      system_id: 'sol',
      claims: [{ faction_tag: 'HAUL', right: 'entry', laws: [{ type: 'murder' }], scheduled: [] }],
    });
    expect(noLicense).toContain('Type: murder');
    expect(noLicense).not.toContain('Licenses:');
    for (const licenses of [[], [null, 'nope'], 'entry']) {
      const next = stdoutOf('get_local_laws', {
        system_id: 'sol',
        claims: [{ faction_tag: 'HAUL', right: '', laws: [{ type: 'murder' }], scheduled: [], licenses }],
      });
      expect(next).not.toContain('Licenses:');
      expect(next).toContain('Type: murder');
    }
  });

  test('get_local_laws prints local laws etag after System and before the laws block', () => {
    const stdout = stdoutOf('get_local_laws', {
      system_id: 'sol',
      local_laws_etag: '  none  ',
      claims: [haulClaim],
    });
    expect(stdout.indexOf('System: sol')).toBeLessThan(stdout.indexOf('Local laws etag:   none  '));
    expect(stdout.indexOf('Local laws etag:   none  ')).toBeLessThan(stdout.indexOf('Local laws:'));
    expect(stdout).not.toContain('unclaimed');

    const empty = stdoutOf('get_local_laws', { system_id: 'sol', local_laws_etag: 'none', claims: [] });
    expect(empty).toBe('System: sol\nLocal laws etag: none');
    expect(empty).not.toContain('unclaimed');

    expect(stdoutOf('get_local_laws', { local_laws_etag: 'abc' })).toBe('Local laws etag: abc');

    for (const localLawsEtag of ['', '   ', 1, null, false, { etag: 'abc' }]) {
      expect(stdoutOf('get_local_laws', { system_id: 'sol', claims: [], local_laws_etag: localLawsEtag })).toBe(
        'System: sol',
      );
    }
    expect(stdoutOf('get_local_laws', { system_id: 'sol', claims: [] })).toBe('System: sol');

    const payload = {
      system_id: 'sol',
      local_laws_etag: 'none',
      claims: [{ faction_tag: 'HAUL', right: 'entry', laws: [], scheduled: [], licenses: [{ type: 'hunting' }] }],
    };
    const json = stdoutOf('get_local_laws', payload, { format: 'json' });
    expect(json).toContain('"local_laws_etag": "none"');
    expect(json).toContain('"licenses"');
    expect(json).not.toContain('Local laws etag:');
    expect(json).not.toContain('Licenses:');
    const yaml = stdoutOf('get_local_laws', payload, { format: 'yaml' });
    expect(yaml).toContain('local_laws_etag:');
    expect(yaml).not.toContain('Local laws etag:');
    const compact = stdoutOf('get_local_laws', payload, { compact: true });
    expect(compact).toContain('"local_laws_etag":"none"');
    expect(compact).not.toContain('Local laws etag:');
  });

  test('get_system prints local laws etag after Claims and before Local laws', () => {
    const stdout = stdoutOf(
      'get_system',
      systemFixture(
        { local_laws_etag: 'etag-1', local_laws: [haulClaim] },
        { claims: [{ faction_name: 'Red Nebula', faction_tag: 'RNC', faction_id: 'fac_z', control: 40 }] },
      ),
    );
    expect(stdout.indexOf('Claims:')).toBeLessThan(stdout.indexOf('Local laws etag: etag-1'));
    expect(stdout.indexOf('Local laws etag: etag-1')).toBeLessThan(stdout.indexOf('Local laws:'));
    expect(stdout.indexOf('Local laws:')).toBeLessThan(stdout.indexOf('Points of Interest:'));
    expect(stdout).not.toContain('unclaimed');

    const omittedLaws = stdoutOf(
      'get_system',
      systemFixture({ local_laws_etag: 'none' }, { claims: [{ faction_tag: 'RNC', faction_id: 'fac_z', control: 1 }] }),
    );
    expect(omittedLaws.indexOf('Claims:')).toBeLessThan(omittedLaws.indexOf('Local laws etag: none'));
    expect(omittedLaws.indexOf('Local laws etag: none')).toBeLessThan(omittedLaws.indexOf('Points of Interest:'));
    expect(omittedLaws).not.toContain('Local laws:');
    expect(omittedLaws).not.toContain('unclaimed');

    const noClaims = stdoutOf('get_system', systemFixture({ local_laws_etag: 'hash' }));
    expect(noClaims).not.toContain('Claims:');
    expect(noClaims.indexOf('Local laws etag: hash')).toBeLessThan(noClaims.indexOf('Points of Interest:'));

    const nested = systemFixture({}, { local_laws_etag: 'nested' });
    expect(stdoutOf('get_system', nested)).not.toContain('Local laws etag');

    for (const localLawsEtag of ['', '  ', 0, null]) {
      const fixture = systemFixture({ local_laws_etag: localLawsEtag });
      const next = stdoutOf('get_system', fixture);
      expect(next).not.toContain('Local laws etag');
      expect(next).toContain('Points of Interest:');
    }
    expect(stdoutOf('get_system', systemFixture())).not.toContain('Local laws etag');
  });

  test('find_route prints claim law details and does not print an etag line', () => {
    const stdout = stdoutOf(
      'find_route',
      routeFixture(
        [
          {
            system_id: 'sol',
            name: 'Sol',
            jumps: 0,
            local_laws_etag: 'step-etag',
            local_laws: [
              {
                faction_tag: 'HAUL',
                right: 'entry',
                laws: [
                  {
                    type: 'contraband',
                    cargo: ['standard_mines'],
                    fitted: ['mine_launcher_i'],
                    max_guns: 2,
                  },
                ],
                scheduled: [],
                licenses: [{ type: 'hunting', all_wild: true }],
              },
            ],
          },
        ],
        { local_laws_etag: 'route-etag' },
      ),
    );
    const route = between(stdout, '=== Route ===', 'Local laws:');
    expect(route).not.toContain('Etag');
    expect(route).not.toContain('Laws');
    expect(stdout).toContain('Cargo: standard_mines');
    expect(stdout).toContain('Fitted: mine_launcher_i');
    expect(stdout).toContain('Max guns: 2');
    expect(stdout).toContain('Licenses:');
    expect(stdout).toContain('All wild: yes');
    expect(stdout).not.toContain('Local laws etag');
    expect(stdout).not.toContain('step-etag');
    expect(stdout).not.toContain('route-etag');
  });

  test('claim lines print respect_declared_wars only when it is a boolean', () => {
    const stdout = stdoutOf('get_local_laws', {
      system_id: 'sol',
      claims: [
        {
          faction_tag: 'HAUL',
          right: 'entry',
          laws: [
            { type: 'murder', fine: 10, respect_declared_wars: true },
            { type: 'aggression', max_guns: 1, respect_declared_wars: false },
            { type: 'piracy', fine: 5, respect_declared_wars: true },
            { type: 'entry' },
            { type: 'extraction', respect_declared_wars: 'true' },
            { type: 'mine_placement', respect_declared_wars: 1 },
            { type: 'contraband', respect_declared_wars: null },
          ],
          scheduled: [{ type: 'aggression', respect_declared_wars: true }],
        },
      ],
    });
    const lines = [
      '      - Type: murder, Fine: 10, War exempt: yes',
      '      - Type: aggression, Max guns: 1, War exempt: no',
      '      - Type: piracy, Fine: 5, War exempt: yes',
      '      - Type: entry',
      '      - Type: extraction',
      '      - Type: mine_placement',
      '      - Type: contraband',
      '      - Type: aggression, War exempt: yes',
    ];
    let cursor = -1;
    for (const line of lines) {
      const at = stdout.indexOf(line, cursor + 1);
      expect(at).toBeGreaterThan(cursor);
      cursor = at;
    }
    expect(stdout.split('War exempt: yes')).toHaveLength(4);
    expect(stdout.split('War exempt: no')).toHaveLength(2);
    expect(stdout).not.toContain('War exempt: true');
    expect(stdout).not.toContain('opponent');
    const entryLine = stdout.split('\n').find((line) => line.includes('Type: entry'));
    expect(entryLine).toBe('      - Type: entry');
  });
});
