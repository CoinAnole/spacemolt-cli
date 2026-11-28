import { expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
import { renderStructuredResult } from './index.ts';
import { poiWorkabilityFixture } from './status.fixtures.ts';
import {
  surveySystemDetails,
  surveySystemFixture,
  surveySystemMissionsFixture,
  surveySystemNoHitsFixture,
} from './survey.fixtures.ts';
import { surveyFormatters } from './survey.ts';
import { formatCompactTable } from './tables.ts';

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

function renderSurvey(result: Record<string, unknown>, extra: Partial<GlobalOptions> = {}) {
  return renderStructuredResult('survey_system', result, { ...options, ...extra }, context);
}

function stdoutOf(result: Record<string, unknown>, extra: Partial<GlobalOptions> = {}): string {
  return renderSurvey(result, extra).stdout.join('\n');
}

function clonePresent(mutate?: (details: Record<string, unknown>) => void): Record<string, unknown> {
  const fixture = structuredClone(surveySystemFixture) as {
    details: Record<string, unknown>;
  };
  mutate?.(fixture.details);
  return fixture;
}

test('survey_system prints present-field sections and 4-space ResourceInfo bullets', () => {
  const stdout = stdoutOf(structuredClone(surveySystemFixture));
  const poiStdout = stdoutOfGetPoi();

  expect(stdout).toContain('=== Survey: Sol (sol) ===');
  expect(stdout).toContain('Survey power: 18');
  expect(stdout).toContain('Bloom: active (intensity 0.8)');
  expect(stdout).toContain('Survey complete. Hidden deposits resolved.');
  expect(stdout).toContain('A faint resonance west of the belt.');
  expect(stdout).toContain('Kaiser Vein (sol_kaiser_vein)  asteroid_belt');
  expect(stdout).toContain('A dense iron-gold plug beneath the main belt.');

  const iron = lineContaining(stdout, '120/300');
  const gold = lineContaining(stdout, 'Gold Ore');
  const copper = lineContaining(stdout, 'Copper Ore');
  expect(iron.startsWith('    - ')).toBe(true);
  expect(iron.startsWith('      - ')).toBe(false);
  expect(gold.startsWith('    - ')).toBe(true);
  expect(gold.startsWith('      - ')).toBe(false);
  expect(copper.startsWith('    - ')).toBe(true);
  expect(copper.startsWith('      - ')).toBe(false);
  expect(gold.slice(2)).toBe(lineContaining(poiStdout, 'Gold Ore'));
  expect(copper.slice(2)).toBe(lineContaining(poiStdout, 'Copper Ore'));
  expect(iron.slice(2)).toBe(lineContaining(poiStdout, 'Iron Ore'));

  const knownIron = lineContaining(stdout, '750/1000');
  expect(knownIron).toContain('Iron Ore');
  expect(knownIron).toContain('supports power 12');
  expect(knownIron).not.toContain('lock min');
  expect(knownIron).not.toContain('too sparse');

  expect(stdout.indexOf('A faint resonance west of the belt.')).toBeLessThan(stdout.indexOf('Deposits:'));
  expect(stdout.indexOf('Deposits:')).toBeLessThan(stdout.indexOf('Newly Revealed:'));
  expect(stdout.indexOf('Sol Inner Belt')).toBeLessThan(stdout.indexOf('Sol Ice Field'));
  expect(stdout).toContain('Sol Inner Belt (sol_inner_belt)  asteroid_belt [common]');
  expect(stdout).toContain('Charted ore in the inner belt.');
  expect(stdout).toContain('Sol Ice Field (sol_ice_field)  ice_field');
  const nickel = lineContaining(stdout, 'Nickel Ore');
  expect(nickel).toContain('richness 4, 640/800 (80.00% remaining), supports power 8');
  expect(nickel).not.toContain('lock min');
  expect(nickel).not.toContain('too sparse');
  const waterIce = lineContaining(stdout, 'Water Ice');
  expect(waterIce).toContain('supports power 20');
  expect(waterIce).toContain('100.00% remaining');
  expect(waterIce).not.toContain('lock min');
  expect(waterIce).not.toContain('too sparse');
  expect(stdout).toContain('Kaiser Vein');

  expect(stdout).toContain('  - deep_core: Need more survey power (difficulty 24)');
  expect(stdout).toContain('Skill XP: scanning +12, deep_core_mining +8');

  const wildlife = formatCompactTable(
    'Wildlife',
    [
      {
        species: 'ember_grazer',
        name: 'Ember Grazer',
        role: 'grazer',
        estimate: 42,
        abundance: 'common',
        ranched_display: '0',
      },
      {
        species: 'molt_leviathan',
        name: 'Molt Leviathan',
        role: 'predator',
        estimate: 1,
        abundance: 'rare',
        ranched_display: '',
      },
    ],
    [
      ['Species', ['species']],
      ['Name', ['name']],
      ['Role', ['role']],
      ['Estimate', ['estimate']],
      ['Abundance', ['abundance']],
      ['Ranched', ['ranched_display']],
    ],
    { maxCellWidth: 40 },
  ).join('\n');
  expect(stdout).toContain(wildlife);
  expect(stdout).toContain('Ranched');
  expect(lineContaining(stdout, 'ember_grazer')).toMatch(/ 0\s*$/);

  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('=== Location ===');
  expect(stdout).not.toContain('=== Your Skills ===');
});

test('survey_system skips an empty or non-string survey message', () => {
  const empty = stdoutOf(
    clonePresent((details) => {
      details.message = '';
    }),
  );
  expect(empty).toContain('Bloom: active (intensity 0.8)\nA faint resonance west of the belt.');
  expect(empty).not.toContain('Survey complete. Hidden deposits resolved.');

  const objectMessage = stdoutOf(
    clonePresent((details) => {
      details.message = { note: 'MESSAGE_OBJECT' };
    }),
  );
  expect(objectMessage).not.toContain('MESSAGE_OBJECT');
  expect(objectMessage).toContain('Bloom: active (intensity 0.8)\nA faint resonance west of the belt.');
});

test('survey_system skips an empty or non-string surveyed POI description', () => {
  const poi = {
    id: 'sol_kaiser_vein',
    name: 'Kaiser Vein',
    type: 'asteroid_belt',
  };
  const empty = stdoutOf(
    clonePresent((details) => {
      details.deposits = [];
      details.already_revealed = [];
      details.newly_revealed = [{ ...poi, description: '' }];
    }),
  );
  expect(empty.split('\n')).toContain('  - Kaiser Vein (sol_kaiser_vein)  asteroid_belt');
  expect(empty.split('\n').some((line) => line.startsWith('    ') && !line.startsWith('    -'))).toBe(false);

  const nonString = stdoutOf(
    clonePresent((details) => {
      details.deposits = [];
      details.already_revealed = [];
      details.newly_revealed = [{ ...poi, description: { note: 'DESCRIPTION_OBJECT' } }];
    }),
  );
  expect(nonString.split('\n')).toContain('  - Kaiser Vein (sol_kaiser_vein)  asteroid_belt');
  expect(nonString).not.toContain('DESCRIPTION_OBJECT');
  expect(nonString.split('\n').some((line) => line.startsWith('    ') && !line.startsWith('    -'))).toBe(false);
});

test('survey_system prints a system-id-only headline without (sol)', () => {
  const stdout = stdoutOf({
    system_id: 'sol',
    survey_power: 18,
    newly_revealed: [],
    already_revealed: [],
  });

  expect(stdout).toContain('=== Survey: sol ===');
  expect(stdout).not.toContain('(sol)');
});

test('survey_system prints === Survey: sol === for an empty system_name and does not contain (sol)', () => {
  const stdout = stdoutOf({
    system_name: '',
    system_id: 'sol',
    survey_power: 18,
    newly_revealed: [],
    already_revealed: [],
  });

  expect(stdout).toContain('=== Survey: sol ===');
  expect(stdout).not.toContain('(sol)');
});

test('survey_system prints a system name without system_id and no parenthetical id', () => {
  const stdout = stdoutOf({
    system_name: 'Sol',
    survey_power: 18,
    newly_revealed: [],
    already_revealed: [],
  });

  expect(stdout.split('\n')).toContain('=== Survey: Sol ===');
  expect(lineContaining(stdout, '=== Survey:')).not.toContain('(');
});

test('survey_system prints Unknown for a missing system name and id', () => {
  const stdout = stdoutOf({
    survey_power: 18,
    newly_revealed: [],
    already_revealed: [],
  });

  expect(stdout).toContain('=== Survey: Unknown ===');
});

test('survey_system prints Unknown for a system_id of 0 and does not print (0)', () => {
  const stdout = stdoutOf({
    system_id: 0,
    survey_power: 18,
    newly_revealed: [],
    already_revealed: [],
  });

  const headline = lineContaining(stdout, '=== Survey:');
  expect(headline).toBe('=== Survey: Unknown ===');
  expect(headline).not.toContain('(0)');
});

test('survey_system prints Unknown for a newly revealed POI with no name or id', () => {
  const stdout = stdoutOf({
    survey_power: 18,
    newly_revealed: [{}],
    already_revealed: [],
  });

  expect(stdout.split('\n')).toContain('  - Unknown');
});

test('survey_system prints Unknown for a newly revealed POI id of 0 and does not print (0)', () => {
  const stdout = stdoutOf({
    survey_power: 18,
    newly_revealed: [{ id: 0 }],
    already_revealed: [],
  });

  expect(stdout.split('\n')).toContain('  - Unknown');
  expect(stdout).not.toContain('(0)');
});

test('survey_system prints Newly Revealed: (none) for non-record newly revealed entries', () => {
  const stdout = stdoutOf({
    survey_power: 18,
    newly_revealed: ['RAW_NEWLY_REVEALED', 7, null],
    already_revealed: [],
  });

  expect(stdout).toContain('Newly Revealed:\n  (none)');
  expect(stdout).not.toContain('RAW_NEWLY_REVEALED');
  expect(stdout).not.toContain('7');
  expect(stdout).not.toContain('null');
});

test('survey_system prints a newly revealed POI id when the name is missing', () => {
  const stdout = stdoutOf({
    system_name: 'Sol',
    survey_power: 18,
    newly_revealed: [{ id: 'sol_bare_rock' }],
    already_revealed: [],
  });

  expect(stdout.split('\n')).toContain('  - sol_bare_rock');
  expect(stdout).not.toContain('Unknown');
  expect(stdout).not.toContain('(sol_bare_rock)');
});

test('survey_system envelope V2Missions prints survey output then one Active Missions table', () => {
  const stdout = stdoutOf(structuredClone(surveySystemMissionsFixture));

  expect(stdout).toContain('=== Survey: Sol (sol) ===');
  expect(stdout).toContain('=== Active Missions ===');
  expect(stdout).toContain('Deep Space Cartography');
  expect(stdout.indexOf('=== Survey: Sol (sol) ===')).toBeLessThan(stdout.indexOf('=== Active Missions ==='));
  expect(stdout.split('=== Active Missions ===').length - 1).toBe(1);
  expect(stdout).not.toContain('=== Response ===');
});

test('survey_system no-hits prints empty newly-revealed and wildlife copy', () => {
  const stdout = stdoutOf(structuredClone(surveySystemNoHitsFixture));

  expect(stdout).toContain('=== Survey: Sol (sol) ===');
  expect(stdout).toContain('Survey power: 8');
  expect(stdout).toContain('Bloom: none (intensity 0)');
  expect(stdout).toContain('Survey complete. No hidden deposits resolved.');
  expect(stdout).toContain('Deposits:\n  (none)');
  expect(stdout).not.toContain('survey power 0 reads no ore');
  expect(stdout.indexOf('Deposits:')).toBeLessThan(stdout.indexOf('Newly Revealed:'));
  expect(stdout).toContain('Newly Revealed:\n  (none)');
  expect(stdout).toContain('Wildlife:\n  (none)');
  expect(stdout).not.toContain('Already Known');
  expect(stdout).not.toContain('Faint Signatures');
  expect(stdout).not.toContain('Skill XP:');
  expect(stdout).not.toContain('A faint resonance');
  expect(stdout).not.toContain('=== Wildlife ===');
});

test('survey_system prints Wildlife (none) for non-record wildlife rows', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = ['RAW_WILDLIFE'];
    }),
  );

  expect(stdout).toContain('Wildlife:\n  (none)');
  expect(stdout).not.toContain('=== Wildlife ===');
  expect(stdout).not.toContain('RAW_WILDLIFE');
});

