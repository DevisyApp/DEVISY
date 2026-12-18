/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { getInitialQuoteFormState } from './quoteForm.ts';
import type { ArtisanProfile, Quote } from '../types.ts';

const sampleProfile: ArtisanProfile = {
  companyName: 'Atelier Martin',
  initials: 'AM',
  siret: '12345678900012',
  address: '12 rue des Artisans, 69000 Lyon',
  phone: '0612345678',
  email: 'contact@atelier-martin.fr',
  defaultVat: 10,
  hourlyRate: 55,
  travelFee: 40,
  defaultDeposit: 30,
  signatureDataUrl: '',
  theme: 'light',
  defaultQuoteTemplate: 'classique',
};

test('Case 1: manual blank quote creation initializes empty fields and profile defaults', () => {
  const state = getInitialQuoteFormState({
    mode: 'create',
    quote: null,
    profile: sampleProfile,
  });

  assert.equal(state.isEdit, false);
  assert.equal(state.title, '');
  assert.equal(state.status, 'Brouillon');
  assert.equal(state.clientId, '');
  assert.equal(state.vatRate, 10);
  assert.equal(state.totalHT, '');
  assert.equal(state.totalTTC, '');
  assert.equal(state.depositPercent, '30');
  assert.equal(state.discountPercent, '0');
  assert.equal(state.isSubcontracting, false);
  assert.equal(state.includePhotosInPdf, false);
  assert.deepEqual(state.lines, []);
  assert.deepEqual(state.photos, []);
  assert.equal(state.clientSignature, '');
  assert.equal(state.clientSignedAt, '');
  assert.match(state.createdAt, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(state.validUntil, /^\d{4}-\d{2}-\d{2}$/);
});

test('Case 1b: manual blank quote creation respects prefillClientId when provided', () => {
  const state = getInitialQuoteFormState({
    mode: 'create',
    quote: null,
    prefillClientId: 18,
    profile: { ...sampleProfile, defaultVat: 20, defaultDeposit: 40 },
  });

  assert.equal(state.isEdit, false);
  assert.equal(state.clientId, '18');
  assert.equal(state.vatRate, 20);
  assert.equal(state.depositPercent, '40');
});

test('Case 2: voice-dictated draftQuote prefills all form fields in create mode without switching to edit mode', () => {
  const draftQuote: Quote = {
    id: 0,
    number: 'BROUILLON',
    title: 'Rénovation complète salle de bain',
    clientId: null,
    status: 'Brouillon',
    vatRate: 20,
    validUntil: '2026-06-15',
    createdAt: '2026-05-16',
    totalHT: 1450,
    totalTTC: 1740,
    depositPercent: 35,
    discountPercent: 5,
    isSubcontracting: false,
    includePhotosInPdf: false,
    lines: [
      {
        designation: 'Dépose ancien receveur et carrelage',
        qty: 1,
        unit: 'forfait',
        unitPrice: 450,
      },
      {
        designation: 'Pose douche à l’italienne',
        qty: 2,
        unit: 'j',
        unitPrice: 500,
      },
    ],
    photos: [],
    clientSignature: '',
    clientSignedAt: '',
    quoteTemplate: 'classique',
  };

  const state = getInitialQuoteFormState({
    mode: 'create',
    quote: draftQuote,
    prefillClientId: 42,
    profile: sampleProfile,
  });

  assert.equal(state.isEdit, false);
  assert.equal(state.title, 'Rénovation complète salle de bain');
  assert.equal(state.status, 'Brouillon');
  assert.equal(state.clientId, '42');
  assert.equal(state.vatRate, 20);
  assert.equal(state.createdAt, '2026-05-16');
  assert.equal(state.validUntil, '2026-06-15');
  assert.equal(state.totalHT, '1450');
  assert.equal(state.totalTTC, '1740');
  assert.equal(state.depositPercent, '35');
  assert.equal(state.discountPercent, '5');
  assert.equal(state.lines.length, 2);
  assert.deepEqual(state.lines, draftQuote.lines);

  // Editing prefilled lines before saving must not mutate the source draftQuote
  state.lines[0].unitPrice = 600;
  assert.equal(draftQuote.lines[0].unitPrice, 450);
});

test('Case 2b: voice-dictated draftQuote preserves zero VAT / zero deposit and explicit quote.clientId', () => {
  const draftQuote: Quote = {
    id: 0,
    number: 'BROUILLON',
    title: 'Dépannage électrique',
    clientId: 77,
    status: 'Brouillon',
    vatRate: 0,
    validUntil: '2026-06-15',
    createdAt: '2026-05-16',
    totalHT: 220,
    totalTTC: 220,
    depositPercent: 0,
    discountPercent: 0,
    isSubcontracting: false,
    includePhotosInPdf: false,
    lines: [{ designation: 'Remplacement disjoncteur', qty: 1, unit: 'u', unitPrice: 220 }],
    photos: [],
    clientSignature: '',
    clientSignedAt: '',
    quoteTemplate: 'classique',
  };

  const state = getInitialQuoteFormState({
    mode: 'create',
    quote: draftQuote,
    prefillClientId: 99,
    profile: sampleProfile,
  });

  assert.equal(state.isEdit, false);
  assert.equal(state.clientId, '77');
  assert.equal(state.vatRate, 0);
  assert.equal(state.depositPercent, '0');
});

test('Case 3: editing an existing quote initializes all persisted fields and sets isEdit = true', () => {
  const existingQuote: Quote = {
    id: 105,
    number: 'DEV-2026-004',
    title: 'Peinture séjour et couloir',
    clientId: 12,
    status: 'Envoyé',
    vatRate: 10,
    validUntil: '2026-07-01',
    createdAt: '2026-06-01',
    totalHT: 900,
    totalTTC: 990,
    depositPercent: 25,
    discountPercent: 10,
    isSubcontracting: true,
    includePhotosInPdf: true,
    lines: [{ designation: 'Peinture 2 couches', qty: 45, unit: 'm²', unitPrice: 20 }],
    photos: [{ name: 'salon.jpg', dataUrl: 'data:image/jpeg;base64,abc' }],
    clientSignature: 'data:image/png;base64,sig',
    clientSignedAt: '2026-06-02',
    quoteTemplate: 'moderne',
  };

  const state = getInitialQuoteFormState({
    mode: 'edit',
    quote: existingQuote,
    profile: sampleProfile,
  });

  assert.equal(state.isEdit, true);
  assert.equal(state.title, 'Peinture séjour et couloir');
  assert.equal(state.status, 'Envoyé');
  assert.equal(state.clientId, '12');
  assert.equal(state.vatRate, 10);
  assert.equal(state.createdAt, '2026-06-01');
  assert.equal(state.validUntil, '2026-07-01');
  assert.equal(state.totalHT, '900');
  assert.equal(state.totalTTC, '990');
  assert.equal(state.depositPercent, '25');
  assert.equal(state.discountPercent, '10');
  assert.equal(state.isSubcontracting, true);
  assert.equal(state.includePhotosInPdf, true);
  assert.equal(state.lines.length, 1);
  assert.equal(state.photos.length, 1);
  assert.equal(state.clientSignature, 'data:image/png;base64,sig');
  assert.equal(state.clientSignedAt, '2026-06-02');
});
