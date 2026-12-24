export interface DocChapterMeta {
  id: string;
  num: string;
  title: string;
  shortTitle: string;
  kicker: string;
  phoneScene:
    | 'hero'
    | 'constellation'
    | 'layouts'
    | 'depth-clock'
    | 'drawer'
    | 'search'
    | 'scribe'
    | 'motion'
    | 'look'
    | 'privacy'
    | 'focus'
    | 'backup'
    | 'flex'
    | 'edge-deck'
    | 'prime'
    | 'settings';
}

export interface SettingRow {
  id: string;
  name: string;
  description: string;
  prime?: boolean;
}

export interface SettingsGroup {
  id: string;
  title: string;
  chapterLink?: string;
  rows: SettingRow[];
}

export interface PrimeComparisonRow {
  feature: string;
  free: string;
  prime: string;
}

export const DOC_CHAPTERS: DocChapterMeta[] = [
  { id: 'getting-started', num: '01', title: 'Getting started', shortTitle: 'Getting started', kicker: 'DEFAULT LAUNCHER & ONBOARDING', phoneScene: 'hero' },
  { id: 'where-everything-is', num: '02', title: 'Where everything is', shortTitle: 'Navigation map', kicker: 'GESTURE & SURFACE CONSTELLATION', phoneScene: 'constellation' },
  { id: 'home-screen', num: '03', title: 'Home screen', shortTitle: 'Home layouts', kicker: 'WORKSPACE · FOCUS FLOW · MINIMALIST', phoneScene: 'layouts' },
  { id: 'clock-studio', num: '04', title: 'Clock, wallpaper & studio', shortTitle: 'Depth clock & studio', kicker: 'FIT AROUND · 60+ STYLES · SMART LINE', phoneScene: 'depth-clock' },
  { id: 'app-drawer', num: '05', title: 'App drawer', shortTitle: 'App drawer', kicker: '5 LAYOUTS · EDGE TABS · DROP ZONE', phoneScene: 'drawer' },
  { id: 'universal-search', num: '06', title: 'Universal search', shortTitle: 'Universal search', kicker: 'MATHS · UNITS · CURRENCY · CONTACTS', phoneScene: 'search' },
  { id: 'scribe', num: '07', title: 'Scribe: draw to launch', shortTitle: 'Scribe gestures', kicker: 'UNISTROKE ENGINE & ACTIONS', phoneScene: 'scribe' },
  { id: 'gestures-motion', num: '08', title: 'Gestures and motion', shortTitle: 'Gestures & motion', kicker: '14 TRANSITIONS · 7 APP LAUNCHES', phoneScene: 'motion' },
  { id: 'look-and-feel', num: '09', title: 'Look and feel', shortTitle: 'Look & feel', kicker: '12 SHAPES · MATERIAL YOU · GLASS', phoneScene: 'look' },
  { id: 'apps-privacy', num: '10', title: 'Apps and privacy', shortTitle: 'Apps & privacy', kicker: 'APP LOCK · PRIVATE SPACE · TASKER', phoneScene: 'privacy' },
  { id: 'focus-bedtime', num: '11', title: 'Focus limits & bedtime', shortTitle: 'Focus & bedtime', kicker: 'DAILY BUDGETS · BEDTIME HOME', phoneScene: 'focus' },
  { id: 'backup-restore', num: '12', title: 'Backup, restore & moving in', shortTitle: 'Backup & migration', kicker: '.HALCYON · NOVA · SMART · LAWNCHAIR', phoneScene: 'backup' },
  { id: 'flex-share', num: '13', title: 'Share your setup (Flex)', shortTitle: 'Flex setup card', kicker: 'SHARE CARDS + ATTACHED .HALCYON', phoneScene: 'flex' },
  { id: 'edge-deck', num: '14', title: 'GxDevs apps', shortTitle: 'GxDevs apps', kicker: 'EDGE DECK · MIND MINT', phoneScene: 'edge-deck' },
  { id: 'orion-prime', num: '15', title: 'Halcyon Prime', shortTitle: 'Halcyon Prime', kicker: 'FREE CORE VS PRIME MATRIX', phoneScene: 'prime' },
  { id: 'about-permissions', num: '16', title: 'About, permissions & updates', shortTitle: 'Permissions & updates', kicker: '16 LANGUAGES · ZERO TELEMETRY', phoneScene: 'hero' },
  { id: 'settings-reference', num: '17', title: 'Settings reference', shortTitle: 'Settings reference', kicker: 'EVERY CONTROL PAGE BY PAGE', phoneScene: 'settings' },
  { id: 'troubleshooting', num: '18', title: 'Troubleshooting', shortTitle: 'Troubleshooting', kicker: 'CUT-OUT · CACHE · RESTORE FIXES', phoneScene: 'settings' },
];

