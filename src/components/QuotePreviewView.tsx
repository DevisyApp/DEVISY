import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  Pencil,
  PenTool,
  Printer,
  Share2,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDateFr, formatMoneySpaced } from '../lib/format.ts';
import { createQuotePdfBlob, exportQuoteToPdf } from '../lib/pdf.ts';
import { QuoteA4Sheet } from './QuoteA4Sheet.tsx';
import type { ArtisanProfile, Client, Quote, QuoteTemplate } from '../types.ts';

interface QuotePreviewViewProps {
  quote: Quote;
  profile: ArtisanProfile;
  client: Client | null;
  justGeneratedByAI?: boolean;
  onBack: () => void;
  onEdit: () => void;
  onQuoteUpdated: (updated: Quote) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type MessageMode = 'short' | 'detailed';

const TEMPLATE_OPTIONS: { id: QuoteTemplate; label: string }[] = [
  { id: 'classique', label: 'Classique Bâtiment' },
  { id: 'moderne', label: 'Moderne Épuré' },
  { id: 'artisanal', label: 'Artisanal Chaleureux' },
  { id: 'industriel', label: 'Industriel / Technique' },
  { id: 'compact', label: 'Compact 1 page' },
  { id: 'premium', label: 'Premium' },
];

function normalizePhoneForWhatsApp(raw?: string): string {
  if (!raw) return '';
  const digits = raw.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0') && digits.length === 10) return `33${digits.slice(1)}`;
  return digits;
}

function normalizePhoneForSms(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[^\d+]/g, '');
}

function buildMessageTemplate(
  mode: MessageMode,
  quote: Quote,
  profile: ArtisanProfile,
  client: Client | null,
): string {
  const greeting = client?.name ? `Bonjour ${client.name},` : 'Bonjour,';
  const totalTtcStr = formatMoneySpaced(quote.totalTTC);
  const totalHtStr = formatMoneySpaced(quote.totalHT);
  const company = profile.companyName || 'Votre artisan';

  if (mode === 'short') {
    return `${greeting}\n\nVeuillez trouver ci-joint votre devis ${quote.number} d'un montant de ${totalTtcStr} TTC.\n\nCordialement,\n${company}.`;
  }

  const depositPct = Number(quote.depositPercent) || 0;
  const depositAmount = formatMoneySpaced(((Number(quote.totalTTC) || 0) * depositPct) / 100);
  const lines: string[] = [
    greeting,
    '',
    `Suite à notre échange, veuillez trouver ci-joint votre devis N° ${quote.number} concernant : ${quote.title || 'votre chantier'}.`,
    '',
    `• Montant HT : ${totalHtStr}`,
    `• TVA (${quote.vatRate}%) : ${formatMoneySpaced(Math.max(0, (Number(quote.totalTTC) || 0) - (Number(quote.totalHT) || 0)))}`,
    `• Total TTC : ${totalTtcStr}`,
  ];

  if (depositPct > 0) {
    lines.push(`• Acompte demandé à la signature (${depositPct}%) : ${depositAmount}`);
  }

  lines.push(
    '',
    `Ce devis est valable jusqu'au ${formatDateFr(quote.validUntil)}. Pour validation, il vous suffit de nous le retourner daté et signé avec la mention « Bon pour accord ».`,
    '',
    'Je reste à votre entière disposition pour toute question.',
    '',
    'Cordialement,',
    company,
  );

  if (profile.phone) lines.push(`Tél : ${profile.phone}`);
  if (profile.email) lines.push(profile.email);

  return lines.join('\n');
}

