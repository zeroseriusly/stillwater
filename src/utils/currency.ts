import type { CurrencyCode } from '../types/models';

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  label: string;
  locale: string;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: 'INR', symbol: '₹', label: 'INR (₹) — Indian Rupee', locale: 'en-IN' },
  { code: 'USD', symbol: '$', label: 'USD ($) — US Dollar', locale: 'en-US' },
  { code: 'EUR', symbol: '€', label: 'EUR (€) — Euro', locale: 'de-DE' },
  { code: 'GBP', symbol: '£', label: 'GBP (£) — British Pound', locale: 'en-GB' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$) — Australian Dollar', locale: 'en-AU' },
  { code: 'CAD', symbol: 'C$', label: 'CAD (C$) — Canadian Dollar', locale: 'en-CA' },
  { code: 'SGD', symbol: 'S$', label: 'SGD (S$) — Singapore Dollar', locale: 'en-SG' },
  { code: 'AED', symbol: 'AED', label: 'AED — UAE Dirham', locale: 'en-AE' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥) — Japanese Yen', locale: 'ja-JP' },
];

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const opt = CURRENCY_OPTIONS.find((c) => c.code === currency) ?? CURRENCY_OPTIONS[0];
  try {
    return new Intl.NumberFormat(opt.locale, {
      style: 'currency',
      currency: opt.code,
      maximumFractionDigits: 0,
    }).format(safe);
  } catch {
    return `${opt.symbol}${safe.toLocaleString()}`;
  }
}

export function getCurrencySymbol(currency: CurrencyCode): string {
  return CURRENCY_OPTIONS.find((c) => c.code === currency)?.symbol ?? '₹';
}
