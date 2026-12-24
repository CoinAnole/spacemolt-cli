import { describe, expect, test } from 'bun:test';
import { rawColors } from './ansi.ts';
import {
  emitCreditBalance,
  emitStationDefences,
  emitStationFuelPricing,
  emitStationIds,
  emitStationLifeSupport,
  emitStationPower,
  isOverCapacity,
  overCapacitySuffix,
  withDisplayRenderBuffer,
} from './helpers.ts';

function withBuffer<T>(fn: () => T, options: { plain?: boolean } = {}): T {
  const buffer = { stdout: [] as string[], stderr: [] as string[] };
  return withDisplayRenderBuffer(buffer, fn, options);
}

function suffixPlain(used: unknown, capacity: unknown): string {
  return withBuffer(() => overCapacitySuffix(used, capacity), { plain: true });
}

function suffixColor(used: unknown, capacity: unknown): string {
  return withBuffer(() => overCapacitySuffix(used, capacity), { plain: false });
}

describe('isOverCapacity', () => {
  test('true when used exceeds capacity', () => {
    expect(withBuffer(() => isOverCapacity(40, 34))).toBe(true);
  });

  test('false when equal or under', () => {
    expect(withBuffer(() => isOverCapacity(34, 34))).toBe(false);
    expect(withBuffer(() => isOverCapacity(16, 34))).toBe(false);
  });

  test('false when used or capacity is not finite', () => {
    expect(withBuffer(() => isOverCapacity(undefined, 34))).toBe(false);
    expect(withBuffer(() => isOverCapacity(40, undefined))).toBe(false);
    expect(withBuffer(() => isOverCapacity(Number.NaN, 34))).toBe(false);
    expect(withBuffer(() => isOverCapacity(40, Number.NaN))).toBe(false);
    expect(withBuffer(() => isOverCapacity('not-a-number', 34))).toBe(false);
    expect(withBuffer(() => isOverCapacity(40, 'not-a-number'))).toBe(false);
  });

  test('coerces numeric strings', () => {
    expect(withBuffer(() => isOverCapacity('40', '34'))).toBe(true);
  });

  test('coerces empty string and null to 0', () => {
    expect(withBuffer(() => isOverCapacity(5, ''))).toBe(true);
    expect(withBuffer(() => isOverCapacity(5, null))).toBe(true);
  });

  test('capacity 0 is over when used is positive; 0/0 is full', () => {
    expect(withBuffer(() => isOverCapacity(5, 0))).toBe(true);
    expect(withBuffer(() => isOverCapacity(0, 0))).toBe(false);
  });
});

describe('overCapacitySuffix', () => {
  test('appends over-capacity when used exceeds capacity', () => {
    expect(suffixPlain(40, 34)).toBe(' (over capacity)');
  });

  test('empty when equal or under', () => {
    expect(suffixPlain(34, 34)).toBe('');
    expect(suffixPlain(16, 34)).toBe('');
  });

  test('empty when used or capacity is not finite', () => {
    expect(suffixPlain(undefined, 34)).toBe('');
    expect(suffixPlain(40, undefined)).toBe('');
    expect(suffixPlain(Number.NaN, 34)).toBe('');
    expect(suffixPlain('not-a-number', 34)).toBe('');
  });

  test('coerces numeric strings', () => {
    expect(suffixPlain('40', '34')).toBe(' (over capacity)');
  });

  test('coerces empty string and null to 0', () => {
    expect(suffixPlain(5, '')).toBe(' (over capacity)');
    expect(suffixPlain(5, null)).toBe(' (over capacity)');
  });

  test('capacity 0 is over when used is positive; 0/0 is full', () => {
    expect(suffixPlain(5, 0)).toBe(' (over capacity)');
    expect(suffixPlain(0, 0)).toBe('');
  });

  test('yellow wraps the phrase when color is on', () => {
    expect(suffixPlain(40, 34)).toBe(' (over capacity)');
    const colored = suffixColor(40, 34);
    expect(colored).toContain('(over capacity)');
    expect(colored).toContain(rawColors.yellow);
    expect(colored).not.toBe(suffixPlain(40, 34));
  });
});

