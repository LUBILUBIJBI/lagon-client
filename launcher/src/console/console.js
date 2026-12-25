'use strict';

(function () {
  const logsEl = document.getElementById('con-logs');
  const bodyEl = document.getElementById('con-body');
  const emptyEl = document.getElementById('con-empty');
  const statusEl = document.getElementById('con-status');
  const countEl = document.getElementById('con-count');
  const autoEl = document.getElementById('con-autoscroll');
  const clearBtn = document.getElementById('con-clear');
  const MAX_LINES = 4000;
  let count = 0;

  function classify(entry) {
    const kind = (entry && entry.kind) || 'game';
    if (kind === 'launcher') return 'launcher';
    if (kind === 'phase') return 'phase';
    const line = String((entry && entry.line) || '');
    if (/\b(ERROR|FATAL|Exception|Error:|Caused by:)\b/.test(line)) return 'err';
    if (/\b(WARN|WARNING)\b/.test(line)) return 'warn';
    return '';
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
    countEl.textContent = count + ' Zeile' + (count === 1 ? '' : 'n');
    if (autoEl && autoEl.checked) {
      bodyEl.scrollTop = bodyEl.scrollHeight;
    }
  }

  function setStatus(state) {
    if (!state) return;
    if (state.running) statusEl.textContent = 'Spiel läuft · PID ' + (state.pid || '?') + (state.version ? ' · ' + state.version : '');
    else if (state.launching) statusEl.textContent = 'Spiel wird gestartet…' + (state.version ? ' · ' + state.version : '');
    else statusEl.textContent = state.label || 'Bereit';
  }

  function reset() {
    logsEl.innerHTML = '';
    count = 0;
    countEl.textContent = '0 Zeilen';
    if (emptyEl) emptyEl.style.display = '';
  }

  if (window.lagonConsole) {
    window.lagonConsole.onLog(addLine);
    window.lagonConsole.onCleared(reset);
    window.lagonConsole.onState(setStatus);
    window.lagonConsole.getLogs().then((list) => {
      reset();
      (list || []).forEach(addLine);
    }).catch(() => {});
    clearBtn.addEventListener('click', () => {
      window.lagonConsole.clear().then(reset).catch(() => {});
    });
  }
})();
