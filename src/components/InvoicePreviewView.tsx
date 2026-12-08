import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  Download,
  Mail,
  MessageCircle,
  MessageSquare,
  Pencil,
  PenTool,
  Plus,
  Printer,
  Share2,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDateFr, formatMoneySpaced, getInvoiceStatusStyle } from '../lib/format.ts';
import { createInvoicePdfBlob, exportInvoiceToPdf, exportPaymentReceiptToPdf } from '../lib/pdf.ts';
import { QuoteA4Sheet } from './QuoteA4Sheet.tsx';
import { InvoiceEditorModal } from './InvoiceEditorModal.tsx';
import type {
  ArtisanProfile,
  Client,
  DefaultService,
  Invoice,
  InvoiceStatus,
  PaymentMethod,
  PaymentRecord,
  QuoteTemplate,
} from '../types.ts';

interface InvoicePreviewViewProps {
  invoice: Invoice;
  profile: ArtisanProfile;
  client: Client | null;
  clients: Client[];
  defaultServices: DefaultService[];
  payments: PaymentRecord[];
  onPaymentCreated: (payment: PaymentRecord) => void;
  onPaymentDeleted: (paymentId: number) => void;
  onBack: () => void;
  onInvoiceUpdated: (updated: Invoice) => void;
  onInvoiceDeleted: (id: number) => void;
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

function buildInvoiceMessage(
  mode: MessageMode,
  invoice: Invoice,
  profile: ArtisanProfile,
  client: Client | null,
): string {
  const greeting = client?.name ? `Bonjour ${client.name},` : 'Bonjour,';
  const totalTtcStr = formatMoneySpaced(invoice.totalTTC);
  const totalHtStr = formatMoneySpaced(invoice.totalHT);
  const company = profile.companyName || 'Votre artisan';

  if (mode === 'short') {
    return `${greeting}\n\nVeuillez trouver ci-joint votre facture ${invoice.number} d'un montant de ${totalTtcStr} TTC.\n\nCordialement,\n${company}.`;
  }

  const lines: string[] = [
    greeting,
    '',
    `Veuillez trouver ci-joint votre facture N° ${invoice.number} concernant : ${invoice.title || 'vos travaux'}.`,
    '',
    `• Montant HT : ${totalHtStr}`,
    `• TVA (${invoice.vatRate}%) : ${formatMoneySpaced(Math.max(0, (Number(invoice.totalTTC) || 0) - (Number(invoice.totalHT) || 0)))}`,
    `• Total TTC : ${totalTtcStr}`,
    '',
    `Facture payable à réception. Échéance au ${formatDateFr(invoice.validUntil)}.`,
    '',
    'Je reste à votre disposition pour toute question.',
    '',
    'Cordialement,',
    company,
  ];

  if (profile.phone) lines.push(`Tél : ${profile.phone}`);
  if (profile.email) lines.push(profile.email);

  return lines.join('\n');
}

export function InvoicePreviewView({
  invoice,
  profile,
  client,
  clients,
  defaultServices,
  payments,
  onPaymentCreated,
  onPaymentDeleted,
  onBack,
  onInvoiceUpdated,
  onInvoiceDeleted,
  onToast,
}: InvoicePreviewViewProps) {
  const isLight = false;

  const [messageMode, setMessageMode] = useState<MessageMode>('short');
  const [messageText, setMessageText] = useState<string>(() =>
    buildInvoiceMessage('short', invoice, profile, client),
  );
  const [copied, setCopied] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState<QuoteTemplate>(
    invoice.quoteTemplate || 'classique',
  );
  const [invoiceStatus, setInvoiceStatus] = useState<InvoiceStatus>(invoice.status);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Payment modal state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Virement');
  const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0]);
  const [payRef, setPayRef] = useState('');

  const invoicePayments = payments.filter((p) => p.invoiceId === invoice.id);
  const totalPaid = invoicePayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  const remainingDue = Math.max(0, (Number(invoice.totalTTC) || 0) - totalPaid);

  useEffect(() => {
    setMessageText(buildInvoiceMessage(messageMode, invoice, profile, client));
  }, [
    messageMode,
    invoice.id,
    invoice.number,
    invoice.title,
    invoice.totalHT,
    invoice.totalTTC,
    invoice.vatRate,
    invoice.validUntil,
    client?.id,
    client?.name,
    profile.companyName,
    profile.phone,
    profile.email,
  ]);

  const handleTemplateChange = async (template: QuoteTemplate) => {
    setActiveTemplate(template);
    try {
      const updated = await api.updateInvoice(invoice.id, {
        title: invoice.title,
        clientId: invoice.clientId,
        status: invoiceStatus,
        vatRate: invoice.vatRate,
        validUntil: invoice.validUntil,
        createdAt: invoice.createdAt,
        totalHT: invoice.totalHT,
        totalTTC: invoice.totalTTC,
        depositPercent: invoice.depositPercent,
        includePhotosInPdf: invoice.includePhotosInPdf,
        lines: invoice.lines,
        photos: invoice.photos,
        clientSignature: invoice.clientSignature,
        clientSignedAt: invoice.clientSignedAt,
        quoteTemplate: template,
      });
      onInvoiceUpdated(updated);
    } catch (err: any) {
      onToast(err?.message || 'Erreur lors du changement de modèle.', 'error');
    }
  };

  const handleStatusChange = async (newStatus: InvoiceStatus) => {
    setInvoiceStatus(newStatus);
    try {
      const updated = await api.updateInvoice(invoice.id, {
        title: invoice.title,
        clientId: invoice.clientId,
        status: newStatus,
        vatRate: invoice.vatRate,
        validUntil: invoice.validUntil,
        createdAt: invoice.createdAt,
        totalHT: invoice.totalHT,
        totalTTC: invoice.totalTTC,
        depositPercent: invoice.depositPercent,
        includePhotosInPdf: invoice.includePhotosInPdf,
        lines: invoice.lines,
        photos: invoice.photos,
        clientSignature: invoice.clientSignature,
        clientSignedAt: invoice.clientSignedAt,
        quoteTemplate: activeTemplate,
      });
      onInvoiceUpdated(updated);
      onToast(`Statut mis à jour : ${newStatus}`);
    } catch (err: any) {
      onToast(err?.message || 'Erreur lors de la mise à jour du statut.', 'error');
    }
  };

  const handleDownloadPdf = () => {
    try {
      const filename = exportInvoiceToPdf(
        { ...invoice, quoteTemplate: activeTemplate, status: invoiceStatus },
        profile,
        client,
      );
      onToast(`Facture PDF « ${filename} » téléchargée.`);
    } catch (err) {
      console.error(err);
      onToast('Erreur lors de la génération du PDF.', 'error');
    }
  };

  const handleDownloadReceipt = () => {
    if (invoicePayments.length === 0) {
      onToast("Aucun règlement enregistré pour générer un reçu.", 'error');
      return;
    }
    try {
      exportPaymentReceiptToPdf(invoice, invoicePayments, profile, client);
      onToast(`Reçu de paiement pour la facture ${invoice.number} téléchargé.`);
    } catch (err) {
      console.error(err);
      onToast('Erreur lors de la génération du reçu PDF.', 'error');
    }
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(payAmount);
    if (!val || val <= 0) {
      onToast('Veuillez saisir un montant valide.', 'error');
      return;
    }
    const newPayment: PaymentRecord = {
      id: Date.now(),
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      clientName: client?.name || 'Client',
      amount: val,
      method: payMethod,
      date: payDate,
      reference: payRef.trim() || undefined,
    };
    onPaymentCreated(newPayment);
    onToast(`Règlement de ${formatMoneySpaced(val)} enregistré.`);
    setShowPaymentModal(false);
    setPayAmount('');
    setPayRef('');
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
      const { blob, filename } = createInvoicePdfBlob(
        { ...invoice, quoteTemplate: activeTemplate, status: invoiceStatus },
        profile,
        client,
      );
      const pdfFile = new File([blob], filename, { type: 'application/pdf' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && nav.canShare?.({ files: [pdfFile] })) {
        await nav.share({
          title: `Facture ${invoice.number} - ${invoice.title}`,
          text: messageText,
          files: [pdfFile],
        });
        onToast('Facture partagée avec succès.');
      } else if (typeof nav.share === 'function') {
        exportInvoiceToPdf(
          { ...invoice, quoteTemplate: activeTemplate, status: invoiceStatus },
          profile,
          client,
        );
        await nav.share({
          title: `Facture ${invoice.number}`,
          text: messageText,
        });
        onToast('PDF téléchargé et partage ouvert.', 'info');
      } else {
        exportInvoiceToPdf(
          { ...invoice, quoteTemplate: activeTemplate, status: invoiceStatus },
          profile,
          client,
        );
        try {
          await navigator.clipboard.writeText(messageText);
          onToast('PDF téléchargé et message copié pour envoi.', 'info');
        } catch {
          onToast(`Facture « ${filename} » téléchargée.`, 'info');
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
    const subject = `Facture ${invoice.number}${invoice.title ? ` — ${invoice.title}` : ''}`;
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
  }, [messageText, invoice.number, invoice.title, client?.email, client?.phone]);

  const currentStatusStyle = getInvoiceStatusStyle(invoiceStatus);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-screen bg-[#0B1120] text-white flex flex-col"
    >
      {/* Barre supérieure */}
      <header className="sticky top-0 z-30 bg-[#101829]/95 border-[#26334D]/80 backdrop-blur-md border-b px-4 h-14 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Retour aux factures</span>
        </button>

        <div className="flex items-center gap-2">
          {/* Sélecteur de statut */}
          <div className="relative">
            <select
              value={invoiceStatus}
              onChange={(e) => handleStatusChange(e.target.value as InvoiceStatus)}
              className={`custom-select h-8 pl-3 pr-7 rounded-full text-xs font-bold border cursor-pointer ${currentStatusStyle.pill} bg-[#161F30] border-[#26334D]`}
            >
              <option value="Brouillon">Brouillon</option>
              <option value="Envoyée">Envoyée</option>
              <option value="Payée">Payée</option>
              <option value="En retard">En retard</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <button
            type="button"
            onClick={() => setShowEditModal(true)}
            className="px-3 h-8 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-sm transition-all inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Modifier</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            aria-label="Supprimer la facture"
            className="w-8 h-8 rounded-full bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Corps scrollable */}
      <div className="flex-1 px-4 py-4 space-y-4 max-w-md mx-auto w-full">
        {/* Modèle de facture */}
        <div>
          <p className="text-[11px] font-bold text-slate-400 mb-1.5">Modèle de facture</p>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-none">
            {TEMPLATE_OPTIONS.map((t) => {
              const active = activeTemplate === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleTemplateChange(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'bg-[#161F30] text-slate-300 border border-[#26334D] hover:bg-[#1E293B]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bouton "Faire signer sur place" */}
        <button
          type="button"
          onClick={() => setShowEditModal(true)}
          className="w-full h-11 rounded-xl bg-[#161F30] hover:bg-[#1E293B] border border-[#26334D] text-[#60A5FA] border text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
        >
          <PenTool className="w-4 h-4" />
          <span>Faire signer sur place</span>
        </button>

        {/* Boutons "Télécharger en PDF" & "Imprimer" */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="h-12 rounded-2xl bg-[#161F30] hover:bg-[#1E293B] border border-[#26334D] text-[#60A5FA] border text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
          >
            <Download className="w-4 h-4 stroke-[2.5]" />
            <span>Télécharger PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-12 rounded-2xl bg-[#161F30] hover:bg-[#1E293B] border border-[#26334D] text-slate-200 border text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4 stroke-[2.5] text-orange-500" />
            <span>Imprimer</span>
          </button>
        </div>

        {/* Module de Paiements & Reçus pour cette facture */}
        <section className="bg-[#161F30] border border-[#26334D] rounded-[20px] p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-orange-400" />
              <p className="text-xs font-bold text-white">Encaissements &amp; Reçus</p>
            </div>
            <button
              type="button"
              onClick={() => setShowPaymentModal(true)}
              className="px-3 h-8 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Règlement</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs pt-1">
            <div className="p-2.5 rounded-xl bg-[#11192B] border border-[#26334D]">
              <span className="text-slate-400 text-[10px] block">Déjà réglé</span>
              <span className="font-extrabold text-emerald-400 text-sm tabular-nums">
                {formatMoneySpaced(totalPaid)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#11192B] border border-[#26334D]">
              <span className="text-slate-400 text-[10px] block">Reste à payer</span>
              <span className="font-extrabold text-amber-400 text-sm tabular-nums">
                {formatMoneySpaced(remainingDue)}
              </span>
            </div>
          </div>

          {invoicePayments.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-semibold">Règlements enregistrés ({invoicePayments.length})</span>
                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  className="text-[11px] font-bold text-orange-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Télécharger le reçu PDF</span>
                </button>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {invoicePayments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between p-2 rounded-lg bg-[#11192B] border border-[#26334D] text-xs">
                    <div>
                      <span className="font-bold text-white">{formatMoneySpaced(p.amount)}</span>
                      <span className="text-slate-400 ml-1.5">({p.method} • {formatDateFr(p.date)})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPaymentDeleted(p.id)}
                      className="text-red-400 hover:text-red-300 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Format du message & Partage */}
        <section className="bg-[#161F30] border border-[#26334D] rounded-[20px] p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-200">Format du message</p>
            <button
              type="button"
              onClick={handleCopyMessage}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copié' : 'Copier'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#11192B] border border-[#26334D]">
            <button
              type="button"
              onClick={() => setMessageMode('short')}
              className={`h-9 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                messageMode === 'short'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Message court
            </button>
            <button
              type="button"
              onClick={() => setMessageMode('detailed')}
              className={`h-9 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                messageMode === 'detailed'
                  ? 'bg-[#2563EB] text-white shadow-sm'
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
            className="w-full p-3 rounded-xl bg-[#0F172A] border border-[#26334D] text-slate-100 placeholder-slate-500 border text-xs leading-relaxed focus:outline-none focus:border-[#2563EB] resize-y"
          />

          <p className="text-[10px] text-slate-400">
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
              const baseClasses =
                'h-11 px-3 rounded-xl bg-[#101829] hover:bg-[#1E293B] border border-[#26334D] text-slate-200 border text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-sm cursor-pointer';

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

        {/* Aperçu visuel de la feuille A4 Facture */}
        <div className="print-container space-y-2 pt-2">
          <QuoteA4Sheet
            quote={{ ...invoice, quoteTemplate: activeTemplate, status: invoiceStatus }}
            profile={profile}
            client={client}
            docType="invoice"
          />
        </div>
      </div>

      {/* Modale d'enregistrement de règlement */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-md bg-[#161F30] border border-[#26334D] rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-orange-400" />
                <span>Enregistrer un encaissement</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="w-8 h-8 rounded-full bg-[#1C263B] text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Facture : {invoice.number} ({client?.name || 'Client'})
                </label>
                <p className="text-[11px] text-slate-400">
                  Total TTC : <strong className="text-white">{formatMoneySpaced(invoice.totalTTC)}</strong> • Reste dû : <strong className="text-amber-400">{formatMoneySpaced(remainingDue)}</strong>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Montant réglé (€)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder={String(remainingDue)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#26334D] text-sm font-bold tabular-nums bg-[#0F172A] text-white focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Mode de règlement
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e: any) => setPayMethod(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#26334D] text-xs font-semibold bg-[#0F172A] text-white focus:outline-none cursor-pointer"
                  >
                    <option value="Virement">Virement</option>
                    <option value="Chèque">Chèque</option>
                    <option value="Carte bancaire">Carte bancaire</option>
                    <option value="Espèces">Espèces</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#26334D] text-xs font-semibold bg-[#0F172A] text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Référence (optionnel)
                </label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="N° de chèque, transaction..."
                  className="w-full h-11 px-3.5 rounded-xl border border-[#26334D] text-xs bg-[#0F172A] text-white focus:outline-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full h-12 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  <span>Enregistrer le règlement</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Modale d'édition de la facture */}
      {showEditModal && (
        <InvoiceEditorModal
          invoice={invoice}
          clients={clients}
          defaultServices={defaultServices}
          profile={profile}
          onClose={() => setShowEditModal(false)}
          onSaved={(updated) => {
            onInvoiceUpdated(updated);
            setShowEditModal(false);
          }}
          onDeleted={(id) => {
            onInvoiceDeleted(id);
            setShowEditModal(false);
          }}
          onToast={onToast}
        />
      )}

      {/* Modale de confirmation de suppression */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-sm bg-[#161F30] border border-[#26334D] rounded-[24px] p-6 space-y-4 shadow-2xl text-center"
          >
            <div className="w-12 h-12 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Supprimer cette facture ?</h3>
              <p className="text-xs text-slate-400 mt-1">
                Voulez-vous vraiment supprimer la facture {invoice.number} ? Cette action est irréversible.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="h-10 rounded-xl bg-[#1C263B] hover:bg-[#26334D] text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await api.deleteInvoice(invoice.id);
                    onInvoiceDeleted(invoice.id);
                    onToast('Facture supprimée.', 'info');
                  } catch (err: any) {
                    onToast(err?.message || 'Erreur lors de la suppression.', 'error');
                  }
                }}
                className="h-10 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}
