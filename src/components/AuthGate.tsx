import { useState } from 'react';
import { Mail, Lock, ArrowRight, CheckCircle2, Sparkles, ShieldCheck, Mic, FileText } from 'lucide-react';
import { supabase } from '../lib/supabase.ts';

interface AuthGateProps {
  loading: boolean;
}

export function AuthGate({ loading }: AuthGateProps) {
  const [authMethod, setAuthMethod] = useState<'google' | 'email'>('google');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [emailMode, setEmailMode] = useState<'password' | 'magic'>('password');
  
  // Email / Phone state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleGoogleAuth = async () => {
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    } catch (err: any) {
      setError(err?.message || 'Connexion Google impossible. Veuillez réessayer.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Veuillez renseigner votre email et mot de passe.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setSuccessMsg('Compte créé ! Vérifiez vos emails ou connectez-vous.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err: any) {
      setError(err?.message || "Erreur lors de l'authentification. Vérifiez vos informations.");
    } finally {
      setBusy(false);
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError('Veuillez entrer votre adresse email professionnelle.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) throw error;
      setSuccessMsg('Lien magique envoyé par email ! Vérifiez votre boîte de réception.');
    } catch (err: any) {
      setError(err?.message || "Erreur lors de l'envoi du lien magique.");
    } finally {
      setBusy(false);
    }
  };



  if (loading) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#0B1120] flex flex-col items-center justify-center px-6">
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-[#2563EB] flex items-center justify-center shadow-xl shadow-[#2563EB]/30 mb-4">
            <span className="text-white font-black text-2xl tracking-tighter">D</span>
          </div>
          <p className="text-sm font-extrabold text-white tracking-tight">DEVISY</p>
          <p className="text-xs text-slate-400 mt-1">Chargement de votre espace...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto min-h-screen bg-[#060A14] flex flex-col justify-between px-5 py-6 sm:border-x sm:border-[#26334D]/50 overflow-hidden relative selection:bg-[#2563EB]/30 text-white">
      {/* Background ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-[#2563EB]/10 blur-3xl"
      />

      {/* Header - Logo + DEVISY name on left, Sécurisé Pro on right */}
      <div className="relative pt-2">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/Firefly_4c131486.png"
              alt="DEVISY"
              className="w-11 h-11 rounded-xl object-cover"
              style={{ mixBlendMode: 'lighten' }}
            />
            <span className="text-lg font-black tracking-wider text-white font-sans">DEVISY</span>
          </div>
          <div className="flex items-center gap-1.5 bg-[#161F30] border border-[#26334D] px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-200 shadow-sm">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Sécurisé Pro</span>
          </div>
        </div>

        {/* Title & Subtitle - Aligned left */}
        <div className="space-y-2">
          <h1 className="text-[28px] sm:text-[32px] font-black tracking-tight leading-[1.15] text-white">
            L&apos;outil n°1 des artisans pour vos devis et factures.
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed font-normal">
            Gagnez 1h par jour sur vos chantiers avec la dictée vocale et des devis prêts en 30 secondes.
          </p>
        </div>
      </div>

      {/* 2 Cards side-by-side with top alignment, depth and icon halos */}
      <div className="grid grid-cols-2 gap-3.5 my-5">
        <div className="bg-gradient-to-b from-[#162035] to-[#0F1626] border border-blue-500/25 rounded-[22px] p-4 flex flex-col justify-start shadow-[0_6px_20px_rgba(0,0,0,0.4)]">
          <div className="w-9 h-9 rounded-xl bg-blue-600/20 text-blue-400 flex items-center justify-center border border-blue-500/40 shadow-[0_0_12px_rgba(37,99,235,0.35)] mb-3">
            <Mic className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-white tracking-tight">Dictée Vocale</p>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">Parlez, le devis se remplit.</p>
          </div>
        </div>

        <div className="bg-gradient-to-b from-[#162035] to-[#0F1626] border border-emerald-500/25 rounded-[22px] p-4 flex flex-col justify-start shadow-[0_6px_20px_rgba(0,0,0,0.4)]">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.35)] mb-3">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-white tracking-tight">PDF Pro &amp; Signatures</p>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">Devis PDF, signature sur place &amp; facturation.</p>
          </div>
        </div>
      </div>

      {/* Login Block at bottom */}
      <div className="bg-[#101728] border border-[#232F48] rounded-[28px] p-5 space-y-4 shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
        {/* Switcher: Connexion / Créer un compte */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#0A0F1D] border border-[#232F48]">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); setSuccessMsg(''); }}
            className={`h-10 rounded-xl text-xs font-bold transition-all ${
              mode === 'login' ? 'bg-[#2563EB] text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            Connexion
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError(''); setSuccessMsg(''); }}
            className={`h-10 rounded-xl text-xs font-bold transition-all ${
              mode === 'signup' ? 'bg-[#2563EB] text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            Créer un compte
          </button>
        </div>

        {/* 2 Choice Buttons: Google, Email */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => { setAuthMethod('google'); setError(''); setSuccessMsg(''); }}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              authMethod === 'google' ? 'bg-[#18233C] text-white border border-blue-500/40' : 'text-slate-400 hover:text-white bg-[#0A0F1D]/60 border border-[#232F48]'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path fill="currentColor" d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.78 4.2 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.28s4.01 8.98 8.97 8.98c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.39z" />
            </svg>
            <span>Google</span>
          </button>

          <button
            type="button"
            onClick={() => { setAuthMethod('email'); setError(''); setSuccessMsg(''); }}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              authMethod === 'email' ? 'bg-[#18233C] text-white border border-blue-500/40' : 'text-slate-400 hover:text-white bg-[#0A0F1D]/60 border border-[#232F48]'
            }`}
          >
            <Mail className="w-4 h-4 shrink-0" />
            <span>Email</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span className="leading-snug">{successMsg}</span>
          </div>
        )}

        {/* Dynamic Forms based on selected Auth Method */}
        {authMethod === 'google' && (
          <div className="space-y-3 pt-1">
            <p className="text-xs text-slate-300 text-center leading-relaxed">
              Connexion ultra-rapide et sécurisée en un clic avec votre compte Google.
            </p>
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={busy}
              className="w-full h-12 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 active:scale-[0.985] text-xs font-bold text-white shadow-lg shadow-[#2563EB]/35 transition-all flex items-center justify-center gap-2.5"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path fill="currentColor" d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.78 4.2 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.28s4.01 8.98 8.97 8.98c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.39z" />
              </svg>
              <span>{busy ? 'Connexion...' : 'Continuer avec Google'}</span>
            </button>
          </div>
        )}

        {authMethod === 'email' && (
          <div className="space-y-3 pt-1">
            <div className="flex rounded-xl bg-[#0A0F1D] p-1 border border-[#232F48] text-[11px] mb-2">
              <button
                type="button"
                onClick={() => { setEmailMode('password'); setError(''); setSuccessMsg(''); }}
                className={`flex-1 py-1 rounded-lg font-semibold transition-colors ${emailMode === 'password' ? 'bg-[#18233C] text-white' : 'text-slate-400 hover:text-white'}`}
              >
                Par Mot de passe
              </button>
              <button
                type="button"
                onClick={() => { setEmailMode('magic'); setError(''); setSuccessMsg(''); }}
                className={`flex-1 py-1 rounded-lg font-semibold transition-colors flex items-center justify-center gap-1 ${emailMode === 'magic' ? 'bg-[#18233C] text-blue-400' : 'text-slate-400 hover:text-white'}`}
              >
                <Sparkles className="w-3 h-3 text-blue-400" />
                <span>Lien Magique</span>
              </button>
            </div>

            {emailMode === 'password' ? (
              <form onSubmit={handleEmailAuth} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">Email professionnel</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="artisan@plomberie.fr"
                      className="w-full h-10 bg-[#0A0F1D] border border-[#232F48] rounded-xl pl-10 pr-4 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">Mot de passe</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-10 bg-[#0A0F1D] border border-[#232F48] rounded-xl pl-10 pr-4 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 active:scale-[0.985] text-xs font-bold text-white shadow-lg shadow-[#2563EB]/35 transition-all flex items-center justify-center gap-2 mt-2"
                >
                  <span>{busy ? 'Traitement...' : mode === 'login' ? 'Se connecter' : 'Créer le compte'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleMagicLink} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">Email professionnel</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="artisan@plomberie.fr"
                      className="w-full h-10 bg-[#0A0F1D] border border-[#232F48] rounded-xl pl-10 pr-4 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Lien de connexion instantané par email.</p>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 active:scale-[0.985] text-xs font-bold text-white shadow-lg shadow-[#2563EB]/35 transition-all flex items-center justify-center gap-2 mt-2"
                >
                  <Sparkles className="w-4 h-4 text-blue-200" />
                  <span>{busy ? 'Envoi en cours...' : 'Envoyer le lien magique'}</span>
                </button>
              </form>
            )}
          </div>
        )}



        {/* Bottom Mention with green shield */}
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-3 border-t border-[#232F48]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Données chiffrées &amp; conformes RGPD</span>
        </div>
      </div>
    </div>
  );
}
