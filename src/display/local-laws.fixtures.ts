import type { HighValueFixtureEntry } from './formatter-fixtures.ts';

export const getLocalLawsFixture: Record<string, unknown> = {
  system_id: 'blackthorn',
  claims: [
    {
      exemptions: ['aggression'],
      faction_id: 'f7b12c6034834c1eaea51b83e64a65fb',
      faction_tag: 'HAUL',
      laws: [
        { effective_at: '2026-12-14T10:00:00Z', fine: 20000, type: 'aggression' },
        { effective_at: '2026-12-14T10:00:00Z', fine: 5000, type: 'entry' },
      ],
      right: 'entry',
      scheduled: [{ effective_at: '2026-12-16T10:00:00Z', type: 'extraction' }],
    },
    {
      faction_id: 'hive',
      faction_tag: 'HIVE',
      laws: [{ type: 'murder', fine: 0 }],
      scheduled: [],
      right: '',
      exemptions: ['aggression', 'murder'],
      enforcement: { control: -2, helping: ['entry'], hurting: ['piracy'] },
    },
  ],
};

export const localLawsHighValueFixtures: Record<string, HighValueFixtureEntry> = {
  get_local_laws: {
    command: 'get_local_laws',
    fixture: getLocalLawsFixture,
    schemaTarget: 'structuredContent',
  },
};
