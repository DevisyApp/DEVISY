import { getDefaultValidUntilISO, getTodayISO } from './format.ts';
import type { ArtisanProfile, Quote, QuoteLine, QuotePhoto, QuoteStatus } from '../types.ts';

export interface QuoteFormInitialState {
  isEdit: boolean;
  title: string;
  status: QuoteStatus;
  clientId: string;
  vatRate: number;
  createdAt: string;
  validUntil: string;
  totalHT: string;
  totalTTC: string;
  depositPercent: string;
  discountPercent: string;
  isSubcontracting: boolean;
  photos: QuotePhoto[];
  includePhotosInPdf: boolean;
  lines: QuoteLine[];
  clientSignature: string;
  clientSignedAt: string;
}

export function getInitialQuoteFormState({
  mode,
  quote,
  prefillClientId,
  profile,
}: {
  mode: 'create' | 'edit';
  quote: Quote | null;
  prefillClientId?: number | null;
  profile: ArtisanProfile;
}): QuoteFormInitialState {
  const isEdit = mode === 'edit' && quote !== null;
  const defaultVat = Number.isFinite(Number(profile.defaultVat))
    ? Number(profile.defaultVat)
    : 10;

  return {
    isEdit,
    title: quote?.title ?? '',
    status: quote?.status ?? 'Brouillon',
    clientId: quote?.clientId
      ? String(quote.clientId)
      : prefillClientId
      ? String(prefillClientId)
      : '',
    vatRate:
      quote !== null && Number.isFinite(Number(quote.vatRate))
        ? Number(quote.vatRate)
        : defaultVat,
    createdAt: quote?.createdAt || getTodayISO(),
    validUntil: quote?.validUntil || getDefaultValidUntilISO(),
    totalHT: quote && Number(quote.totalHT) > 0 ? String(quote.totalHT) : '',
    totalTTC: quote && Number(quote.totalTTC) > 0 ? String(quote.totalTTC) : '',
    depositPercent:
      quote !== null && Number.isFinite(Number(quote.depositPercent))
        ? String(quote.depositPercent)
        : String(profile.defaultDeposit || 30),
    discountPercent:
      quote !== null && Number.isFinite(Number(quote.discountPercent))
        ? String(quote.discountPercent)
        : '0',
    isSubcontracting: quote ? Boolean(quote.isSubcontracting) : false,
    photos: Array.isArray(quote?.photos) ? quote.photos.map((photo) => ({ ...photo })) : [],
    includePhotosInPdf: quote ? Boolean(quote.includePhotosInPdf) : false,
    lines: Array.isArray(quote?.lines) ? quote.lines.map((line) => ({ ...line })) : [],
    clientSignature: quote?.clientSignature || '',
    clientSignedAt: quote?.clientSignedAt || '',
  };
}
