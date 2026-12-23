import { useEffect } from 'react';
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
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B172C]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md md:max-w-2xl lg:max-w-3xl bg-white rounded-t-[28px] sm:rounded-[28px] p-6 md:p-7 space-y-5 shadow-[0_24px_60px_-15px_rgba(11,23,44,0.3)] border border-[#E6E0D4] text-[#0B172C]"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-[#0B172C] tracking-tight">Nouveau devis</h2>
            <p className="text-xs text-[#718096] mt-0.5">Choisissez votre mode de création favori</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
          {/* Option 1: Assistant vocal IA */}
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.99 }}
            type="button"
            onClick={() => {
              onClose();
              onSelectVoice();
            }}
            className="w-full text-left bg-gradient-to-br from-[#0B172C] to-[#142544] hover:from-[#10203C] hover:to-[#1A3056] text-white p-4 md:p-5 rounded-2xl shadow-md border border-[#1E3254] flex items-center md:flex-col md:items-start gap-4 cursor-pointer group transition-all"
          >
            <div className="w-12 h-12 rounded-xl bg-[#E85D3F] flex items-center justify-center text-white shrink-0 shadow-[0_8px_18px_-4px_rgba(232,93,63,0.45)] group-hover:scale-105 transition-transform">
              <Mic className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold tracking-tight">Dictée vocale intelligente</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#E85D3F]/20 text-[#FFA38F] border border-[#E85D3F]/30 shrink-0">
                  IA
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 md:mt-1.5 line-clamp-1 md:line-clamp-none leading-relaxed">
                Dictez votre projet ou prestation à voix haute, le devis se remplit pour vous.
              </p>
            </div>
          </motion.button>

          {/* Option 2: Dictée / Saisie rapide de texte */}
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.99 }}
            type="button"
            onClick={() => {
              onClose();
              onSelectDictation();
            }}
            className="w-full text-left bg-[#FFF1ED] hover:bg-[#FAD8CF]/60 border border-[#FAD8CF] p-4 md:p-5 rounded-2xl flex items-center md:flex-col md:items-start gap-4 cursor-pointer group transition-all"
          >
            <div className="w-12 h-12 rounded-xl bg-[#E85D3F] text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-extrabold text-[#0B172C] tracking-tight">
                Décrire ou coller du texte
              </h3>
              <p className="text-xs text-[#4A5568] mt-0.5 md:mt-1.5 line-clamp-1 md:line-clamp-none leading-relaxed">
                Collez un message ou décrivez votre devis en texte libre.
              </p>
            </div>
          </motion.button>

          {/* Option 3: Saisie manuelle */}
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.99 }}
            type="button"
            onClick={() => {
              onClose();
              onSelectManual();
            }}
            className="w-full text-left bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] p-4 md:p-5 rounded-2xl flex items-center md:flex-col md:items-start gap-4 cursor-pointer group transition-all"
          >
            <div className="w-12 h-12 rounded-xl bg-white border border-[#E6E0D4] text-[#0B172C] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
              <FileText className="w-5 h-5 text-[#0B172C]" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-extrabold text-[#0B172C] tracking-tight">
                Saisie manuelle classique
              </h3>
              <p className="text-xs text-[#4A5568] mt-0.5 md:mt-1.5 line-clamp-1 md:line-clamp-none leading-relaxed">
                Remplissez les champs étape par étape à votre rythme.
              </p>
            </div>
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
}