export const GESTURE_MAP = [
  { trigger: 'Swipe up', target: 'App drawer', detail: 'Opens your drawer and follows your finger; quick flick down at top closes it.', scene: 'drawer' as const },
  { trigger: 'Swipe down', target: 'Notification shade', detail: 'Configurable in Gestures & Motion to shade, Quick Settings, search, or the side panel.', scene: 'hero' as const },
  { trigger: 'Long-press empty space', target: 'Home menu', detail: 'Wallpaper studio, Add Widget, Add Page, Lock layout, Flex Share, Settings.', scene: 'layouts' as const },
  { trigger: 'Long-press an app', target: 'App menu', detail: 'Latest notifications, Open, Move, Rename, App Info, Swipe-up action, Remove.', scene: 'look' as const },
  { trigger: 'Tap search bar', target: 'Universal search', detail: 'Finds apps, contacts, files, settings plus instant maths, units & currency answers.', scene: 'search' as const },
  { trigger: 'Draw a gesture', target: 'Scribe engine', detail: 'Recognises single or multi-stroke custom symbols on active home pages.', scene: 'scribe' as const },
  { trigger: 'Double tap', target: 'Lock screen', detail: 'Locks the phone immediately; Double Tap Wallpaper supports custom Prime actions.', scene: 'privacy' as const },
];

export const SETTINGS_SECTIONS_OVERVIEW = [
  { section: 'Home Screen', inside: 'Layout mode, grid, dock, pages, folders, wallpaper effect, rotation, landscape', href: '#ref-home-screen' },
  { section: 'App Drawer', inside: 'Drawer layout, tabs, A–Z scroller, background, long-press menu', href: '#ref-app-drawer' },
  { section: 'Look & Feel', inside: 'Icon pack, icon shape, sizes, theme, accent, surfaces, badges, page indicator', href: '#ref-look-feel' },
  { section: 'Clock & Weather', inside: 'Live clock preview, the studio, clock style and font, smart line, weather, daily wallpaper', href: '#ref-clock-weather' },
  { section: 'Gestures & Motion', inside: 'Swipe and tap actions, page transitions, launch animation, haptics, speed', href: '#ref-gestures-motion' },
  { section: 'Universal Search', inside: "Search bar, what's searched, answers, web engines and shortcuts", href: '#ref-universal-search' },
  { section: 'Apps & Privacy', inside: 'App lock, hidden apps, private space, automation, usage stats', href: '#ref-apps-privacy' },
  { section: 'Focus limits', inside: 'Daily limits, focus hours, bedtime home', href: '#ref-focus-limits' },
  { section: 'Backup & Restore', inside: 'Export, import, moving in from other launchers, reset', href: '#ref-backup-restore' },
  { section: 'Scribe', inside: 'Draw-to-launch gestures', href: '#ref-scribe' },
  { section: 'About & Permissions', inside: "Default launcher, language, permissions, updates, What's new", href: '#ref-about-permissions' },
];

