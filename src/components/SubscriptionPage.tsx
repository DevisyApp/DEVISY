import { useState } from 'react';
import { Sparkles, ShieldCheck, Mic, FileText, Send, Zap, ArrowRight } from 'lucide-react';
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
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col justify-center items-center px-4 py-12 font-sans selection:bg-slate-200">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
        
        {/* Left Column: Emotion, Promise & Bento ROI */}
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800">
            <Sparkles className="w-3.5 h-3.5 text-slate-700" />
            <span>L&apos;outil des artisans qui ne veulent plus travailler le soir</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.15] text-slate-900">
            Vos devis bouclés en 2 minutes, <span className="text-slate-600">depuis le chantier.</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Fini les soirées perdues sur la paperasse. Devisy automatise vos devis par la voix, vos factures et vos signatures en un clin d&apos;œil.
          </p>

          {/* Bento ROI Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs relative overflow-hidden">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-900 font-bold text-base">
                💡
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Le Calcul Rentabilité</h3>
                <p className="text-sm font-bold text-slate-900 mt-1">
                  1 seul devis accepté = 1 an de Devisy rentabilisé.
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  À 21,90 € / mois, l&apos;application se paie dès votre premier petit chantier de la semaine.
                </p>
              </div>
            </div>
          </div>

          {/* Feature List */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-800">Dictée vocale IA instantanée</span>
            </div>

            <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-800">PDF sans filigrane à votre image</span>
            </div>

            <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                <Send className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-800">Envoi WhatsApp / Email en 1 clic</span>
            </div>

            <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-800">Zéro prise de tête administrative</span>
            </div>
          </div>
        </div>

        {/* Right Column: Clean White Subscription Card */}
        <div className="lg:col-span-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm relative">
            <div className="text-center pb-6 border-b border-slate-100">
              <span className="inline-block px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 text-[11px] font-bold uppercase tracking-widest mb-3">
                Offre Unique Artisan
              </span>
              <h2 className="text-2xl font-bold text-slate-900">Devisy Pro</h2>
              <p className="text-xs text-slate-600 mt-1">Tout inclus, sans mauvaise surprise</p>

              {/* Monthly / Annual Selector */}
              <div className="mt-4 mb-4 flex items-center justify-center bg-slate-100 p-1 rounded-xl border border-slate-200 max-w-[260px] mx-auto">
                <button
                  type="button"
                  onClick={() => setBillingInterval('annual')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    billingInterval === 'annual' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Annuel</span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${billingInterval === 'annual' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                    -20%
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setBillingInterval('monthly')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    billingInterval === 'monthly' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Mensuel
                </button>
              </div>

              <div className="mt-3 flex items-baseline justify-center gap-1.5">
                <span className="text-4xl font-extrabold text-slate-900 tracking-tight tabular-nums">
                  {billingInterval === 'annual' ? '18,25 €' : '21,90 €'}
                </span>
                <span className="text-xs text-slate-600 font-medium">/ mois</span>
              </div>
              <p className="text-[11px] text-slate-600 font-medium mt-1.5">
                {billingInterval === 'annual' ? '219,00 € / an (soit 2 mois offerts)' : '21,90 € / mois (sans engagement)'}
              </p>
            </div>

            <div className="py-6 space-y-4">
              <button
                type="button"
                onClick={handleStripeCheckout}
                className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.985] text-sm font-semibold text-white shadow-xs transition-all flex items-center justify-center gap-2 group cursor-pointer"
              >
                <span>Passer à Devisy Pro</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>

              <div className="text-[11px] text-slate-600 text-center bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                💡 Vous pouvez entrer un code promo au moment du paiement sur Stripe.
              </div>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-slate-200"></div>
                <span className="flex-shrink mx-4 text-slate-400 text-xs font-medium">OU</span>
                <div className="flex-grow border-t border-slate-200"></div>
              </div>

              {/* Promo code form */}
              <form onSubmit={handleApplyPromo} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                    Vous avez reçu un code d&apos;essai gratuit (7 jours) ?
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="Ex: DEVISY7J"
                      className="flex-1 h-10 px-3.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 uppercase tracking-widest font-mono focus:outline-none focus:border-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-white transition-colors cursor-pointer shrink-0"
                    >
                      {busy ? 'Vérif...' : 'Débloquer'}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs text-red-600 font-medium bg-red-50 border border-red-200 rounded-xl p-2.5">
                    {errorMsg}
                  </p>
                )}
              </form>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-center gap-2 text-[11px] text-slate-600">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-700 shrink-0" />
              <span>Paiement sécurisé SSL &amp; Données conformes RGPD</span>
            </div>
          </div>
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
