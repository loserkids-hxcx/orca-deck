(function () {
  "use strict";

  const qs = new URLSearchParams(window.location.search);
  const ADDRESS = qs.get("address") || "127.0.0.1";
  const PORT = qs.get("port") || "3906";
  const ACTIONID = qs.get("actionid") || "";
  const KEY = qs.get("key") || "";
  const UUID = qs.get("uuid") || "com.loserkids.deck.orca";
  const IS_MAC = /Mac/i.test(navigator.platform || navigator.userAgent || "");

  let ws = null;
  let form = null;
  let settings = {};
  let statusHandler = null;
  let fillHook = null;
  let statusTimer = null;
  const storageKey = `orca-pi:${UUID}:${ACTIONID || KEY || "default"}`;

  // ---- language: one for the whole plugin (prefs.lang), applied to every panel ----
  // Texts: Portuguese in the HTML, English in data-en / data-en-placeholder / data-en-title.
  const LANG_KEY = "orca-pi:lang";
  const qsLang = qs.get("language") || "";
  let lang = (() => {
    try { const c = localStorage.getItem(LANG_KEY); if (c === "pt" || c === "en") return c; } catch { /* ignore */ }
    return !qsLang || /^pt/i.test(qsLang) ? "pt" : "en";
  })();
  let langPref = "";
  const langHooks = [];
  const L = (pt, en) => (lang === "en" ? en : pt);

  function swap(el, key, attr) {
    const ptKey = `pt${key}`;
    const enKey = `en${key}`;
    if (el.dataset[enKey] === undefined) return;
    const get = () => (attr ? el.getAttribute(attr) || "" : el.innerHTML);
    const set = (v) => (attr ? el.setAttribute(attr, v) : (el.innerHTML = v));
    if (el.dataset[ptKey] === undefined) el.dataset[ptKey] = get();
    set(lang === "en" ? el.dataset[enKey] : el.dataset[ptKey]);
  }

  function applyLang() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-en]").forEach((el) => swap(el, "", null));
    document.querySelectorAll("[data-en-placeholder]").forEach((el) => swap(el, "Placeholder", "placeholder"));
    document.querySelectorAll("[data-en-title]").forEach((el) => swap(el, "Title", "title"));
    const sel = document.getElementById("orca-lang");
    if (sel) {
      sel.options[0].textContent = L("Automático (idioma do Ulanzi Studio)", "Automatic (Ulanzi Studio language)");
      sel.previousElementSibling.textContent = L("Idioma do Orca Deck", "Orca Deck language");
    }
    renderBadge();
    if (pluginDown) showPluginDown(true);
    if (lastStatus) renderConnection(lastStatus);
    for (const fn of langHooks) { try { fn(lang); } catch { /* ignore */ } }
  }

  function setLang(next) {
    if (next !== "pt" && next !== "en") return;
    try { localStorage.setItem(LANG_KEY, next); } catch { /* ignore */ }
    if (next === lang) return;
    lang = next;
    applyLang();
  }

  /** Global language selector, added to the first card of every panel (not a per-key setting). */
  function addLangSelector() {
    const card = document.querySelector(".pi-wrap .card");
    if (!card || document.getElementById("orca-lang")) return;
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = '<label for="orca-lang"></label><select id="orca-lang"><option value="auto"></option><option value="pt">Português</option><option value="en">English</option></select>';
    card.appendChild(row);
    const sel = row.querySelector("select");
    sel.value = langPref || "auto";
    sel.addEventListener("change", () => call("setPrefs", { lang: sel.value }));
  }

  function syncLang(st) {
    if (!st) return;
    const sel = document.getElementById("orca-lang");
    if (st.prefs && st.prefs.lang) {
      langPref = st.prefs.lang;
      if (sel && document.activeElement !== sel) sel.value = langPref;
    }
    if (st.lang) setLang(st.lang);
  }

  function send(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
      return true;
    }
    return false;
  }

  function loadBridge() {
    return new Promise((resolve) => {
      const old = document.getElementById("orca-bridge-script");
      if (old) old.remove();
      const s = document.createElement("script");
      s.id = "orca-bridge-script";
      s.src = `../libs/bridge-port.js?t=${Date.now()}`;
      s.onload = () => resolve(window.__ORCA_DECK_BRIDGE__ || null);
      s.onerror = () => resolve(window.__ORCA_DECK_BRIDGE__ || null);
      document.head.appendChild(s);
    });
  }

  async function bridge() {
    return window.__ORCA_DECK_BRIDGE__ || (await loadBridge());
  }

  // The panel talks to the plugin's own service. When that service is not running, nothing can be
  // read or saved: say so instead of silently showing default values.
  let pluginDown = false;
  let failedPolls = 0;
  function showPluginDown(down) {
    pluginDown = down;
    let box = document.getElementById("plugin-down");
    if (!down) { if (box) box.remove(); return; }
    if (!box) {
      const card = document.querySelector(".pi-wrap .card");
      if (!card) return;
      box = document.createElement("div");
      box.id = "plugin-down";
      box.className = "status-box";
      card.insertBefore(box, card.children[1] || null);
    }
    box.innerHTML = '<span class="badge err">' + L("PLUGIN PARADO", "PLUGIN STOPPED") + "</span>" +
      L("O serviço do plugin não está respondendo, então nada é lido nem salvo aqui. Feche o Ulanzi Studio (ícone da bandeja › Sair) e abra de novo.",
        "The plugin service is not responding, so nothing is read or saved here. Quit Ulanzi Studio (tray icon › Exit) and open it again.");
  }
  const pollFailed = () => { if (++failedPolls >= 2 && !pluginDown) showPluginDown(true); return null; };
  const pollOk = () => { failedPolls = 0; if (pluginDown) showPluginDown(false); };

  async function pollStatus() {
    const info = await loadBridge();
    if (!info || !info.port) return pollFailed();
    try {
      const res = await fetch(`http://127.0.0.1:${info.port}/health?actionid=${encodeURIComponent(ACTIONID)}&token=${encodeURIComponent(info.token)}&t=${Date.now()}`);
      if (!res.ok) return pollFailed();
      const payload = await res.json();
      pollOk();
      syncLang(payload);
      renderConnection(payload);
      if (statusHandler) statusHandler(payload);
      return payload;
    } catch {
      return pollFailed();
    }
  }

  /** POST /action to the plugin; returns the handler's result (or null). */
  async function call(type, extra = {}) {
    const info = await bridge();
    if (!info || !info.port) { showPluginDown(true); return null; }
    try {
      const res = await fetch(`http://127.0.0.1:${info.port}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...extra, type, actionid: ACTIONID, token: info.token }),
      });
      if (!res.ok) return null;
      pollOk();
      const data = await res.json();
      if (data && data.status) {
        syncLang(data.status);
        renderConnection(data.status);
        if (statusHandler) statusHandler(data.status);
      }
      return data ? data.result : null;
    } catch {
      showPluginDown(true);
      return null;
    }
  }

  let lastStatus = null;
  let connState = "connecting";
  function renderBadge() {
    const badge = document.getElementById("conn-status");
    if (!badge) return;
    const html = {
      connecting: L("Conectando…", "Connecting…"),
      open: '<span class="badge ok">' + L("CONECTADO", "CONNECTED") + '</span>Ulanzi Studio',
      error: '<span class="badge err">' + L("ERRO", "ERROR") + '</span>' + L("Sem conexão com o Studio", "No connection to Studio"),
      closed: '<span class="badge warn">' + L("DESCONECTADO", "DISCONNECTED") + '</span>' + L("Reconectando…", "Reconnecting…"),
    };
    badge.innerHTML = html[connState] || "";
    const orca = document.getElementById("orca-status");
    if (orca && !lastStatus) orca.textContent = L("Verificando Orca…", "Checking Orca…");
  }

  function renderConnection(st) {
    if (st && st.orca) lastStatus = st;
    const el = document.getElementById("orca-status");
    if (!el || !st || !st.orca) return;
    if (st.orca.online || st.orca.usageOnline) {
      el.innerHTML = '<span class="badge ok">ORCA ONLINE</span>' + L("Conectado ao runtime local", "Connected to the local runtime");
    } else {
      el.innerHTML = '<span class="badge warn">ORCA OFFLINE</span>' + L("Abra o Orca neste computador", "Open Orca on this computer");
    }
  }

  function getFormValues(root) {
    const out = {};
    if (!root) return out;
    root.querySelectorAll("[name]").forEach((el) => {
      if (el.type === "checkbox") out[el.name] = el.checked;
      else if (el.type === "number") out[el.name] = el.value === "" ? "" : Number(el.value);
      else out[el.name] = el.value;
    });
    return out;
  }

  function setFormValues(values, root) {
    if (!root) return;
    root.querySelectorAll("[name]").forEach((el) => {
      if (!Object.prototype.hasOwnProperty.call(values, el.name)) return;
      const v = values[el.name];
      if (el.type === "checkbox") el.checked = v !== false && v !== "false";
      else el.value = v == null ? "" : String(v);
    });
    if (fillHook) fillHook(values);
  }

  function saveSettings() {
    if (!form) return;
    settings = Object.assign({}, settings, getFormValues(form));
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* ignore */ }
    send({ cmd: "setSettings", uuid: UUID, actionid: ACTIONID, key: KEY, settings });
  }

  let debounce = null;
  function saveDebounced() {
    clearTimeout(debounce);
    debounce = setTimeout(saveSettings, 250);
  }

  function connect() {
    try {
      const cached = JSON.parse(localStorage.getItem(storageKey) || "{}");
      if (cached && typeof cached === "object") {
        settings = Object.assign({}, cached, settings);
        setFormValues(settings, form);
      }
    } catch { /* ignore */ }

    ws = new WebSocket(`ws://${ADDRESS}:${PORT}`);
    ws.onopen = () => {
      connState = "open";
      renderBadge();
      send({ code: 0, cmd: "connected", uuid: UUID, actionid: ACTIONID, key: KEY });
      send({ cmd: "getSettings", uuid: UUID, actionid: ACTIONID, key: KEY });
      pollStatus();
      clearInterval(statusTimer);
      statusTimer = setInterval(pollStatus, 1500);
    };
    ws.onerror = () => {
      connState = "error";
      renderBadge();
    };
    ws.onclose = () => {
      clearInterval(statusTimer);
      connState = "closed";
      renderBadge();
      setTimeout(connect, 1500);
    };
    ws.onmessage = (evt) => {
      let msg;
      try { msg = JSON.parse(evt.data); } catch { return; }
      if (!msg || typeof msg !== "object") return;
      if (msg.cmd === "add" && msg.param && typeof msg.param === "object") {
        settings = Object.assign({}, msg.param);
        setFormValues(settings, form);
        send({ cmd: "getSettings", uuid: UUID, actionid: ACTIONID, key: KEY });
      } else if ((msg.cmd === "paramfromapp" && msg.param) || (msg.cmd === "didReceiveSettings" && msg.settings)) {
        settings = Object.assign({}, settings, msg.param || msg.settings);
        setFormValues(settings, form);
      } else if (msg.cmd === "sendToPropertyInspector" && msg.payload?.type === "status" && statusHandler) {
        statusHandler(msg.payload);
      }
    };
  }

  /** KeyboardEvent -> "Ctrl+Shift+K" (Windows) or "Cmd+Shift+K" (macOS). */
  function formatCapturedKey(e) {
    if (["Control", "Shift", "Alt", "Meta", "OS"].includes(e.key)) return null;
    const parts = [];
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");
    if (e.metaKey) parts.push(IS_MAC ? "Cmd" : "Win");
    const named = {
      Enter: "Enter", Backspace: "Backspace", Tab: "Tab", Escape: "Esc", " ": "Space",
      PageUp: "PageUp", PageDown: "PageDown", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right",
      Home: "Home", End: "End", Insert: "Insert", Delete: "Delete",
    };
    const codeMap = {
      Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]",
      Backslash: "\\", Semicolon: ";", Comma: ",", Period: ".", Slash: "/",
    };
    let main = named[e.key];
    if (!main && (e.key === "Dead" || e.key === "Unidentified" || e.altKey || e.ctrlKey || e.metaKey)) {
      main = codeMap[e.code] || (/^Key([A-Z])$/.exec(e.code) || [])[1] || (/^Digit(\d)$/.exec(e.code) || [])[1];
    }
    if (!main) {
      if (/^F\d{1,2}$/i.test(e.key)) main = e.key.toUpperCase();
      else if (e.key.length === 1) main = e.key.toUpperCase();
      else main = e.key;
    }
    parts.push(main);
    return parts.join("+");
  }

  function bindCapture(el) {
    if (!el) return;
    el.readOnly = true;
    el.style.cursor = "pointer";
    el.title = L("Clique e pressione a combinação", "Click and press the key combination");
    let previous = el.value;
    el.addEventListener("focus", () => {
      previous = el.value;
      el.placeholder = L("Pressione as teclas…", "Press the keys…");
      el.classList.add("capturing");
    });
    el.addEventListener("blur", () => {
      el.classList.remove("capturing");
      if (!el.value && previous) el.value = previous;
    });
    el.addEventListener("keydown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape" && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        el.value = previous;
        el.blur();
        return;
      }
      const combo = formatCapturedKey(e);
      if (!combo) return;
      el.value = combo;
      previous = combo;
      saveSettings();
      el.blur();
    });
  }

  window.OrcaPI = {
    IS_MAC,
    init({ onStatus, onFormFilled } = {}) {
      statusHandler = onStatus || null;
      fillHook = onFormFilled || null;
      addLangSelector();
      applyLang();
      form = document.getElementById("pi-form");
      if (form) {
        form.addEventListener("input", saveDebounced);
        form.addEventListener("change", saveSettings);
      }
      connect();
    },
    call,
    L,
    lang: () => lang,
    /** fn(lang) runs now and whenever the plugin language changes (rebuild dynamic texts). */
    onLang(fn) { langHooks.push(fn); try { fn(lang); } catch { /* ignore */ } },
    save: saveSettings,
    settings: () => Object.assign({}, settings),
    bindCapture,
    formatCapturedKey,
  };
})();
