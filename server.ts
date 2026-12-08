import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  applyPromoCode,
  batchUpdateInvoiceStatus,
  batchUpdateQuoteStatus,
  confirmUserSubscription,
  convertQuoteToInvoiceRecord,
  createClientRecord,
  createDefaultService,
  createInvoiceRecord,
  createQuoteRecord,
  deleteClientRecord,
  deleteDefaultService,
  deleteInvoiceRecord,
  deleteQuoteRecord,
  ensureUserAndBootstrap,
  findOrCreateClientFromAI,
  updateClientRecord,
  updateDefaultService,
  updateInvoiceRecord,
  updateQuoteRecord,
  updateSubscriptionByEmailOrUid,
  updateUserProfile,
} from './src/db/queries.ts';
import { generateStructuredQuoteFromSpeech } from './src/lib/gemini.ts';
import type { InvoiceStatus, QuoteStatus } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_STATUSES: QuoteStatus[] = ['Brouillon', 'Envoyé', 'Accepté'];
const ALLOWED_INVOICE_STATUSES: InvoiceStatus[] = ['Brouillon', 'Envoyée', 'Payée', 'En retard'];

function parseStatus(value: unknown): QuoteStatus {
  return typeof value === 'string' && ALLOWED_STATUSES.includes(value as QuoteStatus)
    ? (value as QuoteStatus)
    : 'Brouillon';
}

function parseInvoiceStatus(value: unknown): InvoiceStatus {
  return typeof value === 'string' && ALLOWED_INVOICE_STATUSES.includes(value as InvoiceStatus)
    ? (value as InvoiceStatus)
    : 'Brouillon';
}

