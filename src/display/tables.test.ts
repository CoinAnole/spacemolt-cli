import { describe, expect, test } from 'bun:test';
import { formatCompactTable, formatItemTable, truncateCell } from './tables';

describe('formatCompactTable', () => {
  test('truncates very long cells to keep tables readable', () => {
    const lines = formatCompactTable(
      'Ships',
      [
        {
          name: 'A ship with a name that is far longer than a normal terminal column should allow',
          ship_id: 'ship_1234567890abcdefghijklmnopqrstuvwxyz',
        },
      ],
      [
        ['Name', ['name']],
        ['ID', ['ship_id']],
      ],
      { maxCellWidth: 24 },
    );

    expect(lines.join('\n')).toContain('...');
    expect(lines.some((line) => line.length > 80)).toBe(false);
  });

  test('maxCellWidth <= 3 returns repeated dots and not an ellipsis', () => {
    const cell = truncateCell('longer-than-three', 2);
    expect(cell).toBe('..');
    expect(cell).not.toContain('...');
  });

  test('maxCellWidth <= 0 returns an empty string', () => {
    expect(truncateCell('longer-than-three', 0)).toBe('');
    expect(truncateCell('longer-than-three', -1)).toBe('');
  });
});

describe('formatItemTable', () => {
  test('formatItemTable prints explicit quantity 0', () => {
    const lines = formatItemTable([{ item_id: 'fuel_cell', name: 'Fuel Cell', quantity: 0, size: 1 }]);
    const row = lines.find((line) => line.includes('fuel_cell'));
    expect(row).toBe('  Fuel Cell | fuel_cell |   0 |         1');
  });

  test('formatItemTable prints an empty quantity string', () => {
    const lines = formatItemTable([{ item_id: 'fuel_cell', name: 'Fuel Cell', quantity: '', size: 1 }]);
    const row = lines.find((line) => line.includes('fuel_cell'));
    expect(row).toBe('  Fuel Cell | fuel_cell |     |         1');
  });

  test('formatItemTable prints explicit size 0', () => {
    const lines = formatItemTable([{ item_id: 'fuel_cell', name: 'Fuel Cell', quantity: 1, size: 0 }]);
    const row = lines.find((line) => line.includes('fuel_cell'));
    expect(row).toBe('  Fuel Cell | fuel_cell |   1 |         0');
  });

  test('formatItemTable uses item_id when name and item_name are absent', () => {
    const lines = formatItemTable([{ item_id: 'ore_iron', quantity: 3, size: 2 }]);
    const row = lines.find((line) => line.includes('ore_iron'));
    expect(row?.split('|')[0]?.trim()).toBe('ore_iron');
  });

  test('formatItemTable treats null quantity as absent', () => {
    const lines = formatItemTable([{ item_id: 'fuel_cell', name: 'Fuel Cell', quantity: null, size: 1 }]);
    const row = lines.find((line) => line.includes('fuel_cell'));
    expect(row).toBe('  Fuel Cell | fuel_cell |     |         1');
  });

  test('formatItemTable treats an omitted item quantity as a blank qty cell', () => {
    const lines = formatItemTable([{ item_id: 'fuel_cell', name: 'Fuel Cell', size: 1 }]);
    const row = lines.find((line) => line.includes('fuel_cell'));
    expect(row).toBe('  Fuel Cell | fuel_cell |     |         1');
    expect(row).not.toContain('undefined');
  });

  test('formatItemTable uses item_name when name is an empty string', () => {
    const lines = formatItemTable([{ item_id: 'ore_iron', name: '', item_name: 'Iron Ore', quantity: 3, size: 2 }]);
    const row = lines.find((line) => line.includes('ore_iron'));
    expect(row?.split('|')[0]?.trim()).toBe('Iron Ore');
  });

  test('formatItemTable uses item_id when name and item_name are empty', () => {
    const lines = formatItemTable([{ item_id: 'ore_iron', name: '', item_name: '', quantity: 3, size: 2 }]);
    const row = lines.find((line) => line.includes('ore_iron'));
    expect(row?.split('|')[0]?.trim()).toBe('ore_iron');
  });

  test('formatItemTable prints an empty id when item_id is absent', () => {
    const lines = formatItemTable([{ name: 'Fuel Cell', quantity: 1, size: 1 }]);
    const row = lines.find((line) => line.includes('Fuel Cell'));
    expect(row).toBe('  Fuel Cell |    |   1 |         1');
  });
});
