import { supabase } from './supabase.ts';
import type {
  ArtisanProfile,
  BootstrapPayload,
  Client,
  DefaultService,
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
    throw new Error(data.error || `Erreur serveur (${res.status})`);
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
    includePhotosInPdf: boolean;
    lines: QuoteLine[];
    photos: QuotePhoto[];
    clientSignature?: string;
    clientSignedAt?: string;
    quoteTemplate?: QuoteTemplate;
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
