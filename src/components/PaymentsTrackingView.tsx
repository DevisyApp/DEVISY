import { useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  CreditCard,
  DollarSign,
  Download,
  FileText,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { formatDateFr, formatMoney } from '../lib/format.ts';
import { exportPaymentReceiptToPdf } from '../lib/pdf.ts';
import type { ArtisanProfile, Client, Invoice, PaymentMethod, PaymentRecord } from '../types.ts';

interface PaymentsTrackingViewProps {
  invoices: Invoice[];
  clients: Client[];
  payments: PaymentRecord[];
  profile: ArtisanProfile;
  onPaymentCreated: (payment: PaymentRecord) => void;
  onPaymentDeleted: (paymentId: number) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function PaymentsTrackingView({
  invoices,
  clients,
  payments,
  profile,
  onPaymentCreated,
  onPaymentDeleted,
  onToast,
}: PaymentsTrackingViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);

  // Form state
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number>(invoices[0]?.id || 0);
  const [amount, setAmount] = useState<string>('');
  const [method, setMethod] = useState<PaymentMethod>('Virement');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [reference, setReference] = useState<string>('');

  // Calculate totals
  const totalInvoiced = invoices.reduce((acc, inv) => acc + (Number(inv.totalTTC) || 0), 0);
  const totalCollected = payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  const remainingTotal = Math.max(0, totalInvoiced - totalCollected);

  const filteredPayments = payments.filter((p) => {
    const matchesSearch =
      p.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.reference && p.reference.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesMethod = methodFilter === 'all' || p.method === methodFilter;
    return matchesSearch && matchesMethod;
  });

  const handleAddPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const inv = invoices.find((i) => i.id === Number(selectedInvoiceId));
    if (!inv) {
      onToast('Veuillez sélectionner une facture valide.', 'error');
      return;
    }
    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      onToast('Veuillez saisir un montant valide.', 'error');
      return;
    }

    const client = clients.find((c) => c.id === inv.clientId);
    const newPayment: PaymentRecord = {
      id: Date.now(),
      invoiceId: inv.id,
      invoiceNumber: inv.number,
      clientName: client?.name || 'Client',
      amount: numAmount,
      method,
      date,
      reference: reference.trim() || undefined,
    };

    onPaymentCreated(newPayment);
    onToast(`Règlement de ${formatMoney(numAmount)} enregistré avec succès.`);
    setShowAddModal(false);
    setAmount('');
    setReference('');
  };

  const handleDownloadReceipt = (payment: PaymentRecord) => {
    const inv = invoices.find((i) => i.id === payment.invoiceId);
    if (!inv) {
      onToast('Facture introuvable pour ce reçu.', 'error');
      return;
    }
    const client = clients.find((c) => c.id === inv.clientId) || null;
    const invPayments = payments.filter((p) => p.invoiceId === inv.id);
    try {
      exportPaymentReceiptToPdf(inv, invPayments, profile, client);
      onToast(`Reçu de paiement pour la facture ${inv.number} téléchargé.`);
    } catch (err) {
      console.error(err);
      onToast('Erreur lors de la génération du reçu PDF.', 'error');
    }
  };

  return (
    <div className="space-y-5 px-4 pt-4 pb-28 max-w-4xl mx-auto w-full">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-extrabold text-slate-900 tracking-tight">
            Suivi des paiements &amp; Reçus
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Traçabilité des règlements mixtes et génération de reçus officiels
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-sm transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Enregistrer un règlement</span>
        </button>
      </header>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-1">
            <span>Total encaissé</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-emerald-600 tabular-nums">
            {formatMoney(totalCollected)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-1">
            <span>Total facturé TTC</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-slate-900 tabular-nums">
            {formatMoney(totalInvoiced)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-1">
            <span>Reste à percevoir</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-amber-600 tabular-nums">
            {formatMoney(remainingTotal)}
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par facture, client ou référence..."
              className="w-full h-10 pl-10 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-orange-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">Tous les modes</option>
              <option value="Espèces">Espèces</option>
              <option value="Carte bancaire">Carte bancaire</option>
              <option value="Chèque">Chèque</option>
              <option value="Virement">Virement</option>
            </select>
          </div>
        </div>

        {/* List of Payments */}
        <div className="space-y-2.5 pt-2">
          {filteredPayments.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              Aucun encaissement enregistré pour le moment.
            </div>
          ) : (
            filteredPayments.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#0F294A] text-white flex items-center justify-center shrink-0 font-bold text-xs">
                    {p.method === 'Espèces' ? '💶' : p.method === 'Carte bancaire' ? '💳' : p.method === 'Chèque' ? '📝' : '🏦'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{p.invoiceNumber}</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                        {p.method}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 truncate mt-0.5">
                      Client : <strong className="text-slate-900">{p.clientName}</strong> {p.reference ? `• Réf : ${p.reference}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Date : {formatDateFr(p.date)}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200">
                  <span className="text-sm font-extrabold text-emerald-600 tabular-nums">
                    +{formatMoney(p.amount)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDownloadReceipt(p)}
                      title="Télécharger le reçu de paiement"
                      className="px-3 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer shadow-xs"
                    >
                      <Download className="w-3.5 h-3.5 text-orange-500" />
                      <span>Reçu PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPaymentDeleted(p.id)}
                      title="Supprimer ce règlement"
                      className="w-8 h-8 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modale d'enregistrement de règlement */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-orange-500" />
                <span>Enregistrer un encaissement</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddPayment} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Facture concernée
                </label>
                <select
                  value={selectedInvoiceId}
                  onChange={(e) => setSelectedInvoiceId(Number(e.target.value))}
                  required
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-medium bg-slate-50 focus:bg-white focus:outline-none focus:border-orange-500"
                >
                  {invoices.length === 0 ? (
                    <option value="">Aucune facture disponible</option>
                  ) : (
                    invoices.map((inv) => {
                      const client = clients.find((c) => c.id === inv.clientId);
                      const paidForInv = payments
                        .filter((p) => p.invoiceId === inv.id)
                        .reduce((sum, p) => sum + p.amount, 0);
                      const rem = Math.max(0, inv.totalTTC - paidForInv);
                      return (
                        <option key={inv.id} value={inv.id}>
                          {inv.number} — {client?.name || 'Client'} ({formatMoney(inv.totalTTC)} TTC • Reste : {formatMoney(rem)})
                        </option>
                      );
                    })
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Montant réglé (€)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Ex : 150.00"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-bold tabular-nums bg-slate-50 focus:bg-white focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mode de règlement
                  </label>
                  <select
                    value={method}
                    onChange={(e: any) => setMethod(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50 focus:outline-none cursor-pointer"
                  >
                    <option value="Virement">Virement</option>
                    <option value="Chèque">Chèque</option>
                    <option value="Carte bancaire">Carte bancaire</option>
                    <option value="Espèces">Espèces</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date du règlement
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Référence (optionnel)
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="N° de chèque, ID de transaction..."
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full h-12 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Enregistrer le règlement</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
