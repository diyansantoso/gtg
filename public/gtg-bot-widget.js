/*
 * Widget chat melayang GTG COMPUTER (fase 1, aturan + menu).
 *
 * Cara pasang di website (gtg.my.id / WordPress lokal):
 * <script src="https://it.gtg.my.id/gtg-bot-widget.js"
 *         data-api="https://it.gtg.my.id/api/bot/chat"
 *         data-lang="id" defer></script>
 *
 * data-lang: "id" untuk halaman Indonesia, "en" untuk Inggris.
 * Widget hanya menampilkan chat; bot dan database berjalan di server.
 *
 * Desain: panel modern navy-teal, tombol menu berbentuk chip ringkas
 * mengikuti lebar label, tombol Menu Utama selalu tampil, indikator
 * mengetik, progres langkah booking/cek status, nyaman di desktop dan
 * HP (safe-area, target sentuh 44px, input 16px agar iOS tidak zoom).
 */
(function () {
  var script = document.currentScript;
  var api = (script && script.getAttribute("data-api")) || "/api/bot/chat";
  var lang = (script && script.getAttribute("data-lang")) === "en" ? "en" : "id";
  var state = null;
  var opened = false;
  var greeted = false;
  var sending = false;

  /*
   * Tracker traffic real-time gtg.my.id (dashboard menu Traffic
   * di it.gtg.my.id). Menempel di file widget ini supaya website
   * tidak perlu diubah/dipush ulang.
   *
   * Privasi: id pengunjung/sesi acak disimpan di storage browser
   * sendiri (bukan cookie pihak ketiga) dan di-hash di server;
   * yang dikirim hanya path halaman (tanpa query), host referrer,
   * ukuran layar, dan jenis event. Tanpa nama, nomor WA, atau isi
   * pesan. IP/browser/OS dibaca server dari header request dan
   * hanya tampil di dashboard admin.
   * Hormati Do Not Track. Semua kegagalan diabaikan diam-diam
   * agar chat bot tidak pernah terganggu.
   */
  var trackWhatsapp = function () {};
  (function initTraffic() {
    try {
      if (window.__gtgTrafficLoaded) return;
      var host = window.location.hostname;
      var allowedHost =
        host === "gtg.my.id" || host === "www.gtg.my.id" ||
        host === "localhost" || host === "127.0.0.1" ||
        host === "gtglocal.local";
      if (!allowedHost) return;
      if (navigator.doNotTrack === "1" || window.doNotTrack === "1") return;
      window.__gtgTrafficLoaded = true;

      var collectUrl =
        (script && script.getAttribute("data-traffic-api")) ||
        api.replace(/\/api\/bot\/chat\/?$/, "/api/traffic/collect");

      function randomId() {
        try {
          if (window.crypto && crypto.randomUUID) {
            return crypto.randomUUID().replace(/-/g, "");
          }
        } catch (e) { /* lanjut cara cadangan */ }
        return (
          Date.now().toString(36) +
          Math.random().toString(36).slice(2, 14) +
          Math.random().toString(36).slice(2, 14)
        );
      }
      function storedId(storage, key) {
        try {
          var v = storage.getItem(key);
          if (!v || !/^[A-Za-z0-9_-]{16,80}$/.test(v)) {
            v = randomId();
            storage.setItem(key, v);
          }
          return v;
        } catch (e) {
          return randomId();
        }
      }
      var visitorId = storedId(window.localStorage, "gtg-traffic-visitor");
      var sessionId = storedId(window.sessionStorage, "gtg-traffic-session");

      var referrerHost = "";
      try {
        if (document.referrer) {
          var refHost = new URL(document.referrer).hostname;
          if (refHost && refHost !== host) referrerHost = refHost;
        }
      } catch (e) { referrerHost = ""; }

      function payload(event) {
        return JSON.stringify({
          event: event,
          visitorId: visitorId,
          sessionId: sessionId,
          path: window.location.pathname || "/",
          referrerHost: referrerHost,
          screenWidth: Math.round(window.screen ? window.screen.width : 0),
          screenHeight: Math.round(window.screen ? window.screen.height : 0),
        });
      }
      function send(event, useBeacon) {
        try {
          var body = payload(event);
          if (useBeacon && navigator.sendBeacon) {
            // text/plain agar tidak memicu preflight CORS;
            // server tetap mem-parsing JSON dari isi body.
            navigator.sendBeacon(
              collectUrl,
              new Blob([body], { type: "text/plain" })
            );
            return;
          }
          fetch(collectUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: body,
            keepalive: true,
            credentials: "omit",
          }).catch(function () { /* abaikan */ });
        } catch (e) { /* abaikan */ }
      }

      // Pageview sekali per muat halaman (guard anti dobel).
      if (!window.__gtgTrafficPageview) {
        window.__gtgTrafficPageview = true;
        send("pageview", false);
      }

      // Heartbeat ~25 detik selama tab terlihat; dashboard
      // menghitung online dari event 60 detik terakhir.
      setInterval(function () {
        if (document.visibilityState === "visible") send("heartbeat", false);
      }, 25000);
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible") send("heartbeat", false);
      });
      window.addEventListener("pagehide", function () {
        send("heartbeat", true);
      });

      // Klik link WhatsApp di halaman (tombol Chat Kami, footer,
      // dll). Tombol WA di dalam panel bot dicatat lewat
      // trackWhatsapp() karena bukan elemen link.
      var lastWaAt = 0;
      trackWhatsapp = function () {
        var now = Date.now();
        if (now - lastWaAt < 2000) return; // anti dobel klik
        lastWaAt = now;
        send("whatsapp_click", false);
      };
      document.addEventListener("click", function (e) {
        try {
          var el = e.target;
          var link = el && el.closest ? el.closest("a[href]") : null;
          if (!link) return;
          var url = new URL(link.href, window.location.href);
          if (
            url.hostname === "wa.me" ||
            url.hostname === "api.whatsapp.com"
          ) {
            trackWhatsapp();
          }
        } catch (err) { /* abaikan */ }
      }, true);
    } catch (e) { /* tracker tidak boleh merusak widget */ }
  })();

  var L = {
    id: {
      open: "Chat Kami",
      subtitle: "Asisten layanan • balas otomatis",
      placeholder: "Ketik pesan, atau menu untuk kembali...",
      send: "Kirim",
      close: "Tutup chat",
      whatsapp: "Chat WhatsApp",
      bookingStep: "Booking langkah",
      statusStep: "Cek status langkah",
      of: "dari",
      error: "Koneksi bermasalah. Silakan chat WhatsApp 0857-3812-7969.",
    },
    en: {
      open: "Chat with us",
      subtitle: "Service assistant • auto-reply",
      placeholder: "Type a message, or menu to go back...",
      send: "Send",
      close: "Close chat",
      whatsapp: "Chat on WhatsApp",
      bookingStep: "Booking step",
      statusStep: "Status check step",
      of: "of",
      error: "Connection problem. Please chat on WhatsApp 0857-3812-7969.",
    },
  }[lang];

  var style = document.createElement("style");
  style.textContent =
    "#gtg-bot-btn{position:fixed;right:calc(16px + env(safe-area-inset-right));bottom:calc(16px + env(safe-area-inset-bottom));z-index:99998;min-height:54px;padding:0 22px;border:0;border-radius:999px;background:linear-gradient(135deg,#0b2a4a,#0e7490);color:#fff;font:600 15px system-ui,-apple-system,sans-serif;box-shadow:0 12px 32px rgba(11,42,74,.35);cursor:pointer;display:inline-flex;align-items:center;gap:9px;transition:transform .18s ease,box-shadow .18s ease}" +
    "#gtg-bot-btn:hover{transform:translateY(-2px);box-shadow:0 16px 38px rgba(11,42,74,.4)}" +
    "#gtg-bot-btn:focus-visible,#gtg-bot-close:focus-visible,#gtg-bot-quick button:focus-visible,#gtg-bot-actions button:focus-visible,#gtg-bot-send:focus-visible{outline:3px solid #2dd4bf;outline-offset:2px}" +
    "#gtg-bot-panel{position:fixed;right:calc(16px + env(safe-area-inset-right));bottom:calc(84px + env(safe-area-inset-bottom));z-index:99999;width:min(392px,calc(100vw - 24px));height:min(600px,calc(100dvh - 108px));display:none;flex-direction:column;background:#f8fafc;color:#0f172a;border:1px solid rgba(15,23,42,.08);border-radius:24px;overflow:hidden;box-shadow:0 28px 70px rgba(2,20,40,.35);font-family:system-ui,-apple-system,sans-serif}" +
    "#gtg-bot-panel.open{display:flex;animation:gtg-bot-in .22s ease}" +
    "@keyframes gtg-bot-in{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}" +
    "#gtg-bot-head{background:linear-gradient(135deg,#0b2a4a 0%,#0e5a74 55%,#0e7490 100%);color:#fff;padding:16px;display:flex;align-items:center;gap:12px}" +
    "#gtg-bot-avatar{width:44px;height:44px;flex:0 0 44px;border-radius:50%;background:rgba(255,255,255,.14);border:1.5px solid rgba(45,212,191,.75);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;letter-spacing:.4px;position:relative}" +
    "#gtg-bot-avatar::after{content:'';position:absolute;right:0;bottom:1px;width:11px;height:11px;border-radius:50%;background:#22c55e;border:2px solid #0b3a56}" +
    "#gtg-bot-head-text{flex:1;min-width:0}" +
    "#gtg-bot-head b{display:block;font-size:16px;line-height:1.25}" +
    "#gtg-bot-head span{display:block;font-size:12.5px;opacity:.88;margin-top:2px}" +
    "#gtg-bot-progress{display:none;margin-top:9px}" +
    "#gtg-bot-progress.show{display:block}" +
    "#gtg-bot-progress-label{font-size:11.5px;font-weight:600;opacity:.92;margin-bottom:5px}" +
    "#gtg-bot-progress-track{height:5px;border-radius:999px;background:rgba(255,255,255,.25);overflow:hidden}" +
    "#gtg-bot-progress-bar{height:100%;width:0;border-radius:999px;background:#2dd4bf;transition:width .3s ease}" +
    "#gtg-bot-close{background:rgba(255,255,255,.12);border:0;color:#fff;font-size:20px;line-height:1;cursor:pointer;min-width:44px;min-height:44px;border-radius:50%}" +
    "#gtg-bot-msgs{flex:1;overflow-y:auto;padding:16px 14px;background:radial-gradient(420px 220px at 110% -40px,rgba(45,212,191,.16),transparent 65%),#eef4f7;display:flex;flex-direction:column;gap:10px;scroll-behavior:smooth}" +
    ".gtg-row{display:flex;align-items:flex-end;gap:8px}" +
    ".gtg-row.me{justify-content:flex-end}" +
    ".gtg-mini{width:28px;height:28px;flex:0 0 28px;border-radius:50%;background:linear-gradient(135deg,#0b2a4a,#0e7490);color:#fff;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:800}" +
    ".gtg-msg{max-width:84%;padding:11px 14px;border-radius:18px;white-space:pre-line;line-height:1.5;font-size:15px;box-shadow:0 2px 10px rgba(15,23,42,.07);animation:gtg-msg-in .18s ease}" +
    "@keyframes gtg-msg-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}" +
    ".gtg-msg.bot{background:#fff;align-self:flex-start;border-bottom-left-radius:6px}" +
    ".gtg-msg.me{background:linear-gradient(135deg,#0e7490,#0b2a4a);color:#fff;align-self:flex-end;border-bottom-right-radius:6px}" +
    ".gtg-typing{display:inline-flex;gap:5px;align-items:center;padding:14px}" +
    ".gtg-typing i{width:7px;height:7px;border-radius:50%;background:#0e7490;opacity:.35;animation:gtg-blink 1s infinite}" +
    ".gtg-typing i:nth-child(2){animation-delay:.18s}.gtg-typing i:nth-child(3){animation-delay:.36s}" +
    "@keyframes gtg-blink{0%,100%{opacity:.3;transform:translateY(0)}50%{opacity:1;transform:translateY(-3px)}}" +
    "#gtg-bot-quick{display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px 2px;background:#fff;border-top:1px solid #e2e8f0;max-height:176px;overflow-y:auto;scrollbar-width:thin}" +
    "#gtg-bot-actions{display:flex;gap:6px;padding:8px 12px 10px;background:#fff}" +
    "#gtg-bot-actions:empty{display:none}" +
    "#gtg-bot-actions button{flex:1;min-height:44px;padding:7px 14px;border-radius:999px;font:700 13.5px/1.3 system-ui,sans-serif;cursor:pointer;border:1.5px solid transparent;transition:background .15s ease,transform .1s ease}" +
    "#gtg-bot-actions button:active{transform:scale(.98)}" +
    "#gtg-bot-actions button.gtg-utama{background:#0b2a4a;color:#fff}" +
    "#gtg-bot-actions button.gtg-utama:hover{background:#123a63}" +
    "#gtg-bot-actions button.gtg-wa{background:#22c55e;color:#fff}" +
    "#gtg-bot-actions button.gtg-wa:hover{background:#16a34a}" +
    "#gtg-bot-actions button:disabled{opacity:.55;cursor:default;transform:none}" +
    "#gtg-bot-quick:empty{display:none}" +
    "#gtg-bot-quick button{min-height:44px;max-width:100%;padding:7px 14px;border:1.5px solid #99d5e0;border-radius:999px;background:#ecfeff;color:#0b4a5e;font:600 13.5px/1.3 system-ui,sans-serif;text-align:center;overflow-wrap:break-word;cursor:pointer;transition:background .15s ease,border-color .15s ease,transform .1s ease}" +
    "#gtg-bot-quick button:hover{background:#cffafe;border-color:#5fb8c9}" +
    "#gtg-bot-quick button:active{transform:scale(.98)}" +
    "#gtg-bot-quick button:disabled{opacity:.55;cursor:default;transform:none}" +
    "#gtg-bot-quick button.gtg-utama{flex:1 1 100%;background:#0b2a4a;border-color:#0b2a4a;color:#fff}" +
    "#gtg-bot-quick button.gtg-utama:hover{background:#123a63}" +
    "#gtg-bot-quick button.gtg-wa{flex:1 1 100%;background:#22c55e;border-color:#22c55e;color:#fff}" +
    "#gtg-bot-quick button.gtg-wa:hover{background:#16a34a}" +
    "#gtg-bot-form{display:flex;gap:9px;align-items:center;padding:11px 12px calc(11px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #e2e8f0}" +
    "#gtg-bot-input{flex:1;min-width:0;min-height:48px;padding:11px 16px;border:1.5px solid #cbd5e1;border-radius:999px;font-size:16px;font-family:inherit;background:#f8fafc;color:inherit}" +
    "#gtg-bot-input:focus{outline:none;border-color:#0e7490;background:#fff;box-shadow:0 0 0 3px rgba(14,116,144,.16)}" +
    "#gtg-bot-send{flex:0 0 48px;width:48px;height:48px;border:0;border-radius:50%;background:linear-gradient(135deg,#0e7490,#0b2a4a);color:#fff;font-size:19px;font-weight:700;cursor:pointer;box-shadow:0 6px 18px rgba(11,42,74,.3)}" +
    "#gtg-bot-send:disabled{opacity:.55;cursor:default}" +
    "@media (max-width:640px){#gtg-bot-panel{right:12px;left:12px;width:auto;bottom:calc(12px + env(safe-area-inset-bottom));height:min(680px,calc(100dvh - 24px));border-radius:22px}#gtg-bot-btn{right:calc(14px + env(safe-area-inset-right))}.gtg-msg{max-width:88%}}" +
    "@media (prefers-color-scheme:dark){#gtg-bot-panel{background:#0f172a;color:#e2e8f0;border-color:rgba(148,163,184,.2)}#gtg-bot-msgs{background:radial-gradient(420px 220px at 110% -40px,rgba(45,212,191,.12),transparent 65%),#020617}.gtg-msg.bot{background:#1e293b}#gtg-bot-quick,#gtg-bot-actions,#gtg-bot-form{background:#0f172a;border-top-color:#1e293b}#gtg-bot-quick button{background:#083344;border-color:#155e75;color:#a5f3fc}#gtg-bot-quick button:hover{background:#0b4356}#gtg-bot-quick button.gtg-utama{background:#0e7490;border-color:#0e7490;color:#fff}#gtg-bot-input{background:#1e293b;color:#e2e8f0;border-color:#334155}#gtg-bot-input:focus{background:#1e293b}}" +
    "@media (prefers-reduced-motion:reduce){#gtg-bot-panel.open,.gtg-msg{animation:none}#gtg-bot-msgs{scroll-behavior:auto}#gtg-bot-btn,#gtg-bot-quick button,#gtg-bot-actions button,#gtg-bot-progress-bar{transition:none}.gtg-typing i{animation:none;opacity:.7}}";
  document.head.appendChild(style);

  var btn = document.createElement("button");
  btn.id = "gtg-bot-btn";
  btn.type = "button";
  btn.innerHTML = '<span aria-hidden="true">&#128172;</span><span></span>';
  btn.lastChild.textContent = L.open;
  btn.setAttribute("aria-label", L.open);
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "gtg-bot-panel");

  var panel = document.createElement("section");
  panel.id = "gtg-bot-panel";
  panel.setAttribute("aria-label", "GTG COMPUTER chat");
  panel.innerHTML =
    '<div id="gtg-bot-head"><div id="gtg-bot-avatar" aria-hidden="true">GTG</div>' +
    '<div id="gtg-bot-head-text"><b>GTG COMPUTER</b><span></span>' +
    '<div id="gtg-bot-progress"><div id="gtg-bot-progress-label"></div>' +
    '<div id="gtg-bot-progress-track"><div id="gtg-bot-progress-bar"></div></div></div></div>' +
    '<button id="gtg-bot-close" type="button">&times;</button></div>' +
    '<div id="gtg-bot-msgs" role="log" aria-live="polite"></div>' +
    '<div id="gtg-bot-quick"></div><div id="gtg-bot-actions"></div>' +
    '<form id="gtg-bot-form"><input id="gtg-bot-input" autocomplete="off">' +
    '<button id="gtg-bot-send" type="submit" aria-label="' + L.send + '">&#8593;</button></form>';
  panel.querySelector("#gtg-bot-head span").textContent = L.subtitle;
  panel.querySelector("#gtg-bot-close").setAttribute("aria-label", L.close);

  document.body.appendChild(btn);
  document.body.appendChild(panel);

  var msgs = panel.querySelector("#gtg-bot-msgs");
  var quick = panel.querySelector("#gtg-bot-quick");
  var actions = panel.querySelector("#gtg-bot-actions");
  var form = panel.querySelector("#gtg-bot-form");
  var input = panel.querySelector("#gtg-bot-input");
  var sendBtn = panel.querySelector("#gtg-bot-send");
  var progress = panel.querySelector("#gtg-bot-progress");
  var progressLabel = panel.querySelector("#gtg-bot-progress-label");
  var progressBar = panel.querySelector("#gtg-bot-progress-bar");
  input.placeholder = L.placeholder;
  input.setAttribute("aria-label", L.placeholder);

  function scrollDown() {
    msgs.scrollTop = msgs.scrollHeight;
  }

  function addMsg(text, who) {
    var row = document.createElement("div");
    row.className = "gtg-row " + who;
    if (who === "bot") {
      var mini = document.createElement("div");
      mini.className = "gtg-mini";
      mini.setAttribute("aria-hidden", "true");
      mini.textContent = "GTG";
      row.appendChild(mini);
    }
    var div = document.createElement("div");
    div.className = "gtg-msg " + who;
    div.textContent = text;
    row.appendChild(div);
    msgs.appendChild(row);
    scrollDown();
    return row;
  }

  var typingRow = null;
  function showTyping(show) {
    if (show && !typingRow) {
      typingRow = addMsg("", "bot");
      typingRow.querySelector(".gtg-msg").className = "gtg-msg bot gtg-typing";
      typingRow.querySelector(".gtg-msg").innerHTML = "<i></i><i></i><i></i>";
      scrollDown();
    } else if (!show && typingRow) {
      typingRow.remove();
      typingRow = null;
    }
  }

  // Progres langkah supaya pelanggan tahu alurnya sampai mana.
  function updateProgress() {
    var steps = {
      booking_name: [L.bookingStep, 1, 6],
      booking_whatsapp: [L.bookingStep, 2, 6],
      booking_service: [L.bookingStep, 3, 6],
      booking_need: [L.bookingStep, 4, 6],
      booking_area: [L.bookingStep, 5, 6],
      booking_confirm: [L.bookingStep, 6, 6],
      status_code: [L.statusStep, 1, 2],
      status_pin: [L.statusStep, 2, 2],
    };
    var info = state && steps[state.step];
    if (!info) {
      progress.className = "";
      return;
    }
    progress.className = "show";
    progressLabel.textContent =
      info[0] + " " + info[1] + " " + L.of + " " + info[2];
    progressBar.style.width = Math.round((info[1] / info[2]) * 100) + "%";
  }

  function setBusy(busy) {
    sending = busy;
    sendBtn.disabled = busy;
    var buttons = panel.querySelectorAll("#gtg-bot-quick button,#gtg-bot-actions button");
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = busy;
  }

  function setQuick(replies, whatsappUrl) {
    quick.innerHTML = "";
    actions.innerHTML = "";
    var hasWhatsapp = false;
    (replies || []).forEach(function (r) {
      var b = document.createElement("button");
      b.type = "button";
      if (r.action === "whatsapp") {
        // Langsung buka WhatsApp, tanpa balasan chat dan tanpa
        // mengirim aksi ke server.
        hasWhatsapp = true;
        b.className = "gtg-wa";
        b.textContent = L.whatsapp;
        b.addEventListener("click", function () {
          trackWhatsapp();
          window.open(
            whatsappUrl || "https://wa.me/6285738127969",
            "_blank",
            "noopener"
          );
        });
        actions.appendChild(b);
      } else if (r.action === "menu") {
        b.className = "gtg-utama";
        b.textContent = "\u2302 " + r.label;
        b.addEventListener("click", function () {
          if (sending) return;
          addMsg(r.label, "me");
          send("", r.action);
        });
        actions.appendChild(b);
      } else {
        b.textContent = r.label;
        b.addEventListener("click", function () {
          if (sending) return;
          addMsg(r.label, "me");
          send("", r.action);
        });
        quick.appendChild(b);
      }
    });
    if (whatsappUrl && !hasWhatsapp) {
      var a = document.createElement("button");
      a.type = "button";
      a.className = "gtg-wa";
      a.textContent = L.whatsapp;
      a.addEventListener("click", function () {
        trackWhatsapp();
        window.open(whatsappUrl, "_blank", "noopener");
      });
      actions.appendChild(a);
    }
    scrollDown();
  }

  function send(message, action) {
    setBusy(true);
    showTyping(true);
    fetch(api, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: message,
        action: action || "",
        lang: lang,
        state: state,
        pageUrl: window.location.href,
      }),
    })
      .then(function (res) {
        return res.json();
      })
      .then(function (data) {
        showTyping(false);
        state = data.state || state;
        addMsg(data.text || "...", "bot");
        setQuick(data.quickReplies, data.whatsappUrl);
        updateProgress();
      })
      .catch(function () {
        showTyping(false);
        addMsg(L.error, "bot");
        setQuick(
          [{ label: lang === "en" ? "Main Menu" : "Menu Utama", action: "menu" }],
          "https://wa.me/6285738127969"
        );
        updateProgress();
      })
      .then(function () {
        setBusy(false);
      });
  }

  function setOpen(next) {
    opened = next;
    panel.classList.toggle("open", opened);
    btn.setAttribute("aria-expanded", opened ? "true" : "false");
    if (opened && !greeted) {
      greeted = true;
      send("", "menu");
    }
    if (opened) {
      scrollDown();
      // Di HP jangan paksa keyboard terbuka; pelanggan pilih menu dulu.
      if (window.innerWidth > 640) input.focus();
    }
  }

  btn.addEventListener("click", function () {
    setOpen(!opened);
  });
  panel.querySelector("#gtg-bot-close").addEventListener("click", function () {
    setOpen(false);
    btn.focus();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && opened) setOpen(false);
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text || sending) return;
    input.value = "";
    addMsg(text, "me");
    send(text, "");
  });
})();
