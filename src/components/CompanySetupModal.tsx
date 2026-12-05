import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, Building2, Check, Loader2, LogOut, Trash2, Upload } from 'lucide-react';
import { supabase } from '../lib/supabase.ts';
import { api } from '../lib/api.ts';
import { deriveCompanyInitials, processCompanyLogoFile } from '../lib/logoUpload.ts';
import type { ArtisanProfile } from '../types.ts';

interface CompanySetupModalProps {
  profile: ArtisanProfile;
  userEmail: string;
  onCompleted: (updatedProfile: ArtisanProfile) => void;
}

interface VatOption {
  rate: number;
  label: string;
  caption: string;
}

const VAT_OPTIONS: VatOption[] = [
  { rate: 0, label: '0 %', caption: 'Auto-entrepreneur (franchise)' },
  { rate: 5.5, label: '5,5 %', caption: 'Rénovation énergétique' },
  { rate: 10, label: '10 %', caption: 'Travaux logement > 2 ans' },
  { rate: 20, label: '20 %', caption: 'Taux normal' },
];

const HOURLY_PRESETS = [45, 55, 65, 75, 85];

export function CompanySetupModal({
  profile,
  userEmail,
  onCompleted,
}: CompanySetupModalProps) {
  const isFirstSetup = !profile.companyName?.trim();

  const [companyName, setCompanyName] = useState(profile.companyName || '');
  const [logoDataUrl, setLogoDataUrl] = useState(profile.logoDataUrl || '');
  const [siret, setSiret] = useState(profile.siret || '');
  const [address, setAddress] = useState(profile.address || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [email, setEmail] = useState(profile.email || userEmail || '');
  const [defaultVat, setDefaultVat] = useState<number>(
    Number.isFinite(Number(profile.defaultVat)) ? Number(profile.defaultVat) : 10,
  );
  const [hourlyRateInput, setHourlyRateInput] = useState<string>(
    isFirstSetup
      ? ''
      : String(Number.isFinite(Number(profile.hourlyRate)) ? Number(profile.hourlyRate) : 65),
  );
  const [travelFeeInput, setTravelFeeInput] = useState<string>(
    isFirstSetup
      ? ''
      : String(Number.isFinite(Number(profile.travelFee)) ? Number(profile.travelFee) : 0),
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setUploadingLogo(true);
    try {
      const dataUrl = await processCompanyLogoFile(file);
      setLogoDataUrl(dataUrl);
    } catch (err: any) {
      setError(err?.message || "Impossible d'importer ce logo.");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = companyName.trim();
    if (!cleanName) {
      setError("Le nom de votre entreprise est obligatoire pour accéder à l'application.");
      return;
    }

    const parsedHourly = parseFloat(hourlyRateInput.replace(',', '.'));
    if (!Number.isFinite(parsedHourly) || parsedHourly < 0) {
      setError('Veuillez indiquer un taux horaire valide (en € HT / h).');
      return;
    }

    const trimmedTravel = travelFeeInput.trim();
    const parsedTravel = trimmedTravel ? parseFloat(trimmedTravel.replace(',', '.')) : 0;
    if (!Number.isFinite(parsedTravel) || parsedTravel < 0) {
      setError('Veuillez indiquer un forfait déplacement valide.');
      return;
    }

    setSaving(true);
    try {
      const updated = await api.updateProfile({
        ...profile,
        companyName: cleanName,
        initials: deriveCompanyInitials(cleanName),
        siret: siret.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        logoDataUrl,
        defaultVat,
        hourlyRate: parsedHourly,
        travelFee: parsedTravel,
        profileConfigured: true,
      });
      onCompleted(updated);
    } catch (err: any) {
      setError(err?.message || "Impossible d'enregistrer votre entreprise pour le moment.");
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      setError('Impossible de vous déconnecter.');
    }
  };

  const previewInitials = deriveCompanyInitials(companyName);
  const numericHourly = parseFloat(hourlyRateInput.replace(',', '.'));

  return (
    <div className="min-h-screen bg-[#060A14] text-white flex flex-col items-center justify-center px-4 py-8 selection:bg-[#2563EB]/30">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg bg-[#121A2C] border border-[#26334D] rounded-[28px] shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden flex flex-col"
      >
        {/* En-tête */}
        <div className="px-6 pt-6 pb-4 border-b border-[#26334D]/80 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#2563EB]/20 border border-[#2563EB]/35 text-[#60A5FA] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[20px] font-extrabold text-white tracking-tight leading-snug">
                Configurez votre entreprise
              </h1>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Étape requise avant d&apos;accéder à votre tableau de bord. Ces informations apparaîtront sur vos devis et factures.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={saving}
            title="Déconnexion"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white px-2.5 py-2 rounded-xl hover:bg-white/5 transition-colors shrink-0 min-h-[36px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Quitter</span>
          </button>
        </div>

        {/* Formulaire */}
        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-2xl bg-red-500/10 border border-red-500/35 text-xs text-red-200 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Nom de l'entreprise */}
          <div>
            <label
              htmlFor="setup-company-name"
              className="block text-xs font-bold text-slate-200 mb-1.5"
            >
              Nom de l&apos;entreprise <span className="text-[#60A5FA]">*</span>
            </label>
            <input
              id="setup-company-name"
              type="text"
              required
              autoFocus
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Saisissez le nom de votre entreprise"
              className="w-full h-12 px-4 rounded-2xl bg-[#0B1120] border border-[#26334D] text-sm font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/25 transition-colors"
            />
          </div>

          {/* 2. Logo (optionnel) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-200">
                Logo de l&apos;entreprise
              </span>
              <span className="text-[11px] text-slate-400 font-medium">Optionnel</span>
            </div>

            <div className="p-3 rounded-2xl bg-[#0B1120] border border-[#26334D] flex items-center gap-3.5">
              {logoDataUrl ? (
                <div className="w-14 h-14 rounded-2xl bg-white p-1.5 border border-[#26334D] flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={logoDataUrl}
                    alt="Aperçu du logo"
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-[#2563EB]/15 border border-[#26334D] flex items-center justify-center text-base font-extrabold text-[#60A5FA] shrink-0">
                  {previewInitials}
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 h-11 px-3 rounded-xl bg-[#161F30] hover:bg-[#1E293B] border border-[#26334D] text-xs font-bold text-white inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {uploadingLogo ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#60A5FA]" />
                    ) : (
                      <Upload className="w-4 h-4 text-[#60A5FA]" />
                    )}
                    <span>{logoDataUrl ? 'Changer le logo' : 'Importer un logo'}</span>
                  </button>
                  {logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoDataUrl('')}
                      aria-label="Retirer le logo"
                      className="w-11 h-11 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-400 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  PNG, JPG ou WebP — affiché en haut de vos devis PDF.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoFileChange}
                className="hidden"
              />
            </div>
          </div>

          {/* 3. SIRET et Adresse */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="setup-siret"
                className="block text-xs font-bold text-slate-200 mb-1.5"
              >
                Numéro SIRET
              </label>
              <input
                id="setup-siret"
                type="text"
                value={siret}
                onChange={(e) => setSiret(e.target.value)}
                placeholder="14 chiffres"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0B1120] border border-[#26334D] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB] tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="setup-address"
                className="block text-xs font-bold text-slate-200 mb-1.5"
              >
                Adresse professionnelle
              </label>
              <input
                id="setup-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Rue, code postal, ville"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0B1120] border border-[#26334D] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          {/* 4. Téléphone et Email professionnel */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="setup-phone"
                className="block text-xs font-bold text-slate-200 mb-1.5"
              >
                Téléphone
              </label>
              <input
                id="setup-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="06 00 00 00 00"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0B1120] border border-[#26334D] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB] tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="setup-email"
                className="block text-xs font-bold text-slate-200 mb-1.5"
              >
                Email professionnel
              </label>
              <input
                id="setup-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contact@entreprise.fr"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0B1120] border border-[#26334D] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          {/* 5. Taux horaire et Forfait déplacement */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="setup-hourly-rate"
                  className="block text-xs font-bold text-slate-200 mb-1.5"
                >
                  Taux horaire (€ HT/h) <span className="text-[#60A5FA]">*</span>
                </label>
                <input
                  id="setup-hourly-rate"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  required
                  value={hourlyRateInput}
                  onChange={(e) => setHourlyRateInput(e.target.value)}
                  placeholder="65"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0B1120] border border-[#26334D] text-sm font-extrabold text-white tabular-nums placeholder-slate-500 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label
                  htmlFor="setup-travel-fee"
                  className="block text-xs font-bold text-slate-200 mb-1.5"
                >
                  Déplacement (€ HT)
                </label>
                <input
                  id="setup-travel-fee"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  value={travelFeeInput}
                  onChange={(e) => setTravelFeeInput(e.target.value)}
                  placeholder="0"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0B1120] border border-[#26334D] text-sm font-extrabold text-white tabular-nums placeholder-slate-500 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {HOURLY_PRESETS.map((preset) => {
                const active = numericHourly === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setHourlyRateInput(String(preset))}
                    className={`h-10 rounded-xl text-xs font-bold tabular-nums border transition-colors ${
                      active
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'bg-[#0B1120] border-[#26334D] text-slate-300 hover:bg-[#161F30]'
                    }`}
                  >
                    {preset} €/h
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6. Régime / Taux de TVA */}
          <div>
            <span className="block text-xs font-bold text-slate-200 mb-1.5">
              Régime / Taux de TVA par défaut
            </span>
            <div className="grid grid-cols-2 gap-2">
              {VAT_OPTIONS.map((opt) => {
                const selected = defaultVat === opt.rate;
                return (
                  <button
                    key={opt.rate}
                    type="button"
                    onClick={() => setDefaultVat(opt.rate)}
                    className={`min-h-[56px] p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      selected
                        ? 'bg-[#2563EB]/15 border-[#2563EB] text-white shadow-[0_0_0_1px_rgba(37,99,235,0.4)]'
                        : 'bg-[#0B1120] border-[#26334D] text-slate-300 hover:bg-[#161F30]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-xs font-extrabold tabular-nums text-white">
                        {opt.label}
                      </span>
                      {selected && (
                        <span className="w-4 h-4 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <span className="text-[10.5px] text-slate-400 leading-tight mt-0.5">
                      {opt.caption}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bouton de validation */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={saving || uploadingLogo}
              className="w-full h-12 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 active:scale-[0.985] text-sm font-bold text-white shadow-lg shadow-[#2563EB]/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enregistrement...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  <span>Enregistrer et accéder au tableau de bord</span>
                </>
              )}
            </button>
            <p className="text-[11px] text-slate-500 text-center mt-2">
              Vous pourrez modifier ces informations à tout moment dans l&apos;onglet Profil.
            </p>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
