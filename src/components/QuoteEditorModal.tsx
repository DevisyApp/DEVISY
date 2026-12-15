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
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const TEMPLATE_CATEGORIES = [
  {
    category: 'Plomberie',
    items: [
      { designation: 'Remplacement mitigeur évier / lavabo', qty: 1, unit: 'u', unitPrice: 120 },
      { designation: 'Débouchage canalisation haute pression', qty: 1, unit: 'forfait', unitPrice: 150 },
      { designation: 'Recherche de fuite destructive / non destructive', qty: 1, unit: 'forfait', unitPrice: 220 },
      { designation: 'Pose WC suspendu avec bâti-support', qty: 1, unit: 'u', unitPrice: 480 },
    ],
  },
  {
    category: 'Chauffage',
    items: [
      { designation: 'Entretien annuel chaudière gaz / fioul', qty: 1, unit: 'u', unitPrice: 140 },
      { designation: 'Remplacement radiateur eau chaude', qty: 1, unit: 'u', unitPrice: 350 },
      { designation: 'Désembouage complet installation chauffage', qty: 1, unit: 'forfait', unitPrice: 650 },
      { designation: 'Pose thermostat connecté programmable', qty: 1, unit: 'u', unitPrice: 210 },
    ],
  },
  {
    category: 'Électricité',
    items: [
      { designation: 'Mise en conformité tableau électrique (1 rangée)', qty: 1, unit: 'u', unitPrice: 450 },
      { designation: 'Pose prise de courant 16A terre', qty: 1, unit: 'u', unitPrice: 85 },
      { designation: 'Remplacement luminaire / plafonnier', qty: 1, unit: 'u', unitPrice: 65 },
      { designation: 'Recherche de panne électrique et diagnostic', qty: 1, unit: 'forfait', unitPrice: 130 },
    ],
  },
  {
    category: 'Dépannage / Urgence',
    items: [
      { designation: 'Forfait intervention urgence (jour ouvré)', qty: 1, unit: 'forfait', unitPrice: 150 },
      { designation: 'Forfait ouverture de porte claquée', qty: 1, unit: 'forfait', unitPrice: 180 },
      { designation: 'Réparation fuite d\'urgence sur canalisation', qty: 1, unit: 'forfait', unitPrice: 200 },
    ],
  },
  {
    category: 'Rénovation',
    items: [
      { designation: 'Peinture murs et plafonds (impression + 2 couches)', qty: 25, unit: 'm²', unitPrice: 35 },
      { designation: 'Pose carrelage sol grand format', qty: 15, unit: 'm²', unitPrice: 55 },
      { designation: 'Démolition cloison placo et évacuation gravats', qty: 1, unit: 'forfait', unitPrice: 380 },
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
  onToast,
}: QuoteEditorModalProps) {
  const isEdit = mode === 'edit' && quote !== null;

  // Étapes : 1 (Infos & Client), 2 (Lignes & Prix), 3 (Options & Finalisation)
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const [title, setTitle] = useState(isEdit ? quote.title : '');
  const [status, setStatus] = useState<QuoteStatus>(isEdit ? quote.status : 'Brouillon');
  const [clientId, setClientId] = useState<string>(
    isEdit
      ? quote.clientId
        ? String(quote.clientId)
        : ''
      : prefillClientId
      ? String(prefillClientId)
      : '',
  );
  const [vatRate, setVatRate] = useState<number>(
    isEdit
      ? quote.vatRate
      : Number.isFinite(Number(profile.defaultVat))
      ? Number(profile.defaultVat)
      : 10,
  );
  const [createdAt, setCreatedAt] = useState<string>(
    isEdit ? quote.createdAt : getTodayISO(),
  );
  const [validUntil, setValidUntil] = useState<string>(
    isEdit ? quote.validUntil : getDefaultValidUntilISO(),
  );
  const [totalHT, setTotalHT] = useState<string>(
    isEdit && quote.totalHT > 0 ? String(quote.totalHT) : '',
  );
  const [totalTTC, setTotalTTC] = useState<string>(
    isEdit && quote.totalTTC > 0 ? String(quote.totalTTC) : '',
  );
  const [depositPercent, setDepositPercent] = useState<string>(
    isEdit
      ? String(quote.depositPercent)
      : String(profile.defaultDeposit || 30),
  );
  const [discountPercent, setDiscountPercent] = useState<string>(
    isEdit ? String(quote.discountPercent ?? 0) : '0',
  );
  const [isSubcontracting, setIsSubcontracting] = useState<boolean>(
    isEdit ? Boolean(quote.isSubcontracting) : false,
  );
  const [photos, setPhotos] = useState<QuotePhoto[]>(
    isEdit ? quote.photos : [],
  );
  const [includePhotosInPdf, setIncludePhotosInPdf] = useState<boolean>(
    isEdit ? quote.includePhotosInPdf : false,
  );
  const [lines, setLines] = useState<QuoteLine[]>(
    isEdit ? quote.lines : [],
  );
  const [clientSignature, setClientSignature] = useState<string>(
    isEdit ? quote.clientSignature || '' : '',
  );
  const [clientSignedAt, setClientSignedAt] = useState<string>(
    isEdit ? quote.clientSignedAt || '' : '',
  );
  const [createMultiple, setCreateMultiple] = useState(false);

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const payload = buildPayload();
      if (isEdit && quote) {
        const updated = await api.updateQuote(quote.id, payload);
        onSaved(updated, false);
        onToast('Devis enregistré.');
      } else {
        const created = await api.createQuote(payload);
        onSaved(created, createMultiple);
        onToast(`Devis ${created.number} créé.`);
        if (createMultiple) {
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
      onToast(err?.message || 'Erreur lors de la sauvegarde.', 'error');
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

  const handleCopyClientLink = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}${isEdit && quote ? `?quote=${quote.id}` : ''}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      onToast('Lien client copié pour consultation et signature à distance.', 'info');
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      onToast('Copie du lien non supportée.', 'error');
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
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-2xl bg-white sm:border border-slate-200 rounded-t-[28px] sm:rounded-[28px] max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-slate-900"
      >
        {/* En-tête professionnel */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-slate-100 shrink-0 bg-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900 tracking-tight truncate">
                {isEdit ? `Modifier devis ${quote.number}` : 'Nouveau devis'}
              </h2>
              {justGeneratedByAI && (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-600 border border-orange-200 whitespace-nowrap">
                  Généré par IA
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Étape {step} sur 3 — {step === 1 ? 'Infos & Client' : step === 2 ? 'Lignes & Tarifs' : 'Options, Photos & Signature'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barre de progression des 3 étapes */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-100 flex items-center gap-2 shrink-0">
          {[
            { num: 1, label: '1. Client & Infos' },
            { num: 2, label: '2. Lignes & Prix' },
            { num: 3, label: '3. Options & Finalisation' },
          ].map((s) => {
            const isActive = step === s.num;
            const isPassed = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num as any)}
                className={`flex-1 h-2 rounded-full transition-all cursor-pointer ${
                  isActive
                    ? 'bg-orange-500 shadow-sm'
                    : isPassed
                    ? 'bg-[#0F294A]'
                    : 'bg-slate-200'
                }`}
                title={s.label}
              />
            );
          })}
        </div>

        {/* Corps du formulaire par étapes */}
        <form id="quote-editor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {step === 1 && (
            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
              <div>
                <label htmlFor="qf-title" className="block text-xs font-bold text-slate-700 mb-1.5">
                  Objet du chantier (Titre du devis) *
                </label>
                <input
                  id="qf-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex : Remplacement ballon d'eau chaude"
                  className="w-full h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Client</label>
                  <div className="relative">
                    <select
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      className="custom-select w-full h-11 px-3.5 pr-9 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-slate-900 cursor-pointer"
                    >
                      <option value="">Sélectionner un client...</option>
                      {clients.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name} {c.address ? `(${c.address})` : ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Statut du devis</label>
                  <div className="relative">
                    <span className={`w-2.5 h-2.5 rounded-full ${statusStyle.dot} absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none`} />
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as QuoteStatus)}
                      className="custom-select w-full h-11 pl-8 pr-9 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-slate-900 cursor-pointer"
                    >
                      <option value="Brouillon">Brouillon</option>
                      <option value="Envoyé">Envoyé</option>
                      <option value="Accepté">Accepté</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {selectedClient && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs space-y-1">
                  <p className="font-bold text-slate-900">{selectedClient.name}</p>
                  {selectedClient.address && <p className="text-slate-600">{selectedClient.address}</p>}
                  {selectedClient.phone && <p className="text-slate-600">Tél : {selectedClient.phone}</p>}
                  {selectedClient.email && <p className="text-slate-600">Email : {selectedClient.email}</p>}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Date du devis</label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={createdAt}
                      onChange={(e) => setCreatedAt(e.target.value)}
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Validité (Jusqu&apos;au)</label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Prestations &amp; Tarifs</h3>
                  <p className="text-xs text-slate-500">Ajoutez vos lignes ou piochez dans le catalogue métiers</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCatalogModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 text-xs font-bold text-orange-600 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Catalogue métiers</span>
                </button>
              </div>

              {/* Taux TVA global */}
              <div className="space-y-3">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Taux de TVA applicable</span>
                  <select
                    disabled={isSubcontracting}
                    value={String(vatRate)}
                    onChange={(e) => handleVatChange(parseFloat(e.target.value))}
                    className="custom-select h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-slate-900 cursor-pointer disabled:opacity-50"
                  >
                    <option value="0">TVA 0% (Franchise)</option>
                    <option value="5.5">TVA 5.5%</option>
                    <option value="10">TVA 10%</option>
                    <option value="20">TVA 20%</option>
                  </select>
                </div>

                {/* Option Remise (%) */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Remise globale (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={discountPercent}
                    onChange={(e) => setDiscountPercent(e.target.value)}
                    className="w-24 h-9 px-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-900 text-center tabular-nums focus:outline-none focus:border-slate-900"
                  />
                </div>

                {/* Option Sous-traitance (Autoliquidation de la TVA) */}
                <label className="flex items-center gap-2.5 cursor-pointer select-none bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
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
                    className="w-4 h-4 rounded border-slate-300 text-orange-500 accent-orange-500 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Sous-traitance (Autoliquidation de la TVA)</span>
                    <span className="text-[11px] text-slate-500 block">TVA à 0% et mention légale obligatoire</span>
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
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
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
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  + Déplacement ({profile.travelFee} €)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddLine({ designation: '', qty: 1, unit: 'u', unitPrice: 0 })
                  }
                  className="px-3 py-2 rounded-xl bg-[#0F294A] hover:bg-[#1a3862] text-xs font-semibold text-white transition-colors cursor-pointer ml-auto"
                >
                  + Ligne libre
                </button>
              </div>

              {/* Liste des lignes */}
              {lines.length === 0 ? (
                <div className="border border-dashed border-slate-300 rounded-2xl p-6 text-center space-y-2 bg-slate-50/50">
                  <p className="text-xs font-bold text-slate-700">Aucune ligne dans ce devis</p>
                  <p className="text-[11px] text-slate-500">Ajoutez une ligne libre ou utilisez le catalogue par métiers.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {lines.map((line, idx) => {
                    const lineTotal = (Number(line.qty) || 0) * (Number(line.unitPrice) || 0);
                    return (
                      <div key={idx} className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={line.designation}
                            onChange={(e) => handleUpdateLine(idx, { designation: e.target.value })}
                            placeholder="Désignation de la prestation..."
                            className="flex-1 h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(idx)}
                            aria-label="Supprimer"
                            className="w-10 h-10 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-12 gap-2 items-center">
                          <div className="col-span-3">
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Quantité</label>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={line.qty}
                              onChange={(e) => handleUpdateLine(idx, { qty: parseFloat(e.target.value) || 0 })}
                              className="w-full h-9 px-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 tabular-nums focus:outline-none focus:border-slate-900"
                            />
                          </div>
                          <div className="col-span-3">
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Unité</label>
                            <select
                              value={line.unit || 'u'}
                              onChange={(e) => handleUpdateLine(idx, { unit: e.target.value })}
                              className="w-full h-9 px-1 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-slate-900 cursor-pointer"
                            >
                              <option value="u">u</option>
                              <option value="h">h</option>
                              <option value="forfait">forf.</option>
                              <option value="m²">m²</option>
                              <option value="ml">ml</option>
                            </select>
                          </div>
                          <div className="col-span-3">
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">P.U. HT (€)</label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={line.unitPrice}
                              onChange={(e) => handleUpdateLine(idx, { unitPrice: parseFloat(e.target.value) || 0 })}
                              className="w-full h-9 px-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 tabular-nums focus:outline-none focus:border-slate-900"
                            />
                          </div>
                          <div className="col-span-3 text-right pt-4">
                            <span className="text-xs font-bold text-slate-900 tabular-nums">
                              {formatMoney(lineTotal, true)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Si aucune ligne, saisie globale HT/TTC */}
              {lines.length === 0 && (
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Total HT (€)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={totalHT}
                      onChange={(e) => handleManualHTChange(e.target.value)}
                      placeholder="0.00"
                      className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Total TTC (€)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={totalTTC}
                      onChange={(e) => handleManualTTCChange(e.target.value)}
                      placeholder="0.00"
                      className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>
              )}

              {/* Acompte & Résumé financier */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">Acompte demandé à la signature (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={depositPercent}
                    onChange={(e) => setDepositPercent(e.target.value)}
                    className="w-20 h-9 px-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-900 text-center tabular-nums focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div className="pt-2 border-t border-slate-200 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Sous-total HT</span>
                    <span className="font-semibold text-slate-900 tabular-nums">{formatMoneySpaced(sumHT)}</span>
                  </div>
                  {numericDiscountPct > 0 && (
                    <>
                      <div className="flex justify-between text-orange-600 font-medium">
                        <span>Remise ({numericDiscountPct}%)</span>
                        <span className="tabular-nums font-bold">-{formatMoneySpaced(discountAmount)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Total HT après remise</span>
                        <span className="font-semibold text-slate-900 tabular-nums">{formatMoneySpaced(newSubtotalHT)}</span>
                      </div>
                    </>
                  )}
                  {isSubcontracting ? (
                    <div className="text-[10px] text-amber-800 italic py-1 px-2 bg-amber-50 border border-amber-200 rounded-lg">
                      Autoliquidation de la TVA – Article 283-2 nonies du CGI (TVA due par le preneur)
                    </div>
                  ) : (
                    <div className="flex justify-between text-slate-600">
                      <span>TVA ({vatRate}%)</span>
                      <span className="font-semibold text-slate-900 tabular-nums">{formatMoneySpaced(vatAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-baseline pt-2 border-t border-slate-200 font-bold text-slate-900 text-sm">
                    <span>Total TTC</span>
                    <span className="text-lg tabular-nums text-orange-600">{formatMoneySpaced(finalTTC)}</span>
                  </div>
                  {numericDepositPct > 0 && (
                    <div className="flex justify-between text-xs text-orange-600 font-medium pt-1">
                      <span>Acompte ({numericDepositPct}%)</span>
                      <span className="tabular-nums font-bold">{formatMoneySpaced(depositAmount)}</span>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="space-y-5">
              {/* Option de partage client */}
              <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h4 className="text-xs font-bold text-slate-900">Lien client à distance</h4>
                  <p className="text-[11px] text-slate-600">Permet au client de consulter, accepter et signer le devis en ligne.</p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyClientLink}
                  className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {linkCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{linkCopied ? 'Copié !' : 'Copier le lien'}</span>
                </button>
              </div>

              {/* Photos */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">Photos du chantier</label>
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
                    dragging ? 'border-orange-500 bg-orange-50' : 'border-slate-300 hover:border-slate-900 bg-slate-50'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 shadow-xs">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">Ajouter des photos de chantier</p>
                    <p className="text-[11px] text-slate-500">JPG, PNG — affichées en annexe sur le PDF</p>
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
                      <div key={idx} className="relative rounded-xl overflow-hidden border border-slate-200 aspect-square bg-slate-100">
                        <img src={ph.dataUrl} alt="Chantier" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <label className="flex items-center gap-2.5 cursor-pointer select-none pt-2">
                  <input
                    type="checkbox"
                    checked={includePhotosInPdf}
                    onChange={(e) => setIncludePhotosInPdf(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-orange-500 accent-orange-500 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-slate-800">Inclure les photos dans le PDF</span>
                </label>
              </div>

              <hr className="border-slate-200" />

              {/* Signature du client */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">Signature du client (Bon pour accord)</label>
                  {clientSignature && (
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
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
                <div className="pt-4 border-t border-slate-200">
                  <div className="flex items-center justify-between bg-red-50 border border-red-200 rounded-2xl p-4">
                    <div>
                      <p className="text-xs font-bold text-red-900">Zone de danger</p>
                      <p className="text-[11px] text-red-600">La suppression d&apos;un devis est définitive.</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={saving}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                        confirmDelete
                          ? 'bg-red-600 text-white shadow-md hover:bg-red-700'
                          : 'bg-white text-red-600 border border-red-300 hover:bg-red-50'
                      }`}
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{confirmDelete ? 'Confirmer la suppression' : 'Supprimer le devis'}</span>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </form>

        {/* Pied de modale / Boutons de navigation et action */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev - 1) as any)}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Précédent</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            {isEdit && (
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={saving}
                className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Download className="w-4 h-4 text-orange-500" />
                <span>PDF</span>
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev + 1) as any)}
                className="px-5 py-2.5 rounded-xl bg-[#0F294A] hover:bg-[#1a3862] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
              >
                <span>Suivant</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                form="quote-editor-form"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isEdit ? 'Enregistrer' : 'Créer le devis'}</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>

      {/* Modale Catalogue de Templates par catégories */}
      {showCatalogModal && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">Catalogue de modèles par métiers</h3>
                <p className="text-xs text-slate-500">Cliquez sur une prestation pour l&apos;ajouter à votre devis</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCatalogModal(false)}
                className="w-8 h-8 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {TEMPLATE_CATEGORIES.map((cat, catIdx) => (
                <div key={catIdx} className="space-y-2.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-orange-600">
                    {cat.category}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                        className="text-left bg-slate-50 hover:bg-orange-50/50 border border-slate-200 hover:border-orange-200 rounded-xl p-3 transition-all cursor-pointer group"
                      >
                        <p className="text-xs font-bold text-slate-900 group-hover:text-orange-600 line-clamp-2">
                          {item.designation}
                        </p>
                        <p className="text-xs font-extrabold text-slate-600 mt-1 tabular-nums">
                          {formatMoney(item.unitPrice, true)} HT <span className="font-normal text-slate-400">/ {item.unit}</span>
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 text-right">
              <button
                type="button"
                onClick={() => setShowCatalogModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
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
