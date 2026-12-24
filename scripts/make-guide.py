"""
Builds public/guide.json from the built docs page (dist/docs/index.html), for Halcyon's in-app guide.

Run after `astro build` (npm run build):  python scripts/make-guide.py
The app fetches https://orionlauncher.space/guide.json and keeps a bundled copy for offline use.

Blocks per chapter, in page order:
  {"t":"p","text"}                      a paragraph (**bold**, `code`)
  {"t":"card","title","text"}           a titled card
  {"t":"list","items":[...]}            bullet points
  {"t":"map","items":[{trigger,target,text}]}   gesture -> where it goes
  {"t":"table","head":[...],"rows":[[...]]}
  {"t":"ref","title","rows":[{name,text,prime}]}  a settings page, every row
"""
import html as H
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "dist" / "docs" / "index.html"
OUT = ROOT / "public" / "guide.json"

ICONS = {
    "getting-started": "home", "where-everything-is": "layout", "home-screen": "grid",
    "clock-studio": "clock", "app-drawer": "apps", "universal-search": "search",
    "scribe": "scribe", "gestures-motion": "gesture", "look-and-feel": "palette",
    "apps-privacy": "shield", "focus-bedtime": "timer", "backup-restore": "backup",
    "flex-share": "share", "edge-deck": "panel_left", "orion-prime": "sparkles",
    "about-permissions": "info", "settings-reference": "sliders", "troubleshooting": "tool",
    "news-feed": "rss", "song-lyrics": "music", "get-setups": "globe",
}
# Where each chapter lives in the app: a Settings page to open from the guide.
SETTINGS = {
    "home-screen": "HOME_SCREEN", "clock-studio": "CLOCK_WEATHER", "app-drawer": "APP_DRAWER",
    "universal-search": "SEARCH", "scribe": "SCRIBE", "gestures-motion": "GESTURES_MOTION",
    "look-and-feel": "LOOK_AND_FEEL", "apps-privacy": "APPS_PRIVACY", "focus-bedtime": "FOCUS",
    "backup-restore": "BACKUP_RESTORE", "about-permissions": "ABOUT", "news-feed": "FEED",
    "song-lyrics": "CLOCK_WEATHER",
}
SCREENS = {
    "getting-started": "/docs-screens/hero-duo.jpg", "home-screen": "/docs-screens/home-vertical.jpg",
    "clock-studio": "/docs-screens/studio-faces.jpg", "app-drawer": "/docs-screens/drawer-text.jpg",
}

# Text on the page that no longer holds (or reads better shorter) in the app.
FIXES = [
    ("your **.halcyon** archive attached.", "your **.halcyon** archive (or just the look, as **.hdock**) attached."),
    ("your `.halcyon` archive attached.", "your `.halcyon` archive (or just the look, as `.hdock`) attached."),
]

# Chapters the page doesn't have yet (new in the app).
EXTRA = [
    {
        "id": "news-feed", "num": "", "kicker": "SWIPE RIGHT · 4 WIDGETS · ANY SITE",
        "title": "News feed", "after": "universal-search",
        "blocks": [
            {"t": "p", "text": "Your news on home. On the first home page, **swipe right** and the feed page slides in."},
            {"t": "list", "items": [
                "**Add feeds:** Settings › News Feed › Manage feeds. Paste any site or pick a suggestion.",
                "**Widgets:** Headlines, Spotlight, Mosaic and Ticker, from Add Widget. Long-press one › Edit to pick its feeds.",
                "**Updates:** only while home is on screen. Choose how often, or Wi-Fi only.",
                "**Reading:** pictures, summaries, text size and where stories open, in Settings › News Feed.",
            ]},
        ],
    },
    {
        "id": "song-lyrics", "num": "", "kicker": "WORD BY WORD · 11 SOURCES",
        "title": "Song lyrics", "after": "clock-studio",
        "blocks": [
            {"t": "p", "text": "The playing song's words under the clock, lit as they're sung. Turn on in **Settings › Clock & Weather › Song lyrics**."},
            {"t": "list", "items": [
                "**Scroll** the lines to look back; **tap** one to jump the song there.",
                "**Double tap** left, middle or right: previous, play / pause, next.",
                "Pick sources, their order, the font and how words move.",
                "Lyrics are saved on the phone, so each song is looked up once.",
            ]},
        ],
    },
    {
        "id": "get-setups", "num": "", "kicker": "SETUPS",
        "title": "Get setups", "after": "flex-share",
        "blocks": [
            {"t": "p", "text": "Home screens other people made, on our website. Tap one: Halcyon shows it on a phone first, then applies it in one tap."},
            {"t": "card", "title": ".halcyon: the whole setup", "text": "Layout, apps, widgets, wallpaper, clock and settings. Private things (hidden apps, app lock, contacts) never go in."},
            {"t": "card", "title": ".hdock: just the look", "text": "Wallpaper, clock and style only. Your apps and layout stay as they are."},
            {"t": "p", "text": "Share yours from **Flex your setup** or **Backup & Restore**, and upload it on the site."},
        ],
    },
]