export const PRIME_COMPARISON: PrimeComparisonRow[] = [
  { feature: 'Clock styles', free: '5 (Digital, Analog, Duo Weight, Capsule, Outline)', prime: '60+ styles (Sun & Moon, Kitty, Layer Cake, Station, Bauhaus, Note, Dot Matrix...)' },
  { feature: 'Clock fonts', free: 'Starter set', prime: '35+ fonts and import your own font file' },
  { feature: 'Immersive (3D depth) clock', free: 'Try in Studio draft', prime: 'Apply with Fit around, Stack & Duo faces, Glass, Glow, Gradient, Duotone & 3D effects + Weight' },
  { feature: 'Clock colours', free: 'Main wallpaper tone, custom Hue/Sat/Bright', prime: 'Full wallpaper palette & multi-stop Gradient fill' },
  { feature: 'Digit animation', free: 'Fade, Slide', prime: '+ Roll, Flip, Melt, Bounce' },
  { feature: 'Background-only blur', free: 'Whole wallpaper blur', prime: 'Subject stays crisp like portrait mode + Soft edges' },
  { feature: 'Drawer layouts', free: 'Paged Grid, Vertical List', prime: '+ Continuous Grid, Text Only, App Library' },
  { feature: 'Drawer tabs (besides All)', free: '4 custom tabs', prime: 'Unlimited tabs' },
  { feature: 'Icon shapes', free: '5 (Circle, Squircle, Square, Rounded Square, None)', prime: '14 (+ Teardrop, Hexagon, Octagon, Pebble, Flower, Diamond, Shield, Heart, Stamp)' },
  { feature: 'Page transitions', free: '3 (Slide, Zoom Fade, None)', prime: '14 (+ Cube, Revolver, Carousel, Flip, Fold, Accordion, Card Stack, Fan, Throw, Roll, Blur Dissolve)' },
  { feature: 'App launch animations', free: '2 (Zoom, Fade)', prime: '7 (+ Slide Up, Ripple, Shrink, Split, Circular Reveal)' },
  { feature: 'Badge styles', free: 'Dot', prime: '+ Unread number counts' },
  { feature: 'Glass surfaces', free: 'Filled', prime: 'Frosted Glass search bar, tab bars, folders & menus' },
  { feature: 'Search shortcuts', free: '3 active engines', prime: 'All 12 apps & sites' },
  { feature: 'Local media search', free: 'Apps, Contacts, Settings', prime: '+ Files & Documents, Photos & Videos, Music & Audio' },
  { feature: 'App lock', free: '–', prime: 'Fingerprint / face / screen lock + Deep Protection & Recent hide' },
  { feature: 'Scribe gestures', free: '3 gestures', prime: 'Unlimited gestures' },
  { feature: 'Focus limits', free: '1 app daily limit', prime: 'Unlimited limits + scheduled Focus hours' },
  { feature: 'Extra gestures', free: 'Swipe Up/Down, Double Tap Home', prime: 'Double Tap Wallpaper, Open Specific App' },
];

export const LAUNCHER_MIGRATIONS = [
  { from: 'Nova Launcher', file: '.novabackup file', how: 'Nova Settings › Backup & restore -> import inside Halcyon' },
  { from: 'Smart Launcher', file: '.slbk backup', how: 'Brings icons, categories & grid or generates a Smart-style home' },
  { from: 'Lawnchair', file: '.lawnchairbackup file', how: 'Imports workspace pages, dock and icons' },
  { from: 'Pixel Launcher', file: 'No file needed', how: 'Pixel keeps layouts private; Halcyon builds a Pixel-style home from your most-used apps' },
  { from: 'Another launcher', file: 'Any supported backup', how: 'Halcyon scans the backup and maps installed apps cleanly' },
];

export const AUTOMATION_KEYS = [
  { key: 'home_mode', values: ['workspace', 'focus_flow', 'text_list'], note: 'Switch desktop layout mode cleanly via Tasker or MacroDroid' },
  { key: 'clock_style', values: ['sun_moon', 'analog', 'flip', 'bauhaus'], note: 'Set classic clock style ID dynamically' },
  { key: 'smart_line', values: ['true', 'false', 'toggle'], note: 'Show/hide contextual playback & next event line' },
  { key: 'bedtime', values: ['true', 'false', 'toggle'], note: 'Enter or leave calm Bedtime home on demand' },
  { key: 'dock', values: ['true', 'false', 'toggle'], note: 'Toggle Workspace favorites dock bar' },
  { key: 'date', values: ['true', 'false', 'toggle'], note: 'Toggle date display above clock' },
  { key: 'theme', values: ['dark', 'light', 'system'], note: 'Switch Halcyon Settings theme programmatically' },
];

