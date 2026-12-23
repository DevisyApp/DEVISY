import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Briefcase,
  ChevronDown,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase.ts';
import { api } from '../lib/api.ts';
import { formatMoney } from '../lib/format.ts';
import { processCompanyLogoFile, validateLogoFile, createGeneratedLogoDataUrl } from '../lib/logoUpload.ts';
import { SignaturePad } from './SignaturePad.tsx';
import { QuoteA4Sheet } from './QuoteA4Sheet.tsx';
import { formatTrialCounterText, getTrialQuotaState, TRIAL_NOTICE_TEXT } from '../lib/trial.ts';
import type { ArtisanProfile, DefaultService, QuoteTemplate } from '../types.ts';

interface ProfileViewProps {
  profile: ArtisanProfile;
  defaultServices: DefaultService[];
  userEmail: string;
  quotesCount?: number;
  onProfileUpdated: (profile: ArtisanProfile) => void;
  onServicesUpdated: (services: DefaultService[]) => void;
  onOpenSubscription?: () => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  onTriggerInstall?: () => void;
}

const PDF_TEMPLATES: { id: QuoteTemplate; name: string; desc: string; badge: string }[] = [
  { id: 'classique', name: 'Classique Pro', desc: 'Présentation sobre et structurée traditionnelle', badge: 'Classique' },
  { id: 'moderne', name: 'Moderne Épuré', desc: 'Bannière sombre, hiérarchie visuelle marquée et mise en page aérée', badge: 'Moderne' },
  { id: 'minimaliste', name: 'Minimaliste', desc: 'Peu d’éléments décoratifs, lignes fines et priorité à la lisibilité', badge: 'Minimal' },
  { id: 'premium', name: 'Élégant / Premium', desc: 'Détails raffinés, encadrés soignés et style haut de gamme', badge: 'Élégant' },
  { id: 'technique', name: 'Bleu Technique', desc: 'Cyan / Bleu océan pour installations pro', badge: 'Technique' },
  { id: 'compact', name: 'Compact 1 page', desc: 'Optimisé pour tenir sur une seule page A4', badge: 'Compact' },
  { id: 'neo', name: 'Néo Ardictevo', desc: 'Style signature avec accent orange Ardictevo', badge: 'Signature' },
];

function getWireframeHeaderBg(id: QuoteTemplate) {
  switch (id) {
    case 'classique': return 'bg-blue-600';
    case 'moderne': return 'bg-slate-900';
    case 'artisanal': return 'bg-amber-700';
    case 'technique': return 'bg-cyan-700';
    case 'industriel': return 'bg-slate-700';
    case 'compact': return 'bg-indigo-600';
    case 'premium': return 'bg-indigo-950';
    case 'minimaliste': return 'bg-black';
    case 'corporate': return 'bg-blue-700';
    case 'neo': return 'bg-[#0B172C] border-b-2 border-[#E85D3F]';
    default: return 'bg-blue-600';
  }
}

