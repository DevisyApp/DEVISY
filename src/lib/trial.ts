export const FREE_TRIAL_QUOTE_LIMIT = 5;

export const TRIAL_NOTICE_TEXT =
  'Essai gratuit : 5 devis inclus. Un abonnement sera nécessaire pour continuer à créer des devis après l’essai.';

export const TRIAL_LIMIT_REACHED_MESSAGE =
  'Essai gratuit terminé : vous avez utilisé vos 5 devis gratuits. Choisissez une offre pour continuer à créer de nouveaux devis.';

export function hasActiveSubscription(profile: {
  subscriptionStatus?: string | null;
  trialEndsAt?: string | null;
}): boolean {
  const status = profile?.subscriptionStatus;
  if (status === 'active') return true;
  if (status === 'trialing') {
    if (!profile.trialEndsAt) return false;
    const endMs = new Date(profile.trialEndsAt).getTime();
    return Number.isFinite(endMs) && endMs > Date.now();
  }
  return false;
}

export function getTrialQuotaState(
  profile: {
    subscriptionStatus?: string | null;
    trialEndsAt?: string | null;
    freeQuotesUsed?: number | null;
    freeQuotesLimit?: number | null;
  },
  fallbackQuoteCount = 0,
) {
  const isSubscribed = hasActiveSubscription(profile);
  const limit =
    Number.isFinite(Number(profile?.freeQuotesLimit)) && Number(profile?.freeQuotesLimit) > 0
      ? Number(profile.freeQuotesLimit)
      : FREE_TRIAL_QUOTE_LIMIT;
  const profileUsed =
    profile?.freeQuotesUsed !== undefined &&
    profile?.freeQuotesUsed !== null &&
    Number.isFinite(Number(profile.freeQuotesUsed))
      ? Number(profile.freeQuotesUsed)
      : 0;
  const rawUsed = Math.max(profileUsed, fallbackQuoteCount);
  const used = Math.max(0, Math.floor(rawUsed));
  const remaining = isSubscribed ? Number.POSITIVE_INFINITY : Math.max(0, limit - used);
  const limitReached = !isSubscribed && used >= limit;

  return {
    isSubscribed,
    limit,
    used,
    remaining,
    limitReached,
    canCreateQuote: !limitReached,
  };
}

export function formatTrialCounterText(
  used: number,
  limit = FREE_TRIAL_QUOTE_LIMIT,
): string {
  const safeLimit = Math.max(1, Math.floor(limit));
  const clamped = Math.min(safeLimit, Math.max(0, Math.floor(used)));
  return `${clamped} devis gratuit${clamped > 1 ? 's' : ''} utilisé${clamped > 1 ? 's' : ''} sur ${safeLimit}`;
}

export function generateClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}