describe('emitStationFuelPricing', () => {
  test('fuel price prints explicit 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationFuelPricing({ fuel_price: 0 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Fuel Price: 0 credits');
  });

  test('fuel tax prints explicit 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationFuelPricing({ fuel_tax_per_unit: 0 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Fuel Tax: 0 credits/unit');
  });

  test('all-in refuel price prints explicit 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationFuelPricing({ fuel_price_all_in: 0 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('All-in Refuel Price: 0 credits/unit');
  });

  test('omitted station fuel prices print nothing', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    const printed = withDisplayRenderBuffer(buffer, () => emitStationFuelPricing({}), { plain: true });
    expect(printed).toBe(false);
    const stdout = buffer.stdout.join('\n');
    expect(stdout).not.toContain('Fuel Price');
    expect(stdout).not.toContain('Fuel Tax');
    expect(stdout).not.toContain('All-in Refuel Price');
  });
});

describe('emitStationDefences', () => {
  test('emitStationDefences prints explicit armor 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationDefences({ armor: 0 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Armor: 0');
  });

  test('emitStationDefences prints explicit hull 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationDefences({ hull: 0, max_hull: 10 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Hull: 0/10');
  });

  test('emitStationDefences prints guns dps without a reach suffix', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationDefences({ weapon_dps: 40 }), { plain: true });
    expect(buffer.stdout.join('\n')).toBe('Guns: 40 DPS');
  });

  test('emitStationDefences prints a hull question mark when hull is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationDefences({ max_hull: 10 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Hull: ?/10');
  });

  test('emitStationDefences prints a shield question mark when shield is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationDefences({ max_shield: 10 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Shield: ?/10');
  });

  test('emitStationDefences prints a max hull question mark when max_hull is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationDefences({ hull: 5 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Hull: 5/?');
  });

  test('emitStationDefences prints a max shield question mark when max_shield is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationDefences({ shield: 5 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Shield: 5/?');
  });

  test('emitStationDefences prints a dps question mark when only reach is set', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationDefences({ weapon_reach: 2 }), { plain: true });
    expect(buffer.stdout.join('\n')).toBe('Guns: ? DPS (reach 2)');
  });

  test('emitStationDefences prints Armor 0 when armor is null', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationDefences({ armor: null }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Armor: 0');
  });

  test('emitStationDefences prints anti_missile_pct as the sent integer percent, including 0', () => {
    const sent = { stdout: [] as string[], stderr: [] as string[] };
    const printed = withDisplayRenderBuffer(
      sent,
      () => emitStationDefences({ hull: 9, max_hull: 10, anti_missile_pct: 25 }),
      { plain: true },
    );
    const stdout = sent.stdout.join('\n');
    expect(printed).toBe(true);
    expect(stdout).toContain('Anti-missile: 25%');
    expect(stdout).not.toContain('0.25');
    expect(stdout).not.toContain('Point Defense');
    expect(stdout.indexOf('Hull: 9/10')).toBeLessThan(stdout.indexOf('Anti-missile: 25%'));

    const zero = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(zero, () => emitStationDefences({ anti_missile_pct: 0 }), { plain: true });
    expect(zero.stdout.join('\n')).toBe('Anti-missile: 0%');

    const one = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(one, () => emitStationDefences({ anti_missile_pct: 1 }), { plain: true });
    expect(one.stdout.join('\n')).toBe('Anti-missile: 1%');

    const negativeZero = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(negativeZero, () => emitStationDefences({ anti_missile_pct: -0 }), { plain: true });
    expect(negativeZero.stdout.join('\n')).toBe('Anti-missile: 0%');
  });

  test('emitStationDefences omits anti_missile_pct when the key is absent or not an integer', () => {
    const omitted = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(omitted, () => emitStationDefences({ armor: 10 }), { plain: true });
    expect(omitted.stdout.join('\n')).toBe('Armor: 10');
    expect(omitted.stdout.join('\n')).not.toContain('Anti-missile');

    const alone = { stdout: [] as string[], stderr: [] as string[] };
    const printed = withDisplayRenderBuffer(alone, () => emitStationDefences({}), { plain: true });
    expect(printed).toBe(false);
    expect(alone.stdout.join('\n')).not.toContain('Anti-missile');

    for (const anti_missile_pct of [null, '25', 0.25, 25.5, true, Number.NaN, Number.POSITIVE_INFINITY]) {
      const buffer = { stdout: [] as string[], stderr: [] as string[] };
      withDisplayRenderBuffer(buffer, () => emitStationDefences({ armor: 4, anti_missile_pct }), { plain: true });
      const stdout = buffer.stdout.join('\n');
      expect(stdout).toBe('Armor: 4');
      expect(stdout).not.toContain('Anti-missile');
      expect(stdout).not.toContain('0.25');
    }
  });
});

