'use strict';

(() => {
  const I18N = window.LAGON_I18N;
  const LANGS = ['de', 'en', 'zh', 'es', 'fr', 'pt', 'ru', 'ja', 'ko'];
  const LANG_CODE = { de: 'DE', en: 'EN', zh: 'ZH', es: 'ES', fr: 'FR', pt: 'PT', ru: 'RU', ja: 'JA', ko: 'KO' };
  const LANG_LOCALE = { de: 'de-DE', en: 'en-US', zh: 'zh-CN', es: 'es-ES', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', ja: 'ja-JP', ko: 'ko-KR' };

  const state = {
    config: null,
    appInfo: null,
    systemInfo: null,
    pathsInfo: null,
    lang: 'de',
    page: 'play',
    loginError: null,
    msError: null,
    maximized: false,
    confirm: null,
    catalog: null,
    catalogError: null,
    catalogLoading: false,
    libraryPromise: null,
    installed: {},
    selected: null,
    variant: {},
    tasks: {},
    errors: {},
    game: { running: false, launching: false, stopping: false, pid: null, startedAt: null, error: null, lastExit: null, lastLog: '', cancelled: false },
    playMenuOpen: false,
    helpOpen: false,
    pageScroll: {},
    palette: { open: false, query: '', active: 0, actions: [], current: [], previousFocus: null },
    visualQuality: 'max',
    social: {
      initStarted: false,
      syncBusy: false,
      lastSync: null,
      ready: false,
      loggedIn: false,
      pendingAccount: false,
      user: null,
      friends: [],
      incoming: [],
      outgoing: [],
      unread: { global: 0, dms: {} },
      latest: { global: 0, dms: {} },
      reads: { global: 0, dms: {} },
      onlineCount: 0,
      info: null,
      syncError: null,
      authTab: 'login',
      authBusy: false,
      authError: null,
      authUsername: '',
      active: { type: 'global', name: null },
      chats: {},
      friendsFilter: '',
      sendBusy: false,
      sendError: null,
      renderedState: null,
      initialSyncDone: false
    },
    ms: { open: false, phase: 'idle', data: null, error: null },
    skin: {
      msg: null,            // { text, cls: '' | 'error' | 'info' }
      busy: false,
      capePattern: 'bolt',
      capeBase: '#8f0f1c',
      capeAccent: '#ffc83d',
      browse: [],
      browsing: false,
      browseLoaded: false,
      browseError: null
    },
    update: { checked: false, available: false, version: null, url: null, size: null, downloading: false, progress: 0, downloaded: false, applied: false, error: null, modal: false, dismissed: false, busy: false },
    mods: {
      key: null,
      tab: 'installed',
      query: '',
      searching: false,
      loadingMore: false,
      results: [],
      searched: false,
      searchError: null,
      filter: '',
      installing: {},
      installingNames: {},
      list: { installed: [], disabled: [], dir: null, fabric: false, mcVersion: null },
      listLoading: false,
      msg: null,
      localBusy: false,
      updates: null,
      updatesLoading: false,
      busyContent: {}
    },
    modpacks: { tab: 'installed', selectedKey: null, detailTab: 'mods', query: '', searching: false, results: [], searched: false, searchError: null, installing: {}, installTasks: {}, msg: null, packs: [], packsLoading: false, wizard: null, gifts: [] },
    extras: { shots: null, shotsLoading: false, shotsError: null, modsKey: null, modsBusy: false }
  };

  const skinView = {
    raf: null,
    yaw: 0.42,
    pitch: 0.06,
    dragging: false,
    auto: true,
    lastX: 0,
    lastY: 0,
    skinTex: null,
    capeTex: null,
    loadToken: 0,
    canvas: null,
    wrap: null,
    onResize: null
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const ICONS = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.4v13.2c0 .8.9 1.3 1.6.9l10.2-6.6c.6-.4.6-1.3 0-1.7L9.6 4.5C8.9 4.1 8 4.6 8 5.4z" fill="currentColor"/></svg>',
    gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="8.5" width="17" height="4" rx="1.2"/><path d="M5 12.5v7.2h14v-7.2M12 8.5v11.2"/><path d="M12 8.5C10.8 5.2 8.9 3.6 7.4 4.2 5.7 4.9 6.1 8.1 8.3 8.5H12zM12 8.5c1.2-3.3 3.1-4.9 4.6-4.3 1.7.7 1.3 3.9-.9 4.3H12z"/></svg>',
    mods: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M4.3 7.7L12 12l7.7-4.3"/><path d="M12 12v8.6"/></svg>',
    versions: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l8.5 4.6L12 12.7 3.5 8.1 12 3.5z"/><path d="M3.5 12.2l8.5 4.6 8.5-4.6"/><path d="M3.5 16.1l8.5 4.6 8.5-4.6"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.1"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M18.5 5.5l-1.9 1.9M7.4 16.6l-1.9 1.9"/></svg>',
    extras: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 3.5l1.9 4.8 4.8 1.9-4.8 1.9L11 16.9l-1.9-4.8-4.8-1.9 4.8-1.9L11 3.5z"/><path d="M18.4 14.6l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9.9-2.2z"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M3.6 12h16.8M12 3.4c2.4 2.3 3.6 5.2 3.6 8.6s-1.2 6.3-3.6 8.6c-2.4-2.3-3.6-5.2-3.6-8.6s1.2-6.3 3.6-8.6z"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8.2" r="3.4"/><path d="M4.8 20c.7-3.6 3.5-5.6 7.2-5.6s6.5 2 7.2 5.6"/></svg>',
    skin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.6 3.5L4 5.9l1.8 4L8 8.8v11.7h8V8.8l2.2 1.1L20 5.9l-4.6-2.4c-.6 1.5-2 2.4-3.4 2.4s-2.8-.9-3.4-2.4z"/></svg>',
    cape: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.2 3.5h9.6l1.6 17-4.1-2.1-2.3 2.1-2.3-2.1-4.1 2.1 1.6-17z"/><path d="M9.4 7.6h5.2"/></svg>',
    upload: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13.6V4.2M6.3 7.7L10 4l3.7 3.7M3.8 16.4h12.4"/></svg>',
    rotate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4.2v4.4h-4.4"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="6.2" y="6.2" width="11.6" height="11.6" rx="2.2" fill="currentColor"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.8h5V7M6.8 7l.9 12.2h8.6L17.2 7"/><path d="M10 10.6v5.4M14 10.6v5.4"/></svg>',
    terminal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.6"/><path d="M7 9.5l3.2 2.6L7 14.7M12.2 15h4.6"/></svg>',
    package: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l8.6 4.6v9.2L12 21.2l-8.6-4.6V7.4L12 2.8z"/><path d="M3.6 7.5L12 12l8.4-4.5"/><path d="M12 12v9"/><path d="M7.6 5.1l8.6 4.7v3.1"/></svg>',
    fire: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2c.9 2.9 3.9 4.4 4.7 7.5 1 3.9-1.3 8.2-4.7 8.2s-5.7-3.4-4.7-7.3c.4-1.6 1.3-2.6 1.6-4.1 1.2.9 1.8 2 2 3.3 1-1.6 1.3-4.6 1.1-7.6z"/><path d="M12 19c1.5 0 2.6-1.4 2.4-2.9"/></svg>',
    zoom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.4"/><path d="M15.6 15.6L20.4 20.4M8.2 10.8h5.2M10.8 8.2v5.2"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.4"/><path d="M15.6 15.6L20.4 20.4"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10z"/></svg>',
    cube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M4.3 7.7L12 12l7.7-4.3"/><path d="M12 12v8.6"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>',
    check: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 10.4l3.8 3.8 7.8-8.4"/></svg>',
    help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M9.4 9.2a2.7 2.7 0 1 1 4.1 2.3c-.9.5-1.5 1.1-1.5 2.2"/><circle cx="12" cy="17" r="0.9" fill="currentColor" stroke="none"/></svg>',
    social: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M2.8 19c.6-3.1 2.9-4.8 6.2-4.8s5.6 1.7 6.2 4.8"/><path d="M16.2 5.4a3 3 0 0 1 0 5.6"/><path d="M17.8 14.4c2 .5 3.3 2 3.7 4.6"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.2h16v10.2H9.2L4.8 19v-3.6H4z"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 11.3L20.5 3.8l-5.4 16.4-3.6-6.4-8-2.5z"/><path d="M11.5 13.8l4.8-5.2"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4.2v4.4h-4.4"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4.5H5.5v15H10"/><path d="M9.5 12h10M15.8 8.2L19.6 12l-3.8 3.8"/></svg>',
    plus: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M10 4.2v11.6M4.2 10h11.6"/></svg>',
    download: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.2v9.4M6.2 9.2l3.8 3.8 3.8-3.8M3.6 16.4h12.8"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.6"/><circle cx="8.6" cy="9.6" r="1.6"/><path d="M4.5 17l4.7-4.6 3.2 3.1 2.5-2.4 4.6 4.3"/></svg>'
  };

  const MAX_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
  const RESTORE_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="3.6" width="6.4" height="6.4" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.15"/><path d="M4.1 3.4V2.7c0-.6.5-1.1 1.1-1.1h3.1c.6 0 1.1.5 1.1 1.1v3.1c0 .6-.5 1.1-1.1 1.1h-.6" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
  const MS_LOGO = '<span class="ms-logo"><i></i><i></i><i></i><i></i></span>';

  // ------------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------------
  function t(key, vars) {
    const parts = key.split('.');
    const lookup = (lang) => parts.reduce((obj, part) => (obj && typeof obj === 'object' ? obj[part] : undefined), I18N[lang]);
    let str = lookup(state.lang);
    if (typeof str !== 'string') str = lookup('en');
    if (typeof str !== 'string') str = key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) str = str.split('{' + k + '}').join(String(v));
    }
    return str;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function cleanError(err) {
    let msg = err && err.message ? err.message : String(err || '');
    msg = msg.replace(/^Error invoking remote method '[^']+':\s*/i, '').replace(/^Error:\s*/i, '').trim();
    return msg || t('errors.unknown');
  }

  function locale() {
    return LANG_LOCALE[state.lang] || 'en-US';
  }
  function gbNumber(mb) {
    return new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(mb / 1024);
  }
  function gbLabel(mb) {
    return gbNumber(mb) + ' GB';
  }

  function cleanLogLine(line) {
    return String(line || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
  }

  function applyStaticText() {
    document.documentElement.lang = LANG_LOCALE[state.lang] || state.lang;
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    const label = $('#side-lang-label');
    if (label) label.textContent = t('langName.' + state.lang);
    const code = $('#side-lang-code');
    if (code) code.textContent = LANG_CODE[state.lang];
    const maxBtn = $('#win-max');
    if (maxBtn) {
      maxBtn.innerHTML = state.maximized ? RESTORE_ICON : MAX_ICON;
      maxBtn.title = t(state.maximized ? 'win.restore' : 'win.max');
    }
    const navShortcuts = ['Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4', 'Ctrl+5', 'Ctrl+6'];
    $$('.nav-item').forEach((b) => {
      const idx = ['play', 'social', 'skin', 'versions', 'settings', 'extras'].indexOf(b.dataset.nav);
      b.title = t('nav.' + b.dataset.nav) + (idx >= 0 && navShortcuts[idx] ? ' (' + navShortcuts[idx] + ')' : '');
    });
    updateAccountWidget();
    updateNavBadges();
    const helpBtn = $('#side-help');
    if (helpBtn) helpBtn.title = t('settings.helpButton') + ' (F1)';
    const cmdBtn = $('#side-cmd');
    if (cmdBtn) cmdBtn.title = t('palette.buttonTip');
    if (state.ms.open) renderModal();
  }

  // ------------------------------------------------------------------------
  // Titlebar
  // ------------------------------------------------------------------------
  function initTitlebar() {
    $('#win-min').addEventListener('click', () => window.lagon.minimize());
    $('#win-max').addEventListener('click', () => window.lagon.toggleMaximize());
    $('#win-close').addEventListener('click', () => window.lagon.close());
    $('#titlebar').addEventListener('dblclick', (e) => {
      if (e.target.closest('.tb-controls')) return;
      window.lagon.toggleMaximize();
    });
    window.lagon.onMaximized((max) => {
      state.maximized = !!max;
      const btn = $('#win-max');
      if (!btn) return;
      btn.innerHTML = state.maximized ? RESTORE_ICON : MAX_ICON;
      btn.title = t(state.maximized ? 'win.restore' : 'win.max');
    });
  }

  // ------------------------------------------------------------------------
  // Onboarding (Sprachwahl beim ersten Start)
  // ------------------------------------------------------------------------
  function initOnboarding() {
    $$('.lang-card').forEach((card) => {
      card.addEventListener('click', () => {
        state.lang = card.dataset.lang;
        $$('.lang-card').forEach((c) => {
          const on = c === card;
          c.classList.toggle('selected', on);
          c.setAttribute('aria-checked', on ? 'true' : 'false');
        });
        applyStaticText();
      });
    });
    $('#continue-btn').addEventListener('click', finishOnboarding);
  }

  async function finishOnboarding() {
    const btn = $('#continue-btn');
    if (btn.disabled) return;
    btn.disabled = true;
    state.config = await window.lagon.setConfig({ language: state.lang });
    const onb = $('#onboarding');
    onb.classList.add('leaving');
    await sleep(260);
    onb.classList.add('hidden');
    onb.classList.remove('leaving');
    btn.disabled = false;
    enterShell();
  }

  function enterShell() {
    $('#shell').classList.remove('hidden');
    applyStaticText();
    renderNav();
    renderPage(state.page);
    loadLibrary();
    initSocial();
  }

  // ------------------------------------------------------------------------
  // Navigation
  // ------------------------------------------------------------------------
  function initNav() {
    $$('.nav-item').forEach((btn) => btn.addEventListener('click', () => go(btn.dataset.nav)));
  }

  function go(page, opts = {}) {
    if (page === state.page) {
      if (page === 'versions' && !(opts && (opts.packTab || opts.packKey))) {
        const mp = state.modpacks;
        if (mp.tab !== 'installed' || mp.selectedKey) {
          mp.tab = 'installed';
          mp.selectedKey = null;
          mp.detailTab = 'mods';
          mp.msg = null;
          renderPage('versions');
          loadModpacks();
          const mainEl = $('#main');
          if (mainEl) mainEl.scrollTop = state.pageScroll.versions || 0;
        }
      }
      return;
    }
    const mainEl = $('#main');
    if (mainEl && state.page) state.pageScroll[state.page] = mainEl.scrollTop;
    if (state.page === 'skin') stopSkinViewer();
    state.page = page;
    if (page !== 'play') state.playMenuOpen = false;
    if (state.playMenuEsc) { document.removeEventListener('keydown', state.playMenuEsc); state.playMenuEsc = null; }
    state.loginError = null;
    state.msError = null;
    if (page === 'skin') state.skin.msg = null;
    if (page === 'versions') {
      // Alles rund um Versionen & Modpacks laeuft ueber die Versions-Seite.
      state.modpacks.tab = (opts && opts.packTab) ? opts.packTab : 'installed';
      state.modpacks.selectedKey = (opts && opts.packKey) ? opts.packKey : null;
      state.modpacks.detailTab = 'mods';
      state.modpacks.msg = null;
      if (state.modpacks.tab === 'create' && !state.modpacks.wizard) state.modpacks.wizard = defaultWizard();
      if (opts && opts.packKey) {
        state.mods.key = opts.packKey;
        state.mods.tab = 'installed';
        state.mods.msg = null;
        state.mods.updates = null;
        state.mods.results = [];
        state.mods.searched = false;
        state.mods.query = '';
        state.mods.list = { installed: [], disabled: [], dir: null, fabric: false, mcVersion: null };
        state.pageScroll.versions = 0;
      }
    }
    renderNav();
    renderPage(page);
    if (mainEl) {
      const top = state.pageScroll[page] || 0;
      mainEl.scrollTop = top;
    }
    if (page === 'play' || page === 'versions') loadLibrary();
    if (page === 'social') syncSocial();
    if (page === 'mods') loadMods();
    if (page === 'versions') {
      loadModpacks();
      if (opts && (opts.packTab || opts.packKey)) {
        setTimeout(() => {
          const el = document.getElementById('versions-modpacks');
          if (el) el.scrollIntoView({ behavior: state.visualQuality === 'off' ? 'auto' : 'smooth', block: 'start' });
          else { const m = document.getElementById('main'); if (m) m.scrollTop = 0; }
        }, 80);
      }
    }
  }

  function renderNav() {
    $$('.nav-item').forEach((b) => {
      const on = b.dataset.nav === state.page;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $$('.page').forEach((p) => p.classList.toggle('hidden', p.dataset.page !== state.page));
  }

  // ------------------------------------------------------------------------
  // Library data (catalog + installed instances)
  // ------------------------------------------------------------------------
  function loadLibrary() {
    if (state.libraryPromise) return state.libraryPromise;
    state.catalogLoading = true;
    state.catalogError = null;
    if (state.page === 'versions' && !state.catalog) renderPage('versions');
    const p = (async () => {
      try {
        const res = await window.lagon.getCatalog();
        state.catalog = res.catalog;
        state.installed = res.installed || {};
        state.selected = res.selected || null;
        if (state.config) state.config.selectedVersion = state.selected;
        state.catalogError = null;
        setTimeout(() => { autoInstallMissingVersions(); }, 700);
      } catch (err) {
        state.catalogError = cleanError(err);
      } finally {
        state.catalogLoading = false;
      }
      if (state.page === 'play' || state.page === 'versions') renderPage(state.page);
    })();
    state.libraryPromise = p;
    p.finally(() => { state.libraryPromise = null; });
    return p;
  }

  let autoInstallRunning = false;
  async function autoInstallMissingVersions() {
    if (autoInstallRunning) return;
    if (state.appInfo && state.appInfo.smoke) return;
    if (!Array.isArray(state.catalog) || !state.catalog.length) return;
    autoInstallRunning = true;
    try {
      for (const v of state.catalog) {
        if (v.autoInstall === false) continue;
        const fabricDefault = !!v.fabricSupported;
        const choice = state.variant[v.id] || (fabricDefault ? 'fabric' : 'vanilla');
        const useFabric = fabricDefault && choice !== 'vanilla';
        const key = useFabric ? `${v.id}-fabric` : v.id;
        if (state.installed && state.installed[key]) continue;
        if (state.tasks[key] && !state.tasks[key].done) continue;
        await startInstall(key, v.id, useFabric);
      }
    } finally {
      autoInstallRunning = false;
    }
  }

  async function retryLibrary() {
    state.catalogError = null;
    state.catalog = null;
    state.catalogLoading = false;
    if (state.page === 'versions') renderPage('versions');
    await loadLibrary();
  }

  function installedKeysSorted() {
    return Object.keys(state.installed || {}).sort((a, b) => String(state.installed[b].installedAt || '').localeCompare(String(state.installed[a].installedAt || '')));
  }

  function selectedInstance() {
    if (state.selected && state.installed && state.installed[state.selected]) return state.installed[state.selected];
    return null;
  }

  // ------------------------------------------------------------------------
  // Pages
  // ------------------------------------------------------------------------
  function renderPage(page) {
    const section = $(`.page[data-page="${page}"]`);
    if (!section) return;
    if (page === 'play') {
      stopSkinViewer();
      section.innerHTML = playHtml();
      bindPlay(section);
    } else if (page === 'versions') {
      stopSkinViewer();
      renderVersions(section);
    } else if (page === 'settings') {
      stopSkinViewer();
      section.innerHTML = settingsHtml();
      bindSettings(section);
    } else if (page === 'skin') {
      renderSkin(section);
    } else if (page === 'mods') {
      renderMods(section);
    } else if (page === 'social') {
      stopSkinViewer();
      renderSocial(section);
    } else if (page === 'extras') {
      stopSkinViewer();
      renderExtras(section);
    } else {
      stopSkinViewer();
      section.innerHTML = soonHtml(page);
    }
  }

  function refreshAll() {
    applyStaticText();
    renderPage(state.page);
  }

  // ------------------------------------------------------------------------
  // Spielen
  // ------------------------------------------------------------------------
  function playStatus(selectedInfo, signed) {
    const g = state.game;
    if (g.launching) return { cls: 'working', text: t(g.stopping ? 'play.stopping' : 'play.launching') };
    if (g.running) return { cls: 'running', text: t(g.stopping ? 'play.stopping' : 'play.running') };
    if (g.cancelled) return { cls: 'muted', text: t('play.cancelled') };
    if (g.error) return { cls: 'error', text: g.error };
    if (g.lastExit && g.lastExit.stopped) return { cls: 'muted', text: t('play.stopped') };
    if (g.lastExit && g.lastExit.code !== 0) {
      return { cls: 'error', text: t('play.gameExited', { code: g.lastExit.code == null ? '?' : g.lastExit.code }) + ' ' + t('play.crashHint') };
    }
    if (!selectedInfo) return { cls: 'muted', text: t('play.needVersion') };
    if (!signed) return { cls: 'muted', text: t('play.launchHint') };
    return { cls: 'ready', text: t('play.readyHint') };
  }

  function playHtml() {
    const profile = state.config && state.config.profile;
    const signed = !!(profile && profile.name && (profile.type === 'offline' || profile.type === 'microsoft'));
    const keys = installedKeysSorted();
    let selectedKey = state.selected && state.installed[state.selected] ? state.selected : (keys[0] || null);
    const selectedInfo = selectedKey ? state.installed[selectedKey] : null;
    const title = signed ? t('play.welcome', { name: profile.name }) : t('play.welcomeGuest');
    const g = state.game;
    const status = playStatus(selectedInfo, signed);
    const canPlay = signed && !!selectedInfo && !g.launching && !g.running;
    const canStop = !g.stopping && (g.launching || g.running);
    const playLabel = g.stopping ? t('play.stopping') : (g.launching ? t('play.launching') : (g.running ? t('play.running') : t('play.launch')));
    const selectedIsPack = !!(selectedInfo && selectedInfo.modpack);
    const selectedPackName = selectedIsPack ? (selectedInfo.modpack.name || selectedInfo.modpack.title || selectedInfo.modpack.slug || '') : '';
    const selectedLoader = selectedInfo
      ? (selectedInfo.fabric ? 'Fabric' + (selectedInfo.loaderVersion ? ' ' + selectedInfo.loaderVersion : '') : t('play.vanillaTag'))
      : '';
    const versionHint = selectedInfo
      ? (selectedIsPack
        ? `${t('play.modpackTag')} · ${selectedPackName} · ${selectedInfo.mcVersion} · ${selectedLoader}`
        : selectedLoader)
      : t('play.noVersionSub');

    const labelFor = (key) => {
      const info = state.installed[key];
      if (!info) return key;
      if (info.modpack) {
        const packName = info.modpack.name || info.modpack.title || info.modpack.slug || key;
        return `${packName} · ${info.mcVersion}${info.modpack.gift ? ' · ' + t('modpacks.giftTag') : ''}`;
      }
      return `${info.mcVersion}${info.fabric ? ' · Fabric' : ''}`;
    };
    const metaFor = (key) => {
      const info = state.installed[key];
      if (!info) return '';
      if (info.modpack) {
        return [t('play.modpackTag'), info.mcVersion, info.fabric ? 'Fabric' + (info.loaderVersion ? ' ' + info.loaderVersion : '') : t('play.vanillaTag')].join(' · ');
      }
      return info.fabric ? 'Fabric' + (info.loaderVersion ? ' ' + info.loaderVersion : '') : t('play.vanillaTag');
    };
    const rowFor = (key) => {
      const active = key === selectedKey;
      return `<button class="version-option${active ? ' active' : ''}" type="button" role="option" aria-selected="${active ? 'true' : 'false'}" data-play-version="${escapeHtml(key)}">
        <span class="vo-check">${active ? ICONS.check : ''}</span>
        <span class="vo-txt"><span class="vo-name">${escapeHtml(labelFor(key))}</span><span class="vo-meta">${escapeHtml(metaFor(key))}</span></span>
      </button>`;
    };
    const normalKeys = keys.filter((k) => state.installed[k] && !state.installed[k].modpack);
    const packKeys = keys.filter((k) => state.installed[k] && state.installed[k].modpack);
    const menuGroups = [];
    if (normalKeys.length) menuGroups.push(`<div class="version-menu-group"><div class="version-menu-label">${escapeHtml(t('play.versionsGroup'))}</div>${normalKeys.map(rowFor).join('')}</div>`);
    if (packKeys.length) menuGroups.push(`<div class="version-menu-group"><div class="version-menu-label">${escapeHtml(t('play.modpacksGroup'))}</div>${packKeys.map(rowFor).join('')}</div>`);
    const selectedLabel = selectedKey ? labelFor(selectedKey) : t('play.noVersion');
    const menuOpen = !!state.playMenuOpen && keys.length > 0;
    const menuHtml = menuOpen ? `
      <div class="version-menu-backdrop" id="play-version-backdrop"></div>
      <div class="version-menu" id="play-version-menu" role="listbox" aria-label="${escapeHtml(t('play.version'))}">${menuGroups.join('')}</div>` : '';

    const statusIcon = status.cls === 'error'
      ? '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7.2"/><path d="M10 6.2v4.6M10 13.6v.2"/></svg>'
      : (status.cls === 'ready' ? `<span class="status-dot"></span>` : '');

    const accountHtml = signed ? signedHtml(profile) : `
      <button class="btn-ms" id="ms-login-btn" type="button"${state.ms.phase === 'starting' ? ' disabled' : ''}>
        ${MS_LOGO}
        <span>${escapeHtml(state.ms.phase === 'starting' ? t('account.msStarting') : t('account.ms'))}</span>
      </button>
      ${state.msError ? `<div class="ms-error"><span>${escapeHtml(state.msError)}</span>${!state.config.clientId ? `<button class="link-btn" id="ms-goto-settings" type="button">${escapeHtml(t('account.msSettings'))}</button>` : ''}</div>` : ''}
      <div class="divider">${escapeHtml(t('account.or'))}</div>
      ${offlineFormHtml()}`;

    return `
      <div class="page-head">
        <h2>${escapeHtml(t('play.title'))}</h2>
        <p>${escapeHtml(t('play.sub'))}</p>
      </div>
      <div class="play-grid">
        <div class="card hero">
          <img class="hero-mark" src="../../assets/lagon-icon-white.svg" alt="">
          <div class="hero-top">
            <span class="chip"><span class="dot"></span>Lagon Client</span>
            <span class="chip gold">Blitz</span>
          </div>
          <h3 class="hero-title">${escapeHtml(title)}</h3>
          <div class="field-label">${escapeHtml(t('play.version'))}</div>
          <div class="version-box${menuOpen ? ' open' : ''}${keys.length ? '' : ' disabled'}" id="play-version-box" role="button" tabindex="${keys.length ? '0' : '-1'}" aria-haspopup="listbox" aria-expanded="${menuOpen ? 'true' : 'false'}" title="${escapeHtml(t('play.versionPick'))}">
            <span class="v-ico">${ICONS.cube}</span>
            <div class="v-txt">
              <div class="version-name">${escapeHtml(selectedLabel)}</div>
              <div class="version-hint">${escapeHtml(versionHint)}</div>
            </div>
            <span class="v-chev">${ICONS.chevron}</span>
          </div>
          ${keys.length ? '' : `<button class="btn btn-ghost hero-cta" id="goto-versions" type="button">${ICONS.download}<span>${escapeHtml(t('play.gotoVersions'))}</span></button>`}
          ${selectedIsPack ? `<button class="btn btn-ghost hero-cta play-manage-pack" id="play-manage-pack" type="button">${ICONS.settings}<span>${escapeHtml(t('play.managePack'))}</span></button>` : ''}
          <button class="btn-play${canStop ? ' stop' : ''}" id="play-btn" type="button"${canStop ? '' : (canPlay ? '' : ' disabled')}>
            ${canStop ? ICONS.stop : ICONS.play}<span>${escapeHtml(playLabel)}</span>
          </button>
          <div class="game-status-row">
            <div class="game-status ${status.cls}" id="game-status">${statusIcon}<span>${escapeHtml(status.text)}</span></div>
            ${(g.launching || g.running || g.lastExit || g.error || g.cancelled) ? `<button class="btn-console" id="show-console-btn" type="button" title="${escapeHtml(t('play.showConsoleHint'))}">${ICONS.terminal}<span>${escapeHtml(t('play.showConsole'))}</span></button>` : ''}
          </div>
          <div class="game-logline" id="game-logline">${(g.launching || g.running) && g.lastLog ? escapeHtml(g.lastLog) : ''}</div>
        </div>

        <div class="card account-card">
          <div class="acc-head">
            <div class="acc-ico">${ICONS.user}</div>
            <div>
              <div class="acc-title">${escapeHtml(t('account.title'))}</div>
              <p class="acc-sub">${escapeHtml(t('account.sub'))}</p>
            </div>
          </div>
          ${accountHtml}
          <button class="lagon-account-link" id="play-lagon-account" type="button" title="${escapeHtml(t('social.buttonTip'))}">
            <span class="lagon-account-ico">${ICONS.social}</span>
            <span class="lagon-account-txt">${escapeHtml(state.social.loggedIn && state.social.user ? t('social.playLink', { name: state.social.user.username }) : t('social.playLinkGuest'))}</span>
            <span class="lagon-account-open">${escapeHtml(t('social.open'))}</span>
          </button>

        </div>
      </div>
      ${menuHtml}`;
  }

  function offlineFormHtml() {
    return `
      <form id="offline-form" novalidate autocomplete="off">
        <label class="offline-label" for="offline-name">${escapeHtml(t('account.offline'))}</label>
        <div class="offline-form">
          <input class="text-input" id="offline-name" type="text" maxlength="16" spellcheck="false"
                 placeholder="${escapeHtml(t('account.offlinePlaceholder'))}">
          <button class="btn btn-cyan" type="submit">${escapeHtml(t('account.offlineBtn'))}</button>
        </div>
        <div class="offline-error" id="offline-error">${state.loginError ? escapeHtml(t(state.loginError)) : ''}</div>
        <p class="offline-note">${escapeHtml(t('account.offlineNote'))}</p>
      </form>`;
  }

  function signedHtml(profile) {
    const initial = (profile.name || '?').trim().charAt(0).toUpperCase() || '?';
    const isMs = profile.type === 'microsoft';
    return `
      <div class="acc-signed">
        <div class="avatar${isMs ? ' ms' : ''}">${escapeHtml(initial)}</div>
        <div class="acc-who">
          <div class="who-label">${escapeHtml(t('account.signedIn'))}</div>
          <div class="who-name"><span>${escapeHtml(profile.name)}</span><span class="tag ${isMs ? 'ms' : 'offline'}">${escapeHtml(isMs ? t('account.msTag') : t('account.offlineTag'))}</span></div>
        </div>
      </div>
      <div class="acc-signed-actions">
        <button class="btn btn-ghost" id="logout-btn" type="button">${escapeHtml(t('account.logout'))}</button>
      </div>`;
  }

  function showLoginError(section, key) {
    state.loginError = key;
    const box = $('#offline-error', section);
    if (box) box.textContent = key ? t(key) : '';
    const input = $('#offline-name', section);
    if (input && key) input.focus();
  }

  function bindPlay(section) {
    const consoleBtn = $('#show-console-btn', section);
    if (consoleBtn) consoleBtn.addEventListener('click', () => { window.lagon.showConsole().catch(() => {}); });
    const versionBox = $('#play-version-box', section);
    if (versionBox) {
      const toggleMenu = (next) => {
        state.playMenuOpen = next != null ? next : !state.playMenuOpen;
        renderPage('play');
      };
      versionBox.addEventListener('click', () => {
        if (versionBox.classList.contains('disabled')) return;
        toggleMenu();
      });
      versionBox.addEventListener('keydown', (e) => {
        if (versionBox.classList.contains('disabled')) return;
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
          e.preventDefault();
          toggleMenu(true);
        }
      });
    }
    const menu = $('#play-version-menu', section);
    if (menu) {
      const placeMenu = () => {
        if (!versionBox) return;
        const r = versionBox.getBoundingClientRect();
        const width = Math.max(240, r.width);
        let left = Math.min(r.left, window.innerWidth - width - 12);
        left = Math.max(12, left);
        const below = window.innerHeight - r.bottom - 14;
        const maxH = Math.min(340, Math.max(140, below));
        menu.style.left = left + 'px';
        menu.style.width = width + 'px';
        menu.style.maxHeight = maxH + 'px';
        menu.style.top = (r.bottom + 8) + 'px';
      };
      placeMenu();
      $$('[data-play-version]', menu).forEach((btn) => {
        btn.addEventListener('click', async () => {
          const key = btn.dataset.playVersion;
          state.playMenuOpen = false;
          try {
            const cfg = await window.lagon.selectVersion(key || null);
            state.config = cfg;
            state.selected = cfg.selectedVersion || null;
          } catch (err) {
            state.game.error = cleanError(err);
          }
          renderPage('play');
        });
      });
    }
    const backdrop = $('#play-version-backdrop', section);
    if (backdrop) backdrop.addEventListener('click', () => { state.playMenuOpen = false; renderPage('play'); });
    if (state.playMenuEsc) { document.removeEventListener('keydown', state.playMenuEsc); state.playMenuEsc = null; }
    if (state.playMenuOpen) {
      const onEsc = (e) => {
        if (e.key === 'Escape') {
          state.playMenuOpen = false;
          document.removeEventListener('keydown', onEsc);
          state.playMenuEsc = null;
          renderPage('play');
        }
      };
      state.playMenuEsc = onEsc;
      document.addEventListener('keydown', onEsc);
    }
    const goto = $('#goto-versions', section);
    if (goto) goto.addEventListener('click', () => go('versions'));
    const managePack = $('#play-manage-pack', section);
    if (managePack) managePack.addEventListener('click', () => {
      const key = state.selected;
      if (key) go('versions', { packKey: key });
    });
    const playBtn = $('#play-btn', section);
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        const g = state.game;
        if (g.launching || g.running) { stopLaunch(); return; }
        startLaunch();
      });
    }

    const form = $('#offline-form', section);
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = $('#offline-name', section);
        const name = (input.value || '').trim();
        if (!name) return showLoginError(section, 'account.errEmpty');
        if (name.length < 3) return showLoginError(section, 'account.errShort');
        if (name.length > 16) return showLoginError(section, 'account.errLong');
        if (!/^[A-Za-z0-9_.]+$/.test(name)) return showLoginError(section, 'account.errChars');
        state.loginError = null;
        state.config = await window.lagon.setConfig({ profile: { type: 'offline', name } });
        renderPage('play');
      });
    }
    const msBtn = $('#ms-login-btn', section);
    if (msBtn) msBtn.addEventListener('click', startMicrosoftLogin);
    const lagonAccLink = $('#play-lagon-account', section);
    if (lagonAccLink) lagonAccLink.addEventListener('click', () => go('social'));
    const msSettings = $('#ms-goto-settings', section);
    if (msSettings) msSettings.addEventListener('click', () => go('settings'));
    const logout = $('#logout-btn', section);
    if (logout) {
      logout.addEventListener('click', async () => {
        state.loginError = null;
        state.msError = null;
        state.ms = { open: false, phase: 'idle', data: null, error: null };
        renderModal();
        try { state.config = await window.lagon.logout(); } catch (err) { state.game.error = cleanError(err); }
        renderPage('play');
      });
    }
  }

  async function startLaunch() {
    const g = state.game;
    if (g.launching || g.running) return;
    g.launching = true;
    g.stopping = false;
    g.cancelled = false;
    g.error = null;
    g.lastExit = null;
    g.lastLog = '';
    if (state.page === 'play') renderPage('play');
    try {
      const res = await window.lagon.launchGame();
      state.game.launching = false;
      state.game.stopping = false;
      if (res && res.cancelled) {
        state.game.running = false;
        state.game.cancelled = true;
      } else {
        state.game.running = !!(res && res.running);
        state.game.pid = res && res.pid ? res.pid : null;
        state.game.startedAt = res && res.startedAt ? res.startedAt : null;
        if (state.config && res && res.playedVersions && typeof res.playedVersions === 'object') state.config.playedVersions = res.playedVersions;
        if (res && res.early) {
          state.game.lastExit = { code: res.code, signal: res.signal || null, stopped: false };
          state.game.lastLog = (res.tail || []).slice(-1)[0] || '';
          if (res.code !== 0) state.game.error = t('play.gameExited', { code: res.code == null ? '?' : res.code }) + ' ' + t('play.crashHint');
        }
      }
    } catch (err) {
      state.game.launching = false;
      state.game.running = false;
      state.game.stopping = false;
      state.game.error = cleanError(err);
    }
    if (state.page === 'play') renderPage('play');
  }

  async function stopLaunch() {
    const g = state.game;
    if (g.stopping) return;
    if (g.running) {
      g.stopping = true;
      if (state.page === 'play') renderPage('play');
      try {
        await window.lagon.stopGame();
      } catch (err) {
        g.stopping = false;
        g.error = cleanError(err);
        if (state.page === 'play') renderPage('play');
      }
      return;
    }
    if (g.launching) {
      g.stopping = true;
      if (state.page === 'play') renderPage('play');
      try { await window.lagon.cancelLaunch(); } catch { /* ignore */ }
      // Das Ergebnis kommt aus dem laufenden launchGame()-Promise (res.cancelled → Status „Start abgebrochen“).
    }
  }

  // ------------------------------------------------------------------------
  // Versionen
  // ------------------------------------------------------------------------
  function renderVersions(section) {
    if (!section) return;
    const mp = state.modpacks;
    if (mp.tab === 'create' && !mp.wizard) mp.wizard = defaultWizard();
    const packs = mp.packs || [];
    const installedIds = {};
    for (const p of packs) {
      if (p.modpack && p.modpack.slug) installedIds[p.modpack.slug] = true;
    }
    mp.installedIds = installedIds;
    if (mp.selectedKey && packs.length && !packs.some((p) => (p.key || p.id) === mp.selectedKey)) mp.selectedKey = null;
    section.innerHTML = versionsHtml();
    bindVersions(section);
    bindModpacks(section);
    if (!state.catalog && !state.catalogLoading) loadLibrary();
    if (mp.tab === 'installed' && mp.selectedKey && (mp.detailTab || 'mods') !== 'settings') {
      const key = mp.selectedKey;
      if (state.mods.key !== key) {
        state.mods.key = key;
        state.mods.tab = 'installed';
        state.mods.msg = null;
        state.mods.updates = null;
        state.mods.results = [];
        state.mods.searched = false;
        state.mods.query = '';
        state.mods.list = { installed: [], disabled: [], dir: null, fabric: false, mcVersion: null };
      }
      loadMods().catch(() => {});
    }
  }

  function phaseText(task) {
    const phase = (task && task.phase) || 'prepare';
    const label = t('versions.phases.' + phase) || phase;
    if (task && task.total > 1) {
      if (task.bytesTotal) {
        return `${label} · ${task.current || 0} / ${task.total} · ${Math.round((task.bytes || 0) / 1048576)} / ${Math.round(task.bytesTotal / 1048576)} MB`;
      }
      return `${label} · ${task.current || 0} / ${task.total}`;
    }
    return label;
  }

  function taskPercent(task) {
    if (!task) return 0;
    if (task.done) return 100;
    if (task.total > 1) return Math.min(100, Math.round(((task.current || 0) / task.total) * 100));
    if (task.phase === 'prepare') return 3;
    return 6;
  }

  function versionCardHtml(v) {
    const fabricSupported = !!v.fabricSupported;
    const choice = state.variant[v.id] || (fabricSupported ? 'fabric' : 'vanilla');
    const key = choice === 'fabric' ? `${v.id}-fabric` : v.id;
    const installedInfo = state.installed[key];
    const selected = state.selected === key;
    const task = state.tasks[key];
    const installing = !!(task && !task.done);
    const err = state.errors[key];
    const sub = v.latest ? `${v.channel} · ${t('versions.latest')}` : (v.channel !== v.id ? v.channel : t('versions.release'));
    const pct = taskPercent(task);

    return `
      <article class="card version-card" data-version="${escapeHtml(v.id)}">
        <div class="vc-top">
          <div class="vc-mark${choice === 'fabric' ? ' fabric' : ''}">${ICONS.cube}</div>
          <div class="vc-heading">
            <div class="vc-name">${escapeHtml(v.id)}</div>
            <div class="vc-sub">${escapeHtml(sub)}</div>
          </div>
          <div class="vc-chips">
            ${installedInfo ? `<span class="chip ok">${escapeHtml(t('versions.installed'))}</span>` : ''}
          </div>
        </div>
        ${fabricSupported ? `
          <div class="seg vc-toggle" role="group" aria-label="${escapeHtml(t('play.version'))}">
            <button class="seg-btn${choice === 'fabric' ? ' active' : ''}" type="button" data-variant="fabric" data-for="${escapeHtml(v.id)}"${installing ? ' disabled' : ''}>
              <span class="code">F</span>${escapeHtml(t('versions.fabric'))}
            </button>
            <button class="seg-btn${choice === 'vanilla' ? ' active' : ''}" type="button" data-variant="vanilla" data-for="${escapeHtml(v.id)}"${installing ? ' disabled' : ''}>
              <span class="code">V</span>${escapeHtml(t('versions.vanilla'))}
            </button>
          </div>
          <p class="vc-desc">${escapeHtml(choice === 'fabric' ? t('versions.fabricHint') : t('versions.vanillaHint'))}</p>
        ` : `
          <div class="vc-vanilla-row"><span class="chip plain">${escapeHtml(t('versions.vanilla'))}</span></div>
          <p class="vc-desc">${escapeHtml(t('versions.vanillaHint'))}</p>
        `}
        ${installing ? `
          <div class="task-box" data-task-progress="${escapeHtml(key)}">
            <div class="task-line"><span class="task-detail">${escapeHtml(phaseText(task))}</span><span class="task-pct">${pct}%</span></div>
            <div class="task-bar"><div class="task-fill" style="width:${pct}%"></div></div>
          </div>` : ''}
        ${err ? `<div class="vc-error">${escapeHtml(t('versions.taskError', { error: err }))}</div>` : ''}
        <div class="vc-actions">
          ${installedInfo
            ? (selected
              ? `<button class="btn vc-selected" type="button" disabled>${ICONS.check}<span>${escapeHtml(t('versions.selected'))}</span></button>`
              : `<button class="btn btn-cyan" type="button" data-select-key="${escapeHtml(key)}">${escapeHtml(t('versions.select'))}</button>`)
            : `<button class="btn btn-cyan" type="button" data-install-key="${escapeHtml(key)}" data-install-mc="${escapeHtml(v.id)}" data-install-fabric="${choice === 'fabric' ? '1' : '0'}"${installing ? ' disabled' : ''}>${ICONS.download}<span>${escapeHtml(installing ? t('versions.installing') : t('versions.install'))}</span></button>`}
        </div>
      </article>`;
  }

  function versionsHtml() {
    const mp = state.modpacks;
    const packs = mp.packs || [];
    const detailMode = !!(mp.tab === 'installed' && mp.selectedKey && packs.some((p) => (p.key || p.id) === mp.selectedKey));
    const head = `
      <div class="page-head">
        <h2>${escapeHtml(t('versions.title'))}</h2>
        <p>${escapeHtml(t('versions.sub'))}</p>
      </div>`;
    if (detailMode) {
      return `<div class="versions-page">${head}<div class="modpacks-page">${packsHtml()}</div></div>`;
    }
    let catalogBlock;
    if (state.catalogError) {
      catalogBlock = `
        <div class="card soon-card versions-state">
          <div class="soon-ico">${ICONS.versions}</div>
          <h3 class="soon-title">${escapeHtml(t('versions.loadError', { error: state.catalogError }))}</h3>
          <button class="btn btn-cyan" id="versions-retry" type="button">${escapeHtml(t('versions.retry'))}</button>
        </div>`;
    } else if (!state.catalog) {
      catalogBlock = `
        <div class="card soon-card versions-state">
          <div class="soon-ico"><span class="spinner big"></span></div>
          <h3 class="soon-title">${escapeHtml(t('versions.loading'))}</h3>
        </div>`;
    } else {
      catalogBlock = `
        <div class="versions-grid">${state.catalog.map(versionCardHtml).join('')}</div>
        <p class="versions-note">${escapeHtml(t('versions.note'))}</p>`;
    }
    return `
      <div class="versions-page">
        ${head}
        <div class="versions-section">${catalogBlock}</div>
        <div class="versions-modpacks" id="versions-modpacks">
          <div class="versions-modpacks-head">
            <div class="vmh-ico">${ICONS.package}</div>
            <div class="vmh-txt">
              <h3>${escapeHtml(t('modpacks.title'))}</h3>
              <p>${escapeHtml(t('modpacks.sub'))}</p>
            </div>
          </div>
          <div class="modpacks-page">${packsHtml()}</div>
        </div>
      </div>`;
  }

  function bindVersions(section) {
    const wrap = $('.versions-page', section);
    if (!wrap) return;
    const retry = $('#versions-retry', section);
    if (retry) retry.addEventListener('click', retryLibrary);
    wrap.addEventListener('click', async (e) => {
      const variantBtn = e.target.closest('[data-variant]');
      if (variantBtn) {
        state.variant[variantBtn.dataset.for] = variantBtn.dataset.variant;
        renderPage('versions');
        return;
      }
      const installBtn = e.target.closest('[data-install-key]');
      if (installBtn) {
        const key = installBtn.dataset.installKey;
        startInstall(key, installBtn.dataset.installMc, installBtn.dataset.installFabric === '1');
        return;
      }
      const selectBtn = e.target.closest('[data-select-key]');
      if (selectBtn) {
        try {
          const cfg = await window.lagon.selectVersion(selectBtn.dataset.selectKey);
          state.config = cfg;
          state.selected = cfg.selectedVersion || null;
        } catch (err) {
          state.errors[selectBtn.dataset.selectKey] = cleanError(err);
        }
        if (state.page === 'versions') renderPage('versions');
      }
    });
  }

  async function startInstall(key, mcVersion, fabric) {
    if (state.tasks[key] && !state.tasks[key].done) return;
    state.errors[key] = null;
    state.tasks[key] = { phase: 'prepare', current: 0, total: 1, bytes: 0, bytesTotal: 0, done: false };
    if (state.page === 'versions') renderPage('versions');
    try {
      const res = await window.lagon.installVersion(mcVersion, fabric);
      delete state.tasks[key];
      if (res.config) {
        state.config = res.config;
        state.selected = res.config.selectedVersion || state.selected;
      }
      if (res.instance) {
        state.installed[res.instance.id] = res.instance;
        if (!state.selected) state.selected = res.instance.id;
      } else {
        await loadLibrary();
      }
    } catch (err) {
      delete state.tasks[key];
      state.errors[key] = cleanError(err);
    }
    if (state.page === 'versions') renderPage('versions');
  }

  function onTaskProgress(p) {
    if (!p || !p.taskId) return;
    state.tasks[p.taskId] = { ...(state.tasks[p.taskId] || {}), ...p };
    const boxes = document.querySelectorAll(`[data-task-progress="${CSS.escape(p.taskId)}"]`);
    const detail = phaseText(p);
    const pct = taskPercent(p);
    boxes.forEach((box) => {
      const d = box.querySelector('.task-detail');
      if (d) d.textContent = detail;
      const pc = box.querySelector('.task-pct');
      if (pc) pc.textContent = pct + '%';
      const fill = box.querySelector('.task-fill');
      if (fill) fill.style.width = pct + '%';
    });
  }

  // ------------------------------------------------------------------------
  // Einstellungen
  // ------------------------------------------------------------------------
  function memoryInfo() {
    const totalMb = (state.systemInfo && state.systemInfo.totalMemMb) || 8192;
    let autoMb = (state.systemInfo && state.systemInfo.autoMemoryMb) || (Math.floor((totalMb * 0.5) / 512) * 512);
    autoMb = Math.max(1024, Math.min(autoMb, totalMb));
    const mem = (state.config && state.config.memory) || {};
    const auto = mem.auto !== false;
    const maxMb = Math.max(1024, Math.floor((totalMb - 1024) / 512) * 512);
    const fallback = Math.max(1024, Math.min(autoMb, maxMb));
    const current = auto ? autoMb : Math.max(1024, Math.min(Number(mem.mb) || fallback, maxMb));
    return { totalMb, autoMb, auto, current, maxMb, fallback };
  }

  function settingsHtml() {
    const seg = LANGS.map((l) => `
      <button class="seg-btn${l === state.lang ? ' active' : ''}" type="button" data-set-lang="${l}">
        <span class="code">${LANG_CODE[l]}</span>${escapeHtml(t('langName.' + l))}
      </button>`).join('');

    const mem = memoryInfo();
    const cfg = state.config || {};
    const paths = state.pathsInfo || {};
    const activePath = paths.effectiveGameDir || '';
    const defaultDir = paths.defaultGameDir || '%APPDATA%\\.lagon';

    return `
      <div class="settings-page">
        <div class="page-head">
          <h2>${escapeHtml(t('settings.title'))}</h2>
          <p>${escapeHtml(t('settings.sub'))}</p>
        </div>
        <div class="settings-quicknav" role="navigation">
          ${[['set-language', 'jumpLanguage'], ['set-visual', 'jumpVisual'], ['set-memory', 'jumpMemory'], ['set-console', 'jumpConsole'], ['set-gamedir', 'jumpGameDir'], ['set-clientid', 'jumpClientId'], ['set-social', 'jumpSocial'], ['set-updates', 'jumpUpdates']].map(([id, key]) => `<button class="chip plain quicknav-chip" type="button" data-set-jump="${id}">${escapeHtml(t('settings.' + key))}</button>`).join('')}
        </div>

        <div class="card settings-card" id="set-language">
          <div class="set-txt">
            <div class="set-title">${escapeHtml(t('settings.language'))}</div>
            <p class="set-sub">${escapeHtml(t('settings.languageSub'))}</p>
          </div>
          <div class="seg seg-langs" role="group">${seg}</div>
        </div>

        <div class="card settings-card col" id="set-visual">
          <div class="set-row">
            <div class="set-txt">
              <div class="set-title">${escapeHtml(t('settings.visualTitle'))}</div>
              <p class="set-sub">${escapeHtml(t('settings.visualSub'))}</p>
            </div>
            <div class="seg visual-seg" role="group">
              ${['off', 'low', 'medium', 'high', 'max'].map((q) => {
                const on = (cfg.visualQuality || 'max') === q;
                const key = q === 'off' ? 'visualOff' : q === 'low' ? 'visualLow' : q === 'medium' ? 'visualMedium' : q === 'high' ? 'visualHigh' : 'visualMax';
                return `<button class="seg-btn${on ? ' active' : ''}" type="button" data-visual="${q}">${escapeHtml(t('settings.' + key))}</button>`;
              }).join('')}
            </div>
          </div>
          <div class="visual-level-row">
            <span class="chip plain">${escapeHtml(t('settings.visualCurrent', { level: t('settings.' + ((cfg.visualQuality || 'max') === 'off' ? 'visualOff' : (cfg.visualQuality || 'max') === 'low' ? 'visualLow' : (cfg.visualQuality || 'max') === 'medium' ? 'visualMedium' : (cfg.visualQuality || 'max') === 'high' ? 'visualHigh' : 'visualMax')) }))}</span>
            <span class="chip gold">${escapeHtml(t('settings.visualHint'))}</span>
          </div>
        </div>

        <div class="card settings-card col" id="set-memory">
          <div class="set-row">
            <div class="set-txt">
              <div class="set-title">${escapeHtml(t('settings.memoryTitle'))}</div>
              <p class="set-sub">${escapeHtml(t('settings.memorySub'))}</p>
            </div>
            <div class="seg" role="group">
              <button class="seg-btn${mem.auto ? ' active' : ''}" type="button" data-mem-mode="auto">${escapeHtml(t('settings.auto'))}</button>
              <button class="seg-btn${!mem.auto ? ' active' : ''}" type="button" data-mem-mode="manual">${escapeHtml(t('settings.manual'))}</button>
            </div>
          </div>
          <div class="mem-panel">
            <span class="chip plain">${escapeHtml(t('settings.memoryDetected', { total: gbNumber(mem.totalMb), auto: gbNumber(mem.autoMb) }))}</span>
            ${mem.auto
              ? `<div class="mem-readout"><span class="status-dot"></span><strong>${escapeHtml(t('settings.memoryHint', { gb: gbNumber(mem.autoMb) }))}</strong></div>`
              : `<div class="mem-slider-row">
                  <input type="range" id="mem-range" class="range" min="1024" max="${mem.maxMb}" step="512" value="${mem.current}" aria-label="${escapeHtml(t('settings.memoryTitle'))}">
                  <div class="mem-value" id="mem-value">${escapeHtml(gbLabel(mem.current))}</div>
                </div>
                <div class="mem-readout"><span class="status-dot"></span><strong id="mem-hint">${escapeHtml(t('settings.memoryHint', { gb: gbNumber(mem.current) }))}</strong></div>`}
          </div>
        </div>

        <div class="card settings-card" id="set-console">
          <div class="set-txt">
            <div class="set-title">${escapeHtml(t('settings.consoleTitle'))}</div>
            <p class="set-sub">${escapeHtml(t('settings.consoleSub'))}</p>
          </div>
          <div class="seg" role="group">
            <button class="seg-btn${cfg.showConsole !== false ? ' active' : ''}" type="button" data-console="on">${escapeHtml(t('settings.consoleOn'))}</button>
            <button class="seg-btn${cfg.showConsole === false ? ' active' : ''}" type="button" data-console="off">${escapeHtml(t('settings.consoleOff'))}</button>
          </div>
        </div>

        <div class="card settings-card col" id="set-gamedir">
          <div class="set-title">${escapeHtml(t('settings.gameDirTitle'))}</div>
          <p class="set-sub">${escapeHtml(t('settings.gameDirSub'))}</p>
          <div class="gamedir-row">
            <input class="text-input" id="gamedir-input" type="text" spellcheck="false" autocomplete="off"
                   value="${escapeHtml(cfg.gameDir || '')}" placeholder="${escapeHtml(defaultDir)}">
            <button class="btn btn-cyan" id="gamedir-save" type="button">${escapeHtml(t('settings.apply'))}</button>
          </div>
          <div class="gamedir-actions">
            <button class="btn btn-ghost btn-sm" id="gamedir-browse" type="button">${escapeHtml(t('settings.browse'))}</button>
            <button class="btn btn-ghost btn-sm" id="gamedir-default" type="button">${escapeHtml(t('settings.defaultDir'))}</button>
            <button class="btn btn-ghost btn-sm" id="gamedir-mc" type="button">${escapeHtml(t('settings.minecraftDir'))}</button>
            <button class="btn btn-ghost btn-sm" id="gamedir-open" type="button">${escapeHtml(t('settings.openFolder'))}</button>
            <button class="btn btn-ghost btn-sm" id="gamedir-copy" type="button">${escapeHtml(t('settings.copyPath'))}</button>
          </div>
          <p class="set-sub active-path">${escapeHtml(t('settings.activePath', { path: activePath }))}</p>
        </div>

        <div class="card settings-card col" id="set-clientid">
          <div class="set-title">${escapeHtml(t('settings.clientIdTitle'))}</div>
          <p class="set-sub">${escapeHtml(t('settings.clientIdSub'))}</p>
          <div class="gamedir-row">
            <input class="text-input" id="clientid-input" type="text" spellcheck="false" autocomplete="off"
                   value="${escapeHtml(cfg.clientId || '')}" placeholder="${escapeHtml(t('settings.clientIdPlaceholder'))}">
            <button class="btn btn-cyan" id="clientid-save" type="button">${escapeHtml(t('settings.clientIdSave'))}</button>
          </div>
          <details class="ms-help">
            <summary>${escapeHtml(t('settings.msHelpTitle'))}</summary>
            <ol>
              <li>${escapeHtml(t('settings.msHelp1'))}</li>
              <li>${escapeHtml(t('settings.msHelp2'))}</li>
              <li>${escapeHtml(t('settings.msHelp3'))}</li>
              <li>${escapeHtml(t('settings.msHelp4'))}</li>
            </ol>
            <div class="ms-help-foot">
              <button class="link-btn" id="ms-help-portal" type="button">${escapeHtml(t('settings.msHelpLink'))}</button>
            </div>
          </details>
          <p class="set-sub active-path">${escapeHtml(t('settings.clientIdNote'))}</p>
        </div>

        <div class="card settings-card col" id="set-social">
          <div class="set-title">${escapeHtml(t('settings.socialTitle'))}</div>
          <p class="set-sub">${escapeHtml(t('settings.socialSub'))}</p>
          <div class="gamedir-row">
            <input class="text-input" id="social-url-input" type="text" spellcheck="false" autocomplete="off"
                   value="${escapeHtml(cfg.socialServerUrl || '')}" placeholder="${escapeHtml(t('settings.socialPlaceholder'))}">
            <button class="btn btn-cyan" id="social-url-save" type="button">${escapeHtml(t('settings.apply'))}</button>
          </div>
          <div class="gamedir-actions">
            <button class="btn btn-ghost btn-sm" id="social-url-test" type="button">${escapeHtml(t('settings.socialTest'))}</button>
            <button class="btn btn-ghost btn-sm" id="social-url-reset" type="button">${escapeHtml(t('settings.socialReset'))}</button>
          </div>
          <p class="set-sub active-path" id="social-url-status">${escapeHtml(t('settings.socialCurrent', { url: (state.social.info && state.social.info.serverUrl) || 'http://127.0.0.1:47821' }))}</p>
          <p class="set-sub active-path">${escapeHtml(t('settings.socialNote'))}</p>
        </div>

        <div class="card settings-card col" id="set-updates">
          <div class="set-row">
            <div class="set-txt">
              <div class="set-title">${escapeHtml(t('settings.updateTitle'))}</div>
              <p class="set-sub">${escapeHtml(t('settings.updateSub'))}</p>
            </div>
            <div class="settings-row-actions">
              ${state.update.available ? `<button class="btn btn-cyan btn-sm" id="update-install" type="button">${escapeHtml(t('update.install'))}</button>` : ''}
              <button class="btn btn-ghost btn-sm" id="update-check" type="button">${escapeHtml(t('update.check'))}</button>
            </div>
          </div>
          <p class="set-sub active-path update-status" id="update-status"></p>
        </div>
      </div>`;
  }

  function bindSettings(section) {
    const page = $('.settings-page', section);
    if (!page) return;

    $$('[data-set-jump]', page).forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = $('#' + btn.dataset.setJump, page);
        if (target) target.scrollIntoView({ behavior: state.visualQuality === 'off' ? 'auto' : 'smooth', block: 'center' });
      });
    });

    $$('[data-set-lang]', page).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const next = btn.dataset.setLang;
        if (next === state.lang) return;
        await setLanguage(next);
      });
    });

    $$('[data-visual]', page).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const next = btn.dataset.visual;
        if ((state.config && state.config.visualQuality || 'max') === next) return;
        await setVisualQuality(next);
      });
    });

    $$('[data-mem-mode]', page).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const mode = btn.dataset.memMode;
        const mem = memoryInfo();
        if (mode === 'auto') {
          if (mem.auto) return;
          state.config = await window.lagon.setConfig({ memory: { auto: true, mb: mem.current } });
        } else {
          if (!mem.auto) return;
          state.config = await window.lagon.setConfig({ memory: { auto: false, mb: mem.autoMb } });
        }
        if (state.page === 'settings') renderPage('settings');
        toast(t('settings.toastMemorySaved'));
      });
    });

    $$('[data-console]', page).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const on = btn.dataset.console === 'on';
        if ((state.config.showConsole !== false) === on) return;
        state.config = await window.lagon.setConfig({ showConsole: on });
        if (state.page === 'settings') renderPage('settings');
        toast(t('settings.toastConsoleSaved', { state: t(on ? 'settings.consoleOn' : 'settings.consoleOff') }));
      });
    });

    const range = $('#mem-range', page);
    if (range) {
      let timer = null;
      let lastSaved = Number(range.value);
      const saveMemory = async () => {
        const mb = Number(range.value);
        if (mb === lastSaved) return;
        lastSaved = mb;
        state.config = await window.lagon.setConfig({ memory: { auto: false, mb } });
      };
      range.addEventListener('input', () => {
        const mb = Number(range.value);
        const val = $('#mem-value', page);
        if (val) val.textContent = gbLabel(mb);
        const hint = $('#mem-hint', page);
        if (hint) hint.textContent = t('settings.memoryHint', { gb: gbNumber(mb) });
        clearTimeout(timer);
        timer = setTimeout(saveMemory, 350);
      });
      range.addEventListener('change', () => {
        clearTimeout(timer);
        saveMemory();
      });
    }

    const applyDir = async (value) => {
      try {
        const cfg = await window.lagon.setConfig({ gameDir: value && String(value).trim() ? String(value).trim() : null });
        state.config = cfg;
        state.catalog = null;
        state.catalogError = null;
        state.installed = cfg.installed || {};
        state.selected = cfg.selectedVersion || null;
        state.pathsInfo = await window.lagon.getPathsInfo();
        await loadLibrary();
        toast(t('settings.toastGameDirSaved'));
      } catch (err) {
        state.catalogError = cleanError(err);
        toast(t('settings.toastGameDirError', { error: cleanError(err) }), 'error');
      }
      if (state.page === 'settings') renderPage('settings');
    };

    const dirInput = $('#gamedir-input', page);
    const dirSave = $('#gamedir-save', page);
    if (dirSave && dirInput) dirSave.addEventListener('click', () => applyDir(dirInput.value));
    if (dirInput) dirInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applyDir(dirInput.value); } });
    const browse = $('#gamedir-browse', page);
    if (browse) browse.addEventListener('click', async () => { const picked = await window.lagon.pickFolder(); if (picked) applyDir(picked); });
    const def = $('#gamedir-default', page);
    if (def) def.addEventListener('click', () => applyDir(null));
    const mc = $('#gamedir-mc', page);
    if (mc) mc.addEventListener('click', () => applyDir('.minecraft'));
    const open = $('#gamedir-open', page);
    if (open) open.addEventListener('click', () => window.lagon.openFolder('game'));
    const copyPath = $('#gamedir-copy', page);
    if (copyPath) copyPath.addEventListener('click', () => copyToClipboard(activePath, t('settings.toastPathCopied')));

    const cidInput = $('#clientid-input', page);
    const saveCid = async () => {
      if (!cidInput) return;
      const val = cidInput.value.trim();
      try {
        state.config = await window.lagon.setConfig({ clientId: val || null });
        state.msError = null;
        toast(t('settings.toastClientIdSaved'));
      } catch (err) {
        state.msError = cleanError(err);
        toast(t('settings.toastClientIdError', { error: cleanError(err) }), 'error');
      }
      if (state.page === 'settings') renderPage('settings');
    };
    const cidSave = $('#clientid-save', page);
    if (cidSave) cidSave.addEventListener('click', saveCid);
    if (cidInput) cidInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveCid(); } });

    const socialInput = $('#social-url-input', page);
    const socialStatus = $('#social-url-status', page);
    const socialSave = async (value) => {
      const val = String(value || '').trim().replace(/\/+$/, '');
      if (val && !/^https?:\/\/[^\s/]+/i.test(val)) {
        toast(t('settings.toastSocialUrlError'), 'error');
        return;
      }
      try {
        state.config = await window.lagon.setConfig({ socialServerUrl: val });
        const infoRes = await window.lagon.socialInfo();
        if (infoRes && infoRes.ok && infoRes.info) state.social.info = infoRes.info;
        const res = await syncSocial(true);
        if (res && res.loggedIn && state.page === 'social') refreshSocialView();
        if (state.page === 'settings') renderPage('settings');
        toast(t('settings.toastSocialSaved'));
      } catch (err) {
        toast(t('settings.toastSocialError', { error: cleanError(err) }), 'error');
      }
    };
    const socialSaveBtn = $('#social-url-save', page);
    if (socialSaveBtn && socialInput) socialSaveBtn.addEventListener('click', () => socialSave(socialInput.value));
    if (socialInput) socialInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); socialSave(socialInput.value); } });
    const socialResetBtn = $('#social-url-reset', page);
    if (socialResetBtn && socialInput) socialResetBtn.addEventListener('click', () => { socialInput.value = ''; socialSave(''); });
    const socialTestBtn = $('#social-url-test', page);
    if (socialTestBtn) socialTestBtn.addEventListener('click', async () => {
      const url = socialInput ? socialInput.value.trim() : '';
      socialTestBtn.disabled = true;
      if (socialStatus) socialStatus.textContent = t('settings.socialTesting');
      const test = await socialTestServer(url);
      socialTestBtn.disabled = false;
      if (test && test.ok) {
        if (socialStatus) socialStatus.textContent = t('settings.socialTestOk', { ms: test.latencyMs, version: (test.health && test.health.version) || '' });
        toast(t('settings.socialTestOk', { ms: test.latencyMs, version: (test.health && test.health.version) || '' }));
      } else {
        const msg = socialErrText(test && test.error);
        if (socialStatus) socialStatus.textContent = t('settings.socialTestError', { error: msg });
        toast(t('settings.socialTestError', { error: msg }), 'error');
      }
    });

    const updCard = $('#update-status', page);
    if (updCard) {
      const u = state.update;
      const setText = (text, cls) => {
        updCard.textContent = text;
        updCard.className = 'set-sub active-path update-status' + (cls ? ' ' + cls : '');
      };
      if (u.checked && u.available) setText(t('update.available', { version: String(u.version || '').replace(/^v/i, '') }), 'ok');
      else if (u.checked && !u.error) setText(t('update.upToDate', { version: (state.appInfo && state.appInfo.version) || '0.1.0' }), '');
      else if (u.error) setText(t('update.error', { error: u.error }), 'error');
      else setText('', '');
    }
    const updCheck = $('#update-check', page);
    if (updCheck) {
      updCheck.addEventListener('click', async () => {
        updCheck.disabled = true;
        updCheck.textContent = t('update.checking');
        try {
          const status = await window.lagon.checkForUpdates(true);
          applyUpdateStatus(status);
        } catch (err) {
          state.update.error = cleanError(err);
        }
        if (state.page === 'settings') renderPage('settings');
        toast(state.update.error ? t('settings.toastUpdateError', { error: state.update.error }) : t('settings.toastUpdateChecked'), state.update.error ? 'error' : 'ok');
      });
    }
    const updInstall = $('#update-install', page);
    if (updInstall) {
      updInstall.addEventListener('click', () => {
        state.update.dismissed = false;
        state.update.modal = true;
        renderModal();
      });
    }

    const helpPortal = $('#ms-help-portal', page);
    if (helpPortal) helpPortal.addEventListener('click', () => {
      window.lagon.openExternal('https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade').catch(() => {});
    });
  }

  // ------------------------------------------------------------------------
  // Microsoft-Anmeldung (Device-Code-Modal)
  // ------------------------------------------------------------------------
  async function startMicrosoftLogin() {
    if (state.ms.phase === 'starting') return;
    if (!state.config.clientId) {
      state.msError = t('account.msNeedClientId');
      if (state.page === 'play') renderPage('play');
      return;
    }
    state.msError = null;
    state.ms = { open: false, phase: 'starting', data: null, error: null };
    if (state.page === 'play') renderPage('play');
    try {
      const data = await window.lagon.msStart();
      state.ms = { open: true, phase: 'waiting', data, error: null };
      renderModal();
      if (data && data.verificationUri) window.lagon.openExternal(data.verificationUri).catch(() => {});
    } catch (err) {
      state.ms = { open: true, phase: 'error', data: null, error: cleanError(err) };
      renderModal();
    }
    if (state.page === 'play') renderPage('play');
  }

  async function cancelMsLogin() {
    const wasOpen = state.ms.open;
    state.ms = { open: false, phase: 'idle', data: null, error: null };
    renderModal();
    if (wasOpen) {
      try { await window.lagon.msCancel(); } catch { /* ignore */ }
    }
    if (state.page === 'play') renderPage('play');
  }

  function confirmDialog({ title, text, confirmLabel, cancelLabel }) {
    return new Promise((resolve) => {
      state.confirm = {
        title: title || t('confirm.removeTitle'),
        text: text || '',
        confirmLabel: confirmLabel || t('confirm.remove'),
        cancelLabel: cancelLabel || t('confirm.cancel'),
        resolve
      };
      renderModal();
    });
  }

  function closeConfirm(result) {
    const c = state.confirm;
    state.confirm = null;
    renderModal();
    if (c && c.resolve) c.resolve(result);
  }

  function renderModal() {
    const root = $('#modal-root');
    if (!root) return;
    if (state.helpOpen) {
      const row = (keys, label) => `<div class="help-row"><span class="help-keys">${keys}</span><span class="help-label">${escapeHtml(label)}</span></div>`;
      const k = (s) => `<kbd>${escapeHtml(s)}</kbd>`;
      root.innerHTML = `
        <div class="modal-backdrop" id="help-backdrop">
          <div class="modal help-modal" role="dialog" aria-modal="true">
            <div class="modal-ico">${ICONS.help}</div>
            <h3 class="modal-title">${escapeHtml(t('settings.helpTitle'))}</h3>
            <p class="modal-sub">${escapeHtml(t('settings.helpSub'))}</p>
            <div class="help-group">${escapeHtml(t('settings.helpNav'))}</div>
            <div class="help-grid">
              ${row(k('Ctrl') + ' + ' + k('1'), t('settings.helpNavPlay'))}
              ${row(k('Ctrl') + ' + ' + k('2'), t('settings.helpNavSocial'))}
              ${row(k('Ctrl') + ' + ' + k('3'), t('settings.helpNavSkin'))}
              ${row(k('Ctrl') + ' + ' + k('4'), t('settings.helpNavVersions'))}
              ${row(k('Ctrl') + ' + ' + k('5') + ' / ' + k(',') , t('settings.helpNavSettings'))}
              ${row(k('Ctrl') + ' + ' + k('6'), t('settings.helpNavExtras'))}
            </div>
            <div class="help-group">${escapeHtml(t('settings.helpTools'))}</div>
            <div class="help-grid">
              ${row(k('Ctrl') + ' + ' + k('K'), t('settings.helpPalette'))}
              ${row(k('Ctrl') + ' + ' + k('F'), t('settings.helpSearch'))}
              ${row(k('F1') + ' / ' + k('Ctrl') + ' + ' + k('/'), t('settings.helpHelp'))}
              ${row(k('Enter'), t('settings.helpConfirm'))}
              ${row(k('Esc'), t('settings.helpClose'))}
            </div>
            <div class="confirm-actions">
              <button class="btn btn-cyan" id="help-close" type="button">${escapeHtml(t('settings.helpModalClose'))}</button>
            </div>
          </div>
        </div>`;
      const hb = $('#help-backdrop', root);
      if (hb) hb.addEventListener('mousedown', (e) => { if (e.target === hb) toggleHelp(false); });
      const hc = $('#help-close', root);
      if (hc) hc.addEventListener('click', () => toggleHelp(false));
      return;
    }
    if (state.confirm) {
      const c = state.confirm;
      root.innerHTML = `
        <div class="modal-backdrop" id="confirm-backdrop">
          <div class="modal confirm-modal" role="alertdialog" aria-modal="true">
            <div class="modal-ico confirm-ico">${ICONS.trash}</div>
            <h3 class="modal-title">${escapeHtml(c.title)}</h3>
            <p class="modal-sub">${escapeHtml(c.text)}</p>
            <div class="confirm-actions">
              <button class="btn btn-ghost" id="confirm-cancel" type="button">${escapeHtml(c.cancelLabel)}</button>
              <button class="btn btn-danger" id="confirm-ok" type="button">${escapeHtml(c.confirmLabel)}</button>
            </div>
          </div>
        </div>`;
      const backdrop = $('#confirm-backdrop', root);
      if (backdrop) backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) closeConfirm(false); });
      const cancel = $('#confirm-cancel', root);
      if (cancel) cancel.addEventListener('click', () => closeConfirm(false));
      const ok = $('#confirm-ok', root);
      if (ok) ok.addEventListener('click', () => closeConfirm(true));
      return;
    }
    if (state.update.modal) {
      root.innerHTML = updateModalHtml();
      bindUpdateModal(root);
      return;
    }
    if (state.palette.open) {
      renderPaletteModal(root);
      return;
    }
    if (!state.ms.open) {
      root.innerHTML = '';
      return;
    }
    const { phase, data, error } = state.ms;
    const waiting = phase === 'waiting' && data;
    root.innerHTML = `
      <div class="modal-backdrop" id="ms-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="ms-title">
          <div class="modal-ico">${MS_LOGO}</div>
          <h3 class="modal-title" id="ms-title">${escapeHtml(t('msModal.title'))}</h3>
          ${waiting ? `
            <p class="modal-sub">${escapeHtml(t('msModal.step1'))}</p>
            <div class="ms-code-box"><code id="ms-code">${escapeHtml(data.userCode)}</code></div>
            <div class="modal-actions-row">
              <button class="btn btn-ghost btn-sm" id="ms-copy" type="button">${escapeHtml(t('msModal.copy'))}</button>
              <button class="btn btn-ghost btn-sm" id="ms-open" type="button">${escapeHtml(t('msModal.open'))}</button>
            </div>
            <div class="ms-wait"><span class="spinner"></span><span>${escapeHtml(t('msModal.waiting'))}</span></div>
            <button class="btn btn-ghost modal-cancel" id="ms-cancel" type="button">${escapeHtml(t('msModal.cancel'))}</button>
          ` : `
            ${error ? `<div class="ms-error modal-error">${escapeHtml(error)}</div>` : ''}
            <div class="modal-actions-row modal-actions-end">
              ${state.config && state.config.clientId ? `<button class="btn btn-cyan" id="ms-retry" type="button">${escapeHtml(t('msModal.retry'))}</button>` : ''}
              <button class="btn btn-ghost" id="ms-cancel" type="button">${escapeHtml(t('msModal.close'))}</button>
            </div>
          `}
        </div>
      </div>`;
    const backdrop = $('#ms-backdrop', root);
    if (backdrop) backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) cancelMsLogin(); });
    const cancel = $('#ms-cancel', root);
    if (cancel) cancel.addEventListener('click', cancelMsLogin);
    const copy = $('#ms-copy', root);
    if (copy && waiting) {
      copy.addEventListener('click', async () => {
        try { await window.lagon.copyText(data.userCode); } catch { /* ignore */ }
        copy.textContent = t('msModal.copied');
        setTimeout(() => { if (copy.isConnected) copy.textContent = t('msModal.copy'); }, 1600);
      });
    }
    const open = $('#ms-open', root);
    if (open && waiting) open.addEventListener('click', () => window.lagon.openExternal(data.verificationUri).catch(() => {}));
    const retry = $('#ms-retry', root);
    if (retry) {
      retry.addEventListener('click', () => {
        state.ms = { open: false, phase: 'idle', data: null, error: null };
        renderModal();
        startMicrosoftLogin();
      });
    }
  }

  function onMsDone(result) {
    if (result && result.ok) {
      state.config = result.config;
      state.ms = { open: false, phase: 'idle', data: null, error: null };
      state.loginError = null;
      state.msError = null;
      renderModal();
      if (state.page === 'play' || state.page === 'settings' || state.page === 'skin') renderPage(state.page);
    } else {
      state.ms = { open: true, phase: 'error', data: null, error: (result && result.error) || t('errors.unknown') };
      renderModal();
      if (state.page === 'play') renderPage('play');
    }
  }

  // ------------------------------------------------------------------------
  // Mods (Modrinth + eigene JARs)
  // ------------------------------------------------------------------------
  function modsVisible() {
    return state.page === 'mods' || (state.page === 'versions' && state.modpacks.tab === 'installed'
      && !!state.modpacks.selectedKey && (state.modpacks.detailTab || 'mods') !== 'settings');
  }

  function modsMountEl() {
    return $('.mods-mount') || $('.page[data-page="mods"]');
  }

  function updatePackDetailCounts(key) {
    if (state.page !== 'versions' || state.modpacks.selectedKey !== key) return;
    const total = (state.mods.list.installed || []).length + (state.mods.list.disabled || []).length;
    const pack = (state.modpacks.packs || []).find((p) => (p.key || p.id) === key);
    const sub = $('.pack-detail-title .mod-sub');
    if (sub && pack) {
      sub.textContent = [(pack.mcVersion || '') + ' · Fabric', t(total === 1 ? 'mods.namedOne' : 'mods.named', { n: total }), key].join(' · ');
    }
    const tab = $('[data-pack-detail-tab="mods"]');
    if (tab) tab.innerHTML = escapeHtml(t('modpacks.detailMods')) + (total ? ` <span class="seg-count">${total}</span>` : '');
  }

  function renderModsNow() {
    if (!modsVisible()) return;
    const mount = modsMountEl();
    if (mount) {
      renderMods(mount);
      if (state.page === 'versions') updatePackDetailCounts(state.mods.key);
    }
  }

  function modsSelectedKey() {
    if (state.page === 'versions' && state.modpacks.selectedKey && state.installed && state.installed[state.modpacks.selectedKey]) {
      state.mods.key = state.modpacks.selectedKey;
      return state.mods.key;
    }
    const keys = Object.keys(state.installed || {});
    const fabricKeys = keys.filter((k) => state.installed[k] && state.installed[k].fabric);
    if (state.mods.key && state.installed[state.mods.key]) return state.mods.key;
    if (state.mods.key && !state.installed[state.mods.key]) state.mods.key = null;
    if (state.mods.key === null) {
      // bevorzugt die aktuell gewählte Version, sonst erste Fabric-Instanz
      if (state.selected && state.installed[state.selected]) {
        state.mods.key = state.selected;
      } else if (fabricKeys.length) {
        state.mods.key = fabricKeys[fabricKeys.length - 1];
      }
    }
    return state.mods.key;
  }

  function modsSelectedInfo() {
    const key = modsSelectedKey();
    return key && state.installed ? state.installed[key] : null;
  }

  async function loadMods() {
    const selectedPackKey = state.page === 'versions' && state.modpacks.tab === 'installed' ? state.modpacks.selectedKey : null;
    if (selectedPackKey) {
      const pack = (state.modpacks.packs || []).find((p) => (p.key || p.id) === selectedPackKey);
      if (pack) {
        state.installed = state.installed || {};
        if (!state.installed[selectedPackKey]) {
          state.installed[selectedPackKey] = {
            id: selectedPackKey,
            mcVersion: pack.mcVersion,
            fabric: pack.fabric !== false,
            loaderVersion: null,
            modpack: pack,
            isolation: pack.isolation,
            lagonMods: pack.lagonMods
          };
        }
        state.mods.key = selectedPackKey;
      }
    }
    if (!(state.mods.key && state.installed && state.installed[state.mods.key])) {
      if (state.libraryPromise) await state.libraryPromise.catch(() => {});
      else if (!state.catalog) await loadLibrary().catch(() => {});
    }
    const key = modsSelectedKey();
    state.mods.key = key || null;
    if (!key) {
      state.mods.list = { installed: [], disabled: [], dir: null, fabric: false, mcVersion: null };
      renderModsNow();
      return;
    }
    state.mods.listLoading = true;
    try {
      const res = await window.lagon.listMods(key);
      if (state.mods.key === key) state.mods.list = { ...state.mods.list, ...res };
    } catch (err) {
      state.mods.msg = { text: cleanError(err), cls: 'error' };
    }
    state.mods.listLoading = false;
    renderModsNow();
    if (state.mods.key === key && state.mods.list && state.mods.list.fabric) {
      state.mods.updates = null;
      checkModUpdates(key);
    }
  }

  let modUpdatesToken = 0;
  async function checkModUpdates(key) {
    const token = ++modUpdatesToken;
    state.mods.updatesLoading = true;
    try {
      const res = await window.lagon.checkContentUpdates(key);
      if (token === modUpdatesToken && state.mods.key === key) state.mods.updates = Array.isArray(res) ? res : [];
    } catch {
      if (token === modUpdatesToken && state.mods.key === key) state.mods.updates = [];
    }
    if (token === modUpdatesToken) {
      state.mods.updatesLoading = false;
      renderModsNow();
    }
  }

  const MODS_BROWSE_LIMIT = 40;

  async function loadModsBrowse({ append = false } = {}) {
    const m = state.mods;
    if (m.searching || m.loadingMore) return;
    const info = modsSelectedInfo();
    if (!info || !info.fabric) return;
    if (append) {
      m.loadingMore = true;
    } else {
      m.searching = true;
      m.searched = true;
      m.results = [];
      m.searchError = null;
    }
    renderModsNow();
    try {
      const offset = append ? (m.results || []).length : 0;
      const res = await window.lagon.searchModrinth(m.query || '', info.mcVersion || null, { offset, limit: MODS_BROWSE_LIMIT });
      m.results = append ? [...(m.results || []), ...(res || [])] : (res || []);
    } catch (err) {
      if (!append) m.results = [];
      m.searchError = cleanError(err);
    }
    m.searching = false;
    m.loadingMore = false;
    renderModsNow();
  }

  function formatCount(n) {
    const v = Number(n) || 0;
    try {
      return new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(v);
    } catch {
      return String(v);
    }
  }

  function modsHtml() {
    const keys = Object.keys(state.installed || {});
    const key = state.mods.key;
    const info = key ? state.installed[key] : null;
    const isFabric = !!(info && info.fabric);
    const m = state.mods;
    const installedNames = new Set([...(m.list.installed || []).map((x) => x.file), ...(m.list.disabled || []).map((x) => x.file.replace(/\.disabled$/, ''))]);
    const installedIds = new Set([...(m.list.installed || []).map((x) => x.id).filter(Boolean), ...(m.list.disabled || []).map((x) => x.id).filter(Boolean)]);

    let instanceBar;
    if (!keys.length) {
      instanceBar = `
        <div class="card mods-empty">
          <div class="soon-ico">${ICONS.mods}</div>
          <h3 class="soon-title">${escapeHtml(t('mods.needInstance'))}</h3>
          <button class="btn btn-cyan" id="mods-goto-versions" type="button">${escapeHtml(t('mods.goVersions'))}</button>
        </div>`;
    } else if (!isFabric) {
      instanceBar = `
        <div class="card mods-empty">
          <div class="soon-ico">${ICONS.mods}</div>
          <h3 class="soon-title">${escapeHtml(t('mods.noFabric'))}</h3>
          <div class="mods-empty-row">
            <select id="mods-version" class="mods-select">${keys.map((k) => {
              const i = state.installed[k];
              return `<option value="${escapeHtml(k)}"${k === key ? ' selected' : ''}>${escapeHtml(i.mcVersion + (i.fabric ? ' · Fabric' : ' · Vanilla'))}</option>`;
            }).join('')}</select>
            <button class="btn btn-cyan" id="mods-goto-versions" type="button">${escapeHtml(t('mods.goVersions'))}</button>
          </div>
        </div>`;
    } else {
      const tab = m.tab;
      const installedRows = [...(m.list.installed || []), ...(m.list.disabled || [])];
      const total = installedRows.length;
      const tabInstalled = tab === 'installed';
      let body;
      if (tabInstalled) {
        body = `
          <div class="mods-toolbar">
            <div class="mods-toolbar-title"><span class="set-title">${escapeHtml(t('mods.listTitle'))}</span><span class="chip plain">${escapeHtml(t('mods.listSub', { key }))}</span></div>
            <div class="mods-toolbar-actions">
              <input class="text-input mods-filter-input" id="mods-filter" type="search" spellcheck="false" autocomplete="off" placeholder="${escapeHtml(t('mods.filterPlaceholder'))}" value="${escapeHtml(m.filter || '')}" aria-label="${escapeHtml(t('mods.filterPlaceholder'))}">
              <button class="btn btn-ghost btn-sm" id="mods-open-folder" type="button">${ICONS.folder}<span>${escapeHtml(t('mods.openFolder'))}</span></button>
              <button class="btn btn-cyan btn-sm" id="mods-add-jar" type="button"${m.localBusy ? ' disabled' : ''}>${ICONS.upload}<span>${escapeHtml(t('mods.localBtn'))}</span></button>
            </div>
          </div>
          ${m.msg ? `<div class="mods-msg${m.msg.cls ? ' ' + m.msg.cls : ''}">${escapeHtml(m.msg.text)}</div>` : ''}
          ${total === 0
            ? `<div class="mods-empty-inline"><span class="soon-ico">${ICONS.mods}</span><div><div class="soon-title">${escapeHtml(t('mods.emptyTitle'))}</div><p class="soon-sub">${escapeHtml(t('mods.emptySub'))}</p></div></div>`
            : `<div class="mods-list">${(m.list.installed || []).map((mod) => modRowHtml(mod, false)).join('')}${(m.list.disabled || []).map((mod) => modRowHtml(mod, true)).join('')}</div>`}
          ${(() => {
            const extra = (m.updates || []).filter((u) => u.dir !== 'mods');
            return extra.length ? `<div class="mods-section-head"><span class="set-title">${escapeHtml(t('mods.contentTitle'))}</span><span class="chip plain">${escapeHtml(t('mods.contentSub'))}</span></div><div class="mods-list">${extra.map(contentRowHtml).join('')}</div>` : '';
          })()}
          ${m.updatesLoading ? `<p class="mods-note">${escapeHtml(t('mods.checkingUpdates'))}</p>` : ''}`;
      } else {
        const res = m.results || [];
        body = `
          <div class="mods-searchrow">
            <div class="mods-searchbox">
              <span class="mods-search-ico">${ICONS.search}</span>
              <input class="text-input" id="mods-query" type="text" spellcheck="false" autocomplete="off" placeholder="${escapeHtml(t('mods.searchPlaceholder'))}" value="${escapeHtml(m.query)}">
            </div>
            <button class="btn btn-cyan" id="mods-search-btn" type="button"${m.searching ? ' disabled' : ''}>${escapeHtml(m.searching ? t('mods.searching') : t('mods.search'))}</button>
          </div>
          <p class="mods-note">${escapeHtml(m.query ? t('mods.resultsNote', { version: info.mcVersion }) : t('mods.browseNote', { version: info.mcVersion }))}</p>
          ${m.searchError ? `<div class="mods-msg error">${escapeHtml(t('mods.searchError', { error: m.searchError }))}</div>` : ''}
          ${m.searching && !res.length
            ? `<div class="mods-loading"><span class="spinner big"></span><span>${escapeHtml(t('mods.searching'))}</span></div>`
            : (m.searched && !res.length && !m.searchError
              ? `<div class="mods-empty-inline"><span class="soon-ico">${ICONS.search}</span><div><div class="soon-title">${escapeHtml(t('mods.noResults'))}</div></div></div>`
              : (res.length
                ? `<div class="mods-results">${res.map((r) => modResultHtml(r, info.mcVersion, installedNames, installedIds)).join('')}</div>
                   ${res.length % MODS_BROWSE_LIMIT === 0 ? `<div class="mods-more"><button class="btn btn-ghost" id="mods-more-btn" type="button"${m.loadingMore ? ' disabled' : ''}>${m.loadingMore ? `<span class="spinner"></span>${escapeHtml(t('mods.loadingMore'))}` : escapeHtml(t('mods.loadMore'))}</button></div>` : ''}`
                : ''))}
          <div class="mods-local-hint"><span>${escapeHtml(t('mods.localSub'))}</span></div>`;
      }
      instanceBar = `
        <div class="mods-bar">
          <div class="mods-bar-left">
            <span class="mods-bar-label">${escapeHtml((info && info.mcVersion) || '')} · Fabric</span>
            <span class="chip gold">${escapeHtml(t(total === 1 ? 'mods.namedOne' : 'mods.named', { n: total }))}</span>
          </div>
          <div class="seg mods-tabs" role="tablist">
            <button class="seg-btn${tab === 'installed' ? ' active' : ''}" type="button" data-mods-tab="installed">${escapeHtml(t('mods.tabs.installed'))}${total ? ` <span class="seg-count">${total}</span>` : ''}</button>
            <button class="seg-btn${tab === 'browse' ? ' active' : ''}" type="button" data-mods-tab="browse">${escapeHtml(t('mods.tabs.browse'))}</button>
          </div>
        </div>
        <div class="card mods-panel">${body}</div>`;
    }
    return instanceBar;
  }

  function contentVersionControls(meta) {
    if (!meta) return '';
    const busy = !!state.mods.busyContent[meta.key];
    const options = meta.options || [];
    const cur = meta.installedVersionId || '';
    const hasCur = options.some((o) => o.id === cur);
    const optHtml = `${!hasCur && cur ? `<option value="${escapeHtml(cur)}" selected>${escapeHtml(meta.versionNumber || cur)}</option>` : ''}${options.map((o) => `<option value="${escapeHtml(o.id)}"${o.id === cur ? ' selected' : ''}>${escapeHtml(String(o.label || '').slice(0, 40))}${o.versionType && o.versionType !== 'release' ? ' · ' + escapeHtml(o.versionType) : ''}</option>`).join('')}`;
    const sel = options.length || cur
      ? `<select class="mods-select mod-version-select" data-content-switch="${escapeHtml(meta.key)}" title="${escapeHtml(t('mods.versionSwitch'))}"${busy ? ' disabled' : ''}>${optHtml}</select>`
      : '';
    const upd = meta.available && meta.latest
      ? `<button class="btn btn-cyan btn-sm mod-update-btn" type="button" data-content-update="${escapeHtml(meta.key)}"${busy ? ' disabled' : ''}>${busy ? '<span class="spinner"></span>' : ICONS.download}<span>${escapeHtml(t('mods.updateTo', { v: String(meta.latest.label || '').slice(0, 18) }))}</span></button>`
      : '';
    return upd + sel;
  }

  function contentRowHtml(meta) {
    const typeLabel = meta.projectType === 'resourcepack' ? t('modpacks.wizTypePack') : meta.projectType === 'shader' ? t('modpacks.wizTypeShader') : t('modpacks.wizTypeMod');
    const src = meta.source === 'curseforge' ? 'CurseForge' : 'Modrinth';
    return `
      <div class="mod-row content-row" data-content-dir="${escapeHtml(meta.dir)}">
        <div class="mod-ico">${ICONS.cube}</div>
        <div class="mod-txt">
          <div class="mod-name"><span>${escapeHtml(meta.title || meta.file)}</span><span class="chip plain">${escapeHtml(typeLabel)}</span>${meta.available ? `<span class="chip gold">${escapeHtml(t('mods.updateAvailable'))}</span>` : ''}</div>
          <div class="mod-sub">${escapeHtml([meta.versionNumber ? t('mods.version', { v: meta.versionNumber }) : null, meta.file, src].filter(Boolean).join(' · '))}</div>
        </div>
        <div class="mod-actions">${contentVersionControls(meta)}</div>
      </div>`;
  }

  function modRowHtml(mod, disabled) {
    const key = state.mods.key;
    const title = mod.name || mod.file;
    const baseFile = mod.file.replace(/\.disabled$/i, '');
    const meta = state.mods.updates
      ? state.mods.updates.find((u) => u.dir === 'mods' && (u.file === mod.file || u.file === baseFile))
      : null;
    const sub = [mod.version ? t('mods.version', { v: mod.version }) : null, mod.file].filter(Boolean).join(' · ');
    return `
      <div class="mod-row${disabled ? ' disabled' : ''}" data-mod-file="${escapeHtml(mod.file)}">
        <div class="mod-ico${disabled ? ' off' : ''}">${ICONS.cube}</div>
        <div class="mod-txt">
          <div class="mod-name"><span>${escapeHtml(title)}</span>${disabled ? `<span class="chip plain">${escapeHtml(t('mods.disabledTag'))}</span>` : ''}${meta && meta.available ? `<span class="chip gold">${escapeHtml(t('mods.updateAvailable'))}</span>` : ''}</div>
          <div class="mod-sub">${escapeHtml(sub)}</div>
        </div>
        <div class="mod-actions">
          ${contentVersionControls(meta)}
          <button class="btn btn-ghost btn-sm" type="button" data-mod-toggle="${escapeHtml(mod.file)}" data-mod-key="${escapeHtml(key)}">${escapeHtml(t(disabled ? 'mods.toggleOn' : 'mods.toggleOff'))}</button>
          <button class="btn btn-ghost btn-sm mod-remove" type="button" data-mod-remove="${escapeHtml(mod.file)}" data-mod-key="${escapeHtml(key)}" data-mod-name="${escapeHtml(title)}">${escapeHtml(t('mods.remove'))}</button>
        </div>
      </div>`;
  }

  function modResultHtml(r, mcVersion, installedNames, installedIds) {
    const busyKey = r.projectId;
    const installing = !!state.mods.installing[busyKey];
    const installed = installedIds.has(r.projectId) || installedIds.has(r.slug);
    const icon = r.iconUrl
      ? `<span class="mod-ico mod-ico-img"><img src="${escapeHtml(r.iconUrl)}" alt=""></span>`
      : `<span class="mod-ico">${ICONS.cube}</span>`;
    return `
      <article class="mod-result" data-project="${escapeHtml(r.projectId)}" data-slug="${escapeHtml(r.slug || '')}">
        ${icon}
        <div class="mod-txt">
          <div class="mod-name"><span>${escapeHtml(r.title)}</span>${installed ? `<span class="chip ok">${escapeHtml(t('mods.installedTag'))}</span>` : ''}</div>
          <p class="mod-desc">${escapeHtml(r.description)}</p>
          <div class="mod-meta">
            <span class="chip plain">${escapeHtml(t('mods.downloads', { n: formatCount(r.downloads) }))}</span>
            ${r.categories.slice(0, 3).map((c) => `<span class="chip plain">${escapeHtml(c)}</span>`).join('')}
          </div>
        </div>
        <div class="mod-actions">
          <button class="btn btn-cyan btn-sm" type="button" data-install-project="${escapeHtml(r.projectId)}" data-install-slug="${escapeHtml(r.slug || '')}" data-install-title="${escapeHtml(r.title)}"${installing ? ' disabled' : ''}>${installing ? `<span class="spinner"></span>${escapeHtml(t('mods.installing'))}` : (installed ? ICONS.check : ICONS.download) + `<span>${escapeHtml(t(installed ? 'mods.installedBtn' : 'mods.install'))}</span>`}</button>
        </div>
      </article>`;
  }

  function renderMods(section) {
    if (!section) return;
    section.innerHTML = `<div class="mods-page">${modsHtml()}</div>`;
    bindMods(section);
  }

  function bindMods(section) {
    const page = $('.mods-page', section);
    if (!page) return;

    const gotoVersions = $('#mods-goto-versions', page);
    if (gotoVersions) gotoVersions.addEventListener('click', () => go('versions'));

    const modFilter = $('#mods-filter', page);
    if (modFilter) {
      const applyModFilter = () => {
        state.mods.filter = modFilter.value;
        const q = modFilter.value.trim().toLowerCase();
        $$('[data-mod-file]', page).forEach((row) => {
          row.style.display = !q || row.textContent.toLowerCase().includes(q) ? '' : 'none';
        });
      };
      modFilter.addEventListener('input', applyModFilter);
      applyModFilter();
    }

    const versionSelect = $('#mods-version', page);
    if (versionSelect) {
      versionSelect.addEventListener('change', async () => {
        state.mods.key = versionSelect.value || null;
        state.mods.msg = null;
        state.mods.results = [];
        state.mods.searched = false;
        state.mods.searching = false;
        state.mods.loadingMore = false;
        state.mods.searchError = null;
        state.mods.query = '';
        await loadMods();
      });
    }

    $$('[data-mods-tab]', page).forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mods.tab = btn.dataset.modsTab;
        renderMods(section);
        if (state.mods.tab === 'browse') {
          const q = $('#mods-query', section);
          if (q) q.focus();
        }
      });
    });

    const openFolder = $('#mods-open-folder', page);
    if (openFolder) openFolder.addEventListener('click', () => window.lagon.openModsFolder(state.mods.key).catch(() => {}));

    const addJar = $('#mods-add-jar', page);
    if (addJar) {
      addJar.addEventListener('click', async () => {
        if (state.mods.localBusy) return;
        state.mods.localBusy = true;
        state.mods.msg = null;
        try {
          const res = await window.lagon.pickLocalMods();
          state.mods.localBusy = false;
          if (res && res.installed && res.installed.length) {
            const errs = res.errors && res.errors.length ? ' ' + t('mods.localErrors', { errors: res.errors.join('; ') }) : '';
            state.mods.msg = { text: t('mods.localDone', { n: res.installed.length }) + errs, cls: res.errors && res.errors.length ? 'error' : '' };
            await loadMods();
            return;
          }
          if (res && res.errors && res.errors.length) {
            state.mods.msg = { text: t('mods.localErrors', { errors: res.errors.join('; ') }), cls: 'error' };
          }
          renderMods(section);
        } catch (err) {
          state.mods.localBusy = false;
          state.mods.msg = { text: t('mods.localErrors', { errors: cleanError(err) }), cls: 'error' };
          renderMods(section);
        }
      });
    }

    $$('[data-mod-toggle]', page).forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await window.lagon.toggleMod({ key: btn.dataset.modKey, file: btn.dataset.modToggle });
          state.mods.msg = null;
        } catch (err) {
          state.mods.msg = { text: cleanError(err), cls: 'error' };
        }
        await loadMods();
      });
    });

    $$('[data-mod-remove]', page).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const name = btn.dataset.modName || btn.dataset.modRemove;
        const ok = await confirmDialog({
          title: t('confirm.removeTitle'),
          text: t('mods.removeConfirm', { name }),
          confirmLabel: t('confirm.remove'),
          cancelLabel: t('confirm.cancel')
        });
        if (!ok) return;
        try {
          await window.lagon.removeMod({ key: btn.dataset.modKey, file: btn.dataset.modRemove });
          state.mods.msg = null;
        } catch (err) {
          state.mods.msg = { text: cleanError(err), cls: 'error' };
        }
        await loadMods();
      });
    });

    const queryInput = $('#mods-query', page);
    const searchBtn = $('#mods-search-btn', page);
    const doSearch = async () => {
      if (state.mods.searching) return;
      const q = (queryInput && queryInput.value ? queryInput.value : '').trim();
      state.mods.query = q;
      state.mods.searched = false;
      state.mods.results = [];
      state.mods.searchError = null;
      await loadModsBrowse();
    };
    if (searchBtn) searchBtn.addEventListener('click', doSearch);
    if (queryInput) {
      queryInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); doSearch(); }
      });
    }
    const moreBtn = $('#mods-more-btn', page);
    if (moreBtn) moreBtn.addEventListener('click', () => loadModsBrowse({ append: true }));

    // Durchsuchen-Tab: Beliebteste Fabric-Mods automatisch laden (ohne Suche)
    if (state.mods.tab === 'browse' && !state.mods.searched && !state.mods.searching) {
      loadModsBrowse();
      return;
    }

    // Update-Button + Versionswechsler für Mods/Resourcepacks/Shader
    const applyContentVersion = async (itemKey, versionId) => {
      if (!itemKey || !versionId || state.mods.busyContent[itemKey]) return;
      state.mods.busyContent[itemKey] = true;
      state.mods.msg = null;
      renderMods(section);
      try {
        const res = await window.lagon.setContentVersion({ key: state.mods.key, itemKey, versionId });
        delete state.mods.busyContent[itemKey];
        state.mods.msg = { text: t('mods.contentUpdated', { file: res.file, version: res.versionNumber || '' }), cls: '' };
      } catch (err) {
        delete state.mods.busyContent[itemKey];
        state.mods.msg = { text: t('mods.contentUpdateError', { error: cleanError(err) }), cls: 'error' };
      }
      await loadMods();
    };
    $$('[data-content-update]', page).forEach((btn) => {
      btn.addEventListener('click', () => {
        const meta = (state.mods.updates || []).find((u) => u.key === btn.dataset.contentUpdate);
        if (meta && meta.latest) applyContentVersion(meta.key, meta.latest.id);
      });
    });
    $$('[data-content-switch]', page).forEach((sel) => {
      sel.addEventListener('change', () => applyContentVersion(sel.dataset.contentSwitch, sel.value));
    });

    $$('[data-install-project]', page).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const projectId = btn.dataset.installProject;
        if (state.mods.installing[projectId]) return;
        state.mods.installing[projectId] = true;
        state.mods.installingNames[projectId] = btn.dataset.installTitle || projectId;
        state.mods.msg = null;
        state.mods.searchError = null;
        renderMods(section);
        try {
          const info = modsSelectedInfo();
          const res = await window.lagon.installModrinth({ key: state.mods.key, projectId, slug: btn.dataset.installSlug || null, title: btn.dataset.installTitle || null, mcVersion: info && info.mcVersion });
          delete state.mods.installing[projectId];
          state.mods.msg = { text: `${res.file} – ${t('mods.installedBtn')}`, cls: '' };
          await loadMods();
        } catch (err) {
          delete state.mods.installing[projectId];
          state.mods.searchError = t('mods.installError', { error: cleanError(err) });
          renderMods(section);
        }
      });
    });
  }

  // ------------------------------------------------------------------------
  // Modpacks (Modrinth)
  // ------------------------------------------------------------------------
  // ---- Modpacks ----
  function defaultWizard() {
    const versions = (state.catalog || []).filter((v) => v && v.fabricSupported);
    return {
      name: '',
      mcVersion: versions.length ? versions[0].id : '',
      type: 'mod',
      query: '',
      searching: false,
      results: [],
      searched: false,
      searchError: null,
      selected: [],
      cfInput: '',
      cfBusy: false,
      cfError: null,
      includeFabricApi: true,
      includeLagonMods: true,
      creating: false,
      error: null
    };
  }

  function wizItemKey(x) {
    return `${(x && x.source) || 'modrinth'}:${(x && (x.projectId || x.slug)) || ''}:${(x && x.projectType) || 'mod'}`;
  }

  async function loadWizardContent({ append = false } = {}) {
    const w = state.modpacks.wizard;
    if (!w || w.searching) return;
    w.searching = true;
    w.searched = true;
    w.searchError = null;
    if (!append) w.results = [];
    renderModpacks($('.page[data-page="versions"]'));
    try {
      const res = await window.lagon.searchModpackContent({
        projectType: w.type,
        query: w.query || '',
        mcVersion: w.mcVersion || null,
        limit: 24,
        offset: append ? (w.results || []).length : 0
      });
      w.results = append ? [...(w.results || []), ...(res || [])] : (res || []);
    } catch (err) {
      w.searchError = cleanError(err);
    }
    w.searching = false;
    if (state.page === 'versions') renderModpacks($('.page[data-page="versions"]'));
  }

  function wizResultHtml(r, idx, w) {
    const added = (w.selected || []).some((x) => wizItemKey(x) === wizItemKey({ ...r, projectType: w.type }));
    const icon = r.iconUrl
      ? `<span class="mod-ico mod-ico-img"><img src="${escapeHtml(r.iconUrl)}" alt=""></span>`
      : `<span class="mod-ico">${ICONS.cube}</span>`;
    return `
      <article class="mod-result wiz-result" data-wiz-project="${escapeHtml(r.projectId || r.slug || '')}">
        ${icon}
        <div class="mod-txt">
          <div class="mod-name"><span>${escapeHtml(r.title)}</span>${added ? `<span class="chip ok">${escapeHtml(t('modpacks.wizAdded'))}</span>` : ''}</div>
          <p class="mod-desc">${escapeHtml(r.description || '')}</p>
          <div class="mod-meta">
            <span class="chip plain">${escapeHtml(t('modpacks.downloads', { n: formatCount(r.downloads) }))}</span>
            ${(r.categories || []).slice(0, 3).map((c) => `<span class="chip plain">${escapeHtml(c)}</span>`).join('')}
          </div>
        </div>
        <div class="mod-actions">
          <button class="btn ${added ? 'btn-ghost' : 'btn-cyan'} btn-sm" type="button" data-wiz-add="${idx}">${added ? ICONS.check : ICONS.download}<span>${escapeHtml(t(added ? 'modpacks.wizAdded' : 'modpacks.wizAdd'))}</span></button>
        </div>
      </article>`;
  }

  function wizardHtml() {
    const w = state.modpacks.wizard || defaultWizard();
    const versions = (state.catalog || []).filter((v) => v && v.fabricSupported);
    if (!versions.length) {
      return `<div class="mods-empty-inline"><span class="soon-ico">${ICONS.package}</span><div><div class="soon-title">${escapeHtml(t('modpacks.wizNoVersions'))}</div></div><button class="btn btn-cyan btn-sm" id="packs-goto-versions" type="button">${escapeHtml(t('modpacks.goVersions'))}</button></div>`;
    }
    if (!w.mcVersion || !versions.some((v) => v.id === w.mcVersion)) w.mcVersion = versions[0].id;
    const task = state.tasks['pack:create'];
    const pct = taskPercent(task);
    return `
      <div class="wizard wizard-simple">
        <div class="wiz-head">
          <div class="soon-ico">${ICONS.package}</div>
          <div class="set-txt">
            <div class="set-title">${escapeHtml(t('modpacks.wizardTitle'))}</div>
            <p class="set-sub">${escapeHtml(t('modpacks.wizardSub'))}</p>
          </div>
        </div>
        <div class="wiz-form">
          <label class="wiz-field wiz-field-name">
            <span class="lbl">${escapeHtml(t('modpacks.wizName'))}</span>
            <input class="text-input" id="wiz-name" type="text" spellcheck="false" autocomplete="off" maxlength="48" placeholder="${escapeHtml(t('modpacks.wizNamePh'))}" value="${escapeHtml(w.name || '')}">
          </label>
          <label class="wiz-field">
            <span class="lbl">${escapeHtml(t('modpacks.wizVersion'))}</span>
            <select id="wiz-version" class="mods-select">${versions.map((v) => `<option value="${escapeHtml(v.id)}"${v.id === w.mcVersion ? ' selected' : ''}>${escapeHtml(v.id)} · Fabric</option>`).join('')}</select>
          </label>
        </div>
        <div class="wiz-create-row wiz-create-simple">
          <p class="skin-hint">${escapeHtml(t('modpacks.wizNextHint'))}</p>
          <div class="mods-toolbar-actions">
            <button class="btn btn-cyan" id="wiz-create" type="button"${w.creating ? ' disabled' : ''}>${ICONS.check}<span>${escapeHtml(w.creating ? t('modpacks.wizCreating') : t('modpacks.wizCreate'))}</span></button>
          </div>
        </div>
        ${w.creating || (task && !task.done) ? `
          <div class="task-box pack-task" data-task-progress="pack:create">
            <div class="task-line"><span class="task-detail">${escapeHtml(task ? phaseText(task) : t('modpacks.wizProgress'))}</span><span class="task-pct">${pct}%</span></div>
            <div class="task-bar"><div class="task-fill" style="width:${pct}%"></div></div>
          </div>` : ''}
        ${w.error ? `<div class="mods-msg error">${escapeHtml(w.error)}</div>` : ''}
      </div>`;
  }

  function giftText(g, field) {
    const base = g.id === 'create-complete' ? 'giftCreateComplete' : g.id === 'create-pure' ? 'giftCreatePure' : ('gift_' + String(g.id || '').replace(/-/g, '_'));
    const key = 'modpacks.' + base + (field === 'title' ? 'Title' : 'Desc');
    const val = t(key);
    return val && val !== key ? val : (field === 'title' ? (g.name || g.id) : '');
  }

  function giftCardHtml(g) {
    const packs = state.modpacks.packs || [];
    const installed = packs.find((p) => p.gift === g.id || p.key === g.id);
    const taskId = 'gift:' + g.id;
    const task = state.tasks[taskId];
    const busy = !!task && !task.done;
    const pct = taskPercent(task);
    const title = giftText(g, 'title');
    const desc = giftText(g, 'desc');
    return `
      <div class="gift-card" data-gift-card="${escapeHtml(g.id)}">
        <div class="gift-card-head">
          <div class="mod-ico gift-ico">${ICONS.gift}</div>
          <div class="mod-txt">
            <div class="mod-name"><span>${escapeHtml(title)}</span><span class="chip gold">${escapeHtml(t('modpacks.giftTag'))}</span></div>
            <div class="mod-sub">${escapeHtml(['1.20.1 · Fabric', t('modpacks.mods', { n: g.mods || 0 })].join(' · '))}</div>
          </div>
        </div>
        <p class="gift-desc">${escapeHtml(desc)}</p>
        <div class="gift-actions">
          ${installed
            ? `<span class="chip ok">${escapeHtml(t('modpacks.installedTag'))}</span><button class="btn btn-ghost btn-sm" type="button" data-pack-open-btn="${escapeHtml(installed.key || installed.id)}">${escapeHtml(t('modpacks.giftOpen'))}</button>`
            : `<span class="chip plain">${escapeHtml(t('modpacks.giftFree'))}</span><button class="btn btn-cyan btn-sm" type="button" data-gift-create="${escapeHtml(g.id)}"${busy ? ' disabled' : ''}>${busy ? '<span class="spinner"></span>' : ICONS.gift}<span>${escapeHtml(busy ? t('modpacks.giftAdding') : t('modpacks.giftAdd'))}</span></button>`}
        </div>
        ${busy ? `<div class="task-box pack-task" data-task-progress="gift:${escapeHtml(g.id)}">
          <div class="task-line"><span class="task-detail">${escapeHtml(task ? phaseText(task) : t('modpacks.giftAdding'))}</span><span class="task-pct">${pct}%</span></div>
          <div class="task-bar"><div class="task-fill" style="width:${pct}%"></div></div>
        </div>` : ''}
      </div>`;
  }

  function hasPlayed120() {
    const played = state.config && state.config.playedVersions;
    if (!played || typeof played !== 'object') return false;
    return Object.keys(played).some((v) => {
      const s = String(v);
      return s === '1.20' || s.startsWith('1.20.') || s.startsWith('1.20-');
    });
  }

  function giftSectionHtml() {
    // Geschenk-Packs erst zeigen, wenn der Spieler schon einmal eine 1.20.x-Version gespielt hat.
    if (!hasPlayed120()) return '';
    const gifts = state.modpacks.gifts || [];
    if (!gifts.length) return '';
    return `
      <div class="gift-section">
        <div class="mods-toolbar">
          <div class="mods-toolbar-title"><span class="set-title">${escapeHtml(t('modpacks.giftsTitle'))}</span><span class="chip gold">${escapeHtml(t('modpacks.giftTag'))}</span></div>
        </div>
        <div class="gift-grid">${gifts.map(giftCardHtml).join('')}</div>
      </div>`;
  }

  function lagonSupportedVersion(mcVersion) {
    const v = String(mcVersion || '');
    return v.startsWith('26.3') || v.startsWith('26.4') || v.startsWith('1.21.11');
  }

  function isCreate120Version(mcVersion) {
    return String(mcVersion || '').startsWith('1.20.');
  }

  function packSettingsHtml(p) {
    const key = p.key || p.id;
    const lagonOn = p.lagonMods !== false;
    const lagonSupported = lagonSupportedVersion(p.mcVersion);
    const lagonHint = isCreate120Version(p.mcVersion) ? t('modpacks.lagon120Hint')
      : lagonSupported ? t('modpacks.lagonModsHint') : t('modpacks.lagonUnsupportedHint');
    const lagonBtn = lagonSupported
      ? `<button class="btn ${lagonOn ? 'btn-cyan' : 'btn-ghost'} btn-sm" type="button" data-pack-lagon="${escapeHtml(key)}" data-lagon-on="${lagonOn ? '1' : '0'}">${lagonOn ? ICONS.check : ''}<span>${escapeHtml(lagonOn ? t('modpacks.lagonOn') : t('modpacks.lagonOff'))}</span></button>`
      : `<button class="btn btn-ghost btn-sm" type="button" disabled><span>${escapeHtml(t('modpacks.lagonUnavailable'))}</span></button>`;
    return `
      <div class="mods-toolbar">
        <div class="mods-toolbar-title"><span class="set-title">${escapeHtml(t('modpacks.detailSettings'))}</span><span class="chip plain">${escapeHtml((p.mcVersion || '') + ' · Fabric')}</span></div>
      </div>
      <div class="pack-setting-row">
        <div class="set-txt">
          <div class="set-title">${escapeHtml(t('modpacks.lagonMods'))}</div>
          <p class="set-sub">${escapeHtml(lagonHint)}</p>
        </div>
        ${lagonBtn}
      </div>
      ${lagonSupported ? `<p class="skin-hint">${escapeHtml(t('modpacks.lagonVanillaHint'))}</p>` : ''}
      <div class="pack-setting-row pack-danger-row">
        <div class="set-txt">
          <div class="set-title">${escapeHtml(t('modpacks.remove'))}</div>
          <p class="set-sub">${escapeHtml(t('modpacks.removeHint'))}</p>
        </div>
        <button class="btn btn-ghost btn-sm mod-remove" type="button" data-pack-remove="${escapeHtml(key)}" data-pack-name="${escapeHtml(p.name || p.id)}">${escapeHtml(t('modpacks.remove'))}</button>
      </div>`;
  }

  function packsHtml() {
    const mp = state.modpacks;
    const fabricInstalled = Object.keys(state.installed || {}).some((k) => state.installed[k] && state.installed[k].fabric);
    const packs = mp.packs || [];
    const selected = mp.tab === 'installed' && mp.selectedKey ? packs.find((p) => (p.key || p.id) === mp.selectedKey) : null;

    if (selected) {
      const key = selected.key || selected.id;
      const notice = isCreate120Version(selected.mcVersion)
        ? `<div class="mods-msg modpack-notice">${escapeHtml(t('modpacks.lagon120Hint'))}</div>`
        : `${mp.msg ? `<div class="mods-msg${mp.msg.cls ? ' ' + mp.msg.cls : ''}">${escapeHtml(mp.msg.text)}</div>` : ''}`;
      const tab = mp.detailTab || 'mods';
      const installedCount = state.mods.key === key && Array.isArray(state.mods.list.installed)
        ? (state.mods.list.installed.length + (state.mods.list.disabled || []).length)
        : (selected.mods || []).length;
      const head = `
        <div class="mods-bar pack-detail-bar">
          <div class="mods-bar-left pack-detail-left">
            <button class="btn btn-ghost btn-sm pack-back" type="button" data-pack-back>← ${escapeHtml(t('modpacks.back'))}</button>
            <div class="mod-ico${selected.iconUrl ? ' mod-ico-img' : ''}">${selected.iconUrl ? `<img src="${escapeHtml(selected.iconUrl)}" alt="">` : ICONS.package}</div>
            <div class="pack-detail-title">
              <div class="mod-name"><span>${escapeHtml(selected.name || selected.title || key)}</span><span class="chip ok">${escapeHtml(t('modpacks.installedTag'))}</span>${selected.gift ? `<span class="chip gold">${escapeHtml(t('modpacks.giftTag'))}</span>` : ''}</div>
              <div class="mod-sub">${escapeHtml([(selected.mcVersion || '') + ' · Fabric', t(installedCount === 1 ? 'mods.namedOne' : 'mods.named', { n: installedCount }), key].join(' · '))}</div>
            </div>
          </div>
          <div class="mods-bar-right pack-detail-actions">
            <button class="btn btn-cyan btn-sm" type="button" data-pack-play="${escapeHtml(key)}">${ICONS.play}<span>${escapeHtml(t('modpacks.launch'))}</span></button>
          </div>
        </div>
        <div class="seg mods-tabs pack-detail-tabs" role="tablist">
          <button class="seg-btn${tab === 'mods' ? ' active' : ''}" type="button" data-pack-detail-tab="mods">${escapeHtml(t('modpacks.detailMods'))}${installedCount ? ` <span class="seg-count">${installedCount}</span>` : ''}</button>
          <button class="seg-btn${tab === 'settings' ? ' active' : ''}" type="button" data-pack-detail-tab="settings">${escapeHtml(t('modpacks.detailSettings'))}</button>
        </div>`;
      if (tab === 'settings') {
        return `
          ${head}
          ${mp.msg ? `<div class="mods-msg${mp.msg.cls ? ' ' + mp.msg.cls : ''}">${escapeHtml(mp.msg.text)}</div>` : ''}
          <div class="card mods-panel pack-settings">${packSettingsHtml(selected)}</div>`;
      }
      return `
        ${head}
        ${notice}
        <div class="mods-mount" data-pack-mount="${escapeHtml(key)}"></div>`;
    }

    let body;
    if (mp.tab === 'installed') {
      body = `
        <div class="mods-toolbar">
          <div class="mods-toolbar-title"><span class="set-title">${escapeHtml(t('modpacks.installedTitle'))}</span><span class="chip plain">${escapeHtml(t('modpacks.installedSub'))}</span></div>
          <div class="mods-toolbar-actions">
            <button class="btn btn-cyan btn-sm" type="button" data-packs-tab="create">${escapeHtml(t('modpacks.newTab'))}</button>
          </div>
        </div>
        ${mp.msg ? `<div class="mods-msg${mp.msg.cls ? ' ' + mp.msg.cls : ''}">${escapeHtml(mp.msg.text)}</div>` : ''}
        ${giftSectionHtml()}
        ${packs.length
          ? `<p class="mods-note">${escapeHtml(t('modpacks.selectHint'))}</p>
             <div class="mods-list">${packs.map((p) => `
              <div class="mod-row pack-row pack-row-open" data-pack-open="${escapeHtml(p.key || p.id)}" role="button" tabindex="0">
                <div class="mod-ico${p.iconUrl ? ' mod-ico-img' : ''}">${p.iconUrl ? `<img src="${escapeHtml(p.iconUrl)}" alt="">` : ICONS.package}</div>
                <div class="mod-txt">
                  <div class="mod-name"><span>${escapeHtml(p.name || p.id)}</span><span class="chip ok">${escapeHtml(t('modpacks.installedTag'))}</span>${p.gift ? `<span class="chip gold">${escapeHtml(t('modpacks.giftTag'))}</span>` : ''}</div>
                  <div class="mod-sub">${escapeHtml([p.mcVersion + (p.fabric ? ' · Fabric' : ''), t('modpacks.mods', { n: (p.mods || []).length }), p.id].join(' · '))}</div>
                </div>
                <div class="mod-actions">
                  <button class="btn btn-cyan btn-sm" type="button" data-pack-open-btn="${escapeHtml(p.key || p.id)}">${ICONS.settings}<span>${escapeHtml(t('modpacks.open'))}</span></button>
                  <button class="btn btn-ghost btn-sm" type="button" data-pack-play="${escapeHtml(p.id)}">${ICONS.play}<span>${escapeHtml(t('modpacks.launch'))}</span></button>
                  <button class="btn btn-ghost btn-sm mod-remove" type="button" data-pack-remove="${escapeHtml(p.id)}" data-pack-name="${escapeHtml(p.name || p.id)}">${escapeHtml(t('modpacks.remove'))}</button>
                </div>
              </div>`).join('')}</div>`
          : `<div class="mods-empty-inline"><span class="soon-ico">${ICONS.package}</span><div><div class="soon-title">${escapeHtml(t('modpacks.emptyTitle'))}</div><p class="soon-sub">${escapeHtml(t('modpacks.emptySub'))}</p><div class="mods-empty-row"><button class="btn btn-cyan btn-sm" type="button" data-packs-tab="create">${escapeHtml(t('modpacks.newTab'))}</button><button class="btn btn-ghost btn-sm" type="button" data-packs-tab="browse">${escapeHtml(t('modpacks.browseTab'))}</button></div></div></div>`}`;
    } else if (mp.tab === 'browse') {
      const res = mp.results || [];
      body = `
        <div class="mods-searchrow">
          <div class="mods-searchbox">
            <span class="mods-search-ico">${ICONS.search}</span>
            <input class="text-input" id="packs-query" type="text" spellcheck="false" autocomplete="off" placeholder="${escapeHtml(t('modpacks.searchPlaceholder'))}" value="${escapeHtml(mp.query)}">
          </div>
          <button class="btn btn-cyan" id="packs-search-btn" type="button"${mp.searching ? ' disabled' : ''}>${escapeHtml(mp.searching ? t('modpacks.searching') : t('modpacks.search'))}</button>
        </div>
        <p class="mods-note">${escapeHtml(t('modpacks.resultsNote'))}</p>
        ${mp.searchError ? `<div class="mods-msg error">${escapeHtml(t('modpacks.searchError', { error: mp.searchError }))}</div>` : ''}
        ${mp.searching && !res.length
          ? `<div class="mods-loading"><span class="spinner big"></span><span>${escapeHtml(t('modpacks.searching'))}</span></div>`
          : (mp.searched && !res.length && !mp.searchError
            ? `<div class="mods-empty-inline"><span class="soon-ico">${ICONS.search}</span><div><div class="soon-title">${escapeHtml(t('modpacks.noResults'))}</div></div></div>`
            : (res.length ? `<div class="mods-results">${res.map(packResultHtml).join('')}</div>` : `<div class="mods-empty-inline"><span class="soon-ico">${ICONS.package}</span><div><div class="soon-title">${escapeHtml(t('modpacks.emptySearch'))}</div></div></div>`))}`;
    } else {
      body = wizardHtml();
    }
    return `
      ${fabricInstalled ? '' : `<div class="card mods-empty" style="margin-bottom:16px;padding:22px 24px;flex-direction:row;text-align:left;gap:16px;align-items:center"><div class="soon-ico" style="margin:0;width:54px;height:54px;border-radius:16px">${ICONS.package}</div><div class="set-txt"><p class="set-sub">${escapeHtml(t('modpacks.noFabric'))}</p></div><button class="btn btn-cyan" id="packs-goto-versions" type="button">${escapeHtml(t('modpacks.goVersions'))}</button></div>`}
      <div class="mods-bar">
        <div class="mods-bar-left"><span class="chip gold">${escapeHtml(t('modpacks.packsFound', { n: packs.length }))}</span></div>
        <div class="seg mods-tabs" role="tablist">
          <button class="seg-btn${mp.tab === 'installed' ? ' active' : ''}" type="button" data-packs-tab="installed">${escapeHtml(t('modpacks.installedTitle'))}</button>
          <button class="seg-btn${mp.tab === 'browse' ? ' active' : ''}" type="button" data-packs-tab="browse">${escapeHtml(t('modpacks.browseTab'))}</button>
          <button class="seg-btn${mp.tab === 'create' ? ' active' : ''}" type="button" data-packs-tab="create">${escapeHtml(t('modpacks.newTab'))}</button>
        </div>
      </div>
      <div class="card mods-panel">${body}</div>`;
  }

  function packResultHtml(r) {
    const mp = state.modpacks;
    const task = mp.installTasks[r.projectId];
    const installing = !!task && !task.done;
    const done = mp.installedIds && mp.installedIds[r.slug];
    const pct = task && task.total > 1 ? Math.min(100, Math.round(((task.current || 0) / task.total) * 100)) : (task && task.phase === 'phaseDone' ? 100 : 0);
    return `
      <article class="mod-result pack-result" data-pack-project="${escapeHtml(r.projectId)}">
        <div class="mod-ico${r.iconUrl ? ' mod-ico-img' : ''}">${r.iconUrl ? `<img src="${escapeHtml(r.iconUrl)}" alt="">` : ICONS.package}</div>
        <div class="mod-txt">
          <div class="mod-name"><span>${escapeHtml(r.title)}</span>${done ? `<span class="chip ok">${escapeHtml(t('modpacks.installedTag'))}</span>` : ''}</div>
          <p class="mod-desc">${escapeHtml(r.description)}</p>
          <div class="mod-meta">
            <span class="chip plain">${escapeHtml(t('modpacks.downloads', { n: formatCount(r.downloads) }))}</span>
            ${r.categories.slice(0, 3).map((c) => `<span class="chip plain">${escapeHtml(c)}</span>`).join('')}
          </div>
          ${installing ? `<div class="task-box pack-task"><div class="task-line"><span class="task-detail">${escapeHtml(t('modpacks.' + task.phase) || task.phase)}${task.total > 1 ? ' · ' + (task.current || 0) + ' / ' + task.total : ''}</span><span class="task-pct">${pct}%</span></div><div class="task-bar"><div class="task-fill" style="width:${pct}%"></div></div></div>` : ''}
        </div>
        <div class="mod-actions">
          <button class="btn btn-cyan btn-sm" type="button" data-pack-install="${escapeHtml(r.projectId)}" data-pack-slug="${escapeHtml(r.slug || '')}"${installing ? ' disabled' : ''}>${installing ? `<span class="spinner"></span>${escapeHtml(t('modpacks.installing'))}` : (done ? ICONS.check : ICONS.download) + `<span>${escapeHtml(t(done ? 'modpacks.installedBtn' : 'modpacks.install'))}</span>`}</button>
        </div>
      </article>`;
  }

  async function loadModpacks() {
    state.modpacks.packsLoading = true;
    try {
      // Pack-Liste + Geschenk-Packs kommen direkt aus dem Hauptprozess (kein Warten auf den Versions-Katalog)
      const giftsPromise = (state.modpacks.gifts && state.modpacks.gifts.length)
        ? Promise.resolve(state.modpacks.gifts)
        : Promise.resolve(window.lagon.getGiftPacks ? window.lagon.getGiftPacks() : []).catch(() => []);
      const [res, gifts] = await Promise.all([window.lagon.listModpacks(), giftsPromise]);
      state.modpacks.packs = res || [];
      state.modpacks.gifts = gifts || [];
    } catch (err) {
      state.modpacks.msg = { text: cleanError(err), cls: 'error' };
    }
    state.modpacks.packsLoading = false;
    const packsNow = state.modpacks.packs || [];
    if (state.modpacks.selectedKey && !packsNow.some((p) => (p.key || p.id) === state.modpacks.selectedKey)) {
      state.modpacks.selectedKey = null;
    }
    if (state.page === 'versions') renderModpacks($('.page[data-page="versions"]'));
    // Katalog (Fabric-Versionen fuer den Wizard) im Hintergrund nachladen
    if (!state.catalog) {
      loadLibrary().then(() => {
        if (state.page === 'versions' && state.modpacks.tab === 'create') renderModpacks($('.page[data-page="versions"]'));
      }).catch(() => {});
    }
  }

  function renderModpacks(section) {
    const pageEl = $('.page[data-page="versions"]') || section;
    if (pageEl) renderVersions(pageEl);
  }

  function bindModpacks(section) {
    const page = $('.modpacks-page', section);
    if (!page) return;
    const goto = $('#packs-goto-versions', page);
    if (goto) goto.addEventListener('click', () => go('versions'));
    const openPack = (key) => {
      if (!key) return;
      state.modpacks.selectedKey = key;
      state.modpacks.detailTab = 'mods';
      state.modpacks.msg = null;
      state.mods.key = key;
      state.mods.tab = 'installed';
      state.mods.msg = null;
      state.mods.updates = null;
      state.mods.results = [];
      state.mods.searched = false;
      state.mods.query = '';
      state.mods.list = { installed: [], disabled: [], dir: null, fabric: false, mcVersion: null };
      renderModpacks(section);
      try { const main = $('#main'); if (main) main.scrollTop = 0; } catch { /* egal */ }
    };
    $$('[data-gift-create]', page).forEach((btn) => btn.addEventListener('click', async () => {
      const giftId = btn.dataset.giftCreate;
      const taskId = 'gift:' + giftId;
      if (state.tasks[taskId] && !state.tasks[taskId].done) return;
      state.tasks[taskId] = { phase: 'search', current: 0, total: 1, done: false };
      state.modpacks.msg = null;
      renderModpacks(section);
      try {
        const res = await window.lagon.createGiftPack(giftId);
        delete state.tasks[taskId];
        if (res.instance) state.installed[res.instance.id] = res.instance;
        if (res.config) {
          state.config = res.config;
          state.selected = res.config.selectedVersion || state.selected;
          state.installed = res.config.installed || state.installed;
        }
        state.modpacks.tab = 'installed';
        state.modpacks.selectedKey = res.key || null;
        state.modpacks.detailTab = 'mods';
        state.mods.key = res.key || state.mods.key;
        state.mods.tab = 'installed';
        state.mods.msg = null;
        state.mods.updates = null;
        state.mods.results = [];
        state.mods.searched = false;
        state.mods.query = '';
        state.mods.list = { installed: [], disabled: [], dir: null, fabric: false, mcVersion: null };
        state.modpacks.msg = { text: t('modpacks.giftDone', { name: res.name || giftId }), cls: '' };
        await loadModpacks();
      } catch (err) {
        delete state.tasks[taskId];
        state.modpacks.msg = { text: t('modpacks.error', { error: cleanError(err) }), cls: 'error' };
        renderModpacks(section);
      }
    }));

    $$('[data-pack-open-btn]', page).forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPack(btn.dataset.packOpenBtn);
    }));
    $$('.pack-row-open[data-pack-open]', page).forEach((row) => {
      row.addEventListener('click', (e) => { if (e.target.closest('button')) return; openPack(row.dataset.packOpen); });
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPack(row.dataset.packOpen); } });
    });
    $$('[data-pack-back]', page).forEach((btn) => btn.addEventListener('click', () => {
      state.modpacks.selectedKey = null;
      state.modpacks.msg = null;
      renderModpacks(section);
    }));
    $$('[data-pack-detail-tab]', page).forEach((btn) => btn.addEventListener('click', () => {
      state.modpacks.detailTab = btn.dataset.packDetailTab;
      renderModpacks(section);
    }));
    $$('[data-pack-lagon]', page).forEach((btn) => btn.addEventListener('click', async () => {
      const key = btn.dataset.packLagon;
      const next = btn.dataset.lagonOn !== '1';
      btn.disabled = true;
      try {
        const cfg = await window.lagon.setModpackLagon(key, next);
        if (cfg) {
          state.config = cfg;
          state.installed = cfg.installed || state.installed;
        }
        for (const p of state.modpacks.packs || []) if ((p.key || p.id) === key) p.lagonMods = next;
        if (state.installed[key]) state.installed[key].lagonMods = next;
        state.modpacks.msg = { text: t(next ? 'modpacks.lagonOnMsg' : 'modpacks.lagonOffMsg'), cls: '' };
      } catch (err) {
        state.modpacks.msg = { text: t('modpacks.error', { error: cleanError(err) }), cls: 'error' };
      }
      renderModpacks(section);
    }));
    $$('[data-packs-tab]', page).forEach((btn) => {
      btn.addEventListener('click', () => {
        state.modpacks.tab = btn.dataset.packsTab;
        if (state.modpacks.tab === 'create' && !state.modpacks.wizard) state.modpacks.wizard = defaultWizard();
        renderModpacks(section);
        if (state.modpacks.tab === 'browse') { const q = $('#packs-query', section); if (q) q.focus(); }
      });
    });

    // ---- Neues Modpack: erst Name + Version, danach Mods im Modpack hinzufuegen ----
    const wiz = state.modpacks.wizard;
    if (state.modpacks.tab === 'create' && wiz) {
      const wizName = $('#wiz-name', page);
      if (wizName) wizName.addEventListener('input', () => { wiz.name = wizName.value; });
      const wizVer = $('#wiz-version', page);
      if (wizVer) wizVer.addEventListener('change', () => {
        wiz.mcVersion = wizVer.value;
        renderModpacks(section);
      });
      const wizCreate = $('#wiz-create', page);
      if (wizCreate) wizCreate.addEventListener('click', async () => {
        if (wiz.creating) return;
        const nameEl = $('#wiz-name', page);
        if (nameEl) wiz.name = nameEl.value.trim();
        if (!wiz.name) { wiz.error = t('modpacks.wizNeedName'); renderModpacks(section); return; }
        wiz.error = null;
        wiz.creating = true;
        state.tasks['pack:create'] = { phase: 'search', current: 0, total: 1, done: false };
        renderModpacks(section);
        try {
          const res = await window.lagon.createModpack({
            name: wiz.name,
            mcVersion: wiz.mcVersion,
            items: [],
            includeFabricApi: true,
            includeLagonMods: true
          });
          delete state.tasks['pack:create'];
          if (res.instance) state.installed[res.instance.id] = res.instance;
          if (res.config) {
            state.config = res.config;
            state.selected = res.config.selectedVersion || state.selected;
            state.installed = res.config.installed || state.installed;
          }
          state.modpacks.wizard = null;
          state.modpacks.tab = 'installed';
          state.modpacks.selectedKey = res.key || null;
          state.modpacks.detailTab = 'mods';
          state.mods.key = res.key || state.mods.key;
          state.mods.tab = 'installed';
          state.mods.msg = null;
          state.mods.updates = null;
          state.mods.results = [];
          state.mods.searched = false;
          state.mods.query = '';
          state.mods.list = { installed: [], disabled: [], dir: null, fabric: false, mcVersion: null };
          state.modpacks.msg = { text: t('modpacks.wizDone', { name: res.name || wiz.name }), cls: '' };
          await loadModpacks();
        } catch (err) {
          delete state.tasks['pack:create'];
          wiz.creating = false;
          wiz.error = t('modpacks.wizCreateError', { error: cleanError(err) });
          renderModpacks(section);
        }
      });
    }

    const queryInput = $('#packs-query', page);
    const searchBtn = $('#packs-search-btn', page);
    const doSearch = async () => {
      const mp = state.modpacks;
      if (mp.searching) return;
      mp.query = (queryInput && queryInput.value ? queryInput.value : '').trim();
      mp.searching = true;
      mp.searchError = null;
      mp.searched = true;
      renderModpacks(section);
      const q2 = $('#packs-query', section);
      if (q2) { q2.focus(); q2.setSelectionRange(q2.value.length, q2.value.length); }
      try {
        mp.results = await window.lagon.searchModpacks(mp.query);
      } catch (err) {
        mp.results = [];
        mp.searchError = cleanError(err);
      }
      mp.searching = false;
      if (state.page === 'versions') renderModpacks(section);
    };
    if (searchBtn) searchBtn.addEventListener('click', doSearch);
    if (queryInput) queryInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });

    $$('[data-pack-install]', page).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const mp = state.modpacks;
        const projectId = btn.dataset.packInstall;
        if (mp.installTasks[projectId] && !mp.installTasks[projectId].done) return;
        mp.installTasks[projectId] = { phase: 'phaseSearch', current: 0, total: 1 };
        renderModpacks(section);
        try {
          const res = await window.lagon.installModpack({ projectId, slug: btn.dataset.packSlug });
          delete mp.installTasks[projectId];
          mp.msg = { text: `${res.name || res.id} – ${t('modpacks.installedBtn')}`, cls: '' };
          // neue Instanz + Auswahl aus der Antwort übernehmen
          if (res.instance) state.installed[res.instance.id] = res.instance;
          if (res.config) { state.config = res.config; state.selected = res.config.selectedVersion || state.selected; }
          if (res.config && res.config.installed) state.installed = res.config.installed;
          mp.tab = 'installed';
          mp.selectedKey = res.key || null;
          mp.detailTab = 'mods';
          state.mods.key = res.key || state.mods.key;
          state.mods.tab = 'installed';
          state.mods.msg = null;
          state.mods.updates = null;
          state.mods.results = [];
          state.mods.searched = false;
          state.mods.query = '';
          state.mods.list = { installed: [], disabled: [], dir: null, fabric: false, mcVersion: null };
          await loadModpacks();
        } catch (err) {
          delete mp.installTasks[projectId];
          mp.msg = { text: t('modpacks.error', { error: cleanError(err) }), cls: 'error' };
          renderModpacks(section);
        }
      });
    });

    $$('[data-pack-remove]', page).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const name = btn.dataset.packName || btn.dataset.packRemove;
        const ok = await confirmDialog({
          title: t('confirm.removeTitle'),
          text: t('modpacks.removeConfirm', { name }),
          confirmLabel: t('confirm.remove'),
          cancelLabel: t('confirm.cancel')
        });
        if (!ok) return;
        try {
          const removedKey = btn.dataset.packRemove;
          const cfg = await window.lagon.removeModpack(removedKey);
          state.config = cfg;
          state.installed = cfg.installed || {};
          state.selected = cfg.selectedVersion || null;
          state.modpacks.tab = 'installed';
          if (state.modpacks.selectedKey === removedKey) state.modpacks.selectedKey = null;
          if (state.mods.key === removedKey) state.mods.key = null;
          state.modpacks.msg = null;
          await loadModpacks();
        } catch (err) {
          state.modpacks.msg = { text: t('modpacks.error', { error: cleanError(err) }), cls: 'error' };
          renderModpacks(section);
        }
      });
    });

    $$('[data-pack-play]', page).forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const cfg = await window.lagon.selectVersion(btn.dataset.packPlay);
          state.config = cfg; state.selected = cfg.selectedVersion || null;
        } catch { /* ignore */ }
        go('play');
      });
    });
  }

  // ------------------------------------------------------------------------
  // Charakter: Skin & Cape mit 3D-Vorschau
  // ------------------------------------------------------------------------
  function characterData() {
    const c = (state.config && state.config.character) || {};
    return {
      model: c.model === 'slim' ? 'slim' : 'classic',
      skin: c.skin || null,
      skinSource: c.skinSource || 'default',
      cape: c.cape || null
    };
  }

  function skinSourceLabel(char) {
    if (char.skin && char.skinSource === 'official') return t('skin.sourceOfficial');
    if (char.skin) return t('skin.sourceCustom');
    return t('skin.sourceDefault');
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Bild konnte nicht geladen werden.'));
      img.src = src;
    });
  }

  /** Skin-Textur auf 64×64 normalisieren (64×32-Skins werden erweitert). */
  async function buildSkinTexture(dataUrl) {
    const img = await loadImage(dataUrl);
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w === 64 && h === 64) {
      g.drawImage(img, 0, 0);
    } else if (w === 64 && h === 32) {
      g.drawImage(img, 0, 0);
      // Rechten Arm + rechtes Bein in die modernen linken Slots spiegeln
      g.drawImage(img, 40, 16, 16, 16, 32, 48, 16, 16);
      g.drawImage(img, 0, 16, 16, 16, 16, 48, 16, 16);
    } else {
      const sh = Math.min(h, 64);
      g.drawImage(img, 0, 0, Math.min(w, 64), sh, 0, 0, Math.min(w, 64), sh);
    }
    return c;
  }

  /** Lagon-Standard-Skin (64×64, Pixel-Art, Drachen-Hoodie in Rot/Schwarz/Gold). */
  function makeDefaultSkinCanvas() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const HOOD = '#2a1216', HOOD_2 = '#3a191d', ARMOR = '#3a1a1d', ARMOR_2 = '#2c1215';
    const SKIN = '#e7b189', SKIN_2 = '#c98f6b', GOLD = '#ffc83d', GOLD_2 = '#ffe27a', RED = '#d81e2c', RED_2 = '#8f0f1c', DARK = '#160709', WHITE = '#fff8ec';

    // Kopf
    R(0, 0, 32, 16, HOOD);
    R(8, 0, 8, 8, HOOD_2);
    R(0, 8, 8, 8, HOOD);
    R(16, 8, 8, 8, HOOD);
    R(24, 8, 8, 8, HOOD_2);
    R(8, 8, 8, 8, SKIN);
    R(8, 8, 8, 2, HOOD);
    R(8, 10, 1, 3, HOOD);
    R(15, 10, 1, 3, HOOD);
    R(9, 11, 2, 1, WHITE);
    R(13, 11, 2, 1, WHITE);
    R(10, 11, 1, 1, GOLD);
    R(13, 11, 1, 1, GOLD);
    R(9, 10, 2, 1, DARK);
    R(13, 10, 2, 1, DARK);
    R(8, 13, 1, 1, RED);
    R(15, 13, 1, 1, RED);
    R(11, 14, 2, 1, SKIN_2);
    R(12, 9, 1, 2, RED);
    // Kapuzen-Overlay: Gold-Reif + Drachenaugen
    R(40, 8, 8, 1, GOLD);
    R(43, 9, 2, 1, RED);
    R(41, 0, 2, 2, GOLD_2);
    R(45, 0, 2, 2, GOLD_2);

    // Körper
    R(16, 16, 24, 16, ARMOR);
    R(20, 20, 8, 12, ARMOR);
    R(16, 20, 4, 12, ARMOR_2);
    R(28, 20, 4, 12, ARMOR_2);
    R(32, 20, 8, 12, ARMOR_2);
    R(23, 20, 2, 12, RED_2);
    for (let i = 0; i < 8; i += 1) R(20 + i, 20 + i, 2, 2, GOLD);
    R(20, 29, 8, 2, DARK);
    R(23, 29, 2, 2, GOLD);
    R(35, 23, 2, 6, GOLD);
    R(33, 26, 6, 2, GOLD);
    // Jacken-Overlay: goldene Schulterstücke
    R(20, 36, 8, 2, GOLD);
    R(44, 36, 4, 2, GOLD);
    R(52, 36, 4, 2, GOLD);
    R(20, 36, 2, 2, GOLD_2);
    R(26, 36, 2, 2, GOLD_2);

    // Arme (rechts 40,16 / links 32,48)
    const paintArm = (x, y) => {
      R(x, y, 16, 16, ARMOR);
      R(x, y, 4, 4, ARMOR_2);
      R(x, y + 6, 16, 2, RED_2);
      R(x, y + 12, 16, 2, GOLD);
      R(x, y + 14, 16, 2, SKIN);
    };
    paintArm(40, 16);
    paintArm(32, 48);

    // Beine (rechts 0,16 / links 16,48)
    const paintLeg = (x, y) => {
      R(x, y, 16, 16, ARMOR_2);
      R(x, y + 10, 16, 2, GOLD);
      R(x, y + 12, 16, 4, RED_2);
      R(x, y + 15, 16, 1, DARK);
    };
    paintLeg(0, 16);
    paintLeg(16, 48);
    return c;
  }

  const CAPE_BOLT = [
    '....XX....',
    '...XX.....',
    '..XXX.....',
    '..XX......',
    '.XXXXX....',
    '...XX.....',
    '..XXX.....',
    '..XX......',
    '.XXX......',
    '.XX.......',
    'XX........',
    'XX........',
    'X.........',
    'X.........',
    '..........',
    '..........'
  ];

  function capeAccentAt(pattern, x, y) {
    if (x === 0 || x === 9 || y === 0 || y === 15) return true;
    if (pattern === 'bolt') return !!(CAPE_BOLT[y] && CAPE_BOLT[y][x] === 'X');
    if (pattern === 'stripes') return x === 2 || x === 4 || x === 7;
    if (pattern === 'chevron') return y >= 2 && y <= 13 && ((((y + Math.abs(x - 4.5)) | 0) % 4) === 0);
    if (pattern === 'solid') return y >= 13 && y <= 14;
    return false;
  }

  /** Cape-Textur (64×32) mit Muster erzeugen; Cape-Bereich liegt bei (1,1) 10×16. */
  function makeCapeCanvas(base, accent, pattern) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 32;
    const g = c.getContext('2d');
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 10; x += 1) {
        g.fillStyle = capeAccentAt(pattern, x, y) ? accent : base;
        g.fillRect(1 + x, 1 + y, 1, 1);
      }
    }
    return c;
  }

  function makeDefaultCapeCanvas() {
    return makeCapeCanvas('#8f0f1c', '#ffc83d', 'bolt');
  }

  // ---- 3D-Vorschau (kleiner Software-Renderer, keine externen Bibliotheken) ----
  function boxUV(u, v, w, h, d) {
    return {
      top: [u + d, v, w, d],
      bottom: [u + d + w, v, w, d],
      right: [u, v + d, d, h],
      front: [u + d, v + d, w, h],
      left: [u + d + w, v + d, d, h],
      back: [u + d + w + d, v + d, w, h]
    };
  }

  function makeBoxFaces(cx, cy, w, h, d, uv, inflate, kind) {
    const hx = w / 2 + inflate, hy = h / 2 + inflate, hz = d / 2 + inflate;
    const P = (sx, sy, sz) => ({ x: cx + sx * hx, y: cy + sy * hy, z: sz * hz });
    const out = [];
    const add = (key, pts) => {
      const r = uv[key];
      out.push({ pts, u: r[0], v: r[1], uw: r[2], vh: r[3], kind });
    };
    add('front', [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)]);
    add('back', [P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)]);
    add('right', [P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), P(1, 1, -1)]);
    add('left', [P(-1, -1, 1), P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1)]);
    add('top', [P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)]);
    add('bottom', [P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)]);
    return out;
  }

  function buildCharacterFaces(model, hasCape) {
    const slim = model === 'slim';
    const aw = slim ? 3 : 4;
    const ax = 4 + aw / 2;
    const boxes = [
      { cx: 0, cy: 4, w: 8, h: 8, d: 8, uv: boxUV(0, 0, 8, 8, 8), ov: boxUV(32, 0, 8, 8, 8), inflate: 0, ovInflate: 0.55 },
      { cx: 0, cy: 14, w: 8, h: 12, d: 4, uv: boxUV(16, 16, 8, 12, 4), ov: boxUV(16, 32, 8, 12, 4), inflate: 0, ovInflate: 0.3 },
      { cx: -ax, cy: 14, w: aw, h: 12, d: 4, uv: boxUV(40, 16, aw, 12, 4), ov: boxUV(40, 32, aw, 12, 4), inflate: 0, ovInflate: 0.42 },
      { cx: ax, cy: 14, w: aw, h: 12, d: 4, uv: boxUV(32, 48, aw, 12, 4), ov: boxUV(48, 48, aw, 12, 4), inflate: 0, ovInflate: 0.42 },
      { cx: -2, cy: 26, w: 4, h: 12, d: 4, uv: boxUV(0, 16, 4, 12, 4), ov: boxUV(0, 32, 4, 12, 4), inflate: 0, ovInflate: 0.3 },
      { cx: 2, cy: 26, w: 4, h: 12, d: 4, uv: boxUV(16, 48, 4, 12, 4), ov: boxUV(0, 48, 4, 12, 4), inflate: 0, ovInflate: 0.3 }
    ];
    const faces = [];
    for (const b of boxes) {
      faces.push(...makeBoxFaces(b.cx, b.cy, b.w, b.h, b.d, b.uv, b.inflate, 'skin'));
      faces.push(...makeBoxFaces(b.cx, b.cy, b.w, b.h, b.d, b.ov, b.ovInflate, 'skin'));
    }
    if (hasCape) {
      faces.push({
        pts: [
          { x: 5, y: 8.2, z: -2.45 }, { x: -5, y: 8.2, z: -2.45 },
          { x: -5, y: 24, z: -2.7 }, { x: 5, y: 24, z: -2.7 }
        ],
        u: 1, v: 1, uw: 10, vh: 16, kind: 'cape'
      });
    }
    return faces;
  }

  function drawSkinScene(canvas) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!W || !H || !skinView.skinTex) return;
    const char = characterData();
    const tex = skinView.skinTex;
    const cape = skinView.capeTex;
    const yaw = skinView.yaw, pitch = skinView.pitch;
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const unit = Math.min(W / 30, H / 41);
    const ox = W / 2, oy = H / 2 + unit * 1.2;
    const f = 78;
    const project = (p) => {
      const x0 = p.x, y0 = p.y - 16.5, z0 = p.z;
      const x1 = x0 * cyw + z0 * syw;
      const z1 = -x0 * syw + z0 * cyw;
      const y2 = y0 * cp + z1 * sp;
      const z2 = -y0 * sp + z1 * cp;
      const sc = f / (f - z2);
      return { x: ox + x1 * unit * sc, y: oy + y2 * unit * sc, z: z2 };
    };

    // Bodenschatten
    const floor = project({ x: 0, y: 33.4, z: 0 });
    const grd = ctx.createRadialGradient(floor.x, floor.y, 0, floor.x, floor.y, unit * 11);
    grd.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    grd.addColorStop(0.55, 'rgba(255, 90, 35, 0.12)');
    grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.save();
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(floor.x, floor.y, unit * 11, unit * 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const faces = buildCharacterFaces(char.model, !!cape);
    const list = faces.map((face) => {
      const pts = face.pts.map(project);
      return { face, pts, z: (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4 };
    });
    list.sort((a, b) => a.z - b.z);
    ctx.imageSmoothingEnabled = false;
    for (const item of list) {
      const { face, pts } = item;
      const src = face.kind === 'cape' ? cape : tex;
      if (!src) continue;
      const p0 = pts[0], p1 = pts[1], p3 = pts[3];
      const a = p1.x - p0.x, b = p1.y - p0.y;
      const c = p3.x - p0.x, d = p3.y - p0.y;
      ctx.save();
      ctx.setTransform(a, b, c, d, p0.x, p0.y);
      ctx.drawImage(src, face.u, face.v, face.uw, face.vh, 0, 0, 1, 1);
      ctx.restore();
    }
  }

  async function loadSkinTextures() {
    const token = ++skinView.loadToken;
    const char = characterData();
    let skinTex = null;
    if (char.skin) {
      try { skinTex = await buildSkinTexture(char.skin); } catch { skinTex = null; }
    }
    if (!skinTex) skinTex = makeDefaultSkinCanvas();
    let capeTex = null;
    if (char.cape) {
      try {
        const img = await loadImage(char.cape);
        const c = document.createElement('canvas');
        c.width = 64; c.height = 32;
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(img, 0, 0, 64, 32);
        capeTex = c;
      } catch { capeTex = null; }
    }
    if (!capeTex) capeTex = makeDefaultCapeCanvas();
    if (token !== skinView.loadToken) return;
    skinView.skinTex = skinTex;
    skinView.capeTex = capeTex;
  }

  function stopSkinViewer() {
    if (skinView.raf) { cancelAnimationFrame(skinView.raf); skinView.raf = null; }
    if (skinView.onResize) { window.removeEventListener('resize', skinView.onResize); skinView.onResize = null; }
    skinView.wrap = null;
    skinView.canvas = null;
    skinView.dragging = false;
  }

  function startSkinViewer(section) {
    stopSkinViewer();
    const canvas = $('#skin-canvas', section);
    const wrap = $('#skin-wrap', section);
    if (!canvas || !wrap) return;
    skinView.canvas = canvas;
    skinView.wrap = wrap;
    const resize = () => {
      if (!canvas.isConnected) return;
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(r.width * dpr));
      const h = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    };
    skinView.onResize = resize;
    window.addEventListener('resize', resize);
    resize();
    wrap.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      skinView.dragging = true;
      skinView.auto = false;
      skinView.lastX = e.clientX;
      skinView.lastY = e.clientY;
      wrap.classList.add('dragging');
      try { wrap.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    wrap.addEventListener('pointermove', (e) => {
      if (!skinView.dragging) return;
      skinView.yaw += (e.clientX - skinView.lastX) * 0.011;
      skinView.pitch = Math.max(-0.6, Math.min(0.7, skinView.pitch + (e.clientY - skinView.lastY) * 0.008));
      skinView.lastX = e.clientX;
      skinView.lastY = e.clientY;
    });
    const endDrag = () => { skinView.dragging = false; wrap.classList.remove('dragging'); };
    wrap.addEventListener('pointerup', endDrag);
    wrap.addEventListener('pointercancel', endDrag);
    wrap.addEventListener('lostpointercapture', endDrag);
    skinView.skinTex = null;
    skinView.capeTex = null;
    loadSkinTextures();
    const baseYaw = skinView.yaw;
    const startedAt = performance.now();
    const tick = () => {
      if (skinView.canvas !== canvas || !canvas.isConnected) { skinView.raf = null; return; }
      // Sanftes Hin- und Herschwenken, solange niemand zieht
      if (!skinView.dragging && skinView.auto) skinView.yaw = baseYaw + Math.sin((performance.now() - startedAt) / 1900) * 0.45;
      drawSkinScene(canvas);
      skinView.raf = requestAnimationFrame(tick);
    };
    skinView.raf = requestAnimationFrame(tick);
  }

  function refreshCapeMini(section) {
    const prev = $('#cape-preview', section);
    if (!prev) return;
    const g = prev.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, prev.width, prev.height);
    const src = makeCapeCanvas(state.skin.capeBase, state.skin.capeAccent, state.skin.capePattern);
    g.drawImage(src, 1, 1, 10, 16, 0, 0, prev.width, prev.height);
  }

  function skinHtml() {
    const char = characterData();
    const profile = state.config && state.config.profile;
    const isMs = !!(profile && profile.type === 'microsoft');
    const playerName = profile && profile.name ? profile.name : t('play.welcomeGuest');
    const modelLabel = char.model === 'slim' ? t('skin.slim') : t('skin.classic');
    const msg = state.skin.msg;
    const busy = state.skin.busy;
    const patterns = ['bolt', 'stripes', 'chevron', 'solid'].map((p) =>
      `<button class="pattern-chip${state.skin.capePattern === p ? ' active' : ''}" type="button" data-pattern="${p}">${escapeHtml(t('skin.patterns.' + p))}</button>`
    ).join('');

    return `
      <div class="skin-grid">
        <div class="card skin-stage-card">
          <div class="skin-stage-head">
            <div class="chips">
              <span class="chip">${escapeHtml(t('skin.preview'))}</span>
              <span class="chip gold">${escapeHtml(t('skin.source' + (char.skin ? (char.skinSource === 'official' ? 'Official' : 'Custom') : 'Default')))}</span>
            </div>
            <span class="chip plain">${escapeHtml(modelLabel)}</span>
          </div>
          <div class="skin-canvas-wrap" id="skin-wrap"><canvas id="skin-canvas"></canvas></div>
          <div class="skin-stage-foot">
            <div class="who">${ICONS.user}<strong>${escapeHtml(playerName)}</strong></div>
            <span class="skin-drag-hint">${ICONS.rotate}<span>${escapeHtml(t('skin.dragHint'))}</span></span>
          </div>
        </div>

        <div class="skin-side">
          <div class="card skin-card">
            <div class="skin-card-head">
              <div class="skin-ico">${ICONS.skin}</div>
              <div class="set-txt">
                <div class="set-title">${escapeHtml(t('skin.skinTitle'))}</div>
                <p class="set-sub">${escapeHtml(t('skin.skinSub'))}</p>
              </div>
              <span class="chip">${escapeHtml(skinSourceLabel(char))}</span>
            </div>
            <div class="skin-btn-row">
              <button class="btn btn-cyan" id="skin-upload" type="button"${busy ? ' disabled' : ''}>${ICONS.upload}<span>${escapeHtml(t('skin.upload'))}</span></button>
              <button class="btn btn-ghost" id="skin-remove" type="button"${!char.skin || busy ? ' disabled' : ''}>${escapeHtml(t('skin.remove'))}</button>
              <button class="btn btn-ghost" id="skin-official" type="button"${!isMs || busy ? ' disabled' : ''}>${ICONS.download}<span>${escapeHtml(t('skin.official'))}</span></button>
            </div>
            <div class="skin-model-row">
              <span class="lbl">${escapeHtml(t('skin.model'))}</span>
              <div class="seg" role="group">
                <button class="seg-btn${char.model === 'classic' ? ' active' : ''}" type="button" data-skin-model="classic"${busy ? ' disabled' : ''}>${escapeHtml(t('skin.classic'))}</button>
                <button class="seg-btn${char.model === 'slim' ? ' active' : ''}" type="button" data-skin-model="slim"${busy ? ' disabled' : ''}>${escapeHtml(t('skin.slim'))}</button>
              </div>
            </div>
            <div class="skin-apply-row">
              ${isMs
                ? `<button class="btn btn-cyan" id="skin-apply" type="button"${!char.skin || busy ? ' disabled' : ''}>${ICONS.check}<span>${escapeHtml(t(busy ? 'skin.applying' : 'skin.applyBtn'))}</span></button>`
                : `<button class="btn btn-ghost" id="skin-goto-play" type="button">${ICONS.user}<span>${escapeHtml(t('skin.goPlay'))}</span></button>`}
              <p class="skin-hint">${escapeHtml(isMs ? t('skin.applySub') : t('skin.applyNeedMs'))}</p>
            </div>
            <div class="skin-msg${msg && msg.cls ? ' ' + msg.cls : ''}">${msg ? escapeHtml(msg.text) : ''}</div>
          </div>

          <div class="card skin-card">
            <div class="skin-card-head">
              <div class="skin-ico">${ICONS.cape}</div>
              <div class="set-txt">
                <div class="set-title">${escapeHtml(t('skin.capeTitle'))}</div>
                <p class="set-sub">${escapeHtml(t('skin.capeSub'))}</p>
              </div>
              <span class="chip ${char.cape ? 'ok' : 'plain'}">${escapeHtml(char.cape ? t('skin.capeActive') : t('skin.capeNone'))}</span>
            </div>
            <div class="skin-btn-row">
              <button class="btn btn-ghost" id="cape-upload" type="button"${busy ? ' disabled' : ''}>${ICONS.upload}<span>${escapeHtml(t('skin.capeUpload'))}</span></button>
              <button class="btn btn-ghost" id="cape-remove" type="button"${!char.cape || busy ? ' disabled' : ''}>${escapeHtml(t('skin.capeRemove'))}</button>
            </div>
            <div class="cape-builder">
              <div class="cape-builder-top">
                <span class="cb-title">${escapeHtml(t('skin.capeBuilder'))}</span>
                <label class="cb-field">${escapeHtml(t('skin.baseColor'))}<input type="color" id="cape-base" value="${escapeHtml(state.skin.capeBase)}"></label>
                <label class="cb-field">${escapeHtml(t('skin.accentColor'))}<input type="color" id="cape-accent" value="${escapeHtml(state.skin.capeAccent)}"></label>
              </div>
              <div class="cb-patterns">
                <span class="lbl">${escapeHtml(t('skin.pattern'))}</span>
                ${patterns}
              </div>
              <div class="cb-actions">
                <div class="cb-preview-wrap">
                  <canvas class="cb-preview" id="cape-preview" width="20" height="32"></canvas>
                  <span class="skin-hint">${escapeHtml(t('skin.capeNote'))}</span>
                </div>
                <button class="btn btn-cyan" id="cape-build" type="button"${busy ? ' disabled' : ''}>${escapeHtml(t('skin.build'))}</button>
              </div>
            </div>
          </div>

          <div class="card premium-card">
            <div class="premium-ico">${ICONS.lock}</div>
            <div class="premium-txt">
              <div class="premium-title">${escapeHtml(t('skin.premiumTitle'))}<span class="chip premium">${escapeHtml(t('skin.premiumBadge'))}</span></div>
              <p>${escapeHtml(t('skin.premiumText'))}</p>
            </div>
          </div>
        </div>
      </div>`;
  }

  function skinBrowseHtml() {
    const b = state.skin;
    const cards = (b.browse || []).map((sk, i) => `
      <button class="skin-pick" type="button" data-pick-skin="${i}" title="${escapeHtml(sk.name || 'Skin')}">
        <img src="${sk.dataUrl}" alt="">
        <span>${escapeHtml(sk.name || 'Skin')}</span>
      </button>`).join('');
    const btnLabel = t(b.browsing ? 'skin.browsing' : (b.browse.length ? 'skin.refresh' : 'skin.browse'));
    return `
      <div class="card skin-browse-card">
        <div class="skin-card-head">
          <div class="skin-ico">${ICONS.skin}</div>
          <div class="set-txt">
            <div class="set-title">${escapeHtml(t('skin.browseTitle'))}</div>
            <p class="set-sub">${escapeHtml(t('skin.browseSub'))}</p>
          </div>
          <button class="btn btn-cyan" id="skin-browse-btn" type="button"${b.browsing ? ' disabled' : ''}>${escapeHtml(btnLabel)}</button>
        </div>
        ${b.browseError ? `<div class="skin-msg error">${escapeHtml(t('skin.browseError', { error: b.browseError }))}</div>` : ''}
        <div class="skin-pick-grid">${cards || `<p class="skin-hint">${escapeHtml(t('skin.browseEmpty'))}</p>`}</div>
      </div>`;
  }

  async function loadBrowseSkins() {
    if (state.skin.browsing) return;
    state.skin.browsing = true;
    state.skin.browseError = null;
    if (state.page === 'skin') renderPage('skin');
    try {
      const list = await window.lagon.browseSkins();
      state.skin.browse = Array.isArray(list) ? list : [];
    } catch (err) {
      state.skin.browseError = cleanError(err);
    }
    state.skin.browseLoaded = true;
    state.skin.browsing = false;
    if (state.page === 'skin') renderPage('skin');
  }

  function renderSkin(section) {
    stopSkinViewer();
    section.innerHTML = `
      <div class="page-head">
        <h2>${escapeHtml(t('skin.title'))}</h2>
        <p>${escapeHtml(t('skin.sub'))}</p>
      </div>
      ${skinHtml()}
      ${skinBrowseHtml()}`;
    bindSkin(section);
    refreshCapeMini(section);
    startSkinViewer(section);
    if (!state.skin.browseLoaded && !state.skin.browsing) loadBrowseSkins();
  }

  function bindSkin(section) {
    const say = (text, cls) => {
      state.skin.msg = { text, cls: cls || '' };
      if (state.page === 'skin') renderPage('skin');
    };
    const setCharacter = async (patch) => {
      state.config = await window.lagon.setCharacter(patch);
      return state.config;
    };

    const uploadBtn = $('#skin-upload', section);
    if (uploadBtn) {
      uploadBtn.addEventListener('click', async () => {
        try {
          const picked = await window.lagon.pickCharacterPng('skin');
          if (!picked) return;
          const okSize = (picked.width === 64 && picked.height === 64) || (picked.width === 64 && picked.height === 32);
          if (!okSize) { say(t('skin.skinInvalid'), 'error'); return; }
          let dataUrl = picked.dataUrl;
          let legacy = false;
          if (picked.height === 32) {
            legacy = true;
            dataUrl = (await buildSkinTexture(dataUrl)).toDataURL('image/png');
          }
          await setCharacter({ skin: dataUrl, skinSource: 'custom' });
          say(legacy ? t('skin.skinLegacy') : t('skin.skinSet'), legacy ? 'info' : '');
        } catch (err) {
          say(cleanError(err), 'error');
        }
      });
    }

    const removeBtn = $('#skin-remove', section);
    if (removeBtn) {
      removeBtn.addEventListener('click', async () => {
        try {
          await setCharacter({ skin: null });
          say(t('skin.skinRemoved'), 'info');
        } catch (err) { say(cleanError(err), 'error'); }
      });
    }

    const officialBtn = $('#skin-official', section);
    if (officialBtn) {
      officialBtn.addEventListener('click', async () => {
        if (state.skin.busy) return;
        state.skin.busy = true;
        state.skin.msg = null;
        renderPage('skin');
        try {
          const res = await window.lagon.fetchOfficialSkin();
          state.config = res.config;
          state.skin.busy = false;
          if (!res.found || !res.found.skin) say(t('skin.officialNone'), 'info');
          else say(t('skin.officialOk'), '');
        } catch (err) {
          state.skin.busy = false;
          say(cleanError(err), 'error');
        }
      });
    }

    $$('[data-skin-model]', section).forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await setCharacter({ model: btn.dataset.skinModel });
          state.skin.msg = null;
          renderPage('skin');
        } catch (err) { say(cleanError(err), 'error'); }
      });
    });

    const applyBtn = $('#skin-apply', section);
    if (applyBtn) {
      applyBtn.addEventListener('click', async () => {
        if (state.skin.busy) return;
        state.skin.busy = true;
        state.skin.msg = null;
        renderPage('skin');
        try {
          const res = await window.lagon.uploadSkin();
          state.config = res.config;
          state.skin.busy = false;
          say(t('skin.applyOk'), '');
        } catch (err) {
          state.skin.busy = false;
          say(cleanError(err), 'error');
        }
      });
    }

    const browseBtn = $('#skin-browse-btn', section);
    if (browseBtn) browseBtn.addEventListener('click', () => loadBrowseSkins());
    $$('[data-pick-skin]', section).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = state.skin.browse[Number(btn.dataset.pickSkin)];
        if (!item) return;
        try {
          await setCharacter({ skin: item.dataUrl, skinSource: 'custom' });
          state.skin.msg = { text: t('skin.skinSet'), cls: '' };
          renderPage('skin');
        } catch (err) { say(cleanError(err), 'error'); }
      });
    });

    const gotoPlay = $('#skin-goto-play', section);
    if (gotoPlay) gotoPlay.addEventListener('click', () => go('play'));

    const capeUpload = $('#cape-upload', section);
    if (capeUpload) {
      capeUpload.addEventListener('click', async () => {
        try {
          const picked = await window.lagon.pickCharacterPng('cape');
          if (!picked) return;
          if (picked.width !== 64 || picked.height !== 32) { say(t('skin.capeInvalid'), 'error'); return; }
          await setCharacter({ cape: picked.dataUrl });
          say(t('skin.capeSet'), '');
        } catch (err) { say(cleanError(err), 'error'); }
      });
    }

    const capeRemove = $('#cape-remove', section);
    if (capeRemove) {
      capeRemove.addEventListener('click', async () => {
        try {
          await setCharacter({ cape: null });
          say(t('skin.capeRemoved'), 'info');
        } catch (err) { say(cleanError(err), 'error'); }
      });
    }

    const baseInput = $('#cape-base', section);
    const accentInput = $('#cape-accent', section);
    if (baseInput) baseInput.addEventListener('input', () => { state.skin.capeBase = baseInput.value; refreshCapeMini(section); });
    if (accentInput) accentInput.addEventListener('input', () => { state.skin.capeAccent = accentInput.value; refreshCapeMini(section); });

    $$('[data-pattern]', section).forEach((btn) => {
      btn.addEventListener('click', () => {
        state.skin.capePattern = btn.dataset.pattern;
        $$('[data-pattern]', section).forEach((b) => b.classList.toggle('active', b === btn));
        refreshCapeMini(section);
      });
    });

    const buildBtn = $('#cape-build', section);
    if (buildBtn) {
      buildBtn.addEventListener('click', async () => {
        try {
          const dataUrl = makeCapeCanvas(state.skin.capeBase, state.skin.capeAccent, state.skin.capePattern).toDataURL('image/png');
          await setCharacter({ cape: dataUrl });
          say(t('skin.capeSet'), '');
        } catch (err) { say(cleanError(err), 'error'); }
      });
    }
  }

  // ------------------------------------------------------------------------
  // Spiel-Ereignisse
  // ------------------------------------------------------------------------
  function onGameState(s) {
    if (!s) return;
    if (state.config && s.playedVersions && typeof s.playedVersions === 'object') {
      state.config.playedVersions = s.playedVersions;
    }
    const g = state.game;
    if (s.launching === true && !s.running) {
      // Start läuft (z. B. von einem zweiten Fenster angestoßen)
      g.launching = true;
      if (!g.stopping) g.cancelled = false;
      if (state.page === 'play') renderPage('play');
      return;
    }
    if (s.launching === false && !s.running && g.launching) {
      g.launching = false;
      g.stopping = false;
      if (state.page === 'play') renderPage('play');
      return;
    }
    if (s.running) {
      state.game = {
        ...g,
        running: true,
        launching: false,
        stopping: false,
        cancelled: false,
        pid: s.pid || null,
        startedAt: s.startedAt || Date.now(),
        error: null,
        lastExit: null
      };
    } else {
      const wasRunning = g.running;
      g.running = false;
      g.launching = false;
      g.stopping = false;
      g.pid = null;
      g.lastLog = '';
      if (wasRunning) g.lastExit = { code: s.code, signal: s.signal, stopped: !!s.stopped };
      if (s.stopped) g.cancelled = false;
    }
    if (state.page === 'play') renderPage('play');
    else if (state.page === 'versions') renderPage('versions');
    updateAccountWidget();
  }

  function onGameLog(p) {
    if (!p || !p.line) return;
    const text = cleanLogLine(p.line);
    if (!text) return;
    state.game.lastLog = text;
    const el = $('#game-logline');
    if (el) el.textContent = text;
  }

  // ------------------------------------------------------------------------
  // Extras: Screenshots, Mod-Liste, Diagnose, Schnellzugriff
  // ------------------------------------------------------------------------
  function extrasInstanceLabel(key) {
    const info = state.installed && state.installed[key];
    if (!info) return key;
    if (info.modpack) return `${info.modpack.name || info.modpack.title || info.modpack.slug || key} · ${info.mcVersion}`;
    return `${info.mcVersion}${info.fabric ? ' · Fabric' : ''}`;
  }

  function extrasShotDate(ms) {
    try {
      const d = new Date(Number(ms) || 0);
      return d.toLocaleString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  }

  function extrasDiagnostics() {
    const info = state.appInfo || {};
    const sys = state.systemInfo || {};
    const paths = state.pathsInfo || {};
    const keys = installedKeysSorted();
    const socialInfo = state.social && state.social.info;
    return [
      `Lagon Client v${info.version || '?'}`,
      `Electron ${info.electron || '?'} · Chrome ${info.chrome || '?'} · Node ${info.node || '?'}`,
      `OS: ${sys.platform || '?'} ${sys.arch || '?'} · CPUs: ${sys.cpus || '?'} · RAM: ${Math.round((Number(sys.totalMemMb) || 0) / 1024)} GB`,
      `Language: ${state.lang} · Visual: ${state.visualQuality || '?'}`,
      `Game folder: ${paths.effectiveGameDir || '?'}`,
      `Installed (${keys.length}): ${keys.join(', ') || '-'}`,
      `Social server: ${(socialInfo && socialInfo.serverUrl) || '-'}`,
      `Played 1.20.x: ${hasPlayed120() ? 'yes' : 'no'}`
    ].join('\n');
  }

  async function loadExtrasScreenshots() {
    const ex = state.extras;
    if (ex.shotsLoading) return;
    ex.shotsLoading = true;
    ex.shotsError = null;
    if (state.page === 'extras') renderPage('extras');
    try {
      const res = await window.lagon.getScreenshots();
      ex.shots = res && typeof res === 'object' ? res : { dir: '', total: 0, items: [] };
    } catch (err) {
      ex.shotsError = cleanError(err);
    }
    ex.shotsLoading = false;
    if (state.page === 'extras') renderPage('extras');
  }

  function extrasHtml() {
    const ex = state.extras;
    const keys = installedKeysSorted();
    let modKey = ex.modsKey && state.installed[ex.modsKey] ? ex.modsKey : (state.selected && state.installed[state.selected] ? state.selected : (keys[0] || null));
    ex.modsKey = modKey;
    const options = keys.map((k) => `<option value="${escapeHtml(k)}"${k === modKey ? ' selected' : ''}>${escapeHtml(extrasInstanceLabel(k))}</option>`).join('');
    const shots = ex.shots;
    let shotsBody;
    if (ex.shotsLoading && !shots) {
      shotsBody = `<div class="extras-empty"><span class="spinner"></span></div>`;
    } else if (ex.shotsError) {
      shotsBody = `<div class="extras-empty error">${escapeHtml(ex.shotsError)}</div>`;
    } else if (!shots || !Array.isArray(shots.items) || !shots.items.length) {
      shotsBody = `<div class="extras-empty"><span class="extras-empty-ico">${ICONS.image}</span><span>${escapeHtml(t('extras.shotsEmpty'))}</span></div>`;
    } else {
      shotsBody = `<div class="shot-grid">${shots.items.map((it) => {
        const thumb = it.thumb ? `<img src="${it.thumb}" alt="" loading="lazy">` : `<span class="shot-noimg">${ICONS.image}</span>`;
        return `<button class="shot-card" type="button" data-shot="${escapeHtml(it.path || '')}" title="${escapeHtml(t('extras.shotsHint'))}">
          <span class="shot-thumb">${thumb}</span>
          <span class="shot-meta"><span class="shot-name">${escapeHtml(it.name || '')}</span><span class="shot-date">${escapeHtml(extrasShotDate(it.mtime))}</span></span>
        </button>`;
      }).join('')}</div>`;
    }
    const shotCount = shots && Array.isArray(shots.items) && shots.items.length ? `<div class="extras-count">${escapeHtml(t('extras.shotsCount', { n: shots.total || shots.items.length }))}</div>` : '';
    return `
      <div class="extras-page">
        <div class="page-head">
          <h2>${escapeHtml(t('extras.title'))}</h2>
          <p>${escapeHtml(t('extras.sub'))}</p>
        </div>
        <div class="extras-grid">
          <div class="card extras-card extras-card-wide">
            <div class="extras-card-head">
              <div class="set-txt">
                <div class="set-title">${escapeHtml(t('extras.shotsTitle'))}</div>
                <p class="set-sub">${escapeHtml(t('extras.shotsSub'))}</p>
              </div>
              <div class="extras-actions">
                <button class="btn btn-ghost btn-sm" id="extras-shots-refresh" type="button"${ex.shotsLoading ? ' disabled' : ''}>${ex.shotsLoading ? '<span class="spinner"></span>' : ICONS.refresh}<span>${escapeHtml(t('extras.refresh'))}</span></button>
                <button class="btn btn-ghost btn-sm" type="button" data-extras-open="screenshots">${ICONS.folder}<span>${escapeHtml(t('extras.openFolder'))}</span></button>
              </div>
            </div>
            ${shotCount}
            ${shotsBody}
          </div>

          <div class="card extras-card">
            <div class="set-title">${escapeHtml(t('extras.modsTitle'))}</div>
            <p class="set-sub">${escapeHtml(t('extras.modsSub'))}</p>
            <div class="extras-row">
              <select class="text-input extras-select" id="extras-mods-key" aria-label="${escapeHtml(t('extras.modsSelect'))}"${keys.length ? '' : ' disabled'}>${options || `<option value="">–</option>`}</select>
              <button class="btn btn-cyan btn-sm" id="extras-mods-copy" type="button"${(!keys.length || ex.modsBusy) ? ' disabled' : ''}>${ex.modsBusy ? '<span class="spinner"></span>' : ICONS.package}<span>${escapeHtml(t('extras.copyList'))}</span></button>
            </div>
          </div>

          <div class="card extras-card">
            <div class="set-title">${escapeHtml(t('extras.diagTitle'))}</div>
            <p class="set-sub">${escapeHtml(t('extras.diagSub'))}</p>
            <pre class="extras-diag" id="extras-diag">${escapeHtml(extrasDiagnostics())}</pre>
            <div class="extras-row extras-row-end">
              <button class="btn btn-ghost btn-sm" id="extras-diag-copy" type="button">${ICONS.package}<span>${escapeHtml(t('extras.copyDiag'))}</span></button>
            </div>
          </div>

          <div class="card extras-card">
            <div class="set-title">${escapeHtml(t('extras.foldersTitle'))}</div>
            <p class="set-sub">${escapeHtml(t('extras.foldersSub'))}</p>
            <div class="extras-links">
              <button class="btn btn-ghost btn-sm" type="button" data-extras-open="game">${ICONS.folder}<span>${escapeHtml(t('extras.folderGame'))}</span></button>
              <button class="btn btn-ghost btn-sm" type="button" data-extras-open="screenshots">${ICONS.image}<span>${escapeHtml(t('extras.folderShots'))}</span></button>
              <button class="btn btn-ghost btn-sm" type="button" data-extras-open="logs">${ICONS.terminal}<span>${escapeHtml(t('extras.folderLogs'))}</span></button>
              <button class="btn btn-ghost btn-sm" type="button" data-extras-open="versions">${ICONS.versions}<span>${escapeHtml(t('extras.folderVersions'))}</span></button>
              <button class="btn btn-ghost btn-sm" type="button" data-extras-link="https://github.com/LUBILUBIJBI/lagon-client/releases">${ICONS.download}<span>${escapeHtml(t('extras.linkReleases'))}</span></button>
              <button class="btn btn-ghost btn-sm" type="button" data-extras-link="https://github.com/LUBILUBIJBI/lagon-client/issues">${ICONS.help}<span>${escapeHtml(t('extras.linkIssues'))}</span></button>
            </div>
          </div>
        </div>
      </div>`;
  }

  function bindExtras(section) {
    const refresh = $('#extras-shots-refresh', section);
    if (refresh) refresh.addEventListener('click', () => {
      state.extras.shots = null;
      state.extras.shotsError = null;
      state.extras.shotsLoading = false;
      renderPage('extras');
    });
    $$('[data-extras-open]', section).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await window.lagon.openFolder(btn.dataset.extrasOpen);
        if (typeof res === 'string' && res) toast(res, 'error');
      });
    });
    $$('[data-extras-link]', section).forEach((btn) => {
      btn.addEventListener('click', () => window.lagon.openExternal(btn.dataset.extrasLink));
    });
    $$('.shot-card', section).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await window.lagon.openScreenshot(btn.dataset.shot || '');
        if (typeof res === 'string' && res) toast(res, 'error');
      });
    });
    const sel = $('#extras-mods-key', section);
    if (sel) sel.addEventListener('change', () => { state.extras.modsKey = sel.value; });
    const copyMods = $('#extras-mods-copy', section);
    if (copyMods) copyMods.addEventListener('click', async () => {
      const key = state.extras.modsKey;
      if (!key || state.extras.modsBusy) return;
      state.extras.modsBusy = true;
      renderPage('extras');
      try {
        const res = await window.lagon.listMods(key);
        const installed = (res && res.installed) || [];
        const disabled = (res && res.disabled) || [];
        if (!installed.length && !disabled.length) {
          toast(t('extras.emptyMods'), 'info');
        } else {
          const info = state.installed[key] || {};
          const lines = [`Lagon Client – ${extrasInstanceLabel(key)}${info.mcVersion ? ' (' + info.mcVersion + (info.fabric ? ' · Fabric' : '') + ')' : ''}`];
          for (const m of installed) lines.push(`[x] ${m.name || m.file}${m.version ? ' v' + m.version : ''} (${m.file})`);
          for (const m of disabled) lines.push(`[ ] ${m.name || m.file}${m.version ? ' v' + m.version : ''} (${m.file})`);
          await copyToClipboard(lines.join('\n'), t('extras.copied'));
        }
      } catch (err) {
        toast(cleanError(err), 'error');
      }
      state.extras.modsBusy = false;
      if (state.page === 'extras') renderPage('extras');
    });
    const copyDiag = $('#extras-diag-copy', section);
    if (copyDiag) copyDiag.addEventListener('click', () => copyToClipboard(extrasDiagnostics(), t('extras.copied')));
  }

  function renderExtras(section) {
    if (!state.extras.shots && !state.extras.shotsLoading && !state.extras.shotsError) {
      section.innerHTML = extrasHtml();
      bindExtras(section);
      loadExtrasScreenshots();
      return;
    }
    section.innerHTML = extrasHtml();
    bindExtras(section);
  }

  // ------------------------------------------------------------------------
  // „Bald verfügbar“-Seiten (Mods / Extras)
  // ------------------------------------------------------------------------
  function soonHtml(page) {
    const name = t('nav.' + page);
    return `
      <div class="page-head">
        <h2>${escapeHtml(name)}</h2>
        <p>${escapeHtml(t('pages.' + page + '.desc'))}</p>
      </div>
      <div class="card soon-card">
        <div class="soon-ico">${ICONS[page]}</div>
        <span class="chip">${escapeHtml(t('soon.badge'))}</span>
        <h3 class="soon-title">${escapeHtml(t('soon.title', { page: name }))}</h3>
        <p class="soon-sub">${escapeHtml(t('soon.sub'))}</p>
      </div>`;
  }

  // ------------------------------------------------------------------------
  // Updates
  // ------------------------------------------------------------------------
  function updateModalHtml() {
    const u = state.update;
    const version = u.version ? String(u.version).replace(/^v/i, '') : '';
    const downloading = u.downloading;
    const downloaded = u.downloaded;
    const error = u.error;
    const pct = Math.max(0, Math.min(100, Number(u.progress) || 0));
    return `
      <div class="modal-backdrop" id="upd-backdrop">
        <div class="modal update-modal" role="dialog" aria-modal="true" aria-labelledby="upd-title">
          <div class="modal-ico upd-ico">${ICONS.download}</div>
          <span class="chip gold">${escapeHtml(t('update.badge', { version: 'v' + version }))}</span>
          <h3 class="modal-title" id="upd-title">${escapeHtml(t('update.note'))}</h3>
          <p class="modal-sub">${escapeHtml(t('update.version', { version: 'v' + version }))}</p>
          ${downloading ? `
            <div class="update-progress">
              <div class="task-line"><span class="task-detail">${escapeHtml(t('update.downloading', { progress: pct }))}</span><span class="task-pct">${pct}%</span></div>
              <div class="task-bar"><div class="task-fill" style="width:${pct}%"></div></div>
            </div>
          ` : ''}
          ${downloaded ? `<div class="update-ready"><span class="spinner"></span><span>${escapeHtml(t('update.ready'))}</span></div>` : ''}
          ${error ? `<div class="ms-error modal-error">${escapeHtml(t('update.error', { error }))}</div>` : ''}
          <div class="modal-actions-row modal-actions-end">
            ${downloaded ? '' : `<button class="btn btn-ghost" id="upd-later" type="button"${downloading ? ' disabled' : ''}>${escapeHtml(t('update.later'))}</button>`}
            ${downloaded ? '' : `<button class="btn btn-cyan" id="upd-download" type="button"${downloading ? ' disabled' : ''}>${ICONS.download}<span>${escapeHtml(t(downloading ? 'update.downloading' : (error ? 'update.install' : 'update.download'))) }</span></button>`}
          </div>
          ${downloaded ? '' : `<p class="skin-hint update-note">${escapeHtml(t('update.installNote'))}</p>`}
        </div>
      </div>`;
  }

  function bindUpdateModal(root) {
    const later = $('#upd-later', root);
    if (later) later.addEventListener('click', () => {
      state.update.modal = false;
      state.update.dismissed = true;
      renderModal();
    });
    const dl = $('#upd-download', root);
    if (dl) dl.addEventListener('click', startUpdateDownload);
  }

  async function startUpdateDownload() {
    const u = state.update;
    if (u.downloading || u.downloaded) return;
    u.downloading = true;
    u.error = null;
    u.progress = 0;
    u.modal = true;
    renderModal();
    try {
      const status = await window.lagon.downloadUpdate();
      state.update = { ...state.update, ...status, modal: true };
      renderModal();
      await window.lagon.applyUpdate();
    } catch (err) {
      state.update.downloading = false;
      state.update.error = cleanError(err);
      renderModal();
    }
  }

  function applyUpdateStatus(status) {
    if (!status) return;
    const u = state.update;
    const next = { ...u, ...status };
    if (next.downloaded || next.applied) next.modal = u.modal;
    if (next.available && status.available && !u.available && !u.dismissed && !next.modal) {
      next.modal = true;
    }
    state.update = next;
    renderUpdatePill();
    const root = $('#modal-root');
    if (root && state.update.modal) renderModal();
  }

  function renderUpdatePill() {
    const pill = $('#update-pill');
    if (!pill) return;
    const u = state.update;
    if (u.available && !u.downloaded) {
      const version = u.version ? String(u.version).replace(/^v/i, '') : '';
      pill.textContent = t('update.badge', { version: 'v' + version });
      pill.title = t('update.available', { version: 'v' + version });
      pill.classList.remove('hidden');
      pill.onclick = () => {
        state.update.dismissed = false;
        state.update.modal = true;
        renderModal();
      };
    } else {
      pill.classList.add('hidden');
    }
  }

  async function initUpdates() {
    try {
      const status = await window.lagon.getUpdateStatus();
      applyUpdateStatus(status);
    } catch { /* ignore */ }
    window.lagon.onUpdateAvailable((status) => { applyUpdateStatus(status); });
    window.addEventListener('lagon-debug-update', (e) => applyUpdateStatus(e.detail));
    window.lagon.onUpdateProgress((p) => {
      if (!p) return;
      state.update.progress = p.progress || 0;
      const box = $('#modal-root .update-progress');
      if (box) {
        const pct = Math.max(0, Math.min(100, Number(p.progress) || 0));
        const line = box.querySelector('.task-detail');
        const num = box.querySelector('.task-pct');
        const fill = box.querySelector('.task-fill');
        if (line) line.textContent = t('update.downloading', { progress: pct });
        if (num) num.textContent = pct + '%';
        if (fill) fill.style.width = pct + '%';
      }
    });
  }

  // ------------------------------------------------------------------------
  // Visuelle Effekte: Parallax + Klick-Ripple
  // ------------------------------------------------------------------------
  function toast(message, kind = 'ok', ms = 2600) {
    const root = $('#toast-root');
    if (!root || !message) return;
    while (root.childElementCount >= 4) root.removeChild(root.firstElementChild);
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    const txt = document.createElement('span');
    txt.textContent = String(message);
    el.appendChild(dot);
    el.appendChild(txt);
    root.appendChild(el);
    let timer = 0;
    const remove = () => {
      clearTimeout(timer);
      el.classList.add('out');
      setTimeout(() => { try { el.remove(); } catch { /* ignore */ } }, 240);
    };
    timer = setTimeout(remove, ms);
    el.addEventListener('click', remove);
  }

  async function copyToClipboard(text, okMsg) {
    try {
      await window.lagon.copyText(String(text == null ? '' : text));
      toast(okMsg || t('settings.toastCopied'));
    } catch (err) {
      toast(t('settings.toastCopyError', { error: cleanError(err) }), 'error');
    }
  }

  function toggleHelp(open) {
    state.helpOpen = open !== undefined ? !!open : !state.helpOpen;
    renderModal();
  }

  async function setVisualQuality(next) {
    const valid = ['off', 'low', 'medium', 'high', 'max'];
    if (!valid.includes(next)) return;
    applyVisualQuality(next);
    state.config = await window.lagon.setConfig({ visualQuality: next });
    if (state.page === 'settings') renderPage('settings');
    const lvlKey = next === 'off' ? 'visualOff' : next === 'low' ? 'visualLow' : next === 'medium' ? 'visualMedium' : next === 'high' ? 'visualHigh' : 'visualMax';
    toast(t('settings.toastVisualSaved', { level: t('settings.' + lvlKey) }));
  }

  async function setLanguage(next) {
    if (!LANGS.includes(next) || next === state.lang) return;
    state.lang = next;
    state.config = await window.lagon.setConfig({ language: next });
    refreshAll();
    toast(t('settings.toastLangSaved'));
  }

  function jumpSettings(id) {
    const scroll = () => {
      const target = $('#' + id);
      if (target) target.scrollIntoView({ behavior: state.visualQuality === 'off' ? 'auto' : 'smooth', block: 'center' });
    };
    if (state.page !== 'settings') {
      go('settings');
      requestAnimationFrame(() => requestAnimationFrame(scroll));
    } else {
      scroll();
    }
  }

  function openModpackCreate() {
    state.modpacks.tab = 'create';
    if (!state.modpacks.wizard) state.modpacks.wizard = defaultWizard();
    state.modpacks.selectedKey = null;
    if (state.page !== 'versions') {
      go('versions', { packTab: 'create' });
      return;
    }
    renderPage('versions');
    setTimeout(() => {
      const el = document.getElementById('versions-modpacks');
      if (el) el.scrollIntoView({ behavior: state.visualQuality === 'off' ? 'auto' : 'smooth', block: 'start' });
    }, 60);
  }

  function paletteActions() {
    const actions = [];
    const nav = [
      ['play', ICONS.play, 'Ctrl+1', 'start spielen play home hauptseite'],
      ['social', ICONS.social, 'Ctrl+2', 'social freunde friends chat lagon account community'],
      ['skin', ICONS.skin, 'Ctrl+3', 'charakter character skin cape'],
      ['versions', ICONS.versions, 'Ctrl+4', 'versionen versions modpacks modpack installieren'],
      ['settings', ICONS.settings, 'Ctrl+5', 'einstellungen settings optionen'],
      ['extras', ICONS.extras, 'Ctrl+6', 'extras funktionen']
    ];
    for (const [page, icon, hint, keywords] of nav) {
      actions.push({ group: t('palette.groupNav'), label: t('nav.' + page), hint, icon, keywords, run: () => go(page) });
    }

    const signed = !!(state.config && state.config.profile && state.config.profile.name && (state.config.profile.type === 'offline' || state.config.profile.type === 'microsoft'));
    const hasSelection = !!(state.selected && state.installed && state.installed[state.selected]);
    if (state.game.running || state.game.launching) {
      actions.push({ group: t('palette.groupActions'), label: t('palette.actStop'), hint: '', icon: ICONS.stop, keywords: 'spiel stop stoppen beenden game stop', run: () => stopLaunch() });
    } else if (signed && hasSelection) {
      actions.push({ group: t('palette.groupActions'), label: t('palette.actLaunch'), hint: '', icon: ICONS.play, keywords: 'spiel start starten launch play', run: () => { if (state.page !== 'play') go('play'); startLaunch(); } });
    }
    actions.push({ group: t('palette.groupActions'), label: t('palette.actNewModpack'), hint: '', icon: ICONS.package, keywords: 'modpack erstellen neu create own eigenes pack', run: () => openModpackCreate() });
    actions.push({ group: t('palette.groupActions'), label: t('palette.actOpenGameDir'), hint: '', icon: ICONS.folder, keywords: 'ordner spielordner open folder directory', run: () => window.lagon.openFolder('game') });
    actions.push({ group: t('palette.groupActions'), label: t('extras.shotsTitle'), hint: 'F2', icon: ICONS.image, keywords: 'screenshots bilder galerie gallery extras fotos', run: () => go('extras') });
    actions.push({ group: t('palette.groupActions'), label: t('extras.copyDiag'), hint: '', icon: ICONS.package, keywords: 'diagnose diagnose support report info kopieren copy', run: () => copyToClipboard(extrasDiagnostics(), t('extras.copied')) });
    actions.push({ group: t('palette.groupActions'), label: t('palette.actCopyGameDir'), hint: '', icon: ICONS.package, keywords: 'pfad path kopieren copy ordner', run: () => { const path = state.pathsInfo && state.pathsInfo.effectiveGameDir; if (!path) { toast(t('palette.notOnPage'), 'info'); return; } return copyToClipboard(path, t('palette.copied')); } });
    actions.push({ group: t('palette.groupActions'), label: t('palette.actSearch'), hint: 'Ctrl+F', icon: ICONS.search, keywords: 'suche search finden filter', run: () => { setTimeout(() => { if (!focusSearchField()) toast(t('palette.notOnPage'), 'info'); }, 40); } });
    actions.push({ group: t('palette.groupActions'), label: t('palette.actHelp'), hint: 'F1', icon: ICONS.help, keywords: 'hilfe help shortcuts tastenkürzel keys', run: () => toggleHelp(true) });

    const jumps = [
      ['set-language', 'jumpLanguage', ICONS.globe, 'sprache language deutsch english chinese spanish french portuguese russian japanese korean'],
      ['set-visual', 'jumpVisual', ICONS.fire, 'visuelle effekte visual effects animationen grafik'],
      ['set-memory', 'jumpMemory', ICONS.cube, 'arbeitsspeicher ram memory speicher'],
      ['set-console', 'jumpConsole', ICONS.terminal, 'konsole console logs'],
      ['set-gamedir', 'jumpGameDir', ICONS.folder, 'spielordner game folder ordner pfad'],
      ['set-clientid', 'jumpClientId', ICONS.user, 'microsoft client id login'],
      ['set-social', 'jumpSocial', ICONS.social, 'social server freunde chat lagon account server url'],
      ['set-updates', 'jumpUpdates', ICONS.download, 'updates update version aktualisieren']
    ];
    for (const [id, key, icon, keywords] of jumps) {
      const name = t('settings.' + key);
      actions.push({ group: t('palette.groupSettings'), label: t('palette.settingsJump', { name }), hint: '', icon, keywords: name + ' ' + keywords, run: () => jumpSettings(id) });
    }

    const levels = [['off', 'visualOff'], ['low', 'visualLow'], ['medium', 'visualMedium'], ['high', 'visualHigh'], ['max', 'visualMax']];
    const currentVisual = state.visualQuality || 'max';
    for (const [q, key] of levels) {
      const level = t('settings.' + key);
      actions.push({ group: t('palette.groupVisual'), label: t('palette.visualSet', { level }), hint: currentVisual === q ? '✓' : '', icon: ICONS.fire, keywords: 'visual effekte effects ' + level + ' ' + q + ' performance grafik', run: () => setVisualQuality(q) });
    }

    for (const l of LANGS) {
      const name = t('langName.' + l);
      actions.push({ group: t('palette.groupLang'), label: t('palette.langSet', { name }), hint: state.lang === l ? '✓' : LANG_CODE[l], icon: ICONS.globe, keywords: 'sprache language ' + name + ' ' + l, run: () => setLanguage(l) });
    }

    return actions;
  }

  function filterPaletteActions(actions, query) {
    const tokens = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return actions.slice();
    return actions.filter((a) => {
      const hay = ((a.label || '') + ' ' + (a.group || '') + ' ' + (a.keywords || '')).toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  }

  function paletteListHtml(items, active) {
    if (!items.length) return `<div class="palette-empty">${escapeHtml(t('palette.empty'))}</div>`;
    let html = '';
    let lastGroup = null;
    items.forEach((a, idx) => {
      if (a.group !== lastGroup) {
        html += `<div class="palette-group">${escapeHtml(a.group)}</div>`;
        lastGroup = a.group;
      }
      html += `<button class="palette-item${idx === active ? ' active' : ''}" type="button" data-palette-idx="${idx}">
        <span class="palette-ico">${a.icon || ''}</span>
        <span class="palette-label">${escapeHtml(a.label)}</span>
        ${a.hint ? `<span class="palette-hint">${escapeHtml(a.hint)}</span>` : ''}
      </button>`;
    });
    return html;
  }

  function setPaletteActive(next, fromMouse) {
    const items = state.palette.current || [];
    if (!items.length) return;
    const count = items.length;
    state.palette.active = ((next % count) + count) % count;
    $$('.palette-item').forEach((el) => {
      const on = Number(el.dataset.paletteIdx) === state.palette.active;
      el.classList.toggle('active', on);
      if (on && !fromMouse) {
        try { el.scrollIntoView({ block: 'nearest' }); } catch { /* ignore */ }
      }
    });
  }

  function bindPaletteList(root) {
    const list = $('#palette-list', root);
    if (!list) return;
    $$('.palette-item', list).forEach((el) => {
      const idx = Number(el.dataset.paletteIdx);
      el.addEventListener('click', () => runPaletteAction(idx));
      el.addEventListener('mousemove', () => {
        if (state.palette.active !== idx) setPaletteActive(idx, true);
      });
    });
  }

  function refreshPaletteList() {
    const root = $('#modal-root');
    if (!root) return;
    const list = $('#palette-list', root);
    if (!list) return;
    const items = filterPaletteActions(state.palette.actions || [], state.palette.query);
    state.palette.current = items;
    if (state.palette.active >= items.length) state.palette.active = items.length ? items.length - 1 : 0;
    list.innerHTML = paletteListHtml(items, state.palette.active);
    const count = $('#palette-count', root);
    if (count) count.textContent = items.length + ' / ' + (state.palette.actions || []).length;
    bindPaletteList(root);
  }

  function renderPaletteModal(root) {
    const all = state.palette.actions && state.palette.actions.length ? state.palette.actions : paletteActions();
    state.palette.actions = all;
    const items = filterPaletteActions(all, state.palette.query);
    if (state.palette.active >= items.length) state.palette.active = 0;
    state.palette.current = items;
    root.innerHTML = `
      <div class="modal-backdrop" id="palette-backdrop">
        <div class="modal palette-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(t('palette.title'))}">
          <div class="palette-head">
            <span class="palette-search-ico">${ICONS.search}</span>
            <input class="palette-input" id="palette-input" type="text" spellcheck="false" autocomplete="off" placeholder="${escapeHtml(t('palette.placeholder'))}" value="${escapeHtml(state.palette.query)}" aria-label="${escapeHtml(t('palette.placeholder'))}">
            <kbd>Esc</kbd>
          </div>
          <div class="palette-list" id="palette-list" role="listbox">${paletteListHtml(items, state.palette.active)}</div>
          <div class="palette-foot">
            <span>${escapeHtml(t('palette.hint'))}</span>
            <span class="palette-count" id="palette-count">${items.length} / ${all.length}</span>
          </div>
        </div>
      </div>`;
    const backdrop = $('#palette-backdrop', root);
    if (backdrop) backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) closePalette(); });
    const input = $('#palette-input', root);
    if (input) {
      input.focus();
      input.addEventListener('input', () => {
        state.palette.query = input.value;
        state.palette.active = 0;
        refreshPaletteList();
      });
    }
    bindPaletteList(root);
  }

  function openPalette() {
    if (state.confirm || state.update.modal || state.ms.open) return;
    if (state.helpOpen) state.helpOpen = false;
    state.palette.open = true;
    state.palette.query = '';
    state.palette.active = 0;
    state.palette.actions = paletteActions();
    state.palette.current = state.palette.actions;
    state.palette.previousFocus = document.activeElement;
    renderModal();
  }

  function closePalette() {
    if (!state.palette.open) return;
    const prev = state.palette.previousFocus;
    state.palette.open = false;
    state.palette.query = '';
    state.palette.actions = [];
    state.palette.current = [];
    state.palette.active = 0;
    state.palette.previousFocus = null;
    renderModal();
    if (prev && typeof prev.focus === 'function' && prev.isConnected) {
      try { prev.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
  }

  function togglePalette(force) {
    const want = force !== undefined ? !!force : !state.palette.open;
    if (want) openPalette(); else closePalette();
  }

  async function runPaletteAction(idx) {
    const action = (state.palette.current || [])[idx];
    if (!action) return;
    closePalette();
    try {
      await action.run();
    } catch (err) {
      toast(cleanError(err), 'error');
    }
  }

  function focusSearchField() {
    const ids = ['#mods-filter', '#mods-query', '#packs-query', '#wiz-query', '#wiz-cf-input'];
    for (const id of ids) {
      const el = $(id);
      if (el && !el.disabled && el.offsetParent !== null) {
        el.focus();
        try { el.select(); } catch { /* ignore */ }
        return true;
      }
    }
    return false;
  }

  function applyVisualQuality(q) {
    const valid = ['off', 'low', 'medium', 'high', 'max'];
    const val = valid.includes(q) ? q : 'max';
    state.visualQuality = val;
    document.documentElement.setAttribute('data-fx', val);
    return val;
  }

  function initVisualFx() {
    const fx = $('#fx');
    const root = document.documentElement;
    let raf = 0;
    document.addEventListener('pointermove', (e) => {
      if (!fx) return;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const y = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        fx.style.setProperty('--mx', x.toFixed(3));
        fx.style.setProperty('--my', y.toFixed(3));
        root.style.setProperty('--sx', e.clientX + 'px');
        root.style.setProperty('--sy', e.clientY + 'px');
      });
    }, { passive: true });
    document.addEventListener('pointerdown', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.btn-play, .btn-primary, .btn-cyan, .btn-ms') : null;
      if (!btn || btn.disabled) return;
      const r = btn.getBoundingClientRect();
      const size = Math.max(r.width, r.height) * 0.9;
      const span = document.createElement('span');
      span.className = 'ripple';
      span.style.width = size + 'px';
      span.style.height = size + 'px';
      span.style.left = (e.clientX - r.left - size / 2) + 'px';
      span.style.top = (e.clientY - r.top - size / 2) + 'px';
      btn.appendChild(span);
      setTimeout(() => { try { span.remove(); } catch { /* ignore */ } }, 650);
    }, { passive: true });
  }

  // ------------------------------------------------------------------------
  // Lagon Social: Account, Freunde, Chat, Presence
  // ------------------------------------------------------------------------
  function socialErrText(err) {
    const code = err && err.code ? String(err.code) : '';
    if (code) {
      const key = 'social.errors.' + code;
      const tr = t(key);
      if (tr && tr !== key) return tr;
    }
    return err && err.message ? String(err.message) : t('errors.unknown');
  }

  function avatarInitial(name) {
    const s = String(name || '?').trim();
    return s ? s.charAt(0).toUpperCase() : '?';
  }

  function avatarHue(name) {
    let h = 0;
    const s = String(name || '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return h;
  }

  function avatarHtml(name, extraClass = '') {
    return `<span class="avatar social-avatar ${extraClass}" style="--av-hue:${avatarHue(name)}">${escapeHtml(avatarInitial(name))}</span>`;
  }

  function formatClock(ts) {
    try {
      return new Date(Number(ts) || Date.now()).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  }

  function formatLastSeen(ts) {
    const n = Number(ts) || 0;
    if (!n) return t('social.offline');
    const diff = Math.max(0, Date.now() - n);
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return t('social.justNow');
    if (mins < 60) return t('social.minutesAgo', { n: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t('social.hoursAgo', { n: hours });
    try {
      return new Date(n).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch { return t('social.offline'); }
  }

  function friendActivityText(f) {
    if (f && f.activity && f.activity.type === 'playing' && f.online) {
      const label = f.activity.label || 'Minecraft';
      const ver = f.activity.version ? ' · ' + f.activity.version : '';
      return t('social.playing', { label: label + ver });
    }
    return '';
  }

  function friendSubText(f) {
    if (!f) return '';
    if (f.online) {
      const act = friendActivityText(f) || t('social.online');
      return f.status ? act + ' ? ' + f.status : act;
    }
    let s = formatLastSeen(f.lastSeen);
    if (f.status) s = f.status + ' · ' + s;
    return s;
  }

  function friendByName(name) {
    return (state.social.friends || []).find((f) => f.username === name) || null;
  }

  function socialChatKey(type, name) {
    return type === 'dm' && name ? 'dm:' + name : 'global';
  }

  function activeChatKey() {
    const a = state.social.active;
    return socialChatKey(a && a.type, a && a.name);
  }

  function ensureChat(key) {
    const s = state.social;
    if (!s.chats[key]) s.chats[key] = { messages: [], lastId: 0, loaded: false, loading: false, error: null, readSent: 0 };
    return s.chats[key];
  }

  function updateAccountWidget() {
    const btn = $('#side-account');
    if (!btn) return;
    const s = state.social;
    const avatar = $('#side-account-avatar');
    const nameEl = $('#side-account-name');
    const subEl = $('#side-account-sub');
    const dot = $('#side-account-dot');
    if (s.loggedIn && s.user) {
      btn.classList.add('online');
      btn.classList.toggle('offline-sync', !!s.syncError);
      if (avatar) avatar.textContent = avatarInitial(s.user.username);
      if (nameEl) nameEl.textContent = s.user.username;
      let sub = t('social.widget.online');
      if (state.game && (state.game.running || state.game.launching)) sub = t('social.widget.playing');
      else if (s.syncError) sub = t('social.widget.offline');
      if (subEl) subEl.textContent = sub;
      if (dot) dot.className = 'side-account-dot' + (s.syncError ? ' warn' : ' on');
      btn.title = t('social.widget.titleSignedIn', { name: s.user.username });
    } else if (s.pendingAccount) {
      btn.classList.remove('online');
      btn.classList.remove('offline-sync');
      if (avatar) avatar.textContent = '…';
      if (nameEl) nameEl.textContent = t('social.widget.connecting');
      if (subEl) subEl.textContent = '';
      if (dot) dot.className = 'side-account-dot';
      btn.title = t('social.widget.title');
    } else {
      btn.classList.remove('online');
      btn.classList.remove('offline-sync');
      if (avatar) avatar.textContent = 'L';
      if (nameEl) nameEl.textContent = t('social.widget.title');
      if (subEl) subEl.textContent = t('social.widget.sub');
      if (dot) dot.className = 'side-account-dot';
      btn.title = t('social.widget.title');
    }
  }

  function socialTotalUnread() {
    const s = state.social;
    let total = (s.incoming ? s.incoming.length : 0);
    total += Number(s.unread && s.unread.global) || 0;
    if (s.unread && s.unread.dms) {
      for (const n of Object.values(s.unread.dms)) total += Number(n) || 0;
    }
    return total;
  }

  function updateNavBadges() {
    const badge = $('#nav-social-badge');
    if (!badge) return;
    const total = state.social.loggedIn ? socialTotalUnread() : 0;
    if (total > 0) {
      badge.textContent = total > 99 ? '99+' : String(total);
      badge.classList.remove('hidden');
    } else {
      badge.textContent = '';
      badge.classList.add('hidden');
    }
    try {
      const baseTitle = 'Lagon Client';
      document.title = (state.social.loggedIn && total > 0) ? '(' + (total > 99 ? '99+' : total) + ') ' + baseTitle : baseTitle;
    } catch { /* ignore */ }
  }

  function resetSocialLoggedOut() {
    const s = state.social;
    s.loggedIn = false;
    s.pendingAccount = false;
    s.user = null;
    s.friends = [];
    s.incoming = [];
    s.outgoing = [];
    s.unread = { global: 0, dms: {} };
    s.latest = { global: 0, dms: {} };
    s.reads = { global: 0, dms: {} };
    s.onlineCount = 0;
    s.active = { type: 'global', name: null };
    s.chats = {};
    s.friendsFilter = '';
    s.sentRead = {};
    s.authTab = 'login';
    s.authUsername = '';
    s.authError = null;
    s.authBusy = false;
    s.syncError = null;
    updateAccountWidget();
    updateNavBadges();
  }

  async function socialLogout() {
    try { await window.lagon.socialLogout(); } catch { /* ignore */ }
    resetSocialLoggedOut();
    refreshSocialView();
    toast(t('social.toast.loggedOut'), 'info');
  }

  async function syncSocial(fresh = false) {
    const s = state.social;
    if (s.syncBusy) return s.lastSync || null;
    s.syncBusy = true;
    let res = null;
    try { res = await window.lagon.socialSync({}); } catch (err) { res = { ok: false, error: { code: 'ipc_error', message: cleanError(err) } }; }
    s.syncBusy = false;
    if (res) {
      s.lastSync = res;
      applySocialSync(res, fresh);
    }
    return res;
  }

  function applySocialSync(res, fresh = false) {
    const s = state.social;
    if (!res) return;
    if (res.info) s.info = res.info;
    if (res.ok === false) {
      s.syncError = socialErrText(res.error);
      const code = res.error && res.error.code;
      if (!res.loggedIn || code === 'unauthorized') {
        resetSocialLoggedOut();
        s.authError = code === 'unauthorized' ? t('social.toast.sessionExpired') : null;
        refreshSocialView();
        return;
      }
      if (!s.user) {
        // Gespeicherter Account vorhanden, aber Server nicht erreichbar
        s.pendingAccount = true;
        s.loggedIn = false;
      }
      updateAccountWidget();
      updateNavBadges();
      refreshSocialView();
      return;
    }
    s.syncError = null;
    if (res.loggedIn === false || !res.user) {
      resetSocialLoggedOut();
      refreshSocialView();
      return;
    }
    const wasLoggedIn = s.loggedIn;
    const prev = fresh ? null : {
      loggedIn: s.loggedIn,
      incoming: (s.incoming || []).slice(),
      latest: JSON.parse(JSON.stringify(s.latest || { global: 0, dms: {} }))
    };
    s.pendingAccount = false;
    s.loggedIn = true;
    s.user = res.user;
    s.friends = Array.isArray(res.friends) ? res.friends : [];
    s.incoming = Array.isArray(res.incoming) ? res.incoming : [];
    s.outgoing = Array.isArray(res.outgoing) ? res.outgoing : [];
    s.unread = res.unread && typeof res.unread === 'object' ? { global: Number(res.unread.global) || 0, dms: res.unread.dms || {} } : { global: 0, dms: {} };
    s.latest = res.latest && typeof res.latest === 'object' ? { global: Number(res.latest.global) || 0, dms: res.latest.dms || {} } : { global: 0, dms: {} };
    s.reads = res.reads && typeof res.reads === 'object' ? { global: Number(res.reads.global) || 0, dms: res.reads.dms || {} } : { global: 0, dms: {} };
    s.onlineCount = Number(res.onlineCount) || 0;
    s.ready = true;
    if (!s.chats) s.chats = {};
    if (s.active && s.active.type === 'dm' && !friendByName(s.active.name)) {
      s.active = { type: 'global', name: null };
    }
    if (wasLoggedIn && prev && !fresh) socialAnnounceChanges(prev);
    s.initialSyncDone = true;
    // Aktive Unterhaltung, die gerade sichtbar ist, direkt als gelesen markieren
    if (state.page === 'social' && s.active && !fresh) {
      const key = activeChatKey();
      const chat = s.chats[key];
      if (chat && chat.loaded) {
        const u = key === 'global' ? s.unread.global : (s.unread.dms && Number(s.unread.dms[s.active.name])) || 0;
        if (u > 0) markReadForActive(chat.lastId);
      }
    }
    updateAccountWidget();
    updateNavBadges();
    refreshSocialView();
  }

  function socialAnnounceChanges(prev) {
    const s = state.social;
    const prevIncoming = new Set((prev.incoming || []).map((r) => r.username));
    for (const r of s.incoming || []) {
      if (!prevIncoming.has(r.username)) { socialAttention(); toast(t('social.toast.request', { name: r.username }), 'info', 3600); }
    }
    const activeVisible = state.page === 'social';
    const prevGlobal = Number(prev.latest && prev.latest.global) || 0;
    const nextGlobal = Number(s.latest && s.latest.global) || 0;
    if (nextGlobal > prevGlobal && !(activeVisible && s.active && s.active.type === 'global')) {
      announceNewMessages(null, prevGlobal, t('social.globalChat'));
    }
    const names = new Set([
      ...Object.keys((prev.latest && prev.latest.dms) || {}),
      ...Object.keys((s.latest && s.latest.dms) || {})
    ]);
    for (const name of names) {
      if (!friendByName(name)) continue;
      const oldId = Number(prev.latest && prev.latest.dms && prev.latest.dms[name]) || 0;
      const newId = Number(s.latest && s.latest.dms && s.latest.dms[name]) || 0;
      if (newId <= oldId) continue;
      if (activeVisible && s.active && s.active.type === 'dm' && s.active.name === name) continue;
      announceNewMessages(name, oldId, name);
    }
  }

  async function announceNewMessages(withName, after, fallbackName) {
    try {
      const res = await window.lagon.socialMessages({ with: withName, after, limit: 5 });
      if (!res || !res.ok || !Array.isArray(res.messages) || !res.messages.length) return;
      const fresh = res.messages.filter((m) => !m.own && !m.deleted);
      if (!fresh.length) return;
      const last = fresh[fresh.length - 1];
      const text = last.text.length > 90 ? last.text.slice(0, 89) + '…' : last.text;
      const title = withName ? last.from : (last.from || fallbackName);
      socialAttention();
      toast(title + ': ' + text, 'info', 3800);
    } catch { /* ignore */ }
  }

  // ------------------------------------------------------------ Auth
  function socialInfoChipHtml() {
    const info = state.social.info || {};
    const remote = info.configuredUrl || '';
    const label = remote ? remote : t('social.server.local');
    return `<span class="chip plain social-server-chip" title="${escapeHtml(remote || info.localUrl || '')}">${escapeHtml(label)}</span>`;
  }

  function socialAuthHtml() {
    const s = state.social;
    const reg = s.authTab === 'register';
    const busy = s.authBusy;
    const info = s.info || {};
    const remote = info.configuredUrl || '';
    return `
      <div class="social-auth-page">
        <div class="page-head">
          <h2>${escapeHtml(t('social.title'))}</h2>
          <p>${escapeHtml(t('social.sub'))}</p>
        </div>
        <div class="social-auth-wrap">
          <div class="card social-auth-card">
            <div class="social-auth-logo">${ICONS.social}</div>
            <h3 class="social-auth-title">${escapeHtml(t('social.auth.title'))}</h3>
            <p class="social-auth-sub">${escapeHtml(t('social.auth.sub'))}</p>
            <div class="seg social-auth-tabs" role="tablist">
              <button class="seg-btn${!reg ? ' active' : ''}" type="button" role="tab" data-social-tab="login">${escapeHtml(t('social.auth.login'))}</button>
              <button class="seg-btn${reg ? ' active' : ''}" type="button" role="tab" data-social-tab="register">${escapeHtml(t('social.auth.register'))}</button>
            </div>
            <form id="social-auth-form" class="social-auth-form" novalidate autocomplete="off">
              <label class="social-field">
                <span>${escapeHtml(t('social.auth.username'))}</span>
                <input class="text-input" id="social-username" type="text" maxlength="16" spellcheck="false" autocomplete="username"
                       placeholder="${escapeHtml(t('social.auth.usernamePlaceholder'))}" value="${escapeHtml(s.authUsername || '')}">
              </label>
              <label class="social-field">
                <span>${escapeHtml(t('social.auth.password'))}</span>
                <input class="text-input" id="social-password" type="password" maxlength="72" autocomplete="${reg ? 'new-password' : 'current-password'}"
                       placeholder="${escapeHtml(t('social.auth.passwordPlaceholder'))}">
              </label>
              ${reg ? `<label class="social-field">
                <span>${escapeHtml(t('social.auth.password2'))}</span>
                <input class="text-input" id="social-password2" type="password" maxlength="72" autocomplete="new-password"
                       placeholder="${escapeHtml(t('social.auth.passwordPlaceholder'))}">
              </label>` : ''}
              <div class="social-auth-error${s.authError ? '' : ' hidden'}" id="social-auth-error">${escapeHtml(s.authError || '')}</div>
              <button class="btn btn-primary social-auth-submit" id="social-auth-submit" type="submit"${busy ? ' disabled' : ''}>
                ${escapeHtml(reg ? t('social.auth.registerBtn') : t('social.auth.loginBtn'))}
              </button>
            </form>
            <p class="social-auth-note">${escapeHtml(t('social.auth.note'))}</p>
            <div class="social-auth-meta">
              <span class="chip ${remote ? 'gold' : 'plain'}">${escapeHtml(remote ? t('social.server.remote', { url: remote }) : t('social.server.local'))}</span>
              ${s.authError && s.authError.includes('Server') ? '' : ''}
            </div>
            <p class="social-auth-hint">${escapeHtml(t('social.auth.serverHint'))}</p>
          </div>
        </div>
      </div>`;
  }

  function socialOfflineHtml() {
    const s = state.social;
    return `
      <div class="social-auth-page">
        <div class="page-head">
          <h2>${escapeHtml(t('social.title'))}</h2>
          <p>${escapeHtml(t('social.sub'))}</p>
        </div>
        <div class="social-auth-wrap">
          <div class="card social-auth-card">
            <div class="social-auth-logo warn">${ICONS.social}</div>
            <h3 class="social-auth-title">${escapeHtml(t('social.offlineScreen.title'))}</h3>
            <p class="social-auth-sub">${escapeHtml(t('social.offlineScreen.sub'))}</p>
            <div class="social-auth-error" id="social-offline-error">${escapeHtml(s.syncError || t('social.errors.network_error'))}</div>
            <div class="social-offline-actions">
              <button class="btn btn-cyan" id="social-retry" type="button">${escapeHtml(t('social.offlineScreen.retry'))}</button>
              <button class="btn btn-ghost" id="social-offline-logout" type="button">${escapeHtml(t('social.auth.logout'))}</button>
            </div>
            <div class="social-auth-meta">${socialInfoChipHtml()}</div>
          </div>
        </div>
      </div>`;
  }

  function bindSocialAuth(section) {
    $$('[data-social-tab]', section).forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.socialTab === 'register' ? 'register' : 'login';
        if (tab === state.social.authTab) return;
        state.social.authTab = tab;
        state.social.authError = null;
        const u = $('#social-username', section);
        if (u) state.social.authUsername = u.value;
        renderSocial(section);
      });
    });
    const userInput = $('#social-username', section);
    if (userInput) userInput.addEventListener('input', () => { state.social.authUsername = userInput.value; });
    const form = $('#social-auth-form', section);
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); submitSocialAuth(section); });
  }

  async function submitSocialAuth(section) {
    const s = state.social;
    if (s.authBusy) return;
    const reg = s.authTab === 'register';
    const username = ($('#social-username', section) && $('#social-username', section).value || '').trim();
    const password = ($('#social-password', section) && $('#social-password', section).value) || '';
    const password2 = reg ? (($('#social-password2', section) && $('#social-password2', section).value) || '') : password;
    const errEl = $('#social-auth-error', section);
    const btn = $('#social-auth-submit', section);
    const showErr = (text) => {
      s.authError = text;
      if (errEl) { errEl.textContent = text; errEl.classList.remove('hidden'); }
    };
    if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) return showErr(t('social.errors.invalid_username'));
    if (password.length < 6) return showErr(t('social.errors.weak_password'));
    if (reg && password !== password2) return showErr(t('social.errors.password_mismatch'));
    s.authError = null;
    s.authBusy = true;
    if (errEl) errEl.classList.add('hidden');
    if (btn) { btn.disabled = true; btn.classList.add('busy'); }
    let res = null;
    try {
      res = await window.lagon.socialAuth({ mode: reg ? 'register' : 'login', username, password });
    } catch (err) {
      res = { ok: false, error: { code: 'ipc_error', message: cleanError(err) } };
    }
    s.authBusy = false;
    if (btn) { btn.disabled = false; btn.classList.remove('busy'); }
    if (res && res.ok && res.loggedIn) {
      s.authError = null;
      s.authUsername = '';
      applySocialSync(res, true);
      toast(t(reg ? 'social.toast.registered' : 'social.toast.loggedIn', { name: username }));
    } else {
      showErr(socialErrText(res && res.error));
    }
  }

  // ------------------------------------------------------------ App shell
  function socialAppHtml() {
    const s = state.social;
    const u = s.user || { username: '' };
    const info = s.info || {};
    const remote = info.configuredUrl || '';
    return `
      <div class="social-page" id="social-app">
        <div class="page-head social-head">
          <div>
            <h2>${escapeHtml(t('social.title'))}</h2>
            <p>${escapeHtml(t('social.sub'))}</p>
          </div>
        </div>

        <div class="card social-profile-card">
          <div class="social-profile-main">
            ${avatarHtml(u.username, 'big')}
            <div class="social-profile-txt">
              <div class="social-profile-name" id="social-profile-name">${escapeHtml(u.username)}</div>
              <div class="social-profile-handle" id="social-profile-handle">@${escapeHtml(u.username)}</div>
            </div>
          </div>
          <form class="social-status-form" id="social-status-form" autocomplete="off">
            <input class="text-input" id="social-status-input" type="text" maxlength="60" spellcheck="false"
                   placeholder="${escapeHtml(t('social.statusPlaceholder'))}" value="${escapeHtml(u.status || '')}">
            <button class="btn btn-ghost btn-sm" type="submit">${escapeHtml(t('social.statusSave'))}</button>
          </form>
          <div class="social-profile-chips">
            <span class="chip plain" id="social-online-chip">${escapeHtml(t('social.onlineCount', { n: s.onlineCount || 0 }))}</span>
            <span class="chip ${remote ? 'gold' : 'plain'} social-server-chip" id="social-server-chip" title="${escapeHtml(remote || info.localUrl || '')}">${escapeHtml(remote ? t('social.server.remoteShort') : t('social.server.local'))}</span>
          </div>
          <div class="social-profile-actions">
            <button class="btn btn-ghost btn-sm" id="social-refresh" type="button" title="${escapeHtml(t('social.refresh'))}">${ICONS.refresh}<span>${escapeHtml(t('social.refresh'))}</span></button>
            <button class="btn btn-ghost btn-sm social-logout" id="social-logout" type="button" title="${escapeHtml(t('social.auth.logout'))}">${ICONS.logout}<span>${escapeHtml(t('social.auth.logout'))}</span></button>
          </div>
        </div>
        <div class="social-sync-error hidden" id="social-sync-error"></div>

        <div class="social-layout">
          <aside class="card friends-pane" id="social-friends-pane">
            <div class="friends-head">
              <h3>${escapeHtml(t('social.friendsTitle'))}</h3>
              <span class="chip plain" id="friends-count">0</span>
            </div>
            <form class="friend-add" id="friend-add-form" autocomplete="off">
              <input class="text-input" id="friend-add-input" type="text" maxlength="16" spellcheck="false"
                     placeholder="${escapeHtml(t('social.addPlaceholder'))}">
              <button class="btn btn-cyan btn-sm" type="submit" title="${escapeHtml(t('social.add'))}">${ICONS.plus}</button>
            </form>
            <div class="friend-search">
              <input class="text-input" id="friends-filter" type="search" spellcheck="false"
                     placeholder="${escapeHtml(t('social.filterPlaceholder'))}" value="${escapeHtml(s.friendsFilter || '')}">
            </div>
            <div id="social-requests" class="social-requests"></div>
            <div id="social-friends-list" class="friends-list"></div>
          </aside>

          <section class="card chat-pane">
            <div class="chat-head">
              <div class="chat-head-info">
                <span class="avatar social-avatar chat-head-avatar" id="chat-head-avatar">#</span>
                <div class="chat-head-txt">
                  <div class="chat-head-name" id="chat-head-name"></div>
                  <div class="chat-head-sub" id="chat-head-sub"></div>
                </div>
              </div>
              <button class="btn btn-ghost btn-sm chat-global-btn" id="social-chat-global" type="button">${escapeHtml(t('social.globalButton'))}</button>
            </div>
            <div class="chat-messages" id="social-messages"></div>
            <div class="chat-error hidden" id="social-chat-error"></div>
            <form class="chat-composer" id="social-composer" autocomplete="off">
              <input class="text-input" id="social-message-input" type="text" maxlength="400" spellcheck="false"
                     placeholder="${escapeHtml(t('social.messagePlaceholder'))}">
              <button class="btn btn-cyan" id="social-send-btn" type="submit" title="${escapeHtml(t('social.send'))}">${ICONS.send}<span>${escapeHtml(t('social.send'))}</span></button>
            </form>
          </section>
        </div>
      </div>`;
  }

  function bindSocialApp(section) {
    const logout = $('#social-logout', section);
    if (logout) logout.addEventListener('click', socialLogout);
    const refresh = $('#social-refresh', section);
    if (refresh) refresh.addEventListener('click', async () => {
      await syncSocial();
      await loadActiveChat(true);
      toast(t('social.toast.refreshed'), 'info', 1600);
    });
    const statusForm = $('#social-status-form', section);
    if (statusForm) statusForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('#social-status-input', section);
      const val = input ? input.value.trim() : '';
      const res = await window.lagon.socialStatus({ status: val });
      if (res && res.ok) {
        applySocialSync(res);
        toast(t('social.toast.statusSaved'), 'info', 1600);
      } else {
        toast(socialErrText(res && res.error), 'error');
      }
    });
    const addForm = $('#friend-add-form', section);
    if (addForm) addForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('#friend-add-input', section);
      const name = (input && input.value || '').trim();
      if (!name) return;
      if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) { toast(t('social.errors.invalid_username'), 'error'); return; }
      if (input) input.disabled = true;
      const res = await window.lagon.socialFriend({ action: 'request', username: name });
      if (input) input.disabled = false;
      if (res && res.ok) {
        applySocialSync(res);
        if (input) input.value = '';
        const accepted = res.actionResult && res.actionResult.accepted;
        toast(t(accepted ? 'social.toast.friendAccepted' : 'social.toast.requestSent', { name }));
      } else {
        toast(socialErrText(res && res.error), 'error');
      }
      if (input) input.focus();
    });
    const filter = $('#friends-filter', section);
    if (filter) filter.addEventListener('input', () => {
      state.social.friendsFilter = filter.value || '';
      updateFriendsUI();
    });
    const friendsPane = $('#social-friends-pane', section);
    if (friendsPane) {
      friendsPane.addEventListener('click', async (e) => {
        const actionBtn = e.target.closest('[data-friend-action]');
        if (actionBtn) {
          e.preventDefault();
          e.stopPropagation();
          const action = actionBtn.dataset.friendAction;
          const name = actionBtn.dataset.username;
          if (!name || actionBtn.disabled) return;
          actionBtn.disabled = true;
          const res = await window.lagon.socialFriend({ action, username: name });
          actionBtn.disabled = false;
          if (res && res.ok) {
            applySocialSync(res);
            if (action === 'accept') toast(t('social.toast.friendAccepted', { name }));
            else if (action === 'remove') toast(t('social.toast.friendRemoved', { name }), 'info');
            else if (action === 'decline') toast(t('social.toast.requestDeclined', { name }), 'info');
          } else {
            toast(socialErrText(res && res.error), 'error');
          }
          return;
        }
        const open = e.target.closest('[data-open-dm]');
        if (open) {
          e.preventDefault();
          openConversation('dm', open.dataset.openDm);
        }
      });
      friendsPane.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const open = e.target.closest('[data-open-dm]');
        if (open && e.target === open) {
          e.preventDefault();
          openConversation('dm', open.dataset.openDm);
        }
      });
    }
    const chatGlobal = $('#social-chat-global', section);
    if (chatGlobal) chatGlobal.addEventListener('click', () => openConversation('global', null));
    const composer = $('#social-composer', section);
    if (composer) composer.addEventListener('submit', (e) => { e.preventDefault(); sendSocialMessage(); });
    const messages = $('#social-messages', section);
    if (messages) messages.addEventListener('click', async (e) => {
      const del = e.target.closest('[data-msg-delete]');
      if (del) {
        const id = Number(del.dataset.msgDelete);
        if (id) await deleteSocialMessage(id);
        return;
      }
      const addFriendBtn = e.target.closest('[data-chat-add]');
      if (addFriendBtn) {
        const name = addFriendBtn.dataset.chatAdd;
        if (!name || addFriendBtn.disabled) return;
        addFriendBtn.disabled = true;
        const res = await window.lagon.socialFriend({ action: 'request', username: name });
        if (res && res.ok) {
          applySocialSync(res);
          const accepted = res.actionResult && res.actionResult.accepted;
          toast(t(accepted ? 'social.toast.friendAccepted' : 'social.toast.requestSent', { name }));
        } else {
          toast(socialErrText(res && res.error), 'error');
        }
        return;
      }
      const mention = e.target.closest('[data-mention]');
      if (mention && state.social.active && state.social.active.type === 'global') {
        const input = $('#social-message-input', section);
        if (input) {
          const name = mention.dataset.mention;
          const cur = input.value || '';
          if (!cur.toLowerCase().includes('@' + name.toLowerCase())) {
            input.value = (cur && !/\s$/.test(cur) ? cur + ' ' : cur) + '@' + name + ' ';
          }
          input.focus();
        }
      }
    });
    const msgInput = $('#social-message-input', section);
    if (msgInput) msgInput.addEventListener('input', () => {
      const err = $('#social-chat-error', section);
      if (err) err.classList.add('hidden');
    });
  }

  function renderSocial(section) {
    const s = state.social;
    if (s.loggedIn && s.user) {
      s.renderedState = 'app';
      section.innerHTML = socialAppHtml();
      bindSocialApp(section);
      updateSocialUI();
      loadActiveChat(true);
    } else if (s.pendingAccount && s.syncError) {
      s.renderedState = 'offline';
      section.innerHTML = socialOfflineHtml();
      const retry = $('#social-retry', section);
      if (retry) retry.addEventListener('click', () => { syncSocial(); });
      const logout = $('#social-offline-logout', section);
      if (logout) logout.addEventListener('click', socialLogout);
    } else {
      s.renderedState = 'auth';
      section.innerHTML = socialAuthHtml();
      bindSocialAuth(section);
    }
  }

  function refreshSocialView() {
    updateAccountWidget();
    updateNavBadges();
    if (state.page !== 'social') return;
    const section = $('.page[data-page="social"]');
    if (!section) return;
    const s = state.social;
    const want = (s.loggedIn && s.user) ? 'app' : ((s.pendingAccount && s.syncError) ? 'offline' : 'auth');
    if (s.renderedState !== want) renderSocial(section);
    else if (want === 'app') updateSocialUI();
    else if (want === 'offline') {
      const errEl = $('#social-offline-error');
      if (errEl) errEl.textContent = s.syncError || t('social.errors.network_error');
    }
  }

  // ------------------------------------------------------------ App updates
  function updateSocialUI() {
    const s = state.social;
    if (state.page !== 'social' || !s.loggedIn || !s.user) return;
    const root = $('#social-app');
    if (!root) return;
    const u = s.user;
    const nameEl = $('#social-profile-name', root);
    if (nameEl) nameEl.textContent = u.username;
    const handleEl = $('#social-profile-handle', root);
    if (handleEl) handleEl.textContent = '@' + u.username;
    const statusInput = $('#social-status-input', root);
    if (statusInput && document.activeElement !== statusInput) statusInput.value = u.status || '';
    const onlineChip = $('#social-online-chip', root);
    if (onlineChip) onlineChip.textContent = t('social.onlineCount', { n: s.onlineCount || 0 });
    const syncErr = $('#social-sync-error', root);
    if (syncErr) {
      if (s.syncError) { syncErr.textContent = t('social.syncError', { error: s.syncError }); syncErr.classList.remove('hidden'); }
      else syncErr.classList.add('hidden');
    }
    updateFriendsUI();
    updateChatHeader();
    renderChatMessages(false);
    updateComposerState();
    updateAccountWidget();
    updateNavBadges();
  }

  function updateFriendsUI() {
    const s = state.social;
    const root = $('#social-app');
    if (!root) return;
    const countEl = $('#friends-count', root);
    if (countEl) countEl.textContent = String(s.friends.length) + ((s.incoming && s.incoming.length) ? ' + ' + s.incoming.length : '');
    const listEl = $('#social-friends-list', root);
    const reqBox = $('#social-requests', root);
    const sig = JSON.stringify({
      f: (s.friends || []).map((f) => [f.username, !!f.online, friendSubText(f), Number(s.unread && s.unread.dms && s.unread.dms[f.username]) || 0]),
      i: (s.incoming || []).map((r) => r.username),
      o: (s.outgoing || []).map((r) => r.username),
      q: s.friendsFilter || '',
      a: s.active && s.active.type === 'dm' ? s.active.name : ''
    });
    if (s.friendsSig === sig && listEl && listEl.childElementCount > 0) return;
    s.friendsSig = sig;
    if (reqBox) {
      let html = '';
      const incoming = s.incoming || [];
      const outgoing = s.outgoing || [];
      if (incoming.length) {
        html += `<div class="requests-group"><div class="requests-title">${escapeHtml(t('social.requestsIncoming', { n: incoming.length }))}</div>`;
        for (const r of incoming) {
          html += `<div class="request-row">
            ${avatarHtml(r.username, 'small')}
            <span class="request-name">${escapeHtml(r.username)}</span>
            <span class="request-actions">
              <button class="mini-btn accept" type="button" data-friend-action="accept" data-username="${escapeHtml(r.username)}">${escapeHtml(t('social.accept'))}</button>
              <button class="mini-btn" type="button" data-friend-action="decline" data-username="${escapeHtml(r.username)}">${escapeHtml(t('social.decline'))}</button>
            </span>
          </div>`;
        }
        html += '</div>';
      }
      if (outgoing.length) {
        html += `<div class="requests-group"><div class="requests-title">${escapeHtml(t('social.requestsOutgoing', { n: outgoing.length }))}</div>`;
        for (const r of outgoing) {
          html += `<div class="request-row outgoing">
            ${avatarHtml(r.username, 'small')}
            <span class="request-name">${escapeHtml(r.username)} <span class="pending-tag">${escapeHtml(t('social.pending'))}</span></span>
            <span class="request-actions">
              <button class="mini-btn" type="button" data-friend-action="cancel" data-username="${escapeHtml(r.username)}">${escapeHtml(t('social.cancel'))}</button>
            </span>
          </div>`;
        }
        html += '</div>';
      }
      reqBox.innerHTML = html;
    }
    if (!listEl) return;
    const filter = String(s.friendsFilter || '').trim().toLowerCase();
    const friends = (s.friends || []).filter((f) => !filter || f.username.toLowerCase().includes(filter) || (f.status || '').toLowerCase().includes(filter));
    if (!friends.length) {
      listEl.innerHTML = `<div class="friends-empty">${escapeHtml(filter ? t('social.noFriendResults') : t('social.noFriends'))}</div>`;
      return;
    }
    const activeName = s.active && s.active.type === 'dm' ? s.active.name : null;
    let html = '';
    for (const f of friends) {
      const dotCls = !f.online ? 'offline' : (friendActivityText(f) ? 'playing' : 'online');
      const sub = friendSubText(f);
      const unread = Number(s.unread && s.unread.dms && s.unread.dms[f.username]) || 0;
      html += `<div class="friend-row ${f.online ? 'is-online' : 'is-offline'}${activeName === f.username ? ' active' : ''}${unread > 0 ? ' has-unread' : ''}" data-open-dm="${escapeHtml(f.username)}" role="button" tabindex="0" aria-label="${escapeHtml(f.username)}">
        ${avatarHtml(f.username, 'small')}
        <span class="friend-info">
          <span class="friend-name">${escapeHtml(f.username)}</span>
          <span class="friend-sub">${escapeHtml(sub)}</span>
        </span>
        ${unread > 0 ? `<span class="friend-unread" title="${unread} ${escapeHtml(t('social.unread'))}">${unread > 99 ? '99+' : unread}</span>` : ''}
        <span class="friend-dot ${dotCls}" title="${escapeHtml(sub)}"></span>
        <span class="friend-actions">
          <button class="icon-btn" type="button" data-open-dm="${escapeHtml(f.username)}" title="${escapeHtml(t('social.chat'))}">${ICONS.chat}</button>
          <button class="icon-btn danger" type="button" data-friend-action="remove" data-username="${escapeHtml(f.username)}" title="${escapeHtml(t('social.remove'))}">${ICONS.trash}</button>
        </span>
      </div>`;
    }
    listEl.innerHTML = html;
  }

  function updateChatHeader() {
    const s = state.social;
    const root = $('#social-app');
    if (!root) return;
    const av = $('#chat-head-avatar', root);
    const nameEl = $('#chat-head-name', root);
    const subEl = $('#chat-head-sub', root);
    const globalBtn = $('#social-chat-global', root);
    const input = $('#social-message-input', root);
    const isDm = s.active && s.active.type === 'dm' && s.active.name;
    if (isDm) {
      const f = friendByName(s.active.name);
      if (av) { av.textContent = avatarInitial(s.active.name); av.style.setProperty('--av-hue', String(avatarHue(s.active.name))); }
      if (nameEl) nameEl.textContent = s.active.name;
      if (subEl) subEl.textContent = f ? friendSubText(f) : '';
      if (globalBtn) globalBtn.classList.remove('active');
      if (input) input.placeholder = t('social.dmPlaceholder', { name: s.active.name });
    } else {
      if (av) { av.textContent = '#'; av.style.setProperty('--av-hue', '40'); }
      if (nameEl) nameEl.textContent = t('social.globalChat');
      if (subEl) subEl.textContent = t('social.globalChatSub', { n: s.onlineCount || 0 });
      if (globalBtn) globalBtn.classList.add('active');
      if (input) input.placeholder = t('social.messagePlaceholder');
    }
  }

  function socialAttention() {
    try { if (!document.hasFocus()) window.lagon.requestAttention(); } catch { /* ignore */ }
  }

  function messageMentionsMe(text) {
    const me = state.social.user && state.social.user.username;
    if (!me || !text) return false;
    try {
      const re = new RegExp('(^|[^a-z0-9_])@?' + me.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9_]|$)', 'i');
      return re.test(String(text));
    } catch {
      return String(text).toLowerCase().includes(String(me).toLowerCase());
    }
  }

  function renderChatMessages(scrollToBottom) {
    const s = state.social;
    const root = $('#social-app');
    if (!root) return;
    const box = $('#social-messages', root);
    if (!box || !s.active) return;
    const key = activeChatKey();
    const chat = ensureChat(key);
    let deletedCount = 0;
    for (const m of chat.messages) if (m && m.deleted) deletedCount++;
    const sig = key + ':' + chat.messages.length + ':' + chat.lastId + ':' + deletedCount + ':' + (chat.loaded ? 1 : 0) + ':' + (chat.error || '');
    if (!scrollToBottom && box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    const wasNearBottom = (box.scrollHeight - box.scrollTop - box.clientHeight) < 90;
    if (!chat.loaded && chat.loading) {
      box.innerHTML = `<div class="chat-empty"><span class="spinner"></span><span>${escapeHtml(t('social.loadingChat'))}</span></div>`;
      return;
    }
    if (chat.error && !chat.messages.length) {
      box.innerHTML = `<div class="chat-empty chat-empty-error">${escapeHtml(chat.error)}</div>`;
      return;
    }
    if (!chat.messages.length) {
      box.innerHTML = `<div class="chat-empty">${escapeHtml(s.active.type === 'dm' ? t('social.emptyDm', { name: s.active.name }) : t('social.emptyGlobal'))}</div>`;
      return;
    }
    let html = '';
    for (const m of chat.messages) {
      if (!m) continue;
      const time = formatClock(m.ts);
      if (m.deleted) {
        html += `<div class="chat-msg${m.own ? ' own' : ''} deleted">
          <div class="msg-meta"><span class="msg-author">${escapeHtml(m.own ? t('social.you') : m.from)}</span><span class="msg-time">${escapeHtml(time)}</span></div>
          <div class="msg-bubble"><em>${escapeHtml(t('social.messageDeleted'))}</em></div>
        </div>`;
      } else {
        const text = escapeHtml(m.text || '').replace(/\n/g, '<br>');
        const delBtn = m.own && m.id ? `<button class="msg-delete" type="button" data-msg-delete="${m.id}" title="${escapeHtml(t('social.deleteMessage'))}">${ICONS.trash}</button>` : '';
        const mention = !m.own && messageMentionsMe(m.text) ? ' mention' : '';
        let addBtn = '';
        if (!m.own && m.to == null && state.social.active && state.social.active.type === 'global') {
          const isFriend = !!friendByName(m.from);
          const isOutgoing = (state.social.outgoing || []).some((r) => r.username === m.from);
          if (!isFriend && !isOutgoing) {
            addBtn = `<button class="msg-add" type="button" data-chat-add="${escapeHtml(m.from)}" title="${escapeHtml(t('social.addFriendTooltip', { name: m.from }))}">${ICONS.plus}</button>`;
          }
        }
        html += `<div class="chat-msg${m.own ? ' own' : ''}${mention}">
          <div class="msg-meta"><span class="msg-author${m.own ? '' : ' clickable'}"${m.own ? '' : ` data-mention="${escapeHtml(m.from)}"`}>${escapeHtml(m.own ? t('social.you') : m.from)}</span><span class="msg-time">${escapeHtml(time)}</span>${addBtn}${delBtn}</div>
          <div class="msg-bubble">${text}</div>
        </div>`;
      }
    }
    box.innerHTML = html;
    if (scrollToBottom || wasNearBottom) box.scrollTop = box.scrollHeight;
  }

  function updateComposerState() {
    const s = state.social;
    const root = $('#social-app');
    if (!root) return;
    const input = $('#social-message-input', root);
    const btn = $('#social-send-btn', root);
    const busy = !!s.sendBusy;
    if (input) input.disabled = busy;
    if (btn) btn.disabled = busy;
    const errEl = $('#social-chat-error', root);
    if (errEl) errEl.classList.add('hidden');
  }

  function openConversation(type, name) {
    const s = state.social;
    if (type === 'dm' && !friendByName(name)) {
      toast(t('social.errors.not_friends'), 'error');
      return;
    }
    s.active = { type: type === 'dm' ? 'dm' : 'global', name: type === 'dm' ? name : null };
    const key = activeChatKey();
    const chat = ensureChat(key);
    chat.loaded = false;
    chat.messages = [];
    chat.lastId = 0;
    chat.error = null;
    chat.readSent = 0;
    s.sendError = null;
    updateSocialUI();
    loadActiveChat(true);
    const input = $('#social-message-input');
    if (input) { try { input.focus(); } catch { /* ignore */ } }
  }

  async function loadActiveChat(reset) {
    const s = state.social;
    if (!s.loggedIn || !s.active) return;
    const key = activeChatKey();
    const chat = ensureChat(key);
    if (chat.loading) return;
    const activeType = s.active.type;
    const activeName = s.active.name;
    const withName = activeType === 'dm' ? activeName : null;
    const after = reset ? 0 : chat.lastId;
    chat.loading = true;
    let res = null;
    try { res = await window.lagon.socialMessages({ with: withName, after, limit: 100 }); } catch (err) { res = { ok: false, error: { code: 'ipc_error', message: cleanError(err) } }; }
    chat.loading = false;
    if (res && res.ok) {
      const msgs = Array.isArray(res.messages) ? res.messages : [];
      if (reset) {
        chat.messages = msgs;
        chat.lastId = msgs.length ? msgs[msgs.length - 1].id : 0;
      } else {
        const seen = new Set(chat.messages.map((m) => m.id));
        for (const m of msgs) {
          if (!seen.has(m.id)) chat.messages.push(m);
          if (m.id > chat.lastId) chat.lastId = m.id;
        }
      }
      chat.loaded = true;
      chat.error = null;
      if (key === activeChatKey()) {
        updateChatHeader();
        renderChatMessages(reset);
        updateComposerState();
        if (chat.lastId > 0) markReadForActive(chat.lastId);
      }
      updateNavBadges();
    } else {
      chat.error = socialErrText(res && res.error);
      if (key === activeChatKey()) {
        renderChatMessages(false);
      }
      const code = res && res.error && res.error.code;
      if (code === 'unauthorized') syncSocial();
      else if (code === 'not_friends') syncSocial();
    }
  }

  function pollActiveChat() {
    const s = state.social;
    if (!s.loggedIn || state.page !== 'social' || !s.active) return;
    const chat = ensureChat(activeChatKey());
    if (chat.loading) return;
    if (!chat.loaded) loadActiveChat(true);
    else loadActiveChat(false);
  }

  function markReadForActive(id) {
    const s = state.social;
    if (!s.loggedIn || !s.active || !(id > 0)) return;
    const key = activeChatKey();
    const chat = ensureChat(key);
    if (id <= (chat.readSent || 0)) return;
    chat.readSent = id;
    const withName = s.active.type === 'dm' ? s.active.name : null;
    if (key === 'global') s.unread.global = 0;
    else if (s.unread && s.unread.dms && withName) s.unread.dms[withName] = 0;
    updateNavBadges();
    if (state.page === 'social') updateFriendsUI();
    window.lagon.socialRead({ with: withName, id }).catch(() => {});
  }

  async function sendSocialMessage() {
    const s = state.social;
    const root = $('#social-app');
    if (!root || !s.active || s.sendBusy) return;
    const input = $('#social-message-input', root);
    const text = (input && input.value || '').trim();
    if (!text) return;
    if (s.active.type === 'dm' && !friendByName(s.active.name)) {
      toast(t('social.errors.not_friends'), 'error');
      return;
    }
    const key = activeChatKey();
    const type = s.active.type;
    const name = s.active.name;
    s.sendBusy = true;
    updateComposerState();
    let res = null;
    try {
      res = await window.lagon.socialSend({ with: type === 'dm' ? name : null, text });
    } catch (err) {
      res = { ok: false, error: { code: 'ipc_error', message: cleanError(err) } };
    }
    s.sendBusy = false;
    if (res && res.ok && res.message) {
      const chat = ensureChat(key);
      const msg = res.message;
      if (!chat.messages.some((m) => m.id === msg.id)) chat.messages.push(msg);
      chat.lastId = Math.max(chat.lastId, msg.id);
      chat.loaded = true;
      chat.error = null;
      if (key === activeChatKey()) {
        const curInput = $('#social-message-input', root);
        if (curInput) curInput.value = '';
        renderChatMessages(true);
      }
      updateComposerState();
      updateNavBadges();
      const curInput = $('#social-message-input', root);
      if (curInput) curInput.focus();
    } else {
      const errMsg = socialErrText(res && res.error);
      if (key === activeChatKey()) {
        const errEl = $('#social-chat-error', root);
        if (errEl) { errEl.textContent = errMsg; errEl.classList.remove('hidden'); }
      } else {
        toast(errMsg, 'error');
      }
      if (res && res.error && (res.error.code === 'not_friends' || res.error.code === 'unauthorized')) syncSocial();
      updateComposerState();
      if (key === activeChatKey()) {
        const errEl = $('#social-chat-error', root);
        if (errEl) { errEl.textContent = errMsg; errEl.classList.remove('hidden'); }
      }
    }
  }

  async function deleteSocialMessage(id) {
    const s = state.social;
    let res = null;
    try { res = await window.lagon.socialDelete(id); } catch (err) { res = { ok: false, error: { code: 'ipc_error', message: cleanError(err) } }; }
    if (!res || !res.ok) {
      toast(socialErrText(res && res.error), 'error');
      return;
    }
    for (const chat of Object.values(s.chats || {})) {
      const msg = (chat.messages || []).find((m) => m.id === id);
      if (msg) { msg.deleted = true; msg.text = ''; }
    }
    renderChatMessages(false);
  }

  // ------------------------------------------------------------ Settings test/info
  async function socialTestServer(url) {
    try {
      const res = await window.lagon.socialInfo({ testUrl: url });
      return res || { ok: false, error: { code: 'network_error', message: t('errors.unknown') } };
    } catch (err) {
      return { ok: false, error: { code: 'network_error', message: cleanError(err) } };
    }
  }

  async function initSocial() {
    const s = state.social;
    if (s.initStarted) return;
    s.initStarted = true;
    try {
      const info = await window.lagon.socialInfo();
      if (info && info.ok && info.info) s.info = info.info;
    } catch { /* ignore */ }
    updateAccountWidget();
    updateNavBadges();
    await syncSocial();
    setInterval(() => {
      if (state.social.loggedIn || state.social.pendingAccount) syncSocial();
    }, 3000);
    setInterval(() => {
      if (state.social.loggedIn && state.page === 'social') pollActiveChat();
    }, 1500);
    window.addEventListener('focus', () => {
      if (state.social.loggedIn || state.social.pendingAccount) {
        syncSocial();
        if (state.page === 'social') pollActiveChat();
      }
    });
  }

  // ------------------------------------------------------------------------
  // Start
  // ------------------------------------------------------------------------
  async function init() {
    initVisualFx();
    $$('[data-ico]').forEach((el) => { el.innerHTML = ICONS[el.dataset.ico] || ''; });
    initTitlebar();
    initNav();
    window.lagon.onTaskProgress(onTaskProgress);
    initUpdates();
    window.lagon.onGameState(onGameState);
    window.lagon.onGameLog(onGameLog);
    window.lagon.onMsDone(onMsDone);
    const helpBtn = $('#side-help');
    if (helpBtn) helpBtn.addEventListener('click', () => toggleHelp());
    const cmdBtn = $('#side-cmd');
    if (cmdBtn) cmdBtn.addEventListener('click', () => togglePalette());
    const accBtn = $('#side-account');
    if (accBtn) accBtn.addEventListener('click', () => go('social'));
    const mainScroll = $('#main');
    const scrollTopBtn = $('#scroll-top');
    if (mainScroll && scrollTopBtn) {
      mainScroll.addEventListener('scroll', () => {
        scrollTopBtn.classList.toggle('hidden', mainScroll.scrollTop < 260);
      }, { passive: true });
      scrollTopBtn.addEventListener('click', () => {
        mainScroll.scrollTo({ top: 0, behavior: state.visualQuality === 'off' ? 'auto' : 'smooth' });
      });
    }
    document.addEventListener('keydown', (e) => {
      const onb = $('#onboarding');
      if (onb && !onb.classList.contains('hidden')) {
        if (e.key === 'Enter') {
          const b = $('#continue-btn');
          if (b) { e.preventDefault(); b.click(); }
          return;
        }
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
          const cards = $$('.lang-card');
          if (cards.length) {
            const cur = Math.max(0, cards.findIndex((c) => c.classList.contains('selected')));
            const cols = 3;
            const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? cols : -cols;
            const wrapDelta = Math.abs(delta) === 1 ? delta : delta;
            let next = (cur + wrapDelta + cards.length) % cards.length;
            if (Math.abs(delta) === cols) next = ((cur % cols) + Math.floor(cur / cols) * cols + delta + cards.length) % cards.length;
            e.preventDefault();
            cards[next].click();
          }
          return;
        }
      }
      if (state.palette.open) {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); closePalette(); return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); setPaletteActive(state.palette.active + 1); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); setPaletteActive(state.palette.active - 1); return; }
        if (e.key === 'Enter') { e.preventDefault(); runPaletteAction(state.palette.active); return; }
        if (e.key === 'Escape') { e.preventDefault(); closePalette(); return; }
        if (e.key === 'Tab') { e.preventDefault(); return; }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const shellEl = $('#shell');
        if (shellEl && !shellEl.classList.contains('hidden')) togglePalette();
        return;
      }
      if (e.key === 'Escape') {
        if (state.helpOpen) { e.preventDefault(); toggleHelp(false); return; }
        if (state.confirm) { e.preventDefault(); closeConfirm(false); return; }
        if (state.ms.open) { e.preventDefault(); cancelMsLogin(); return; }
        if (state.playMenuOpen) { e.preventDefault(); state.playMenuOpen = false; renderPage('play'); return; }
        const ae = document.activeElement;
        if (ae && ae.id && ['mods-filter', 'mods-query', 'packs-query', 'wiz-query', 'wiz-cf-input'].includes(ae.id) && ae.value) {
          ae.value = '';
          ae.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
      }
      if (e.key === 'Enter' && state.confirm) { e.preventDefault(); closeConfirm(true); return; }
      if (e.key === 'Enter' && state.helpOpen) { e.preventDefault(); toggleHelp(false); return; }
      if (e.key === 'F1') { e.preventDefault(); toggleHelp(); return; }
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      if (e.key === '/' || e.key === '?') { e.preventDefault(); toggleHelp(); return; }
      if (e.key === ',') { e.preventDefault(); const sh = $('#shell'); if (sh && !sh.classList.contains('hidden')) go('settings'); return; }
      const navMap = { '1': 'play', '2': 'social', '3': 'skin', '4': 'versions', '5': 'settings', '6': 'extras' };
      if (navMap[e.key]) {
        e.preventDefault();
        const sh = $('#shell');
        if (sh && !sh.classList.contains('hidden')) go(navMap[e.key]);
        return;
      }
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (!focusSearchField()) toast(t('palette.notOnPage'), 'info');
      }
    });

    state.config = await window.lagon.getConfig();
    applyVisualQuality(state.config && state.config.visualQuality);
    state.appInfo = await window.lagon.getAppInfo();
    state.systemInfo = await window.lagon.getSystemInfo();
    state.pathsInfo = await window.lagon.getPathsInfo();
    try {
      const urls = await window.lagon.getAssetUrls();
      if (urls) {
        const iconSrc = urls.iconData || urls.icon;
        const logoSrc = urls.logoData || urls.logo;
        const tbIcon = $('#tb-icon');
        if (tbIcon && iconSrc) tbIcon.src = iconSrc;
        $$('[data-asset="logo"]').forEach((img) => { if (logoSrc) img.src = logoSrc; });
      }
    } catch { /* inline dev mode */ }
    try {
      const gs = await window.lagon.getGameState();
      if (gs && gs.playedVersions && state.config) state.config.playedVersions = gs.playedVersions;
      if (gs && gs.running) {
        state.game.running = true;
        state.game.launching = false;
        state.game.pid = gs.pid;
        state.game.startedAt = gs.startedAt;
      } else if (gs && gs.launching) {
        state.game.launching = true;
      }
    } catch { /* ignore */ }

    const version = 'v' + ((state.appInfo && state.appInfo.version) || '0.1.0');
    $('#onb-version').textContent = version;
    $('#side-version').textContent = version;

    const saved = state.config && state.config.language;
    if (LANGS.includes(saved)) {
      state.lang = saved;
      state.installed = state.config.installed || {};
      state.selected = state.config.selectedVersion || null;
      $('#onboarding').classList.add('hidden');
      enterShell();
    } else {
      state.lang = 'de';
      $('#onboarding').classList.remove('hidden');
      applyStaticText();
      initOnboarding();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
