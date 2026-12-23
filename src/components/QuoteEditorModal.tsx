import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Download,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  compressImageFile,
  formatMoney,
  formatMoneySpaced,
  getDefaultValidUntilISO,
  getStatusStyle,
  getTodayISO,
} from '../lib/format.ts';
import { exportQuoteToPdf } from '../lib/pdf.ts';
import { getInitialQuoteFormState } from '../lib/quoteForm.ts';
import { buildClientSignatureUrl } from '../lib/quoteShare.ts';
import { generateClientRequestId } from '../lib/trial.ts';
import { SignaturePad } from './SignaturePad.tsx';
import type {
  ArtisanProfile,
  Client,
  DefaultService,
  Quote,
  QuoteLine,
  QuotePhoto,
  QuoteStatus,
} from '../types.ts';

interface QuoteEditorModalProps {
  mode: 'create' | 'edit';
  quote: Quote | null;
  prefillClientId?: number | null;
  justGeneratedByAI?: boolean;
  profile: ArtisanProfile;
  clients: Client[];
  defaultServices: DefaultService[];
  onClose: () => void;
  onSaved: (saved: Quote, keepOpen: boolean) => void;
  onDeleted?: (id: number) => void;
  onTrialLimitReached?: () => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const TEMPLATE_CATEGORIES = [
  {
    category: 'Prestations & Services',
    items: [
      { designation: 'Accompagnement et conseil stratégique', qty: 1, unit: 'forfait', unitPrice: 650 },
      { designation: 'Audit et diagnostic approfondi', qty: 1, unit: 'forfait', unitPrice: 450 },
      { designation: 'Session de formation ou coaching (1 jour)', qty: 1, unit: 'jour', unitPrice: 800 },
      { designation: 'Prestation de service sur mesure', qty: 1, unit: 'forfait', unitPrice: 350 },
    ],
  },
  {
    category: 'Création & Design',
    items: [
      { designation: 'Conception et direction artistique de projet', qty: 1, unit: 'forfait', unitPrice: 1200 },
      { designation: 'Création d’identité visuelle et charte graphique', qty: 1, unit: 'forfait', unitPrice: 950 },
      { designation: 'Design UI/UX et maquettage interactif', qty: 1, unit: 'forfait', unitPrice: 1100 },
      { designation: 'Séance photo / vidéo et retouche professionnelle', qty: 1, unit: 'forfait', unitPrice: 600 },
    ],
  },
  {
    category: 'Développement & Technique',
    items: [
      { designation: 'Développement application / site web sur mesure', qty: 1, unit: 'forfait', unitPrice: 1800 },
      { designation: 'Intégration technique et paramétrage', qty: 1, unit: 'forfait', unitPrice: 500 },
      { designation: 'Maintenance et support technique (mensuel)', qty: 1, unit: 'mois', unitPrice: 250 },
      { designation: 'Optimisation et audit de performance', qty: 1, unit: 'forfait', unitPrice: 400 },
    ],
  },
  {
    category: 'Interventions & Forfaits',
    items: [
      { designation: 'Forfait intervention rapide (jour ouvré)', qty: 1, unit: 'forfait', unitPrice: 180 },
      { designation: 'Réalisation de mission ponctuelle', qty: 1, unit: 'forfait', unitPrice: 300 },
      { designation: 'Suivi et coordination de projet', qty: 1, unit: 'forfait', unitPrice: 550 },
    ],
  },
];

export function QuoteEditorModal({
  mode,
  quote,
  prefillClientId,
  justGeneratedByAI,
  profile,
  clients,
  defaultServices,
  onClose,
  onSaved,
  onDeleted,
  onTrialLimitReached,
  onToast,
}: QuoteEditorModalProps) {
  const isEdit = mode === 'edit' && quote !== null;
  const [initialForm] = useState(() =>
    getInitialQuoteFormState({ mode, quote, prefillClientId, profile }),
  );

  // Étapes : 1 (Infos & Client), 2 (Lignes & Prix), 3 (Options & Finalisation)
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [creatingShareLink, setCreatingShareLink] = useState(false);
  const [localShareToken, setLocalShareToken] = useState<string>(quote?.shareToken || '');
  const [shareError, setShareError] = useState('');

  const [title, setTitle] = useState(initialForm.title);
  const [status, setStatus] = useState<QuoteStatus>(initialForm.status);
  const [clientId, setClientId] = useState<string>(initialForm.clientId);
  const [vatRate, setVatRate] = useState<number>(initialForm.vatRate);
  const [createdAt, setCreatedAt] = useState<string>(initialForm.createdAt);
  const [validUntil, setValidUntil] = useState<string>(initialForm.validUntil);
  const [totalHT, setTotalHT] = useState<string>(initialForm.totalHT);
  const [totalTTC, setTotalTTC] = useState<string>(initialForm.totalTTC);
  const [depositPercent, setDepositPercent] = useState<string>(initialForm.depositPercent);
  const [discountPercent, setDiscountPercent] = useState<string>(initialForm.discountPercent);
  const [isSubcontracting, setIsSubcontracting] = useState<boolean>(initialForm.isSubcontracting);
  const [photos, setPhotos] = useState<QuotePhoto[]>(initialForm.photos);
  const [includePhotosInPdf, setIncludePhotosInPdf] = useState<boolean>(initialForm.includePhotosInPdf);
  const [lines, setLines] = useState<QuoteLine[]>(initialForm.lines);
  const [clientSignature, setClientSignature] = useState<string>(initialForm.clientSignature);
  const [clientSignedAt, setClientSignedAt] = useState<string>(initialForm.clientSignedAt);
  const [createMultiple, setCreateMultiple] = useState(false);

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [hasChanges, setHasChanges] = useState<boolean>(
    Boolean(justGeneratedByAI || mode === 'create' || isEdit)
  );
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const clientRequestIdRef = useRef<string>(generateClientRequestId());

  const handleCloseAttempt = () => {
    // If edit mode and no changes made, or create mode with empty fields, allow immediate close
    const hasModifications =
      justGeneratedByAI ||
      title.trim() !== initialForm.title ||
      status !== initialForm.status ||
      clientId !== initialForm.clientId ||
      vatRate !== initialForm.vatRate ||
      createdAt !== initialForm.createdAt ||
      validUntil !== initialForm.validUntil ||
      totalHT !== initialForm.totalHT ||
      totalTTC !== initialForm.totalTTC ||
      depositPercent !== initialForm.depositPercent ||
      discountPercent !== initialForm.discountPercent ||
      isSubcontracting !== initialForm.isSubcontracting ||
      lines.length !== initialForm.lines.length ||
      photos.length !== initialForm.photos.length ||
      Boolean(clientSignature);

    if (hasModifications) {
      setConfirmClose(true);
      return;
    }
    onClose();
  };

  const closeAttemptRef = useRef(handleCloseAttempt);
  closeAttemptRef.current = handleCloseAttempt;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showCatalogModal) {
        setShowCatalogModal(false);
        return;
      }
      if (!saving) {
        closeAttemptRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCatalogModal, saving]);

  // Recalcule automatiquement HT/TTC dès que les lignes ou la TVA changent
  useEffect(() => {
    if (lines.length > 0) {
      const sumHT = lines.reduce(
        (acc, l) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0),
        0,
      );
      setTotalHT(sumHT.toFixed(2));
    }
  }, [lines]);

  const sumHT = lines.length > 0
    ? lines.reduce((acc, l) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0)
    : parseFloat(totalHT) || 0;
  const numericDiscountPct = Math.min(100, Math.max(0, parseFloat(discountPercent) || 0));
  const discountAmount = sumHT * (numericDiscountPct / 100);
  const newSubtotalHT = Math.max(0, sumHT - discountAmount);
  const effectiveVatRate = isSubcontracting ? 0 : vatRate;
  const vatAmount = newSubtotalHT * (effectiveVatRate / 100);
  const finalTTC = newSubtotalHT + vatAmount;

  const numericDepositPct = Math.min(100, Math.max(0, parseFloat(depositPercent) || 0));
  const depositAmount = (finalTTC * numericDepositPct) / 100;

  const selectedClient =
    clients.find((c) => String(c.id) === clientId) || null;

  const statusStyle = getStatusStyle(status);

  const handleManualHTChange = (val: string) => {
    setTotalHT(val);
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed)) {
      setTotalTTC((parsed * (1 + vatRate / 100)).toFixed(2));
    } else {
      setTotalTTC('');
    }
  };

  const handleManualTTCChange = (val: string) => {
    setTotalTTC(val);
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed)) {
      setTotalHT((parsed / (1 + vatRate / 100)).toFixed(2));
    } else {
      setTotalHT('');
    }
  };

  const handleVatChange = (newVat: number) => {
    setVatRate(newVat);
    if (lines.length === 0) {
      const parsed = parseFloat(totalHT);
      if (!Number.isNaN(parsed)) {
        setTotalTTC((parsed * (1 + newVat / 100)).toFixed(2));
      }
    }
  };

  const handleAddFiles = async (fileList: FileList | null) => {
    if (!fileList) return;
    const imgFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (imgFiles.length === 0) return;

    const added: QuotePhoto[] = [];
    for (const f of imgFiles) {
      try {
        const compressed = await compressImageFile(f);
        added.push(compressed);
      } catch {
        // skip unreadable
      }
    }
    if (added.length > 0) {
      setPhotos((prev) => [...prev, ...added]);
      setIncludePhotosInPdf(true);
    }
  };

  const handleAddLine = (line: QuoteLine) => {
    setLines((prev) => [...prev, line]);
  };

  const handleUpdateLine = (idx: number, patch: Partial<QuoteLine>) => {
    setLines((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const handleRemoveLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const buildPayload = () => {
    const cleanLines = lines.filter(
      (l) => l.designation.trim() !== '' || Number(l.unitPrice) > 0,
    );
    const baseSum =
      cleanLines.length > 0
        ? cleanLines.reduce((acc, l) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0)
        : (parseFloat(totalHT) || 0);
    const finalDiscountPct = Math.min(100, Math.max(0, parseFloat(discountPercent) || 0));
    const finalDiscountAmt = baseSum * (finalDiscountPct / 100);
    const finalHT = Math.max(0, baseSum - finalDiscountAmt);
    const finalVatRate = isSubcontracting ? 0 : vatRate;
    const finalTTC = Number((finalHT * (1 + finalVatRate / 100)).toFixed(2));

    return {
      title: title.trim() || 'Nouveau devis',
      clientId: clientId ? Number(clientId) : null,
      status,
      vatRate: finalVatRate,
      validUntil: validUntil || getDefaultValidUntilISO(),
      createdAt: createdAt || getTodayISO(),
      totalHT: Number(finalHT.toFixed(2)),
      totalTTC: finalTTC,
      depositPercent: numericDepositPct,
      discountPercent: finalDiscountPct,
      isSubcontracting,
      includePhotosInPdf,
      lines: cleanLines,
      photos,
      clientSignature,
      clientSignedAt: clientSignature ? clientSignedAt || getTodayISO() : '',
      quoteTemplate: quote?.quoteTemplate || profile.defaultQuoteTemplate || 'classique',
    };
  };

  const handleSubmit = async (e?: React.FormEvent, overrideStatus?: QuoteStatus) => {
    if (e) e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const basePayload = buildPayload();
      const payload = overrideStatus ? { ...basePayload, status: overrideStatus } : basePayload;
      if (isEdit && quote) {
        const updated = await api.updateQuote(quote.id, payload);
        onSaved(updated, false);
        onToast(overrideStatus === 'Brouillon' ? 'Brouillon enregistré.' : 'Devis enregistré.');
      } else {
        const created = await api.createQuote({
          ...payload,
          clientRequestId: clientRequestIdRef.current,
        });
        onSaved(created, createMultiple);
        onToast(overrideStatus === 'Brouillon' ? 'Brouillon enregistré.' : `Devis ${created.number} créé.`);
        if (createMultiple) {
          clientRequestIdRef.current = generateClientRequestId();
          setTitle('');
          setStatus('Brouillon');
          setClientId('');
          setVatRate(
            Number.isFinite(Number(profile.defaultVat)) ? Number(profile.defaultVat) : 10,
          );
          setCreatedAt(getTodayISO());
          setValidUntil(getDefaultValidUntilISO());
          setTotalHT('');
          setTotalTTC('');
          setDepositPercent(String(profile.defaultDeposit || 30));
          setPhotos([]);
          setIncludePhotosInPdf(false);
          setLines([]);
          setClientSignature('');
          setClientSignedAt('');
          setStep(1);
        }
      }
    } catch (err: any) {
      if (err?.code === 'TRIAL_LIMIT_REACHED') {
        onToast(err.message, 'error');
        onTrialLimitReached?.();
      } else {
        onToast(err?.message || 'Erreur lors de la sauvegarde.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    const payload = buildPayload();
    let quoteToExport: Quote;

    if (isEdit && quote) {
      setSaving(true);
      try {
        quoteToExport = await api.updateQuote(quote.id, payload);
        onSaved(quoteToExport, true);
      } catch {
        quoteToExport = {
          ...quote,
          ...payload,
        };
      } finally {
        setSaving(false);
      }
    } else {
      quoteToExport = {
        id: 0,
        number: 'BROUILLON',
        ...payload,
      };
    }

    try {
      const filename = exportQuoteToPdf(quoteToExport, profile, selectedClient);
      onToast(`PDF "${filename}" téléchargé.`);
    } catch (err) {
      console.error(err);
      onToast('Erreur lors de la génération du PDF.', 'error');
    }
  };

  const effectiveShareToken = quote?.shareToken || localShareToken;
  const clientSignatureUrl = effectiveShareToken
    ? buildClientSignatureUrl(window.location.origin, effectiveShareToken)
    : '';

  const handleCopyClientLink = async () => {
    if (!isEdit || !quote || creatingShareLink) return;
    setShareError('');

    if (clientSignatureUrl) {
      try {
        await navigator.clipboard.writeText(clientSignatureUrl);
        setLinkCopied(true);
        onToast('Lien de signature client copié.', 'info');
        setTimeout(() => setLinkCopied(false), 2000);
      } catch {
        onToast('Sélectionnez le lien affiché pour le copier.', 'info');
      }
      return;
    }

    setCreatingShareLink(true);
    try {
      const { shareToken } = await api.createQuoteShareLink(quote.id);
      setLocalShareToken(shareToken);
      onSaved({ ...quote, shareToken }, true);
      const createdUrl = buildClientSignatureUrl(window.location.origin, shareToken);
      if (createdUrl) {
        try {
          await navigator.clipboard.writeText(createdUrl);
          setLinkCopied(true);
          onToast('Lien de signature client créé et copié.', 'info');
          setTimeout(() => setLinkCopied(false), 2000);
        } catch {
          onToast('Lien créé ! Sélectionnez le lien affiché pour le copier.', 'info');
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

  const handleDelete = async () => {
    if (!isEdit || !quote || !onDeleted) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    try {
      await api.deleteQuote(quote.id);
      onDeleted(quote.id);
      onToast('Devis supprimé.', 'info');
    } catch (err: any) {
      onToast(err?.message || 'Impossible de supprimer le devis.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B172C]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) handleCloseAttempt();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-2xl lg:max-w-4xl bg-white sm:border border-[#E6E0D4] rounded-t-[28px] sm:rounded-[28px] max-h-[92vh] flex flex-col overflow-hidden shadow-[0_24px_60px_-15px_rgba(11,23,44,0.3)] text-[#0B172C]"
      >
        {/* En-tête professionnel */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3.5 border-b border-[#E6E0D4] shrink-0 bg-white">
          {confirmClose ? (
            <div className="flex items-center justify-between w-full gap-2 py-0.5">
              <span className="text-xs font-bold text-[#0B172C]">
                Quitter sans enregistrer ?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmClose(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5 text-rose-600" />
                  <span>Rester</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Quitter</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold text-[#0B172C] tracking-tight truncate">
                    {isEdit ? `Modifier devis ${quote.number}` : 'Nouveau devis'}
                  </h2>
                  {justGeneratedByAI && (
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-[#FFF1ED] text-[#E85D3F] border border-[#FAD8CF] whitespace-nowrap">
                      Structuré par IA
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#718096] mt-0.5">
                  Étape {step} sur 3 — {step === 1 ? 'Infos & Client' : step === 2 ? 'Lignes & Tarifs' : 'Options, Photos & Signature'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseAttempt}
                aria-label="Fermer"
                className="w-9 h-9 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Barre de progression des 3 étapes */}
        <div className="px-6 py-3 bg-[#FAF8F5] border-b border-[#E6E0D4] grid grid-cols-3 gap-2 shrink-0">
          {[
            { num: 1, label: '1. Client & Infos' },
            { num: 2, label: '2. Lignes & Prix' },
            { num: 3, label: '3. Finalisation' },
          ].map((s) => {
            const isActive = step === s.num;
            const isPassed = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num as any)}
                className="flex flex-col gap-1.5 text-left cursor-pointer group"
              >
                <div
                  className={`h-1.5 w-full rounded-full transition-all ${
                    isActive
                      ? 'bg-[#E85D3F]'
                      : isPassed
                      ? 'bg-[#0B172C]'
                      : 'bg-[#E6E0D4] group-hover:bg-[#C9C0B1]'
                  }`}
                />
                <span
                  className={`text-[10px] sm:text-[11px] font-bold truncate ${
                    isActive
                      ? 'text-[#E85D3F]'
                      : isPassed
                      ? 'text-[#0B172C]'
                      : 'text-[#718096]'
                  }`}
                >
                  {s.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Corps du formulaire par étapes */}
        <form id="quote-editor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {step === 1 && (
            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }} className="space-y-4">
              <div>
                <label htmlFor="qf-title" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                  Objet de la prestation / du devis *
                </label>
                <input
                  id="qf-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex : Mission de conseil ou création de site web"
                  className="w-full h-12 px-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm font-semibold text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:ring-2 focus:ring-[#E85D3F]/20 focus:border-[#E85D3F]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0B172C] mb-1.5">Client</label>
                  <div className="relative">
                    <select
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      className="custom-select w-full h-11 px-3.5 pr-9 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-xs font-semibold text-[#0B172C] focus:outline-none focus:ring-2 focus:ring-[#E85D3F]/20 focus:border-[#E85D3F] cursor-pointer"
                    >
                      <option value="">Sélectionner un client...</option>
                      {clients.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name} {c.address ? `(${c.address})` : ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-[#718096] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B172C] mb-1.5">Statut du devis</label>
                  <div className="relative">
                    <span className={`w-2.5 h-2.5 rounded-full ${statusStyle.dot} absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none`} />
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as QuoteStatus)}
                      className="custom-select w-full h-11 pl-8 pr-9 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-xs font-semibold text-[#0B172C] focus:outline-none focus:ring-2 focus:ring-[#E85D3F]/20 focus:border-[#E85D3F] cursor-pointer"
                    >
                      <option value="Brouillon">Brouillon</option>
                      <option value="Envoyé">Envoyé</option>
                      <option value="Accepté">Accepté</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-[#718096] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {selectedClient && (
                <div className="bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-4 text-xs space-y-1">
                  <p className="font-bold text-[#0B172C]">{selectedClient.name}</p>
                  {selectedClient.address && <p className="text-[#4A5568]">{selectedClient.address}</p>}
                  {selectedClient.phone && <p className="text-[#4A5568] tabular-nums">Tél : {selectedClient.phone}</p>}
                  {selectedClient.email && <p className="text-[#4A5568]">Email : {selectedClient.email}</p>}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-bold text-[#0B172C] mb-1.5">Date du devis</label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#718096] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={createdAt}
                      onChange={(e) => setCreatedAt(e.target.value)}
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-xs font-medium text-[#0B172C] focus:outline-none focus:ring-2 focus:ring-[#E85D3F]/20 focus:border-[#E85D3F]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0B172C] mb-1.5">Validité (Jusqu&apos;au)</label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#718096] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-xs font-medium text-[#0B172C] focus:outline-none focus:ring-2 focus:ring-[#E85D3F]/20 focus:border-[#E85D3F]"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }} className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0B172C]">Prestations &amp; Tarifs</h3>
                  <p className="text-xs text-[#718096]">Ajoutez vos lignes ou piochez dans le catalogue métiers</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCatalogModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFF1ED] hover:bg-[#FAD8CF]/70 border border-[#FAD8CF] text-xs font-bold text-[#C84326] transition-colors cursor-pointer shrink-0"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Catalogue métiers</span>
                </button>
              </div>

              {/* Taux TVA global, Remise & Sous-traitance */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 lg:gap-3">
                <div className="bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-3.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0B172C]">Taux de TVA applicable</span>
                  <select
                    disabled={isSubcontracting}
                    value={String(vatRate)}
                    onChange={(e) => handleVatChange(parseFloat(e.target.value))}
                    className="custom-select h-9 px-3 rounded-xl bg-white border border-[#E6E0D4] text-xs font-semibold text-[#0B172C] focus:outline-none focus:border-[#E85D3F] cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <option value="0">TVA 0% (Franchise)</option>
                    <option value="5.5">TVA 5.5%</option>
                    <option value="10">TVA 10%</option>
                    <option value="20">TVA 20%</option>
                  </select>
                </div>

                {/* Option Remise (%) */}
                <div className="bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-3.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0B172C]">Remise globale (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={discountPercent}
                    onChange={(e) => setDiscountPercent(e.target.value)}
                    className="w-24 h-9 px-2 rounded-xl bg-white border border-[#E6E0D4] text-xs font-bold text-[#0B172C] text-center tabular-nums focus:outline-none focus:border-[#E85D3F] shrink-0"
                  />
                </div>

                {/* Option Sous-traitance (Autoliquidation de la TVA) */}
                <label className="flex items-center gap-2.5 cursor-pointer select-none bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-3.5">
                  <input
                    type="checkbox"
                    checked={isSubcontracting}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsSubcontracting(checked);
                      if (checked) {
                        setVatRate(0);
                      } else {
                        setVatRate(Number.isFinite(Number(profile.defaultVat)) ? Number(profile.defaultVat) : 10);
                      }
                    }}
                    className="w-4 h-4 rounded border-[#C9C0B1] text-[#E85D3F] accent-[#E85D3F] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-[#0B172C] block">Sous-traitance (Autoliquidation de la TVA)</span>
                    <span className="text-[11px] text-[#718096] block">TVA à 0% et mention légale obligatoire</span>
                  </div>
                </label>
              </div>

              {/* Boutons rapides Main-d'œuvre & Déplacement */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleAddLine({
                      designation: "Main-d'œuvre",
                      qty: 1,
                      unit: 'h',
                      unitPrice: profile.hourlyRate || 65,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-[#F2EDE4] hover:bg-[#E6E0D4] border border-[#E6E0D4] text-xs font-semibold text-[#0B172C] transition-colors cursor-pointer"
                >
                  + Main-d&apos;œuvre ({profile.hourlyRate} €/h)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddLine({
                      designation: 'Forfait déplacement',
                      qty: 1,
                      unit: 'forfait',
                      unitPrice: profile.travelFee || 50,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-[#F2EDE4] hover:bg-[#E6E0D4] border border-[#E6E0D4] text-xs font-semibold text-[#0B172C] transition-colors cursor-pointer"
                >
                  + Déplacement ({profile.travelFee} €)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddLine({ designation: '', qty: 1, unit: 'u', unitPrice: 0 })
                  }
                  className="px-3.5 py-2 rounded-xl bg-[#0B172C] hover:bg-[#142544] text-xs font-bold text-white transition-colors cursor-pointer ml-auto"
                >
                  + Ligne libre
                </button>
              </div>

              {/* Liste des lignes */}
              {lines.length === 0 ? (
                <div className="border border-dashed border-[#C9C0B1] rounded-2xl p-6 text-center space-y-1.5 bg-[#FAF8F5]">
                  <p className="text-xs font-bold text-[#0B172C]">Aucune ligne dans ce devis</p>
                  <p className="text-[11px] text-[#718096]">Ajoutez une ligne libre ou utilisez le catalogue par métiers.</p>
                </div>
              ) : (
                <div className="space-y-3 lg:space-y-2.5">
                  {lines.map((line, idx) => {
                    const lineTotal = (Number(line.qty) || 0) * (Number(line.unitPrice) || 0);
                    return (
                      <div
                        key={idx}
                        className="bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-3.5 grid grid-cols-12 lg:grid-cols-[minmax(0,1fr)_84px_88px_104px_104px_40px] gap-2 lg:gap-2.5 items-end"
                      >
                        <div className="col-span-10 lg:col-span-1 order-1 lg:order-none">
                          <label className="hidden lg:block text-[10px] font-bold text-[#718096] mb-0.5">
                            Désignation
                          </label>
                          <input
                            type="text"
                            value={line.designation}
                            onChange={(e) => handleUpdateLine(idx, { designation: e.target.value })}
                            placeholder="Désignation de la prestation..."
                            className="w-full h-10 lg:h-9 px-3 rounded-xl bg-white border border-[#E6E0D4] text-xs font-semibold text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:border-[#E85D3F]"
                          />
                        </div>
                        <div className="col-span-3 lg:col-span-1 order-3 lg:order-none">
                          <label className="block text-[10px] font-bold text-[#718096] mb-0.5">Quantité</label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={line.qty}
                            onChange={(e) => handleUpdateLine(idx, { qty: parseFloat(e.target.value) || 0 })}
                            className="w-full h-9 px-2 rounded-xl bg-white border border-[#E6E0D4] text-xs text-[#0B172C] tabular-nums focus:outline-none focus:border-[#E85D3F]"
                          />
                        </div>
                        <div className="col-span-3 lg:col-span-1 order-4 lg:order-none">
                          <label className="block text-[10px] font-bold text-[#718096] mb-0.5">Unité</label>
                          <select
                            value={line.unit || 'u'}
                            onChange={(e) => handleUpdateLine(idx, { unit: e.target.value })}
                            className="w-full h-9 px-1.5 rounded-xl bg-white border border-[#E6E0D4] text-xs text-[#0B172C] focus:outline-none focus:border-[#E85D3F] cursor-pointer"
                          >
                            <option value="u">u</option>
                            <option value="h">h</option>
                            <option value="forfait">forf.</option>
                            <option value="m²">m²</option>
                            <option value="ml">ml</option>
                          </select>
                        </div>
                        <div className="col-span-3 lg:col-span-1 order-5 lg:order-none">
                          <label className="block text-[10px] font-bold text-[#718096] mb-0.5">P.U. HT (€)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={line.unitPrice}
                            onChange={(e) => handleUpdateLine(idx, { unitPrice: parseFloat(e.target.value) || 0 })}
                            className="w-full h-9 px-2 rounded-xl bg-white border border-[#E6E0D4] text-xs text-[#0B172C] tabular-nums focus:outline-none focus:border-[#E85D3F]"
                          />
                        </div>
                        <div className="col-span-3 lg:col-span-1 order-6 lg:order-none text-right pb-2">
                          <span className="hidden lg:block text-[10px] font-bold text-[#718096] mb-1">Total HT</span>
                          <span className="text-xs font-extrabold text-[#0B172C] tabular-nums whitespace-nowrap">
                            {formatMoney(lineTotal, true)}
                          </span>
                        </div>
                        <div className="col-span-2 lg:col-span-1 order-2 lg:order-none flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(idx)}
                            aria-label="Supprimer"
                            className="w-10 h-10 lg:w-9 lg:h-9 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Si aucune ligne, saisie globale HT/TTC */}
              {lines.length === 0 && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-[#0B172C] mb-1">Total HT (€)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={totalHT}
                      onChange={(e) => handleManualHTChange(e.target.value)}
                      placeholder="0.00"
                      className="w-full h-11 px-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] tabular-nums focus:outline-none focus:border-[#E85D3F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0B172C] mb-1">Total TTC (€)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={totalTTC}
                      onChange={(e) => handleManualTTCChange(e.target.value)}
                      placeholder="0.00"
                      className="w-full h-11 px-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] tabular-nums focus:outline-none focus:border-[#E85D3F]"
                    />
                  </div>
                </div>
              )}

              {/* Acompte & Résumé financier */}
              <div className="bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#0B172C]">Acompte demandé à la signature (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={depositPercent}
                    onChange={(e) => setDepositPercent(e.target.value)}
                    className="w-20 h-9 px-2 rounded-xl bg-white border border-[#E6E0D4] text-xs font-bold text-[#0B172C] text-center tabular-nums focus:outline-none focus:border-[#E85D3F]"
                  />
                </div>
                <div className="pt-2.5 border-t border-[#E6E0D4] space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#4A5568]">
                    <span>Sous-total HT</span>
                    <span className="font-semibold text-[#0B172C] tabular-nums">{formatMoneySpaced(sumHT)}</span>
                  </div>
                  {numericDiscountPct > 0 && (
                    <>
                      <div className="flex justify-between text-[#C84326] font-medium">
                        <span>Remise ({numericDiscountPct}%)</span>
                        <span className="tabular-nums font-bold">-{formatMoneySpaced(discountAmount)}</span>
                      </div>
                      <div className="flex justify-between text-[#4A5568]">
                        <span>Total HT après remise</span>
                        <span className="font-semibold text-[#0B172C] tabular-nums">{formatMoneySpaced(newSubtotalHT)}</span>
                      </div>
                    </>
                  )}
                  {isSubcontracting ? (
                    <div className="text-[10px] text-amber-800 italic py-1.5 px-2.5 bg-amber-50 border border-amber-200 rounded-lg">
                      Autoliquidation de la TVA – Article 283-2 nonies du CGI (TVA due par le preneur)
                    </div>
                  ) : (
                    <div className="flex justify-between text-[#4A5568]">
                      <span>TVA ({vatRate}%)</span>
                      <span className="font-semibold text-[#0B172C] tabular-nums">{formatMoneySpaced(vatAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-baseline pt-2.5 border-t border-[#E6E0D4] font-bold text-[#0B172C] text-sm">
                    <span>Total TTC</span>
                    <span className="text-lg font-extrabold tabular-nums text-[#E85D3F]">{formatMoneySpaced(finalTTC)}</span>
                  </div>
                  {numericDepositPct > 0 && (
                    <div className="flex justify-between text-xs text-[#C84326] font-semibold pt-1">
                      <span>Acompte ({numericDepositPct}%)</span>
                      <span className="tabular-nums font-bold">{formatMoneySpaced(depositAmount)}</span>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }} className="space-y-5">
              {/* Option de partage client */}
              <div className="bg-[#FFF1ED] border border-[#FAD8CF] rounded-2xl p-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <h4 className="text-xs font-bold text-[#0B172C]">Lien de signature client</h4>
                    <p className="text-[11px] text-[#4A5568]">
                      {isEdit && quote
                        ? 'Permet au client de consulter, télécharger en PDF et signer ce devis en ligne.'
                        : 'Enregistrez d’abord le devis pour générer un lien unique de signature client.'}
                    </p>
                  </div>
                  {isEdit && quote && (
                    <button
                      type="button"
                      onClick={handleCopyClientLink}
                      disabled={creatingShareLink}
                      className="px-3.5 py-2 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] disabled:opacity-60 text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {creatingShareLink ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : linkCopied ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>
                        {creatingShareLink
                          ? 'Création...'
                          : linkCopied
                          ? 'Copié !'
                          : clientSignatureUrl
                          ? 'Copier le lien'
                          : 'Créer le lien'}
                      </span>
                    </button>
                  )}
                </div>

                {isEdit && quote && clientSignatureUrl && (
                  <input
                    type="text"
                    readOnly
                    value={clientSignatureUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="Lien unique de signature client"
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#FAD8CF] text-[11px] font-mono text-[#0B172C] focus:outline-none focus:border-[#E85D3F]"
                  />
                )}

                {shareError && (
                  <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {shareError}
                  </p>
                )}
              </div>

              {/* Photos & Documents */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-[#0B172C]">Photos et documents annexes</label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    handleAddFiles(e.dataTransfer.files);
                  }}
                  className={`border border-dashed rounded-2xl p-4 flex items-center gap-3 cursor-pointer transition-colors ${
                    dragging
                      ? 'border-[#E85D3F] bg-[#FFF1ED]'
                      : 'border-[#C9C0B1] hover:border-[#0B172C] bg-[#FAF8F5]'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-white border border-[#E6E0D4] flex items-center justify-center text-[#0B172C] shrink-0 shadow-2xs">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0B172C]">Ajouter des photos ou documents</p>
                    <p className="text-[11px] text-[#718096]">JPG, PNG — affichés en annexe sur le PDF</p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handleAddFiles(e.target.files)}
                  />
                </div>

                {photos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {photos.map((ph, idx) => (
                      <div key={idx} className="relative rounded-xl overflow-hidden border border-[#E6E0D4] aspect-square bg-[#F2EDE4]">
                        <img src={ph.dataUrl} alt="Chantier" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#0B172C]/85 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={includePhotosInPdf}
                    onChange={(e) => setIncludePhotosInPdf(e.target.checked)}
                    className="w-4 h-4 rounded border-[#C9C0B1] text-[#E85D3F] accent-[#E85D3F] cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-[#0B172C]">Inclure les photos dans le PDF</span>
                </label>
              </div>

              <hr className="border-[#E6E0D4]" />

              {/* Signature du client */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#0B172C]">Signature du client (Bon pour accord)</label>
                  {clientSignature && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                      Signé
                    </span>
                  )}
                </div>
                <SignaturePad
                  value={clientSignature}
                  onChange={(url) => {
                    setClientSignature(url);
                    setClientSignedAt(url ? clientSignedAt || getTodayISO() : '');
                  }}
                  height={130}
                  placeholder="Faites signer le client sur l'écran"
                  helperText="Facultatif (peut aussi être signé après impression)"
                />
              </div>

              {/* Bouton de suppression en mode édition */}
              {isEdit && (
                <div className="pt-4 border-t border-[#E6E0D4]">
                  <div className="flex items-center justify-between bg-rose-50 border border-rose-200 rounded-2xl p-4 gap-3">
                    <div>
                      <p className="text-xs font-bold text-rose-950">Zone de danger</p>
                      <p className="text-[11px] text-rose-700">La suppression d&apos;un devis est définitive.</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={saving}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                        confirmDelete
                          ? 'bg-rose-600 text-white shadow-md hover:bg-rose-700'
                          : 'bg-white text-rose-700 border border-rose-300 hover:bg-rose-100/60'
                      }`}
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{confirmDelete ? 'Confirmer' : 'Supprimer'}</span>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </form>

        {/* Pied de modale / Boutons de navigation et action */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#FAF8F5] border-t border-[#E6E0D4] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 shrink-0">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev - 1) as any)}
              className={`px-3.5 sm:px-4 py-2.5 rounded-xl bg-white border border-[#E6E0D4] hover:bg-[#F2EDE4] text-xs font-bold text-[#0B172C] flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                step === 3 ? 'flex-1 min-w-[104px] sm:flex-none min-h-[44px] sm:min-h-0' : 'min-h-[42px] sm:min-h-0'
              }`}
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Précédent</span>
            </button>
          ) : (
            <div />
          )}

          <div className={step === 3 ? 'contents sm:flex sm:items-center sm:gap-2' : 'flex items-center gap-2'}>
            {isEdit && (
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={saving}
                className={`px-3.5 sm:px-4 py-2.5 rounded-xl bg-white border border-[#E6E0D4] hover:bg-[#F2EDE4] text-xs font-bold text-[#0B172C] flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  step === 3 ? 'flex-1 min-w-[84px] sm:flex-none min-h-[44px] sm:min-h-0' : 'min-h-[42px] sm:min-h-0'
                }`}
              >
                <Download className="w-4 h-4 text-[#E85D3F] shrink-0" />
                <span>PDF</span>
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev + 1) as any)}
                className="px-5 py-2.5 min-h-[42px] sm:min-h-0 rounded-xl bg-[#0B172C] hover:bg-[#142544] text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all"
              >
                <span>Suivant</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <div className="contents sm:flex sm:items-center sm:gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex-1 min-w-[96px] sm:flex-none min-h-[44px] sm:min-h-0 px-3.5 py-2.5 rounded-xl bg-white border border-[#E6E0D4] hover:bg-[#F2EDE4] text-xs font-bold text-[#0B172C] flex items-center justify-center cursor-pointer transition-colors"
                >
                  Modifier
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStatus('Brouillon');
                    handleSubmit(undefined, 'Brouillon');
                  }}
                  disabled={saving}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2.5 rounded-xl bg-white border border-[#E6E0D4] hover:bg-[#F2EDE4] text-xs font-bold text-[#0B172C] cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                  <span>Enregistrer le brouillon</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const finalStatus = status === 'Brouillon' ? 'Envoyé' : status;
                    setStatus(finalStatus);
                    handleSubmit(undefined, finalStatus);
                  }}
                  disabled={saving}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2.5 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] disabled:opacity-50 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_6px_16px_-4px_rgba(232,93,63,0.45)] transition-all"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                  <span>Terminer</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.div>

      {/* Modale Catalogue de Templates par catégories */}
      {showCatalogModal && (
        <div
          className="fixed inset-0 z-[60] bg-[#0B172C]/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCatalogModal(false);
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg lg:max-w-2xl bg-white rounded-3xl border border-[#E6E0D4] shadow-2xl overflow-hidden max-h-[85vh] flex flex-col text-[#0B172C]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E0D4] bg-[#FAF8F5]">
              <div>
                <h3 className="text-base font-extrabold text-[#0B172C]">Catalogue de modèles par métiers</h3>
                <p className="text-xs text-[#718096]">Cliquez sur une prestation pour l&apos;ajouter à votre devis</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCatalogModal(false)}
                className="w-9 h-9 rounded-xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {TEMPLATE_CATEGORIES.map((cat, catIdx) => (
                <div key={catIdx} className="space-y-2.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#E85D3F]">
                    {cat.category}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {cat.items.map((item, itemIdx) => (
                      <button
                        key={itemIdx}
                        type="button"
                        onClick={() => {
                          handleAddLine({
                            designation: item.designation,
                            qty: item.qty,
                            unit: item.unit,
                            unitPrice: item.unitPrice,
                          });
                          setShowCatalogModal(false);
                          onToast(`Ligne "${item.designation}" ajoutée.`);
                        }}
                        className="text-left bg-[#FAF8F5] hover:bg-[#FFF1ED] border border-[#E6E0D4] hover:border-[#FAD8CF] rounded-2xl p-3.5 transition-all cursor-pointer group"
                      >
                        <p className="text-xs font-bold text-[#0B172C] group-hover:text-[#E85D3F] line-clamp-2">
                          {item.designation}
                        </p>
                        <p className="text-xs font-extrabold text-[#4A5568] mt-1.5 tabular-nums">
                          {formatMoney(item.unitPrice, true)} HT <span className="font-normal text-[#718096]">/ {item.unit}</span>
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 border-t border-[#E6E0D4] bg-[#FAF8F5] text-right">
              <button
                type="button"
                onClick={() => setShowCatalogModal(false)}
                className="px-5 py-2 rounded-xl bg-[#0B172C] hover:bg-[#142544] text-xs font-bold text-white cursor-pointer transition-colors"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
