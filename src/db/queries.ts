import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { createPool, db } from './index.ts';
import { clients, defaultServices, promoCodes, quotes, users, cancellationFeedback } from './schema.ts';
import {
  fetchSupabaseUserSubscription,
  syncSupabaseUserSubscription,
} from '../lib/supabaseAdmin.ts';
import {
  FREE_TRIAL_QUOTE_LIMIT,
  TRIAL_LIMIT_REACHED_MESSAGE,
  hasActiveSubscription,
} from '../lib/trial.ts';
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

export class TrialLimitReachedError extends Error {
  code = 'TRIAL_LIMIT_REACHED' as const;
  used: number;
  limit: number;

  constructor(used = FREE_TRIAL_QUOTE_LIMIT, limit = FREE_TRIAL_QUOTE_LIMIT) {
    super(TRIAL_LIMIT_REACHED_MESSAGE);
    this.name = 'TrialLimitReachedError';
    this.used = used;
    this.limit = limit;
  }
}

async function ensureTrialQuotaSchema(): Promise<void> {}

const MAX_IMAGE_DATA_URL_LENGTH = 2_500_000;
const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/;

function sanitizeImageDataUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_IMAGE_DATA_URL_LENGTH) return '';
  return SAFE_IMAGE_DATA_URL_RE.test(trimmed) ? trimmed : '';
}

function toProfile(row: typeof users.$inferSelect, quoteCount = 0): ArtisanProfile {
  return {
    companyName: row.companyName,
    initials: row.initials,
    siret: row.siret,
    address: row.address,
    phone: row.phone,
    email: row.contactEmail,
    defaultVat: Number(row.defaultVat),
    hourlyRate: Number(row.hourlyRate),
    travelFee: Number(row.travelFee),
    defaultDeposit: Number(row.defaultDeposit),
    signatureDataUrl: row.signatureDataUrl || '',
    logoDataUrl: row.logoDataUrl || '',
    profileConfigured: Boolean(row.profileConfigured && row.companyName.trim().length > 0),
    theme: row.theme === 'light' ? 'light' : 'dark',
    subscriptionStatus: (row.subscriptionStatus as ArtisanProfile['subscriptionStatus']) || 'free',
    trialEndsAt: row.trialEndsAt ? row.trialEndsAt.toISOString() : null,
    freeQuotesUsed: quoteCount,
    freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
  };
}

function toService(row: typeof defaultServices.$inferSelect): DefaultService {
  return {
    id: row.id,
    designation: row.designation,
    unit: row.unit,
    unitPrice: Number(row.unitPrice),
  };
}

function toClient(row: typeof clients.$inferSelect): Client {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    address: row.address,
  };
}

function toQuote(row: typeof quotes.$inferSelect): Quote {
  const validStatus: QuoteStatus =
    row.status === 'Accepté' || row.status === 'Envoyé' || row.status === 'Refusé' || row.status === 'Expiré' || row.status === 'Brouillon'
      ? row.status
      : 'Brouillon';
  const validTemplate: QuoteTemplate =
    row.quoteTemplate === 'moderne' ||
    row.quoteTemplate === 'artisanal' ||
    row.quoteTemplate === 'industriel' ||
    row.quoteTemplate === 'compact' ||
    row.quoteTemplate === 'premium' ||
    row.quoteTemplate === 'classique'
      ? row.quoteTemplate
      : 'classique';

  return {
    id: row.id,
    number: row.number,
    title: row.title,
    clientId: row.clientId ?? null,
    status: validStatus,
    vatRate: Number(row.vatRate),
    validUntil: row.validUntil,
    createdAt: row.createdAt,
    totalHT: Number(row.totalHT),
    totalTTC: Number(row.totalTTC),
    depositPercent: Number(row.depositPercent),
    discountPercent: Number(row.discountPercent) || 0,
    isSubcontracting: Boolean(row.isSubcontracting),
    includePhotosInPdf: Boolean(row.includePhotosInPdf),
    lines: Array.isArray(row.lines) ? row.lines : [],
    photos: Array.isArray(row.photos) ? row.photos : [],
    clientSignature: row.clientSignature || '',
    clientSignedAt: row.clientSignedAt || '',
    paymentTerms: row.paymentTerms ?? '',
    extraFee: Number(row.extraFee) || 0,
    quoteTemplate: validTemplate,
  };
}

