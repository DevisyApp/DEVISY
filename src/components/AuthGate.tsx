import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Mail,
  Lock,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  LockKeyhole,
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
    return "Votre adresse email n'est pas encore confirmée. Cliquez sur le lien reçu dans votre boîte mail.";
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
    return 'Trop de tentatives en peu de temps. Veuillez patienter quelques instants.';
  }
  if (lower.includes('access_denied')) {
    return 'La connexion Google a été annulée. Vous pouvez réessayer à tout moment.';
  }

  return msg;
}

export function AuthGate({ loading, initialError = '' }: AuthGateProps) {
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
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

  const handleAppleAuth = async () => {
    setBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'apple',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (oauthError) throw oauthError;
      if (!data?.url) {
        setBusy(false);
      }
    } catch (err: unknown) {
      setError(formatAuthError(err, 'Connexion Apple impossible. Veuillez réessayer.'));
      setBusy(false);
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    setError('');
    setSuccessMsg('');

    if (!trimmedEmail) {
      setError("Veuillez d'abord renseigner votre e-mail ci-dessus.");
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }

    setBusy(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: window.location.origin,
      });
      if (resetError) throw resetError;
      setSuccessMsg(`Un e-mail de réinitialisation a été envoyé à ${trimmedEmail}.`);
    } catch (err: unknown) {
      setError(formatAuthError(err, "Erreur lors de l'envoi de l'e-mail de réinitialisation."));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    setError('');
    setSuccessMsg('');

    if (!trimmedEmail || !password) {
      setError('Veuillez renseigner votre adresse e-mail et votre mot de passe.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    if (authTab === 'signup' && password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    setBusy(true);
    try {
      if (authTab === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });
        if (signUpError) throw signUpError;

        if (
          data?.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          setError('Un compte existe déjà avec cette adresse e-mail. Connectez-vous.');
          return;
        }

        if (data?.session) {
          setSuccessMsg('Compte créé ! Connexion en cours...');
        } else if (data?.user) {
          setSuccessMsg(`Compte créé ! Un e-mail de confirmation a été envoyé à ${trimmedEmail}.`);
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
          authTab === 'signup'
            ? "Erreur lors de la création du compte. Vérifiez vos informations."
            : "Erreur lors de la connexion. Vérifiez vos identifiants.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center px-6">
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-white p-1 flex items-center justify-center mb-4">
            <img src="/assets/aistudio/IMG_3601_9c967dc6.png" alt="Logo" className="w-full h-full object-contain rounded-2xl" />
          </div>
          <p className="text-sm font-black text-[#0B1F3A] tracking-[0.2em]">DEVISY</p>
          <p className="text-xs text-slate-400 mt-1">Chargement de votre espace...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white flex flex-col items-center justify-between px-6 py-8 sm:py-12 selection:bg-orange-100 text-slate-900 font-sans max-w-md mx-auto relative">
      
      {/* Top Header Logo */}
      <div className="flex items-center justify-center gap-2.5 pt-2">
        <img
          src="/assets/aistudio/IMG_3601_9c967dc6.png"
          alt="DEVISY"
          className="w-9 h-9 object-contain rounded-xl"
        />
        <span className="text-lg font-black tracking-[0.2em] text-[#0B1F3A]">DEVISY</span>
      </div>

      {/* Main Form Container */}
      <div className="w-full my-auto py-6 space-y-6">
        
        {/* Title & Subtitle */}
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl sm:text-[26px] font-black tracking-tight text-[#0B1F3A]">
            {authTab === 'login' ? 'Connexion à votre espace' : 'Créer votre compte'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-normal">
            {authTab === 'login' ? 'Accédez à vos devis en un instant.' : 'Démarrez gratuitement avec Devisy Pro.'}
          </p>
        </div>

        {/* Tab Switcher (Se connecter / S'inscrire) */}
        <div className="relative grid grid-cols-2 p-1.5 rounded-full border border-slate-200 bg-white shadow-xs max-w-sm mx-auto">
          <button
            type="button"
            onClick={() => { setAuthTab('login'); setError(''); setSuccessMsg(''); }}
            className={`relative h-11 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
              authTab === 'login' ? 'bg-[#0B1F3A] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 bg-transparent'
            }`}
          >
            <span>Se connecter</span>
            {authTab === 'login' && (
              <span className="absolute top-2.5 right-6 w-2 h-2 rounded-full bg-[#FF6B00]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => { setAuthTab('signup'); setError(''); setSuccessMsg(''); }}
            className={`relative h-11 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
              authTab === 'signup' ? 'bg-[#0B1F3A] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 bg-transparent'
            }`}
          >
            <span>S&apos;inscrire</span>
            {authTab === 'signup' && (
              <span className="absolute top-2.5 right-6 w-2 h-2 rounded-full bg-[#FF6B00]" />
            )}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
            <span className="leading-relaxed font-medium">{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span className="leading-relaxed font-medium">{successMsg}</span>
          </div>
        )}

        {/* Email & Password Form */}
        <form onSubmit={handleEmailAuth} noValidate className="space-y-4">
          <div className="relative">
            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#FF6B00]">
              <Mail className="w-4 h-4" />
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Adresse e-mail"
              className="w-full h-12 bg-white border border-slate-200 rounded-xl pl-11 pr-4 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B1F3A] shadow-xs transition-colors"
            />
          </div>

          <div className="space-y-1">
            <div className="relative">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#FF6B00]">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mot de passe"
                className="w-full h-12 bg-white border border-slate-200 rounded-xl pl-11 pr-4 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B1F3A] shadow-xs transition-colors"
              />
            </div>
            {authTab === 'login' && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (!email) {
                      setError("Veuillez d'abord renseigner votre e-mail ci-dessus.");
                      return;
                    }
                    handleMagicLink({ preventDefault: () => {} } as any);
                  }}
                  className="text-[11px] font-bold text-[#FF6B00] hover:underline cursor-pointer"
                >
                  Mot de passe oublié ?
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FF8533] hover:opacity-95 active:scale-[0.985] disabled:opacity-50 text-sm font-bold text-white shadow-md shadow-orange-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            <span>{busy ? 'Patientez...' : authTab === 'login' ? 'Se connecter' : "S'inscrire"}</span>
          </button>
        </form>

        {/* Separator */}
        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-slate-200" />
          <span className="flex-shrink mx-4 text-xs text-slate-400 font-normal">ou continuer avec</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        {/* Social Buttons */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleGoogleAuth}
            disabled={busy}
            className="w-full h-12 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 transition-all flex items-center justify-center gap-3 cursor-pointer shadow-xs"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            <span>Continuer avec Google</span>
          </button>

          <button
            type="button"
            onClick={handleAppleAuth}
            disabled={busy}
            className="w-full h-12 rounded-full bg-black hover:bg-slate-900 text-xs font-bold text-white transition-all flex items-center justify-center gap-2.5 cursor-pointer shadow-xs"
          >
            <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.95 5.1c.58-.7 1.02-1.68.91-2.66-.9 0-2.02.6-2.68 1.34-.55.62-1.03 1.61-.9 2.58 1.01.08 2.03-.59 2.67-1.26z"/>
            </svg>
            <span>Continuer avec Apple</span>
          </button>
        </div>

      </div>

      {/* Footer / Reassurance */}
      <div className="w-full pt-4 pb-2 text-center text-[11px] text-slate-500 font-medium space-y-1">
        <div className="flex items-center justify-center gap-1.5">
          <span className="text-[#FF6B00] inline-flex items-center">🔒</span>
          <span>Connexion 100% sécurisée</span>
          <span className="text-slate-300">•</span>
          <span className="text-[#FF6B00]">🛡️</span>
          <span>Plateforme agréée</span>
        </div>
        <div className="flex items-center justify-center gap-1.5 text-slate-400">
          <span>Données chiffrées &amp; protégées</span>
          <span className="text-slate-300">•</span>
          <span>Conforme RGPD</span>
        </div>
      </div>

    </div>
  );
}
