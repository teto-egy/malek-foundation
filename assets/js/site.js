/* مؤسسة مالك — سكربت الموقع */
(function () {
  "use strict";

  /* ===== إعدادات سريعة (تُعدّل من هنا فقط) =====
     whatsapp : رقم واتساب المؤسسة بصيغة دولية بدون + (مثال: 201012345678). لو فاضي، أزرار الواتساب تختفي.
     email    : إيميل المؤسسة. لو فاضي، يختفي.
     facebook : لينك صفحة الفيسبوك. لو فاضي، يختفي.
  */
  var SITE = {
    whatsapp: "201113277287",
    phone: "+201113277287",
    phoneDisplay: "0111 327 7287",
    meetingUrl: "https://meet.jit.si/malek-sohag-9f3k2q7x",
    email: "",
    facebook: ""
  };
  window.MALEK_SITE = SITE;

  /* ===== الوضع الليلي/النهاري ===== */
  var root = document.documentElement;
  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    try { localStorage.setItem("malek-theme", theme); } catch (e) {}
    var btn = document.querySelector("[data-theme-toggle]");
    if (btn) {
      btn.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
      btn.setAttribute("aria-label", theme === "light" ? "الوضع الليلي" : "الوضع النهاري");
    }
  }
  var saved = null;
  try { saved = localStorage.getItem("malek-theme"); } catch (e) {}
  applyTheme(saved === "light" ? "light" : "dark");

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-theme-toggle]");
    if (t) {
      applyTheme(root.getAttribute("data-theme") === "light" ? "dark" : "light");
      return;
    }
    var open = e.target.closest("[data-drawer-open]");
    if (open) { document.querySelector("[data-drawer]").classList.add("is-open"); document.body.style.overflow = "hidden"; document.querySelectorAll("[data-drawer-open]").forEach(function(b){b.setAttribute("aria-expanded","true")}); return; }
    var close = e.target.closest("[data-drawer-close]");
    if (close) { document.querySelector("[data-drawer]").classList.remove("is-open"); document.body.style.overflow = ""; document.querySelectorAll("[data-drawer-open]").forEach(function(b){b.setAttribute("aria-expanded","false")}); return; }
    var link = e.target.closest("[data-drawer] a");
    if (link) { document.querySelector("[data-drawer]").classList.remove("is-open"); document.body.style.overflow = ""; document.querySelectorAll("[data-drawer-open]").forEach(function(b){b.setAttribute("aria-expanded","false")}); }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      var d = document.querySelector("[data-drawer]");
      if (d && d.classList.contains("is-open")) { d.classList.remove("is-open"); document.body.style.overflow = ""; }
    }
  });

  /* ===== هيدر عند التمرير ===== */
  var header = document.querySelector(".site-header");
  function onScroll() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ===== ظهور تدريجي ===== */
  var items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && items.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(function (el, i) { el.style.transitionDelay = (Math.min(i, 6) * 60) + "ms"; io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ===== روابط الواتساب/الإيميل/الفيسبوك من الإعدادات ===== */
  document.querySelectorAll("[data-wa]").forEach(function (el) {
    if (!SITE.whatsapp) { el.remove(); return; }
    var msg = el.getAttribute("data-wa") || "";
    el.href = "https://wa.me/" + SITE.whatsapp + (msg ? "?text=" + encodeURIComponent(msg) : "");
    el.target = "_blank"; el.rel = "noopener";
  });
  document.querySelectorAll("[data-meeting]").forEach(function (el) {
    if (!SITE.meetingUrl) return;
    el.href = SITE.meetingUrl;
  });
  document.querySelectorAll("[data-meeting-text]").forEach(function (el) {
    if (SITE.meetingUrl) el.textContent = SITE.meetingUrl;
  });
  document.querySelectorAll("[data-tel]").forEach(function (el) {
    if (!SITE.phone) { el.remove(); return; }
    el.href = "tel:" + SITE.phone;
  });
  document.querySelectorAll("[data-mail]").forEach(function (el) {
    if (!SITE.email) { el.remove(); return; }
    el.href = "mailto:" + SITE.email;
  });
  document.querySelectorAll("[data-fb]").forEach(function (el) {
    if (!SITE.facebook) { el.remove(); return; }
    el.href = SITE.facebook; el.target = "_blank"; el.rel = "noopener";
  });

  /* ===== الفورمات → Google Sheet عبر Apps Script ===== */
  var FIELD_MAP = {
    "الاسم": "name",
    "الموبايل": "contact",
    "وسيلة التواصل": "contact",
    "المجال": "field",
    "المواعيد": "avail",
    "المنطقة": "area",
    "الموضوع": "subject",
    "ملاحظات": "message",
    "الرسالة": "message"
  };
  document.querySelectorAll("form[data-form]").forEach(function (form) {
    var status = form.querySelector("[data-status]");
    var submit = form.querySelector("[type=submit]");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      var endpoint = form.getAttribute("action");
      var data = new FormData(form);
      var params = new URLSearchParams();
      var acc = {};
      data.forEach(function (v, k) {
        var key = FIELD_MAP[k];
        if (!key) return;
        if (k === "المواعيد") { acc.avail = (acc.avail ? acc.avail + "، " : "") + v; return; }
        acc[key] = v;
      });
      params.append("form", form.getAttribute("name") === "contact" ? "contact" : "volunteer");
      Object.keys(acc).forEach(function (k) {
        var v = acc[k];
        /* الأرقام تتحفظ كنص في الشيت عشان الصفر اللي في الأول ما يضيعش */
        if (k === "contact" && /^[0-9+][0-9\s\-()]{6,}$/.test(String(v).trim())) { v = "'" + String(v).trim(); }
        params.append(k, v);
      });
      if (submit) { submit.disabled = true; submit.dataset.label = submit.textContent; submit.textContent = "بيتبعت..."; }
      if (status) { status.classList.remove("is-visible", "is-error"); status.textContent = ""; }
      var fail = function () {
        if (!status) return;
        status.textContent = "معلش، الإرسال ماحصلش. جرّب تاني، أو كلّمنا على واتساب " + SITE.phoneDisplay + ".";
        status.classList.add("is-visible", "is-error");
      };
      fetch(endpoint, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: params.toString()
      })
        .then(function () {
          form.reset();
          if (status) {
            status.textContent = form.getAttribute("data-success") || "تم الإرسال بنجاح. شكرًا لك.";
            status.classList.remove("is-error"); status.classList.add("is-visible");
          }
        })
        .catch(fail)
        .then(function () {
          if (submit) { submit.disabled = false; submit.textContent = submit.dataset.label || "إرسال"; }
        });
    });
  });


  /* ===== مشاركة الموقع ===== */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-share]");
    if (!b) return;
    var url = location.href.split("#")[0];
    var title = document.title;
    if (navigator.share) {
      navigator.share({ title: title, url: url }).catch(function () {});
      return;
    }
    var done = function () {
      var old = b.innerHTML;
      b.textContent = "تم نسخ اللينك";
      setTimeout(function () { b.innerHTML = old; }, 1800);
    };
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(done).catch(function () { window.prompt("انسخ اللينك:", url); });
    } else {
      window.prompt("انسخ اللينك:", url);
    }
  });

  /* ===== سنة الفوتر ===== */
  document.querySelectorAll("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
