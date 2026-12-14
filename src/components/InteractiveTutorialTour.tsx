import { useEffect, useState } from 'react';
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
    title: '1. Carte Espace Pro & Profil',
    description: 'Voici votre carte Espace Pro. Cliquez dessus pour personnaliser votre logo, nom d’entreprise et informations légales qui s’afficheront sur vos devis.',
    tab: 'home',
    selector: '[data-tour="step-0"]',
    icon: Briefcase,
    badge: 'Étape 1 sur 4',
  },
  {
    title: '2. Assistant Voix & Dictée Intelligente',
    description: 'Appuyez sur ce gros bouton micro depuis l’accueil et dictez votre chantier à voix haute. L’IA structure automatiquement votre devis professionnel.',
    tab: 'home',
    selector: '[data-tour="step-1"]',
    icon: Mic,
    badge: 'Étape 2 sur 4',
  },
  {
    title: '3. Onglet Devis & Factures',
    description: 'Retrouvez et filtrez tous vos devis et factures dans cet onglet. Vous pouvez les signer, les exporter en PDF ou les transformer en factures.',
    tab: 'quotes',
    selector: '[data-tour="step-2"]',
    icon: FileText,
    badge: 'Étape 3 sur 4',
  },
  {
    title: '4. Pipeline & Suivi',
    description: 'Suivez l’état de vos chantiers en temps réel (brouillons, envoyés, acceptés) et relancez vos clients en un clin d’œil.',
    tab: 'home',
    selector: '[data-tour="step-3"]',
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

  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    const updateRect = () => {
      const el = document.querySelector(step.selector);
      if (el) {
        setTargetRect(el.getBoundingClientRect());
      } else {
        setTargetRect(null);
      }
    };
    updateRect();
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect);
    const timer = setTimeout(updateRect, 120);
    return () => {
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect);
      clearTimeout(timer);
    };
  }, [currentStep, step.selector]);

  const handleNext = () => {
    if (currentStep < TOUR_STEPS.length - 1) {
      onStepChange(currentStep + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      onStepChange(currentStep - 1);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] pointer-events-none">
      {/* Spotlight highlight border around targeted element */}
      {targetRect && (
        <div
          className="absolute rounded-[24px] border-4 border-orange-500 shadow-[0_0_0_9999px_rgba(15,23,42,0.6)] transition-all duration-300 pointer-events-none z-[121] animate-pulse"
          style={{
            top: targetRect.top - 6,
            left: targetRect.left - 6,
            width: targetRect.width + 12,
            height: targetRect.height + 12,
          }}
        />
      )}

      {/* Fallback backdrop if no target rect found */}
      {!targetRect && <div className="absolute inset-0 bg-slate-900/60 pointer-events-auto" />}

      {/* Tooltip Bubble Card */}
      <div className="absolute bottom-4 left-4 right-4 max-w-md mx-auto z-[125] pointer-events-auto">
        <motion.div
          key={currentStep}
          initial={{ opacity: 0, y: 25, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 25, scale: 0.95 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="w-full bg-white text-[#0F172A] rounded-[28px] border-2 border-orange-500/40 shadow-2xl p-5 sm:p-6 relative overflow-hidden"
        >
          {/* Top accent bar */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#F97316] to-[#0F294A]" />

          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-orange-50 text-[#F97316] border border-orange-200 flex items-center justify-center font-bold shadow-xs shrink-0 ring-4 ring-orange-500/15">
                <IconComp className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F97316]">
                  {step.badge}
                </span>
                <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A] tracking-tight">
                  {step.title}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>Quitter</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-5">
            {step.description}
          </p>

          {/* Progress & Controls */}
          <div className="flex items-center justify-between pt-3.5 border-t border-slate-100">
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
    </div>
  );
}
