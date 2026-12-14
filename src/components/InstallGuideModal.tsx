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
    <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden text-slate-900"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-bold">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Installer Devisy</h3>
              <p className="text-xs text-slate-500">Accédez à votre appli en 1 clic sur votre écran d&apos;accueil</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-left text-xs sm:text-sm text-slate-700">
          {hasDeferredPrompt && !isIos && (
            <div className="p-4 rounded-2xl bg-orange-50 border border-orange-200 space-y-3">
              <p className="font-bold text-orange-900 text-xs uppercase tracking-wide">Installation rapide disponible</p>
              <p className="text-xs text-orange-800">
                Votre navigateur (Android/Chrome) autorise l&apos;installation automatique directe de Devisy.
              </p>
              <button
                type="button"
                onClick={() => {
                  if (onTriggerPrompt) onTriggerPrompt();
                  onClose();
                }}
                className="w-full h-11 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer uppercase tracking-wider"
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
                    Vous consultez Devisy depuis une application (Facebook, Instagram, etc.). Pour pouvoir l&apos;installer sur votre iPhone, veuillez <strong>ouvrir ce lien dans Safari</strong> (en touchant les 3 points ou le menu, puis &laquo; Ouvrir dans Safari &raquo;).
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 text-blue-900 space-y-2">
                  <p className="font-bold text-xs uppercase tracking-wider text-blue-800">Installation sur iPhone &amp; iPad (Safari)</p>
                  <p className="text-xs leading-relaxed">
                    Apple (iOS) n&apos;autorise pas les applications web à s&apos;installer automatiquement. Suivez ces 2 étapes dans Safari :
                  </p>
                </div>
              )}

              {!isInAppBrowser && (
                <div className="space-y-3">
                  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center shrink-0 font-bold text-xs">
                      1
                    </div>
                    <div className="space-y-1">
                      <p className="font-bold text-slate-900">Appuyez sur le bouton Partager</p>
                      <p className="text-xs text-slate-600 flex items-center gap-1.5">
                        En bas de votre écran Safari, touchez l&apos;icône <Share className="w-4 h-4 text-orange-500 inline" /> (carré avec une flèche vers le haut).
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center shrink-0 font-bold text-xs">
                      2
                    </div>
                    <div className="space-y-1">
                      <p className="font-bold text-slate-900">Touchez &laquo; Sur l&apos;écran d&apos;accueil &raquo;</p>
                      <p className="text-xs text-slate-600 flex items-center gap-1.5">
                        Faites défiler le menu et sélectionnez <PlusSquare className="w-4 h-4 text-orange-500 inline" /> <strong>Sur l&apos;écran d&apos;accueil</strong>, puis <strong>Ajouter</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {!hasDeferredPrompt && (
                <div className="p-3.5 rounded-2xl bg-slate-100 border border-slate-200 text-xs text-slate-600">
                  Votre navigateur actuel ne propose pas de raccourci d&apos;installation automatique direct. Suivez la méthode manuelle :
                </div>
              )}
              <div className="space-y-3">
                <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center shrink-0 font-bold text-xs">
                    1
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900">Ouvrez le menu du navigateur</p>
                    <p className="text-xs text-slate-600">
                      En haut à droite de votre écran (Chrome ou Samsung Internet), appuyez sur les trois points verticaux (<span className="font-bold">⋮</span>).
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center shrink-0 font-bold text-xs">
                    2
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900">Sélectionnez &laquo; Installer l&apos;application &raquo;</p>
                    <p className="text-xs text-slate-600">
                      Touchez <strong className="text-slate-900">« Installer l'application »</strong> ou <strong className="text-slate-900">« Ajouter à l'écran d'accueil »</strong>.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl bg-slate-200 hover:bg-slate-300 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
          >
            Continuer sur le site
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl bg-[#0F294A] hover:bg-[#1a3862] text-xs font-bold text-white shadow-sm cursor-pointer transition-colors"
          >
            J&apos;ai compris
          </button>
        </div>
      </motion.div>
    </div>
  );
}
