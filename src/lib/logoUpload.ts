const ALLOWED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB source cap before client resize

export async function processCompanyLogoFile(file: File): Promise<string> {
  if (!ALLOWED_LOGO_TYPES.includes(file.type.toLowerCase())) {
    throw new Error('Format non pris en charge. Utilisez une image PNG, JPG ou WebP.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Image trop volumineuse (maximum 10 Mo).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error("Impossible de lire le fichier sélectionné."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Fichier image invalide ou corrompu."));
    image.src = rawDataUrl;
  });

  const maxSide = 400;
  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;

  if (targetW > maxSide || targetH > maxSide) {
    const ratio = Math.min(maxSide / targetW, maxSide / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error("Impossible de traiter l'image sur ce navigateur.");
  }

  ctx.clearRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Preserve transparency for PNG/WebP logos; compress JPEG cleanly
  const isPngLike = file.type.toLowerCase() === 'image/png' || file.type.toLowerCase() === 'image/webp';
  return isPngLike ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88);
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
