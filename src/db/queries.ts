import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import { clients, defaultServices, invoices, promoCodes, quotes, users } from './schema.ts';
import {
  fetchSupabaseUserSubscription,
  syncSupabaseUserSubscription,
} from '../lib/supabaseAdmin.ts';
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

function toProfile(row: typeof users.$inferSelect): ArtisanProfile {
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
    theme: row.theme === 'light' ? 'light' : 'dark',
    subscriptionStatus: (row.subscriptionStatus as ArtisanProfile['subscriptionStatus']) || 'free',
    trialEndsAt: row.trialEndsAt ? row.trialEndsAt.toISOString() : null,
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
    row.status === 'Accepté' || row.status === 'Envoyé' || row.status === 'Brouillon'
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
    includePhotosInPdf: Boolean(row.includePhotosInPdf),
    lines: Array.isArray(row.lines) ? row.lines : [],
    photos: Array.isArray(row.photos) ? row.photos : [],
    clientSignature: row.clientSignature || '',
    clientSignedAt: row.clientSignedAt || '',
    quoteTemplate: validTemplate,
  };
}

function toInvoice(row: typeof invoices.$inferSelect): Invoice {
  const validStatus: InvoiceStatus =
    row.status === 'Payée' || row.status === 'En retard' || row.status === 'Envoyée' || row.status === 'Brouillon'
      ? (row.status as InvoiceStatus)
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
    includePhotosInPdf: Boolean(row.includePhotosInPdf),
    lines: Array.isArray(row.lines) ? row.lines : [],
    photos: Array.isArray(row.photos) ? row.photos : [],
    clientSignature: row.clientSignature || '',
    clientSignedAt: row.clientSignedAt || '',
    quoteTemplate: validTemplate,
    sourceQuoteId: row.sourceQuoteId ?? null,
  };
}

