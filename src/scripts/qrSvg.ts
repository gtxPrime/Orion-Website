import qrcode from 'qrcode-generator';

export interface QrRenderOptions {
  size?: number;
  label?: string;
}

/**
 * Generates a crisp, scannable ISO-18004 QR code SVG string with dark modules
 * on a high-contrast bone frame so Android cameras acquire focus cleanly in both
 * Light Bone and Dark Obsidian themes.
 */
export function buildQrSvg(targetUrl: string, opts: QrRenderOptions = {}): string {
  const qr = qrcode(0, 'M');
  qr.addData(targetUrl);
  qr.make();

  const count = qr.getModuleCount();
  const quiet = 2;
  const total = count + quiet * 2;
  const rects: string[] = [];

  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (!qr.isDark(r, c)) continue;
      const isFinder =
        (r < 7 && c < 7) ||
        (r < 7 && c >= count - 7) ||
        (r >= count - 7 && c < 7);
      const x = c + quiet;
      const y = r + quiet;
      const fill = isFinder ? '#BD4E26' : '#0B0B0C';
      rects.push(`<rect x="${x}" y="${y}" width="1" height="1" rx="0.22" fill="${fill}" />`);
    }
  }

  const label = opts.label || 'Halcyon QR Code';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" role="img" aria-label="${label.replace(/"/g, '&quot;')}" shape-rendering="geometricPrecision"><rect width="${total}" height="${total}" rx="2" fill="#F4F2ED" />${rects.join('')}</svg>`;
}
