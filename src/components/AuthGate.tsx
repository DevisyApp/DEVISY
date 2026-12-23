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
  Eye,
  EyeOff,
  User as UserIcon,
} from 'lucide-react';
import { supabase } from '../lib/supabase.ts';
import { TRIAL_NOTICE_TEXT } from '../lib/trial.ts';

interface AuthGateProps {
  loading: boolean;
  initialError?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
  const [confirmPassword, setConfirmPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
      setError('Veuillez saisir une adresse e-mail valide (ex : contact@entreprise.fr).');
      return;
    }

    if (authTab === 'signup') {
      if (!firstName.trim() || !lastName.trim()) {
        setError('Veuillez renseigner votre prénom et votre nom.');
        return;
      }
      if (password.length < 6 || !/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
        setError('Le mot de passe doit contenir au moins 6 caractères, une lettre majuscule et une lettre minuscule.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Les deux mots de passe saisis ne correspondent pas.');
        return;
      }
    }

    setBusy(true);
    try {
      if (authTab === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              first_name: firstName.trim(),
              last_name: lastName.trim(),
            },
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
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center px-6">
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-white border border-[#E6E0D4] p-2 flex items-center justify-center mb-4 shadow-xs">
            <img src="/assets/aistudio/IMG_3698_9386ef0c.png" alt="Logo" className="w-full h-full object-contain rounded-xl" />
          </div>
          <p className="text-sm font-black text-[#0B172C] tracking-[0.2em]">ARDICTEVO</p>
          <p className="text-xs text-[#718096] mt-1">Chargement de votre espace...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center px-4 py-8 sm:py-12 md:px-8 selection:bg-[#FFF1ED] text-[#0B172C] font-sans">
      <div className="w-full max-w-md md:max-w-[540px] lg:max-w-[580px] bg-white border border-[#E6E0D4] rounded-[30px] p-6 sm:p-8 md:px-10 md:py-9 shadow-[0_20px_50px_-15px_rgba(11,23,44,0.12)] space-y-6">
        {/* Top Header Logo */}
        <div className="flex items-center justify-center md:gap-3">
          <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-white border border-[#E6E0D4] p-1.5 flex items-center justify-center shadow-xs">
            <img
              src="/assets/aistudio/IMG_3698_9386ef0c.png"
              alt="Ardictevo"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="hidden md:inline-block text-xl font-black tracking-[0.14em] text-[#0B172C]">
            ARDICTEVO
          </span>
        </div>

        {/* Title & Subtitle */}
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl sm:text-[26px] md:text-[28px] font-extrabold tracking-tight text-[#0B172C]">
            {authTab === 'login' ? 'Connexion à votre espace' : 'Créer votre compte'}
          </h1>
          <p className="text-xs sm:text-sm text-[#4A5568]">
            {authTab === 'login' ? 'Accédez à vos devis en un instant.' : 'Démarrez avec Ardictevo sans carte bancaire.'}
          </p>
        </div>

        <div className="rounded-2xl bg-[#FFF1ED] border border-[#FAD8CF] px-4 py-3 md:px-5 md:py-3.5 text-xs md:text-[13px] text-[#0B172C] flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 shrink-0 text-[#E85D3F] mt-0.5" />
          <span className="leading-relaxed font-semibold">{TRIAL_NOTICE_TEXT}</span>
        </div>

        {/* Tab Switcher (Se connecter / S'inscrire) */}
        <div className="relative grid grid-cols-2 p-1.5 rounded-full border border-[#E6E0D4] bg-[#FAF8F5]">
          <button
            type="button"
            onClick={() => { setAuthTab('login'); setError(''); setSuccessMsg(''); }}
            className={`relative h-11 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              authTab === 'login' ? 'bg-[#0B172C] text-white shadow-xs' : 'text-[#4A5568] hover:text-[#0B172C]'
            }`}
          >
            {authTab === 'login' && <span className="w-1.5 h-1.5 rounded-full bg-[#E85D3F]" />}
            <span>Se connecter</span>
          </button>

          <button
            type="button"
            onClick={() => { setAuthTab('signup'); setError(''); setSuccessMsg(''); }}
            className={`relative h-11 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              authTab === 'signup' ? 'bg-[#0B172C] text-white shadow-xs' : 'text-[#4A5568] hover:text-[#0B172C]'
            }`}
          >
            {authTab === 'signup' && <span className="w-1.5 h-1.5 rounded-full bg-[#E85D3F]" />}
            <span>S&apos;inscrire</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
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
        <form onSubmit={handleEmailAuth} noValidate className="space-y-3.5">
          {authTab === 'signup' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#E85D3F]">
                  <UserIcon className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Prénom"
                  className="w-full h-12 bg-[#FAF8F5] border border-[#E6E0D4] rounded-xl pl-10 pr-3 text-xs sm:text-sm font-medium text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:bg-white focus:border-[#0B172C] transition-colors"
                />
              </div>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Nom"
                  className="w-full h-12 bg-[#FAF8F5] border border-[#E6E0D4] rounded-xl px-3 text-xs sm:text-sm font-medium text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:bg-white focus:border-[#0B172C] transition-colors"
                />
              </div>
            </div>
          )}

          <div className="relative">
            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#E85D3F]">
              <Mail className="w-4 h-4" />
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Adresse e-mail"
              className="w-full h-12 bg-[#FAF8F5] border border-[#E6E0D4] rounded-xl pl-11 pr-4 text-xs sm:text-sm font-medium text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:bg-white focus:border-[#0B172C] transition-colors"
            />
          </div>

          <div className="space-y-2">
            <div className="relative">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#E85D3F]">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mot de passe"
                className="w-full h-12 bg-[#FAF8F5] border border-[#E6E0D4] rounded-xl pl-11 pr-11 text-xs sm:text-sm font-medium text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:bg-white focus:border-[#0B172C] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#0B172C] cursor-pointer"
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {authTab === 'signup' && (
              <div className="space-y-2">
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#E85D3F]">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirmer le mot de passe"
                    className="w-full h-12 bg-[#FAF8F5] border border-[#E6E0D4] rounded-xl pl-11 pr-11 text-xs sm:text-sm font-medium text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:bg-white focus:border-[#0B172C] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#0B172C] cursor-pointer"
                    aria-label={showConfirmPassword ? 'Masquer la confirmation' : 'Afficher la confirmation'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Criteria checklist */}
                <div className="grid grid-cols-2 gap-1.5 px-1 text-[11px]">
                  <div className={`flex items-center gap-1.5 ${password.length >= 6 ? 'text-emerald-700 font-semibold' : 'text-[#718096]'}`}>
                    <CheckCircle2 className={`w-3.5 h-3.5 ${password.length >= 6 ? 'text-emerald-600' : 'text-[#C9C0B1]'}`} />
                    <span>6 car. min</span>
                  </div>
                  <div className={`flex items-center gap-1.5 ${/[A-Z]/.test(password) ? 'text-emerald-700 font-semibold' : 'text-[#718096]'}`}>
                    <CheckCircle2 className={`w-3.5 h-3.5 ${/[A-Z]/.test(password) ? 'text-emerald-600' : 'text-[#C9C0B1]'}`} />
                    <span>1 majuscule</span>
                  </div>
                  <div className={`flex items-center gap-1.5 ${/[a-z]/.test(password) ? 'text-emerald-700 font-semibold' : 'text-[#718096]'}`}>
                    <CheckCircle2 className={`w-3.5 h-3.5 ${/[a-z]/.test(password) ? 'text-emerald-600' : 'text-[#C9C0B1]'}`} />
                    <span>1 minuscule</span>
                  </div>
                  <div className={`flex items-center gap-1.5 ${password && password === confirmPassword ? 'text-emerald-700 font-semibold' : 'text-[#718096]'}`}>
                    <CheckCircle2 className={`w-3.5 h-3.5 ${password && password === confirmPassword ? 'text-emerald-600' : 'text-[#C9C0B1]'}`} />
                    <span>Identiques</span>
                  </div>
                </div>
              </div>
            )}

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
                  className="text-[11px] font-bold text-[#C84326] hover:underline cursor-pointer"
                >
                  Mot de passe oublié ?
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] active:scale-[0.985] disabled:opacity-50 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(232,93,63,0.45)] transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            <span>{busy ? 'Patientez...' : authTab === 'login' ? 'Se connecter' : "S'inscrire"}</span>
            {!busy && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        {/* Separator */}
        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-[#E6E0D4]" />
          <span className="flex-shrink mx-4 text-xs text-[#718096]">ou continuer avec</span>
          <div className="flex-grow border-t border-[#E6E0D4]" />
        </div>

        {/* Social Buttons */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3">
          <button
            type="button"
            onClick={handleGoogleAuth}
            disabled={busy}
            className="w-full h-12 rounded-2xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs md:text-[13px] font-bold text-[#0B172C] transition-all flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap px-4"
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
            className="w-full h-12 rounded-2xl bg-[#0B172C] hover:bg-[#142544] text-xs md:text-[13px] font-bold text-white transition-all flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap px-4"
          >
            <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.95 5.1c.58-.7 1.02-1.68.91-2.66-.9 0-2.02.6-2.68 1.34-.55.62-1.03 1.61-.9 2.58 1.01.08 2.03-.59 2.67-1.26z"/>
            </svg>
            <span>Continuer avec Apple</span>
          </button>
        </div>

        {/* Footer / Reassurance */}
        <div className="pt-3 border-t border-[#E6E0D4] text-center text-[11px] text-[#718096] font-medium space-y-1">
          <div className="flex items-center justify-center gap-1.5">
            <LockKeyhole className="w-3.5 h-3.5 text-[#E85D3F]" />
            <span>Connexion 100% sécurisée</span>
            <span className="text-[#C9C0B1]">•</span>
            <ShieldCheck className="w-3.5 h-3.5 text-[#E85D3F]" />
            <span>Données protégées RGPD</span>
          </div>
        </div>
      </div>
    </div>
  );
}
