import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_TRIAL_QUOTE_LIMIT,
  TRIAL_LIMIT_REACHED_MESSAGE,
  TRIAL_NOTICE_TEXT,
  formatTrialCounterText,
  generateClientRequestId,
  getTrialQuotaState,
  hasActiveSubscription,
} from './trial.ts';
import { saveDictatedQuoteAsDraft } from './voiceFlow.ts';
import type { ArtisanProfile, Quote } from '../types.ts';

const baseProfile: ArtisanProfile = {
  companyName: 'Atelier Martin',
  initials: 'AM',
  siret: '12345678900010',
  address: '10 rue de la République, Lyon',
  phone: '0600000000',
  email: 'contact@martin.fr',
  defaultVat: 10,
  hourlyRate: 65,
  travelFee: 50,
  defaultDeposit: 30,
  signatureDataUrl: '',
  logoDataUrl: '',
  profileConfigured: true,
  theme: 'light',
  subscriptionStatus: 'free',
};

test('hasActiveSubscription handles free, inactive, active, and trialing states', () => {
  assert.equal(hasActiveSubscription({ subscriptionStatus: 'free' }), false);
  assert.equal(hasActiveSubscription({ subscriptionStatus: 'inactive' }), false);
  assert.equal(hasActiveSubscription({ subscriptionStatus: 'active' }), true);

  const future = new Date(Date.now() + 86_400_000).toISOString();
  const past = new Date(Date.now() - 86_400_000).toISOString();
  assert.equal(hasActiveSubscription({ subscriptionStatus: 'trialing', trialEndsAt: future }), true);
  assert.equal(hasActiveSubscription({ subscriptionStatus: 'trialing', trialEndsAt: past }), false);
  assert.equal(hasActiveSubscription({ subscriptionStatus: 'trialing', trialEndsAt: null }), false);
});

test('getTrialQuotaState allows up to 5 free quotes and blocks at 5/5 unless subscribed', () => {
  assert.equal(FREE_TRIAL_QUOTE_LIMIT, 5);

  const atZero = getTrialQuotaState({ ...baseProfile, freeQuotesUsed: 0 }, 0);
  assert.equal(atZero.used, 0);
  assert.equal(atZero.remaining, 5);
  assert.equal(atZero.limitReached, false);
  assert.equal(atZero.canCreateQuote, true);

  const atTwo = getTrialQuotaState({ ...baseProfile, freeQuotesUsed: 2 }, 2);
  assert.equal(atTwo.used, 2);
  assert.equal(atTwo.remaining, 3);
  assert.equal(atTwo.limitReached, false);
  assert.equal(atTwo.canCreateQuote, true);

  const atFive = getTrialQuotaState({ ...baseProfile, freeQuotesUsed: 5 }, 5);
  assert.equal(atFive.used, 5);
  assert.equal(atFive.remaining, 0);
  assert.equal(atFive.limitReached, true);
  assert.equal(atFive.canCreateQuote, false);

  // Fallback to quote count when freeQuotesUsed is absent (e.g. before SQL migration)
  const fallbackAtFive = getTrialQuotaState(baseProfile, 5);
  assert.equal(fallbackAtFive.used, 5);
  assert.equal(fallbackAtFive.limitReached, true);

  // Subscribed users are never blocked by the free limit
  const subscribed = getTrialQuotaState(
    { ...baseProfile, subscriptionStatus: 'active', freeQuotesUsed: 5 },
    12,
  );
  assert.equal(subscribed.isSubscribed, true);
  assert.equal(subscribed.limitReached, false);
  assert.equal(subscribed.canCreateQuote, true);
});

test('formatTrialCounterText formats singular, plural, and clamped counts cleanly', () => {
  assert.equal(formatTrialCounterText(0), '0 devis gratuit utilisé sur 5');
  assert.equal(formatTrialCounterText(1), '1 devis gratuit utilisé sur 5');
  assert.equal(formatTrialCounterText(2), '2 devis gratuits utilisés sur 5');
  assert.equal(formatTrialCounterText(5), '5 devis gratuits utilisés sur 5');
  assert.equal(formatTrialCounterText(9), '5 devis gratuits utilisés sur 5');
  assert.match(TRIAL_NOTICE_TEXT, /Essai gratuit : 5 devis inclus/);
  assert.match(TRIAL_LIMIT_REACHED_MESSAGE, /5 devis gratuits/);
});

test('generateClientRequestId produces valid worker-compatible request identifiers', () => {
  const id1 = generateClientRequestId();
  const id2 = generateClientRequestId();
  assert.notEqual(id1, id2);
  assert.match(id1, /^[A-Za-z0-9_-]{8,128}$/);
  assert.match(id2, /^[A-Za-z0-9_-]{8,128}$/);
});

test('saveDictatedQuoteAsDraft forwards clientRequestId and does not swallow failures', async () => {
  const receivedPayloads: any[] = [];
  const draftQuote: Quote = {
    id: 0,
    number: 'BROUILLON',
    title: 'Peinture salon',
    clientId: 42,
    status: 'Brouillon',
    vatRate: 10,
    validUntil: '2026-12-31',
    createdAt: '2026-12-19',
    totalHT: 1000,
    totalTTC: 1100,
    depositPercent: 30,
    discountPercent: 0,
    isSubcontracting: false,
    includePhotosInPdf: false,
    lines: [{ designation: 'Peinture', qty: 1, unit: 'forfait', unitPrice: 1000 }],
    photos: [],
    clientSignature: '',
    clientSignedAt: '',
    quoteTemplate: 'classique',
  };

  const saved = await saveDictatedQuoteAsDraft({
    result: { draftQuote, client: null, clientCreated: false },
    profile: baseProfile,
    clientRequestId: 'req-voice-12345',
    createQuote: async (payload) => {
      receivedPayloads.push(payload);
      return { ...draftQuote, id: 101, number: 'DEV-2026-001' };
    },
  });

  assert.equal(saved.id, 101);
  assert.equal(receivedPayloads.length, 1);
  assert.equal(receivedPayloads[0].clientRequestId, 'req-voice-12345');

  await assert.rejects(
    () =>
      saveDictatedQuoteAsDraft({
        result: { draftQuote, client: null, clientCreated: false },
        profile: baseProfile,
        clientRequestId: 'req-voice-99999',
        createQuote: async () => {
          throw Object.assign(new Error(TRIAL_LIMIT_REACHED_MESSAGE), {
            code: 'TRIAL_LIMIT_REACHED',
          });
        },
      }),
    /5 devis gratuits/,
  );
});