export function ProfileView({
  profile,
  defaultServices,
  userEmail,
  quotesCount = 0,
  onProfileUpdated,
  onServicesUpdated,
  onOpenSubscription,
  onToast,
  onTriggerInstall,
}: ProfileViewProps) {
  const [subTab, setSubTab] = useState<'company' | 'logo' | 'rates' | 'templates'>('company');
  const [form, setForm] = useState<ArtisanProfile>(profile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoErrorMsg, setLogoErrorMsg] = useState<string | null>(null);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelStep, setCancelStep] = useState<1 | 2>(1);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelOtherText, setCancelOtherText] = useState<string>('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelingSub, setCancelingSub] = useState(false);
  const [contactName, setContactName] = useState(profile.companyName || '');
  const [contactEmail, setContactEmail] = useState(userEmail || profile.email || '');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactNotice, setContactNotice] = useState(false);
  const [adminFeedbacks, setAdminFeedbacks] = useState<any[]>([]);
  const [loadingFeedbacks, setLoadingFeedbacks] = useState(false);
  const [showAdminFeedbacks, setShowAdminFeedbacks] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const fetchAdminFeedbacks = async () => {
    if (userEmail.toLowerCase() !== 'ilannzaga@gmail.com') return;
    setLoadingFeedbacks(true);
    try {
      const res = await api.getCancellationFeedbacks();
      setAdminFeedbacks(res.feedbacks || []);
      setShowAdminFeedbacks(true);
    } catch (err: any) {
      onToast(err?.message || 'Erreur lors du chargement des motifs de résiliation.', 'error');
    } finally {
      setLoadingFeedbacks(false);
    }
  };

  // Logo Generator state
  const [genInitials, setGenInitials] = useState(form.initials || 'ZP');
  const [genColor, setGenColor] = useState('#0B172C');
  const [genShape, setGenShape] = useState<'circle' | 'square' | 'pill'>('square');

  const [previewingTemplate, setPreviewingTemplate] = useState<QuoteTemplate | null>(null);
  const [userFeedback, setUserFeedback] = useState<{ id: number; reason: string; comment: string; createdAt: string } | null | undefined>(undefined);
  const [confirmDeleteComment, setConfirmDeleteComment] = useState(false);
  const [deletingComment, setDeletingComment] = useState(false);

  useEffect(() => {
    api.getUserFeedback()
      .then((res) => setUserFeedback(res.feedback))
      .catch(() => setUserFeedback(null));
  }, []);

  // Formulaire ajout / édition de prestation par défaut
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [srvDesignation, setSrvDesignation] = useState('');
  const [srvUnit, setSrvUnit] = useState('u');
  const [srvPrice, setSrvPrice] = useState('');
  const [savingService, setSavingService] = useState(false);

  useEffect(() => {
    setForm(profile);
    if (profile.initials) setGenInitials(profile.initials);
    if (!contactName && profile.companyName) setContactName(profile.companyName);
    if (!contactEmail && (userEmail || profile.email)) setContactEmail(userEmail || profile.email);
  }, [profile, userEmail]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoErrorMsg(null);
    setUploadingLogo(true);
    try {
      validateLogoFile(file);
      const dataUrl = await processCompanyLogoFile(file);
      setForm((prev) => ({ ...prev, logoDataUrl: dataUrl }));
      onToast('Logo importé avec succès. Pensez à enregistrer le profil.', 'success');
    } catch (err: any) {
      const msg = err?.message || "Impossible d'importer ce logo.";
      setLogoErrorMsg(msg);
      onToast(msg, 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleApplyGeneratedLogo = () => {
    const dataUrl = createGeneratedLogoDataUrl(genInitials, genColor, genShape);
    setForm((prev) => ({ ...prev, logoDataUrl: dataUrl }));
    onToast('Logo généré appliqué. Pensez à enregistrer le profil.', 'success');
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

  const selectDefaultTemplate = async (tplId: QuoteTemplate) => {
    const updatedForm = { ...form, defaultQuoteTemplate: tplId };
    setForm(updatedForm);
    try {
      const updated = await api.updateProfile(updatedForm);
      onProfileUpdated(updated);
      onToast(`Modèle "${PDF_TEMPLATES.find(t => t.id === tplId)?.name}" défini par défaut.`);
    } catch (err: any) {
      onToast(err?.message || 'Erreur lors de la mise à jour du modèle.', 'error');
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

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || !contactSubject.trim() || !contactMessage.trim()) {
      onToast('Veuillez remplir tous les champs du formulaire de contact.', 'error');
      return;
    }

    const recipient = 'contact@zagdigital.fr';
    const subjectEncoded = encodeURIComponent(`[Support Ardictevo] ${contactSubject.trim()}`);
    const bodyEncoded = encodeURIComponent(
      `Nom : ${contactName.trim()}\nE-mail : ${contactEmail.trim()}\n\nMessage :\n${contactMessage.trim()}`
    );

    const mailtoLink = `mailto:${recipient}?subject=${subjectEncoded}&body=${bodyEncoded}`;
    window.location.href = mailtoLink;
    setContactNotice(true);
    onToast("Votre application de messagerie va s'ouvrir. Appuyez sur Envoyer pour transmettre.", 'info');
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      onToast('Impossible de vous déconnecter.', 'error');
    }
  };

  const cardCls = 'bg-white border-[#E6E0D4] text-[#0B172C] shadow-[0_6px_20px_-10px_rgba(11,23,44,0.08)]';
  const inputCls = 'bg-[#FAF8F5] border-[#E6E0D4] text-[#0B172C] placeholder:text-[#718096] focus:bg-white focus:border-[#0B172C] transition-colors';
  const subTabContainerCls = 'bg-[#F2EDE4] border-[#E6E0D4]';

  return (
    <div className="max-w-5xl lg:max-w-[1360px] mx-auto space-y-6 px-4 sm:px-6 md:px-0 pt-5 md:pt-1 pb-28 md:pb-12">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] sm:text-[28px] font-extrabold text-[#0B172C] tracking-tight">
            Mon Profil
          </h1>
          <p className="text-xs sm:text-sm text-[#718096] mt-0.5 truncate max-w-[260px] sm:max-w-md">
            {userEmail}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-full bg-white border border-[#E6E0D4] text-[#4A5568] hover:text-[#0B172C] hover:bg-[#FAF8F5] text-xs font-semibold transition-colors shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-[#718096]" />
          <span>Déconnexion</span>
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Carte aperçu entreprise */}
        <div className={`${cardCls} lg:col-span-7 border rounded-[24px] p-5 flex items-center gap-4`}>
          {form.logoDataUrl ? (
            <div className="w-16 h-16 rounded-2xl bg-white p-1.5 border border-[#E6E0D4] flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={form.logoDataUrl}
                alt={form.companyName || 'Logo entreprise'}
                className="w-full h-full object-contain p-1"
              />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-[#0B172C] text-white flex items-center justify-center text-lg font-bold shrink-0">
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
            <p className="text-base sm:text-lg font-extrabold text-[#0B172C] truncate">
              {form.companyName || 'Mon entreprise'}
            </p>
            <p className="text-xs text-[#718096] truncate mt-0.5 tabular-nums">
              SIRET : {form.siret || 'Non renseigné'}
            </p>
            <p className="text-xs text-[#C84326] mt-1 font-bold tabular-nums">
              {form.hourlyRate} €/h • Déplacement {form.travelFee} € • TVA {form.defaultVat}%
            </p>
          </div>
        </div>

        {/* Carte d'installation de l'application mobile (visible uniquement si non installé) */}
        {!(window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true) && (
          <div className="lg:col-span-5 bg-[#FFF1ED] border border-[#FAD8CF] rounded-[24px] p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#E85D3F] text-white flex items-center justify-center shrink-0 shadow-[0_6px_16px_-6px_rgba(232,93,63,0.45)]">
                <Download className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-[#0B172C]">Application mobile Ardictevo</h4>
                <p className="text-[11px] text-[#4A5568] truncate">Accès direct sur votre écran d&apos;accueil.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onTriggerInstall) {
                  onTriggerInstall();
                } else {
                  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
                  if (isIos) {
                    onToast("Sur iPhone : Appuyez sur Partager (⎋) puis 'Sur l'écran d'accueil' (➕).", 'info');
                  } else {
                    onToast("Menu du navigateur > 'Ajouter à l'écran d'accueil'.", 'info');
                  }
                }
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white font-bold text-xs transition-all shrink-0 cursor-pointer"
            >
              Installer
            </button>
          </div>
        )}
      </div>

      {/* Sous-onglets Entreprise / Mon Logo / Tarifs / Modèles PDF */}
      <div className={`flex items-center gap-1.5 p-1.5 rounded-2xl ${subTabContainerCls} border overflow-x-auto scrollbar-none`}>
        <button
          type="button"
          data-tour="step-1"
          onClick={() => setSubTab('company')}
          className={`flex-1 min-w-fit shrink-0 whitespace-nowrap min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'company'
              ? 'bg-[#0B172C] text-white shadow-xs'
              : 'text-[#4A5568] hover:text-[#0B172C]'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5 shrink-0" />
          <span>Entreprise</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('logo')}
          className={`flex-1 min-w-fit shrink-0 whitespace-nowrap min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'logo'
              ? 'bg-[#0B172C] text-white shadow-xs'
              : 'text-[#4A5568] hover:text-[#0B172C]'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5 shrink-0" />
          <span>Mon Logo</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('rates')}
          className={`flex-1 min-w-fit shrink-0 whitespace-nowrap min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'rates'
              ? 'bg-[#0B172C] text-white shadow-xs'
              : 'text-[#4A5568] hover:text-[#0B172C]'
          }`}
        >
          <Tag className="w-3.5 h-3.5 shrink-0" />
          <span>Tarifs</span>
        </button>
        <button
          type="button"
          data-tour="step-2"
          onClick={() => setSubTab('templates')}
          className={`flex-1 min-w-fit shrink-0 whitespace-nowrap min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'templates'
              ? 'bg-[#0B172C] text-white shadow-xs'
              : 'text-[#4A5568] hover:text-[#0B172C]'
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span>Modèles</span>
        </button>
      </div>

      {subTab === 'company' ? (
        <form
          onSubmit={handleSaveProfile}
          data-tutorial="company-form"
          className="space-y-4 pb-6 sm:pb-8"
        >
          {(() => {
            const trialQuota = getTrialQuotaState(form, quotesCount);
            if (trialQuota.isSubscribed) {
              return (
                <div className="bg-white border border-[#E6E0D4] rounded-2xl sm:rounded-[24px] p-3.5 sm:p-5 flex items-center justify-between gap-3 shadow-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                      <h4 className="text-xs sm:text-sm font-bold text-[#0B172C]">
                        {form.subscriptionStatus === 'trialing' ? 'Accès Pro temporaire actif' : 'Abonnement Ardictevo Pro Actif'}
                      </h4>
                    </div>
                    <p className="text-[10px] sm:text-[11px] text-[#718096]">
                      {form.subscriptionStatus === 'trialing'
                        ? 'Votre accès promotionnel illimité est en cours.'
                        : 'Abonnement actif et renouvelé automatiquement.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCancelModal(true)}
                    className="text-[11px] sm:text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline transition-colors cursor-pointer py-1 shrink-0 whitespace-nowrap"
                  >
                    Résilier mon abonnement
                  </button>
                </div>
              );
            }

            return (
              <div className="bg-[#FFF1ED] border border-[#FAD8CF] rounded-2xl sm:rounded-[24px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-extrabold text-[#0B172C]">
                      {formatTrialCounterText(trialQuota.used, trialQuota.limit)}
                    </span>
                    {trialQuota.limitReached && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 border border-rose-200">
                        Limite atteinte
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs text-[#4A5568] leading-relaxed">
                    {TRIAL_NOTICE_TEXT}
                  </p>
                </div>
                {onOpenSubscription && (
                  <button
                    type="button"
                    onClick={onOpenSubscription}
                    className="px-4 py-2.5 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                  >
                    Voir les offres Pro
                  </button>
                )}
              </div>
            );
          })()}

          {/* Desktop Version (hidden on mobile, optimized 2-column grid on PC) */}
          <div className="hidden sm:block">
            <div className={`${cardCls} border rounded-[24px] p-5 sm:p-6 lg:p-8`}>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                {/* Colonne gauche : Identité & Coordonnées */}
                <div className="lg:col-span-7 space-y-5">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label htmlFor="prof-company" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                        Nom de l&apos;entreprise
                      </label>
                      <input
                        id="prof-company"
                        type="text"
                        required
                        value={form.companyName}
                        onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                        placeholder="Nom de votre entreprise"
                        className={`w-full h-11 px-3.5 rounded-xl border text-sm font-medium ${inputCls} focus:outline-none`}
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-initials" className="block text-xs font-bold text-[#0B172C] mb-1.5">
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

                  <div>
                    <label htmlFor="prof-siret" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                      Numéro SIRET
                    </label>
                    <input
                      id="prof-siret"
                      type="text"
                      value={form.siret}
                      onChange={(e) => setForm({ ...form, siret: e.target.value })}
                      placeholder="Ex : 123 456 789 00010"
                      className={`w-full h-11 px-3.5 rounded-xl border text-sm tabular-nums ${inputCls} focus:outline-none`}
                    />
                  </div>

                  <div>
                    <label htmlFor="prof-address" className="block text-xs font-bold text-[#0B172C] mb-1.5">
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="prof-phone" className="block text-xs font-bold text-[#0B172C] mb-1.5">
                        Téléphone
                      </label>
                      <input
                        id="prof-phone"
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        className={`w-full h-11 px-3.5 rounded-xl border text-sm tabular-nums ${inputCls} focus:outline-none`}
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-email" className="block text-xs font-bold text-[#0B172C] mb-1.5">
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
                </div>

                {/* Colonne droite : Tarifs par défaut, TVA & Signature */}
                <div className="lg:col-span-5 space-y-5 lg:pl-6 lg:border-l lg:border-[#E6E0D4]">
                  {/* Tarifs de base */}
                  <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-[#FFF1ED] border border-[#FAD8CF]">
                    <div>
                      <label htmlFor="prof-hourly" className="block text-xs font-bold text-[#C84326] mb-1.5">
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
                        className="w-full h-10 px-3 rounded-xl bg-white border border-[#E6E0D4] text-sm font-bold text-[#0B172C] tabular-nums focus:outline-none focus:border-[#0B172C]"
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-travel" className="block text-xs font-bold text-[#C84326] mb-1.5">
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
                        className="w-full h-10 px-3 rounded-xl bg-white border border-[#E6E0D4] text-sm font-bold text-[#0B172C] tabular-nums focus:outline-none focus:border-[#0B172C]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="prof-vat" className="block text-xs font-bold text-[#0B172C] mb-1.5">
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
                        <ChevronDown className="w-4 h-4 text-[#718096] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="prof-deposit" className="block text-xs font-bold text-[#0B172C] mb-1.5">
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
                  <div className="pt-4 border-t border-[#E6E0D4]">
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
                </div>
              </div>

              <div className="mt-6 pt-5 border-t border-[#E6E0D4] flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full lg:w-auto lg:min-w-[260px] h-12 px-7 rounded-2xl bg-[#0B172C] hover:bg-[#142544] disabled:opacity-60 active:scale-[0.985] text-sm font-bold text-white shadow-[0_10px_24px_-10px_rgba(11,23,44,0.45)] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Enregistrer le profil</span>
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Version (block sm:hidden) - Organized Sections */}
          <div className="block sm:hidden space-y-3.5">
            {/* 01. Identité de l'entreprise */}
            <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4 space-y-3 shadow-xs">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#E85D3F]">
                01. Identité de l&apos;entreprise
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#0B172C] mb-1">Nom de l&apos;entreprise</label>
                  <input
                    type="text"
                    required
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-sm font-medium text-[#0B172C]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#0B172C] mb-1">Initiales</label>
                    <input
                      type="text"
                      maxLength={3}
                      value={form.initials}
                      onChange={(e) => setForm({ ...form, initials: e.target.value.toUpperCase() })}
                      className="w-full h-11 px-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-sm font-bold text-center uppercase text-[#0B172C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0B172C] mb-1">SIRET</label>
                    <input
                      type="text"
                      value={form.siret}
                      onChange={(e) => setForm({ ...form, siret: e.target.value })}
                      className="w-full h-11 px-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-sm tabular-nums text-[#0B172C]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 02. Coordonnées */}
            <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4 space-y-3 shadow-xs">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#E85D3F]">
                02. Coordonnées
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#0B172C] mb-1">Adresse professionnelle</label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-sm text-[#0B172C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0B172C] mb-1">Téléphone</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-sm tabular-nums text-[#0B172C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0B172C] mb-1">Email pro</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-sm text-[#0B172C]"
                  />
                </div>
              </div>
            </div>

            {/* 03. Tarifs et conditions */}
            <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4 space-y-3 shadow-xs">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#E85D3F]">
                03. Tarifs et conditions
              </h3>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#0B172C] mb-1">Taux horaire (€/h)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={form.hourlyRate}
                      onChange={(e) => setForm({ ...form, hourlyRate: parseFloat(e.target.value) || 0 })}
                      className="w-full h-11 px-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-sm font-bold tabular-nums text-[#0B172C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0B172C] mb-1">Déplacement (€)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={form.travelFee}
                      onChange={(e) => setForm({ ...form, travelFee: parseFloat(e.target.value) || 0 })}
                      className="w-full h-11 px-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-sm font-bold tabular-nums text-[#0B172C]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#0B172C] mb-1">TVA par défaut</label>
                    <select
                      value={String(form.defaultVat)}
                      onChange={(e) => setForm({ ...form, defaultVat: parseFloat(e.target.value) })}
                      className="w-full h-11 px-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-sm font-medium text-[#0B172C]"
                    >
                      <option value="0">0 % (Franchise)</option>
                      <option value="5.5">5,5 %</option>
                      <option value="10">10 %</option>
                      <option value="20">20 %</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0B172C] mb-1">Acompte (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={form.defaultDeposit}
                      onChange={(e) => setForm({ ...form, defaultDeposit: parseFloat(e.target.value) || 0 })}
                      className="w-full h-11 px-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-sm tabular-nums text-[#0B172C]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 04. Signature et cachet */}
            <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4 space-y-3 shadow-xs">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#E85D3F]">
                04. Signature et cachet
              </h3>
              <SignaturePad
                label=""
                value={form.signatureDataUrl || ''}
                onChange={(url) => setForm({ ...form, signatureDataUrl: url })}
                allowImageImport
                height={120}
                placeholder="Dessinez votre signature ou importez votre cachet"
                helperText="Affichée automatiquement sur vos devis PDF."
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full h-12 rounded-2xl bg-[#0B172C] hover:bg-[#142544] disabled:opacity-60 active:scale-[0.985] text-sm font-bold text-white shadow-[0_10px_24px_-10px_rgba(11,23,44,0.45)] transition-all flex items-center justify-center gap-2 cursor-pointer mt-4"
            >
              {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Enregistrer le profil</span>
            </button>
          </div>
        </form>
      ) : subTab === 'logo' ? (
        <div className="space-y-4">
          <div className={`${cardCls} border rounded-[24px] p-5 sm:p-6 space-y-5`}>
            <div>
              <h3 className="text-base font-extrabold text-[#0B172C] flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-[#E85D3F]" />
                <span>Logo et Filigrane de l&apos;entreprise</span>
              </h3>
              <p className="text-xs text-[#4A5568] mt-1 leading-relaxed">
                Importez votre logo (PNG, JPG, SVG, WebP • max 2 Mo) ou utilisez notre générateur pour un rendu professionnel sur vos documents et un filigrane discret en arrière-plan.
              </p>
            </div>

            {/* Error banner if validation failed */}
            {logoErrorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
                <X className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-bold">Erreur de chargement du logo</p>
                  <p className="mt-0.5">{logoErrorMsg}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setLogoErrorMsg(null)}
                  className="text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Current Logo & Express Logo Creator (side-by-side on desktop) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5 items-stretch">
              {/* Current Logo Preview & Upload */}
              <div className="p-4 lg:p-5 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] space-y-3 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0B172C]">Logo actuel</span>
                  {form.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, logoDataUrl: '' }))}
                      className="text-xs text-rose-600 hover:text-rose-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Supprimer le logo</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl bg-white border border-[#E6E0D4] p-2 flex items-center justify-center overflow-hidden shrink-0">
                    {form.logoDataUrl ? (
                      <img
                        src={form.logoDataUrl}
                        alt="Logo entreprise"
                        className="w-full h-full object-contain p-2"
                      />
                    ) : (
                      <div className="text-center text-[#718096] text-[10px] font-medium">
                        Aucun logo
                      </div>
                    )}
                  </div>
                  <div className="flex-1 space-y-2.5 w-full">
                    <p className="text-xs text-[#4A5568]">
                      Format recommandé : PNG transparent ou SVG vectoriel. Poids maximum autorisé : <strong className="text-[#0B172C]">2 Mo</strong>.
                    </p>
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="h-auto min-h-[44px] py-2.5 px-4 w-full sm:w-auto rounded-xl bg-white hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      {uploadingLogo ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <Upload className="w-4 h-4 text-[#E85D3F] shrink-0" />}
                      <span className="text-center leading-tight">
                        Importer un logo <span className="text-[10px] text-[#718096] font-normal block sm:inline sm:ml-1">(Max 2 Mo)</span>
                      </span>
                    </button>
                  </div>
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </div>

              {/* Instant Logo Creator Tool */}
              <div className="p-4 lg:p-5 rounded-2xl bg-[#FFF1ED] border border-[#FAD8CF] space-y-3.5 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#E85D3F]" />
                    <h4 className="text-xs font-bold text-[#0B172C]">Créateur de logo express</h4>
                  </div>
                  <p className="text-[11px] text-[#4A5568]">
                    Vous n&apos;avez pas de fichier logo ? Créez instantanément un logo vectoriel propre, sans pixelisation ni déformation.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0B172C] mb-1">Initiales / Texte</label>
                      <input
                        type="text"
                        maxLength={3}
                        value={genInitials}
                        onChange={(e) => setGenInitials(e.target.value.toUpperCase())}
                        className="w-full h-10 px-3 rounded-xl border border-[#E6E0D4] text-xs font-bold bg-white text-[#0B172C] uppercase focus:outline-none focus:border-[#0B172C]"
                        placeholder="ZP"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0B172C] mb-1">Forme</label>
                      <select
                        value={genShape}
                        onChange={(e: any) => setGenShape(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E6E0D4] text-xs bg-white text-[#0B172C] font-medium focus:outline-none focus:border-[#0B172C]"
                      >
                        <option value="square">Carré arrondi</option>
                        <option value="circle">Cercle parfait</option>
                        <option value="pill">Pilule</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0B172C] mb-1">Couleur de fond</label>
                      <div className="flex items-center gap-1.5 h-10">
                        {['#0B172C', '#E85D3F', '#1E3A8A', '#047857', '#B45309', '#334155'].map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setGenColor(color)}
                            className={`w-7 h-7 rounded-lg border-2 transition-all cursor-pointer ${
                              genColor === color ? 'border-[#E85D3F] ring-2 ring-[#E85D3F]/30 scale-110' : 'border-white'
                            }`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-xs font-bold shadow-xs"
                      style={{
                        backgroundColor: genColor,
                        borderRadius: genShape === 'circle' ? '9999px' : genShape === 'pill' ? '12px' : '10px',
                      }}
                    >
                      {genInitials || 'ZP'}
                    </div>
                    <span className="text-xs text-[#4A5568] font-medium">Aperçu direct</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyGeneratedLogo}
                    className="h-10 px-4 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-xs font-bold text-white transition-colors cursor-pointer"
                  >
                    Appliquer ce logo
                  </button>
                </div>
              </div>
            </div>

            {/* Watermark Info */}
            <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-xs text-[#4A5568] space-y-1">
              <p className="font-bold text-[#0B172C] flex items-center gap-1.5">
                <span>Filigrane (Watermark) automatique sur PDF</span>
              </p>
              <p className="text-[11px] leading-relaxed">
                Votre logo est intégré en arrière-plan au centre de chaque page de vos devis (aperçu interactif et PDF exporté) avec une faible opacité (6 %), sans gêner la lecture du texte.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveProfile}
                disabled={savingProfile}
                className="w-full lg:w-auto lg:min-w-[260px] h-12 px-7 rounded-2xl bg-[#0B172C] hover:bg-[#142544] disabled:opacity-60 active:scale-[0.985] text-sm font-bold text-white shadow-[0_10px_24px_-10px_rgba(11,23,44,0.45)] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Enregistrer le profil &amp; le logo</span>
              </button>
            </div>
          </div>
        </div>
      ) : subTab === 'rates' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Formulaire Ajout / Édition prestation par défaut */}
          <form
            onSubmit={handleSaveService}
            className={`${cardCls} lg:col-span-5 lg:sticky lg:top-24 border rounded-[24px] p-5 space-y-3.5`}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-extrabold text-[#0B172C]">
                {editingServiceId !== null
                  ? 'Modifier la prestation'
                  : 'Ajouter une prestation par défaut'}
              </p>
              {editingServiceId !== null && (
                <button
                  type="button"
                  onClick={resetServiceForm}
                  className="text-xs text-[#718096] hover:text-[#0B172C] inline-flex items-center gap-1 cursor-pointer"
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
              placeholder="Ex : Pose de radiateur, Forfait dépannage..."
              className={`w-full h-11 px-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none`}
            />

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-5">
                <label className="block text-[11px] text-[#4A5568] mb-1 font-semibold">Unité</label>
                <select
                  value={srvUnit}
                  onChange={(e) => setSrvUnit(e.target.value)}
                  className={`w-full h-11 px-3 rounded-xl border text-xs font-medium ${inputCls} focus:outline-none`}
                >
                  <option value="u">Unité (u)</option>
                  <option value="h">Heure (h)</option>
                  <option value="forfait">Forfait</option>
                  <option value="m²">m²</option>
                  <option value="ml">Mètre linéaire (ml)</option>
                </select>
              </div>
              <div className="col-span-7">
                <label className="block text-[11px] text-[#4A5568] mb-1 font-semibold">Prix unitaire HT (€)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={srvPrice}
                  onChange={(e) => setSrvPrice(e.target.value)}
                  placeholder="65.00"
                  className={`w-full h-11 px-3 rounded-xl border text-sm tabular-nums ${inputCls} focus:outline-none`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingService}
              className="w-full h-11 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] disabled:opacity-50 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)] transition-colors"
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
          <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {defaultServices.length === 0 ? (
              <div className={`${cardCls} md:col-span-2 border rounded-[24px] p-8 text-center text-xs text-[#718096]`}>
                Aucune prestation enregistrée. Ajoutez vos tarifs habituels pour les réutiliser en un clic.
              </div>
            ) : (
              defaultServices.map((s) => (
                <div
                  key={s.id}
                  className={`${cardCls} border rounded-2xl p-4 flex items-center justify-between gap-3`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0B172C] truncate">
                      {s.designation}
                    </p>
                    <p className="text-xs text-[#C84326] font-bold mt-0.5 tabular-nums">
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
                      className="w-10 h-10 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] hover:bg-[#F2EDE4] text-[#0B172C] flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteService(s.id)}
                      aria-label="Supprimer"
                      className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-[#E6E0D4] rounded-[24px] p-5 space-y-1.5">
            <h3 className="text-sm sm:text-base font-extrabold text-[#0B172C]">Modèle de devis (PDF) par défaut</h3>
            <p className="text-xs text-[#4A5568]">
              Visualisez et choisissez ci-dessous le style visuel appliqué automatiquement à la génération de tous vos devis PDF.
            </p>
          </div>

          <div data-tutorial="templates-section" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 lg:gap-4">
            {PDF_TEMPLATES.map((tpl) => {
              const selected = (form.defaultQuoteTemplate || 'classique') === tpl.id;
              return (
                <div
                  key={tpl.id}
                  onClick={() => selectDefaultTemplate(tpl.id)}
                  className={`text-left rounded-[22px] p-4 border transition-all cursor-pointer flex flex-col justify-between space-y-3 relative overflow-hidden ${
                    selected
                      ? 'bg-[#FFF1ED] border-[#E85D3F] ring-2 ring-[#E85D3F]/20 shadow-sm'
                      : 'bg-white hover:border-[#C9C0B1] border-[#E6E0D4]'
                  }`}
                >
                  {/* Miniature Wireframe CSS */}
                  <div className="w-full aspect-[16/9] rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] overflow-hidden relative flex flex-col p-2 space-y-1 pointer-events-none">
                    <div className={`w-full h-4 rounded-sm ${getWireframeHeaderBg(tpl.id)} flex items-center justify-between px-1.5`}>
                      <div className="w-6 h-1 bg-white/80 rounded-[1px]" />
                      <div className="w-4 h-1 bg-white/60 rounded-[1px]" />
                    </div>
                    <div className="flex gap-1">
                      <div className="w-1/2 h-2.5 bg-[#E6E0D4] rounded-[2px]" />
                      <div className="w-1/4 h-2.5 bg-[#E6E0D4] rounded-[2px] ml-auto" />
                    </div>
                    <div className="w-full space-y-0.5 pt-1">
                      <div className="w-full h-1.5 bg-[#E6E0D4] rounded-[1px]" />
                      <div className="w-5/6 h-1.5 bg-[#E6E0D4] rounded-[1px]" />
                    </div>
                    <div className="mt-auto pt-1 flex justify-end">
                      <div className="w-8 h-2 bg-[#E85D3F] rounded-[1px]" />
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F2EDE4] text-[#4A5568]">
                        {tpl.badge}
                      </span>
                      <h4 className="text-sm font-bold text-[#0B172C] mt-1.5">{tpl.name}</h4>
                    </div>
                    {selected && (
                      <span className="w-5 h-5 rounded-full bg-[#E85D3F] text-white flex items-center justify-center shrink-0 text-xs font-bold">
                        ✓
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#E6E0D4]/80">
                    <span className="text-[11px] text-[#718096] truncate mr-2">{tpl.desc}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewingTemplate(tpl.id);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#4A5568]" />
                      <span>Voir un exemple</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modale d'Aperçu du Modèle PDF */}
      {previewingTemplate && (
        <div className="fixed inset-0 z-[70] bg-[#0B172C]/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-2xl bg-white rounded-[28px] border border-[#E6E0D4] shadow-[0_24px_60px_-15px_rgba(11,23,44,0.4)] overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E0D4] bg-[#FAF8F5] shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-[#0B172C]">
                  Aperçu du modèle : {PDF_TEMPLATES.find(t => t.id === previewingTemplate)?.name}
                </h3>
                <p className="text-xs text-[#718096]">Exemple de devis réaliste mis en page avec ce template</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewingTemplate(null)}
                className="w-10 h-10 rounded-full bg-white border border-[#E6E0D4] hover:bg-[#F2EDE4] text-[#4A5568] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F2EDE4]">
              <div className="max-w-xl mx-auto rounded-2xl overflow-hidden bg-white">
                <QuoteA4Sheet
                  quote={{
                    id: 999,
                    number: 'DEV-2026-001',
                    title: 'Prestation de conseil & accompagnement',
                    clientId: 1,
                    status: 'Accepté',
                    vatRate: form.defaultVat || 20,
                    validUntil: '2026-12-31',
                    createdAt: '2026-12-06',
                    totalHT: 780,
                    totalTTC: 936,
                    depositPercent: 30,
                    discountPercent: 0,
                    isSubcontracting: false,
                    includePhotosInPdf: false,
                    lines: [
                      { designation: 'Audit et analyse initiale des besoins', qty: 1, unit: 'forfait', unitPrice: 380 },
                      { designation: 'Accompagnement opérationnel et suivi', qty: 4, unit: 'h', unitPrice: 100 },
                    ],
                    photos: [],
                    clientSignature: '',
                    clientSignedAt: '',
                    quoteTemplate: previewingTemplate,
                  }}
                  profile={form}
                  client={{
                    id: 1,
                    name: 'Madame Dupont',
                    phone: '06 12 34 56 78',
                    email: 'm.dupont@example.com',
                    address: '12 rue de la République, 75001 Paris',
                  }}
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-white border-t border-[#E6E0D4] flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewingTemplate(null)}
                className="px-4 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#4A5568] cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => {
                  selectDefaultTemplate(previewingTemplate);
                  setPreviewingTemplate(null);
                }}
                className="px-6 py-2.5 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-xs font-bold text-white shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)] cursor-pointer transition-all"
              >
                Choisir ce modèle
              </button>
            </div>
          </motion.div>
        </div>
      )}
      {showCancelModal && (
        <div className="fixed inset-0 z-[70] bg-[#0B172C]/70 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md bg-white rounded-[28px] border border-[#E6E0D4] p-6 shadow-2xl space-y-5 text-[#0B172C] max-h-[90vh] overflow-y-auto"
          >
            {cancelStep === 1 ? (
              <div className="space-y-4">
                <div className="space-y-1.5 text-center sm:text-left">
                  <h3 className="text-base font-extrabold text-[#0B172C]">
                    Avant votre départ, dites-nous pourquoi
                  </h3>
                  <p className="text-xs text-[#4A5568]">
                    Quelle est la raison principale de votre résiliation ?
                  </p>
                </div>

                <div className="space-y-2 pt-1">
                  {[
                    "Je n’utilise pas assez Ardictevo",
                    "Le prix est trop élevé",
                    "Il me manque une fonctionnalité",
                    "J’ai rencontré un problème technique",
                    "Je passe à une autre solution",
                    "Je n’ai plus besoin de créer des devis",
                    "Autre",
                  ].map((reason) => (
                    <label
                      key={reason}
                      className={`flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                        cancelReason === reason
                          ? 'bg-[#FFF1ED] border-[#E85D3F] font-semibold text-[#0B172C]'
                          : 'bg-[#FAF8F5] border-[#E6E0D4] hover:bg-[#F2EDE4] text-[#4A5568]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="cancelReason"
                        value={reason}
                        checked={cancelReason === reason}
                        onChange={() => {
                          setCancelReason(reason);
                          setCancelError(null);
                        }}
                        className="mt-0.5 text-[#E85D3F] focus:ring-[#E85D3F]"
                      />
                      <span className="text-xs leading-snug">{reason}</span>
                    </label>
                  ))}
                </div>

                {cancelReason === 'Autre' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#0B172C] mb-1">
                      Précisez votre motif (facultatif)
                    </label>
                    <input
                      type="text"
                      value={cancelOtherText}
                      onChange={(e) => setCancelOtherText(e.target.value)}
                      placeholder="Expliquez-nous en quelques mots..."
                      className="w-full h-10 px-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F5] text-xs text-[#0B172C] focus:outline-none focus:border-[#0B172C]"
                    />
                  </div>
                )}

                <div className="flex items-center gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCancelModal(false);
                      setCancelStep(1);
                      setCancelReason('');
                      setCancelOtherText('');
                      setCancelError(null);
                    }}
                    className="flex-1 h-11 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#4A5568] cursor-pointer transition-colors"
                  >
                    Retour
                  </button>
                  <button
                    type="button"
                    disabled={!cancelReason}
                    onClick={() => {
                      if (cancelReason) {
                        setCancelStep(2);
                        setCancelError(null);
                      }
                    }}
                    className="flex-1 h-11 rounded-xl bg-[#0B172C] hover:bg-[#142544] disabled:opacity-50 text-xs font-bold text-white shadow-md cursor-pointer transition-all"
                  >
                    Continuer
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2 text-center sm:text-left">
                  <h3 className="text-base font-extrabold text-[#0B172C]">
                    Confirmation finale
                  </h3>
                  <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D4] text-xs text-[#4A5568] space-y-1">
                    <p className="font-bold text-[#0B172C]">Motif sélectionné :</p>
                    <p className="italic">
                      &ldquo;{cancelReason === 'Autre' && cancelOtherText ? `Autre : ${cancelOtherText}` : cancelReason}&rdquo;
                    </p>
                  </div>
                  <p className="text-xs text-[#4A5568] leading-relaxed pt-1">
                    Voulez-vous vraiment résilier votre abonnement ? Le renouvellement automatique sera arrêté. Votre accès restera actif jusqu&apos;au <strong className="text-[#0B172C]">{form.trialEndsAt ? new Date(form.trialEndsAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</strong>.
                  </p>
                </div>

                {cancelError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                    {cancelError}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={cancelingSub}
                    onClick={() => {
                      setCancelStep(1);
                      setCancelError(null);
                    }}
                    className="w-full sm:flex-1 h-11 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#4A5568] cursor-pointer transition-colors"
                  >
                    Retour
                  </button>
                  <button
                    type="button"
                    disabled={cancelingSub}
                    onClick={() => {
                      setShowCancelModal(false);
                      setCancelStep(1);
                      setCancelReason('');
                      setCancelOtherText('');
                      setCancelError(null);
                    }}
                    className="w-full sm:flex-1 h-11 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] cursor-pointer transition-colors"
                  >
                    Non, conserver mon abonnement
                  </button>
                </div>

                <button
                  type="button"
                  disabled={cancelingSub}
                  onClick={async () => {
                    setCancelingSub(true);
                    setCancelError(null);
                    try {
                      const finalReason = cancelReason === 'Autre' && cancelOtherText ? `Autre: ${cancelOtherText}` : cancelReason;
                      const res = await api.cancelSubscription({ reason: finalReason, otherReason: cancelOtherText });
                      if (res.profile) {
                        onProfileUpdated(res.profile);
                      }
                      onToast(res.message || 'Résiliation prise en compte.');
                      setShowCancelModal(false);
                      setCancelStep(1);
                      setCancelReason('');
                      setCancelOtherText('');
                    } catch (err: any) {
                      const msg = err?.message || 'Erreur lors de la résiliation de l’abonnement.';
                      setCancelError(msg);
                      onToast(msg, 'error');
                    } finally {
                      setCancelingSub(false);
                    }
                  }}
                  className="w-full h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-md cursor-pointer transition-all flex items-center justify-center gap-2"
                >
                  {cancelingSub && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                  <span>Oui, résilier mon abonnement</span>
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* Espace admin sécurisé pour les motifs de résiliation */}
      {userEmail.toLowerCase() === 'ilannzaga@gmail.com' && (
        <div className={`${cardCls} border rounded-[24px] p-5 sm:p-6 space-y-4 mt-4 sm:mt-8 bg-gradient-to-r from-slate-900 to-slate-800 text-white`}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Espace Admin — Suivi des résiliations
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Consultez en toute sécurité les motifs et commentaires laissés par les clients lors de leur résiliation.
              </p>
            </div>
            <button
              type="button"
              disabled={loadingFeedbacks}
              onClick={fetchAdminFeedbacks}
              className="px-4 py-2.5 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-xs font-bold text-white shadow-md transition-all shrink-0 cursor-pointer flex items-center gap-1.5"
            >
              {loadingFeedbacks ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Consulter les réponses</span>}
            </button>
          </div>

          {showAdminFeedbacks && (
            <div className="pt-3 border-t border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200">
                  {adminFeedbacks.length} réponse(s) enregistrée(s)
                </span>
                <button
                  type="button"
                  onClick={() => setShowAdminFeedbacks(false)}
                  className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Fermer
                </button>
              </div>

              {adminFeedbacks.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-2">Aucun motif de résiliation enregistré pour le moment.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-700 text-slate-400">
                        <th className="pb-2 font-semibold">Date</th>
                        <th className="pb-2 font-semibold">Client</th>
                        <th className="pb-2 font-semibold">Motif</th>
                        <th className="pb-2 font-semibold">Commentaire</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/50">
                      {adminFeedbacks.map((f: any) => (
                        <tr key={f.id} className="hover:bg-slate-800/50">
                          <td className="py-2.5 text-slate-300 tabular-nums whitespace-nowrap">
                            {new Date(f.createdAt).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="py-2.5 text-slate-300 font-medium truncate max-w-[140px]">
                            {f.userEmail}
                          </td>
                          <td className="py-2.5 text-amber-300 font-semibold">{f.reason}</td>
                          <td className="py-2.5 text-slate-300">{f.comment || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Formulaire de contact */}
      <div className={`${cardCls} border rounded-[24px] p-5 sm:p-6 lg:p-8 mt-4 sm:mt-8`}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
          <div className="lg:col-span-4 space-y-2">
            <h3 className="text-base sm:text-lg font-extrabold text-[#0B172C]">
              Besoin d’aide ? Contactez-nous
            </h3>
            <p className="text-xs sm:text-sm text-[#718096] leading-relaxed">
              Une question ou un problème ? Écrivez-nous, nous vous répondrons dès que possible.
            </p>
            <div className="hidden lg:block pt-3">
              <a
                href="mailto:contact@zagdigital.fr"
                className="text-xs font-semibold text-[#E85D3F] hover:underline transition-colors"
              >
                contact@zagdigital.fr
              </a>
            </div>
          </div>

          <form onSubmit={handleContactSubmit} className="lg:col-span-8 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#0B172C] mb-1">Nom</label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Votre nom ou entreprise"
                  className={`w-full h-11 px-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none`}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0B172C] mb-1">Adresse e-mail</label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="votre@email.com"
                  className={`w-full h-11 px-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B172C] mb-1">Objet</label>
              <input
                type="text"
                required
                value={contactSubject}
                onChange={(e) => setContactSubject(e.target.value)}
                placeholder="Ex : Question sur mon abonnement, aide devis..."
                className={`w-full h-11 px-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B172C] mb-1">Votre message</label>
              <textarea
                required
                rows={4}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="Décrivez votre demande en détail..."
                className={`w-full p-3.5 rounded-xl border text-sm ${inputCls} focus:outline-none resize-y`}
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
              <button
                type="submit"
                className="w-full sm:w-auto h-12 px-6 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] active:scale-[0.985] text-sm font-bold text-white shadow-[0_10px_24px_-10px_rgba(232,93,63,0.45)] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Envoyer un message</span>
              </button>
              <a
                href="mailto:contact@zagdigital.fr"
                className="text-xs text-[#718096] hover:text-[#0B172C] underline transition-colors lg:hidden"
              >
                Écrire à contact@zagdigital.fr
              </a>
            </div>

            {contactNotice && (
              <div className="p-3.5 rounded-xl bg-[#FFF1ED] border border-[#FAD8CF] text-xs text-[#0B172C] space-y-1 mt-3">
                <p className="font-bold flex items-center gap-1.5">
                  <span>Application de messagerie ouverte</span>
                </p>
                <p className="text-[11px] text-[#4A5568]">
                  Votre client mail a été sollicité avec votre message prérempli à <strong className="text-[#0B172C]">contact@zagdigital.fr</strong>. Appuyez sur <strong className="text-[#0B172C]">« Envoyer »</strong> dans votre application pour transmettre votre message.
                </p>
                <p className="pt-1">
                  <a
                    href="mailto:contact@zagdigital.fr"
                    className="text-xs text-[#E85D3F] font-bold hover:underline"
                  >
                    Lien de secours : Écrire à contact@zagdigital.fr
                  </a>
                </p>
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Suppression du commentaire de l'utilisateur (si existant) */}
      {userFeedback && (
        <div className={`${cardCls} border rounded-[24px] p-5 sm:p-6 space-y-3 mt-4 sm:mt-8 bg-[#FAF8F5]`}>
          <div className="space-y-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#718096]">
              Votre commentaire enregistré
            </h3>
            <p className="text-sm font-semibold text-[#0B172C]">
              {userFeedback.comment || userFeedback.reason}
            </p>
            <p className="text-[11px] text-[#718096]">
              Motif : {userFeedback.reason}
            </p>
          </div>

          <div className="pt-2">
            {!confirmDeleteComment ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteComment(true)}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 underline cursor-pointer transition-colors"
              >
                Supprimer mon commentaire
              </button>
            ) : (
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-3">
                <p className="text-xs font-bold text-rose-950">
                  La suppression est définitive. Voulez-vous vraiment supprimer votre commentaire ?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deletingComment}
                    onClick={() => setConfirmDeleteComment(false)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-[#E6E0D4] text-xs font-bold text-[#0B172C] hover:bg-[#F2EDE4] cursor-pointer transition-colors"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={deletingComment}
                    onClick={async () => {
                      setDeletingComment(true);
                      try {
                        await api.deleteUserFeedback();
                        setUserFeedback(null);
                        onToast('Votre commentaire a été supprimé avec succès.');
                      } catch (err: any) {
                        onToast(err?.message || 'Erreur lors de la suppression du commentaire.', 'error');
                      } finally {
                        setDeletingComment(false);
                        setConfirmDeleteComment(false);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-xs cursor-pointer transition-colors flex items-center gap-1.5"
                  >
                    {deletingComment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Supprimer</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
