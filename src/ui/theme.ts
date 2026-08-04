
export const APP_FONT_LINK =
  '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400..800&family=Roboto+Mono:wght@400;500;600&display=swap" rel="stylesheet">';

export const APP_THEME = String.raw`
  :root {
    color-scheme: light;
    --kg-bg: #f3f4ed;
    --kg-panel: #fbfcf7;
    --kg-panel-soft: #eceee7;
    --kg-ink: #171a17;
    --kg-muted: #697068;
    --kg-line: #d8dcd2;
    --kg-line-strong: #bdc3b8;
    --kg-signal: #a9ee67;
    --kg-signal-ink: #16220f;
    --kg-link: #477925;
    --kg-danger: #d84a43;
    --kg-shadow: 0 18px 55px rgba(31, 38, 29, 0.08);
  }

  .dark {
    color-scheme: dark;
    --kg-bg: #0c0f0c;
    --kg-panel: #131713;
    --kg-panel-soft: #1a1f1a;
    --kg-ink: #f0f3e9;
    --kg-muted: #929a8e;
    --kg-line: #292f29;
    --kg-line-strong: #3c443b;
    --kg-signal: #b6f477;
    --kg-signal-ink: #13200d;
    --kg-link: #b6f477;
    --kg-danger: #ff746d;
    --kg-shadow: 0 22px 70px rgba(0, 0, 0, 0.28);
  }

  * { scrollbar-width: thin; scrollbar-color: var(--kg-line-strong) transparent; }
  html { background: var(--kg-bg); }
  body {
    background: var(--kg-bg) !important;
    color: var(--kg-ink) !important;
    font-family: "Manrope", ui-sans-serif, system-ui, sans-serif;
    font-feature-settings: "ss01" 1, "cv02" 1, "cv11" 1;
    -webkit-font-smoothing: antialiased;
  }
  code, pre, kbd, .font-mono {
    font-family: "Roboto Mono", ui-monospace, SFMono-Regular, monospace !important;
    letter-spacing: -0.025em;
  }
  ::selection { background: var(--kg-signal); color: var(--kg-signal-ink); }
  :focus-visible { outline: 2px solid var(--kg-signal) !important; outline-offset: 2px; }
  button, a, input, select, textarea { -webkit-tap-highlight-color: transparent; }
  button, a { transition-duration: 160ms !important; }
  h1, h2, h3 { letter-spacing: -0.035em; text-wrap: balance; }

  #content {
    min-width: 0;
    max-width: 100%;
    overflow-x: clip;
    background: var(--kg-bg);
  }
  #content > div { animation: kg-enter 280ms cubic-bezier(.2,.8,.2,1) both; }

  .kg-sidebar {
    width: 17rem !important;
    background: var(--kg-panel) !important;
    border-color: var(--kg-line) !important;
    box-shadow: 14px 0 40px rgba(17, 22, 16, 0.025);
  }
  .kg-brand {
    min-height: 4.5rem;
    display: flex;
    align-items: center;
    gap: .7rem;
    padding: 0 1rem;
    border-bottom: 1px solid var(--kg-line);
  }
  .kg-brand-mark {
    width: 1.85rem;
    height: 1.85rem;
    display: inline-grid;
    place-items: center;
    flex: 0 0 auto;
    border-radius: .48rem;
    background: var(--kg-signal) !important;
    color: var(--kg-signal-ink) !important;
    font-size: .78rem;
    font-weight: 800;
    letter-spacing: -.05em;
    box-shadow: inset 0 0 0 1px rgba(19, 32, 13, .12);
  }
  .kg-brand-name { font-size: .9rem; font-weight: 750; letter-spacing: -.035em; line-height: 1.05; }
  .kg-brand-sub { margin-top: .2rem; color: var(--kg-muted); font-size: .65rem; line-height: 1; letter-spacing: .015em; }

  .kg-scope {
    margin: .75rem;
    padding: .75rem;
    border: 1px solid var(--kg-line);
    border-radius: .72rem;
    background: var(--kg-panel-soft);
  }
  .kg-scope-label { color: var(--kg-muted); font-size: .67rem; font-weight: 700; letter-spacing: .01em; }
  .kg-scope select {
    height: 2.2rem;
    padding: 0 2rem 0 .65rem !important;
    border-color: var(--kg-line-strong) !important;
    border-radius: .5rem !important;
    background-color: var(--kg-panel) !important;
    color: var(--kg-ink) !important;
    font-size: .78rem !important;
  }
  .kg-scope button { color: var(--kg-muted) !important; border: 0 !important; padding: .2rem !important; }
  .kg-scope button:hover { color: var(--kg-ink) !important; background: transparent !important; }

  .kg-nav { padding: .25rem .7rem 1rem !important; }
  .kg-nav-group + .kg-nav-group { margin-top: .85rem; }
  .kg-nav-heading {
    margin: 0 .55rem .28rem;
    color: var(--kg-muted);
    font-size: .61rem;
    font-weight: 750;
    letter-spacing: .055em;
    text-transform: uppercase;
  }
  .kg-nav-link {
    position: relative;
    min-height: 2.15rem;
    padding: .48rem .6rem !important;
    border-radius: .5rem !important;
    color: var(--kg-muted) !important;
    font-size: .78rem !important;
    font-weight: 560 !important;
  }
  .kg-nav-link svg { width: .95rem; height: .95rem; opacity: .7; stroke-width: 1.7; }
  .kg-nav-link:hover { background: var(--kg-panel-soft) !important; color: var(--kg-ink) !important; transform: translateX(2px); }
  .kg-nav-link[aria-current="page"] { background: var(--kg-panel-soft) !important; color: var(--kg-ink) !important; }
  .kg-nav-link[aria-current="page"]::before {
    content: "";
    position: absolute;
    left: -.7rem;
    width: 3px;
    height: 1.15rem;
    border-radius: 0 3px 3px 0;
    background: var(--kg-signal);
  }
  .kg-nav-link[aria-current="page"] svg { color: var(--kg-signal); opacity: 1; }
  .kg-sidebar-footer { border-color: var(--kg-line) !important; padding: .65rem .7rem !important; }
  .kg-sidebar-footer button { font-size: .75rem !important; color: var(--kg-muted) !important; }

  .kg-main { background: var(--kg-bg); }
  .kg-topbar {
    height: 4.5rem !important;
    padding: 0 clamp(1rem, 3vw, 2.5rem) !important;
    border-color: var(--kg-line) !important;
    background: color-mix(in srgb, var(--kg-bg) 88%, transparent) !important;
    backdrop-filter: blur(14px);
    position: sticky;
    top: 0;
    z-index: 20;
  }
  .kg-route-kicker { color: var(--kg-muted); font-size: .66rem; font-weight: 650; }
  .kg-route-title { color: var(--kg-ink); font-size: .82rem; font-weight: 720; letter-spacing: -.02em; }
  .kg-scope-chip {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: .45rem;
    max-width: min(45vw, 18rem);
    color: var(--kg-muted);
    font-size: .7rem;
  }
  .kg-scope-chip::before { content: ""; width: .42rem; height: .42rem; border-radius: 50%; background: var(--kg-signal); box-shadow: 0 0 0 4px color-mix(in srgb, var(--kg-signal) 14%, transparent); }

  #kg-nav-panel { width: 17rem !important; left: 17rem !important; background: var(--kg-panel) !important; border-color: var(--kg-line) !important; }

  #content .bg-white { background-color: var(--kg-panel) !important; }
  .dark #content .dark\:bg-gray-900 { background-color: var(--kg-panel) !important; }
  .dark #content .dark\:bg-gray-800 { background-color: var(--kg-panel-soft) !important; }
  #content .border-gray-200, #content .border-gray-100,
  .dark #content .dark\:border-gray-800, .dark #content .dark\:divide-gray-800 > :not([hidden]) ~ :not([hidden]) { border-color: var(--kg-line) !important; }
  #content .text-gray-500, #content .text-gray-400,
  .dark #content .dark\:text-gray-400, .dark #content .dark\:text-gray-500 { color: var(--kg-muted) !important; }
  #content .rounded-xl { border-radius: .8rem !important; }
  #content .rounded-lg { border-radius: .58rem !important; }
  #content input, #content select, #content textarea {
    min-height: 2.5rem;
    border-color: var(--kg-line-strong) !important;
    background: var(--kg-panel) !important;
    color: var(--kg-ink) !important;
    box-shadow: 0 1px 0 rgba(255,255,255,.03);
  }
  #content input::placeholder, #content textarea::placeholder { color: color-mix(in srgb, var(--kg-muted) 70%, transparent); }
  #content .text-blue-600, .dark #content .dark\:text-blue-400 { color: var(--kg-link) !important; }
  #content button.bg-gray-900, #content a.bg-gray-900,
  .dark #content button.dark\:bg-white, .dark #content a.dark\:bg-white {
    background: var(--kg-signal) !important;
    color: var(--kg-signal-ink) !important;
    box-shadow: inset 0 0 0 1px rgba(19,32,13,.12);
  }
  #content button.bg-gray-900:hover, #content a.bg-gray-900:hover,
  .dark #content button.dark\:bg-white:hover, .dark #content a.dark\:bg-white:hover {
    background: color-mix(in srgb, var(--kg-signal) 88%, var(--kg-ink)) !important;
  }
  #content tr { border-color: var(--kg-line) !important; }
  #content tbody tr:hover { background: var(--kg-panel-soft) !important; }

  .kg-dashboard-head h2 { font-size: clamp(1.7rem, 3vw, 2.55rem) !important; font-weight: 650 !important; letter-spacing: -.055em; }
  .kg-dashboard-head p { max-width: 36rem; }
  .kg-stat-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    overflow: hidden;
    border: 1px solid var(--kg-line);
    border-radius: .82rem;
    background: var(--kg-panel);
  }
  .kg-stat {
    position: relative;
    min-width: 0;
    padding: 1.05rem 1rem 1rem;
    border-right: 1px solid var(--kg-line);
    color: inherit;
  }
  .kg-stat:last-child { border-right: 0; }
  .kg-stat:hover { background: var(--kg-panel-soft); }
  .kg-stat-top { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
  .kg-stat-label { color: var(--kg-muted); font-size: .68rem; font-weight: 650; }
  .kg-stat-icon { color: var(--kg-muted); opacity: .72; }
  .kg-stat-icon svg { width: .92rem; height: .92rem; stroke-width: 1.7; }
  .kg-stat-value { margin-top: .7rem; font-size: clamp(1.35rem, 2.2vw, 2rem); font-weight: 620; letter-spacing: -.06em; font-variant-numeric: tabular-nums; }
  .kg-stat:hover .kg-stat-icon { color: var(--kg-signal); opacity: 1; transform: translate(1px,-1px); }

  .kg-metric { position: relative; overflow: hidden; border-color: var(--kg-line) !important; }
  .kg-metric:hover { background: var(--kg-panel-soft) !important; border-color: var(--kg-line-strong) !important; transform: translateY(-1px); }
  .kg-metric-dot { position: absolute; top: 1rem; right: 1rem; width: .42rem; height: .42rem; border-radius: 50%; background: var(--kg-signal); }

  .kg-chart-grid { min-width: 0; }
  .kg-apex-card { min-width: 0; max-width: 100%; overflow: hidden; background: var(--kg-panel) !important; border-color: var(--kg-line) !important; box-shadow: none; }
  .kg-apex-card h3 { color: var(--kg-ink) !important; font-size: .76rem !important; font-weight: 700 !important; }
  .kg-apex { width: 100% !important; max-width: 100%; min-width: 0; position: relative; }
  .kg-apex .apexcharts-canvas { max-width: 100% !important; margin: 0 auto !important; }
  .kg-apex .apexcharts-svg { max-width: 100% !important; }
  .kg-apex .apexcharts-legend { padding: 0 4px !important; }

  [data-tooltip] { position: relative; cursor: help; }
  [data-tooltip]::after {
    content: attr(data-tooltip);
    position: absolute;
    top: calc(100% + 7px);
    left: 0;
    width: max-content;
    max-width: 280px;
    padding: 7px 10px;
    border: 1px solid var(--kg-line-strong);
    border-radius: .45rem;
    background: var(--kg-ink);
    color: var(--kg-bg);
    box-shadow: var(--kg-shadow);
    font-size: .7rem;
    line-height: 1.45;
    white-space: normal;
    opacity: 0;
    pointer-events: none;
    transform: translateY(-3px);
    transition: opacity 120ms ease, transform 120ms ease;
    z-index: 999;
  }
  [data-tooltip]:hover::after, [data-tooltip]:focus-within::after { opacity: 1; transform: translateY(0); }

  .kg-auth { min-height: 100%; overflow-x: hidden; }
  .kg-auth::before {
    content: "";
    position: fixed;
    inset: 0 auto 0 0;
    width: .35rem;
    background: var(--kg-signal);
  }
  .kg-auth-wrap { width: min(25rem, calc(100vw - 2.5rem)); min-width: 0; }
  .kg-auth-head { text-align: left !important; margin-bottom: 1.7rem !important; }
  .kg-auth-brand { display: flex; align-items: center; gap: .75rem; }
  .kg-auth-panel { background: var(--kg-panel) !important; border-color: var(--kg-line) !important; border-radius: .9rem !important; box-shadow: var(--kg-shadow) !important; }
  .kg-auth-panel input { background: var(--kg-bg) !important; border-color: var(--kg-line-strong) !important; color: var(--kg-ink) !important; }
  .kg-auth-panel button[type="submit"] { background: var(--kg-signal) !important; color: var(--kg-signal-ink) !important; }

  @keyframes kg-enter { from { opacity: 0; transform: translateY(7px); } to { opacity: 1; transform: none; } }

  @media (min-width: 1024px) {
    #sidebar { transform: translateX(0) !important; }
    #overlay { display: none !important; }
    .kg-main { margin-left: 17rem !important; }
  }
  @media (max-width: 1023px) {
    #sidebar { transform: translateX(-100%); }
    #sidebar.open { transform: translateX(0); }
    #overlay { display: none; }
    #overlay.open { display: block; }
    #kg-nav-panel { left: 0 !important; }
  }
  @media (max-width: 767px) {
    .kg-stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .kg-stat { border-bottom: 1px solid var(--kg-line); }
    .kg-stat:nth-child(2n) { border-right: 0; }
    .kg-stat:nth-last-child(-n+2) { border-bottom: 0; }
    .kg-scope-chip { display: none; }
    .kg-topbar { height: 3.75rem !important; }
    button.p-1\.5, a.p-1\.5 { min-width: 2.75rem; min-height: 2.75rem; display: inline-grid; place-items: center; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { scroll-behavior: auto !important; animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
  }
`;
