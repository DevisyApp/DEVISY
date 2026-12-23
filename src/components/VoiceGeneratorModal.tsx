import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Loader2, Mic, Sparkles, Square, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { generateClientRequestId } from '../lib/trial.ts';
import type { Client, Quote } from '../types.ts';

interface VoiceGeneratorModalProps {
  onClose: () => void;
  onManualCreate: () => void;
  onTrialLimitReached?: () => void;
  onQuoteGenerated: (result: {
    draftQuote: Quote;
    client: Client | null;
    clientCreated: boolean;
    clientRequestId: string;
  }) => Promise<void> | void;
}

export function VoiceGeneratorModal({
  onClose,
  onManualCreate,
  onTrialLimitReached,
  onQuoteGenerated,
}: VoiceGeneratorModalProps) {
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [listening, setListening] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const recognitionRef = useRef<any>(null);
  const cachedDraftRef = useRef<{
    text: string;
    clientRequestId: string;
    result: { draftQuote: Quote; client: Client | null; clientCreated: boolean };
  } | null>(null);

  const stopRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setListening(false);
    setInterim('');
  };

  const startRecognition = () => {
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRec) {
      setError(
        "Votre navigateur ne supporte pas la dictée vocale (Web Speech API). Saisissez ou collez votre projet ci-dessous puis cliquez sur Générer le devis.",
      );
      return;
    }

    stopRecognition();
    setError('');

    try {
      const rec = new SpeechRec();
      rec.lang = 'fr-FR';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onstart = () => {
        setListening(true);
      };

      rec.onresult = (event: any) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalChunk += res[0].transcript + ' ';
          } else {
            interimChunk += res[0].transcript;
          }
        }
        if (finalChunk) {
          setTranscript((prev) => `${prev} ${finalChunk}`.trim());
        }
        setInterim(interimChunk.trim());
      };

      rec.onerror = (event: any) => {
        setListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError(
            "Accès au microphone refusé. Autorisez le micro dans votre navigateur ou saisissez directement votre description ci-dessous.",
          );
        } else if (event.error === 'no-speech') {
          setError('Aucune voix détectée. Appuyez sur le micro pour réessayer.');
        } else if (event.error !== 'aborted') {
          setError(`Erreur micro (${event.error}). Vous pouvez saisir votre projet ci-dessous.`);
        }
      };

      rec.onend = () => {
        setListening(false);
        setInterim('');
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
      setError('Impossible de démarrer le microphone sur cet appareil.');
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      startRecognition();
    }, 150);
    return () => {
      clearTimeout(timer);
      stopRecognition();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !generating) {
        stopRecognition();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [generating, onClose]);

  const combinedText = [transcript, interim].filter(Boolean).join(' ').trim();

  const handleGenerate = async () => {
    const textToAnalyze = combinedText;
    if (!textToAnalyze || textToAnalyze.length < 3) {
      setError('Dictez ou écrivez au moins une courte description du projet avant de générer.');
      return;
    }

    stopRecognition();
    setGenerating(true);
    setError('');

    try {
      const cached =
        cachedDraftRef.current?.text === textToAnalyze ? cachedDraftRef.current : null;
      const result = cached ? cached.result : await api.generateQuoteWithAI(textToAnalyze);
      const clientRequestId = cached?.clientRequestId || generateClientRequestId();

      cachedDraftRef.current = { text: textToAnalyze, clientRequestId, result };
      await onQuoteGenerated({ ...result, clientRequestId });
    } catch (err: any) {
      if (err?.code === 'TRIAL_LIMIT_REACHED') {
        onTrialLimitReached?.();
      }
      const message = String(err?.message || '').toLowerCase();
      const isTemp =
        err?.status === 503 ||
        err?.status === 429 ||
        err?.code === 'AI_UNAVAILABLE' ||
        message.includes('503') ||
        message.includes('unavailable') ||
        message.includes('high demand') ||
        message.includes('try again later');

      const errorMessage = isTemp
        ? "Le service de dictée est temporairement indisponible. Votre dictée a été conservée. Réessayez dans quelques instants."
        : `${err?.message || "Erreur lors de la génération ou de l'enregistrement du devis."} Vos informations dictées ont été conservées.`;
      setError(errorMessage);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B172C]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !generating) {
          stopRecognition();
          onClose();
        }
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md md:max-w-xl bg-white sm:border border-[#E6E0D4] rounded-t-[28px] sm:rounded-[28px] p-6 md:p-7 space-y-5 shadow-[0_24px_60px_-15px_rgba(11,23,44,0.3)] text-[#0B172C]"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-[#0B172C] tracking-tight">Dicter votre projet</h2>
            <p className="text-xs text-[#718096] mt-0.5">
              Client, objet, prestations et TVA structurés automatiquement
            </p>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={() => {
              stopRecognition();
              onClose();
            }}
            aria-label="Fermer"
            className="w-9 h-9 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] flex items-center justify-center disabled:opacity-50 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Bouton Micro central */}
        <div className="flex flex-col items-center py-5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4]">
          <div className="relative flex items-center justify-center">
            {listening && (
              <motion.div
                initial={{ scale: 0.9, opacity: 0.8 }}
                animate={{ scale: [1, 1.35, 1], opacity: [0.6, 0, 0.6] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute w-24 h-24 rounded-full bg-[#E85D3F]/30 pointer-events-none"
              />
            )}
            <button
              type="button"
              disabled={generating}
              onClick={() => {
                if (listening) {
                  stopRecognition();
                } else {
                  startRecognition();
                }
              }}
              aria-label={listening ? 'Arrêter la dictée' : 'Démarrer la dictée'}
              className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-lg disabled:opacity-50 cursor-pointer ${
                listening
                  ? 'bg-[#E85D3F] hover:bg-[#D24B2E] shadow-[#E85D3F]/35'
                  : 'bg-[#0B172C] hover:bg-[#142544] shadow-[#0B172C]/25'
              }`}
            >
              {listening ? (
                <Square className="w-7 h-7 text-white fill-white" />
              ) : (
                <Mic className="w-8 h-8 text-white" />
              )}
            </button>
          </div>
          <p
            className={`text-xs font-bold mt-4 text-center px-4 ${
              listening ? 'text-[#E85D3F]' : 'text-[#4A5568]'
            }`}
          >
            {generating
              ? 'Structuration du devis en cours...'
              : listening
              ? 'Écoute en cours — appuyez pour arrêter'
              : 'Appuyez sur le micro ou décrivez votre projet'}
          </p>
        </div>

        {error && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900 leading-relaxed space-y-2.5">
            <p className="font-medium">{error}</p>
            <div>
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerate}
                className="px-3.5 py-1.5 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white font-bold text-xs shadow-sm transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Nouvelle tentative...</span>
                  </>
                ) : (
                  <span>Réessayer</span>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Transcription / Saisie */}
        <div>
          <label htmlFor="voice-input-area" className="block text-xs font-bold text-[#0B172C] mb-1.5">
            Description de la prestation / projet
          </label>
          <textarea
            id="voice-input-area"
            rows={4}
            disabled={generating}
            value={combinedText}
            onChange={(e) => {
              setTranscript(e.target.value);
              setInterim('');
            }}
            placeholder="Dictez ou saisissez le nom du client, les prestations, les tarifs et les détails..."
            className="w-full p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:ring-2 focus:ring-[#E85D3F]/20 focus:border-[#E85D3F] resize-none disabled:opacity-60"
          />
        </div>

        {/* Boutons d'action */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={generating}
            onClick={() => {
              stopRecognition();
              onManualCreate();
            }}
            className="flex-1 h-11 rounded-xl bg-[#F2EDE4] hover:bg-[#E6E0D4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] transition-colors disabled:opacity-50 cursor-pointer"
          >
            Saisie manuelle
          </button>
          <button
            type="button"
            disabled={generating || !combinedText}
            onClick={handleGenerate}
            className="flex-[1.7] h-11 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] disabled:opacity-50 active:scale-[0.985] text-xs font-bold text-white shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Génération...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Générer le devis</span>
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
