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
      <div className="w-full max-w-md md:max-w-2xl lg:max-w-3xl min-h-screen sm:min-h-[640px] md:min-h-[540px] bg-white sm:rounded-[32px] sm:border sm:border-[#E6E0D4] sm:shadow-[0_20px_50px_-15px_rgba(11,23,44,0.12)] flex flex-col justify-between px-6 py-8 sm:p-8 md:p-10 relative overflow-hidden">
        {/* En-tête / Logo */}
        <header className="flex items-center justify-between pb-4 border-b border-[#E6E0D4]">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-white border border-[#E6E0D4] flex items-center justify-center shadow-xs overflow-hidden p-1.5">
              <img
                src="/assets/aistudio/IMG_3698_9386ef0c.png"
                alt="Ardictevo"
                className="w-full h-full object-contain"
              />
            </div>
            <span className="hidden md:inline-block text-lg font-black tracking-[0.14em] text-[#0B172C]">
              ARDICTEVO
            </span>
          </div>
          <button
            type="button"
            onClick={onComplete}
            className="min-h-[36px] px-3.5 md:px-4 py-1.5 rounded-full bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-semibold text-[#4A5568] hover:text-[#0B172C] transition-colors cursor-pointer"
          >
            Passer
          </button>
        </header>

        {/* Contenu central animé */}
        <div className="my-auto py-8 md:py-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6 text-center"
            >
              <div className="w-20 h-20 md:w-24 md:h-24 rounded-3xl bg-[#0B172C] border border-[#1E3254] shadow-[0_14px_30px_-10px_rgba(11,23,44,0.35)] flex items-center justify-center mx-auto text-[#E85D3F]">
                <IconComponent className="w-9 h-9 md:w-10 md:h-10" />
              </div>

              <div className="space-y-2.5 max-w-sm md:max-w-lg mx-auto">
                <span className="inline-block px-3 py-1 rounded-full bg-[#FFF1ED] border border-[#FAD8CF] text-[#C84326] text-[11px] font-bold uppercase tracking-wider tabular-nums">
                  Étape {currentStep + 1} sur 3
                </span>
                <h1 className="text-2xl md:text-3xl font-extrabold text-[#0B172C] tracking-tight leading-snug">
                  {point.title}
                </h1>
                <p className="text-sm md:text-base text-[#4A5568] leading-relaxed">
                  {point.description}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Indicateurs de progression (dots) */}
          <div className="flex items-center justify-center gap-2 mt-8">
            {POINTS.map((p, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Étape ${idx + 1} : ${p.title}`}
                onClick={() => setCurrentStep(idx)}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === currentStep ? 'w-8 bg-[#E85D3F]' : 'w-2.5 bg-[#E6E0D4] hover:bg-[#C9C0B1]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Bouton Commencer / Continuer */}
        <div className="space-y-3 md:max-w-lg md:mx-auto md:w-full">
          <div className="rounded-2xl bg-[#FFF1ED] border border-[#FAD8CF] px-3.5 py-2.5 text-[11px] md:text-xs font-semibold text-[#0B172C] text-center leading-relaxed">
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