export async function ensureUserAndBootstrap(
  uid: string,
  email: string,
): Promise<BootstrapPayload> {
  try {
    console.log('ensureUserAndBootstrap starting for uid:', uid, email);
    await db
      .insert(users)
      .values({
        uid,
        email,
        contactEmail: email || 'contact@zagaroli-plomberie.fr',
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
          contactEmail: email || 'contact@zagaroli-plomberie.fr',
          subscriptionStatus: 'free',
          trialEndsAt: null,
          seeded: false,
        })
        .returning();
      userRow = inserted[0];
    }

    if (!userRow) {
      throw new Error(`Utilisateur ${uid} introuvable dans la base de données.`);
    }

    // If SUPABASE_SERVICE_ROLE_KEY is configured, check Supabase users table for active/trialing status
    const supaSub = await fetchSupabaseUserSubscription(uid);
    if (supaSub?.subscription_status) {
      const supaStatus = supaSub.subscription_status;
      const supaTrialDate = supaSub.trial_ends_at ? new Date(supaSub.trial_ends_at) : null;
      const supaHasAccess =
        supaStatus === 'active' ||
        (supaStatus === 'trialing' && supaTrialDate !== null && supaTrialDate.getTime() > Date.now());

      if (
        supaHasAccess &&
        (userRow.subscriptionStatus !== supaStatus ||
          (userRow.trialEndsAt?.toISOString() || null) !== (supaTrialDate?.toISOString() || null))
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
      await db.insert(defaultServices).values([
        {
          userUid: uid,
          designation: "Main-d'œuvre qualifiée",
          unit: 'h',
          unitPrice: 65,
        },
        {
          userUid: uid,
          designation: 'Forfait déplacement',
          unit: 'forfait',
          unitPrice: 50,
        },
        {
          userUid: uid,
          designation: 'Recherche de fuite & diagnostic',
          unit: 'forfait',
          unitPrice: 85,
        },
        {
          userUid: uid,
          designation: 'Dépose et évacuation ancien matériel',
          unit: 'forfait',
          unitPrice: 140,
        },
      ]);

      const insertedClients = await db
        .insert(clients)
        .values([
          {
            userUid: uid,
            name: 'Monsieur Jean Martin',
            phone: '06 42 18 55 12',
            email: 'jean.martin@email.fr',
            address: '28 Avenue Jean Jaurès, 69007 Lyon',
          },
          {
            userUid: uid,
            name: 'Gérard Lacombe',
            phone: '06 77 31 09 44',
            email: 'g.lacombe@orange.fr',
            address: '5 Impasse des Lilas, 69100 Villeurbanne',
          },
          {
            userUid: uid,
            name: 'Madame Dupont',
            phone: '07 81 23 64 10',
            email: 'mme.dupont@gmail.com',
            address: '92 Cours Vitton, 69006 Lyon',
          },
        ])
        .returning();

      const jean = insertedClients.find((c) => c.name === 'Monsieur Jean Martin');
      const gerard = insertedClients.find((c) => c.name === 'Gérard Lacombe');
      const dupont = insertedClients.find((c) => c.name === 'Madame Dupont');

      await db.insert(quotes).values([
        {
          userUid: uid,
          number: 'DEV-2026-21',
          title: 'Nouveau devis',
          clientId: null,
          status: 'Brouillon',
          vatRate: 10,
          validUntil: '2026-12-26',
          createdAt: '2026-11-25',
          totalHT: 0,
          totalTTC: 0,
          depositPercent: 30,
          includePhotosInPdf: false,
          lines: [],
          photos: [],
          quoteTemplate: 'classique',
        },
        {
          userUid: uid,
          number: 'DEV-2026-20',
          title: 'Rénovation salle de bain',
          clientId: jean?.id ?? null,
          status: 'Accepté',
          vatRate: 10,
          validUntil: '2026-12-26',
          createdAt: '2026-11-26',
          totalHT: 2880,
          totalTTC: 3168,
          depositPercent: 30,
          includePhotosInPdf: true,
          lines: [
            { designation: 'Dépose ancienne baignoire et évacuation', qty: 1, unit: 'forfait', unitPrice: 480 },
            { designation: "Fourniture et pose douche à l'italienne", qty: 1, unit: 'u', unitPrice: 1650 },
            { designation: 'Meuble double vasque et robinetterie', qty: 1, unit: 'u', unitPrice: 750 },
          ],
          photos: [],
          quoteTemplate: 'moderne',
        },
        {
          userUid: uid,
          number: 'DEV-2026-19',
          title: 'Changement de radiateur',
          clientId: gerard?.id ?? null,
          status: 'Envoyé',
          vatRate: 10,
          validUntil: '2026-12-26',
          createdAt: '2026-11-26',
          totalHT: 417.27,
          totalTTC: 459,
          depositPercent: 30,
          includePhotosInPdf: false,
          lines: [
            { designation: 'Vidange circuit et dépose radiateur', qty: 1, unit: 'forfait', unitPrice: 120 },
            { designation: 'Radiateur acier + robinet thermostatique', qty: 1, unit: 'u', unitPrice: 297.27 },
          ],
          photos: [],
          quoteTemplate: 'artisanal',
        },
        {
          userUid: uid,
          number: 'DEV-2026-18',
          title: 'Remplacement chaudière',
          clientId: dupont?.id ?? null,
          status: 'Envoyé',
          vatRate: 20,
          validUntil: '2026-12-26',
          createdAt: '2026-11-26',
          totalHT: 300,
          totalTTC: 360,
          depositPercent: 30,
          includePhotosInPdf: false,
          lines: [
            { designation: 'Remplacement chauffe-eau', qty: 1, unit: 'u', unitPrice: 300 },
            { designation: 'Remplacement du tuyau de machine à laver', qty: 1, unit: 'u', unitPrice: 0 },
          ],
          photos: [],
          quoteTemplate: 'classique',
        },
      ]);

      const updatedUser = await db
        .update(users)
        .set({ seeded: true, nextQuoteSeq: 22 })
        .where(eq(users.uid, uid))
        .returning();
      userRow = updatedUser[0];
    }

    const [serviceRows, clientRows, quoteRows, invoiceRows] = await Promise.all([
      db.select().from(defaultServices).where(eq(defaultServices.userUid, uid)).orderBy(defaultServices.id),
      db.select().from(clients).where(eq(clients.userUid, uid)).orderBy(desc(clients.id)),
      db.select().from(quotes).where(eq(quotes.userUid, uid)).orderBy(desc(quotes.id)),
      db.select().from(invoices).where(eq(invoices.userUid, uid)).orderBy(desc(invoices.id)),
    ]);

    return {
      profile: toProfile(userRow),
      defaultServices: serviceRows.map(toService),
      clients: clientRows.map(toClient),
      quotes: quoteRows.map(toQuote),
      invoices: invoiceRows.map(toInvoice),
    };
  } catch (error) {
    console.error('Database bootstrap failed:', error);
    throw new Error('Impossible de charger les données utilisateur.', { cause: error });
  }
}

