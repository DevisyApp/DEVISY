import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { QuoteLine, QuotePhoto, QuoteTemplate } from '../types.ts';

export const users = pgTable('users', {
  uid: text('uid').primaryKey(),
  email: text('email').notNull(),
  companyName: text('company_name').notNull().default(''),
  initials: text('initials').notNull().default(''),
  siret: text('siret').notNull().default(''),
  address: text('address').notNull().default(''),
  phone: text('phone').notNull().default(''),
  contactEmail: text('contact_email').notNull().default(''),
  defaultVat: doublePrecision('default_vat').notNull().default(10),
  hourlyRate: doublePrecision('hourly_rate').notNull().default(65),
  travelFee: doublePrecision('travel_fee').notNull().default(50),
  defaultDeposit: doublePrecision('default_deposit').notNull().default(30),
  signatureDataUrl: text('signature_data_url').notNull().default(''),
  logoDataUrl: text('logo_data_url').notNull().default(''),
  profileConfigured: boolean('profile_configured').notNull().default(false),
  theme: text('theme').notNull().default('dark'),
  nextQuoteSeq: integer('next_quote_seq').notNull().default(1),
  nextInvoiceSeq: integer('next_invoice_seq').notNull().default(1),
  seeded: boolean('seeded').notNull().default(true),
  subscriptionStatus: text('subscription_status').notNull().default('free'),
  trialEndsAt: timestamp('trial_ends_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const promoCodes = pgTable('promo_codes', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  isUsed: boolean('is_used').notNull().default(false),
  usedBy: text('used_by').references(() => users.uid, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const defaultServices = pgTable('default_services', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  designation: text('designation').notNull(),
  unit: text('unit').notNull().default('u'),
  unitPrice: doublePrecision('unit_price').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const clients = pgTable('clients', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  address: text('address').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const quotes = pgTable('quotes', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  number: text('number').notNull(),
  title: text('title').notNull(),
  clientId: integer('client_id').references(() => clients.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('Brouillon'),
  vatRate: doublePrecision('vat_rate').notNull().default(10),
  validUntil: text('valid_until').notNull(),
  createdAt: text('created_at').notNull(),
  totalHT: doublePrecision('total_ht').notNull().default(0),
  totalTTC: doublePrecision('total_ttc').notNull().default(0),
  depositPercent: doublePrecision('deposit_percent').notNull().default(30),
  discountPercent: doublePrecision('discount_percent').notNull().default(0),
  isSubcontracting: boolean('is_subcontracting').notNull().default(false),
  includePhotosInPdf: boolean('include_photos_in_pdf').notNull().default(false),
  lines: jsonb('lines').$type<QuoteLine[]>().notNull().default([]),
  photos: jsonb('photos').$type<QuotePhoto[]>().notNull().default([]),
  clientSignature: text('client_signature').notNull().default(''),
  clientSignedAt: text('client_signed_at').notNull().default(''),
  quoteTemplate: text('quote_template').$type<QuoteTemplate>().notNull().default('classique'),
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  number: text('number').notNull(),
  title: text('title').notNull(),
  clientId: integer('client_id').references(() => clients.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('Brouillon'),
  vatRate: doublePrecision('vat_rate').notNull().default(10),
  validUntil: text('valid_until').notNull(),
  createdAt: text('created_at').notNull(),
  totalHT: doublePrecision('total_ht').notNull().default(0),
  totalTTC: doublePrecision('total_ttc').notNull().default(0),
  depositPercent: doublePrecision('deposit_percent').notNull().default(30),
  discountPercent: doublePrecision('discount_percent').notNull().default(0),
  isSubcontracting: boolean('is_subcontracting').notNull().default(false),
  includePhotosInPdf: boolean('include_photos_in_pdf').notNull().default(false),
  lines: jsonb('lines').$type<QuoteLine[]>().notNull().default([]),
  photos: jsonb('photos').$type<QuotePhoto[]>().notNull().default([]),
  clientSignature: text('client_signature').notNull().default(''),
  clientSignedAt: text('client_signed_at').notNull().default(''),
  quoteTemplate: text('quote_template').$type<QuoteTemplate>().notNull().default('classique'),
  sourceQuoteId: integer('source_quote_id').references(() => quotes.id, { onDelete: 'set null' }),
});
