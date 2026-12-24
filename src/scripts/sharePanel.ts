/**
 * The share panel: Share, Copy and
 * direct WhatsApp / Telegram / X buttons, and "Open in Halcyon" on Android.
 */
import { openInAppUrl } from '../data/site';

export interface ShareData {
  url: string;
  title: string;
  text?: string;
  image?: string | null;
  /** A link the Halcyon app opens (it installs the setup). Shown on Android only. */
  appUrl?: string | null;
}

const q = <T extends HTMLElement>(root: HTMLElement, s: string) => root.querySelector<T>(s);

export function fillSharePanel(root: HTMLElement, d: ShareData) {
  const msg = `${d.text || d.title} ${d.url}`;
  q<HTMLAnchorElement>(root, '[data-sp-wa]')!.href = `https://wa.me/?text=${encodeURIComponent(msg)}`;
  q<HTMLAnchorElement>(root, '[data-sp-tg]')!.href = `https://t.me/share/url?url=${encodeURIComponent(d.url)}&text=${encodeURIComponent(d.text || d.title)}`;
  q<HTMLAnchorElement>(root, '[data-sp-x]')!.href = `https://x.com/intent/post?url=${encodeURIComponent(d.url)}&text=${encodeURIComponent(d.text || d.title)}`;
  const app = q<HTMLAnchorElement>(root, '[data-sp-app]');
  if (app) {
    const android = /Android/i.test(navigator.userAgent);
    app.hidden = !d.appUrl || !android;
    if (d.appUrl) app.href = openInAppUrl(d.appUrl);
  }
  root.dataset.spUrl = d.url;
  root.dataset.spTitle = d.title;
  root.dataset.spText = d.text || '';
  if (root.dataset.spBound) return;
  root.dataset.spBound = '1';

  const shareBtn = q<HTMLButtonElement>(root, '[data-sp-share]')!;
  const copyBtn = q<HTMLButtonElement>(root, '[data-sp-copy]')!;
  if (!navigator.share) shareBtn.hidden = true;
  shareBtn.addEventListener('click', async () => {
    try { await navigator.share({ title: root.dataset.spTitle, text: root.dataset.spText, url: root.dataset.spUrl }); } catch { /* closed */ }
  });
  copyBtn.addEventListener('click', async () => {
    const label = copyBtn.textContent;
    try {
      await navigator.clipboard.writeText(root.dataset.spUrl || '');
      copyBtn.textContent = 'Copied ✓';
    } catch {
      copyBtn.textContent = 'Copy failed';
    }
    setTimeout(() => (copyBtn.textContent = label), 1600);
  });
}
