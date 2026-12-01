import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://placeholder.supabase.co';

const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const anonKey =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'placeholder-anon-key';

const isConfiguredUrl =
  Boolean(supabaseUrl) &&
  !supabaseUrl.includes('placeholder.supabase.co') &&
  supabaseUrl.startsWith('https://');

export const hasSupabaseServiceRole = isConfiguredUrl && Boolean(serviceRoleKey);

// Uses SUPABASE_SERVICE_ROLE_KEY on the server when available to bypass RLS
export const supabaseAdmin: SupabaseClient = createClient(
  supabaseUrl,
  serviceRoleKey || anonKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

export interface SupabaseSubscriptionRow {
  subscription_status?: string | null;
  trial_ends_at?: string | null;
}

export async function fetchSupabaseUserSubscription(
  uid: string,
): Promise<SupabaseSubscriptionRow | null> {
  if (!hasSupabaseServiceRole || !uid) return null;
  try {
    const byId = await supabaseAdmin
      .from('users')
      .select('subscription_status, trial_ends_at')
      .eq('id', uid)
      .maybeSingle();

    if (!byId.error && byId.data) {
      return byId.data as SupabaseSubscriptionRow;
    }

    const byUid = await supabaseAdmin
      .from('users')
      .select('subscription_status, trial_ends_at')
      .eq('uid', uid)
      .maybeSingle();

    if (!byUid.error && byUid.data) {
      return byUid.data as SupabaseSubscriptionRow;
    }
    return null;
  } catch (err) {
    console.warn('Supabase subscription read skipped:', err);
    return null;
  }
}

export async function syncSupabaseUserSubscription(
  uid: string,
  status: 'active' | 'trialing' | 'inactive' | 'free',
  trialEndsAt: Date | null,
): Promise<{ ok: boolean; error?: string }> {
  if (!hasSupabaseServiceRole || !uid) {
    return { ok: true };
  }

  const payload = {
    subscription_status: status,
    trial_ends_at: trialEndsAt ? trialEndsAt.toISOString() : null,
  };

  try {
    const byId = await supabaseAdmin
      .from('users')
      .update(payload)
      .eq('id', uid)
      .select('id');

    if (!byId.error && byId.data && byId.data.length > 0) {
      return { ok: true };
    }

    const byUid = await supabaseAdmin
      .from('users')
      .update(payload)
      .eq('uid', uid)
      .select('uid');

    if (!byUid.error && byUid.data && byUid.data.length > 0) {
      return { ok: true };
    }

    const errMessage = byId.error?.message || byUid.error?.message;
    if (errMessage) {
      console.error('Supabase users update error:', errMessage);
      return { ok: false, error: errMessage };
    }

    return { ok: true };
  } catch (err: any) {
    console.error('Supabase users sync exception:', err);
    return { ok: false, error: err?.message || 'Erreur de synchronisation Supabase.' };
  }
}
