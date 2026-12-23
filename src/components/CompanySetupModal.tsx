import { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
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

  const [step, setStep] = useState<1 | 2 | 3>(1);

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
  const [addressSuggestions, setAddressSuggestions] = useState<Array<{ label: string }>>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchTimeoutRef = useRef<any>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddressChange = (val: string) => {
    setAddress(val);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    if (val.trim().length < 3) {
      setAddressSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(val)}&limit=5`);
        if (!res.ok) return;
        const data = await res.json();
        const features = data?.features || [];
        const suggestions = features.map((f: any) => ({
          label: f.properties?.label || '',
        }));
        setAddressSuggestions(suggestions);
        setShowSuggestions(suggestions.length > 0);
      } catch {
        setAddressSuggestions([]);
        setShowSuggestions(false);
      }
    }, 300);
  };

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

  const validateStep = (targetStep: 1 | 2 | 3): boolean => {
    setError('');
    if (targetStep > 1) {
      if (!companyName.trim()) {
        setError("Le nom de votre entreprise est obligatoire.");
        return false;
      }
    }
    if (targetStep > 3) {
      const parsedHourly = parseFloat(hourlyRateInput.replace(',', '.'));
      if (!Number.isFinite(parsedHourly) || parsedHourly < 0) {
        setError('Veuillez indiquer un taux horaire valide (en € HT / h).');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep((step + 1) as any)) return;
    if (step < 3) {
      setStep((prev) => (prev + 1) as any);
    }
  };

  const handlePrev = () => {
    setError('');
    if (step > 1) {
      setStep((prev) => (prev - 1) as any);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = companyName.trim();
    if (!cleanName) {
      setError("Le nom de votre entreprise est obligatoire pour accéder à l'application.");
      setStep(1);
      return;
    }

    const cleanSiret = siret.replace(/\s+/g, '');
    if (cleanSiret && (cleanSiret.length !== 14 || !/^\d{14}$/.test(cleanSiret))) {
      setError('Le numéro SIRET doit comporter exactement 14 chiffres.');
      setStep(2);
      return;
    }

    const parsedHourly = parseFloat(hourlyRateInput.replace(',', '.'));
    if (!Number.isFinite(parsedHourly) || parsedHourly < 0) {
      setError('Veuillez indiquer un taux horaire valide (en € HT / h).');
      setStep(3);
      return;
    }

    const trimmedTravel = travelFeeInput.trim();
    const parsedTravel = trimmedTravel ? parseFloat(trimmedTravel.replace(',', '.')) : 0;
    if (!Number.isFinite(parsedTravel) || parsedTravel < 0) {
      setError('Veuillez indiquer un forfait déplacement valide.');
      setStep(3);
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
  const numericHourly = parseFloat(hourlyRateInput.replace(',', '.')) || 0;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#0B172C] flex flex-col items-center justify-center px-4 py-8 md:px-8 selection:bg-[#FFF1ED] font-sans">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg md:max-w-2xl lg:max-w-3xl bg-white border border-[#E6E0D4] rounded-[28px] shadow-[0_20px_50px_-15px_rgba(11,23,44,0.14)] overflow-hidden flex flex-col"
      >
        {/* En-tête & Barre de progression */}
        <div className="px-6 md:px-8 pt-6 pb-4 border-b border-[#E6E0D4] bg-[#FAF8F5]/60 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF1ED] text-[#E85D3F] border border-[#FAD8CF] flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#C84326] bg-[#FFF1ED] px-2.5 py-0.5 rounded-full border border-[#FAD8CF] tabular-nums">
                    Étape {step} sur 3
                  </span>
                </div>
                <h1 className="text-lg sm:text-xl font-extrabold text-[#0B172C] tracking-tight mt-1">
                  Configurez votre entreprise
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={saving}
              title="Déconnexion"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A5568] hover:text-[#0B172C] px-3 py-2 rounded-xl hover:bg-[#F2EDE4] transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Quitter</span>
            </button>
          </div>

          {/* Progress bar */}
          <div className="w-full bg-[#F2EDE4] h-2 rounded-full overflow-hidden flex">
            <div
              className="bg-[#E85D3F] h-full transition-all duration-300 rounded-full"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </div>

        {/* Formulaire / Wizard */}
        <form onSubmit={handleSubmit} className="px-6 md:px-8 py-6 md:py-7 space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 leading-relaxed font-medium">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-sm font-extrabold text-[#0B172C]">1. Identité de l&apos;entreprise</h2>
                  <p className="text-xs text-[#718096]">Ces informations figureront en haut de tous vos devis.</p>
                </div>

                <div>
                  <label htmlFor="setup-company-name" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                    Nom de l&apos;entreprise <span className="text-[#E85D3F]">*</span>
                  </label>
                  <input
                    id="setup-company-name"
                    type="text"
                    required
                    autoFocus
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Ex : Zagaroli Plomberie"
                    className="w-full h-12 px-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm font-bold text-[#0B172C] placeholder:text-[#718096] focus:bg-white focus:border-[#0B172C] focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-[#0B172C]">Logo de l&apos;entreprise</span>
                    <span className="text-[11px] text-[#718096] font-medium">Optionnel (Max 2 Mo)</span>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] flex items-center gap-4">
                    {logoDataUrl ? (
                      <div className="w-16 h-16 rounded-2xl bg-white p-2 border border-[#E6E0D4] flex items-center justify-center shrink-0 overflow-hidden">
                        <img src={logoDataUrl} alt="Logo" className="w-full h-full object-contain" />
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-[#0B172C] text-white flex items-center justify-center text-lg font-bold shrink-0">
                        {previewInitials}
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={uploadingLogo}
                          onClick={() => fileInputRef.current?.click()}
                          className="flex-1 h-11 px-4 rounded-xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          {uploadingLogo ? <Loader2 className="w-4 h-4 animate-spin text-[#E85D3F]" /> : <Upload className="w-4 h-4 text-[#E85D3F]" />}
                          <span>{logoDataUrl ? 'Changer le logo' : 'Importer un logo'}</span>
                        </button>
                        {logoDataUrl && (
                          <button
                            type="button"
                            onClick={() => setLogoDataUrl('')}
                            className="w-11 h-11 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-sm font-extrabold text-[#0B172C]">2. Coordonnées professionnelles</h2>
                  <p className="text-xs text-[#718096]">Ces informations seront affichées sur le pied de page de vos devis.</p>
                </div>

                <div>
                  <label htmlFor="setup-siret" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                    Numéro SIRET (14 chiffres)
                  </label>
                  <input
                    id="setup-siret"
                    type="text"
                    maxLength={14}
                    value={siret}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 14);
                      setSiret(val);
                    }}
                    placeholder="14 chiffres"
                    className="w-full h-11 px-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm text-[#0B172C] placeholder:text-[#718096] focus:bg-white focus:border-[#0B172C] focus:outline-none tabular-nums transition-colors"
                  />
                  <p className="text-[10.5px] text-[#718096] mt-1 tabular-nums">{siret.length}/14 chiffres</p>
                </div>

                <div className="relative">
                  <label htmlFor="setup-address" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                    Adresse professionnelle
                  </label>
                  <input
                    id="setup-address"
                    type="text"
                    value={address}
                    onChange={(e) => handleAddressChange(e.target.value)}
                    onFocus={() => {
                      if (addressSuggestions.length > 0) setShowSuggestions(true);
                    }}
                    placeholder="Numéro, rue, code postal, ville"
                    className="w-full h-11 px-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm text-[#0B172C] placeholder:text-[#718096] focus:bg-white focus:border-[#0B172C] focus:outline-none transition-colors"
                  />
                  {showSuggestions && addressSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-[#E6E0D4] rounded-2xl shadow-lg z-50 overflow-hidden max-h-48 overflow-y-auto">
                      {addressSuggestions.map((s, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setAddress(s.label);
                            setShowSuggestions(false);
                            setAddressSuggestions([]);
                          }}
                          className="w-full text-left px-4 py-2.5 hover:bg-[#FAF8F5] text-xs font-medium text-[#0B172C] border-b border-[#E6E0D4] last:border-b-0 transition-colors cursor-pointer flex items-center gap-2"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#E85D3F] shrink-0" />
                          <span className="truncate">{s.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="setup-phone" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                      Téléphone
                    </label>
                    <input
                      id="setup-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="06 00 00 00 00"
                      className="w-full h-11 px-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm text-[#0B172C] placeholder:text-[#718096] focus:bg-white focus:border-[#0B172C] focus:outline-none tabular-nums transition-colors"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-email" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                      Email professionnel
                    </label>
                    <input
                      id="setup-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="contact@entreprise.fr"
                      className="w-full h-11 px-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] text-sm text-[#0B172C] placeholder:text-[#718096] focus:bg-white focus:border-[#0B172C] focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-sm font-extrabold text-[#0B172C]">3. Tarifs &amp; Régime de TVA</h2>
                  <p className="text-xs text-[#718096]">Définissez vos bases tarifaires par défaut pour accélérer vos chiffrages.</p>
                </div>

                <div className="p-4 rounded-2xl bg-[#FFF1ED] border border-[#FAD8CF] space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="setup-hourly-rate" className="block text-xs font-bold text-[#C84326] mb-1.5">
                        Taux horaire (€ HT/h) <span className="text-[#0B172C]">*</span>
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
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#E6E0D4] text-sm font-bold text-[#0B172C] tabular-nums focus:outline-none focus:border-[#0B172C]"
                      />
                    </div>
                    <div>
                      <label htmlFor="setup-travel-fee" className="block text-xs font-bold text-[#C84326] mb-1.5">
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
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#E6E0D4] text-sm font-bold text-[#0B172C] tabular-nums focus:outline-none focus:border-[#0B172C]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 pt-1">
                    {HOURLY_PRESETS.map((preset) => {
                      const active = numericHourly === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setHourlyRateInput(String(preset))}
                          className={`h-9 rounded-xl text-xs font-bold tabular-nums border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#E85D3F] border-[#E85D3F] text-white'
                              : 'bg-white border-[#E6E0D4] text-[#0B172C] hover:bg-[#FAF8F5]'
                          }`}
                        >
                          {preset} €
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-[#0B172C] mb-2">
                    Régime / Taux de TVA par défaut
                  </span>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                    {VAT_OPTIONS.map((opt) => {
                      const selected = defaultVat === opt.rate;
                      return (
                        <button
                          key={opt.rate}
                          type="button"
                          onClick={() => setDefaultVat(opt.rate)}
                          className={`min-h-[56px] p-3 rounded-2xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                            selected
                              ? 'bg-[#0B172C] border-[#0B172C] text-white shadow-sm ring-2 ring-[#0B172C]/15'
                              : 'bg-[#FAF8F5] border-[#E6E0D4] text-[#0B172C] hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 w-full">
                            <span className={`text-xs font-bold tabular-nums ${selected ? 'text-white' : 'text-[#0B172C]'}`}>
                              {opt.label}
                            </span>
                            {selected && (
                              <span className="w-4 h-4 rounded-full bg-[#E85D3F] text-white flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <span className={`text-[10.5px] leading-tight mt-1 ${selected ? 'text-[#CBD5E1]' : 'text-[#718096]'}`}>
                            {opt.caption}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Navigation / Boutons */}
          <div className="pt-4 border-t border-[#E6E0D4] flex items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={handlePrev}
                className="h-12 px-5 rounded-2xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Précédent</span>
              </button>
            ) : (
              <div />
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="h-12 px-6 rounded-2xl bg-[#0B172C] hover:bg-[#142544] text-xs font-bold text-white shadow-[0_10px_24px_-10px_rgba(11,23,44,0.45)] flex items-center gap-1.5 cursor-pointer transition-all ml-auto"
              >
                <span>Suivant</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={saving || uploadingLogo}
                className="h-12 px-6 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] disabled:opacity-50 text-xs font-bold text-white shadow-[0_10px_24px_-8px_rgba(232,93,63,0.45)] flex items-center gap-2 cursor-pointer transition-all ml-auto"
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
            )}
          </div>
        </form>
      </motion.div>
    </div>
  );
}
