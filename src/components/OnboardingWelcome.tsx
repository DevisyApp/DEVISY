import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, FileText, Mic, Send, Sparkles } from 'lucide-react';
import { TRIAL_NOTICE_TEXT } from '../lib/trial.ts';

interface OnboardingWelcomeProps {
  onComplete: () => void;
}

const POINTS = [
  {
    icon: Mic,
    title: 'Parlez, on rédige',
    description:
      'Dictez votre projet à la voix en déplacement ou au bureau. Notre IA structure instantanément votre devis.',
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
    <div className="min-h-screen bg-[#FAF8F5] text-[#0B172C] flex flex-col items-center justify-center sm:px-6 sm:py-10 font-sans selection:bg-[#FFF1ED]">
      <div className="w-full max-w-md min-h-screen sm:min-h-[640px] bg-white sm:rounded-[32px] sm:border sm:border-[#E6E0D4] sm:shadow-[0_20px_50px_-15px_rgba(11,23,44,0.12)] flex flex-col justify-between px-6 py-8 sm:p-8 relative overflow-hidden">
        {/* En-tête / Logo */}
        <header className="flex items-center justify-between pb-4 border-b border-[#E6E0D4]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E6E0D4] flex items-center justify-center shadow-xs overflow-hidden p-1">
              <img
                src="/assets/aistudio/IMG_3698_9386ef0c.png"
                alt="ARDICTEVO"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-black tracking-wider text-[#0B172C]">ARDICTEVO</span>
              <span className="text-[10px] font-bold text-[#C84326] uppercase tracking-widest leading-none">
                Espace Artisan
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onComplete}
            className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-semibold text-[#4A5568] hover:text-[#0B172C] transition-colors cursor-pointer"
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
              <div className="w-20 h-20 rounded-3xl bg-[#0B172C] border border-[#1E3254] shadow-[0_14px_30px_-10px_rgba(11,23,44,0.35)] flex items-center justify-center mx-auto text-[#E85D3F]">
                <IconComponent className="w-9 h-9" />
              </div>

              <div className="space-y-2.5 max-w-sm mx-auto">
                <span className="inline-block px-3 py-1 rounded-full bg-[#FFF1ED] border border-[#FAD8CF] text-[#C84326] text-[11px] font-bold uppercase tracking-wider tabular-nums">
                  Étape {currentStep + 1} sur 3
                </span>
                <h1 className="text-2xl font-extrabold text-[#0B172C] tracking-tight leading-snug">
                  {point.title}
                </h1>
                <p className="text-sm text-[#4A5568] leading-relaxed">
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
                  idx === currentStep ? 'w-8 bg-[#E85D3F]' : 'w-2 bg-[#E6E0D4]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Bouton Commencer / Continuer */}
        <div className="space-y-3">
          <div className="rounded-2xl bg-[#FFF1ED] border border-[#FAD8CF] px-3.5 py-2.5 text-[11px] font-semibold text-[#0B172C] text-center leading-relaxed">
            {TRIAL_NOTICE_TEXT}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="w-full h-12 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] active:scale-[0.985] text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(232,93,63,0.45)] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{currentStep === POINTS.length - 1 ? 'Créer mon premier devis' : 'Continuer'}</span>
            {currentStep === POINTS.length - 1 ? (
              <Sparkles className="w-4 h-4" />
            ) : (
              <ArrowRight className="w-4 h-4 stroke-[2.5]" />
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#718096]">
            <span>Conçu pour les artisans et professionnels du bâtiment</span>
          </div>
        </div>
      </div>
    </div>
  );
}
