import { c, emitLine, finiteNumber, formatter, isRecord } from './helpers.ts';

function numberValue(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '' || typeof value === 'boolean') return undefined;
  return finiteNumber(value);
}

function formatNumber(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toLocaleString();
  const number = numberValue(value);
  if (number === undefined) return undefined;
  return number.toLocaleString();
}

function formatCredits(value: unknown): string | undefined {
  const number = formatNumber(value);
  return number === undefined ? undefined : `${number} cr`;
}

function isFiniteOrBigint(value: unknown): value is number | bigint {
  return typeof value === 'bigint' || (typeof value === 'number' && Number.isFinite(value));
}

function formatBps(value: unknown): string | undefined {
  const number = numberValue(value);
  if (number === undefined) return undefined;
  return `${
    Number.isInteger(number / 100)
      ? (number / 100).toFixed(0)
      : (number / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
  }%`;
}

function formatPolicyTimestamp(value: unknown): string | undefined {
  const timestamp = numberValue(value);
  if (timestamp === undefined) return undefined;
  const date = new Date(timestamp > 1_000_000_000_000 ? timestamp : timestamp * 1000);
  if (Number.isNaN(date.getTime())) return formatNumber(value);
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

function joinParts(parts: Array<string | undefined>, fallback = ''): string {
  return parts.filter((part): part is string => Boolean(part)).join(', ') || fallback;
}

function formatCitizenship(policy: Record<string, unknown>): string {
  if (policy.citizenship_open === false) return 'Closed';

  const parts: string[] = [];
  if (policy.citizenship_auto_approve === true) {
    parts.push('Auto-approved');
  } else {
    const fee = formatCredits(policy.citizenship_fee);
    const minBalance = formatCredits(policy.citizenship_min_balance);
    const minRep = formatNumber(policy.citizenship_min_reputation);
    const requirements = [
      fee === undefined ? undefined : `Fee ${fee}`,
      minBalance === undefined ? undefined : `min balance ${minBalance}`,
      minRep === undefined ? undefined : `min rep ${minRep}`,
    ].filter((part): part is string => Boolean(part));
    parts.push(requirements.length ? requirements.join(', ') : 'Open');
  }

  if (policy.citizenship_exclusive === true) parts.push('exclusive');
  return parts.join('; ');
}

function formatTaxes(policy: Record<string, unknown>): string {
  return joinParts([
    formatBps(policy.sales_tax_bps) && `Sales ${formatBps(policy.sales_tax_bps)}`,
    formatBps(policy.income_tax_bps) && `income ${formatBps(policy.income_tax_bps)}`,
    formatBps(policy.property_tax_bps) && `property ${formatBps(policy.property_tax_bps)}`,
    formatBps(policy.default_foreign_sales_tax_bps) &&
      `foreign default ${formatBps(policy.default_foreign_sales_tax_bps)}`,
    formatBps(policy.stateless_sales_tax_bps) && `stateless ${formatBps(policy.stateless_sales_tax_bps)}`,
  ]);
}

function formatForeignOverrides(value: unknown): string {
  if (!isRecord(value)) return '';
  return Object.entries(value)
    .map(([empire, bps]) => {
      const tax = formatBps(bps);
      return tax === undefined ? undefined : `${empire} ${tax}`;
    })
    .filter((part): part is string => Boolean(part))
    .join(', ');
}

function formatBpsMap(value: unknown): string {
  if (!isRecord(value)) return '';
  return Object.entries(value)
    .map(([empire, bps]) => {
      const amount = formatBps(bps);
      return amount === undefined ? undefined : `${empire} ${amount}`;
    })
    .filter((part): part is string => Boolean(part))
    .join(', ');
}

function formatUnknownRecord(value: Record<string, unknown>): string {
  return Object.entries(value)
    .map(([key, fieldValue]) => {
      if (fieldValue === undefined || fieldValue === null || isRecord(fieldValue) || Array.isArray(fieldValue))
        return undefined;
      return `${key} ${fieldValue}`;
    })
    .filter((part): part is string => Boolean(part))
    .join(', ');
}

function formatBracketRange(bracket: Record<string, unknown>): string | undefined {
  const lower = formatNumber(bracket.lower_bound);
  const upper = bracket.upper_bound === undefined ? undefined : formatNumber(bracket.upper_bound);
  const rate = formatBps(bracket.rate_bps);
  const tax = formatCredits(bracket.tax_from_bracket);
  const income = formatCredits(bracket.income_in_bracket);
  if (!lower && !upper && !rate && !tax && !income) return undefined;

  const range = upper === undefined ? `${lower ?? '0'}+` : `${lower ?? '0'}-${upper}`;
  const base = [range, rate === undefined ? undefined : `@ ${rate}`].filter(Boolean).join(' ') || 'bracket';
  const details = joinParts([
    income === undefined ? undefined : `${income} income`,
    tax === undefined ? undefined : `${tax} tax`,
  ]);
  return details ? `${base} (${details})` : base;
}

function formatTaxEntries(value: unknown, kind: 'income' | 'property'): string | undefined {
  if (!Array.isArray(value)) {
    if (isRecord(value)) return formatUnknownRecord(value);
    return value === undefined || value === null || value === '' ? undefined : String(value);
  }

  const entries = value
    .filter(isRecord)
    .map((entry) => {
      const empire = entry.empire === undefined ? undefined : String(entry.empire);
      const rate = formatBps(entry.rate_bps);
      const owed = formatCredits(entry.owed);
      const gross = formatCredits(entry.gross);
      const credit = formatCredits(entry.credit);
      const assessed = formatCredits(entry.assessed_value);
      const brackets = Array.isArray(entry.brackets)
        ? entry.brackets.filter(isRecord).map(formatBracketRange).filter(Boolean).join('; ')
        : '';

      const details =
        kind === 'income'
          ? joinParts([
              gross === undefined ? undefined : `gross ${gross}`,
              credit === undefined ? undefined : `credit ${credit}`,
              rate === undefined ? undefined : `rate ${rate}`,
              brackets ? `brackets ${brackets}` : undefined,
            ])
          : joinParts([
              assessed === undefined ? undefined : `assessed ${assessed}`,
              rate === undefined ? undefined : `rate ${rate}`,
              brackets ? `brackets ${brackets}` : undefined,
            ]);

      const paid = formatCredits(entry.paid);
      const unpaid = formatCredits(entry.unpaid);
      const head = [empire, owed === undefined ? undefined : `owed ${owed}`]
        .filter((part): part is string => Boolean(part))
        .join(' ');
      const label =
        [
          head || undefined,
          paid === undefined ? undefined : `paid ${paid}`,
          unpaid === undefined ? undefined : `unpaid ${unpaid}`,
        ]
          .filter((part): part is string => Boolean(part))
          .join(', ') || 'entry';
      return details ? `${label} (${details})` : label;
    })
    .filter(Boolean);

  return entries.length ? entries.join('; ') : undefined;
}

function formatSalesTaxRates(value: unknown): string | undefined {
  if (!Array.isArray(value)) {
    if (isRecord(value)) return formatBpsMap(value);
    return value === undefined || value === null || value === '' ? undefined : String(value);
  }

  const rates = value
    .filter(isRecord)
    .map((entry) => {
      const empire = entry.empire === undefined ? undefined : String(entry.empire);
      const rate = formatBps(entry.rate_bps);
      const reason =
        entry.reason === undefined || entry.reason === null || entry.reason === '' ? undefined : String(entry.reason);
      const label = [empire, rate].filter(Boolean).join(' ') || 'rate';
      return reason ? `${label} (${reason})` : label;
    })
    .filter(Boolean);

  return rates.length ? rates.join(', ') : undefined;
}

function formatTaxableIncomeSources(value: unknown): string | undefined {
  if (!Array.isArray(value)) {
    if (isRecord(value)) return formatUnknownRecord(value);
    return value === undefined || value === null || value === '' ? undefined : String(value);
  }

  const sources = value
    .filter(isRecord)
    .map((entry) => {
      const category = entry.category === undefined ? undefined : String(entry.category);
      const amount = formatCredits(entry.amount);
      return [category, amount].filter(Boolean).join(' ') || 'source';
    })
    .filter(Boolean);

  return sources.length ? sources.join(', ') : undefined;
}

function formatAssessedPropertySources(value: unknown): string | undefined {
  if (!Array.isArray(value)) {
    if (isRecord(value)) return formatUnknownRecord(value);
    return value === undefined || value === null || value === '' ? undefined : String(value);
  }

  const sources = value
    .filter(isRecord)
    .map((entry) => {
      const ship = entry.ship_id === undefined ? undefined : String(entry.ship_id);
      const valueText = formatCredits(entry.value);
      return [ship, valueText].filter(Boolean).join(' ') || 'ship';
    })
    .filter(Boolean);

  return sources.length ? sources.join(', ') : undefined;
}

function formatStatementTimestamp(value: unknown): string | undefined {
  if (typeof value === 'number') return formatPolicyTimestamp(value);
  if (typeof value !== 'string') return undefined;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return undefined;
  const date = new Date(parsed);
  if (Number.isNaN(date.getTime())) return undefined;
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

function formatCreditMap(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const entries = Object.entries(value)
    .map(([key, fieldValue]) => {
      const amount = formatCredits(fieldValue);
      return amount === undefined ? undefined : `${key} ${amount}`;
    })
    .filter((part): part is string => Boolean(part));
  return entries.length ? entries.join(', ') : undefined;
}

function emitStatement(statement: Record<string, unknown>): void {
  emitLine(`\n${c.bright}=== Latest Weekly Statement ===${c.reset}`);

  const periodStarted = formatStatementTimestamp(statement.period_started_at);
  if (periodStarted !== undefined) {
    const zeroTime =
      statement.period_started_at === 0 ||
      statement.period_started_at === '1970-01-01T00:00:00Z' ||
      (typeof statement.period_started_at === 'string' && Date.parse(statement.period_started_at) === 0);
    emitLine(`Period started: ${zeroTime ? 'none' : periodStarted}`);
  }

  const assessedAt = formatStatementTimestamp(statement.assessed_at);
  if (assessedAt !== undefined) emitLine(`Assessed at: ${assessedAt}`);
  if (statement.tick !== undefined) emitLine(`Tick: ${formatNumber(statement.tick) ?? statement.tick}`);
  if (statement.preview !== undefined) emitLine(`Preview: ${statement.preview}`);
  if (statement.inactivity_exempt !== undefined) emitLine(`Inactivity exempt: ${statement.inactivity_exempt}`);
  if (statement.income_gross !== undefined) {
    emitLine(`Income gross: ${formatCredits(statement.income_gross) ?? statement.income_gross}`);
  }
  const incomeByCategory = formatCreditMap(statement.income_by_category);
  if (incomeByCategory) emitLine(`Income by category: ${incomeByCategory}`);
  if (statement.market_purchases !== undefined) {
    emitLine(`Market purchases: ${formatCredits(statement.market_purchases) ?? statement.market_purchases}`);
  }
  if (statement.loss_carryforward_previous !== undefined) {
    emitLine(
      `Previous loss carryforward: ${formatCredits(statement.loss_carryforward_previous) ?? statement.loss_carryforward_previous}`,
    );
  }
  if (statement.market_deduction !== undefined) {
    emitLine(`Market deduction: ${formatCredits(statement.market_deduction) ?? statement.market_deduction}`);
  }
  if (statement.loss_carryforward_next !== undefined) {
    emitLine(
      `Next loss carryforward: ${formatCredits(statement.loss_carryforward_next) ?? statement.loss_carryforward_next}`,
    );
  }
  if (statement.taxable_income !== undefined) {
    emitLine(`Taxable income: ${formatCredits(statement.taxable_income) ?? statement.taxable_income}`);
  }
  if (statement.property_value !== undefined) {
    emitLine(`Property value: ${formatCredits(statement.property_value) ?? statement.property_value}`);
  }
  const ships = formatAssessedPropertySources(statement.ships);
  if (ships) emitLine(`Ships: ${ships}`);
  const income = formatTaxEntries(statement.income, 'income');
  if (income) emitLine(`Income: ${income}`);
  const property = formatTaxEntries(statement.property, 'property');
  if (property) emitLine(`Property: ${property}`);
  if (statement.paid_from_prepaid !== undefined) {
    emitLine(`Paid from prepaid: ${formatCredits(statement.paid_from_prepaid) ?? statement.paid_from_prepaid}`);
  }
  if (statement.paid_from_wallet !== undefined) {
    emitLine(`Paid from wallet: ${formatCredits(statement.paid_from_wallet) ?? statement.paid_from_wallet}`);
  }
  if (statement.refund !== undefined) emitLine(`Refund: ${formatCredits(statement.refund) ?? statement.refund}`);
  if (statement.total_owed !== undefined) {
    emitLine(`Total owed: ${formatCredits(statement.total_owed) ?? statement.total_owed}`);
  }
  if (statement.total_paid !== undefined) {
    emitLine(`Total paid: ${formatCredits(statement.total_paid) ?? statement.total_paid}`);
  }
  if (statement.total_unpaid !== undefined) {
    emitLine(`Total unpaid: ${formatCredits(statement.total_unpaid) ?? statement.total_unpaid}`);
  }
}

function formatFees(policy: Record<string, unknown>): string {
  return joinParts([
    formatBps(policy.listing_fee_bps) && `Listing ${formatBps(policy.listing_fee_bps)}`,
    formatBps(policy.ship_listing_fee_bps) && `ship ${formatBps(policy.ship_listing_fee_bps)}`,
    formatBps(policy.facility_rent_multiplier_bps) && `rent ${formatBps(policy.facility_rent_multiplier_bps)}`,
  ]);
}

function formatCosts(policy: Record<string, unknown>): string {
  const fuelTax = formatNumber(policy.fuel_tax_per_unit);
  const repairCost = formatNumber(policy.repair_cost_per_hull);
  const startingCredits = formatCredits(policy.starting_credits);
  return joinParts([
    fuelTax === undefined ? undefined : `Fuel ${fuelTax} cr/unit`,
    repairCost === undefined ? undefined : `repair ${repairCost} cr/hull`,
    startingCredits === undefined ? undefined : `starting ${startingCredits}`,
  ]);
}

function formatLaw(policy: Record<string, unknown>): string {
  const attackBounty = formatCredits(policy.bounty_attack);
  const killBounty = formatCredits(policy.bounty_kill);
  const customsEvasionBounty = isFiniteOrBigint(policy.bounty_customs_evasion)
    ? formatCredits(policy.bounty_customs_evasion)
    : undefined;
  const mineBounty = isFiniteOrBigint(policy.bounty_mine) ? formatCredits(policy.bounty_mine) : undefined;
  const delinquencyBounty = formatNumber(policy.tax_delinquency_bounty_per_credit);
  return joinParts([
    attackBounty === undefined ? undefined : `Attack bounty ${attackBounty}`,
    killBounty === undefined ? undefined : `kill bounty ${killBounty}`,
    customsEvasionBounty === undefined ? undefined : `customs evasion bounty ${customsEvasionBounty}`,
    mineBounty === undefined ? undefined : `mine bounty ${mineBounty}`,
    delinquencyBounty === undefined ? undefined : `tax delinquency ${delinquencyBounty}/credit`,
  ]);
}

function formatEnforcement(policy: Record<string, unknown>): string {
  const jailHours = formatNumber(policy.jail_duration_hours);
  const shootThreshold = formatNumber(policy.shoot_on_sight_threshold);
  const customsFine = formatBps(policy.customs_fine_multiplier_bps);
  return joinParts([
    jailHours === undefined ? undefined : `jail ${jailHours}h`,
    shootThreshold === undefined ? undefined : `shoot <= ${shootThreshold}`,
    customsFine === undefined ? undefined : `customs fine ${customsFine}`,
  ]);
}

function formatReputation(policy: Record<string, unknown>): string {
  const attackPenalty = formatNumber(policy.rep_penalty_attack);
  const killPenalty = formatNumber(policy.rep_penalty_kill);
  const customsEvasionPenalty = isFiniteOrBigint(policy.rep_penalty_customs_evasion)
    ? formatNumber(policy.rep_penalty_customs_evasion)
    : undefined;
  const minePenalty = isFiniteOrBigint(policy.rep_penalty_mine) ? formatNumber(policy.rep_penalty_mine) : undefined;
  const restore = formatBps(policy.bounty_rep_restoration_bps);
  const restoreCap = formatNumber(policy.bounty_rep_restoration_cap);
  const decay = formatNumber(policy.rep_decay_amount);
  const tradeFillCap = formatNumber(policy.rep_trade_fill_cap);
  const tradeFillDivisor = formatNumber(policy.rep_trade_fill_divisor);
  const citizenBaseline = formatNumber(policy.rep_baseline_citizen);
  const outsiderBaseline = formatNumber(policy.rep_baseline_outsider);
  return joinParts([
    attackPenalty === undefined ? undefined : `Attack -${attackPenalty}`,
    killPenalty === undefined ? undefined : `kill -${killPenalty}`,
    customsEvasionPenalty === undefined ? undefined : `customs evasion -${customsEvasionPenalty}`,
    minePenalty === undefined ? undefined : `mine -${minePenalty}`,
    restore === undefined ? undefined : `restore ${restore}${restoreCap === undefined ? '' : ` cap ${restoreCap}`}`,
    decay === undefined ? undefined : `decay ${decay}`,
    tradeFillCap === undefined || tradeFillDivisor === undefined
      ? undefined
      : `trade fill cap ${tradeFillCap} per ${tradeFillDivisor}`,
    citizenBaseline === undefined || outsiderBaseline === undefined
      ? undefined
      : `baseline ${citizenBaseline}/${outsiderBaseline}`,
  ]);
}

function formatContraband(value: unknown): string {
  if (!Array.isArray(value) || value.length === 0) return 'None';
  return value.map(String).join(', ');
}

function policyRows(empires: unknown[]): Array<Record<string, unknown>> {
  return empires.filter(isRecord).map((policy) => ({
    empire: policy.empire_id,
    citizenship: formatCitizenship(policy),
    taxes: formatTaxes(policy),
    foreign: formatForeignOverrides(policy.foreign_sales_tax_bps),
    incomeDeductions: formatBpsMap(policy.foreign_income_tax_deduction),
    fees: formatFees(policy),
    costs: formatCosts(policy),
    law: formatLaw(policy),
    enforcement: formatEnforcement(policy),
    reputation: formatReputation(policy),
    contraband: formatContraband(policy.contraband_items),
    updated: formatPolicyTimestamp(policy.policy_updated_at),
  }));
}

function emitPolicyLine(label: string, value: unknown): void {
  if (value === undefined || value === null || value === '') return;
  emitLine(`  ${label}: ${value}`);
}

export const empireFormatters = [
  formatter(
    (r) => {
      if (r.income_tax === undefined && r.property_tax === undefined && r.sales_tax_rates === undefined) return false;
      emitLine(`\n${c.bright}=== Tax Estimate ===${c.reset}`);
      if (r.tax_collection_active !== undefined) emitLine(`Collection active: ${r.tax_collection_active}`);
      if (r.inactivity_exempt !== undefined) emitLine(`Inactivity exempt: ${r.inactivity_exempt}`);
      if (Array.isArray(r.outstanding_bounties)) {
        const rows = r.outstanding_bounties.filter(isRecord);
        if (rows.length === 0) {
          emitLine('Outstanding bounties: none');
        } else {
          emitLine('Outstanding bounties:');
          for (const row of rows) {
            const empire = row.empire === undefined ? 'unknown' : String(row.empire);
            const bounty = formatNumber(row.bounty);
            emitLine(`  ${empire}: ${bounty === undefined ? 'unknown' : `${bounty} cr`}`);
          }
        }
      }
      if (typeof r.payment_guidance === 'string' && r.payment_guidance !== '') {
        emitLine(`Payment guidance: ${r.payment_guidance}`);
      }
      if (r.taxable_income_to_date !== undefined)
        emitLine(`Taxable income: ${formatCredits(r.taxable_income_to_date) ?? r.taxable_income_to_date}`);
      if (r.market_sales_to_date !== undefined)
        emitLine(`Market sales: ${formatCredits(r.market_sales_to_date) ?? r.market_sales_to_date}`);
      if (r.market_cost_of_goods_deducted !== undefined)
        emitLine(
          `Cost of goods deducted: ${formatCredits(r.market_cost_of_goods_deducted) ?? r.market_cost_of_goods_deducted}`,
        );
      if (r.taxable_market_income !== undefined)
        emitLine(`Taxable market income: ${formatCredits(r.taxable_market_income) ?? r.taxable_market_income}`);
      if (r.market_loss_carryforward !== undefined)
        emitLine(
          `Market loss carryforward: ${formatCredits(r.market_loss_carryforward) ?? r.market_loss_carryforward}`,
        );
      const incomeTax = formatTaxEntries(r.income_tax, 'income');
      if (incomeTax) emitLine(`Income tax: ${incomeTax}`);
      if (r.income_tax_total !== undefined)
        emitLine(`Income tax total: ${formatCredits(r.income_tax_total) ?? r.income_tax_total}`);
      if (r.assessed_property_value !== undefined)
        emitLine(`Assessed property: ${formatCredits(r.assessed_property_value) ?? r.assessed_property_value}`);
      const propertyTax = formatTaxEntries(r.property_tax, 'property');
      if (propertyTax) emitLine(`Property tax: ${propertyTax}`);
      if (r.property_tax_total !== undefined)
        emitLine(`Property tax total: ${formatCredits(r.property_tax_total) ?? r.property_tax_total}`);
      if (r.tax_prepaid !== undefined) emitLine(`Tax prepaid: ${formatCredits(r.tax_prepaid) ?? r.tax_prepaid}`);
      const salesTaxRates = formatSalesTaxRates(r.sales_tax_rates);
      if (salesTaxRates) emitLine(`Sales tax rates: ${salesTaxRates}`);
      const taxableIncomeBySource = formatTaxableIncomeSources(r.taxable_income_by_source);
      if (taxableIncomeBySource) emitLine(`Income by source: ${taxableIncomeBySource}`);
      const assessedPropertyByShip = formatAssessedPropertySources(r.assessed_property_by_ship);
      if (assessedPropertyByShip) emitLine(`Property by ship: ${assessedPropertyByShip}`);
      const lastAssessed = formatPolicyTimestamp(r.last_assessed_at);
      if (lastAssessed) emitLine(`Last assessed: ${lastAssessed}`);
      const lastPropertyAssessed = formatPolicyTimestamp(r.last_property_assessed_at);
      if (lastPropertyAssessed) emitLine(`Last property assessed: ${lastPropertyAssessed}`);
      if (r.next_assessment_approx_seconds !== undefined)
        emitLine(`Next assessment approx: ${r.next_assessment_approx_seconds}s`);
      if (r.note) emitLine(`${c.dim}${r.note}${c.reset}`);
      if (isRecord(r.latest_statement)) emitStatement(r.latest_statement);
      return true;
    },
    { commands: ['get_tax_estimate'] },
  ),

  formatter(
    (result) => {
      if (!Array.isArray(result.empires)) return false;

      const rows = policyRows(result.empires);
      emitLine(
        `\n${c.bright}${result.empires.length === 1 ? '=== Empire Policy ===' : '=== Empire Policies ==='}${c.reset}`,
      );
      if (rows.length === 0) {
        emitLine('(None)');
        return true;
      }

      for (const row of rows) {
        emitLine('');
        emitLine(`${c.bright}${row.empire ?? 'unknown'}${c.reset}`);
        emitPolicyLine('Citizenship', row.citizenship);
        emitPolicyLine('Taxes', row.taxes);
        emitPolicyLine('Foreign Overrides', row.foreign);
        emitPolicyLine('Foreign Income Deductions', row.incomeDeductions);
        emitPolicyLine('Fees', row.fees);
        emitPolicyLine('Costs', row.costs);
        emitPolicyLine('Bounties', row.law);
        emitPolicyLine('Enforcement', row.enforcement);
        emitPolicyLine('Reputation', row.reputation);
        emitPolicyLine('Contraband', row.contraband);
        emitPolicyLine('Updated', row.updated);
      }
      return true;
    },
    { commands: ['get_empire_info'] },
  ),
];
