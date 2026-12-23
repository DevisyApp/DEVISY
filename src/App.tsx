import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  CreditCard,
  Download,
  FileText,
  HelpCircle,
  Home,
  Info,
  Loader2,
  Mail,
  MapPin,
  Mic,
  Pencil,
  Phone,
  Plus,
  Search,
  Send,
  Sparkles,
  Square,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { supabase } from './lib/supabase.ts';
import { api } from './lib/api.ts';
import {
  formatDateFr,
  formatMoney,
  getClientInitials,
  getInvoiceStatusStyle,
  getStatusStyle,
  parseQuoteNumberSeq,
} from './lib/format.ts';
import { exportQuoteToPdf } from './lib/pdf.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { SplashScreen } from './components/SplashScreen.tsx';
import { OnboardingWelcome } from './components/OnboardingWelcome.tsx';
import { VoiceGeneratorModal } from './components/VoiceGeneratorModal.tsx';
import { QuoteEditorModal } from './components/QuoteEditorModal.tsx';
import { QuotePreviewView } from './components/QuotePreviewView.tsx';
import { InteractiveTutorialTour } from './components/InteractiveTutorialTour.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { ClientFormModal } from './components/ClientFormModal.tsx';
import { CompanySetupModal } from './components/CompanySetupModal.tsx';
import { SubscriptionPage } from './components/SubscriptionPage.tsx';
import { InstallGuideModal } from './components/InstallGuideModal.tsx';
import { QuoteCreationModeModal } from './components/QuoteCreationModeModal.tsx';
import { PublicQuoteSignView } from './components/PublicQuoteSignView.tsx';
import { extractShareToken } from './lib/quoteShare.ts';
import { saveDictatedQuoteAsDraft } from './lib/voiceFlow.ts';
import {
  formatTrialCounterText,
  generateClientRequestId,
  getTrialQuotaState,
  TRIAL_NOTICE_TEXT,
} from './lib/trial.ts';
import type {
  ArtisanProfile,
  Client,
  DefaultService,
  Quote,
  QuoteStatus,
} from './types.ts';

type TabId = 'home' | 'quotes' | 'clients' | 'profile';
type HomeFilter = 'Tous' | 'Brouillons' | 'Envoyés' | 'Acceptés';

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

function StatusBadge({ status }: { status: QuoteStatus }) {
  const style = getStatusStyle(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 ${style.pill}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {status}
    </span>
  );
}

const PAYMENT_GATE_ENABLED = true;

function parseAuthCallbackFromUrl() {
  const searchParams = new URLSearchParams(window.location.search);
  const hashStr = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashStr);

  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const accessToken = hashParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token');
  const rawError =
    searchParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error_description') ||
    hashParams.get('error') ||
    '';

  let decodedError = rawError;
  if (rawError) {
    try {
      decodedError = decodeURIComponent(rawError.replace(/\+/g, ' '));
    } catch {
      decodedError = rawError;
    }
  }

  return {
    code,
    isCallback: Boolean(code || tokenHash || accessToken || refreshToken),
    authError: decodedError.slice(0, 300),
  };
}

function cleanAuthUrlParams() {
  const url = new URL(window.location.href);
  let modified = false;
  for (const key of ['code', 'state', 'error', 'error_code', 'error_description', 'token_hash', 'type']) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      modified = true;
    }
  }
  const hashLower = url.hash.toLowerCase();
  if (
    hashLower.includes('access_token=') ||
    hashLower.includes('refresh_token=') ||
    hashLower.includes('error=') ||
    hashLower.includes('error_description=')
  ) {
    url.hash = '';
    modified = true;
  }
  if (modified) {
    const cleanUrl = url.pathname + (url.search ? url.search : '') + (url.hash ? url.hash : '');
    window.history.replaceState({}, document.title, cleanUrl);
  }
}