def inline(s: str) -> str:
    """Inner HTML -> plain text with **bold** and `code`."""
    s = re.sub(r"<svg.*?</svg>", "", s, flags=re.S)
    s = re.sub(r"<button\b.*?</button>", "", s, flags=re.S)
    s = re.sub(r"<(strong|b)\b[^>]*>(.*?)</\1>", lambda m: "**" + m.group(2).strip() + "**", s, flags=re.S)
    s = re.sub(r"<(code|kbd)\b[^>]*>(.*?)</\1>", lambda m: "`" + m.group(2).strip() + "`", s, flags=re.S)
    s = re.sub(r"<[^>]+>", "", s)
    s = H.unescape(s)
    s = re.sub(r"\s+", " ", s).strip()
    s = s.replace("** :", "**:").replace(" **:", "**:").replace("``", "` `")
    for a, b in FIXES:
        s = s.replace(a, b)
    return s


def blocks_of(body: str) -> list:
    body = re.sub(r" data-astro-cid-\w+", "", body)
    body = re.sub(r"<script\b.*?</script>", "", body, flags=re.S)
    body = re.sub(r"<svg.*?</svg>", "", body, flags=re.S)
    out = []
    pat = re.compile(
        r'<p class="(?:sec-p|oem-answer)"[^>]*>(?P<p>.*?)</p>'
        r'|<div class="g-card"[^>]*>\s*<h3[^>]*>(?P<ct>.*?)</h3>\s*<p[^>]*>(?P<cp>.*?)</p>\s*</div>'
        r'|<button[^>]*class="const-card[^"]*"[^>]*>(?P<map>.*?)</button>'
        r'|<ul class="clean-list"[^>]*>(?P<ul>.*?)</ul>'
        r'|<table class="doc-table"[^>]*>(?P<tb>.*?)</table>'
        r'|<details class="ref-group"[^>]*>(?P<ref>.*?)</details>'
        r'|<a [^>]*class="mini-row"[^>]*>\s*<strong>(?P<mt>.*?)</strong>\s*<span>(?P<md>.*?)</span>',
        re.S,
    )
    for m in pat.finditer(body):
        if m.group("p") is not None:
            t = inline(m.group("p"))
            if t: out.append({"t": "p", "text": t})
        elif m.group("ct") is not None:
            out.append({"t": "card", "title": inline(m.group("ct")), "text": inline(m.group("cp"))})
        elif m.group("map") is not None:
            g = m.group("map")
            item = {
                "trigger": inline(re.search(r'const-trig[^>]*>(.*?)</span>', g, re.S).group(1)),
                "target": inline(re.search(r'const-target[^>]*>(.*?)</strong>', g, re.S).group(1)),
                "text": inline(re.search(r'const-detail[^>]*>(.*?)</span>', g, re.S).group(1)),
            }
            if out and out[-1]["t"] == "map": out[-1]["items"].append(item)
            else: out.append({"t": "map", "items": [item]})
        elif m.group("ul") is not None:
            items = [inline(li) for li in re.findall(r"<li\b[^>]*>(.*?)</li>", m.group("ul"), re.S)]
            out.append({"t": "list", "items": [i for i in items if i]})
        elif m.group("tb") is not None:
            tb = m.group("tb")
            head = [inline(c) for c in re.findall(r"<th\b[^>]*>(.*?)</th>", tb, re.S)]
            rows = []
            for tr in re.findall(r"<tr\b[^>]*>(.*?)</tr>", tb, re.S):
                cells = re.findall(r"<td\b[^>]*>(.*?)</td>", tr, re.S)
                if not cells: continue
                # Pills ("a" "b" "c") read as a list.
                rows.append([inline(re.sub(r"</code>\s*<code", "</code> · <code", c)) for c in cells])
            out.append({"t": "table", "head": head, "rows": rows})
        elif m.group("ref") is not None:
            g = m.group("ref")
            title = inline(re.search(r"<h3[^>]*>(.*?)</h3>", g, re.S).group(1))
            rows = []
            for r in re.finditer(r'<div class="rg-row"[^>]*data-prime="(\w+)"[^>]*>(.*?)<div class="rg-desc"[^>]*>(.*?)</div>', g, re.S):
                name = inline(re.search(r"<strong>(.*?)</strong>", r.group(2), re.S).group(1))
                rows.append({"name": name, "text": inline(r.group(3)), "prime": r.group(1) == "true"})
            out.append({"t": "ref", "title": title, "rows": rows})
        elif m.group("mt") is not None:
            item = {"name": inline(m.group("mt")), "text": inline(m.group("md")), "prime": False}
            if out and out[-1]["t"] == "ref" and out[-1]["title"] == "":
                out[-1]["rows"].append(item)
            else:
                out.append({"t": "ref", "title": "", "rows": [item]})
    return out


