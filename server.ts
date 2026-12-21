import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  applyPromoCode,
  batchUpdateQuoteStatus,
  confirmUserSubscription,
  createClientRecord,
  createDefaultServiceRecord,
  createQuoteRecord,
  deleteClientRecord,
  deleteDefaultServiceRecord,
  deleteQuoteRecord,
  ensureUserAndBootstrap,
  findOrCreateClientFromAI,
  TrialLimitReachedError,
  updateClientRecord,
  updateDefaultServiceRecord,
  updateQuoteRecord,
  updateSubscriptionByEmailOrUid,
  updateUserProfile,
  recordCancellationFeedback,
  getAllCancellationFeedbacks,
  getUserCancellationFeedback,
  deleteUserCancellationFeedback,
} from './src/db/queries.ts';
import { createPool } from './src/db/index.ts';
import { generateStructuredQuoteFromSpeech } from './src/lib/gemini.ts';
import {
  getTrialQuotaState,
  TRIAL_LIMIT_REACHED_MESSAGE,
} from './src/lib/trial.ts';
import type { QuoteStatus } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_STATUSES: QuoteStatus[] = ['Brouillon', 'Envoyé', 'Accepté'];

function parseStatus(value: unknown): QuoteStatus {
  return typeof value === 'string' && ALLOWED_STATUSES.includes(value as QuoteStatus)
    ? (value as QuoteStatus)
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

const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;
const SAFE_SIG_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/;

function generateShareToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

async function ensureShareTokenColumn() {
  try {
    const pool = createPool();
    await pool.query('ALTER TABLE quotes ADD COLUMN IF NOT EXISTS share_token text;');
    await pool.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS quotes_share_token_idx ON quotes (share_token) WHERE share_token IS NOT NULL;',
    );
  } catch (err: any) {
    console.warn('Non-blocking DDL schema migration warning (ensureShareTokenColumn):', err?.message || err);
  }
}

