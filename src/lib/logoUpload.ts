const ALLOWED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB max size requirement

export function validateLogoFile(file: File): void {
  if (!ALLOWED_LOGO_TYPES.includes(file.type.toLowerCase())) {
    throw new Error('Format non pris en charge. Veuillez utiliser un fichier PNG, JPG, WebP ou SVG.');
  }
  if (file.size > MAX_LOGO_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`Fichier trop volumineux (${sizeMb} Mo). La taille maximale autorisée est de 2 Mo.`);
  }
}

export async function processCompanyLogoFile(file: File): Promise<string> {
  validateLogoFile(file);

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error("Impossible de lire le fichier sélectionné."));
    reader.readAsDataURL(file);
  });

  // If SVG, return directly as data url
  if (file.type.toLowerCase() === 'image/svg+xml') {
    return rawDataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Fichier image invalide ou corrompu."));
    image.src = rawDataUrl;
  });

  const maxDim = 400;
  const canvas = document.createElement('canvas');
  canvas.width = maxDim;
  canvas.height = maxDim;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error("Impossible de traiter l'image sur ce navigateur.");
  }

  ctx.clearRect(0, 0, maxDim, maxDim);

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const ratio = Math.min(maxDim / iw, maxDim / ih);
  const w = iw * ratio;
  const h = ih * ratio;
  const x = (maxDim - w) / 2;
  const y = (maxDim - h) / 2;

  ctx.drawImage(img, x, y, w, h);

  const isPngLike = file.type.toLowerCase() === 'image/png' || file.type.toLowerCase() === 'image/webp';
  return isPngLike ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
}

export function createGeneratedLogoDataUrl(
  initials: string,
  bgHex: string = '#0F294A',
  shape: 'circle' | 'square' | 'pill' = 'square'
): string {
  const cleanInitials = (initials || 'ZP').slice(0, 3).toUpperCase();
  const radius = shape === 'circle' ? '50' : shape === 'pill' ? '24' : '16';
  
  const svgString = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200">
      <rect width="100" height="100" rx="${radius}" fill="${bgHex}" />
      <text x="50" y="52" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="36" font-weight="800" text-anchor="middle" dominant-baseline="central">${cleanInitials}</text>
      <circle cx="50" cy="82" r="4" fill="#F97316" />
    </svg>
  `.trim();

  return `data:image/svg+xml;utf8,${encodeURIComponent(svgString)}`;
}

export function deriveCompanyInitials(companyName: string): string {
  const cleaned = (companyName || '').trim();
  if (!cleaned) return 'ME';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}
