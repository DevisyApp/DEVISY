import { motion } from 'motion/react';
import {
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Mic,
  Pencil,
  Users,
  X,
} from 'lucide-react';

interface InteractiveTutorialTourProps {
  currentStep: number;
  onStepChange: (step: number) => void;
  onClose: () => void;
}

const TOUR_STEPS = [
  {
    title: '1. Mon Profil — Infos & Logo',
    description: 'Remplissez ici le nom de votre entreprise, vos coordonnées professionnelles et ajoutez votre logo qui s’affichera sur vos documents et en filigrane.',
    tab: 'profile',
    icon: Briefcase,
  },
  {
    title: '2. Tarifs & Modèles PDF',
    description: 'Configurez votre taux horaire et votre forfait déplacement par défaut, puis choisissez parmi nos 10 templates professionnels celui qui s’appliquera à vos devis et factures.',
    tab: 'profile',
    icon: FileText,
  },
  {
    title: '3. Gestion des Clients',
    description: 'Ajoutez et retrouvez tous vos clients en un clin d’œil. Cliquez sur un client pour voir son historique et lui créer un devis en 1 clic.',
    tab: 'clients',
    icon: Users,
  },
  {
    title: '4. Dictée Vocale Intelligente',
    description: 'Depuis l’accueil, appuyez sur le grand micro et dictez votre chantier naturellement. Notre IA structure instantanément le client, les prestations et les prix.',
    tab: 'home',
    icon: Mic,
  },
  {
    title: '5. Édition & Validation',
    description: 'Ajustez et modifiez manuellement les lignes, la TVA ou l’acompte avant de valider. Faites signer le client sur écran ou exportez directement en PDF A4.',
    tab: 'home',
    icon: Pencil,
  },
];

export function InteractiveTutorialTour({
  currentStep,
  onStepChange,
  onClose,
}: InteractiveTutorialTourProps) {
  const step = TOUR_STEPS[currentStep];
  if (!step) return null;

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
        className="pointer-events-auto w-full max-w-md bg-white text-slate-900 rounded-[28px] border border-slate-200 shadow-2xl p-6 relative overflow-hidden"
      >
        {/* Top accent bar */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-orange-500 to-[#0F294A]" />

        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center font-bold shadow-xs">
              <IconComp className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-orange-500">
                Visite guidée • Étape {currentStep + 1} / {TOUR_STEPS.length}
              </span>
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                {step.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Quitter le tutoriel"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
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
                  idx === currentStep ? 'w-6 bg-orange-500' : 'w-1.5 bg-slate-200'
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
              className="h-10 px-5 rounded-xl bg-[#0F294A] hover:bg-[#1a3862] text-xs font-bold text-white shadow-sm flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>{currentStep === TOUR_STEPS.length - 1 ? 'Terminer' : 'Suivant'}</span>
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