export default function App() {
  const shouldReduceMotion = useReducedMotion();
  const [publicSignToken] = useState<string>(() =>
    extractShareToken(window.location.pathname, window.location.search),
  );
  const initialAuthCallback = useMemo(() => parseAuthCallbackFromUrl(), []);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authCallbackError, setAuthCallbackError] = useState<string>(initialAuthCallback.authError);
  const [dataLoading, setDataLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (extractShareToken(window.location.pathname, window.location.search)) return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') === 'success') return false;
    if (initialAuthCallback.isCallback || Boolean(initialAuthCallback.authError)) return false;
    return true;
  });
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(() => {
    if (initialAuthCallback.isCallback || Boolean(initialAuthCallback.authError)) return true;
    return localStorage.getItem('devisy_onboarding_completed') === 'true';
  });

  const [profile, setProfile] = useState<ArtisanProfile>({
    companyName: '',
    initials: '',
    siret: '',
    address: '',
    phone: '',
    email: '',
    defaultVat: 10,
    hourlyRate: 65,
    travelFee: 50,
    defaultDeposit: 30,
    signatureDataUrl: '',
    logoDataUrl: '',
    profileConfigured: false,
    theme: 'dark',
  });
  const [defaultServices, setDefaultServices] = useState<DefaultService[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [showInstallGuideModal, setShowInstallGuideModal] = useState(false);
  const [interactiveTourStep, setInteractiveTourStep] = useState<number | null>(null);
  const TOUR_TABS = ['profile', 'home', 'quotes', 'home'];

  const handleTourStepChange = (newStep: number) => {
    setInteractiveTourStep(newStep);
    const targetTab = TOUR_TABS[newStep] as TabId;
    if (targetTab) {
      setActiveTab(targetTab);
    }
  };

  const [homeSearch, setHomeSearch] = useState('');
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('Tous');

  const [quotesSearch, setQuotesSearch] = useState('');
  const [quotesStatusFilter, setQuotesStatusFilter] = useState<'all' | QuoteStatus>('all');
  const [quotesClientFilter, setQuotesClientFilter] = useState<string>('all');

  const [selectMode, setSelectMode] = useState(false);
  const [selectedQuoteIds, setSelectedQuoteIds] = useState<number[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);

  const [clientsSearch, setClientsSearch] = useState('');
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [showCreationModeModal, setShowCreationModeModal] = useState(false);

  const [bootstrapLoaded, setBootstrapLoaded] = useState(false);
  const [showPaymentSuccessModal, setShowPaymentSuccessModal] = useState(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [subscriptionLimitReachedMode, setSubscriptionLimitReachedMode] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showIosInstructions, setShowIosInstructions] = useState(false);
  const [showIosInstructionsHome, setShowIosInstructionsHome] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);
  const [pendingPaymentSuccess, setPendingPaymentSuccess] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('payment') === 'success';
  });
  const [confirmingPayment, setConfirmingPayment] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('payment') === 'success';
  });
  const paymentConfirmStartedRef = useRef(false);
  const [previewQuoteState, setPreviewQuoteState] = useState<{
    quoteId: number;
    justGeneratedByAI?: boolean;
  } | null>(null);
  const [editorState, setEditorState] = useState<{
    mode: 'create' | 'edit';
    quote: Quote | null;
    prefillClientId?: number | null;
    justGeneratedByAI?: boolean;
  } | null>(null);
  const [clientModalState, setClientModalState] = useState<{
    open: boolean;
    client: Client | null;
  }>({ open: false, client: null });

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  };

  useEffect(() => {
    let active = true;
    let oauthCallbackPending = initialAuthCallback.isCallback;

    const resolveAuthenticatedUser = (user: User) => {
      if (!active) return;
      oauthCallbackPending = false;
      localStorage.setItem('devisy_onboarding_completed', 'true');
      setOnboardingCompleted(true);
      setAuthCallbackError('');
      setAuthUser(user);
      setAuthLoading(false);
      cleanAuthUrlParams();
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      if (session?.user) {
        resolveAuthenticatedUser(session.user);
        return;
      }

      if (event === 'SIGNED_OUT') {
        oauthCallbackPending = false;
        setAuthUser(null);
        setAuthLoading(false);
        return;
      }

      if (event === 'INITIAL_SESSION' && !oauthCallbackPending) {
        setAuthUser(null);
        setAuthLoading(false);
      }
    });

    const hydrateSession = async () => {
      try {
        if (initialAuthCallback.authError) {
          cleanAuthUrlParams();
          if (active) {
            setAuthCallbackError(initialAuthCallback.authError);
            setOnboardingCompleted(true);
            setAuthUser(null);
            setAuthLoading(false);
          }
          return;
        }

        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();

        if (!active) return;

        if (session?.user) {
          resolveAuthenticatedUser(session.user);
          return;
        }

        if (oauthCallbackPending) {
          if (initialAuthCallback.code) {
            try {
              const { data: exchanged } = await supabase.auth.exchangeCodeForSession(
                initialAuthCallback.code,
              );
              if (exchanged?.session?.user) {
                resolveAuthenticatedUser(exchanged.session.user);
                return;
              }
            } catch {}
          }

          for (let attempt = 0; attempt < 8; attempt++) {
            if (!active || !oauthCallbackPending) return;
            await new Promise((resolve) => setTimeout(resolve, 300));
            if (!active || !oauthCallbackPending) return;
            const { data: retryData } = await supabase.auth.getSession();
            if (retryData.session?.user) {
              resolveAuthenticatedUser(retryData.session.user);
              return;
            }
          }

          if (active && oauthCallbackPending) {
            oauthCallbackPending = false;
            cleanAuthUrlParams();
            setAuthCallbackError(
              error?.message || "La connexion Google n'a pas pu être finalisée. Veuillez réessayer.",
            );
            setOnboardingCompleted(true);
            setAuthUser(null);
            setAuthLoading(false);
          }
          return;
        }

        setAuthUser(null);
        setAuthLoading(false);
      } catch (err: any) {
        if (!active) return;
        oauthCallbackPending = false;
        cleanAuthUrlParams();
        if (initialAuthCallback.isCallback) {
          setAuthCallbackError(
            err?.message || "Erreur lors de la récupération de votre session Google. Veuillez réessayer.",
          );
          setOnboardingCompleted(true);
        }
        setAuthUser(null);
        setAuthLoading(false);
      }
    };

    hydrateSession();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [initialAuthCallback]);

  const lastSyncRef = useRef<number>(0);

  const loadBootstrap = async (silent = false) => {
    if (!silent) {
      setDataLoading(true);
      setLoadError('');
    }
    try {
      const data = await api.bootstrap();
      lastSyncRef.current = Date.now();
      setProfile(data.profile);
      setDefaultServices(data.defaultServices);
      setClients(data.clients);
      setQuotes((prevQuotes) => {
        if (silent && prevQuotes.length > 0 && (!data.quotes || data.quotes.length === 0)) {
          return prevQuotes;
        }
        return data.quotes;
      });
      setBootstrapLoaded(true);

      const hasExistingAccountData =
        Boolean(data.profile.profileConfigured) ||
        Boolean(data.profile.companyName?.trim()) ||
        data.clients.length > 0 ||
        data.quotes.length > 0;
      if (hasExistingAccountData) {
        localStorage.setItem('devisy_onboarding_tour_seen', 'true');
      }
    } catch (err: any) {
      if (!silent) {
        setLoadError(err?.message || 'Erreur lors du chargement de vos données.');
      }
    } finally {
      if (!silent) {
        setDataLoading(false);
      }
    }
  };

  useEffect(() => {
    if (authUser?.id) {
      if (!pendingPaymentSuccess && !paymentConfirmStartedRef.current) {
        loadBootstrap();
      }
    } else {
      paymentConfirmStartedRef.current = false;
      setBootstrapLoaded(false);
      setProfile({
        companyName: '',
        initials: '',
        siret: '',
        address: '',
        phone: '',
        email: '',
        defaultVat: 10,
        hourlyRate: 65,
        travelFee: 50,
        defaultDeposit: 30,
        signatureDataUrl: '',
        logoDataUrl: '',
        profileConfigured: false,
        theme: 'dark',
      });
      setClients([]);
      setQuotes([]);
      setDefaultServices([]);
      setSelectedQuoteIds([]);
      setSelectMode(false);
      setPreviewQuoteState(null);
    }
  }, [authUser?.id]);

  useEffect(() => {
    if (!authUser?.id) return;
    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastSyncRef.current > 15_000 &&
        !pendingPaymentSuccess
      ) {
        loadBootstrap(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [authUser?.id, pendingPaymentSuccess]);

  useEffect(() => {
    if (!authUser || !pendingPaymentSuccess || paymentConfirmStartedRef.current) {
      return;
    }
    paymentConfirmStartedRef.current = true;

    const confirmPayment = async () => {
      setConfirmingPayment(true);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (!token) {
          throw new Error('Session expirée. Veuillez vous reconnecter.');
        }

        const res = await fetch('/api/subscription/confirm', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Impossible de confirmer l'abonnement.");
        }

        if (data.profile) {
          setProfile(data.profile);
        }

        const newUrl = window.location.pathname + window.location.hash;
        window.history.replaceState({}, document.title, newUrl);
        await loadBootstrap();
        setShowPaymentSuccessModal(true);
      } catch (err: any) {
        console.error('Payment confirmation error:', err);
        showToast(
          err?.message || "Erreur lors de l'activation de votre abonnement.",
          'error',
        );
        await loadBootstrap();
      } finally {
        setPendingPaymentSuccess(false);
        setConfirmingPayment(false);
      }
    };

    confirmPayment();
  }, [authUser, pendingPaymentSuccess]);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.body.style.backgroundColor = '#FAF8F5';
    document.body.style.color = '#0B172C';
  }, []);

  const clientMap = useMemo(() => {
    const map = new Map<number, Client>();
    clients.forEach((c) => map.set(c.id, c));
    return map;
  }, [clients]);

  const trialQuota = useMemo(
    () => getTrialQuotaState(profile, quotes.length),
    [profile, quotes.length],
  );

  const isSubscribed = useMemo(() => {
    if (!authUser) return false;
    if (!PAYMENT_GATE_ENABLED) return true;
    return trialQuota.isSubscribed;
  }, [authUser, trialQuota.isSubscribed]);

  const openSubscriptionModal = (limitReached = false) => {
    setSubscriptionLimitReachedMode(limitReached);
    setShowSubscriptionModal(true);
  };

  const canCreateNewQuote = () => {
    if (!trialQuota.isSubscribed && trialQuota.limitReached) {
      openSubscriptionModal(true);
      return false;
    }
    return true;
  };

  const syncFreeQuotesUsedAfterCreate = (created: Quote) => {
    setProfile((prev) => {
      if (trialQuota.isSubscribed) return prev;
      const nextUsed =
        typeof created.freeQuotesUsed === 'number'
          ? created.freeQuotesUsed
          : Math.max(0, Number(prev.freeQuotesUsed ?? quotes.length) || 0) + 1;
      return {
        ...prev,
        freeQuotesUsed: nextUsed,
        freeQuotesLimit: created.freeQuotesLimit ?? prev.freeQuotesLimit ?? trialQuota.limit,
      };
    });
  };

  const previewQuote = useMemo(() => {
    if (!previewQuoteState) return null;
    return quotes.find((q) => q.id === previewQuoteState.quoteId) || null;
  }, [previewQuoteState, quotes]);

  const openQuotePreview = (quoteId: number, justGeneratedByAI = false) => {
    setPreviewQuoteState({ quoteId, justGeneratedByAI });
    window.scrollTo({ top: 0, behavior: 'instant' });
  };



  const stats = useMemo(() => {
    let pendingTotal = 0;
    let acceptedTotal = 0;
    ([...(quotes || [])].filter(Boolean)).forEach((q) => {
      if (!q) return;
      const st = q?.status;
      if (st === 'Brouillon' || st === 'Envoyé') {
        pendingTotal += Number(q?.totalTTC) || 0;
      } else if (st === 'Accepté') {
        acceptedTotal += Number(q?.totalTTC) || 0;
      }
    });
    return { pendingTotal, acceptedTotal };
  }, [quotes]);

  const filteredAllQuotes = useMemo(() => {
    const qLower = quotesSearch.trim().toLowerCase();
    return [...(quotes || [])].filter(Boolean)
      .filter((q) => {
        if (!q) return false;
        if (quotesStatusFilter !== 'all' && q?.status !== quotesStatusFilter) return false;
        if (quotesClientFilter !== 'all' && String(q?.clientId || '') !== quotesClientFilter) {
          return false;
        }
        if (!qLower) return true;
        const cl = q?.clientId ? clientMap.get(q.clientId) : null;
        return (
          (q?.title || '').toLowerCase().includes(qLower) ||
          (q?.number || '').toLowerCase().includes(qLower) ||
          (cl?.name || '').toLowerCase().includes(qLower)
        );
      })
      .sort((a, b) => parseQuoteNumberSeq(b?.number) - parseQuoteNumberSeq(a?.number));
  }, [quotes, quotesSearch, quotesStatusFilter, quotesClientFilter, clientMap]);

  const filteredClients = useMemo(() => {
    const qLower = clientsSearch.trim().toLowerCase();
    return (clients || []).filter(Boolean).filter((c) => {
      if (!c) return false;
      if (!qLower) return true;
      return (
        (c?.name || '').toLowerCase().includes(qLower) ||
        (c?.phone || '').toLowerCase().includes(qLower) ||
        (c?.email || '').toLowerCase().includes(qLower) ||
        (c?.address || '').toLowerCase().includes(qLower)
      );
    });
  }, [clients, clientsSearch]);

  const selectedQuotesTotalTTC = useMemo(() => {
    return [...(quotes || [])].filter(Boolean)
      .filter((q) => q && selectedQuoteIds.includes(q.id))
      .reduce((acc, q) => acc + (Number(q?.totalTTC) || 0), 0);
  }, [quotes, selectedQuoteIds]);

  const toggleQuoteSelection = (id: number) => {
    setSelectedQuoteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleBatchSend = async () => {
    if (selectedQuoteIds.length === 0) return;
    setBatchBusy(true);
    try {
      const res = await api.batchUpdateStatus(selectedQuoteIds, 'Envoyé');
      const updatedMap = new Map(res.quotes.map((q) => [q.id, q]));
      setQuotes((prev) => prev.map((q) => updatedMap.get(q.id) || q));
      showToast(
        `${res.quotes.length} devis marqué${res.quotes.length > 1 ? 's' : ''} comme Envoyé.`,
      );
      setSelectedQuoteIds([]);
      setSelectMode(false);
    } catch (err: any) {
      showToast(err?.message || 'Erreur lors de la mise à jour.', 'error');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBatchExportPdf = () => {
    const targets = quotes.filter((q) => selectedQuoteIds.includes(q.id));
    if (targets.length === 0) return;
    targets.forEach((q) => {
      const cl = q.clientId ? clientMap.get(q.clientId) || null : null;
      exportQuoteToPdf(q, profile, cl);
    });
    showToast(`${targets.length} PDF A4 exporté${targets.length > 1 ? 's' : ''}.`);
  };

  const handleDuplicateQuote = async (q: Quote) => {
    if (!canCreateNewQuote()) return;
    try {
      const nextSeq = quotes.length > 0 ? Math.max(...quotes.map((item) => parseQuoteNumberSeq(item.number))) + 1 : 1;
      const newNumber = `DEV-${new Date().getFullYear()}-${String(nextSeq).padStart(3, '0')}`;
      const payload = {
        number: newNumber,
        title: `${q.title} (Copie)`,
        clientId: q.clientId,
        status: 'Brouillon' as QuoteStatus,
        vatRate: q.vatRate,
        validUntil: q.validUntil,
        totalHT: q.totalHT,
        totalTTC: q.totalTTC,
        depositPercent: q.depositPercent,
        discountPercent: q.discountPercent,
        isSubcontracting: q.isSubcontracting,
        includePhotosInPdf: q.includePhotosInPdf,
        lines: q.lines,
        photos: q.photos,
        quoteTemplate: q.quoteTemplate,
        clientRequestId: generateClientRequestId(),
      };
      const created = await api.createQuote(payload);
      setQuotes((prev) => [created, ...prev]);
      syncFreeQuotesUsedAfterCreate(created);
      showToast('Devis dupliqué avec succès.');
      setPreviewQuoteState({ quoteId: created.id });
    } catch (err: any) {
      if (err?.code === 'TRIAL_LIMIT_REACHED') {
        openSubscriptionModal(true);
      }
      showToast(err?.message || 'Erreur lors de la duplication du devis.', 'error');
    }
  };

  const handleDeleteQuote = async (quoteId: number) => {
    if (!window.confirm('Voulez-vous vraiment supprimer ce devis ? Cette action est irréversible.')) {
      return;
    }
    try {
      await api.deleteQuote(quoteId);
      setQuotes((prev) => prev.filter((item) => item.id !== quoteId));
      setPreviewQuoteState(null);
      showToast('Devis supprimé avec succès.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Impossible de supprimer le devis.', 'error');
    }
  };

  if (publicSignToken) {
    return <PublicQuoteSignView token={publicSignToken} />;
  }

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  if (authLoading) {
    return <AuthGate loading={true} />;
  }

  if (!authUser) {
    if (!onboardingCompleted) {
      return (
        <OnboardingWelcome
          onComplete={() => {
            localStorage.setItem('devisy_onboarding_completed', 'true');
            setOnboardingCompleted(true);
          }}
        />
      );
    }
    return <AuthGate loading={false} initialError={authCallbackError} />;
  }

  if (authUser && (dataLoading || confirmingPayment || (!bootstrapLoaded && !loadError))) {
    return <AuthGate loading={true} />;
  }

  if (authUser && showSubscriptionModal) {
    return (
      <SubscriptionPage
        user={{ id: authUser.id, email: authUser.email }}
        limitReached={subscriptionLimitReachedMode || trialQuota.limitReached}
        freeQuotesUsed={trialQuota.used}
        freeQuotesLimit={trialQuota.limit}
        onClose={() => {
          setShowSubscriptionModal(false);
          setSubscriptionLimitReachedMode(false);
        }}
        onSubscribed={(updatedProfile) => {
          setShowSubscriptionModal(false);
          setSubscriptionLimitReachedMode(false);
          if (updatedProfile) {
            setProfile(updatedProfile);
            setBootstrapLoaded(true);
            loadBootstrap(true);
          } else {
            loadBootstrap(false);
          }
        }}
        onToast={showToast}
      />
    );
  }

  if (authUser && isSubscribed && showPaymentSuccessModal) {
    const isAlreadyInstalled =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as any).standalone === true;

    return (
      <div className="min-h-screen bg-[#FAF8F5] text-[#0B172C] flex items-center justify-center p-4 font-sans">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="bg-white border border-[#E6E0D4] rounded-[28px] p-6 sm:p-8 md:p-10 max-w-sm md:max-w-lg w-full text-center shadow-[0_24px_60px_-15px_rgba(11,23,44,0.14)] space-y-5"
        >
          <div className="w-16 h-16 rounded-2xl bg-[#FFF1ED] text-[#E85D3F] border border-[#FAD8CF] flex items-center justify-center mx-auto shadow-xs">
            <Sparkles className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-extrabold text-[#0B172C] tracking-tight">Abonnement activé</h2>
            <p className="text-xs sm:text-sm text-[#4A5568] leading-relaxed">
              Votre espace est prêt. Installez Ardictevo sur votre téléphone pour créer vos devis en un geste en déplacement.
            </p>
          </div>

          {!isAlreadyInstalled && (
            <div className="bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl p-4 text-left space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#FFF1ED] text-[#E85D3F] border border-[#FAD8CF] flex items-center justify-center shrink-0">
                    <Download className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-[#0B172C]">Application mobile</h4>
                    <p className="text-[11px] text-[#718096] truncate">Accès direct sur l&apos;écran d&apos;accueil</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (deferredPrompt) {
                      deferredPrompt.prompt();
                      const { outcome } = await deferredPrompt.userChoice;
                      if (outcome === 'accepted') {
                        setDeferredPrompt(null);
                      }
                    } else {
                      const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
                      if (isIos) {
                        setShowIosInstructions((prev) => !prev);
                      } else {
                        showToast("Menu du navigateur > 'Ajouter à l'écran d'accueil'.", 'info');
                      }
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white font-bold text-xs transition-all shadow-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span>Installer</span>
                </button>
              </div>

              {showIosInstructions ? (
                <div className="p-2.5 bg-white border border-[#E6E0D4] rounded-xl text-xs text-[#4A5568] space-y-1">
                  <p className="font-bold text-[#0B172C]">Sur iPhone (Safari) :</p>
                  <p>1. Appuyez sur Partager <span className="font-semibold">⎋</span>.</p>
                  <p>2. Touchez <span className="font-semibold">&laquo; Sur l&apos;écran d&apos;accueil &raquo;</span> (<span className="font-semibold">➕</span>).</p>
                </div>
              ) : (
                <div className="flex items-center justify-between text-[11px] text-[#718096] pt-1.5 border-t border-[#E6E0D4]">
                  <span>Installation rapide</span>
                  <button
                    type="button"
                    onClick={() => {
                      const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
                      if (isIos) {
                        setShowIosInstructions(true);
                      } else {
                        showToast("Menu du navigateur > 'Ajouter à l'écran d'accueil'.", 'info');
                      }
                    }}
                    className="text-[#E85D3F] font-semibold hover:underline cursor-pointer"
                  >
                    Comment l&apos;installer ?
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setShowPaymentSuccessModal(false);
            }}
            className="w-full h-12 rounded-2xl bg-[#0B172C] hover:bg-[#142544] active:scale-[0.985] text-sm font-bold text-white shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>
              {profile.companyName.trim() ? "Accéder à l'application" : 'Configurer mon entreprise'}
            </span>
          </button>
        </motion.div>
      </div>
    );
  }

  if (authUser && bootstrapLoaded && !profile.companyName.trim()) {
    return (
      <CompanySetupModal
        profile={profile}
        userEmail={authUser.email || ''}
        onCompleted={(updatedProfile) => {
          setProfile(updatedProfile);
          showToast('Entreprise configurée ! Bienvenue sur votre tableau de bord.');
        }}
      />
    );
  }

  return (
    <div className="bg-[#FAF8F5] min-h-screen text-[#0B172C] selection:bg-[#E85D3F]/15 selection:text-[#0B172C]">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.28 }}
        className="max-w-[1440px] mx-auto min-h-screen bg-[#FAF8F5] text-[#0B172C] relative flex flex-col pb-24 md:pb-10"
      >
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-2rem)] max-w-sm md:max-w-md pointer-events-none flex flex-col gap-2">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: -12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.97 }}
                className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl border shadow-[0_16px_36px_-10px_rgba(11,23,44,0.35)] text-sm font-medium ${
                  t.type === 'error'
                    ? 'bg-[#2A1215] border-rose-500/40 text-rose-100'
                    : t.type === 'info'
                    ? 'bg-[#0B172C] border-[#E85D3F]/40 text-white'
                    : 'bg-[#0B172C] border-emerald-500/40 text-emerald-50'
                }`}
              >
                {t.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                ) : t.type === 'info' ? (
                  <Info className="w-4 h-4 shrink-0 text-[#E85D3F]" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                )}
                <span>{t.message}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {previewQuote ? (
          <QuotePreviewView
            quote={previewQuote}
            profile={profile}
            client={previewQuote.clientId ? clientMap.get(previewQuote.clientId) || null : null}
            justGeneratedByAI={previewQuoteState?.justGeneratedByAI}
            onBack={() => setPreviewQuoteState(null)}
            onEdit={() =>
              setEditorState({
                mode: 'edit',
                quote: previewQuote,
                justGeneratedByAI: previewQuoteState?.justGeneratedByAI,
              })
            }
            onDuplicate={handleDuplicateQuote}
            onDelete={handleDeleteQuote}
            onQuoteUpdated={(updated) => {
              setQuotes((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
            }}
            onToast={showToast}
          />
        ) : (
          <>
            {/* Barre de navigation supérieure (Desktop Header) */}
            <header className="hidden md:flex items-center justify-between gap-3 lg:gap-6 px-6 lg:px-10 h-[76px] bg-[#FAF8F5]/95 backdrop-blur-xl border-b border-[#E6E0D4] sticky top-0 z-40">
              <button
                type="button"
                className="flex items-center gap-3 cursor-pointer group shrink-0 bg-transparent border-0 p-0 text-left"
                onClick={() => {
                  setActiveTab('home');
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
              >
                <motion.img
                  src="/assets/aistudio/IMG_3698_9386ef0c.png"
                  alt="Ardictevo"
                  initial={shouldReduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.5, ease: 'easeOut' }}
                  className="w-12 h-12 object-contain select-none group-hover:scale-105 transition-transform"
                />
                <span className="hidden lg:inline-block text-base font-black tracking-[0.14em] text-[#0B172C] whitespace-nowrap">
                  ARDICTEVO
                </span>
              </button>

              <nav
                aria-label="Navigation principale"
                className="flex items-center gap-1 lg:gap-1.5 bg-[#F2EDE4] p-1 rounded-2xl border border-[#E6E0D4]"
              >
                {[
                  { id: 'home', label: 'Accueil', Icon: Home },
                  { id: 'quotes', label: 'Devis', Icon: FileText },
                  { id: 'clients', label: 'Clients', Icon: Users },
                  { id: 'profile', label: 'Mon Profil', Icon: UserIcon },
                ].map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveTab(id as any);
                        if (id !== 'quotes') {
                          setSelectMode(false);
                          setSelectedQuoteIds([]);
                        }
                        window.scrollTo({ top: 0, behavior: 'instant' });
                      }}
                      className={`px-3 lg:px-5 py-2 rounded-xl text-xs lg:text-[13px] font-bold flex items-center gap-1.5 lg:gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#0B172C] text-white shadow-sm'
                          : 'text-[#4A5568] hover:text-[#0B172C] hover:bg-white/70'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (canCreateNewQuote()) {
                      setShowCreationModeModal(true);
                    }
                  }}
                  className="px-4 lg:px-5 py-2.5 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-xs lg:text-[13px] font-bold text-white shadow-[0_8px_20px_-6px_rgba(232,93,63,0.45)] flex items-center gap-2 cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
                  <span>Nouveau devis</span>
                </button>
              </div>
            </header>

            <main className="flex-1 px-4 sm:px-6 lg:px-10 pt-3 sm:pt-7 pb-24 md:pb-8 overflow-x-hidden">
              {dataLoading ? (
                <div className="py-24 flex flex-col items-center justify-center text-[#718096]">
                  <Loader2 className="w-8 h-8 animate-spin text-[#E85D3F] mb-3" />
                  <p className="text-sm font-medium text-[#4A5568]">Synchronisation de vos devis...</p>
                </div>
              ) : loadError ? (
                <div className="max-w-md mx-auto bg-white border border-rose-200 rounded-3xl p-6 text-center space-y-3 mt-8 shadow-sm">
                  <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
                  <p className="text-sm font-bold text-[#0B172C]">{loadError}</p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => loadBootstrap(false)}
                      className="px-4 py-2.5 rounded-xl bg-[#0B172C] hover:bg-[#142544] text-xs font-bold text-white cursor-pointer transition-colors"
                    >
                      Réessayer
                    </button>
                    <button
                      type="button"
                      onClick={() => supabase.auth.signOut()}
                      className="px-4 py-2.5 rounded-xl bg-[#F2EDE4] hover:bg-[#E6E0D4] text-xs font-semibold text-[#0B172C] cursor-pointer transition-colors"
                    >
                      Se déconnecter
                    </button>
                  </div>
                </div>
              ) : activeTab === 'home' ? (
                /* ==================== ÉCRAN ACCUEIL ==================== */
                <div className="max-w-5xl lg:max-w-[1360px] mx-auto space-y-5 sm:space-y-8">
                  {/* En-tête mobile / tablette uniquement */}
                  <div className="text-center space-y-1.5 pb-1 md:hidden flex flex-col items-center">
                    <motion.img
                      src="/assets/aistudio/IMG_3698_9386ef0c.png"
                      alt="Ardictevo"
                      initial={shouldReduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.5, ease: 'easeOut' }}
                      className="w-14 h-14 object-contain select-none mb-1"
                    />
                    <p className="text-xs font-semibold text-[#718096]">
                      Logiciel de devis professionnel pour artisans
                    </p>
                  </div>

                  {/* HERO BANNER & MAIN ACTION */}
                  <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-r from-[#0B172C] via-[#142544] to-[#1E3254] text-white p-6 sm:p-8 lg:p-9 shadow-[0_24px_60px_-15px_rgba(11,23,44,0.35)] border border-[#1E3254]">
                    <div className="absolute right-0 top-0 w-80 h-80 bg-[#E85D3F]/20 rounded-full blur-3xl pointer-events-none" />
                    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="space-y-2 max-w-2xl">
                        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-bold text-amber-300">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Pour tous les pros</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-tight">
                          {profile.companyName ? `Bonjour, ${profile.companyName}` : 'Pilotez vos devis en un instant'}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-normal">
                          Générez vos devis professionnels à la voix ou manuellement, signez sur place et suivez vos projets en temps réel.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (canCreateNewQuote()) {
                              setShowCreationModeModal(true);
                            }
                          }}
                          className="h-13 px-7 rounded-2xl bg-[#E85D3F] hover:bg-[#D24B2E] text-white font-extrabold text-sm shadow-[0_12px_30px_-8px_rgba(232,93,63,0.6)] transition-all flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.98]"
                        >
                          <Plus className="w-5 h-5 stroke-[2.5]" />
                          <span>Nouveau devis</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* COMPTEUR D'ESSAI GRATUIT VISIBLE */}
                  {!trialQuota.isSubscribed && (
                    <div
                      className={`rounded-[24px] p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_8px_24px_-12px_rgba(11,23,44,0.08)] ${
                        trialQuota.limitReached
                          ? 'bg-[#FFF1ED] border-[#E85D3F]/50'
                          : 'bg-white border-[#E6E0D4]'
                      }`}
                    >
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF1ED] border border-[#FAD8CF] text-[#C84326] text-xs font-extrabold tabular-nums">
                              {formatTrialCounterText(trialQuota.used, trialQuota.limit)}
                            </span>
                            {trialQuota.limitReached && (
                              <span className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full">
                                Essai terminé
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#F2EDE4] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              trialQuota.limitReached ? 'bg-rose-500' : 'bg-[#E85D3F]'
                            }`}
                            style={{
                              width: `${Math.min(100, Math.round((trialQuota.used / trialQuota.limit) * 100))}%`,
                            }}
                          />
                        </div>
                        <p className="text-xs text-[#4A5568] leading-relaxed font-medium">
                          {TRIAL_NOTICE_TEXT}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openSubscriptionModal(trialQuota.limitReached)}
                        className="px-4 py-2.5 rounded-xl bg-[#0B172C] hover:bg-[#142544] text-white text-xs font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {trialQuota.limitReached ? 'Choisir un abonnement' : 'Voir les offres Pro'}
                      </button>
                    </div>
                  )}

                  {/* FLAGSHIP VOICE ASSISTANT & PROFILE GRID */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                    {/* Assistant Voix (Flagship Feature) */}
                    <motion.div
                      data-tour="step-1"
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() => {
                        if (canCreateNewQuote()) {
                          setShowCreationModeModal(true);
                        }
                      }}
                      className="md:col-span-7 relative overflow-hidden rounded-[28px] bg-white border border-[#E6E0D4] p-6 sm:p-7 shadow-[0_14px_40px_-12px_rgba(11,23,44,0.1)] hover:border-[#E85D3F]/50 transition-all cursor-pointer group flex flex-col justify-between space-y-4"
                    >
                      <div className="absolute top-0 right-0 w-48 h-48 bg-[#FFF1ED] rounded-full blur-2xl pointer-events-none group-hover:bg-[#E85D3F]/10 transition-colors" />
                      <div className="flex items-start justify-between gap-4 relative z-10">
                        <div className="w-14 h-14 rounded-2xl bg-[#FFF1ED] border border-[#FAD8CF] text-[#E85D3F] flex items-center justify-center shadow-xs group-hover:scale-110 transition-transform">
                          <Mic className="w-7 h-7 stroke-[2.2]" />
                        </div>
                        <span className="px-3 py-1 rounded-full bg-[#FFF1ED] border border-[#FAD8CF] text-[#C84326] text-[11px] font-extrabold uppercase tracking-wider">
                          IA Vocale
                        </span>
                      </div>

                      <div className="space-y-1.5 relative z-10">
                        <h3 className="text-lg sm:text-xl font-extrabold text-[#0B172C] tracking-tight group-hover:text-[#E85D3F] transition-colors">
                          Dictée vocale intelligente
                        </h3>
                        <p className="text-xs sm:text-sm text-[#4A5568] leading-relaxed">
                          Dictez votre projet en déplacement. Notre IA structure instantanément les prestations et totaux.
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#E6E0D4] flex items-center justify-between text-xs font-bold text-[#E85D3F] relative z-10">
                        <span className="italic text-[#718096]">&ldquo;Refonte de site web et design UI pour M. Dupont, 3500 €...&rdquo;</span>
                        <span className="flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                          Commencer ➔
                        </span>
                      </div>
                    </motion.div>

                    {/* Mon Entreprise Profile Card */}
                    <div
                      data-tour="step-0"
                      onClick={() => setActiveTab('profile')}
                      className="md:col-span-5 bg-white border border-[#E6E0D4] hover:border-[#0B172C]/30 rounded-[28px] p-4 sm:p-7 shadow-[0_14px_40px_-12px_rgba(11,23,44,0.1)] transition-all cursor-pointer group flex flex-col justify-between space-y-2.5 sm:space-y-4"
                    >
                      <div className="flex items-center sm:items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] p-1 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                            {profile.logoDataUrl ? (
                              <img src={profile.logoDataUrl} alt="Logo" className="w-full h-full object-contain" />
                            ) : (
                              <span className="text-[#0B172C] font-extrabold text-sm sm:text-base tracking-tight">
                                {(profile.companyName || 'ZP').slice(0, 2).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 sm:hidden">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#718096] block">
                              Mon Entreprise
                            </span>
                            <h3 className="text-sm font-extrabold text-[#0B172C] truncate">
                              {profile.companyName || 'Votre Entreprise'}
                            </h3>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInteractiveTourStep(0);
                          }}
                          className="hidden sm:flex px-3 py-1.5 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] text-xs font-bold items-center gap-1.5 transition-colors"
                        >
                          <span>Tutoriel</span>
                        </button>
                      </div>

                      <div className="hidden sm:block space-y-1">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#718096]">
                          Mon Entreprise
                        </span>
                        <h3 className="text-base sm:text-lg font-extrabold text-[#0B172C] group-hover:text-[#E85D3F] transition-colors truncate">
                          {profile.companyName || 'Votre Entreprise'}
                        </h3>
                        <p className="text-xs text-[#718096] truncate tabular-nums">
                          SIRET : {profile.siret || 'Non renseigné'}
                        </p>
                      </div>

                      <div className="pt-2 sm:pt-3 border-t border-[#E6E0D4] flex items-center justify-between text-xs font-bold text-[#0B172C]">
                        <span className="tabular-nums text-[#C84326] text-[11px] sm:text-xs">{profile.hourlyRate} €/h • TVA {profile.defaultVat}%</span>
                        <span className="text-[#718096] group-hover:text-[#0B172C] transition-colors">Modifier ➔</span>
                      </div>
                    </div>
                  </div>

                  {/* STATISTIQUES & PIPELINE (côte à côte sur grand écran PC, empilés sur mobile/tablette) */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 lg:gap-6 items-stretch">
                    {/* STATISTIQUES & ACTIVITÉ */}
                    <div className="xl:col-span-5 flex flex-col space-y-3">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#718096]">
                        Chiffres &amp; Activité
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
                        {/* En attente */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setQuotesStatusFilter('Envoyé');
                            setActiveTab('quotes');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setQuotesStatusFilter('Envoyé');
                              setActiveTab('quotes');
                            }
                          }}
                          className="bg-white border border-[#E6E0D4] hover:border-[#E85D3F]/40 rounded-[28px] p-5 sm:p-6 shadow-[0_10px_30px_-12px_rgba(11,23,44,0.08)] flex flex-col justify-between gap-4 cursor-pointer transition-all group"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#718096]">Devis en attente</span>
                            <span className="w-2.5 h-2.5 rounded-full bg-[#E85D3F]" />
                          </div>
                          <div className="flex items-end justify-between gap-3">
                            <p className="text-2xl sm:text-3xl font-black text-[#0B172C] tracking-tight tabular-nums">
                              {formatMoney(stats.pendingTotal, false)}
                            </p>
                            <span className="w-10 h-10 rounded-xl bg-[#FFF1ED] group-hover:bg-[#E85D3F] text-[#E85D3F] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                              <ArrowUpRight className="w-5 h-5 stroke-[2.2]" />
                            </span>
                          </div>
                        </div>

                        {/* Acceptés ce mois */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setQuotesStatusFilter('Accepté');
                            setActiveTab('quotes');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setQuotesStatusFilter('Accepté');
                              setActiveTab('quotes');
                            }
                          }}
                          className="bg-white border border-[#E6E0D4] hover:border-emerald-500/40 rounded-[28px] p-5 sm:p-6 shadow-[0_10px_30px_-12px_rgba(11,23,44,0.08)] flex flex-col justify-between gap-4 cursor-pointer transition-all group"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#718096]">Devis acceptés ce mois</span>
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                          </div>
                          <div className="flex items-end justify-between gap-3">
                            <p className="text-2xl sm:text-3xl font-black text-[#0B172C] tracking-tight tabular-nums">
                              {formatMoney(stats.acceptedTotal, false)}
                            </p>
                            <span className="w-10 h-10 rounded-xl bg-emerald-50 group-hover:bg-emerald-600 text-emerald-700 group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                              <ArrowDownRight className="w-5 h-5 stroke-[2.2]" />
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* PIPELINE & RECHERCHE RAPIDE */}
                    <div data-tour="step-3" className="xl:col-span-7 flex flex-col space-y-3">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#718096]">
                        Pipeline de devis ({quotes.length})
                      </h2>
                      <div className="bg-white border border-[#E6E0D4] rounded-[28px] p-5 sm:p-6 shadow-[0_10px_30px_-12px_rgba(11,23,44,0.08)] space-y-4 flex-1 flex flex-col justify-between">
                        <div className="flex items-center gap-3">
                          <div className="relative flex-1">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#718096]" />
                            <input
                              type="text"
                              value={quotesSearch}
                              onChange={(e) => {
                                setQuotesSearch(e.target.value);
                                setActiveTab('quotes');
                              }}
                              placeholder="Rechercher rapidement un client ou un devis..."
                              className="w-full h-12 pl-11 pr-4 bg-[#FAF8F5] border border-[#E6E0D4] rounded-2xl text-sm font-medium text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:ring-2 focus:ring-[#E85D3F]/20 focus:border-[#E85D3F] transition-colors"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2 overflow-x-auto lg:flex-wrap lg:overflow-visible pb-1 lg:pb-0 scrollbar-none">
                          {[
                            { id: 'all', label: 'Tous', count: quotes.length },
                            { id: 'Brouillon', label: 'Brouillons', count: quotes.filter(q => q.status === 'Brouillon').length },
                            { id: 'Envoyé', label: 'Envoyés', count: quotes.filter(q => q.status === 'Envoyé').length },
                            { id: 'Accepté', label: 'Acceptés', count: quotes.filter(q => q.status === 'Accepté').length },
                            { id: 'Refusé', label: 'Refusés', count: quotes.filter(q => q.status === 'Refusé').length },
                            { id: 'Expiré', label: 'Expirés', count: quotes.filter(q => q.status === 'Expiré').length },
                          ].map((filter) => {
                            const active = quotesStatusFilter === filter.id;
                            return (
                              <button
                                key={filter.id}
                                type="button"
                                onClick={() => {
                                  setQuotesStatusFilter(filter.id as any);
                                  setActiveTab('quotes');
                                }}
                                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                                  active
                                    ? 'bg-[#0B172C] text-white shadow-sm'
                                    : 'bg-[#FAF8F5] border border-[#E6E0D4] text-[#4A5568] hover:text-[#0B172C] hover:bg-[#F2EDE4]'
                                }`}
                              >
                                <span>{filter.label}</span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                                    active ? 'bg-white/20 text-white' : 'bg-[#EAE3D7] text-[#4A5568]'
                                  }`}
                                >
                                  {filter.count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : activeTab === 'quotes' ? (
                /* ==================== ÉCRAN DEVIS ==================== */
                <div className="max-w-5xl lg:max-w-[1360px] mx-auto space-y-5">
                  <header className="flex items-center justify-between gap-3">
                    <div>
                      <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#0B172C] tracking-tight">
                        Devis
                      </h1>
                      <p className="text-xs text-[#718096] mt-0.5 tabular-nums">
                        {filteredAllQuotes.length} devis affiché{filteredAllQuotes.length > 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectMode((prev) => !prev);
                          setSelectedQuoteIds([]);
                        }}
                        className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                          selectMode
                            ? 'bg-[#FFF1ED] border-[#E85D3F] text-[#E85D3F]'
                            : 'bg-white border-[#E6E0D4] text-[#0B172C] hover:bg-[#F2EDE4]'
                        }`}
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>{selectMode ? 'Annuler' : 'Sélectionner'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (canCreateNewQuote()) {
                            setShowCreationModeModal(true);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-xs font-bold text-white shadow-[0_6px_16px_-4px_rgba(232,93,63,0.4)] whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                        <span>Nouveau</span>
                      </button>
                    </div>
                  </header>

                  {!trialQuota.isSubscribed && (
                    <div className="bg-white border border-[#E6E0D4] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <span className="font-bold text-[#0B172C] tabular-nums">
                        {formatTrialCounterText(trialQuota.used, trialQuota.limit)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openSubscriptionModal(trialQuota.limitReached)}
                        className="font-bold text-[#E85D3F] hover:underline cursor-pointer"
                      >
                        {trialQuota.limitReached ? 'Passer à Ardictevo Pro ➔' : 'Voir les offres ➔'}
                      </button>
                    </div>
                  )}

                  {/* Search & Filters */}
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div className="relative flex-1 lg:max-w-md">
                      <Search className="w-4 h-4 text-[#718096] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={quotesSearch}
                        onChange={(e) => setQuotesSearch(e.target.value)}
                        placeholder="Rechercher par numéro, titre ou client..."
                        className="w-full h-11 pl-11 pr-4 rounded-2xl bg-white border border-[#E6E0D4] text-sm text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:ring-2 focus:ring-[#E85D3F]/20 focus:border-[#E85D3F] shadow-2xs"
                      />
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
                      {[
                        { id: 'all', label: 'Tous' },
                        { id: 'Brouillon', label: 'Brouillons' },
                        { id: 'Envoyé', label: 'Envoyés' },
                        { id: 'Accepté', label: 'Acceptés' },
                        { id: 'Refusé', label: 'Refusés' },
                        { id: 'Expiré', label: 'Expirés' },
                      ].map((tab) => {
                        const active = quotesStatusFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setQuotesStatusFilter(tab.id as any)}
                            className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[#0B172C] text-white shadow-sm'
                                : 'bg-white border border-[#E6E0D4] text-[#4A5568] hover:text-[#0B172C] hover:bg-[#F2EDE4]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Batch action bar if selectMode */}
                  {selectMode && selectedQuoteIds.length > 0 && (
                    <div className="bg-[#0B172C] text-white p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-lg border border-[#1E3254]">
                      <span className="text-xs font-bold tabular-nums">
                        {selectedQuoteIds.length} sélectionné{selectedQuoteIds.length > 1 ? 's' : ''} ({formatMoney(selectedQuotesTotalTTC, false)})
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={batchBusy}
                          onClick={handleBatchSend}
                          className="px-3.5 py-2 rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Marquer envoyés
                        </button>
                        <button
                          type="button"
                          onClick={handleBatchExportPdf}
                          className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors cursor-pointer"
                        >
                          Exporter PDF
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Quotes List */}
                  <div data-tour="step-2" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 lg:gap-4">
                    {filteredAllQuotes.length === 0 ? (
                      <div className="md:col-span-2 xl:col-span-3 bg-white border border-[#E6E0D4] rounded-3xl p-10 text-center shadow-2xs">
                        <div className="w-12 h-12 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D4] flex items-center justify-center mx-auto mb-3">
                          <FileText className="w-6 h-6 text-[#718096]" />
                        </div>
                        <p className="text-sm font-bold text-[#0B172C]">Aucun devis trouvé</p>
                        <p className="text-xs text-[#718096] mt-1">
                          Créez votre premier devis en cliquant sur &laquo; Nouveau &raquo;.
                        </p>
                      </div>
                    ) : (
                      filteredAllQuotes.map((q) => {
                        const cl = q.clientId ? clientMap.get(q.clientId) || null : null;
                        const isSelected = selectedQuoteIds.includes(q.id);
                        return (
                          <div
                            key={q.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              if (selectMode) {
                                toggleQuoteSelection(q.id);
                              } else {
                                openQuotePreview(q.id);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                if (selectMode) {
                                  toggleQuoteSelection(q.id);
                                } else {
                                  openQuotePreview(q.id);
                                }
                              }
                            }}
                            className={`bg-white border rounded-2xl p-4 sm:p-5 shadow-[0_6px_20px_-14px_rgba(11,23,44,0.08)] transition-all cursor-pointer flex items-center justify-between gap-3.5 ${
                              isSelected
                                ? 'border-[#E85D3F] bg-[#FFF1ED]/50 ring-2 ring-[#E85D3F]/20'
                                : 'border-[#E6E0D4] hover:border-[#0B172C]/30 hover:shadow-[0_12px_28px_-14px_rgba(11,23,44,0.14)]'
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              {selectMode && (
                                <div className="shrink-0">
                                  {isSelected ? (
                                    <CheckSquare className="w-5 h-5 text-[#E85D3F]" />
                                  ) : (
                                    <Square className="w-5 h-5 text-[#C9C0B1]" />
                                  )}
                                </div>
                              )}
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-extrabold text-[#0B172C] font-mono">
                                    {q.number || `DEV-${q.id}`}
                                  </span>
                                  <StatusBadge status={q.status} />
                                </div>
                                <h4 className="text-sm font-bold text-[#0B172C] truncate">
                                  {q.title || 'Devis sans titre'}
                                </h4>
                                <p className="text-xs text-[#718096] truncate">
                                  {cl ? cl.name : 'Client non assigné'} • {formatDateFr(q.createdAt)}
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <p className="text-base font-extrabold text-[#0B172C] tabular-nums">
                                {formatMoney(q.totalTTC, false)}
                              </p>
                              <span className="text-[11px] font-medium text-[#718096]">TTC</span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : activeTab === 'clients' ? (
                <div className="max-w-5xl lg:max-w-[1360px] mx-auto space-y-5">
                  <header className="flex items-center justify-between gap-3">
                    <div>
                      <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#0B172C] tracking-tight">
                        Clients
                      </h1>
                      <p className="text-xs text-[#718096] mt-0.5 tabular-nums">
                        {clients.length} client{clients.length > 1 ? 's' : ''} enregistré
                        {clients.length > 1 ? 's' : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClientModalState({ open: true, client: null })}
                      className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl bg-[#E85D3F] hover:bg-[#D24B2E] text-xs sm:text-sm font-bold text-white shadow-[0_6px_16px_-4px_rgba(232,93,63,0.4)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>Nouveau client</span>
                    </button>
                  </header>

                  <div className="relative lg:max-w-lg">
                    <Search className="w-[18px] h-[18px] text-[#718096] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={clientsSearch}
                      onChange={(e) => setClientsSearch(e.target.value)}
                      placeholder="Rechercher un client, téléphone, adresse..."
                      className="w-full h-11 pl-11 pr-4 rounded-2xl bg-white border border-[#E6E0D4] text-sm text-[#0B172C] placeholder:text-[#718096] focus:outline-none focus:ring-2 focus:ring-[#E85D3F]/20 focus:border-[#E85D3F] shadow-2xs"
                    />
                  </div>

                  <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" aria-label="Liste des clients">
                    {filteredClients.length === 0 ? (
                      <div className="md:col-span-2 xl:col-span-3 bg-white border border-[#E6E0D4] rounded-3xl p-10 text-center shadow-2xs">
                        <p className="text-sm font-bold text-[#0B172C]">Aucun client trouvé</p>
                        <p className="text-xs text-[#718096] mt-1">
                          Ajoutez un client ou dictez son nom lors de la création d&apos;un devis.
                        </p>
                      </div>
                    ) : (
                      filteredClients.map((c) => {
                        const clientQuotes = quotes.filter((q) => q.clientId === c.id);
                        const totalClient = clientQuotes.reduce(
                          (acc, q) => acc + (Number(q.totalTTC) || 0),
                          0,
                        );
                        return (
                          <article
                            key={c.id}
                            className="bg-white border border-[#E6E0D4] hover:border-[#0B172C]/25 rounded-3xl p-5 shadow-[0_6px_20px_-14px_rgba(11,23,44,0.08)] flex flex-col justify-between transition-all"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <div className="w-11 h-11 rounded-2xl bg-[#FFF1ED] border border-[#FAD8CF] text-[#E85D3F] flex items-center justify-center text-sm font-extrabold shrink-0">
                                    {getClientInitials(c.name)}
                                  </div>
                                  <div className="min-w-0">
                                    <h3 className="text-[15.5px] font-bold text-[#0B172C] truncate">
                                      {c.name}
                                    </h3>
                                    <p className="text-xs text-[#718096] mt-0.5 tabular-nums">
                                      {clientQuotes.length} devis • {formatMoney(totalClient, false)}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setClientModalState({ open: true, client: c })}
                                  aria-label={`Modifier ${c.name}`}
                                  className="w-10 h-10 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-[#0B172C] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                              </div>

                              {(c.phone || c.email || c.address) && (
                                <div className="mt-4 pt-3.5 border-t border-[#F2EDE4] space-y-2 text-[13px] text-[#4A5568]">
                                  {c.phone && (
                                    <div className="flex items-center gap-2.5">
                                      <Phone className="w-3.5 h-3.5 text-[#718096] shrink-0" />
                                      <a
                                        href={`tel:${c.phone.replace(/\s+/g, '')}`}
                                        className="hover:text-[#E85D3F] font-medium tabular-nums"
                                      >
                                        {c.phone}
                                      </a>
                                    </div>
                                  )}
                                  {c.email && (
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <Mail className="w-3.5 h-3.5 text-[#718096] shrink-0" />
                                      <span className="truncate">{c.email}</span>
                                    </div>
                                  )}
                                  {c.address && (
                                    <div className="flex items-start gap-2.5">
                                      <MapPin className="w-3.5 h-3.5 text-[#718096] shrink-0 mt-0.5" />
                                      <span className="text-[#4A5568] leading-snug">{c.address}</span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="mt-4 pt-3.5 border-t border-[#F2EDE4] flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setQuotesClientFilter(String(c.id));
                                  setQuotesStatusFilter('all');
                                  setQuotesSearch('');
                                  setActiveTab('quotes');
                                }}
                                className="flex-1 min-h-[40px] rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-[#E6E0D4] text-xs font-bold text-[#0B172C] cursor-pointer transition-colors"
                              >
                                Voir ses devis ({clientQuotes.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (canCreateNewQuote()) {
                                    setEditorState({
                                      mode: 'create',
                                      quote: null,
                                      prefillClientId: c.id,
                                    });
                                  }
                                }}
                                className="min-h-[40px] px-4 rounded-xl bg-[#FFF1ED] hover:bg-[#FAD8CF]/70 border border-[#FAD8CF] text-xs font-bold text-[#C84326] whitespace-nowrap cursor-pointer transition-colors"
                              >
                                + Devis
                              </button>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </section>
                </div>
              ) : (
                <ProfileView
                  profile={profile}
                  defaultServices={defaultServices}
                  userEmail={authUser.email || ''}
                  quotesCount={quotes.length}
                  onProfileUpdated={(updated) => setProfile(updated)}
                  onServicesUpdated={(updated) => setDefaultServices(updated)}
                  onOpenSubscription={() => openSubscriptionModal(trialQuota.limitReached)}
                  onToast={showToast}
                  onTriggerInstall={async () => {
                    if (deferredPrompt) {
                      try {
                        deferredPrompt.prompt();
                        const { outcome } = await deferredPrompt.userChoice;
                        if (outcome === 'accepted') {
                          setDeferredPrompt(null);
                        } else {
                          setShowInstallGuideModal(true);
                        }
                      } catch {
                        setShowInstallGuideModal(true);
                      }
                    } else {
                      setShowInstallGuideModal(true);
                    }
                  }}
                />
              )}
            </main>

            {/* Barre de navigation inférieure (Bottom Navigation Bar - Mobile uniquement) */}
            <nav
              aria-label="Navigation principale"
              className="fixed bottom-3 left-3 right-3 max-w-[calc(28rem-1.5rem)] mx-auto bg-white/95 backdrop-blur-xl rounded-2xl shadow-[0_14px_34px_-10px_rgba(11,23,44,0.18)] border border-[#E6E0D4] z-30 px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around pointer-events-auto md:hidden"
            >
              {[
                { id: 'home', label: 'Accueil', Icon: Home },
                { id: 'quotes', label: 'Devis', Icon: FileText },
                { id: 'clients', label: 'Clients', Icon: Users },
                { id: 'profile', label: 'Mon Profil', Icon: UserIcon },
              ].map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTab(id as any);
                      if (id !== 'quotes') {
                        setSelectMode(false);
                        setSelectedQuoteIds([]);
                      }
                      window.scrollTo({ top: 0, behavior: 'instant' });
                    }}
                    className={`min-h-[44px] min-w-[60px] flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-colors cursor-pointer ${
                      active ? 'text-[#E85D3F] font-bold' : 'text-[#4A5568] hover:text-[#0B172C] font-medium'
                    }`}
                  >
                    {active && <span className="w-1.5 h-1.5 rounded-full bg-[#E85D3F] mb-0.5 shrink-0" />}
                    <Icon className={`w-5 h-5 ${active ? 'stroke-[2.3]' : 'stroke-[1.75]'}`} />
                    <span className="text-[11px] mt-0.5 tracking-tight">{label}</span>
                  </button>
                );
              })}
            </nav>
          </>
        )}

        {showCreationModeModal && (
          <QuoteCreationModeModal
            onClose={() => setShowCreationModeModal(false)}
            onSelectVoice={() => {
              if (canCreateNewQuote()) {
                setShowVoiceModal(true);
              }
            }}
            onSelectDictation={() => {
              if (canCreateNewQuote()) {
                setShowVoiceModal(true);
              }
            }}
            onSelectManual={() => {
              if (canCreateNewQuote()) {
                setEditorState({ mode: 'create', quote: null });
              }
            }}
          />
        )}

        {showVoiceModal && (
          <VoiceGeneratorModal
            onClose={() => setShowVoiceModal(false)}
            onManualCreate={() => {
              setShowVoiceModal(false);
              if (canCreateNewQuote()) {
                setEditorState({ mode: 'create', quote: null });
              }
            }}
            onTrialLimitReached={() => {
              setShowVoiceModal(false);
              openSubscriptionModal(true);
            }}
            onQuoteGenerated={async ({ draftQuote, client: resolvedClient, clientCreated, clientRequestId }) => {
              if (!draftQuote) return;
              if (resolvedClient) {
                setClients((prev) => {
                  const exists = (prev || []).filter(Boolean).some((c) => c.id === resolvedClient.id);
                  if (exists) {
                    return (prev || []).filter(Boolean).map((c) => (c.id === resolvedClient.id ? resolvedClient : c));
                  }
                  return [resolvedClient, ...(prev || []).filter(Boolean)];
                });
              }
              const created = await saveDictatedQuoteAsDraft({
                result: { draftQuote, client: resolvedClient, clientCreated },
                profile,
                clientRequestId,
                createQuote: api.createQuote,
              });
              setQuotes((prev) => {
                const exists = prev.some((q) => q.id === created.id);
                if (exists) return prev.map((q) => (q.id === created.id ? created : q));
                return [created, ...prev];
              });
              syncFreeQuotesUsedAfterCreate(created);
              setShowVoiceModal(false);
              openQuotePreview(created.id, true);
              showToast(
                clientCreated
                  ? `Devis ${created.number} enregistré en brouillon et client associé.`
                  : `Devis ${created.number} enregistré en brouillon.`,
              );
            }}
          />
        )}

        {editorState && (
          <QuoteEditorModal
            mode={editorState.mode}
            quote={editorState.quote}
            prefillClientId={editorState.prefillClientId}
            justGeneratedByAI={editorState.justGeneratedByAI}
            profile={profile}
            clients={clients}
            defaultServices={defaultServices}
            onClose={() => setEditorState(null)}
            onTrialLimitReached={() => {
              setEditorState(null);
              openSubscriptionModal(true);
            }}
            onSaved={(saved, keepOpen) => {
              const wasCreate = editorState.mode === 'create';
              setQuotes((prev) => {
                const exists = prev.some((q) => q.id === saved.id);
                if (exists) return prev.map((q) => (q.id === saved.id ? saved : q));
                return [saved, ...prev];
              });
              if (wasCreate) {
                syncFreeQuotesUsedAfterCreate(saved);
              }
              if (!keepOpen) {
                setEditorState(null);
                if (wasCreate) {
                  openQuotePreview(saved.id, false);
                }
              } else if (editorState.mode === 'edit') {
                setEditorState({ ...editorState, quote: saved });
              }
            }}
            onDeleted={(id) => {
              setQuotes((prev) => prev.filter((q) => q.id !== id));
              setEditorState(null);
              if (previewQuoteState?.quoteId === id) {
                setPreviewQuoteState(null);
              }
            }}
            onToast={showToast}
          />
        )}

        {clientModalState.open && (
          <ClientFormModal
            client={clientModalState.client}
            onClose={() => setClientModalState({ open: false, client: null })}
            onSaved={(saved, isNew) => {
              if (isNew) {
                setClients((prev) => [saved, ...prev]);
              } else {
                setClients((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
              }
              setClientModalState({ open: false, client: null });
            }}
            onDeleted={(id) => {
              setClients((prev) => prev.filter((c) => c.id !== id));
              setQuotes((prev) =>
                prev.map((q) => (q.clientId === id ? { ...q, clientId: null } : q)),
              );
              setClientModalState({ open: false, client: null });
            }}
            onToast={showToast}
          />
        )}

        {interactiveTourStep !== null && (
          <InteractiveTutorialTour
            currentStep={interactiveTourStep}
            onStepChange={handleTourStepChange}
            onClose={() => setInteractiveTourStep(null)}
          />
        )}

        {showInstallGuideModal && (
          <InstallGuideModal
            onClose={() => setShowInstallGuideModal(false)}
            hasDeferredPrompt={Boolean(deferredPrompt)}
            onTriggerPrompt={async () => {
              if (deferredPrompt) {
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') {
                  setDeferredPrompt(null);
                }
              }
            }}
          />
        )}
      </motion.div>
    </div>
  );
}