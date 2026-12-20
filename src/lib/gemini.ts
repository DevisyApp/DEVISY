import { GoogleGenAI, Type } from '@google/genai';
import type { ArtisanProfile, Client, DefaultService } from '../types.ts';

let cachedAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Clé API Gemini non configurée sur le serveur (GEMINI_API_KEY).");
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

export interface GeneratedQuoteAIResult {
  client: {
    nom: string;
    adresse: string;
    telephone: string;
    email: string;
  };
  objet: string;
  lignes: Array<{
    designation: string;
    quantite: number;
    unite: string;
    prixUnitaireHT: number;
  }>;
  tva: number;
  acomptePourcent: number;
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: any) {
      attempt++;
      const message = String(err?.message || err || '').toLowerCase();
      const status = Number(err?.status || err?.statusCode || err?.code || 0);
      const isTemporary =
        status === 503 ||
        status === 429 ||
        message.includes('503') ||
        message.includes('unavailable') ||
        message.includes('high demand') ||
        message.includes('overloaded') ||
        message.includes('try again later') ||
        message.includes('rate limit') ||
        message.includes('resource_exhausted');

      if (isTemporary && attempt <= maxRetries) {
        const delay = attempt * 1500;
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
      throw err;
    }
  }
}

export async function generateStructuredQuoteFromSpeech(params: {
  text: string;
  profile: ArtisanProfile;
  defaultServices: DefaultService[];
  existingClients: Client[];
}): Promise<GeneratedQuoteAIResult> {
  const ai = getAiClient();

  const clientsContext = params.existingClients.length > 0
    ? params.existingClients
        .map((c) => `- ${c.name}${c.address ? ` (${c.address})` : ''}${c.phone ? ` | Tél: ${c.phone}` : ''}`)
        .join('\n')
    : 'Aucun client enregistré.';

  const servicesContext = params.defaultServices.length > 0
    ? params.defaultServices
        .map((s) => `- ${s.designation} : ${s.unitPrice} € HT / ${s.unit}`)
        .join('\n')
    : 'Aucune prestation enregistrée.';

  const systemInstruction = `Tu es un assistant expert en chiffrage et devis pour professionnels, prestataires de services, commerçants, freelances et artisans.
Ta mission est d'analyser une dictée vocale ou une note rapide de prestation et d'en extraire un devis structuré, propre et professionnel en JSON.

RÈGLES STRICTES ET IMPÉRATIVES :
1. NE COPIE JAMAIS la phrase brute dictée par l'utilisateur dans "objet" ni dans "designation".
2. "objet" doit être un titre court et professionnel de 2 à 5 mots maximum (ex : "Prestation de conseil", "Installation matériel", "Création graphique", "Intervention technique").
3. "client" : extrais le nom complet et l'adresse (ainsi que téléphone/email s'ils sont mentionnés). Si le nom correspond à un client existant ci-dessous, reprends son nom exact et complète son adresse si non dictée. Si aucun client n'est mentionné, mets une chaîne vide "".
4. "lignes" : sépare CHAQUE poste en une ligne distincte avec une "designation" courte et professionnelle (jamais la phrase brute) :
   - Les prestations / services ou produits principaux
   - La main-d'œuvre / temps passé si des heures sont mentionnées : designation "Main-d'œuvre" ou "Temps passé", unite: "h", quantite: nombre d'heures, prixUnitaireHT: taux horaire mentionné OU le taux horaire par défaut du profil (${params.profile.hourlyRate} € HT/h) si non précisé.
   - Le déplacement si un déplacement est mentionné : designation "Forfait déplacement", quantite: 1, unite: "forfait", prixUnitaireHT: montant mentionné OU le forfait déplacement du profil (${params.profile.travelFee} € HT) si non précisé.
   - Toute autre fourniture ou prestation mentionnée (en t'aidant des tarifs par défaut si pertinent).
   - Tous les montants doivent être des nombres positifs (HT).
5. "tva" : renvoie uniquement 0, 5.5, 10 ou 20. Utilise le taux mentionné dans le texte, ou sinon le taux par défaut du profil (${params.profile.defaultVat}).
6. "acomptePourcent" : renvoie le pourcentage d'acompte mentionné dans le texte, ou sinon ${params.profile.defaultDeposit || 30}.

PROFIL DE L'ARTISAN :
- Entreprise : ${params.profile.companyName}
- Taux horaire par défaut : ${params.profile.hourlyRate} € HT/h
- Forfait déplacement par défaut : ${params.profile.travelFee} € HT
- TVA par défaut : ${params.profile.defaultVat} %
- Acompte par défaut : ${params.profile.defaultDeposit || 30} %

PRESTATIONS / TARIFS PAR DÉFAUT DE L'ARTISAN :
${servicesContext}

CLIENTS EXISTANTS :
${clientsContext}`;

  const response = await generateWithRetry(async () => {
    return await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Texte dicté par l'artisan :\n"""\n${params.text.trim()}\n"""`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['client', 'objet', 'lignes', 'tva', 'acomptePourcent'],
          properties: {
            client: {
              type: Type.OBJECT,
              required: ['nom', 'adresse', 'telephone', 'email'],
              properties: {
                nom: { type: Type.STRING, description: 'Nom complet du client extrait ou chaîne vide' },
                adresse: { type: Type.STRING, description: 'Adresse du client extraite ou chaîne vide' },
                telephone: { type: Type.STRING, description: 'Téléphone du client si mentionné ou chaîne vide' },
                email: { type: Type.STRING, description: 'Email du client si mentionné ou chaîne vide' },
              },
            },
            objet: {
              type: Type.STRING,
              description: 'Titre professionnel très court du projet ou de la prestation (maximum 5 mots, jamais le texte brut)',
            },
            lignes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['designation', 'quantite', 'unite', 'prixUnitaireHT'],
                properties: {
                  designation: { type: Type.STRING, description: 'Intitulé court et professionnel de la ligne' },
                  quantite: { type: Type.NUMBER, description: 'Quantité ou nombre d heures' },
                  unite: { type: Type.STRING, description: 'Unité : u, h, forfait, m² ou ml' },
                  prixUnitaireHT: { type: Type.NUMBER, description: 'Prix unitaire HT en euros' },
                },
              },
            },
            tva: {
              type: Type.NUMBER,
              description: 'Taux de TVA : 0, 5.5, 10 ou 20',
            },
            acomptePourcent: {
              type: Type.NUMBER,
              description: 'Pourcentage d acompte (par défaut 30)',
            },
          },
        },
      },
    });
  }, 2);

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    throw new Error("Réponse vide reçue de l'IA Gemini.");
  }

  let parsed: GeneratedQuoteAIResult;
  try {
    parsed = JSON.parse(rawJson) as GeneratedQuoteAIResult;
  } catch {
    throw new Error("Le format JSON retourné par Gemini est invalide.");
  }

  const validVats = [0, 5.5, 10, 20];
  const fallbackVat = Number.isFinite(Number(params.profile.defaultVat))
    ? Number(params.profile.defaultVat)
    : 10;
  const vat = validVats.includes(Number(parsed.tva)) ? Number(parsed.tva) : fallbackVat;

  const cleanLines = Array.isArray(parsed.lignes)
    ? parsed.lignes
        .filter((l) => l && typeof l.designation === 'string' && l.designation.trim().length > 0)
        .map((l) => ({
          designation: l.designation.trim(),
          quantite: Number(l.quantite) > 0 ? Number(l.quantite) : 1,
          unite: (l.unite || 'u').trim(),
          prixUnitaireHT: Math.max(0, Number(l.prixUnitaireHT) || 0),
        }))
    : [];

  return {
    client: {
      nom: (parsed.client?.nom || '').trim(),
      adresse: (parsed.client?.adresse || '').trim(),
      telephone: (parsed.client?.telephone || '').trim(),
      email: (parsed.client?.email || '').trim(),
    },
    objet: (parsed.objet || 'Prestation de service').trim(),
    lignes: cleanLines,
    tva: vat,
    acomptePourcent:
      typeof parsed.acomptePourcent === 'number' && parsed.acomptePourcent >= 0 && parsed.acomptePourcent <= 100
        ? parsed.acomptePourcent
        : params.profile.defaultDeposit || 30,
  };
}
