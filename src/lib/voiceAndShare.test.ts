/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuoteA4Sheet } from '../components/QuoteA4Sheet.tsx';
import { createQuotePdfBlob } from './pdf.ts';
import { getInitialQuoteFormState } from './quoteForm.ts';
import {
  buildClientSignatureUrl,
  extractShareToken,
  extractShareTokenFromSearch,
  isValidShareToken,
} from './quoteShare.ts';
import { saveDictatedQuoteAsDraft, type VoiceGenerationResult } from './voiceFlow.ts';
import type { ArtisanProfile, Client, Quote } from '../types.ts';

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
  defaultQuoteTemplate: 'moderne',
};

const sampleClient: Client = {
  id: 42,
  name: 'Jean Dupont',
  phone: '0601020304',
  email: 'jean.dupont@example.fr',
  address: '8 avenue République, 69002 Lyon',
};

function makeVoiceResult(): VoiceGenerationResult {
  return {
    client: sampleClient,
    clientCreated: false,
    draftQuote: {
      id: 0,
      number: 'BROUILLON',
      title: 'Réfection tableau électrique',
      clientId: null,
      status: 'Brouillon',
      vatRate: 10,
      validUntil: '2026-06-15',
      createdAt: '2026-05-16',
      totalHT: 890,
      totalTTC: 979,
      depositPercent: 30,
      discountPercent: 5,
      isSubcontracting: false,
      includePhotosInPdf: false,
      lines: [
        {
          designation: 'Remplacement tableau 3 rangées',
          qty: 1,
          unit: 'forfait',
          unitPrice: 740,
        },
        {
          designation: 'Contrôle mise à la terre',
          qty: 3,
          unit: 'h',
          unitPrice: 50,
        },
      ],
      photos: [],
      clientSignature: '',
      clientSignedAt: '',
      quoteTemplate: 'classique',
    },
  };
}

test('1. Parcours devis vocal : enregistre en Brouillon sans finalisation et génère le PDF A4', async () => {
  const voiceResult = makeVoiceResult();
  const capturedPayloads: Record<string, any>[] = [];

  const saved = await saveDictatedQuoteAsDraft({
    result: voiceResult,
    profile: sampleProfile,
    createQuote: async (payload) => {
      capturedPayloads.push(payload);
      return {
        id: 501,
        number: 'DEV-2026-051',
        ...payload,
        createdAt: payload.createdAt || '2026-05-16',
        discountPercent: payload.discountPercent ?? 0,
        isSubcontracting: payload.isSubcontracting ?? false,
        clientSignature: payload.clientSignature || '',
        clientSignedAt: payload.clientSignedAt || '',
        quoteTemplate: payload.quoteTemplate || 'moderne',
      };
    },
  });

  const capturedPayload = capturedPayloads[0];
  assert.ok(capturedPayload);
  assert.equal(capturedPayload.status, 'Brouillon');
  assert.equal(capturedPayload.clientId, 42);
  assert.equal(capturedPayload.title, 'Réfection tableau électrique');
  assert.equal(capturedPayload.discountPercent, 5);
  assert.equal(capturedPayload.quoteTemplate, 'moderne');
  assert.equal(saved.id, 501);
  assert.equal(saved.number, 'DEV-2026-051');
  assert.equal(saved.status, 'Brouillon');

  // Vérifie que le vrai PDF et la feuille A4 mobile/aperçu sont générés sans erreur
  const { blob, filename } = createQuotePdfBlob(saved, sampleProfile, sampleClient);
  assert.ok(blob.size > 500);
  assert.match(filename, /DEV-2026-051/);

  const html = renderToStaticMarkup(
    createElement(QuoteA4Sheet, {
      quote: saved,
      profile: sampleProfile,
      client: sampleClient,
    }),
  );
  assert.ok(html.includes('DEV-2026-051'));
  assert.ok(html.includes('Jean Dupont'));
  assert.ok(html.includes('Remplacement tableau 3 rangées'));
  assert.ok(html.includes('Solde fin de travaux'));
});

test('1b. Parcours devis vocal : en cas d’échec de sauvegarde, propage l’erreur et conserve le brouillon dicté', async () => {
  const voiceResult = makeVoiceResult();

  await assert.rejects(
    () =>
      saveDictatedQuoteAsDraft({
        result: voiceResult,
        profile: sampleProfile,
        createQuote: async () => {
          throw new Error('Erreur réseau simulée');
        },
      }),
    /Erreur réseau simulée/,
  );

  // Le contenu dicté en cache reste intact pour réessai
  assert.equal(voiceResult.draftQuote.title, 'Réfection tableau électrique');
  assert.equal(voiceResult.draftQuote.lines.length, 2);
});