test('survey_system prints Wildlife (none) when wildlife is not an array', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = null;
    }),
  );

  expect(stdout).toContain('Wildlife:\n  (none)');
});

test('survey_system empty deposits at survey power 0 print the no-ore sentence', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.survey_power = 0;
      details.deposits = [];
    }),
  );

  expect(stdout).toContain('Survey power: 0');
  expect(stdout).toContain('Deposits:\n  (none — survey power 0 reads no ore)');
  expect(stdout).toContain('Newly Revealed:');
  expect(stdout).toContain('Kaiser Vein (sol_kaiser_vein)');
  expect(stdout).toContain('=== Wildlife ===');
  expect(stdout).toContain('ember_grazer');
});

test('survey_system boolean false survey power prints Survey power: false and the zero-ore deposits sentence', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.survey_power = false;
      details.deposits = [];
    }),
  );

  expect(stdout).toContain('Survey power: false');
  expect(stdout).toContain('Deposits:\n  (none — survey power 0 reads no ore)');
});

test('survey_system prints deposit rows when survey power is 0', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.survey_power = 0;
    }),
  );

  expect(stdout).toContain('Survey power: 0');
  expect(stdout).toContain('Sol Inner Belt (sol_inner_belt)');
  expect(stdout).toContain('Nickel Ore');
  expect(stdout).toContain('Sol Ice Field (sol_ice_field)');
  expect(stdout).not.toContain('survey power 0 reads no ore');
});

