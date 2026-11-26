import { motion } from 'motion/react';
import { HelpCircle, Mic, X } from 'lucide-react';

interface TutorialModalProps {
  onClose: () => void;
  onStartVoice: () => void;
}

export function TutorialModal({ onClose, onStartVoice }: TutorialModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-[#161F30] sm:border border-[#26334D] rounded-t-[26px] sm:rounded-[26px] p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/20 text-[#60A5FA] flex items-center justify-center">
              <HelpCircle className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-extrabold text-white">Comment dicter un devis ?</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-full hover:bg-white/10 text-slate-300 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-slate-300">
          <div className="bg-[#11192B] border border-[#26334D] rounded-2xl p-3.5 flex gap-3">
            <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              1
            </span>
            <div>
              <p className="font-bold text-white text-[13.5px]">Dictez votre chantier naturellement</p>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Ex : <em>« Nouveau devis pour Madame Dupont, 3500 euros pour le changement de son radiateur, 3 heures de main-d&apos;œuvre et le déplacement »</em>.
              </p>
            </div>
          </div>

          <div className="bg-[#11192B] border border-[#26334D] rounded-2xl p-3.5 flex gap-3">
            <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              2
            </span>
            <div>
              <p className="font-bold text-white text-[13.5px]">Gemini structure les lignes</p>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                L&apos;IA extrait le client, un objet court professionnel, et sépare fournitures, heures de main-d&apos;œuvre et déplacement selon vos tarifs du Profil.
              </p>
            </div>
          </div>

          <div className="bg-[#11192B] border border-[#26334D] rounded-2xl p-3.5 flex gap-3">
            <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              3
            </span>
            <div>
              <p className="font-bold text-white text-[13.5px]">Modifiez &amp; exportez en PDF A4</p>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Ajustez le devis directement dans l&apos;aperçu, joignez vos photos et téléchargez un PDF A4 propre avec HT, TVA, TTC et acompte 30 %.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onStartVoice}
          className="w-full h-11 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-sm font-bold text-white flex items-center justify-center gap-2 transition-colors"
        >
          <Mic className="w-4 h-4" />
          <span>Essayer la dictée maintenant</span>
        </button>
      </motion.div>
    </div>
  );
}
