import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { motion } from 'motion/react';
import { FileText, Mic, ShieldCheck, Wrench } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase.ts';

interface AuthGateProps {
  loading: boolean;
}

export function AuthGate({ loading }: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleAuth = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setError('Fenêtre de connexion fermée avant validation.');
      } else {
        setError('Connexion impossible pour le moment. Veuillez réessayer.');
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#0B1120] flex flex-col items-center justify-center px-6 sm:border-x sm:border-[#26334D]/50">
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-center"
        >
          <div className="w-16 h-16 rounded-2xl bg-[#2563EB] flex items-center justify-center shadow-xl shadow-[#2563EB]/30 mb-4">
            <Wrench className="w-8 h-8 text-white" />
          </div>
          <p className="text-lg font-extrabold text-white tracking-tight">Artisan Devis</p>
          <p className="text-xs text-slate-400 mt-1.5">Chargement de votre espace...</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto min-h-screen bg-[#0B1120] flex flex-col justify-between px-6 py-10 sm:border-x sm:border-[#26334D]/50 overflow-hidden relative">
      {/* Halo discret d'arrière-plan */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-[#2563EB]/15 blur-3xl"
      />

      {/* En-tête animée */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative pt-4"
      >
        <div className="w-14 h-14 rounded-2xl bg-[#2563EB] flex items-center justify-center shadow-lg shadow-[#2563EB]/30 mb-5">
          <Wrench className="w-7 h-7 text-white" />
        </div>
        <h1 className="text-[28px] font-extrabold text-white tracking-tight leading-tight">
          Vos devis chantier prêts en 30 secondes.
        </h1>
        <p className="text-sm text-slate-400 mt-2.5 leading-relaxed">
          Dictez vos travaux à la voix, structurez automatiquement vos lignes avec vos tarifs et exportez un PDF A4 impeccable.
        </p>
      </motion.div>

      {/* Points clés animés */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-3 my-6 relative"
      >
        <div className="bg-[#161F30] border border-[#26334D] rounded-2xl p-3.5 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#2563EB]/15 text-[#60A5FA] flex items-center justify-center shrink-0">
            <Mic className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-white">Dictée vocale intelligente</p>
            <p className="text-xs text-slate-400 mt-0.5">Extraction automatique client, objet court, main-d&apos;œuvre &amp; déplacement.</p>
          </div>
        </div>

        <div className="bg-[#161F30] border border-[#26334D] rounded-2xl p-3.5 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-white">Export PDF A4 professionnel</p>
            <p className="text-xs text-slate-400 mt-0.5">Tableau chiffré, TVA, acompte 30% et photos du chantier.</p>
          </div>
        </div>
      </motion.div>

      {/* Carte Connexion / Inscription */}
      <motion.div
        initial={{ opacity: 0, y: 22 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="bg-[#161F30] border border-[#26334D] rounded-[24px] p-5 space-y-4 relative"
      >
        {/* Onglets Connexion / Inscription */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0F172A] border border-[#26334D]/70">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`h-9 rounded-lg text-xs font-bold transition-colors ${
              mode === 'login' ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Connexion
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`h-9 rounded-lg text-xs font-bold transition-colors ${
              mode === 'signup' ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Inscription
          </button>
        </div>

        <div className="text-center">
          <h2 className="text-base font-bold text-white">
            {mode === 'login' ? 'Accéder à votre espace artisan' : 'Créer votre compte entreprise'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {mode === 'login'
              ? 'Retrouvez tous vos devis, clients et tarifs sauvegardés.'
              : 'Configurez votre profil, taux horaire et prestations en un clic.'}
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleAuth}
          disabled={busy}
          className="w-full h-12 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 active:scale-[0.985] text-sm font-bold text-white shadow-lg shadow-[#2563EB]/30 transition-all flex items-center justify-center gap-2.5"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.78 4.2 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.28s4.01 8.98 8.97 8.98c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.39z"
            />
          </svg>
          <span>
            {busy
              ? 'Connexion en cours...'
              : mode === 'login'
              ? 'Continuer avec Google'
              : "S'inscrire avec Google"}
          </span>
        </button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Données chiffrées et synchronisées sur votre compte</span>
        </div>
      </motion.div>
    </div>
  );
}
