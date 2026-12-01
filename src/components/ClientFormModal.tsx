import { useState } from 'react';
import { motion } from 'motion/react';
import { Loader2, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { Client } from '../types.ts';

interface ClientFormModalProps {
  client: Client | null;
  onClose: () => void;
  onSaved: (saved: Client, isNew: boolean) => void;
  onDeleted: (id: number) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function ClientFormModal({
  client,
  onClose,
  onSaved,
  onDeleted,
  onToast,
}: ClientFormModalProps) {
  const isEdit = client !== null;
  const [name, setName] = useState(client?.name || '');
  const [phone, setPhone] = useState(client?.phone || '');
  const [email, setEmail] = useState(client?.email || '');
  const [address, setAddress] = useState(client?.address || '');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
      };
      if (isEdit && client) {
        const updated = await api.updateClient(client.id, payload);
        onSaved(updated, false);
        onToast('Client mis à jour.');
      } else {
        const created = await api.createClient(payload);
        onSaved(created, true);
        onToast('Client ajouté.');
      }
    } catch (err: any) {
      onToast(err?.message || "Impossible d'enregistrer le client.", 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isEdit || !client) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    try {
      await api.deleteClient(client.id);
      onDeleted(client.id);
      onToast('Client supprimé.', 'info');
    } catch (err: any) {
      onToast(err?.message || 'Impossible de supprimer le client.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-[#161F30] sm:border border-[#26334D] rounded-t-[26px] sm:rounded-[26px] overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3.5 border-b border-[#26334D]/70">
          <h2 className="text-lg font-extrabold text-white">
            {isEdit ? 'Modifier le client' : 'Nouveau client'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-full hover:bg-white/10 text-slate-300 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label htmlFor="cf-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Nom complet / Entreprise *
            </label>
            <input
              id="cf-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex : Nom du client ou société"
              className="w-full h-11 px-4 rounded-xl bg-[#0F172A] border border-[#26334D] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label htmlFor="cf-phone" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Téléphone
            </label>
            <input
              id="cf-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="06 00 00 00 00"
              className="w-full h-11 px-4 rounded-xl bg-[#0F172A] border border-[#26334D] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label htmlFor="cf-email" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Email
            </label>
            <input
              id="cf-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@email.fr"
              className="w-full h-11 px-4 rounded-xl bg-[#0F172A] border border-[#26334D] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label htmlFor="cf-address" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Adresse du chantier / facturation
            </label>
            <input
              id="cf-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="N°, rue, code postal, ville"
              className="w-full h-11 px-4 rounded-xl bg-[#0F172A] border border-[#26334D] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            {isEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className={`h-11 px-4 rounded-2xl text-xs font-bold transition-colors ${
                  confirmDelete
                    ? 'bg-red-600 text-white'
                    : 'bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-300'
                }`}
              >
                {confirmDelete ? 'Confirmer ?' : 'Supprimer'}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-11 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-sm font-bold text-white shadow-md shadow-[#2563EB]/30 transition-all flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isEdit ? 'Enregistrer' : 'Ajouter le client'}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
