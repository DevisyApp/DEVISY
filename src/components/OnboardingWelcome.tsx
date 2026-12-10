import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Check, FileText, Mic, Send, Sparkles } from 'lucide-react';

interface OnboardingWelcomeProps {
  onComplete: () => void;
}

const POINTS = [
  {
    icon: Mic,
    title: 'Parlez, on rédige',
    description:
      'Dictez votre chantier à la voix sur place ou dans le camion. Notre IA structure instantanément votre devis.',
  },
  {
    icon: FileText,
    title: 'Chiffrage automatique',
    description:
      'L’application génère un devis propre et professionnel avec vos tarifs, vos prestations et votre logo.',
  },
  {
    icon: Send,
    title: 'Envoyez et signez',
    description:
      'Téléchargez le PDF ou envoyez-le directement par WhatsApp et email pour obtenir la signature électronique.',
  },
];

export function OnboardingWelcome({ onComplete }: OnboardingWelcomeProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const handleNext = () => {
    if (currentStep < POINTS.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      onComplete();
    }
  };

  const point = POINTS[currentStep];
  const IconComponent = point.icon;

  return (
    <div className="max-w-md mx-auto min-h-screen bg-white text-slate-900 flex flex-col justify-between px-6 py-10 sm:border-x sm:border-slate-200 relative overflow-hidden font-sans selection:bg-slate-200">
      
      {/* En-tête / Logo */}
      <header className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center shadow-xs">
            <img
              src="/assets/aistudio/IMG_3601_9c967dc6.png"
              alt="Logo"
              className="w-6 h-6 object-cover rounded-lg"
            />
          </div>
          <span className="text-base font-extrabold text-slate-900 tracking-tight">DEVISY</span>
        </div>
        <button
          type="button"
          onClick={onComplete}
          className="text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
        >
          Passer
        </button>
      </header>

      {/* Contenu central animé */}
      <div className="my-auto py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6 text-center"
          >
            <div className="w-20 h-20 rounded-3xl bg-slate-50 border border-slate-200 shadow-sm flex items-center justify-center mx-auto text-slate-900">
              <IconComponent className="w-9 h-9 text-slate-900" />
            </div>

            <div className="space-y-2.5 max-w-sm mx-auto">
              <span className="inline-block px-3 py-1 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold uppercase tracking-wider">
                Étape {currentStep + 1} sur 3
              </span>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight leading-snug">
                {point.title}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {point.description}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Indicateurs de progression (dots) */}
        <div className="flex items-center justify-center gap-2 mt-8">
          {POINTS.map((_, idx) => (
            <div
              key={idx}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === currentStep ? 'w-8 bg-slate-900' : 'w-2 bg-slate-200'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Bouton Commencer / Continuer */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={handleNext}
          className="w-full h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-[0.985] text-sm font-bold text-white shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>{currentStep === POINTS.length - 1 ? 'Créer mon premier devis' : 'Continuer'}</span>
          {currentStep === POINTS.length - 1 ? (
            <Sparkles className="w-4 h-4" />
          ) : (
            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
          )}
        </button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <span>Solution professionnelle pour tous les prestataires et artisans</span>
        </div>
      </div>
    </div>
  );
}
