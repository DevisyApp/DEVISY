import { supabase } from './supabase.ts';
import type {
  ArtisanProfile,
  BootstrapPayload,
  Client,
  DefaultService,
  Invoice,
  InvoiceStatus,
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
  const res = await fetch(url, {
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

    if (raw && raw.quote) {
      if (!raw.quote.status) raw.quote.status = 'Brouillon';
      return {
        quote: raw.quote,
        client: raw.client || null,
        clientCreated: Boolean(raw.clientCreated),
      };
    }

    const title = raw.title || raw.objet || 'Devis généré par IA';
    const clientName = raw.clientName || raw.client?.nom || '';
    const clientEmail = raw.clientEmail || raw.client?.email || '';
    const clientPhone = raw.clientPhone || raw.client?.telephone || '';
    const clientAddress = raw.clientAddress || raw.client?.adresse || '';

    const rawItems = raw.items || raw.lignes || [];
    const lines = rawItems.map((item: any) => ({
      designation: item.description || item.designation || 'Prestation générale',
      qty: Number(item.quantity || item.qty || 1),
      unit: item.unit || 'u',
      unitPrice: Number(item.unitPrice || item.prixUnitaireHT || 0),
    }));

    const vatRate = Number(raw.vatRate || raw.tva || 10);
    const totalHT = Number(lines.reduce((acc: number, l: any) => acc + l.qty * l.unitPrice, 0).toFixed(2));
    const totalTTC = Number((totalHT * (1 + vatRate / 100)).toFixed(2));

    const quote: Quote = {
      id: Date.now(),
      number: `DEV-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      title,
      clientId: null,
      status: raw.status || 'Brouillon',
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

    const client: Client | null = clientName
      ? {
          id: Date.now() + 1,
          name: clientName,
          phone: clientPhone,
          email: clientEmail,
          address: clientAddress,
        }
      : null;

    return {
      quote,
      client,
      clientCreated: Boolean(client),
    };
  },
  createInvoice: (payload: {
    title: string;
    clientId: number | null;
    status: InvoiceStatus;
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
    sourceQuoteId?: number | null;
  }) =>
    apiFetch<Invoice>('/api/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateInvoice: (
    id: number,
    payload: {
      title: string;
      clientId: number | null;
      status: InvoiceStatus;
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
    apiFetch<Invoice>(`/api/invoices/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteInvoice: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/invoices/${id}`, {
      method: 'DELETE',
    }),

  batchUpdateInvoiceStatus: (ids: number[], status: InvoiceStatus) =>
    apiFetch<{ invoices: Invoice[] }>('/api/invoices/batch-status', {
      method: 'POST',
      body: JSON.stringify({ ids, status }),
    }),

  convertQuoteToInvoice: (quoteId: number) =>
    apiFetch<Invoice>(`/api/quotes/${quoteId}/convert-to-invoice`, {
      method: 'POST',
    }),
};
