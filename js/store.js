(function (global) {
  "use strict";

  var STORAGE_KEY = "morri_pos_state_v1";
  var DRAFT_KEY = "morri_pos_draft_cart_v1";
  var cloudSyncChain = Promise.resolve();

  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  function localDateStr(dateInput) {
    var d = dateInput ? new Date(dateInput) : new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }
  function localTimeStr(dateInput) {
    var d = dateInput ? new Date(dateInput) : new Date();
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }
  function localDateTimeStr(dateInput) { return localDateStr(dateInput) + " " + localTimeStr(dateInput); }
  function formatVND(num) { return Math.round(Number(num) || 0).toLocaleString("vi-VN") + "đ"; }
  function uid(prefix) { return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6); }

  function migrateState(parsed) {
    var Data = global.MorriData;
    var fresh = Data.buildInitialState();
    if (!Array.isArray(parsed.sugarOptions) || parsed.sugarOptions.length === 0) {
      parsed.sugarOptions = fresh.sugarOptions;
    }
    if (!Array.isArray(parsed.iceOptions) || parsed.iceOptions.length === 0) {
      parsed.iceOptions = fresh.iceOptions;
    }
    if (Array.isArray(parsed.categories)) {
      parsed.categories.forEach(function (c) {
        var ref = fresh.categories.find(function (fc) { return fc.id === c.id; });
        if (ref) {
          if (!c.icon) c.icon = ref.icon;
          if (!c.color) c.color = ref.color;
        }
      });
    }
    // Fix v1 -> v2 staff migration cleanly without duplicate IDs
    if (Array.isArray(parsed.staff)) {
      var seenIds = {};
      parsed.staff.forEach(function (s, idx) {
        if (!s.id || seenIds[s.id]) {
          s.id = uid("nv");
        }
        seenIds[s.id] = true;

        if (!s.roleKey) {
          if (s.role === "Admin" || (s.role === "Quản lý" && idx === 0)) {
            s.roleKey = "admin";
            s.role = "Admin";
          } else if (s.role === "Quản lý") {
            s.roleKey = "manager";
          } else {
            s.roleKey = "staff";
            s.role = "Nhân viên";
          }
        }
      });
      if (!parsed.staff.some(function (s) { return s.roleKey === "admin" && s.active; })) {
        var adm = Object.assign({}, fresh.staff[0]);
        if (seenIds[adm.id]) adm.id = uid("nv-adm");
        parsed.staff.unshift(adm);
        seenIds[adm.id] = true;
      }
      if (!parsed.staff.some(function (s) { return s.roleKey === "manager" && s.active; })) {
        var mgr = Object.assign({}, fresh.staff[1]);
        if (seenIds[mgr.id]) mgr.id = uid("nv-mgr");
        parsed.staff.push(mgr);
        seenIds[mgr.id] = true;
      }
    }
    if (!parsed.shop) parsed.shop = fresh.shop;
    if (typeof parsed.shop.cloudSyncUrl !== "string") parsed.shop.cloudSyncUrl = "";
    if (typeof parsed.shop.customQrDataUrl !== "string") parsed.shop.customQrDataUrl = "";
    if (!Array.isArray(parsed.shop.managerPerms) || (parsed.schemaVersion || 1) < 4) {
      parsed.shop.managerPerms = fresh.shop.managerPerms.slice();
    }
    parsed.schemaVersion = 4;
    return parsed;
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        var init = global.MorriData.buildInitialState();
        saveState(init);
        return init;
      }
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.menu)) {
        throw new Error("Invalid state");
      }
      var migrated = migrateState(parsed);
      saveState(migrated);
      return migrated;
    } catch (e) {
      var fallback = global.MorriData.buildInitialState();
      saveState(fallback);
      return fallback;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      pushSnapshotToCloud(state);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : "Bộ nhớ localStorage đầy" };
    }
  }

  function loadDraftCart() {
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items)) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveDraftCart(draft) {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch (e) {}
  }

  function storageUsageKB() {
    var totalBytes = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        var v = localStorage.getItem(k) || "";
        totalBytes += (k.length + v.length) * 2;
      }
    } catch (e) { return 0; }
    return Math.round(totalBytes / 1024);
  }

  function csvEscape(val) {
    if (typeof val === "number") return Number.isFinite(val) ? String(val) : "0";
    var s = val === null || val === undefined ? "" : String(val);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function downloadCSV(filename, headers, rows) {
    var lines = [headers.map(csvEscape).join(",")];
    rows.forEach(function (r) { lines.push(r.map(csvEscape).join(",")); });
    var csvContent = "\uFEFF" + lines.join("\r\n");
    var blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function downloadJSON(filename, obj) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function validateBackupObject(obj) {
    if (!obj || typeof obj !== "object") return "Tệp JSON không hợp lệ.";
    if ([1, 2, 3, 4].indexOf(obj.schemaVersion) === -1) return "Sai schemaVersion.";
    var requiredArrays = ["categories", "menu", "toppings", "ingredients", "staff", "orders", "shifts", "stockLogs"];
    for (var i = 0; i < requiredArrays.length; i++) {
      if (!Array.isArray(obj[requiredArrays[i]])) return "Thiếu mảng dữ liệu: " + requiredArrays[i];
    }
    if (!obj.shop || typeof obj.shop !== "object") return "Thiếu cấu hình quán (shop).";
    return null;
  }

  function cloudSnapshot(state) {
    var shop = Object.assign({}, state.shop || {});
    delete shop.cloudSyncUrl;
    delete shop.customQrDataUrl;
    var staff = (state.staff || []).map(function (s) {
      var x = Object.assign({}, s);
      delete x.pinHash;
      return x;
    });
    return {
      schemaVersion: state.schemaVersion,
      shop: shop,
      categories: state.categories || [],
      sugarOptions: state.sugarOptions || [],
      iceOptions: state.iceOptions || [],
      menu: state.menu || [],
      toppings: state.toppings || [],
      ingredients: state.ingredients || [],
      staff: staff,
      orders: state.orders || [],
      stockLogs: state.stockLogs || [],
      shifts: state.shifts || [],
      cashReconciliations: state.cashReconciliations || {}
    };
  }

  function pushSnapshotToCloud(state) {
    var url = (state && state.shop && state.shop.cloudSyncUrl || "").trim();
    if (!url || typeof fetch !== "function") return Promise.resolve({ skipped: true });
    var body = JSON.stringify({ action: "syncSnapshot", snapshot: cloudSnapshot(state) });
    var request = function () {
      return fetch(url, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: body,
        keepalive: true
      }).then(function () { return { ok: true }; }).catch(function (err) {
        return { ok: false, error: err && err.message ? err.message : "Lỗi đồng bộ toàn bộ dữ liệu" };
      });
    };
    // Chờ snapshot trước hoàn tất để không ghi đè chéo khi thao tác liên tiếp.
    cloudSyncChain = cloudSyncChain.then(request, request);
    return cloudSyncChain;
  }

  function pushOrderToCloud(state, order) {
    var url = (state && state.shop && state.shop.cloudSyncUrl || "").trim();
    if (!url || typeof fetch !== "function") return Promise.resolve({ skipped: true });
    return fetch(url, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "syncOrder", order: order })
    }).then(function () { return { ok: true }; }).catch(function (err) {
      return { ok: false, error: err && err.message ? err.message : "Lỗi đồng bộ" };
    });
  }

  global.MorriStore = {
    STORAGE_KEY: STORAGE_KEY,
    localDateStr: localDateStr,
    localTimeStr: localTimeStr,
    localDateTimeStr: localDateTimeStr,
    formatVND: formatVND,
    uid: uid,
    migrateState: migrateState,
    loadState: loadState,
    saveState: saveState,
    loadDraftCart: loadDraftCart,
    saveDraftCart: saveDraftCart,
    storageUsageKB: storageUsageKB,
    downloadCSV: downloadCSV,
    downloadJSON: downloadJSON,
    validateBackupObject: validateBackupObject,
    pushSnapshotToCloud: pushSnapshotToCloud,
    pushOrderToCloud: pushOrderToCloud
  };
})(window);
