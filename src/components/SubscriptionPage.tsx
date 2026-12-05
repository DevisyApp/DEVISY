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
    <div className="min-h-screen bg-[#030712] text-slate-100 flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden font-sans selection:bg-[#2563EB]/30">
      {/* Background glowing gradients */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/20 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-amber-500/15 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
        
        {/* Left Column: Emotion, Promise & Bento ROI */}
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-xs font-semibold text-blue-400">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>L&apos;outil des artisans qui ne veulent plus travailler le soir</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.1] text-white">
            Vos devis bouclés en 2 minutes, <span className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 bg-clip-text text-transparent">depuis le chantier.</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
            Fini les soirées perdues sur la paperasse. Devisy automatise vos devis par la voix, vos factures et vos signatures en un clin d&apos;œil.
          </p>

          {/* Bento ROI Card */}
          <div className="bg-[#0B132B]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-5 shadow-2xl relative overflow-hidden">
            <div className="absolute -right-10 -bottom-10 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400 font-bold text-lg">
                💡
              </div>
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">Le Calcul Rentabilité</h3>
                <p className="text-base font-extrabold text-amber-300 mt-1">
                  1 seul devis accepté = 1 an de Devisy rentabilisé.
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  À 21,90 € / mois, l&apos;application se paie dès votre premier petit chantier de la semaine.
                </p>
              </div>
            </div>
          </div>

          {/* Feature List with glowing icons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="flex items-center gap-3 bg-[#0A1020]/60 border border-white/5 rounded-xl px-4 py-3">
              <div className="w-8 h-8 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-200">Dictée vocale IA instantanée</span>
            </div>

            <div className="flex items-center gap-3 bg-[#0A1020]/60 border border-white/5 rounded-xl px-4 py-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-200">PDF sans filigrane à votre image</span>
            </div>

            <div className="flex items-center gap-3 bg-[#0A1020]/60 border border-white/5 rounded-xl px-4 py-3">
              <div className="w-8 h-8 rounded-lg bg-purple-500/15 text-purple-400 flex items-center justify-center shrink-0">
                <Send className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-200">Envoi WhatsApp / Email en 1 clic</span>
            </div>

            <div className="flex items-center gap-3 bg-[#0A1020]/60 border border-white/5 rounded-xl px-4 py-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-200">Zéro prise de tête administrative</span>
            </div>
          </div>
        </div>

        {/* Right Column: Obsidian Subscription Card */}
        <div className="lg:col-span-5">
          <div className="bg-[#0B1222]/90 backdrop-blur-2xl border border-white/10 rounded-[28px] p-6 sm:p-8 shadow-[0_0_60px_rgba(0,0,0,0.8)] relative">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent" />

            <div className="text-center pb-6 border-b border-white/10">
              <span className="inline-block px-3 py-1 rounded-full bg-blue-500/15 text-blue-400 text-xs font-bold uppercase tracking-widest mb-3">
                Offre Unique Artisan
              </span>
              <h2 className="text-2xl font-black text-white">Devisy Pro</h2>
              <p className="text-xs text-slate-400 mt-1">Tout inclus, sans mauvaise surprise</p>

              {/* Monthly / Annual Selector */}
              <div className="mt-4 mb-4 flex items-center justify-center bg-[#060A14] p-1 rounded-xl border border-white/10 max-w-[260px] mx-auto">
                <button
                  type="button"
                  onClick={() => setBillingInterval('annual')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    billingInterval === 'annual' ? 'bg-[#2563EB] text-white shadow-md' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span>Annuel</span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-extrabold ${billingInterval === 'annual' ? 'bg-white/20 text-white' : 'bg-emerald-500/20 text-emerald-400'}`}>
                    -20%
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setBillingInterval('monthly')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    billingInterval === 'monthly' ? 'bg-[#2563EB] text-white shadow-md' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Mensuel
                </button>
              </div>

              <div className="mt-3 flex items-baseline justify-center gap-1.5">
                <span className="text-5xl font-black text-white tracking-tight">
                  {billingInterval === 'annual' ? '18,25 €' : '21,90 €'}
                </span>
                <span className="text-xs text-slate-400 font-medium">/ mois</span>
              </div>
              <p className="text-[11px] text-emerald-400 font-semibold mt-1.5">
                {billingInterval === 'annual' ? '219,00 € / an (soit 2 mois offerts)' : '21,90 € / mois (sans engagement)'}
              </p>
            </div>

            <div className="py-6 space-y-4">
              <button
                type="button"
                onClick={handleStripeCheckout}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-600 active:scale-[0.985] text-sm font-bold text-white shadow-xl shadow-blue-600/35 transition-all flex items-center justify-center gap-2 group cursor-pointer"
              >
                <span>Passer à Devisy Pro</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>

              <div className="text-[11px] text-slate-400 text-center bg-blue-500/10 border border-blue-500/20 rounded-xl p-2">
                💡 Vous pouvez entrer un code promo au moment du paiement sur Stripe.
              </div>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-white/10"></div>
                <span className="flex-shrink mx-4 text-slate-500 text-xs font-medium">OU</span>
                <div className="flex-grow border-t border-white/10"></div>
              </div>

              {/* Promo code form */}
              <form onSubmit={handleApplyPromo} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Vous avez reçu un code d&apos;essai gratuit (7 jours) ?
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="Ex: DEVISY7J"
                      className="flex-1 h-10 px-3.5 bg-[#060A14] border border-white/10 rounded-xl text-xs text-white placeholder:text-slate-500 uppercase tracking-widest font-mono focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-bold text-white border border-white/10 transition-colors cursor-pointer shrink-0"
                    >
                      {busy ? 'Vérif...' : 'Débloquer'}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs text-red-400 font-medium bg-red-500/10 border border-red-500/20 rounded-xl p-2.5">
                    {errorMsg}
                  </p>
                )}
              </form>
            </div>

            <div className="pt-4 border-t border-white/10 flex items-center justify-center gap-2 text-[11px] text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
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
