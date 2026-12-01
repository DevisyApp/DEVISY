import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Calendar,
  ChevronDown,
  Download,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  compressImageFile,
  formatDateFr,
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
      const sumTTC = sumHT * (1 + vatRate / 100);
      setTotalHT(sumHT.toFixed(2));
      setTotalTTC(sumTTC.toFixed(2));
    }
  }, [lines, vatRate]);

  const numericHT = parseFloat(totalHT) || 0;
  const numericTTC = parseFloat(totalTTC) || 0;
  const numericVat = Math.max(0, numericTTC - numericHT);
  const numericDepositPct = Math.min(100, Math.max(0, parseFloat(depositPercent) || 0));
  const depositAmount = (numericTTC * numericDepositPct) / 100;
  const remainingAmount = Math.max(0, numericTTC - depositAmount);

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
    const finalHT =
      cleanLines.length > 0
        ? Number(
            cleanLines
              .reduce((acc, l) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0)
              .toFixed(2),
          )
        : Number((parseFloat(totalHT) || 0).toFixed(2));
    const finalTTC =
      cleanLines.length > 0
        ? Number((finalHT * (1 + vatRate / 100)).toFixed(2))
        : Number((parseFloat(totalTTC) || finalHT * (1 + vatRate / 100)).toFixed(2));

    return {
      title: title.trim() || 'Nouveau devis',
      clientId: clientId ? Number(clientId) : null,
      status,
      vatRate,
      validUntil: validUntil || getDefaultValidUntilISO(),
      createdAt: createdAt || getTodayISO(),
      totalHT: finalHT,
      totalTTC: finalTTC,
      depositPercent: numericDepositPct,
      includePhotosInPdf,
      lines: cleanLines,
      photos,
      clientSignature,
      clientSignedAt: clientSignature ? clientSignedAt || getTodayISO() : '',
      quoteTemplate: quote?.quoteTemplate || 'classique',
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
      // Sauvegarde automatique des modifications avant export PDF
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
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-[#161F30] sm:border border-[#26334D] rounded-t-[26px] sm:rounded-[26px] max-h-[95vh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* En-tête */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-[#26334D]/60 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[18px] font-extrabold text-white tracking-tight truncate">
                {isEdit ? `Devis ${quote.number}` : 'Nouveau devis'}
              </h2>
              {justGeneratedByAI && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2563EB]/20 text-[#60A5FA] border border-[#2563EB]/30 whitespace-nowrap">
                  Généré par IA
                </span>
              )}
            </div>
            {isEdit && (
              <p className="text-[11px] text-slate-400 mt-0.5">
                Vérifiez, modifiez si besoin et exportez en PDF A4
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-full hover:bg-white/10 text-slate-300 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulaire & Aperçu éditable */}
        <form id="quote-editor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Objet court du chantier */}
          <div>
            <label htmlFor="qf-title" className="block text-xs font-semibold text-slate-400 mb-1.5">
              Objet du chantier (titre court)
            </label>
            <input
              id="qf-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Changement de radiateur"
              className="w-full h-12 px-4 rounded-2xl bg-[#11192B] border-2 border-[#2563EB] text-[15px] font-semibold text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
            />
          </div>

          {/* Sélecteurs compacts (Statut, Client, TVA, Dates) */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Statut */}
            <div className="relative inline-flex items-center">
              <span
                className={`w-2.5 h-2.5 rounded-full ${statusStyle.dot} absolute left-3 pointer-events-none`}
              />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as QuoteStatus)}
                className="custom-select h-9 pl-7 pr-8 rounded-full bg-[#1C263B] border border-[#2C3A57] text-xs font-semibold text-white focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="Brouillon">Brouillon</option>
                <option value="Envoyé">Envoyé</option>
                <option value="Accepté">Accepté</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
            </div>

            {/* Client */}
            <div className="relative inline-flex items-center max-w-[175px]">
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className={`custom-select h-9 pl-3.5 pr-7 rounded-full bg-[#1C263B] border border-[#2C3A57] text-xs font-medium focus:outline-none focus:border-[#2563EB] cursor-pointer truncate max-w-[175px] ${
                  clientId ? 'text-white' : 'text-slate-300'
                }`}
              >
                <option value="">Client</option>
                {clients.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
            </div>

            {/* Taux de TVA */}
            <div className="relative inline-flex items-center">
              <select
                value={String(vatRate)}
                onChange={(e) => handleVatChange(parseFloat(e.target.value))}
                className="custom-select h-9 pl-3.5 pr-7 rounded-full bg-[#1C263B] border border-[#2C3A57] text-xs font-medium text-slate-200 focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="0">TVA 0% (Franchise)</option>
                <option value="5.5">TVA 5.5%</option>
                <option value="10">TVA 10%</option>
                <option value="20">TVA 20%</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
            </div>

            {/* Date du devis */}
            <label className="relative inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#1C263B] border border-[#2C3A57] text-xs font-medium text-slate-300 cursor-pointer hover:border-[#3B82F6]">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>Date : {formatDateFr(createdAt)}</span>
              <input
                type="date"
                value={createdAt}
                onChange={(e) => setCreatedAt(e.target.value)}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </label>

            {/* Valable jusqu'au */}
            <label className="relative inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#1C263B] border border-[#2C3A57] text-xs font-medium text-slate-300 cursor-pointer hover:border-[#3B82F6]">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>Valable : {formatDateFr(validUntil)}</span>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </label>
          </div>

          {/* Info client sélectionné */}
          {selectedClient && (
            <div className="bg-[#11192B] border border-[#26334D] rounded-2xl px-3.5 py-2.5 text-xs text-slate-300 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-white truncate">{selectedClient.name}</p>
                {selectedClient.address && (
                  <p className="text-slate-400 truncate mt-0.5">{selectedClient.address}</p>
                )}
              </div>
              {selectedClient.phone && (
                <span className="text-slate-400 whitespace-nowrap shrink-0">
                  {selectedClient.phone}
                </span>
              )}
            </div>
          )}

          <hr className="border-[#26334D]" />

          {/* Section Lignes du devis */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-bold text-white">Lignes du devis</label>
              <button
                type="button"
                onClick={() =>
                  handleAddLine({ designation: '', qty: 1, unit: 'u', unitPrice: 0 })
                }
                className="text-xs font-semibold text-[#60A5FA] hover:text-[#93C5FD] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ligne libre</span>
              </button>
            </div>

            {/* Raccourcis rapides Main-d'œuvre / Déplacement + Mes tarifs */}
            <div className="flex flex-wrap gap-1.5 mb-2.5">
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
                className="px-2.5 py-1.5 rounded-xl bg-[#1C263B] hover:bg-[#26334D] border border-[#2E3C59] text-[11px] font-semibold text-slate-200 transition-colors"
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
                className="px-2.5 py-1.5 rounded-xl bg-[#1C263B] hover:bg-[#26334D] border border-[#2E3C59] text-[11px] font-semibold text-slate-200 transition-colors"
              >
                + Déplacement ({profile.travelFee} €)
              </button>
            </div>

            {/* Sélecteur Mes Tarifs / Prestations par défaut */}
            {defaultServices.length > 0 && (
              <div className="relative mb-2.5">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const idx = parseInt(e.target.value, 10);
                    if (!Number.isNaN(idx) && defaultServices[idx]) {
                      const s = defaultServices[idx];
                      handleAddLine({
                        designation: s.designation,
                        qty: 1,
                        unit: s.unit || 'u',
                        unitPrice: s.unitPrice,
                      });
                    }
                    e.target.value = '';
                  }}
                  className="custom-select w-full h-10 px-3.5 pr-9 rounded-2xl bg-[#202B40] border border-[#2E3C59] text-xs font-medium text-slate-300 focus:outline-none focus:border-[#2563EB] cursor-pointer"
                >
                  <option value="">Ajouter depuis mes tarifs / prestations...</option>
                  {defaultServices.map((s, idx) => (
                    <option key={s.id} value={String(idx)}>
                      {s.designation} — {s.unitPrice} € HT / {s.unit}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            )}

            {/* Liste éditable des lignes */}
            {lines.length > 0 && (
              <div className="space-y-2.5">
                {lines.map((line, idx) => {
                  const lineTotal = (Number(line.qty) || 0) * (Number(line.unitPrice) || 0);
                  return (
                    <div
                      key={idx}
                      className="bg-[#11192B] border border-[#26334D] rounded-2xl p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={line.designation}
                          onChange={(e) =>
                            handleUpdateLine(idx, { designation: e.target.value })
                          }
                          placeholder="Désignation courte..."
                          className="flex-1 h-9 px-3 rounded-xl bg-[#161F30] border border-[#26334D] text-xs font-medium text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB]"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveLine(idx)}
                          aria-label="Supprimer cette ligne"
                          className="w-9 h-9 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 flex items-center justify-center shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-12 gap-2 items-end">
                        <div className="col-span-3">
                          <label className="block text-[10px] text-slate-400 mb-0.5">Qté</label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={line.qty}
                            onChange={(e) =>
                              handleUpdateLine(idx, {
                                qty: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="w-full h-9 px-2 rounded-xl bg-[#161F30] border border-[#26334D] text-xs text-white tabular-nums focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>
                        <div className="col-span-3">
                          <label className="block text-[10px] text-slate-400 mb-0.5">Unité</label>
                          <select
                            value={line.unit || 'u'}
                            onChange={(e) => handleUpdateLine(idx, { unit: e.target.value })}
                            className="w-full h-9 px-1.5 rounded-xl bg-[#161F30] border border-[#26334D] text-xs text-white focus:outline-none focus:border-[#2563EB]"
                          >
                            <option value="u">u</option>
                            <option value="h">h</option>
                            <option value="forfait">forf.</option>
                            <option value="m²">m²</option>
                            <option value="ml">ml</option>
                          </select>
                        </div>
                        <div className="col-span-3">
                          <label className="block text-[10px] text-slate-400 mb-0.5">P.U. HT</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={line.unitPrice}
                            onChange={(e) =>
                              handleUpdateLine(idx, {
                                unitPrice: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="w-full h-9 px-2 rounded-xl bg-[#161F30] border border-[#26334D] text-xs text-white tabular-nums focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>
                        <div className="col-span-3 text-right pb-2">
                          <span className="text-xs font-bold text-white tabular-nums">
                            {formatMoney(lineTotal, true)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Champs Totaux manuels (si pas de lignes) + Récapitulatif Financier Clair */}
          {lines.length === 0 && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="qf-ht" className="block text-xs font-bold text-white mb-1.5">
                  Total HT (€)
                </label>
                <input
                  id="qf-ht"
                  type="number"
                  step="0.01"
                  min="0"
                  value={totalHT}
                  onChange={(e) => handleManualHTChange(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-11 px-3.5 rounded-2xl bg-[#202B40] border border-[#2E3C59] text-sm text-white tabular-nums focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label htmlFor="qf-ttc" className="block text-xs font-bold text-white mb-1.5">
                  Total TTC (€)
                </label>
                <input
                  id="qf-ttc"
                  type="number"
                  step="0.01"
                  min="0"
                  value={totalTTC}
                  onChange={(e) => handleManualTTCChange(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-11 px-3.5 rounded-2xl bg-[#202B40] border border-[#2E3C59] text-sm text-white tabular-nums focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
          )}

          {/* Acompte (%) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="qf-deposit" className="text-xs font-bold text-white">
                Acompte (%)
              </label>
              {numericTTC > 0 && numericDepositPct > 0 && (
                <span className="text-[11px] font-semibold text-[#60A5FA] tabular-nums">
                  {formatMoneySpaced(depositAmount)} TTC
                </span>
              )}
            </div>
            <input
              id="qf-deposit"
              type="number"
              step="1"
              min="0"
              max="100"
              value={depositPercent}
              onChange={(e) => setDepositPercent(e.target.value)}
              placeholder="30"
              className="w-full h-10 px-3.5 rounded-2xl bg-[#202B40] border border-[#2E3C59] text-sm text-white tabular-nums focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          {/* Carte Récapitulatif Financier en temps réel */}
          <div className="bg-[#11192B] border border-[#26334D] rounded-2xl p-4 space-y-2">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Total HT</span>
              <span className="font-semibold text-slate-200 tabular-nums">
                {formatMoneySpaced(numericHT)}
              </span>
            </div>
            <div className="flex justify-between text-xs text-slate-400">
              <span>TVA ({vatRate}%)</span>
              <span className="font-semibold text-slate-200 tabular-nums">
                {formatMoneySpaced(numericVat)}
              </span>
            </div>
            <div className="flex justify-between items-baseline pt-2 border-t border-[#26334D]">
              <span className="text-sm font-bold text-white">Total TTC</span>
              <span className="text-xl font-extrabold text-white tabular-nums">
                {formatMoneySpaced(numericTTC)}
              </span>
            </div>
            {numericDepositPct > 0 && (
              <div className="pt-1.5 border-t border-[#26334D]/60 space-y-1">
                <div className="flex justify-between text-xs text-[#60A5FA]">
                  <span className="font-semibold">Acompte ({numericDepositPct}%)</span>
                  <span className="font-bold tabular-nums">{formatMoneySpaced(depositAmount)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Solde fin de travaux</span>
                  <span className="tabular-nums">{formatMoneySpaced(remainingAmount)}</span>
                </div>
              </div>
            )}
          </div>

          {/* Photos */}
          <div>
            <label className="block text-sm font-bold text-white mb-2">Photos du chantier</label>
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
              className={`border border-dashed rounded-2xl p-3.5 flex items-center gap-3.5 cursor-pointer transition-colors ${
                dragging
                  ? 'border-[#2563EB] bg-[#2563EB]/10'
                  : 'border-[#38496B] hover:border-[#2563EB] bg-[#121A2C]'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-[#253147] flex items-center justify-center text-slate-300 shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-white">
                  Ajouter ou glisser des photos
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">JPG, PNG — incluses sous le tableau PDF</p>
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
              <div className="grid grid-cols-3 gap-2 mt-3">
                {photos.map((ph, idx) => (
                  <div
                    key={idx}
                    className="relative rounded-xl overflow-hidden border border-[#26334D] aspect-square bg-[#0B1120]"
                  >
                    <img
                      src={ph.dataUrl}
                      alt={ph.name || 'Photo chantier'}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Retirer cette photo"
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-red-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <label className="flex items-center gap-3 cursor-pointer select-none pt-3">
              <input
                type="checkbox"
                checked={includePhotosInPdf}
                onChange={(e) => setIncludePhotosInPdf(e.target.checked)}
                className="w-5 h-5 rounded-md bg-[#11192B] border border-[#38496B] accent-[#2563EB] cursor-pointer"
              />
              <span className="text-xs font-semibold text-white">
                Inclure les photos dans le PDF
              </span>
            </label>
          </div>

          <hr className="border-[#26334D]" />

          {/* Signature du client sur place */}
          <div className="bg-[#11192B] border border-[#26334D] rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-white">Signature du client</p>
                <p className="text-[11px] font-semibold text-[#60A5FA] mt-0.5">
                  Bon pour accord
                </p>
              </div>
              {clientSignature ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                  Signé le {formatDateFr(clientSignedAt || getTodayISO())}
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#1C263B] border border-[#2C3A57] text-[10px] font-semibold text-slate-400 whitespace-nowrap">
                  Facultatif
                </span>
              )}
            </div>

            <SignaturePad
              value={clientSignature}
              onChange={(url) => {
                setClientSignature(url);
                setClientSignedAt(url ? clientSignedAt || getTodayISO() : '');
              }}
              height={145}
              placeholder="Signature du client (au doigt ou à la souris)"
              helperText="Faites signer le client sur place, ou laissez vide pour une signature après impression / envoi PDF."
            />
          </div>
        </form>

        {/* Barre d'actions fixe en bas de la modale */}
        <div className="px-5 py-3.5 bg-[#1D283D] border-t border-[#26334D] space-y-2.5 shrink-0">
          {isEdit ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="submit"
                  form="quote-editor-form"
                  disabled={saving}
                  className="h-11 rounded-2xl bg-[#161F30] hover:bg-[#222F47] border border-[#2E3C59] text-xs font-bold text-white flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Enregistrer</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={saving}
                  className="h-11 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-bold text-white shadow-md shadow-[#2563EB]/30 flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>Exporter PDF A4</span>
                </button>
              </div>
              {onDeleted && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving}
                  className={`w-full h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    confirmDelete
                      ? 'bg-red-600 text-white'
                      : 'bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-300'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {confirmDelete ? 'Confirmer la suppression définitive' : 'Supprimer ce devis'}
                  </span>
                </button>
              )}
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <span className="relative inline-flex items-center">
                  <input
                    type="checkbox"
                    checked={createMultiple}
                    onChange={(e) => setCreateMultiple(e.target.checked)}
                    className="sr-only peer"
                  />
                  <span className="w-10 h-6 rounded-full bg-[#334155] peer-checked:bg-[#2563EB] transition-colors" />
                  <span className="w-4 h-4 rounded-full bg-white shadow absolute left-1 top-1 transition-transform peer-checked:translate-x-4" />
                </span>
                <span className="text-[13px] font-semibold text-slate-100">Créer plusieurs</span>
              </label>

              <button
                type="submit"
                form="quote-editor-form"
                disabled={saving}
                className="px-5 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-sm font-bold text-white shadow-md shadow-[#2563EB]/30 transition-all whitespace-nowrap flex items-center gap-1.5"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Créer le devis</span>
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