export async function ensureUserAndBootstrap(
  uid: string,
  email: string,
): Promise<BootstrapPayload> {
  try {
    await ensureTrialQuotaSchema();
    console.log('ensureUserAndBootstrap starting for uid:', uid, email);
    await db
      .insert(users)
      .values({
        uid,
        email,
        companyName: '',
        initials: '',
        siret: '',
        address: '',
        phone: '',
        contactEmail: '',
        nextQuoteSeq: 1,
        seeded: true,
        profileConfigured: false,
        subscriptionStatus: 'free',
        trialEndsAt: null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      });

    // Fetch absolute freshest user data directly from DB table users
    let userRow = (await db.select().from(users).where(eq(users.uid, uid)))[0];
    if (!userRow) {
      console.warn('User row not found after upsert for uid:', uid, '. Forcing insert...');
      const inserted = await db
        .insert(users)
        .values({
          uid,
          email,
          companyName: '',
          initials: '',
          siret: '',
          address: '',
          phone: '',
          contactEmail: '',
          nextQuoteSeq: 1,
          seeded: true,
          profileConfigured: false,
          subscriptionStatus: 'free',
          trialEndsAt: null,
        })
        .returning();
      userRow = inserted[0];
    }

    if (!userRow) {
      throw new Error("Impossible d'initialiser le profil utilisateur.");
    }

    let supaSub = null;
    try {
      supaSub = await fetchSupabaseUserSubscription(uid);
    } catch (e) {
      console.warn('Non-blocking Supabase subscription fetch warning in bootstrap:', e);
    }

    if (supaSub) {
      const supaStatus = supaSub.subscription_status;
      const supaTrialDate = supaSub.trial_ends_at ? new Date(supaSub.trial_ends_at) : null;
      if (
        supaStatus &&
        (userRow.subscriptionStatus !== supaStatus || userRow.trialEndsAt?.getTime() !== supaTrialDate?.getTime())
      ) {
        const synced = await db
          .update(users)
          .set({
            subscriptionStatus: supaStatus,
            trialEndsAt: supaTrialDate,
          })
          .where(eq(users.uid, uid))
          .returning();
        if (synced[0]) {
          userRow = synced[0];
        }
      }
    }

    if (!userRow.seeded) {
      const updatedUser = await db
        .update(users)
        .set({ seeded: true })
        .where(eq(users.uid, uid))
        .returning();
      if (updatedUser[0]) {
        userRow = updatedUser[0];
      }
    }

    const [serviceRows, clientRows, quoteRows] = await Promise.all([
      db.select().from(defaultServices).where(eq(defaultServices.userUid, uid)).orderBy(defaultServices.id),
      db.select().from(clients).where(eq(clients.userUid, uid)).orderBy(desc(clients.id)),
      db.select().from(quotes).where(eq(quotes.userUid, uid)).orderBy(desc(quotes.id)),
    ]);

    console.log('[Bootstrap] Loaded quotes count for user:', quoteRows.length);

    return {
      profile: toProfile(userRow),
      defaultServices: serviceRows.map(toService),
      clients: clientRows.map(toClient),
      quotes: quoteRows.map(toQuote),
    };
  } catch (error) {
    console.error('Database bootstrap failed:', error);
    throw new Error('Impossible de charger les données utilisateur.', { cause: error });
  }
}

