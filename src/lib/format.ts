import type { QuotePhoto, QuoteStatus } from '../types.ts';

export function formatMoney(amount: number, withDecimals = true): string {
  const num = Number(amount) || 0;
  if (!withDecimals) {
    return Math.round(num).toLocaleString('fr-FR').replace(/\u202F/g, ' ') + ' €';
  }
  return num.toFixed(2).replace('.', ',') + ' €';
}

export function formatMoneySpaced(amount: number): string {
  const num = Number(amount) || 0;
  const parts = num.toFixed(2).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${parts[0]},${parts[1]} €`;
}

export function formatDateFr(isoDate: string): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate + (isoDate.length === 10 ? 'T12:00:00' : ''));
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultValidUntilISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getClientInitials(name: string): string {
  if (!name) return 'CL';
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function parseQuoteNumberSeq(numStr: string): number {
  const match = String(numStr || '').match(/(\d+)$/);
  return match ? parseInt(match[1], 10) : 0;
}

export function getStatusStyle(status: QuoteStatus | string) {
  switch (status) {
    case 'Accepté':
      return {
        dot: 'bg-emerald-600',
        pill: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
      };
    case 'Envoyé':
      return {
        dot: 'bg-[#1D4ED8]',
        pill: 'bg-[#EFF4FF] text-[#1E3A8A] border border-[#C7D7FE]',
      };
    case 'Refusé':
      return {
        dot: 'bg-rose-600',
        pill: 'bg-rose-50 text-rose-800 border border-rose-200',
      };
    case 'Expiré':
      return {
        dot: 'bg-slate-500',
        pill: 'bg-slate-100 text-slate-800 border border-slate-200',
      };
    default:
      return {
        dot: 'bg-amber-600',
        pill: 'bg-amber-50 text-amber-800 border border-amber-200',
      };
  }
}

export function getInvoiceStatusStyle(status: string) {
  switch (status) {
    case 'Payée':
      return {
        dot: 'bg-emerald-400',
        pill: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/20',
      };
    case 'Envoyée':
      return {
        dot: 'bg-blue-400',
        pill: 'bg-blue-500/15 text-blue-300 border border-blue-500/20',
      };
    case 'En retard':
      return {
        dot: 'bg-red-400',
        pill: 'bg-red-500/15 text-red-300 border border-red-500/20',
      };
    default:
      return {
        dot: 'bg-amber-400',
        pill: 'bg-amber-500/15 text-amber-300 border border-amber-500/20',
      };
  }
}

export function compressImageFile(file: File): Promise<QuotePhoto> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = (e) => {
      const result = String(e.target?.result || '');
      const img = new Image();
      img.onerror = () => resolve({ name: file.name, dataUrl: result });
      img.onload = () => {
        const maxDim = 960;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          resolve({ name: file.name, dataUrl: canvas.toDataURL('image/jpeg', 0.8) });
        } else {
          resolve({ name: file.name, dataUrl: result });
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