export async function updateUserProfile(
  uid: string,
  payload: ArtisanProfile,
): Promise<ArtisanProfile> {
  try {
    const updated = await db
      .update(users)
      .set({
        companyName: payload.companyName.trim() || 'Mon Entreprise',
        initials: (payload.initials.trim() || 'ZP').slice(0, 3).toUpperCase(),
        siret: payload.siret.trim(),
        address: payload.address.trim(),
        phone: payload.phone.trim(),
        contactEmail: payload.email.trim(),
        defaultVat: Number(payload.defaultVat) || 10,
        hourlyRate: Math.max(0, Number(payload.hourlyRate) || 65),
        travelFee: Math.max(0, Number(payload.travelFee) || 50),
        defaultDeposit: Math.min(100, Math.max(0, Number(payload.defaultDeposit) || 30)),
        signatureDataUrl:
          typeof payload.signatureDataUrl === 'string' &&
          payload.signatureDataUrl.startsWith('data:image/')
            ? payload.signatureDataUrl
            : '',
        theme: payload.theme === 'light' ? 'light' : 'dark',
      })
      .where(eq(users.uid, uid))
      .returning();

    if (!updated[0]) {
      throw new Error('Profil introuvable.');
    }
    return toProfile(updated[0]);
  } catch (error) {
    console.error('Failed to update profile:', error);
    throw new Error('Erreur lors de la mise à jour du profil.', { cause: error });
  }
}

export async function createDefaultService(
  uid: string,
  input: { designation: string; unit: string; unitPrice: number },
): Promise<DefaultService> {
  try {
    const inserted = await db
      .insert(defaultServices)
      .values({
        userUid: uid,
        designation: input.designation.trim(),
        unit: input.unit.trim() || 'u',
        unitPrice: Math.max(0, Number(input.unitPrice) || 0),
      })
      .returning();
    return toService(inserted[0]);
  } catch (error) {
    console.error('Failed to create default service:', error);
    throw new Error("Impossible d'ajouter la prestation.", { cause: error });
  }
}

export async function updateDefaultService(
  uid: string,
  id: number,
  input: { designation: string; unit: string; unitPrice: number },
): Promise<DefaultService> {
  try {
    const updated = await db
      .update(defaultServices)
      .set({
        designation: input.designation.trim(),
        unit: input.unit.trim() || 'u',
        unitPrice: Math.max(0, Number(input.unitPrice) || 0),
      })
      .where(and(eq(defaultServices.id, id), eq(defaultServices.userUid, uid)))
      .returning();

    if (!updated[0]) {
      throw new Error('Prestation introuvable.');
    }
    return toService(updated[0]);
  } catch (error) {
    console.error('Failed to update default service:', error);
    throw new Error('Impossible de modifier la prestation.', { cause: error });
  }
}