describe('emitStationIds', () => {
  test('prints unknown id and omits poi when ids are missing', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationIds({}), { plain: true });
    const stdout = buffer.stdout.join('\n');
    expect(stdout).toContain('ID: unknown');
    expect(stdout).not.toContain('POI:');
  });

  test('emitStationIds prints base_id when id is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationIds({ base_id: 'earth_station' }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('ID: earth_station');
  });

  test('empty station id and empty poi_id print the base id only', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationIds({ id: '', base_id: 'earth_station', poi_id: '' }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toBe('ID: earth_station');
  });
});

describe('emitStationLifeSupport', () => {
  test('life support prints upkeep items without a cadence', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(
      buffer,
      () => emitStationLifeSupport({ maintenance: [{ name: 'Oxygen', quantity_per_cycle: 2 }] }),
      { plain: true },
    );
    const stdout = buffer.stdout.join('\n');
    expect(stdout).toContain('Upkeep: Oxygen x2');
    expect(stdout).not.toContain('every');
  });

  test('life support upkeep uses quantity when quantity_per_cycle is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ maintenance: [{ name: 'Oxygen', quantity: 2 }] }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('Upkeep: Oxygen x2');
  });

  test('life support upkeep prints a question mark when quantity is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ maintenance: [{ name: 'Oxygen' }] }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('Upkeep: Oxygen x?');
  });

  test('life support upkeep prints quantity_per_cycle explicit 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(
      buffer,
      () => emitStationLifeSupport({ maintenance: [{ name: 'Oxygen', quantity_per_cycle: 0, quantity: 5 }] }),
      { plain: true },
    );
    expect(buffer.stdout.join('\n')).toContain('Upkeep: Oxygen x0');
  });

  test('life support upkeep uses item_id when name is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(
      buffer,
      () => emitStationLifeSupport({ maintenance: [{ item_id: 'oxygen', quantity: 2 }] }),
      { plain: true },
    );
    expect(buffer.stdout.join('\n')).toContain('Upkeep: oxygen x2');
  });

  test('life support upkeep uses item when name and item_id are absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ maintenance: [{ quantity: 2 }] }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Upkeep: item x2');
  });

  test('life support prints upkeep cadence without maintenance items', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ supply: 40, maintenance_cycle_ticks: 100 }), {
      plain: true,
    });
    const stdout = buffer.stdout.join('\n');
    const line = buffer.stdout.find((entry) => entry.includes('Upkeep'));
    expect(line).toBe('  Upkeep every 100 ticks');
    expect(stdout).not.toContain('Upkeep every 100 ticks:');
  });

  test('life support prints maintenance_cycle_ticks explicit 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ supply: 40, maintenance_cycle_ticks: 0 }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('Upkeep every 0 ticks');
  });

  test('life support prints a question mark when demand is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ supply: 40 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Slots: ?/40 used');
  });

  test('life support prints demand 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ demand: 0, supply: 40 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Slots: 0/40 used');
  });

  test('life support prints a question mark when supply is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ demand: 35 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Slots: 35/? used');
  });

  test('life support prints supply explicit 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ demand: 35, supply: 0 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Slots: 35/0 used');
  });

  test('plants online prints explicit 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ plants: 0 }), { plain: true });
    const line = buffer.stdout.find((entry) => entry.includes('Plants online'));
    expect(line).toBe('  Plants online: 0');
  });

  test('life support prints average burn beside the listed quantity, including 0 and a fraction', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(
      buffer,
      () =>
        emitStationLifeSupport({
          maintenance: [
            { name: 'Oxygen', quantity_per_cycle: 1, average_burn_per_cycle: 0.033 },
            { name: 'Water', quantity_per_cycle: 0, average_burn_per_cycle: 0 },
          ],
          starved: [{ name: 'Oxygen', quantity_per_cycle: 1, average_burn_per_cycle: 0.1 }],
        }),
      { plain: true },
    );
    const stdout = buffer.stdout.join('\n');
    expect(stdout).toContain('Upkeep: Oxygen x1 (avg 0.033), Water x0 (avg 0)');
    expect(stdout).toContain('Short of upkeep: Oxygen x1 (avg 0.1)');
    expect(stdout).not.toContain('0.03)');
    expect(stdout).not.toContain('3.3');
    expect(stdout).not.toContain('missing');
    expect(stdout).not.toContain('deficit');
  });

  test('life support omits a missing, non-number, or non-finite average and does not copy the quantity', () => {
    const omitted = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(
      omitted,
      () => emitStationLifeSupport({ maintenance: [{ name: 'Oxygen', quantity_per_cycle: 5 }] }),
      { plain: true },
    );
    expect(omitted.stdout.join('\n')).toContain('Upkeep: Oxygen x5');
    expect(omitted.stdout.join('\n')).not.toContain('(avg');
    expect(omitted.stdout.join('\n')).not.toContain('Short of upkeep');

    for (const average_burn_per_cycle of [Number.NaN, Number.POSITIVE_INFINITY, '0.033', null, {}, 1n]) {
      const buffer = { stdout: [] as string[], stderr: [] as string[] };
      withDisplayRenderBuffer(
        buffer,
        () =>
          emitStationLifeSupport({ maintenance: [{ name: 'Oxygen', quantity_per_cycle: 2, average_burn_per_cycle }] }),
        { plain: true },
      );
      const stdout = buffer.stdout.join('\n');
      expect(stdout, String(average_burn_per_cycle)).toContain('Upkeep: Oxygen x2');
      expect(stdout, String(average_burn_per_cycle)).not.toContain('(avg');
      expect(stdout, String(average_burn_per_cycle)).not.toContain('?');
    }
  });

  test('an omitted starved array prints nothing', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(
      buffer,
      () =>
        emitStationLifeSupport({
          maintenance: [{ name: 'Oxygen', quantity_per_cycle: 2, average_burn_per_cycle: 0 }],
        }),
      { plain: true },
    );
    const stdout = buffer.stdout.join('\n');
    expect(stdout).toContain('Upkeep: Oxygen x2 (avg 0)');
    expect(stdout).not.toContain('Short of upkeep');
  });

  test('whitespace-only life-support remediation prints nothing', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    const printed = withDisplayRenderBuffer(buffer, () => emitStationLifeSupport({ remediation: '  ' }), {
      plain: true,
    });
    expect(printed).toBe(false);
    expect(buffer.stdout.join('\n')).toBe('');
  });
});