export const SETTINGS_REFERENCE: SettingsGroup[] = [
  {
    id: 'ref-home-screen',
    title: 'Home Screen',
    chapterLink: '#home-screen',
    rows: [
      { id: 'setting-home-studio', name: 'Wallpaper & clock studio', description: 'Opens the full interactive studio' },
      { id: 'setting-home-layout-mode', name: 'Desktop Layout Mode', description: 'Workspace, Focus Flow or Minimalist Text' },
      { id: 'setting-home-focus-toggles', name: 'Clock Header · Date Display · Weather Information', description: 'Header controls visible inside Focus Flow' },
      { id: 'setting-home-minimal-toggles', name: 'Minimal Clock · Search Bar', description: 'Controls visible inside Minimalist Text mode' },
      { id: 'setting-home-wp-effect', name: 'Wallpaper Effect', description: 'None, dim or blur behind home' },
      { id: 'setting-home-wp-intensity', name: 'Blur Intensity · Darkness Level', description: 'Strength of home wallpaper dim or blur' },
      { id: 'setting-home-apply-drawer', name: 'Apply to App Drawer', description: 'Uses the same backdrop inside the drawer' },
      { id: 'setting-home-apply-lock', name: 'Apply to Lock Screen', description: 'Applies your Halcyon wallpaper on lock screen too' },
      { id: 'setting-home-grid', name: 'Grid Columns · Grid Rows', description: 'Size of the Workspace desktop grid' },
      { id: 'setting-home-lock-layout', name: 'Lock Layout', description: 'Nothing on home can be moved, removed or added accidentally' },
      { id: 'setting-home-widget-stacks', name: 'Smart Widget Stacks', description: 'Stacks rotate to show the widget you use most at the current time of day' },
      { id: 'setting-home-rotation', name: 'Allow Rotation', description: 'Home screen turns automatically with your phone' },
      { id: 'setting-home-landscape', name: 'Landscape layout · Set up landscape', description: 'Dedicated landscape home grid, icons, widgets & wallpaper' },
      { id: 'setting-home-labels', name: 'Show Icon Labels', description: 'Show app names under desktop icons' },
      { id: 'setting-home-twoline', name: 'Two-Line Labels', description: 'Wrap long app titles cleanly onto two lines' },
      { id: 'setting-home-statusbar', name: 'Hide status bar', description: 'Clean edge-to-edge home screen; swipe down to reveal status bar' },
      { id: 'setting-home-kwgt-corners', name: 'Round widget corners', description: 'Turn off for edge-to-edge custom KWGT designs' },
      { id: 'setting-home-dock', name: 'Dock Bar · Dock App Slots · Dock Placement', description: 'Favourites tray: on/off, 1–7 slots, top/bottom/left/right edge' },
      { id: 'setting-home-pages', name: 'Pages · Page Indicator Position', description: 'Page count and indicator alignment' },
      { id: 'setting-home-infinite', name: 'Infinite Desktop Scroll', description: 'Swiping past the last page wraps cleanly back to the first' },
      { id: 'setting-home-folder-cols', name: 'Folder Columns', description: 'Grid columns shown inside opened folders' },
    ],
  },
  {
    id: 'ref-app-drawer',
    title: 'App Drawer',
    chapterLink: '#app-drawer',
    rows: [
      { id: 'setting-drawer-layout', name: 'Drawer Layout Mode', description: 'Paged Grid, Vertical List, Continuous Grid (Prime), Text Only (Prime), App Library (Prime)', prime: true },
      { id: 'setting-drawer-suggested', name: 'Show suggested apps', description: 'Most-used and recent apps pinned at top of drawer' },
      { id: 'setting-drawer-bg', name: 'Background Effect · Blur Intensity · Dim Darkness', description: 'Backdrop blur & dim darkness strength for app drawer' },
      { id: 'setting-drawer-resync', name: 'Re-sync System Wallpaper', description: 'Reloads backdrop immediately if wallpaper looks stale' },
      { id: 'setting-drawer-custom-wp', name: 'Custom Drawer Wallpaper', description: 'Separate picture exclusively for app drawer' },
      { id: 'setting-drawer-grid', name: 'Grid Columns · Grid Rows', description: 'Size of drawer grid' },
      { id: 'setting-drawer-scroll', name: 'Continuous Scroll', description: 'One continuous vertical list instead of horizontal pages' },
      { id: 'setting-drawer-labels', name: 'App Labels · Two-Line Labels', description: 'Show and wrap names under drawer icons' },
      { id: 'setting-drawer-scroller', name: 'Arc Fast Scroller · Letter bubble · Haptic ticks', description: 'Curved A–Z rail with floating letter indicator and tactile tick feedback' },
      { id: 'setting-drawer-tabs', name: 'Tab Bar Position · Tab bar style · Card curve', description: 'Top/bottom/left/right placement, Floating Pill or Card Stack style & corner radius' },
      { id: 'setting-drawer-actions', name: 'Long-Press App Actions', description: 'Toggle which of 9 quick actions appear on icon long-press (Edit, Hide, Lock, Save APK...)' },
    ],
  },
  {
    id: 'ref-look-feel',
    title: 'Look & Feel',
    chapterLink: '#look-and-feel',
    rows: [
      { id: 'setting-look-m3', name: 'Material You surfaces', description: 'Search bar, menus, folders & tabs follow your wallpaper palette' },
      { id: 'setting-look-surface', name: 'Surface style · Fill colour', description: 'Glass (Prime) or Filled surfaces with custom fill colour', prime: true },
      { id: 'setting-look-icon-pack', name: 'Icon Pack', description: 'Apply any installed icon pack or System Icons' },
      { id: 'setting-look-shape', name: 'Icon Shape Mask', description: '14 geometric masks (Circle, Squircle, Square, Rounded Square, None free; 9 more Prime)', prime: true },
      { id: 'setting-look-plate', name: 'Icon Plate Treatment', description: 'Tile plate treatment behind Focus Flow icons' },
      { id: 'setting-look-mono', name: 'Monochrome Themed Icons', description: 'Tints icons automatically from Material You wallpaper colours' },
      { id: 'setting-look-normalize', name: 'Normalize Legacy Icons', description: 'Standardises oversized or inconsistent old icon assets' },
      { id: 'setting-look-clear-cache', name: 'Clear Drawer & Icon Cache', description: 'Rebuilds cached bitmaps if icons glitch after an app update' },
      { id: 'setting-look-scale', name: 'Icon Scale · Label Font Size', description: 'Fine control over icon & label sizing' },
      { id: 'setting-look-theme', name: 'Theme & Accent Color', description: 'Dark, Light, System or Material You theme for Halcyon Settings' },
      { id: 'setting-look-indicator', name: 'Page Indicator Style', description: 'Dots, dashes, numbers, pill, progress bar or none' },
      { id: 'setting-look-badges', name: 'Notification Badges · Badge Style', description: 'Dot indicator (free) or unread number count badge (Prime)', prime: true },
    ],
  },
  {
    id: 'ref-clock-weather',
    title: 'Clock & Weather',
    chapterLink: '#clock-studio',
    rows: [
      { id: 'setting-clock-preview', name: 'Live Clock Preview', description: 'Real clock on live wallpaper; tap to open studio or Re-cut subject' },
      { id: 'setting-clock-depth', name: 'Depth effect (Immersive clock)', description: 'Renders tall digits behind or fitted around wallpaper subject (Prime)', prime: true },
      { id: 'setting-clock-anim', name: 'Digit animation', description: 'Fade & Slide free; Roll, Flip, Melt & Bounce (Prime)', prime: true },
      { id: 'setting-clock-styles', name: 'Clock Style', description: '60+ styles (5 free: Digital, Analog, Duo Weight, Capsule, Outline; 55+ Prime)', prime: true },
      { id: 'setting-clock-font', name: 'Typography Font · 24-Hour · Show Seconds · Alignment', description: '35+ clock fonts (or custom font file), time formatting & left/center/right alignment' },
      { id: 'setting-clock-smartline', name: 'Smart line', description: 'Dynamic status line under clock showing media playing, alarms, events & charging' },
      { id: 'setting-clock-weather', name: 'Live Weather Header · Weather Pill Style · Unit', description: 'Glass, Translucent Dark, Solid Accent, Neon Border or Minimal weather pill (°C / °F)' },
      { id: 'setting-clock-daily', name: 'Daily wallpaper · Photo folder · Next photo now', description: 'Rotates morning photo with automatic subject depth cut-out' },
    ],
  },
  {
    id: 'ref-studio',
    title: 'Wallpaper & Clock Studio',
    chapterLink: '#clock-studio',
    rows: [
      { id: 'setting-studio-choose', name: 'Choose photo · Use current wallpaper · Reset', description: 'Pick & pinch-frame wallpaper (double-tap resets)' },
      { id: 'setting-studio-blur', name: 'Background only blur & Soft edges', description: 'Portrait-style bokeh keeping foreground subject crisp (Prime)', prime: true },
      { id: 'setting-studio-faces', name: 'Clock face: Tower · Slim · Stack (Prime) · Duo (Prime)', description: 'Immersive depth clock typography geometry', prime: true },
      { id: 'setting-studio-fill', name: 'Colour · Gradient Fill · Font effects (Glass/Glow/3D)', description: 'Auto wallpaper swatches & multi-stop gradients + 7 digit treatments', prime: true },
      { id: 'setting-studio-fit-around', name: 'With the subject: Behind · Fit around (Prime) · Gap to subject', description: 'Digits dynamically shrink/grow to fit cleanly around peaks & subjects (v2.5.1)', prime: true },
      { id: 'setting-studio-cutout', name: 'Fine-tune cut-out: Edge · Softness · Subject opacity', description: 'Precision foreground mask feathering & opacity slider' },
      { id: 'setting-studio-preview', name: 'Long-press the wallpaper', description: 'Hides every control & system bar for zero-distraction clean preview' },
    ],
  },
  {
    id: 'ref-gestures-motion',
    title: 'Gestures & Motion',
    chapterLink: '#gestures-motion',
    rows: [
      { id: 'setting-motion-swipes', name: 'Swipe Down · Swipe Up · Double Tap Home · Double Tap Wallpaper (Prime)', description: 'Assign shade, drawer, lock, torch, side panel or specific apps', prime: true },
      { id: 'setting-motion-transitions', name: 'Page Flip Transitions', description: '14 transitions (Slide, Zoom Fade, None free; Cube, Revolver, Carousel, Fold, Fan... Prime)', prime: true },
      { id: 'setting-motion-launch', name: 'App Launch Animation', description: 'Zoom & Fade free; Slide Up, Ripple, Shrink, Split, Circular Reveal (Prime)', prime: true },
      { id: 'setting-motion-speed', name: 'Animation Speed Multiplier · Haptic Feedback', description: 'Tune speed between 0.5× and 2× with tactile haptic clicks' },
    ],
  },
  {
    id: 'ref-universal-search',
    title: 'Universal Search',
    chapterLink: '#universal-search',
    rows: [
      { id: 'setting-search-placement', name: 'Show Search Bar · Search Placement · Style · Surface', description: 'Top Workspace, Bottom Dock or Hidden; Filled or Glass (Prime)', prime: true },
      { id: 'setting-search-calc', name: 'Inline Calculator & Instant Answers', description: 'Maths, typos-tolerant unit & currency conversion, world time, tips & timers' },
      { id: 'setting-search-sources', name: 'Apps · Settings · Contacts & T9 Quick Dial · History', description: 'One box queries apps, quick dial actions & local recent searches' },
      { id: 'setting-search-files', name: 'Files & Documents · Photos & Videos · Music & Audio (Prime)', description: 'Search local media and documents right from home', prime: true },
      { id: 'setting-search-shortcuts', name: 'Search Shortcuts (12 apps & sites)', description: 'Direct search inside Google, YouTube, Maps, Spotify, Play Store, WhatsApp... (3 free / 12 Prime)', prime: true },
    ],
  },
  {
    id: 'ref-apps-privacy',
    title: 'Apps & Privacy',
    chapterLink: '#apps-privacy',
    rows: [
      { id: 'setting-priv-applock', name: 'App Lock Gate · Authentication · Timeout · Remove Recents', description: 'Biometric / screen-lock gate hiding previews from Android recents (Prime)', prime: true },
      { id: 'setting-priv-deep', name: 'Deep Protection', description: 'Uses accessibility service to guard locked apps even from notifications or recents (Prime)', prime: true },
      { id: 'setting-priv-space', name: 'Private space & Hidden Apps', description: 'Keep sensitive apps hidden from drawer; access via drawer ⋮ + fingerprint' },
      { id: 'setting-priv-automation', name: 'Automation apps (Tasker / MacroDroid)', description: 'Accept external broadcasts via com.gxdevs.orion.action.SET' },
    ],
  },
  {
    id: 'ref-focus-limits',
    title: 'Focus Limits',
    chapterLink: '#focus-bedtime',
    rows: [
      { id: 'setting-focus-daily', name: 'Daily limits · Pause apps opened anywhere', description: 'Time budget bars under icons + calm Time’s up screen (1 app free; unlimited Prime)', prime: true },
      { id: 'setting-focus-hours', name: 'Focus hours · From · To · Apps to pause', description: 'Scheduled distraction blocks on chosen weekdays & hours (Prime)', prime: true },
      { id: 'setting-focus-bedtime', name: 'Bedtime home · From · To · Apps at bedtime', description: 'Calming dim workspace after bedtime showing only selected essentials' },
    ],
  },
  {
    id: 'ref-backup-restore',
    title: 'Backup & Restore',
    chapterLink: '#backup-restore',
    rows: [
      { id: 'setting-backup-export', name: 'Export .halcyon Backup · Import .halcyon Backup', description: 'Single portable archive holding layout, widgets, depth clock & wallpapers' },
      { id: 'setting-backup-migrate', name: 'Coming from another launcher?', description: 'Import Nova, Smart Launcher, Lawnchair, Pixel-style, or generic backups' },
      { id: 'setting-backup-reset', name: 'Reset to Factory Defaults', description: 'Confirmed full reset back to clean starter configuration' },
    ],
  },
  {
    id: 'ref-scribe',
    title: 'Scribe',
    chapterLink: '#scribe',
    rows: [
      { id: 'setting-scribe-enable', name: 'Enable Scribe · Gestures Library', description: 'Draw gestures anywhere on home (3 free; unlimited Prime)', prime: true },
      { id: 'setting-scribe-zone', name: 'Drawing Zone · Active Home Pages · Show Zone Border', description: 'Configure active bounding box and page triggers' },
      { id: 'setting-scribe-stroke', name: 'Stroke Style · Color · Thickness · Confidence · Multi-Stroke Delay', description: 'Tune visual trail look, glow, multi-stroke wait window & accuracy' },
    ],
  },
  {
    id: 'ref-about-permissions',
    title: 'About & Permissions',
    chapterLink: '#about-permissions',
    rows: [
      { id: 'setting-about-default', name: 'Default Home App · App language (16 languages)', description: 'Set Halcyon default launcher and independent UI language' },
      { id: 'setting-about-perms', name: 'Permissions & System · Welcome tour', description: 'Interactive permission checklist (Contacts, Notification, Usage, Accessibility...)' },
      { id: 'setting-about-updates', name: "Check for Updates · What's new · Privacy & Zero Telemetry", description: 'Google Play in-app update checker and local-first privacy manifesto' },
    ],
  },
];

