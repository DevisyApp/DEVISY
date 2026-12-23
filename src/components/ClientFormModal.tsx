import { useEffect, useState } from 'react';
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving, onClose]);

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
      className="fixed inset-0 z-50 bg-[#0B172C]/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md md:max-w-xl bg-white sm:border border-[#E6E0D4] rounded-t-[28px] sm:rounded-[28px] overflow-hidden shadow-[0_24px_60px_-15px_rgba(11,23,44,0.3)]"
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-[#E6E0D4] bg-[#FAF8F5]/70">
          <div>
            <h2 className="text-lg font-extrabold text-[#0B172C] tracking-tight">
              {isEdit ? 'Modifier le client' : 'Nouveau client'}
            </h2>
            <p className="text-xs text-[#718096] mt-0.5">
              Coordonnées utilisées sur vos devis PDF
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-10 h-10 rounded-full bg-white border border-[#E6E0D4] hover:bg-[#F2EDE4] text-[#4A5568] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="cf-name" className="block text-xs font-bold text-[#0B172C] mb-1.5">
              Nom complet / Entreprise <span className="text-[#E85D3F]">*</span>
            </label>
            <input
              id="cf-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex : Nom du client ou société"
              className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm font-medium text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:bg-white focus:border-[#0B172C] transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cf-phone" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                Téléphone
              </label>
              <input
                id="cf-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="06 00 00 00 00"
                className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm font-medium text-[#0B172C] placeholder:text-[#718096] tabular-nums focus:outline-none focus:bg-white focus:border-[#0B172C] transition-colors"
              />
            </div>

            <div>
              <label htmlFor="cf-email" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                Email
              </label>
              <input
                id="cf-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="client@email.fr"
                className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm font-medium text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:bg-white focus:border-[#0B172C] transition-colors"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cf-address" className="block text-xs font-bold text-[#0B172C] mb-1.5">
              Adresse du client / du projet
            </label>
            <input
              id="cf-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="N°, rue, code postal, ville"
              className="w-full h-11 px-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm font-medium text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:bg-white focus:border-[#0B172C] transition-colors"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            {isEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className={`h-11 px-4 rounded-2xl text-xs font-bold transition-colors cursor-pointer ${
                  confirmDelete
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700'
                }`}
              >
                {confirmDelete ? 'Confirmer ?' : 'Supprimer'}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-11 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] disabled:opacity-60 text-sm font-bold text-white shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)] transition-all flex items-center justify-center gap-2 cursor-pointer"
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
