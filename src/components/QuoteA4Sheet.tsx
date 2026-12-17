import { formatMoneySpaced } from '../lib/format.ts';
import type { ArtisanProfile, Client, Quote, QuoteTemplate } from '../types.ts';

interface QuoteA4SheetProps {
  quote: Quote;
  profile: ArtisanProfile;
  client: Client | null;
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

export function QuoteA4Sheet({ quote, profile, client }: QuoteA4SheetProps) {
  const activeTemplate: QuoteTemplate = quote.quoteTemplate || profile.defaultQuoteTemplate || 'classique';
  const cfg = TEMPLATE_CONFIGS[activeTemplate] || TEMPLATE_CONFIGS.classique;

  const sumHT =
    quote.lines && quote.lines.length > 0
      ? quote.lines.reduce((acc: number, l: any) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0)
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
            designation: quote.title || 'Prestation de service',
            qty: 1,
            unit: 'forfait',
            unitPrice: netHT,
          },
        ];

  const isCompact = activeTemplate === 'compact';

  return (
    <div
      className={`relative w-full bg-white text-[#0F172A] rounded-2xl shadow-[0_20px_50px_-15px_rgba(11,23,44,0.16)] border ${cfg.borderCol} overflow-hidden`}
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
        {/* En-tête A4 : Rendu distinct selon le modèle choisi */}
        {activeTemplate === 'minimaliste' ? (
          /* --- MINIMALISTE LAYOUT --- */
          <div className="space-y-4">
            <div className="flex items-start justify-between border-b border-neutral-300 pb-3">
              <div className="space-y-0.5">
                <p className="text-[13px] font-bold text-neutral-900">{profile.companyName || 'Entreprise'}</p>
                <p className="text-[9px] text-neutral-500">{profile.address} {profile.siret ? `• SIRET ${profile.siret}` : ''}</p>
              </div>
              <div className="text-right">
                <p className="text-[13px] font-mono font-bold text-neutral-900">DEVIS {quote.number}</p>
                <p className="text-[9px] text-neutral-500 font-mono">Date : {formatDateNumeric(quote.createdAt)}</p>
              </div>
            </div>

            <div className="flex justify-between items-start pt-1">
              <div className="text-[9.5px] text-neutral-600">
                <span className="text-[8px] font-bold tracking-widest text-neutral-400 block mb-0.5 uppercase">Client</span>
                <p className="font-bold text-neutral-900">{client?.name || 'Client à préciser'}</p>
                {client?.address && <p>{client.address}</p>}
              </div>
              <div className="text-right text-[9.5px] text-neutral-500 font-mono">
                <p>Valide jusqu&apos;au : {formatDateNumeric(quote.validUntil)}</p>
              </div>
            </div>
          </div>
        ) : activeTemplate === 'moderne' ? (
          /* --- MODERNE LAYOUT --- */
          <div className="space-y-3.5">
            <div className="bg-slate-900 text-white rounded-xl p-3.5 flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-orange-500 text-white font-extrabold flex items-center justify-center text-xs">
                  {profile.initials || 'ZP'}
                </div>
                <div>
                  <p className="text-xs font-extrabold">{profile.companyName || 'Entreprise'}</p>
                  <p className="text-[9px] text-slate-300">{profile.siret ? `SIRET : ${profile.siret}` : ''}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-mono font-bold text-amber-400">N° {quote.number}</p>
                <p className="text-[9px] text-slate-300">{formatDateNumeric(quote.createdAt)}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">Émetteur</span>
                <p className="text-[9.5px] text-slate-700">{profile.address || 'Adresse pro'}</p>
                <p className="text-[9.5px] text-slate-700">{profile.phone} • {profile.email}</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">Client</span>
                <p className="text-[10px] font-bold text-slate-900">{client?.name || 'Client à préciser'}</p>
                <p className="text-[9px] text-slate-600">{client?.address} {client?.phone ? `• ${client.phone}` : ''}</p>
              </div>
            </div>
          </div>
        ) : activeTemplate === 'premium' ? (
          /* --- PREMIUM / ÉLÉGANT LAYOUT --- */
          <div className="space-y-3.5 border-2 border-indigo-950/20 bg-indigo-50/20 rounded-2xl p-4">
            <div className="flex items-start justify-between border-b border-indigo-950/10 pb-3">
              <div className="space-y-1">
                <div className="inline-block px-2.5 py-0.5 rounded bg-indigo-950 text-white text-[9px] font-bold uppercase tracking-wider">
                  Devis officiel
                </div>
                <p className="text-sm font-extrabold text-indigo-950">{profile.companyName || 'Entreprise'}</p>
                <p className="text-[9px] text-indigo-900/70">{profile.address} • SIRET : {profile.siret}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-black text-indigo-950">{quote.number}</p>
                <p className="text-[9px] text-indigo-900/70">Émis le {formatDateNumeric(quote.createdAt)}</p>
              </div>
            </div>

            <div className="bg-white border border-indigo-200 rounded-xl p-3 flex justify-between items-center">
              <div>
                <span className="text-[8px] font-bold text-indigo-400 uppercase tracking-wider block">Destinataire</span>
                <p className="text-xs font-bold text-indigo-950">{client?.name || 'Client à préciser'}</p>
                <p className="text-[9px] text-slate-600">{client?.address} {client?.email ? `• ${client.email}` : ''}</p>
              </div>
              <div className="text-right text-[9px] font-medium text-indigo-900">
                <span>Validité : {formatDateNumeric(quote.validUntil)}</span>
              </div>
            </div>
          </div>
        ) : (
          /* --- CLASSIQUE (DEFAULTS) --- */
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
                Devis N° {quote.number}
              </p>
              <div className="text-[9.5px] text-[#475569] text-right leading-snug mt-0.5 tabular-nums">
                <p>Date : {formatDateNumeric(quote.createdAt)}</p>
                <p>Valable jusqu&apos;au : {formatDateNumeric(quote.validUntil)}</p>
              </div>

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
        )}

        {/* Objet de la prestation (distinct par template) */}
        {activeTemplate === 'minimaliste' ? (
          <div className="border-y border-neutral-300 py-1.5 px-2 bg-neutral-50 flex items-baseline gap-2">
            <span className="text-[8px] font-mono font-bold text-neutral-400">OBJET</span>
            <span className="text-[10px] font-bold text-neutral-900">{quote.title || 'Objet de la prestation'}</span>
          </div>
        ) : activeTemplate === 'moderne' ? (
          <div className="bg-slate-900 text-white rounded-xl px-3 py-2 flex items-baseline gap-2 shadow-xs">
            <span className="text-[8.5px] font-bold text-amber-400 tracking-wider">OBJET :</span>
            <span className="text-[10.5px] font-bold text-white">{quote.title || 'Objet de la prestation'}</span>
          </div>
        ) : activeTemplate === 'premium' ? (
          <div className="bg-indigo-950 text-white rounded-xl px-3.5 py-2 flex items-baseline gap-2">
            <span className="text-[8.5px] font-bold text-indigo-300 uppercase tracking-widest">Prestation</span>
            <span className="text-[10.5px] font-bold text-white">{quote.title || 'Objet de la prestation'}</span>
          </div>
        ) : (
          <div className={`border-t-2 ${String(activeTemplate) === 'artisanal' ? 'border-[#B45309]' : String(activeTemplate) === 'moderne' ? 'border-slate-900' : String(activeTemplate) === 'industriel' ? 'border-[#334155]' : String(activeTemplate) === 'premium' ? 'border-[#312E81]' : 'border-[#2563EB]'} pt-2`}>
            <div className={`${cfg.accentBg} border ${cfg.borderCol} rounded-md px-2.5 py-1.5 flex items-baseline gap-1.5`}>
              <span className={`text-[8.5px] font-bold ${cfg.primaryText} shrink-0`}>OBJET :</span>
              <span className="text-[10.5px] font-bold text-[#0F172A] leading-snug break-words">
                {quote.title || 'Objet de la prestation'}
              </span>
            </div>
          </div>
        )}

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
              {rows.map((line: any, idx: number) => {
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
                  <span>Solde de la prestation</span>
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

        {/* Photos et documents (si incluses) */}
        {quote.includePhotosInPdf && quote.photos && quote.photos.length > 0 && (
          <div className="pt-1 border-t border-[#E2E8F0]">
            <p className="text-[9px] font-bold text-[#0F172A] mb-1.5">
              Photos et documents ({quote.photos.length})
            </p>
            <div className="grid grid-cols-2 gap-2">
              {quote.photos.map((ph: any, idx: number) => (
                <div
                  key={idx}
                  className={`rounded border ${cfg.borderCol} overflow-hidden aspect-[4/3] bg-slate-50`}
                >
                  <img
                    src={ph.dataUrl}
                    alt={ph.name || `Photo projet ${idx + 1}`}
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
