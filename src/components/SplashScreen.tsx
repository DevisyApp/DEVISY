import { useEffect, useState } from 'react';
import { motion } from 'motion/react';

interface SplashScreenProps {
  onFinish: () => void;
}

export function SplashScreen({ onFinish }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    // Show splash for 1.8s then start exit fade
    const exitTimer = setTimeout(() => {
      setExiting(true);
    }, 1800);

    // Complete after 0.5s fade out
    const finishTimer = setTimeout(() => {
      onFinish();
    }, 2300);

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(finishTimer);
    };
  }, [onFinish]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-[100] bg-[#000000] flex flex-col items-center justify-center px-6 overflow-hidden select-none"
    >
      {/* Subtle discreet blue halo behind logo */}
      <div 
        className="absolute w-[320px] h-[320px] pointer-events-none rounded-full z-0"
        style={{
          background: 'radial-gradient(circle, rgba(0, 119, 255, 0.20) 0%, transparent 70%)',
          filter: 'blur(25px)',
        }}
      />

      {/* Center content */}
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className="relative flex flex-col items-center z-10"
      >
        {/* Logo container with blue glow halo */}
        <div className="relative w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center overflow-hidden rounded-[36px] bg-[#0A1020] shadow-[0_0_60px_rgba(37,99,235,0.45)] border border-blue-500/30">
          <div className="absolute inset-0 bg-blue-600/30 blur-2xl pointer-events-none" />
          <img
            src="/assets/aistudio/Firefly_4c131486.png"
            alt="DEVISY Logo"
            className="w-full h-full object-cover select-none pointer-events-none relative z-10"
            style={{
              mixBlendMode: 'lighten',
              filter: 'contrast(1.08) brightness(0.98)',
            }}
          />
        </div>

        {/* Title & Subtitle */}
        <div className="flex flex-col items-center mt-6 text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-[0.2em] uppercase">
            DEVISY
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1.5 tracking-wide font-normal">
            Les devis pour les artisans
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}
