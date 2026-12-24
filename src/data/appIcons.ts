/**
 * Halcyon app icon metadata:
 * - Geometric 24x24 outline paths (used where compact monochrome icons fit)
 * - Authentic multi-color brand palettes + labels for Shape grid, Hero snap badge, Vault & Mini-Home.
 */

export const APP_ICON_PATHS: Record<string, string> = {
  youtube:
    'M10 8.5v7l6-3.5-6-3.5zM4 6.5C4 5.1 5.1 4 6.5 4h11C18.9 4 20 5.1 20 6.5v11c0 1.4-1.1 2.5-2.5 2.5h-11C5.1 20 4 18.9 4 17.5v-11z',
  spotify:
    'M6 9.5c3.8-1.1 8.4-.9 12 .8M6.8 13c3.1-.8 6.9-.6 9.8.8M7.6 16.2c2.4-.5 5.2-.4 7.4.6',
  camera:
    'M4 8.5A2.5 2.5 0 0 1 6.5 6h2l1.4-1.6A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.1.4L15.5 6h2A2.5 2.5 0 0 1 20 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-9zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  maps:
    'M12 21s6-5.4 6-10.5A6 6 0 0 0 6 10.5C6 15.6 12 21 12 21zm0-8.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  flashlight:
    'M13 3L6 13h5l-1 8 8-11h-5l0-7z',
  reminders:
    'M9 11.5l2.2 2.2L16 9M5 7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7z',
  star:
    'M12 3.5l2.4 5.3 5.8.6-4.3 3.9 1.2 5.7-5.1-2.9-5.1 2.9 1.2-5.7-4.3-3.9 5.8-.6L12 3.5z',
  chat:
    'M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6A2.5 2.5 0 0 1 16.5 15H10l-4.5 3.5V6.5z',
  send:
    'M20 4L3.5 11l6.2 2.4L17 7.5l-5.2 7.2L14 20l6-16z',
  calendar:
    'M5 7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7zm0 3h14M9 3v3M15 3v3',
  clock:
    'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm0-12v4l3 2',
  chrome:
    'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm0-5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  photos:
    'M12 12c0-2.5 2-4.5 4.5-4.5S21 9.5 21 12h-9zm0 0c2.5 0 4.5 2 4.5 4.5S14.5 21 12 21v-9zm0 0c0 2.5-2 4.5-4.5 4.5S3 14.5 3 12h9zm0 0C9.5 12 7.5 10 7.5 7.5S9.5 3 12 3v9z',
  playstore:
    'M5 4l14 8-14 8V4z',
  whatsapp:
    'M12 20a8 8 0 1 0-6.9-4L4 20l4.2-1.1A8 8 0 0 0 12 20z',
  gmail:
    'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7zm0 .5l8 5.5 8-5.5',
  calc:
    'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm2 4h8M8 12h2M14 12h2M8 16h2M14 16h2',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7-3l-1.5-1 .2-1.8-1.7-.7-.9-1.6-1.8.3-1.3-1.2-1.3 1.2-1.8-.3-.9 1.6-1.7.7.2 1.8L5 12l1.5 1-.2 1.8 1.7.7.9 1.6 1.8-.3 1.3 1.2 1.3-1.2 1.8.3.9-1.6 1.7-.7-.2-1.8L19 12z',
  notes:
    'M6 4h9l4 4v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm8 0v5h5M8 12h8M8 16h5',
  vault:
    'M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1.5 1.5 0 0 1 1.5 1.5v6A1.5 1.5 0 0 1 18 20H6a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 6 11z',
  banking:
    'M3 10h18M5 10v7M9 10v7M15 10v7M19 10v7M3 19h18M12 4l9 4H3l9-4z',
  compass:
    'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm2.8-10.8l-1.6 4.4-4.4 1.6 1.6-4.4 4.4-1.6z',
  mail:
    'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7zm0 .5l8 5.5 8-5.5',
};

export interface AppBrandStyle {
  label: string;
  bgTop: string;
  bgBottom: string;
}

export const APP_BRAND_META: Record<string, AppBrandStyle> = {
  chat: { label: 'Messages', bgTop: '#2684FF', bgBottom: '#0B57D0' },
  send: { label: 'Telegram', bgTop: '#37AEE2', bgBottom: '#1E96C8' },
  spotify: { label: 'Spotify', bgTop: '#24E066', bgBottom: '#159E45' },
  youtube: { label: 'YouTube', bgTop: '#FF1744', bgBottom: '#CC0022' },
  calendar: { label: 'Calendar', bgTop: '#FFFFFF', bgBottom: '#EEF2F8' },
  camera: { label: 'Camera', bgTop: '#2F3442', bgBottom: '#171A22' },
  clock: { label: 'Clock', bgTop: '#242C46', bgBottom: '#14192B' },
  chrome: { label: 'Chrome', bgTop: '#FFFFFF', bgBottom: '#F1F5F9' },
  maps: { label: 'Maps', bgTop: '#FFFFFF', bgBottom: '#EFF6FF' },
  gmail: { label: 'Gmail', bgTop: '#FFFFFF', bgBottom: '#F8FAFC' },
  photos: { label: 'Photos', bgTop: '#FFFFFF', bgBottom: '#F3F4F6' },
  playstore: { label: 'Play Store', bgTop: '#1E222D', bgBottom: '#101218' },
  whatsapp: { label: 'WhatsApp', bgTop: '#2CE574', bgBottom: '#128C7E' },
  notes: { label: 'Notes', bgTop: '#FEF08A', bgBottom: '#F59E0B' },
  vault: { label: 'Vault', bgTop: '#0F3D31', bgBottom: '#07221B' },
  banking: { label: 'Wallet', bgTop: '#172554', bgBottom: '#0B132B' },
  settings: { label: 'Settings', bgTop: '#3A404D', bgBottom: '#1E222B' },
  reminders: { label: 'Reminders', bgTop: '#2563EB', bgBottom: '#1D4ED8' },
  flashlight: { label: 'Flashlight', bgTop: '#292524', bgBottom: '#171514' },
  star: { label: 'Flip Clock', bgTop: '#1F2330', bgBottom: '#12151E' },
};

export const DRAWER_ICON_ORDER = [
  'youtube',
  'spotify',
  'chrome',
  'maps',
  'gmail',
  'whatsapp',
  'send',
  'camera',
  'calendar',
  'clock',
  'photos',
  'playstore',
  'chat',
  'notes',
  'vault',
  'settings',
] as const;
