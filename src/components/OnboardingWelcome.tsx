import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Check, FileText, Mic, Send, Zap } from 'lucide-react';

interface OnboardingWelcomeProps {
  onComplete: () => void;
}

const STEPS = [
  {
    icon: Mic,
    title: 'Dictez votre projet à la voix',
    description:
      'Plus besoin de passer des heures sur votre clavier. Parlez simplement de votre prestation et notre IA structure instantanément votre devis.',
  },
  {
    icon: FileText,
    title: 'Devis & Factures professionnels',
    description:
      'Chiffrez avec vos tarifs, choisissez parmi 10 superbes templates PDF A4, ajoutez vos visuels et obtenez la signature électronique.',
  },
  {
    icon: Send,
    title: 'Partage en un clic',
    description:
      'Envoyez directement vos devis et factures par WhatsApp, Email ou SMS avec un message d’accompagnement prêt à l’emploi.',
  },
];

export function OnboardingWelcome({ onComplete }: OnboardingWelcomeProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      onComplete();
    }
  };

  const step = STEPS[currentStep];
  const IconComponent = step.icon;

  return (
    <div className="max-w-md mx-auto min-h-screen bg-[#0B1120] flex flex-col justify-between px-6 py-10 sm:border-x sm:border-[#26334D]/50 relative overflow-hidden">
      {/* Halo lumineux */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-[#2563EB]/15 blur-3xl"
      />

      {/* En-tête / Logo */}
      <header className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#2563EB] flex items-center justify-center shadow-lg shadow-[#2563EB]/30">
            <img
              src="/assets/aistudio/Design_sans_titre__9__dcd3a408.png"
              alt="Logo"
              className="w-6 h-6 object-contain"
            />
          </div>
          <span className="text-base font-extrabold text-white tracking-tight">Devisy</span>
        </div>
        <button
          type="button"
          onClick={onComplete}
          className="text-xs font-semibold text-slate-400 hover:text-white transition-colors"
        >
          Passer
        </button>
      </header>

      {/* Contenu central animé */}
      <div className="my-auto py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6 text-center"
          >
            <div className="w-20 h-20 rounded-3xl bg-[#161F30] border border-[#26334D] shadow-2xl flex items-center justify-center mx-auto text-[#2563EB]">
              <IconComponent className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl font-extrabold text-white tracking-tight leading-snug">
                {step.title}
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed max-w-xs mx-auto">
                {step.description}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Indicateurs de progression (dots) */}
        <div className="flex items-center justify-center gap-2 mt-8">
          {STEPS.map((_, idx) => (
            <div
              key={idx}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === currentStep ? 'w-8 bg-[#2563EB]' : 'w-2 bg-[#1E293B]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Bouton Suivant / Commencer */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={handleNext}
          className="w-full h-12 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.985] text-sm font-bold text-white shadow-lg shadow-[#2563EB]/30 transition-all flex items-center justify-center gap-2"
        >
          <span>{currentStep === STEPS.length - 1 ? 'Commencer l’aventure' : 'Continuer'}</span>
          {currentStep === STEPS.length - 1 ? (
            <Check className="w-4 h-4 stroke-[2.5]" />
          ) : (
            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
          )}
        </button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <Zap className="w-3.5 h-3.5 text-[#3B82F6]" />
          <span>Conçu pour tous les professionnels (freelances, prestataires, commerçants, artisans)</span>
        </div>
      </div>
    </div>
  );
}
