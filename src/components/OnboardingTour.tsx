import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Wrench, Mic, FileText, Send, ChevronRight, Check } from 'lucide-react';

interface OnboardingTourProps {
  onComplete: () => void;
}

const STEPS = [
  {
    title: 'Votre entreprise',
    description: 'Configurez votre logo et vos infos légales en 1 minute dans votre profil.',
    icon: Wrench,
    accent: 'bg-blue-600/20 text-blue-400 border-blue-500/30',
  },
  {
    title: 'La dictée vocale',
    description: "Appuyez sur le micro, parlez naturellement, l'IA remplit votre devis instantanément.",
    icon: Mic,
    accent: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  },
  {
    title: 'Vos modèles PDF',
    description: 'Choisissez le design professionnel qui vous ressemble parmi nos templates.',
    icon: FileText,
    accent: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  },
  {
    title: 'Envoi en 1 clic',
    description: 'Téléchargez le PDF A4 ou envoyez-le directement par WhatsApp et Email.',
    icon: Send,
    accent: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  },
];

export function OnboardingTour({ onComplete }: OnboardingTourProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const step = STEPS[currentStep];
  const IconComponent = step.icon;

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      onComplete();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onComplete();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-[#131B2E] border border-[#26334D] rounded-[28px] p-6 sm:p-7 shadow-[0_0_80px_rgba(0,0,0,0.8)] relative overflow-hidden text-white"
      >
        {/* Background ambient glow */}
        <div className="absolute -top-24 -right-24 w-60 h-60 bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />

        {/* Top bar */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-1.5">
            {STEPS.map((_, idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === currentStep ? 'w-8 bg-[#2563EB]' : 'w-2 bg-[#26334D]'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={onComplete}
            aria-label="Passer"
            className="text-xs font-bold text-slate-400 hover:text-white px-3 py-1.5 rounded-xl hover:bg-white/5 transition-colors"
          >
            Passer
          </button>
        </div>

        {/* Step content with animation */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, x: 15 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -15 }}
            transition={{ duration: 0.2 }}
            className="space-y-5 text-center py-2"
          >
            <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center border ${step.accent} shadow-lg`}>
              <IconComponent className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold text-blue-400 uppercase tracking-widest">
                Étape {currentStep + 1} sur {STEPS.length}
              </span>
              <h2 className="text-2xl font-black text-white tracking-tight">{step.title}</h2>
              <p className="text-sm text-slate-300 leading-relaxed px-2">
                {step.description}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Action buttons */}
        <div className="flex items-center gap-3 pt-6 mt-2 border-t border-[#26334D]">
          {currentStep > 0 ? (
            <button
              type="button"
              onClick={() => setCurrentStep((prev) => prev - 1)}
              className="h-12 px-5 rounded-xl bg-[#1E293B] hover:bg-[#2A3952] text-xs font-bold text-slate-200 transition-colors"
            >
              Précédent
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={handleNext}
            className="flex-1 h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.985] text-sm font-bold text-white shadow-lg shadow-[#2563EB]/30 transition-all flex items-center justify-center gap-2"
          >
            <span>{currentStep === STEPS.length - 1 ? "C'est parti !" : 'Suivant'}</span>
            {currentStep === STEPS.length - 1 ? (
              <Check className="w-4 h-4 stroke-[2.5]" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
