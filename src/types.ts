export interface QuoteLine {
  designation: string;
  qty: number;
  unit: string;
  unitPrice: number;
}

export interface QuotePhoto {
  name: string;
  dataUrl: string;
}

export type QuoteTemplate =
  | 'classique'
  | 'moderne'
  | 'artisanal'
  | 'industriel'
  | 'compact'
  | 'premium'
  | 'technique'
  | 'minimaliste'
  | 'corporate'
  | 'neo';

export interface ArtisanProfile {
  companyName: string;
  initials: string;
  siret: string;
  address: string;
  phone: string;
  email: string;
  defaultVat: number;
  hourlyRate: number;
  travelFee: number;
  defaultDeposit: number;
  signatureDataUrl: string;
  logoDataUrl?: string;
  profileConfigured?: boolean;
  theme: 'dark' | 'light';
  subscriptionStatus?: 'active' | 'trialing' | 'inactive' | 'free';
  trialEndsAt?: string | null;
  defaultQuoteTemplate?: QuoteTemplate;
}

export interface DefaultService {
  id: number;
  designation: string;
  unit: string;
  unitPrice: number;
}

export interface Client {
  id: number;
  name: string;
  phone: string;
  email: string;
  address: string;
}

export type QuoteStatus = 'Brouillon' | 'Envoyé' | 'Accepté';

export type InvoiceStatus = 'Brouillon' | 'Envoyée' | 'Payée' | 'En retard';

export type PaymentMethod = 'Espèces' | 'Carte bancaire' | 'Chèque' | 'Virement';

export interface PaymentRecord {
  id: number;
  invoiceId: number;
  invoiceNumber: string;
  clientName: string;
  amount: number;
  method: PaymentMethod;
  date: string; // YYYY-MM-DD
  reference?: string;
}

export interface Quote {
  id: number;
  number: string;
  title: string;
  clientId: number | null;
  status: QuoteStatus;
  vatRate: number;
  validUntil: string;
  createdAt: string;
  totalHT: number;
  totalTTC: number;
  depositPercent: number;
  discountPercent: number;
  isSubcontracting?: boolean;
  includePhotosInPdf: boolean;
  lines: QuoteLine[];
  photos: QuotePhoto[];
  clientSignature: string;
  clientSignedAt: string;
  quoteTemplate: QuoteTemplate;
}

export interface Invoice {
  id: number;
  number: string;
  title: string;
  clientId: number | null;
  status: InvoiceStatus;
  vatRate: number;
  validUntil: string;
  createdAt: string;
  totalHT: number;
  totalTTC: number;
  depositPercent: number;
  discountPercent: number;
  isSubcontracting?: boolean;
  includePhotosInPdf: boolean;
  lines: QuoteLine[];
  photos: QuotePhoto[];
  clientSignature: string;
  clientSignedAt: string;
  quoteTemplate: QuoteTemplate;
  sourceQuoteId?: number | null;
}

export interface BootstrapPayload {
  profile: ArtisanProfile;
  defaultServices: DefaultService[];
  clients: Client[];
  quotes: Quote[];
  invoices: Invoice[];
  payments?: PaymentRecord[];
}
