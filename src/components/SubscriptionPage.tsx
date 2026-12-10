import { useState } from 'react';
import { Sparkles, ShieldCheck, Check, ArrowRight, LockKeyhole, FileText, Mic } from 'lucide-react';
import type { ArtisanProfile } from '../types.ts';

interface SubscriptionPageProps {
  user: {
    id: string;
    email?: string | null;
  };
  onSubscribed: (updatedProfile?: ArtisanProfile) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function SubscriptionPage({ user, onSubscribed, onToast }: SubscriptionPageProps) {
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
        onToast(res.message || 'Accès Pro activé ! Bienvenue sur Devisy Pro.', 'success');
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
    const planName = billingInterval === 'annual' ? '219,00 € / an' : '21,90 € / mois';
    onToast(`Redirection vers le paiement Stripe (${planName})...`, 'info');
    setTimeout(() => {
      window.location.href = url;
    }, 800);
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col justify-between items-center px-4 py-10 font-sans selection:bg-orange-100">
      
      {/* Top Header Logo */}
      <div className="w-full max-w-xl mx-auto flex items-center justify-between pb-6 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <img
            src="/assets/aistudio/IMG_3601_9c967dc6.png"
            alt="DEVISY"
            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shadow-xs"
          />
          <span className="text-base font-extrabold tracking-tight text-slate-900">DEVISY</span>
        </div>
        <div className="flex items-center gap-1.5 bg-orange-50 border border-orange-200 px-3 py-1 rounded-full text-xs font-semibold text-orange-700">
          <ShieldCheck className="w-3.5 h-3.5 text-orange-600" />
          <span>Paiement 100% Sécurisé</span>
        </div>
      </div>

      <div className="max-w-xl w-full mx-auto space-y-8 my-auto py-8">
        
        {/* Header Title */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-orange-50 border border-orange-200 text-xs font-bold text-orange-700">
            <Sparkles className="w-3.5 h-3.5 text-orange-500" />
            <span>Accès complet illimité</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900">
            Choisissez votre formule Devisy Pro
          </h1>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Simplifiez la création de vos devis et gagnez des heures sur vos chantiers dès aujourd&apos;hui.
          </p>
        </div>

        {/* Centered Structured Offer Card */}
        <div className="bg-white border-2 border-slate-200 rounded-3xl p-6 sm:p-8 shadow-md relative overflow-hidden">
          
          <div className="text-center pb-6 border-b border-slate-100 space-y-4">
            <span className="inline-block px-3 py-1 rounded-lg bg-orange-500 text-white text-xs font-bold uppercase tracking-wider shadow-xs">
              Formule Unique Artisan
            </span>

            {/* Monthly / Annual Toggle */}
            <div className="flex items-center justify-center bg-slate-100 p-1.5 rounded-2xl border border-slate-200 max-w-[280px] mx-auto">
              <button
                type="button"
                onClick={() => setBillingInterval('annual')}
                className={`flex-1 py-2 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  billingInterval === 'annual' ? 'bg-orange-500 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Annuel</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${billingInterval === 'annual' ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'}`}>
                  -20%
                </span>
              </button>
              <button
                type="button"
                onClick={() => setBillingInterval('monthly')}
                className={`flex-1 py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  billingInterval === 'monthly' ? 'bg-orange-500 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mensuel
              </button>
            </div>

            <div className="mt-4 flex items-baseline justify-center gap-1.5">
              <span className="text-5xl font-black text-slate-900 tracking-tight tabular-nums">
                {billingInterval === 'annual' ? '18,25 €' : '21,90 €'}
              </span>
              <span className="text-xs text-slate-500 font-bold">/ mois</span>
            </div>
            <p className="text-xs text-slate-500 font-medium">
              {billingInterval === 'annual' ? 'Facturé 219,00 € par an (soit 2 mois offerts)' : 'Sans engagement, résiliable à tout moment'}
            </p>
          </div>

          {/* Bullet points with orange check icons */}
          <div className="py-6 space-y-3.5">
            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 border border-orange-200">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
              <span className="text-xs font-bold text-slate-800">Dictée vocale IA illimitée sur chantier</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 border border-orange-200">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
              <span className="text-xs font-bold text-slate-800">Devis PDF professionnels sans filigrane avec votre logo</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 border border-orange-200">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
              <span className="text-xs font-bold text-slate-800">Envoi instantané par WhatsApp &amp; Email</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 border border-orange-200">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
              <span className="text-xs font-bold text-slate-800">Signature électronique sur place</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 border border-orange-200">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
              <span className="text-xs font-bold text-slate-800">Support prioritaire artisan 7j/7</span>
            </div>
          </div>

          {/* Checkout Action */}
          <div className="space-y-4 pt-2">
            <button
              type="button"
              onClick={handleStripeCheckout}
              className="w-full h-12 rounded-2xl bg-orange-500 hover:bg-orange-600 active:scale-[0.985] text-sm font-bold text-white shadow-md shadow-orange-500/25 transition-all flex items-center justify-center gap-2 group cursor-pointer"
            >
              <span>Passer à Devisy Pro ({billingInterval === 'annual' ? '219,00 € / an' : '21,90 € / mois'})</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>

            {/* Promo code form */}
            <form onSubmit={handleApplyPromo} className="space-y-2 pt-2 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-700">
                Vous avez un code d&apos;essai gratuit (7 jours) ou un code promo ?
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="Ex: DEVISY-BOSS-2026"
                  className="flex-1 h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-900 placeholder:text-slate-400 uppercase tracking-widest font-mono focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-bold text-white transition-colors cursor-pointer shrink-0 shadow-xs"
                >
                  {busy ? 'Vérif...' : 'Débloquer'}
                </button>
              </div>
              {errorMsg && (
                <p className="text-xs text-red-600 font-medium bg-red-50 border border-red-200 rounded-2xl p-3">
                  {errorMsg}
                </p>
              )}
            </form>
          </div>

          <div className="pt-5 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500 mt-6 font-medium">
            <LockKeyhole className="w-4 h-4 text-orange-500 shrink-0" />
            <span>Paiement sécurisé par Stripe — Sans engagement, résiliable à tout moment</span>
          </div>

        </div>

      </div>

      {/* Footer */}
      <div className="w-full max-w-xl mx-auto pt-6 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
        <span>© 2026 Devisy Pro</span>
        <div className="flex items-center gap-1.5 font-medium">
          <ShieldCheck className="w-4 h-4 text-orange-500" />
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