test('survey_system omits the Deposits heading when the key is missing', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      delete details.deposits;
    }),
  );

  expect(stdout).not.toContain('Deposits:');
  expect(stdout).toContain('=== Survey: Sol (sol) ===');
  expect(stdout).toContain('Newly Revealed:');
  expect(stdout).toContain('Kaiser Vein (sol_kaiser_vein)');
  expect(stdout).not.toContain('=== Response ===');
});

test('survey_system omits the Deposits heading when deposits is not an array', () => {
  const objectValue = stdoutOf(
    clonePresent((details) => {
      details.deposits = { not: 'an array' };
    }),
  );
  const nullValue = stdoutOf(
    clonePresent((details) => {
      details.deposits = null;
    }),
  );

  for (const stdout of [objectValue, nullValue]) {
    expect(stdout).not.toContain('Deposits:');
    expect(stdout).toContain('=== Survey:');
    expect(stdout).not.toContain('=== Response ===');
  }
});

test('survey_system treats a deposits array with no records as empty', () => {
  const withPower = stdoutOf(
    clonePresent((details) => {
      details.deposits = [null, 'nope', 1];
    }),
  );
  const powerZero = stdoutOf(
    clonePresent((details) => {
      details.survey_power = 0;
      details.deposits = [null, 1, 'nope'];
    }),
  );

  expect(withPower).toContain('Deposits:\n  (none)');
  expect(withPower).not.toContain('survey power 0 reads no ore');
  expect(powerZero).toContain('Deposits:\n  (none — survey power 0 reads no ore)');
  expect(powerZero).not.toContain('Sol Inner Belt');
});