export async function deleteDefaultService(uid: string, id: number): Promise<void> {
  try {
    await db
      .delete(defaultServices)
      .where(and(eq(defaultServices.id, id), eq(defaultServices.userUid, uid)));
  } catch (error) {
    console.error('Failed to delete default service:', error);
    throw new Error('Impossible de supprimer la prestation.', { cause: error });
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
        name: input.name.trim(),
        phone: (input.phone || '').trim(),
        email: (input.email || '').trim(),
        address: (input.address || '').trim(),
      })
      .returning();
    return toClient(inserted[0]);
  } catch (error) {
    console.error('Failed to create client:', error);
    throw new Error("Impossible d'enregistrer le client.", { cause: error });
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
        name: input.name.trim(),
        phone: (input.phone || '').trim(),
        email: (input.email || '').trim(),
        address: (input.address || '').trim(),
      })
      .where(and(eq(clients.id, id), eq(clients.userUid, uid)))
      .returning();

    if (!updated[0]) {
      throw new Error('Client introuvable.');
    }
    return toClient(updated[0]);
  } catch (error) {
    console.error('Failed to update client:', error);
    throw new Error('Impossible de modifier le client.', { cause: error });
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
  const seq = userRows[0]?.nextQuoteSeq ?? 22;
  await db
    .update(users)
    .set({ nextQuoteSeq: seq + 1 })
    .where(eq(users.uid, uid));
  const year = new Date().getFullYear();
  return `DEV-${year}-${String(seq).padStart(2, '0')}`;
}

