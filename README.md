# Halcyon — Draw it. Launch it.

Promotional microsite for **Halcyon Launcher** by [GxDevs](https://play.google.com/store/apps/dev?id=GxDevs).

## Stack

- **Astro 5** (static output) + **TypeScript**
- **GSAP + ScrollTrigger** & **Lenis** for pinned scroll-scrubbed 3D transitions
- Custom **2D Scribe canvas** + bounded-rotation `$1` unistroke gesture recogniser
- Raw **WebGL** domain-warped marbled-ink background shader
- Self-hosted **Bricolage Grotesque**, **Geist**, and **Geist Mono**

## Commands

```bash
npm install
npm run dev
npm run build
npm run preview
```

## Structure

- `src/styles/tokens.css` — obsidian & bone themes, wallpaper accents, festive Velvet skin, squircle radii, and M3 Expressive motion tokens
- `src/scenes/` — Hero (Scribe), 3D Transitions, Shape & Grid, Live Clocks, Private App Lock, Wallpaper Setup & `.halcyon` backup, Get Halcyon & FAQ
- `docs/` — [plan.md](./docs/plan.md) and [design-system.md](./docs/design-system.md)
