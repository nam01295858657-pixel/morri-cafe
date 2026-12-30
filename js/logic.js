(function (global) {
  "use strict";

  var Store = global.MorriStore;
  var Data = global.MorriData;

  var DEFAULT_MANAGER_PERMS = [
    "orders",
    "inventory",
    "import_stock",
    "low_stock_view",
    "view_recipes",
    "toggle_menu_status",
    "shift",
    "blind_cash_recon"
  ];

  var MANAGER_PERM_CATALOG = [
    { key: "orders", label: "Xem & in lại đơn hàng cũ", tab: "orders", actions: ["view_orders", "reprint_order"] },
    { key: "void_order", label: "Hủy & Hoàn kho đơn hàng", tab: "orders", actions: ["void_order"] },
    { key: "inventory", label: "Xem tồn kho & nhật ký kho (không sửa)", tab: "inventory", actions: [] },
    { key: "import_stock", label: "Nhập thêm nguyên liệu kho", tab: "inventory", actions: ["import_stock"] },
    { key: "low_stock_view", label: "Xem cảnh báo nguyên liệu sắp hết (chỉ xem)", tab: "report", actions: ["low_stock_view"] },
    { key: "view_recipes", label: "Xem công thức định lượng (chỉ xem, không sửa)", tab: "inventory", actions: ["view_recipes"] },
    { key: "toggle_menu_status", label: "Bật / tắt trạng thái món đang bán (hết món, không sửa giá/tên)", tab: "menu", actions: ["toggle_menu_status"] },
    { key: "shift", label: "Chấm công cho tất cả nhân viên (trừ Admin)", tab: "staff", actions: ["shift"] },
    { key: "blind_cash_recon", label: "Nhập đối soát két tiền mặt cuối ca (mù: không sửa đầu ca, không xem két lý thuyết)", tab: "report", actions: ["blind_cash_recon"] },
    { key: "adjust_stock", label: "Kiểm kê / Điều chỉnh kho (nâng cao)", tab: "inventory", actions: ["adjust_stock"] },
    { key: "edit_ingredient", label: "Thêm / sửa nguyên liệu mới (nâng cao)", tab: "inventory", actions: ["edit_ingredient"] },
    { key: "edit_recipe", label: "Sửa công thức định lượng (nâng cao)", tab: "inventory", actions: ["view_recipes", "edit_recipe"] },
    { key: "edit_menu", label: "Thêm / sửa món, giá, topping, độ ngọt, đá (nâng cao)", tab: "menu", actions: ["toggle_menu_status", "edit_menu"] },
    { key: "report", label: "Xem đầy đủ Báo cáo doanh thu, lãi gộp & xuất CSV (nâng cao)", tab: "report", actions: ["low_stock_view", "blind_cash_recon", "view_report"] }
  ];

  var ROLE_PERMISSIONS = {
    admin: {
      label: "Admin",
      tabs: ["pos", "orders", "inventory", "menu", "staff", "report"],
      actions: ["order", "view_orders", "reprint_order", "void_order", "import_stock", "adjust_stock", "edit_ingredient", "view_recipes", "edit_recipe", "toggle_menu_status", "edit_menu", "shift", "edit_staff", "edit_manager_perms", "low_stock_view", "blind_cash_recon", "view_report", "settings", "backup"]
    },
    manager: {
      label: "Quản lý",
      tabs: ["pos", "orders", "inventory", "menu", "staff", "report"],
      actions: ["order"]
    },
    staff: {
      label: "Nhân viên",
      tabs: ["pos", "orders"],
      actions: ["order", "view_orders", "reprint_order"]
    }
  };

  function getCurrentStaff(state) {
    return state.staff.find(function (s) { return s.id === state.currentStaffId && s.active; }) ||
      state.staff.find(function (s) { return s.active; }) ||
      state.staff[0];
  }

  function getCurrentRoleKey(state) {
    var st = getCurrentStaff(state);
    if (!st) return "staff";
    if (st.roleKey && ROLE_PERMISSIONS[st.roleKey]) return st.roleKey;
    if (st.role === "Admin") return "admin";
    if (st.role === "Quản lý") return "manager";
    return "staff";
  }

  function getEffectiveManagerAccess(state) {
    var keys = (state && state.shop && Array.isArray(state.shop.managerPerms))
      ? state.shop.managerPerms
      : DEFAULT_MANAGER_PERMS;
    var tabs = ["pos"];
    var actions = ["order"];
    MANAGER_PERM_CATALOG.forEach(function (item) {
      if (keys.indexOf(item.key) !== -1) {
        if (item.tab && tabs.indexOf(item.tab) === -1) tabs.push(item.tab);
        item.actions.forEach(function (a) {
          if (actions.indexOf(a) === -1) actions.push(a);
        });
      }
    });
    return { tabs: tabs, actions: actions };
  }

  function canAccessTab(state, tabId) {
    var roleKey = getCurrentRoleKey(state);
    if (roleKey === "manager") {
      return getEffectiveManagerAccess(state).tabs.indexOf(tabId) !== -1;
    }
    return ROLE_PERMISSIONS[roleKey].tabs.indexOf(tabId) !== -1;
  }

  function canPerform(state, action) {
    var roleKey = getCurrentRoleKey(state);
    if (roleKey === "manager") {
      return getEffectiveManagerAccess(state).actions.indexOf(action) !== -1;
    }
    return ROLE_PERMISSIONS[roleKey].actions.indexOf(action) !== -1;
  }

  function verifyPin(staffMember, rawPin) {
    if (!staffMember) return false;
    return staffMember.pinHash === Data.hashPin(rawPin);
  }

  function authenticateStaff(state, staffId, rawPin) {
    var member = state.staff.find(function (s) { return s.id === staffId && s.active; });
    if (!member) return { ok: false, error: "Tài khoản không tồn tại hoặc đã khóa." };
    if (!verifyPin(member, rawPin)) return { ok: false, error: "Mật khẩu / PIN không đúng." };
    state.currentStaffId = member.id;
    Store.saveState(state);
    return { ok: true, member: member, roleKey: getCurrentRoleKey(state) };
  }

  function computeCartTotals(items, discountType, discountVal) {
    var subtotal = 0;
    var itemCount = 0;
    items.forEach(function (it) {
      var tpSum = (it.toppings || []).reduce(function (acc, t) {
        var tq = Number(t.qty) || 1;
        return acc + Math.round(Number(t.price) || 0) * tq;
      }, 0);
      var unitTotal = Math.round(Number(it.unitPrice) || 0) + tpSum;
      var lineTotal = unitTotal * (Number(it.qty) || 1);
      subtotal += lineTotal;
      itemCount += Number(it.qty) || 1;
    });

    var dv = Math.max(0, Number(discountVal) || 0);
    var discountAmount = discountType === "percent"
      ? Math.round((subtotal * Math.min(100, dv)) / 100)
      : Math.min(subtotal, Math.round(dv));
    var total = Math.max(0, subtotal - discountAmount);

    return { subtotal: subtotal, discountAmount: discountAmount, total: total, itemCount: itemCount };
  }

  function computeConsumedIngredients(state, cartItems) {
    var map = {};
    var ingLookup = {};
    state.ingredients.forEach(function (ing) { ingLookup[ing.id] = ing; });

    cartItems.forEach(function (ci) {
      var qty = Number(ci.qty) || 1;
      var menuItem = state.menu.find(function (m) { return m.id === ci.menuId; });
      if (menuItem && menuItem.recipes && menuItem.recipes[ci.size]) {
        menuItem.recipes[ci.size].forEach(function (r) {
          var add = Math.round((Number(r.qty) || 0) * qty * 100) / 100;
          if (add > 0) map[r.ingId] = (map[r.ingId] || 0) + add;
        });
      }
      (ci.toppings || []).forEach(function (tp) {
        var tq = Number(tp.qty) || 1;
        var tpObj = state.toppings.find(function (t) { return t.id === tp.id; });
        if (tpObj && Array.isArray(tpObj.recipe)) {
          tpObj.recipe.forEach(function (r) {
            var add = Math.round((Number(r.qty) || 0) * qty * tq * 100) / 100;
            if (add > 0) map[r.ingId] = (map[r.ingId] || 0) + add;
          });
        }
      });
    });

    var list = [];
    var cogs = 0;
    Object.keys(map).forEach(function (ingId) {
      var ing = ingLookup[ingId];
      var usedQty = Math.round(map[ingId] * 100) / 100;
      var unitCost = ing ? Number(ing.costPerUnit) || 0 : 0;
      cogs += Math.round(usedQty * unitCost);
      list.push({ ingId: ingId, name: ing ? ing.name : ingId, unit: ing ? ing.unit : "", qty: usedQty });
    });

    return { consumed: list, cogs: cogs };
  }

  function checkoutOrder(state, payload) {
    if (!canPerform(state, "order")) return { ok: false, error: "Tài khoản không có quyền order." };
    if (!payload.items || payload.items.length === 0) return { ok: false, error: "Giỏ hàng đang trống." };

    var totals = computeCartTotals(payload.items, payload.discountType, payload.discountVal);
    var paymentMethod = payload.paymentMethod === "transfer" ? "transfer" : "cash";
    var cashReceived = paymentMethod === "cash" ? Math.round(Number(payload.cashReceived) || 0) : totals.total;
    if (paymentMethod === "cash" && cashReceived < totals.total) {
      return { ok: false, error: "Tiền khách đưa chưa đủ tổng thanh toán." };
    }

    var changeAmount = paymentMethod === "cash" ? Math.max(0, cashReceived - totals.total) : 0;
    var now = new Date();
    var dateStr = Store.localDateStr(now);
    var staff = getCurrentStaff(state);
    var seq = state.nextOrderSeq || 1;
    var orderCode = "MR-" + dateStr.replace(/-/g, "").slice(2) + "-" + String(seq).padStart(3, "0");

    var snapshotItems = payload.items.map(function (it) {
      var tps = (it.toppings || []).map(function (t) {
        return { id: t.id, name: t.name, price: Math.round(Number(t.price) || 0), qty: Math.max(1, Number(t.qty) || 1) };
      });
      var tpSum = tps.reduce(function (a, t) { return a + t.price * t.qty; }, 0);
      var unitPrice = Math.round(Number(it.unitPrice) || 0);
      var q = Number(it.qty) || 1;
      return {
        menuId: it.menuId,
        name: it.name,
        size: it.size,
        unitPrice: unitPrice,
        toppings: tps,
        sugar: it.sugar || "100% (Bình thường)",
        ice: it.ice || "Bình thường",
        note: it.note || "",
        qty: q,
        lineTotal: (unitPrice + tpSum) * q
      };
    });

    var cons = computeConsumedIngredients(state, snapshotItems);
    var newOrder = {
      id: Store.uid("ord"),
      code: orderCode,
      date: dateStr,
      createdAt: now.toISOString(),
      timeLabel: Store.localTimeStr(now),
      orderType: payload.orderType === "takeaway" ? "Mang đi" : "Tại quán",
      tableNote: (payload.tableNote || "").trim(),
      staffId: staff ? staff.id : "",
      staffName: staff ? staff.name : "Thu ngân",
      items: snapshotItems,
      subtotal: totals.subtotal,
      discountType: payload.discountType || "amount",
      discountVal: Number(payload.discountVal) || 0,
      discountAmount: totals.discountAmount,
      total: totals.total,
      cogs: cons.cogs,
      paymentMethod: paymentMethod,
      cashReceived: cashReceived,
      changeAmount: changeAmount,
      status: "paid",
      consumed: cons.consumed,
      voidedAt: null,
      voidReason: "",
      restockedAt: null
    };

    var prevIngredients = JSON.parse(JSON.stringify(state.ingredients));
    var prevStockLogs = state.stockLogs.slice();
    var prevOrders = state.orders.slice();
    var prevSeq = state.nextOrderSeq;

    var lowStockWarnings = [];
    cons.consumed.forEach(function (c) {
      var ing = state.ingredients.find(function (x) { return x.id === c.ingId; });
      if (ing) {
        ing.stock = Math.round((Number(ing.stock) - c.qty) * 100) / 100;
        if (ing.stock <= ing.minStock) lowStockWarnings.push(ing.name + " (" + ing.stock + " " + ing.unit + ")");
        state.stockLogs.unshift({
          id: Store.uid("log"),
          at: now.toISOString(),
          date: dateStr,
          timeLabel: Store.localTimeStr(now),
          ingId: ing.id,
          ingName: ing.name,
          unit: ing.unit,
          delta: -c.qty,
          balanceAfter: ing.stock,
          type: "sale",
          refCode: orderCode,
          staffName: newOrder.staffName,
          note: "Bán đơn " + orderCode
        });
      }
    });

    state.orders.unshift(newOrder);
    state.nextOrderSeq = seq + 1;

    var saved = Store.saveState(state);
    if (!saved.ok) {
      state.ingredients = prevIngredients;
      state.stockLogs = prevStockLogs;
      state.orders = prevOrders;
      state.nextOrderSeq = prevSeq;
      return { ok: false, error: saved.error };
    }

    return { ok: true, order: newOrder, lowStockWarnings: lowStockWarnings };
  }

  function voidOrder(state, orderId, pin, reason) {
    if (!canPerform(state, "void_order")) {
      return { ok: false, error: "Tài khoản không có quyền hủy/hoàn đơn." };
    }
    var order = state.orders.find(function (o) { return o.id === orderId; });
    if (!order) return { ok: false, error: "Không tìm thấy đơn hàng." };
    if (order.status !== "paid" || order.restockedAt) {
      return { ok: false, error: "Đơn này đã được hủy và hoàn kho trước đó." };
    }
    var cleanReason = (reason || "").trim();
    if (!cleanReason) return { ok: false, error: "Vui lòng nhập lý do hủy đơn." };

    if (state.shop.requireManagerPinForVoid) {
      var cur = getCurrentStaff(state);
      var admins = state.staff.filter(function (s) { return s.active && s.roleKey === "admin"; });
      var okPin = (cur && verifyPin(cur, pin)) || admins.some(function (a) { return verifyPin(a, pin); });
      if (!okPin) {
        return { ok: false, error: "Mật khẩu / PIN xác nhận không đúng." };
      }
    }

    var now = new Date();
    var dateStr = Store.localDateStr(now);
    var actor = getCurrentStaff(state);
    var prevIngredients = JSON.parse(JSON.stringify(state.ingredients));
    var prevLogs = state.stockLogs.slice();

    (order.consumed || []).forEach(function (c) {
      var ing = state.ingredients.find(function (x) { return x.id === c.ingId; });
      if (ing) {
        ing.stock = Math.round((Number(ing.stock) + c.qty) * 100) / 100;
        state.stockLogs.unshift({
          id: Store.uid("log"),
          at: now.toISOString(),
          date: dateStr,
          timeLabel: Store.localTimeStr(now),
          ingId: ing.id,
          ingName: ing.name,
          unit: ing.unit,
          delta: c.qty,
          balanceAfter: ing.stock,
          type: "void_restock",
          refCode: order.code,
          staffName: actor ? actor.name : "Admin",
          note: "Hoàn kho hủy đơn " + order.code + ": " + cleanReason
        });
      }
    });

    order.status = "voided";
    order.voidedAt = now.toISOString();
    order.voidReason = cleanReason;
    order.restockedAt = now.toISOString();

    var saved = Store.saveState(state);
    if (!saved.ok) {
      state.ingredients = prevIngredients;
      state.stockLogs = prevLogs;
      order.status = "paid";
      order.voidedAt = null;
      order.voidReason = "";
      order.restockedAt = null;
      return { ok: false, error: saved.error };
    }

    return { ok: true, order: order };
  }

  function adjustStock(state, ingId, delta, type, note) {
    if (type === "import" && !canPerform(state, "import_stock")) {
      return { ok: false, error: "Tài khoản không có quyền nhập kho." };
    }
    if (type !== "import" && !canPerform(state, "adjust_stock")) {
      return { ok: false, error: "Tài khoản không có quyền kiểm kê / điều chỉnh kho." };
    }
    var ing = state.ingredients.find(function (x) { return x.id === ingId; });
    if (!ing) return { ok: false, error: "Không tìm thấy nguyên liệu." };
    var d = Math.round((Number(delta) || 0) * 100) / 100;
    if (d === 0) return { ok: false, error: "Số lượng thay đổi phải khác 0." };

    var now = new Date();
    var staff = getCurrentStaff(state);
    ing.stock = Math.round((Number(ing.stock) + d) * 100) / 100;
    state.stockLogs.unshift({
      id: Store.uid("log"),
      at: now.toISOString(),
      date: dateStrOrToday(now),
      timeLabel: Store.localTimeStr(now),
      ingId: ing.id,
      ingName: ing.name,
      unit: ing.unit,
      delta: d,
      balanceAfter: ing.stock,
      type: type || (d > 0 ? "import" : "adjust"),
      refCode: type === "import" ? "NHAP" : "KIEMKE",
      staffName: staff ? staff.name : "Quản lý",
      note: (note || (d > 0 ? "Nhập kho" : "Điều chỉnh kiểm kê")).trim()
    });

    var saved = Store.saveState(state);
    if (!saved.ok) return { ok: false, error: saved.error };
    return { ok: true, ing: ing };
  }

  function dateStrOrToday(d) {
    return Store.localDateStr(d || new Date());
  }

  function toggleShift(state, staffId, optionalPin) {
    if (!canPerform(state, "shift")) {
      return { ok: false, error: "Chỉ Quản lý hoặc Admin mới được thao tác chấm công." };
    }
    var member = state.staff.find(function (s) { return s.id === staffId && s.active; });
    if (!member) return { ok: false, error: "Nhân viên không hợp lệ hoặc đã nghỉ." };
    if (member.roleKey === "admin") {
      return { ok: false, error: "Admin không cần chấm công." };
    }

    var currentUser = getCurrentStaff(state);
    // Quản lý / Admin đã đăng nhập sẵn có thể chấm công trực tiếp cho tất cả mọi người (trừ Admin);
    // nếu truyền optionalPin vẫn kiểm tra hợp lệ khi người dùng nhập qua form PIN.
    if (optionalPin !== undefined && optionalPin !== null && String(optionalPin).trim() !== "") {
      var okPin = verifyPin(member, optionalPin) || (currentUser && verifyPin(currentUser, optionalPin));
      if (!okPin) return { ok: false, error: "Mật khẩu / PIN xác nhận không đúng." };
    }

    var openShift = state.shifts.find(function (sh) { return sh.staffId === member.id && !sh.checkOutAt; });
    var now = new Date();

    if (!openShift) {
      var shift = {
        id: Store.uid("sh"),
        staffId: member.id,
        staffName: member.name,
        actorName: currentUser ? currentUser.name : "",
        hourlyRate: Number(member.hourlyRate) || 0,
        date: Store.localDateStr(now),
        checkInAt: now.toISOString(),
        checkInLabel: Store.localDateTimeStr(now),
        checkOutAt: null,
        checkOutLabel: "",
        workMinutes: 0,
        estimatedWage: 0
      };
      state.shifts.unshift(shift);
      Store.saveState(state);
      return { ok: true, action: "in", shift: shift, member: member };
    } else {
      var diffMs = Math.max(0, now.getTime() - new Date(openShift.checkInAt).getTime());
      var mins = Math.round(diffMs / 60000);
      var wage = Math.round((mins / 60) * (Number(openShift.hourlyRate) || Number(member.hourlyRate) || 0));
      openShift.checkOutAt = now.toISOString();
      openShift.checkOutLabel = Store.localDateTimeStr(now);
      openShift.workMinutes = mins;
      openShift.estimatedWage = wage;
      Store.saveState(state);
      return { ok: true, action: "out", shift: openShift, member: member };
    }
  }

  function parseLocalDateTime(str) {
    if (!str) return null;
    var s = String(str).trim();
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (m) {
      var d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0), 0);
      return isNaN(d.getTime()) ? null : d;
    }
    var dt = new Date(s);
    return isNaN(dt.getTime()) ? null : dt;
  }

  function editShift(state, shiftId, checkInInput, checkOutInput) {
    if (!canPerform(state, "shift")) {
      return { ok: false, error: "Chỉ Quản lý hoặc Admin mới được sửa giờ chấm công." };
    }
    var sh = (state.shifts || []).find(function (x) { return x.id === shiftId; });
    if (!sh) return { ok: false, error: "Không tìm thấy ca làm cần sửa." };
    var member = (state.staff || []).find(function (s) { return s.id === sh.staffId; });
    if (member && member.roleKey === "admin") {
      return { ok: false, error: "Admin không cần chấm công." };
    }
    var inDate = parseLocalDateTime(checkInInput);
    if (!inDate) return { ok: false, error: "Giờ vào ca không hợp lệ." };

    var outStr = String(checkOutInput || "").trim();
    var outDate = null;
    if (outStr) {
      outDate = parseLocalDateTime(outStr);
      if (!outDate) return { ok: false, error: "Giờ ra ca không hợp lệ." };
      if (outDate.getTime() < inDate.getTime()) {
        return { ok: false, error: "Giờ ra ca phải sau hoặc bằng giờ vào ca." };
      }
    }

    var oldDate = sh.date;
    var oldCheckInLabel = sh.checkInLabel;
    var rate = (member ? Number(member.hourlyRate) : 0) || Number(sh.hourlyRate) || 0;

    sh.date = Store.localDateStr(inDate);
    sh.checkInAt = inDate.toISOString();
    sh.checkInLabel = Store.localDateTimeStr(inDate);
    sh.hourlyRate = rate;

    if (outDate) {
      var mins = Math.round((outDate.getTime() - inDate.getTime()) / 60000);
      sh.checkOutAt = outDate.toISOString();
      sh.checkOutLabel = Store.localDateTimeStr(outDate);
      sh.workMinutes = mins;
      sh.estimatedWage = Math.round((mins / 60) * rate);
    } else {
      sh.checkOutAt = null;
      sh.checkOutLabel = "";
      sh.workMinutes = 0;
      sh.estimatedWage = 0;
    }

    if (oldDate !== sh.date || oldCheckInLabel !== sh.checkInLabel) {
      if (!Array.isArray(state.replacedShiftKeys)) state.replacedShiftKeys = [];
      state.replacedShiftKeys.push({
        oldDate: oldDate,
        staffId: sh.staffId,
        oldCheckIn: oldCheckInLabel,
        newDate: sh.date,
        newCheckIn: sh.checkInLabel
      });
    }

    state.shifts.sort(function (a, b) {
      return String(b.checkInLabel || "").localeCompare(String(a.checkInLabel || ""));
    });
    Store.saveState(state);
    return { ok: true, shift: sh };
  }

  function computeDailyReport(state, dateStr) {
    var dayOrders = state.orders.filter(function (o) { return o.date === dateStr; });
    var paidOrders = dayOrders.filter(function (o) { return o.status === "paid"; });
    var voidedOrders = dayOrders.filter(function (o) { return o.status === "voided"; });

    var revenue = 0, cashRevenue = 0, transferRevenue = 0, cogs = 0, cupsSold = 0;
    var itemStats = {};

    paidOrders.forEach(function (o) {
      revenue += Number(o.total) || 0;
      cogs += Number(o.cogs) || 0;
      if (o.paymentMethod === "transfer") transferRevenue += Number(o.total) || 0;
      else cashRevenue += Number(o.total) || 0;

      (o.items || []).forEach(function (it) {
        var q = Number(it.qty) || 1;
        cupsSold += q;
        var key = it.name + " (" + it.size + ")";
        if (!itemStats[key]) itemStats[key] = { name: key, qty: 0, amount: 0 };
        itemStats[key].qty += q;
        itemStats[key].amount += Number(it.lineTotal) || 0;
      });
    });

    var topItems = Object.keys(itemStats).map(function (k) { return itemStats[k]; }).sort(function (a, b) { return b.qty - a.qty; });
    var dayShifts = state.shifts.filter(function (sh) { return sh.date === dateStr; });
    var totalMinutes = 0, totalWage = 0;
    dayShifts.forEach(function (sh) {
      totalMinutes += Number(sh.workMinutes) || 0;
      totalWage += Number(sh.estimatedWage) || 0;
    });

    return {
      date: dateStr,
      paidCount: paidOrders.length,
      voidCount: voidedOrders.length,
      voidAmount: voidedOrders.reduce(function (a, o) { return a + (Number(o.total) || 0); }, 0),
      cupsSold: cupsSold,
      revenue: revenue,
      cashRevenue: cashRevenue,
      transferRevenue: transferRevenue,
      cogs: cogs,
      grossProfit: revenue - cogs,
      topItems: topItems,
      dayShifts: dayShifts,
      totalHours: Math.round((totalMinutes / 60) * 100) / 100,
      totalWage: totalWage,
      lowStock: state.ingredients.filter(function (ing) { return ing.stock <= ing.minStock; }),
      paidOrders: paidOrders
    };
  }

  global.MorriLogic = {
    MANAGER_PERM_CATALOG: MANAGER_PERM_CATALOG,
    ROLE_PERMISSIONS: ROLE_PERMISSIONS,
    getCurrentStaff: getCurrentStaff,
    getCurrentRoleKey: getCurrentRoleKey,
    getEffectiveManagerAccess: getEffectiveManagerAccess,
    canAccessTab: canAccessTab,
    canPerform: canPerform,
    verifyPin: verifyPin,
    authenticateStaff: authenticateStaff,
    computeCartTotals: computeCartTotals,
    checkoutOrder: checkoutOrder,
    voidOrder: voidOrder,
    adjustStock: adjustStock,
    toggleShift: toggleShift,
    editShift: editShift,
    computeDailyReport: computeDailyReport
  };
})(window);
