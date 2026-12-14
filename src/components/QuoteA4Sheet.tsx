import { formatMoneySpaced } from '../lib/format.ts';
import type { ArtisanProfile, Client, Invoice, Quote, QuoteTemplate } from '../types.ts';

interface QuoteA4SheetProps {
  quote: Quote | Invoice;
  profile: ArtisanProfile;
  client: Client | null;
  docType?: 'quote' | 'invoice';
  onSelectTemplate?: (template: QuoteTemplate) => void;
}

function formatDateNumeric(isoDate: string): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate + (isoDate.length === 10 ? 'T12:00:00' : ''));
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatQty(qty: number): string {
  const n = Number(qty) || 0;
  return Number.isInteger(n)
    ? String(n)
    : n.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

function formatUnit(unit?: string): string {
  const u = (unit || '').trim();
  if (!u) return 'u';
  if (u === 'forfait') return 'forf.';
  return u;
}

const TEMPLATE_CONFIGS: Record<
  QuoteTemplate,
  {
    name: string;
    primaryBg: string;
    primaryText: string;
    accentBg: string;
    borderCol: string;
    headerBg: string;
    badgeStyle: string;
  }
> = {
  classique: {
    name: 'Classique Bâtiment',
    primaryBg: 'bg-[#2563EB]',
    primaryText: 'text-[#2563EB]',
    accentBg: 'bg-[#EFF6FF]',
    borderCol: 'border-[#CBD5E1]',
    headerBg: 'bg-[#0F172A]',
    badgeStyle: 'text-[#2563EB] bg-[#EFF6FF] border-[#BFDBFE]',
  },
  moderne: {
    name: 'Moderne Épuré',
    primaryBg: 'bg-slate-900',
    primaryText: 'text-slate-900',
    accentBg: 'bg-slate-100',
    borderCol: 'border-slate-300',
    headerBg: 'bg-slate-900',
    badgeStyle: 'text-slate-900 bg-slate-100 border-slate-300',
  },
  artisanal: {
    name: 'Artisanal Chaleureux',
    primaryBg: 'bg-[#B45309]',
    primaryText: 'text-[#B45309]',
    accentBg: 'bg-[#FFFBEB]',
    borderCol: 'border-[#FDE68A]',
    headerBg: 'bg-[#78350F]',
    badgeStyle: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]',
  },
  industriel: {
    name: 'Industriel / Technique',
    primaryBg: 'bg-[#334155]',
    primaryText: 'text-[#334155]',
    accentBg: 'bg-[#F1F5F9]',
    borderCol: 'border-[#94A3B8]',
    headerBg: 'bg-[#1E293B]',
    badgeStyle: 'text-[#334155] bg-[#F1F5F9] border-[#CBD5E1]',
  },
  compact: {
    name: 'Compact 1 page',
    primaryBg: 'bg-indigo-600',
    primaryText: 'text-indigo-600',
    accentBg: 'bg-indigo-50',
    borderCol: 'border-indigo-200',
    headerBg: 'bg-indigo-950',
    badgeStyle: 'text-indigo-700 bg-indigo-50 border-indigo-200',
  },
  premium: {
    name: 'Premium',
    primaryBg: 'bg-[#312E81]',
    primaryText: 'text-[#312E81]',
    accentBg: 'bg-[#EEF2FF]',
    borderCol: 'border-[#C7D2FE]',
    headerBg: 'bg-[#1E1B4B]',
    badgeStyle: 'text-[#312E81] bg-[#EEF2FF] border-[#C7D2FE]',
  },
  technique: {
    name: 'Bleu Technique',
    primaryBg: 'bg-cyan-700',
    primaryText: 'text-cyan-700',
    accentBg: 'bg-cyan-50',
    borderCol: 'border-cyan-200',
    headerBg: 'bg-cyan-950',
    badgeStyle: 'text-cyan-800 bg-cyan-50 border-cyan-200',
  },
  minimaliste: {
    name: 'Minimaliste Noir & Blanc',
    primaryBg: 'bg-black',
    primaryText: 'text-black',
    accentBg: 'bg-zinc-100',
    borderCol: 'border-zinc-300',
    headerBg: 'bg-zinc-900',
    badgeStyle: 'text-black bg-zinc-100 border-zinc-300',
  },
  corporate: {
    name: 'Corporate',
    primaryBg: 'bg-blue-700',
    primaryText: 'text-blue-700',
    accentBg: 'bg-blue-50',
    borderCol: 'border-blue-200',
    headerBg: 'bg-blue-950',
    badgeStyle: 'text-blue-800 bg-blue-50 border-blue-200',
  },
  neo: {
    name: 'Néo Bâtiment',
    primaryBg: 'bg-orange-500',
    primaryText: 'text-orange-500',
    accentBg: 'bg-orange-50',
    borderCol: 'border-orange-200',
    headerBg: 'bg-[#0F294A]',
    badgeStyle: 'text-orange-600 bg-orange-50 border-orange-200',
  },
};

