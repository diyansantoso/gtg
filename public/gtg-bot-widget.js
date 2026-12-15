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
 */
(function () {
  var script = document.currentScript;
  var api = (script && script.getAttribute("data-api")) || "/api/bot/chat";
  var lang = (script && script.getAttribute("data-lang")) === "en" ? "en" : "id";
  var state = null;
  var opened = false;
  var greeted = false;

  var style = document.createElement("style");
  style.textContent =
    "#gtg-bot-btn{position:fixed;right:16px;bottom:16px;z-index:99998;min-height:52px;padding:0 20px;border:0;border-radius:999px;background:#0b2a4a;color:#fff;font:600 15px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25);cursor:pointer}" +
    "#gtg-bot-panel{position:fixed;right:16px;bottom:80px;z-index:99999;width:min(380px,calc(100vw - 24px));height:min(560px,calc(100dvh - 110px));display:none;flex-direction:column;background:#fff;color:#0f172a;border-radius:20px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.3);font-family:system-ui,sans-serif}" +
    "#gtg-bot-panel.open{display:flex}" +
    "#gtg-bot-head{background:linear-gradient(135deg,#0b2a4a,#0e7490);color:#fff;padding:14px 16px;display:flex;justify-content:space-between;align-items:center}" +
    "#gtg-bot-head b{font-size:16px}#gtg-bot-head span{display:block;font-size:12px;opacity:.85}" +
    "#gtg-bot-close{background:transparent;border:0;color:#fff;font-size:22px;cursor:pointer;min-width:44px;min-height:44px}" +
    "#gtg-bot-msgs{flex:1;overflow-y:auto;padding:14px;background:#f1f5f9;display:flex;flex-direction:column;gap:8px}" +
    ".gtg-msg{max-width:86%;padding:10px 12px;border-radius:16px;white-space:pre-line;line-height:1.45;font-size:15px}" +
    ".gtg-msg.bot{background:#fff;align-self:flex-start;border-bottom-left-radius:4px}" +
    ".gtg-msg.me{background:#0e7490;color:#fff;align-self:flex-end;border-bottom-right-radius:4px}" +
    "#gtg-bot-quick{display:flex;flex-wrap:wrap;gap:8px;padding:10px 12px;background:#fff}" +
    "#gtg-bot-quick button{min-height:44px;padding:8px 14px;border:1px solid #0e7490;border-radius:999px;background:#ecfeff;color:#155e75;font-weight:600;cursor:pointer}" +
    "#gtg-bot-form{display:flex;gap:8px;padding:10px 12px;background:#fff;border-top:1px solid #e2e8f0}" +
    "#gtg-bot-input{flex:1;min-height:48px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:14px;font-size:16px}" +
    "#gtg-bot-send{min-height:48px;padding:0 18px;border:0;border-radius:14px;background:#0b2a4a;color:#fff;font-weight:700;cursor:pointer}" +
    "@media (prefers-color-scheme:dark){#gtg-bot-panel{background:#0f172a;color:#e2e8f0}#gtg-bot-msgs{background:#020617}.gtg-msg.bot{background:#1e293b}#gtg-bot-quick,#gtg-bot-form{background:#0f172a}#gtg-bot-input{background:#1e293b;color:#e2e8f0;border-color:#334155}}";
  document.head.appendChild(style);

  var btn = document.createElement("button");
  btn.id = "gtg-bot-btn";
  btn.type = "button";
  btn.textContent = lang === "en" ? "Chat with us" : "Chat Kami";
  btn.setAttribute("aria-label", btn.textContent);

  var panel = document.createElement("section");
  panel.id = "gtg-bot-panel";
  panel.setAttribute("aria-label", "GTG COMPUTER chat");
  panel.innerHTML =
    '<div id="gtg-bot-head"><div><b>GTG COMPUTER</b><span>' +
    (lang === "en" ? "Service assistant" : "Asisten layanan") +
    '</span></div><button id="gtg-bot-close" type="button" aria-label="Close">&times;</button></div>' +
    '<div id="gtg-bot-msgs"></div><div id="gtg-bot-quick"></div>' +
    '<form id="gtg-bot-form"><input id="gtg-bot-input" autocomplete="off" placeholder="' +
    (lang === "en" ? "Type a message..." : "Ketik pesan...") +
    '"><button id="gtg-bot-send" type="submit">' +
    (lang === "en" ? "Send" : "Kirim") +
    "</button></form>";

  document.body.appendChild(btn);
  document.body.appendChild(panel);

  var msgs = panel.querySelector("#gtg-bot-msgs");
  var quick = panel.querySelector("#gtg-bot-quick");
  var form = panel.querySelector("#gtg-bot-form");
  var input = panel.querySelector("#gtg-bot-input");

  function addMsg(text, who) {
    var div = document.createElement("div");
    div.className = "gtg-msg " + who;
    div.textContent = text;
    msgs.appendChild(div);
    msgs.scrollTop = msgs.scrollHeight;
  }

  function setQuick(replies, whatsappUrl) {
    quick.innerHTML = "";
    (replies || []).forEach(function (r) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = r.label;
      b.addEventListener("click", function () {
        addMsg(r.label, "me");
        send("", r.action);
      });
      quick.appendChild(b);
    });
    if (whatsappUrl) {
      var a = document.createElement("button");
      a.type = "button";
      a.textContent = "WhatsApp";
      a.addEventListener("click", function () {
        window.open(whatsappUrl, "_blank", "noopener");
      });
      quick.appendChild(a);
    }
  }

  function send(message, action) {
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
        state = data.state || state;
        addMsg(data.text || "...", "bot");
        setQuick(data.quickReplies, data.whatsappUrl);
      })
      .catch(function () {
        addMsg(
          lang === "en"
            ? "Connection problem. Please chat on WhatsApp 0857-3812-7969."
            : "Koneksi bermasalah. Silakan chat WhatsApp 0857-3812-7969.",
          "bot"
        );
        setQuick([], "https://wa.me/6285738127969");
      });
  }

  btn.addEventListener("click", function () {
    opened = !opened;
    panel.classList.toggle("open", opened);
    if (opened && !greeted) {
      greeted = true;
      send("", "menu");
    }
    if (opened) input.focus();
  });
  panel.querySelector("#gtg-bot-close").addEventListener("click", function () {
    opened = false;
    panel.classList.remove("open");
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    input.value = "";
    addMsg(text, "me");
    send(text, "");
  });
})();