test('survey_system partial deposit rows omit resource lines', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.deposits = [
        { id: 'sol_bare_rock', name: 'Bare Rock', type: 'asteroid' },
        { id: 'sol_empty_vein', name: 'Empty Vein', type: 'asteroid', resources: [] },
      ];
    }),
  );

  expect(stdout).toContain('Bare Rock (sol_bare_rock)');
  expect(stdout).toContain('Empty Vein (sol_empty_vein)');
  const deposits = stdout.slice(stdout.indexOf('Deposits:'), stdout.indexOf('Newly Revealed:'));
  expect(deposits.split('\n').some((line) => line.startsWith('    - '))).toBe(false);
  expect(stdout).not.toContain('Resources:');
});

test('survey_system prints deposit rows in server order', () => {
  const first = 'Zeta Belt';
  const second = 'Alpha Field';
  expect(first.localeCompare(second)).toBeGreaterThan(0);
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.deposits = [
        { id: 'zeta_belt', name: first, type: 'asteroid_belt' },
        { id: 'alpha_field', name: second, type: 'ice_field' },
      ];
    }),
  );

  expect(stdout.indexOf(first)).toBeGreaterThanOrEqual(0);
  expect(stdout.indexOf(first)).toBeLessThan(stdout.indexOf(second));
});

test('survey_system appends [deep core] on a deposit row', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      const deposits = details.deposits;
      if (!Array.isArray(deposits) || !deposits[0] || typeof deposits[0] !== 'object') {
        throw new Error('expected deposit row');
      }
      (deposits[0] as Record<string, unknown>).deep_core = true;
    }),
  );

  expect(stdout).toContain('Sol Inner Belt (sol_inner_belt)  asteroid_belt [common] [deep core]');
});

test('survey_system prints a whitespace POI class as the exact headline and no class brackets', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      const deposits = details.deposits;
      if (!Array.isArray(deposits) || !deposits[0] || typeof deposits[0] !== 'object') {
        throw new Error('expected deposit row');
      }
      (deposits[0] as Record<string, unknown>).class = '   ';
    }),
  );

  const headline = stdout.split('\n').find((entry) => entry.includes('sol_inner_belt'));
  expect(headline).toBe('  - Sol Inner Belt (sol_inner_belt)  asteroid_belt');
  expect(headline).not.toContain('[');
});

test('survey_system prints a padded deposit class as [common] and not [ common ]', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      const deposits = details.deposits;
      if (!Array.isArray(deposits) || !deposits[0] || typeof deposits[0] !== 'object') {
        throw new Error('expected deposit row');
      }
      (deposits[0] as Record<string, unknown>).class = ' common ';
    }),
  );

  const headline = stdout.split('\n').find((entry) => entry.includes('sol_inner_belt'));
  expect(headline).toBe('  - Sol Inner Belt (sol_inner_belt)  asteroid_belt [common]');
  expect(headline).not.toContain('[ common ]');
});

test('survey_system omits class brackets for a numeric deposit class and does not print the number in brackets', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      const deposits = details.deposits;
      if (!Array.isArray(deposits) || !deposits[0] || typeof deposits[0] !== 'object') {
        throw new Error('expected deposit row');
      }
      (deposits[0] as Record<string, unknown>).class = 4041;
    }),
  );

  const headline = stdout.split('\n').find((entry) => entry.includes('sol_inner_belt'));
  expect(headline).toBe('  - Sol Inner Belt (sol_inner_belt)  asteroid_belt');
  expect(headline).not.toContain('[');
  expect(stdout).not.toContain('[4041]');
});

test('survey_system empty resources on a hit omit resource lines', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.newly_revealed = [
        {
          id: 'sol_kaiser_vein',
          name: 'Kaiser Vein',
          type: 'asteroid_belt',
          description: 'A dense iron-gold plug beneath the main belt.',
          resources: [],
        },
      ];
      details.already_revealed = [];
    }),
  );

  expect(stdout).toContain('Kaiser Vein (sol_kaiser_vein)');
  expect(stdout).not.toContain('Iron Ore');
  expect(stdout).not.toContain('Resources:');
});

