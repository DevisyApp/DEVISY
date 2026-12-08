import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Mail,
  Lock,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Mic,
  FileText,
  Check,
} from 'lucide-react';
import { supabase } from '../lib/supabase.ts';

interface AuthGateProps {
  loading: boolean;
  initialError?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatAuthError(err: unknown, fallback: string): string {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err && typeof (err as any).message === 'string'
      ? (err as any).message
      : '';
  const msg = raw.trim();
  const lower = msg.toLowerCase();

  if (!msg) return fallback;
  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
    return 'Email ou mot de passe incorrect. Vérifiez vos identifiants ou créez un compte.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'Un compte existe déjà avec cette adresse email. Connectez-vous ou utilisez Google.';
  }
  if (lower.includes('email not confirmed')) {
    return "Votre adresse email n'est pas encore confirmée. Cliquez sur le lien reçu dans votre boîte mail (vérifiez aussi les spams).";
  }
  if (lower.includes('password should be at least') || lower.includes('weak_password')) {
    return 'Le mot de passe est trop court (6 caractères minimum requis).';
  }
  if (lower.includes('unable to validate email') || lower.includes('invalid format') || lower.includes('invalid email')) {
    return "L'adresse email saisie n'est pas valide.";
  }
  if (
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('for security purposes') ||
    lower.includes('over_email_send_rate_limit')
  ) {
    return 'Trop de tentatives en peu de temps. Veuillez patienter quelques instants avant de réessayer.';
  }
  if (lower.includes('signup is disabled') || lower.includes('signups not allowed')) {
    return 'Les inscriptions par email sont temporairement désactivées sur le serveur.';
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('network request failed')) {
    return "Impossible de joindre le serveur d'authentification. Vérifiez votre connexion internet.";
  }
  if (lower.includes('access_denied')) {
    return 'La connexion Google a été annulée. Vous pouvez réessayer à tout moment.';
  }

  return msg;
}

