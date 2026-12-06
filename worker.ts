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

    // 1bis. Route /api/bootstrap (vérifie l'utilisateur Supabase et renvoie ses données)
    if (url.pathname === '/api/bootstrap' && request.method === 'GET') {
      try {
        if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
          return new Response(
            JSON.stringify({
              error: 'Variables manquantes dans Cloudflare',
              envKeys: Object.keys(env),
            }),
            { status: 500, headers: { 'Content-Type': 'application/json' } },
          );
        }

        const supaUser = await getAuthenticatedUser(request, env);
        if (!supaUser) {
          return new Response(JSON.stringify({ error: 'Non authentifié ou session invalide' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        const uid = supaUser.id;
        const email = supaUser.email || '';

        const dbRes = await fetch(
          `${env.SUPABASE_URL}/rest/v1/users?uid=eq.${encodeURIComponent(uid)}&select=*`,
          {
            headers: {
              apikey: env.SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
            },
          },
        );

        const rows = dbRes.ok ? ((await dbRes.json()) as any[]) : [];
        const u = rows[0];

        if (!u) {
          const insertRes = await fetch(`${env.SUPABASE_URL}/rest/v1/users`, {
            method: 'POST',
            headers: {
              apikey: env.SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
              'Content-Type': 'application/json',
              Prefer: 'return=minimal',
            },
            body: JSON.stringify({
              uid,
              email,
              contact_email: email,
              subscription_status: 'free',
            }),
          });

          if (!insertRes.ok) {
            const errText = await insertRes.text();
            return new Response(
              JSON.stringify({ error: `Erreur insertion users (${insertRes.status}): ${errText}` }),
              { status: 500, headers: { 'Content-Type': 'application/json' } },
            );
          }
        }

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
            };

        return new Response(
          JSON.stringify({
            profile,
            defaultServices: [],
            clients: [],
            quotes: [],
            invoices: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ error: err?.message || 'Erreur interne bootstrap' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
      }
    }

    // 1ter. Route /api/profile (enregistre le profil, la signature et le logo)
    if (url.pathname === '/api/profile' && request.method === 'PUT') {
      try {
        const supaUser = await getAuthenticatedUser(request, env);
        if (!supaUser) {
          return new Response(JSON.stringify({ error: 'Non authentifié' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        const body = (await request.json()) as any;
        const payload = {
          company_name: body.companyName ?? '',
          initials: body.initials ?? '',
          siret: body.siret ?? '',
          address: body.address ?? '',
          phone: body.phone ?? '',
          contact_email: body.email ?? supaUser.email ?? '',
          default_vat: Number(body.defaultVat ?? 10),
          hourly_rate: Number(body.hourlyRate ?? 65),
          travel_fee: Number(body.travelFee ?? 50),
          default_deposit: Number(body.defaultDeposit ?? 30),
          signature_data_url: body.signatureDataUrl ?? '',
          logo_data_url: body.logoDataUrl ?? '',
          profile_configured: Boolean(body.profileConfigured ?? true),
          theme: body.theme === 'light' ? 'light' : 'dark',
        };

        const updateRes = await fetch(
          `${env.SUPABASE_URL}/rest/v1/users?uid=eq.${encodeURIComponent(supaUser.id)}`,
          {
            method: 'PATCH',
            headers: {
              apikey: env.SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
              'Content-Type': 'application/json',
              Prefer: 'return=representation',
            },
            body: JSON.stringify(payload),
          },
        );

        if (!updateRes.ok) {
          const errText = await updateRes.text();
          return new Response(
            JSON.stringify({ error: `Erreur mise à jour profil: ${errText}` }),
            { status: 500, headers: { 'Content-Type': 'application/json' } },
          );
        }

        const updatedRows = (await updateRes.json()) as any[];
        const u = updatedRows[0] || {};

        const profile = {
          companyName: u.company_name || '',
          initials: u.initials || '',
          siret: u.siret || '',
          address: u.address || '',
          phone: u.phone || '',
          email: u.contact_email || supaUser.email || '',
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
        };

        return new Response(JSON.stringify({ ok: true, profile, ...profile }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      } catch (err: any) {
        return new Response(
          JSON.stringify({ error: err?.message || 'Erreur interne profile' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
      }
    }

    // 1quater. Route /api/subscription/confirm (active l'abonnement au retour de Stripe)
    if (url.pathname === '/api/subscription/confirm' && request.method === 'POST') {
      try {
        const supaUser = await getAuthenticatedUser(request, env);
        if (!supaUser) {
          return new Response(JSON.stringify({ error: 'Non authentifié' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        await updateSupabaseSubscription(env, {
          uid: supaUser.id,
          email: supaUser.email || null,
          status: 'active',
        });

        return new Response(JSON.stringify({ success: true, ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      } catch (err: any) {
        return new Response(
          JSON.stringify({ error: err?.message || 'Erreur activation abonnement' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
      }
    }

    // 1quinquies. Route /api/generate-quote (génère le devis depuis la dictée vocale)
    if (url.pathname === '/api/generate-quote' && request.method === 'POST') {
      try {
        const supaUser = await getAuthenticatedUser(request, env);
        if (!supaUser) {
          return new Response(JSON.stringify({ error: 'Non authentifié' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        if (!env.GEMINI_API_KEY) {
          return new Response(JSON.stringify({ error: 'Clé GEMINI_API_KEY manquante sur Cloudflare' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        const body = (await request.json()) as any;
        const transcript = body.transcript || body.text || body.prompt || '';

        const prompt = `Tu es un assistant qui génère des devis en JSON à partir d'une dictée vocale.
Dictée : "${transcript}"

Réponds uniquement avec un objet JSON valide respectant exactement cette structure :
{
  "clientName": "Nom du client ou entreprise si mentionné, sinon vide",
  "clientEmail": "Email si mentionné, sinon vide",
  "title": "Objet court du devis",
  "items": [
    { "description": "Description de la prestation", "quantity": 1, "unitPrice": 100, "vatRate": 10 }
  ]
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
        const parsed = JSON.parse(rawText);

        return new Response(JSON.stringify(parsed), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      } catch (err: any) {
        return new Response(
          JSON.stringify({ error: err?.message || 'Erreur génération devis' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
      }
    }

    // 2. Tout le reste : servir le site React (dist/)
    return env.ASSETS.fetch(request);
  },
};
