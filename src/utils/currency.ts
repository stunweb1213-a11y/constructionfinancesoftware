import { Language } from '../types';

/**
 * Formats a numeric value using the Pakistani numbering system:
 * Last 3 digits grouped, followed by groups of 2 digits (e.g., 1,00,000 or 1,00,00,000).
 */
export function formatPakistaniNumber(value: number, decimals = 0): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  const isNegative = safeVal < 0;
  const absVal = Math.abs(safeVal);
  const fixed = absVal.toFixed(decimals);
  const [integerPart, decimalPart] = fixed.split('.');

  let formattedInt = integerPart;
  if (integerPart.length > 3) {
    const lastThree = integerPart.slice(-3);
    const remaining = integerPart.slice(0, -3);
    const groupedRemaining = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formattedInt = `${groupedRemaining},${lastThree}`;
  }

  const sign = isNegative ? '-' : '';
  return decimalPart ? `${sign}${formattedInt}.${decimalPart}` : `${sign}${formattedInt}`;
}

export interface FormatPKROptions {
  lang?: Language;
  indicator?: 'Rs.' | 'PKR';
  decimals?: number;
  compact?: boolean;
}

/**
 * Formats an amount strictly in Pakistani Rupees (PKR / Rs. / روپے).
 * Never displays '$' or 'USD'.
 */
export function formatPKR(amount: number, options: FormatPKROptions = {}): string {
  const { lang = 'en', indicator = 'Rs.', decimals = 0, compact = false } = options;
  const safeVal = Number.isFinite(amount) ? amount : 0;
  const isNegative = safeVal < 0;
  const absVal = Math.abs(safeVal);

  if (compact) {
    const sign = isNegative ? '-' : '';
    if (absVal >= 10000000) {
      const crores = (absVal / 10000000).toFixed(2).replace(/\.00$/, '');
      return lang === 'ur'
        ? `${sign}${crores} کروڑ روپے`
        : `${sign}${indicator} ${crores} Cr`;
    }
    if (absVal >= 100000) {
      const lacs = (absVal / 100000).toFixed(2).replace(/\.00$/, '');
      return lang === 'ur'
        ? `${sign}${lacs} لاکھ روپے`
        : `${sign}${indicator} ${lacs} Lac`;
    }
  }

  const formattedNum = formatPakistaniNumber(absVal, decimals);
  const sign = isNegative ? '-' : '';

  if (lang === 'ur') {
    return `${sign}${formattedNum} روپے`;
  }
  return `${sign}${indicator} ${formattedNum}`;
}

export function formatDate(dateStr: string, lang: Language = 'en'): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoStr: string, lang: Language = 'en'): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString(lang === 'ur' ? 'ur-PK' : 'en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
