import {
  FREE_TRIAL_QUOTE_LIMIT,
  TRIAL_LIMIT_REACHED_MESSAGE,
  hasActiveSubscription,
} from './src/lib/trial.ts';

interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  STRIPE_WEBHOOK_SECRET: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  GEMINI_API_KEY: string;
}

async function verifyStripeSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): Promise<boolean> {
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

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signedPayload = `${timestamp}.${rawBody}`;
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(signedPayload));
  const expectedHex = Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return signatures.some((sig) => sig === expectedHex);
}

async function updateSupabaseSubscription(
  env: Env,
  params: { uid: string | null; email: string | null; status: 'active' | 'inactive' },
) {
  const { uid, email, status } = params;
  if (!uid && !email) return;

  const filter = uid
    ? `uid=eq.${encodeURIComponent(uid)}`
    : `contact_email=eq.${encodeURIComponent(email!)}`;

  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/users?${filter}`, {
    method: 'PATCH',
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ subscription_status: status }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase error ${res.status}: ${text}`);
  }
}

async function getAuthenticatedUser(request: Request, env: Env) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.replace('Bearer ', '').trim();
  const userRes = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!userRes.ok) return null;
  return (await userRes.json()) as { id: string; email?: string };
}

async function supabaseRest(env: Env, path: string, options: RequestInit = {}) {
  const url = `${env.SUPABASE_URL}/rest/v1/${path}`;
  return fetch(url, {
    ...options,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
}

async function allocateQuoteNumber(env: Env, uid: string): Promise<string> {
  const res = await supabaseRest(env, `users?uid=eq.${encodeURIComponent(uid)}&select=next_quote_seq`);
  const rows = res.ok ? ((await res.json()) as any[]) : [];
  const seq = rows[0]?.next_quote_seq ?? 1;

  await supabaseRest(env, `users?uid=eq.${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: JSON.stringify({ next_quote_seq: seq + 1 }),
  });

  const year = new Date().getFullYear();
  return `DEV-${year}-${String(seq).padStart(3, '0')}`;
}

const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;
const SAFE_SIGNATURE_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/;

function generateShareToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function toQuote(row: any) {
  return {
    id: row.id,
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
    shareToken: typeof row.share_token === 'string' ? row.share_token : '',
  };
}

function toPublicQuote(row: any) {
  const q = toQuote(row);
  return {
    ...q,
    id: 0,
    shareToken: '',
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // 1. Route Webhook Stripe
    if (url.pathname === '/api/webhooks/stripe' && request.method === 'POST') {
      if (!env.STRIPE_WEBHOOK_SECRET || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
        return new Response(JSON.stringify({ error: 'Variables manquantes sur Cloudflare' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const rawBody = await request.text();
      const sigHeader = request.headers.get('stripe-signature');
      const isValid = await verifyStripeSignature(rawBody, sigHeader, env.STRIPE_WEBHOOK_SECRET);

      if (!isValid) {
        return new Response(JSON.stringify({ error: 'Signature Stripe invalide' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      try {
        const event = JSON.parse(rawBody);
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

            await updateSupabaseSubscription(env, {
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

          await updateSupabaseSubscription(env, {
            uid: clientRefUid,
            email: customerEmail,
            status: 'inactive',
          });
        }

        return new Response(JSON.stringify({ received: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ error: err?.message || 'Payload invalide' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // 1b. Routes publiques consultation / signature client par jeton aléatoire
    if (url.pathname === '/api/public/quotes' && request.method === 'GET') {
      try {
        if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
          return new Response(JSON.stringify({ error: 'Configuration serveur manquante.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const token = (url.searchParams.get('token') || '').trim();
        if (!SHARE_TOKEN_RE.test(token)) {
          return new Response(JSON.stringify({ error: 'Lien de devis invalide.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          });
        }

        const qRes = await supabaseRest(
          env,
          `quotes?share_token=eq.${encodeURIComponent(token)}&select=*`,
        );
        if (!qRes.ok) {
          const errText = await qRes.text();
          if (errText.includes('share_token')) {
            return new Response(
              JSON.stringify({
                error:
                  'La colonne share_token est manquante dans Supabase. Exécutez la migration SQL puis réessayez.',
              }),
              { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
            );
          }
          return new Response(JSON.stringify({ error: 'Erreur lors du chargement du devis.' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          });
        }

        const qRows = (await qRes.json()) as any[];
        const row = qRows[0];
        if (!row) {
          return new Response(JSON.stringify({ error: 'Lien de devis introuvable ou expiré.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          });
        }

        const [userRes, clientRes] = await Promise.all([
          supabaseRest(
            env,
            `users?uid=eq.${encodeURIComponent(row.user_uid)}&select=company_name,initials,siret,address,phone,contact_email,signature_data_url,logo_data_url,default_quote_template`,
          ),
          row.client_id
            ? supabaseRest(
                env,
                `clients?id=eq.${Number(row.client_id)}&user_uid=eq.${encodeURIComponent(row.user_uid)}&select=id,name,phone,email,address`,
              )
            : Promise.resolve(null),
        ]);

        const userRows = userRes.ok ? ((await userRes.json()) as any[]) : [];
        const u = userRows[0] || {};
        const clientRows =
          clientRes && clientRes.ok ? ((await clientRes.json()) as any[]) : [];
        const c = clientRows[0] || null;

        return new Response(
          JSON.stringify({
            quote: toPublicQuote(row),
            profile: {
              companyName: u.company_name || '',
              initials: u.initials || '',
              siret: u.siret || '',
              address: u.address || '',
              phone: u.phone || '',
              email: u.contact_email || '',
              signatureDataUrl: u.signature_data_url || '',
              logoDataUrl: u.logo_data_url || '',
              defaultQuoteTemplate: u.default_quote_template || 'classique',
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
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          },
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ error: err?.message || 'Erreur lors du chargement du devis.' }),
          {
            status: 500,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          },
        );
      }
    }

    if (url.pathname === '/api/public/quotes/sign' && request.method === 'POST') {
      try {
        if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
          return new Response(JSON.stringify({ error: 'Configuration serveur manquante.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        const body = (await request.json()) as any;
        const token = typeof body?.token === 'string' ? body.token.trim() : '';
        const sig =
          typeof body?.signatureDataUrl === 'string' ? body.signatureDataUrl.trim() : '';

        if (!SHARE_TOKEN_RE.test(token)) {
          return new Response(JSON.stringify({ error: 'Lien de signature invalide.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (!sig || sig.length > 2_500_000 || !SAFE_SIGNATURE_DATA_URL_RE.test(sig)) {
          return new Response(JSON.stringify({ error: 'Signature invalide ou vide.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        const qRes = await supabaseRest(
          env,
          `quotes?share_token=eq.${encodeURIComponent(token)}&select=*`,
        );
        const qRows = qRes.ok ? ((await qRes.json()) as any[]) : [];
        const row = qRows[0];
        if (!row) {
          return new Response(JSON.stringify({ error: 'Lien de devis introuvable ou expiré.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        if (row.client_signature && row.status === 'Accepté') {
          return new Response(
            JSON.stringify({ error: 'Ce devis a déjà été accepté et signé.' }),
            {
              status: 409,
              headers: { 'Content-Type': 'application/json' },
            },
          );
        }

        const todayISO = new Date().toISOString().split('T')[0];
        const patchRes = await supabaseRest(
          env,
          `quotes?share_token=eq.${encodeURIComponent(token)}`,
          {
            method: 'PATCH',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({
              client_signature: sig,
              client_signed_at: todayISO,
              status: 'Accepté',
            }),
          },
        );

        if (!patchRes.ok) {
          const errText = await patchRes.text();
          return new Response(
            JSON.stringify({ error: `Impossible d'enregistrer la signature: ${errText}` }),
            {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            },
          );
        }

        const updatedRows = (await patchRes.json()) as any[];
        if (!updatedRows[0]) {
          return new Response(JSON.stringify({ error: 'Devis introuvable.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        return new Response(JSON.stringify({ quote: toPublicQuote(updatedRows[0]) }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      } catch (err: any) {
        return new Response(
          JSON.stringify({ error: err?.message || "Erreur lors de l'enregistrement de la signature." }),
          {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }
    }

    // AUTHENTICATED API ROUTES
    if (url.pathname.startsWith('/api/')) {
      const supaUser = await getAuthenticatedUser(request, env);
      if (!supaUser) {
        return new Response(JSON.stringify({ error: 'Non authentifié ou session invalide.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const uid = supaUser.id;
      const email = supaUser.email || '';

      // Bootstrap
      if (url.pathname === '/api/bootstrap' && request.method === 'GET') {
        try {
          const userRes = await supabaseRest(env, `users?uid=eq.${encodeURIComponent(uid)}&select=*`);
          const rows = userRes.ok ? ((await userRes.json()) as any[]) : [];
          let u = rows[0];

          if (!u) {
            await supabaseRest(env, 'users', {
              method: 'POST',
              headers: { Prefer: 'return=minimal' },
              body: JSON.stringify({
                uid,
                email,
                contact_email: email,
                subscription_status: 'free',
              }),
            });
            const freshUserRes = await supabaseRest(env, `users?uid=eq.${encodeURIComponent(uid)}&select=*`);
            const freshRows = freshUserRes.ok ? ((await freshUserRes.json()) as any[]) : [];
            u = freshRows[0];
          }

          const [clientsRes, servicesRes, quotesRes] = await Promise.all([
            supabaseRest(env, `clients?user_uid=eq.${encodeURIComponent(uid)}&order=id.desc`),
            supabaseRest(env, `default_services?user_uid=eq.${encodeURIComponent(uid)}&order=id.desc`),
            supabaseRest(env, `quotes?user_uid=eq.${encodeURIComponent(uid)}&order=id.desc`),
          ]);

          const clients = clientsRes.ok ? await clientsRes.json() : [];
          const defaultServices = servicesRes.ok ? await servicesRes.json() : [];
          const quoteRows = quotesRes.ok ? ((await quotesRes.json()) as any[]) : [];
          const quotes = quoteRows.map(toQuote);
          const freeQuotesUsed =
            u && u.free_quotes_used !== undefined && u.free_quotes_used !== null
              ? Math.max(0, Number(u.free_quotes_used) || 0)
              : quoteRows.length;

          const profile = u
            ? {
                companyName: u.company_name || '',
                initials: u.initials || '',
                siret: u.siret || '',
                address: u.address || '',
                phone: u.phone || '',
                email: u.contact_email || email,
                defaultVat: Number(u.default_vat ?? 10),
                hourlyRate: Number(u.hourly_rate ?? 65),
                travelFee: Number(u.travel_fee ?? 50),
                defaultDeposit: Number(u.default_deposit ?? 30),
                signatureDataUrl: u.signature_data_url || '',
                logoDataUrl: u.logo_data_url || '',
                profileConfigured: Boolean(u.profile_configured),
                theme: u.theme === 'light' ? 'light' : 'dark',
                subscriptionStatus: u.subscription_status || 'free',
                trialEndsAt: u.trial_ends_at || null,
                freeQuotesUsed,
                freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
              }
            : {
                companyName: '',
                initials: '',
                siret: '',
                address: '',
                phone: '',
                email,
                defaultVat: 10,
                hourlyRate: 65,
                travelFee: 50,
                defaultDeposit: 30,
                signatureDataUrl: '',
                logoDataUrl: '',
                profileConfigured: false,
                theme: 'dark',
                subscriptionStatus: 'free',
                trialEndsAt: null,
                freeQuotesUsed,
                freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
              };

          return new Response(
            JSON.stringify({
              profile,
              defaultServices: (defaultServices as any[]).map((s) => ({
                id: s.id,
                designation: s.designation,
                unit: s.unit || 'u',
                unitPrice: Number(s.unit_price) || 0,
              })),
              clients: (clients as any[]).map((c) => ({
                id: c.id,
                name: c.name,
                phone: c.phone || '',
                email: c.email || '',
                address: c.address || '',
              })),
              quotes,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Erreur bootstrap' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      // Update Profile
      if (url.pathname === '/api/profile' && request.method === 'PUT') {
        try {
          const body = (await request.json()) as any;
          const payload = {
            company_name: body.companyName ?? '',
            initials: body.initials ?? '',
            siret: body.siret ?? '',
            address: body.address ?? '',
            phone: body.phone ?? '',
            contact_email: body.email ?? email,
            default_vat: Number(body.defaultVat ?? 10),
            hourly_rate: Number(body.hourlyRate ?? 65),
            travel_fee: Number(body.travelFee ?? 50),
            default_deposit: Number(body.defaultDeposit ?? 30),
            signature_data_url: body.signatureDataUrl ?? '',
            logo_data_url: body.logoDataUrl ?? '',
            profile_configured: Boolean(body.profileConfigured ?? true),
            theme: body.theme === 'light' ? 'light' : 'dark',
          };

          const updateRes = await supabaseRest(env, `users?uid=eq.${encodeURIComponent(uid)}`, {
            method: 'PATCH',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify(payload),
          });

          if (!updateRes.ok) {
            const errText = await updateRes.text();
            return new Response(JSON.stringify({ error: `Erreur profil: ${errText}` }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const updatedRows = (await updateRes.json()) as any[];
          const u = updatedRows[0] || {};
          const profile = {
            companyName: u.company_name || '',
            initials: u.initials || '',
            siret: u.siret || '',
            address: u.address || '',
            phone: u.phone || '',
            email: u.contact_email || email,
            defaultVat: Number(u.default_vat ?? 10),
            hourlyRate: Number(u.hourly_rate ?? 65),
            travelFee: Number(u.travel_fee ?? 50),
            defaultDeposit: Number(u.default_deposit ?? 30),
            signatureDataUrl: u.signature_data_url || '',
            logoDataUrl: u.logo_data_url || '',
            profileConfigured: Boolean(u.profile_configured),
            theme: u.theme === 'light' ? 'light' : 'dark',
            subscriptionStatus: u.subscription_status || 'free',
            trialEndsAt: u.trial_ends_at || null,
            ...(u.free_quotes_used !== undefined && u.free_quotes_used !== null
              ? { freeQuotesUsed: Math.max(0, Number(u.free_quotes_used) || 0) }
              : {}),
            freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
          };
          return new Response(JSON.stringify(profile), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Erreur profil' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      // Subscription Confirm
      if (url.pathname === '/api/subscription/confirm' && request.method === 'POST') {
        try {
          await updateSupabaseSubscription(env, { uid, email, status: 'active' });
          return new Response(JSON.stringify({ success: true, ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Erreur confirmation' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      // Subscription Cancel
      if (url.pathname === '/api/subscription/cancel' && request.method === 'POST') {
        try {
          const body = (await request.json()) as any;
          const reason = body.reason;
          if (!reason || typeof reason !== 'string' || !reason.trim()) {
            return new Response(JSON.stringify({ error: 'Le motif de résiliation est obligatoire.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          await supabaseRest(env, 'cancellation_feedback', {
            method: 'POST',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({
              user_uid: uid,
              user_email: email,
              stripe_subscription_id: '',
              reason: reason.trim(),
              comment: typeof body.otherReason === 'string' ? body.otherReason.trim() : '',
            }),
          });

          await updateSupabaseSubscription(env, { uid, email, status: 'inactive' });
          return new Response(
            JSON.stringify({
              success: true,
              message: 'Résiliation prise en compte. Votre accès reste actif jusqu’à la fin de la période payée.',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Erreur résiliation' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      // Admin Cancellations
      if (url.pathname === '/api/admin/cancellations' && request.method === 'GET') {
        if (email.toLowerCase() !== 'ilannzaga@gmail.com') {
          return new Response(JSON.stringify({ error: 'Accès non autorisé.' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const res = await supabaseRest(env, 'cancellation_feedback?order=id.desc');
        const feedbacks = res.ok ? await res.json() : [];
        return new Response(JSON.stringify({ feedbacks }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Clients CRUD
      if (url.pathname === '/api/clients' && request.method === 'POST') {
        try {
          const body = (await request.json()) as any;
          if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
            return new Response(JSON.stringify({ error: 'Le nom du client est obligatoire.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          const insRes = await supabaseRest(env, 'clients', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({
              user_uid: uid,
              name: body.name.trim(),
              phone: String(body.phone || ''),
              email: String(body.email || ''),
              address: String(body.address || ''),
            }),
          });
          const rows = insRes.ok ? ((await insRes.json()) as any[]) : [];
          const c = rows[0];
          return new Response(
            JSON.stringify({
              id: c.id,
              name: c.name,
              phone: c.phone || '',
              email: c.email || '',
              address: c.address || '',
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          );
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Erreur client' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      const clientMatch = url.pathname.match(/^\/api\/clients\/(\d+)$/);
      if (clientMatch) {
        const clientId = parseInt(clientMatch[1], 10);
        if (request.method === 'PUT') {
          const body = (await request.json()) as any;
          const patchRes = await supabaseRest(
            env,
            `clients?id=eq.${clientId}&user_uid=eq.${encodeURIComponent(uid)}`,
            {
              method: 'PATCH',
              headers: { Prefer: 'return=representation' },
              body: JSON.stringify({
                name: body.name.trim(),
                phone: String(body.phone || ''),
                email: String(body.email || ''),
                address: String(body.address || ''),
              }),
            },
          );
          const rows = patchRes.ok ? ((await patchRes.json()) as any[]) : [];
          if (!rows[0]) {
            return new Response(JSON.stringify({ error: 'Client introuvable.' }), {
              status: 404,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          const c = rows[0];
          return new Response(
            JSON.stringify({
              id: c.id,
              name: c.name,
              phone: c.phone || '',
              email: c.email || '',
              address: c.address || '',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (request.method === 'DELETE') {
          await supabaseRest(
            env,
            `clients?id=eq.${clientId}&user_uid=eq.${encodeURIComponent(uid)}`,
            { method: 'DELETE' },
          );
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      // Services CRUD
      if (url.pathname === '/api/services' && request.method === 'POST') {
        try {
          const body = (await request.json()) as any;
          const insRes = await supabaseRest(env, 'default_services', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({
              user_uid: uid,
              designation: body.designation,
              unit: body.unit || 'u',
              unit_price: Number(body.unitPrice) || 0,
            }),
          });
          const rows = insRes.ok ? ((await insRes.json()) as any[]) : [];
          const s = rows[0];
          return new Response(
            JSON.stringify({
              id: s.id,
              designation: s.designation,
              unit: s.unit || 'u',
              unitPrice: Number(s.unit_price) || 0,
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          );
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Erreur service' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      const serviceMatch = url.pathname.match(/^\/api\/services\/(\d+)$/);
      if (serviceMatch) {
        const sId = parseInt(serviceMatch[1], 10);
        if (request.method === 'PUT') {
          const body = (await request.json()) as any;
          const patchRes = await supabaseRest(
            env,
            `default_services?id=eq.${sId}&user_uid=eq.${encodeURIComponent(uid)}`,
            {
              method: 'PATCH',
              headers: { Prefer: 'return=representation' },
              body: JSON.stringify({
                designation: body.designation,
                unit: body.unit || 'u',
                unit_price: Number(body.unitPrice) || 0,
              }),
            },
          );
          const rows = patchRes.ok ? ((await patchRes.json()) as any[]) : [];
          if (!rows[0]) {
            return new Response(JSON.stringify({ error: 'Prestation introuvable.' }), {
              status: 404,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          const s = rows[0];
          return new Response(
            JSON.stringify({
              id: s.id,
              designation: s.designation,
              unit: s.unit || 'u',
              unitPrice: Number(s.unit_price) || 0,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (request.method === 'DELETE') {
          await supabaseRest(
            env,
            `default_services?id=eq.${sId}&user_uid=eq.${encodeURIComponent(uid)}`,
            { method: 'DELETE' },
          );
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      // Quotes CRUD
      if (url.pathname === '/api/quotes' && request.method === 'POST') {
        try {
          const body = (await request.json()) as any;
          const rawReqId = typeof body.clientRequestId === 'string' ? body.clientRequestId.trim() : '';
          const clientRequestId = /^[A-Za-z0-9_-]{8,128}$/.test(rawReqId) ? rawReqId : '';

          const lines = Array.isArray(body.lines) ? body.lines : [];
          const photos = Array.isArray(body.photos) ? body.photos : [];
          const vatRate = Number.isFinite(Number(body.vatRate)) ? Number(body.vatRate) : 10;

          let totalHT = Number(body.totalHT) || 0;
          if (lines.length > 0) {
            totalHT = Number(
              lines
                .reduce((acc: number, l: any) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0)
                .toFixed(2),
            );
          }
          const discountPct = Math.min(100, Math.max(0, Number(body.discountPercent) || 0));
          const discountAmt = totalHT * (discountPct / 100);
          const extraFee = Math.max(0, Number(body.extraFee) || 0);
          const netHT = Math.max(0, totalHT - discountAmt + extraFee);
          const effectiveVat = Boolean(body.isSubcontracting) ? 0 : vatRate;
          const totalTTC = Number((netHT * (1 + effectiveVat / 100)).toFixed(2));
          const depositPercent = Number.isFinite(Number(body.depositPercent))
            ? Math.min(100, Math.max(0, Number(body.depositPercent)))
            : 30;
          const validUntil = String(body.validUntil || new Date().toISOString().split('T')[0]);
          const createdAt = String(body.createdAt || new Date().toISOString().split('T')[0]);
          const title = String(body.title || 'Devis de prestation');
          const clientId = body.clientId ? Number(body.clientId) : null;
          const status = body.status || 'Brouillon';
          const paymentTerms = String(body.paymentTerms || '').trim();
          const isSubcontracting = Boolean(body.isSubcontracting);
          const includePhotosInPdf = Boolean(body.includePhotosInPdf);
          const clientSignature = typeof body.clientSignature === 'string' ? body.clientSignature : '';
          const clientSignedAt = typeof body.clientSignedAt === 'string' ? body.clientSignedAt : '';
          const quoteTemplate = body.quoteTemplate || 'classique';

          // Chemin principal atomique : RPC PostgreSQL (transaction + FOR UPDATE + idempotence)
          const rpcRes = await supabaseRest(env, 'rpc/create_quote_with_trial', {
            method: 'POST',
            body: JSON.stringify({
              p_uid: uid,
              p_title: title,
              p_client_id: clientId,
              p_status: status,
              p_vat_rate: effectiveVat,
              p_valid_until: validUntil,
              p_created_at: createdAt,
              p_total_ht: Number(netHT.toFixed(2)),
              p_total_ttc: totalTTC,
              p_deposit_percent: depositPercent,
              p_discount_percent: discountPct,
              p_payment_terms: paymentTerms,
              p_extra_fee: extraFee,
              p_is_subcontracting: isSubcontracting,
              p_include_photos_in_pdf: includePhotosInPdf,
              p_lines: lines,
              p_photos: photos,
              p_client_signature: clientSignature,
              p_client_signed_at: clientSignedAt,
              p_quote_template: quoteTemplate,
              p_client_request_id: clientRequestId || null,
            }),
          });

          if (rpcRes.ok) {
            const rpcData = (await rpcRes.json()) as any;
            const row = rpcData?.quote || rpcData;
            const used = Number.isFinite(Number(rpcData?.free_quotes_used))
              ? Number(rpcData.free_quotes_used)
              : undefined;
            return new Response(
              JSON.stringify({
                ...toQuote(row),
                ...(used !== undefined ? { freeQuotesUsed: used } : {}),
                freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
              }),
              {
                status: 201,
                headers: { 'Content-Type': 'application/json' },
              },
            );
          }

          const rpcErrText = await rpcRes.text();
          if (rpcErrText.includes('TRIAL_LIMIT_REACHED')) {
            return new Response(
              JSON.stringify({
                error: TRIAL_LIMIT_REACHED_MESSAGE,
                code: 'TRIAL_LIMIT_REACHED',
                freeQuotesUsed: FREE_TRIAL_QUOTE_LIMIT,
                freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
              }),
              { status: 403, headers: { 'Content-Type': 'application/json' } },
            );
          }

          const isMissingRpc =
            rpcRes.status === 404 ||
            rpcErrText.includes('PGRST202') ||
            rpcErrText.includes('create_quote_with_trial');
          if (!isMissingRpc) {
            return new Response(JSON.stringify({ error: `Erreur création devis: ${rpcErrText}` }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          // Repli sécurisé si la fonction SQL RPC n'est pas encore installée dans Supabase
          const userRes = await supabaseRest(
            env,
            `users?uid=eq.${encodeURIComponent(uid)}&select=uid,subscription_status,trial_ends_at,free_quotes_used,next_quote_seq`,
          );
          const userRows = userRes.ok ? ((await userRes.json()) as any[]) : [];
          const u = userRows[0];
          const isSubscribed = hasActiveSubscription({
            subscriptionStatus: u?.subscription_status,
            trialEndsAt: u?.trial_ends_at || null,
          });
          const hasFreeCountCol = u && u.free_quotes_used !== undefined && u.free_quotes_used !== null;
          let reservedFrom: number | null = null;
          let nextFreeUsed = 0;

          if (hasFreeCountCol) {
            const currentUsed = Math.max(0, Number(u.free_quotes_used) || 0);
            if (!isSubscribed && currentUsed >= FREE_TRIAL_QUOTE_LIMIT) {
              return new Response(
                JSON.stringify({
                  error: TRIAL_LIMIT_REACHED_MESSAGE,
                  code: 'TRIAL_LIMIT_REACHED',
                  freeQuotesUsed: currentUsed,
                  freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
                }),
                { status: 403, headers: { 'Content-Type': 'application/json' } },
              );
            }
            if (!isSubscribed) {
              const reserveRes = await supabaseRest(
                env,
                `users?uid=eq.${encodeURIComponent(uid)}&free_quotes_used=eq.${currentUsed}`,
                {
                  method: 'PATCH',
                  headers: { Prefer: 'return=representation' },
                  body: JSON.stringify({ free_quotes_used: currentUsed + 1 }),
                },
              );
              const reservedRows = reserveRes.ok ? ((await reserveRes.json()) as any[]) : [];
              if (!reservedRows[0]) {
                const recheckRes = await supabaseRest(
                  env,
                  `users?uid=eq.${encodeURIComponent(uid)}&select=free_quotes_used`,
                );
                const recheckRows = recheckRes.ok ? ((await recheckRes.json()) as any[]) : [];
                const latestUsed = Number(recheckRows[0]?.free_quotes_used ?? currentUsed);
                if (latestUsed >= FREE_TRIAL_QUOTE_LIMIT) {
                  return new Response(
                    JSON.stringify({
                      error: TRIAL_LIMIT_REACHED_MESSAGE,
                      code: 'TRIAL_LIMIT_REACHED',
                      freeQuotesUsed: latestUsed,
                      freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
                    }),
                    { status: 403, headers: { 'Content-Type': 'application/json' } },
                  );
                }
                return new Response(
                  JSON.stringify({ error: 'Création simultanée détectée, veuillez réessayer.' }),
                  { status: 409, headers: { 'Content-Type': 'application/json' } },
                );
              }
              reservedFrom = currentUsed;
              nextFreeUsed = currentUsed + 1;
            } else {
              nextFreeUsed = currentUsed;
            }
          } else {
            const countRes = await supabaseRest(
              env,
              `quotes?user_uid=eq.${encodeURIComponent(uid)}&select=id`,
            );
            const countRows = countRes.ok ? ((await countRes.json()) as any[]) : [];
            const currentCount = countRows.length;
            if (!isSubscribed && currentCount >= FREE_TRIAL_QUOTE_LIMIT) {
              return new Response(
                JSON.stringify({
                  error: TRIAL_LIMIT_REACHED_MESSAGE,
                  code: 'TRIAL_LIMIT_REACHED',
                  freeQuotesUsed: currentCount,
                  freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
                }),
                { status: 403, headers: { 'Content-Type': 'application/json' } },
              );
            }
            nextFreeUsed = isSubscribed ? 0 : currentCount + 1;
          }

          const quoteNumber = await allocateQuoteNumber(env, uid);
          const payload = {
            user_uid: uid,
            number: quoteNumber,
            title,
            client_id: clientId,
            status,
            vat_rate: effectiveVat,
            valid_until: validUntil,
            created_at: createdAt,
            total_ht: Number(netHT.toFixed(2)),
            total_ttc: totalTTC,
            deposit_percent: depositPercent,
            discount_percent: discountPct,
            payment_terms: paymentTerms,
            extra_fee: extraFee,
            is_subcontracting: isSubcontracting,
            include_photos_in_pdf: includePhotosInPdf,
            lines,
            photos,
            client_signature: clientSignature,
            client_signed_at: clientSignedAt,
            quote_template: quoteTemplate,
          };

          const insRes = await supabaseRest(env, 'quotes', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify(payload),
          });

          if (!insRes.ok) {
            if (reservedFrom !== null) {
              await supabaseRest(
                env,
                `users?uid=eq.${encodeURIComponent(uid)}&free_quotes_used=eq.${reservedFrom + 1}`,
                {
                  method: 'PATCH',
                  body: JSON.stringify({ free_quotes_used: reservedFrom }),
                },
              ).catch(() => {});
            }
            const errText = await insRes.text();
            return new Response(JSON.stringify({ error: `Erreur création devis: ${errText}` }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const rows = (await insRes.json()) as any[];
          return new Response(
            JSON.stringify({
              ...toQuote(rows[0]),
              freeQuotesUsed: nextFreeUsed,
              freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
            }),
            {
              status: 201,
              headers: { 'Content-Type': 'application/json' },
            },
          );
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Erreur création devis' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      const quoteMatch = url.pathname.match(/^\/api\/quotes\/(\d+)$/);
      if (quoteMatch) {
        const qId = parseInt(quoteMatch[1], 10);
        if (request.method === 'PUT') {
          try {
            const body = (await request.json()) as any;
            const lines = Array.isArray(body.lines) ? body.lines : [];
            const photos = Array.isArray(body.photos) ? body.photos : [];
            const vatRate = Number.isFinite(Number(body.vatRate)) ? Number(body.vatRate) : 10;

            let totalHT = Number(body.totalHT) || 0;
            if (lines.length > 0) {
              totalHT = Number(
                lines
                  .reduce((acc: number, l: any) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0)
                  .toFixed(2),
              );
            }
            const discountPct = Math.min(100, Math.max(0, Number(body.discountPercent) || 0));
            const discountAmt = totalHT * (discountPct / 100);
            const extraFee = Math.max(0, Number(body.extraFee) || 0);
            const netHT = Math.max(0, totalHT - discountAmt + extraFee);
            const effectiveVat = Boolean(body.isSubcontracting) ? 0 : vatRate;
            const totalTTC = Number((netHT * (1 + effectiveVat / 100)).toFixed(2));

            const payload = {
              title: String(body.title || 'Devis de prestation'),
              client_id: body.clientId ? Number(body.clientId) : null,
              status: body.status || 'Brouillon',
              vat_rate: effectiveVat,
              valid_until: String(body.validUntil || ''),
              ...(body.createdAt ? { created_at: body.createdAt } : {}),
              total_ht: Number(netHT.toFixed(2)),
              total_ttc: totalTTC,
              deposit_percent: Math.min(100, Math.max(0, Number(body.depositPercent) || 30)),
              discount_percent: discountPct,
              payment_terms: String(body.paymentTerms || '').trim(),
              extra_fee: extraFee,
              is_subcontracting: Boolean(body.isSubcontracting),
              include_photos_in_pdf: Boolean(body.includePhotosInPdf),
              lines,
              photos,
              client_signature: typeof body.clientSignature === 'string' ? body.clientSignature : '',
              client_signed_at: typeof body.clientSignedAt === 'string' ? body.clientSignedAt : '',
              ...(body.quoteTemplate ? { quote_template: body.quoteTemplate } : {}),
            };

            const patchRes = await supabaseRest(
              env,
              `quotes?id=eq.${qId}&user_uid=eq.${encodeURIComponent(uid)}`,
              {
                method: 'PATCH',
                headers: { Prefer: 'return=representation' },
                body: JSON.stringify(payload),
              },
            );

            const rows = patchRes.ok ? ((await patchRes.json()) as any[]) : [];
            if (!rows[0]) {
              return new Response(JSON.stringify({ error: 'Devis introuvable ou non autorisé.' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json' },
              });
            }

            return new Response(JSON.stringify(toQuote(rows[0])), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          } catch (err: any) {
            return new Response(JSON.stringify({ error: err?.message || 'Erreur mise à jour devis' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            });
          }
        }

        if (request.method === 'DELETE') {
          await supabaseRest(
            env,
            `quotes?id=eq.${qId}&user_uid=eq.${encodeURIComponent(uid)}`,
            { method: 'DELETE' },
          );
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      const shareLinkMatch = url.pathname.match(/^\/api\/quotes\/(\d+)\/share-link$/);
      if (shareLinkMatch && request.method === 'POST') {
        try {
          const qId = parseInt(shareLinkMatch[1], 10);
          const quoteRes = await supabaseRest(
            env,
            `quotes?id=eq.${qId}&user_uid=eq.${encodeURIComponent(uid)}&select=id,share_token`,
          );

          if (!quoteRes.ok) {
            const errText = await quoteRes.text();
            if (errText.includes('share_token')) {
              return new Response(
                JSON.stringify({
                  error:
                    'La colonne share_token est manquante dans Supabase. Exécutez la migration SQL puis réessayez.',
                }),
                { status: 500, headers: { 'Content-Type': 'application/json' } },
              );
            }
            return new Response(JSON.stringify({ error: `Erreur lien de signature: ${errText}` }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const rows = (await quoteRes.json()) as any[];
          const row = rows[0];
          if (!row) {
            return new Response(JSON.stringify({ error: 'Devis introuvable ou non autorisé.' }), {
              status: 404,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          if (typeof row.share_token === 'string' && SHARE_TOKEN_RE.test(row.share_token)) {
            return new Response(JSON.stringify({ shareToken: row.share_token }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const shareToken = generateShareToken();
          const patchRes = await supabaseRest(
            env,
            `quotes?id=eq.${qId}&user_uid=eq.${encodeURIComponent(uid)}`,
            {
              method: 'PATCH',
              headers: { Prefer: 'return=representation' },
              body: JSON.stringify({ share_token: shareToken }),
            },
          );

          if (!patchRes.ok) {
            const errText = await patchRes.text();
            if (errText.includes('share_token')) {
              return new Response(
                JSON.stringify({
                  error:
                    'La colonne share_token est manquante dans Supabase. Exécutez la migration SQL puis réessayez.',
                }),
                { status: 500, headers: { 'Content-Type': 'application/json' } },
              );
            }
            return new Response(
              JSON.stringify({ error: `Impossible de sauvegarder le lien: ${errText}` }),
              { status: 500, headers: { 'Content-Type': 'application/json' } },
            );
          }

          return new Response(JSON.stringify({ shareToken }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        } catch (err: any) {
          return new Response(
            JSON.stringify({ error: err?.message || 'Erreur lors de la création du lien.' }),
            {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            },
          );
        }
      }

      if (url.pathname === '/api/quotes/batch-status' && request.method === 'POST') {
        try {
          const body = (await request.json()) as any;
          const ids = Array.isArray(body.ids) ? body.ids.map((id: any) => Number(id)).filter(Boolean) : [];
          const status = body.status;
          if (ids.length === 0 || !status) {
            return new Response(JSON.stringify({ error: 'Paramètres invalides.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const patchRes = await supabaseRest(
            env,
            `quotes?id=in.(${ids.join(',')})&user_uid=eq.${encodeURIComponent(uid)}`,
            {
              method: 'PATCH',
              headers: { Prefer: 'return=representation' },
              body: JSON.stringify({ status }),
            },
          );

          const rows = patchRes.ok ? ((await patchRes.json()) as any[]) : [];
          return new Response(
            JSON.stringify({ quotes: rows.map(toQuote) }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Erreur mise à jour groupée' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      // Generate Quote AI (Structured Voice to Quote)
      if (url.pathname === '/api/generate-quote' && request.method === 'POST') {
        try {
          if (!env.GEMINI_API_KEY) {
            return new Response(JSON.stringify({ error: 'Clé GEMINI_API_KEY manquante sur Cloudflare' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const body = (await request.json()) as any;
          const text = typeof body.text === 'string' ? body.text.trim() : typeof body.transcript === 'string' ? body.transcript.trim() : '';
          if (!text || text.length < 3) {
            return new Response(JSON.stringify({ error: 'Veuillez dicter ou saisir la description du projet.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const [userRes, clientsRes] = await Promise.all([
            supabaseRest(env, `users?uid=eq.${encodeURIComponent(uid)}&select=*`),
            supabaseRest(env, `clients?user_uid=eq.${encodeURIComponent(uid)}`),
          ]);
          const userRows = userRes.ok ? ((await userRes.json()) as any[]) : [];
          const u = userRows[0] || {};
          const isSubscribed = hasActiveSubscription({
            subscriptionStatus: u.subscription_status,
            trialEndsAt: u.trial_ends_at || null,
          });
          if (!isSubscribed) {
            let currentUsed = 0;
            if (u.free_quotes_used !== undefined && u.free_quotes_used !== null) {
              currentUsed = Math.max(0, Number(u.free_quotes_used) || 0);
            } else {
              const countRes = await supabaseRest(
                env,
                `quotes?user_uid=eq.${encodeURIComponent(uid)}&select=id`,
              );
              const countRows = countRes.ok ? ((await countRes.json()) as any[]) : [];
              currentUsed = countRows.length;
            }
            if (currentUsed >= FREE_TRIAL_QUOTE_LIMIT) {
              return new Response(
                JSON.stringify({
                  error: TRIAL_LIMIT_REACHED_MESSAGE,
                  code: 'TRIAL_LIMIT_REACHED',
                  freeQuotesUsed: currentUsed,
                  freeQuotesLimit: FREE_TRIAL_QUOTE_LIMIT,
                }),
                { status: 403, headers: { 'Content-Type': 'application/json' } },
              );
            }
          }
          const profile = {
            companyName: u.company_name || '',
            defaultVat: Number(u.default_vat ?? 10),
            hourlyRate: Number(u.hourly_rate ?? 65),
            travelFee: Number(u.travel_fee ?? 50),
            defaultDeposit: Number(u.default_deposit ?? 30),
          };
          const existingClients = clientsRes.ok ? ((await clientsRes.json()) as any[]) : [];

          const prompt = `Tu es un assistant expert en chiffrage et devis pour professionnels et artisans.
Analyse la dictée vocale suivante et extrais un devis structuré en JSON :
"${text}"

Profil artisan : Taux horaire ${profile.hourlyRate}€/h, Déplacement ${profile.travelFee}€, TVA ${profile.defaultVat}%, Acompte ${profile.defaultDeposit}%.
Renvoie un objet JSON avec :
{
  "client": { "nom": "", "adresse": "", "telephone": "", "email": "" },
  "objet": "Titre court du devis (max 5 mots)",
  "lignes": [
    { "designation": "...", "quantite": 1, "unite": "u", "prixUnitaireHT": 100 }
  ],
  "tva": 10,
  "acomptePourcent": 30
}`;

          const geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${env.GEMINI_API_KEY}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: 'application/json' },
              }),
            },
          );

          if (!geminiRes.ok) {
            const errText = await geminiRes.text();
            return new Response(JSON.stringify({ error: `Erreur Gemini: ${errText}` }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const geminiData = (await geminiRes.json()) as any;
          const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
          const aiResult = JSON.parse(rawText);

          let resolvedClient = null;
          let clientCreated = false;
          const clientName = aiResult.client?.nom?.trim();
          if (clientName) {
            const found = existingClients.find((c: any) => c.name.toLowerCase() === clientName.toLowerCase());
            if (found) {
              resolvedClient = {
                id: found.id,
                name: found.name,
                phone: found.phone || '',
                email: found.email || '',
                address: found.address || '',
              };
            } else {
              const insRes = await supabaseRest(env, 'clients', {
                method: 'POST',
                headers: { Prefer: 'return=representation' },
                body: JSON.stringify({
                  user_uid: uid,
                  name: clientName,
                  address: aiResult.client?.adresse || '',
                  phone: aiResult.client?.telephone || '',
                  email: aiResult.client?.email || '',
                }),
              });
              const newRows = insRes.ok ? ((await insRes.json()) as any[]) : [];
              if (newRows[0]) {
                const nc = newRows[0];
                resolvedClient = {
                  id: nc.id,
                  name: nc.name,
                  phone: nc.phone || '',
                  email: nc.email || '',
                  address: nc.address || '',
                };
                clientCreated = true;
              }
            }
          }

          const rawItems = aiResult.lignes || [];
          const lines = rawItems.map((item: any) => ({
            designation: item.designation || item.description || 'Prestation générale',
            qty: Number(item.quantite || item.qty || 1),
            unit: item.unite || item.unit || 'u',
            unitPrice: Number(item.prixUnitaireHT || item.unitPrice || 0),
          }));

          const vatRate = Number(aiResult.tva || profile.defaultVat || 10);
          const depositPercent = Number(aiResult.acomptePourcent || profile.defaultDeposit || 30);
          const totalHT = Number(
            lines.reduce((acc: number, l: any) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0).toFixed(2),
          );
          const totalTTC = Number((totalHT * (1 + vatRate / 100)).toFixed(2));

          return new Response(
            JSON.stringify({
              title: aiResult.objet || 'Devis dicté par IA',
              clientId: resolvedClient ? resolvedClient.id : null,
              vatRate,
              depositPercent,
              lines,
              totalHT,
              totalTTC,
              client: resolvedClient,
              clientCreated,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Erreur génération devis' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }
    }

    // 2. Tout le reste : servir le site React (dist/)
    return env.ASSETS.fetch(request);
  },
};
