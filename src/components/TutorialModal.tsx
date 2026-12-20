import { motion } from 'motion/react';
import { HelpCircle, Mic, X } from 'lucide-react';

interface TutorialModalProps {
  onClose: () => void;
  onStartVoice: () => void;
}

export function TutorialModal({ onClose, onStartVoice }: TutorialModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B172C]/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-white sm:border border-[#E6E0D4] rounded-t-[28px] sm:rounded-[28px] p-6 space-y-4 shadow-[0_24px_60px_-15px_rgba(11,23,44,0.3)]"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#FFF1ED] border border-[#FAD8CF] text-[#E85D3F] flex items-center justify-center">
              <HelpCircle className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-extrabold text-[#0B172C] tracking-tight">
              Comment dicter un devis ?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-10 h-10 rounded-full bg-[#FAF8F5] border border-[#E6E0D4] hover:bg-[#F2EDE4] text-[#4A5568] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-[#4A5568]">
          <div className="bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-3.5 flex gap-3">
            <span className="w-6 h-6 rounded-full bg-[#0B172C] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
              1
            </span>
            <div>
              <p className="font-bold text-[#0B172C] text-[13.5px]">Décrivez votre projet naturellement</p>
              <p className="text-xs text-[#4A5568] mt-0.5 leading-relaxed">
                Ex : <em>« Nouveau devis pour Madame Dupont, 3500 euros pour le changement de son radiateur, 3 heures de main-d&apos;œuvre et le déplacement »</em>.
              </p>
            </div>
          </div>

          <div className="bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-3.5 flex gap-3">
            <span className="w-6 h-6 rounded-full bg-[#0B172C] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
              2
            </span>
            <div>
              <p className="font-bold text-[#0B172C] text-[13.5px]">Ardictevo structure les lignes</p>
              <p className="text-xs text-[#4A5568] mt-0.5 leading-relaxed">
                L&apos;IA extrait le client, un objet court professionnel, et sépare fournitures, heures de main-d&apos;œuvre et déplacement selon vos tarifs du Profil.
              </p>
            </div>
          </div>

          <div className="bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-3.5 flex gap-3">
            <span className="w-6 h-6 rounded-full bg-[#0B172C] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
              3
            </span>
            <div>
              <p className="font-bold text-[#0B172C] text-[13.5px]">Modifiez &amp; exportez en PDF A4</p>
              <p className="text-xs text-[#4A5568] mt-0.5 leading-relaxed">
                Ajustez le devis directement dans l&apos;aperçu, joignez vos photos et téléchargez un PDF A4 propre avec HT, TVA, TTC et acompte 30 %.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onStartVoice}
          className="w-full h-11 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] text-sm font-bold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)]"
        >
          <Mic className="w-4 h-4" />
          <span>Essayer la dictée maintenant</span>
        </button>
      </motion.div>
    </div>
  );
}