describe('emitStationPower', () => {
  test('station power uses draw when current_draw is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ supply: 120, draw: 95 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Power: 95/120 draw');
  });

  test('station power prints current_draw explicit 0 instead of draw', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ current_draw: 0, draw: 95, supply: 120 }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('Power: 0/120 draw');
  });

  test('station power prints a question mark when draw is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ supply: 120 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Power: ?/120 draw');
  });

  test('station power prints a question mark when supply is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ draw: 95 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Power: 95/? draw');
  });

  test('station power prints supply explicit 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ draw: 95, supply: 0 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Power: 95/0 draw');
  });

  test('station power prints a battery question mark when stored is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ battery_capacity: 600 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Battery: ?/600');
  });

  test('station power prints a battery question mark when capacity is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ battery_stored: 420 }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Battery: 420/?');
  });

  test('station power prints battery capacity explicit 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ battery_stored: 420, battery_capacity: 0 }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('Battery: 420/0');
  });

  test('station power prints battery stored 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ battery_stored: 0, battery_capacity: 600 }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('Battery: 0/600');
  });

  test('station power fuel inputs use quantity when quantity_per_cycle is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ fuel_inputs: [{ name: 'Fuel Cell', quantity: 3 }] }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('Fuel Inputs: 3 Fuel Cell');
  });

  test('station power fuel inputs print a question mark when quantity is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ fuel_inputs: [{ name: 'Fuel Cell' }] }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Fuel Inputs: ? Fuel Cell');
  });

  test('station power fuel inputs print explicit quantity 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ fuel_inputs: [{ name: 'Fuel Cell', quantity: 0 }] }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('Fuel Inputs: 0 Fuel Cell');
  });

  test('station power fuel inputs print quantity_per_cycle explicit 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(
      buffer,
      () => emitStationPower({ fuel_inputs: [{ name: 'Fuel Cell', quantity_per_cycle: 0, quantity: 5 }] }),
      { plain: true },
    );
    expect(buffer.stdout.join('\n')).toContain('Fuel Inputs: 0 Fuel Cell');
  });

  test('station power fuel inputs use item_id when name is absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ fuel_inputs: [{ item_id: 'fuel_cell', quantity: 2 }] }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('Fuel Inputs: 2 fuel_cell');
  });

  test('station power fuel inputs use item when name and item_id are absent', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ fuel_inputs: [{ quantity: 2 }] }), { plain: true });
    expect(buffer.stdout.join('\n')).toContain('Fuel Inputs: 2 item');
  });

  test('station power fuel inputs print average burn beside the listed quantity', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(
      buffer,
      () =>
        emitStationPower({
          fuel_inputs: [
            { name: 'Fuel Cell', quantity_per_cycle: 1, average_burn_per_cycle: 0.033 },
            { name: 'Deuterium', quantity_per_cycle: 0, average_burn_per_cycle: 0 },
          ],
        }),
      { plain: true },
    );
    const stdout = buffer.stdout.join('\n');
    expect(stdout).toContain('Fuel Inputs: 1 (avg 0.033) Fuel Cell, 0 (avg 0) Deuterium');
    expect(stdout).not.toContain('0.03)');
    expect(stdout).not.toContain('3.3');
  });

  test('station power fuel inputs omit a missing or non-finite average and do not copy the quantity', () => {
    const omitted = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(
      omitted,
      () => emitStationPower({ fuel_inputs: [{ name: 'Fuel Cell', quantity_per_cycle: 4 }] }),
      { plain: true },
    );
    expect(omitted.stdout.join('\n')).toContain('Fuel Inputs: 4 Fuel Cell');
    expect(omitted.stdout.join('\n')).not.toContain('(avg');

    for (const average_burn_per_cycle of [Number.NaN, Number.POSITIVE_INFINITY, '1', null]) {
      const buffer = { stdout: [] as string[], stderr: [] as string[] };
      withDisplayRenderBuffer(
        buffer,
        () => emitStationPower({ fuel_inputs: [{ name: 'Fuel Cell', quantity_per_cycle: 4, average_burn_per_cycle }] }),
        { plain: true },
      );
      const stdout = buffer.stdout.join('\n');
      expect(stdout, String(average_burn_per_cycle)).toContain('Fuel Inputs: 4 Fuel Cell');
      expect(stdout, String(average_burn_per_cycle)).not.toContain('(avg');
      expect(stdout, String(average_burn_per_cycle)).not.toContain('?');
    }
  });

  test('station power efficiency above 1 is not rescaled', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ supply: 10, current_draw: 10, efficiency: 85 }), {
      plain: true,
    });
    const stdout = buffer.stdout.join('\n');
    expect(stdout).toContain('85% efficiency');
    expect(stdout).not.toContain('8500%');
  });

  test('fractional station-power efficiency prints one decimal', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ supply: 10, current_draw: 10, efficiency: 85.5 }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('85.5% efficiency');
  });

  test('station power prints 0% efficiency', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ supply: 10, current_draw: 10, efficiency: 0 }), {
      plain: true,
    });
    expect(buffer.stdout.join('\n')).toContain('0% efficiency');
  });

  test('omitted station-power efficiency prints the power line without a suffix', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ supply: 120, draw: 95 }), { plain: true });
    expect(buffer.stdout.find((line) => line.startsWith('  Power:'))).toBe('  Power: 95/120 draw');
  });

  test('generator supply prints as sent, including 0, and is not subtracted from supply', () => {
    const sent = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(sent, () => emitStationPower({ supply: 120, current_draw: 95, generator_supply: 15 }), {
      plain: true,
    });
    const sentText = sent.stdout.join('\n');
    expect(sentText).toContain('Power: 95/120 draw');
    expect(sentText).toContain('Generator supply: 15');
    expect(sentText).not.toContain('95/105');
    expect(sentText).not.toContain('plant');
    expect(sentText).not.toContain('capacity');

    const zero = { stdout: [] as string[], stderr: [] as string[] };
    const printed = withDisplayRenderBuffer(
      zero,
      () => emitStationPower({ supply: 120, current_draw: 95, generator_supply: 0 }),
      { plain: true },
    );
    expect(printed).toBe(true);
    expect(zero.stdout.join('\n')).toContain('Generator supply: 0');
  });

  test('omitted generator supply prints nothing', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ supply: 120, draw: 95 }), { plain: true });
    expect(buffer.stdout.join('\n')).not.toContain('Generator supply');
  });

  test('a non-number generator supply prints nothing and does not become 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ supply: 120, current_draw: 95, generator_supply: null }), {
      plain: true,
    });
    const stdout = buffer.stdout.join('\n');
    expect(stdout).toContain('Power: 95/120 draw');
    expect(stdout).not.toContain('Generator supply');
  });

  test('generator supply alone prints the power block', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    const printed = withDisplayRenderBuffer(buffer, () => emitStationPower({ generator_supply: 15 }), { plain: true });
    const stdout = buffer.stdout.join('\n');
    expect(printed).toBe(true);
    expect(stdout).toContain('Generator supply: 15');
    expect(stdout).not.toContain('Power: ?');
  });

  test('generator supply prints a bigint with every digit', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    withDisplayRenderBuffer(buffer, () => emitStationPower({ generator_supply: 9007199254740993n }), { plain: true });
    const stdout = buffer.stdout.join('\n');
    expect(stdout).toContain('Generator supply: 9007199254740993');
    expect(stdout).not.toContain('9007199254740992');
  });

  test('station power omits a whitespace-only remediation', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    const printed = withDisplayRenderBuffer(buffer, () => emitStationPower({ remediation: '  ' }), { plain: true });
    expect(printed).toBe(false);
    expect(buffer.stdout.join('\n')).not.toContain('Power:');
  });
});

describe('emitCreditBalance', () => {
  test('emitCreditBalance omits an empty credits string', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    const printed = withDisplayRenderBuffer(buffer, () => emitCreditBalance({ credits: '' }), { plain: true });
    expect(printed).toBe(false);
    expect(buffer.stdout.join('\n')).toBe('');
  });

  test('emitCreditBalance prints explicit credits 0', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    const printed = withDisplayRenderBuffer(buffer, () => emitCreditBalance({ credits: 0 }), { plain: true });
    expect(printed).toBe(true);
    expect(buffer.stdout.join('\n')).toBe('Credits: 0');
  });

  test('emitCreditBalance omits null credits', () => {
    const buffer = { stdout: [] as string[], stderr: [] as string[] };
    const printed = withDisplayRenderBuffer(buffer, () => emitCreditBalance({ credits: null }), { plain: true });
    expect(printed).toBe(false);
    expect(buffer.stdout.join('\n')).not.toContain('Credits:');
  });
});
