import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Download,
  FileSearch,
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
  CreditCard,
  Send,
  Sparkles,
  Square,
  User as UserIcon,
  Users,
  X,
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
import { InvoicePreviewView } from './components/InvoicePreviewView.tsx';
import { PaymentsTrackingView } from './components/PaymentsTrackingView.tsx';
import { InteractiveTutorialTour } from './components/InteractiveTutorialTour.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { ClientFormModal } from './components/ClientFormModal.tsx';
import { OnboardingTour } from './components/OnboardingTour.tsx';
import { CompanySetupModal } from './components/CompanySetupModal.tsx';
import { SubscriptionPage } from './components/SubscriptionPage.tsx';
import type {
  ArtisanProfile,
  Client,
  DefaultService,
  Invoice,
  InvoiceStatus,
  PaymentRecord,
  Quote,
  QuoteStatus,
} from './types.ts';

type TabId = 'home' | 'quotes' | 'clients' | 'payments' | 'profile';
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

// Paiement temporairement désactivé pour les tests :
// les nouveaux comptes accèdent directement à l'application dès l'inscription.
const PAYMENT_GATE_ENABLED = false;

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
  const initialAuthCallback = useMemo(() => parseAuthCallbackFromUrl(), []);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authCallbackError, setAuthCallbackError] = useState<string>(initialAuthCallback.authError);
  const [dataLoading, setDataLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [showSplash, setShowSplash] = useState<boolean>(() => {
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
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>(() => {
    try {
      const saved = localStorage.getItem('devisy_payments');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('devisy_payments', JSON.stringify(payments));
    } catch {}
  }, [payments]);

  const [quoteSubTab, setQuoteSubTab] = useState<'quotes' | 'invoices'>('quotes');

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [interactiveTourStep, setInteractiveTourStep] = useState<number | null>(null);
  const TOUR_TABS = ['profile', 'profile', 'clients', 'home', 'home'];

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

  const [invoicesSearch, setInvoicesSearch] = useState('');
  const [invoicesStatusFilter, setInvoicesStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [invoicesClientFilter, setInvoicesClientFilter] = useState<string>('all');
  const [previewInvoiceState, setPreviewInvoiceState] = useState<{ invoiceId: number } | null>(null);

  // Mode sélection multiple de devis pour envoi / export groupé
  const [selectMode, setSelectMode] = useState(false);
  const [selectedQuoteIds, setSelectedQuoteIds] = useState<number[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);

  const [clientsSearch, setClientsSearch] = useState('');

  // Modales
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [showTutorialModal, setShowTutorialModal] = useState<boolean>(() => {
    return localStorage.getItem('devisy_onboarding_tour_seen') !== 'true';
  });
  const [bootstrapLoaded, setBootstrapLoaded] = useState(false);
  const [showPaymentSuccessModal, setShowPaymentSuccessModal] = useState(false);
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

      // Ne pas terminer le chargement tant que le retour OAuth Google est en cours de traitement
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
          // Si un code PKCE est présent dans l'URL et non encore échangé automatiquement, on l'échange explicitement
          if (initialAuthCallback.code) {
            try {
              const { data: exchanged } = await supabase.auth.exchangeCodeForSession(
                initialAuthCallback.code,
              );
              if (exchanged?.session?.user) {
                resolveAuthenticatedUser(exchanged.session.user);
                return;
              }
            } catch {
              // Le code a peut-être déjà été échangé par Supabase en parallèle : on revérifie la session ci-dessous
            }
          }

          // Attendre brièvement la finalisation asynchrone de la session OAuth avant de conclure à un échec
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
      setQuotes(data.quotes);
      setInvoices(data.invoices || []);
      setBootstrapLoaded(true);

      // Si l'artisan a déjà configuré son profil ou créé des données sur un autre appareil,
      // on ne réaffiche pas le tutoriel d'accueil sur ce nouvel appareil.
      const hasExistingAccountData =
        Boolean(data.profile.profileConfigured) ||
        Boolean(data.profile.companyName?.trim()) ||
        data.clients.length > 0 ||
        data.quotes.length > 0 ||
        data.invoices.length > 0;
      if (hasExistingAccountData) {
        localStorage.setItem('devisy_onboarding_tour_seen', 'true');
        setShowTutorialModal(false);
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
      setInvoices([]);
      setDefaultServices([]);
      setSelectedQuoteIds([]);
      setSelectMode(false);
      setPreviewQuoteState(null);
      setPreviewInvoiceState(null);
    }
  }, [authUser?.id]);

  // Synchronisation silencieuse multi-appareils au retour sur l'onglet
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

  const isLight = true;

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.body.style.backgroundColor = '#F8FAFC';
    document.body.style.color = '#0F172A';
  }, []);

  const clientMap = useMemo(() => {
    const map = new Map<number, Client>();
    clients.forEach((c) => map.set(c.id, c));
    return map;
  }, [clients]);

  const isSubscribed = useMemo(() => {
    if (!authUser) return false;
    if (!PAYMENT_GATE_ENABLED) return true;
    if (!profile) return false;
    const status = profile.subscriptionStatus;
    if (status === 'active') return true;
    if (status === 'trialing') {
      if (!profile.trialEndsAt) return false;
      return new Date(profile.trialEndsAt).getTime() > Date.now();
    }
    return false;
  }, [authUser, profile]);

  const previewQuote = useMemo(() => {
    if (!previewQuoteState) return null;
    return quotes.find((q) => q.id === previewQuoteState.quoteId) || null;
  }, [previewQuoteState, quotes]);

  const previewInvoice = useMemo(() => {
    if (!previewInvoiceState) return null;
    return invoices.find((i) => i.id === previewInvoiceState.invoiceId) || null;
  }, [previewInvoiceState, invoices]);

  const openQuotePreview = (quoteId: number, justGeneratedByAI = false) => {
    setPreviewQuoteState({ quoteId, justGeneratedByAI });
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const openInvoicePreview = (invoiceId: number) => {
    setPreviewInvoiceState({ invoiceId });
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const filteredAllInvoices = useMemo(() => {
    const qLower = invoicesSearch.trim().toLowerCase();
    return [...(invoices || [])].filter(Boolean)
      .filter((inv) => {
        if (!inv) return false;
        if (invoicesStatusFilter !== 'all' && inv?.status !== invoicesStatusFilter) return false;
        if (invoicesClientFilter !== 'all' && String(inv?.clientId || '') !== invoicesClientFilter) {
          return false;
        }
        if (!qLower) return true;
        const cl = inv?.clientId ? clientMap.get(inv.clientId) : null;
        return (
          (inv?.title || '').toLowerCase().includes(qLower) ||
          (inv?.number || '').toLowerCase().includes(qLower) ||
          (cl?.name || '').toLowerCase().includes(qLower)
        );
      })
      .sort((a, b) => parseQuoteNumberSeq(b?.number) - parseQuoteNumberSeq(a?.number));
  }, [invoices, invoicesSearch, invoicesStatusFilter, invoicesClientFilter, clientMap]);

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

  const filteredHomeQuotes = useMemo(() => {
    const mapFilter: Record<HomeFilter, QuoteStatus | null> = {
      Tous: null,
      Brouillons: 'Brouillon',
      Envoyés: 'Envoyé',
      Acceptés: 'Accepté',
    };
    const target = mapFilter[homeFilter];
    const qLower = homeSearch.trim().toLowerCase();

    return [...(quotes || [])].filter(Boolean)
      .filter((q) => {
        if (!q) return false;
        if (target && q?.status !== target) return false;
        if (!qLower) return true;
        const cl = q?.clientId ? clientMap.get(q.clientId) : null;
        return (
          (cl?.name || '').toLowerCase().includes(qLower) ||
          (q?.title || '').toLowerCase().includes(qLower) ||
          (q?.number || '').toLowerCase().includes(qLower)
        );
      })
      .sort((a, b) => {
        const diff = (b?.createdAt || '').localeCompare(a?.createdAt || '');
        if (diff !== 0) return diff;
        return parseQuoteNumberSeq(b?.number) - parseQuoteNumberSeq(a?.number);
      });
  }, [quotes, homeFilter, homeSearch, clientMap]);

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

  if (authUser && !isSubscribed) {
    return (
      <SubscriptionPage
        user={{ id: authUser.id, email: authUser.email }}
        onSubscribed={(updatedProfile) => {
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

  // Modale de remerciement après paiement Stripe réussi (avant la configuration entreprise)
  if (authUser && isSubscribed && showPaymentSuccessModal) {
    return (
      <div className="min-h-screen bg-[#060A14] text-white flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="bg-[#121A2C] border border-blue-500/40 rounded-[28px] p-6 sm:p-8 max-w-sm w-full text-center shadow-[0_0_50px_rgba(37,99,235,0.3)] space-y-5"
        >
          <div className="w-16 h-16 rounded-2xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center mx-auto shadow-lg shadow-blue-500/20">
            <Sparkles className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-black text-white">Merci et bienvenue sur Devisy !</h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Votre Devisy Pass est désormais actif. Configurez votre entreprise en 30 secondes pour commencer à créer vos devis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowPaymentSuccessModal(false);
              if (profile.companyName.trim()) {
                setShowTutorialModal(true);
              }
            }}
            className="w-full h-12 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.985] text-sm font-bold text-white shadow-lg shadow-[#2563EB]/35 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>
              {profile.companyName.trim() ? 'Commencer le tutoriel' : 'Configurer mon entreprise'}
            </span>
          </button>
        </motion.div>
      </div>
    );
  }

  // Écran obligatoire de configuration d'entreprise si le nom d'entreprise est vide
  if (authUser && isSubscribed && bootstrapLoaded && !profile.companyName.trim()) {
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

  const companyNameStr = profile.companyName || 'Zagaroli Plomberie';
  const companyInitials = companyNameStr
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'ZP';

  return (
    <div className="bg-[#F8FAFC] min-h-screen text-slate-900 selection:bg-slate-200">
      {/* Conteneur Mobile-First centré */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] text-slate-900 relative flex flex-col shadow-sm sm:border-x sm:border-slate-200 pb-28"
      >
        {/* Toasts */}
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-2rem)] max-w-sm pointer-events-none flex flex-col gap-2">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl border shadow-xl text-sm font-medium ${
                  t.type === 'error'
                    ? 'bg-[#1E1420] border-red-500/40 text-red-200'
                    : t.type === 'info'
                    ? 'bg-[#161F30] border-blue-500/40 text-blue-100'
                    : 'bg-[#132420] border-emerald-500/40 text-emerald-100'
                }`}
              >
                {t.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                ) : t.type === 'info' ? (
                  <Info className="w-4 h-4 shrink-0 text-blue-400" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                )}
                <span>{t.message}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Écran Aperçu & Envoi de la facture / du devis OU Navigation principale */}
        {previewInvoice ? (
          <InvoicePreviewView
            invoice={previewInvoice}
            profile={profile}
            client={previewInvoice.clientId ? clientMap.get(previewInvoice.clientId) || null : null}
            clients={clients}
            defaultServices={defaultServices}
            payments={payments}
            onPaymentCreated={(p) => setPayments((prev) => [p, ...prev])}
            onPaymentDeleted={(id) => setPayments((prev) => prev.filter((p) => p.id !== id))}
            onBack={() => setPreviewInvoiceState(null)}
            onInvoiceUpdated={(updated) => {
              setInvoices((prev) => prev.map((inv) => (inv.id === updated.id ? updated : inv)));
            }}
            onInvoiceDeleted={(id) => {
              setInvoices((prev) => prev.filter((inv) => inv.id !== id));
              setPreviewInvoiceState(null);
            }}
            onToast={showToast}
          />
        ) : previewQuote ? (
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
            onQuoteUpdated={(updated) => {
              setQuotes((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
            }}
            onInvoiceCreated={(newInvoice) => {
              setInvoices((prev) => [newInvoice, ...prev]);
              setPreviewQuoteState(null);
              setPreviewInvoiceState({ invoiceId: newInvoice.id });
              showToast(`Facture ${newInvoice.number} créée !`);
            }}
            onToast={showToast}
          />
        ) : (
          <>
            <main className="flex-1 px-4 pt-5 pb-32 overflow-x-hidden">
          {dataLoading ? (
            <div className="py-24 flex flex-col items-center justify-center text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-[#2563EB] mb-3" />
              <p className="text-sm font-medium">Synchronisation de vos devis...</p>
            </div>
          ) : loadError ? (
            <div className="bg-white border border-red-200 rounded-2xl p-6 text-center space-y-3 mt-8 shadow-sm">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
              <p className="text-sm font-bold text-slate-900">{loadError}</p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => loadBootstrap(false)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white cursor-pointer"
                >
                  Réessayer
                </button>
                <button
                  type="button"
                  onClick={() => supabase.auth.signOut()}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Se déconnecter
                </button>
              </div>
            </div>
          ) : activeTab === 'home' ? (
            /* ==================== ÉCRAN ACCUEIL ==================== */
            <div className="space-y-5 px-4 pt-4">
              {/* 1. Header */}
              <motion.header
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    onClick={() => setActiveTab('profile')}
                    title="Mon profil entreprise"
                    className="w-11 h-11 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-sm tracking-wide shrink-0 border border-slate-300 cursor-pointer hover:opacity-95 transition-opacity"
                  >
                    {profile.logoDataUrl ? (
                      <img src={profile.logoDataUrl} alt="Logo" className="w-full h-full object-contain rounded-full" />
                    ) : (
                      companyInitials
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 font-medium leading-tight">Bonjour,</p>
                    <h1 className="text-base font-bold text-orange-500 truncate leading-snug tracking-tight">
                      {profile.companyName || 'Zagaroli Plomberie'}
                    </h1>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInteractiveTourStep(0);
                    setActiveTab('profile');
                  }}
                  className="bg-orange-500 hover:bg-orange-600 text-white rounded-xl px-3 py-2 flex flex-col items-center justify-center shrink-0 shadow-sm transition-all cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 stroke-[2.5]" />
                  <span className="text-[10px] font-semibold mt-0.5">Tutoriel</span>
                </button>
              </motion.header>

              {/* 2. Assistant Voix */}
              <section className="space-y-2">
                <h2 className="text-sm font-bold text-slate-900 tracking-tight">Assistant Voix</h2>
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  type="button"
                  data-tour="step-4"
                  onClick={() => setShowVoiceModal(true)}
                  className="w-full text-left bg-[#0F294A] rounded-2xl p-5 shadow-md relative overflow-hidden flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="absolute right-0 top-0 bottom-0 w-32 bg-gradient-to-l from-orange-500/20 to-transparent pointer-events-none" />
                  <div className="flex items-center gap-4 min-w-0 relative z-10">
                    <div className="w-14 h-14 rounded-full bg-orange-500 flex items-center justify-center shrink-0 shadow-lg relative">
                      <div className="absolute -inset-1 rounded-full border border-orange-400/40 animate-ping pointer-events-none" />
                      <Mic className="w-6 h-6 text-white" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-base font-bold text-white tracking-tight">Nouveau devis</p>
                      <div className="w-8 h-1 bg-orange-500 rounded-full" />
                      <p className="text-xs font-medium text-white/90">Dictée vocale intelligente</p>
                      <p className="text-[11px] text-slate-300 italic truncate">
                        &apos;Remplacement de chauffe-eau chez M. Martin...&apos;
                      </p>
                    </div>
                  </div>
                </motion.button>
              </section>

              {/* 3. Statistiques & Activité */}
              <section className="space-y-2">
                <h2 className="text-sm font-bold text-slate-900 tracking-tight">Statistiques &amp; Activité</h2>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-slate-200 rounded-2xl bg-white p-4 shadow-sm flex flex-col justify-between space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600">En attente</span>
                      <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                    </div>
                    <div className="flex items-end justify-between">
                      <div>
                        <p className="text-xl font-bold text-slate-900 tabular-nums tracking-tight">
                          {formatMoney(stats.pendingTotal, false)}
                        </p>
                      </div>
                      <div className="w-7 h-7 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                        <span className="text-xs font-bold">↗</span>
                      </div>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-2xl bg-white p-4 shadow-sm flex flex-col justify-between space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600">Acceptés ce mois</span>
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    </div>
                    <div className="flex items-end justify-between">
                      <div>
                        <p className="text-xl font-bold text-slate-900 tabular-nums tracking-tight">
                          {formatMoney(stats.acceptedTotal, false)}
                        </p>
                      </div>
                      <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <span className="text-xs font-bold">↘</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 4. Pipeline */}
              <section className="space-y-2.5">
                <h2 className="text-sm font-bold text-slate-900 tracking-tight">Pipeline</h2>
                <div className="flex items-center gap-2">
                  <div className="flex-1 relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={homeSearch}
                      onChange={(e) => setHomeSearch(e.target.value)}
                      placeholder="Rechercher un client ou un devis..."
                      className="w-full h-11 pl-10 pr-4 rounded-full bg-white border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 shadow-sm"
                    />
                  </div>
                  <button
                    type="button"
                    className="w-11 h-11 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 shrink-0 shadow-sm cursor-pointer"
                    title="Filtrer"
                  >
                    <HelpCircle className="w-4 h-4" />
                  </button>
                </div>

                {/* Status Pills */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {(['Tous', 'Brouillons', 'Envoyés', 'Acceptés'] as HomeFilter[]).map((tab) => {
                    const active = homeFilter === tab;
                    const count = tab === 'Tous' ? quotes.length : tab === 'Brouillons' ? quotes.filter(q => q.status === 'Brouillon').length : tab === 'Envoyés' ? quotes.filter(q => q.status === 'Envoyé').length : quotes.filter(q => q.status === 'Accepté').length;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setHomeFilter(tab)}
                        className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                          active
                            ? 'bg-[#0F294A] text-white shadow-sm'
                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span>{tab}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${active ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-600'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 5. Création & Onboarding / Liste des devis */}
              <section data-tutorial="quotes-list" className="space-y-2.5">
                <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                  Création &amp; Onboarding <span className="text-xs font-normal text-slate-500">({filteredHomeQuotes.length})</span>
                </h2>

                {filteredHomeQuotes.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-500 border border-orange-200 flex items-center justify-center shrink-0">
                        <Mic className="w-6 h-6" />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <h3 className="text-sm font-bold text-slate-900">Prêt pour votre premier devis ?</h3>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Dictez simplement votre chantier à voix haute. Notre IA s&apos;occupe de rédiger le devis pour vous.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditorState({ mode: 'create', quote: null })}
                        className="px-4 py-2.5 rounded-full bg-[#0F294A] hover:bg-[#1a3862] text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
                      >
                        Créer manuellement
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowVoiceModal(true)}
                        className="px-4 py-2.5 rounded-full bg-orange-500 hover:bg-orange-600 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
                      >
                        Essayer un exemple
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredHomeQuotes.map((q) => {
                      const cl = q.clientId ? clientMap.get(q.clientId) : null;
                      return (
                        <article
                          key={q.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => openQuotePreview(q.id)}
                          className="bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl p-4 shadow-xs transition-all cursor-pointer flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {cl ? cl.name : 'Client non assigné'}
                            </p>
                            <p className="text-xs text-slate-600 truncate mt-0.5">
                              {q.title || 'Sans titre'}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-1">
                              {formatDateFr(q.createdAt)}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <span className="text-sm font-bold text-slate-900 tabular-nums">
                              {formatMoney(q.totalTTC, true)}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-slate-100 text-slate-700">
                              {q.status}
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : activeTab === 'quotes' ? (
            /* ==================== ÉCRAN DEVIS & FACTURES ==================== */
            <div className="space-y-4 px-4 pt-4">
              <header className="flex items-center justify-between gap-2 mb-2">
                <h1 className="text-[22px] font-extrabold text-slate-900 tracking-tight">Devis &amp; Factures</h1>
                <div className="flex items-center gap-2 shrink-0">
                  {quoteSubTab === 'quotes' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectMode((prev) => !prev);
                        setSelectedQuoteIds([]);
                      }}
                      className={`h-10 px-3 rounded-full text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                        selectMode
                          ? 'bg-orange-500/15 border-orange-500 text-orange-600'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>{selectMode ? 'Annuler' : 'Sélectionner'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditorState({ mode: 'create', quote: null })}
                    className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-full bg-orange-500 hover:bg-orange-600 text-xs font-bold text-white shadow-sm whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Nouveau</span>
                  </button>
                </div>
              </header>

              {/* Sélecteur Devis / Factures */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white border border-slate-200 mb-4 shadow-sm">
                <button
                  type="button"
                  onClick={() => {
                    setQuoteSubTab('quotes');
                    setPreviewInvoiceState(null);
                  }}
                  className={`h-10 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    quoteSubTab === 'quotes'
                      ? 'bg-[#0F294A] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Devis ({quotes.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuoteSubTab('invoices');
                    setSelectMode(false);
                  }}
                  className={`h-10 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    quoteSubTab === 'invoices'
                      ? 'bg-[#0F294A] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Factures ({invoices.length})
                </button>
              </div>

              {quoteSubTab === 'quotes' ? (
                <>
                  {/* Recherche devis */}
                  <div className="relative mb-3.5">
                    <Search className="w-[18px] h-[18px] text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={quotesSearch}
                      onChange={(e) => setQuotesSearch(e.target.value)}
                      placeholder="Rechercher un devis..."
                      className="w-full h-11 pl-11 pr-4 rounded-full bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 shadow-sm"
                    />
                  </div>

                  {/* Filtres déroulants */}
                  <div className="flex items-center gap-2.5 mb-5">
                    <div className="relative flex-1 min-w-0">
                      <select
                        value={quotesStatusFilter}
                        onChange={(e) =>
                          setQuotesStatusFilter(e.target.value as 'all' | QuoteStatus)
                        }
                        className="custom-select w-full h-10 pl-4 pr-9 rounded-full bg-white border border-slate-200 text-[13px] font-medium text-slate-700 focus:outline-none focus:border-slate-900 cursor-pointer truncate shadow-sm"
                      >
                        <option value="all">Tous les statuts</option>
                        <option value="Brouillon">Brouillon</option>
                        <option value="Envoyé">Envoyé</option>
                        <option value="Accepté">Accepté</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>

                    <div className="relative flex-1 min-w-0">
                      <select
                        value={quotesClientFilter}
                        onChange={(e) => setQuotesClientFilter(e.target.value)}
                        className="custom-select w-full h-10 pl-4 pr-9 rounded-full bg-white border border-slate-200 text-[13px] font-medium text-slate-700 focus:outline-none focus:border-slate-900 cursor-pointer truncate shadow-sm"
                      >
                        <option value="all">Tous les clients</option>
                        {clients.map((c) => (
                          <option key={c.id} value={String(c.id)}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Barre de sélection multiple active */}
                  {selectMode && (
                    <div className="mb-4 bg-white border border-orange-500/50 rounded-2xl p-3.5 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-900">
                          {selectedQuoteIds.length} devis sélectionné
                          {selectedQuoteIds.length > 1 ? 's' : ''}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-orange-600 tabular-nums">
                            {formatMoney(selectedQuotesTotalTTC, true)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedQuoteIds.length === filteredAllQuotes.length) {
                                setSelectedQuoteIds([]);
                              } else {
                                setSelectedQuoteIds(filteredAllQuotes.map((q) => q.id));
                              }
                            }}
                            className="text-orange-600 font-semibold hover:underline cursor-pointer"
                          >
                            {selectedQuoteIds.length === filteredAllQuotes.length
                              ? 'Tout décocher'
                              : 'Tout cocher'}
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={selectedQuoteIds.length === 0 || batchBusy}
                          onClick={handleBatchSend}
                          className="h-10 rounded-xl bg-[#0F294A] hover:bg-[#1a3862] disabled:opacity-40 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {batchBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>Marquer Envoyés</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectedQuoteIds.length === 0}
                          onClick={handleBatchExportPdf}
                          className="h-10 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Exporter PDF</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Liste complète des devis */}
                  <section className="space-y-3" aria-label="Liste complète des devis">
                    {filteredAllQuotes.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
                        <p className="text-sm font-semibold text-slate-900">Aucun devis correspondant</p>
                        <p className="text-xs text-slate-500 mt-1">
                          Modifiez vos filtres ou créez un nouveau devis.
                        </p>
                      </div>
                    ) : (
                      filteredAllQuotes.map((q) => {
                        const cl = q.clientId ? clientMap.get(q.clientId) : null;
                        const metaLine = cl ? `${cl.name} • ${q.number}` : q.number;
                        const checked = selectedQuoteIds.includes(q.id);
                        return (
                          <article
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
                                if (selectMode) toggleQuoteSelection(q.id);
                                else openQuotePreview(q.id);
                              }
                            }}
                            className={`rounded-2xl p-4 transition-all cursor-pointer border flex items-start gap-3 shadow-sm ${
                              selectMode && checked
                                ? 'bg-orange-50/60 border-orange-500'
                                : 'bg-white hover:bg-slate-50 border-slate-200'
                            }`}
                          >
                            {selectMode && (
                              <div
                                className={`w-5 h-5 mt-0.5 rounded-md flex items-center justify-center shrink-0 border ${
                                  checked
                                    ? 'bg-orange-500 border-orange-500 text-white'
                                    : 'border-slate-300 bg-white text-transparent'
                                }`}
                              >
                                {checked ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Square className="w-3.5 h-3.5" />}
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-3">
                                <h3 className="text-[15.5px] font-bold text-slate-900 leading-snug truncate">
                                  {q.title || 'Nouveau devis'}
                                </h3>
                                <StatusBadge status={q.status} />
                              </div>
                              <p className="text-[13px] text-slate-500 mt-1.5 truncate">{metaLine}</p>
                              <p className="text-[16px] font-extrabold text-slate-900 mt-2.5 tabular-nums">
                                {formatMoney(q.totalTTC, true)}
                              </p>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </section>
                </>
              ) : (
                <>
                  {/* Recherche factures */}
                  <div className="relative mb-3.5">
                    <Search className="w-[18px] h-[18px] text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={invoicesSearch}
                      onChange={(e) => setInvoicesSearch(e.target.value)}
                      placeholder="Rechercher une facture..."
                      className="w-full h-11 pl-11 pr-4 rounded-full bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 shadow-sm"
                    />
                  </div>

                  {/* Filtres factures */}
                  <div className="flex items-center gap-2.5 mb-5">
                    <div className="relative flex-1 min-w-0">
                      <select
                        value={invoicesStatusFilter}
                        onChange={(e) =>
                          setInvoicesStatusFilter(e.target.value as 'all' | InvoiceStatus)
                        }
                        className="custom-select w-full h-10 pl-4 pr-9 rounded-full bg-white border border-slate-200 text-[13px] font-medium text-slate-700 focus:outline-none focus:border-slate-900 cursor-pointer truncate shadow-sm"
                      >
                        <option value="all">Tous les statuts</option>
                        <option value="Brouillon">Brouillon</option>
                        <option value="Envoyée">Envoyée</option>
                        <option value="Payée">Payée</option>
                        <option value="En retard">En retard</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>

                    <div className="relative flex-1 min-w-0">
                      <select
                        value={invoicesClientFilter}
                        onChange={(e) => setInvoicesClientFilter(e.target.value)}
                        className="custom-select w-full h-10 pl-4 pr-9 rounded-full bg-white border border-slate-200 text-[13px] font-medium text-slate-700 focus:outline-none focus:border-slate-900 cursor-pointer truncate shadow-sm"
                      >
                        <option value="all">Tous les clients</option>
                        {clients.map((c) => (
                          <option key={c.id} value={String(c.id)}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Liste des factures */}
                  <section className="space-y-3" aria-label="Liste complète des factures">
                    {filteredAllInvoices.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
                        <p className="text-sm font-semibold text-slate-900">Aucune facture trouvée</p>
                        <p className="text-xs text-slate-500 mt-1">
                          Convertissez un devis accepté en facture pour commencer.
                        </p>
                      </div>
                    ) : (
                      filteredAllInvoices.map((inv) => {
                        const cl = inv.clientId ? clientMap.get(inv.clientId) : null;
                        const metaLine = cl ? `${cl.name} • ${inv.number}` : inv.number;
                        const stStyle = getInvoiceStatusStyle(inv.status);
                        return (
                          <article
                            key={inv.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => openInvoicePreview(inv.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openInvoicePreview(inv.id);
                              }
                            }}
                            className="bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl p-4 transition-all cursor-pointer shadow-sm"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <h3 className="text-[15.5px] font-bold text-slate-900 leading-snug truncate">
                                {inv.title || 'Facture'}
                              </h3>
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 ${stStyle.pill}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${stStyle.dot}`} />
                                {inv.status}
                              </span>
                            </div>
                            <p className="text-[13px] text-slate-500 mt-1.5 truncate">{metaLine}</p>
                            <p className="text-[16px] font-extrabold text-slate-900 mt-2.5 tabular-nums">
                              {formatMoney(inv.totalTTC, true)}
                            </p>
                          </article>
                        );
                      })
                    )}
                  </section>
                </>
              )}
            </div>
          ) : activeTab === 'clients' ? (
            <div className="space-y-4 px-4 pt-4">
              <header className="flex items-center justify-between gap-3 mb-2">
                <div>
                  <h1 className="text-[22px] font-extrabold text-slate-900 tracking-tight">Clients</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {clients.length} client{clients.length > 1 ? 's' : ''} enregistré
                    {clients.length > 1 ? 's' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  data-tour="step-3"
                  onClick={() => setClientModalState({ open: true, client: null })}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Nouveau client</span>
                </button>
              </header>

              <div className="relative mb-5">
                <Search className="w-[18px] h-[18px] text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={clientsSearch}
                  onChange={(e) => setClientsSearch(e.target.value)}
                  placeholder="Rechercher un client, téléphone, adresse..."
                  className="w-full h-11 pl-11 pr-4 rounded-full bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 shadow-sm"
                />
              </div>

              <section className="space-y-3" aria-label="Liste des clients">
                {filteredClients.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
                    <p className="text-sm font-semibold text-slate-900">Aucun client trouvé</p>
                    <p className="text-xs text-slate-500 mt-1">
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
                        className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-full bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center text-sm font-bold shrink-0">
                              {getClientInitials(c.name)}
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-[15.5px] font-bold text-slate-900 truncate">
                                {c.name}
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                {clientQuotes.length} devis • {formatMoney(totalClient, false)}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setClientModalState({ open: true, client: c })}
                            aria-label={`Modifier ${c.name}`}
                            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        </div>

                        {(c.phone || c.email || c.address) && (
                          <div className="mt-3.5 pt-3 border-t border-slate-100 space-y-1.5 text-[13px] text-slate-600">
                            {c.phone && (
                              <div className="flex items-center gap-2.5">
                                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <a
                                  href={`tel:${c.phone.replace(/\s+/g, '')}`}
                                  className="hover:text-orange-500 font-medium"
                                >
                                  {c.phone}
                                </a>
                              </div>
                            )}
                            {c.email && (
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">{c.email}</span>
                              </div>
                            )}
                            {c.address && (
                              <div className="flex items-start gap-2.5">
                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                <span className="text-slate-500 leading-snug">{c.address}</span>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="mt-3.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setQuotesClientFilter(String(c.id));
                              setQuotesStatusFilter('all');
                              setQuotesSearch('');
                              setActiveTab('quotes');
                            }}
                            className="flex-1 h-9 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 shadow-xs cursor-pointer"
                          >
                            Voir ses devis ({clientQuotes.length})
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditorState({
                                mode: 'create',
                                quote: null,
                                prefillClientId: c.id,
                              })
                            }
                            className="h-9 px-3.5 rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 text-xs font-semibold text-orange-600 whitespace-nowrap cursor-pointer"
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
          ) : activeTab === 'payments' ? (
            <PaymentsTrackingView
              invoices={invoices}
              clients={clients}
              payments={payments}
              profile={profile}
              onPaymentCreated={(p) => setPayments((prev) => [p, ...prev])}
              onPaymentDeleted={(id) => setPayments((prev) => prev.filter((p) => p.id !== id))}
              onToast={showToast}
            />
          ) : (
            <ProfileView
                profile={profile}
                defaultServices={defaultServices}
                userEmail={authUser.email || ''}
                onProfileUpdated={(updated) => setProfile(updated)}
                onServicesUpdated={(updated) => setDefaultServices(updated)}
                onToast={showToast}
              />
          )}
        </main>

        {/* Barre de navigation inférieure (Bottom Navigation Bar) */}
        <nav
          aria-label="Navigation principale"
          className="fixed bottom-3 left-3 right-3 max-w-[calc(28rem-1.5rem)] mx-auto bg-white rounded-2xl shadow-lg border border-slate-100 z-30 px-3 py-2 flex items-center justify-around pointer-events-auto"
        >
          {[
            { id: 'home', label: 'Accueil', Icon: Home },
            { id: 'quotes', label: 'Devis', Icon: FileText },
            { id: 'clients', label: 'Clients', Icon: Users },
            { id: 'payments', label: 'Paiements', Icon: CreditCard },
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
                className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-colors cursor-pointer ${
                  active ? 'text-orange-500 font-bold' : 'text-slate-500 hover:text-slate-900 font-medium'
                }`}
              >
                {active && <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mb-0.5 shrink-0" />}
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-[1.7]'}`} />
                <span className="text-[11px] mt-0.5 tracking-tight">{label}</span>
              </button>
            );
          })}
        </nav>
          </>
        )}

        {/* Modale Dictée Vocale + IA Gemini */}
        {showVoiceModal && (
          <VoiceGeneratorModal
            onClose={() => setShowVoiceModal(false)}
            onManualCreate={() => {
              setShowVoiceModal(false);
              setEditorState({ mode: 'create', quote: null });
            }}
            onQuoteGenerated={({ quote: createdQuote, client: resolvedClient, clientCreated }) => {
              if (!createdQuote) return;
              if (!createdQuote.status) {
                createdQuote.status = 'Brouillon';
              }
              if (resolvedClient) {
                setClients((prev) => {
                  const exists = (prev || []).filter(Boolean).some((c) => c.id === resolvedClient.id);
                  if (exists) {
                    return (prev || []).filter(Boolean).map((c) => (c.id === resolvedClient.id ? resolvedClient : c));
                  }
                  return [resolvedClient, ...(prev || []).filter(Boolean)];
                });
              }
              setQuotes((prev) => [createdQuote, ...(prev || []).filter(Boolean)]);
              setShowVoiceModal(false);
              showToast(
                clientCreated
                  ? `Devis ${createdQuote.number} et client créés par l'IA.`
                  : `Devis ${createdQuote.number} structuré par l'IA.`,
              );
              // Ouvre immédiatement l'écran d'aperçu A4 & d'envoi du devis généré
              openQuotePreview(createdQuote.id, true);
            }}
          />
        )}

        {/* Modale Aperçu & Éditeur de devis */}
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
            onSaved={(saved, keepOpen) => {
              const wasCreate = editorState.mode === 'create';
              setQuotes((prev) => {
                const exists = prev.some((q) => q.id === saved.id);
                if (exists) return prev.map((q) => (q.id === saved.id ? saved : q));
                return [saved, ...prev];
              });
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

        {/* Modale Client */}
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

        {/* Modale Tutoriel / Onboarding Tour */}
        {showTutorialModal && (
          <OnboardingTour
            onComplete={() => {
              localStorage.setItem('devisy_onboarding_tour_seen', 'true');
              setShowTutorialModal(false);
            }}
          />
        )}

        {interactiveTourStep !== null && (
          <InteractiveTutorialTour
            currentStep={interactiveTourStep}
            onStepChange={handleTourStepChange}
            onClose={() => setInteractiveTourStep(null)}
          />
        )}
      </motion.div>
    </div>
  );
}
