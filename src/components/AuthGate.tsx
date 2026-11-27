import { useState, useEffect } from 'react';
import { 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  signInWithPhoneNumber,
  RecaptchaVerifier,
  ConfirmationResult
} from 'firebase/auth';
import { motion } from 'motion/react';
import { FileText, Mic, ShieldCheck, Wrench, Mail, Lock, Phone, ArrowRight, CheckCircle2 } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase.ts';

interface AuthGateProps {
  loading: boolean;
}

export function AuthGate({ loading }: AuthGateProps) {
  const [authMethod, setAuthMethod] = useState<'google' | 'email' | 'phone'>('google');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  
  // Email state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Phone state
  const [phoneNumber, setPhoneNumber] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (authMethod === 'phone' && !window.recaptchaVerifier) {
      try {
        window.recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
          size: 'invisible',
          callback: () => {}
        });
      } catch (e) {
        console.error('Recaptcha init error:', e);
      }
    }
  }, [authMethod]);

  const handleGoogleAuth = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setError('Fenêtre de connexion fermée avant validation.');
      } else {
        setError('Connexion Google impossible. Veuillez réessayer.');
      }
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
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        setError('Cet email est déjà utilisé. Veuillez vous connecter.');
      } else if (err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password' || err?.code === 'auth/user-not-found') {
        setError('Email ou mot de passe incorrect.');
      } else if (err?.code === 'auth/weak-password') {
        setError('Le mot de passe doit contenir au moins 6 caractères.');
      } else {
        setError("Erreur lors de l'authentification. Vérifiez vos informations.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber) {
      setError('Veuillez entrer votre numéro de téléphone (ex: +33612345678).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const appVerifier = window.recaptchaVerifier;
      const formattedPhone = phoneNumber.startsWith('+') ? phoneNumber : `+33${phoneNumber.replace(/^0/, '')}`;
      const confirmation = await signInWithPhoneNumber(auth, formattedPhone, appVerifier);
      setConfirmationResult(confirmation);
      setSuccessMsg('Code SMS envoyé avec succès.');
    } catch (err: any) {
      console.error(err);
      setError("Envoi du SMS impossible. Vérifiez le format du numéro (ex: +33 6 12 34 56 78).");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verificationCode || !confirmationResult) {
      setError('Veuillez entrer le code reçu par SMS.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await confirmationResult.confirm(verificationCode);
    } catch (err: any) {
      setError('Code de validation incorrect ou expiré.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#0B1120] flex flex-col items-center justify-center px-6 sm:border-x sm:border-[#26334D]/50">
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-[#2563EB] flex items-center justify-center shadow-xl shadow-[#2563EB]/30 mb-4">
            <Wrench className="w-8 h-8 text-white" />
          </div>
          <p className="text-lg font-extrabold text-white tracking-tight">DEVISY</p>
          <p className="text-xs text-slate-400 mt-1.5">Chargement de votre espace...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto min-h-screen bg-[#0B1120] flex flex-col justify-between px-6 py-8 sm:border-x sm:border-[#26334D]/50 overflow-hidden relative">
      {/* Background ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-[#2563EB]/15 blur-3xl"
      />

      {/* Header - Static */}
      <div className="relative pt-2">
        <div className="flex items-center justify-between mb-4">
          <div className="w-12 h-12 rounded-2xl overflow-hidden bg-transparent flex items-center justify-center shadow-lg shadow-blue-500/20">
            <img
              src="/assets/aistudio/2026_11_27-12_37_30-google-nano-banana-2.1_a200cde5.png"
              alt="DEVISY"
              className="w-full h-full object-cover"
              style={{ mixBlendMode: 'lighten' }}
            />
          </div>
          <div className="flex items-center gap-1.5 bg-[#161F30] border border-[#26334D] px-3 py-1 rounded-full text-[11px] font-medium text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Sécurisé Pro</span>
          </div>
        </div>
        <h1 className="text-[26px] font-extrabold text-white tracking-tight leading-tight">
          L&apos;outil n°1 des artisans pour vos devis et factures.
        </h1>
        <p className="text-xs text-slate-400 mt-2 leading-relaxed">
          Gagnez 1h par jour sur vos chantiers avec la dictée vocale : créez vos devis et factures en 30 secondes.
        </p>
      </div>

      {/* Value props - Static */}
      <div className="grid grid-cols-2 gap-3 my-4">
        <div className="bg-[#161F30] border border-[#26334D] rounded-2xl p-3 flex flex-col gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#2563EB]/15 text-[#60A5FA] flex items-center justify-center">
            <Mic className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">Dictée Vocale</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Parlez, le devis se remplit.</p>
          </div>
        </div>

        <div className="bg-[#161F30] border border-[#26334D] rounded-2xl p-3 flex flex-col gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">PDF Pro &amp; Signatures</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Devis, signature sur place &amp; facturation.</p>
          </div>
        </div>
      </div>

      {/* Auth Card - Static */}
      <div className="bg-[#161F30] border border-[#26334D] rounded-[24px] p-5 space-y-4 relative shadow-2xl">
        {/* Login / Signup Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0F172A] border border-[#26334D]/70">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); setSuccessMsg(''); }}
            className={`h-8 rounded-lg text-xs font-bold transition-colors ${
              mode === 'login' ? 'bg-[#2563EB] text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Connexion
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError(''); setSuccessMsg(''); }}
            className={`h-8 rounded-lg text-xs font-bold transition-colors ${
              mode === 'signup' ? 'bg-[#2563EB] text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Créer un compte
          </button>
        </div>

        {/* Method selector tabs */}
        <div className="flex gap-1.5 border-b border-[#26334D] pb-3">
          <button
            type="button"
            onClick={() => { setAuthMethod('google'); setError(''); setSuccessMsg(''); }}
            className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${
              authMethod === 'google' ? 'bg-[#2563EB]/20 text-[#60A5FA] border border-[#2563EB]/40' : 'text-slate-400 hover:text-white bg-[#0F172A]/50'
            }`}
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
              <path fill="currentColor" d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.78 4.2 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.28s4.01 8.98 8.97 8.98c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.39z" />
            </svg>
            <span>Google</span>
          </button>

          <button
            type="button"
            onClick={() => { setAuthMethod('email'); setError(''); setSuccessMsg(''); }}
            className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${
              authMethod === 'email' ? 'bg-[#2563EB]/20 text-[#60A5FA] border border-[#2563EB]/40' : 'text-slate-400 hover:text-white bg-[#0F172A]/50'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Email</span>
          </button>

          <button
            type="button"
            onClick={() => { setAuthMethod('phone'); setError(''); setSuccessMsg(''); }}
            className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${
              authMethod === 'phone' ? 'bg-[#2563EB]/20 text-[#60A5FA] border border-[#2563EB]/40' : 'text-slate-400 hover:text-white bg-[#0F172A]/50'
            }`}
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Téléphone</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Google Form */}
        {authMethod === 'google' && (
          <div className="space-y-3 pt-1">
            <p className="text-xs text-slate-300 text-center">
              Connexion ultra-rapide et sécurisée en un clic avec votre compte Google.
            </p>
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={busy}
              className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 active:scale-[0.985] text-xs font-bold text-white shadow-lg shadow-[#2563EB]/30 transition-all flex items-center justify-center gap-2.5"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path fill="currentColor" d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.78 4.2 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.28s4.01 8.98 8.97 8.98c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.39z" />
              </svg>
              <span>{busy ? 'Connexion...' : mode === 'login' ? 'Continuer avec Google' : "S'inscrire avec Google"}</span>
            </button>
          </div>
        )}

        {/* Email & Password Form */}
        {authMethod === 'email' && (
          <form onSubmit={handleEmailAuth} className="space-y-3 pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Adresse email professionnelle</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="artisan@plomberie.fr"
                  className="w-full h-10 bg-[#0F172A] border border-[#26334D] rounded-xl pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Mot de passe</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-10 bg-[#0F172A] border border-[#26334D] rounded-xl pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 active:scale-[0.985] text-xs font-bold text-white shadow-lg shadow-[#2563EB]/30 transition-all flex items-center justify-center gap-2 mt-2"
            >
              <span>{busy ? 'Traitement...' : mode === 'login' ? 'Se connecter' : "Créer le compte entreprise"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* Phone / SMS Form */}
        {authMethod === 'phone' && (
          <div className="space-y-3 pt-1">
            <div id="recaptcha-container"></div>
            
            {!confirmationResult ? (
              <form onSubmit={handleSendCode} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">Numéro de téléphone mobile</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="06 12 34 56 78"
                      className="w-full h-10 bg-[#0F172A] border border-[#26334D] rounded-xl pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Format français accepté (ex: 06... ou +336...)</p>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 active:scale-[0.985] text-xs font-bold text-white shadow-lg shadow-[#2563EB]/30 transition-all flex items-center justify-center gap-2"
                >
                  <span>{busy ? 'Envoi du code...' : 'Recevoir le code SMS'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyCode} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">Code reçu par SMS (6 chiffres)</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value)}
                    placeholder="123456"
                    className="w-full h-10 bg-[#0F172A] border border-[#26334D] rounded-xl px-3 text-center tracking-widest font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 active:scale-[0.985] text-xs font-bold text-white shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center gap-2"
                >
                  <span>{busy ? 'Vérification...' : 'Valider et se connecter'}</span>
                  <CheckCircle2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmationResult(null)}
                  className="w-full text-center text-[11px] text-slate-400 hover:text-white pt-1"
                >
                  Modifier le numéro de téléphone
                </button>
              </form>
            )}
          </div>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-2 border-t border-[#26334D]/50">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Données chiffrées &amp; conformes RGPD</span>
        </div>
      </div>
    </div>
  );
}

declare global {
  interface Window {
    recaptchaVerifier: any;
  }
}
