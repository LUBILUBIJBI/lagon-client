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
  const copyBtn = document.getElementById('con-copy');
  const filterInput = document.getElementById('con-filter');
  const MAX_LINES = 4000;
  let count = 0;
  let lang = 'de';
  let lastState = null;

  const I18N = {
    de: {
      autoScroll: 'Auto-Scroll', clear: 'Leeren', ready: 'Bereit',
      filterPh: 'Logs filtern…', copy: 'Kopieren', copied: 'Kopiert!',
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
      filterPh: 'Filter logs…', copy: 'Copy', copied: 'Copied!',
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
      filterPh: '筛选日志…', copy: '复制', copied: '已复制！',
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
    },
    es: {
      autoScroll: "Desplazamiento automático", clear: "Borrar", ready: "Listo",
      filterPh: "Filtrar registros…", copy: "Copiar", copied: "¡Copiado!",
      empty: "Aún no hay registros: inicia el juego para llenar la consola.",
      hint: "Se muestran los registros de la sesión actual (máx. 4000 líneas)",
      lines: (n) => n + (n === 1 ? " linea" : " lineas"),
      status: {
        idle: () => "Listo",
        launching: (s) => "Empezando el juego..." + (s.version ? ' · ' + s.version : ''),
        running: (s) => "juego corriendo" + ' · PID ' + (s.pid || '?') + (s.version ? ' · ' + s.version : ''),
        stopped: () => "Juego detenido",
        ended: () => "Juego salido",
        cancelled: () => "Lanzamiento cancelado",
        early: () => "El juego salió inmediatamente",
        error: () => "error de lanzamiento"
      }
    },
    fr: {
      autoScroll: "Défilement automatique", clear: "Effacer", ready: "Prêt",
      filterPh: "Filtrer les journaux…", copy: "Copier", copied: "Copié!",
      empty: "Pas encore de journaux – démarrez le jeu pour remplir la console.",
      hint: "Les journaux sont affichés pour la session en cours (max. 4 000 lignes)",
      lines: (n) => n + (n === 1 ? " ligne" : " lignes"),
      status: {
        idle: () => "Prêt",
        launching: (s) => "Début du jeu…" + (s.version ? ' · ' + s.version : ''),
        running: (s) => "Jeu en cours" + ' · PID ' + (s.pid || '?') + (s.version ? ' · ' + s.version : ''),
        stopped: () => "Jeu arrêté",
        ended: () => "Jeu terminé",
        cancelled: () => "Lancement annulé",
        early: () => "Le jeu s'est arrêté immédiatement",
        error: () => "Erreur de lancement"
      }
    },
    pt: {
      autoScroll: "Rolagem automática", clear: "Limpar", ready: "Pronto",
      filterPh: "Filtrar registros…", copy: "Copiar", copied: "Copiado!",
      empty: "Ainda não há registros – inicie o jogo para preencher o console.",
      hint: "Os logs são mostrados para a sessão atual (máx. 4.000 linhas)",
      lines: (n) => n + (n === 1 ? " linha" : " linhas"),
      status: {
        idle: () => "Pronto",
        launching: (s) => "Começando o jogo…" + (s.version ? ' · ' + s.version : ''),
        running: (s) => "Jogo em execução" + ' · PID ' + (s.pid || '?') + (s.version ? ' · ' + s.version : ''),
        stopped: () => "Jogo parado",
        ended: () => "Jogo encerrado",
        cancelled: () => "Lançamento cancelado",
        early: () => "O jogo foi encerrado imediatamente",
        error: () => "Erro de inicialização"
      }
    },
    ru: {
      autoScroll: "Автопрокрутка", clear: "Очистить", ready: "Готово",
      filterPh: "Фильтровать журналы…", copy: "Копировать", copied: "Скопировано!",
      empty: "Логов пока нет – запустите игру, чтобы консоль заполнилась.",
      hint: "Журналы отображаются для текущей сессии (макс. 4000 строк).",
      lines: (n) => n + (n === 1 ? " линия" : " линии"),
      status: {
        idle: () => "Готово",
        launching: (s) => "Начинаем игру…" + (s.version ? ' · ' + s.version : ''),
        running: (s) => "Игра запущена" + ' · PID ' + (s.pid || '?') + (s.version ? ' · ' + s.version : ''),
        stopped: () => "Игра остановлена",
        ended: () => "Игра завершена",
        cancelled: () => "Запуск отменен",
        early: () => "Игра вышла сразу",
        error: () => "Ошибка запуска"
      }
    },
    ja: {
      autoScroll: "自動スクロール", clear: "クリア", ready: "準備完了",
      filterPh: "ログをフィルタリング…", copy: "コピー", copied: "コピーしました！",
      empty: "ログはまだありません – ゲームを開始してコンソールに表示されます。",
      hint: "現在のセッションのログが表示されます (最大 4000 行)",
      lines: (n) => n + (n === 1 ? " ライン" : " 行"),
      status: {
        idle: () => "準備完了",
        launching: (s) => "ゲームを開始中…" + (s.version ? ' · ' + s.version : ''),
        running: (s) => "ゲームの実行中" + ' · PID ' + (s.pid || '?') + (s.version ? ' · ' + s.version : ''),
        stopped: () => "ゲームが停止しました",
        ended: () => "ゲームが終了しました",
        cancelled: () => "打ち上げ中止",
        early: () => "ゲームはすぐに終了しました",
        error: () => "起動エラー"
      }
    },
    ko: {
      autoScroll: "자동 스크롤", clear: "지우기", ready: "준비",
      filterPh: "로그 필터링…", copy: "복사", copied: "복사되었습니다!",
      empty: "아직 로그가 없습니다. 게임을 시작하여 콘솔을 채우세요.",
      hint: "현재 세션에 대한 로그가 표시됩니다(최대 4000줄).",
      lines: (n) => n + (n === 1 ? " 라인" : " 라인"),
      status: {
        idle: () => "준비",
        launching: (s) => "게임 시작 중…" + (s.version ? ' · ' + s.version : ''),
        running: (s) => "게임 실행 중" + ' · PID ' + (s.pid || '?') + (s.version ? ' · ' + s.version : ''),
        stopped: () => "게임이 중지됨",
        ended: () => "게임 종료됨",
        cancelled: () => "출시가 취소됨",
        early: () => "게임이 즉시 종료되었습니다.",
        error: () => "실행 오류"
      }
    }
  };

  function dict() {
    return I18N[lang] || I18N.en;
  }

  function applyLanguage(next) {
    if (next) lang = I18N[next] ? next : 'en';
    const d = dict();
    document.documentElement.lang = ({ de: 'de-DE', en: 'en-US', zh: 'zh-CN', es: 'es-ES', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', ja: 'ja-JP', ko: 'ko-KR' })[lang] || lang;
    if (autoLabel) autoLabel.textContent = d.autoScroll;
    if (clearBtn) clearBtn.textContent = d.clear;
    if (copyBtn) copyBtn.textContent = d.copy;
    if (filterInput) filterInput.placeholder = d.filterPh;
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

  function visibleCount() {
    let n = 0;
    for (const el of logsEl.children) if (!el.classList.contains('filtered')) n++;
    return n;
  }

  function updateCount() {
    if (!countEl) return;
    const q = filterInput ? filterInput.value.trim() : '';
    if (q) countEl.textContent = dict().lines(visibleCount()) + ' / ' + dict().lines(count);
    else countEl.textContent = dict().lines(count);
  }

  function applyFilter() {
    const q = filterInput ? filterInput.value.trim().toLowerCase() : '';
    for (const el of logsEl.children) {
      const hay = el.dataset.search || '';
      el.classList.toggle('filtered', !!q && !hay.includes(q));
    }
    updateCount();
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
    div.dataset.search = entry.line.toLowerCase();
    if (filterInput && filterInput.value.trim()) {
      div.classList.toggle('filtered', !div.dataset.search.includes(filterInput.value.trim().toLowerCase()));
    }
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
    if (filterInput) filterInput.addEventListener('input', applyFilter);
    if (copyBtn) copyBtn.addEventListener('click', () => {
      const lines = Array.from(logsEl.children)
        .filter((el) => !el.classList.contains('filtered'))
        .map((el) => el.textContent.replace(/\s+/g, ' ').trim())
        .join('\n');
      if (!lines) return;
      const done = () => {
        const d = dict();
        copyBtn.textContent = d.copied;
        setTimeout(() => { copyBtn.textContent = dict().copy; }, 1400);
      };
      if (api.copy) api.copy(lines).then(done).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(lines).then(done).catch(() => {});
    });
    const loadLogs = () => api.getLogs().then((list) => {
      reset();
      (list || []).forEach(addLine);
      applyFilter();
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