export async function updateUserProfile(
  uid: string,
  payload: ArtisanProfile,
  authEmail = '',
): Promise<ArtisanProfile> {
  try {
    const trimmedCompany = payload.companyName.trim();
    const derivedInitials = trimmedCompany
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();

    const profileFields = {
      companyName: trimmedCompany,
      initials: (payload.initials.trim() || derivedInitials).slice(0, 3).toUpperCase(),
      siret: payload.siret.trim(),
      address: payload.address.trim(),
      phone: payload.phone.trim(),
      contactEmail: payload.email.trim(),
      defaultVat: Number.isFinite(Number(payload.defaultVat)) ? Math.max(0, Number(payload.defaultVat)) : 10,
      hourlyRate: Number.isFinite(Number(payload.hourlyRate)) ? Math.max(0, Number(payload.hourlyRate)) : 65,
      travelFee: Number.isFinite(Number(payload.travelFee)) ? Math.max(0, Number(payload.travelFee)) : 50,
      defaultDeposit: Number.isFinite(Number(payload.defaultDeposit))
        ? Math.min(100, Math.max(0, Number(payload.defaultDeposit)))
        : 30,
      signatureDataUrl: sanitizeImageDataUrl(payload.signatureDataUrl),
      logoDataUrl: sanitizeImageDataUrl(payload.logoDataUrl),
      profileConfigured: true,
      theme: payload.theme === 'light' ? 'light' : 'dark',
      ...(authEmail ? { email: authEmail } : {}),
    };

    let updated = await db
      .update(users)
      .set(profileFields)
      .where(eq(users.uid, uid))
      .returning();

    if (!updated[0]) {
      await db.insert(users).values({
        uid,
        email: authEmail || payload.email.trim() || '',
        ...profileFields,
      });
      updated = await db.select().from(users).where(eq(users.uid, uid));
    }

    if (!updated[0]) {
      throw new Error("Profil introuvable.");
    }

    return toProfile(updated[0]);
  } catch (error) {
    console.error('Failed to update profile:', error);
    throw new Error('Impossible de mettre à jour le profil.', { cause: error });
  }
}

export async function createDefaultServiceRecord(
  uid: string,
  input: { designation: string; unit: string; unitPrice: number },
): Promise<DefaultService> {
  try {
    const inserted = await db
      .insert(defaultServices)
      .values({
        userUid: uid,
        designation: input.designation.trim() || 'Prestation',
        unit: input.unit.trim() || 'u',
        unitPrice: Number.isFinite(Number(input.unitPrice)) ? Math.max(0, Number(input.unitPrice)) : 0,
      })
      .returning();
    return toService(inserted[0]);
  } catch (error) {
    console.error('Failed to create default service:', error);
    throw new Error('Impossible de créer la prestation type.', { cause: error });
  }
}

export async function updateDefaultServiceRecord(
  uid: string,
  id: number,
  input: { designation: string; unit: string; unitPrice: number },
): Promise<DefaultService> {
  try {
    const updated = await db
      .update(defaultServices)
      .set({
        designation: input.designation.trim() || 'Prestation',
        unit: input.unit.trim() || 'u',
        unitPrice: Number.isFinite(Number(input.unitPrice)) ? Math.max(0, Number(input.unitPrice)) : 0,
      })
      .where(and(eq(defaultServices.id, id), eq(defaultServices.userUid, uid)))
      .returning();

    if (!updated[0]) {
      throw new Error('Prestation introuvable.');
    }
    return toService(updated[0]);
  } catch (error) {
    console.error('Failed to update default service:', error);
    throw new Error('Impossible de mettre à jour la prestation type.', { cause: error });
  }
}

export async function deleteDefaultServiceRecord(uid: string, id: number): Promise<void> {
  try {
    await db
      .delete(defaultServices)
      .where(and(eq(defaultServices.id, id), eq(defaultServices.userUid, uid)));
  } catch (error) {
    console.error('Failed to delete default service:', error);
    throw new Error('Impossible de supprimer la prestation type.', { cause: error });
  }
}

export async function createClientRecord(
  uid: string,
  input: { name: string; phone: string; email: string; address: string },
): Promise<Client> {
  try {
    const inserted = await db
      .insert(clients)
      .values({
        userUid: uid,
        name: input.name.trim() || 'Client',
        phone: input.phone.trim(),
        email: input.email.trim(),
        address: input.address.trim(),
      })
      .returning();
    return toClient(inserted[0]);
  } catch (error) {
    console.error('Failed to create client:', error);
    throw new Error('Impossible de créer le client.', { cause: error });
  }
}

export async function updateClientRecord(
  uid: string,
  id: number,
  input: { name: string; phone: string; email: string; address: string },
): Promise<Client> {
  try {
    const updated = await db
      .update(clients)
      .set({
        name: input.name.trim() || 'Client',
        phone: input.phone.trim(),
        email: input.email.trim(),
        address: input.address.trim(),
      })
      .where(and(eq(clients.id, id), eq(clients.userUid, uid)))
      .returning();

    if (!updated[0]) {
      throw new Error('Client introuvable.');
    }
    return toClient(updated[0]);
  } catch (error) {
    console.error('Failed to update client:', error);
    throw new Error('Impossible de mettre à jour le client.', { cause: error });
  }
}

