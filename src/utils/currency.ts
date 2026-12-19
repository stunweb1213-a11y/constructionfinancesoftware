import { CurrencyCode, Language } from '../types';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbolEn: string;
  symbolAr: string;
  nameEn: string;
  nameUr: string;
  nameAr: string;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  {
    code: 'PKR',
    symbolEn: 'Rs.',
    symbolAr: 'PKR',
    nameEn: 'Pakistani Rupee (PKR)',
    nameUr: 'پاکستانی روپیہ (PKR)',
    nameAr: 'روبية باكستانية (PKR)',
  },
  {
    code: 'AED',
    symbolEn: 'AED',
    symbolAr: 'د.إ',
    nameEn: 'UAE Dirham (AED)',
    nameUr: 'اماراتی درہم (AED)',
    nameAr: 'درهم إماراتي (د.إ)',
  },
  {
    code: 'SAR',
    symbolEn: 'SAR',
    symbolAr: 'ر.س',
    nameEn: 'Saudi Riyal (SAR)',
    nameUr: 'سعودی ریال (SAR)',
    nameAr: 'ريال سعودي (ر.س)',
  },
  {
    code: 'QAR',
    symbolEn: 'QAR',
    symbolAr: 'ر.ق',
    nameEn: 'Qatari Riyal (QAR)',
    nameUr: 'قطری ریال (QAR)',
    nameAr: 'ريال قطري (ر.ق)',
  },
  {
    code: 'OMR',
    symbolEn: 'OMR',
    symbolAr: 'ر.ع',
    nameEn: 'Omani Rial (OMR)',
    nameUr: 'عمانی ریال (OMR)',
    nameAr: 'ريال عماني (ر.ع)',
  },
  {
    code: 'KWD',
    symbolEn: 'KWD',
    symbolAr: 'د.ك',
    nameEn: 'Kuwaiti Dinar (KWD)',
    nameUr: 'کویتی دینار (KWD)',
    nameAr: 'دينار كويتي (د.ك)',
  },
  {
    code: 'BHD',
    symbolEn: 'BHD',
    symbolAr: 'د.ب',
    nameEn: 'Bahraini Dinar (BHD)',
    nameUr: 'بحرینی دینار (BHD)',
    nameAr: 'دينار بحريني (د.ب)',
  },
  {
    code: 'USD',
    symbolEn: 'USD',
    symbolAr: 'USD',
    nameEn: 'US Dollar (USD)',
    nameUr: 'امریکی ڈالر (USD)',
    nameAr: 'دولار أمريكي (USD)',
  },
];

let activeCurrency: CurrencyCode = 'PKR';

export function setActiveCurrency(code?: CurrencyCode): void {
  if (code && SUPPORTED_CURRENCIES.some((c) => c.code === code)) {
    activeCurrency = code;
  } else {
    activeCurrency = 'PKR';
  }
}

export function getActiveCurrency(): CurrencyCode {
  return activeCurrency;
}

export function getCurrencyMeta(code: CurrencyCode = activeCurrency): CurrencyMeta {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) || SUPPORTED_CURRENCIES[0];
}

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
  currency?: CurrencyCode;
}

function formatStandardNumber(value: number, decimals = 0): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  return safeVal.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Formats an amount using the active company currency (PKR by default, or AED/SAR/etc.).
 */
export function formatPKR(amount: number, options: FormatPKROptions = {}): string {
  const {
    lang = 'en',
    indicator = 'Rs.',
    decimals = 0,
    compact = false,
    currency = activeCurrency,
  } = options;
  const safeVal = Number.isFinite(amount) ? amount : 0;
  const isNegative = safeVal < 0;
  const absVal = Math.abs(safeVal);
  const sign = isNegative ? '-' : '';
  const meta = getCurrencyMeta(currency);

  if (currency === 'PKR') {
    if (compact) {
      if (absVal >= 10000000) {
        const crores = (absVal / 10000000).toFixed(2).replace(/\.00$/, '');
        if (lang === 'ur') return `${sign}${crores} کروڑ روپے`;
        if (lang === 'ar') return `${sign}${crores} كرور PKR`;
        return `${sign}${indicator} ${crores} Cr`;
      }
      if (absVal >= 100000) {
        const lacs = (absVal / 100000).toFixed(2).replace(/\.00$/, '');
        if (lang === 'ur') return `${sign}${lacs} لاکھ روپے`;
        if (lang === 'ar') return `${sign}${lacs} لك PKR`;
        return `${sign}${indicator} ${lacs} Lac`;
      }
    }

    const formattedNum = formatPakistaniNumber(absVal, decimals);
    if (lang === 'ur') return `${sign}${formattedNum} روپے`;
    if (lang === 'ar') return `${sign}${formattedNum} PKR`;
    return `${sign}${indicator} ${formattedNum}`;
  }

  // International / Gulf currencies (AED, SAR, QAR, OMR, KWD, BHD, USD)
  if (compact) {
    if (absVal >= 1000000) {
      const millions = (absVal / 1000000).toFixed(2).replace(/\.00$/, '');
      if (lang === 'ar') return `${sign}${millions} مليون ${meta.symbolAr}`;
      if (lang === 'ur') return `${sign}${millions} ملین ${meta.symbolEn}`;
      return `${sign}${meta.symbolEn} ${millions}M`;
    }
    if (absVal >= 1000) {
      const thousands = (absVal / 1000).toFixed(1).replace(/\.0$/, '');
      if (lang === 'ar') return `${sign}${thousands} ألف ${meta.symbolAr}`;
      if (lang === 'ur') return `${sign}${thousands} ہزار ${meta.symbolEn}`;
      return `${sign}${meta.symbolEn} ${thousands}K`;
    }
  }

  const formattedNum = formatStandardNumber(absVal, decimals);
  if (lang === 'ar') return `${sign}${formattedNum} ${meta.symbolAr}`;
  return `${sign}${meta.symbolEn} ${formattedNum}`;
}

function getDateLocale(lang: Language): string {
  if (lang === 'ur') return 'ur-PK';
  if (lang === 'ar') return 'ar-AE';
  return 'en-PK';
}

export function formatDate(dateStr: string, lang: Language = 'en'): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(getDateLocale(lang), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoStr: string, lang: Language = 'en'): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString(getDateLocale(lang), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
