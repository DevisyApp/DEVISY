import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  Mail,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Pencil,
  PenTool,
  Printer,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDateFr, formatMoneySpaced, getStatusStyle } from '../lib/format.ts';
import { createQuotePdfBlob, exportQuoteToPdf } from '../lib/pdf.ts';
import { buildClientSignatureUrl } from '../lib/quoteShare.ts';
import { QuoteA4Sheet } from './QuoteA4Sheet.tsx';
import type { ArtisanProfile, Client, Quote, QuoteStatus, QuoteTemplate } from '../types.ts';

interface QuotePreviewViewProps {
  quote: Quote;
  profile: ArtisanProfile;
  client: Client | null;
  justGeneratedByAI?: boolean;
  onBack: () => void;
  onEdit: () => void;
  onDuplicate: (quote: Quote) => void;
  onDelete: (quoteId: number) => void;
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
    `Suite à notre échange, veuillez trouver ci-joint votre devis N° ${quote.number} concernant : ${quote.title || 'votre prestation'}.`,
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
  justGeneratedByAI,
  onBack,
  onEdit,
  onDuplicate,
  onDelete,
  onQuoteUpdated,
  onToast,
}: QuotePreviewViewProps) {
  const [messageMode, setMessageMode] = useState<MessageMode>('short');
  const [messageText, setMessageText] = useState<string>(() =>
    buildMessageTemplate('short', quote, profile, client),
  );
  const [copied, setCopied] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [creatingShareLink, setCreatingShareLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [shareError, setShareError] = useState('');
  const [activeTemplate, setActiveTemplate] = useState<QuoteTemplate>(
    quote.quoteTemplate || 'classique',
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);

  const clientSignatureUrl = useMemo(
    () =>
      quote.shareToken
        ? buildClientSignatureUrl(window.location.origin, quote.shareToken)
        : '',
    [quote.shareToken],
  );

  const pdfDataUrl = useMemo(() => {
    try {
      const { blob } = createQuotePdfBlob(
        { ...quote, quoteTemplate: activeTemplate },
        profile,
        client,
      );
      return URL.createObjectURL(blob);
    } catch {
      return '';
    }
  }, [quote, profile, client, activeTemplate]);

  useEffect(() => {
    return () => {
      if (pdfDataUrl && pdfDataUrl.startsWith('blob:')) {
        URL.revokeObjectURL(pdfDataUrl);
      }
    };
  }, [pdfDataUrl]);

  const generateVoiceSummary = (): string => {
    const clientName = client?.name ? client.name : 'client non spécifié';
    const title = quote.title || 'prestation de service';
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

    // Annuler toute lecture en cours pour éviter les doublons/superpositions
    window.speechSynthesis.cancel();

    const textToRead = generateVoiceSummary();
    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.lang = 'fr-FR';
    utterance.rate = 0.96; // Cadence posée, claire et naturelle
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    // Privilégier une voix française naturelle fr-FR, ou tout autre voix française de qualité (Google, Microsoft, Siri, etc.)
    const naturalFrVoice =
      voices.find(
        (v) =>
          (v.lang === 'fr-FR' || v.lang === 'fr_FR' || v.lang.startsWith('fr')) &&
          /natural|google|microsoft|siri|enhanced|premium|thomas|julie|audrey|amélie/i.test(v.name)
      ) ||
      voices.find((v) => v.lang === 'fr-FR' || v.lang === 'fr_FR') ||
      voices.find((v) => v.lang.startsWith('fr') || v.lang.startsWith('FR'));

    if (naturalFrVoice) {
      utterance.voice = naturalFrVoice;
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
        discountPercent: quote.discountPercent,
        paymentTerms: quote.paymentTerms,
        extraFee: quote.extraFee,
        isSubcontracting: quote.isSubcontracting,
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

  const handleCreateOrCopySignatureLink = async () => {
    if (creatingShareLink) return;
    setShareError('');

    if (clientSignatureUrl) {
      try {
        await navigator.clipboard.writeText(clientSignatureUrl);
        setLinkCopied(true);
        onToast('Lien de signature client copié.', 'info');
        setTimeout(() => setLinkCopied(false), 2000);
      } catch {
        onToast('Sélectionnez le lien ci-dessous pour le copier.', 'info');
      }
      return;
    }

    setCreatingShareLink(true);
    try {
      const { shareToken } = await api.createQuoteShareLink(quote.id);
      const updatedQuote: Quote = { ...quote, shareToken };
      onQuoteUpdated(updatedQuote);
      const createdUrl = buildClientSignatureUrl(window.location.origin, shareToken);
      if (createdUrl) {
        try {
          await navigator.clipboard.writeText(createdUrl);
          setLinkCopied(true);
          onToast('Lien de signature client créé et copié.', 'info');
          setTimeout(() => setLinkCopied(false), 2000);
        } catch {
          onToast('Lien de signature créé ! Appuyez sur « Copier le lien » pour le copier.', 'info');
        }
      }
    } catch (err: any) {
      const msg = err?.message || 'Impossible de créer le lien de signature client.';
      setShareError(msg);
      onToast(msg, 'error');
    } finally {
      setCreatingShareLink(false);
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
      className="min-h-screen bg-[#FAF8F5] text-[#0B172C] flex flex-col pb-36 md:pb-12"
    >
      {/* Barre supérieure */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 border-[#E6E0D4] backdrop-blur-xl border-b px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Retour</span>
        </button>

        <div className="hidden sm:flex items-center gap-2.5 min-w-0">
          <span className="text-xs font-extrabold font-mono text-[#0B172C] bg-[#F2EDE4] border border-[#E6E0D4] px-2.5 py-1 rounded-lg">
            {quote.number}
          </span>
          <span className="text-xs font-semibold text-[#4A5568] truncate max-w-xs">
            {quote.title || 'Devis'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onDuplicate(quote)}
            className="px-3 py-2 rounded-xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-[#E85D3F]" />
            <span className="hidden sm:inline">Dupliquer</span>
          </button>
          <button
            type="button"
            onClick={() => onDelete(quote.id)}
            aria-label="Supprimer le devis"
            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-bold text-rose-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Supprimer</span>
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="px-3.5 sm:px-4 py-2 rounded-xl bg-[#0B172C] hover:bg-[#142544] text-white text-xs font-bold shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Modifier le devis</span>
          </button>
        </div>
      </header>

      {justGeneratedByAI && (
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-4">
          <div className="bg-[#FFF1ED] border border-[#FAD8CF] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-[#E85D3F] shrink-0" />
              <p className="text-xs font-semibold text-[#0B172C]">
                Devis enregistré en brouillon à partir de votre dictée. Vérifiez le PDF avant envoi ou ajustez-le via « Modifier le devis ».
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Corps responsive : sur mobile PDF + actions principales d'abord ; sur ordinateur actions à gauche et aperçu PDF large à droite */}
      <div className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-7 grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-start">
        {/* Colonne Contrôles & Partage */}
        <div className="order-2 lg:order-1 lg:col-span-5 space-y-4">
          {/* Statut du devis */}
          <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4 shadow-[0_6px_20px_-14px_rgba(11,23,44,0.08)]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-2.5">
              Statut du devis (Suivi)
            </p>
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['Brouillon', 'Envoyé', 'Accepté', 'Refusé', 'Expiré'] as QuoteStatus[]).map((st) => {
                const active = quote.status === st;
                const style = getStatusStyle(st);
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={async () => {
                      if (active) return;
                      try {
                        const updated = await api.updateQuote(quote.id, {
                          title: quote.title,
                          clientId: quote.clientId,
                          status: st,
                          vatRate: quote.vatRate,
                          validUntil: quote.validUntil,
                          createdAt: quote.createdAt,
                          totalHT: quote.totalHT,
                          totalTTC: quote.totalTTC,
                          depositPercent: quote.depositPercent,
                          discountPercent: quote.discountPercent,
                          paymentTerms: quote.paymentTerms,
                          extraFee: quote.extraFee,
                          isSubcontracting: quote.isSubcontracting,
                          includePhotosInPdf: quote.includePhotosInPdf,
                          lines: quote.lines,
                          photos: quote.photos,
                          clientSignature: quote.clientSignature,
                          clientSignedAt: quote.clientSignedAt,
                          quoteTemplate: activeTemplate,
                        });
                        onQuoteUpdated(updated);
                        onToast(`Statut mis à jour : ${st}`);
                      } catch (err: any) {
                        onToast(err?.message || 'Erreur lors de la mise à jour du statut.', 'error');
                      }
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? 'bg-[#0B172C] text-white shadow-sm'
                        : 'bg-[#FAF8F5] text-[#4A5568] border border-[#E6E0D4] hover:bg-[#F2EDE4]'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${active ? 'bg-white' : style.dot}`} />
                    <span>{st}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Modèle de devis */}
          <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4 shadow-[0_6px_20px_-14px_rgba(11,23,44,0.08)]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-2.5">
              Modèle du document
            </p>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {TEMPLATE_OPTIONS.map((t) => {
                const active = activeTemplate === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleTemplateChange(t.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#0B172C] text-white shadow-sm'
                        : 'bg-[#FAF8F5] text-[#4A5568] border border-[#E6E0D4] hover:text-[#0B172C] hover:bg-[#F2EDE4]'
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
            className={`w-full h-12 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-sm ${
              isSpeaking
                ? 'bg-[#E85D3F] hover:bg-[#D24B2E] border-[#E85D3F] text-white'
                : 'bg-[#0B172C] hover:bg-[#142544] border-[#1E3254] text-white'
            }`}
          >
            <span className="text-base">{isSpeaking ? '⏸️' : '🔊'}</span>
            <span>{isSpeaking ? 'Arrêter la lecture' : 'Écouter le résumé (Mains-libres)'}</span>
          </button>

          {/* Boutons "Télécharger le PDF" & "Imprimer" */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="h-12 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)] transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>Télécharger le PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-12 rounded-2xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4 stroke-[2.2] text-[#E85D3F]" />
              <span>Imprimer</span>
            </button>
          </div>

          {/* Boutons "Modifier le devis" & "Faire signer sur place" */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onEdit}
              className="h-11 rounded-2xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] text-xs font-bold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer"
            >
              <Pencil className="w-4 h-4 text-[#E85D3F]" />
              <span>Modifier le devis</span>
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="h-11 rounded-2xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] text-xs font-bold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer"
            >
              <PenTool className="w-4 h-4 text-[#E85D3F]" />
              <span>Signer sur place</span>
            </button>
          </div>

          {/* Lien client sécurisé pour consultation et signature à distance */}
          <div className="bg-[#FFF1ED] border border-[#FAD8CF] rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0B172C]">
                Lien de signature client
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/80 text-[#C84326] border border-[#FAD8CF] shrink-0">
                Lien unique sécurisé
              </span>
            </div>
            <p className="text-[11px] text-[#4A5568]">
              Créez et partagez un lien unique pour que votre client consulte ce devis et le signe en ligne.
            </p>

            {clientSignatureUrl ? (
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    aria-label="Lien unique de signature client"
                    value={clientSignatureUrl}
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-white border border-[#FAD8CF] text-xs text-[#0B172C] select-all focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCreateOrCopySignatureLink}
                    className="px-3.5 h-10 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{linkCopied ? 'Copié' : 'Copier le lien'}</span>
                  </button>
                </div>
                <div className="flex justify-end">
                  <a
                    href={clientSignatureUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C84326] hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Ouvrir la page client</span>
                  </a>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={creatingShareLink}
                onClick={handleCreateOrCopySignatureLink}
                className="w-full h-11 px-4 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] disabled:opacity-60 text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {creatingShareLink ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Création du lien sécurisé...</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4" />
                    <span>Créer et copier le lien de signature</span>
                  </>
                )}
              </button>
            )}

            {shareError && (
              <p className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {shareError}
              </p>
            )}
          </div>

          {/* Format du message & Partage */}
          <section className="bg-white border border-[#E6E0D4] rounded-3xl p-4 sm:p-5 space-y-3 shadow-[0_6px_20px_-14px_rgba(11,23,44,0.08)]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#0B172C]">Message d&apos;envoi client</p>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E85D3F] hover:underline cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copié' : 'Copier'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F2EDE4] border border-[#E6E0D4]">
              <button
                type="button"
                onClick={() => setMessageMode('short')}
                className={`h-9 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  messageMode === 'short'
                    ? 'bg-[#0B172C] text-white shadow-sm'
                    : 'text-[#4A5568] hover:text-[#0B172C]'
                }`}
              >
                Message court
              </button>
              <button
                type="button"
                onClick={() => setMessageMode('detailed')}
                className={`h-9 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  messageMode === 'detailed'
                    ? 'bg-[#0B172C] text-white shadow-sm'
                    : 'text-[#4A5568] hover:text-[#0B172C]'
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
              className="w-full p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-[#0B172C] placeholder:text-[#718096] text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#E85D3F]/20 focus:border-[#E85D3F] resize-y"
            />

            <p className="text-[10px] text-[#718096]">
              Vous pouvez personnaliser ce message avant l&apos;envoi.
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {[
                {
                  label: 'Partager le PDF',
                  icon: <Share2 className="w-4 h-4 text-[#E85D3F]" />,
                  onClick: handleSharePdf,
                  href: undefined,
                },
                {
                  label: 'Email',
                  icon: <Mail className="w-4 h-4 text-[#0B172C]" />,
                  onClick: () => onToast("Ouverture de l'application Email...", 'info'),
                  href: shareLinks.mailtoHref,
                },
                {
                  label: 'WhatsApp',
                  icon: <MessageCircle className="w-4 h-4 text-emerald-600" />,
                  onClick: () => onToast('Ouverture de WhatsApp...', 'info'),
                  href: shareLinks.whatsappHref,
                  target: '_blank',
                },
                {
                  label: 'SMS',
                  icon: <MessageSquare className="w-4 h-4 text-amber-600" />,
                  onClick: () => onToast('Ouverture des SMS...', 'info'),
                  href: shareLinks.smsHref,
                },
              ].map((btn, idx) => {
                const baseClasses =
                  'h-11 px-3 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer';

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
        </div>

        {/* Colonne Aperçu PDF officiel */}
        <div className="order-1 lg:order-2 lg:col-span-7 lg:sticky lg:top-20 space-y-3">
          {/* Actions principales rapides sur téléphone */}
          <div className="lg:hidden grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)] cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Télécharger le PDF</span>
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Pencil className="w-4 h-4 text-[#E85D3F] shrink-0" />
              <span>Modifier le devis</span>
            </button>
            <button
              type="button"
              disabled={creatingShareLink}
              onClick={handleCreateOrCopySignatureLink}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#0B172C] hover:bg-[#142544] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              {creatingShareLink ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : linkCopied ? (
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Link2 className="w-4 h-4 text-[#FFA38F] shrink-0" />
              )}
              <span>
                {clientSignatureUrl
                  ? linkCopied
                    ? 'Lien copié !'
                    : 'Copier lien signature'
                  : 'Créer lien signature'}
              </span>
            </button>
          </div>

          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#718096]">
              Aperçu officiel A4
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#718096]">
                {TEMPLATE_OPTIONS.find((t) => t.id === activeTemplate)?.label || 'Modèle'}
              </span>
              <button
                type="button"
                onClick={() => setShowFullscreen(true)}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] transition-colors cursor-pointer shadow-2xs"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#E85D3F]" />
                <span>Plein écran</span>
              </button>
            </div>
          </div>

          {/* Desktop : lecteur PDF réel généré par jsPDF */}
          <div className="hidden md:block w-full bg-white border border-[#E6E0D4] rounded-2xl overflow-hidden shadow-md h-[720px] lg:h-[calc(100vh-148px)] lg:min-h-[700px] lg:max-h-[960px] relative">
            {pdfDataUrl ? (
              <iframe
                src={`${pdfDataUrl}#toolbar=0&view=FitH`}
                title={`Devis ${quote.number}`}
                className="w-full h-full border-0"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-[#718096]">
                Génération de l&apos;aperçu PDF...
              </div>
            )}
          </div>

          {/* Mobile : rendu A4 fidèle (évite les iframes PDF vides/bloquées sur iOS/Android) */}
          <div className="block md:hidden">
            <QuoteA4Sheet
              quote={{ ...quote, quoteTemplate: activeTemplate }}
              profile={profile}
              client={client}
            />
          </div>
        </div>
      </div>

      {/* Modal plein écran pour le lecteur PDF */}
      {showFullscreen && (
        <div className="fixed inset-0 z-50 bg-[#0B172C]/85 backdrop-blur-md flex flex-col overflow-hidden p-3 sm:p-6 lg:p-10">
          <div className="flex items-center justify-between bg-white border border-[#E6E0D4] rounded-2xl px-5 py-3.5 mb-4 shrink-0 shadow-xl">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-extrabold font-mono text-[#0B172C] bg-[#F2EDE4] px-2.5 py-1 rounded-lg shrink-0">
                {quote.number}
              </span>
              <h3 className="text-sm sm:text-base font-extrabold text-[#0B172C] truncate">
                {quote.title || 'Aperçu du devis'}
              </h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="px-4 py-2 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Télécharger PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setShowFullscreen(false)}
                className="w-9 h-9 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-hidden px-2 py-2 flex justify-center">
            <div className="w-full max-w-5xl h-full bg-white shadow-2xl rounded-2xl overflow-hidden border border-[#E6E0D4]">
              {pdfDataUrl && (
                <iframe
                  src={`${pdfDataUrl}#toolbar=1&view=FitH`}
                  title={`Devis ${quote.number}`}
                  className="w-full h-full border-0"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
