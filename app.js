// ==========================================================
// منطق متجر مُريح — دروبشيبنج مجاني مع الدفع عند الاستلام + واتساب
// ==========================================================

(function () {
  const STORAGE_KEY_DATA = "mureeh_store_data_v1";
  const STORAGE_KEY_CART = "mureeh_store_cart_v1";
  const STORAGE_KEY_ORDERS = "mureeh_store_orders_v1";

  const clone = (obj) => JSON.parse(JSON.stringify(obj));

  function loadStoreData() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DATA);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.settings && Array.isArray(parsed.products)) {
          return parsed;
        }
      }
    } catch (_) {}
    return clone(window.DEFAULT_STORE_DATA);
  }

  function loadCart() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CART);
      return saved ? JSON.parse(saved) : [];
    } catch (_) {
      return [];
    }
  }

  function loadOrders() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ORDERS);
      return saved ? JSON.parse(saved) : [];
    } catch (_) {
      return [];
    }
  }

  let store = loadStoreData();
  let cart = loadCart();
  let orders = loadOrders();
  let activeCategory = "all";
  let sortBy = "popular";
  let activeAdminTab = "settings";
  let toastTimer = null;

  // Helpers
  const $ = (sel) => document.querySelector(sel);
  const esc = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const money = (num) => {
    const val = Math.round(Number(num) || 0);
    return `${val.toLocaleString("en-US")} ${store.settings.currency}`;
  };

  function discountPercent(p) {
    if (!p.comparePrice || p.comparePrice <= p.price) return 0;
    return Math.round(((p.comparePrice - p.price) / p.comparePrice) * 100);
  }

  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function saveStore() {
    localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(store));
  }

  function saveCart() {
    localStorage.setItem(STORAGE_KEY_CART, JSON.stringify(cart));
    renderCartCount();
  }

  function saveOrders() {
    localStorage.setItem(STORAGE_KEY_ORDERS, JSON.stringify(orders));
  }

  function cleanWaNumber(num) {
    return String(num || "").replace(/[^\d]/g, "");
  }

  function buildWaLink(text) {
    const num = cleanWaNumber(store.settings.whatsappNumber) || "201555042699";
    return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  }

  function getCartTotals(shippingFee = null) {
    let itemsCount = 0;
    let subtotal = 0;
    let costTotal = 0;

    cart.forEach((item) => {
      const p = store.products.find((x) => x.id === item.id);
      if (!p) return;
      itemsCount += item.qty;
      subtotal += p.price * item.qty;
      costTotal += (Number(p.supplierCost) || 0) * item.qty;
    });

    const bundlePct = Number(store.settings.bundleDiscountPercent) || 0;
    const bundleDiscount = itemsCount >= 2 ? Math.round((subtotal * bundlePct) / 100) : 0;
    const afterDiscount = Math.max(0, subtotal - bundleDiscount);
    const freeThreshold = Number(store.settings.freeShippingThreshold) || 0;
    const qualifiesFreeShip = freeThreshold > 0 && afterDiscount >= freeThreshold;
    const shipping = shippingFee === null ? null : qualifiesFreeShip ? 0 : Number(shippingFee);
    const total = shipping === null ? afterDiscount : afterDiscount + shipping;
    const estProfit = afterDiscount - costTotal;

    return {
      itemsCount,
      subtotal,
      bundlePct,
      bundleDiscount,
      afterDiscount,
      freeThreshold,
      qualifiesFreeShip,
      shipping,
      total,
      costTotal,
      estProfit
    };
  }

  // Branding & Static Sections
  function renderBrandAndText() {
    const s = store.settings;
    document.title = `${s.storeName} | ${s.storeTagline}`;
    $("#announcementBar").textContent = s.announcementText;
    $("#brandName").textContent = s.storeName;
    $("#brandMark").textContent = (s.storeName || "م").trim().charAt(0);
    $("#brandTagline").textContent = s.storeTagline;
    $("#heroTitle").textContent = s.heroTitle;
    $("#heroSubtitle").textContent = s.heroSubtitle;
    $("#heroBundleHint").textContent = `✓ خصم ${s.bundleDiscountPercent}% عند شراء قطعتين`;
    $("#trustFreeShip").textContent = `شحن سريع لباب البيت ومجاني للطلبات فوق ${money(s.freeShippingThreshold)}.`;
    $("#bundleTitle").textContent = `باقة المنزل والمطبخ الذكي — خصم ${s.bundleDiscountPercent}% + شحن مجاني`;
    $("#footerBrand").textContent = s.storeName;
    $("#footerCopy").textContent = `© 2026 متجر ${s.storeName} — جميع الحقوق محفوظة.`;
    $("#footerSocials").textContent = `إنستجرام / تيك توك: ${s.instagramHandle || "@mureeh.eg"}`;
    $("#footerWaNumber").textContent = `واتساب: ${cleanWaNumber(s.whatsappNumber)}`;
    $("#reviewsNote").style.display = s.demoNotice ? "block" : "none";

    const helloMsg = `مرحباً ${s.storeName}، أريد الاستفسار عن المنتجات المتوفرة وطلب أوردر.`;
    const waUrl = buildWaLink(helloMsg);
    ["#heroWhatsappBtn", "#footerWhatsappBtn", "#waFloatBtn"].forEach((id) => {
      const el = $(id);
      if (el) {
        el.href = waUrl;
        el.target = "_blank";
        el.rel = "noopener noreferrer";
      }
    });
  }

  function renderCategories() {
    const wrap = $("#filterTabs");
    wrap.innerHTML = store.categories
      .map(
        (cat) => `
      <button type="button" role="tab" aria-selected="${activeCategory === cat.id}" class="filter-tab ${
          activeCategory === cat.id ? "active" : ""
        }" data-cat="${esc(cat.id)}">
        ${esc(cat.label)}
      </button>`
      )
      .join("");

    wrap.querySelectorAll(".filter-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCategory = btn.dataset.cat;
        renderCategories();
        renderProducts();
      });
    });
  }

  function renderProducts() {
    const grid = $("#productGrid");
    let list = store.products.filter((p) => activeCategory === "all" || p.category === activeCategory);

    if (sortBy === "price-asc") list.sort((a, b) => a.price - b.price);
    else if (sortBy === "price-desc") list.sort((a, b) => b.price - a.price);
    else if (sortBy === "rating") list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else list.sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0));

    if (!list.length) {
      grid.innerHTML = `<p style="grid-column:1/-1;text-align:center;color:var(--ink-muted);padding:2rem;">لا توجد منتجات في هذا التصنيف حالياً.</p>`;
      return;
    }

    grid.innerHTML = list
      .map((p) => {
        const disc = discountPercent(p);
        const catObj = store.categories.find((c) => c.id === p.category);
        return `
        <article class="product-card" data-id="${esc(p.id)}">
          <div class="product-media" data-qv="${esc(p.id)}">
            <img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" />
            <div class="product-badges">
              <div>${p.badge ? `<span class="badge badge-accent">${esc(p.badge)}</span>` : ""}</div>
              <div>${disc > 0 ? `<span class="badge badge-discount">وفّر ${disc}%</span>` : ""}</div>
            </div>
          </div>
          <div class="product-body">
            <div class="product-meta">
              <span>${esc(catObj ? catObj.label : "منتج مختار")}</span>
              <span class="rating">★ ${Number(p.rating || 4.8).toFixed(1)} <span>(${Number(p.reviewsCount || 0)})</span></span>
            </div>
            <h3 class="product-title" data-qv="${esc(p.id)}">${esc(p.name)}</h3>
            <p class="product-desc">${esc(p.shortDesc)}</p>
            <div class="product-price-row">
              <span class="price-now">${money(p.price)}</span>
              ${
                p.comparePrice > p.price
                  ? `<span class="price-old">${money(p.comparePrice)}</span>`
                  : ""
              }
            </div>
            <div class="product-actions">
              <button type="button" class="btn btn-primary btn-sm" data-add="${esc(p.id)}">أضف للسلة</button>
              <button type="button" class="btn btn-ghost btn-sm" data-qv="${esc(p.id)}">التفاصيل</button>
            </div>
          </div>
        </article>`;
      })
      .join("");

    grid.querySelectorAll("[data-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = store.products.find((x) => x.id === btn.dataset.add);
        if (!p) return;
        addToCart(p.id, (p.variants && p.variants[0]) || "القياسي", 1);
      });
    });

    grid.querySelectorAll("[data-qv]").forEach((el) => {
      el.addEventListener("click", () => openQuickView(el.dataset.qv));
    });
  }

  function renderReviews() {
    $("#reviewsGrid").innerHTML = (store.reviews || [])
      .map(
        (r) => `
      <article class="review-card">
        <div class="review-stars" aria-label="${r.rating} نجوم">${"★".repeat(r.rating || 5)}</div>
        <p class="review-text">"${esc(r.text)}"</p>
        <div class="review-author">
          <strong>${esc(r.name)} — ${esc(r.city)}</strong>
          <span>${esc(r.product)}</span>
        </div>
      </article>`
      )
      .join("");
  }

  function renderFaqs() {
    const wrap = $("#faqList");
    wrap.innerHTML = (store.faqs || [])
      .map(
        (f, idx) => `
      <div class="faq-item ${idx === 0 ? "open" : ""}">
        <button type="button" class="faq-q" aria-expanded="${idx === 0}">
          <span>${esc(f.q)}</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </button>
        <div class="faq-a">${esc(f.a)}</div>
      </div>`
      )
      .join("");

    wrap.querySelectorAll(".faq-q").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = btn.closest(".faq-item");
        const isOpen = item.classList.toggle("open");
        btn.setAttribute("aria-expanded", String(isOpen));
      });
    });
  }

  // Cart Logic
  function renderCartCount() {
    const totalQty = cart.reduce((acc, item) => acc + item.qty, 0);
    $("#cartCount").textContent = String(totalQty);
  }

  function addToCart(productId, variant, qty = 1, openDrawer = true) {
    const p = store.products.find((x) => x.id === productId);
    if (!p) return;
    const key = `${productId}__${variant}`;
    const existing = cart.find((i) => i.key === key);
    if (existing) existing.qty += qty;
    else cart.push({ key, id: productId, variant, qty });
    saveCart();
    renderCartDrawer();
    showToast(`تمت إضافة "${p.name}" إلى السلة`);
    if (openDrawer) openOverlay("cartDrawer");
  }

  function updateQty(key, delta) {
    const item = cart.find((i) => i.key === key);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) cart = cart.filter((i) => i.key !== key);
    saveCart();
    renderCartDrawer();
  }

  function removeItem(key) {
    cart = cart.filter((i) => i.key !== key);
    saveCart();
    renderCartDrawer();
  }

  function renderCartDrawer() {
    const body = $("#cartDrawerBody");
    const footer = $("#cartDrawerFooter");
    const totals = getCartTotals(null);

    if (!cart.length) {
      body.innerHTML = `
        <div class="cart-empty">
          <p style="font-size:1rem;font-weight:700;color:var(--ink);margin-bottom:0.35rem;">سلة التسوق فارغة حالياً</p>
          <p style="font-size:0.86rem;margin-bottom:1.25rem;">أضف منتجاتك المفضلة واستفد من الدفع عند الاستلام.</p>
          <button type="button" class="btn btn-primary btn-sm" id="cartBrowseBtn">تصفح المنتجات</button>
        </div>`;
      footer.innerHTML = "";
      const browseBtn = $("#cartBrowseBtn");
      if (browseBtn) browseBtn.addEventListener("click", closeAllOverlays);
      return;
    }

    const remain = Math.max(0, totals.freeThreshold - totals.afterDiscount);
    const pct = totals.freeThreshold > 0 ? Math.min(100, (totals.afterDiscount / totals.freeThreshold) * 100) : 100;

    body.innerHTML = `
      ${
        totals.freeThreshold > 0
          ? `<div class="free-ship-bar">
              ${
                remain > 0
                  ? `أضف بقيمة ${money(remain)} للحصول على شحن مجاني!`
                  : `مبروك! طلبك مؤهل للشحن المجاني لباب البيت.`
              }
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            </div>`
          : ""
      }
      ${cart
        .map((item) => {
          const p = store.products.find((x) => x.id === item.id);
          if (!p) return "";
          return `
          <div class="cart-item">
            <img src="${esc(p.image)}" alt="${esc(p.name)}" />
            <div>
              <div class="cart-item-title">${esc(p.name)}</div>
              <div class="cart-item-variant">الاختيار: ${esc(item.variant)}</div>
              <div style="font-weight:800;font-size:0.9rem;">${money(p.price * item.qty)}</div>
              <div class="cart-item-bottom">
                <div class="qty-control">
                  <button type="button" data-qty-minus="${esc(item.key)}" aria-label="إنقاص">−</button>
                  <span>${item.qty}</span>
                  <button type="button" data-qty-plus="${esc(item.key)}" aria-label="زيادة">+</button>
                </div>
                <button type="button" class="remove-btn" data-remove="${esc(item.key)}">حذف</button>
              </div>
            </div>
          </div>`;
        })
        .join("")}
    `;

    body.querySelectorAll("[data-qty-minus]").forEach((b) =>
      b.addEventListener("click", () => updateQty(b.dataset.qtyMinus, -1))
    );
    body.querySelectorAll("[data-qty-plus]").forEach((b) =>
      b.addEventListener("click", () => updateQty(b.dataset.qtyPlus, 1))
    );
    body.querySelectorAll("[data-remove]").forEach((b) =>
      b.addEventListener("click", () => removeItem(b.dataset.remove))
    );

    footer.innerHTML = `
      <div class="summary-lines">
        <div class="summary-line"><span>المجموع الفرعي</span><span>${money(totals.subtotal)}</span></div>
        ${
          totals.bundleDiscount > 0
            ? `<div class="summary-line discount"><span>خصم الباقة (${totals.bundlePct}%)</span><span>− ${money(totals.bundleDiscount)}</span></div>`
            : totals.bundlePct > 0
            ? `<div class="summary-line"><span>أضف قطعة أخرى لخصم ${totals.bundlePct}%</span><span>—</span></div>`
            : ""
        }
        <div class="summary-line"><span>الشحن</span><span>${totals.qualifiesFreeShip ? "مجاني" : "يُحسب حسب المحافظة"}</span></div>
        <div class="summary-line total"><span>الإجمالي قبل الشحن</span><span>${money(totals.afterDiscount)}</span></div>
      </div>
      <button type="button" class="btn btn-primary btn-block" id="proceedCheckoutBtn">إتمام الطلب — الدفع عند الاستلام</button>
    `;

    $("#proceedCheckoutBtn").addEventListener("click", () => openCheckoutModal());
  }

  // Overlays
  function closeAllOverlays() {
    $("#backdrop").classList.remove("open");
    $("#cartDrawer").classList.remove("open");
    $("#quickViewModal").classList.remove("open");
    $("#checkoutModal").classList.remove("open");
    $("#adminModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  function openOverlay(id) {
    closeAllOverlays();
    $("#backdrop").classList.add("open");
    $(`#${id}`).classList.add("open");
    document.body.style.overflow = "hidden";
  }

  // Quick View Modal
  function openQuickView(productId) {
    const p = store.products.find((x) => x.id === productId);
    if (!p) return;
    const variants = p.variants && p.variants.length ? p.variants : ["القياسي"];
    let selectedVariant = variants[0];
    const disc = discountPercent(p);

    $("#qvTitle").textContent = p.name;
    $("#qvBody").innerHTML = `
      <div class="qv-grid">
        <div class="qv-img-wrap">
          <img src="${esc(p.image)}" alt="${esc(p.name)}" />
        </div>
        <div>
          <span class="qv-stock">● ${esc(p.stockLabel || "متوفر للشحن الفوري")}</span>
          <h2 style="font-size:1.35rem;font-weight:800;line-height:1.3;margin-bottom:0.35rem;">${esc(p.name)}</h2>
          <div class="rating" style="margin-bottom:0.75rem;">★ ${Number(p.rating || 4.8).toFixed(1)} <span>(${Number(p.reviewsCount || 0)} تقييم • بيع أكثر من ${Number(p.soldCount || 50)} مرة)</span></div>
          <div class="product-price-row" style="margin-bottom:0.85rem;">
            <span class="price-now" style="font-size:1.55rem;">${money(p.price)}</span>
            ${p.comparePrice > p.price ? `<span class="price-old">${money(p.comparePrice)}</span>` : ""}
            ${disc > 0 ? `<span class="badge badge-discount">وفّر ${disc}%</span>` : ""}
          </div>
          <p style="font-size:0.9rem;color:var(--ink-muted);margin-bottom:0.9rem;">${esc(p.fullDesc || p.shortDesc)}</p>
          ${
            variants.length > 1
              ? `<div style="font-size:0.82rem;font-weight:700;">اختر اللون / النسخة:</div>
                 <div class="variant-pills" id="qvVariants">
                   ${variants
                     .map(
                       (v, i) => `<button type="button" class="variant-pill ${i === 0 ? "active" : ""}" data-var="${esc(v)}">${esc(v)}</button>`
                     )
                     .join("")}
                 </div>`
              : ""
          }
          <ul class="qv-specs">
            ${(p.specs || []).map((s) => `<li><span>✓</span><span>${esc(s)}</span></li>`).join("")}
          </ul>
          <div style="display:grid;gap:0.55rem;">
            <button type="button" class="btn btn-primary btn-block" id="qvBuyNowBtn">اطلب الآن (الدفع عند الاستلام)</button>
            <button type="button" class="btn btn-secondary btn-block" id="qvAddCartBtn">أضف إلى السلة</button>
          </div>
        </div>
      </div>
    `;

    const varWrap = $("#qvVariants");
    if (varWrap) {
      varWrap.querySelectorAll(".variant-pill").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedVariant = btn.dataset.var;
          varWrap.querySelectorAll(".variant-pill").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
        });
      });
    }

    $("#qvAddCartBtn").addEventListener("click", () => {
      addToCart(p.id, selectedVariant, 1, true);
    });
    $("#qvBuyNowBtn").addEventListener("click", () => {
      addToCart(p.id, selectedVariant, 1, false);
      openCheckoutModal();
    });

    openOverlay("quickViewModal");
  }

  // Checkout Modal
  function openCheckoutModal() {
    if (!cart.length) {
      showToast("أضف منتجاً للسلة أولاً");
      return;
    }

    const govs = store.governorates;
    let selectedGov = govs[0] || { name: "القاهرة", shipping: 45, eta: "1–2 يوم" };

    const renderForm = () => {
      const totals = getCartTotals(selectedGov.shipping);
      $("#checkoutBody").innerHTML = `
        <form id="checkoutForm" class="form-grid">
          <div class="summary-lines" style="background:var(--bg);padding:0.9rem;border-radius:var(--radius-sm);border:1px solid var(--border);margin-bottom:0.25rem;">
            <div class="summary-line"><span>عدد القطع</span><span>${totals.itemsCount}</span></div>
            <div class="summary-line"><span>قيمة المنتجات</span><span>${money(totals.subtotal)}</span></div>
            ${
              totals.bundleDiscount > 0
                ? `<div class="summary-line discount"><span>خصم الباقة (${totals.bundlePct}%)</span><span>− ${money(totals.bundleDiscount)}</span></div>`
                : ""
            }
            <div class="summary-line"><span id="ckShipLabel">الشحن (${esc(selectedGov.name)} • ${esc(selectedGov.eta)})</span><span id="ckShipVal">${totals.qualifiesFreeShip ? "مجاني" : money(totals.shipping)}</span></div>
            <div class="summary-line total"><span>الإجمالي عند الاستلام</span><span id="ckTotalVal">${money(totals.total)}</span></div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="ckName">الاسم بالكامل *</label>
              <input id="ckName" type="text" required placeholder="مثال: محمد أحمد علي" />
            </div>
            <div class="field">
              <label for="ckPhone">رقم الموبايل / واتساب *</label>
              <input id="ckPhone" type="tel" required placeholder="010XXXXXXXX" dir="ltr" />
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="ckGov">المحافظة *</label>
              <select id="ckGov">
                ${govs
                  .map(
                    (g, i) => `<option value="${i}" ${g.name === selectedGov.name ? "selected" : ""}>${esc(g.name)} (${money(g.shipping)})</option>`
                  )
                  .join("")}
              </select>
            </div>
            <div class="field">
              <label for="ckCity">المنطقة / الحي *</label>
              <input id="ckCity" type="text" required placeholder="مثال: مدينة نصر" />
            </div>
          </div>

          <div class="field">
            <label for="ckAddress">العنوان بالتفصيل *</label>
            <textarea id="ckAddress" rows="2" required placeholder="اسم الشارع، رقم العمارة، الدور، الشقة، وأقرب علامة مميزة"></textarea>
          </div>

          <div class="field">
            <label for="ckNotes">ملاحظات للمندوب (اختياري)</label>
            <input id="ckNotes" type="text" placeholder="مثال: الاتصال قبل الوصول بساعة" />
          </div>

          <button type="submit" class="btn btn-whatsapp btn-block">تأكيد الطلب وإرساله عبر واتساب</button>
          <p style="font-size:0.78rem;color:var(--ink-light);text-align:center;">
            الدفع نقداً عند الاستلام بعد المعاينة — لا توجد أي رسوم مخفية.
          </p>
        </form>
      `;

      $("#ckGov").addEventListener("change", (e) => {
        selectedGov = govs[Number(e.target.value)] || govs[0];
        const t = getCartTotals(selectedGov.shipping);
        $("#ckShipLabel").textContent = `الشحن (${selectedGov.name} • ${selectedGov.eta})`;
        $("#ckShipVal").textContent = t.qualifiesFreeShip ? "مجاني" : money(t.shipping);
        $("#ckTotalVal").textContent = money(t.total);
      });

      $("#checkoutForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const name = $("#ckName").value.trim();
        const phone = $("#ckPhone").value.trim();
        const city = $("#ckCity").value.trim();
        const address = $("#ckAddress").value.trim();
        const notes = $("#ckNotes").value.trim();
        const t = getCartTotals(selectedGov.shipping);
        const orderId = `ORD-${String(Date.now()).slice(-5)}`;

        const itemsLines = cart
          .map((item) => {
            const p = store.products.find((x) => x.id === item.id);
            return p ? `• ${p.name} (${item.variant}) × ${item.qty} = ${money(p.price * item.qty)}` : "";
          })
          .filter(Boolean);

        const msg = [
          `طلب جديد من متجر ${store.settings.storeName} (${orderId})`,
          `-------------------------`,
          ...itemsLines,
          `-------------------------`,
          `المجموع: ${money(t.subtotal)}`,
          t.bundleDiscount > 0 ? `خصم الباقة (${t.bundlePct}%): -${money(t.bundleDiscount)}` : null,
          `الشحن (${selectedGov.name}): ${t.qualifiesFreeShip ? "مجاني" : money(t.shipping)}`,
          `الإجمالي عند الاستلام: ${money(t.total)}`,
          `-------------------------`,
          `الاسم: ${name}`,
          `الموبايل: ${phone}`,
          `العنوان: ${selectedGov.name} - ${city} - ${address}`,
          notes ? `ملاحظات: ${notes}` : null
        ]
          .filter(Boolean)
          .join("\n");

        const orderRecord = {
          id: orderId,
          createdAt: new Date().toLocaleString("ar-EG"),
          name,
          phone,
          gov: selectedGov.name,
          address: `${city} - ${address}`,
          items: itemsLines,
          total: t.total,
          estProfit: t.estProfit,
          status: "بانتظار التأكيد"
        };

        orders.unshift(orderRecord);
        saveOrders();

        const waUrl = buildWaLink(msg);
        cart = [];
        saveCart();
        renderCartDrawer();

        $("#checkoutBody").innerHTML = `
          <div style="text-align:center;">
            <div style="width:52px;height:52px;border-radius:50%;background:var(--accent-soft);color:var(--accent);display:grid;place-items:center;font-size:1.5rem;margin:0 auto 0.75rem;">✓</div>
            <h3 style="font-size:1.25rem;font-weight:800;margin-bottom:0.35rem;">تم تسجيل طلبك بنجاح (${esc(orderId)})</h3>
            <p style="font-size:0.88rem;color:var(--ink-muted);">اضغط الزر بالأسفل لإرسال تفاصيل الطلب مباشرة إلى واتساب لتأكيد الشحن فوراً:</p>
            <div class="order-summary-copy" style="text-align:right;">${esc(msg)}</div>
            <div style="display:grid;gap:0.55rem;">
              <a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-block">فتح واتساب وإرسال الطلب</a>
              <button type="button" class="btn btn-secondary btn-block" id="copyOrderBtn">نسخ رسالة الطلب</button>
              <button type="button" class="btn btn-ghost btn-block" id="doneOrderBtn">العودة للمتجر</button>
            </div>
          </div>
        `;

        $("#copyOrderBtn").addEventListener("click", () => {
          navigator.clipboard?.writeText(msg);
          showToast("تم نسخ تفاصيل الطلب");
        });
        $("#doneOrderBtn").addEventListener("click", closeAllOverlays);
      });
    };

    renderForm();
    openOverlay("checkoutModal");
  }

  // Admin / Owner Manager Modal
  function openAdminModal() {
    renderAdminTab(activeAdminTab);
    openOverlay("adminModal");
  }

  function exportStoreDataJs() {
    const content = `// ملف بيانات متجر ${store.settings.storeName} — مُصدَّر تلقائياً من لوحة الإدارة\nwindow.DEFAULT_STORE_DATA = ${JSON.stringify(store, null, 2)};\n`;
    const blob = new Blob([content], { type: "application/javascript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "data.js";
    a.click();
    URL.revokeObjectURL(url);
    showToast("تم تنزيل ملف data.js المحدّث!");
  }

  function renderAdminTab(tab) {
    activeAdminTab = tab;
    document.querySelectorAll(".admin-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    const body = $("#adminBody");

    if (tab === "settings") {
      const s = store.settings;
      body.innerHTML = `
        <div class="notice-box">
          التعديلات هنا تُحفظ فوراً في متصفحك للمعاينة. لجعلها ظاهرة لكل عميل على الإنترنت، اضغط <strong>"تنزيل data.js"</strong> واستبدل الملف داخل مجلد المتجر قبل رفعه.
        </div>
        <form id="adminSettingsForm" class="form-grid">
          <div class="form-row-2">
            <div class="field">
              <label>اسم المتجر</label>
              <input name="storeName" value="${esc(s.storeName)}" required />
            </div>
            <div class="field">
              <label>رقم واتساب (دولي بدون +)</label>
              <input name="whatsappNumber" value="${esc(s.whatsappNumber)}" dir="ltr" required placeholder="2010XXXXXXXX" />
            </div>
          </div>
          <div class="field">
            <label>الوصف المختصر (أسفل الاسم)</label>
            <input name="storeTagline" value="${esc(s.storeTagline)}" />
          </div>
          <div class="field">
            <label>شريط الإعلان العلوي</label>
            <input name="announcementText" value="${esc(s.announcementText)}" />
          </div>
          <div class="field">
            <label>العنوان الرئيسي (Hero)</label>
            <input name="heroTitle" value="${esc(s.heroTitle)}" />
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>العملة</label>
              <input name="currency" value="${esc(s.currency)}" />
            </div>
            <div class="field">
              <label>حد الشحن المجاني</label>
              <input name="freeShippingThreshold" type="number" value="${Number(s.freeShippingThreshold)}" />
            </div>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>خصم الباقة عند قطعتين (%)</label>
              <input name="bundleDiscountPercent" type="number" min="0" max="50" value="${Number(s.bundleDiscountPercent)}" />
            </div>
            <div class="field">
              <label>حساب إنستجرام / تيك توك</label>
              <input name="instagramHandle" value="${esc(s.instagramHandle || "")}" dir="ltr" />
            </div>
          </div>
          <label style="display:flex;align-items:center;gap:0.5rem;font-size:0.85rem;">
            <input type="checkbox" name="demoNotice" ${s.demoNotice ? "checked" : ""} />
            إظهار تنبيه أن التقييمات الحالية نموذجية
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:0.65rem;margin-top:0.5rem;">
            <button type="submit" class="btn btn-primary btn-sm">حفظ الإعدادات</button>
            <button type="button" class="btn btn-secondary btn-sm" id="exportJsBtn">تنزيل data.js للنشر</button>
            <button type="button" class="btn btn-ghost btn-sm" id="resetDemoBtn">استعادة الإعدادات الافتراضية</button>
          </div>
        </form>
      `;

      $("#adminSettingsForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        store.settings = {
          ...store.settings,
          storeName: fd.get("storeName").trim(),
          whatsappNumber: fd.get("whatsappNumber").trim(),
          storeTagline: fd.get("storeTagline").trim(),
          announcementText: fd.get("announcementText").trim(),
          heroTitle: fd.get("heroTitle").trim(),
          currency: fd.get("currency").trim() || "ج.م",
          freeShippingThreshold: Number(fd.get("freeShippingThreshold")) || 0,
          bundleDiscountPercent: Number(fd.get("bundleDiscountPercent")) || 0,
          instagramHandle: fd.get("instagramHandle").trim(),
          demoNotice: fd.get("demoNotice") === "on"
        };
        saveStore();
        renderBrandAndText();
        renderProducts();
        renderCartDrawer();
        showToast("تم حفظ إعدادات المتجر بنجاح");
      });

      $("#exportJsBtn").addEventListener("click", exportStoreDataJs);
      $("#resetDemoBtn").addEventListener("click", () => {
        localStorage.removeItem(STORAGE_KEY_DATA);
        store = clone(window.DEFAULT_STORE_DATA);
        renderBrandAndText();
        renderCategories();
        renderProducts();
        renderAdminTab("settings");
        showToast("تمت استعادة الإعدادات الافتراضية");
      });
      return;
    }

    if (tab === "products") {
      const avgProfit = store.products.length
        ? Math.round(store.products.reduce((s, p) => s + (p.price - (p.supplierCost || 0)), 0) / store.products.length)
        : 0;
      const avgMargin = store.products.length
        ? Math.round(
            store.products.reduce((s, p) => s + ((p.price - (p.supplierCost || 0)) / Math.max(1, p.price)) * 100, 0) /
              store.products.length
          )
        : 0;

      body.innerHTML = `
        <div class="stats-row">
          <div class="stat-box"><small>عدد المنتجات</small><strong>${store.products.length}</strong></div>
          <div class="stat-box"><small>متوسط الربح / طلب</small><strong class="profit-positive">${money(avgProfit)}</strong></div>
          <div class="stat-box"><small>متوسط هامش الربح</small><strong>${avgMargin}%</strong></div>
        </div>

        <div class="admin-table-wrap" style="margin-bottom:1.25rem;">
          <table class="admin-table">
            <thead>
              <tr>
                <th>المنتج</th>
                <th>سعر المورد</th>
                <th>سعر البيع</th>
                <th>صافي الربح</th>
                <th>الهامش</th>
                <th>مصدر مقترح</th>
                <th>إجراء</th>
              </tr>
            </thead>
            <tbody>
              ${store.products
                .map((p) => {
                  const profit = p.price - (Number(p.supplierCost) || 0);
                  const margin = Math.round((profit / Math.max(1, p.price)) * 100);
                  return `
                  <tr>
                    <td><strong>${esc(p.name)}</strong></td>
                    <td>${money(p.supplierCost || 0)}</td>
                    <td>${money(p.price)}</td>
                    <td class="profit-positive">${money(profit)}</td>
                    <td>${margin}%</td>
                    <td style="color:var(--ink-muted);">${esc(p.supplierHint || "مورد محلي")}</td>
                    <td><button type="button" class="remove-btn" data-del-prod="${esc(p.id)}">حذف</button></td>
                  </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>

        <h4 style="font-size:0.95rem;font-weight:800;margin-bottom:0.75rem;">إضافة منتج دروبشيبنج جديد</h4>
        <form id="addProductForm" class="form-grid" style="background:var(--bg);padding:1rem;border:1px solid var(--border);border-radius:var(--radius-sm);">
          <div class="form-row-2">
            <div class="field"><label>اسم المنتج *</label><input name="name" required placeholder="مثال: منظّم كابلات مغناطيسي" /></div>
            <div class="field">
              <label>التصنيف</label>
              <select name="category">
                ${store.categories
                  .filter((c) => c.id !== "all")
                  .map((c) => `<option value="${esc(c.id)}">${esc(c.label)}</option>`)
                  .join("")}
              </select>
            </div>
          </div>
          <div class="form-row-2">
            <div class="field"><label>سعر المورد *</label><input name="supplierCost" type="number" required placeholder="120" /></div>
            <div class="field"><label>سعر البيع *</label><input name="price" type="number" required placeholder="279" /></div>
          </div>
          <div class="form-row-2">
            <div class="field"><label>رابط صورة المنتج (أو اتركه افتراضياً)</label><input name="image" placeholder="assets/blender.jpg" dir="ltr" /></div>
            <div class="field"><label>مصدر المورد (ملاحظة لك فقط)</label><input name="supplierHint" placeholder="تاجر / العتبة / CJ" /></div>
          </div>
          <div class="field"><label>وصف مختصر مقنع *</label><input name="shortDesc" required placeholder="فائدة سريعة تحل مشكلة العميل في سطر واحد" /></div>
          <div style="display:flex;gap:0.65rem;flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary btn-sm">إضافة للمتجر</button>
            <button type="button" class="btn btn-secondary btn-sm" id="exportJsFromProdBtn">تنزيل data.js</button>
          </div>
        </form>
      `;

      body.querySelectorAll("[data-del-prod]").forEach((btn) => {
        btn.addEventListener("click", () => {
          store.products = store.products.filter((p) => p.id !== btn.dataset.delProd);
          saveStore();
          renderProducts();
          renderAdminTab("products");
          showToast("تم حذف المنتج");
        });
      });

      $("#addProductForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const price = Number(fd.get("price")) || 0;
        const supplierCost = Number(fd.get("supplierCost")) || 0;
        const newProd = {
          id: `prod-${Date.now()}`,
          name: fd.get("name").trim(),
          category: fd.get("category"),
          price,
          comparePrice: Math.round(price * 1.28),
          supplierCost,
          supplierHint: fd.get("supplierHint").trim() || "مورد محلي",
          shortDesc: fd.get("shortDesc").trim(),
          fullDesc: fd.get("shortDesc").trim(),
          image: fd.get("image").trim() || "assets/phone-stand.jpg",
          rating: 4.8,
          reviewsCount: 0,
          badge: "جديد",
          soldCount: 1,
          stockLabel: "متوفر للشحن الفوري",
          specs: ["دفع عند الاستلام مع إمكانية المعاينة", "ضمان استبدال خلال 14 يوماً"],
          variants: ["القياسي"]
        };
        store.products.unshift(newProd);
        saveStore();
        renderProducts();
        renderAdminTab("products");
        showToast("تمت إضافة المنتج وحساب ربحه!");
      });
      $("#exportJsFromProdBtn").addEventListener("click", exportStoreDataJs);
      return;
    }

    if (tab === "orders") {
      if (!orders.length) {
        body.innerHTML = `<p style="color:var(--ink-muted);text-align:center;padding:2rem;">لا توجد طلبات مسجلة في هذا المتصفح بعد. جرّب إتمام طلب تجريبي من المتجر لتظهر بياناته هنا.</p>`;
        return;
      }
      const totalRev = orders.reduce((s, o) => s + (o.total || 0), 0);
      const totalProfit = orders.reduce((s, o) => s + (o.estProfit || 0), 0);
      body.innerHTML = `
        <div class="stats-row">
          <div class="stat-box"><small>الطلبات المسجلة</small><strong>${orders.length}</strong></div>
          <div class="stat-box"><small>إجمالي المبيعات</small><strong>${money(totalRev)}</strong></div>
          <div class="stat-box"><small>الربح التقديري</small><strong class="profit-positive">${money(totalProfit)}</strong></div>
        </div>
        ${orders
          .map(
            (o) => `
          <div class="order-card">
            <div class="order-card-head">
              <span>${esc(o.id)} — ${esc(o.name)} (${esc(o.gov)})</span>
              <span class="profit-positive">${money(o.total)}</span>
            </div>
            <div style="color:var(--ink-muted);margin-bottom:0.35rem;">${esc(o.phone)} • ${esc(o.address)} • ${esc(o.createdAt)}</div>
            <div>${(o.items || []).map((line) => `<div>${esc(line)}</div>`).join("")}</div>
          </div>`
          )
          .join("")}
        <button type="button" class="btn btn-ghost btn-sm" id="clearOrdersBtn">مسح الطلبات التجريبية</button>
      `;
      $("#clearOrdersBtn").addEventListener("click", () => {
        orders = [];
        saveOrders();
        renderAdminTab("orders");
      });
      return;
    }

    if (tab === "launch") {
      body.innerHTML = `
        <div style="display:grid;gap:1rem;font-size:0.9rem;line-height:1.75;">
          <div style="padding:1rem;border-radius:var(--radius-sm);background:var(--accent-soft);color:var(--accent);">
            <strong>1. النشر مجاناً 100% (0 جنيه اشتراك شهري)</strong><br />
            ارفع مجلد <code>mureeh-store</code> مباشرة بالسحب والإفلات على <strong>Netlify Drop</strong> أو <strong>Cloudflare Pages</strong> أو <strong>GitHub Pages</strong> لتحصل على رابط HTTPS فوري مجاني للأبد.
          </div>
          <div style="padding:1rem;border-radius:var(--radius-sm);border:1px solid var(--border);background:var(--bg);">
            <strong>2. كيف تشحن أول طلب بدون شراء بضاعة مسبقاً؟</strong><br />
            سجّل مجاناً على منصة دروبشيبنج محلية مثل <strong>تاجر (Taager)</strong> أو اتفق مع تاجر جملة قريب (مثل العتبة أو النزهة). عندما يصلك طلب عبر واتساب، ترفع الطلب للمورد ويشحنه باسمك ويحصّل الدفع عند الاستلام ويحوّل لك صافي ربحك.
          </div>
          <div style="padding:1rem;border-radius:var(--radius-sm);border:1px solid var(--border);background:var(--bg);">
            <strong>3. خطة أول عميل مجاناً (بدون إعلانات)</strong><br />
            اختر منتجاً واحداً فقط (مثلاً: الخلاط المحمول أو مصباح الليد) ← صوّر أو جهّز فيديو قصير 15 ثانية يوضح المشكلة والحل ← انشره يومياً على TikTok وInstagram Reels وFacebook Reels ← شاركه في مجموعات الفيسبوك المحلية المهتمة بالمنزل والمطبخ (بدون سبام) وضع رابط المتجر في البايو والردود.
          </div>
          <p style="font-size:0.82rem;color:var(--ink-light);">
            راجع ملف <strong>README.md</strong> ودليل خطة أول عميل المرفق في المحادثة لنسخ نصوص الإعلانات والرسائل الجاهزة.
          </p>
        </div>
      `;
    }
  }

  // Events
  function bindEvents() {
    window.addEventListener("scroll", () => {
      $("#siteHeader").classList.toggle("scrolled", window.scrollY > 12);
    });

    $("#mobileMenuBtn").addEventListener("click", () => {
      $("#mainNav").classList.toggle("open");
    });

    $("#mainNav").querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => $("#mainNav").classList.remove("open"));
    });

    $("#sortSelect").addEventListener("change", (e) => {
      sortBy = e.target.value;
      renderProducts();
    });

    $("#addBundleBtn").addEventListener("click", () => {
      const bundleIds = ["portable-blender", "mini-chopper", "led-sensor-light"];
      let added = 0;
      bundleIds.forEach((id) => {
        const p = store.products.find((x) => x.id === id);
        if (p) {
          addToCart(p.id, (p.variants && p.variants[0]) || "القياسي", 1, false);
          added++;
        }
      });
      if (added > 0) {
        showToast("تمت إضافة باقة التوفير مع الخصم والشحن المجاني!");
        openOverlay("cartDrawer");
      }
    });

    $("#openCartBtn").addEventListener("click", () => {
      renderCartDrawer();
      openOverlay("cartDrawer");
    });
    $("#closeCartBtn").addEventListener("click", closeAllOverlays);
    $("#closeQvBtn").addEventListener("click", closeAllOverlays);
    $("#closeCheckoutBtn").addEventListener("click", closeAllOverlays);
    $("#closeAdminBtn").addEventListener("click", closeAllOverlays);
    $("#openAdminBtn").addEventListener("click", openAdminModal);
    $("#footerAdminBtn").addEventListener("click", openAdminModal);
    $("#backdrop").addEventListener("click", closeAllOverlays);

    document.querySelectorAll(".admin-tab").forEach((btn) => {
      btn.addEventListener("click", () => renderAdminTab(btn.dataset.tab));
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllOverlays();
    });
  }

  // Init
  renderBrandAndText();
  renderCategories();
  renderProducts();
  renderReviews();
  renderFaqs();
  renderCartCount();
  renderCartDrawer();
  bindEvents();
})();