export function QuoteA4Sheet({ quote, profile, client, docType = 'quote' }: QuoteA4SheetProps) {
  const activeTemplate: QuoteTemplate = quote.quoteTemplate || profile.defaultQuoteTemplate || 'classique';
  const cfg = TEMPLATE_CONFIGS[activeTemplate] || TEMPLATE_CONFIGS.classique;
  const isInvoice = docType === 'invoice';

  const sumHT =
    quote.lines && quote.lines.length > 0
      ? quote.lines.reduce((acc, l) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0)
      : (Number(quote.totalHT) || 0) / (1 - (Number(quote.discountPercent) || 0) / 100);

  const discountPct = Number(quote.discountPercent) || 0;
  const discountAmount = sumHT * (discountPct / 100);
  const netHT = discountPct > 0 ? sumHT - discountAmount : (Number(quote.totalHT) || sumHT);
  const totalTTC = Number(quote.totalTTC) || (quote.isSubcontracting ? netHT : netHT * (1 + (Number(quote.vatRate) || 0) / 100));
  const vatAmount = quote.isSubcontracting ? 0 : Math.max(0, totalTTC - netHT);
  const depositPct = Number(quote.depositPercent) || 0;
  const depositAmount = (totalTTC * depositPct) / 100;
  const remainingAmount = Math.max(0, totalTTC - depositAmount);

  const rows =
    quote.lines && quote.lines.length > 0
      ? quote.lines
      : [
          {
            designation: quote.title || 'Prestation de chantier',
            qty: 1,
            unit: 'forfait',
            unitPrice: netHT,
          },
        ];

  const isCompact = activeTemplate === 'compact';

  return (
    <div
      className={`relative w-full bg-white text-[#0F172A] rounded-xl shadow-[0_14px_40px_rgba(0,0,0,0.45)] border ${cfg.borderCol} overflow-hidden`}
    >
      {profile.logoDataUrl && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 overflow-hidden">
          <img
            src={profile.logoDataUrl}
            alt="Filigrane"
            className="w-96 h-96 object-contain opacity-[0.06] select-none"
          />
        </div>
      )}

      <div className={`relative z-10 ${isCompact ? 'p-3 space-y-2.5' : 'p-4 sm:p-5 space-y-4'}`}>
        {/* En-tête A4 : Entreprise (gauche) / Devis N° + Date + Client (droite) */}
        <div className="grid grid-cols-12 gap-3 items-start">
          {/* Haut gauche : Infos entreprise */}
          <div className="col-span-6 min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              {profile.logoDataUrl ? (
                <div className="w-14 h-9 rounded-md border border-[#E2E8F0] bg-white p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={profile.logoDataUrl}
                    alt={profile.companyName || 'Logo'}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div
                  className={`w-7 h-7 rounded-md ${cfg.primaryBg} text-white flex items-center justify-center text-[10px] font-extrabold shrink-0 shadow-sm`}
                >
                  {(
                    profile.initials ||
                    (profile.companyName || '')
                      .trim()
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('') ||
                    'ME'
                  ).toUpperCase()}
                </div>
              )}
              <p className="text-[12px] sm:text-[13px] font-extrabold text-[#0F172A] leading-tight break-words">
                {profile.companyName || 'Entreprise'}
              </p>
            </div>
            <div className="text-[9.5px] sm:text-[10px] text-[#475569] leading-[1.35] space-y-0.5 break-words">
              {profile.address && <p>{profile.address}</p>}
              {profile.siret && <p>SIRET : {profile.siret}</p>}
              {profile.phone && <p>Tél : {profile.phone}</p>}
              {profile.email && <p className="break-all">{profile.email}</p>}
            </div>
          </div>

          {/* Haut droite : Devis N°, Date et Bloc Client */}
          <div className="col-span-6 min-w-0 flex flex-col items-end">
            <p
              className={`text-[13px] sm:text-[14px] font-extrabold ${cfg.primaryText} tracking-tight text-right leading-tight`}
            >
              {isInvoice ? `Facture N° ${quote.number}` : `Devis N° ${quote.number}`}
            </p>
            <div className="text-[9.5px] text-[#475569] text-right leading-snug mt-0.5 tabular-nums">
              <p>Date : {formatDateNumeric(quote.createdAt)}</p>
              <p>{isInvoice ? `Échéance : ${formatDateNumeric(quote.validUntil)}` : `Valable jusqu'au : ${formatDateNumeric(quote.validUntil)}`}</p>
            </div>

            {isInvoice && quote.status === 'Payée' && (
              <div className="mt-1.5 px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-800 text-[9px] font-bold tracking-wide">
                ACQUITTÉE
              </div>
            )}

            <div className={`w-full mt-2 ${cfg.accentBg} border ${cfg.borderCol} rounded-md p-2 text-left`}>
              <p className={`text-[8px] font-bold tracking-wide ${cfg.primaryText}`}>CLIENT</p>
              <p className="text-[10.5px] font-bold text-[#0F172A] leading-snug mt-0.5 break-words">
                {client?.name || 'Client à préciser'}
              </p>
              {client?.address && (
                <p className="text-[9px] text-[#475569] leading-snug mt-0.5 break-words">
                  {client.address}
                </p>
              )}
              {client?.phone && (
                <p className="text-[9px] text-[#475569] leading-snug">Tél : {client.phone}</p>
              )}
              {client?.email && (
                <p className="text-[9px] text-[#475569] leading-snug break-all">{client.email}</p>
              )}
            </div>
          </div>
        </div>

        {/* Séparateur + Objet du chantier */}
        <div className={`border-t-2 ${activeTemplate === 'artisanal' ? 'border-[#B45309]' : activeTemplate === 'moderne' ? 'border-slate-900' : activeTemplate === 'industriel' ? 'border-[#334155]' : activeTemplate === 'premium' ? 'border-[#312E81]' : 'border-[#2563EB]'} pt-2`}>
          <div className={`${cfg.accentBg} border ${cfg.borderCol} rounded-md px-2.5 py-1.5 flex items-baseline gap-1.5`}>
            <span className={`text-[8.5px] font-bold ${cfg.primaryText} shrink-0`}>OBJET :</span>
            <span className="text-[10.5px] font-bold text-[#0F172A] leading-snug break-words">
              {quote.title || 'Travaux de chantier'}
            </span>
          </div>
        </div>

        {/* Tableau central : Désignation | Qté | Unité | P.U. HT | Total HT */}
        <div className={`border ${cfg.borderCol} rounded-md overflow-hidden`}>
          <table className="w-full table-fixed border-collapse">
            <thead>
              <tr className={`${cfg.headerBg} text-white text-[8.5px] sm:text-[9px] font-bold`}>
                <th className="w-[40%] text-left py-1.5 px-2">Désignation</th>
                <th className="w-[10%] text-center py-1.5 px-1">Qté</th>
                <th className="w-[12%] text-center py-1.5 px-1">Unité</th>
                <th className="w-[19%] text-right py-1.5 px-1.5">P.U. HT</th>
                <th className="w-[19%] text-right py-1.5 px-2">Total HT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-[9px] sm:text-[9.5px]">
              {rows.map((line, idx) => {
                const qty = Number(line.qty) || 0;
                const pu = Number(line.unitPrice) || 0;
                const lineTotal = qty * pu;
                return (
                  <tr key={idx} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                    <td className="py-1.5 px-2 text-[#0F172A] font-medium align-top break-words leading-snug">
                      {line.designation || 'Prestation'}
                    </td>
                    <td className="py-1.5 px-1 text-center text-[#475569] align-top tabular-nums">
                      {formatQty(qty)}
                    </td>
                    <td className="py-1.5 px-1 text-center text-[#475569] align-top">
                      {formatUnit(line.unit)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right text-[#475569] align-top tabular-nums whitespace-nowrap">
                      {formatMoneySpaced(pu)}
                    </td>
                    <td className="py-1.5 px-2 text-right font-bold text-[#0F172A] align-top tabular-nums whitespace-nowrap">
                      {formatMoneySpaced(lineTotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bas du document : Conditions (gauche) + Totaux HT / TVA / TTC (droite) */}
        <div className="grid grid-cols-12 gap-3 items-start pt-0.5">
          <div className="col-span-6 min-w-0 space-y-1">
            <p className="text-[9px] font-bold text-[#0F172A]">Conditions de règlement</p>
            <p className="text-[8.5px] text-[#475569] leading-[1.4]">
              {depositPct > 0
                ? `Devis valable jusqu'au ${formatDateNumeric(quote.validUntil)}. Acompte de ${depositPct}% (${formatMoneySpaced(depositAmount)}) à la signature. Solde payable à réception de facture.`
                : `Devis valable jusqu'au ${formatDateNumeric(quote.validUntil)}. Paiement à réception de facture.`}
            </p>
            {Number(quote.vatRate) === 0 && (
              <p className="text-[8px] italic text-[#475569] leading-[1.35]">
                TVA non applicable, art. 293 B du CGI.
              </p>
            )}
          </div>

          <div className={`col-span-6 min-w-0 border ${cfg.borderCol} rounded-md overflow-hidden bg-white`}>
            <div className="px-2.5 py-1.5 space-y-1 text-[9.5px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#475569]">Sous-total HT</span>
                <span className="font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                  {formatMoneySpaced(sumHT)}
                </span>
              </div>
              {discountPct > 0 && (
                <>
                  <div className="flex items-center justify-between gap-2 text-orange-600 font-medium">
                    <span>Remise ({discountPct}%)</span>
                    <span className="tabular-nums whitespace-nowrap">
                      -{formatMoneySpaced(discountAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#475569]">Total HT après remise</span>
                    <span className="font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                      {formatMoneySpaced(netHT)}
                    </span>
                  </div>
                </>
              )}
              {quote.isSubcontracting ? (
                <div className="text-[7.5px] text-amber-800 italic py-1 leading-snug border-t border-b border-amber-200 bg-amber-50 px-1 my-0.5">
                  Autoliquidation de la TVA – Article 283-2 nonies du CGI (TVA due par le preneur)
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#475569]">TVA ({quote.vatRate}%)</span>
                  <span className="font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                    {formatMoneySpaced(vatAmount)}
                  </span>
                </div>
              )}
            </div>

            <div className={`${cfg.primaryBg} text-white px-2.5 py-2 flex items-center justify-between gap-2`}>
              <span className="text-[10px] font-bold">Total TTC</span>
              <span className="text-[11px] sm:text-[12px] font-extrabold tabular-nums whitespace-nowrap">
                {formatMoneySpaced(totalTTC)}
              </span>
            </div>

            {depositPct > 0 && (
              <div className="px-2.5 py-1.5 space-y-0.5 bg-[#F8FAFC] border-t border-[#E2E8F0] text-[8.5px]">
                <div className={`flex items-center justify-between gap-2 ${cfg.primaryText} font-bold`}>
                  <span>Acompte ({depositPct}%)</span>
                  <span className="tabular-nums whitespace-nowrap">
                    {formatMoneySpaced(depositAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[#64748B]">
                  <span>Solde fin de travaux</span>
                  <span className="tabular-nums whitespace-nowrap">
                    {formatMoneySpaced(remainingAmount)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Signatures côte à côte : L'entreprise (gauche) & Le client (droite) */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          {/* L'entreprise */}
          <div className={`border ${cfg.borderCol} rounded-md overflow-hidden flex flex-col`}>
            <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-2 py-1">
              <p className="text-[8.5px] font-bold text-[#0F172A] truncate">
                L&apos;entreprise — {profile.companyName}
              </p>
            </div>
            <div className="h-16 p-1.5 flex items-center justify-center bg-white">
              {profile.signatureDataUrl ? (
                <img
                  src={profile.signatureDataUrl}
                  alt="Signature entreprise"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-[8px] italic text-slate-400 text-center">
                  Cachet / signature entreprise
                </span>
              )}
            </div>
          </div>

          {/* Le client */}
          <div className={`border ${cfg.borderCol} rounded-md overflow-hidden flex flex-col`}>
            <div className={`${cfg.accentBg} border-b ${cfg.borderCol} px-2 py-1`}>
              <p className="text-[8.5px] font-bold text-[#0F172A]">Le client</p>
            </div>
            <div className="h-16 p-1.5 flex flex-col bg-white">
              <p className="text-[7.5px] text-[#475569] leading-tight">
                {quote.clientSignature && quote.clientSignedAt
                  ? `Bon pour accord — Signé le ${formatDateNumeric(quote.clientSignedAt)}`
                  : 'Bon pour accord — Date et signature :'}
              </p>
              <div className="flex-1 flex items-center justify-center overflow-hidden pt-0.5">
                {quote.clientSignature && (
                  <img
                    src={quote.clientSignature}
                    alt="Signature client"
                    className="max-h-full max-w-full object-contain"
                  />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Photos du chantier (si incluses) */}
        {quote.includePhotosInPdf && quote.photos && quote.photos.length > 0 && (
          <div className="pt-1 border-t border-[#E2E8F0]">
            <p className="text-[9px] font-bold text-[#0F172A] mb-1.5">
              Photos du chantier ({quote.photos.length})
            </p>
            <div className="grid grid-cols-2 gap-2">
              {quote.photos.map((ph, idx) => (
                <div
                  key={idx}
                  className={`rounded border ${cfg.borderCol} overflow-hidden aspect-[4/3] bg-slate-50`}
                >
                  <img
                    src={ph.dataUrl}
                    alt={ph.name || `Photo chantier ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pied de page discret */}
        <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-[7.5px] text-slate-400">
          <span className="truncate">
            {profile.companyName}
            {profile.siret ? ` — SIRET ${profile.siret}` : ''}
          </span>
          <span className="shrink-0 ml-2">Page 1 / 1</span>
        </div>
      </div>
    </div>
  );
}
