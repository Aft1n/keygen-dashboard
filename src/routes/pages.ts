import { Elysia } from "elysia";
import type { KgResource } from "../keygen";
import { getProducts, readString } from "../keygen";
import { APP_FONT_LINK, APP_THEME } from "../ui/theme";

const configured = !!(process.env.KEYGEN_ACCOUNT_ID && process.env.KEYGEN_ACCOUNT_EMAIL && process.env.KEYGEN_ACCOUNT_PASSWORD);


export const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", href: "/v/" },
  { id: "licenses", label: "Licenses", href: "/v/users" },
  { id: "machines", label: "Machines", href: "/v/machines" },
  { id: "policies", label: "Policies", href: "/v/policies" },
  { id: "groups", label: "Groups", href: "/v/groups" },
  { id: "accounts", label: "Users", href: "/v/accounts" },
  { id: "entitlements", label: "Entitlements", href: "/v/entitlements" },
  { id: "webhooks", label: "Webhooks", href: "/v/webhooks" },
  { id: "releases", label: "Releases", href: "/v/releases" },
  { id: "packages", label: "Packages", href: "/v/packages" },
  { id: "tokens", label: "Tokens", href: "/v/tokens" },
  { id: "environments", label: "Environments", href: "/v/environments" },
  { id: "webhook-events", label: "Webhook Events", href: "/v/webhook-events" },
  { id: "request-logs", label: "Request Logs", href: "/v/request-logs" },
] as const;

const NAV_GROUPS = [
  { label: "Operate", ids: ["dashboard", "licenses", "machines", "policies"] },
  { label: "Organize", ids: ["groups", "accounts", "entitlements"] },
  { label: "Deliver", ids: ["releases", "packages"] },
  { label: "Observe", ids: ["webhooks", "webhook-events", "request-logs"] },
  { label: "System", ids: ["tokens", "environments"] },
] as const;


const NAV_ICONS: Record<string, string> = {
  dashboard: "M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z",
  licenses: "M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z",
  machines: "M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25A2.25 2.25 0 015.25 3h13.5A2.25 2.25 0 0121 5.25z",
  policies: "M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z",
  groups: "M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z",
  accounts: "M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z",
  entitlements: "M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3zM6 6h.008v.008H6V6z",
  webhooks: "M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0",
  releases: "M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.44-1.106-1.863 0-3.182s2.3-.879 3.182 0l.878.658z",
  packages: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4",
  tokens: "M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z",
  environments: "M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9",
  "webhook-events": "M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z",
  "request-logs": "M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z",
  settings: "M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 00-.22-.127c-.324-.196-.72-.257-1.075-.124l-1.217.456a1.125 1.125 0 01-1.37-.49l-1.296-2.247a1.125 1.125 0 01.26-1.431l1.003-.827c.293-.24.438-.613.43-.992a6.759 6.759 0 010-.255c.007-.378-.138-.75-.43-.99l-1.005-.828a1.125 1.125 0 01-.26-1.43l1.298-2.247a1.125 1.125 0 011.369-.491l1.217.456c.355.133.75.072 1.076-.124.072-.044.146-.086.22-.128.331-.183.581-.495.644-.869l.213-1.28z",
};

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function navLink(item: { id: string; label: string; href: string }, onMobile: string): string {
  return `<a href="${item.href}" onclick="toggleSidebar(false);kgSetActiveRoute('${item.href}');return false" data-nav="${item.id}" data-route="${item.href}" data-on:click="${'@'}get('${item.href}')"
     class="kg-nav-link flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
    <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${NAV_ICONS[item.id] || NAV_ICONS.dashboard}"/></svg>
    ${esc(item.label)}
  </a>`;
}

function renderNav(): string {
  return NAV_GROUPS.map((group) => {
    const links = NAV_ITEMS
      .filter((item) => (group.ids as readonly string[]).includes(item.id))
      .map((item) => navLink(item, ""))
      .join("");
    return `<div class="kg-nav-group"><p class="kg-nav-heading">${group.label}</p>${links}</div>`;
  }).join("");
}

function navCheckbox(item: { id: string; label: string }): string {
  return `<label class="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer" data-nav-toggle="${item.id}">
    <input type="checkbox" checked class="kg-nav-check w-4 h-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900" data-nav-id="${item.id}">
    <span class="text-sm text-gray-700 dark:text-gray-300">${esc(item.label)}</span>
  </label>`;
}

