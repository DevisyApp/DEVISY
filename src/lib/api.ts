import { supabase } from './supabase.ts';
import type {
  ArtisanProfile,
  BootstrapPayload,
  Client,
  DefaultService,
  PublicQuotePayload,
  Quote,
  QuoteLine,
  QuotePhoto,
  QuoteStatus,
  QuoteTemplate,
} from '../types.ts';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) {
    throw new Error('Utilisateur non connecté.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export class ApiError extends Error {
  status: number;
  code?: string;
  freeQuotesUsed?: number;
  freeQuotesLimit?: number;

  constructor(
    message: string,
    status: number,
    details?: { code?: string; freeQuotesUsed?: number; freeQuotesLimit?: number },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = details?.code;
    this.freeQuotesUsed = details?.freeQuotesUsed;
    this.freeQuotesLimit = details?.freeQuotesLimit;
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = await getAuthHeaders();
  const endpoint = new URL(url, window.location.origin).toString();
  const res = await fetch(endpoint, {
    cache: 'no-store',
    ...options,
    headers: {
      'Cache-Control': 'no-cache',
      ...headers,
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Erreur serveur (${res.status})`, res.status, {
      code: typeof data.code === 'string' ? data.code : undefined,
      freeQuotesUsed:
        typeof data.freeQuotesUsed === 'number' ? data.freeQuotesUsed : undefined,
      freeQuotesLimit:
        typeof data.freeQuotesLimit === 'number' ? data.freeQuotesLimit : undefined,
    });
  }
  return data as T;
}

export const api = {
  bootstrap: () => apiFetch<BootstrapPayload>('/api/bootstrap'),

  confirmSubscription: () =>
    apiFetch<{ success: boolean; profile: ArtisanProfile; supabaseSyncError?: string }>(
      '/api/subscription/confirm',
      {
        method: 'POST',
      },
    ),

  cancelSubscription: (payload?: { reason?: string; otherReason?: string }) =>
    apiFetch<{ success: boolean; message: string; profile: ArtisanProfile }>(
      '/api/subscription/cancel',
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      },
    ),

  getCancellationFeedbacks: () =>
    apiFetch<{ feedbacks: any[] }>('/api/admin/cancellations'),

  getUserFeedback: () =>
    apiFetch<{ feedback: { id: number; reason: string; comment: string; createdAt: string } | null }>('/api/user/feedback'),

  deleteUserFeedback: () =>
    apiFetch<{ ok: boolean }>('/api/user/feedback', {
      method: 'DELETE',
    }),

  updateProfile: (profile: ArtisanProfile) =>
    apiFetch<ArtisanProfile>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(profile),
    }),

  createService: (payload: { designation: string; unit: string; unitPrice: number }) =>
    apiFetch<DefaultService>('/api/services', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateService: (id: number, payload: { designation: string; unit: string; unitPrice: number }) =>
    apiFetch<DefaultService>(`/api/services/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteService: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/services/${id}`, {
      method: 'DELETE',
    }),

  createClient: (payload: { name: string; phone: string; email: string; address: string }) =>
    apiFetch<Client>('/api/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateClient: (id: number, payload: { name: string; phone: string; email: string; address: string }) =>
    apiFetch<Client>(`/api/clients/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteClient: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/clients/${id}`, {
      method: 'DELETE',
    }),

  createQuote: (payload: {
    title: string;
    clientId: number | null;
    status: QuoteStatus;
    vatRate: number;
    validUntil: string;
    createdAt?: string;
    totalHT: number;
    totalTTC: number;
    depositPercent: number;
    discountPercent?: number;
    paymentTerms?: string;
    extraFee?: number;
    isSubcontracting?: boolean;
    includePhotosInPdf: boolean;
    lines: QuoteLine[];
    photos: QuotePhoto[];
    clientSignature?: string;
    clientSignedAt?: string;
    quoteTemplate?: QuoteTemplate;
    clientRequestId?: string;
  }) =>
    apiFetch<Quote>('/api/quotes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateQuote: (
    id: number,
    payload: {
      title: string;
      clientId: number | null;
      status: QuoteStatus;
      vatRate: number;
      validUntil: string;
      createdAt?: string;
      totalHT: number;
      totalTTC: number;
      depositPercent: number;
      discountPercent?: number;
      paymentTerms?: string;
      extraFee?: number;
      isSubcontracting?: boolean;
      includePhotosInPdf: boolean;
      lines: QuoteLine[];
      photos: QuotePhoto[];
      clientSignature?: string;
      clientSignedAt?: string;
      quoteTemplate?: QuoteTemplate;
    },
  ) =>
    apiFetch<Quote>(`/api/quotes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteQuote: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/quotes/${id}`, {
      method: 'DELETE',
    }),

  batchUpdateStatus: (ids: number[], status: QuoteStatus) =>
    apiFetch<{ quotes: Quote[] }>('/api/quotes/batch-status', {
      method: 'POST',
      body: JSON.stringify({ ids, status }),
    }),

  createQuoteShareLink: (id: number) =>
    apiFetch<{ shareToken: string }>(`/api/quotes/${id}/share-link`, {
      method: 'POST',
    }),

  getPublicQuoteByToken: async (token: string): Promise<PublicQuotePayload> => {
    const endpoint = new URL(
      `/api/public/quotes?token=${encodeURIComponent(token)}`,
      window.location.origin,
    ).toString();
    const res = await fetch(endpoint, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Devis introuvable (${res.status})`);
    }
    return data as PublicQuotePayload;
  },

  signPublicQuote: async (token: string, signatureDataUrl: string): Promise<{ quote: Quote }> => {
    const endpoint = new URL('/api/public/quotes/sign', window.location.origin).toString();
    const res = await fetch(endpoint, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache',
      },
      body: JSON.stringify({ token, signatureDataUrl }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Impossible d'enregistrer la signature (${res.status})`);
    }
    return data as { quote: Quote };
  },

  generateQuoteWithAI: async (text: string) => {
    const raw = await apiFetch<any>('/api/generate-quote', {
      method: 'POST',
      body: JSON.stringify({ text }),
    });

    const title = raw.title || raw.objet || 'Devis généré par IA';
    const rawItems = raw.lines || raw.lignes || [];
    const lines = rawItems.map((item: any) => ({
      designation: item.designation || 'Prestation générale',
      qty: Number(item.qty || item.quantite || 1),
      unit: item.unit || 'u',
      unitPrice: Number(item.unitPrice || item.prixUnitaireHT || 0),
    }));

    const vatRate = Number(raw.vatRate || raw.tva || 10);
    const totalHT = Number(
      lines.reduce((acc: number, l: any) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0).toFixed(2),
    );
    const totalTTC = Number((totalHT * (1 + vatRate / 100)).toFixed(2));

    const draftQuote: Quote = {
      id: 0,
      number: 'BROUILLON',
      title,
      clientId: raw.clientId ? Number(raw.clientId) : null,
      status: 'Brouillon',
      vatRate,
      validUntil: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      createdAt: new Date().toISOString().split('T')[0],
      totalHT,
      totalTTC,
      depositPercent: Number(raw.depositPercent || 30),
      discountPercent: 0,
      isSubcontracting: false,
      includePhotosInPdf: false,
      lines,
      photos: [],
      clientSignature: '',
      clientSignedAt: '',
      quoteTemplate: 'classique',
    };

    return {
      draftQuote,
      client: raw.client || null,
      clientCreated: Boolean(raw.clientCreated),
    };
  },
};
