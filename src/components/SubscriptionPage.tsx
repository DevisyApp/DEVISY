import { useState } from 'react';
import { Sparkles, ShieldCheck, Check, ArrowRight, LockKeyhole, ArrowLeft, X } from 'lucide-react';
import { formatTrialCounterText, FREE_TRIAL_QUOTE_LIMIT } from '../lib/trial.ts';
import type { ArtisanProfile } from '../types.ts';

interface SubscriptionPageProps {
  user: {
    id: string;
    email?: string | null;
  };
  limitReached?: boolean;
  freeQuotesUsed?: number;
  freeQuotesLimit?: number;
  onClose?: () => void;
  onSubscribed: (updatedProfile?: ArtisanProfile) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function SubscriptionPage({
  user,
  limitReached = false,
  freeQuotesUsed = 0,
  freeQuotesLimit = FREE_TRIAL_QUOTE_LIMIT,
  onClose,
  onSubscribed,
  onToast,
}: SubscriptionPageProps) {
  const [promoCode, setPromoCode] = useState('');
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual'>('annual');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) {
      setErrorMsg('Veuillez entrer un code promo valide.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await apiFetchPromo(promoCode.trim());
      if (res.success) {
        onToast(res.message || 'Accès Pro activé ! Bienvenue sur Ardictevo Pro.', 'success');
        onSubscribed(res.profile);
      } else {
        const errText = res.error || "Ce code promo n'est pas valide.";
        setErrorMsg(errText);
        onToast(errText, 'error');
      }
    } catch (err: any) {
      const errText = err?.message || 'Impossible de vérifier le code pour le moment, veuillez réessayer.';
      setErrorMsg(errText);
      onToast(errText, 'error');
    } finally {
      setBusy(false);
    }
  };

