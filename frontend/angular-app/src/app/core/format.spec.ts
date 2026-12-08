import { formatMoney } from './format';
import { APP_CONFIG } from './config';

describe('formatMoney — unitless amounts (G-07)', () => {
  it('renders bare major-unit amounts with two decimals and no currency symbol', () => {
    expect(formatMoney(4500)).toBe('45.00');
    expect(formatMoney(0)).toBe('0.00');
    expect(formatMoney(123456)).toBe('1,234.56');
  });

  it('never emits a currency name or symbol', () => {
    for (const cents of [0, 4500, 99999]) {
      const out = formatMoney(cents);
      expect(out).not.toMatch(/[$€£]|USD|EUR|MAD|dollar/i);
    }
  });

  it('matches the app configuration: no currency label exists in the model', () => {
    expect(APP_CONFIG.currencyLabel).toBe('');
  });

  it('renders a placeholder for missing values', () => {
    expect(formatMoney(null)).toBe('—');
    expect(formatMoney(undefined)).toBe('—');
    expect(formatMoney(NaN)).toBe('—');
  });
});