export async function deleteClientRecord(uid: string, id: number): Promise<void> {
  try {
    await db
      .delete(clients)
      .where(and(eq(clients.id, id), eq(clients.userUid, uid)));
  } catch (error) {
    console.error('Failed to delete client:', error);
    throw new Error('Impossible de supprimer le client.', { cause: error });
  }
}

export async function allocateQuoteNumber(uid: string): Promise<string> {
  const userRows = await db.select().from(users).where(eq(users.uid, uid));
  const seq = userRows[0]?.nextQuoteSeq ?? 1;
  await db
    .update(users)
    .set({ nextQuoteSeq: seq + 1 })
    .where(eq(users.uid, uid));
  const year = new Date().getFullYear();
  return `DEV-${year}-${String(seq).padStart(3, '0')}`;
}

export async function createQuoteRecord(
  uid: string,
  input: {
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
  },
): Promise<Quote> {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT uid FROM users WHERE uid = ${uid} FOR UPDATE`);
      let userRow = (await tx.select().from(users).where(eq(users.uid, uid)))[0];

      if (!userRow) {
        await tx
          .insert(users)
          .values({
            uid,
            email: '',
            companyName: '',
            initials: '',
            siret: '',
            address: '',
            phone: '',
            contactEmail: '',
            nextQuoteSeq: 1,
            seeded: true,
            profileConfigured: false,
            subscriptionStatus: 'free',
            trialEndsAt: null,
          })
          .onConflictDoNothing({ target: users.uid });
        await tx.execute(sql`SELECT uid FROM users WHERE uid = ${uid} FOR UPDATE`);
        userRow = (await tx.select().from(users).where(eq(users.uid, uid)))[0];
      }

      if (!userRow) {
        throw new Error('Utilisateur introuvable.');
      }

      const existingQuotes = await tx.select({ id: quotes.id }).from(quotes).where(eq(quotes.userUid, uid));
      const currentUsed = existingQuotes.length;

      const isSubscribed = hasActiveSubscription({
        subscriptionStatus: userRow.subscriptionStatus,
        trialEndsAt: userRow.trialEndsAt ? userRow.trialEndsAt.toISOString() : null,
      });

      if (!isSubscribed && currentUsed >= FREE_TRIAL_QUOTE_LIMIT) {
        throw new TrialLimitReachedError(currentUsed, FREE_TRIAL_QUOTE_LIMIT);
      }

      let validClientId: number | null = null;
      if (input.clientId !== null) {
        const checkClient = await tx
          .select({ id: clients.id })
          .from(clients)
          .where(and(eq(clients.id, input.clientId), eq(clients.userUid, uid)));
        if (checkClient[0]) {
          validClientId = checkClient[0].id;
        }
      }

      const seq = userRow.nextQuoteSeq ?? 1;
      const year = new Date().getFullYear();
      const quoteNumber = `DEV-${year}-${String(seq).padStart(3, '0')}`;

      const safeClientSig =
        typeof input.clientSignature === 'string' &&
        input.clientSignature.startsWith('data:image/')
          ? input.clientSignature
          : '';

      const inserted = await tx
        .insert(quotes)
        .values({
          userUid: uid,
          number: quoteNumber,
          title: input.title.trim() || 'Devis de prestation',
          clientId: validClientId,
          status: input.status,
          vatRate: Number.isFinite(Number(input.vatRate)) ? Math.max(0, Number(input.vatRate)) : 10,
          validUntil: input.validUntil,
          createdAt: input.createdAt || new Date().toISOString().split('T')[0],
          totalHT: Number(input.totalHT) || 0,
          totalTTC: Number(input.totalTTC) || 0,
          depositPercent: Math.min(100, Math.max(0, Number(input.depositPercent) || 0)),
          discountPercent: Number.isFinite(Number(input.discountPercent))
            ? Math.min(100, Math.max(0, Number(input.discountPercent)))
            : 0,
          paymentTerms: typeof input.paymentTerms === 'string' ? input.paymentTerms.trim() : '',
          extraFee: Number.isFinite(Number(input.extraFee)) ? Math.max(0, Number(input.extraFee)) : 0,
          isSubcontracting: Boolean(input.isSubcontracting),
          includePhotosInPdf: Boolean(input.includePhotosInPdf),
          lines: Array.isArray(input.lines) ? input.lines : [],
          photos: Array.isArray(input.photos) ? input.photos : [],
          clientSignature: safeClientSig,
          clientSignedAt: safeClientSig ? (input.clientSignedAt || '').trim() : '',
          quoteTemplate: input.quoteTemplate || 'classique',
        })
        .returning();

      await tx
        .update(users)
        .set({
          nextQuoteSeq: seq + 1,
        })
        .where(eq(users.uid, uid));

      const nextUsed = isSubscribed ? currentUsed : currentUsed + 1;
      return {
        ...toQuote(inserted[0]),
        freeQuotesUsed: nextUsed,
        freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
      };
    });
  } catch (error) {
    if (error instanceof TrialLimitReachedError) {
      throw error;
    }
    console.error('Failed to create quote:', error);
    throw new Error('Impossible de créer le devis.', { cause: error });
  }
}

export async function updateQuoteRecord(
  uid: string,
  id: number,
  input: {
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
    isSubcontracting?: boolean;
    includePhotosInPdf: boolean;
    lines: QuoteLine[];
    photos: QuotePhoto[];
    clientSignature?: string;
    clientSignedAt?: string;
    quoteTemplate?: QuoteTemplate;
  },
): Promise<Quote> {
  try {
    let validClientId: number | null = null;
    if (input.clientId !== null) {
      const checkClient = await db
        .select({ id: clients.id })
        .from(clients)
        .where(and(eq(clients.id, input.clientId), eq(clients.userUid, uid)));
      if (checkClient[0]) {
        validClientId = checkClient[0].id;
      }
    }

    const safeClientSig =
      typeof input.clientSignature === 'string' &&
      input.clientSignature.startsWith('data:image/')
        ? input.clientSignature
        : '';

    const updated = await db
      .update(quotes)
      .set({
        title: input.title.trim() || 'Devis de prestation',
        clientId: validClientId,
        status: input.status,
        vatRate: Number.isFinite(Number(input.vatRate)) ? Math.max(0, Number(input.vatRate)) : 10,
        validUntil: input.validUntil,
        ...(input.createdAt ? { createdAt: input.createdAt } : {}),
        totalHT: Number(input.totalHT) || 0,
        totalTTC: Number(input.totalTTC) || 0,
        depositPercent: Math.min(100, Math.max(0, Number(input.depositPercent) || 0)),
        discountPercent: Number.isFinite(Number(input.discountPercent)) ? Math.min(100, Math.max(0, Number(input.discountPercent))) : 0,
        isSubcontracting: Boolean(input.isSubcontracting),
        includePhotosInPdf: Boolean(input.includePhotosInPdf),
        lines: Array.isArray(input.lines) ? input.lines : [],
        photos: Array.isArray(input.photos) ? input.photos : [],
        clientSignature: safeClientSig,
        clientSignedAt: safeClientSig ? (input.clientSignedAt || '').trim() : '',
        ...(input.quoteTemplate ? { quoteTemplate: input.quoteTemplate } : {}),
      })
      .where(and(eq(quotes.id, id), eq(quotes.userUid, uid)))
      .returning();

    if (!updated[0]) {
      throw new Error('Devis introuvable.');
    }
    return toQuote(updated[0]);
  } catch (error) {
    console.error('Failed to update quote:', error);
    throw new Error('Impossible de mettre à jour le devis.', { cause: error });
  }
}

export async function deleteQuoteRecord(uid: string, id: number): Promise<void> {
  try {
    await db
      .delete(quotes)
      .where(and(eq(quotes.id, id), eq(quotes.userUid, uid)));
  } catch (error) {
    console.error('Failed to delete quote:', error);
    throw new Error('Impossible de supprimer le devis.', { cause: error });
  }
}

export async function batchUpdateQuoteStatus(
  uid: string,
  ids: number[],
  status: QuoteStatus,
): Promise<Quote[]> {
  try {
    if (ids.length === 0) return [];
    const updated = await db
      .update(quotes)
      .set({ status })
      .where(and(eq(quotes.userUid, uid), inArray(quotes.id, ids)))
      .returning();
    return updated.map(toQuote);
  } catch (error) {
    console.error('Failed to batch update quotes:', error);
    throw new Error('Impossible de mettre à jour la sélection de devis.', { cause: error });
  }
}

export async function findOrCreateClientFromAI(
  uid: string,
  extracted: { nom?: string; telephone?: string; email?: string; adresse?: string },
): Promise<{ client: Client | null; created: boolean }> {
  try {
    const cleanName = (extracted.nom || '').trim();
    if (!cleanName) {
      return { client: null, created: false };
    }

    const existingClients = await db.select().from(clients).where(eq(clients.userUid, uid));
    const match = existingClients.find(
      (c) => c.name.toLowerCase() === cleanName.toLowerCase()
    );

    if (match) {
      return { client: toClient(match), created: false };
    }

    const inserted = await db
      .insert(clients)
      .values({
        userUid: uid,
        name: cleanName,
        address: (extracted.adresse || '').trim(),
        phone: (extracted.telephone || '').trim(),
        email: (extracted.email || '').trim(),
      })
      .returning();

    return { client: toClient(inserted[0]), created: true };
  } catch (error) {
    console.error('Failed to find or create client from AI:', error);
    throw new Error("Impossible d'associer le client extrait.", { cause: error });
  }
}

export async function confirmUserSubscription(
  uid: string,
  email: string,
): Promise<{ success: boolean; profile: ArtisanProfile; supabaseSyncError?: string }> {
  await db
    .insert(users)
    .values({
      uid,
      email: email || '',
      companyName: '',
      initials: '',
      siret: '',
      address: '',
      phone: '',
      contactEmail: email || '',
      nextQuoteSeq: 1,
      seeded: true,
      subscriptionStatus: 'active',
      trialEndsAt: null,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        subscriptionStatus: 'active',
        trialEndsAt: null,
        ...(email ? { email } : {}),
      },
    });

  const userRow = (await db.select().from(users).where(eq(users.uid, uid)))[0];
  if (!userRow) {
    throw new Error('Impossible de confirmer votre abonnement.');
  }

  const syncRes = await syncSupabaseUserSubscription(uid, 'active', null);
  return {
    success: true,
    profile: toProfile(userRow),
    ...(syncRes.ok ? {} : { supabaseSyncError: syncRes.error }),
  };
}

export async function updateSubscriptionByEmailOrUid(params: {
  uid?: string | null;
  email?: string | null;
  status: 'active' | 'inactive';
}): Promise<boolean> {
  const { uid, email, status } = params;
  let targetUid = uid || null;

  if (!targetUid && email) {
    const matched = await db.select().from(users).where(eq(users.email, email));
    if (matched[0]) {
      targetUid = matched[0].uid;
    }
  }

  if (!targetUid) {
    return false;
  }

  const updated = await db
    .update(users)
    .set({
      subscriptionStatus: status,
      trialEndsAt: status === 'active' ? null : undefined,
    })
    .where(eq(users.uid, targetUid))
    .returning();

  await syncSupabaseUserSubscription(targetUid, status, null);
  return updated.length > 0;
}

export async function applyPromoCode(
  uid: string,
  codeInput: string,
  email = '',
): Promise<{ success: boolean; message: string; profile?: ArtisanProfile }> {
  try {
    const cleanCode = (codeInput || '').trim().toUpperCase();
    if (!cleanCode) {
      return { success: false, message: 'Veuillez entrer un code promo.' };
    }

    await db
      .insert(users)
      .values({
        uid,
        email,
        companyName: '',
        initials: '',
        siret: '',
        address: '',
        phone: '',
        contactEmail: email || '',
        nextQuoteSeq: 1,
        seeded: true,
        subscriptionStatus: 'free',
        trialEndsAt: null,
      })
      .onConflictDoNothing({ target: users.uid });

    const devCode = (process.env.DEV_PROMO_CODE || '').trim().toUpperCase();
    const isVipDevCode =
      cleanCode === 'DEVISY-BOSS-2026' ||
      cleanCode === 'DEVIZY-BOSS-2026' ||
      cleanCode === 'ZAGDIGITAL27' ||
      (Boolean(devCode) && cleanCode === devCode);

    if (isVipDevCode) {
      const updateResult = await db
        .update(users)
        .set({ subscriptionStatus: 'active', trialEndsAt: null })
        .where(eq(users.uid, uid))
        .returning();

      if (!updateResult || updateResult.length === 0) {
        return {
          success: false,
          message: 'Erreur lors de la mise à jour de votre profil : utilisateur introuvable.',
        };
      }

      const supaSync = await syncSupabaseUserSubscription(uid, 'active', null);
      if (!supaSync.ok && supaSync.error) {
        console.warn('Non-blocking Supabase sync warning for DEVISY-BOSS-2026:', supaSync.error);
      }

      return {
        success: true,
        message: 'Accès complet et illimité activé ! Bienvenue sur Ardictevo Pro.',
        profile: toProfile(updateResult[0]),
      };
    }

    const existing = await db.select().from(promoCodes).where(eq(promoCodes.code, cleanCode));
    if (existing.length === 0) {
      if (cleanCode === 'DEVISY7J' || cleanCode === 'ARTISAN' || cleanCode === 'PROMO7J') {
        await db.insert(promoCodes).values({ code: cleanCode, isUsed: false }).onConflictDoNothing();
      } else {
        return { success: false, message: "Ce code promo n'est pas valide." };
      }
    }

    const promoRow = (await db.select().from(promoCodes).where(eq(promoCodes.code, cleanCode)))[0];
    if (!promoRow) {
      return { success: false, message: "Ce code promo n'est pas valide." };
    }

    if (promoRow.isUsed) {
      return { success: false, message: 'Ce code promo a déjà été utilisé.' };
    }

    const trialEnds = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const updateTrialResult = await db
      .update(users)
      .set({ subscriptionStatus: 'trialing', trialEndsAt: trialEnds })
      .where(eq(users.uid, uid))
      .returning();

    if (!updateTrialResult || updateTrialResult.length === 0) {
      console.error('Failed to update users table for uid:', uid);
      return {
        success: false,
        message: 'Erreur lors de la mise à jour de votre essai gratuit : utilisateur introuvable.',
      };
    }

    const supaSync = await syncSupabaseUserSubscription(uid, 'trialing', trialEnds);
    if (!supaSync.ok && supaSync.error) {
      return {
        success: false,
        message: `Erreur Supabase : ${supaSync.error}`,
      };
    }

    await db.update(promoCodes).set({ isUsed: true, usedBy: uid }).where(eq(promoCodes.id, promoRow.id));

    return {
      success: true,
      message: 'Code promo validé ! 7 jours d’essai gratuit activés.',
      profile: toProfile(updateTrialResult[0]),
    };
  } catch (err: any) {
    console.error('applyPromoCode error:', err);
    return {
      success: false,
      message: 'Impossible de vérifier le code pour le moment, veuillez réessayer.',
    };
  }
}

export async function activateUserSubscription(uid: string): Promise<void> {
  await db
    .update(users)
    .set({ subscriptionStatus: 'active', trialEndsAt: null })
    .where(eq(users.uid, uid));
}

export async function recordCancellationFeedback(input: {
  userUid: string;
  userEmail: string;
  stripeSubscriptionId?: string;
  reason: string;
  comment?: string;
}) {
  try {
    await db.insert(cancellationFeedback).values({
      userUid: input.userUid,
      userEmail: input.userEmail || '',
      stripeSubscriptionId: input.stripeSubscriptionId || '',
      reason: input.reason,
      comment: input.comment || '',
    });
  } catch (err) {
    console.error('Failed to record cancellation feedback:', err);
    throw new Error('Impossible d’enregistrer le motif de résiliation.');
  }
}

export async function getAllCancellationFeedbacks() {
  try {
    return await db.select().from(cancellationFeedback).orderBy(desc(cancellationFeedback.createdAt));
  } catch (err) {
    console.error('Failed to fetch cancellation feedbacks:', err);
    return [];
  }
}

export async function getUserCancellationFeedback(userUid: string) {
  try {
    const rows = await db
      .select()
      .from(cancellationFeedback)
      .where(eq(cancellationFeedback.userUid, userUid))
      .orderBy(desc(cancellationFeedback.createdAt))
      .limit(1);
    return rows[0] ? {
      id: rows[0].id,
      reason: rows[0].reason,
      comment: rows[0].comment,
      createdAt: rows[0].createdAt.toISOString(),
    } : null;
  } catch (err) {
    console.error('Failed to get user cancellation feedback:', err);
    return null;
  }
}

export async function deleteUserCancellationFeedback(userUid: string) {
  try {
    await db
      .delete(cancellationFeedback)
      .where(eq(cancellationFeedback.userUid, userUid));
  } catch (err) {
    console.error('Failed to delete user cancellation feedback:', err);
    throw new Error('Impossible de supprimer le commentaire.');
  }
}