function parseVatRate(value: unknown): number {
  if (value === '' || value === null || value === undefined) return 10;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 10;
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getValidUntilISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function verifyStripeSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const parts = signatureHeader.split(',');
  let timestamp = '';
  const signatures: string[] = [];

  for (const part of parts) {
    const [key, value] = part.split('=');
    if (key === 't' && value) timestamp = value;
    if (key === 'v1' && value) signatures.push(value);
  }

  if (!timestamp || signatures.length === 0) return false;
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  return signatures.some((sig) => {
    const sigBuf = Buffer.from(sig, 'utf8');
    return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
  });
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Webhook Stripe (doit lire le corps brut AVANT express.json pour vérifier la signature)
  app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json' }),
    async (req, res) => {
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
      if (!webhookSecret) {
        console.error('STRIPE_WEBHOOK_SECRET is not configured');
        res.status(503).json({ error: 'Webhook Stripe non configuré sur le serveur.' });
        return;
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      const sigHeader = req.headers['stripe-signature'];
      const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;

      if (!verifyStripeSignature(rawBody, signature, webhookSecret)) {
        res.status(400).json({ error: 'Signature Stripe invalide.' });
        return;
      }

      try {
        const event = JSON.parse(rawBody.toString('utf8'));
        const eventType = String(event?.type || '');
        const obj = event?.data?.object || {};

        if (
          eventType === 'checkout.session.completed' ||
          eventType === 'invoice.paid' ||
          eventType === 'customer.subscription.created' ||
          eventType === 'customer.subscription.updated'
        ) {
          const status = obj?.status;
          const isActiveEvent =
            eventType === 'checkout.session.completed' ||
            eventType === 'invoice.paid' ||
            status === 'active' ||
            status === 'trialing';

          if (isActiveEvent) {
            const clientRefUid =
              typeof obj?.client_reference_id === 'string'
                ? obj.client_reference_id
                : typeof obj?.metadata?.user_id === 'string'
                ? obj.metadata.user_id
                : null;
            const customerEmail =
              typeof obj?.customer_details?.email === 'string'
                ? obj.customer_details.email
                : typeof obj?.customer_email === 'string'
                ? obj.customer_email
                : null;

            await updateSubscriptionByEmailOrUid({
              uid: clientRefUid,
              email: customerEmail,
              status: 'active',
            });
          }
        } else if (eventType === 'customer.subscription.deleted') {
          const clientRefUid =
            typeof obj?.metadata?.user_id === 'string' ? obj.metadata.user_id : null;
          const customerEmail =
            typeof obj?.customer_email === 'string' ? obj.customer_email : null;
          await updateSubscriptionByEmailOrUid({
            uid: clientRefUid,
            email: customerEmail,
            status: 'inactive',
          });
        }

        res.json({ received: true });
      } catch (err: any) {
        console.error('POST /api/webhooks/stripe error:', err);
        res.status(400).json({ error: 'Payload Stripe invalide.' });
      }
    },
  );

  app.use(express.json({ limit: '15mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Confirmer l'abonnement après retour de paiement (?payment=success)
  app.post('/api/subscription/confirm', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || '';
      const result = await confirmUserSubscription(uid, email);
      res.json(result);
    } catch (err: any) {
      console.error('POST /api/subscription/confirm error:', err);
      res.status(500).json({
        error: err?.message || "Impossible de confirmer l'abonnement pour le moment.",
      });
    }
  });

  // Valider un code promo / essai gratuit
  app.post('/api/promo/apply', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || '';
      const { code } = req.body || {};
      const result = await applyPromoCode(uid, code, email);
      if (!result.success) {
        res.status(400).json({ error: result.message });
        return;
      }
      res.json(result);
    } catch (err: any) {
      console.error('POST /api/promo/apply unhandled error:', err);
      res.status(500).json({ error: err?.message || 'Erreur lors de la validation du code promo.' });
    }
  });

  // Bootstrap complet de l'utilisateur authentifié
  app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || '';
      const data = await ensureUserAndBootstrap(uid, email);
      res.json(data);
    } catch (err: any) {
      console.error('GET /api/bootstrap unhandled error:', err);
      res.status(500).json({ error: err?.message || 'Erreur serveur lors du chargement.' });
    }
  });

  // Mise à jour du profil entreprise
  app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const authEmail = req.user!.email || '';
      const body = req.body || {};
      const updated = await updateUserProfile(
        uid,
        {
          companyName: String(body.companyName || ''),
          initials: String(body.initials || ''),
          siret: String(body.siret || ''),
          address: String(body.address || ''),
          phone: String(body.phone || ''),
          email: String(body.email || ''),
          defaultVat: parseVatRate(body.defaultVat),
          hourlyRate: Number(body.hourlyRate),
          travelFee: Number(body.travelFee),
          defaultDeposit: Number(body.defaultDeposit),
          signatureDataUrl: typeof body.signatureDataUrl === 'string' ? body.signatureDataUrl : '',
          logoDataUrl: typeof body.logoDataUrl === 'string' ? body.logoDataUrl : '',
          profileConfigured: Boolean(body.profileConfigured),
          theme: body.theme === 'light' ? 'light' : 'dark',
        },
        authEmail,
      );
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur mise à jour profil.' });
    }
  });

  // CRUD Tarifs / Prestations par défaut
  app.post('/api/services', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const { designation, unit, unitPrice } = req.body || {};
      if (!designation || typeof designation !== 'string' || !designation.trim()) {
        res.status(400).json({ error: 'La désignation est obligatoire.' });
        return;
      }
      const created = await createDefaultService(uid, {
        designation,
        unit: typeof unit === 'string' ? unit : 'u',
        unitPrice: Number(unitPrice) || 0,
      });
      res.status(201).json(created);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur création prestation.' });
    }
  });

  app.put('/api/services/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = parseInt(req.params.id, 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const { designation, unit, unitPrice } = req.body || {};
      if (!designation || typeof designation !== 'string' || !designation.trim()) {
        res.status(400).json({ error: 'La désignation est obligatoire.' });
        return;
      }
      const updated = await updateDefaultService(uid, id, {
        designation,
        unit: typeof unit === 'string' ? unit : 'u',
        unitPrice: Number(unitPrice) || 0,
      });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur modification prestation.' });
    }
  });

  app.delete('/api/services/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = parseInt(req.params.id, 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      await deleteDefaultService(uid, id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur suppression prestation.' });
    }
  });

  // CRUD Clients
  app.post('/api/clients', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const { name, phone, email, address } = req.body || {};
      if (!name || typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ error: 'Le nom du client est obligatoire.' });
        return;
      }
      const created = await createClientRecord(uid, {
        name,
        phone: String(phone || ''),
        email: String(email || ''),
        address: String(address || ''),
      });
      res.status(201).json(created);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur création client.' });
    }
  });

  app.put('/api/clients/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = parseInt(req.params.id, 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const { name, phone, email, address } = req.body || {};
      if (!name || typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ error: 'Le nom du client est obligatoire.' });
        return;
      }
      const updated = await updateClientRecord(uid, id, {
        name,
        phone: String(phone || ''),
        email: String(email || ''),
        address: String(address || ''),
      });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur modification client.' });
    }
  });

  app.delete('/api/clients/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = parseInt(req.params.id, 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      await deleteClientRecord(uid, id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur suppression client.' });
    }
  });

  // CRUD Devis
  app.post('/api/quotes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const body = req.body || {};
      const lines = Array.isArray(body.lines) ? body.lines : [];
      const photos = Array.isArray(body.photos) ? body.photos : [];
      const vatRate = parseVatRate(body.vatRate);

      let totalHT = Number(body.totalHT) || 0;
      if (lines.length > 0) {
        totalHT = Number(
          lines
            .reduce(
              (acc: number, l: any) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0),
              0,
            )
            .toFixed(2),
        );
      }
      const totalTTC =
        lines.length > 0
          ? Number((totalHT * (1 + vatRate / 100)).toFixed(2))
          : Number(body.totalTTC) || Number((totalHT * (1 + vatRate / 100)).toFixed(2));

      const created = await createQuoteRecord(uid, {
        title: String(body.title || 'Nouveau devis'),
        clientId: body.clientId ? Number(body.clientId) : null,
        status: parseStatus(body.status),
        vatRate,
        validUntil: String(body.validUntil || getValidUntilISO()),
        createdAt: String(body.createdAt || getTodayISO()),
        totalHT,
        totalTTC,
        depositPercent:
          body.depositPercent !== undefined && body.depositPercent !== ''
            ? Number(body.depositPercent)
            : 30,
        includePhotosInPdf: Boolean(body.includePhotosInPdf),
        lines,
        photos,
        clientSignature: typeof body.clientSignature === 'string' ? body.clientSignature : '',
        clientSignedAt: typeof body.clientSignedAt === 'string' ? body.clientSignedAt : '',
        quoteTemplate: body.quoteTemplate,
      });
      res.status(201).json(created);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur création devis.' });
    }
  });

  app.put('/api/quotes/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = parseInt(req.params.id, 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const body = req.body || {};
      const lines = Array.isArray(body.lines) ? body.lines : [];
      const photos = Array.isArray(body.photos) ? body.photos : [];
      const vatRate = parseVatRate(body.vatRate);

      let totalHT = Number(body.totalHT) || 0;
      if (lines.length > 0) {
        totalHT = Number(
          lines
            .reduce(
              (acc: number, l: any) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0),
              0,
            )
            .toFixed(2),
        );
      }
      const totalTTC =
        lines.length > 0
          ? Number((totalHT * (1 + vatRate / 100)).toFixed(2))
          : Number(body.totalTTC) || Number((totalHT * (1 + vatRate / 100)).toFixed(2));

      const updated = await updateQuoteRecord(uid, id, {
        title: String(body.title || 'Nouveau devis'),
        clientId: body.clientId ? Number(body.clientId) : null,
        status: parseStatus(body.status),
        vatRate,
        validUntil: String(body.validUntil || getValidUntilISO()),
        createdAt: body.createdAt ? String(body.createdAt) : undefined,
        totalHT,
        totalTTC,
        depositPercent:
          body.depositPercent !== undefined && body.depositPercent !== ''
            ? Number(body.depositPercent)
            : 30,
        includePhotosInPdf: Boolean(body.includePhotosInPdf),
        lines,
        photos,
        clientSignature: typeof body.clientSignature === 'string' ? body.clientSignature : '',
        clientSignedAt: typeof body.clientSignedAt === 'string' ? body.clientSignedAt : '',
        quoteTemplate: body.quoteTemplate,
      });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur mise à jour devis.' });
    }
  });

  app.delete('/api/quotes/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = parseInt(req.params.id, 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      await deleteQuoteRecord(uid, id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur suppression devis.' });
    }
  });

  // Mise à jour par lot du statut de plusieurs devis sélectionnés
  app.post('/api/quotes/batch-status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids.map((n: unknown) => Number(n)).filter((n: number) => Number.isInteger(n))
        : [];
      const status = parseStatus(req.body?.status);
      const updated = await batchUpdateQuoteStatus(uid, ids, status);
      res.json({ quotes: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur mise à jour par lot.' });
    }
  });

  // CRUD Factures
  app.post('/api/invoices', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const body = req.body || {};
      const lines = Array.isArray(body.lines) ? body.lines : [];
      const photos = Array.isArray(body.photos) ? body.photos : [];
      const vatRate = parseVatRate(body.vatRate);

      let totalHT = Number(body.totalHT) || 0;
      if (lines.length > 0) {
        totalHT = Number(
          lines
            .reduce(
              (acc: number, l: any) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0),
              0,
            )
            .toFixed(2),
        );
      }
      const totalTTC =
        lines.length > 0
          ? Number((totalHT * (1 + vatRate / 100)).toFixed(2))
          : Number(body.totalTTC) || Number((totalHT * (1 + vatRate / 100)).toFixed(2));

      const created = await createInvoiceRecord(uid, {
        title: String(body.title || 'Facture de travaux'),
        clientId: body.clientId ? Number(body.clientId) : null,
        status: parseInvoiceStatus(body.status),
        vatRate,
        validUntil: String(body.validUntil || getValidUntilISO()),
        createdAt: String(body.createdAt || getTodayISO()),
        totalHT,
        totalTTC,
        depositPercent:
          body.depositPercent !== undefined && body.depositPercent !== ''
            ? Number(body.depositPercent)
            : 30,
        includePhotosInPdf: Boolean(body.includePhotosInPdf),
        lines,
        photos,
        clientSignature: typeof body.clientSignature === 'string' ? body.clientSignature : '',
        clientSignedAt: typeof body.clientSignedAt === 'string' ? body.clientSignedAt : '',
        quoteTemplate: body.quoteTemplate,
        sourceQuoteId: body.sourceQuoteId ? Number(body.sourceQuoteId) : null,
      });
      res.status(201).json(created);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur création facture.' });
    }
  });

  app.put('/api/invoices/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = parseInt(req.params.id, 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const body = req.body || {};
      const lines = Array.isArray(body.lines) ? body.lines : [];
      const photos = Array.isArray(body.photos) ? body.photos : [];
      const vatRate = parseVatRate(body.vatRate);

      let totalHT = Number(body.totalHT) || 0;
      if (lines.length > 0) {
        totalHT = Number(
          lines
            .reduce(
              (acc: number, l: any) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0),
              0,
            )
            .toFixed(2),
        );
      }
      const totalTTC =
        lines.length > 0
          ? Number((totalHT * (1 + vatRate / 100)).toFixed(2))
          : Number(body.totalTTC) || Number((totalHT * (1 + vatRate / 100)).toFixed(2));

      const updated = await updateInvoiceRecord(uid, id, {
        title: String(body.title || 'Facture de travaux'),
        clientId: body.clientId ? Number(body.clientId) : null,
        status: parseInvoiceStatus(body.status),
        vatRate,
        validUntil: String(body.validUntil || getValidUntilISO()),
        createdAt: body.createdAt ? String(body.createdAt) : undefined,
        totalHT,
        totalTTC,
        depositPercent:
          body.depositPercent !== undefined && body.depositPercent !== ''
            ? Number(body.depositPercent)
            : 30,
        includePhotosInPdf: Boolean(body.includePhotosInPdf),
        lines,
        photos,
        clientSignature: typeof body.clientSignature === 'string' ? body.clientSignature : '',
        clientSignedAt: typeof body.clientSignedAt === 'string' ? body.clientSignedAt : '',
        quoteTemplate: body.quoteTemplate,
      });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur mise à jour facture.' });
    }
  });

  app.delete('/api/invoices/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = parseInt(req.params.id, 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      await deleteInvoiceRecord(uid, id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur suppression facture.' });
    }
  });

  app.post('/api/invoices/batch-status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids.map((n: unknown) => Number(n)).filter((n: number) => Number.isInteger(n))
        : [];
      const status = parseInvoiceStatus(req.body?.status);
      const updated = await batchUpdateInvoiceStatus(uid, ids, status);
      res.json({ invoices: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur mise à jour par lot.' });
    }
  });

  app.post('/api/quotes/:id/convert-to-invoice', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = parseInt(req.params.id, 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Identifiant devis invalide.' });
        return;
      }
      const invoice = await convertQuoteToInvoiceRecord(uid, id);
      res.status(201).json(invoice);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors de la conversion en facture.' });
    }
  });

  // Génération IA Gemini d'un devis structuré en JSON depuis la dictée vocale / texte
  app.post('/api/generate-quote', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || '';
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

      if (!text || text.length < 3) {
        res.status(400).json({ error: 'Veuillez dicter ou saisir la description du chantier.' });
        return;
      }

      const bootstrap = await ensureUserAndBootstrap(uid, email);

      const aiResult = await generateStructuredQuoteFromSpeech({
        text,
        profile: bootstrap.profile,
        defaultServices: bootstrap.defaultServices,
        existingClients: bootstrap.clients,
      });

      const { client: resolvedClient, created: clientCreated } =
        await findOrCreateClientFromAI(uid, aiResult.client);

      const lines = aiResult.lignes.map((l) => ({
        designation: l.designation,
        qty: l.quantite,
        unit: l.unite || 'u',
        unitPrice: l.prixUnitaireHT,
      }));

      const totalHT = Number(
        lines.reduce((acc, l) => acc + l.qty * l.unitPrice, 0).toFixed(2),
      );
      const totalTTC = Number((totalHT * (1 + aiResult.tva / 100)).toFixed(2));

      const createdQuote = await createQuoteRecord(uid, {
        title: aiResult.objet,
        clientId: resolvedClient ? resolvedClient.id : null,
        status: 'Brouillon',
        vatRate: aiResult.tva,
        validUntil: getValidUntilISO(),
        createdAt: getTodayISO(),
        totalHT,
        totalTTC,
        depositPercent: aiResult.acomptePourcent,
        includePhotosInPdf: false,
        lines,
        photos: [],
      });

      res.status(201).json({
        quote: createdQuote,
        client: resolvedClient,
        clientCreated,
      });
    } catch (err: any) {
      console.error('POST /api/generate-quote error:', err);
      const msg = err?.message || "Erreur lors de l'analyse par l'IA Gemini.";
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
