import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';

export const COMPANY_INFO = {
  name: 'TOTO DEVELOPMENT',
  tagline: 'Software Engineering & Digital Operations',
  address: 'Mou Market, 3rd Floor, Boyra, Sonadanga, Khulna, Bangladesh.',
  signatory: 'TOTO DEVELOPMENT TEAM',
  logoUrl: 'https://cdn.jsdelivr.net/gh/YousufMax/image-server-001@main/toto%20new%20new%20logo.jpg',
  defaultPublicUrl: 'https://totodev.com',
} as const;

let cachedLogoDataUrl: string | null = null;

export async function loadCompanyLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 256;
        canvas.height = img.naturalHeight || 256;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        cachedLogoDataUrl = canvas.toDataURL('image/png');
        resolve(cachedLogoDataUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = COMPANY_INFO.logoUrl;
  });
}

/**
 * Returns the public verification URL for QR encoding.
 * Never outputs localhost/127.0.0.1 in generated documents.
 */
export function getPublicVerifyUrl(verificationCode: string): string {
  const envUrl = (import.meta as any).env?.VITE_PUBLIC_APP_URL as string | undefined;
  let base: string = COMPANY_INFO.defaultPublicUrl;

  if (envUrl && envUrl.trim() && !/localhost|127\.0\.0\.1/i.test(envUrl)) {
    base = envUrl.trim().replace(/\/+$/, '');
  } else if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host && !/localhost|127\.0\.0\.1/i.test(host)) {
      base = window.location.origin.replace(/\/+$/, '');
    }
  }

  return `${base}/verify/${encodeURIComponent(verificationCode.trim())}`;
}

export async function generateQrDataUrl(verificationCode: string): Promise<string> {
  const verifyUrl = getPublicVerifyUrl(verificationCode);
  return QRCode.toDataURL(verifyUrl, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 260,
    color: {
      dark: '#0b132b',
      light: '#ffffff',
    },
  });
}

export function generateBarcodeDataUrl(documentId: string): string {
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, documentId, {
    format: 'CODE128',
    displayValue: false,
    width: 2,
    height: 44,
    margin: 2,
    background: '#ffffff',
    lineColor: '#0b132b',
  });
  return canvas.toDataURL('image/png');
}
