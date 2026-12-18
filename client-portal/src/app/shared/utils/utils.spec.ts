import { compactNumber, niceScale } from '@app/shared/utils/chart-scale';
import { tableToCsvRows, toCsv } from '@app/shared/utils/csv';
import { packCircles } from '@app/shared/utils/pack-circles';
import { smoothArea, smoothLine } from '@app/shared/utils/svg-path';

describe('niceScale', () => {
  it('gives round ticks that cover the max value', () => {
    const scale = niceScale(93.6, 5);
    expect(scale.step).toBe(20);
    expect(scale.max).toBe(100);
    expect(scale.ticks).toEqual([0, 20, 40, 60, 80, 100]);
  });

  it('uses 2k steps for user-growth sized values', () => {
    const scale = niceScale(15500, 8);
    expect(scale.step).toBe(2000);
    expect(scale.max).toBe(16000);
  });
});

describe('compactNumber', () => {
  it('shortens thousands', () => {
    expect(compactNumber(9600)).toBe('9.6k');
    expect(compactNumber(2000)).toBe('2k');
    expect(compactNumber(500)).toBe('500');
  });
});

describe('toCsv', () => {
  it('joins rows and quotes cells that need it', () => {
    expect(
      toCsv([
        ['Brand', 'Share'],
        ['Rolls, Royce', 12],
        ['The "Best"', 8],
      ]),
    ).toBe('Brand,Share\r\n"Rolls, Royce",12\r\n"The ""Best""",8');
  });
});

describe('tableToCsvRows', () => {
  it('uses column labels and adds a column for each subKey', () => {
    const rows = [{ name: 'Ghost', brand: 'Rolls-Royce', price: 389000 }];
    const csv = tableToCsvRows(rows, [
      { key: 'name', label: 'Car', subKey: 'brand' },
      { key: 'price', label: 'Price' },
    ]);
    expect(csv).toEqual([
      ['Car', 'Brand', 'Price'],
      ['Ghost', 'Rolls-Royce', 389000],
    ]);
  });
});

describe('packCircles', () => {
  it('keeps the input order and never overlaps beyond the gap', () => {
    const radii = [80, 60, 50, 40];
    const circles = packCircles(radii, 2);

    expect(circles.map((c) => c.r)).toEqual(radii);
    for (let i = 0; i < circles.length; i++) {
      for (let j = i + 1; j < circles.length; j++) {
        const distance = Math.hypot(circles[i].x - circles[j].x, circles[i].y - circles[j].y);
        expect(distance).toBeGreaterThanOrEqual(circles[i].r + circles[j].r + 2 - 1e-6);
      }
    }
  });
});

describe('svg paths', () => {
  const points = [
    { x: 0, y: 10 },
    { x: 10, y: 0 },
    { x: 20, y: 5 },
  ];

  it('builds a smooth line starting at the first point', () => {
    expect(smoothLine(points).startsWith('M0,10 C')).toBe(true);
    expect(smoothLine([])).toBe('');
  });

  it('closes the area down to the baseline', () => {
    expect(smoothArea(points, 30).endsWith('L20,30 L0,30 Z')).toBe(true);
  });
});
