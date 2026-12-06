import { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  ChevronDown,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Save,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase.ts';
import { api } from '../lib/api.ts';
import { formatMoney } from '../lib/format.ts';
import { processCompanyLogoFile } from '../lib/logoUpload.ts';
import { SignaturePad } from './SignaturePad.tsx';
import type { ArtisanProfile, DefaultService } from '../types.ts';

interface ProfileViewProps {
  profile: ArtisanProfile;
  defaultServices: DefaultService[];
  userEmail: string;
  onProfileUpdated: (profile: ArtisanProfile) => void;
  onServicesUpdated: (services: DefaultService[]) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function ProfileView({
  profile,
  defaultServices,
  userEmail,
  onProfileUpdated,
  onServicesUpdated,
  onToast,
}: ProfileViewProps) {
  const isLight = true;

  const [subTab, setSubTab] = useState<'company' | 'rates'>('company');
  const [form, setForm] = useState<ArtisanProfile>(profile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Formulaire ajout / édition de prestation par défaut
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [srvDesignation, setSrvDesignation] = useState('');
  const [srvUnit, setSrvUnit] = useState('u');
  const [srvPrice, setSrvPrice] = useState('');
  const [savingService, setSavingService] = useState(false);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const dataUrl = await processCompanyLogoFile(file);
      setForm((prev) => ({ ...prev, logoDataUrl: dataUrl }));
      onToast('Logo importé. Pensez à enregistrer le profil.', 'info');
    } catch (err: any) {
      onToast(err?.message || "Impossible d'importer ce logo.", 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await api.updateProfile(form);
      onProfileUpdated(updated);
      onToast('Profil entreprise et paramètres enregistrés.');
    } catch (err: any) {
      onToast(err?.message || 'Erreur lors de la sauvegarde du profil.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const resetServiceForm = () => {
    setEditingServiceId(null);
    setSrvDesignation('');
    setSrvUnit('u');
    setSrvPrice('');
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srvDesignation.trim()) return;
    setSavingService(true);
    try {
      const payload = {
        designation: srvDesignation.trim(),
        unit: srvUnit,
        unitPrice: parseFloat(srvPrice) || 0,
      };
      if (editingServiceId !== null) {
        const updated = await api.updateService(editingServiceId, payload);
        onServicesUpdated(
          defaultServices.map((s) => (s.id === updated.id ? updated : s)),
        );
        onToast('Prestation mise à jour.');
      } else {
        const created = await api.createService(payload);
        onServicesUpdated([...defaultServices, created]);
        onToast('Prestation ajoutée à vos tarifs.');
      }
      resetServiceForm();
    } catch (err: any) {
      onToast(err?.message || "Impossible d'enregistrer la prestation.", 'error');
    } finally {
      setSavingService(false);
    }
  };

  const handleDeleteService = async (id: number) => {
    try {
      await api.deleteService(id);
      onServicesUpdated(defaultServices.filter((s) => s.id !== id));
      if (editingServiceId === id) resetServiceForm();
      onToast('Prestation supprimée.', 'info');
    } catch (err: any) {
      onToast(err?.message || 'Erreur lors de la suppression.', 'error');
    }
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      onToast('Impossible de vous déconnecter.', 'error');
    }
  };

  const cardCls = 'bg-white border-slate-200 text-slate-900 shadow-sm';
  const inputCls = 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-orange-500';
  const subTabContainerCls = 'bg-slate-100 border-slate-200';

  return (
    <div className="space-y-5 px-4 pt-4 pb-28">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-extrabold text-slate-900 tracking-tight">
            Mon Profil
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[230px]">
            {userEmail}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors shrink-0 shadow-xs cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-slate-500" />
          <span>Déconnexion</span>
        </button>
      </header>

      {/* Carte aperçu entreprise */}
      <div className={`${cardCls} border rounded-2xl p-4 flex items-center gap-3.5`}>
        {form.logoDataUrl ? (
          <div className="w-14 h-14 rounded-2xl bg-white p-1.5 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
            <img
              src={form.logoDataUrl}
              alt={form.companyName || 'Logo entreprise'}
              className="max-w-full max-h-full object-contain"
            />
          </div>
        ) : (
          <div className="w-14 h-14 rounded-full bg-[#0F294A] text-white flex items-center justify-center text-lg font-bold shrink-0 shadow-xs">
            {(
              form.initials ||
              form.companyName
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0])
                .join('') ||
              'ZP'
            ).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <p className="text-base font-bold text-slate-900 truncate">
            {form.companyName || 'Mon entreprise'}
          </p>
          <p className="text-xs text-slate-500 truncate mt-0.5">
            SIRET : {form.siret || 'Non renseigné'}
          </p>
          <p className="text-xs text-orange-500 mt-0.5 font-bold tabular-nums">
            {form.hourlyRate} €/h • Déplacement {form.travelFee} € • TVA {form.defaultVat}%
          </p>
        </div>
      </div>

      {/* Sous-onglets Entreprise / Mes Tarifs */}
      <div className={`grid grid-cols-2 gap-1.5 p-1 rounded-2xl ${subTabContainerCls} border`}>
        <button
          type="button"
          onClick={() => setSubTab('company')}
          className={`h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'company'
              ? 'bg-[#0F294A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          <span>Mon entreprise</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('rates')}
          className={`h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'rates'
              ? 'bg-[#0F294A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Tag className="w-3.5 h-3.5" />
          <span>Mes tarifs ({defaultServices.length})</span>
        </button>
      </div>

      {subTab === 'company' ? (
        <form
          onSubmit={handleSaveProfile}
          className={`${cardCls} border rounded-2xl p-5 space-y-4`}
        >
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label htmlFor="prof-company" className="block text-xs font-semibold text-slate-800 mb-1.5">
                Nom de l&apos;entreprise
              </label>
              <input
                id="prof-company"
                type="text"
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                placeholder="Nom de votre entreprise"
                className={`w-full h-11 px-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none`}
              />
            </div>
            <div>
              <label htmlFor="prof-initials" className="block text-xs font-semibold text-slate-800 mb-1.5">
                Initiales
              </label>
              <input
                id="prof-initials"
                type="text"
                maxLength={3}
                value={form.initials}
                onChange={(e) => setForm({ ...form, initials: e.target.value.toUpperCase() })}
                placeholder="EX"
                className={`w-full h-11 px-3 rounded-xl border text-sm font-bold text-center uppercase ${inputCls} focus:outline-none`}
              />
            </div>
          </div>

          {/* Logo de l'entreprise (optionnel) */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {form.logoDataUrl ? (
                <div className="w-12 h-12 rounded-xl bg-white p-1 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                  <img
                    src={form.logoDataUrl}
                    alt="Logo entreprise"
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-12 h-12 rounded-xl bg-slate-200 border border-slate-300 flex items-center justify-center text-xs font-bold text-slate-600 shrink-0">
                  Logo
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">Logo entreprise (optionnel)</p>
                <p className="text-[11px] text-slate-500 truncate">Affiché sur vos devis et factures PDF</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => logoInputRef.current?.click()}
                className="h-9 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {uploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 text-slate-600" />}
                <span>{form.logoDataUrl ? 'Changer' : 'Importer'}</span>
              </button>
              {form.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, logoDataUrl: '' }))}
                  aria-label="Retirer le logo"
                  className="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleLogoUpload}
              className="hidden"
            />
          </div>

          {/* Tarifs de base */}
          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-orange-50/50 border border-orange-200">
            <div>
              <label htmlFor="prof-hourly" className="block text-xs font-bold text-orange-600 mb-1.5">
                Taux horaire (€/h)
              </label>
              <input
                id="prof-hourly"
                type="number"
                step="0.5"
                min="0"
                required
                value={form.hourlyRate}
                onChange={(e) => setForm({ ...form, hourlyRate: parseFloat(e.target.value) || 0 })}
                className={`w-full h-10 px-3 rounded-xl border text-sm font-bold tabular-nums ${inputCls} focus:outline-none`}
              />
            </div>
            <div>
              <label htmlFor="prof-travel" className="block text-xs font-bold text-orange-600 mb-1.5">
                Forfait déplacement (€)
              </label>
              <input
                id="prof-travel"
                type="number"
                step="0.5"
                min="0"
                required
                value={form.travelFee}
                onChange={(e) => setForm({ ...form, travelFee: parseFloat(e.target.value) || 0 })}
                className={`w-full h-10 px-3 rounded-xl border text-sm font-bold tabular-nums ${inputCls} focus:outline-none`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-siret" className="block text-xs font-semibold text-slate-800 mb-1.5">
              Numéro SIRET
            </label>
            <input
              id="prof-siret"
              type="text"
              value={form.siret}
              onChange={(e) => setForm({ ...form, siret: e.target.value })}
              placeholder="Ex : 123 456 789 00010"
              className={`w-full h-11 px-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none`}
            />
          </div>

          <div>
            <label htmlFor="prof-address" className="block text-xs font-semibold text-slate-800 mb-1.5">
              Adresse professionnelle
            </label>
            <input
              id="prof-address"
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={`w-full h-11 px-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold text-slate-800 mb-1.5">
                Téléphone
              </label>
              <input
                id="prof-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={`w-full h-11 px-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none`}
              />
            </div>
            <div>
              <label htmlFor="prof-email" className="block text-xs font-semibold text-slate-800 mb-1.5">
                Email pro
              </label>
              <input
                id="prof-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={`w-full h-11 px-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prof-vat" className="block text-xs font-semibold text-slate-800 mb-1.5">
                TVA par défaut
              </label>
              <div className="relative">
                <select
                  id="prof-vat"
                  value={String(form.defaultVat)}
                  onChange={(e) => setForm({ ...form, defaultVat: parseFloat(e.target.value) })}
                  className={`custom-select w-full h-11 px-3.5 pr-9 rounded-xl border text-sm ${inputCls} focus:outline-none`}
                >
                  <option value="0">0 % (Franchise)</option>
                  <option value="5.5">5,5 %</option>
                  <option value="10">10 %</option>
                  <option value="20">20 %</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
            <div>
              <label htmlFor="prof-deposit" className="block text-xs font-semibold text-slate-800 mb-1.5">
                Acompte (%)
              </label>
              <input
                id="prof-deposit"
                type="number"
                min="0"
                max="100"
                value={form.defaultDeposit}
                onChange={(e) =>
                  setForm({ ...form, defaultDeposit: parseFloat(e.target.value) || 0 })
                }
                className={`w-full h-11 px-3.5 rounded-xl border text-sm tabular-nums ${inputCls} focus:outline-none`}
              />
            </div>
          </div>

          {/* Signature / Cachet de l'entreprise */}
          <div className="pt-3 border-t border-slate-200">
            <SignaturePad
              label="Signature / Cachet de l'entreprise"
              value={form.signatureDataUrl || ''}
              onChange={(url) => setForm({ ...form, signatureDataUrl: url })}
              allowImageImport
              height={136}
              placeholder="Dessinez votre signature ou importez votre cachet"
              helperText="Enregistrée par défaut et affichée automatiquement dans le bloc Entreprise de vos devis PDF."
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full h-12 rounded-2xl bg-[#0F294A] hover:bg-[#1a3862] disabled:opacity-60 active:scale-[0.985] text-sm font-bold text-white shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Enregistrer le profil</span>
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          {/* Formulaire Ajout / Édition prestation par défaut */}
          <form
            onSubmit={handleSaveService}
            className={`${cardCls} border rounded-2xl p-4 space-y-3`}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-slate-900">
                {editingServiceId !== null
                  ? 'Modifier la prestation'
                  : 'Ajouter une prestation par défaut'}
              </p>
              {editingServiceId !== null && (
                <button
                  type="button"
                  onClick={resetServiceForm}
                  className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Annuler</span>
                </button>
              )}
            </div>

            <input
              type="text"
              required
              value={srvDesignation}
              onChange={(e) => setSrvDesignation(e.target.value)}
              placeholder="Ex : Main-d'œuvre, Forfait déplacement..."
              className={`w-full h-10 px-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none`}
            />

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-5">
                <label className="block text-[11px] text-slate-500 mb-1 font-medium">Unité</label>
                <select
                  value={srvUnit}
                  onChange={(e) => setSrvUnit(e.target.value)}
                  className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${inputCls} focus:outline-none`}
                >
                  <option value="u">Unité (u)</option>
                  <option value="h">Heure (h)</option>
                  <option value="forfait">Forfait</option>
                  <option value="m²">m²</option>
                  <option value="ml">Mètre linéaire (ml)</option>
                </select>
              </div>
              <div className="col-span-7">
                <label className="block text-[11px] text-slate-500 mb-1 font-medium">Prix unitaire HT (€)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={srvPrice}
                  onChange={(e) => setSrvPrice(e.target.value)}
                  placeholder="65.00"
                  className={`w-full h-10 px-3 rounded-xl border text-sm tabular-nums ${inputCls} focus:outline-none`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingService}
              className="w-full h-10 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
            >
              {savingService ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>
                {editingServiceId !== null ? 'Mettre à jour' : 'Ajouter à mes tarifs'}
              </span>
            </button>
          </form>

          {/* Liste des prestations enregistrées */}
          <div className="space-y-2.5">
            {defaultServices.length === 0 ? (
              <div className={`${cardCls} border rounded-2xl p-6 text-center text-xs text-slate-500`}>
                Aucune prestation enregistrée. Ajoutez vos tarifs habituels pour les réutiliser en un clic.
              </div>
            ) : (
              defaultServices.map((s) => (
                <div
                  key={s.id}
                  className={`${cardCls} border rounded-2xl p-3.5 flex items-center justify-between gap-3`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {s.designation}
                    </p>
                    <p className="text-xs text-orange-600 font-bold mt-0.5 tabular-nums">
                      {formatMoney(s.unitPrice, true)} HT / {s.unit}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingServiceId(s.id);
                        setSrvDesignation(s.designation);
                        setSrvUnit(s.unit);
                        setSrvPrice(String(s.unitPrice));
                      }}
                      aria-label="Modifier"
                      className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteService(s.id)}
                      aria-label="Supprimer"
                      className="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
