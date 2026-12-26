'use strict';

(function () {
  const logsEl = document.getElementById('con-logs');
  const bodyEl = document.getElementById('con-body');
  const emptyEl = document.getElementById('con-empty');
  const statusEl = document.getElementById('con-status');
  const countEl = document.getElementById('con-count');
  const hintEl = document.getElementById('con-hint');
  const autoLabel = document.getElementById('con-auto-label');
  const autoEl = document.getElementById('con-autoscroll');
  const clearBtn = document.getElementById('con-clear');
  const MAX_LINES = 4000;
  let count = 0;
  let lang = 'de';
  let lastState = null;

  const I18N = {
    de: {
      autoScroll: 'Auto-Scroll', clear: 'Leeren', ready: 'Bereit',
      empty: 'Noch keine Logs – starte das Spiel, um die Konsole zu füllen.',
      hint: 'Logs werden für die aktuelle Sitzung angezeigt (max. 4000 Zeilen)',
      lines: (n) => n + (n === 1 ? ' Zeile' : ' Zeilen'),
      status: {
        idle: () => 'Bereit',
        launching: (s) => 'Spiel wird gestartet…' + (s.version ? ' · ' + s.version : ''),
        running: (s) => 'Spiel läuft · PID ' + (s.pid || '?') + (s.version ? ' · ' + s.version : ''),
        stopped: () => 'Spiel gestoppt',
        ended: () => 'Spiel beendet',
        cancelled: () => 'Start abgebrochen',
        early: () => 'Spiel sofort beendet',
        error: () => 'Fehler beim Start'
      }
    },
    en: {
      autoScroll: 'Auto-Scroll', clear: 'Clear', ready: 'Ready',
      empty: 'No logs yet – start the game to fill the console.',
      hint: 'Logs are shown for the current session (max. 4000 lines)',
      lines: (n) => n + (n === 1 ? ' line' : ' lines'),
      status: {
        idle: () => 'Ready',
        launching: (s) => 'Starting game…' + (s.version ? ' · ' + s.version : ''),
        running: (s) => 'Game running · PID ' + (s.pid || '?') + (s.version ? ' · ' + s.version : ''),
        stopped: () => 'Game stopped',
        ended: () => 'Game exited',
        cancelled: () => 'Launch cancelled',
        early: () => 'Game exited immediately',
        error: () => 'Launch error'
      }
    },
    zh: {
      autoScroll: '自动滚动', clear: '清空', ready: '就绪',
      empty: '还没有日志 – 启动游戏以填充控制台。',
      hint: '日志仅显示当前会话（最多 4000 行）',
      lines: (n) => n + ' 行',
      status: {
        idle: () => '就绪',
        launching: (s) => '正在启动游戏…' + (s.version ? ' · ' + s.version : ''),
        running: (s) => '游戏运行中 · PID ' + (s.pid || '?') + (s.version ? ' · ' + s.version : ''),
        stopped: () => '游戏已停止',
        ended: () => '游戏已退出',
        cancelled: () => '启动已取消',
        early: () => '游戏立即退出',
        error: () => '启动错误'
      }
    }
  };

  function dict() {
    return I18N[lang] || I18N.de;
  }

  function applyLanguage(next) {
    if (next && I18N[next]) lang = next;
    const d = dict();
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
    if (autoLabel) autoLabel.textContent = d.autoScroll;
    if (clearBtn) clearBtn.textContent = d.clear;
    if (!count) {
      if (emptyEl) emptyEl.textContent = d.empty;
    }
    if (hintEl) hintEl.textContent = d.hint;
    if (countEl) countEl.textContent = d.lines(count);
    renderStatus();
  }

  function renderStatus() {
    const d = dict();
    const s = lastState || { phase: 'idle' };
    const fn = (d.status && d.status[s.phase]) || d.status.idle;
    statusEl.textContent = fn(s || {});
  }

  function classify(entry) {
    const kind = (entry && entry.kind) || 'game';
    if (kind === 'launcher') return 'launcher';
    if (kind === 'phase') return 'phase';
    const line = String((entry && entry.line) || '');
    if (/\b(ERROR|FATAL|Exception|Error:|Caused by:)\b/.test(line)) return 'err';
    if (/\b(WARN|WARNING)\b/.test(line)) return 'warn';
    return '';
  }

  function updateCount() {
    if (countEl) countEl.textContent = dict().lines(count);
  }

  function addLine(entry) {
    if (!entry || typeof entry.line !== 'string') return;
    if (emptyEl) emptyEl.style.display = 'none';
    const div = document.createElement('div');
    div.className = 'con-line ' + classify(entry);
    const ts = document.createElement('span');
    ts.className = 'ts';
    const d = new Date(entry.t || Date.now());
    ts.textContent = d.toLocaleTimeString('de-DE', { hour12: false });
    const txt = document.createElement('span');
    txt.textContent = entry.line;
    div.appendChild(ts);
    div.appendChild(txt);
    logsEl.appendChild(div);
    count += 1;
    while (logsEl.childElementCount > MAX_LINES) {
      logsEl.removeChild(logsEl.firstElementChild);
      count -= 1;
    }
    updateCount();
    if (autoEl && autoEl.checked) {
      bodyEl.scrollTop = bodyEl.scrollHeight;
    }
  }

  function setStatus(state) {
    if (!state) return;
    lastState = state;
    renderStatus();
  }

  function reset() {
    logsEl.innerHTML = '';
    count = 0;
    updateCount();
    if (emptyEl) {
      emptyEl.style.display = '';
      emptyEl.textContent = dict().empty;
    }
  }

  const api = window.lagonConsole;
  if (api) {
    api.onLog(addLine);
    api.onCleared(reset);
    api.onState(setStatus);
    if (api.onLang) api.onLang((next) => applyLanguage(next));
    clearBtn.addEventListener('click', () => {
      api.clear().then(reset).catch(() => {});
    });
    const loadLogs = () => api.getLogs().then((list) => {
      reset();
      (list || []).forEach(addLine);
    }).catch(() => {});
    if (api.getLang) {
      api.getLang().then((next) => {
        applyLanguage(next);
        return loadLogs();
      }).catch(() => { applyLanguage('de'); loadLogs(); });
    } else {
      applyLanguage('de');
      loadLogs();
    }
  } else {
    applyLanguage('de');
  }
})();
