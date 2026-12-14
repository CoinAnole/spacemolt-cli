import type { HighValueFixtureEntry } from './formatter-fixtures.ts';

function party(factionId: string, label: string): Record<string, unknown> {
  return { faction_id: factionId, label };
}

function baseTreaty(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'treaty_harbor',
    kind: 'treaty',
    name: 'Harbor Pact',
    parties: [party('fac_dmx', 'Drift Matrix [DMX]'), party('fac_wrd', 'Wardens [WRD]')],
    public: false,
    clauses: [{ type: 'defense_pact' }],
    status: 'proposed',
    version: 1,
    proposed_by: 'fac_dmx',
    created_at: '2026-05-01T00:00:00Z',
    ...overrides,
  };
}

const viewTreaty = baseTreaty({
  status: 'active',
  version: 2,
  duration_days: 30,
  preamble: 'Shared harbors.',
  closing: 'Done.',
  signed_at: '2026-05-02T00:00:00Z',
  clauses: [
    {
      type: 'market_fee',
      grantor: 'fac_dmx',
      text: 'Harbor rates.',
      base_id: 'aurora_freeport',
      gate_id: 'gate_far',
      credits: 0,
      fee_bps: 25,
      price: 0,
      mode: 'price',
      intel: 'both',
      services: ['market', 'repair'],
      war_id: 'war_1',
    },
    { type: 'defense_pact' },
  ],
  amendment: {
    version: 3,
    proposed_by: 'fac_wrd',
    at: '2026-06-01T00:00:00Z',
    name: 'Harbor Pact',
    public: true,
    clauses: [{ type: 'tribute', credits: 100, grantor: 'fac_dmx' }],
  },
  history: [
    {
      version: 1,
      proposed_by: 'fac_dmx',
      at: '2026-05-01T00:00:00Z',
      name: 'Harbor Pact',
      public: false,
      clauses: [{ type: 'defense_pact' }],
    },
  ],
  rendered_text: 'The parties agree.\nSecond line.',
});

export const treatyViewFixture = {
  action: 'view',
  treaty: viewTreaty,
};

export const treatyListFixture = {
  action: 'list',
  treaties: [baseTreaty(), baseTreaty({ id: 'treaty_second', name: 'Second Pact', public: true })],
};

export const treatyPublicFixture = {
  action: 'public',
  treaties: [baseTreaty({ public: true, status: 'active' })],
};

export const treatyAcceptFixture = {
  details: {
    action: 'accept',
    message: 'Signed the treaty.',
    treaty: baseTreaty({ status: 'active', signed_at: '2026-05-02T00:00:00Z' }),
    ended_wars: [
      {
        war_id: 'war_old',
        faction_id: 'fac_dmx',
        enemy_faction_id: 'fac_wrd',
        enemy_label: 'Wardens [WRD]',
      },
    ],
    joined_wars: [
      {
        war_id: 'war_join',
        faction_id: 'fac_dmx',
        enemy_faction_id: 'fac_rim',
        enemy_label: 'Rim Compact [RIM]',
      },
    ],
    payments: [
      {
        kind: 'signing_payment',
        from_faction_id: 'fac_dmx',
        to_faction_id: 'fac_wrd',
        credits: 0,
      },
    ],
  },
};

export const treatyDeclareFixture = {
  details: {
    action: 'declare',
    message: 'Declared war.',
    treaty: baseTreaty({
      kind: 'declaration',
      declaration_type: 'war',
      name: 'War on Wardens',
      status: 'active',
      war_id: 'war_new',
      preamble: 'Territory.',
    }),
  },
};

function mutationFixture(action: string): Record<string, unknown> {
  return {
    details: {
      action,
      message: `${action} sent.`,
      treaty: baseTreaty(),
    },
  };
}

const MUTATION_ROUTES: Record<string, string> = {
  accept: 'POST /api/v2/spacemolt_faction/treaty_accept',
  amend: 'POST /api/v2/spacemolt_faction/treaty_amend',
  cancel: 'POST /api/v2/spacemolt_faction/treaty_cancel',
  counter: 'POST /api/v2/spacemolt_faction/treaty_counter',
  declare: 'POST /api/v2/spacemolt_faction/treaty_declare',
  decline: 'POST /api/v2/spacemolt_faction/treaty_decline',
  propose: 'POST /api/v2/spacemolt_faction/treaty_propose',
  revoke: 'POST /api/v2/spacemolt_faction/treaty_revoke',
  withdraw: 'POST /api/v2/spacemolt_faction/treaty_withdraw',
};

function mutationEntry(action: string, fixture: Record<string, unknown>): HighValueFixtureEntry {
  return {
    command: `faction_treaty_${action}`,
    fixture,
    apiRoute: MUTATION_ROUTES[action],
    schemaTarget: 'details',
  };
}

export const treatyDiffFixture = {
  action: 'diff',
  treaty_id: '15cbaa958009401fab1fc347aa3c7516',
  from_version: 1,
  to_version: 2,
  pending: true,
  changes: [
    {
      field: 'name',
      before: 'Treaty of Alpha and Beta',
      after: 'Alpha and Beta Trade Accord',
    },
  ],
  added_clauses: [
    {
      type: 'free_text',
      text: 'Both parties will post weekly freight schedules.',
    },
  ],
  removed_clauses: [],
  added_parties: [],
  removed_parties: [],
};

export const treatyHighValueFixtures: Record<string, HighValueFixtureEntry> = {
  faction_treaty_diff: {
    command: 'faction_treaty_diff',
    fixture: treatyDiffFixture,
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_diff',
  },
  faction_treaty_view: {
    command: 'faction_treaty_view',
    fixture: treatyViewFixture,
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_view',
  },
  faction_treaty_list: {
    command: 'faction_treaty_list',
    fixture: treatyListFixture,
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_list',
  },
  faction_treaty_public: {
    command: 'faction_treaty_public',
    fixture: treatyPublicFixture,
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_public',
  },
  faction_treaty_accept: mutationEntry('accept', treatyAcceptFixture),
  faction_treaty_declare: mutationEntry('declare', treatyDeclareFixture),
  faction_treaty_amend: mutationEntry('amend', mutationFixture('amend')),
  faction_treaty_cancel: mutationEntry('cancel', mutationFixture('cancel')),
  faction_treaty_counter: mutationEntry('counter', mutationFixture('counter')),
  faction_treaty_decline: mutationEntry('decline', mutationFixture('decline')),
  faction_treaty_propose: mutationEntry('propose', mutationFixture('propose')),
  faction_treaty_revoke: mutationEntry('revoke', mutationFixture('revoke')),
  faction_treaty_withdraw: mutationEntry('withdraw', mutationFixture('withdraw')),
};
