import { readSetupExtras, type ReadSetup } from './orionSetupFile';
import { readEntry } from './orionZip';
import { renderSetupScreens } from './setupScreen';

const hexRe = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

/**
 * Renders the Home and Drawer preview canvases directly from an opened .halcyon or .hdock archive,
 * including drawer tabs, widgets, depth_subject cutout, and preview.json color/screen hints.
 */
export async function renderArchiveScreens(read: ReadSetup, wallUrl: string | null) {
  let extras: Awaited<ReturnType<typeof readSetupExtras>> | null = null;
  try {
    const { entries } = read.zip;
    const mainZipEntry = entries.get('backup.json') || entries.get('odock.json') || null;
    const mainEntry = mainZipEntry ? await readEntry(read.zip, mainZipEntry) : null;
    const root = mainEntry ? JSON.parse(new TextDecoder().decode(mainEntry)) : {};
    const tabs = Array.isArray(root.drawerTabs)
      ? root.drawerTabs
          .map((t: any) => ({ label: String(t?.label || ''), iconName: String(t?.iconName || '') }))
          .filter((t: any) => t.label)
      : [];
    const widgets = Array.isArray(root.homeWidgets)
      ? root.homeWidgets.map((w: any) => ({
          provider: String(w?.providerClass || ''),
          page: Number(w?.page || 0),
          cell: Number(w?.cell || 0),
          spanCols: Number(w?.spanCols || 1),
          spanRows: Number(w?.spanRows || 1),
        }))
      : [];
    extras = await readSetupExtras(read.zip);
    const accent = hexRe.test(read.summary.accentHex) ? read.summary.accentHex : '#F56A36';
    return await renderSetupScreens(read.settings, wallUrl, accent, tabs, widgets, extras);
  } finally {
    if (extras?.subject?.url) URL.revokeObjectURL(extras.subject.url);
  }
}
