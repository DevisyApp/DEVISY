import { motion } from 'motion/react';
import { Download, Share, PlusSquare, Smartphone, X } from 'lucide-react';

interface InstallGuideModalProps {
  onClose: () => void;
  onTriggerPrompt?: () => void;
  hasDeferredPrompt: boolean;
}

export function InstallGuideModal({
  onClose,
  onTriggerPrompt,
  hasDeferredPrompt,
}: InstallGuideModalProps) {
  const ua = navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isInAppBrowser = /FBAN|FBAV|Instagram|LinkedInApp|Twitter|WhatsApp|GSA/i.test(ua);

  return (
    <div className="fixed inset-0 z-[80] bg-[#0B172C]/55 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-md bg-white rounded-[28px] border border-[#E6E0D4] shadow-[0_24px_60px_-15px_rgba(11,23,44,0.35)] overflow-hidden text-[#0B172C]"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E0D4] bg-[#FAF8F5]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#FFF1ED] border border-[#FAD8CF] text-[#E85D3F] flex items-center justify-center font-bold">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#0B172C]">Installer Ardictevo</h3>
              <p className="text-xs text-[#718096]">Accédez à votre appli en 1 clic sur votre écran d&apos;accueil</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-white border border-[#E6E0D4] hover:bg-[#F2EDE4] text-[#4A5568] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-left text-xs sm:text-sm text-[#4A5568]">
          {hasDeferredPrompt && !isIos && (
            <div className="p-4 rounded-2xl bg-[#FFF1ED] border border-[#FAD8CF] space-y-3">
              <p className="font-bold text-[#C84326] text-xs uppercase tracking-wide">Installation rapide disponible</p>
              <p className="text-xs text-[#4A5568]">
                Votre navigateur (Android/Chrome) autorise l&apos;installation automatique directe d&apos;Ardictevo.
              </p>
              <button
                type="button"
                onClick={() => {
                  if (onTriggerPrompt) onTriggerPrompt();
                  onClose();
                }}
                className="w-full h-11 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)] cursor-pointer uppercase tracking-wider"
              >
                <Smartphone className="w-4 h-4" />
                <span>Lancer l&apos;installation automatique</span>
              </button>
            </div>
          )}

          {isIos ? (
            <div className="space-y-4">
              {isInAppBrowser ? (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                  <p className="font-bold text-xs uppercase tracking-wider text-amber-800">Navigateur intégré détecté</p>
                  <p className="text-xs leading-relaxed">
                    Vous consultez Ardictevo depuis une application (Facebook, Instagram, etc.). Pour pouvoir l&apos;installer sur votre iPhone, veuillez <strong>ouvrir ce lien dans Safari</strong> (en touchant les 3 points ou le menu, puis &laquo; Ouvrir dans Safari &raquo;).
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] text-[#0B172C] space-y-2">
                  <p className="font-bold text-xs uppercase tracking-wider text-[#0B172C]">Installation sur iPhone &amp; iPad (Safari)</p>
                  <p className="text-xs text-[#4A5568] leading-relaxed">
                    Apple (iOS) n&apos;autorise pas les applications web à s&apos;installer automatiquement. Suivez ces 2 étapes dans Safari :
                  </p>
                </div>
              )}

              {!isInAppBrowser && (
                <div className="space-y-3">
                  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4]">
                    <div className="w-8 h-8 rounded-full bg-[#FFF1ED] border border-[#FAD8CF] text-[#C84326] flex items-center justify-center shrink-0 font-bold text-xs tabular-nums">
                      1
                    </div>
                    <div className="space-y-1">
                      <p className="font-bold text-[#0B172C]">Appuyez sur le bouton Partager</p>
                      <p className="text-xs text-[#4A5568] flex items-center gap-1.5">
                        En bas de votre écran Safari, touchez l&apos;icône <Share className="w-4 h-4 text-[#E85D3F] inline" /> (carré avec une flèche vers le haut).
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4]">
                    <div className="w-8 h-8 rounded-full bg-[#FFF1ED] border border-[#FAD8CF] text-[#C84326] flex items-center justify-center shrink-0 font-bold text-xs tabular-nums">
                      2
                    </div>
                    <div className="space-y-1">
                      <p className="font-bold text-[#0B172C]">Touchez &laquo; Sur l&apos;écran d&apos;accueil &raquo;</p>
                      <p className="text-xs text-[#4A5568] flex items-center gap-1.5">
                        Faites défiler le menu et sélectionnez <PlusSquare className="w-4 h-4 text-[#E85D3F] inline" /> <strong>Sur l&apos;écran d&apos;accueil</strong>, puis <strong>Ajouter</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {!hasDeferredPrompt && (
                <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] text-xs text-[#4A5568]">
                  Votre navigateur actuel ne propose pas de raccourci d&apos;installation automatique direct. Suivez la méthode manuelle :
                </div>
              )}
              <div className="space-y-3">
                <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4]">
                  <div className="w-8 h-8 rounded-full bg-[#FFF1ED] border border-[#FAD8CF] text-[#C84326] flex items-center justify-center shrink-0 font-bold text-xs tabular-nums">
                    1
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-[#0B172C]">Ouvrez le menu du navigateur</p>
                    <p className="text-xs text-[#4A5568]">
                      En haut à droite de votre écran (Chrome ou Samsung Internet), appuyez sur les trois points verticaux (<span className="font-bold">⋮</span>).
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4]">
                  <div className="w-8 h-8 rounded-full bg-[#FFF1ED] border border-[#FAD8CF] text-[#C84326] flex items-center justify-center shrink-0 font-bold text-xs tabular-nums">
                    2
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-[#0B172C]">Sélectionnez &laquo; Installer l&apos;application &raquo;</p>
                    <p className="text-xs text-[#4A5568]">
                      Touchez <strong className="text-[#0B172C]">« Installer l&apos;application »</strong> ou <strong className="text-[#0B172C]">« Ajouter à l&apos;écran d&apos;accueil »</strong>.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[#FAF8F5] border-t border-[#E6E0D4] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#4A5568] cursor-pointer transition-colors"
          >
            Continuer sur le site
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl bg-[#0B172C] hover:bg-[#142544] text-xs font-bold text-white cursor-pointer transition-colors"
          >
            J&apos;ai compris
          </button>
        </div>
      </motion.div>
    </div>
  );
}