test('2. Bouton Modifier depuis la prévisualisation : réouvre le devis enregistré sans perte', () => {
  const savedQuote: Quote = {
    id: 501,
    number: 'DEV-2026-051',
    title: 'Réfection tableau électrique',
    clientId: 42,
    status: 'Brouillon',
    vatRate: 10,
    validUntil: '2026-06-15',
    createdAt: '2026-05-16',
    totalHT: 845.5,
    totalTTC: 930.05,
    depositPercent: 30,
    discountPercent: 5,
    isSubcontracting: false,
    includePhotosInPdf: false,
    lines: makeVoiceResult().draftQuote.lines,
    photos: [],
    clientSignature: '',
    clientSignedAt: '',
    quoteTemplate: 'moderne',
  };

  const formState = getInitialQuoteFormState({
    mode: 'edit',
    quote: savedQuote,
    profile: sampleProfile,
  });

  assert.equal(formState.isEdit, true);
  assert.equal(formState.status, 'Brouillon');
  assert.equal(formState.title, 'Réfection tableau électrique');
  assert.equal(formState.clientId, '42');
  assert.equal(formState.discountPercent, '5');
  assert.equal(formState.lines.length, 2);
});

test('3. Lien de signature client : rejette les IDs séquentiels et génère une URL /signer/<token>', () => {
  assert.equal(isValidShareToken('123'), false);
  assert.equal(isValidShareToken('42'), false);
  assert.equal(isValidShareToken('short_tok'), false);
  assert.equal(isValidShareToken('bad token with spaces!'), false);

  const validToken = 'aB3dE6gH9jK2mN5pQ8rT1vX4yZ7cF0hL';
  assert.equal(isValidShareToken(validToken), true);

  const shareUrl = buildClientSignatureUrl('https://ardictevo.fr/', validToken);
  assert.equal(shareUrl, `https://ardictevo.fr/signer/${validToken}`);
  assert.equal(buildClientSignatureUrl('https://ardictevo.fr', '123'), '');
});

test('4. Ouverture du lien public : extrait les jetons valides (/signer/TOKEN et ?sign=TOKEN) et rend le devis A4 signé', () => {
  const validToken = 'aB3dE6gH9jK2mN5pQ8rT1vX4yZ7cF0hL';

  assert.equal(extractShareToken(`/signer/${validToken}`, ''), validToken);
  assert.equal(extractShareToken('', `?sign=${validToken}`), validToken);
  assert.equal(extractShareTokenFromSearch(`?sign=${validToken}`), validToken);
  assert.equal(extractShareTokenFromSearch('?quote=501'), '');
  assert.equal(extractShareTokenFromSearch('?sign=501'), '');
  assert.equal(extractShareTokenFromSearch(''), '');

  const signedPublicQuote: Quote = {
    id: 0, // ID masqué sur la route publique
    number: 'DEV-2026-051',
    title: 'Réfection tableau électrique',
    clientId: 42,
    status: 'Accepté',
    vatRate: 10,
    validUntil: '2026-06-15',
    createdAt: '2026-05-16',
    totalHT: 890,
    totalTTC: 979,
    depositPercent: 30,
    discountPercent: 0,
    isSubcontracting: false,
    includePhotosInPdf: false,
    lines: makeVoiceResult().draftQuote.lines,
    photos: [],
    clientSignature: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    clientSignedAt: '2026-05-17',
    quoteTemplate: 'classique',
  };

  const publicHtml = renderToStaticMarkup(
    createElement(QuoteA4Sheet, {
      quote: signedPublicQuote,
      profile: sampleProfile,
      client: sampleClient,
    }),
  );
  assert.ok(publicHtml.includes('DEV-2026-051'));
  assert.ok(publicHtml.includes('Le client'));
  assert.ok(publicHtml.includes('Bon pour accord — Signé le 17/05/2026'));
  assert.ok(publicHtml.includes('Signature client'));

  const { blob } = createQuotePdfBlob(signedPublicQuote, sampleProfile, sampleClient);
  assert.ok(blob.size > 500);
});