def main():
    page = SRC.read_text(encoding="utf8")
    version = (re.search(r"Halcyon Launcher[^<]*?v(\d+\.\d+\.\d+)", page) or [None, ""])[1]
    chapters = []
    for m in re.finditer(r'<section class="doc-sec"[^>]*id="([^"]+)"(.*?)</section>', page, re.S):
        cid, body = m.group(1), m.group(2)
        num_kicker = inline(re.search(r'class="sec-num[^"]*"[^>]*>(.*?)</span>', body, re.S).group(1))
        num, _, kicker = num_kicker.partition("·")
        title = inline(re.search(r"<h2[^>]*>(.*?)</h2>", body, re.S).group(1))
        chapters.append({"id": cid, "num": num.strip(), "title": title, "kicker": kicker.strip(), "blocks": blocks_of(body)})

    for extra in EXTRA:
        e = dict(extra)
        after = e.pop("after")
        i = next((k for k, c in enumerate(chapters) if c["id"] == after), len(chapters) - 1)
        chapters.insert(i + 1, e)
    for i, c in enumerate(chapters):
        c["num"] = f"{i + 1:02d}"
        c["icon"] = ICONS.get(c["id"], "info")
        if c["id"] in SETTINGS: c["settings"] = SETTINGS[c["id"]]
        if c["id"] in SCREENS: c["image"] = "https://orionlauncher.space" + SCREENS[c["id"]]
        c["web"] = "https://orionlauncher.space/docs#" + c["id"]

    data = {"schema": 1, "version": version, "chapters": chapters}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    # Also into the built site, so this build serves it without another build.
    if (ROOT / "dist").is_dir():
        (ROOT / "dist" / "guide.json").write_text(OUT.read_text(encoding="utf8"), encoding="utf8")
    for extra_out in sys.argv[1:]:
        Path(extra_out).write_text(OUT.read_text(encoding="utf8"), encoding="utf8")
    print(f"{OUT}: {len(chapters)} chapters, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
