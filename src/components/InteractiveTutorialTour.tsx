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
    description: 'Renseignez le nom de votre entreprise, vos coordonnées professionnelles et importez votre logo ou cachet pour qu’il apparaisse sur tous vos devis.',
    tab: 'profile',
    icon: Briefcase,
    badge: 'Étape 1 sur 4',
  },
  {
    title: '2. Dictée vocale',
    description: 'Depuis l’accueil, appuyez sur le grand bouton micro et dictez votre chantier. Notre IA structure instantanément le client et les prestations.',
    tab: 'home',
    icon: Mic,
    badge: 'Étape 2 sur 4',
  },
  {
    title: '3. Aperçu & PDF',
    description: 'Visualisez votre devis mis en page selon votre modèle professionnel favori, ajustez les prix et faites signer le client sur place.',
    tab: 'home',
    icon: FileText,
    badge: 'Étape 3 sur 4',
  },
  {
    title: '4. Envoi client',
    description: 'Téléchargez le PDF A4 ou envoyez-le directement par WhatsApp et email en un clic pour valider votre chantier.',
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
    <div className="fixed inset-0 z-[120] pointer-events-none flex flex-col justify-end sm:justify-center items-center p-4 bg-black/60 backdrop-blur-[2px]">
      <motion.div
        key={currentStep}
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -20, scale: 0.96 }}
        transition={{ duration: 0.2 }}
        className="pointer-events-auto w-full max-w-md bg-white text-[#0F172A] rounded-[28px] border border-slate-200 shadow-2xl p-6 relative overflow-hidden"
      >
        {/* Top accent bar */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#F97316] to-[#0F294A]" />

        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#F97316] border border-orange-200 flex items-center justify-center font-bold shadow-xs shrink-0">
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
              className="h-10 px-5 rounded-xl bg-[#F97316] hover:bg-[#ea580c] text-xs font-bold text-white shadow-sm flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>{currentStep === TOUR_STEPS.length - 1 ? 'Commencer' : 'Suivant'}</span>
              {currentStep === TOUR_STEPS.length - 1 ? (
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