export async function createQuoteRecord(
  uid: string,
  input: {
    title: string;
    clientId: number | null;
    status: QuoteStatus;
    vatRate: number;
    validUntil: string;
    createdAt: string;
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

    const quoteNumber = await allocateQuoteNumber(uid);
    const safeClientSig =
      typeof input.clientSignature === 'string' &&
      input.clientSignature.startsWith('data:image/')
        ? input.clientSignature
        : '';

    const inserted = await db
      .insert(quotes)
      .values({
        userUid: uid,
        number: quoteNumber,
        title: input.title.trim() || 'Nouveau devis',
        clientId: validClientId,
        status: input.status,
        vatRate: Number(input.vatRate) || 10,
        validUntil: input.validUntil,
        createdAt: input.createdAt,
        totalHT: Number(input.totalHT) || 0,
        totalTTC: Number(input.totalTTC) || 0,
        depositPercent: Math.min(100, Math.max(0, Number(input.depositPercent) || 0)),
        includePhotosInPdf: Boolean(input.includePhotosInPdf),
        lines: Array.isArray(input.lines) ? input.lines : [],
        photos: Array.isArray(input.photos) ? input.photos : [],
        clientSignature: safeClientSig,
        clientSignedAt: safeClientSig ? (input.clientSignedAt || '').trim() : '',
        quoteTemplate: input.quoteTemplate || 'classique',
      })
      .returning();
    return toQuote(inserted[0]);
  } catch (error) {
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
        title: input.title.trim() || 'Nouveau devis',
        clientId: validClientId,
        status: input.status,
        vatRate: Number(input.vatRate) || 10,
        validUntil: input.validUntil,
        ...(input.createdAt ? { createdAt: input.createdAt } : {}),
        totalHT: Number(input.totalHT) || 0,
        totalTTC: Number(input.totalTTC) || 0,
        depositPercent: Math.min(100, Math.max(0, Number(input.depositPercent) || 0)),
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
  extracted: { nom: string; adresse: string; telephone: string; email: string },
): Promise<{ client: Client | null; created: boolean }> {
  const cleanName = (extracted.nom || '').trim();
  if (!cleanName) {
    return { client: null, created: false };
  }

  try {
    const existingRows = await db
      .select()
      .from(clients)
      .where(eq(clients.userUid, uid));

    const lowerTarget = cleanName.toLowerCase();
    const match = existingRows.find((c) => {
      const cn = c.name.toLowerCase();
      if (cn === lowerTarget || cn.includes(lowerTarget) || lowerTarget.includes(cn)) {
        return true;
      }
      const tokens = lowerTarget
        .split(/\s+/)
        .filter((t) => t.length >= 4 && t !== 'monsieur' && t !== 'madame');
      return tokens.length > 0 && tokens.every((t) => cn.includes(t));
    });

    if (match) {
      const newAddress = extracted.adresse.trim() || match.address;
      const newPhone = extracted.telephone.trim() || match.phone;
      const newEmail = extracted.email.trim() || match.email;
      if (newAddress !== match.address || newPhone !== match.phone || newEmail !== match.email) {
        const updated = await db
          .update(clients)
          .set({ address: newAddress, phone: newPhone, email: newEmail })
          .where(and(eq(clients.id, match.id), eq(clients.userUid, uid)))
          .returning();
        return { client: toClient(updated[0]), created: false };
      }
      return { client: toClient(match), created: false };
    }

    const inserted = await db
      .insert(clients)
      .values({
        userUid: uid,
        name: cleanName,
        address: extracted.adresse.trim(),
        phone: extracted.telephone.trim(),
        email: extracted.email.trim(),
      })
      .returning();

    return { client: toClient(inserted[0]), created: true };
  } catch (error) {
    console.error('Failed to find or create client from AI:', error);
    throw new Error("Impossible d'associer le client extrait.", { cause: error });
  }
}

export async function allocateInvoiceNumber(uid: string): Promise<string> {
  const userRows = await db.select().from(users).where(eq(users.uid, uid));
  const seq = userRows[0]?.nextInvoiceSeq ?? 1;
  await db
    .update(users)
    .set({ nextInvoiceSeq: seq + 1 })
    .where(eq(users.uid, uid));
  const year = new Date().getFullYear();
  return `FAC-${year}-${String(seq).padStart(3, '0')}`;
}

export async function createInvoiceRecord(
  uid: string,
  input: {
    title: string;
    clientId: number | null;
    status: InvoiceStatus;
    vatRate: number;
    validUntil: string;
    createdAt: string;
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
  },
): Promise<Invoice> {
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

    const invNumber = await allocateInvoiceNumber(uid);
    const safeClientSig =
      typeof input.clientSignature === 'string' &&
      input.clientSignature.startsWith('data:image/')
        ? input.clientSignature
        : '';

    const inserted = await db
      .insert(invoices)
      .values({
        userUid: uid,
        number: invNumber,
        title: input.title.trim() || 'Facture de travaux',
        clientId: validClientId,
        status: input.status,
        vatRate: Number(input.vatRate) || 10,
        validUntil: input.validUntil,
        createdAt: input.createdAt,
        totalHT: Number(input.totalHT) || 0,
        totalTTC: Number(input.totalTTC) || 0,
        depositPercent: Math.min(100, Math.max(0, Number(input.depositPercent) || 0)),
        includePhotosInPdf: Boolean(input.includePhotosInPdf),
        lines: Array.isArray(input.lines) ? input.lines : [],
        photos: Array.isArray(input.photos) ? input.photos : [],
        clientSignature: safeClientSig,
        clientSignedAt: safeClientSig ? (input.clientSignedAt || '').trim() : '',
        quoteTemplate: input.quoteTemplate || 'classique',
        sourceQuoteId: input.sourceQuoteId ?? null,
      })
      .returning();
    return toInvoice(inserted[0]);
  } catch (error) {
    console.error('Failed to create invoice:', error);
    throw new Error('Impossible de créer la facture.', { cause: error });
  }
}

export async function updateInvoiceRecord(
  uid: string,
  id: number,
  input: {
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
): Promise<Invoice> {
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
      .update(invoices)
      .set({
        title: input.title.trim() || 'Facture de travaux',
        clientId: validClientId,
        status: input.status,
        vatRate: Number(input.vatRate) || 10,
        validUntil: input.validUntil,
        ...(input.createdAt ? { createdAt: input.createdAt } : {}),
        totalHT: Number(input.totalHT) || 0,
        totalTTC: Number(input.totalTTC) || 0,
        depositPercent: Math.min(100, Math.max(0, Number(input.depositPercent) || 0)),
        includePhotosInPdf: Boolean(input.includePhotosInPdf),
        lines: Array.isArray(input.lines) ? input.lines : [],
        photos: Array.isArray(input.photos) ? input.photos : [],
        clientSignature: safeClientSig,
        clientSignedAt: safeClientSig ? (input.clientSignedAt || '').trim() : '',
        ...(input.quoteTemplate ? { quoteTemplate: input.quoteTemplate } : {}),
      })
      .where(and(eq(invoices.id, id), eq(invoices.userUid, uid)))
      .returning();

    if (!updated[0]) {
      throw new Error('Facture introuvable.');
    }
    return toInvoice(updated[0]);
  } catch (error) {
    console.error('Failed to update invoice:', error);
    throw new Error('Impossible de mettre à jour la facture.', { cause: error });
  }
}