export function shell(initialPath: string, products: KgResource[] = []) {
  const p = initialPath.startsWith("/v/") ? initialPath : "/v/";
  const productOptions = products
    .map((pr) => `<option value="${esc(pr.id)}">${esc(readString(pr, "name"))}</option>`)
    .join("");
  const nav = renderNav();
  const navChecks = NAV_ITEMS.map((item) => navCheckbox(item)).join("");
  return `<!DOCTYPE html>
<html lang="en" class="dark h-full">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Keygen Dashboard</title>
  ${APP_FONT_LINK}
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = { darkMode: 'class', safelist: ['translate-x-0', '-translate-x-full'] }
    if (localStorage.getItem('kg-theme') === 'light') document.documentElement.classList.remove('dark');
  </script>
  <script type="module" src="https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.2/bundles/datastar.js"></script>
  <!-- ApexCharts loads independently: a slow chart CDN must never hold up
       Datastar's initial dashboard request. The fallback uses the same ready
       callback, so chart nodes do not need to know which CDN won. -->
  <script src="https://cdn.jsdelivr.net/npm/apexcharts@4.5.0/dist/apexcharts.min.js" async
          onload="window.kgApexScriptReady=true;if(window.kgApexLibraryLoaded)window.kgApexLibraryLoaded()"
          onerror="if(this.dataset.fallback){this.onerror=null;window.kgApexScriptFailed=true;if(window.kgApexLibraryFailed)window.kgApexLibraryFailed()}else{this.dataset.fallback='1';this.src='https://unpkg.com/apexcharts@4.5.0/dist/apexcharts.min.js'}"></script>
  <script>
    var _kgApexPending = new Set();
    var _kgApexFlushFrame = 0;
    var _kgApexLibraryTimer = 0;
    var _kgApexLibraryDelay = 100;
    var _kgApexLibraryUnavailable = false;

    var _kgApexResizeObserver = typeof ResizeObserver === 'function'
      ? new ResizeObserver(function (entries) {
          entries.forEach(function (entry) {
            var el = entry.target;
            if (document.contains(el) && entry.contentRect.width >= 32 && _kgApexPending.has(el)) {
              _kgApexScheduleFlush();
            }
          });
        })
      : null;

    function _kgApexScheduleFlush() {
      if (!window.ApexCharts) {
        if (!_kgApexLibraryTimer && !_kgApexLibraryUnavailable) {
          var delay = _kgApexLibraryDelay;
          _kgApexLibraryDelay = Math.min(delay * 2, 2000);
          _kgApexLibraryTimer = setTimeout(function () {
            _kgApexLibraryTimer = 0;
            _kgApexScheduleFlush();
          }, delay);
        }
        return;
      }
      if (_kgApexFlushFrame) return;
      _kgApexFlushFrame = requestAnimationFrame(function () {
        _kgApexFlushFrame = requestAnimationFrame(_kgApexFlush);
      });
    }

    function _kgApexQueue(el) {
      if (!el || !document.contains(el) || el._chart || el._kgApexRendering) return;
      if (_kgApexLibraryUnavailable) {
        el.innerHTML = '<div class="p-4 text-center text-xs text-gray-400 dark:text-gray-500">Chart library unavailable</div>';
        return;
      }
      _kgApexPending.add(el);
      if (_kgApexResizeObserver) _kgApexResizeObserver.observe(el);
      _kgApexScheduleFlush();
    }

    function _kgApexRetry(el) {
      if (!document.contains(el) || el._kgApexRetryTimer) return;
      var delay = el._kgApexRetryDelay || 250;
      el._kgApexRetryDelay = Math.min(delay * 2, 2000);
      el._kgApexRetryTimer = setTimeout(function () {
        el._kgApexRetryTimer = 0;
        _kgApexQueue(el);
      }, delay);
    }

    function _kgApexRender(el) {
      var b64 = el.getAttribute('data-apex-b64');
      if (!b64) {
        console.warn('[kgApex] missing data-apex-b64');
        return;
      }
      var opts;
      try {
        opts = JSON.parse(atob(b64));
      } catch (e) {
        console.warn('[kgApex] bad chart config', e);
        return;
      }
      if (!opts || !opts.chart || opts.series == null) {
        console.warn('[kgApex] incomplete options', opts);
        return;
      }
      el.innerHTML = '';
      var dark = document.documentElement.classList.contains('dark');
      var themeStyles = getComputedStyle(document.documentElement);
      var chartMuted = themeStyles.getPropertyValue('--kg-muted').trim() || (dark ? '#929a8e' : '#697068');
      var chartLine = themeStyles.getPropertyValue('--kg-line').trim() || (dark ? '#292f29' : '#d8dcd2');
      opts = JSON.parse(JSON.stringify(opts));
      opts.theme = { mode: dark ? 'dark' : 'light' };
      opts.chart = opts.chart || {};
      opts.chart.width = '100%';
      opts.chart.height = opts.chart.height || el.clientHeight || 260;
      opts.chart.background = 'transparent';
      opts.chart.foreColor = chartMuted;
      opts.chart.toolbar = { show: false };
      opts.chart.parentHeightOffset = 0;
      opts.chart.redrawOnParentResize = true;
      opts.chart.redrawOnWindowResize = true;
      opts.chart.animations = { enabled: !window.matchMedia('(prefers-reduced-motion: reduce)').matches, speed: 280 };
      if (opts.grid) opts.grid.borderColor = chartLine;

      if (Array.isArray(opts.series) && typeof opts.series[0] === 'number') {
        opts.series = opts.series.map(function (n) { return Number(n) || 0; });
      } else if (Array.isArray(opts.series)) {
        opts.series = opts.series.map(function (s) {
          if (!s || !Array.isArray(s.data)) return s;
          return Object.assign({}, s, {
            data: s.data.map(function (n) { return Number(n) || 0; })
          });
        });
      }

      var chart;
      try {
        chart = new ApexCharts(el, opts);
        el._chart = chart;
        el._kgApexRendering = true;
        var rendered = chart.render();
        if (rendered && typeof rendered.then === 'function') {
          rendered.then(function () {
            el._kgApexRendering = false;
            if (!document.contains(el) || el._chart !== chart) return;
            requestAnimationFrame(function () {
              if (!document.contains(el) || el._chart !== chart) return;
              var canvas = el.querySelector('.apexcharts-canvas');
              if (!canvas || canvas.getBoundingClientRect().width < 32) {
                try { chart.destroy(); } catch (e) {}
                el._chart = null;
                el.innerHTML = '';
                _kgApexRetry(el);
                return;
              }
              el._kgApexRetryDelay = 0;
              if (el._kgApexRerender) {
                el._kgApexRerender = false;
                _kgApexReset(el);
              }
            });
          }, function (err) {
            el._kgApexRendering = false;
            if (!document.contains(el) || el._chart !== chart) return;
            try { chart.destroy(); } catch (e) {}
            el._chart = null;
            el.innerHTML = '';
            _kgApexRetry(el);
            console.warn('[kgApex] async render failed; retrying', err);
          });
        } else {
          el._kgApexRendering = false;
          el._kgApexRetryDelay = 0;
        }
      } catch (err) {
        el._kgApexRendering = false;
        el._chart = null;
        _kgApexRetry(el);
        console.warn('[kgApex] render failed; retrying', err, opts);
      }
    }

    function _kgApexFlush() {
      _kgApexFlushFrame = 0;
      if (!window.ApexCharts) {
        _kgApexScheduleFlush();
        return;
      }
      _kgApexPending.forEach(function (el) {
        if (!document.contains(el)) {
          _kgApexPending.delete(el);
          return;
        }
        if (el._chart || el._kgApexRendering) {
          _kgApexPending.delete(el);
          return;
        }
        var width = Math.floor(el.getBoundingClientRect().width || el.clientWidth || 0);
        if (width < 32) return;
        _kgApexPending.delete(el);
        if (_kgApexResizeObserver) _kgApexResizeObserver.unobserve(el);
        _kgApexRender(el);
      });
      if (_kgApexPending.size && !_kgApexResizeObserver) {
        setTimeout(_kgApexScheduleFlush, 250);
      }
    }

    function _kgApexReset(el) {
      if (!el || !document.contains(el)) return;
      if (el._kgApexRendering) {
        el._kgApexRerender = true;
        return;
      }
      if (el._chart) {
        try { el._chart.destroy(); } catch (e) {}
        el._chart = null;
      }
      el.innerHTML = '';
      _kgApexQueue(el);
    }

    function _kgApexDiscover(root) {
      if (root.matches && root.matches('.kg-apex[data-apex-b64]')) _kgApexQueue(root);
      if (root.querySelectorAll) {
        root.querySelectorAll('.kg-apex[data-apex-b64]').forEach(_kgApexQueue);
      }
    }

    function _kgApexDispose(root) {
      var nodes = [];
      if (root.matches && root.matches('.kg-apex')) nodes.push(root);
      if (root.querySelectorAll) nodes = nodes.concat(Array.from(root.querySelectorAll('.kg-apex')));
      nodes.forEach(function (el) {
        _kgApexPending.delete(el);
        if (_kgApexResizeObserver) _kgApexResizeObserver.unobserve(el);
        if (el._kgApexRetryTimer) clearTimeout(el._kgApexRetryTimer);
        if (el._chart) {
          try { el._chart.destroy(); } catch (e) {}
          el._chart = null;
        }
      });
    }

    window.kgApex = _kgApexQueue;
    window.kgApexLibraryLoaded = function () {
      _kgApexLibraryUnavailable = false;
      _kgApexLibraryDelay = 100;
      if (_kgApexLibraryTimer) clearTimeout(_kgApexLibraryTimer);
      _kgApexLibraryTimer = 0;
      _kgApexDiscover(document);
      _kgApexScheduleFlush();
    };
    window.kgApexLibraryFailed = function () {
      _kgApexLibraryUnavailable = true;
      console.warn('[kgApex] both ApexCharts CDN sources failed');
      _kgApexPending.forEach(function (el) {
        if (document.contains(el)) {
          el.innerHTML = '<div class="p-4 text-center text-xs text-gray-400 dark:text-gray-500">Chart library unavailable</div>';
        }
      });
    };

    var _kgApexDomObserver = new MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        mutation.removedNodes.forEach(_kgApexDispose);
        mutation.addedNodes.forEach(_kgApexDiscover);
      });
    });
    _kgApexDomObserver.observe(document.documentElement, { childList: true, subtree: true });

    var _themeObserver = new MutationObserver(function () {
      document.querySelectorAll('.kg-apex[data-apex-b64]').forEach(_kgApexReset);
    });
    _themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    if (document.readyState === 'complete' || document.readyState === 'interactive') _kgApexDiscover(document);
    else {
      document.addEventListener('DOMContentLoaded', function () { _kgApexDiscover(document); });
      window.addEventListener('load', function () { _kgApexDiscover(document); });
    }
    if (window.ApexCharts) window.kgApexLibraryLoaded();
    else if (window.kgApexScriptFailed) window.kgApexLibraryFailed();
  </script>
  <style>
    .fade-in { animation: fadeIn 0.15s ease-in; }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
    #sidebar { transform: translateX(-100%); }
    #sidebar.open { transform: translateX(0); }
    #overlay { display: none; }
    #overlay.open { display: block; }
    @media (min-width: 1024px) {
      #sidebar { transform: translateX(0) !important; }
      #overlay { display: none !important; }
    }

    [data-tooltip] { position: relative; cursor: help; }
    [data-tooltip]::after {
      content: attr(data-tooltip);
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      background: #1f2937;
      color: #f9fafb;
      font-size: 0.75rem;
      line-height: 1.4;
      padding: 6px 10px;
      border-radius: 6px;
      white-space: normal;
      max-width: 280px;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.08s ease;
      z-index: 999;
      box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1);
    }
    .dark [data-tooltip]::after {
      background: #374151;
      color: #f3f4f6;
    }
    [data-tooltip]:hover::after { opacity: 1; }

    #content { min-width: 0; max-width: 100%; overflow-x: clip; }
    .kg-chart-grid { min-width: 0; }
    .kg-apex-card {
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
    }
    .kg-apex {
      width: 100% !important;
      max-width: 100%;
      min-width: 0;
      position: relative;

    }
    .kg-apex .apexcharts-canvas {
      max-width: 100% !important;
      margin: 0 auto !important;
    }
    .kg-apex .apexcharts-svg {
      max-width: 100% !important;
    }
    .kg-apex .apexcharts-legend {
      padding: 0 4px !important;
    }

    #kg-progress {
      position: fixed;
      top: 0;
      left: 0;
      width: 0;
      height: 2px;
      opacity: 0;
      pointer-events: none;
      background: var(--kg-signal, #a9ee67);
      box-shadow: 0 0 10px color-mix(in srgb, var(--kg-signal, #a9ee67) 70%, transparent);
      transition: width 180ms ease, opacity 180ms ease;
      z-index: 1000;
    }
    #kg-progress.is-active {
      width: 78%;
      opacity: 1;
    }
    #kg-progress.is-finishing {
      width: 100%;
      opacity: 1;
      transition-duration: 120ms;
    }
    .kg-loading-status {
      display: none;
      align-items: center;
      gap: .35rem;
      margin-left: .75rem;
      color: var(--kg-muted);
      font-size: .68rem;
      white-space: nowrap;
    }
    .kg-loading-status.is-visible { display: inline-flex; }
    .kg-loading-status svg {
      width: .8rem;
      height: .8rem;
      animation: kg-spin .8s linear infinite;
    }
    .kg-action-loading {
      position: relative;
      pointer-events: none;
      cursor: wait !important;
    }
    .kg-action-loading::after {
      content: "";
      display: inline-block;
      width: .8rem;
      height: .8rem;
      margin-left: .45rem;
      vertical-align: -.12rem;
      border: 2px solid currentColor;
      border-right-color: transparent;
      border-radius: 999px;
      animation: kg-spin .8s linear infinite;
    }
    @keyframes kg-spin { to { transform: rotate(360deg); } }
  </style>
  <style>${APP_THEME}</style>
  <script>
    function toggleSidebar(show) {
      document.getElementById('sidebar').classList.toggle('open', show);
      document.getElementById('overlay').classList.toggle('open', show);
    }
    function kgApplyActiveRoute(path) {
      document.querySelectorAll('.kg-nav-link[data-route]').forEach(function (link) {
        var route = link.getAttribute('data-route') || '';
        var active = route === '/v/' ? path === '/v/' : (path === route || path.indexOf(route + '/') === 0);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    }
    window.kgSetActiveRoute = function (path) {
      kgApplyActiveRoute(path || location.pathname);
    };
    (function () {
      var orig = window.fetch ? window.fetch.bind(window) : null;
      var pending = 0;
      function start() {
        pending += 1;
        if (pending === 1 && window.kgStartLoading) window.kgStartLoading();
      }
      function stop() {
        pending = Math.max(0, pending - 1);
        if (pending === 0 && window.kgStopLoading) window.kgStopLoading();
      }
      if (orig) window.fetch = function (url, opts) {
        var parsed = null;
        var internal = false;
        var isGet = !opts || (opts.method || 'GET').toUpperCase() === 'GET';
        try {
          var u = typeof url === 'string' ? url : (url && url.url) || '';
          parsed = new URL(u, location.href);
          internal = parsed.origin === location.origin &&
            (parsed.pathname.startsWith('/v/') || parsed.pathname.startsWith('/api/'));
          if (parsed.pathname.startsWith('/v/') && isGet) {
            var product = localStorage.getItem('kg-product');
            if (product && !parsed.searchParams.has('product')) parsed.searchParams.set('product', product);
            var requestUrl = parsed.toString();
            var displayUrl = new URL(parsed);
            displayUrl.searchParams.delete('datastar');
            if (location.pathname !== displayUrl.pathname || location.search !== displayUrl.search) {
              history.pushState({}, '', displayUrl.pathname + displayUrl.search + displayUrl.hash);
            }
            window.kgSetActiveRoute(displayUrl.pathname);
            if (internal) {
              start();
              return orig(requestUrl, opts).then(function (response) {
                stop();
                return response;
              }, function (error) {
                stop();
                throw error;
              });
            }
            return orig(requestUrl, opts);
          }
        } catch (e) {}
        if (internal) {
          start();
          return orig(url, opts).then(function (response) {
            stop();
            return response;
          }, function (error) {
            stop();
            throw error;
          });
        }
        return orig(url, opts);
      };
    })();
    (function () {
      var current = new URL(location.href);
      if (current.searchParams.has('datastar')) {
        current.searchParams.delete('datastar');
        history.replaceState(history.state, '', current.pathname + current.search + current.hash);
      }
    })();
    document.addEventListener('DOMContentLoaded', function () {
      function readHidden() {
        try { return JSON.parse(localStorage.getItem('kg-nav') || '[]'); } catch (e) { return []; }
      }
      function writeHidden(list) {
        localStorage.setItem('kg-nav', JSON.stringify(Array.from(new Set(list))));
      }
      function applyHidden() {
        var hidden = readHidden();
        document.querySelectorAll('[data-nav]').forEach(function (el) {
          el.style.display = hidden.indexOf(el.getAttribute('data-nav')) !== -1 ? 'none' : '';
        });
      }
      applyHidden();
      function syncChrome() {
        kgApplyActiveRoute(location.pathname);
        var title = document.querySelector('#content h2');
        var titleEl = document.getElementById('kg-route-title');
        var nextTitle = title && title.textContent ? title.textContent.trim() : '';
        if (nextTitle && titleEl && titleEl.textContent !== nextTitle) titleEl.textContent = nextTitle;
        var productSelect = document.getElementById('kg-product-select');
        var scopeChip = document.getElementById('kg-scope-chip');
        if (productSelect && scopeChip) {
          var option = productSelect.options[productSelect.selectedIndex];
          var nextScope = option ? option.textContent : 'All products';
          if (scopeChip.textContent !== nextScope) scopeChip.textContent = nextScope;
        }
      }
      if (document.body) new MutationObserver(syncChrome).observe(document.body, { childList: true, subtree: true });
      syncChrome();
      window.addEventListener('popstate', syncChrome);
      var sel = document.getElementById('kg-product-select');
      if (sel) {
        var saved = localStorage.getItem('kg-product');
        if (saved && sel.querySelector('option[value="' + saved + '"]')) sel.value = saved;
        syncChrome();
        sel.addEventListener('change', function () {
          var u = new URL(location.href);
          if (sel.value) {
            localStorage.setItem('kg-product', sel.value);
            u.searchParams.set('product', sel.value);
          } else {
            localStorage.removeItem('kg-product');
            u.searchParams.delete('product');
          }
          u.searchParams.delete('datastar');
          location.href = u.pathname + u.search;
        });
      }
      document.querySelectorAll('.kg-nav-check').forEach(function (cb) {
        var id = cb.getAttribute('data-nav-id');
        cb.checked = readHidden().indexOf(id) === -1;
        cb.addEventListener('change', function () {
          var hidden = readHidden();
          var i = hidden.indexOf(id);
          if (cb.checked && i !== -1) hidden.splice(i, 1);
          if (!cb.checked && i === -1) hidden.push(id);
          writeHidden(hidden);
          applyHidden();
        });
      });
      document.addEventListener('change', function (e) {
        var sel = e.target;
        if (!sel || !sel.matches || !sel.matches('select[name="product"]')) return;
        if (sel.value) localStorage.setItem('kg-product', sel.value);
        else localStorage.removeItem('kg-product');
        var globalSel = document.getElementById('kg-product-select');
        if (globalSel) globalSel.value = sel.value;
      });
      window.kgProductManage = function () {
        var sel = document.getElementById('kg-product-select');
        var id = sel && sel.value ? sel.value : '';
        location.href = id ? '/v/product/' + id : '/v/products';
      };
      window.kgStartLoading = function () {
        var bar = document.getElementById('kg-progress');
        var status = document.getElementById('kg-loading-status');
        var topbar = document.querySelector('.kg-topbar');
        if (bar) bar.classList.add('is-active');
        if (status) {
          status.classList.add('is-visible');
          status.setAttribute('aria-hidden', 'false');
        }
        if (topbar) topbar.setAttribute('aria-busy', 'true');
      };
      window.kgStopLoading = function () {
        var bar = document.getElementById('kg-progress');
        var status = document.getElementById('kg-loading-status');
        var topbar = document.querySelector('.kg-topbar');
        if (bar) {
          bar.classList.remove('is-active');
          bar.classList.add('is-finishing');
          setTimeout(function () { bar.classList.remove('is-finishing'); }, 180);
        }
        if (status) {
          status.classList.remove('is-visible');
          status.setAttribute('aria-hidden', 'true');
        }
        if (topbar) topbar.setAttribute('aria-busy', 'false');
        document.querySelectorAll('.kg-action-loading').forEach(function (el) {
          el.classList.remove('kg-action-loading');
          el.removeAttribute('aria-busy');
        });
      };
      document.addEventListener('click', function (event) {
        var node = event.target;
        while (node && node !== document.body) {
          if (node.tagName === 'BUTTON' && node.getAttribute('data-on:click')) {
            var action = node.getAttribute('data-on:click') || '';
            var requestAction = action.indexOf('@get') === 0 || action.indexOf('@post') === 0 ||
              action.indexOf('@patch') === 0 || action.indexOf('@put') === 0 || action.indexOf('@delete') === 0;
            if (requestAction) {
              node.classList.add('kg-action-loading');
              node.setAttribute('aria-busy', 'true');
            }
            break;
          }
          node = node.parentElement;
        }
      });
      document.addEventListener('submit', function (event) {
        var form = event.target;
        if (!form || !form.getAttribute || !form.getAttribute('data-on:submit')) return;
        var submit = form.querySelector('button[type="submit"], input[type="submit"]');
        if (submit) {
          submit.classList.add('kg-action-loading');
          submit.setAttribute('aria-busy', 'true');
        }
        form.setAttribute('aria-busy', 'true');
      });
    });
  </script>
</head>
<body class="kg-shell bg-gray-50 dark:bg-gray-950 h-full text-gray-900 dark:text-gray-100">

  <div class="flex h-full">

    <!-- Mobile overlay -->
    <div id="overlay"
         onclick="toggleSidebar(false)"
         class="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm lg:hidden"></div>

    <!-- Sidebar -->
    <aside id="sidebar"
           class="kg-sidebar fixed inset-y-0 left-0 z-40 w-60 flex flex-col
                  bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800
                  transition-transform duration-200">

      <div class="kg-brand flex-shrink-0">
        <span class="kg-brand-mark" aria-hidden="true">K</span>
        <div class="min-w-0 flex-1">
          <h1 class="kg-brand-name">Keygen Dashboard</h1>
          <p class="kg-brand-sub">License control</p>
        </div>
        <button onclick="toggleSidebar(false)" class="p-1.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 lg:hidden">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="kg-scope flex-shrink-0">
        <div class="flex items-center justify-between mb-1.5">
          <label class="kg-scope-label block text-xs font-medium text-gray-500 dark:text-gray-400">Product scope</label>
          <button id="kg-product-manage" onclick="kgProductManage();return false"
             class="px-2 py-1 text-xs font-medium text-gray-600 dark:text-gray-300 border border-gray-300 dark:border-gray-700 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
             title="Edit or delete the selected product">
            Manage
          </button>
        </div>
        <select id="kg-product-select" class="w-full px-2.5 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100">
          <option value="">All products</option>
          ${productOptions}
        </select>
      </div>

      <nav class="kg-nav flex-1 overflow-y-auto p-3 space-y-0.5" aria-label="Primary navigation">
        ${nav}
        <div class="kg-nav-group">
          <p class="kg-nav-heading">Admin</p>
          <a href="/v/settings" onclick="toggleSidebar(false);kgSetActiveRoute('/v/settings');return false" data-nav="settings" data-route="/v/settings" data-on:click="${'@'}get('/v/settings')"
             class="kg-nav-link flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${NAV_ICONS.settings}"/></svg>
            Settings
          </a>
        </div>
      </nav>

      <div class="kg-sidebar-footer p-3 border-t border-gray-200 dark:border-gray-800 flex-shrink-0">
        <button
          onclick="document.getElementById('kg-nav-panel').classList.toggle('hidden');"
          class="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
          <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75"/></svg>
          <span>Customize sidebar</span>
        </button>
        <button
          data-on:click="document.documentElement.classList.toggle('dark'); localStorage.setItem('kg-theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light')"
          class="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
          <svg class="w-4 h-4 dark:hidden flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.005 9.005 0 0012 21a9.005 9.005 0 008.354-5.646z"/></svg>
          <svg class="w-4 h-4 hidden dark:block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/></svg>
          <span class="dark:hidden">Dark mode</span>
          <span class="hidden dark:block">Light mode</span>
        </button>
      </div>
    </aside>

    <!-- Customize sidebar popover -->
    <div id="kg-nav-panel" class="hidden fixed inset-y-0 left-60 z-40 w-60 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col shadow-xl">
      <div class="h-14 flex items-center justify-between px-4 border-b border-gray-200 dark:border-gray-800 flex-shrink-0">
        <h2 class="text-sm font-semibold">Customize sidebar</h2>
        <button onclick="document.getElementById('kg-nav-panel').classList.add('hidden')" class="p-1.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="flex-1 overflow-y-auto p-2 space-y-0.5">
        <p class="text-xs text-gray-500 dark:text-gray-400 px-3 py-2">Show or hide sections in this browser.</p>
        ${navChecks}
      </div>
      <div class="p-3 border-t border-gray-200 dark:border-gray-800 flex-shrink-0">
        <button onclick="document.getElementById('kg-nav-panel').classList.add('hidden')" class="w-full px-3 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-md">Done</button>
      </div>
    </div>

    <!-- Main content (min-w-0 so flex child can shrink; charts need this) -->
    <div class="kg-main flex-1 flex flex-col min-w-0 max-w-full lg:ml-60 overflow-x-hidden">
      <!-- Top bar -->
      <header class="kg-topbar h-14 flex items-center gap-3 px-4 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex-shrink-0" aria-busy="false">
        <div id="kg-progress" aria-hidden="true"></div>
        <button onclick="toggleSidebar(true)" class="p-1.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 lg:hidden">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"/></svg>
        </button>
        <div class="min-w-0">
          <p class="kg-route-kicker">Keygen / Dashboard</p>
          <h2 id="kg-route-title" class="kg-route-title truncate">Dashboard</h2>
        </div>
        <span id="kg-loading-status" class="kg-loading-status" role="status" aria-live="polite" aria-hidden="true">
          <svg fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
          Loading
        </span>
        <span id="kg-scope-chip" class="kg-scope-chip truncate">All products</span>
      </header>

      <!-- Content area -->
      <main class="flex-1 overflow-auto overflow-x-hidden min-w-0 max-w-full" id="content" data-init="${'@'}get('${p}')">
        <div class="flex items-center justify-center h-full text-gray-400">
          <svg class="animate-spin w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
          <span class="text-sm">Loading\u2026</span>
        </div>
      </main>
    </div>
  </div>
  <div id="toast-root" class="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none"></div>
    <script>
      (function () {
        var p = (location.pathname + location.search).startsWith('/v/') ? (location.pathname + location.search) : '/v/';
        history.replaceState(null, '', p);
        window.addEventListener('popstate', function () {
          if (location.pathname.startsWith('/v/')) location.reload();
        });
      })();
      window.showToast = function (msg, type) {
        var root = document.getElementById('toast-root');
        if (!root) return;
        var el = document.createElement('div');
        el.className = 'pointer-events-auto px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium text-white ' +
          (type === 'error' ? 'bg-red-600' : 'bg-gray-900 dark:bg-gray-100 dark:text-gray-900');
        el.textContent = msg;
        root.appendChild(el);
        setTimeout(function () { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, 2200);
        setTimeout(function () { el.remove(); }, 2600);
      };
    </script>
</body>
</html>`;
}