export function AuthGate({ loading, initialError = '' }: AuthGateProps) {
  const [authMethod, setAuthMethod] = useState<'google' | 'email'>('google');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [emailMode, setEmailMode] = useState<'password' | 'magic'>('password');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (initialError) {
      setError(formatAuthError(initialError, initialError));
    }
  }, [initialError]);

  const handleGoogleAuth = async () => {
    setBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (oauthError) throw oauthError;
      if (!data?.url) {
        setBusy(false);
      }
    } catch (err: unknown) {
      setError(formatAuthError(err, 'Connexion Google impossible. Veuillez réessayer.'));
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    setError('');
    setSuccessMsg('');

    if (!trimmedEmail || !password) {
      setError('Veuillez renseigner votre adresse email et votre mot de passe.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Veuillez saisir une adresse email valide.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });
        if (signUpError) throw signUpError;

        // Supabase returns an empty identities array when the email is already registered
        if (
          data?.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          setError(
            'Un compte existe déjà avec cette adresse email. Passez sur "Connexion" ou utilisez Google.',
          );
          return;
        }

        if (data?.session) {
          setSuccessMsg('Compte créé ! Connexion à votre espace en cours...');
        } else if (data?.user) {
          setSuccessMsg(
            `Compte créé ! Un email de confirmation vient d'être envoyé à ${trimmedEmail}. Cliquez sur le lien reçu pour activer votre compte.`,
          );
        } else {
          setError("L'inscription n'a pas pu être finalisée. Veuillez réessayer.");
        }
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) throw signInError;
        if (!data?.session) {
          setError("Impossible d'ouvrir votre session. Veuillez réessayer.");
        }
      }
    } catch (err: unknown) {
      setError(
        formatAuthError(
          err,
          mode === 'signup'
            ? "Erreur lors de la création du compte. Vérifiez vos informations et réessayez."
            : "Erreur lors de la connexion. Vérifiez vos identifiants.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    setError('');
    setSuccessMsg('');

    if (!trimmedEmail) {
      setError('Veuillez entrer votre adresse email professionnelle.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Veuillez saisir une adresse email valide.');
      return;
    }

    setBusy(true);
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      if (otpError) throw otpError;
      setSuccessMsg('Lien magique envoyé par email ! Vérifiez votre boîte de réception.');
    } catch (err: unknown) {
      setError(formatAuthError(err, "Erreur lors de l'envoi du lien magique."));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center px-6">
        <div className="flex flex-col items-center">
          <div className="w-14 h-14 rounded-xl bg-slate-900 flex items-center justify-center shadow-xs mb-4">
            <span className="text-white font-bold text-xl tracking-tight">D</span>
          </div>
          <p className="text-sm font-bold text-slate-900 tracking-tight">DEVISY</p>
          <p className="text-xs text-slate-500 mt-1">Chargement de votre espace...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row selection:bg-slate-200 text-slate-900">
      
      {/* Left Column: Clean white form container (50% on desktop) */}
      <div className="flex-1 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16 bg-white border-r border-slate-200">
        
        {/* Top bar logo */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/Firefly_4c131486.png"
              alt="DEVISY"
              className="w-9 h-9 rounded-lg object-cover border border-slate-200"
            />
            <span className="text-base font-bold tracking-tight text-slate-900">DEVISY</span>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1 rounded-md text-xs font-medium text-slate-700">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-900" />
            <span>Sécurisé Pro</span>
          </div>
        </div>

        {/* Form Box */}
        <div className="max-w-md w-full mx-auto my-auto py-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {mode === 'login' ? 'Connexion à votre espace' : 'Créer votre compte artisan'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              {mode === 'login' ? 'Accédez à vos devis et factures en un instant.' : 'Démarrez gratuitement avec Devisy Pro.'}
            </p>
          </div>

          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setSuccessMsg(''); }}
              className={`h-9 rounded-lg text-xs font-semibold transition-all ${
                mode === 'login' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(''); setSuccessMsg(''); }}
              className={`h-9 rounded-lg text-xs font-semibold transition-all ${
                mode === 'signup' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Inscription
            </button>
          </div>

          {/* Auth Method Toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => { setAuthMethod('google'); setError(''); setSuccessMsg(''); }}
              className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
                authMethod === 'google' ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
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
              className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
                authMethod === 'email' ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span>Email &amp; Mot de passe</span>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              <span className="leading-snug font-medium">{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span className="leading-snug">{successMsg}</span>
            </div>
          )}

          {authMethod === 'google' && (
            <div className="space-y-4 pt-2">
              <p className="text-xs text-slate-600 text-center leading-relaxed">
                Connexion rapide et sécurisée en un clic avec votre compte Google professionnel.
              </p>
              <button
                type="button"
                onClick={handleGoogleAuth}
                disabled={busy}
                className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-white transition-all flex items-center justify-center gap-2.5 cursor-pointer shadow-xs"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path fill="currentColor" d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.78 4.2 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.28s4.01 8.98 8.97 8.98c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.39z" />
                </svg>
                <span>{busy ? 'Connexion...' : 'Continuer avec Google'}</span>
              </button>
            </div>
          )}

          {authMethod === 'email' && (
            <div className="space-y-4 pt-2">
              <div className="flex rounded-lg bg-slate-100 p-1 border border-slate-200 text-[11px] mb-2">
                <button
                  type="button"
                  onClick={() => { setEmailMode('password'); setError(''); setSuccessMsg(''); }}
                  className={`flex-1 py-1 rounded-md font-semibold transition-colors ${emailMode === 'password' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  Mot de passe
                </button>
                <button
                  type="button"
                  onClick={() => { setEmailMode('magic'); setError(''); setSuccessMsg(''); }}
                  className={`flex-1 py-1 rounded-md font-semibold transition-colors flex items-center justify-center gap-1 ${emailMode === 'magic' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  <Sparkles className="w-3 h-3 text-slate-700" />
                  <span>Lien magique</span>
                </button>
              </div>

              {emailMode === 'password' ? (
                <form onSubmit={handleEmailAuth} noValidate className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">Email professionnel</label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="artisan@plomberie.fr"
                        className="w-full h-10 bg-white border border-slate-200 rounded-xl pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">Mot de passe</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-10 bg-white border border-slate-200 rounded-xl pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                      />
                    </div>
                    {mode === 'signup' && (
                      <p className="text-[11px] text-slate-500 mt-1">6 caractères minimum.</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-white transition-all flex items-center justify-center gap-2 mt-3 shadow-xs cursor-pointer"
                  >
                    <span>{busy ? 'Traitement...' : mode === 'login' ? 'Se connecter' : 'Créer le compte'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleMagicLink} noValidate className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">Email professionnel</label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="artisan@plomberie.fr"
                        className="w-full h-10 bg-white border border-slate-200 rounded-xl pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">Lien de connexion instantané envoyé par email.</p>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-white transition-all flex items-center justify-center gap-2 mt-3 shadow-xs cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-slate-300" />
                    <span>{busy ? 'Envoi en cours...' : 'Envoyer le lien magique'}</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 text-center">
          <span>Devisy Pro — Conçu pour les professionnels exigeants.</span>
        </div>
      </div>

      {/* Right Column: Sober very dark gray panel (bg-slate-900 text-white) on desktop (50%) */}
      <div className="hidden lg:flex flex-1 bg-slate-900 text-white flex-col justify-between p-16 relative overflow-hidden">
        <div className="absolute -top-32 -right-32 w-96 h-96 bg-slate-800 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 space-y-4 max-w-lg">
          <span className="inline-block px-3 py-1 rounded-md bg-slate-800 text-slate-300 text-xs font-semibold uppercase tracking-wider">
            Facturation & Devis Pro
          </span>
          <h2 className="text-4xl font-extrabold tracking-tight text-white leading-[1.15]">
            Créez vos devis à la voix en 30 secondes.
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Fini les soirées passées sur la paperasse. Dictée vocale intelligente, devis impeccables et facturation instantanée où que vous soyez.
          </p>
        </div>

        <div className="relative z-10 space-y-4 py-8">
          <div className="flex items-center gap-3 bg-slate-800/80 border border-slate-700/60 rounded-xl p-4">
            <div className="w-9 h-9 rounded-lg bg-slate-700 text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-white">Export PDF pro sans filigrane</p>
              <p className="text-[11px] text-slate-400">À votre logo, prêts à envoyer.</p>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-slate-800/80 border border-slate-700/60 rounded-xl p-4">
            <div className="w-9 h-9 rounded-lg bg-slate-700 text-white flex items-center justify-center shrink-0">
              <Mic className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-white">Envoi WhatsApp / Email en 1 clic</p>
              <p className="text-[11px] text-slate-400">Faites signer vos clients sur place.</p>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-slate-800/80 border border-slate-700/60 rounded-xl p-4">
            <div className="w-9 h-9 rounded-lg bg-slate-700 text-white flex items-center justify-center shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-white">Sans engagement</p>
              <p className="text-[11px] text-slate-400">Résiliable à tout moment en 1 clic.</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 pt-6 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>© 2026 Devisy</span>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Données hébergées en France / RGPD</span>
          </div>
        </div>
      </div>

    </div>
  );
}
