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

  async function pollStatus() {
    const info = await loadBridge();
    if (!info || !info.port) return null;
    try {
      const res = await fetch(`http://127.0.0.1:${info.port}/health?actionid=${encodeURIComponent(ACTIONID)}&token=${encodeURIComponent(info.token)}&t=${Date.now()}`);
      if (!res.ok) return null;
      const payload = await res.json();
      renderConnection(payload);
      if (statusHandler) statusHandler(payload);
      return payload;
    } catch {
      return null;
    }
  }

  /** POST /action to the plugin; returns the handler's result (or null). */
  async function call(type, extra = {}) {
    const info = await bridge();
    if (!info || !info.port) return null;
    try {
      const res = await fetch(`http://127.0.0.1:${info.port}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...extra, type, actionid: ACTIONID, token: info.token }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.status) {
        renderConnection(data.status);
        if (statusHandler) statusHandler(data.status);
      }
      return data ? data.result : null;
    } catch {
      return null;
    }
  }

  function renderConnection(st) {
    const el = document.getElementById("orca-status");
    if (!el || !st || !st.orca) return;
    if (st.orca.online || st.orca.usageOnline) {
      el.innerHTML = '<span class="badge ok">ORCA ONLINE</span>Conectado ao runtime local';
    } else {
      el.innerHTML = '<span class="badge warn">ORCA OFFLINE</span>Abra o Orca neste computador';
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
    const badge = document.getElementById("conn-status");
    try {
      const cached = JSON.parse(localStorage.getItem(storageKey) || "{}");
      if (cached && typeof cached === "object") {
        settings = Object.assign({}, cached, settings);
        setFormValues(settings, form);
      }
    } catch { /* ignore */ }

    ws = new WebSocket(`ws://${ADDRESS}:${PORT}`);
    ws.onopen = () => {
      if (badge) badge.innerHTML = '<span class="badge ok">CONECTADO</span>Ulanzi Studio';
      send({ code: 0, cmd: "connected", uuid: UUID, actionid: ACTIONID, key: KEY });
      send({ cmd: "getSettings", uuid: UUID, actionid: ACTIONID, key: KEY });
      pollStatus();
      clearInterval(statusTimer);
      statusTimer = setInterval(pollStatus, 1500);
    };
    ws.onerror = () => {
      if (badge) badge.innerHTML = '<span class="badge err">ERRO</span>Sem conexão com o Studio';
    };
    ws.onclose = () => {
      clearInterval(statusTimer);
      if (badge) badge.innerHTML = '<span class="badge warn">DESCONECTADO</span>Reconectando…';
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
    el.title = "Clique e pressione a combinação";
    let previous = el.value;
    el.addEventListener("focus", () => {
      previous = el.value;
      el.placeholder = "Pressione as teclas…";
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
      form = document.getElementById("pi-form");
      if (form) {
        form.addEventListener("input", saveDebounced);
        form.addEventListener("change", saveSettings);
      }
      connect();
    },
    call,
    save: saveSettings,
    settings: () => Object.assign({}, settings),
    bindCapture,
    formatCapturedKey,
  };
})();