function mapPublicQuoteRow(row: any) {
  return {
    id: 0,
    number: row.number,
    title: row.title,
    clientId: row.client_id ?? null,
    status: row.status || 'Brouillon',
    vatRate: Number(row.vat_rate) || 0,
    validUntil: row.valid_until || '',
    createdAt: row.created_at || '',
    totalHT: Number(row.total_ht) || 0,
    totalTTC: Number(row.total_ttc) || 0,
    depositPercent: Number(row.deposit_percent) || 0,
    discountPercent: Number(row.discount_percent) || 0,
    paymentTerms: row.payment_terms || '',
    extraFee: Number(row.extra_fee) || 0,
    isSubcontracting: Boolean(row.is_subcontracting),
    includePhotosInPdf: Boolean(row.include_photos_in_pdf),
    lines: Array.isArray(row.lines) ? row.lines : [],
    photos: Array.isArray(row.photos) ? row.photos : [],
    clientSignature: row.client_signature || '',
    clientSignedAt: row.client_signed_at || '',
    quoteTemplate: row.quote_template || 'classique',
  };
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

  // Résilier l'abonnement avec enregistrement obligatoire du motif
  app.post('/api/subscription/cancel', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || '';
      const { reason, otherReason } = req.body || {};

      if (!reason || typeof reason !== 'string' || !reason.trim()) {
        res.status(400).json({ error: 'Le motif de résiliation est obligatoire.' });
        return;
      }

      // 1. Enregistrer le motif dans la base de données avant de confirmer la résiliation
      await recordCancellationFeedback({
        userUid: uid,
        userEmail: email,
        stripeSubscriptionId: '',
        reason: reason.trim(),
        comment: typeof otherReason === 'string' ? otherReason.trim() : '',
      });

      // 2. Déclencher la résiliation de l'abonnement
      const updated = await updateSubscriptionByEmailOrUid({ uid, status: 'inactive' });
      if (!updated) {
        res.status(400).json({ error: 'Abonnement introuvable pour ce compte.' });
        return;
      }

      const bootstrapData = await ensureUserAndBootstrap(uid, email);
      res.json({
        success: true,
        message: 'Résiliation prise en compte. Votre accès reste actif jusqu’à la fin de la période payée.',
        profile: bootstrapData.profile,
      });
    } catch (err: any) {
      console.error('POST /api/subscription/cancel error:', err);
      res.status(500).json({
        error: err?.message || 'Erreur lors de l’enregistrement du motif ou de la résiliation de l’abonnement.',
      });
    }
  });

  // Espace d'administration sécurisé pour consulter les motifs de résiliation
  app.get('/api/admin/cancellations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const email = (req.user?.email || '').toLowerCase();
      if (email !== 'ilannzaga@gmail.com') {
        res.status(403).json({ error: 'Accès non autorisé.' });
        return;
      }
      const feedbacks = await getAllCancellationFeedbacks();
      res.json({ feedbacks });
    } catch (err: any) {
      console.error('GET /api/admin/cancellations error:', err);
      res.status(500).json({ error: 'Erreur lors du chargement des motifs de résiliation.' });
    }
  });

  // Récupérer le commentaire/feedback de l'utilisateur connecté
  app.get('/api/user/feedback', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const feedback = await getUserCancellationFeedback(uid);
      res.json({ feedback });
    } catch (err: any) {
      console.error('GET /api/user/feedback error:', err);
      res.status(500).json({ error: err?.message || 'Erreur lors du chargement du commentaire.' });
    }
  });

  // Supprimer son propre commentaire de résiliation
  app.delete('/api/user/feedback', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      await deleteUserCancellationFeedback(uid);
      res.json({ ok: true });
    } catch (err: any) {
      console.error('DELETE /api/user/feedback error:', err);
      res.status(500).json({ error: err?.message || 'Erreur lors de la suppression du commentaire.' });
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
      const created = await createDefaultServiceRecord(uid, {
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
      const updated = await updateDefaultServiceRecord(uid, id, {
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
      await deleteDefaultServiceRecord(uid, id);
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
      const discountPct = Math.min(100, Math.max(0, Number(body.discountPercent) || 0));
      const discountAmt = totalHT * (discountPct / 100);
      const extraFee = Math.max(0, Number(body.extraFee) || 0);
      const netHT = Math.max(0, totalHT - discountAmt + extraFee);
      const effectiveVat = Boolean(body.isSubcontracting) ? 0 : vatRate;
      const totalTTC =
        lines.length > 0
          ? Number((netHT * (1 + effectiveVat / 100)).toFixed(2))
          : Number(body.totalTTC) || Number((netHT * (1 + effectiveVat / 100)).toFixed(2));

      const created = await createQuoteRecord(uid, {
        title: String(body.title || 'Nouveau devis'),
        clientId: body.clientId ? Number(body.clientId) : null,
        status: parseStatus(body.status),
        vatRate: effectiveVat,
        validUntil: String(body.validUntil || getValidUntilISO()),
        createdAt: String(body.createdAt || getTodayISO()),
        totalHT: Number(netHT.toFixed(2)),
        totalTTC,
        depositPercent:
          body.depositPercent !== undefined && body.depositPercent !== ''
            ? Number(body.depositPercent)
            : 30,
        discountPercent: discountPct,
        paymentTerms: typeof body.paymentTerms === 'string' ? body.paymentTerms : '',
        extraFee,
        isSubcontracting: Boolean(body.isSubcontracting),
        includePhotosInPdf: Boolean(body.includePhotosInPdf),
        lines,
        photos,
        clientSignature: typeof body.clientSignature === 'string' ? body.clientSignature : '',
        clientSignedAt: typeof body.clientSignedAt === 'string' ? body.clientSignedAt : '',
        quoteTemplate: body.quoteTemplate,
        clientRequestId: typeof body.clientRequestId === 'string' ? body.clientRequestId : undefined,
      });
      res.status(201).json(created);
    } catch (err: any) {
      if (err instanceof TrialLimitReachedError) {
        res.status(403).json({
          error: err.message,
          code: err.code,
          freeQuotesUsed: err.used,
          freeQuotesLimit: err.limit,
        });
        return;
      }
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

  // Créer ou récupérer le lien unique sécurisé de signature client
  app.post('/api/quotes/:id/share-link', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = parseInt(req.params.id, 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }

      await ensureShareTokenColumn();
      const pool = createPool();
      const existing = await pool.query(
        'SELECT id, share_token FROM quotes WHERE id = $1 AND user_uid = $2 LIMIT 1',
        [id, uid],
      );
      const row = existing.rows[0];
      if (!row) {
        res.status(404).json({ error: 'Devis introuvable ou non autorisé.' });
        return;
      }

      if (typeof row.share_token === 'string' && SHARE_TOKEN_RE.test(row.share_token)) {
        res.json({ shareToken: row.share_token });
        return;
      }

      const shareToken = generateShareToken();
      await pool.query(
        'UPDATE quotes SET share_token = $1 WHERE id = $2 AND user_uid = $3',
        [shareToken, id, uid],
      );
      res.json({ shareToken });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors de la création du lien.' });
    }
  });

  // Consultation publique et signature client par jeton aléatoire
  app.get('/api/public/quotes', async (req, res) => {
    try {
      const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
      if (!SHARE_TOKEN_RE.test(token)) {
        res.status(400).json({ error: 'Lien de devis invalide.' });
        return;
      }

      await ensureShareTokenColumn();
      const pool = createPool();
      const qRes = await pool.query('SELECT * FROM quotes WHERE share_token = $1 LIMIT 1', [token]);
      const row = qRes.rows[0];
      if (!row) {
        res.status(404).json({ error: 'Lien de devis introuvable ou expiré.' });
        return;
      }

      const [userRes, clientRes] = await Promise.all([
        pool.query(
          'SELECT company_name, initials, siret, address, phone, contact_email, signature_data_url, logo_data_url FROM users WHERE uid = $1 LIMIT 1',
          [row.user_uid],
        ),
        row.client_id
          ? pool.query(
              'SELECT id, name, phone, email, address FROM clients WHERE id = $1 AND user_uid = $2 LIMIT 1',
              [row.client_id, row.user_uid],
            )
          : Promise.resolve({ rows: [] as any[] }),
      ]);

      const u = userRes.rows[0] || {};
      const c = clientRes.rows[0] || null;

      res.json({
        quote: mapPublicQuoteRow(row),
        profile: {
          companyName: u.company_name || '',
          initials: u.initials || '',
          siret: u.siret || '',
          address: u.address || '',
          phone: u.phone || '',
          email: u.contact_email || '',
          signatureDataUrl: u.signature_data_url || '',
          logoDataUrl: u.logo_data_url || '',
        },
        client: c
          ? {
              id: c.id,
              name: c.name,
              phone: c.phone || '',
              email: c.email || '',
              address: c.address || '',
            }
          : null,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors du chargement du devis.' });
    }
  });

  app.post('/api/public/quotes/sign', async (req, res) => {
    try {
      const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
      const sig = typeof req.body?.signatureDataUrl === 'string' ? req.body.signatureDataUrl.trim() : '';

      if (!SHARE_TOKEN_RE.test(token)) {
        res.status(400).json({ error: 'Lien de signature invalide.' });
        return;
      }
      if (!sig || sig.length > 2_500_000 || !SAFE_SIG_RE.test(sig)) {
        res.status(400).json({ error: 'Signature invalide ou vide.' });
        return;
      }

      await ensureShareTokenColumn();
      const pool = createPool();
      const qRes = await pool.query('SELECT * FROM quotes WHERE share_token = $1 LIMIT 1', [token]);
      const row = qRes.rows[0];
      if (!row) {
        res.status(404).json({ error: 'Lien de devis introuvable ou expiré.' });
        return;
      }
      if (row.client_signature && row.status === 'Accepté') {
        res.status(409).json({ error: 'Ce devis a déjà été accepté et signé.' });
        return;
      }

      const todayISO = getTodayISO();
      const upd = await pool.query(
        'UPDATE quotes SET client_signature = $1, client_signed_at = $2, status = $3 WHERE share_token = $4 RETURNING *',
        [sig, todayISO, 'Accepté', token],
      );

      res.json({ quote: mapPublicQuoteRow(upd.rows[0]) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Erreur lors de l'enregistrement de la signature." });
    }
  });



  // Génération IA Gemini d'un devis structuré en JSON depuis la dictée vocale / texte
  app.post('/api/generate-quote', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || '';
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

      if (!text || text.length < 3) {
        res.status(400).json({ error: 'Veuillez dicter ou saisir la description du projet.' });
        return;
      }

      const bootstrap = await ensureUserAndBootstrap(uid, email);
      const quota = getTrialQuotaState(bootstrap.profile, bootstrap.quotes.length);
      if (!quota.canCreateQuote) {
        res.status(403).json({
          error: TRIAL_LIMIT_REACHED_MESSAGE,
          code: 'TRIAL_LIMIT_REACHED',
          freeQuotesUsed: quota.used,
          freeQuotesLimit: quota.limit,
        });
        return;
      }

      const aiResult = await generateStructuredQuoteFromSpeech({
        text,
        profile: bootstrap.profile,
        defaultServices: bootstrap.defaultServices,
        existingClients: bootstrap.clients,
      });

      const { client: resolvedClient, created: clientCreated } =
        aiResult.client?.nom ? await findOrCreateClientFromAI(uid, aiResult.client) : { client: null, created: false };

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

      res.json({
        title: aiResult.objet,
        clientId: resolvedClient ? resolvedClient.id : null,
        vatRate: aiResult.tva,
        depositPercent: aiResult.acomptePourcent,
        lines,
        totalHT,
        totalTTC,
        client: resolvedClient,
        clientCreated,
      });
    } catch (err: any) {
      console.error('POST /api/generate-quote error:', err);
      const message = String(err?.message || err || '').toLowerCase();
      const status = Number(err?.status || err?.statusCode || err?.code || 0);
      const isTemp =
        status === 503 ||
        status === 429 ||
        message.includes('503') ||
        message.includes('unavailable') ||
        message.includes('high demand') ||
        message.includes('overloaded') ||
        message.includes('try again later');

      const errorMsg = isTemp
        ? "Le service de dictée est temporairement indisponible. Votre dictée a été conservée. Réessayez dans quelques instants."
        : (err?.message || "Erreur lors de l'analyse par l'IA Gemini.");

      res.status(isTemp ? 503 : 500).json({ error: errorMsg, code: isTemp ? 'AI_UNAVAILABLE' : undefined });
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
