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
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);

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
          {hasDeferredPrompt && (
            <div className="p-4 rounded-2xl bg-orange-50 border border-orange-200 space-y-3">
              <p className="font-bold text-orange-900 text-xs uppercase tracking-wide">Installation rapide disponible</p>
              <p className="text-xs text-orange-800">
                Votre navigateur autorise l&apos;installation directe de Devisy sur votre téléphone.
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
              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 text-blue-900 space-y-2">
                <p className="font-bold text-xs uppercase tracking-wider text-blue-800">Note importante sur iPhone &amp; iPad</p>
                <p className="text-xs leading-relaxed">
                  Apple (iOS) n&apos;autorise pas les sites web à lancer une installation automatique directe. Suivez ces 2 étapes simples :
                </p>
              </div>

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
                      Faites défiler le menu de partage et sélectionnez <PlusSquare className="w-4 h-4 text-orange-500 inline" /> <strong>Sur l&apos;écran d&apos;accueil</strong>.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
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

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-[#0F294A] hover:bg-[#1a3862] text-xs font-bold text-white shadow-sm cursor-pointer transition-colors"
          >
            J&apos;ai compris
          </button>
        </div>
      </motion.div>
    </div>
  );
}
