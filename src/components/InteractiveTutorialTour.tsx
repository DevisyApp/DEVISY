import { motion } from 'motion/react';
import {
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Mic,
  Send,
  X,
} from 'lucide-react';

interface InteractiveTutorialTourProps {
  currentStep: number;
  onStepChange: (step: number) => void;
  onClose: () => void;
}

const TOUR_STEPS = [
  {
    title: '1. Mon Profil & Logo',
    description: 'Personnalisez votre nom d’entreprise et importez votre logo. Celui-ci s’affichera automatiquement sur tous vos devis professionnels.',
    tab: 'profile',
    icon: Briefcase,
    badge: 'Étape 1 sur 4',
  },
  {
    title: '2. Dictée Vocale Intelligente',
    description: 'Appuyez sur ce gros bouton micro depuis l’accueil et dictez votre chantier à la voix. L’IA se charge de rédiger le devis à votre place.',
    tab: 'home',
    icon: Mic,
    badge: 'Étape 2 sur 4',
  },
  {
    title: '3. Devis & Aperçu PDF',
    description: 'Retrouvez tous vos devis dans cet onglet. Visualisez le rendu exact en A4, modifiez les prestations et faites signer votre client.',
    tab: 'quotes',
    icon: FileText,
    badge: 'Étape 3 sur 4',
  },
  {
    title: '4. Envoi et Suivi Chantiers',
    description: 'Envoyez votre devis validé par WhatsApp ou email en un clic, et suivez vos encaissements facilement.',
    tab: 'home',
    icon: Send,
    badge: 'Étape 4 sur 4',
  },
];

export function InteractiveTutorialTour({
  currentStep,
  onStepChange,
  onClose,
}: InteractiveTutorialTourProps) {
  const step = TOUR_STEPS[currentStep] || TOUR_STEPS[0];
  const IconComp = step.icon;

  const handleNext = () => {
    if (currentStep < TOUR_STEPS.length - 1) {
      const nextStep = currentStep + 1;
      onStepChange(nextStep);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      const prevStep = currentStep - 1;
      onStepChange(prevStep);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] pointer-events-none flex flex-col justify-end items-center p-4 sm:p-8 bg-slate-900/40">
      <motion.div
        key={currentStep}
        initial={{ opacity: 0, y: 30, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30, scale: 0.95 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-auto w-full max-w-md bg-white text-[#0F172A] rounded-[28px] border-2 border-orange-500/50 shadow-2xl p-6 relative overflow-hidden"
      >
        {/* Pulsing indicator ring decoration */}
        <div className="absolute -top-12 -right-12 w-28 h-28 rounded-full bg-orange-500/10 pointer-events-none animate-ping" />

        {/* Top accent bar */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#F97316] to-[#0F294A]" />

        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#F97316] border border-orange-200 flex items-center justify-center font-bold shadow-xs shrink-0 ring-4 ring-orange-500/20 animate-pulse">
              <IconComp className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#F97316]">
                {step.badge}
              </span>
              <h3 className="text-base font-extrabold text-[#0F172A] tracking-tight">
                {step.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>Fermer</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-6">
          {step.description}
        </p>

        {/* Progress dots & buttons */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((_, idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === currentStep ? 'w-6 bg-[#F97316]' : 'w-1.5 bg-slate-200'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {currentStep > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="h-10 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Précédent</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="h-10 px-5 rounded-xl bg-[#F97316] hover:bg-[#ea580c] text-xs font-bold text-white shadow-md shadow-orange-500/25 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>{currentStep === TOUR_STEPS.length - 1 ? 'Terminer' : 'Suivant'}</span>
              {currentStep === TOUR_STEPS.length - 1 ? (
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