export const pages = new Elysia()
  .get("/", async () => {
    if (!configured) {
      const errHtml = `<!DOCTYPE html>
<html lang="en" class="h-full"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Keygen Dashboard \u2014 Setup</title>
<script src="https://cdn.tailwindcss.com"></script><script>tailwind.config={darkMode:'class'}</script></head>
<body class="bg-gray-50 dark:bg-gray-950 h-full flex items-center justify-center p-4">
<div class="max-w-lg w-full">
  <div class="bg-white dark:bg-gray-900 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-800 p-6 sm:p-8">
    <div class="flex items-center gap-3 mb-6">
      <div class="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0">
        <svg class="w-5 h-5 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
      </div>
      <h1 class="text-lg sm:text-xl font-semibold">Configuration Required</h1>
    </div>
    <p class="text-gray-600 dark:text-gray-400 text-sm mb-5">Set these environment variables before starting:</p>
    <div class="bg-gray-50 dark:bg-gray-800/50 rounded-lg p-3 sm:p-4 font-mono text-xs sm:text-sm space-y-1 overflow-x-auto">
      <p><span class="text-gray-400 dark:text-gray-500">KEYGEN_BASE_URL=</span>https://api.keygen.sh</p>
      <p><span class="text-gray-400 dark:text-gray-500">KEYGEN_ACCOUNT_ID=</span>your-account-id</p>
      <p><span class="text-gray-400 dark:text-gray-500">KEYGEN_ACCOUNT_EMAIL=</span>admin@example.com</p>
      <p><span class="text-gray-400 dark:text-gray-500">KEYGEN_ACCOUNT_PASSWORD=</span>your-password</p>
    </div>
    <p class="text-xs text-gray-500 dark:text-gray-500 mt-5">Copy <code class="px-1 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs">.env.example</code> to <code class="px-1 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs">.env</code></p>
  </div>
</div>
</body></html>`;
      return new Response(errHtml, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    const products = await getProducts().catch(() => [] as KgResource[]);
    return new Response(shell("/v/", products), { headers: { "Content-Type": "text/html; charset=utf-8" } });
  });