  const buildStripeLink = (baseUrl: string) => {
    const queryParams: string[] = [];
    if (user?.id) {
      queryParams.push(`client_reference_id=${encodeURIComponent(user.id)}`);
    }
    if (user?.email) {
      queryParams.push(`prefilled_email=${encodeURIComponent(user.email)}`);
    }
    if (queryParams.length === 0) return baseUrl;
    const separator = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${separator}${queryParams.join('&')}`;
  };

  const STRIPE_LINKS = {
    monthly: buildStripeLink('https://buy.stripe.com/test_dRmcN5cje2fOgIn2Qvfbq00'),
    annual: buildStripeLink('https://buy.stripe.com/test_dRmbJ1972cUs63JaiXfbq01'),
  };

  const handleStripeCheckout = () => {
    const url = STRIPE_LINKS[billingInterval];
    const planName = billingInterval === 'annual' ? '239,00 € / an' : '24,90 € / mois';
    onToast(`Redirection vers le paiement Stripe (${planName})...`, 'info');
    setTimeout(() => {
      window.location.href = url;
    }, 800);
  };

  const trialCounterLabel = formatTrialCounterText(freeQuotesUsed, freeQuotesLimit);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#0B172C] flex flex-col justify-between items-center px-4 py-6 sm:py-10 font-sans selection:bg-[#FFF1ED]">
      {/* Top Header Logo */}
      <div className="w-full max-w-2xl mx-auto flex items-center justify-between gap-3 pb-5 border-b border-[#E6E0D4]">
        <div className="flex items-center gap-2.5">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Retour à mes devis</span>
              <span className="sm:hidden">Retour</span>
            </button>
          )}
          <div className="w-10 h-10 rounded-xl bg-white border border-[#E6E0D4] p-1 flex items-center justify-center shadow-xs">
            <img
              src="/assets/aistudio/IMG_3698_9386ef0c.png"
              alt="ARDICTEVO"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="text-base font-black tracking-[0.12em] text-[#0B172C]">ARDICTEVO</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 bg-[#FFF1ED] border border-[#FAD8CF] px-3 py-1.5 rounded-full text-xs font-bold text-[#C84326]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#E85D3F]" />
            <span>Paiement 100% Sécurisé</span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer les offres"
              className="w-9 h-9 rounded-xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="max-w-2xl w-full mx-auto space-y-6 my-auto py-7">
        {/* Header Title */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#FFF1ED] border border-[#FAD8CF] text-xs font-bold text-[#C84326]">
            <Sparkles className="w-3.5 h-3.5 text-[#E85D3F]" />
            <span>{limitReached ? `Essai gratuit terminé • ${trialCounterLabel}` : trialCounterLabel}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[#0B172C]">
            {limitReached
              ? 'Passez à Ardictevo Pro pour créer de nouveaux devis'
              : 'Choisissez votre formule Ardictevo Pro'}
          </h1>
          <p className="text-sm text-[#4A5568] max-w-lg mx-auto leading-relaxed">
            {limitReached
              ? 'Vous avez utilisé vos 5 devis gratuits. Vos devis déjà créés restent consultables, modifiables et téléchargeables en PDF à tout moment.'
              : 'Débloquez la création illimitée de devis à tout moment avec l’offre mensuelle ou annuelle.'}
          </p>
        </div>

        {/* Centered Structured Offer Card */}
        <div className="bg-white border border-[#E6E0D4] rounded-[28px] p-5 sm:p-8 shadow-[0_20px_50px_-15px_rgba(11,23,44,0.12)] space-y-6">
          {/* Two Visible Plan Cards: Monthly & Annual with prices and conditions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => setBillingInterval('monthly')}
              className={`text-left rounded-2xl p-4 sm:p-5 border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                billingInterval === 'monthly'
                  ? 'border-[#E85D3F] bg-[#FFF1ED]/60 shadow-sm'
                  : 'border-[#E6E0D4] bg-[#FAF8F5] hover:border-[#C9C0B1]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B172C]">
                  Offre Mensuelle
                </span>
                <span
                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                    billingInterval === 'monthly' ? 'border-[#E85D3F] bg-[#E85D3F]' : 'border-[#C9C0B1]'
                  }`}
                >
                  {billingInterval === 'monthly' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                </span>
              </div>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-black text-[#0B172C] tabular-nums">24,90 €</span>
                  <span className="text-xs font-bold text-[#718096]">/ mois</span>
                </div>
                <p className="text-xs text-[#4A5568] mt-1.5 font-medium leading-relaxed">
                  Facturation mensuelle (24,90 €/mois). Sans engagement, résiliable à tout moment.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setBillingInterval('annual')}
              className={`text-left rounded-2xl p-4 sm:p-5 border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 relative ${
                billingInterval === 'annual'
                  ? 'border-[#E85D3F] bg-[#FFF1ED]/70 shadow-sm'
                  : 'border-[#E6E0D4] bg-[#FAF8F5] hover:border-[#C9C0B1]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B172C]">
                    Offre Annuelle
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-[#E85D3F] text-white font-extrabold tabular-nums">
                    -20%
                  </span>
                </div>
                <span
                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                    billingInterval === 'annual' ? 'border-[#E85D3F] bg-[#E85D3F]' : 'border-[#C9C0B1]'
                  }`}
                >
                  {billingInterval === 'annual' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                </span>
              </div>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-black text-[#0B172C] tabular-nums">19,92 €</span>
                  <span className="text-xs font-bold text-[#718096]">/ mois</span>
                </div>
                <p className="text-xs text-[#4A5568] mt-1.5 font-medium leading-relaxed tabular-nums">
                  Facturé 239,00 € par an (soit 2 mois offerts). Renouvelable annuellement, résiliable avant échéance.
                </p>
              </div>
            </button>
          </div>

          {/* Bullet points with coral check icons */}
          <div className="py-4 border-y border-[#E6E0D4] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-5 h-5 rounded-full bg-[#FFF1ED] text-[#E85D3F] flex items-center justify-center shrink-0 border border-[#FAD8CF]">
                <Check className="w-3 h-3 stroke-[3]" />
              </div>
              <span className="text-xs font-semibold text-[#0B172C]">Devis illimités par dictée vocale ou saisie</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-5 h-5 rounded-full bg-[#FFF1ED] text-[#E85D3F] flex items-center justify-center shrink-0 border border-[#FAD8CF]">
                <Check className="w-3 h-3 stroke-[3]" />
              </div>
              <span className="text-xs font-semibold text-[#0B172C]">Devis PDF professionnels avec votre logo</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-5 h-5 rounded-full bg-[#FFF1ED] text-[#E85D3F] flex items-center justify-center shrink-0 border border-[#FAD8CF]">
                <Check className="w-3 h-3 stroke-[3]" />
              </div>
              <span className="text-xs font-semibold text-[#0B172C]">Envoi instantané par WhatsApp &amp; Email</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-5 h-5 rounded-full bg-[#FFF1ED] text-[#E85D3F] flex items-center justify-center shrink-0 border border-[#FAD8CF]">
                <Check className="w-3 h-3 stroke-[3]" />
              </div>
              <span className="text-xs font-semibold text-[#0B172C]">Signature électronique sur place et à distance</span>
            </div>
          </div>

          {/* Checkout Action */}
          <div className="space-y-4">
            <button
              type="button"
              onClick={handleStripeCheckout}
              className="w-full h-12 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] active:scale-[0.985] text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(232,93,63,0.45)] transition-all flex items-center justify-center gap-2 group cursor-pointer tabular-nums"
            >
              <span>
                Choisir l&apos;offre {billingInterval === 'annual' ? 'annuelle (239,00 € / an)' : 'mensuelle (24,90 € / mois)'}
              </span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-full h-11 rounded-2xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] transition-colors cursor-pointer"
              >
                Continuer à consulter mes devis existants
              </button>
            )}

            {/* Promo code form */}
            <form onSubmit={handleApplyPromo} className="space-y-2 pt-3 border-t border-[#E6E0D4]">
              <label className="block text-xs font-bold text-[#0B172C]">
                Vous avez un code promo ?
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="Ex: DEVISY-BOSS-2026"
                  className="flex-1 h-11 px-3.5 bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl text-xs text-[#0B172C] placeholder:text-[#718096] uppercase tracking-widest font-mono focus:outline-none focus:border-[#0B172C] focus:bg-white transition-colors"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 h-11 rounded-2xl bg-[#0B172C] hover:bg-[#142544] disabled:opacity-50 text-xs font-bold text-white transition-colors cursor-pointer shrink-0"
                >
                  {busy ? 'Vérif...' : 'Débloquer'}
                </button>
              </div>
              {errorMsg && (
                <p className="text-xs text-rose-700 font-medium bg-rose-50 border border-rose-200 rounded-2xl p-3">
                  {errorMsg}
                </p>
              )}
            </form>
          </div>

          <div className="pt-4 border-t border-[#E6E0D4] flex items-center justify-center gap-2 text-xs text-[#718096] font-medium text-center">
            <LockKeyhole className="w-4 h-4 text-[#E85D3F] shrink-0" />
            <span>Paiement sécurisé par Stripe — Sans engagement sur l&apos;offre mensuelle, aucun prélèvement automatique sans votre accord</span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="w-full max-w-2xl mx-auto pt-6 border-t border-[#E6E0D4] flex items-center justify-between text-xs text-[#718096]">
        <span>© 2026 Ardictevo Pro</span>
        <div className="flex items-center gap-1.5 font-medium">
          <ShieldCheck className="w-4 h-4 text-[#E85D3F]" />
          <span>Hébergé en France / RGPD</span>
        </div>
      </div>
    </div>
  );
}

async function apiFetchPromo(
  code: string,
): Promise<{ success: boolean; message?: string; profile?: ArtisanProfile; error?: string }> {
  try {
    const { supabase } = await import('../lib/supabase.ts');
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;

    const res = await fetch('/api/promo/apply', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data.error || "Ce code promo n'est pas valide." };
    }
    return {
      success: true,
      message: typeof data.message === 'string' ? data.message : undefined,
      profile: data.profile as ArtisanProfile | undefined,
    };
  } catch {
    return { success: false, error: 'Impossible de vérifier le code pour le moment, veuillez réessayer.' };
  }
}
