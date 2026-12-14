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
  getInvoiceStatusStyle,
  getTodayISO,
} from '../lib/format.ts';
import { exportInvoiceToPdf } from '../lib/pdf.ts';
import { SignaturePad } from './SignaturePad.tsx';
import type {
  ArtisanProfile,
  Client,
  DefaultService,
  Invoice,
  InvoiceStatus,
  QuoteLine,
  QuotePhoto,
  QuoteTemplate,
} from '../types.ts';

interface InvoiceEditorModalProps {
  invoice: Invoice;
  profile: ArtisanProfile;
  clients: Client[];
  defaultServices: DefaultService[];
  onClose: () => void;
  onSaved: (saved: Invoice) => void;
  onDeleted: (id: number) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function InvoiceEditorModal({
  invoice,
  profile,
  clients,
  defaultServices,
  onClose,
  onSaved,
  onDeleted,
  onToast,
}: InvoiceEditorModalProps) {
  const [title, setTitle] = useState(invoice.title);
  const [status, setStatus] = useState<InvoiceStatus>(invoice.status);
  const [clientId, setClientId] = useState<string>(
    invoice.clientId ? String(invoice.clientId) : '',
  );
  const [vatRate, setVatRate] = useState<number>(invoice.vatRate);
  const [createdAt, setCreatedAt] = useState<string>(invoice.createdAt || getTodayISO());
  const [validUntil, setValidUntil] = useState<string>(invoice.validUntil || getDefaultValidUntilISO());
  const [totalHT, setTotalHT] = useState<string>(
    invoice.totalHT > 0 ? String(invoice.totalHT) : '',
  );
  const [totalTTC, setTotalTTC] = useState<string>(
    invoice.totalTTC > 0 ? String(invoice.totalTTC) : '',
  );
  const [depositPercent, setDepositPercent] = useState<string>(
    String(invoice.depositPercent ?? 30),
  );
  const [discountPercent, setDiscountPercent] = useState<string>(
    String(invoice.discountPercent ?? 0),
  );
  const [isSubcontracting, setIsSubcontracting] = useState<boolean>(
    Boolean(invoice.isSubcontracting),
  );
  const [photos, setPhotos] = useState<QuotePhoto[]>(invoice.photos || []);
  const [includePhotosInPdf, setIncludePhotosInPdf] = useState<boolean>(
    invoice.includePhotosInPdf || false,
  );
  const [lines, setLines] = useState<QuoteLine[]>(invoice.lines || []);
  const [clientSignature, setClientSignature] = useState<string>(
    invoice.clientSignature || '',
  );
  const [clientSignedAt, setClientSignedAt] = useState<string>(
    invoice.clientSignedAt || '',
  );

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Recalcule automatiquement HT dès que les lignes changent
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
  const remainingAmount = Math.max(0, finalTTC - depositAmount);

  const selectedClient = clients.find((c) => String(c.id) === clientId) || null;
  const statusStyle = getInvoiceStatusStyle(status);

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
      title: title.trim() || 'Facture',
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
      quoteTemplate: invoice.quoteTemplate || profile.defaultQuoteTemplate || 'classique',
    };
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const payload = buildPayload();
      const updated = await api.updateInvoice(invoice.id, payload);
      onSaved(updated);
      onToast('Facture enregistrée.');
    } catch (err: any) {
      onToast(err?.message || 'Erreur lors de la sauvegarde.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    const payload = buildPayload();
    setSaving(true);
    let invoiceToExport: Invoice;
    try {
      invoiceToExport = await api.updateInvoice(invoice.id, payload);
      onSaved(invoiceToExport);
    } catch {
      invoiceToExport = {
        ...invoice,
        ...payload,
      };
    } finally {
      setSaving(false);
    }

    try {
      const filename = exportInvoiceToPdf(invoiceToExport, profile, selectedClient);
      onToast(`PDF "${filename}" téléchargé.`);
    } catch (err) {
      console.error(err);
      onToast('Erreur lors de la génération du PDF.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    try {
      await api.deleteInvoice(invoice.id);
      onDeleted(invoice.id);
      onToast('Facture supprimée.', 'info');
    } catch (err: any) {
      onToast(err?.message || 'Impossible de supprimer la facture.', 'error');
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
            <h2 className="text-[18px] font-extrabold text-white tracking-tight truncate">
              Modifier la facture {invoice.number}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Modifiez les lignes, les montants ou le statut
            </p>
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
        <form id="invoice-editor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Objet court */}
          <div>
            <label htmlFor="inf-title" className="block text-xs font-semibold text-slate-400 mb-1.5">
              Objet de la facture
            </label>
            <input
              id="inf-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Travaux de plomberie"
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
                onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
                className="custom-select h-9 pl-7 pr-8 rounded-full bg-[#1C263B] border border-[#2C3A57] text-xs font-semibold text-white focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="Brouillon">Brouillon</option>
                <option value="Envoyée">Envoyée</option>
                <option value="Payée">Payée</option>
                <option value="En retard">En retard</option>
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
                disabled={isSubcontracting}
                value={String(vatRate)}
                onChange={(e) => handleVatChange(parseFloat(e.target.value))}
                className="custom-select h-9 pl-3.5 pr-7 rounded-full bg-[#1C263B] border border-[#2C3A57] text-xs font-medium text-slate-200 focus:outline-none focus:border-[#2563EB] cursor-pointer disabled:opacity-50"
              >
                <option value="0">TVA 0%</option>
                <option value="5.5">TVA 5.5%</option>
                <option value="10">TVA 10%</option>
                <option value="20">TVA 20%</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
            </div>

            {/* Date */}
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

            {/* Échéance */}
            <label className="relative inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#1C263B] border border-[#2C3A57] text-xs font-medium text-slate-300 cursor-pointer hover:border-[#3B82F6]">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>Échéance : {formatDateFr(validUntil)}</span>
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

          {/* Section Lignes */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-bold text-white">Lignes de la facture</label>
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

            {/* Raccourcis */}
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

          {lines.length === 0 && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">Total HT (€)</label>
                <input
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
                <label className="block text-xs font-bold text-white mb-1.5">Total TTC (€)</label>
                <input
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

          {/* Remise & Sous-traitance */}
          <div className="space-y-3 pt-1">
            <div className="bg-[#11192B] border border-[#26334D] rounded-2xl p-3.5 flex items-center justify-between">
              <span className="text-xs font-bold text-white">Remise globale (%)</span>
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="w-24 h-9 px-2 rounded-xl bg-[#161F30] border border-[#26334D] text-xs font-bold text-white text-center tabular-nums focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none bg-[#11192B] border border-[#26334D] rounded-2xl p-3.5">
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
                className="w-4 h-4 rounded border-[#38496B] text-[#2563EB] accent-[#2563EB] cursor-pointer"
              />
              <div>
                <span className="text-xs font-bold text-white block">Sous-traitance (Autoliquidation de la TVA)</span>
                <span className="text-[11px] text-slate-400 block">TVA à 0% et mention légale obligatoire</span>
              </div>
            </label>
          </div>

          {/* Récapitulatif financier */}
          <div className="bg-[#11192B] border border-[#26334D] rounded-2xl p-4 space-y-2 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Sous-total HT</span>
              <span className="font-semibold text-slate-200 tabular-nums">
                {formatMoneySpaced(sumHT)}
              </span>
            </div>
            {numericDiscountPct > 0 && (
              <>
                <div className="flex justify-between text-orange-400 font-medium">
                  <span>Remise ({numericDiscountPct}%)</span>
                  <span className="tabular-nums font-bold">-{formatMoneySpaced(discountAmount)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Total HT après remise</span>
                  <span className="font-semibold text-slate-200 tabular-nums">
                    {formatMoneySpaced(newSubtotalHT)}
                  </span>
                </div>
              </>
            )}
            {isSubcontracting ? (
              <div className="text-[10px] text-amber-300 italic py-1 px-2 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                Autoliquidation de la TVA – Article 283-2 nonies du CGI (TVA due par le preneur)
              </div>
            ) : (
              <div className="flex justify-between text-slate-400">
                <span>TVA ({vatRate}%)</span>
                <span className="font-semibold text-slate-200 tabular-nums">
                  {formatMoneySpaced(vatAmount)}
                </span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-2 border-t border-[#26334D]">
              <span className="text-sm font-bold text-white">Total TTC</span>
              <span className="text-xl font-extrabold text-white tabular-nums">
                {formatMoneySpaced(finalTTC)}
              </span>
            </div>
          </div>

          {/* Photos */}
          <div>
            <label className="block text-sm font-bold text-white mb-2">Photos</label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border border-dashed border-[#38496B] hover:border-[#2563EB] bg-[#121A2C] rounded-2xl p-3.5 flex items-center gap-3.5 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-[#253147] flex items-center justify-center text-slate-300 shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-white">Ajouter des photos</p>
                <p className="text-[11px] text-slate-400 mt-0.5">JPG, PNG</p>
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
                    <img src={ph.dataUrl} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-red-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Signature client */}
          <div className="bg-[#11192B] border border-[#26334D] rounded-2xl p-4 space-y-2.5">
            <p className="text-sm font-bold text-white">Signature du client</p>
            <SignaturePad
              value={clientSignature}
              onChange={(url) => {
                setClientSignature(url);
                setClientSignedAt(url ? clientSignedAt || getTodayISO() : '');
              }}
              height={145}
              placeholder="Signature du client"
            />
          </div>
        </form>

        {/* Actions bas */}
        <div className="px-5 py-3.5 bg-[#1D283D] border-t border-[#26334D] space-y-2.5 shrink-0">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="submit"
              form="invoice-editor-form"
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
              <span>Exporter PDF</span>
            </button>
          </div>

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
              {confirmDelete ? 'Confirmer la suppression définitive' : 'Supprimer cette facture'}
            </span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