test('survey_system too_sparse false does not print too sparse', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.newly_revealed = [
        {
          id: 'sol_kaiser_vein',
          name: 'Kaiser Vein',
          type: 'asteroid_belt',
          resources: [{ ...poiWorkabilityFixture.resources[1], too_sparse: false }],
        },
      ];
    }),
  );

  expect(stdout).toContain('supports power 3');
  expect(stdout).not.toContain('too sparse');
});

test('survey_system omitted anomaly_hint prints no hint text', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      delete details.anomaly_hint;
    }),
  );

  expect(stdout).not.toContain('A faint resonance west of the belt.');
});

test('survey_system omits an empty anomaly_hint with no hint text and no whitespace-only line', () => {
  const omitted = stdoutOf(
    clonePresent((details) => {
      delete details.anomaly_hint;
    }),
  );
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.anomaly_hint = '';
    }),
  );

  expect(stdout).not.toContain('A faint resonance west of the belt.');
  expect(stdout.split('\n').some((line) => /^\s+$/.test(line))).toBe(false);
  expect(stdout).toBe(omitted);
});

test('survey_system omits a non-string anomaly_hint and does not print the object', () => {
  const omitted = stdoutOf(
    clonePresent((details) => {
      delete details.anomaly_hint;
    }),
  );
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.anomaly_hint = { note: 'HINT_OBJECT' };
    }),
  );

  expect(stdout).not.toContain('A faint resonance west of the belt.');
  expect(stdout).not.toContain('HINT_OBJECT');
  expect(stdout).not.toContain('[object Object]');
  expect(stdout).toBe(omitted);
});

test('survey_system omitted bloom does not interpolate undefined', () => {
  const rendered = renderSurvey(
    clonePresent((details) => {
      delete details.bloom_status;
      delete details.bloom_intensity;
    }),
  );
  const stdout = rendered.stdout.join('\n');
  const stderr = rendered.stderr.join('\n');

  expect(stdout).not.toContain('Bloom:');
  expect(stdout).not.toContain('undefined');
  expect(stderr).not.toContain('undefined');
});

test('survey_system omits Bloom when only status or only intensity is present', () => {
  const statusOnly = stdoutOf(
    clonePresent((details) => {
      delete details.bloom_intensity;
    }),
  );
  const intensityOnly = stdoutOf(
    clonePresent((details) => {
      delete details.bloom_status;
    }),
  );

  expect(statusOnly).not.toContain('Bloom:');
  expect(intensityOnly).not.toContain('Bloom:');
});

test('survey_system omits Bloom for an empty bloom_status with intensity 0.8', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.bloom_status = '';
      details.bloom_intensity = 0.8;
    }),
  );

  expect(stdout).not.toContain('Bloom:');
  expect(stdout).toContain('Survey power: 18');
});

test('survey_system prints Bloom active (intensity 0) for an empty-string bloom_intensity', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.bloom_status = 'active';
      details.bloom_intensity = '';
    }),
  );

  expect(stdout.split('\n')).toContain('Bloom: active (intensity 0)');
});

test('survey_system omits Bloom for a numeric bloom_status with intensity 0.8', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.bloom_status = 1;
      details.bloom_intensity = 0.8;
    }),
  );

  expect(stdout).not.toContain('Bloom:');
  expect(stdout).toContain('Survey power: 18');
});

test('survey_system omits Bloom for a NaN bloom intensity', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.bloom_status = 'active';
      details.bloom_intensity = Number.NaN;
    }),
  );

  expect(stdout).not.toContain('Bloom:');
  expect(stdout).not.toContain('NaN');
  expect(stdout).toContain('Survey power: 18');
});

test('survey_system skips Skill XP for empty and zero maps', () => {
  const empty = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = {};
    }),
  );
  const zero = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = { scanning: 0 };
    }),
  );

  expect(empty).not.toContain('Skill XP:');
  expect(zero).not.toContain('Skill XP:');
});

test('survey_system prints Skill XP for a boolean false skill gain', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = { scanning: false };
    }),
  );

  expect(lineContaining(stdout, 'Skill XP:')).toBe('Skill XP: scanning +false');
});

test('survey_system prints Skill XP for a bigint zero gain', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = { scanning: 0n };
    }),
  );

  expect(lineContaining(stdout, 'Skill XP:')).toBe('Skill XP: scanning +0');
});

test('survey_system skips Skill XP when xp_gained is not a record', () => {
  const number = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = 8;
    }),
  );
  const array = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = [];
    }),
  );

  expect(number).not.toContain('Skill XP:');
  expect(array).not.toContain('Skill XP:');
});

test('survey_system skips Skill XP for an empty-string xp value', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = { scanning: '' };
    }),
  );

  expect(stdout).not.toContain('Skill XP:');
});

