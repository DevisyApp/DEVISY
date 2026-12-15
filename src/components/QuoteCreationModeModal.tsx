import { motion } from 'motion/react';
import { FileText, Mic, Sparkles, X } from 'lucide-react';

interface QuoteCreationModeModalProps {
  onClose: () => void;
  onSelectVoice: () => void;
  onSelectManual: () => void;
  onSelectDictation: () => void;
}

export function QuoteCreationModeModal({
  onClose,
  onSelectVoice,
  onSelectManual,
  onSelectDictation,
}: QuoteCreationModeModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-white rounded-t-[28px] sm:rounded-[28px] p-6 space-y-6 shadow-2xl border border-slate-200 text-slate-900"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight">Nouveau devis</h2>
            <p className="text-xs text-slate-500 mt-0.5">Choisissez votre mode de création favori</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          {/* Option 1: Assistant vocal IA */}
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            type="button"
            onClick={() => {
              onClose();
              onSelectVoice();
            }}
            className="w-full text-left bg-gradient-to-r from-slate-900 to-[#1E293B] hover:from-slate-800 hover:to-[#0F172A] text-white p-4 rounded-2xl shadow-md border border-slate-800 flex items-center gap-4 cursor-pointer group transition-all"
          >
            <div className="w-12 h-12 rounded-xl bg-orange-500 flex items-center justify-center text-white shrink-0 shadow-lg group-hover:scale-105 transition-transform">
              <Mic className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold tracking-tight">Dictée vocale intelligente</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30">
                  IA Gemini
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 line-clamp-1">
                Dictez votre chantier à voix haute, l&apos;IA remplit tout pour vous.
              </p>
            </div>
          </motion.button>

          {/* Option 2: Dictée / Saisie rapide de texte */}
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            type="button"
            onClick={() => {
              onClose();
              onSelectDictation();
            }}
            className="w-full text-left bg-orange-50 hover:bg-orange-100/60 border border-orange-200 p-4 rounded-2xl shadow-2xs flex items-center gap-4 cursor-pointer group transition-all"
          >
            <div className="w-12 h-12 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
                Décrire ou coller du texte
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                Collez un e-mail ou décrivez votre devis en texte libre.
              </p>
            </div>
          </motion.button>

          {/* Option 3: Saisie manuelle */}
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            type="button"
            onClick={() => {
              onClose();
              onSelectManual();
            }}
            className="w-full text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 p-4 rounded-2xl shadow-2xs flex items-center gap-4 cursor-pointer group transition-all"
          >
            <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
              <FileText className="w-6 h-6 text-[#0F294A]" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
                Saisie manuelle classique
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                Remplissez les champs étape par étape à votre rythme.
              </p>
            </div>
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
}
