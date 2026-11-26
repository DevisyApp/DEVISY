import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Loader2, Mic, Sparkles, Square, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { Client, Quote } from '../types.ts';

interface VoiceGeneratorModalProps {
  onClose: () => void;
  onManualCreate: () => void;
  onQuoteGenerated: (result: { quote: Quote; client: Client | null; clientCreated: boolean }) => void;
}

const EXAMPLE_PROMPT =
  "Nouveau devis pour Madame Dupont, 3500 euros pour le changement de son radiateur, j'ai passé 3 heures à 65 euros et le déplacement à 50 euros";

export function VoiceGeneratorModal({
  onClose,
  onManualCreate,
  onQuoteGenerated,
}: VoiceGeneratorModalProps) {
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [listening, setListening] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const recognitionRef = useRef<any>(null);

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
        "Votre navigateur ne supporte pas la dictée vocale (Web Speech API). Saisissez ou collez votre chantier ci-dessous puis cliquez sur Générer le devis.",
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
          setError(`Erreur micro (${event.error}). Vous pouvez saisir le chantier ci-dessous.`);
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

  const combinedText = [transcript, interim].filter(Boolean).join(' ').trim();

  const handleGenerate = async () => {
    const textToAnalyze = combinedText;
    if (!textToAnalyze || textToAnalyze.length < 3) {
      setError('Dictez ou écrivez au moins une courte description du chantier avant de générer.');
      return;
    }

    stopRecognition();
    setGenerating(true);
    setError('');

    try {
      const result = await api.generateQuoteWithAI(textToAnalyze);
      onQuoteGenerated(result);
    } catch (err: any) {
      setError(err?.message || "Erreur lors de la génération IA du devis.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center"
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
        className="w-full max-w-md bg-[#161F30] sm:border border-[#26334D] rounded-t-[26px] sm:rounded-[26px] p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-white">Dicter votre chantier</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              L&apos;IA Gemini extrait client, objet court, lignes &amp; TVA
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
            className="w-9 h-9 rounded-full hover:bg-white/10 text-slate-300 flex items-center justify-center disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Bouton Micro central */}
        <div className="flex flex-col items-center py-2">
          <div className="relative flex items-center justify-center">
            {listening && (
              <div className="voice-ripple absolute w-24 h-24 rounded-full bg-[#2563EB]/40" />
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
              className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-lg disabled:opacity-50 ${
                listening
                  ? 'bg-red-500 hover:bg-red-600 shadow-red-500/30'
                  : 'bg-[#2563EB] hover:bg-[#1D4ED8] shadow-[#2563EB]/35'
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
            className={`text-xs font-semibold mt-3.5 ${
              listening ? 'text-[#60A5FA]' : 'text-slate-400'
            }`}
          >
            {generating
              ? 'Analyse Gemini en cours...'
              : listening
              ? 'Écoute en cours... Appuyez pour arrêter'
              : 'Appuyez sur le micro ou écrivez votre chantier'}
          </p>
        </div>

        {error && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3 text-xs text-amber-200 leading-relaxed">
            {error}
          </div>
        )}

        {/* Transcription / Saisie */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="voice-input-area" className="text-xs font-semibold text-slate-400">
              Description du chantier
            </label>
            <button
              type="button"
              disabled={generating}
              onClick={() => {
                stopRecognition();
                setTranscript(EXAMPLE_PROMPT);
                setInterim('');
                setError('');
              }}
              className="text-[11px] font-semibold text-[#60A5FA] hover:text-[#93C5FD]"
            >
              Tester un exemple
            </button>
          </div>
          <textarea
            id="voice-input-area"
            rows={4}
            disabled={generating}
            value={combinedText}
            onChange={(e) => {
              setTranscript(e.target.value);
              setInterim('');
            }}
            placeholder="Ex : Nouveau devis pour Madame Dupont, 3500 euros pour le changement de son radiateur, 3 heures de main-d'œuvre et le déplacement..."
            className="w-full p-3.5 rounded-2xl bg-[#0F172A] border border-[#26334D] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB] resize-none disabled:opacity-60"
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
            className="flex-1 h-11 rounded-2xl bg-[#101829] hover:bg-[#1E293B] border border-[#26334D] text-xs font-semibold text-slate-200 transition-colors disabled:opacity-50"
          >
            Saisie manuelle
          </button>
          <button
            type="button"
            disabled={generating || !combinedText}
            onClick={handleGenerate}
            className="flex-[1.7] h-11 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 active:scale-[0.985] text-xs font-bold text-white shadow-md shadow-[#2563EB]/30 transition-all flex items-center justify-center gap-2"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Génération IA...</span>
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