export const TROUBLESHOOTING_ITEMS = [
  { message: '"Set your wallpaper through Halcyon"', cause: 'Wallpaper was set externally; Android blocks third-party launchers from reading pixels.', fix: 'Tap Choose wallpaper or re-set the picture from Halcyon Studio so glass, blur & 3D depth unlock.' },
  { message: 'Getting the cut-out model (one time)… / Cutting out subject…', cause: 'First-run on-device ML segmentation download or active foreground cut-out pass.', fix: 'Wait a few seconds; model caches locally with zero repeat download.' },
  { message: 'No clear subject / Live wallpapers can’t be cut out', cause: 'Picture lacks a separable subject or uses a live wallpaper.', fix: 'Pick a still photo containing a clear person, pet, car, or landmark.' },
  { message: 'Off while the home wallpaper is blurred', cause: 'Whole-wallpaper blur covers subject edges.', fix: 'Switch Wallpaper Effect to Background only blur (Prime) or turn blur off.' },
  { message: 'Needs Google Play services', cause: 'On-device subject cut-out model depends on Play Services ML runtime.', fix: 'Immersive clock isn’t available on stripped non-GMS ROMs; classic clock styles still work.' },
  { message: 'Icons look wrong / Drawer backdrop out of date', cause: 'Updated app icon bitmap or changed wallpaper externally.', fix: 'Run Clear Drawer & Icon Cache (Look & Feel) or Re-sync System Wallpaper (App Drawer).' },
  { message: 'Older backup restored without its wallpaper', cause: 'Legacy archive exported before wallpaper embedding.', fix: 'Long-press home › Wallpaper once inside Halcyon to restore glass and depth cut-outs.' },
];
