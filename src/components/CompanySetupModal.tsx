import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, Building2, Check, Loader2, Trash2, Upload } from 'lucide-react';
import { api } from '../lib/api.ts';
import { deriveCompanyInitials, processCompanyLogoFile } from '../lib/logoUpload.ts';
import type { ArtisanProfile } from '../types.ts';

interface CompanySetupModalProps {
  profile: ArtisanProfile;
  userEmail: string;
  onCompleted: (updatedProfile: ArtisanProfile) => void;
  onSkip: () => void;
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
  onSkip,
}: CompanySetupModalProps) {
  const [companyName, setCompanyName] = useState(profile.companyName || '');
  const [logoDataUrl, setLogoDataUrl] = useState(profile.logoDataUrl || '');
  const [defaultVat, setDefaultVat] = useState<number>(
    Number.isFinite(Number(profile.defaultVat)) ? Number(profile.defaultVat) : 10,
  );
  const [hourlyRateInput, setHourlyRateInput] = useState<string>(
    String(Number.isFinite(Number(profile.hourlyRate)) ? Number(profile.hourlyRate) : 65),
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
      setError("Veuillez saisir le nom de votre entreprise.");
      return;
    }

    const parsedHourly = parseFloat(hourlyRateInput.replace(',', '.'));
    if (!Number.isFinite(parsedHourly) || parsedHourly < 0) {
      setError('Veuillez indiquer un taux horaire valide.');
      return;
    }

    setSaving(true);
    try {
      const updated = await api.updateProfile({
        ...profile,
        companyName: cleanName,
        initials: deriveCompanyInitials(cleanName),
        email: profile.email || userEmail || '',
        logoDataUrl,
        defaultVat,
        hourlyRate: parsedHourly,
        profileConfigured: true,
      });
      onCompleted(updated);
    } catch (err: any) {
      setError(err?.message || "Impossible d'enregistrer votre entreprise pour le moment.");
    } finally {
      setSaving(false);
    }
  };

  const previewInitials = deriveCompanyInitials(companyName);
  const numericHourly = parseFloat(hourlyRateInput.replace(',', '.'));

  return (
    <div className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-[#121A2C] border border-[#26334D] rounded-[28px] shadow-[0_24px_80px_rgba(0,0,0,0.8)] overflow-hidden my-auto max-h-[92vh] flex flex-col text-white"
      >
        {/* En-tête */}
        <div className="px-6 pt-6 pb-4 border-b border-[#26334D]/80 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#2563EB]/20 border border-[#2563EB]/35 text-[#60A5FA] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[19px] font-extrabold text-white tracking-tight leading-snug">
                Configurez votre entreprise
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Ces informations apparaîtront automatiquement sur vos devis.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSkip}
            disabled={saving}
            className="text-xs font-semibold text-slate-400 hover:text-white px-2.5 py-2 rounded-xl hover:bg-white/5 transition-colors shrink-0 min-h-[36px]"
          >
            Plus tard
          </button>
        </div>

        {/* Formulaire */}
        <form
          onSubmit={handleSubmit}
          className="px-6 py-5 space-y-5 overflow-y-auto flex-1"
        >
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
              className="block text-xs font-bold text-slate-200 mb-2"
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
              placeholder="Ex : Martin Plomberie, SARL Durand..."
              className="w-full h-12 px-4 rounded-2xl bg-[#0B1120] border border-[#26334D] text-sm font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/25 transition-colors"
            />
          </div>

          {/* 2. Logo (optionnel) */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-200">
                Logo de l&apos;entreprise
              </span>
              <span className="text-[11px] text-slate-400 font-medium">Optionnel</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0B1120] border border-[#26334D] flex items-center gap-3.5">
              {logoDataUrl ? (
                <div className="w-16 h-16 rounded-2xl bg-white p-1.5 border border-[#26334D] flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={logoDataUrl}
                    alt="Aperçu du logo"
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-lg font-extrabold text-[#60A5FA] shrink-0">
                  {previewInitials}
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 h-11 px-3.5 rounded-xl bg-[#161F30] hover:bg-[#1E293B] border border-[#26334D] text-xs font-bold text-white inline-flex items-center justify-center gap-2 transition-colors"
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

          {/* 3. Régime / Taux de TVA */}
          <div>
            <span className="block text-xs font-bold text-slate-200 mb-2">
              Régime / Taux de TVA par défaut
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {VAT_OPTIONS.map((opt) => {
                const selected = defaultVat === opt.rate;
                return (
                  <button
                    key={opt.rate}
                    type="button"
                    onClick={() => setDefaultVat(opt.rate)}
                    className={`min-h-[64px] p-3 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                      selected
                        ? 'bg-[#2563EB]/15 border-[#2563EB] text-white shadow-[0_0_0_1px_rgba(37,99,235,0.4)]'
                        : 'bg-[#0B1120] border-[#26334D] text-slate-300 hover:bg-[#161F30]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-sm font-extrabold tabular-nums text-white">
                        {opt.label}
                      </span>
                      {selected && (
                        <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 leading-tight mt-1">
                      {opt.caption}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Taux horaire par défaut */}
          <div>
            <label
              htmlFor="setup-hourly-rate"
              className="block text-xs font-bold text-slate-200 mb-2"
            >
              Taux horaire par défaut
            </label>
            <div className="relative">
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
                className="w-full h-12 pl-4 pr-20 rounded-2xl bg-[#0B1120] border border-[#26334D] text-base font-extrabold text-white tabular-nums placeholder-slate-500 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/25"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                € HT / h
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5 mt-2.5">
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
                    {preset} €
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
                  <span>Enregistrer et commencer</span>
                </>
              )}
            </button>
            <p className="text-[11px] text-slate-500 text-center mt-2.5">
              Modifiable à tout moment dans l&apos;onglet Profil.
            </p>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
