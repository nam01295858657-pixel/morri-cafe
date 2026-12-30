(function (global) {
  "use strict";

  var Store = global.MorriStore;
  var Data = global.MorriData;
  var Logic = global.MorriLogic;

  var state = Store.loadState();
  var draft = Store.loadDraftCart() || {
    items: [],
    orderType: "dinein",
    tableNote: "",
    discountType: "amount",
    discountVal: 0,
    payMethod: "cash",
    cashReceived: 0
  };

  var session = {
    unlocked: false,
    selectedLoginId: (state.staff.find(function (s) { return s.active; }) || {}).id || "",
    failedAttempts: 0,
    lockedUntil: 0
  };

  var ui = {
    activeTab: "pos",
    posCat: "all",
    posQuery: "",
    invSubtab: "stock",
    recipeQuery: "",
    mgmtCat: "all",
    ordersDate: Store.localDateStr(),
    ordersStatus: "all",
    ordersQuery: "",
    reportDate: Store.localDateStr()
  };

  function closestEl(target, selector) {
    if (!target) return null;
    var el = target.nodeType === 1 ? target : target.parentElement;
    return el && el.closest ? el.closest(selector) : null;
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg, kind) {
    var stack = document.getElementById("toast-stack");
    var el = document.createElement("div");
    el.className = "toast " + (kind || "");
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3600);
  }

  function openModal(title, bodyHtml, footHtml) {
    var body = document.getElementById("modal-body");
    body.onclick = null;
    document.getElementById("modal-title").textContent = title;
    body.innerHTML = bodyHtml;
    document.getElementById("modal-foot").innerHTML = footHtml || "";
    document.getElementById("modal-backdrop").classList.add("open");
  }

  function closeModal() {
    document.getElementById("modal-body").onclick = null;
    document.getElementById("modal-backdrop").classList.remove("open");
  }

  function persistDraft() {
    Store.saveDraftCart(draft);
  }

  function getCategory(catId) {
    return state.categories.find(function (x) { return x.id === catId; });
  }

  function getCategoryName(catId) {
    var c = getCategory(catId);
    return c ? c.name : "";
  }

  function getAvailableSizes(item) {
    return ["S", "M", "L"].filter(function (s) { return item.prices && item.prices[s] > 0; });
  }

  function getDefaultSize(item) {
    var sizes = getAvailableSizes(item);
    if (sizes.indexOf("M") !== -1) return "M";
    if (sizes.indexOf("L") !== -1) return "L";
    return sizes[0] || "L";
  }

  function activeSugars() {
    return (state.sugarOptions || []).filter(function (x) { return x.active !== false; });
  }

  function activeIces() {
    return (state.iceOptions || []).filter(function (x) { return x.active !== false; });
  }

  // ===== LOGIN / LOCK GATE =====
  function renderLoginGate() {
    var gate = document.getElementById("login-gate");
    gate.classList.toggle("open", !session.unlocked);
    if (session.unlocked) return;

    var actives = state.staff.filter(function (s) { return s.active; });
    if (!actives.some(function (s) { return s.id === session.selectedLoginId; })) {
      session.selectedLoginId = actives[0] ? actives[0].id : "";
    }

    document.getElementById("login-account-list").innerHTML = actives.map(function (s) {
      var sel = s.id === session.selectedLoginId;
      return (
        '<button type="button" class="role-account-btn ' + (sel ? "selected" : "") + '" data-login-id="' + esc(s.id) + '">' +
          '<div><strong>' + esc(s.name) + '</strong></div>' +
          '<span class="status-pill st-muted">' + esc(s.role) + '</span>' +
        '</button>'
      );
    }).join("");
  }

  function lockSession() {
    session.unlocked = false;
    document.getElementById("login-pin-input").value = "";
    ["orders-tbody", "inv-stock-tbody", "inv-logs-tbody", "inv-recipes-tbody", "mgmt-menu-sections", "staff-tbody", "report-stats-grid"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = "";
    });
    renderLoginGate();
  }

  function tryLogin() {
    var now = Date.now();
    if (session.lockedUntil > now) {
      var secs = Math.ceil((session.lockedUntil - now) / 1000);
      toast("Nhập sai nhiều lần. Vui lòng thử lại sau " + secs + "s.", "error");
      return;
    }
    var pin = document.getElementById("login-pin-input").value;
    var res = Logic.authenticateStaff(state, session.selectedLoginId, pin);
    if (!res.ok) {
      session.failedAttempts += 1;
      if (session.failedAttempts >= 5) {
        session.lockedUntil = Date.now() + 30000;
        session.failedAttempts = 0;
        toast("Sai PIN 5 lần — khoá tạm 30 giây.", "error");
      } else {
        toast(res.error + " (" + session.failedAttempts + "/5)", "error");
      }
      document.getElementById("login-pin-input").value = "";
      return;
    }
    session.failedAttempts = 0;
    session.unlocked = true;
    document.getElementById("login-pin-input").value = "";
    renderLoginGate();
    ui.activeTab = "pos";
    switchTab("pos");
    toast("Xin chào " + res.member.name + " (" + res.member.role + ")", "success");
    if (state.shop && state.shop.cloudSyncUrl) {
      Store.pullFromCloud(state).then(function (r) {
        if (r && r.ok && session.unlocked) renderAll();
      });
    }
  }

  // ===== ROLE VISIBILITY & HEADER =====
  function applyRoleVisibility() {
    var roleKey = Logic.getCurrentRoleKey(state);
    var curStaff = Logic.getCurrentStaff(state);

    document.getElementById("top-staff-name").textContent = curStaff ? curStaff.name : "Chưa đăng nhập";
    document.getElementById("top-role-badge").textContent = Logic.ROLE_PERMISSIONS[roleKey].label;

    document.querySelectorAll("#main-nav .nav-tab").forEach(function (b) {
      var tabId = b.getAttribute("data-tab");
      b.classList.toggle("hidden-role", !Logic.canAccessTab(state, tabId));
    });

    document.getElementById("btn-top-settings").style.display = Logic.canPerform(state, "settings") ? "inline-flex" : "none";
    document.getElementById("btn-top-shift").style.display = Logic.canPerform(state, "shift") ? "inline-flex" : "none";

    var btnAddIng = document.getElementById("btn-add-ingredient");
    if (btnAddIng) btnAddIng.style.display = Logic.canPerform(state, "edit_ingredient") ? "inline-flex" : "none";
    var canSeeRecipes = Logic.canPerform(state, "view_recipes") || Logic.canPerform(state, "edit_recipe");
    var recSubtab = document.getElementById("subtab-recipes-btn");
    if (recSubtab) recSubtab.style.display = canSeeRecipes ? "inline-flex" : "none";
    if (ui.invSubtab === "recipes" && !canSeeRecipes) {
      ui.invSubtab = "stock";
    }

    var navRepTab = document.getElementById("nav-report-tab");
    if (navRepTab) {
      navRepTab.textContent = Logic.canPerform(state, "view_report") ? "📊 Báo cáo & Chốt két" : "💵 Chốt két & Cảnh báo kho";
    }

    var staffAdminCol = document.getElementById("staff-admin-col");
    if (staffAdminCol) staffAdminCol.style.display = Logic.canPerform(state, "edit_staff") ? "block" : "none";
  }

  function renderHeader() {
    document.getElementById("shop-name-hdr").textContent = state.shop.name || "MORRI · COFFEE · TEA · SIGNATURE";
    document.getElementById("shop-sub-hdr").textContent =
      (state.shop.address || "") + " · " + (state.shop.phone || "") + " · Order tại quầy";

    applyRoleVisibility();

    var curStaff = Logic.getCurrentStaff(state);
    var openShift = curStaff && state.shifts.find(function (sh) {
      return sh.staffId === curStaff.id && !sh.checkOutAt;
    });
    var shiftBtn = document.getElementById("btn-top-shift");
    var shiftLabel = document.getElementById("top-shift-status");
    if (openShift) {
      shiftBtn.classList.add("active-shift");
      var hrs = Math.round(((Date.now() - new Date(openShift.checkInAt).getTime()) / 3600000) * 10) / 10;
      shiftLabel.textContent = "Đang ca (" + hrs + "h)";
    } else {
      shiftBtn.classList.remove("active-shift");
      shiftLabel.textContent = "Chấm công";
    }

    var today = Store.localDateStr();
    var todayCount = state.orders.filter(function (o) { return o.date === today && o.status === "paid"; }).length;
    document.getElementById("nav-orders-count").textContent = String(todayCount);

    var lowCount = state.ingredients.filter(function (i) { return i.stock <= i.minStock; }).length;
    var lowBadge = document.getElementById("nav-lowstock-count");
    if (lowCount > 0) {
      lowBadge.style.display = "inline-block";
      lowBadge.textContent = String(lowCount);
    } else {
      lowBadge.style.display = "none";
    }
    document.getElementById("held-count").textContent = String((state.heldOrders || []).length);
  }

  // ===== POS MENU BY SEPARATE CATEGORY SECTIONS =====
  function renderPosCategories() {
    var html = '<button class="cat-pill ' + (ui.posCat === "all" ? "active" : "") + '" data-cat="all">Tất cả (' + state.menu.length + ')</button>';
    html += '<button class="cat-pill ' + (ui.posCat === "hot" ? "active" : "") + '" data-cat="hot">🔥 Bán chạy</button>';
    state.categories.forEach(function (c) {
      html += '<button class="cat-pill ' + (ui.posCat === c.id ? "active" : "") + '" data-cat="' + esc(c.id) + '">' +
        esc((c.icon || "") + " " + c.name) + '</button>';
    });
    document.getElementById("pos-cat-pills").innerHTML = html;
  }

  function renderMenuCardHtml(m) {
    var sizes = getAvailableSizes(m);
    var pricesHtml = sizes.map(function (sz) {
      return '<span class="size-chip">' + sz + ' <strong>' + Math.round(m.prices[sz] / 1000) + 'k</strong></span>';
    }).join("");
    var badge = m.bestSeller ? '<span class="tag-hot">BÁN CHẠY</span>' : "";
    var soldTag = !m.active ? '<span class="status-pill st-bad">Tạm hết</span>' : "";
    return (
      '<div class="menu-card ' + (m.active ? "" : "sold-out") + '" data-menu-id="' + esc(m.id) + '">' +
        '<div>' +
          '<div style="display:flex;gap:4px;flex-wrap:wrap;min-height:18px;">' + badge + soldTag + '</div>' +
          '<div class="menu-name">' + esc(m.name) + '</div>' +
          '<div class="menu-prices">' + pricesHtml + '</div>' +
        '</div>' +
        '<div class="menu-actions">' +
          '<button class="btn btn-primary btn-sm btn-block" data-act="customize" data-id="' + esc(m.id) + '"' + (m.active ? "" : " disabled") + '>+ Chọn Size · Đá · Đường · Topping</button>' +
        '</div>' +
      '</div>'
    );
  }

  function renderPosMenu() {
    var q = ui.posQuery.trim().toLowerCase();
    var filtered = state.menu.filter(function (m) {
      if (ui.posCat === "hot" && !m.bestSeller) return false;
      if (ui.posCat !== "all" && ui.posCat !== "hot" && m.categoryId !== ui.posCat) return false;
      if (q && m.name.toLowerCase().indexOf(q) === -1 && getCategoryName(m.categoryId).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });

    var container = document.getElementById("pos-menu-sections");
    if (filtered.length === 0) {
      container.innerHTML = '<div class="card muted">Không tìm thấy món phù hợp.</div>';
      return;
    }

    var sectionsHtml = state.categories.map(function (cat) {
      var items = filtered.filter(function (m) { return m.categoryId === cat.id; });
      if (items.length === 0) return "";
      return (
        '<div class="cat-section">' +
          '<div class="cat-section-head" style="border-bottom-color:' + esc(cat.color || "var(--border)") + '33;">' +
            '<div class="cat-section-title">' +
              '<span class="cat-dot" style="background:' + esc(cat.color || "var(--primary)") + ';"></span>' +
              '<span>' + esc((cat.icon || "") + " " + cat.name) + '</span>' +
            '</div>' +
            '<span class="badge-count">' + items.length + ' món</span>' +
          '</div>' +
          '<div class="menu-grid">' + items.map(renderMenuCardHtml).join("") + '</div>' +
        '</div>'
      );
    }).join("");

    container.innerHTML = sectionsHtml;
  }

  // ===== CART =====
  function renderCart() {
    var totals = Logic.computeCartTotals(draft.items, draft.discountType, draft.discountVal);
    document.getElementById("cart-item-count").textContent = totals.itemCount + " ly/món";
    document.getElementById("cart-subtotal").textContent = Store.formatVND(totals.subtotal);
    document.getElementById("cart-total").textContent = Store.formatVND(totals.total);

    var mobBar = document.getElementById("mobile-cart-bar");
    if (mobBar) {
      mobBar.classList.toggle("visible", totals.itemCount > 0 && ui.activeTab === "pos");
      document.getElementById("mob-cart-count").textContent = totals.itemCount + " ly";
      document.getElementById("mob-cart-total").textContent = Store.formatVND(totals.total);
    }

    document.getElementById("cart-table-note").value = draft.tableNote || "";
    document.getElementById("cart-discount-val").value = draft.discountVal || 0;
    document.getElementById("cart-discount-type").value = draft.discountType || "amount";

    document.querySelectorAll("#cart-order-type button").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-val") === draft.orderType);
    });
    document.querySelectorAll("#cart-pay-method button").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-val") === draft.payMethod);
    });

    var listEl = document.getElementById("cart-items-list");
    if (draft.items.length === 0) {
      listEl.innerHTML = '<div class="muted small" style="text-align:center;padding:24px 8px;">Chưa có món. Chạm vào món bên trái để chọn Size, Độ ngọt, Đá &amp; Topping.</div>';
    } else {
      listEl.innerHTML = draft.items.map(function (it, idx) {
        var tpNames = (it.toppings || []).map(function (t) {
          var tq = Number(t.qty) || 1;
          return (tq > 1 ? tq + "× " : "") + t.name + " (+" + Math.round((t.price * tq) / 1000) + "k)";
        }).join(", ");
        var tpSum = (it.toppings || []).reduce(function (a, t) { return a + t.price * (Number(t.qty) || 1); }, 0);
        var lineTotal = (it.unitPrice + tpSum) * it.qty;
        return (
          '<div class="cart-item">' +
            '<div class="cart-item-top">' +
              '<span>' + esc(it.name) + ' <span class="badge-count">' + esc(it.size) + '</span></span>' +
              '<span>' + Store.formatVND(lineTotal) + '</span>' +
            '</div>' +
            '<div class="cart-item-meta">Ngọt: <b>' + esc(it.sugar) + '</b> · Đá: <b>' + esc(it.ice) + '</b>' +
              (tpNames ? "<br>Topping: " + esc(tpNames) : "") +
              (it.note ? "<br>📝 " + esc(it.note) : "") +
            '</div>' +
            '<div class="cart-item-ctrl">' +
              '<div class="qty-box">' +
                '<button class="qty-btn" data-cart-act="dec" data-idx="' + idx + '">-</button>' +
                '<strong>' + it.qty + '</strong>' +
                '<button class="qty-btn" data-cart-act="inc" data-idx="' + idx + '">+</button>' +
              '</div>' +
              '<div style="display:flex;gap:6px;">' +
                '<button class="btn btn-outline btn-sm" data-cart-act="edit" data-idx="' + idx + '">Sửa tuỳ chọn</button>' +
                '<button class="btn btn-outline btn-sm" data-cart-act="del" data-idx="' + idx + '">Xoá</button>' +
              '</div>' +
            '</div>' +
          '</div>'
        );
      }).join("");
    }

    var cashBox = document.getElementById("pay-cash-box");
    var transferBox = document.getElementById("pay-transfer-box");
    if (draft.payMethod === "transfer") {
      cashBox.style.display = "none";
      transferBox.style.display = "block";
      renderQrBox(totals.total);
    } else {
      cashBox.style.display = "block";
      transferBox.style.display = "none";
      if (!draft.cashReceived || draft.cashReceived < totals.total) {
        draft.cashReceived = totals.total;
      }
      document.getElementById("cart-cash-in").value = draft.cashReceived;
      updateCashChangeLabel(totals.total);
    }
    document.getElementById("held-count").textContent = String((state.heldOrders || []).length);
  }

  function updateCashChangeLabel(total) {
    var change = draft.cashReceived - total;
    var chEl = document.getElementById("cart-change");
    if (change < 0) {
      chEl.textContent = "Thiếu " + Store.formatVND(Math.abs(change));
      chEl.style.color = "var(--danger)";
    } else {
      chEl.textContent = Store.formatVND(change);
      chEl.style.color = "var(--success)";
    }
  }

  function renderQrBox(total) {
    var box = document.getElementById("cart-qr-preview");
    var customQr = (state.shop.customQrDataUrl || "").trim();
    var bCode = (state.shop.bankCode || "").trim();
    var bAcc = (state.shop.bankAccount || "").trim();
    var bOwner = (state.shop.bankOwner || "").trim();

    if (customQr) {
      box.innerHTML =
        '<div class="small"><strong>Quét mã QR thanh toán · ' + Store.formatVND(total) + '</strong></div>' +
        '<div style="margin:6px 0;"><img src="' + customQr + '" alt="Mã QR Quán"></div>' +
        (bCode || bAcc ? '<div class="small muted">' + esc(bCode) + ' · ' + esc(bAcc) + (bOwner ? " · " + esc(bOwner) : "") + '</div>' : '<div class="small muted">Ảnh QR của quán (khách nhập đúng ' + Store.formatVND(total) + ')</div>');
      return;
    }

    if (!bCode || !bAcc) {
      box.innerHTML =
        '<div class="small"><strong>Chuyển khoản: ' + Store.formatVND(total) + '</strong></div>' +
        '<div class="small muted" style="margin-top:4px;">Admin vào <b>⚙️ Cài đặt</b> để tải lên <b>ảnh mã QR của quán</b> hoặc điền Ngân hàng &amp; STK VietQR.</div>';
      return;
    }
    var addInfo = encodeURIComponent("MORRI CAFE " + Store.localDateStr());
    var qrUrl = "https://img.vietqr.io/image/" + encodeURIComponent(bCode) + "-" + encodeURIComponent(bAcc) +
      "-compact2.png?amount=" + Math.round(total) + "&addInfo=" + addInfo +
      (bOwner ? "&accountName=" + encodeURIComponent(bOwner) : "");
    box.innerHTML =
      '<div class="small"><strong>Quét VietQR · ' + Store.formatVND(total) + '</strong></div>' +
      '<div style="margin:6px 0;"><img src="' + qrUrl + '" alt="VietQR" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\'">' +
      '<div class="small muted" style="display:none;">Đang offline — STK: <b>' + esc(bCode) + ' · ' + esc(bAcc) + '</b></div></div>' +
      '<div class="small muted">' + esc(bCode) + ' · ' + esc(bAcc) + (bOwner ? " · " + esc(bOwner) : "") + '</div>';
  }

  // ===== ITEM CUSTOMIZER MODAL =====
  function openItemModal(menuItem, editIndex) {
    var existing = typeof editIndex === "number" ? draft.items[editIndex] : null;
    var sizes = getAvailableSizes(menuItem);
    var sugars = activeSugars();
    var ices = activeIces();

    var selSize = existing ? existing.size : getDefaultSize(menuItem);
    var selSugar = existing ? existing.sugar : ((sugars.find(function (s) { return s.name.indexOf("100%") !== -1; }) || sugars[0] || {}).name || "100%");
    var selIce = existing ? existing.ice : ((ices.find(function (i) { return i.name.indexOf("Bình thường") !== -1; }) || ices[0] || {}).name || "Bình thường");
    var toppingQtyMap = {};
    if (existing && Array.isArray(existing.toppings)) {
      existing.toppings.forEach(function (t) {
        toppingQtyMap[t.id] = Math.max(1, Number(t.qty) || 1);
      });
    }
    var selQty = existing ? existing.qty : 1;
    var selNote = existing ? (existing.note || "") : "";

    function calcSummary() {
      var base = menuItem.prices[selSize] || 0;
      var tpSum = 0;
      var tpParts = [];
      state.toppings.forEach(function (tp) {
        var q = toppingQtyMap[tp.id] || 0;
        if (q > 0) {
          tpSum += tp.price * q;
          tpParts.push((q > 1 ? q + "× " : "") + tp.name);
        }
      });
      var total = (base + tpSum) * selQty;
      var line = selSize + " · " + selSugar + " · " + selIce + (tpParts.length ? " · " + tpParts.join(", ") : "");
      return { total: total, summaryLine: line };
    }

    function renderModalInner() {
      var sizeHtml = sizes.map(function (sz) {
        return '<button type="button" class="opt-btn ' + (sz === selSize ? "selected" : "") + '" data-sz="' + sz + '">' +
          sz + ' · ' + Store.formatVND(menuItem.prices[sz]) + '</button>';
      }).join("");

      var sugarHtml = sugars.map(function (sg) {
        return '<button type="button" class="opt-btn ' + (sg.name === selSugar ? "selected" : "") + '" data-sg="' + esc(sg.name) + '">' + esc(sg.name) + '</button>';
      }).join("");

      var iceHtml = ices.map(function (ic) {
        return '<button type="button" class="opt-btn ' + (ic.name === selIce ? "selected" : "") + '" data-ic="' + esc(ic.name) + '">' + esc(ic.name) + '</button>';
      }).join("");

      var tpHtml = state.toppings.filter(function (t) { return t.active; }).map(function (tp) {
        var q = toppingQtyMap[tp.id] || 0;
        return (
          '<div class="topping-row ' + (q > 0 ? "active" : "") + '" data-tp-row="' + esc(tp.id) + '">' +
            '<div class="topping-info" data-tp-toggle="' + esc(tp.id) + '">' +
              '<div class="topping-name">' + esc(tp.name) + '</div>' +
              '<div class="topping-price">+' + Store.formatVND(tp.price) + '</div>' +
            '</div>' +
            '<div class="tp-qty-ctrl">' +
              '<button type="button" class="tp-qty-btn" data-tp-dec="' + esc(tp.id) + '">−</button>' +
              '<strong style="min-width:16px;text-align:center;">' + q + '</strong>' +
              '<button type="button" class="tp-qty-btn" data-tp-inc="' + esc(tp.id) + '">+</button>' +
            '</div>' +
          '</div>'
        );
      }).join("");

      return (
        '<div class="opt-section-title"><span>1. Chọn Size</span><span class="picked" id="lbl-picked-sz">' + esc(selSize) + '</span></div>' +
        '<div class="option-grid" id="m-sizes">' + sizeHtml + '</div>' +

        '<div class="opt-section-title"><span>2. Độ ngọt</span><span class="picked" id="lbl-picked-sg">' + esc(selSugar) + '</span></div>' +
        '<div class="option-grid" id="m-sugars">' + sugarHtml + '</div>' +

        '<div class="opt-section-title"><span>3. Lượng đá</span><span class="picked" id="lbl-picked-ic">' + esc(selIce) + '</span></div>' +
        '<div class="option-grid" id="m-ices">' + iceHtml + '</div>' +

        '<div class="opt-section-title"><span>4. Topping gọi thêm (chạm tên hoặc +/-)</span><span class="picked" id="lbl-picked-tp"></span></div>' +
        '<div class="topping-list" id="m-toppings">' + tpHtml + '</div>' +

        '<div class="field"><label>5. Ghi chú pha chế</label><input type="text" id="m-note" value="' + esc(selNote) + '" placeholder="VD: Ít sữa, ly riêng, bỏ ống hút..."></div>'
      );
    }

    function renderModalFoot() {
      var info = calcSummary();
      return (
        '<div style="flex:1;min-width:180px;">' +
          '<div class="small muted" id="m-live-summary">' + esc(info.summaryLine) + '</div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<div class="qty-box">' +
            '<button type="button" class="qty-btn" id="m-qty-dec">−</button>' +
            '<strong id="m-qty-val">' + selQty + '</strong>' +
            '<button type="button" class="qty-btn" id="m-qty-inc">+</button>' +
          '</div>' +
          '<button type="button" class="btn btn-primary" id="m-confirm">' +
            (existing ? "Cập nhật" : "Thêm món") + ' · <span id="m-total-lbl">' + Store.formatVND(info.total) + '</span>' +
          '</button>' +
        '</div>'
      );
    }

    openModal(menuItem.name, renderModalInner(), renderModalFoot());

    function refreshFooterAndToppings() {
      var info = calcSummary();
      var sumEl = document.getElementById("m-live-summary");
      var totEl = document.getElementById("m-total-lbl");
      var qEl = document.getElementById("m-qty-val");
      if (sumEl) sumEl.textContent = info.summaryLine;
      if (totEl) totEl.textContent = Store.formatVND(info.total);
      if (qEl) qEl.textContent = String(selQty);

      var tpCount = Object.keys(toppingQtyMap).reduce(function (a, k) { return a + (toppingQtyMap[k] || 0); }, 0);
      var tpLbl = document.getElementById("lbl-picked-tp");
      if (tpLbl) tpLbl.textContent = tpCount > 0 ? tpCount + " phần" : "Không chọn";
    }

    refreshFooterAndToppings();

    document.querySelectorAll("#m-sizes .opt-btn").forEach(function (b) {
      b.onclick = function () {
        selSize = b.getAttribute("data-sz");
        document.querySelectorAll("#m-sizes .opt-btn").forEach(function (x) { x.classList.toggle("selected", x === b); });
        document.getElementById("lbl-picked-sz").textContent = selSize;
        refreshFooterAndToppings();
      };
    });

    document.querySelectorAll("#m-sugars .opt-btn").forEach(function (b) {
      b.onclick = function () {
        selSugar = b.getAttribute("data-sg");
        document.querySelectorAll("#m-sugars .opt-btn").forEach(function (x) { x.classList.toggle("selected", x === b); });
        document.getElementById("lbl-picked-sg").textContent = selSugar;
        refreshFooterAndToppings();
      };
    });

    document.querySelectorAll("#m-ices .opt-btn").forEach(function (b) {
      b.onclick = function () {
        selIce = b.getAttribute("data-ic");
        document.querySelectorAll("#m-ices .opt-btn").forEach(function (x) { x.classList.toggle("selected", x === b); });
        document.getElementById("lbl-picked-ic").textContent = selIce;
        refreshFooterAndToppings();
      };
    });

    document.getElementById("m-toppings").onclick = function (e) {
      var dec = closestEl(e.target, "[data-tp-dec]");
      var inc = closestEl(e.target, "[data-tp-inc]");
      var tog = closestEl(e.target, "[data-tp-toggle]");
      var id = dec ? dec.getAttribute("data-tp-dec") : (inc ? inc.getAttribute("data-tp-inc") : (tog ? tog.getAttribute("data-tp-toggle") : null));
      if (!id) return;

      var cur = toppingQtyMap[id] || 0;
      if (dec) cur = Math.max(0, cur - 1);
      else if (inc) cur = cur + 1;
      else if (tog) cur = cur > 0 ? 0 : 1;

      if (cur === 0) delete toppingQtyMap[id];
      else toppingQtyMap[id] = cur;

      var row = document.querySelector('[data-tp-row="' + id + '"]');
      if (row) {
        row.classList.toggle("active", cur > 0);
        row.querySelector("strong").textContent = String(cur);
      }
      refreshFooterAndToppings();
    };

    document.getElementById("m-note").oninput = function (e) { selNote = e.target.value; };
    document.getElementById("m-qty-dec").onclick = function () { if (selQty > 1) selQty -= 1; refreshFooterAndToppings(); };
    document.getElementById("m-qty-inc").onclick = function () { selQty += 1; refreshFooterAndToppings(); };
    document.getElementById("m-confirm").onclick = function () {
      var chosenToppings = [];
      state.toppings.forEach(function (tp) {
        var q = toppingQtyMap[tp.id] || 0;
        if (q > 0) chosenToppings.push({ id: tp.id, name: tp.name, price: tp.price, qty: q });
      });
      var cartEntry = {
        menuId: menuItem.id, name: menuItem.name, size: selSize, unitPrice: menuItem.prices[selSize],
        toppings: chosenToppings, sugar: selSugar, ice: selIce, note: selNote.trim(), qty: selQty
      };
      if (existing) draft.items[editIndex] = cartEntry;
      else draft.items.push(cartEntry);
      persistDraft();
      renderCart();
      closeModal();
    };
  }

  // ===== BILL & DRINK STICKERS (IN HOÁ ĐƠN + IN TEM DÁN LY) =====
  function buildBillHtml(order, isReprint) {
    var itemsHtml = order.items.map(function (it) {
      var tpText = (it.toppings || []).map(function (t) {
        var tq = Number(t.qty) || 1;
        return "+ " + (tq > 1 ? tq + "× " : "") + t.name;
      }).join(", ");
      return (
        '<div style="margin-bottom:5px;">' +
          '<div class="receipt-line"><strong>' + esc(it.qty) + 'x ' + esc(it.name) + ' (' + esc(it.size) + ')</strong><span>' + Store.formatVND(it.lineTotal) + '</span></div>' +
          '<div style="font-size:11px;color:#444;">  Ngọt ' + esc(it.sugar) + ', Đá ' + esc(it.ice) + (tpText ? ", " + esc(tpText) : "") + (it.note ? " (" + esc(it.note) + ")" : "") + '</div>' +
        '</div>'
      );
    }).join("");

    return (
      '<div class="receipt-paper">' +
        '<div class="receipt-center">' +
          '<div style="font-weight:800;font-size:14px;">' + esc(state.shop.name) + '</div>' +
          '<div>' + esc(state.shop.address) + ' · ' + esc(state.shop.phone) + '</div>' +
          '<div style="margin-top:4px;font-weight:700;">HOÁ ĐƠN THANH TOÁN' + (isReprint ? ' (IN LẠI)' : '') + '</div>' +
        '</div>' +
        '<div class="receipt-hr"></div>' +
        '<div class="receipt-line"><span>Mã đơn:</span><strong>' + esc(order.code) + '</strong></div>' +
        '<div class="receipt-line"><span>Ngày giờ:</span><span>' + esc(order.date + " " + order.timeLabel) + '</span></div>' +
        '<div class="receipt-line"><span>Hình thức:</span><span>' + esc(order.orderType + (order.tableNote ? " · " + order.tableNote : "")) + '</span></div>' +
        '<div class="receipt-line"><span>Thu ngân:</span><span>' + esc(order.staffName) + '</span></div>' +
        '<div class="receipt-hr"></div>' +
        itemsHtml +
        '<div class="receipt-hr"></div>' +
        '<div class="receipt-line"><span>Tạm tính:</span><span>' + Store.formatVND(order.subtotal) + '</span></div>' +
        (order.discountAmount > 0 ? '<div class="receipt-line"><span>Giảm giá:</span><span>-' + Store.formatVND(order.discountAmount) + '</span></div>' : "") +
        '<div class="receipt-line" style="font-size:14px;font-weight:800;"><span>TỔNG CỘNG:</span><span>' + Store.formatVND(order.total) + '</span></div>' +
        '<div class="receipt-line"><span>Thanh toán:</span><span>' + (order.paymentMethod === "transfer" ? "Chuyển khoản" : "Tiền mặt") + '</span></div>' +
        (order.paymentMethod === "cash"
          ? '<div class="receipt-line"><span>Khách đưa:</span><span>' + Store.formatVND(order.cashReceived) + '</span></div>' +
            '<div class="receipt-line"><span>Tiền thối:</span><span>' + Store.formatVND(order.changeAmount) + '</span></div>'
          : "") +
        (order.status === "voided" ? '<div class="receipt-center" style="margin-top:8px;color:#b91c1c;font-weight:800;">[ĐÃ HỦY: ' + esc(order.voidReason) + ']</div>' : "") +
        '<div class="receipt-hr"></div>' +
        '<div class="receipt-center">Cảm ơn quý khách &amp; Hẹn gặp lại!</div>' +
      '</div>'
    );
  }

  function expandOrderStickers(order) {
    var stickers = [];
    var totalCups = order.items.reduce(function (sum, it) { return sum + (Number(it.qty) || 1); }, 0);
    var cupIdx = 0;
    order.items.forEach(function (it) {
      var q = Number(it.qty) || 1;
      for (var i = 0; i < q; i++) {
        cupIdx += 1;
        stickers.push({
          cupIndex: cupIdx,
          totalCups: totalCups,
          orderCode: order.code,
          timeLabel: order.timeLabel,
          orderType: order.orderType,
          tableNote: order.tableNote,
          name: it.name,
          size: it.size,
          sugar: it.sugar,
          ice: it.ice,
          toppings: it.toppings || [],
          note: it.note || ""
        });
      }
    });
    return stickers;
  }

  function buildStickersHtml(order) {
    var list = expandOrderStickers(order);
    return '<div class="stickers-grid">' + list.map(function (st) {
      var tpText = st.toppings.map(function (t) {
        var tq = Number(t.qty) || 1;
        return (tq > 1 ? tq + "× " : "") + t.name;
      }).join(", ");
      return (
        '<div class="drink-sticker">' +
          '<div class="sticker-head">' +
            '<span>MORRI · ' + esc(st.orderCode) + '</span>' +
            '<span>Ly ' + st.cupIndex + '/' + st.totalCups + '</span>' +
          '</div>' +
          '<div class="sticker-item-name">' + esc(st.name) + ' (' + esc(st.size) + ')</div>' +
          '<div class="sticker-meta">Đường: ' + esc(st.sugar) + ' · Đá: ' + esc(st.ice) + '</div>' +
          (tpText ? '<div class="sticker-toppings">+ ' + esc(tpText) + '</div>' : "") +
          (st.note ? '<div class="sticker-toppings">📝 ' + esc(st.note) + '</div>' : "") +
          '<div class="sticker-foot"><span>' + esc(st.orderType + (st.tableNote ? " · " + st.tableNote : "")) + '</span><span>' + esc(st.timeLabel) + '</span></div>' +
        '</div>'
      );
    }).join("") + '</div>';
  }

  function printDocumentSection(htmlContent) {
    var root = document.getElementById("print-output-root");
    root.innerHTML = htmlContent;
    root.style.display = "block";
    try {
      global.print();
    } catch (e) {
      toast("Trình duyệt nhúng không hỗ trợ in trực tiếp — hãy dùng nút Tải PNG hoặc mở bằng Chrome.", "warn");
    }
    setTimeout(function () {
      root.style.display = "none";
      root.innerHTML = "";
    }, 500);
  }

  function downloadStickersPng(order) {
    var list = expandOrderStickers(order);
    if (list.length === 0) return;
    var w = 420;
    var hPerSticker = 185;
    var gap = 14;
    var canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = list.length * (hPerSticker + gap) + 10;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    list.forEach(function (st, i) {
      var y = 10 + i * (hPerSticker + gap);
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 2;
      ctx.strokeRect(10, y, w - 20, hPerSticker);

      ctx.fillStyle = "#111111";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText("MORRI · " + st.orderCode, 20, y + 24);
      ctx.fillText("Ly " + st.cupIndex + "/" + st.totalCups, w - 85, y + 24);

      ctx.beginPath();
      ctx.moveTo(18, y + 34);
      ctx.lineTo(w - 18, y + 34);
      ctx.stroke();

      ctx.font = "bold 18px sans-serif";
      ctx.fillText(st.name + " (" + st.size + ")", 20, y + 60);

      ctx.font = "bold 14px sans-serif";
      ctx.fillText("Đường: " + st.sugar + " | Đá: " + st.ice, 20, y + 86);

      ctx.font = "13px sans-serif";
      var tpText = st.toppings.map(function (t) { return (t.qty > 1 ? t.qty + "x " : "") + t.name; }).join(", ");
      if (tpText) ctx.fillText("Topping: " + tpText.slice(0, 44), 20, y + 112);
      if (st.note) ctx.fillText("Ghi chú: " + st.note.slice(0, 44), 20, y + 136);

      ctx.fillStyle = "#555555";
      ctx.font = "12px sans-serif";
      ctx.fillText(st.orderType + (st.tableNote ? " · " + st.tableNote : "") + "  (" + st.timeLabel + ")", 20, y + 168);
    });

    canvas.toBlob(function (blob) {
      if (!blob) return;
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "tem-ly-" + order.code + ".png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast("Đã tải ảnh tem dán ly (" + list.length + " tem)!", "success");
    });
  }

  function showReceiptModal(order, isReprint) {
    var stickersCount = expandOrderStickers(order).length;
    var activePrintTab = "bill";
    var reprintTag = isReprint ? " · BẢN IN LẠI" : "";

    function renderPrintModalBody() {
      return (
        '<div class="subtabs" id="print-mode-tabs">' +
          '<button type="button" class="subtab ' + (activePrintTab === "bill" ? "active" : "") + '" data-ptab="bill">🧾 Hoá đơn (Bill)</button>' +
          '<button type="button" class="subtab ' + (activePrintTab === "stickers" ? "active" : "") + '" data-ptab="stickers">🏷️ Tem dán ly (' + stickersCount + ' tem)</button>' +
        '</div>' +
        '<div id="print-tab-bill" style="display:' + (activePrintTab === "bill" ? "block" : "none") + ';">' + buildBillHtml(order, isReprint) + '</div>' +
        '<div id="print-tab-stickers" style="display:' + (activePrintTab === "stickers" ? "block" : "none") + ';">' + buildStickersHtml(order) + '</div>'
      );
    }

    openModal(
      "In Hoá đơn & Tem ly · " + order.code + reprintTag,
      renderPrintModalBody(),
      '<div style="display:flex;gap:6px;flex-wrap:wrap;width:100%;justify-content:flex-end;">' +
        '<button type="button" class="btn btn-secondary btn-sm" id="rcpt-close">Đóng</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" id="rcpt-dl-stickers">⬇ Ảnh Tem ly</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" id="rcpt-print-bill">🖨 ' + (isReprint ? "In lại Bill" : "In Bill") + '</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" id="rcpt-print-stickers">🏷️ In Tem ly</button>' +
        '<button type="button" class="btn btn-primary btn-sm" id="rcpt-print-both">🖨 In Bill + Tem</button>' +
      '</div>'
    );

    document.getElementById("print-mode-tabs").onclick = function (e) {
      var btn = closestEl(e.target, "[data-ptab]");
      if (!btn) return;
      activePrintTab = btn.getAttribute("data-ptab");
      document.querySelectorAll("#print-mode-tabs .subtab").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-ptab") === activePrintTab);
      });
      document.getElementById("print-tab-bill").style.display = activePrintTab === "bill" ? "block" : "none";
      document.getElementById("print-tab-stickers").style.display = activePrintTab === "stickers" ? "block" : "none";
    };

    document.getElementById("rcpt-close").onclick = closeModal;
    document.getElementById("rcpt-dl-stickers").onclick = function () { downloadStickersPng(order); };
    document.getElementById("rcpt-print-bill").onclick = function () { printDocumentSection(buildBillHtml(order, isReprint)); };
    document.getElementById("rcpt-print-stickers").onclick = function () { printDocumentSection(buildStickersHtml(order)); };
    document.getElementById("rcpt-print-both").onclick = function () {
      printDocumentSection(buildBillHtml(order, isReprint) + buildStickersHtml(order));
    };
  }

  // ===== ORDERS TAB =====
  function renderOrdersTab() {
    if (!Logic.canAccessTab(state, "orders")) return;
    var dFilter = ui.ordersDate;
    var sFilter = ui.ordersStatus;
    var q = ui.ordersQuery.trim().toLowerCase();
    var canVoid = Logic.canPerform(state, "void_order");

    var list = state.orders.filter(function (o) {
      if (dFilter && o.date !== dFilter) return false;
      if (sFilter !== "all" && o.status !== sFilter) return false;
      if (q) {
        var text = (o.code + " " + o.staffName + " " + o.tableNote + " " + o.items.map(function (i) { return i.name; }).join(" ")).toLowerCase();
        if (text.indexOf(q) === -1) return false;
      }
      return true;
    });

    var tbody = document.getElementById("orders-tbody");
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" class="muted" style="text-align:center;padding:20px;">Chưa có đơn hàng nào khớp bộ lọc.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (o) {
      var detail = o.items.map(function (i) { return i.qty + "× " + i.name + " (" + i.size + ")"; }).join("<br>");
      var stBadge = o.status === "paid"
        ? '<span class="status-pill st-ok">Đã thu</span>'
        : '<span class="status-pill st-bad" title="' + esc(o.voidReason) + '">Đã hủy</span>';
      return (
        '<tr>' +
          '<td><strong>' + esc(o.code) + '</strong></td>' +
          '<td>' + esc(o.date + " " + o.timeLabel) + '</td>' +
          '<td>' + esc(o.orderType) + (o.tableNote ? '<div class="small muted">' + esc(o.tableNote) + '</div>' : "") + '</td>' +
          '<td>' + detail + '</td>' +
          '<td>' + esc(o.staffName) + '</td>' +
          '<td>' + (o.paymentMethod === "transfer" ? "Chuyển khoản" : "Tiền mặt") + '</td>' +
          '<td class="text-right"><strong>' + Store.formatVND(o.total) + '</strong></td>' +
          '<td>' + stBadge + (o.voidReason ? '<div class="small muted">' + esc(o.voidReason) + '</div>' : "") + '</td>' +
          '<td>' +
            '<div style="display:flex;gap:4px;">' +
              '<button class="btn btn-secondary btn-sm" data-ord-act="bill" data-id="' + esc(o.id) + '">🖨 In lại Bill/Tem</button>' +
              (canVoid && o.status === "paid" ? '<button class="btn btn-danger btn-sm" data-ord-act="void" data-id="' + esc(o.id) + '">Hủy</button>' : "") +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join("");
  }

  function openVoidOrderModal(order) {
    if (!Logic.canPerform(state, "void_order")) {
      toast("Chỉ Admin mới có quyền hủy đơn.", "error");
      return;
    }
    var needPin = !!state.shop.requireManagerPinForVoid;
    openModal(
      "Hủy / Hoàn kho đơn " + order.code,
      '<div class="small muted" style="margin-bottom:10px;">Thao tác này giữ nguyên lịch sử đơn, đánh dấu <b>Đã hủy</b> và hoàn trả lại nguyên liệu đã trừ vào kho.</div>' +
      '<div class="field"><label>Lý do hủy đơn *</label><input type="text" id="void-reason" placeholder="VD: Khách đổi ý, bấm nhầm món..."></div>' +
      (needPin ? '<div class="field" style="margin-top:8px;"><label>Mã PIN Admin</label><input type="password" id="void-pin" inputmode="numeric" placeholder="Nhập PIN Admin"></div>' : ""),
      '<button class="btn btn-secondary" id="v-cancel">Đóng</button>' +
      '<button class="btn btn-danger" id="v-confirm">Xác nhận Hủy &amp; Hoàn kho</button>'
    );
    document.getElementById("v-cancel").onclick = closeModal;
    document.getElementById("v-confirm").onclick = function () {
      var reason = document.getElementById("void-reason").value;
      var pin = needPin ? document.getElementById("void-pin").value : "";
      var res = Logic.voidOrder(state, order.id, pin, reason);
      if (!res.ok) { toast(res.error, "error"); return; }
      toast("Đã hủy đơn " + order.code + " và hoàn kho!", "success");
      closeModal();
      renderAll();
    };
  }

  // ===== INVENTORY TAB =====
  function renderInventoryTab() {
    if (!Logic.canAccessTab(state, "inventory")) return;
    var canAdjust = Logic.canPerform(state, "adjust_stock");
    var canImport = Logic.canPerform(state, "import_stock");
    var canEditIng = Logic.canPerform(state, "edit_ingredient");
    var canViewRecipe = Logic.canPerform(state, "view_recipes");
    var canEditRecipe = Logic.canPerform(state, "edit_recipe");

    if (ui.invSubtab === "recipes" && !canViewRecipe && !canEditRecipe) ui.invSubtab = "stock";

    document.querySelectorAll("#tab-inventory .subtab").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-invtab") === ui.invSubtab);
    });
    document.getElementById("inv-panel-stock").style.display = ui.invSubtab === "stock" ? "block" : "none";
    document.getElementById("inv-panel-logs").style.display = ui.invSubtab === "logs" ? "block" : "none";
    document.getElementById("inv-panel-recipes").style.display = (ui.invSubtab === "recipes" && (canViewRecipe || canEditRecipe)) ? "block" : "none";

    if (ui.invSubtab === "stock") {
      document.getElementById("inv-stock-tbody").innerHTML = state.ingredients.map(function (ing) {
        var st = ing.stock <= 0
          ? '<span class="status-pill st-bad">Hết / Âm</span>'
          : (ing.stock <= ing.minStock ? '<span class="status-pill st-warn">Sắp hết</span>' : '<span class="status-pill st-ok">Đủ</span>');
        return (
          '<tr>' +
            '<td><strong>' + esc(ing.name) + '</strong></td>' +
            '<td>' + esc(ing.unit) + '</td>' +
            '<td class="text-right"><strong>' + ing.stock + '</strong></td>' +
            '<td class="text-right">' + ing.minStock + '</td>' +
            '<td class="text-right">' + Store.formatVND(ing.costPerUnit) + '</td>' +
            '<td>' + st + '</td>' +
            '<td>' +
              '<div style="display:flex;gap:4px;">' +
                (canImport ? '<button class="btn btn-primary btn-sm" data-ing-act="import" data-id="' + esc(ing.id) + '">+ Nhập</button>' : "") +
                (canAdjust ? '<button class="btn btn-secondary btn-sm" data-ing-act="adjust" data-id="' + esc(ing.id) + '">Kiểm kê</button>' : "") +
                (canEditIng ? '<button class="btn btn-outline btn-sm" data-ing-act="edit" data-id="' + esc(ing.id) + '">Sửa</button>' : "") +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join("");
    } else if (ui.invSubtab === "logs") {
      var logs = state.stockLogs.slice(0, 200);
      if (logs.length === 0) {
        document.getElementById("inv-logs-tbody").innerHTML = '<tr><td colspan="7" class="muted" style="text-align:center;padding:18px;">Chưa có biến động kho nào.</td></tr>';
      } else {
        var typeMap = { sale: "Xuất bán", void_restock: "Hoàn hủy đơn", import: "Nhập kho", adjust: "Kiểm kê" };
        document.getElementById("inv-logs-tbody").innerHTML = logs.map(function (l) {
          var cls = l.delta >= 0 ? "st-ok" : "st-warn";
          return (
            '<tr>' +
              '<td>' + esc(l.date + " " + l.timeLabel) + '</td>' +
              '<td>' + esc(l.ingName) + '</td>' +
              '<td><span class="status-pill ' + cls + '">' + esc(typeMap[l.type] || l.type) + '</span></td>' +
              '<td class="text-right"><strong>' + (l.delta > 0 ? "+" : "") + l.delta + ' ' + esc(l.unit) + '</strong></td>' +
              '<td class="text-right">' + l.balanceAfter + ' ' + esc(l.unit) + '</td>' +
              '<td>' + esc(l.note) + '</td>' +
              '<td>' + esc(l.staffName) + '</td>' +
            '</tr>'
          );
        }).join("");
      }
    } else if (ui.invSubtab === "recipes" && (canViewRecipe || canEditRecipe)) {
      var rq = ui.recipeQuery.trim().toLowerCase();
      var ingLookup = {};
      state.ingredients.forEach(function (i) { ingLookup[i.id] = i; });
      function fmtRecipeArr(arr) {
        return (arr || []).map(function (r) {
          var ig = ingLookup[r.ingId];
          return (ig ? ig.name : r.ingId) + ": " + r.qty + (ig ? ig.unit : "");
        }).join(", ");
      }
      var rows = [];
      state.menu.forEach(function (m) {
        if (rq && m.name.toLowerCase().indexOf(rq) === -1) return;
        var summary = getAvailableSizes(m).map(function (sz) {
          return "<b>" + sz + ":</b> " + esc(fmtRecipeArr(m.recipes && m.recipes[sz]));
        }).join("<br>");
        rows.push(
          '<tr>' +
            '<td><strong>' + esc(m.name) + '</strong></td>' +
            '<td>' + esc(getCategoryName(m.categoryId)) + '</td>' +
            '<td class="small">' + summary + '</td>' +
            '<td>' + (canEditRecipe
              ? '<button class="btn btn-secondary btn-sm" data-rec-kind="menu" data-id="' + esc(m.id) + '">Sửa công thức</button>'
              : '<span class="small muted">Chỉ xem</span>') + '</td>' +
          '</tr>'
        );
      });
      state.toppings.forEach(function (tp) {
        if (rq && tp.name.toLowerCase().indexOf(rq) === -1) return;
        rows.push(
          '<tr>' +
            '<td><strong>' + esc(tp.name) + '</strong></td>' +
            '<td>Topping</td>' +
            '<td class="small">' + esc(fmtRecipeArr(tp.recipe)) + '</td>' +
            '<td>' + (canEditRecipe
              ? '<button class="btn btn-secondary btn-sm" data-rec-kind="topping" data-id="' + esc(tp.id) + '">Sửa công thức</button>'
              : '<span class="small muted">Chỉ xem</span>') + '</td>' +
          '</tr>'
        );
      });
      document.getElementById("inv-recipes-tbody").innerHTML = rows.join("");
    }
  }

  function openStockAdjustModal(ing, mode) {
    if (mode === "import" && !Logic.canPerform(state, "import_stock")) { toast("Không có quyền nhập kho.", "error"); return; }
    if (mode !== "import" && !Logic.canPerform(state, "adjust_stock")) { toast("Chỉ Admin được kiểm kê kho.", "error"); return; }
    var title = mode === "import" ? "Nhập kho: " + ing.name : "Kiểm kê / Điều chỉnh: " + ing.name;
    var label = mode === "import" ? "Số lượng nhập thêm (" + ing.unit + ")" : "Chênh lệch (+ tăng / - giảm " + ing.unit + ")";
    openModal(
      title,
      '<div class="small muted" style="margin-bottom:8px;">Tồn hiện tại: <b>' + ing.stock + ' ' + esc(ing.unit) + '</b></div>' +
      '<div class="field"><label>' + esc(label) + '</label><input type="number" id="stk-delta" step="any" placeholder="VD: 1000"></div>' +
      '<div class="field" style="margin-top:8px;"><label>Ghi chú / Nhà cung cấp</label><input type="text" id="stk-note" placeholder="' + (mode === "import" ? "VD: Nhập hàng sáng" : "VD: Kiểm kê cuối ngày") + '"></div>',
      '<button class="btn btn-secondary" id="stk-cancel">Huỷ</button>' +
      '<button class="btn btn-primary" id="stk-save">Lưu kho</button>'
    );
    document.getElementById("stk-cancel").onclick = closeModal;
    document.getElementById("stk-save").onclick = function () {
      var val = parseFloat(document.getElementById("stk-delta").value);
      if (!val || (mode === "import" && val <= 0)) { toast("Vui lòng nhập số lượng hợp lệ.", "error"); return; }
      var res = Logic.adjustStock(state, ing.id, val, mode, document.getElementById("stk-note").value);
      if (!res.ok) { toast(res.error, "error"); return; }
      toast("Đã cập nhật tồn kho " + ing.name, "success");
      closeModal();
      renderAll();
    };
  }

  function openIngredientEditModal(ing) {
    if (!Logic.canPerform(state, "edit_ingredient")) { toast("Chỉ Admin mới được chỉnh sửa nguyên liệu.", "error"); return; }
    var isNew = !ing;
    var obj = ing || { name: "", unit: "g", stock: 0, minStock: 100, costPerUnit: 0 };
    openModal(
      isNew ? "Thêm nguyên liệu mới" : "Sửa nguyên liệu: " + obj.name,
      '<div class="field"><label>Tên nguyên liệu *</label><input type="text" id="ing-name" value="' + esc(obj.name) + '"></div>' +
      '<div class="form-row" style="margin-top:8px;">' +
        '<div class="field"><label>Đơn vị (g, ml, cái, lon...)</label><input type="text" id="ing-unit" value="' + esc(obj.unit) + '"></div>' +
        '<div class="field"><label>Mức báo động tối thiểu</label><input type="number" id="ing-min" value="' + obj.minStock + '"></div>' +
      '</div>' +
      '<div class="form-row">' +
        (isNew ? '<div class="field"><label>Tồn đầu kỳ</label><input type="number" id="ing-stock" value="0"></div>' : "") +
        '<div class="field"><label>Giá vốn / 1 đơn vị (VNĐ)</label><input type="number" id="ing-cost" value="' + obj.costPerUnit + '"></div>' +
      '</div>',
      '<button class="btn btn-secondary" id="ing-cancel">Huỷ</button>' +
      '<button class="btn btn-primary" id="ing-save">Lưu nguyên liệu</button>'
    );
    document.getElementById("ing-cancel").onclick = closeModal;
    document.getElementById("ing-save").onclick = function () {
      var name = document.getElementById("ing-name").value.trim();
      var unit = document.getElementById("ing-unit").value.trim() || "g";
      var minStock = parseFloat(document.getElementById("ing-min").value) || 0;
      var cost = parseFloat(document.getElementById("ing-cost").value) || 0;
      if (!name) { toast("Tên nguyên liệu không được trống.", "error"); return; }
      if (isNew) {
        var initStock = parseFloat(document.getElementById("ing-stock").value) || 0;
        state.ingredients.push({ id: Store.uid("ing"), name: name, unit: unit, stock: initStock, minStock: minStock, costPerUnit: cost });
      } else {
        ing.name = name; ing.unit = unit; ing.minStock = minStock; ing.costPerUnit = cost;
      }
      Store.saveState(state);
      toast("Đã lưu nguyên liệu.", "success");
      closeModal();
      renderAll();
    };
  }

  function openRecipeModal(kind, id) {
    if (!Logic.canPerform(state, "edit_recipe")) { toast("Chỉ Admin mới được sửa công thức.", "error"); return; }
    var target = kind === "menu"
      ? state.menu.find(function (m) { return m.id === id; })
      : state.toppings.find(function (t) { return t.id === id; });
    if (!target) return;

    var keys = kind === "menu" ? getAvailableSizes(target) : ["DEFAULT"];
    var curKey = keys[0];

    function getArr(k) {
      if (kind === "topping") return target.recipe || [];
      return (target.recipes && target.recipes[k]) ? target.recipes[k] : [];
    }
    function setArr(k, arr) {
      if (kind === "topping") target.recipe = arr;
      else { if (!target.recipes) target.recipes = {}; target.recipes[k] = arr; }
    }

    function renderRecipeBody() {
      var tabs = kind === "menu"
        ? '<div class="option-grid" id="rec-sz-tabs">' + keys.map(function (k) {
            return '<button type="button" class="opt-btn ' + (k === curKey ? "selected" : "") + '" data-ksz="' + k + '">Size ' + k + '</button>';
          }).join("") + '</div>'
        : "";
      var rows = getArr(curKey).map(function (r, idx) {
        var opts = state.ingredients.map(function (ing) {
          return '<option value="' + esc(ing.id) + '" ' + (ing.id === r.ingId ? "selected" : "") + '>' + esc(ing.name + " (" + ing.unit + ")") + '</option>';
        }).join("");
        return (
          '<div style="display:flex;gap:6px;margin-bottom:6px;align-items:center;">' +
            '<select class="rec-ing-sel" data-idx="' + idx + '" style="flex:2;padding:6px;border:1px solid var(--border);border-radius:7px;">' + opts + '</select>' +
            '<input type="number" class="rec-qty-inp" data-idx="' + idx + '" value="' + r.qty + '" step="any" style="width:90px;padding:6px;border:1px solid var(--border);border-radius:7px;">' +
            '<button type="button" class="btn btn-danger btn-sm rec-del-row" data-idx="' + idx + '">✕</button>' +
          '</div>'
        );
      }).join("");
      return tabs + '<div id="rec-rows">' + rows + '</div>' +
        '<button type="button" class="btn btn-secondary btn-sm" id="rec-add-row">+ Thêm nguyên liệu vào công thức</button>';
    }

    openModal("Công thức: " + target.name, renderRecipeBody(), '<button class="btn btn-primary" id="rec-done">Lưu &amp; Đóng</button>');

    function wireModal() {
      var tabBox = document.getElementById("rec-sz-tabs");
      if (tabBox) {
        tabBox.querySelectorAll(".opt-btn").forEach(function (b) {
          b.onclick = function () {
            curKey = b.getAttribute("data-ksz");
            document.getElementById("modal-body").innerHTML = renderRecipeBody();
            wireModal();
          };
        });
      }
      document.querySelectorAll(".rec-ing-sel").forEach(function (sel) {
        sel.onchange = function () {
          var arr = getArr(curKey);
          arr[Number(sel.getAttribute("data-idx"))].ingId = sel.value;
          setArr(curKey, arr);
        };
      });
      document.querySelectorAll(".rec-qty-inp").forEach(function (inp) {
        inp.oninput = function () {
          var arr = getArr(curKey);
          arr[Number(inp.getAttribute("data-idx"))].qty = parseFloat(inp.value) || 0;
          setArr(curKey, arr);
        };
      });
      document.querySelectorAll(".rec-del-row").forEach(function (btn) {
        btn.onclick = function () {
          var arr = getArr(curKey);
          arr.splice(Number(btn.getAttribute("data-idx")), 1);
          setArr(curKey, arr);
          document.getElementById("modal-body").innerHTML = renderRecipeBody();
          wireModal();
        };
      });
      document.getElementById("rec-add-row").onclick = function () {
        var arr = getArr(curKey).slice();
        arr.push({ ingId: state.ingredients[0].id, qty: 10 });
        setArr(curKey, arr);
        document.getElementById("modal-body").innerHTML = renderRecipeBody();
        wireModal();
      };
      document.getElementById("rec-done").onclick = function () {
        Store.saveState(state);
        toast("Đã lưu công thức định lượng.", "success");
        closeModal();
        renderInventoryTab();
      };
    }
    wireModal();
  }

  // ===== MENU & OPTIONS MGMT TAB =====
  function renderMenuMgmtTab() {
    if (!Logic.canAccessTab(state, "menu")) return;
    var canEditMenu = Logic.canPerform(state, "edit_menu");
    var canToggleStatus = Logic.canPerform(state, "toggle_menu_status") || canEditMenu;

    document.getElementById("mgmt-menu-title").textContent = canEditMenu
      ? "Đồ uống theo từng nhóm (Admin toàn quyền)"
      : "Bật / Tắt món đang bán (hết món, chỉ đổi trạng thái)";
    document.getElementById("btn-add-menu-item").style.display = canEditMenu ? "inline-flex" : "none";
    document.getElementById("btn-add-topping").style.display = canEditMenu ? "inline-flex" : "none";
    var optCard = document.getElementById("mgmt-options-card");
    if (optCard) optCard.style.display = canEditMenu ? "block" : "none";

    var catOpts = '<option value="all">Tất cả nhóm món</option>' +
      state.categories.map(function (c) {
        return '<option value="' + esc(c.id) + '" ' + (ui.mgmtCat === c.id ? "selected" : "") + '>' + esc((c.icon || "") + " " + c.name) + '</option>';
      }).join("");
    document.getElementById("mgmt-cat-filter").innerHTML = catOpts;

    var catsToShow = ui.mgmtCat === "all" ? state.categories : state.categories.filter(function (c) { return c.id === ui.mgmtCat; });
    document.getElementById("mgmt-menu-sections").innerHTML = catsToShow.map(function (cat) {
      var list = state.menu.filter(function (m) { return m.categoryId === cat.id; });
      if (list.length === 0) return "";
      var rows = list.map(function (m) {
        var pText = ["S", "M", "L"].filter(function (s) { return m.prices[s] > 0; }).map(function (s) {
          return s + ":" + Math.round(m.prices[s] / 1000) + "k";
        }).join(" · ");
        return (
          '<tr>' +
            '<td><strong>' + esc(m.name) + '</strong>' + (m.bestSeller ? ' <span class="tag-hot">HOT</span>' : "") + '</td>' +
            '<td class="small">' + esc(pText) + '</td>' +
            '<td>' + (m.active ? '<span class="status-pill st-ok">Đang bán</span>' : '<span class="status-pill st-bad">Tạm hết</span>') + '</td>' +
            '<td><div style="display:flex;gap:4px;">' +
              (canEditMenu ? '<button class="btn btn-secondary btn-sm" data-mgt-act="edit-item" data-id="' + esc(m.id) + '">Sửa</button>' : "") +
              (canToggleStatus ? '<button class="btn btn-outline btn-sm" data-mgt-act="toggle-item" data-id="' + esc(m.id) + '">' + (m.active ? "Tắt (Hết)" : "Bật bán") + '</button>' : "") +
            '</div></td>' +
          '</tr>'
        );
      }).join("");
      return (
        '<div style="margin-bottom:14px;">' +
          '<h4 style="margin:6px 0;color:var(--primary);">' + esc((cat.icon || "") + " " + cat.name) + ' (' + list.length + ' món)</h4>' +
          '<div class="table-wrap"><table><thead><tr><th>Tên món</th><th>Giá S / M / L</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '</div>'
      );
    }).join("");

    document.getElementById("mgmt-topping-tbody").innerHTML = state.toppings.map(function (t) {
      return (
        '<tr>' +
          '<td><strong>' + esc(t.name) + '</strong></td>' +
          '<td class="text-right">' + Store.formatVND(t.price) + '</td>' +
          '<td>' + (t.active ? '<span class="status-pill st-ok">Còn</span>' : '<span class="status-pill st-bad">Hết</span>') + '</td>' +
          '<td><div style="display:flex;gap:4px;">' +
            (canEditMenu ? '<button class="btn btn-secondary btn-sm" data-mgt-act="edit-tp" data-id="' + esc(t.id) + '">Sửa</button>' : "") +
            (canToggleStatus ? '<button class="btn btn-outline btn-sm" data-mgt-act="toggle-tp" data-id="' + esc(t.id) + '">' + (t.active ? "Tắt (Hết)" : "Bật bán") + '</button>' : "") +
          '</div></td>' +
        '</tr>'
      );
    }).join("");

    if (canEditMenu) {
      var optRows = [];
      (state.sugarOptions || []).forEach(function (s) {
        optRows.push(
          '<tr><td>Độ ngọt</td><td><strong>' + esc(s.name) + '</strong></td>' +
          '<td>' + (s.active !== false ? '<span class="status-pill st-ok">Hiện</span>' : '<span class="status-pill st-muted">Ẩn</span>') + '</td>' +
          '<td><div style="display:flex;gap:4px;">' +
            '<button class="btn btn-secondary btn-sm" data-mgt-act="edit-sugar" data-id="' + esc(s.id) + '">Sửa</button>' +
            '<button class="btn btn-outline btn-sm" data-mgt-act="toggle-sugar" data-id="' + esc(s.id) + '">' + (s.active !== false ? "Ẩn" : "Hiện") + '</button>' +
          '</div></td></tr>'
        );
      });
      (state.iceOptions || []).forEach(function (ic) {
        optRows.push(
          '<tr><td>Lượng đá</td><td><strong>' + esc(ic.name) + '</strong></td>' +
          '<td>' + (ic.active !== false ? '<span class="status-pill st-ok">Hiện</span>' : '<span class="status-pill st-muted">Ẩn</span>') + '</td>' +
          '<td><div style="display:flex;gap:4px;">' +
            '<button class="btn btn-secondary btn-sm" data-mgt-act="edit-ice" data-id="' + esc(ic.id) + '">Sửa</button>' +
            '<button class="btn btn-outline btn-sm" data-mgt-act="toggle-ice" data-id="' + esc(ic.id) + '">' + (ic.active !== false ? "Ẩn" : "Hiện") + '</button>' +
          '</div></td></tr>'
        );
      });
      document.getElementById("mgmt-options-tbody").innerHTML = optRows.join("");
    } else {
      document.getElementById("mgmt-options-tbody").innerHTML = "";
    }
  }

  function openMenuItemModal(item) {
    if (!Logic.canPerform(state, "edit_menu")) { toast("Chỉ Admin mới được chỉnh sửa Menu.", "error"); return; }
    var isNew = !item;
    var obj = item || {
      categoryId: ui.mgmtCat !== "all" ? ui.mgmtCat : state.categories[0].id,
      name: "", prices: { M: 30000, L: 35000 }, bestSeller: false, active: true,
      recipes: { M: [{ ingId: "ing-ly", qty: 1 }], L: [{ ingId: "ing-ly", qty: 1 }] }
    };
    var catOpts = state.categories.map(function (c) {
      return '<option value="' + esc(c.id) + '" ' + (c.id === obj.categoryId ? "selected" : "") + '>' + esc(c.name) + '</option>';
    }).join("");
    openModal(
      isNew ? "Thêm món mới" : "Sửa món: " + obj.name,
      '<div class="field"><label>Tên món *</label><input type="text" id="mi-name" value="' + esc(obj.name) + '"></div>' +
      '<div class="field" style="margin-top:8px;"><label>Nhóm món</label><select id="mi-cat">' + catOpts + '</select></div>' +
      '<div class="form-row" style="margin-top:8px;">' +
        '<div class="field"><label>Giá Size S (0 = tắt)</label><input type="number" id="mi-ps" step="1000" value="' + (obj.prices.S || 0) + '"></div>' +
        '<div class="field"><label>Giá Size M (0 = tắt)</label><input type="number" id="mi-pm" step="1000" value="' + (obj.prices.M || 0) + '"></div>' +
        '<div class="field"><label>Giá Size L (0 = tắt)</label><input type="number" id="mi-pl" step="1000" value="' + (obj.prices.L || 0) + '"></div>' +
      '</div>' +
      '<label style="display:flex;align-items:center;gap:6px;margin-top:6px;font-weight:600;">' +
        '<input type="checkbox" id="mi-hot" ' + (obj.bestSeller ? "checked" : "") + '> Gắn nhãn BÁN CHẠY' +
      '</label>',
      '<button class="btn btn-secondary" id="mi-cancel">Huỷ</button>' +
      '<button class="btn btn-primary" id="mi-save">Lưu món</button>'
    );
    document.getElementById("mi-cancel").onclick = closeModal;
    document.getElementById("mi-save").onclick = function () {
      var name = document.getElementById("mi-name").value.trim();
      var catId = document.getElementById("mi-cat").value;
      var prices = {};
      var ps = Math.round(Number(document.getElementById("mi-ps").value) || 0);
      var pm = Math.round(Number(document.getElementById("mi-pm").value) || 0);
      var pl = Math.round(Number(document.getElementById("mi-pl").value) || 0);
      if (ps > 0) prices.S = ps;
      if (pm > 0) prices.M = pm;
      if (pl > 0) prices.L = pl;
      if (!name || Object.keys(prices).length === 0) { toast("Cần nhập tên món và ít nhất 1 size có giá > 0.", "error"); return; }
      var hot = document.getElementById("mi-hot").checked;
      if (isNew) {
        var recipes = {};
        Object.keys(prices).forEach(function (sz) { recipes[sz] = [{ ingId: "ing-ly", qty: 1 }]; });
        state.menu.unshift({ id: Store.uid("item"), categoryId: catId, name: name, prices: prices, bestSeller: hot, active: true, recipes: recipes });
      } else {
        item.name = name; item.categoryId = catId; item.prices = prices; item.bestSeller = hot;
        Object.keys(prices).forEach(function (sz) {
          if (!item.recipes) item.recipes = {};
          if (!item.recipes[sz]) item.recipes[sz] = [{ ingId: "ing-ly", qty: 1 }];
        });
      }
      Store.saveState(state);
      toast("Đã lưu món.", "success");
      closeModal();
      renderAll();
    };
  }

  function openToppingModal(tp) {
    if (!Logic.canPerform(state, "edit_menu")) { toast("Chỉ Admin mới được chỉnh sửa Topping.", "error"); return; }
    var isNew = !tp;
    var obj = tp || { name: "", price: 5000, active: true };
    openModal(
      isNew ? "Thêm topping mới" : "Sửa topping: " + obj.name,
      '<div class="field"><label>Tên topping *</label><input type="text" id="tp-name" value="' + esc(obj.name) + '"></div>' +
      '<div class="field" style="margin-top:8px;"><label>Giá bán (VNĐ)</label><input type="number" id="tp-price" step="1000" value="' + obj.price + '"></div>',
      '<button class="btn btn-secondary" id="tp-cancel">Huỷ</button>' +
      '<button class="btn btn-primary" id="tp-save">Lưu topping</button>'
    );
    document.getElementById("tp-cancel").onclick = closeModal;
    document.getElementById("tp-save").onclick = function () {
      var name = document.getElementById("tp-name").value.trim();
      var price = Math.round(Number(document.getElementById("tp-price").value) || 0);
      if (!name || price <= 0) { toast("Nhập tên và giá > 0.", "error"); return; }
      if (isNew) state.toppings.push({ id: Store.uid("tp"), name: name, price: price, active: true, recipe: [] });
      else { tp.name = name; tp.price = price; }
      Store.saveState(state);
      toast("Đã lưu topping.", "success");
      closeModal();
      renderAll();
    };
  }

  function openDrinkOptionModal(kind, opt) {
    if (!Logic.canPerform(state, "edit_menu")) return;
    var isNew = !opt;
    var label = kind === "sugar" ? "Độ ngọt" : "Lượng đá";
    openModal(
      (isNew ? "Thêm tuỳ chọn " : "Sửa tuỳ chọn ") + label,
      '<div class="field"><label>Tên hiển thị *</label><input type="text" id="opt-name-inp" value="' + esc(opt ? opt.name : "") + '" placeholder="' + (kind === "sugar" ? "VD: Ít ngọt 60%" : "VD: Đá xay nhuyễn") + '"></div>',
      '<button class="btn btn-secondary" id="opt-cancel">Huỷ</button>' +
      '<button class="btn btn-primary" id="opt-save">Lưu tuỳ chọn</button>'
    );
    document.getElementById("opt-cancel").onclick = closeModal;
    document.getElementById("opt-save").onclick = function () {
      var name = document.getElementById("opt-name-inp").value.trim();
      if (!name) { toast("Tên tuỳ chọn không được trống.", "error"); return; }
      var arr = kind === "sugar" ? state.sugarOptions : state.iceOptions;
      if (isNew) arr.push({ id: Store.uid(kind === "sugar" ? "sg" : "ic"), name: name, active: true });
      else opt.name = name;
      Store.saveState(state);
      toast("Đã lưu tuỳ chọn " + label, "success");
      closeModal();
      renderAll();
    };
  }

  // ===== STAFF & SHIFTS TAB =====
  function renderStaffTab() {
    if (!Logic.canAccessTab(state, "staff")) return;
    // Chấm công cho tất cả mọi người TRỪ Admin (Admin không cần chấm công)
    var clockableStaff = state.staff.filter(function (s) { return s.active && s.roleKey !== "admin"; });
    var quickTbody = document.getElementById("quick-shift-tbody");
    if (clockableStaff.length === 0) {
      quickTbody.innerHTML = '<tr><td colspan="4" class="muted">Chưa có nhân viên / quản lý cần chấm công.</td></tr>';
    } else {
      quickTbody.innerHTML = clockableStaff.map(function (s) {
        var openSh = state.shifts.find(function (sh) { return sh.staffId === s.id && !sh.checkOutAt; });
        var stHtml = openSh
          ? '<span class="status-pill st-ok">Đang ca từ ' + esc(openSh.checkInLabel.slice(11, 16)) + '</span>'
          : '<span class="status-pill st-muted">Chưa vào ca</span>';
        var btnHtml = openSh
          ? '<button type="button" class="btn btn-danger btn-sm" data-qshift-id="' + esc(s.id) + '">Ra ca</button>'
          : '<button type="button" class="btn btn-success btn-sm" data-qshift-id="' + esc(s.id) + '">Vào ca</button>';
        return (
          '<tr>' +
            '<td><strong>' + esc(s.name) + '</strong></td>' +
            '<td>' + esc(s.role) + '</td>' +
            '<td>' + stHtml + '</td>' +
            '<td>' + btnHtml + '</td>' +
          '</tr>'
        );
      }).join("");
    }

    var shifts = state.shifts.slice(0, 60);
    var canEditShift = Logic.canPerform(state, "shift");
    if (shifts.length === 0) {
      document.getElementById("shifts-tbody").innerHTML = '<tr><td colspan="6" class="muted" style="text-align:center;padding:16px;">Chưa có dữ liệu chấm công.</td></tr>';
    } else {
      document.getElementById("shifts-tbody").innerHTML = shifts.map(function (sh) {
        var hrs = sh.checkOutAt ? (Math.round((sh.workMinutes / 60) * 100) / 100) + "h" : '<span class="status-pill st-ok">Đang làm</span>';
        return (
          '<tr>' +
            '<td><strong>' + esc(sh.staffName) + '</strong></td>' +
            '<td class="small">' + esc(sh.checkInLabel) + '</td>' +
            '<td class="small">' + (sh.checkOutLabel ? esc(sh.checkOutLabel) : "—") + '</td>' +
            '<td class="text-right">' + hrs + '</td>' +
            '<td class="text-right">' + (sh.checkOutAt ? Store.formatVND(sh.estimatedWage) : "—") + '</td>' +
            '<td>' + (canEditShift ? '<button type="button" class="btn btn-outline btn-sm" data-edit-shift-id="' + esc(sh.id) + '">✏️ Sửa giờ</button>' : '') + '</td>' +
          '</tr>'
        );
      }).join("");
    }

    if (Logic.canPerform(state, "edit_staff")) {
      document.getElementById("staff-tbody").innerHTML = state.staff.map(function (s) {
        return (
          '<tr>' +
            '<td><strong>' + esc(s.name) + '</strong></td>' +
            '<td><span class="status-pill st-muted">' + esc(s.role) + '</span></td>' +
            '<td class="text-right">' + (s.roleKey === "admin" ? "—" : Store.formatVND(s.hourlyRate)) + '</td>' +
            '<td>' + (s.active ? '<span class="status-pill st-ok">Hoạt động</span>' : '<span class="status-pill st-muted">Nghỉ</span>') + '</td>' +
            '<td><button class="btn btn-outline btn-sm" data-stf-act="edit" data-id="' + esc(s.id) + '">Đặt tên / MK</button></td>' +
          '</tr>'
        );
      }).join("");
    }

    if (Logic.canPerform(state, "edit_manager_perms")) {
      var curPerms = Array.isArray(state.shop.managerPerms) ? state.shop.managerPerms : [];
      document.getElementById("mgr-perms-list").innerHTML = Logic.MANAGER_PERM_CATALOG.map(function (p) {
        var checked = curPerms.indexOf(p.key) !== -1;
        return (
          '<label style="display:flex;align-items:center;gap:8px;padding:7px 9px;background:var(--bg);border:1px solid var(--border);border-radius:8px;cursor:pointer;">' +
            '<input type="checkbox" class="mgr-perm-chk" value="' + esc(p.key) + '" ' + (checked ? "checked" : "") + '>' +
            '<span>' + esc(p.label) + '</span>' +
          '</label>'
        );
      }).join("");
    }
  }

  function openEditShiftModal(sh) {
    if (!Logic.canPerform(state, "shift")) { toast("Chỉ Quản lý hoặc Admin mới được sửa giờ chấm công.", "error"); return; }
    var toInputVal = function (lbl, iso) {
      var s = lbl ? String(lbl).trim().replace(" ", "T") : "";
      if (s.length >= 16) return s.slice(0, 16);
      if (iso) {
        var d = new Date(iso);
        if (!isNaN(d.getTime())) return Store.localDateTimeStr(d).replace(" ", "T").slice(0, 16);
      }
      return "";
    };
    var inVal = toInputVal(sh.checkInLabel, sh.checkInAt);
    var outVal = toInputVal(sh.checkOutLabel, sh.checkOutAt);
    openModal(
      "Sửa giờ ca · " + sh.staffName,
      '<div class="field"><label>Giờ vào ca *</label><input type="datetime-local" id="esh-in" value="' + esc(inVal) + '"></div>' +
      '<div class="field" style="margin-top:10px;"><label>Giờ ra ca (để trống nếu đang làm)</label><div style="display:flex;gap:8px;align-items:center;"><input type="datetime-local" id="esh-out" value="' + esc(outVal) + '" style="flex:1;"><button type="button" class="btn btn-outline btn-sm" id="esh-clear-out">Xoá giờ ra</button></div></div>',
      '<button type="button" class="btn btn-secondary" id="esh-cancel">Huỷ</button>' +
      '<button type="button" class="btn btn-primary" id="esh-save">Lưu giờ ca</button>'
    );
    document.getElementById("esh-cancel").onclick = closeModal;
    document.getElementById("esh-clear-out").onclick = function () { document.getElementById("esh-out").value = ""; };
    document.getElementById("esh-save").onclick = function () {
      var res = Logic.editShift(state, sh.id, document.getElementById("esh-in").value, document.getElementById("esh-out").value);
      if (!res.ok) { toast(res.error, "error"); return; }
      toast("Đã cập nhật giờ ca cho " + sh.staffName, "success");
      closeModal();
      renderAll();
    };
  }

  function openStaffModal(member) {
    if (!Logic.canPerform(state, "edit_staff")) { toast("Chỉ Admin mới được quản lý nhân viên.", "error"); return; }
    var isNew = !member;
    var obj = member || { name: "", roleKey: "staff", role: "Nhân viên", hourlyRate: 25000, active: true };
    var rk = obj.roleKey || "staff";
    openModal(
      isNew ? "Thêm tài khoản mới" : "Đặt tên & mật khẩu: " + obj.name,
      '<div class="field"><label>Tên hiển thị *</label><input type="text" id="stf-name" value="' + esc(obj.name) + '" placeholder="VD: Bé Na, Anh Minh..."></div>' +
      '<div class="form-row" style="margin-top:8px;">' +
        '<div class="field"><label>Phân quyền *</label><select id="stf-role">' +
          '<option value="admin" ' + (rk === "admin" ? "selected" : "") + '>Admin (Toàn quyền, không cần chấm công)</option>' +
          '<option value="manager" ' + (rk === "manager" ? "selected" : "") + '>Quản lý (Theo quyền Admin cấp + Chấm công mọi người)</option>' +
          '<option value="staff" ' + (rk === "staff" ? "selected" : "") + '>Nhân viên (Chỉ Order)</option>' +
        '</select></div>' +
        '<div class="field"><label>Lương/giờ (VNĐ, Admin để 0)</label><input type="number" id="stf-rate" step="1000" value="' + obj.hourlyRate + '"></div>' +
      '</div>' +
      '<div class="field"><label>' + (isNew ? "Mật khẩu / PIN * (chữ hoặc số)" : "Đặt mật khẩu / PIN mới (để trống nếu giữ nguyên)") + '</label><input type="password" id="stf-pin" maxlength="32" placeholder="VD: 1234 hoặc morri2026"></div>' +
      '<label style="display:flex;align-items:center;gap:6px;margin-top:8px;"><input type="checkbox" id="stf-active" ' + (obj.active ? "checked" : "") + '> Tài khoản đang hoạt động</label>',
      '<button class="btn btn-secondary" id="stf-cancel">Huỷ</button>' +
      '<button class="btn btn-primary" id="stf-save">Lưu tài khoản</button>'
    );
    document.getElementById("stf-cancel").onclick = closeModal;
    document.getElementById("stf-save").onclick = function () {
      var name = document.getElementById("stf-name").value.trim();
      var roleKey = document.getElementById("stf-role").value;
      var roleLabel = Logic.ROLE_PERMISSIONS[roleKey].label;
      var rate = roleKey === "admin" ? 0 : Math.round(Number(document.getElementById("stf-rate").value) || 0);
      var pin = document.getElementById("stf-pin").value.trim();
      var active = document.getElementById("stf-active").checked;
      if (!name || (isNew && !pin)) { toast("Vui lòng nhập đủ tên và mật khẩu/PIN.", "error"); return; }
      if (isNew) {
        state.staff.push({ id: Store.uid("nv"), name: name, role: roleLabel, roleKey: roleKey, hourlyRate: rate, pinHash: Data.hashPin(pin), active: active });
      } else {
        member.name = name; member.role = roleLabel; member.roleKey = roleKey; member.hourlyRate = rate; member.active = active;
        if (pin) member.pinHash = Data.hashPin(pin);
      }
      Store.saveState(state);
      toast("Đã lưu tài khoản " + name, "success");
      closeModal();
      renderAll();
    };
  }

  // ===== REPORT / BLIND CASH RECON / LOW STOCK TAB =====
  function renderReportTab() {
    if (!Logic.canAccessTab(state, "report")) return;
    var canFullReport = Logic.canPerform(state, "view_report");
    var canBlindRecon = Logic.canPerform(state, "blind_cash_recon") || canFullReport;
    var canLowStock = Logic.canPerform(state, "low_stock_view") || canFullReport;

    var dateToShow = canFullReport ? ui.reportDate : Store.localDateStr();
    var zCard = document.getElementById("report-z-card");
    var topCard = document.getElementById("report-top-card");
    var reconCard = document.getElementById("recon-card");
    var lowCard = document.getElementById("report-lowstock-card");

    zCard.style.display = canFullReport ? "block" : "none";
    topCard.style.display = canFullReport ? "block" : "none";
    reconCard.style.display = canBlindRecon ? "block" : "none";
    lowCard.style.display = canLowStock ? "block" : "none";

    document.getElementById("recon-date-lbl").textContent = "Ngày " + dateToShow;
    var savedRecon = (state.cashReconciliations || {})[dateToShow] || {};

    if (canFullReport) {
      var rep = Logic.computeDailyReport(state, dateToShow);
      document.getElementById("report-date").value = dateToShow;
      document.getElementById("report-stats-grid").innerHTML =
        '<div class="stat-card"><div class="stat-label">Doanh thu thực (đã trừ hủy)</div><div class="stat-value" style="color:var(--primary);">' + Store.formatVND(rep.revenue) + '</div><div class="stat-sub">' + rep.paidCount + ' đơn · ' + rep.cupsSold + ' ly</div></div>' +
        '<div class="stat-card"><div class="stat-label">Tiền mặt / Chuyển khoản</div><div class="stat-value" style="font-size:16px;">' + Store.formatVND(rep.cashRevenue) + '</div><div class="stat-sub">CK: ' + Store.formatVND(rep.transferRevenue) + '</div></div>' +
        '<div class="stat-card"><div class="stat-label">Giá vốn NL / Lãi gộp ước tính</div><div class="stat-value" style="font-size:16px;color:var(--success);">' + Store.formatVND(rep.grossProfit) + '</div><div class="stat-sub">Giá vốn NL: ' + Store.formatVND(rep.cogs) + '</div></div>' +
        '<div class="stat-card"><div class="stat-label">Đơn hủy / Giờ công</div><div class="stat-value" style="font-size:16px;">' + rep.voidCount + ' đơn hủy</div><div class="stat-sub">' + rep.totalHours + 'h công · ' + Store.formatVND(rep.totalWage) + '</div></div>';

      document.getElementById("report-top-tbody").innerHTML = rep.topItems.length === 0
        ? '<tr><td colspan="3" class="muted">Chưa có món nào bán trong ngày ' + esc(dateToShow) + '.</td></tr>'
        : rep.topItems.map(function (t) {
            return '<tr><td><strong>' + esc(t.name) + '</strong></td><td class="text-right">' + t.qty + '</td><td class="text-right">' + Store.formatVND(t.amount) + '</td></tr>';
          }).join("");

      document.getElementById("recon-opening-field").style.display = "block";
      document.getElementById("recon-summary").style.display = "block";
      document.getElementById("recon-opening").value = savedRecon.opening != null ? savedRecon.opening : (state.shop.openingCash || 0);
      document.getElementById("recon-actual").value = savedRecon.actual != null ? savedRecon.actual : "";
      updateReconPreview(rep.cashRevenue);
    } else {
      // Chế độ đối soát mù cho Quản lý: KHÔNG hiện đầu ca, KHÔNG hiện két lý thuyết/chênh lệch/doanh thu
      document.getElementById("report-stats-grid").innerHTML = "";
      document.getElementById("report-top-tbody").innerHTML = "";
      document.getElementById("recon-opening-field").style.display = "none";
      document.getElementById("recon-summary").style.display = "none";
      document.getElementById("recon-summary").innerHTML = "";
      document.getElementById("recon-actual").value = savedRecon.actual != null ? savedRecon.actual : "";
    }

    var noteEl = document.getElementById("recon-saved-note");
    if (savedRecon && savedRecon.savedAt) {
      noteEl.textContent = "Đã lưu lần cuối bởi " + (savedRecon.savedBy || "—") + " lúc " + Store.localDateTimeStr(savedRecon.savedAt);
    } else {
      noteEl.textContent = "";
    }

    if (canLowStock) {
      var lowStock = state.ingredients.filter(function (ing) { return ing.stock <= ing.minStock; });
      document.getElementById("report-lowstock-tbody").innerHTML = lowStock.length === 0
        ? '<tr><td colspan="3" class="muted">Tất cả nguyên liệu đều đủ dùng.</td></tr>'
        : lowStock.map(function (i) {
            return '<tr><td><strong>' + esc(i.name) + '</strong></td><td class="text-right" style="color:var(--danger);font-weight:700;">' + i.stock + ' ' + esc(i.unit) + '</td><td class="text-right">' + i.minStock + ' ' + esc(i.unit) + '</td></tr>';
          }).join("");
    } else {
      document.getElementById("report-lowstock-tbody").innerHTML = "";
    }
  }

  function updateReconPreview(cashRevenue) {
    if (!Logic.canPerform(state, "view_report")) return;
    var openCash = Math.round(Number(document.getElementById("recon-opening").value) || 0);
    var expected = openCash + cashRevenue;
    var actRaw = document.getElementById("recon-actual").value;
    var act = actRaw === "" ? null : Math.round(Number(actRaw) || 0);
    var diffHtml = act === null
      ? "Chưa nhập tiền đếm thực tế."
      : "Chênh lệch: <strong style='color:" + (act - expected === 0 ? "var(--success)" : "var(--danger)") + ";'>" +
        (act - expected > 0 ? "+" : "") + Store.formatVND(act - expected) + "</strong>";
    document.getElementById("recon-summary").innerHTML =
      "Két lý thuyết (Đầu ca + Thu tiền mặt): <strong>" + Store.formatVND(expected) + "</strong> · " + diffHtml;
  }

  // ===== SETTINGS MODAL (WITH CUSTOM QR IMAGE UPLOAD) =====
  function compressImageFile(file, maxSide, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        cb(null, canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = function () { cb("Ảnh không hợp lệ."); };
      img.src = reader.result;
    };
    reader.onerror = function () { cb("Không đọc được file ảnh."); };
    reader.readAsDataURL(file);
  }

  function openSettingsModal() {
    if (!Logic.canPerform(state, "settings")) { toast("Chỉ Admin mới được mở Cài đặt.", "error"); return; }
    var usageKB = Store.storageUsageKB();
    var tempQr = state.shop.customQrDataUrl || "";
    openModal(
      "Cài đặt Quán, Ảnh Mã QR & Đồng bộ Google Sheets",
      '<div class="field"><label>Tên quán trên Bill</label><input type="text" id="set-name" value="' + esc(state.shop.name) + '"></div>' +
      '<div class="form-row" style="margin-top:8px;">' +
        '<div class="field"><label>Địa chỉ</label><input type="text" id="set-addr" value="' + esc(state.shop.address) + '"></div>' +
        '<div class="field"><label>Số điện thoại</label><input type="text" id="set-phone" value="' + esc(state.shop.phone) + '"></div>' +
      '</div>' +
      '<div class="card" style="background:var(--bg);padding:10px;margin:8px 0;">' +
        '<div class="small" style="margin-bottom:6px;"><strong>📷 Ảnh mã QR chuyển khoản của quán (tự tải lên)</strong></div>' +
        '<div id="set-qr-preview" style="margin-bottom:8px;">' +
          (tempQr ? '<img src="' + tempQr + '" style="max-width:150px;border-radius:8px;border:1px solid var(--border);">' : '<span class="small muted">Chưa chọn ảnh QR (nếu để trống sẽ dùng VietQR bên dưới nếu có).</span>') +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<label class="btn btn-primary btn-sm" style="cursor:pointer;">📷 Chọn / Thay ảnh QR<input type="file" id="set-qr-file" accept="image/*" style="display:none;"></label>' +
          '<button type="button" class="btn btn-outline btn-sm" id="set-qr-clear">Xoá ảnh QR</button>' +
        '</div>' +
      '</div>' +
      '<div class="form-row">' +
        '<div class="field"><label>Ngân hàng VietQR (tuỳ chọn)</label><input type="text" id="set-bank" value="' + esc(state.shop.bankCode) + '" placeholder="MB"></div>' +
        '<div class="field"><label>Số tài khoản</label><input type="text" id="set-acc" value="' + esc(state.shop.bankAccount) + '" placeholder="0357108018"></div>' +
      '</div>' +
      '<div class="form-row">' +
        '<div class="field"><label>Tên chủ tài khoản</label><input type="text" id="set-owner" value="' + esc(state.shop.bankOwner) + '"></div>' +
        '<div class="field"><label>Tiền đầu ca mặc định (VND)</label><input type="number" id="set-open-cash" step="1000" value="' + (state.shop.openingCash || 0) + '"></div>' +
      '</div>' +
      '<div class="field"><label>URL Web App Google Apps Script (/exec) để đẩy đơn lên Google Sheets (tuỳ chọn)</label>' +
        '<input type="text" id="set-sync-url" value="' + esc(state.shop.cloudSyncUrl || "") + '" placeholder="https://script.google.com/macros/s/.../exec"></div>' +
      '<label style="display:flex;align-items:center;gap:6px;margin:8px 0 12px 0;"><input type="checkbox" id="set-void-pin" ' + (state.shop.requireManagerPinForVoid ? "checked" : "") + '> Yêu cầu mật khẩu/PIN khi hủy đơn</label>' +
      '<div class="card" style="background:var(--bg);margin-bottom:0;">' +
        '<div class="small"><strong>Sao lưu &amp; Khôi phục (đang dùng ~' + usageKB + ' KB / ~5.000 KB)</strong></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">' +
          '<button type="button" class="btn btn-secondary btn-sm" id="set-export-json">💾 Tải JSON Backup</button>' +
          '<label class="btn btn-secondary btn-sm" style="cursor:pointer;">📥 Khôi phục JSON<input type="file" id="set-import-json" accept=".json,application/json" style="display:none;"></label>' +
          '<button type="button" class="btn btn-danger btn-sm" id="set-reset-demo">↺ Đặt lại dữ liệu gốc</button>' +
        '</div>' +
      '</div>',
      '<button class="btn btn-secondary" id="set-cancel">Đóng</button>' +
      '<button class="btn btn-primary" id="set-save">Lưu cài đặt</button>'
    );

    document.getElementById("set-qr-file").onchange = function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      compressImageFile(file, 420, function (err, dataUrl) {
        if (err) { toast(err, "error"); return; }
        tempQr = dataUrl;
        document.getElementById("set-qr-preview").innerHTML = '<img src="' + tempQr + '" style="max-width:150px;border-radius:8px;border:1px solid var(--border);">';
        toast("Đã tải ảnh QR (bấm Lưu cài đặt để áp dụng).", "success");
      });
    };
    document.getElementById("set-qr-clear").onclick = function () {
      tempQr = "";
      document.getElementById("set-qr-preview").innerHTML = '<span class="small muted">Đã xoá ảnh QR.</span>';
    };

    document.getElementById("set-cancel").onclick = closeModal;
    document.getElementById("set-save").onclick = function () {
      state.shop.name = document.getElementById("set-name").value.trim() || state.shop.name;
      state.shop.address = document.getElementById("set-addr").value.trim();
      state.shop.phone = document.getElementById("set-phone").value.trim();
      state.shop.customQrDataUrl = tempQr;
      state.shop.bankCode = document.getElementById("set-bank").value.trim();
      state.shop.bankAccount = document.getElementById("set-acc").value.trim();
      state.shop.bankOwner = document.getElementById("set-owner").value.trim();
      state.shop.openingCash = Math.round(Number(document.getElementById("set-open-cash").value) || 0);
      state.shop.cloudSyncUrl = document.getElementById("set-sync-url").value.trim();
      state.shop.requireManagerPinForVoid = document.getElementById("set-void-pin").checked;
      var saved = Store.saveState(state);
      if (!saved.ok) { toast(saved.error, "error"); return; }
      toast("Đã lưu cài đặt quán.", "success");
      closeModal();
      renderAll();
    };
    document.getElementById("set-export-json").onclick = function () {
      Store.downloadJSON("morri-pos-backup-" + Store.localDateStr() + ".json", state);
      toast("Đã xuất file JSON sao lưu.", "success");
    };
    document.getElementById("set-import-json").onchange = function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(reader.result);
          var err = Store.validateBackupObject(parsed);
          if (err) { toast(err, "error"); return; }
          state = Store.migrateState(parsed);
          Store.saveState(state);
          toast("Đã khôi phục toàn bộ dữ liệu từ backup!", "success");
          closeModal();
          renderAll();
        } catch (e) {
          toast("Lỗi đọc file JSON: " + e.message, "error");
        }
      };
      reader.readAsText(file);
    };
    var resetArmed = false;
    document.getElementById("set-reset-demo").onclick = function (e) {
      if (!resetArmed) {
        resetArmed = true;
        e.target.textContent = "Bấm lần nữa để XÁC NHẬN xoá dữ liệu!";
        return;
      }
      state = Data.buildInitialState();
      Store.saveState(state);
      draft.items = [];
      persistDraft();
      toast("Đã khôi phục menu & dữ liệu gốc.", "warn");
      closeModal();
      renderAll();
    };
  }

  function openHeldOrdersModal() {
    var held = state.heldOrders || [];
    if (held.length === 0) {
      openModal("Đơn đang giữ", '<div class="muted">Hiện không có đơn giữ nào.</div>', '<button class="btn btn-secondary" id="ho-close">Đóng</button>');
      document.getElementById("ho-close").onclick = closeModal;
      return;
    }
    var html = held.map(function (h, idx) {
      var sum = Logic.computeCartTotals(h.items, h.discountType, h.discountVal);
      return (
        '<div class="card" style="padding:10px;margin-bottom:8px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
            '<div><strong>' + esc(h.tableNote || h.orderType) + '</strong> · <span class="small muted">' + esc(h.savedAtLabel) + '</span>' +
            '<div class="small muted">' + h.items.map(function (i) { return i.qty + "× " + i.name; }).join(", ") + '</div></div>' +
            '<div style="text-align:right;"><strong>' + Store.formatVND(sum.total) + '</strong>' +
            '<div style="display:flex;gap:4px;margin-top:4px;">' +
              '<button class="btn btn-primary btn-sm" data-ho-act="restore" data-idx="' + idx + '">Mở lại</button>' +
              '<button class="btn btn-outline btn-sm" data-ho-act="del" data-idx="' + idx + '">Xoá</button>' +
            '</div></div>' +
          '</div>' +
        '</div>'
      );
    }).join("");
    openModal("Đơn đang giữ (" + held.length + ")", html, '<button class="btn btn-secondary" id="ho-close">Đóng</button>');
    document.getElementById("ho-close").onclick = closeModal;
    document.getElementById("modal-body").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-ho-act]");
      if (!btn) return;
      var idx = Number(btn.getAttribute("data-idx"));
      var act = btn.getAttribute("data-ho-act");
      if (act === "restore") {
        var picked = state.heldOrders.splice(idx, 1)[0];
        draft = {
          items: picked.items || [], orderType: picked.orderType || "dinein",
          tableNote: picked.tableNote || "", discountType: picked.discountType || "amount",
          discountVal: picked.discountVal || 0, payMethod: "cash", cashReceived: 0
        };
        Store.saveState(state);
        persistDraft();
        closeModal();
        renderAll();
      } else if (act === "del") {
        state.heldOrders.splice(idx, 1);
        Store.saveState(state);
        openHeldOrdersModal();
        renderHeader();
      }
    };
  }

  function switchTab(tabId) {
    if (!Logic.canAccessTab(state, tabId)) {
      toast("Tài khoản hiện tại không có quyền mở mục này.", "error");
      tabId = "pos";
    }
    ui.activeTab = tabId;
    document.querySelectorAll("#main-nav .nav-tab").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-tab") === tabId);
    });
    document.querySelectorAll(".view-panel").forEach(function (p) {
      p.classList.toggle("active", p.id === "tab-" + tabId);
    });
    renderAll();
  }

  function renderActiveTab() {
    if (!session.unlocked) return;
    if (ui.activeTab === "pos") {
      renderPosCategories();
      renderPosMenu();
      renderCart();
    } else if (ui.activeTab === "orders") {
      document.getElementById("orders-filter-date").value = ui.ordersDate;
      renderOrdersTab();
    } else if (ui.activeTab === "inventory") {
      renderInventoryTab();
    } else if (ui.activeTab === "menu") {
      renderMenuMgmtTab();
    } else if (ui.activeTab === "staff") {
      renderStaffTab();
    } else if (ui.activeTab === "report") {
      renderReportTab();
    }
  }

  function renderAll() {
    renderHeader();
    renderActiveTab();
  }

  function wireEvents() {
    document.getElementById("login-account-list").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-login-id]");
      if (!btn) return;
      session.selectedLoginId = btn.getAttribute("data-login-id");
      renderLoginGate();
    };
    document.getElementById("login-keypad").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-k]");
      if (!btn) return;
      var k = btn.getAttribute("data-k");
      var inp = document.getElementById("login-pin-input");
      if (k === "clr") inp.value = "";
      else if (k === "bk") inp.value = inp.value.slice(0, -1);
      else if (inp.value.length < 32) inp.value += k;
    };
    document.getElementById("login-pin-input").onkeydown = function (e) {
      if (e.key === "Enter") tryLogin();
    };
    document.getElementById("btn-login-submit").onclick = tryLogin;

    document.getElementById("btn-top-lock").onclick = lockSession;
    document.getElementById("btn-top-sync").onclick = function () {
      if (!state.shop || !state.shop.cloudSyncUrl) {
        toast("Chưa cấu hình URL Google Sheets.", "warn");
        return;
      }
      Store.pushSnapshotToCloud(state).then(function () {
        return Store.pullFromCloud(state);
      }).then(function (r) {
        if (r && r.ok) { toast("Đã đồng bộ 2 chiều với Google Sheets!", "success"); renderAll(); }
        else toast((r && r.error) || "Lỗi đồng bộ", "error");
      });
    };
    Store.onSyncStatus(function (st) {
      var lbl = document.getElementById("top-sync-status");
      var btn = document.getElementById("btn-top-sync");
      if (!lbl || !btn) return;
      lbl.textContent = st.text;
      btn.style.background = st.state === "ok" ? "#1f7a4c" : (st.state === "error" ? "#b91c1c" : "rgba(255,255,255,0.15)");
    });
    document.getElementById("btn-top-settings").onclick = openSettingsModal;
    document.getElementById("btn-top-shift").onclick = function () { switchTab("staff"); };

    document.getElementById("main-nav").onclick = function (e) {
      var btn = closestEl(e.target, ".nav-tab");
      if (btn) switchTab(btn.getAttribute("data-tab"));
    };

    document.getElementById("modal-close-btn").onclick = closeModal;
    document.getElementById("modal-backdrop").onclick = function (e) {
      if (e.target === this) closeModal();
    };

    document.getElementById("pos-search").oninput = function (e) { ui.posQuery = e.target.value; renderPosMenu(); };
    document.getElementById("pos-cat-pills").onclick = function (e) {
      var pill = closestEl(e.target, ".cat-pill");
      if (!pill) return;
      ui.posCat = pill.getAttribute("data-cat");
      renderPosCategories();
      renderPosMenu();
    };

    document.getElementById("pos-menu-sections").onclick = function (e) {
      var card = closestEl(e.target, ".menu-card");
      if (!card) return;
      var id = card.getAttribute("data-menu-id");
      var item = state.menu.find(function (m) { return m.id === id; });
      if (!item || !item.active) return;
      openItemModal(item);
    };

    document.getElementById("btn-jump-cart").onclick = function () {
      var panel = document.getElementById("pos-cart-panel");
      if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    document.getElementById("cart-order-type").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-val]");
      if (!btn) return;
      draft.orderType = btn.getAttribute("data-val");
      persistDraft();
      renderCart();
    };
    document.getElementById("cart-table-note").oninput = function (e) { draft.tableNote = e.target.value; persistDraft(); };
    document.getElementById("cart-discount-val").oninput = function (e) { draft.discountVal = Number(e.target.value) || 0; persistDraft(); renderCart(); };
    document.getElementById("cart-discount-type").onchange = function (e) { draft.discountType = e.target.value; persistDraft(); renderCart(); };
    document.getElementById("cart-pay-method").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-val]");
      if (!btn) return;
      draft.payMethod = btn.getAttribute("data-val");
      persistDraft();
      renderCart();
    };
    document.getElementById("quick-cash-btns").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-cash]");
      if (!btn) return;
      var val = btn.getAttribute("data-cash");
      var totals = Logic.computeCartTotals(draft.items, draft.discountType, draft.discountVal);
      draft.cashReceived = val === "exact" ? totals.total : Number(val);
      persistDraft();
      renderCart();
    };
    document.getElementById("cart-cash-in").oninput = function (e) {
      draft.cashReceived = Math.round(Number(e.target.value) || 0);
      updateCashChangeLabel(Logic.computeCartTotals(draft.items, draft.discountType, draft.discountVal).total);
      persistDraft();
    };

    document.getElementById("cart-items-list").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-cart-act]");
      if (!btn) return;
      var idx = Number(btn.getAttribute("data-idx"));
      var act = btn.getAttribute("data-cart-act");
      if (act === "inc") draft.items[idx].qty += 1;
      else if (act === "dec") {
        if (draft.items[idx].qty > 1) draft.items[idx].qty -= 1;
        else draft.items.splice(idx, 1);
      } else if (act === "del") draft.items.splice(idx, 1);
      else if (act === "edit") {
        var menuItem = state.menu.find(function (m) { return m.id === draft.items[idx].menuId; });
        if (menuItem) openItemModal(menuItem, idx);
        return;
      }
      persistDraft();
      renderCart();
    };

    document.getElementById("btn-clear-cart").onclick = function () {
      if (draft.items.length === 0) return;
      draft.items = []; draft.discountVal = 0; draft.tableNote = ""; draft.cashReceived = 0;
      persistDraft();
      renderCart();
    };

    document.getElementById("btn-hold-cart").onclick = function () {
      if (draft.items.length === 0) { toast("Giỏ hàng đang trống.", "warn"); return; }
      if (!state.heldOrders) state.heldOrders = [];
      state.heldOrders.unshift({
        id: Store.uid("hold"), savedAtLabel: Store.localTimeStr(),
        items: draft.items, orderType: draft.orderType, tableNote: draft.tableNote,
        discountType: draft.discountType, discountVal: draft.discountVal
      });
      Store.saveState(state);
      draft.items = []; draft.discountVal = 0; draft.tableNote = ""; draft.cashReceived = 0;
      persistDraft();
      toast("Đã giữ đơn tạm.", "success");
      renderAll();
    };

    document.getElementById("btn-held-orders").onclick = openHeldOrdersModal;
    document.getElementById("btn-reprint-quick").onclick = function () {
      if (!Logic.canAccessTab(state, "orders")) return;
      ui.ordersDate = "";
      switchTab("orders");
    };

    document.getElementById("btn-checkout").onclick = function () {
      var res = Logic.checkoutOrder(state, {
        items: draft.items, orderType: draft.orderType, tableNote: draft.tableNote,
        discountType: draft.discountType, discountVal: draft.discountVal,
        paymentMethod: draft.payMethod, cashReceived: draft.cashReceived
      });
      if (!res.ok) { toast(res.error, "error"); return; }
      draft.items = []; draft.discountVal = 0; draft.tableNote = ""; draft.cashReceived = 0;
      persistDraft();
      renderAll();
      toast("Thanh toán thành công " + res.order.code + "!", "success");
      if (res.lowStockWarnings && res.lowStockWarnings.length > 0 && Logic.canPerform(state, "import_stock")) {
        toast("⚠️ Sắp hết / âm kho: " + res.lowStockWarnings.slice(0, 3).join(", "), "warn");
      }
      showReceiptModal(res.order);
    };

    // Orders Tab
    document.getElementById("orders-filter-date").onchange = function (e) { ui.ordersDate = e.target.value; renderOrdersTab(); };
    document.getElementById("orders-filter-status").onchange = function (e) { ui.ordersStatus = e.target.value; renderOrdersTab(); };
    document.getElementById("orders-filter-q").oninput = function (e) { ui.ordersQuery = e.target.value; renderOrdersTab(); };
    document.getElementById("orders-tbody").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-ord-act]");
      if (!btn) return;
      var order = state.orders.find(function (o) { return o.id === btn.getAttribute("data-id"); });
      if (!order) return;
      if (btn.getAttribute("data-ord-act") === "bill") showReceiptModal(order, true);
      else if (btn.getAttribute("data-ord-act") === "void") openVoidOrderModal(order);
    };

    // Inventory Tab
    document.querySelectorAll("#tab-inventory .subtab").forEach(function (b) {
      b.onclick = function () { ui.invSubtab = b.getAttribute("data-invtab"); renderInventoryTab(); };
    });
    document.getElementById("btn-add-ingredient").onclick = function () { openIngredientEditModal(null); };
    document.getElementById("inv-stock-tbody").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-ing-act]");
      if (!btn) return;
      var ing = state.ingredients.find(function (i) { return i.id === btn.getAttribute("data-id"); });
      if (!ing) return;
      var act = btn.getAttribute("data-ing-act");
      if (act === "edit") openIngredientEditModal(ing);
      else openStockAdjustModal(ing, act);
    };
    document.getElementById("recipe-search").oninput = function (e) { ui.recipeQuery = e.target.value; renderInventoryTab(); };
    document.getElementById("inv-recipes-tbody").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-rec-kind]");
      if (!btn) return;
      openRecipeModal(btn.getAttribute("data-rec-kind"), btn.getAttribute("data-id"));
    };

    // Menu Mgmt Tab
    document.getElementById("mgmt-cat-filter").onchange = function (e) { ui.mgmtCat = e.target.value; renderMenuMgmtTab(); };
    document.getElementById("btn-add-menu-item").onclick = function () { openMenuItemModal(null); };
    document.getElementById("btn-add-topping").onclick = function () { openToppingModal(null); };
    document.getElementById("btn-add-sugar").onclick = function () { openDrinkOptionModal("sugar", null); };
    document.getElementById("btn-add-ice").onclick = function () { openDrinkOptionModal("ice", null); };
    document.getElementById("tab-menu").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-mgt-act]");
      if (!btn) return;
      var act = btn.getAttribute("data-mgt-act");
      var id = btn.getAttribute("data-id");
      if (act === "toggle-item") {
        if (!Logic.canPerform(state, "toggle_menu_status") && !Logic.canPerform(state, "edit_menu")) {
          toast("Không có quyền bật/tắt món.", "error"); return;
        }
        var m = state.menu.find(function (x) { return x.id === id; });
        if (m) { m.active = !m.active; Store.saveState(state); renderAll(); }
        return;
      }
      if (act === "toggle-tp") {
        if (!Logic.canPerform(state, "toggle_menu_status") && !Logic.canPerform(state, "edit_menu")) {
          toast("Không có quyền bật/tắt topping.", "error"); return;
        }
        var t = state.toppings.find(function (x) { return x.id === id; });
        if (t) { t.active = !t.active; Store.saveState(state); renderAll(); }
        return;
      }
      if (!Logic.canPerform(state, "edit_menu")) {
        toast("Chỉ Admin mới được chỉnh sửa chi tiết món.", "error"); return;
      }
      if (act === "edit-item") openMenuItemModal(state.menu.find(function (m) { return m.id === id; }));
      else if (act === "edit-tp") openToppingModal(state.toppings.find(function (t) { return t.id === id; }));
      else if (act === "edit-sugar") openDrinkOptionModal("sugar", state.sugarOptions.find(function (s) { return s.id === id; }));
      else if (act === "toggle-sugar") { var sg = state.sugarOptions.find(function (s) { return s.id === id; }); if (sg) { sg.active = sg.active === false; Store.saveState(state); renderAll(); } }
      else if (act === "edit-ice") openDrinkOptionModal("ice", state.iceOptions.find(function (i) { return i.id === id; }));
      else if (act === "toggle-ice") { var ic = state.iceOptions.find(function (i) { return i.id === id; }); if (ic) { ic.active = ic.active === false; Store.saveState(state); renderAll(); } }
    };

    // Staff & Shifts Tab
    document.getElementById("btn-add-staff").onclick = function () { openStaffModal(null); };
    document.getElementById("quick-shift-tbody").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-qshift-id]");
      if (!btn) return;
      var res = Logic.toggleShift(state, btn.getAttribute("data-qshift-id"));
      if (!res.ok) { toast(res.error, "error"); return; }
      toast(
        res.action === "in"
          ? "Đã Vào ca cho " + res.member.name
          : "Đã Ra ca cho " + res.member.name + " (" + res.shift.workMinutes + " phút)",
        "success"
      );
      renderAll();
    };
    document.getElementById("shifts-tbody").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-edit-shift-id]");
      if (!btn) return;
      var sh = state.shifts.find(function (x) { return x.id === btn.getAttribute("data-edit-shift-id"); });
      if (sh) openEditShiftModal(sh);
    };
    document.getElementById("btn-save-mgr-perms").onclick = function () {
      if (!Logic.canPerform(state, "edit_manager_perms")) {
        toast("Chỉ Admin mới được phân quyền cho Quản lý.", "error");
        return;
      }
      var selected = [];
      document.querySelectorAll(".mgr-perm-chk:checked").forEach(function (chk) {
        selected.push(chk.value);
      });
      state.shop.managerPerms = selected;
      Store.saveState(state);
      toast("Đã lưu phân quyền cho Quản lý (" + selected.length + " quyền).", "success");
      renderAll();
    };
    document.getElementById("staff-tbody").onclick = function (e) {
      var btn = closestEl(e.target, "button[data-stf-act]");
      if (!btn) return;
      var m = state.staff.find(function (s) { return s.id === btn.getAttribute("data-id"); });
      if (m && btn.getAttribute("data-stf-act") === "edit") openStaffModal(m);
    };

    // Report Tab
    document.getElementById("report-date").onchange = function (e) { ui.reportDate = e.target.value || Store.localDateStr(); renderReportTab(); };
    document.getElementById("recon-opening").oninput = function () { updateReconPreview(Logic.computeDailyReport(state, ui.reportDate).cashRevenue); };
    document.getElementById("recon-actual").oninput = function () { updateReconPreview(Logic.computeDailyReport(state, ui.reportDate).cashRevenue); };
    document.getElementById("btn-save-recon").onclick = function () {
      var canFull = Logic.canPerform(state, "view_report");
      var canBlind = Logic.canPerform(state, "blind_cash_recon");
      if (!canFull && !canBlind) { toast("Không có quyền đối soát két.", "error"); return; }
      var targetDate = canFull ? ui.reportDate : Store.localDateStr();
      if (!state.cashReconciliations) state.cashReconciliations = {};
      var prev = state.cashReconciliations[targetDate] || {};
      var actRaw = document.getElementById("recon-actual").value;
      if (actRaw === "") { toast("Vui lòng nhập số tiền mặt đếm thực tế.", "warn"); return; }
      var actor = Logic.getCurrentStaff(state);
      state.cashReconciliations[targetDate] = {
        opening: canFull ? Math.round(Number(document.getElementById("recon-opening").value) || 0) : (prev.opening != null ? prev.opening : (state.shop.openingCash || 0)),
        actual: Math.round(Number(actRaw) || 0),
        savedBy: actor ? actor.name : "",
        savedAt: new Date().toISOString()
      };
      Store.saveState(state);
      toast("Đã lưu đối soát két ngày " + targetDate, "success");
      renderReportTab();
    };
    document.getElementById("btn-backup-json").onclick = function () {
      if (!Logic.canPerform(state, "backup")) return;
      Store.downloadJSON("morri-pos-backup-" + Store.localDateStr() + ".json", state);
      toast("Đã xuất file JSON sao lưu.", "success");
    };
    document.getElementById("btn-export-orders-csv").onclick = function () {
      if (!Logic.canPerform(state, "view_report")) return;
      var list = state.orders.filter(function (o) { return o.date === ui.reportDate; });
      var headers = ["Ma don", "Ngay", "Gio", "Loai", "Ban/Ghi chu", "Thu ngan", "Chi tiet mon", "Tam tinh", "Giam gia", "Tong thu", "Gia von NL", "Thanh toan", "Trang thai", "Ly do huy"];
      var rows = list.map(function (o) {
        var detail = o.items.map(function (i) { return i.qty + "x " + i.name + " (" + i.size + ")"; }).join(" | ");
        return [o.code, o.date, o.timeLabel, o.orderType, o.tableNote, o.staffName, detail, o.subtotal, o.discountAmount, o.total, o.cogs, o.paymentMethod === "transfer" ? "Chuyen khoan" : "Tien mat", o.status, o.voidReason];
      });
      Store.downloadCSV("morri-don-hang-" + ui.reportDate + ".csv", headers, rows);
      toast("Đã xuất CSV đơn hàng.", "success");
    };
    document.getElementById("btn-export-stock-csv").onclick = function () {
      if (!Logic.canPerform(state, "view_report")) return;
      var headers = ["Nguyen lieu", "Don vi", "Ton hien tai", "Muc bao dong", "Gia von/don vi"];
      var rows = state.ingredients.map(function (i) { return [i.name, i.unit, i.stock, i.minStock, i.costPerUnit]; });
      Store.downloadCSV("morri-ton-kho-" + ui.reportDate + ".csv", headers, rows);
      toast("Đã xuất CSV tồn kho.", "success");
    };
    document.getElementById("btn-export-shifts-csv").onclick = function () {
      if (!Logic.canPerform(state, "view_report")) return;
      var list = state.shifts.filter(function (sh) { return sh.date === ui.reportDate; });
      var headers = ["Ngay", "Nhan vien", "Vao ca", "Ra ca", "So phut", "Luong/gio", "Luong tam tinh"];
      var rows = list.map(function (sh) { return [sh.date, sh.staffName, sh.checkInLabel, sh.checkOutLabel, sh.workMinutes, sh.hourlyRate, sh.estimatedWage]; });
      Store.downloadCSV("morri-cham-cong-" + ui.reportDate + ".csv", headers, rows);
      toast("Đã xuất CSV chấm công.", "success");
    };
  }

  wireEvents();
  renderLoginGate();
})(window);