export function QuotePreviewView({
  quote,
  profile,
  client,
  onBack,
  onEdit,
  onQuoteUpdated,
  onToast,
}: QuotePreviewViewProps) {
  const isLight = true;

  const [messageMode, setMessageMode] = useState<MessageMode>('short');
  const [messageText, setMessageText] = useState<string>(() =>
    buildMessageTemplate('short', quote, profile, client),
  );
  const [copied, setCopied] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState<QuoteTemplate>(
    quote.quoteTemplate || 'classique',
  );
  const [isSpeaking, setIsSpeaking] = useState(false);

  const generateVoiceSummary = (): string => {
    const clientName = client?.name ? client.name : 'client non spécifié';
    const title = quote.title || 'prestation de travaux';
    const totalTtc = formatMoneySpaced(quote.totalTTC);
    const depositPct = Number(quote.depositPercent) || 0;
    
    let summary = `Devis pour ${clientName}. ${title}. Montant total : ${totalTtc} euros TTC.`;
    if (depositPct > 0) {
      const depositAmount = formatMoneySpaced(((Number(quote.totalTTC) || 0) * depositPct) / 100);
      summary += ` Un acompte de ${depositPct} pourcent, soit ${depositAmount} euros, est demandé à la signature.`;
    }
    summary += ` Prêt pour l'envoi.`;
    return summary;
  };

  const handleToggleSpeech = () => {
    if (!('speechSynthesis' in window)) {
      onToast("La synthèse vocale n'est pas supportée par votre navigateur.", 'error');
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      onToast('Lecture arrêtée.', 'info');
      return;
    }

    const textToRead = generateVoiceSummary();
    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.lang = 'fr-FR';
    utterance.rate = 1.05;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const frVoice = voices.find((v) => v.lang.startsWith('fr') || v.lang.startsWith('FR'));
    if (frVoice) {
      utterance.voice = frVoice;
    }

    utterance.onstart = () => {
      setIsSpeaking(true);
      onToast('Lecture audio du résumé en cours...', 'info');
    };

    utterance.onend = () => {
      setIsSpeaking(false);
    };

    utterance.onerror = () => {
      setIsSpeaking(false);
      onToast('Erreur lors de la lecture audio.', 'error');
    };

    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    setMessageText(buildMessageTemplate(messageMode, quote, profile, client));
  }, [
    messageMode,
    quote.id,
    quote.number,
    quote.title,
    quote.totalHT,
    quote.totalTTC,
    quote.vatRate,
    quote.depositPercent,
    quote.validUntil,
    client?.id,
    client?.name,
    profile.companyName,
    profile.phone,
    profile.email,
  ]);

  const handleTemplateChange = async (template: QuoteTemplate) => {
    setActiveTemplate(template);
    try {
      const updated = await api.updateQuote(quote.id, {
        title: quote.title,
        clientId: quote.clientId,
        status: quote.status,
        vatRate: quote.vatRate,
        validUntil: quote.validUntil,
        createdAt: quote.createdAt,
        totalHT: quote.totalHT,
        totalTTC: quote.totalTTC,
        depositPercent: quote.depositPercent,
        includePhotosInPdf: quote.includePhotosInPdf,
        lines: quote.lines,
        photos: quote.photos,
        clientSignature: quote.clientSignature,
        clientSignedAt: quote.clientSignedAt,
        quoteTemplate: template,
      });
      onQuoteUpdated(updated);
    } catch (err: any) {
      onToast(err?.message || 'Erreur lors du changement de modèle.', 'error');
    }
  };



  const handleDownloadPdf = () => {
    try {
      const filename = exportQuoteToPdf({ ...quote, quoteTemplate: activeTemplate }, profile, client);
      onToast(`PDF « ${filename} » téléchargé.`);
    } catch (err) {
      console.error(err);
      onToast('Erreur lors de la génération du PDF.', 'error');
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      onToast('Message copié dans le presse-papiers.', 'info');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast('Copie non supportée sur ce navigateur.', 'error');
    }
  };

  const handleSharePdf = async () => {
    if (sharingPdf) return;
    setSharingPdf(true);
    try {
      const { blob, filename } = createQuotePdfBlob(
        { ...quote, quoteTemplate: activeTemplate },
        profile,
        client,
      );
      const pdfFile = new File([blob], filename, { type: 'application/pdf' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && nav.canShare?.({ files: [pdfFile] })) {
        await nav.share({
          title: `Devis ${quote.number} - ${quote.title}`,
          text: messageText,
          files: [pdfFile],
        });
        onToast('Devis partagé avec succès.');
      } else if (typeof nav.share === 'function') {
        exportQuoteToPdf({ ...quote, quoteTemplate: activeTemplate }, profile, client);
        await nav.share({
          title: `Devis ${quote.number}`,
          text: messageText,
        });
        onToast('PDF téléchargé et partage ouvert.', 'info');
      } else {
        exportQuoteToPdf({ ...quote, quoteTemplate: activeTemplate }, profile, client);
        try {
          await navigator.clipboard.writeText(messageText);
          onToast('PDF téléchargé et message copié pour envoi.', 'info');
        } catch {
          onToast(`PDF « ${filename} » téléchargé.`, 'info');
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error(err);
        onToast('Impossible de partager le PDF.', 'error');
      }
    } finally {
      setSharingPdf(false);
    }
  };

  const shareLinks = useMemo(() => {
    const subject = `Devis ${quote.number}${quote.title ? ` — ${quote.title}` : ''}`;
    const encodedBody = encodeURIComponent(messageText);
    const encodedSubject = encodeURIComponent(subject);

    const emailTo = client?.email ? encodeURIComponent(client.email.trim()) : '';
    const mailtoHref = `mailto:${emailTo}?subject=${encodedSubject}&body=${encodedBody}`;

    const waPhone = normalizePhoneForWhatsApp(client?.phone);
    const whatsappHref = waPhone
      ? `https://wa.me/${waPhone}?text=${encodedBody}`
      : `https://wa.me/?text=${encodedBody}`;

    const smsPhone = normalizePhoneForSms(client?.phone);
    const smsHref = smsPhone
      ? `sms:${smsPhone}?body=${encodedBody}`
      : `sms:?body=${encodedBody}`;

    return { mailtoHref, whatsappHref, smsHref };
  }, [messageText, quote.number, quote.title, client?.email, client?.phone]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`min-h-screen ${isLight ? 'bg-[#F8FAFC] text-[#0F172A]' : 'bg-[#0B1120] text-white'} flex flex-col`}
    >
      {/* Barre supérieure */}
      <header
        className="sticky top-0 z-30 bg-white/95 border-slate-200 backdrop-blur-md border-b px-4 h-14 flex items-center justify-between gap-3"
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Retour</span>
        </button>


          <button
            type="button"
            onClick={onEdit}
            className="px-3.5 py-1.5 rounded-full bg-[#0F294A] hover:bg-[#1a3862] text-white text-xs font-bold shadow-sm transition-all inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Modifier</span>
          </button>
      </header>

      {/* Corps scrollable */}
      <div className="flex-1 px-4 py-4 space-y-4 max-w-md mx-auto w-full">
        {/* Modèle de devis */}
        <div>
          <p className={`text-[11px] font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'} mb-1.5`}>
            Modèle de devis
          </p>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-none">
            {TEMPLATE_OPTIONS.map((t) => {
              const active = activeTemplate === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleTemplateChange(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                    active
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : isLight
                      ? 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                      : 'bg-[#161F30] text-slate-300 border border-[#26334D] hover:bg-[#1E293B]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bouton "Écouter le résumé vocal (Mains-libres)" */}
        <button
          type="button"
          onClick={handleToggleSpeech}
          className={`w-full h-12 rounded-2xl bg-zinc-900/80 hover:bg-zinc-800 border ${
            isSpeaking
              ? 'border-amber-500/60 shadow-[0_0_30px_rgba(245,158,11,0.4)] text-amber-300 animate-pulse'
              : 'border-blue-500/40 shadow-[0_0_30px_rgba(37,99,235,0.4)] text-blue-300'
          } text-xs font-bold flex items-center justify-center gap-2.5 transition-all cursor-pointer`}
        >
          <span className="text-base">{isSpeaking ? '⏸️' : '🔊'}</span>
          <span>{isSpeaking ? 'Arrêter la lecture' : 'Écouter le résumé (Mains-libres)'}</span>
        </button>

        {/* Bouton "Faire signer sur place" */}
        <button
          type="button"
          onClick={onEdit}
          className={`w-full h-11 rounded-xl ${
            isLight
              ? 'bg-white hover:bg-slate-50 border-slate-200 text-[#2563EB]'
              : 'bg-[#161F30] hover:bg-[#1E293B] border-[#26334D] text-[#60A5FA]'
          } border text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all`}
        >
          <PenTool className="w-4 h-4" />
          <span>Faire signer sur place</span>
        </button>

        {/* Lien client pour consultation et signature à distance */}
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">Lien client (Consultation &amp; Signature)</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">À distance</span>
          </div>
          <p className="text-[11px] text-slate-600">
            Partagez ce lien à votre client pour qu&apos;il puisse consulter, accepter et signer le devis en ligne.
          </p>
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              readOnly
              value={`${window.location.origin}${window.location.pathname}?quote=${quote.id}`}
              className="flex-1 h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 select-all"
            />
            <button
              type="button"
              onClick={async () => {
                const link = `${window.location.origin}${window.location.pathname}?quote=${quote.id}`;
                try {
                  await navigator.clipboard.writeText(link);
                  onToast('Lien client copié avec succès.', 'info');
                } catch {
                  onToast('Copie du lien non supportée.', 'error');
                }
              }}
              className="px-3.5 h-9 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copier</span>
            </button>
          </div>
        </div>

        {/* Boutons "Télécharger en PDF" & "Imprimer" */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className={`h-12 rounded-2xl ${
              isLight
                ? 'bg-white hover:bg-slate-50 border-slate-200 text-[#2563EB]'
                : 'bg-[#161F30] hover:bg-[#1E293B] border-[#26334D] text-[#60A5FA]'
            } border text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer`}
          >
            <Download className="w-4 h-4 stroke-[2.5]" />
            <span>Télécharger PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className={`h-12 rounded-2xl ${
              isLight
                ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                : 'bg-[#161F30] hover:bg-[#1E293B] border-[#26334D] text-slate-200'
            } border text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer`}
          >
            <Printer className="w-4 h-4 stroke-[2.5] text-orange-500" />
            <span>Imprimer</span>
          </button>
        </div>

        {/* Format du message & Partage */}
        <section
          className={`${
            isLight ? 'bg-white border-slate-200' : 'bg-[#161F30] border-[#26334D]'
          } border rounded-[20px] p-4 space-y-3 shadow-sm`}
        >
          <div className="flex items-center justify-between">
            <p className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
              Format du message
            </p>
            <button
              type="button"
              onClick={handleCopyMessage}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copié' : 'Copier'}</span>
            </button>
          </div>

          <div
            className={`grid grid-cols-2 gap-1.5 p-1 rounded-xl ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#11192B] border-[#26334D]'
            } border`}
          >
            <button
              type="button"
              onClick={() => setMessageMode('short')}
              className={`h-9 rounded-lg text-xs font-bold transition-all ${
                messageMode === 'short'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Message court
            </button>
            <button
              type="button"
              onClick={() => setMessageMode('detailed')}
              className={`h-9 rounded-lg text-xs font-bold transition-all ${
                messageMode === 'detailed'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Message détaillé
            </button>
          </div>

          <textarea
            aria-label="Message d'accompagnement"
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            rows={messageMode === 'short' ? 4 : 7}
            className={`w-full p-3 rounded-xl ${
              isLight
                ? 'bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400'
                : 'bg-[#0F172A] border-[#26334D] text-slate-100 placeholder-slate-500'
            } border text-xs leading-relaxed focus:outline-none focus:border-[#2563EB] resize-y`}
          />

          <p className={`text-[10px] ${isLight ? 'text-slate-400' : 'text-slate-400'}`}>
            Vous pouvez modifier le texte avant d&apos;envoyer.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1">
            {[
              {
                label: 'Partager le PDF',
                icon: <Share2 className="w-4 h-4 text-[#2563EB]" />,
                onClick: handleSharePdf,
                href: undefined,
              },
              {
                label: 'Email',
                icon: <Mail className="w-4 h-4 text-sky-500" />,
                onClick: () => onToast("Ouverture de l'application Email...", 'info'),
                href: shareLinks.mailtoHref,
              },
              {
                label: 'WhatsApp',
                icon: <MessageCircle className="w-4 h-4 text-emerald-500" />,
                onClick: () => onToast('Ouverture de WhatsApp...', 'info'),
                href: shareLinks.whatsappHref,
                target: '_blank',
              },
              {
                label: 'SMS',
                icon: <MessageSquare className="w-4 h-4 text-amber-500" />,
                onClick: () => onToast('Ouverture des SMS...', 'info'),
                href: shareLinks.smsHref,
              },
            ].map((btn, idx) => {
              const baseClasses = `h-11 px-3 rounded-xl ${
                isLight
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                  : 'bg-[#101829] hover:bg-[#1E293B] border-[#26334D] text-slate-200'
              } border text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-sm`;

              if (btn.href) {
                return (
                  <a
                    key={idx}
                    href={btn.href}
                    target={btn.target}
                    rel={btn.target ? 'noopener noreferrer' : undefined}
                    onClick={btn.onClick}
                    className={baseClasses}
                  >
                    {btn.icon}
                    <span>{btn.label}</span>
                  </a>
                );
              }

              return (
                <button key={idx} type="button" onClick={btn.onClick} className={baseClasses}>
                  {btn.icon}
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Aperçu visuel de la feuille A4 */}
        <div className="print-container space-y-2 pt-2">
          <QuoteA4Sheet quote={{ ...quote, quoteTemplate: activeTemplate }} profile={profile} client={client} />
        </div>
      </div>
    </motion.div>
  );
}