test('survey_system prints Skill XP: scanning + for an empty-array scanning gain', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = { scanning: [] };
    }),
  );

  expect(lineContaining(stdout, 'Skill XP:')).toBe('Skill XP: scanning +');
});

test('survey_system skips a null skill XP entry and prints the other gain', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = { scanning: null, piloting: 4 };
    }),
  );

  expect(lineContaining(stdout, 'Skill XP:')).toBe('Skill XP: piloting +4');
  expect(stdout).not.toContain('Piloting XP:');
  expect(stdout).not.toContain('scanning');
  expect(stdout).not.toContain('+null');
});

test('survey_system skips an undefined skill XP entry and prints the other gain', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = { scanning: undefined, piloting: 4 };
    }),
  );

  expect(lineContaining(stdout, 'Skill XP:')).toBe('Skill XP: piloting +4');
  expect(stdout).not.toContain('scanning');
  expect(stdout).not.toContain('undefined');
});

test('survey_system prints negative skill XP without a leading plus', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = { scanning: -4 };
    }),
  );

  expect(lineContaining(stdout, 'Skill XP:')).toBe('Skill XP: scanning -4');
});

test('survey_system prints Skill XP: scanning +NaN for a non-finite scanning gain', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = { scanning: Number.NaN };
    }),
  );

  expect(lineContaining(stdout, 'Skill XP:')).toBe('Skill XP: scanning +NaN');
});

test('survey_system prints a non-number skill XP value for scanning', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.xp_gained = { scanning: '1200' };
    }),
  );

  expect(lineContaining(stdout, 'Skill XP:')).toBe('Skill XP: scanning +1200');
});

test('survey_system keeps Ranched for an explicit 0 and omits Ranched By', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = [
        {
          species: 'ember_grazer',
          name: 'Ember Grazer',
          role: 'grazer',
          estimate: 42,
          abundance: 'common',
          ranched: 0,
        },
      ];
    }),
  );

  const header = lineContaining(stdout, 'Species');
  expect(header).toContain('Ranched');
  expect(header).not.toContain('Ranched By');
  expect(lineContaining(stdout, 'ember_grazer')).toMatch(/ 0\s*$/);
  expect(stdout).not.toContain('Ranched By');
});

test('survey_system prints Ranched false for a boolean false ranched count', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = [
        {
          species: 'ember_grazer',
          name: 'Ember Grazer',
          role: 'grazer',
          estimate: 42,
          abundance: 'common',
          ranched: false,
        },
      ];
    }),
  );

  const header = lineContaining(stdout, 'Species');
  expect(header).toContain('Ranched');
  expect(lineContaining(stdout, 'ember_grazer')).toContain('false');
  expect(lineContaining(stdout, 'ember_grazer')).not.toContain('0');
});

test('survey_system omits Ranched for an empty-string ranched value and does not print 0', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = [
        {
          species: 'ember_grazer',
          name: 'Ember Grazer',
          role: 'grazer',
          estimate: 42,
          abundance: 'common',
          ranched: '',
        },
      ];
    }),
  );

  const header = lineContaining(stdout, 'Species');
  expect(header).not.toContain('Ranched');
  expect(lineContaining(stdout, 'ember_grazer')).not.toContain('0');
  expect(stdout).not.toContain('Ranched');
});

test('survey_system omits Ranched for a NaN ranched value and does not print NaN', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = [
        {
          species: 'ember_grazer',
          name: 'Ember Grazer',
          role: 'grazer',
          estimate: 42,
          abundance: 'common',
          ranched: Number.NaN,
        },
      ];
    }),
  );

  const header = lineContaining(stdout, 'Species');
  expect(header).not.toContain('Ranched');
  expect(stdout).not.toContain('NaN');
});

test('survey_system omits the Ranched column for a bigint ranched count', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = [
        {
          species: 'ember_grazer',
          name: 'Ember Grazer',
          role: 'grazer',
          estimate: 42,
          abundance: 'common',
          ranched: 0n,
        },
      ];
    }),
  );

  const header = lineContaining(stdout, 'Species');
  expect(header).not.toContain('Ranched');
  expect(lineContaining(stdout, 'ember_grazer')).not.toContain('0');
});

test('survey_system prints the Ranched column when only ranched_by is set', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = [
        {
          species: 'ember_grazer',
          name: 'Ember Grazer',
          role: 'grazer',
          estimate: 42,
          abundance: 'common',
          ranched_by: ['[RNC] Ranchers Co-op'],
        },
      ];
    }),
  );

  const header = lineContaining(stdout, 'Species');
  expect(header).toContain('Ranched');
  expect(header).toContain('Ranched By');
});

