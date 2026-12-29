/* مؤسسة مالك — ربط الموقع بقاعدة البيانات (Firebase: Firestore + Auth)
   ملف واحد بيتحمّل في كل الصفحات، وبيلود الـSDK بس في الصفحات اللي محتاجاه. */
(function () {
  "use strict";
  /* حماية من التحميل المكرر: بعض الصفحات بتحمّل الملف مرتين، وده كان بيسجل كل حاجة مرتين */
  if (window.__malekDBBooted) return;
  window.__malekDBBooted = true;

  var CFG = {
    apiKey: "AIzaSyCg6s8Yey29eKsQ1lqnBy21fau50YArzKA",
    authDomain: "teto-hosting.firebaseapp.com",
    projectId: "teto-hosting",
    storageBucket: "teto-hosting.firebasestorage.app",
    messagingSenderId: "991413147423",
    appId: "1:991413147423:web:aec6a769bd1c3ab4bb022a"
  };
  var SDK = [
    "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js",
    "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js",
    "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"
  ];

  var loading = null;
  function loadSDK() {
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var i = 0;
      (function next() {
        if (i >= SDK.length) {
          try {
            if (!firebase.apps.length) firebase.initializeApp(CFG);
            resolve(firebase);
          } catch (err) { reject(err); }
          return;
        }
        var s = document.createElement("script");
        s.src = SDK[i++];
        s.async = true;
        s.onload = next;
        s.onerror = function () { reject(new Error("sdk")); };
        document.head.appendChild(s);
      })();
    });
    return loading;
  }

  /* ===== أدوات مساعدة ===== */
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function pad(x) { return x < 10 ? "0" + x : "" + x; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function fmtDate(v) {
    if (!v) return "";
    var d = v instanceof Date ? v : (v.toDate ? v.toDate() : new Date(v));
    if (isNaN(d.getTime())) return "";
    return d.getFullYear() + "/" + pad(d.getMonth() + 1) + "/" + pad(d.getDate()) + " · " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function toDate(v) {
    if (!v) return null;
    if (v.toDate) return v.toDate();
    var d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }

  /* ===== تسجيل الأحداث (بدون كوكيز وبدون بيانات شخصية) ===== */
  var logged = {};
  function logStat(kind, name) {
    var key = kind + ":" + name;
    if (logged[key]) return;
    logged[key] = 1;
    var now = new Date();
    var id = ymd(now) + "__" + kind + "__" + name;
    loadSDK().then(function (fb) {
      return fb.firestore().collection("malek_stats").doc(id).set({
        date: ymd(new Date()),
        kind: kind,
        page: name,
        count: fb.firestore.FieldValue.increment(1),
        updatedAt: fb.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    }).catch(function () {});
  }

  function currentRoute() {
    var h = (location.hash || "#/home").replace("#/", "").split("?")[0];
    return h || "home";
  }
  function logPageView() {
    logStat("page", currentRoute());
  }

  /* ===== 1) استمارة التطوع → Firestore ===== */
  function wireVolunteerForm() {
    var form = document.querySelector('form[data-form][name="volunteer"]');
    if (!form) return;
    form.addEventListener("submit", function () {
      var data = new FormData(form);
      var avail = data.getAll("المواعيد").filter(Boolean);
      var doc = {
        name: (data.get("الاسم") || "").toString().trim(),
        phone: (data.get("الموبايل") || "").toString().trim(),
        field: (data.get("المجال") || "").toString().trim(),
        area: (data.get("المنطقة") || "").toString().trim(),
        notes: (data.get("ملاحظات") || "").toString().trim(),
        avail: avail,
        source: "website",
        status: "جديد"
      };
      if (!doc.name || !doc.phone) return;
      loadSDK().then(function (fb) {
        doc.createdAt = fb.firestore.FieldValue.serverTimestamp();
        return fb.firestore().collection("malek_volunteers").add(doc);
      }).then(function () {
        logStat("event", "volunteer");
      }).catch(function () {});
    }, true);
  }

  /* ===== 2) رسائل اتصل بنا → Firestore ===== */
  function wireContactForm() {
    var form = document.querySelector('form[data-form][name="contact"]');
    if (!form) return;
    form.addEventListener("submit", function () {
      var data = new FormData(form);
      var doc = {
        name: (data.get("الاسم") || "").toString().trim(),
        contact: (data.get("وسيلة التواصل") || "").toString().trim(),
        subject: (data.get("الموضوع") || "").toString().trim(),
        message: (data.get("الرسالة") || "").toString().trim(),
        source: "website",
        status: "جديد"
      };
      if (!doc.name || !doc.message) return;
      loadSDK().then(function (fb) {
        doc.createdAt = fb.firestore.FieldValue.serverTimestamp();
        return fb.firestore().collection("malek_messages").add(doc);
      }).then(function () {
        logStat("event", "contact");
      }).catch(function () {});
    }, true);
  }

  /* ===== 2.b) استمارة التسجيل العامة → الموقع (Firestore) + شيت الإكسل (Apps Script) ===== */
  var SHEET_URL = "https://script.google.com/macros/s/AKfycbzjQheZvkG1LaVv2G028xrY4GhcM31vyAqg_xTskf6l40yp9QJ4r_q5zMclFxMM9m--/exec";

  function postToSheet(params) {
    return fetch(SHEET_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: params.toString()
    }).then(function (r) { return r.json(); });
  }

  function normPhone(v) {
    var s = String(v || "");
    s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    s = s.replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); });
    s = s.replace(/[^0-9+]/g, "");
    if (s.indexOf("+20") === 0) s = "0" + s.slice(3);
    if (s.indexOf("0020") === 0) s = "0" + s.slice(4);
    if (/^1[0-9]{9}$/.test(s)) s = "0" + s;
    return s;
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error("timeout")); }, ms);
      promise.then(function (v) { clearTimeout(t); resolve(v); },
                   function (e) { clearTimeout(t); reject(e); });
    });
  }

  function regRef(id) {
    return String(id || "").replace(/[^A-Za-z0-9]/g, "").slice(-6).toUpperCase();
  }

  function normDigits(v) {
    var s = String(v || "");
    s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    s = s.replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); });
    return s.replace(/[^0-9]/g, "");
  }

  /* الصورة: بتتصغّر في المتصفح قبل الحفظ (أقصى ١٠٠٠ بكسل، جودة ٠.٧٢) */
  function readPhoto(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return resolve(null);
      var type = String(file.type || "");
      if (!/^image\/(jpeg|png|webp)$/.test(type)) {
        return reject(new Error("نوع الصورة مش مدعوم. اختار صورة jpg أو png أو webp."));
      }
      if (file.size > 5 * 1024 * 1024) {
        return reject(new Error("الصورة أكبر من ٥ ميجا. اختار صورة أصغر."));
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var max = 1000;
          var w = img.naturalWidth, h = img.naturalHeight;
          var scale = Math.min(1, max / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
          var c = document.createElement("canvas");
          c.width = cw; c.height = ch;
          var ctx = c.getContext("2d");
          ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          var data = c.toDataURL("image/jpeg", 0.72);
          URL.revokeObjectURL(url);
          resolve({ data: data, type: "image/jpeg", w: cw, h: ch });
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(new Error("مش قادرين نقرأ الصورة. جرّب صورة تانية."));
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("مش قادرين نقرأ الصورة. جرّب صورة تانية."));
      };
      img.src = url;
    });
  }

  function wireRegisterForm() {
    var form = document.getElementById("reg-form");
    if (!form) return;
    var status = form.querySelector("[data-status]");
    var submit = form.querySelector("[type=submit]");
    var done = document.getElementById("reg-done");
    var doneNum = document.getElementById("reg-done-num");
    var doneNote = document.getElementById("reg-done-note");
    var again = document.getElementById("reg-again");
    var notesLabel = document.getElementById("reg-notes-label");
    var notesBox = form.querySelector("#reg-notes");
    var opened = Date.now();

    var NOTES = {
      "مستفيد": ["تفاصيل المساعدة المطلوبة", "اكتب باختصار: نوع المساعدة اللي محتاجها وظروفك."],
      "متطوع": ["خبرتك والوقت المتاح", "اكتب باختصار: خبرتك، والوقت اللي تقدر تشارك فيه."],
      "متبرع": ["شكل الدعم المقترح", "اكتب باختصار: نوع الدعم اللي تقدر تقدمه."],
      "شريك": ["شكل التعاون المقترح", "اكتب باختصار: اسم الجهة ونوع التعاون المقترح."]
    };
    Array.prototype.forEach.call(form.querySelectorAll('input[name="kind"]'), function (r) {
      r.addEventListener("change", function () {
        var m = NOTES[r.value];
        if (!m || !notesLabel || !notesBox) return;
        notesLabel.textContent = m[0];
        notesBox.placeholder = m[1];
      });
    });

    function say(msg, isErr) {
      if (!status) return;
      status.textContent = msg || "";
      status.classList.toggle("is-error", !!isErr);
      if (msg) status.classList.add("is-visible"); else status.classList.remove("is-visible");
    }
    function busy(on) {
      if (!submit) return;
      if (on) { submit.dataset.label = submit.dataset.label || submit.textContent; submit.disabled = true; submit.textContent = "بيتبعت..."; }
      else { submit.disabled = false; submit.textContent = submit.dataset.label || "سجّل الآن"; }
    }
    var FALLBACK = (window.SITE && SITE.phoneDisplay) || "+20 111 327 7287";

    function showDone(ref, sheetRow, photoState) {
      form.hidden = true;
      var intro = document.getElementById("reg-intro");
      if (intro) intro.hidden = true;
      if (doneNum) doneNum.textContent = ref ? "#" + ref : "—";
      if (doneNote) {
        doneNote.textContent = "فريق المؤسسة هيكلمك على الموبايل اللي كتبته، عادة خلال يومين عمل." +
          (sheetRow ? " واتسجل طلبك في سجل المؤسسة برقم " + sheetRow + "." : "") +
          (photoState === "photo-ok" ? " وصورتك اتسجلت مع الطلب." : "") +
          (photoState === "photo-fail" ? " بس صورتك ما اترفعتش، والتسجيل اتحفظ من غيرها — لو تحب تبعتها تاني كلّمنا على واتساب." : "");
      }
      if (done) done.hidden = false;
      try { done.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
    }

    var pIn = form.querySelector("#reg-photo");
    var pPrev = document.getElementById("reg-photo-preview");
    if (pIn && pPrev) {
      pIn.addEventListener("change", function () {
        var f = pIn.files && pIn.files[0];
        var nm = document.getElementById("reg-photo-name");
        if (!f) { pPrev.hidden = true; pPrev.removeAttribute("src"); if (nm) nm.textContent = "اختار صورة من الموبايل"; return; }
        if (nm) nm.textContent = "تم اختيار الصورة — " + (f.name || "").slice(0, 28);
        try { pPrev.src = URL.createObjectURL(f); pPrev.hidden = false; } catch (e) {}
      });
    }

    if (again) {
      again.addEventListener("click", function () {
        form.reset();
        form.hidden = false;
        var intro = document.getElementById("reg-intro");
        if (intro) intro.hidden = false;
        if (done) done.hidden = true;
        say("");
        var n = form.querySelector("#reg-gov");
        if (n) n.value = "سوهاج";
        opened = Date.now();
        try { form.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {}
      });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      say("");
      var bot = form.querySelector("#reg-bot");
      if (bot && bot.value) { return; }
      var data = new FormData(form);
      var doc = {
        name: String(data.get("name") || "").trim().replace(/\s+/g, " "),
        phone: normPhone(data.get("phone")),
        nationalId: normDigits(data.get("nationalId")),
        kind: String(data.get("kind") || "").trim(),
        governorate: String(data.get("governorate") || "").trim(),
        markaz: String(data.get("markaz") || "").trim(),
        field: String(data.get("field") || "").trim(),
        age: String(data.get("age") || "").trim(),
        gender: String(data.get("gender") || "").trim(),
        email: String(data.get("email") || "").trim(),
        notes: String(data.get("notes") || "").trim().slice(0, 1200),
        source: "website",
        status: "جديد"
      };
      if (doc.name.length < 3) { say("اكتب الاسم بالكامل (٣ حروف على الأقل).", true); return; }
      if (!/^01[0-9]{9}$/.test(doc.phone)) { say("رقم الموبايل مش مظبوط، اكتبه ١١ رقم زي 01xxxxxxxxx.", true); return; }
      if (!/^[0-9]{14}$/.test(doc.nationalId)) { say("الرقم القومي لازم ١٤ رقم بالظبط.", true); return; }
      if (!doc.governorate) { say("اختار المحافظة.", true); return; }
      if (doc.markaz.length < 2) { say("اكتب المركز أو المدينة.", true); return; }
      if (!doc.kind) { say("اختار نوع التسجيل.", true); return; }
      var cons = form.querySelector("#reg-consent");
      if (cons && !cons.checked) { say("لازم توافق على استخدام بياناتك للتواصل معاك.", true); return; }

      busy(true);
      var wait = Math.max(0, 1200 - (Date.now() - opened));
      var ref = "", siteOk = false, sheetRow = null, photoOk = false, photoNote = "";
      var photoInput = form.querySelector("#reg-photo");
      var photoFile = photoInput && photoInput.files && photoInput.files[0] ? photoInput.files[0] : null;

      readPhoto(photoFile)
        .catch(function (err) { say((err && err.message) || "مش قادرين نقرأ الصورة.", true); return null; })
        .then(function (photo) {
          if (photoFile && !photo) { busy(false); return null; }
          return new Promise(function (res) { setTimeout(res, wait); })
            .then(function () {
              return withTimeout(loadSDK().then(function (fb) {
                doc.createdAt = fb.firestore.FieldValue.serverTimestamp();
                return fb.firestore().collection("malek_registrations").add(doc);
              }), 12000);
            })
        .then(function (res) {
          siteOk = true;
          ref = regRef(res && res.id);
          return (res && res.id) ? res.id : "";
        }, function () { return ""; })
        .then(function (docId) {
          if (!photo || !docId) return docId;
          return withTimeout(loadSDK().then(function (fb) {
            return fb.firestore().collection("malek_reg_photos").doc(docId).set({
              data: photo.data, type: photo.type, w: photo.w, h: photo.h,
              createdAt: fb.firestore.FieldValue.serverTimestamp()
            });
          }), 15000).then(function () {
            photoOk = true;
            return loadSDK().then(function (fb) {
              return fb.firestore().collection("malek_registrations").doc(docId)
                .update({ photoId: docId, photoOk: true });
            }).then(function () { return docId; }, function () { return docId; });
          }, function () {
            photoNote = "الصورة ما اترفعتش";
            return docId;
          });
        })
        .then(function (docId) {
          var p = new URLSearchParams();
          p.append("form", "register");
          p.append("name", doc.name);
          p.append("contact", "'" + doc.phone);
          p.append("area", doc.governorate + " - " + doc.markaz);
          p.append("field", doc.kind + (doc.field ? " - " + doc.field : ""));
          p.append("subject", "تسجيل " + doc.kind + " - " + doc.name);
          var extra = [];
          if (doc.age) extra.push("السن: " + doc.age);
          if (doc.gender) extra.push("النوع: " + doc.gender);
          if (doc.email) extra.push("الإيميل: " + doc.email);
          var extraAll = [];
          if (doc.nationalId) extraAll.push("الرقم القومي: " + doc.nationalId);
          extraAll = extraAll.concat(extra);
          if (photo) extraAll.push("صورة: " + (photoOk ? "موجودة" : "مش مرفوعة"));
          p.append("message", (doc.notes || "") + (extraAll.length ? (doc.notes ? " | " : "") + extraAll.join(" | ") : ""));
          var nid = doc.nationalId ? "الرقم القومي: " + doc.nationalId : "";
          if (nid) p.append("nationalId", doc.nationalId);
          if (photo) p.append("photo", photoOk ? "موجودة (في لوحة الإدارة)" : "مرفوعة من الفورم - مش متأكدة");
          p.append("ref", ref);
          p.append("kind", doc.kind);
          p.append("governorate", doc.governorate);
          p.append("markaz", doc.markaz);
          return postToSheet(p).then(function (j) {
            if (j && j.ok) { sheetRow = j.row || null; }
            return docId;
          }, function () { return docId; });
        })
        .then(function (docId) {
          if (siteOk && docId && sheetRow) {
            try {
              loadSDK().then(function (fb) {
                fb.firestore().collection("malek_registrations").doc(docId)
                  .update({ sheetRow: sheetRow, sheetOk: true }).catch(function () {});
              }).catch(function () {});
            } catch (err) {}
          }
          if (siteOk || sheetRow) {
            logStat("event", "register");
            showDone(ref, sheetRow, photoFile ? (photoOk ? "photo-ok" : "photo-fail") : "");
          } else {
            say("معلش، الإرسال ماحصلش. جرّب تاني، أو كلّمنا على واتساب " + FALLBACK + ".", true);
          }
        })
        .catch(function () {
          say("معلش، الإرسال ماحصلش. جرّب تاني، أو كلّمنا على واتساب " + FALLBACK + ".", true);
        })
        .then(function () { busy(false); });
        });
    });
  }

  /* ===== 3) تحميلات الملفات ===== */
  function wireDownloads() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest("a[download], .file-card a, [data-file]");
      if (!a) return;
      var name = a.getAttribute("data-file") || a.getAttribute("download") || "file";
      logStat("event", "download");
      logStat("download", name.slice(0, 40));
    });
  }

  /* ===== 4) لوحة الإدارة ===== */
  function wireAdmin() {
    var app = document.getElementById("admin-app");
    var card = document.getElementById("admin-login-card");
    var loginForm = document.getElementById("admin-login");
    if (!app || !card || !loginForm) return;

    var status = loginForm.querySelector("[data-status]");
    var fbRef = null, volunteers = [], stats = [], messages = [], registrations = [], tab = "registrations", shown = 50, shownReg = 50;

    function say(msg, isErr) {
      if (!status) return;
      status.textContent = msg || "";
      status.classList.toggle("is-error", !!isErr);
      if (msg) status.classList.add("is-visible");
    }

    /* ---- إحصاءات مجمعة ---- */
    function aggregate() {
      var today = new Date(); today.setHours(0, 0, 0, 0);
      var y = new Date(today); y.setDate(y.getDate() - 1);
      var out = {
        today: 0, yesterday: 0, d7: 0, d30: 0, total: 0,
        pages: {}, events: { volunteer: 0, contact: 0, download: 0 },
        days: {}, top: []
      };
      var tKey = ymd(today), yKey = ymd(y);
      var d7 = new Date(today); d7.setDate(d7.getDate() - 6);
      var d30 = new Date(today); d30.setDate(d30.getDate() - 29);
      stats.forEach(function (s) {
        var n = Number(s.count) || 0;
        var d = s.date || "";
        if (s.kind === "page") {
          out.total += n;
          out.pages[s.page] = (out.pages[s.page] || 0) + n;
          out.days[d] = (out.days[d] || 0) + n;
          if (d === tKey) out.today += n;
          if (d === yKey) out.yesterday += n;
          var dd = new Date(d + "T00:00:00");
          if (!isNaN(dd) && dd >= d7) out.d7 += n;
          if (!isNaN(dd) && dd >= d30) out.d30 += n;
        } else if (s.kind === "event") {
          out.events[s.page] = (out.events[s.page] || 0) + n;
        }
      });
      out.top = Object.keys(out.pages).map(function (k) { return [k, out.pages[k]]; })
        .sort(function (a, b) { return b[1] - a[1]; }).slice(0, 8);
      return out;
    }

    function volCounts() {
      var now = new Date();
      var t = new Date(now); t.setHours(0, 0, 0, 0);
      var w = new Date(t); w.setDate(w.getDate() - 6);
      var m = new Date(t); m.setDate(m.getDate() - 29);
      var c = { today: 0, week: 0, month: 0, total: volunteers.length };
      volunteers.forEach(function (v) {
        var d = toDate(v.createdAt);
        if (!d) return;
        if (d >= t) c.today++;
        if (d >= w) c.week++;
        if (d >= m) c.month++;
      });
      return c;
    }

    var ROUTE_NAMES = {
      home: "الرئيسية", about: "عن المؤسسة", members: "مجلس الأمناء", fields: "مجالات العمل",
      projects: "المشاريع", beneficiaries: "المستفيدون", volunteer: "التطوع", transparency: "الشفافية",
      documents: "الوثائق والتقارير", news: "الأخبار", gallery: "معرض الصور", partners: "الشراكات",
      faq: "الأسئلة الشائعة", meetings: "الاجتماعات", contact: "اتصل بنا", donate: "التبرع", admin: "لوحة الإدارة"
    };

    function renderStats() {
      app.innerHTML = "";
      app.appendChild(head("الإحصائيات"));
      var a = aggregate();
      var v = volCounts();

      var grid = el("div", "admin-stats");
      [["زوار اليوم", a.today], ["أمس", a.yesterday], ["آخر ٧ أيام", a.d7], ["آخر ٣٠ يوم", a.d30], ["الإجمالي", a.total]].forEach(function (p) {
        var b = el("div", "admin-stat");
        b.appendChild(el("strong", "", String(p[1])));
        b.appendChild(el("span", "", p[0]));
        grid.appendChild(b);
      });
      app.appendChild(grid);

      var grid2 = el("div", "admin-stats");
      [["إجمالي التسجيلات", registrations.length], ["متطوعون اليوم", v.today], ["هذا الأسبوع", v.week], ["هذا الشهر", v.month], ["إجمالي المتطوعين", v.total],
       ["رسايل اتصل بنا", a.events.contact || 0], ["تحميلات الملفات", a.events.download || 0]].forEach(function (p) {
        var b = el("div", "admin-stat");
        b.appendChild(el("strong", "", String(p[1])));
        b.appendChild(el("span", "", p[0]));
        grid2.appendChild(b);
      });
      app.appendChild(grid2);

      /* رسم بياني لآخر ٣٠ يوم */
      var chartWrap = el("div", "admin-chart");
      chartWrap.appendChild(el("h3", "admin-sub", "الزيارات — آخر ٣٠ يوم"));
      chartWrap.appendChild(lineChart(a.days));
      app.appendChild(chartWrap);

      /* أكتر الصفحات زيارة */
      var topWrap = el("div", "admin-top");
      topWrap.appendChild(el("h3", "admin-sub", "أكتر الصفحات زيارة"));
      if (!a.top.length) topWrap.appendChild(el("p", "admin-empty", "لسه مفيش زيارات متسجلة."));
      a.top.forEach(function (p) {
        var row = el("div", "admin-bar");
        row.appendChild(el("span", "admin-bar__name", ROUTE_NAMES[p[0]] || p[0]));
        var track = el("span", "admin-bar__track");
        var fill = el("span", "admin-bar__fill");
        fill.style.width = Math.max(4, Math.round(p[1] / a.top[0][1] * 100)) + "%";
        track.appendChild(fill);
        row.appendChild(track);
        row.appendChild(el("span", "admin-bar__num", String(p[1])));
        topWrap.appendChild(row);
      });
      app.appendChild(topWrap);

      var exp = el("button", "btn btn--sm", "تصدير الإحصائيات CSV");
      exp.type = "button";
      exp.style.marginTop = "18px";
      exp.addEventListener("click", function () { exportStatsCSV(stats); });
      app.appendChild(exp);
    }

    function lineChart(days) {
      var W = 640, H = 180, P = 26;
      var today = new Date(); today.setHours(0, 0, 0, 0);
      var vals = [], max = 1;
      for (var i = 29; i >= 0; i--) {
        var d = new Date(today); d.setDate(d.getDate() - i);
        var n = days[ymd(d)] || 0;
        vals.push([d, n]);
        if (n > max) max = n;
      }
      var ns = "http://www.w3.org/2000/svg";
      var svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      svg.setAttribute("class", "admin-svg");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "رسم بياني لزيارات آخر ٣٠ يوم");
      var grid = document.createElementNS(ns, "line");
      grid.setAttribute("x1", P); grid.setAttribute("x2", W - P);
      grid.setAttribute("y1", H - P); grid.setAttribute("y2", H - P);
      grid.setAttribute("stroke", "currentColor"); grid.setAttribute("stroke-opacity", ".25");
      svg.appendChild(grid);
      var step = (W - P * 2) / 29;
      var pts = vals.map(function (v, idx) {
        var x = P + idx * step;
        var y = H - P - (v[1] / max) * (H - P * 2);
        return x.toFixed(1) + "," + y.toFixed(1);
      }).join(" ");
      var line = document.createElementNS(ns, "polyline");
      line.setAttribute("points", pts);
      line.setAttribute("fill", "none");
      line.setAttribute("stroke", "#d9b64a");
      line.setAttribute("stroke-width", "2.5");
      line.setAttribute("stroke-linejoin", "round");
      svg.appendChild(line);
      var area = document.createElementNS(ns, "polygon");
      area.setAttribute("points", P + "," + (H - P) + " " + pts + " " + (W - P) + "," + (H - P));
      area.setAttribute("fill", "rgba(217,182,74,.14)");
      svg.appendChild(area);
      var lbl = document.createElementNS(ns, "text");
      lbl.setAttribute("x", P); lbl.setAttribute("y", 14);
      lbl.setAttribute("fill", "currentColor"); lbl.setAttribute("font-size", "11");
      lbl.textContent = "أعلى يوم: " + max;
      svg.appendChild(lbl);
      return svg;
    }

    function head(title) {
      var h = el("div", "admin-head");
      var left = el("div");
      left.appendChild(el("h2", "admin-title", title));
      var sub = el("p", "muted", "");
      sub.style.fontSize = ".85rem";
      sub.appendChild(el("span", "", "المشرف: "));
      var who = el("span", "", "");
      who.setAttribute("data-admin-email", "");
      sub.appendChild(who);
      left.appendChild(sub);
      h.appendChild(left);
      var right = el("div", "admin-head__actions");
      var refresh = el("button", "btn btn--ghost btn--sm", "تحديث");
      refresh.type = "button";
      refresh.addEventListener("click", function () {
        refresh.disabled = true;
        refresh.textContent = "بيحدّث...";
        loadData().then(function () {
          render();
        }).catch(function () {
          render();
        });
      });
      right.appendChild(refresh);
      [["registrations", "التسجيلات"], ["volunteers", "المتطوعون"], ["messages", "الرسائل"], ["stats", "الإحصائيات"]].forEach(function (t) {
        var b = el("button", "btn btn--ghost btn--sm" + (tab === t[0] ? " is-active" : ""), t[1]);
        b.type = "button";
        b.addEventListener("click", function () { tab = t[0]; render(); });
        right.appendChild(b);
      });
      var out = el("button", "btn btn--ghost btn--sm", "خروج");
      out.type = "button";
      out.addEventListener("click", function () { if (fbRef) fbRef.auth().signOut(); });
      right.appendChild(out);
      h.appendChild(right);
      return h;
    }

    function render() {
      if (tab === "stats") { renderStats(); }
      else if (tab === "messages") { renderMessages(); }
      else if (tab === "registrations") { renderRegistrations(); }
      else { renderVolunteers(); }
      var who = app.querySelector("[data-admin-email]");
      var u = fbRef && fbRef.auth().currentUser;
      if (who) who.textContent = (u && u.email) || "";
    }

    var KIND_ORDER = ["مستفيد", "متطوع", "متبرع", "شريك"];

    function regCounts() {
      var now = new Date();
      var t = new Date(now); t.setHours(0, 0, 0, 0);
      var w = new Date(t); w.setDate(w.getDate() - 6);
      var m = new Date(t); m.setDate(m.getDate() - 29);
      var c = { today: 0, week: 0, month: 0, total: registrations.length };
      registrations.forEach(function (r) {
        var d = toDate(r.createdAt);
        if (!d) return;
        if (d >= t) c.today++;
        if (d >= w) c.week++;
        if (d >= m) c.month++;
      });
      return c;
    }

    function renderRegistrations() {
      app.innerHTML = "";
      app.appendChild(head("تسجيلات الموقع"));
      var c = regCounts();
      var grid = el("div", "admin-stats");
      [["إجمالي التسجيلات", c.total], ["هذا الشهر", c.month], ["هذا الأسبوع", c.week], ["اليوم", c.today]].forEach(function (p) {
        var b = el("div", "admin-stat");
        b.appendChild(el("strong", "", String(p[1])));
        b.appendChild(el("span", "", p[0]));
        grid.appendChild(b);
      });
      app.appendChild(grid);

      var tools = el("div", "admin-tools");
      var search = el("input");
      search.type = "search";
      search.placeholder = "ابحث بالاسم أو الموبايل أو المركز";
      search.setAttribute("aria-label", "بحث في التسجيلات");
      var fKind = el("select"); fKind.setAttribute("aria-label", "فلترة بنوع التسجيل");
      var fGov = el("select"); fGov.setAttribute("aria-label", "فلترة بالمحافظة");
      var exp = el("button", "btn btn--sm", "تصدير Excel (CSV)");
      exp.type = "button";
      tools.appendChild(search); tools.appendChild(fKind); tools.appendChild(fGov); tools.appendChild(exp);
      app.appendChild(tools);

      var list = el("div", "admin-list");
      var empty = el("p", "admin-empty", "لسه مفيش تسجيلات من الفورم.");
      app.appendChild(list);
      app.appendChild(empty);

      function fillSel(sel, key, label) {
        var vals = {};
        registrations.forEach(function (r) { if (r[key]) vals[r[key]] = 1; });
        sel.innerHTML = "";
        var o0 = el("option", "", label + ": الكل"); o0.value = ""; sel.appendChild(o0);
        Object.keys(vals).sort().forEach(function (k) {
          var o = el("option", "", k); o.value = k; sel.appendChild(o);
        });
      }
      fillSel(fKind, "kind", "النوع");
      fillSel(fGov, "governorate", "المحافظة");

      var filtered = [];
      function apply() {
        var q = search.value.trim().toLowerCase();
        filtered = registrations.filter(function (r) {
          if (fKind.value && r.kind !== fKind.value) return false;
          if (fGov.value && r.governorate !== fGov.value) return false;
          if (!q) return true;
          return ((r.name || "") + " " + (r.phone || "") + " " + (r.markaz || "") + " " + (r.notes || "") + " " + (r.email || "")).toLowerCase().indexOf(q) > -1;
        });
        list.innerHTML = "";
        empty.hidden = filtered.length > 0;
        filtered.slice(0, shownReg).forEach(function (r) {
          var card = el("article", "admin-card");
          var top = el("div", "admin-card__top");
          top.appendChild(el("strong", "", r.name || "بدون اسم"));
          top.appendChild(el("span", "admin-badge", r.kind || "تسجيل"));
          card.appendChild(top);

          var meta = el("div", "admin-card__meta");
          if (r.phone) {
            var tel = el("a", "", r.phone);
            tel.href = "tel:" + r.phone;
            tel.setAttribute("dir", "ltr");
            meta.appendChild(tel);
          }
          var place = [r.governorate, r.markaz].filter(Boolean).join(" - ");
          if (place) meta.appendChild(el("span", "", place));
          card.appendChild(meta);

          var bits = [];
          if (r.nationalId) bits.push("الرقم القومي: " + r.nationalId);
          if (r.field) bits.push(r.field);
          if (r.age) bits.push("السن: " + r.age);
          if (r.gender) bits.push(r.gender);
          if (r.email) bits.push(r.email);
          if (bits.length) card.appendChild(el("p", "admin-card__line", bits.join(" · ")));
          if (r.notes) card.appendChild(el("p", "admin-card__line", r.notes));

          var dt = el("p", "admin-card__date", fmtDate(r.createdAt) + (r.id ? " · رقم " + regRef(r.id) : "") + (r.sheetRow ? " · صف الشيت " + r.sheetRow : ""));
          card.appendChild(dt);

          var acts = el("div", "admin-card__acts");
          if (r.photoId) {
            var pb = el("button", "btn btn--ghost btn--sm", "عرض الصورة");
            pb.type = "button";
            pb.addEventListener("click", function () {
              pb.disabled = true; pb.textContent = "بيحمّل...";
              fbRef.firestore().collection("malek_reg_photos").doc(r.photoId).get()
                .then(function (d) {
                  var pv = d && d.exists ? d.data() : null;
                  if (!pv || !pv.data) { pb.textContent = "مفيش صورة"; return; }
                  var im = document.createElement("img");
                  im.src = pv.data;
                  im.alt = "صورة " + (r.name || "");
                  im.style.cssText = "margin-top:12px;width:130px;height:130px;object-fit:cover;border-radius:14px;border:1px solid var(--line)";
                  card.appendChild(im);
                  pb.remove();
                })
                .catch(function () { pb.textContent = "تعذر تحميل الصورة"; pb.disabled = false; });
            });
            acts.appendChild(pb);
          }
          if (r.phone) {
            var wa = el("a", "btn btn--ghost btn--sm", "واتساب");
            wa.href = "https://wa.me/2" + String(r.phone).replace(/[^0-9]/g, "");
            wa.target = "_blank"; wa.rel = "noopener";
            acts.appendChild(wa);
          }
          if ((r.status || "جديد") !== "تم التواصل") {
            var done = el("button", "btn btn--ghost btn--sm", "تم التواصل");
            done.type = "button";
            done.addEventListener("click", function () {
              done.disabled = true;
              fbRef.firestore().collection("malek_registrations").doc(r.id).update({ status: "تم التواصل" })
                .then(function () { r.status = "تم التواصل"; render(); })
                .catch(function () { done.disabled = false; });
            });
            acts.appendChild(done);
          }
          var del = el("button", "btn btn--ghost btn--sm", "حذف");
          del.type = "button";
          del.addEventListener("click", function () {
            if (!window.confirm("تأكيد حذف التسجيل؟")) return;
            del.disabled = true;
            fbRef.firestore().collection("malek_registrations").doc(r.id).delete()
              .then(function () {
                registrations = registrations.filter(function (x) { return x.id !== r.id; });
                render();
              })
              .catch(function () { del.disabled = false; });
          });
          acts.appendChild(del);
          card.appendChild(acts);
          list.appendChild(card);
        });
        if (filtered.length > shownReg) {
          var more = el("button", "btn btn--ghost btn--sm", "عرض المزيد (" + (filtered.length - shownReg) + ")");
          more.type = "button";
          more.style.marginTop = "10px";
          more.addEventListener("click", function () { shownReg += 50; apply(); });
          list.appendChild(more);
        }
      }
      search.addEventListener("input", apply);
      fKind.addEventListener("change", apply);
      fGov.addEventListener("change", apply);
      exp.addEventListener("click", function () { exportRegistrationsCSV(filtered); });
      apply();
    }

    function renderVolunteers() {
      app.innerHTML = "";
      app.appendChild(head("المتطوعون"));
      var grid = el("div", "admin-stats");
      var v = volCounts();
      [["إجمالي", v.total], ["هذا الشهر", v.month], ["هذا الأسبوع", v.week], ["اليوم", v.today]].forEach(function (p) {
        var b = el("div", "admin-stat");
        b.appendChild(el("strong", "", String(p[1])));
        b.appendChild(el("span", "", p[0]));
        grid.appendChild(b);
      });
      app.appendChild(grid);

      var tools = el("div", "admin-tools");
      var search = el("input");
      search.type = "search";
      search.placeholder = "ابحث بالاسم أو الموبايل أو المنطقة";
      search.setAttribute("aria-label", "بحث");
      var fField = el("select"); fField.setAttribute("aria-label", "فلترة بالمجال");
      var fArea = el("select"); fArea.setAttribute("aria-label", "فلترة بالمنطقة");
      var exp = el("button", "btn btn--sm", "تصدير CSV");
      exp.type = "button";
      tools.appendChild(search); tools.appendChild(fField); tools.appendChild(fArea); tools.appendChild(exp);
      app.appendChild(tools);

      var list = el("div", "admin-list");
      var empty = el("p", "admin-empty", "لسه مفيش استمارات تطوع في القاعدة.");
      app.appendChild(list);
      app.appendChild(empty);

      function fillSelect(sel, key, label) {
        var vals = {};
        volunteers.forEach(function (r) { if (r[key]) vals[r[key]] = 1; });
        sel.innerHTML = "";
        var o0 = el("option", "", label + ": الكل"); o0.value = ""; sel.appendChild(o0);
        Object.keys(vals).sort().forEach(function (k) {
          var o = el("option", "", k); o.value = k; sel.appendChild(o);
        });
      }
      fillSelect(fField, "field", "المجال");
      fillSelect(fArea, "area", "المنطقة");

      var filtered = [];
      function apply() {
        var q = search.value.trim().toLowerCase();
        filtered = volunteers.filter(function (r) {
          if (fField.value && r.field !== fField.value) return false;
          if (fArea.value && r.area !== fArea.value) return false;
          if (!q) return true;
          return ((r.name || "") + " " + (r.phone || "") + " " + (r.area || "") + " " + (r.field || "") + " " + (r.notes || "")).toLowerCase().indexOf(q) > -1;
        });
        list.innerHTML = "";
        empty.hidden = filtered.length > 0;
        filtered.slice(0, shown).forEach(function (r) {
          var c = el("article", "admin-card");
          var top = el("div", "admin-card__top");
          top.appendChild(el("strong", "", r.name || "بدون اسم"));
          top.appendChild(el("span", "admin-badge", r.status || "جديد"));
          c.appendChild(top);
          var meta = el("div", "admin-card__meta");
          if (r.phone) {
            var a = el("a", "", r.phone);
            a.href = "tel:" + String(r.phone).replace(/\s/g, "");
            a.dir = "ltr";
            meta.appendChild(a);
          }
          if (r.field) meta.appendChild(el("span", "", r.field));
          if (r.area) meta.appendChild(el("span", "", r.area));
          c.appendChild(meta);
          if (r.avail && r.avail.length) c.appendChild(el("p", "admin-card__line", "المواعيد: " + r.avail.join("، ")));
          if (r.notes) c.appendChild(el("p", "admin-card__line", r.notes));
          c.appendChild(el("p", "admin-card__date", fmtDate(r.createdAt)));
          var acts = el("div", "admin-card__acts");
          var st = el("select");
          st.setAttribute("aria-label", "حالة المتطوع");
          ["جديد", "تم التواصل", "قيد التدريب", "متطوع نشط", "مؤجل"].forEach(function (k) {
            var o = el("option", "", k);
            o.value = k;
            if ((r.status || "جديد") === k) o.selected = true;
            st.appendChild(o);
          });
          st.addEventListener("change", function () {
            st.disabled = true;
            fbRef.firestore().collection("malek_volunteers").doc(r.id).update({ status: st.value })
              .then(function () { r.status = st.value; st.disabled = false; })
              .catch(function () { st.disabled = false; });
          });
          acts.appendChild(st);
          var del = el("button", "btn btn--ghost btn--sm", "حذف");
          del.type = "button";
          del.addEventListener("click", function () {
            if (!window.confirm("تأكيد حذف استمارة " + (r.name || "") + "؟")) return;
            del.disabled = true;
            fbRef.firestore().collection("malek_volunteers").doc(r.id).delete()
              .then(function () {
                volunteers = volunteers.filter(function (x) { return x.id !== r.id; });
                render();
              })
              .catch(function () { del.disabled = false; });
          });
          acts.appendChild(del);
          c.appendChild(acts);
          list.appendChild(c);
        });
        if (filtered.length > shown) {
          var more = el("button", "btn btn--ghost btn--sm", "عرض المزيد (" + (filtered.length - shown) + ")");
          more.type = "button";
          more.style.marginTop = "10px";
          more.addEventListener("click", function () { shown += 50; apply(); });
          list.appendChild(more);
        }
      }
      search.addEventListener("input", apply);
      fField.addEventListener("change", apply);
      fArea.addEventListener("change", apply);
      exp.addEventListener("click", function () { exportVolunteersCSV(filtered); });
      apply();
    }

    function renderMessages() {
      app.innerHTML = "";
      app.appendChild(head("رسائل اتصل بنا"));
      var tools = el("div", "admin-tools");
      var search = el("input");
      search.type = "search";
      search.placeholder = "ابحث بالاسم أو الموضوع أو الرسالة";
      search.setAttribute("aria-label", "بحث في الرسائل");
      tools.appendChild(search);
      app.appendChild(tools);
      var list = el("div", "admin-list");
      var empty = el("p", "admin-empty", "مفيش رسائل اتصل بنا لسه.");
      app.appendChild(list);
      app.appendChild(empty);
      function apply() {
        var q = search.value.trim().toLowerCase();
        var rows = messages.filter(function (m) {
          if (!q) return true;
          return ((m.name || "") + " " + (m.contact || "") + " " + (m.subject || "") + " " + (m.message || "")).toLowerCase().indexOf(q) > -1;
        });
        list.innerHTML = "";
        empty.hidden = rows.length > 0;
        rows.forEach(function (m) {
          var c = el("article", "admin-card");
          var top = el("div", "admin-card__top");
          top.appendChild(el("strong", "", m.name || "بدون اسم"));
          top.appendChild(el("span", "admin-badge", m.status || "جديد"));
          c.appendChild(top);
          var meta = el("div", "admin-card__meta");
          if (m.contact) meta.appendChild(el("span", "", m.contact));
          if (m.subject) meta.appendChild(el("span", "", m.subject));
          c.appendChild(meta);
          if (m.message) c.appendChild(el("p", "admin-card__line", m.message));
          c.appendChild(el("p", "admin-card__date", fmtDate(m.createdAt)));
          var acts = el("div", "admin-card__acts");
          if ((m.status || "جديد") !== "تم الرد") {
            var done = el("button", "btn btn--ghost btn--sm", "تم الرد");
            done.type = "button";
            done.addEventListener("click", function () {
              done.disabled = true;
              fbRef.firestore().collection("malek_messages").doc(m.id).update({ status: "تم الرد" })
                .then(function () { m.status = "تم الرد"; render(); })
                .catch(function () { done.disabled = false; });
            });
            acts.appendChild(done);
          }
          var del = el("button", "btn btn--ghost btn--sm", "حذف");
          del.type = "button";
          del.addEventListener("click", function () {
            if (!window.confirm("تأكيد حذف الرسالة؟")) return;
            del.disabled = true;
            fbRef.firestore().collection("malek_messages").doc(m.id).delete()
              .then(function () {
                messages = messages.filter(function (x) { return x.id !== m.id; });
                render();
              })
              .catch(function () { del.disabled = false; });
          });
          acts.appendChild(del);
          c.appendChild(acts);
          list.appendChild(c);
        });
      }
      search.addEventListener("input", apply);
      apply();
    }

    function csvDownload(head, rows, name) {
      var lines = [head.join(",")];
      rows.forEach(function (cells) {
        lines.push(cells.map(function (c) {
          var s = (c == null ? "" : String(c)).replace(/"/g, '""');
          return '"' + s + '"';
        }).join(","));
      });
      var blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name + "-" + new Date().toISOString().slice(0, 10) + ".csv";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    }

    function exportVolunteersCSV(data) {
      csvDownload(
        ["التاريخ", "الاسم", "الموبايل", "المجال", "المنطقة", "المواعيد", "ملاحظات", "الحالة"],
        data.map(function (r) {
          return [fmtDate(r.createdAt), r.name, r.phone, r.field, r.area, (r.avail || []).join(" / "), r.notes, r.status || "جديد"];
        }),
        "malek-volunteers"
      );
    }
    function exportRegistrationsCSV(data) {
      csvDownload(
        ["التاريخ", "رقم التسجيل", "الاسم", "الموبايل", "الرقم القومي", "النوع", "المحافظة", "المركز", "المجال", "السن", "النوع الاجتماعى", "الإيميل", "ملاحظات", "صورة", "الحالة"],
        data.map(function (r) {
          return [fmtDate(r.createdAt), regRef(r.id), r.name, r.phone, r.nationalId, r.kind, r.governorate, r.markaz, r.field, r.age, r.gender, r.email, r.notes, r.photoId ? "موجودة" : "لا", r.status || "جديد"];
        }),
        "malek-registrations"
      );
    }
    function exportStatsCSV(data) {
      csvDownload(
        ["التاريخ", "النوع", "الصفحة/الحدث", "العدد"],
        data.map(function (s) { return [s.date, s.kind, s.page, s.count]; }),
        "malek-stats"
      );
    }

    var ADMIN_EMAIL = "mahmoudtlahy+malek@gmail.com";

    function setStatus(node, msg, isErr) {
      if (!node) return;
      node.textContent = msg || "";
      node.classList.toggle("is-error", !!isErr);
      if (msg) node.classList.add("is-visible");
    }

    function showLoginForm(msg) {
      card.innerHTML =
        '<h2 style="font-size:1.4rem;margin-bottom:6px">تسجيل الدخول</h2>' +
        '<p class="muted" style="margin-bottom:20px;font-size:.9rem">ادخل بكلمة سر الإدارة.</p>' +
        '<form id="ad-form" novalidate>' +
        '<div class="field"><label for="ad-email">الإيميل</label><input id="ad-email" type="email" dir="ltr" value="' + ADMIN_EMAIL + '" readonly></div>' +
        '<div class="field"><label for="ad-pass">كلمة السر</label><input id="ad-pass" type="password" dir="ltr" autocomplete="current-password"></div>' +
        '<button class="btn" type="submit" style="width:100%">دخول</button>' +
        '<div class="form-status" data-status role="status" aria-live="polite"></div>' +
        '</form>';
      var form = card.querySelector("#ad-form");
      var st = form.querySelector("[data-status]");
      if (msg) setStatus(st, msg, true);
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var pass = form.querySelector("#ad-pass").value;
        if (!pass) { setStatus(st, "اكتب كلمة السر الأول.", true); return; }
        var btn = form.querySelector("[type=submit]");
        btn.disabled = true;
        setStatus(st, "بنتحقق...");
        loadSDK().then(function (fb) {
          return fb.auth().signInWithEmailAndPassword(ADMIN_EMAIL, pass);
        }).then(function () {
          setStatus(st, "");
        }).catch(function (err) {
          var c = (err && err.code) || "";
          if (c.indexOf("wrong-password") > -1 || c.indexOf("invalid-credential") > -1 || c.indexOf("user-not-found") > -1) {
            setStatus(st, "كلمة السر غلط. جرّب تاني.", true);
          } else if (c.indexOf("too-many-requests") > -1) {
            setStatus(st, "محاولات كتير. استنى شوية وجرّب تاني.", true);
          } else {
            setStatus(st, "الدخول ماحصلش. جرّب تاني.", true);
          }
        }).then(function () { btn.disabled = false; });
      });
    }

    function showSetupForm(msg) {
      card.innerHTML =
        '<h2 style="font-size:1.4rem;margin-bottom:6px">أول دخول — اعمل كلمة سر الإدارة</h2>' +
        '<p class="muted" style="margin-bottom:20px;font-size:.9rem">مرة واحدة بس. كلمة السر بتتخزن مشفّرة ومحدش يقدر يشوفها — ولا احنا.</p>' +
        '<form id="ad-form" novalidate>' +
        '<div class="field"><label for="ad-email">الإيميل</label><input id="ad-email" type="email" dir="ltr" value="' + ADMIN_EMAIL + '" readonly></div>' +
        '<div class="field"><label for="ad-pass">كلمة السر</label><input id="ad-pass" type="password" dir="ltr" autocomplete="new-password"></div>' +
        '<div class="field"><label for="ad-pass2">تأكيد كلمة السر</label><input id="ad-pass2" type="password" dir="ltr" autocomplete="new-password"></div>' +
        '<button class="btn" type="submit" style="width:100%">احفظ وادخل</button>' +
        '<div class="form-status" data-status role="status" aria-live="polite"></div>' +
        '</form>';
      var form = card.querySelector("#ad-form");
      var st = form.querySelector("[data-status]");
      if (msg) setStatus(st, msg, true);
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var p1 = form.querySelector("#ad-pass").value;
        var p2 = form.querySelector("#ad-pass2").value;
        if (p1.length < 8) { setStatus(st, "كلمة السر لازم ٨ حروف أو أكتر.", true); return; }
        if (p1 !== p2) { setStatus(st, "كلمتين السر مش متطابقتين.", true); return; }
        var btn = form.querySelector("[type=submit]");
        btn.disabled = true;
        setStatus(st, "بنحفظ...");
        loadSDK().then(function (fb) {
          fbRef = fb;
          return fb.auth().createUserWithEmailAndPassword(ADMIN_EMAIL, p1);
        }).then(function () {
          return fbRef.firestore().collection("malek_settings").doc("admin").set({
            email: ADMIN_EMAIL,
            configuredAt: fbRef.firestore.FieldValue.serverTimestamp()
          }, { merge: true });
        }).then(function () {
          setStatus(st, "");
        }).catch(function (err) {
          var c = (err && err.code) || "";
          if (c.indexOf("email-already-in-use") > -1) { showLoginForm("الحساب موجود بالفعل — ادخل بكلمة السر."); return; }
          if (c.indexOf("weak-password") > -1) { setStatus(st, "كلمة السر ضعيفة. جرّب واحدة أقوى.", true); return; }
          setStatus(st, "الحفظ ماحصلش. جرّب تاني.", true);
        }).then(function () { btn.disabled = false; });
      });
    }

    function loadData() {
      var db = fbRef.firestore();
      var p1 = db.collection("malek_volunteers").orderBy("createdAt", "desc").limit(500).get()
        .then(function (snap) {
          volunteers = snap.docs.map(function (d) { var v = d.data(); v.id = d.id; return v; });
        }).catch(function () { volunteers = []; });
      var p2 = db.collection("malek_stats").orderBy("date", "desc").limit(4000).get()
        .then(function (snap) {
          stats = snap.docs.map(function (d) { return d.data(); });
        }).catch(function () { stats = []; });
      var p3 = db.collection("malek_messages").orderBy("createdAt", "desc").limit(300).get()
        .then(function (snap) {
          messages = snap.docs.map(function (d) { var v = d.data(); v.id = d.id; return v; });
        }).catch(function () { messages = []; });
      var p4 = db.collection("malek_registrations").orderBy("createdAt", "desc").limit(500).get()
        .then(function (snap) {
          registrations = snap.docs.map(function (d) { var v = d.data(); v.id = d.id; return v; });
        }).catch(function () { registrations = []; });
      return Promise.all([p1, p2, p3, p4]);
    }

    loadSDK().then(function (fb) {
      fbRef = fb;
      fb.auth().onAuthStateChanged(function (user) {
        if (!user) {
          card.hidden = false;
          app.hidden = true;
          fb.firestore().collection("malek_settings").doc("admin").get()
            .then(function (d) {
              if (!d.exists) { showSetupForm(); return; }
              return fb.auth().fetchSignInMethodsForEmail(ADMIN_EMAIL)
                .then(function (m) { if (!m || !m.length) showSetupForm(); else showLoginForm(); })
                .catch(function () { showLoginForm(); });
            })
            .catch(function () { showLoginForm(); });
          return;
        }
        card.hidden = true;
        app.hidden = false;
        app.innerHTML = "";
        app.appendChild(el("p", "admin-empty", "بنحمّل البيانات..."));
        loadData().then(function () { render(); });
      });
    }).catch(function () {
      card.innerHTML = '<p class="admin-empty">تعذر تحميل مكتبة الدخول. اتأكد من الاتصال بالإنترنت.</p>';
    });
  }

  /* ===== تشغيل ===== */
  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    wireVolunteerForm();
    wireContactForm();
    wireRegisterForm();
    wireDownloads();
    wireAdmin();
    logPageView();
  }
  window.addEventListener("hashchange", logPageView);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
