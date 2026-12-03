interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  STRIPE_WEBHOOK_SECRET: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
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
    ? `id=eq.${encodeURIComponent(uid)}`
    : `email=eq.${encodeURIComponent(email!)}`;

  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/profiles?${filter}`, {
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

    // 2. Tout le reste : servir le site React (dist/)
    return env.ASSETS.fetch(request);
  },
};