test('survey_system shows Ranched By in server order and a blank cell for an omitted count', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = [
        {
          species: 'belt_grazer',
          name: 'Belt Grazer',
          role: 'grazer',
          estimate: 10,
          abundance: 'common',
          ranched_by: ['[RNC] Ranchers Co-op'],
        },
        {
          species: 'ember_grazer',
          name: 'Ember Grazer',
          role: 'grazer',
          estimate: 42,
          abundance: 'common',
          ranched: 0,
          ranched_by: ['[SMC] Space Molt Corp', '[RNC] Ranchers Co-op', 4, '  '],
        },
      ];
    }),
  );

  const wildlife = formatCompactTable(
    'Wildlife',
    [
      {
        species: 'belt_grazer',
        name: 'Belt Grazer',
        role: 'grazer',
        estimate: 10,
        abundance: 'common',
        ranched_display: '',
        ranched_by_display: '[RNC] Ranchers Co-op',
      },
      {
        species: 'ember_grazer',
        name: 'Ember Grazer',
        role: 'grazer',
        estimate: 42,
        abundance: 'common',
        ranched_display: '0',
        ranched_by_display: '[SMC] Space Molt Corp, [RNC] Ranchers Co-op',
      },
    ],
    [
      ['Species', ['species']],
      ['Name', ['name']],
      ['Role', ['role']],
      ['Estimate', ['estimate']],
      ['Abundance', ['abundance']],
      ['Ranched', ['ranched_display']],
      ['Ranched By', ['ranched_by_display']],
    ],
    { maxCellWidth: 64 },
  ).join('\n');

  expect(stdout).toContain(wildlife);
  const belt = lineContaining(stdout, 'belt_grazer');
  const ember = lineContaining(stdout, 'ember_grazer');
  expect(belt).not.toMatch(/\b0\b/);
  expect(ember.indexOf('[SMC] Space Molt Corp')).toBeLessThan(ember.indexOf('[RNC] Ranchers Co-op'));
  expect(stdout).not.toContain('undefined');
});

test('survey_system empty or unusable ranched_by does not add Ranched By', () => {
  for (const ranched_by of [[], [''], ['   '], [1, null]]) {
    const stdout = stdoutOf(
      clonePresent((details) => {
        details.wildlife = [
          {
            species: 'ember_grazer',
            name: 'Ember Grazer',
            role: 'grazer',
            estimate: 42,
            abundance: 'common',
            ranched_by,
          },
        ];
      }),
    );

    expect(stdout).not.toContain('Ranched');
    expect(lineContaining(stdout, 'Species')).not.toContain('Ranched By');
  }
});

test('survey_system omits Ranched By when ranched_by is a string and does not print that string', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = [
        {
          species: 'ember_grazer',
          name: 'Ember Grazer',
          role: 'grazer',
          estimate: 42,
          abundance: 'common',
          ranched_by: 'RAW_RANCHED_BY',
        },
      ];
    }),
  );

  expect(stdout).toContain('ember_grazer');
  expect(stdout).not.toContain('Ranched By');
  expect(stdout).not.toContain('RAW_RANCHED_BY');
});

test('survey_system omits Ranched column when no row has ranched', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.wildlife = [
        {
          species: 'ember_grazer',
          name: 'Ember Grazer',
          role: 'grazer',
          estimate: 42,
          abundance: 'common',
        },
      ];
    }),
  );

  const header = lineContaining(stdout, 'Species');
  expect(header).toContain('Species');
  expect(header).toContain('Name');
  expect(header).toContain('Role');
  expect(header).toContain('Estimate');
  expect(header).toContain('Abundance');
  expect(header).not.toContain('Ranched');
  expect(stdout).not.toContain('Ranched');
});

test('survey_system formats flat details without an envelope', () => {
  const stdout = stdoutOf(structuredClone(surveySystemDetails));

  expect(stdout).toContain('=== Survey: Sol (sol) ===');
  expect(stdout).toContain('Kaiser Vein (sol_kaiser_vein)');
  expect(stdout).not.toContain('=== Response ===');
});

function overlaySurveyedPoi(rows: unknown, value: unknown): void {
  const poi = Array.isArray(rows) ? rows[0] : undefined;
  if (!poi || typeof poi !== 'object') throw new Error('expected surveyed POI');
  (poi as Record<string, unknown>).deep_core = value;
}

test('survey_system appends [deep core] on a newly revealed overlay', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      overlaySurveyedPoi(details.newly_revealed, true);
    }),
  );

  expect(stdout).toContain('Kaiser Vein (sol_kaiser_vein)  asteroid_belt [deep core]');
  expect(stdout).toContain('  - deep_core: Need more survey power (difficulty 24)');
  expect(stdout).not.toContain('Deep core: yes');
});

test('survey_system appends [deep core] on an already known overlay', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      overlaySurveyedPoi(details.already_revealed, true);
    }),
  );

  expect(stdout).toContain('Outer Belt Cache (sol_outer_cache)  asteroid_belt [deep core]');
  expect(stdout).toContain('  - deep_core: Need more survey power (difficulty 24)');
});

