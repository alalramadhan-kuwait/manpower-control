import { describe, expect, it } from 'vitest';
import type { ProductValue } from '../../logbook/products';
import { mainResults, shiftOrder, verdict, type GridRow, type ProductRow } from '../today';

const v = (label: string, state: ProductValue['state'] = null, limit = false): ProductValue =>
  ({ component: label, label, value: '1', unit: null, prev: null, move: null, state, limit: limit ? ({} as ProductValue['limit']) : null, sample: {} as ProductValue['sample'] });

describe('shiftOrder', () => {
  const crews = [{ state: 'N', c: 'B' }, { state: 'M', c: 'A' }, { state: 'A', c: 'C' }];
  it('starts with the shift running or coming on, by the Kuwait clock', () => {
    expect(shiftOrder(crews, '05:40').map((x) => [x.crew.c, x.label])).toEqual([['A', 'now'], ['C', 'next'], ['B', 'then']]);
    expect(shiftOrder(crews, '15:10').map((x) => x.crew.c)).toEqual(['C', 'B', 'A']);
    expect(shiftOrder(crews, '23:00').map((x) => x.crew.c)).toEqual(['B', 'A', 'C']);
  });
  it('keeps Morning, Afternoon, Night on another date', () => {
    expect(shiftOrder(crews, null).map((x) => [x.crew.c, x.label])).toEqual([['A', null], ['C', null], ['B', null]]);
  });
});

describe('mainResults', () => {
  it('puts results beyond the spec first, then those with a spec, then the usual ones, four at most', () => {
    const r = mainResults([v('Flash'), v('RVP'), v('Colour', 'normal', true), v('API'), v('H₂S', 'off', true), v('IBP')]);
    expect(r.map((x) => x.label)).toEqual(['H₂S', 'Colour', 'API', 'RVP']);
  });
});

describe('verdict', () => {
  it('counts what is off in the train grid and the products, and the overdue tests', () => {
    const grid: GridRow[] = [{ key: 'A', label: 'A', unit: '', cells: { 'TR-1': { value: '1', st: 'ok' }, 'TR-2': { value: '1', st: 'off' } } },
      { key: 'B', label: 'B', unit: '', cells: { 'TR-1': { value: '1', st: 'bad' }, 'TR-2': { value: null, st: 'grey' } } }];
    const products = [{ name: 'X', when: null, flows: [], results: [{ ...v('H₂S', 'off', true), late: false }, { ...v('API'), late: true }], lateTests: ['Pour', 'Cloud'] }] as ProductRow[];
    expect(verdict(grid, products, 1)).toEqual({ overrides: 1, off: 3, late: 2 });
  });
});
