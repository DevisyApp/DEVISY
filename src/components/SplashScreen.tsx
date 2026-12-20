import { useEffect, useState } from 'react';
import { motion } from 'motion/react';

interface SplashScreenProps {
  onFinish: () => void;
}

const TITLE_TEXT = 'ARDICTEVO';
const SUBTITLE_TEXT = 'Vos devis pros en 30 secondes.';

export function SplashScreen({ onFinish }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);
  const [titleCount, setTitleCount] = useState(0);
  const [showSubtitle, setShowSubtitle] = useState(false);
  const [subtitleCount, setSubtitleCount] = useState(0);

  // Typewriter effect for Title
  useEffect(() => {
    if (titleCount < TITLE_TEXT.length) {
      const timer = setTimeout(() => {
        setTitleCount((prev) => prev + 1);
      }, 70);
      return () => clearTimeout(timer);
    } else {
      const timer = setTimeout(() => {
        setShowSubtitle(true);
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [titleCount]);

  // Typewriter effect for Subtitle
  useEffect(() => {
    if (showSubtitle && subtitleCount < SUBTITLE_TEXT.length) {
      const timer = setTimeout(() => {
        setSubtitleCount((prev) => prev + 1);
      }, 30);
      return () => clearTimeout(timer);
    }
  }, [showSubtitle, subtitleCount]);

  // Complete after typing finishes plus pause (~1.8s total)
  useEffect(() => {
    if (showSubtitle && subtitleCount >= SUBTITLE_TEXT.length) {
      const exitTimer = setTimeout(() => {
        setExiting(true);
      }, 400);

      const finishTimer = setTimeout(() => {
        onFinish();
      }, 950);

      return () => {
        clearTimeout(exitTimer);
        clearTimeout(finishTimer);
      };
    }
  }, [showSubtitle, subtitleCount, onFinish]);

  return (
    <motion.div
      initial={{ opacity: 1, y: 0 }}
      animate={{ opacity: exiting ? 0 : 1, y: exiting ? -25 : 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-[100] bg-[#FAF8F5] text-[#0B172C] flex flex-col items-center justify-center px-6 overflow-hidden select-none"
    >
      <div className="relative flex flex-col items-center z-10 max-w-sm text-center">
        
        {/* Logo Container with Spring Bounce, Subtle Rotation, and Light Wave Halo */}
        <div className="relative w-28 h-28 sm:w-32 sm:h-32 flex items-center justify-center mb-6">
          {/* Soft light wave halo expanding once behind logo */}
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: [0.8, 1.8, 2.2], opacity: [0.4, 0.15, 0] }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className="absolute inset-0 rounded-full bg-[#E85D3F]/25 blur-xl pointer-events-none"
          />

          {/* Logo with spring bounce & rotation */}
          <motion.img
            src="/assets/aistudio/IMG_3698_9386ef0c.png"
            alt="ARDICTEVO Logo"
            initial={{ scale: 0.5, rotate: -8, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{
              type: 'spring',
              stiffness: 350,
              damping: 22,
              mass: 0.8,
            }}
            className="w-full h-full object-contain rounded-3xl select-none pointer-events-none relative z-10 shadow-[0_14px_30px_-10px_rgba(11,23,44,0.18)]"
          />
        </div>

        {/* Title with typewriter effect */}
        <h1 className="text-2xl sm:text-[28px] font-black text-[#0B172C] tracking-[0.25em] uppercase min-h-[36px]">
          {TITLE_TEXT.slice(0, titleCount)}
          {titleCount < TITLE_TEXT.length && (
            <span className="inline-block w-2 h-6 bg-[#0B172C] ml-1 animate-pulse align-middle" />
          )}
        </h1>

        {/* Subtitle with precise typewriter effect without double printing */}
        <div className="mt-2 min-h-[40px] flex items-center justify-center">
          {showSubtitle && (
            <p className="text-xs sm:text-sm font-medium tracking-normal leading-relaxed">
              <span className="text-[#4A5568]">
                {SUBTITLE_TEXT.slice(0, Math.min(subtitleCount, 18))}
              </span>
              {subtitleCount > 18 && (
                <span className="text-[#E85D3F] font-bold">
                  {SUBTITLE_TEXT.slice(18, subtitleCount)}
                </span>
              )}
              {subtitleCount < SUBTITLE_TEXT.length && (
                <span className="inline-block w-1.5 h-4 bg-[#E85D3F] ml-0.5 animate-pulse align-middle" />
              )}
            </p>
          )}
        </div>
      </div>
    </motion.div>
  );
}