test('survey_system omits [deep core] when false or missing and leaves faint signatures unchanged', () => {
  const missing = stdoutOf(structuredClone(surveySystemFixture));
  expect(missing).not.toContain('[deep core]');
  expect(missing).toContain('  - deep_core: Need more survey power (difficulty 24)');

  const falsy = stdoutOf(
    clonePresent((details) => {
      overlaySurveyedPoi(details.newly_revealed, false);
      overlaySurveyedPoi(details.already_revealed, 'true');
    }),
  );
  expect(falsy).not.toContain('[deep core]');
  expect(falsy).toContain('  - deep_core: Need more survey power (difficulty 24)');
});

test('survey_system does not dump sibling location or skills', () => {
  const stdout = stdoutOf(structuredClone(surveySystemFixture));

  expect(stdout).not.toContain('sol_asteroid_belt');
  expect(stdout).not.toContain('=== Location ===');
  expect(stdout).not.toContain('=== Your Skills ===');
});

test('survey_system recognition declines when revealed lists are not arrays', () => {
  const payload = {
    survey_power: 1,
    newly_revealed: 'not-an-array',
    already_revealed: { nested: true },
    extra: { nested: 'object' },
  };

  expect(surveyFormatters[0]?.(payload, 'survey_system')).toBe(false);

  const stdout = stdoutOf(payload);
  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Survey:');
  expect(stdout).not.toContain('=== Location ===');
  expect(stdout).not.toContain('=== Your Skills ===');
});

test('survey_system recognition declines when already_revealed is not an array', () => {
  const payload = {
    survey_power: 1,
    newly_revealed: [],
    already_revealed: { nested: true },
    extra: { nested: 'object' },
  };

  expect(surveyFormatters[0]?.(payload, 'survey_system')).toBe(false);

  const stdout = stdoutOf(payload);
  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Survey:');
  expect(stdout).not.toContain('=== Location ===');
  expect(stdout).not.toContain('=== Your Skills ===');
});

test('survey_system recognition declines when newly_revealed is not an array', () => {
  const payload = {
    survey_power: 1,
    newly_revealed: 'not-an-array',
    already_revealed: [],
    extra: { nested: 'object' },
  };

  expect(surveyFormatters[0]?.(payload, 'survey_system')).toBe(false);

  const stdout = stdoutOf(payload);
  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Survey:');
  expect(stdout).not.toContain('=== Location ===');
  expect(stdout).not.toContain('=== Your Skills ===');
});

test('survey_system recognition declines when survey power is not finite', () => {
  const payload = {
    survey_power: Number.NaN,
    newly_revealed: [],
    already_revealed: [],
    extra: { nested: 'object' },
  };

  expect(surveyFormatters[0]?.(payload, 'survey_system')).toBe(false);

  const stdout = stdoutOf(payload);
  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Survey:');
});

test('survey_system omits faint difficulty when it is not a non-empty string', () => {
  const omitted = stdoutOf(
    clonePresent((details) => {
      details.faint_signatures = [{ type: 'deep_core', hint: 'Need more survey power' }];
    }),
  );
  const blank = stdoutOf(
    clonePresent((details) => {
      details.faint_signatures = [{ type: 'deep_core', hint: 'Need more survey power', difficulty: '' }];
    }),
  );
  const numeric = stdoutOf(
    clonePresent((details) => {
      details.faint_signatures = [{ type: 'deep_core', hint: 'Need more survey power', difficulty: 24 }];
    }),
  );

  expect(omitted).toContain('  - deep_core: Need more survey power');
  expect(omitted).not.toContain('difficulty');
  expect(blank).toContain('  - deep_core: Need more survey power');
  expect(blank).not.toContain('difficulty');
  expect(numeric.split('\n')).toContain('  - deep_core: Need more survey power');
  expect(numeric).not.toContain('(difficulty');
});

test('survey_system prints signature for a faint row that omits type', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.faint_signatures = [{}];
    }),
  );

  expect(stdout.split('\n')).toContain('  - signature');
});

test('survey_system prints signature for a faint row with an empty-string type', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.faint_signatures = [{ type: '' }];
    }),
  );

  expect(stdout.split('\n')).toContain('  - signature');
});

test('survey_system omits Faint Signatures for non-record faint rows', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.faint_signatures = ['RAW_FAINT', null];
    }),
  );

  expect(stdout).not.toContain('Faint Signatures');
  expect(stdout).not.toContain('RAW_FAINT');
});

test('survey_system omits Faint Signatures when faint_signatures is not an array', () => {
  const stdout = stdoutOf(
    clonePresent((details) => {
      details.faint_signatures = { note: 'FAINT_OBJECT' };
    }),
  );

  expect(stdout).not.toContain('Faint Signatures');
  expect(stdout).not.toContain('FAINT_OBJECT');
});

function stdoutOfGetPoi(): string {
  return renderStructuredResult('get_poi', structuredClone(poiWorkabilityFixture), options, context).stdout.join('\n');
}

function lineContaining(stdout: string, snippet: string): string {
  const line = stdout.split('\n').find((candidate) => candidate.includes(snippet));
  expect(line).toBeDefined();
  return line ?? '';
}
