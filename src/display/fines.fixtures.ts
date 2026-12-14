import type { HighValueFixtureEntry } from './formatter-fixtures.ts';

/** OpenAPI example notice. closed_at is omitted while the fine is open. */
export const openFactionFine = {
  alleged_at: '2026-12-15T10:00:00Z',
  credits: 5000,
  faction_id: 'f7b12c6034834c1eaea51b83e64a65fb',
  fine_id: 'ae30cfa1a74e4d5980a9ffbe42bc9a8e',
  issued_at: '2026-12-15T10:05:00Z',
  law: 'entry',
  officer_id: '04210f2e784b445eb35d421763ab1f04',
  player_id: '05734acb604a4b8195da3512878bf972',
  status: 'open',
  system_id: 'blackthorn',
};

export const getFinesFixture: Record<string, unknown> = {
  fines: [openFactionFine],
  issued: false,
  page: 1,
  total: 1,
};

function closedFine(status: string): Record<string, unknown> {
  return {
    ...openFactionFine,
    closed_at: '2026-12-15T10:10:00Z',
    status,
  };
}

export const issueFineFixture: Record<string, unknown> = {
  details: { fine: openFactionFine },
};

export const payFineFixture: Record<string, unknown> = {
  details: { fine: closedFine('paid') },
};

export const waiveFineFixture: Record<string, unknown> = {
  details: { fine: closedFine('waived') },
};

export const finesHighValueFixtures: Record<string, HighValueFixtureEntry> = {
  faction_get_fines: {
    command: 'faction_get_fines',
    fixture: getFinesFixture,
    schemaTarget: 'structuredContent',
  },
  faction_issue_fine: {
    command: 'faction_issue_fine',
    fixture: issueFineFixture,
    schemaTarget: 'details',
  },
  faction_pay_fine: {
    command: 'faction_pay_fine',
    fixture: payFineFixture,
    schemaTarget: 'details',
  },
  faction_waive_fine: {
    command: 'faction_waive_fine',
    fixture: waiveFineFixture,
    schemaTarget: 'details',
  },
};
