"use strict";

/* ==========================================================
   إعدادات الاتصال بالباك اند — عدّلها لما أنس يثبّت الأسماء
   ========================================================== */
const CONFIG = {
  API_BASE: "http://localhost:8000",
  ENDPOINTS: {
    login: "/auth/login",       // POST  { identifier, password }
    register: "/auth/register", // POST  { name, password, email?, phone? }
    logout: "/auth/logout",     // POST
    me: "/auth/me",             // GET   يرجّع بيانات المستخدم الحالي
  },
  MAX_ATTEMPTS: 3,              // محاولات الدخول الفاشلة
  LOCK_MS: 2 * 60 * 1000,       // مدة الحظر: دقيقتين
};

/* ==========================================================
   أدوات مساعدة (كل النصوص بتتعرض بـ textContent بس)
   ========================================================== */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function normalizeDigits(str) {
  return str
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function showNotice(node, message, type) {
  node.textContent = message;
  node.classList.remove("error", "success");
  if (type) node.classList.add(type);
  node.hidden = !message;
}

function messageFrom(data, fallback) {
  if (data && typeof data.detail === "string") return data.detail;
  if (data && typeof data.message === "string") return data.message;
  return fallback;
}

async function api(path, options = {}) {
  const res = await fetch(CONFIG.API_BASE + path, {
    credentials: "include", // عشان الكوكي يتبعت ويتستقبل
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  let data = null;
  try { data = await res.json(); } catch { /* الرد مش JSON */ }
  return { ok: res.ok, status: res.status, data, res };
}

/* ==========================================================
   قواعد الفحص (لازم أنس يعمل نفس القواعد في الباك)
   ========================================================== */
const PASSWORD_CHARS = /^[A-Za-z0-9!@#$%^&*_\-.]+$/;

const RULES = {
  name(v) {
    const s = v.trim().replace(/\s+/g, " ");
    if (s.length < 2 || s.length > 50) return "الاسم لازم يكون من 2 إلى 50 حرف";
    if (!/^[\u0600-\u06FFa-zA-Z ]+$/.test(s)) return "الاسم يقبل حروف عربي أو إنجليزي ومسافات بس";
    return "";
  },
  email(v) {
    const s = v.trim();
    if (s.length > 100) return "الإيميل طويل أوي (الحد 100 حرف)";
    if (!/^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/.test(s)) return "اكتب إيميل صحيح، مثلاً name@example.com";
    return "";
  },
  phone(v) {
    const s = normalizeDigits(v).replace(/[\s-]/g, "");
    if (!/^01[0125]\d{8}$/.test(s)) return "رقم الهاتف لازم يكون 11 رقم مصري بيبدأ بـ 01";
    return "";
  },
  identifier(v) {
    return v.includes("@") ? RULES.email(v) : RULES.phone(v);
  },
  password(v) {
    if (v.length < 8 || v.length > 64) return "كلمة المرور من 8 إلى 64 حرف";
    if (!PASSWORD_CHARS.test(v)) return "كلمة المرور تقبل حروف إنجليزي وأرقام ورموز (!@#$%^&*_-.) بس";
    if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return "كلمة المرور لازم فيها حرف إنجليزي ورقم على الأقل";
    return "";
  },
  loginPassword(v) {
    if (v.length < 8 || v.length > 64) return "كلمة المرور من 8 إلى 64 حرف";
    if (!PASSWORD_CHARS.test(v)) return "كلمة المرور فيها رموز غير مسموحة";
    return "";
  },
  message(v) {
    const s = v.trim();
    if (s.length < 5 || s.length > 500) return "الرسالة من 5 إلى 500 حرف";
    return "";
  },
};

function setFieldError(input, message) {
  const holder = input.closest("label");
  const err = holder ? $(".field-error", holder) : null;
  if (err) err.textContent = message;
  input.classList.toggle("invalid", Boolean(message));
  input.setAttribute("aria-invalid", message ? "true" : "false");
  return !message;
}

function validateField(input) {
  const optional = input.dataset.optional === "true";
  let message = "";
  if (!input.value.trim()) {
    message = optional ? "" : "الحقل ده مطلوب";
  } else {
    message = RULES[input.dataset.rule](input.value);
  }
  return setFieldError(input, message);
}

function validateForm(form) {
  let firstBad = null;
  $$("[data-rule]", form).forEach((input) => {
    if (!validateField(input) && !firstBad) firstBad = input;
  });
  if (firstBad) firstBad.focus();
  return !firstBad;
}

document.addEventListener("focusout", (e) => {
  if (e.target.matches && e.target.matches("[data-rule]")) validateField(e.target);
});
document.addEventListener("input", (e) => {
  if (e.target.matches && e.target.matches("[data-rule].invalid")) validateField(e.target);
});

/* ==========================================================
   التنقل بين الأقسام
   ========================================================== */
const VIEWS = ["home", "products", "offers", "about", "contact", "login", "register"];

function show(view) {
  if (!VIEWS.includes(view)) view = "home";
  $$("[data-view]").forEach((section) => { section.hidden = section.dataset.view !== view; });
  $$(".nav-link").forEach((btn) => btn.classList.toggle("active", btn.dataset.go === view));
  window.scrollTo(0, 0);
}

function go(view) {
  if (location.hash.slice(1) === view) show(view);
  else location.hash = view;
}

window.addEventListener("hashchange", () => show(location.hash.slice(1)));

document.addEventListener("click", (e) => {
  const target = e.target.closest("[data-go]");
  if (target) {
    e.preventDefault();
    go(target.dataset.go);
  }
});

/* ==========================================================
   المنتجات (بيانات تجريبية لحد ما الباك يجهز)
   ========================================================== */
const CATEGORIES = [
  { name: "إلكترونيات", icon: "▣" },
  { name: "أزياء", icon: "◇" },
  { name: "المنزل", icon: "⌂" },
  { name: "إكسسوارات", icon: "☆" },
];

const PRODUCTS = [
  { name: "سماعة بلوتوث", category: "إلكترونيات", price: 899, emoji: "🎧", color: "blue", badge: "خصم 20%", sale: true },
  { name: "لابتوب", category: "إلكترونيات", price: 18500, emoji: "💻", color: "sand" },
  { name: "يد تحكم ألعاب", category: "إلكترونيات", price: 1299, emoji: "🎮", color: "mint" },
  { name: "ساعة ذكية", category: "إلكترونيات", price: 1499, emoji: "⌚", color: "lilac", badge: "جديد" },
  { name: "تيشيرت قطن", category: "أزياء", price: 249, emoji: "👕", color: "sand" },
  { name: "حذاء رياضي", category: "أزياء", price: 799, emoji: "👟", color: "blue", badge: "خصم 15%", sale: true },
  { name: "جاكيت شتوي", category: "أزياء", price: 1199, emoji: "🧥", color: "lilac" },
  { name: "مصباح مكتب", category: "المنزل", price: 349, emoji: "💡", color: "mint" },
  { name: "كوب حراري", category: "المنزل", price: 199, emoji: "☕", color: "sand", badge: "جديد" },
  { name: "نظارة شمس", category: "إكسسوارات", price: 299, emoji: "🕶️", color: "blue" },
  { name: "حقيبة ظهر", category: "إكسسوارات", price: 549, emoji: "🎒", color: "lilac", badge: "خصم 25%", sale: true },
  { name: "محفظة جلد", category: "إكسسوارات", price: 179, emoji: "👛", color: "mint" },
];

const state = { category: null, query: "", user: null };

function productCard(p) {
  const card = el("article", "product-card");

  const image = el("div", "product-image " + p.color);
  image.append(el("span", "product-emoji", p.emoji));
  if (p.badge) image.append(el("span", "product-badge", p.badge));

  const info = el("div", "product-info");
  const price = el("strong", null, p.price.toLocaleString("ar-EG") + " ");
  price.append(el("small", null, "ج.م"));
  const add = el("button", "add-button", "أضف للسلة");
  add.type = "button";
  add.addEventListener("click", () => {
    const added = add.classList.toggle("added");
    add.textContent = added ? "تمت الإضافة ✓" : "أضف للسلة";
  });
  info.append(el("div", "product-category", p.category), el("h3", null, p.name), price, add);

  card.append(image, info);
  return card;
}

function fillGrid(container, items) {
  container.replaceChildren(...items.map(productCard));
}

function renderProducts() {
  const q = state.query.toLowerCase();
  const items = PRODUCTS.filter((p) =>
    (!state.category || p.category === state.category) &&
    (!q || p.name.toLowerCase().includes(q))
  );
  fillGrid($("#productGrid"), items);
  $("#productsTitle").textContent = state.category || "كل المنتجات";
  $("#productsCount").textContent = items.length + " منتج";
  $("#emptyState").hidden = items.length > 0;
  $("#clearFilter").hidden = !state.category && !state.query;
  $("#clearSearch").hidden = !state.query;
  $$(".category-card").forEach((c) => c.classList.toggle("selected", c.dataset.cat === state.category));
}

function buildCategories() {
  const grid = $("#categoryGrid");
  CATEGORIES.forEach((c) => {
    const btn = el("button", "category-card");
    btn.type = "button";
    btn.dataset.cat = c.name;
    btn.append(el("span", "category-icon", c.icon), el("span", null, c.name));
    btn.addEventListener("click", () => {
      state.category = c.name;
      renderProducts();
      go("products");
    });
    grid.append(btn);
  });
}

$("#searchInput").addEventListener("input", (e) => {
  state.query = e.target.value.trim().slice(0, 50);
  renderProducts();
});
$("#clearSearch").addEventListener("click", () => {
  $("#searchInput").value = "";
  state.query = "";
  renderProducts();
});
$("#clearFilter").addEventListener("click", () => {
  $("#searchInput").value = "";
  state.query = "";
  state.category = null;
  renderProducts();
});

/* ==========================================================
   حالة المستخدم (الكوكي HttpOnly، فمفيش توكن بنخزنه)
   ========================================================== */
function renderAuthButton() {
  $("#authButton").textContent = state.user
    ? "خروج (" + state.user.slice(0, 14) + ")"
    : "دخول / حساب جديد";
}

async function loadUser() {
  try {
    const r = await api(CONFIG.ENDPOINTS.me);
    state.user = r.ok ? String((r.data && (r.data.name || (r.data.user && r.data.user.name))) || "حسابي") : null;
  } catch {
    state.user = null; // الباك مش شغال
  }
  renderAuthButton();
}

$("#authButton").addEventListener("click", async () => {
  if (!state.user) return go("login");
  try { await api(CONFIG.ENDPOINTS.logout, { method: "POST" }); } catch { /* نكمل */ }
  state.user = null;
  renderAuthButton();
  go("home");
});

/* ==========================================================
   حظر الدخول بعد 3 محاولات فاشلة (تجربة استخدام فقط،
   الحظر الحقيقي لازم يكون في الباك ويرجّع 429)
   ========================================================== */
const LOCK_KEY = "kaviro_lock_until";
let failedAttempts = 0;
let lockTimer = null;

function getLockUntil() {
  try { return Number(localStorage.getItem(LOCK_KEY)) || 0; } catch { return 0; }
}
function setLockUntil(t) {
  try { t ? localStorage.setItem(LOCK_KEY, String(t)) : localStorage.removeItem(LOCK_KEY); } catch { /* تجاهل */ }
}
function formatTime(ms) {
  const s = Math.ceil(ms / 1000);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function updateLockUI() {
  const btn = $("#loginSubmit");
  const left = getLockUntil() - Date.now();
  if (left > 0) {
    btn.disabled = true;
    btn.textContent = "محظور مؤقتاً، حاول بعد " + formatTime(left);
    if (!lockTimer) lockTimer = setInterval(updateLockUI, 1000);
  } else {
    btn.disabled = false;
    btn.textContent = "تسجيل الدخول";
    clearInterval(lockTimer);
    lockTimer = null;
    if (getLockUntil()) { setLockUntil(0); failedAttempts = 0; }
  }
}

function lockLogin(ms) {
  setLockUntil(Date.now() + ms);
  failedAttempts = 0;
  updateLockUI();
}

/* ==========================================================
   النماذج
   ========================================================== */
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const notice = $("#loginNotice");
  if (getLockUntil() > Date.now()) return;
  if (!validateForm(form)) return;

  let identifier = form.identifier.value.trim();
  if (!identifier.includes("@")) identifier = normalizeDigits(identifier).replace(/[\s-]/g, "");
  const password = form.password.value;

  $("#loginSubmit").disabled = true;
  showNotice(notice, "", "");
  try {
    const r = await api(CONFIG.ENDPOINTS.login, {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    });
    if (r.ok) {
      failedAttempts = 0;
      form.reset();
      await loadUser();
      go("home");
    } else if (r.status === 429) {
      const retry = Number(r.res.headers.get("Retry-After"));
      lockLogin(retry > 0 ? retry * 1000 : CONFIG.LOCK_MS);
      showNotice(notice, "محاولات كتير. جرّب بعد شوية.", "error");
    } else if (r.status === 400 || r.status === 401 || r.status === 403) {
      failedAttempts += 1;
      if (failedAttempts >= CONFIG.MAX_ATTEMPTS) {
        lockLogin(CONFIG.LOCK_MS);
        showNotice(notice, "3 محاولات فاشلة. اتحظرت دقيقتين.", "error");
      } else {
        showNotice(notice, "بيانات الدخول غير صحيحة. باقي " + (CONFIG.MAX_ATTEMPTS - failedAttempts) + " محاولة.", "error");
      }
    } else {
      showNotice(notice, messageFrom(r.data, "حصل خطأ، جرّب تاني."), "error");
    }
  } catch {
    showNotice(notice, "مش قادر أوصل للسيرفر. اتأكد إن الباك شغال.", "error");
  } finally {
    updateLockUI();
  }
});

$("#registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const notice = $("#registerNotice");
  if (!validateForm(form)) return;

  const email = form.email.value.trim();
  const phone = normalizeDigits(form.phone.value).replace(/[\s-]/g, "");
  if (!email && !phone) {
    setFieldError(form.email, "اكتب إيميل أو رقم هاتف على الأقل");
    form.email.focus();
    return;
  }

  const payload = { name: form.name.value.trim().replace(/\s+/g, " "), password: form.password.value };
  if (email) payload.email = email;
  if (phone) payload.phone = phone;

  const btn = $("#registerSubmit");
  btn.disabled = true;
  showNotice(notice, "", "");
  try {
    const r = await api(CONFIG.ENDPOINTS.register, { method: "POST", body: JSON.stringify(payload) });
    if (r.ok) {
      form.reset();
      showNotice(notice, "تم إنشاء الحساب بنجاح. هتتحول لتسجيل الدخول...", "success");
      setTimeout(() => { showNotice(notice, "", ""); go("login"); }, 1500);
    } else if (r.status === 409) {
      showNotice(notice, messageFrom(r.data, "الإيميل أو رقم الهاتف مسجل قبل كده."), "error");
    } else if (r.status === 422) {
      showNotice(notice, "راجع البيانات اللي كتبتها.", "error");
    } else {
      showNotice(notice, messageFrom(r.data, "حصل خطأ، جرّب تاني."), "error");
    }
  } catch {
    showNotice(notice, "مش قادر أوصل للسيرفر. اتأكد إن الباك شغال.", "error");
  } finally {
    btn.disabled = false;
  }
});

$("#contactForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  if (!validateForm(form)) return;
  // لسه مفيش endpoint للتواصل في الباك، فده عرض تجريبي بس
  form.reset();
  showNotice($("#contactNotice"), "تم تجهيز رسالتك (تجريبي: لسه مش متوصلة بالباك).", "success");
});

$("#forgotButton").addEventListener("click", () => {
  showNotice($("#loginNotice"), "استعادة كلمة المرور لسه مش متاحة.", "error");
});
$$("[data-social]").forEach((btn) => btn.addEventListener("click", () => {
  showNotice($("#loginNotice"), "تسجيل الدخول بحساب خارجي لسه مش متاح.", "error");
}));

/* ==========================================================
   التشغيل
   ========================================================== */
buildCategories();
renderProducts();
fillGrid($("#offersGrid"), PRODUCTS.filter((p) => p.sale));
show(location.hash.slice(1));
updateLockUI();
loadUser();
