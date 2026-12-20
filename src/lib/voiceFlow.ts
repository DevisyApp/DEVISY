import type { ArtisanProfile, Client, Quote, QuoteTemplate } from '../types.ts';

export interface VoiceGenerationResult {
  draftQuote: Quote;
  client: Client | null;
  clientCreated: boolean;
}

export async function saveDictatedQuoteAsDraft(params: {
  result: VoiceGenerationResult;
  profile: ArtisanProfile;
  clientRequestId?: string;
  createQuote: (payload: {
    title: string;
    clientId: number | null;
    status: 'Brouillon';
    vatRate: number;
    validUntil: string;
    createdAt?: string;
    totalHT: number;
    totalTTC: number;
    depositPercent: number;
    discountPercent?: number;
    isSubcontracting?: boolean;
    includePhotosInPdf: boolean;
    lines: Quote['lines'];
    photos: Quote['photos'];
    clientSignature?: string;
    clientSignedAt?: string;
    quoteTemplate?: QuoteTemplate;
    clientRequestId?: string;
  }) => Promise<Quote>;
}): Promise<Quote> {
  const { result, profile, clientRequestId, createQuote } = params;
  const { draftQuote, client } = result;
  const resolvedClientId = draftQuote.clientId ?? client?.id ?? null;

  return createQuote({
    title: draftQuote.title || 'Devis de prestation',
    clientId: resolvedClientId,
    status: 'Brouillon',
    vatRate: Number.isFinite(Number(draftQuote.vatRate))
      ? Number(draftQuote.vatRate)
      : Number(profile.defaultVat ?? 10),
    validUntil: draftQuote.validUntil,
    createdAt: draftQuote.createdAt,
    totalHT: Number(draftQuote.totalHT) || 0,
    totalTTC: Number(draftQuote.totalTTC) || 0,
    depositPercent: Number.isFinite(Number(draftQuote.depositPercent))
      ? Number(draftQuote.depositPercent)
      : Number(profile.defaultDeposit ?? 30),
    discountPercent: Number(draftQuote.discountPercent) || 0,
    isSubcontracting: Boolean(draftQuote.isSubcontracting),
    includePhotosInPdf: Boolean(draftQuote.includePhotosInPdf),
    lines: Array.isArray(draftQuote.lines) ? draftQuote.lines : [],
    photos: Array.isArray(draftQuote.photos) ? draftQuote.photos : [],
    clientSignature: draftQuote.clientSignature || '',
    clientSignedAt: draftQuote.clientSignedAt || '',
    quoteTemplate: profile.defaultQuoteTemplate || draftQuote.quoteTemplate || 'classique',
    ...(clientRequestId ? { clientRequestId } : {}),
  });
}
