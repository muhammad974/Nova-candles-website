/* NOVA Candles: welcome offer popup (10% off with NOVA10).
   Shown every time the home page opens. The code is remembered so checkout fills it in. */
(function () {
  var CODE = "NOVA10";
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  var css = document.createElement("style");
  css.textContent =
    ".np-ov{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:16px;background:rgba(40,24,22,.55);backdrop-filter:blur(3px);opacity:0;transition:opacity .35s}" +
    ".np-ov.on{opacity:1}" +
    ".np{position:relative;display:grid;grid-template-columns:.9fr 1.1fr;width:min(760px,100%);max-height:94vh;overflow:auto;background:var(--white,#fffdfb);border-radius:26px;box-shadow:0 30px 80px rgba(60,30,25,.35);transform:translateY(24px) scale(.97);transition:transform .4s cubic-bezier(.2,.8,.2,1);font-family:var(--sans,'Poppins',sans-serif);color:var(--ink,#3b2f2f)}" +
    ".np-ov.on .np{transform:none}" +
    ".np-img{background:#f6e4e1 center 40%/cover no-repeat;min-height:100%;position:relative}" +
    ".np-img:after{content:'';position:absolute;inset:0;background:linear-gradient(160deg,rgba(255,255,255,0) 40%,rgba(59,47,47,.28))}" +
    ".np-badge{position:absolute;left:16px;bottom:16px;z-index:1;background:#fff;color:var(--ink,#3b2f2f);border-radius:50%;width:84px;height:84px;display:grid;place-items:center;text-align:center;font-family:var(--serif,'Cormorant Garamond',serif);font-weight:700;font-size:1.9rem;line-height:.9;box-shadow:0 10px 24px rgba(0,0,0,.2)}" +
    ".np-badge small{display:block;font-family:var(--sans,sans-serif);font-size:.6rem;font-weight:600;letter-spacing:.14em;margin-top:2px}" +
    ".np-body{padding:38px 34px 30px;display:flex;flex-direction:column;gap:12px;justify-content:center}" +
    ".np-lab{font-size:.7rem;font-weight:600;letter-spacing:.22em;color:var(--rose,#d9a5a0)}" +
    ".np h2{margin:0;font-family:var(--serif,'Cormorant Garamond',serif);font-size:2.35rem;line-height:1.05;font-weight:600}" +
    ".np p{margin:0;font-size:.92rem;line-height:1.6;color:var(--soft,#7a6a66)}" +
    ".np-code{display:flex;align-items:center;justify-content:space-between;gap:10px;border:2px dashed var(--rose,#d9a5a0);background:var(--blush,#f6e4e1);border-radius:14px;padding:10px 12px 10px 18px;margin-top:4px}" +
    ".np-code b{font-size:1.35rem;letter-spacing:.18em;font-weight:600}" +
    ".np-copy{border:0;background:var(--ink,#3b2f2f);color:#fff;border-radius:10px;padding:9px 16px;font:600 .78rem var(--sans,sans-serif);cursor:pointer;transition:background .2s}" +
    ".np-copy:hover{background:#5a4646}" +
    ".np-go{display:block;text-align:center;text-decoration:none;border:0;cursor:pointer;background:var(--ink,#3b2f2f);color:#fff;border-radius:40px;padding:14px 22px;font:600 .85rem var(--sans,sans-serif);letter-spacing:.08em;transition:transform .2s,box-shadow .2s}" +
    ".np-go:hover{transform:translateY(-2px);box-shadow:0 10px 22px rgba(59,47,47,.28)}" +
    ".np-no{border:0;background:none;color:var(--soft,#7a6a66);font:500 .8rem var(--sans,sans-serif);cursor:pointer;text-decoration:underline;padding:4px;align-self:center}" +
    ".np-x{position:absolute;top:12px;right:12px;z-index:2;width:38px;height:38px;border:0;border-radius:50%;background:rgba(255,255,255,.92);color:var(--ink,#3b2f2f);font-size:1.4rem;line-height:1;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.15)}" +
    ".np-fine{font-size:.7rem!important;opacity:.8;text-align:center}" +
    "@media(max-width:640px){.np{grid-template-columns:1fr}.np-img{min-height:210px;height:210px;background-position:center 42%}.np-badge{width:64px;height:64px;font-size:1.45rem;left:14px;bottom:-24px;top:auto}.np-body{padding:34px 22px 22px}.np h2{font-size:2rem}}" +
    "@media(max-width:640px) and (max-height:660px){.np-img{min-height:130px;height:130px}.np-body{padding:30px 20px 16px;gap:9px}.np h2{font-size:1.7rem}.np p{font-size:.84rem;line-height:1.5}.np-go{padding:12px 20px}}" +
    ".np:focus{outline:none}" +
    "@media(prefers-reduced-motion:reduce){.np-ov,.np{transition:none}}";

  function build() {
    if (document.querySelector(".np-ov")) return;
    document.head.appendChild(css);
    var ov = document.createElement("div");
    ov.className = "np-ov";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "10% off your first order");
    ov.innerHTML =
      '<div class="np">' +
      '<button class="np-x" type="button" aria-label="Close">×</button>' +
      '<div class="np-img" style="background-image:url(images/promo-strawberry-ice-latte.webp)"><div class="np-badge"><span>10%<small>OFF</small></span></div></div>' +
      '<div class="np-body">' +
      '<span class="np-lab">WELCOME GIFT</span>' +
      '<h2>Get 10% off your first order</h2>' +
      '<p>Thank you for visiting NOVA Candles. Use this code at checkout on any candle, bouquet or gift set.</p>' +
      '<div class="np-code"><b>' + CODE + '</b><button class="np-copy" type="button">Copy code</button></div>' +
      '<a class="np-go" href="allcandles.html">SHOP NOW</a>' +
      '<button class="np-no" type="button">No thanks</button>' +
      '</div></div>';
    document.body.appendChild(ov);
    var prevOv = document.body.style.overflow; document.body.style.overflow = "hidden";
    var prev = document.activeElement;
    requestAnimationFrame(function () { ov.classList.add("on"); });

    function save() { ls.set("nova_coupon", CODE); }
    function close() {
      ov.classList.remove("on");
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOv;
      setTimeout(function () { ov.remove(); if (prev && prev.focus) try { prev.focus(); } catch (e) {} }, 350);
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);

    ov.addEventListener("click", function (e) {
      if (e.target === ov || e.target.closest(".np-x") || e.target.closest(".np-no")) close();
    });
    var copy = ov.querySelector(".np-copy");
    copy.addEventListener("click", function () {
      save();
      var done = function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy code"; }, 2000); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(CODE).then(done, done);
      else { var t = document.createElement("textarea"); t.value = CODE; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (e) {} t.remove(); done(); }
    });
    ov.querySelector(".np-go").addEventListener("click", function (e) {
      save();
      if (/allcandles\.html$/.test(location.pathname)) { e.preventDefault(); close(); }
    });
    var box = ov.querySelector(".np"); box.setAttribute("tabindex", "-1"); box.focus({ preventScroll: true });
  }

  if (document.body) build(); else document.addEventListener("DOMContentLoaded", build);
})();
