import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileCheck2, Loader2, PenTool } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDateFr, formatMoneySpaced, getStatusStyle } from '../lib/format.ts';
import { exportQuoteToPdf } from '../lib/pdf.ts';
import { QuoteA4Sheet } from './QuoteA4Sheet.tsx';
import { SignaturePad } from './SignaturePad.tsx';
import type { ArtisanProfile, Client, Quote } from '../types.ts';

interface PublicQuoteSignViewProps {
  token: string;
}

export function PublicQuoteSignView({ token }: PublicQuoteSignViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [profile, setProfile] = useState<ArtisanProfile | null>(null);
  const [client, setClient] = useState<Client | null>(null);

  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [signError, setSignError] = useState('');
  const [signSuccess, setSignSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .getPublicQuoteByToken(token)
      .then((data) => {
        if (!active) return;
        setQuote(data.quote);
        setClient(data.client);
        setProfile({
          companyName: data.profile.companyName || 'Entreprise',
          initials: data.profile.initials || '',
          siret: data.profile.siret || '',
          address: data.profile.address || '',
          phone: data.profile.phone || '',
          email: data.profile.email || '',
          defaultVat: data.quote.vatRate,
          hourlyRate: 0,
          travelFee: 0,
          defaultDeposit: data.quote.depositPercent,
          signatureDataUrl: data.profile.signatureDataUrl || '',
          logoDataUrl: data.profile.logoDataUrl || '',
          theme: 'light',
          defaultQuoteTemplate: data.profile.defaultQuoteTemplate || data.quote.quoteTemplate || 'classique',
        });
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.message || 'Impossible de charger ce devis.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleSignSubmit = async () => {
    if (!quote || submitting) return;
    if (!signatureDataUrl) {
      setSignError('Veuillez signer dans le cadre ci-dessus avant de valider.');
      return;
    }

    setSubmitting(true);
    setSignError('');
    try {
      const res = await api.signPublicQuote(token, signatureDataUrl);
      setQuote(res.quote);
      setSignSuccess(true);
    } catch (err: any) {
      setSignError(err?.message || "Impossible d'enregistrer votre signature.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] text-[#0B172C] flex flex-col items-center justify-center p-6">
        <div className="bg-white border border-[#E6E0D4] rounded-3xl p-8 max-w-sm w-full text-center space-y-3 shadow-sm">
          <Loader2 className="w-8 h-8 animate-spin text-[#E85D3F] mx-auto" />
          <p className="text-sm font-bold text-[#0B172C]">Chargement du devis...</p>
          <p className="text-xs text-[#718096]">Préparation du document et de l&apos;espace de signature.</p>
        </div>
      </div>
    );
  }

  if (error || !quote || !profile) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] text-[#0B172C] flex flex-col items-center justify-center p-6">
        <div className="bg-white border border-[#E6E0D4] rounded-3xl p-7 max-w-md w-full text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold text-[#0B172C]">Devis introuvable</h1>
            <p className="text-xs sm:text-sm text-[#4A5568] leading-relaxed">
              {error || 'Ce lien de devis est invalide, expiré ou a été supprimé.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const isAlreadySigned = Boolean(quote.clientSignature);
  const statusStyle = getStatusStyle(quote.status);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#0B172C] pb-12">
      {/* En-tête client */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 backdrop-blur-xl border-b border-[#E6E0D4] px-4 sm:px-6 lg:px-10 py-3">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-extrabold font-mono text-[#0B172C] bg-[#F2EDE4] border border-[#E6E0D4] px-2.5 py-1 rounded-lg">
                {quote.number}
              </span>
              <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-md ${statusStyle.pill}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dot}`} />
                {quote.status}
              </span>
            </div>
            <h1 className="text-sm sm:text-base font-extrabold text-[#0B172C] mt-1 truncate">
              {profile.companyName} — {quote.title || 'Devis'}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => exportQuoteToPdf(quote, profile, client)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] flex items-center gap-2 cursor-pointer transition-colors shadow-2xs"
          >
            <Download className="w-4 h-4 text-[#E85D3F]" />
            <span>Télécharger le PDF</span>
          </button>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-7 grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-start">
        {/* Aperçu A4 du devis */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#718096]">
              Document du devis (Format A4)
            </span>
            <span className="text-xs font-extrabold text-[#E85D3F] tabular-nums">
              Total TTC : {formatMoneySpaced(quote.totalTTC)}
            </span>
          </div>
          <QuoteA4Sheet quote={quote} profile={profile} client={client} />
        </div>

        {/* Bloc signature client */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
          {isAlreadySigned ? (
            <div className="bg-white border border-emerald-200 rounded-3xl p-5 sm:p-6 space-y-4 shadow-[0_10px_30px_-15px_rgba(16,185,129,0.2)]">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[#0B172C]">
                    {signSuccess ? 'Merci, votre devis est signé !' : 'Devis accepté et signé'}
                  </h2>
                  <p className="text-xs text-[#4A5568] mt-0.5">
                    Signé électroniquement {quote.clientSignedAt ? `le ${formatDateFr(quote.clientSignedAt)}` : ''} avec la mention « Bon pour accord ».
                  </p>
                </div>
              </div>

              <div className="bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-3 flex items-center justify-center">
                <img
                  src={quote.clientSignature}
                  alt="Signature client"
                  className="max-h-28 object-contain"
                />
              </div>

              <button
                type="button"
                onClick={() => exportQuoteToPdf(quote, profile, client)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)] cursor-pointer transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger le PDF signé</span>
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#E6E0D4] rounded-3xl p-5 sm:p-6 space-y-4 shadow-[0_12px_32px_-16px_rgba(11,23,44,0.12)]">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <PenTool className="w-4 h-4 text-[#E85D3F]" />
                  <h2 className="text-base font-extrabold text-[#0B172C]">Accepter et signer le devis</h2>
                </div>
                <p className="text-xs text-[#4A5568] leading-relaxed">
                  Vérifiez les prestations et le montant total ({formatMoneySpaced(quote.totalTTC)} TTC), puis signez ci-dessous pour valider votre accord.
                </p>
              </div>

              <SignaturePad
                value={signatureDataUrl}
                onChange={(url) => {
                  setSignatureDataUrl(url);
                  if (url) setSignError('');
                }}
                height={150}
                placeholder="Signez ici au doigt ou à la souris"
                helperText="En signant, vous apposez la mention « Bon pour accord » sur ce devis."
              />

              {signError && (
                <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3 text-xs text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{signError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={submitting || !signatureDataUrl}
                onClick={handleSignSubmit}
                className="w-full min-h-[46px] px-5 py-3 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)] cursor-pointer transition-all"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enregistrement de la signature...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Accepter et signer le devis</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