export async function deleteInvoiceRecord(uid: string, id: number): Promise<void> {
  try {
    await db
      .delete(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.userUid, uid)));
  } catch (error) {
    console.error('Failed to delete invoice:', error);
    throw new Error('Impossible de supprimer la facture.', { cause: error });
  }
}

export async function batchUpdateInvoiceStatus(
  uid: string,
  ids: number[],
  status: InvoiceStatus,
): Promise<Invoice[]> {
  try {
    if (ids.length === 0) return [];
    const updated = await db
      .update(invoices)
      .set({ status })
      .where(and(eq(invoices.userUid, uid), inArray(invoices.id, ids)))
      .returning();
    return updated.map(toInvoice);
  } catch (error) {
    console.error('Failed to batch update invoices:', error);
    throw new Error('Impossible de mettre à jour la sélection de factures.', { cause: error });
  }
}

export async function convertQuoteToInvoiceRecord(uid: string, quoteId: number): Promise<Invoice> {
  try {
    const qRows = await db
      .select()
      .from(quotes)
      .where(and(eq(quotes.id, quoteId), eq(quotes.userUid, uid)));
    const q = qRows[0];
    if (!q) {
      throw new Error('Devis source introuvable.');
    }

    const created = await createInvoiceRecord(uid, {
      title: q.title,
      clientId: q.clientId,
      status: 'Envoyée',
      vatRate: Number(q.vatRate),
      validUntil: q.validUntil,
      createdAt: q.createdAt,
      totalHT: Number(q.totalHT),
      totalTTC: Number(q.totalTTC),
      depositPercent: Number(q.depositPercent),
      includePhotosInPdf: Boolean(q.includePhotosInPdf),
      lines: Array.isArray(q.lines) ? q.lines : [],
      photos: Array.isArray(q.photos) ? q.photos : [],
      clientSignature: q.clientSignature || '',
      clientSignedAt: q.clientSignedAt || '',
      quoteTemplate: q.quoteTemplate || 'classique',
      sourceQuoteId: q.id,
    });
    return created;
  } catch (error) {
    console.error('Failed to convert quote to invoice:', error);
    throw new Error('Impossible de convertir le devis en facture.', { cause: error });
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
      contactEmail: email || 'contact@zagaroli-plomberie.fr',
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
): Promise<{ success: boolean; message: string }> {
  try {
    const cleanCode = (codeInput || '').trim().toUpperCase();
    if (!cleanCode) {
      return { success: false, message: 'Veuillez entrer un code promo.' };
    }

    // Ensure user row exists before updating subscription status
    await db
      .insert(users)
      .values({
        uid,
        email,
        contactEmail: email || 'contact@zagaroli-plomberie.fr',
        subscriptionStatus: 'free',
        trialEndsAt: null,
      })
      .onConflictDoNothing({ target: users.uid });

    const devCode = (process.env.DEV_PROMO_CODE || '').trim().toUpperCase();
    const isVipDevCode =
      cleanCode === 'DEVIZY-BOSS-2026' ||
      cleanCode === 'DEVISY-BOSS-2026' ||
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
        return {
          success: false,
          message: `Erreur Supabase lors de l'activation : ${supaSync.error}`,
        };
      }

      return { success: true, message: 'Code VIP Développeur validé ! Accès illimité activé.' };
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

    return { success: true, message: 'Code promo validé ! 7 jours d’essai gratuit activés.' };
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
