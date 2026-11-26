import { useEffect } from 'react';
import { motion } from 'motion/react';

interface SplashScreenProps {
  onFinish: () => void;
}

export function SplashScreen({ onFinish }: SplashScreenProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onFinish();
    }, 1800);
    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-[100] bg-[#0B1120] flex flex-col items-center justify-center px-6"
    >
      {/* Halo lumineux d'arrière-plan */}
      <div
        aria-hidden="true"
        className="absolute w-72 h-72 rounded-full bg-[#2563EB]/20 blur-3xl pointer-events-none"
      />

      <motion.div
        initial={{ scale: 0.8, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col items-center relative z-10"
      >
        <div className="w-24 h-24 rounded-3xl bg-[#161F30] border border-[#26334D] shadow-2xl flex items-center justify-center p-3.5 mb-5 relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <img
            src="/assets/aistudio/Design_sans_titre__9__dcd3a408.png"
            alt="Devisy Logo"
            className="w-full h-full object-contain drop-shadow-lg"
          />
        </div>

        <motion.h1
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="text-2xl font-extrabold text-white tracking-tight"
        >
          Devisy
        </motion.h1>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.35 }}
          className="text-xs text-slate-400 mt-1 font-medium tracking-wide"
        >
          Devis & Factures intelligents
        </motion.p>
      </motion.div>
    </motion.div>
  );
}
