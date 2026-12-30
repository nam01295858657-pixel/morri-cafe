(function (global) {
  "use strict";

  var CATEGORIES = [
    { id: "ca-phe", name: "Cà Phê Phin", icon: "☕", color: "#6f3e26" },
    { id: "tra-sua", name: "Trà Sữa", icon: "🧋", color: "#a15c2f" },
    { id: "tra-trai-cay", name: "Trà Trái Cây", icon: "🍹", color: "#d95f34" },
    { id: "sua-chua", name: "Sữa Chua & Nước Dừa", icon: "🥥", color: "#1d8a7e" },
    { id: "matcha-khoai-mon", name: "Matcha & Khoai Môn", icon: "🍵", color: "#3d7a3e" },
    { id: "cacao-milo", name: "Cacao & Milo", icon: "🍫", color: "#543222" },
    { id: "sua-gau", name: "Sữa Gấu", icon: "🐻", color: "#b67e2b" }
  ];

  var SUGAR_OPTIONS = [
    { id: "sg-120", name: "Ngọt nhiều (120%)", active: true },
    { id: "sg-100", name: "100% (Bình thường)", active: true },
    { id: "sg-70", name: "70% (Ít ngọt)", active: true },
    { id: "sg-50", name: "50% (Nửa đường)", active: true },
    { id: "sg-30", name: "30% (Rất ít ngọt)", active: true },
    { id: "sg-0", name: "0% (Không đường)", active: true }
  ];

  var ICE_OPTIONS = [
    { id: "ic-many", name: "Nhiều đá", active: true },
    { id: "ic-norm", name: "Bình thường", active: true },
    { id: "ic-less", name: "Ít đá", active: true },
    { id: "ic-zero", name: "Không đá", active: true },
    { id: "ic-sep", name: "Đá riêng", active: true },
    { id: "ic-hot", name: "Nóng", active: true }
  ];

  // Đủ 48 món theo đúng Menu Xuân — MORRI Coffee · Tea · Signature
  var MENU_ITEMS = [
    // CÀ PHÊ PHIN
    { id: "cp-1", categoryId: "ca-phe", name: "Cà Phê Muối Mix Trứng", prices: { S: 27000, M: 32000, L: 37000 }, bestSeller: false, active: true, recipeKey: "coffee_cream" },
    { id: "cp-2", categoryId: "ca-phe", name: "Cà Phê Đen", prices: { S: 20000, M: 25000, L: 30000 }, bestSeller: false, active: true, recipeKey: "coffee_black" },
    { id: "cp-3", categoryId: "ca-phe", name: "Cà Phê Sữa", prices: { S: 20000, M: 25000, L: 30000 }, bestSeller: false, active: true, recipeKey: "coffee_milk" },
    { id: "cp-4", categoryId: "ca-phe", name: "Cà Phê Kem Muối", prices: { S: 25000, M: 30000, L: 35000 }, bestSeller: true, active: true, recipeKey: "coffee_cream" },
    { id: "cp-5", categoryId: "ca-phe", name: "Cà Phê Kem Trứng", prices: { S: 27000, M: 32000, L: 37000 }, bestSeller: true, active: true, recipeKey: "coffee_egg" },
    { id: "cp-6", categoryId: "ca-phe", name: "Cà Phê Sữa Dừa", prices: { S: 27000, M: 32000, L: 37000 }, bestSeller: false, active: true, recipeKey: "coffee_coconut" },
    { id: "cp-7", categoryId: "ca-phe", name: "Cà Phê Kem Buôn Mê", prices: { S: 30000, M: 35000, L: 40000 }, bestSeller: false, active: true, recipeKey: "coffee_cream" },
    { id: "cp-8", categoryId: "ca-phe", name: "Cà Phê Kem Phô Mai", prices: { S: 30000, M: 35000, L: 40000 }, bestSeller: false, active: true, recipeKey: "coffee_cheese" },
    { id: "cp-9", categoryId: "ca-phe", name: "Bạc Xỉu", prices: { S: 23000, M: 28000, L: 33000 }, bestSeller: false, active: true, recipeKey: "bac_xiu" },
    { id: "cp-10", categoryId: "ca-phe", name: "Cà Phê Sương Sáo", prices: { L: 35000 }, bestSeller: false, active: true, recipeKey: "coffee_milk" },

    // TRÀ SỮA
    { id: "ts-1", categoryId: "tra-sua", name: "Trà Sữa Truyền Thống", prices: { L: 32000 }, bestSeller: true, active: true, recipeKey: "milk_tea" },
    { id: "ts-2", categoryId: "tra-sua", name: "Trà Sữa Thái Xanh", prices: { L: 32000 }, bestSeller: true, active: true, recipeKey: "milk_tea_thai" },
    { id: "ts-3", categoryId: "tra-sua", name: "Trà Sữa Bánh Flan", prices: { L: 40000 }, bestSeller: false, active: true, recipeKey: "milk_tea" },
    { id: "ts-4", categoryId: "tra-sua", name: "Trà Sữa Full Topping", prices: { L: 44000 }, bestSeller: false, active: true, recipeKey: "milk_tea_full" },
    { id: "ts-5", categoryId: "tra-sua", name: "Trà Sữa Full Phô Mai", prices: { L: 44000 }, bestSeller: false, active: true, recipeKey: "milk_tea_cheese" },
    { id: "ts-6", categoryId: "tra-sua", name: "Lục Trà Sữa Xoài", prices: { L: 44000 }, bestSeller: false, active: true, recipeKey: "milk_tea_fruit" },

    // TRÀ TRÁI CÂY
    { id: "tt-1", categoryId: "tra-trai-cay", name: "Trà Hoa Quả Nhiệt Đới", prices: { L: 35000 }, bestSeller: true, active: true, recipeKey: "fruit_tea" },
    { id: "tt-2", categoryId: "tra-trai-cay", name: "Trà Tắc Thái Xanh", prices: { L: 25000 }, bestSeller: true, active: true, recipeKey: "fruit_tea_thai" },
    { id: "tt-3", categoryId: "tra-trai-cay", name: "Trà Đào", prices: { L: 35000 }, bestSeller: false, active: true, recipeKey: "fruit_tea" },
    { id: "tt-4", categoryId: "tra-trai-cay", name: "Trà Lài Hạt Đác", prices: { L: 35000 }, bestSeller: false, active: true, recipeKey: "fruit_tea_dac" },
    { id: "tt-5", categoryId: "tra-trai-cay", name: "Trà Me Hạt Đác", prices: { L: 37000 }, bestSeller: false, active: true, recipeKey: "fruit_tea_dac" },
    { id: "tt-6", categoryId: "tra-trai-cay", name: "Trà Mãng Cầu", prices: { L: 35000 }, bestSeller: false, active: true, recipeKey: "fruit_tea" },
    { id: "tt-7", categoryId: "tra-trai-cay", name: "Trà Dưa Lưới Chanh Dây", prices: { L: 35000 }, bestSeller: true, active: true, recipeKey: "fruit_tea" },
    { id: "tt-8", categoryId: "tra-trai-cay", name: "Trà Ổi Hồng Dâu Tây", prices: { L: 35000 }, bestSeller: true, active: true, recipeKey: "fruit_tea" },
    { id: "tt-9", categoryId: "tra-trai-cay", name: "Trà Vải Hoa Hồng", prices: { L: 35000 }, bestSeller: false, active: true, recipeKey: "fruit_tea" },
    { id: "tt-10", categoryId: "tra-trai-cay", name: "Trà Hibiscus Hồng Đào", prices: { L: 40000 }, bestSeller: false, active: true, recipeKey: "fruit_tea" },
    { id: "tt-11", categoryId: "tra-trai-cay", name: "Trà Hibiscus Hạt Đác Rim", prices: { L: 35000 }, bestSeller: false, active: true, recipeKey: "fruit_tea_dac" },

    // SỮA CHUA & NƯỚC DỪA
    { id: "sc-1", categoryId: "sua-chua", name: "Dừa Mát Full Topping", prices: { M: 35000, L: 40000 }, bestSeller: false, active: true, recipeKey: "coconut_drink" },
    { id: "sc-2", categoryId: "sua-chua", name: "Sữa Chua Xoài", prices: { M: 35000 }, bestSeller: false, active: true, recipeKey: "yogurt" },
    { id: "sc-3", categoryId: "sua-chua", name: "Sữa Chua Dâu", prices: { M: 35000 }, bestSeller: false, active: true, recipeKey: "yogurt" },
    { id: "sc-4", categoryId: "sua-chua", name: "Sữa Chua Việt Quất", prices: { M: 35000 }, bestSeller: true, active: true, recipeKey: "yogurt" },
    { id: "sc-5", categoryId: "sua-chua", name: "Sữa Chua Hạt Đác", prices: { M: 35000 }, bestSeller: false, active: true, recipeKey: "yogurt_dac" },

    // MATCHA & KHOAI MÔN
    { id: "mk-1", categoryId: "matcha-khoai-mon", name: "Matcha Latte Oreo", prices: { M: 33000, L: 38000 }, bestSeller: true, active: true, recipeKey: "matcha_oreo" },
    { id: "mk-2", categoryId: "matcha-khoai-mon", name: "Matcha Latte", prices: { M: 25000, L: 30000 }, bestSeller: false, active: true, recipeKey: "matcha" },
    { id: "mk-3", categoryId: "matcha-khoai-mon", name: "Matcha Latte Dâu", prices: { M: 30000, L: 35000 }, bestSeller: false, active: true, recipeKey: "matcha_syrup" },
    { id: "mk-4", categoryId: "matcha-khoai-mon", name: "Matcha Latte Việt Quất", prices: { M: 30000, L: 35000 }, bestSeller: false, active: true, recipeKey: "matcha_syrup" },
    { id: "mk-5", categoryId: "matcha-khoai-mon", name: "Matcha Latte Dưa Lưới", prices: { M: 30000, L: 35000 }, bestSeller: false, active: true, recipeKey: "matcha_syrup" },
    { id: "mk-6", categoryId: "matcha-khoai-mon", name: "Khoai Môn Latte", prices: { M: 25000, L: 30000 }, bestSeller: false, active: true, recipeKey: "taro" },
    { id: "mk-7", categoryId: "matcha-khoai-mon", name: "Khoai Môn Sữa Dừa", prices: { M: 30000, L: 35000 }, bestSeller: false, active: true, recipeKey: "taro_coconut" },

    // CACAO & MILO
    { id: "cm-1", categoryId: "cacao-milo", name: "Cacao Oreo", prices: { M: 33000, L: 38000 }, bestSeller: true, active: true, recipeKey: "cacao_oreo" },
    { id: "cm-2", categoryId: "cacao-milo", name: "Cacao Chuối Oreo", prices: { M: 35000, L: 40000 }, bestSeller: false, active: true, recipeKey: "cacao_oreo" },
    { id: "cm-3", categoryId: "cacao-milo", name: "Cacao Bạc Hà Oreo", prices: { M: 35000, L: 40000 }, bestSeller: false, active: true, recipeKey: "cacao_oreo" },
    { id: "cm-4", categoryId: "cacao-milo", name: "Cacao Đá", prices: { M: 25000, L: 30000 }, bestSeller: false, active: true, recipeKey: "cacao" },
    { id: "cm-5", categoryId: "cacao-milo", name: "Milo Dầm", prices: { L: 30000 }, bestSeller: false, active: true, recipeKey: "milo" },

    // SỮA GẤU
    { id: "sg-1", categoryId: "sua-gau", name: "Matcha Sữa Gấu", prices: { L: 35000 }, bestSeller: false, active: true, recipeKey: "bear_matcha" },
    { id: "sg-2", categoryId: "sua-gau", name: "Cà Phê Sữa Gấu", prices: { L: 35000 }, bestSeller: false, active: true, recipeKey: "bear_coffee" },
    { id: "sg-3", categoryId: "sua-gau", name: "Khoai Môn Sữa Gấu", prices: { L: 35000 }, bestSeller: false, active: true, recipeKey: "bear_taro" },
    { id: "sg-4", categoryId: "sua-gau", name: "Cacao Sữa Gấu", prices: { L: 35000 }, bestSeller: false, active: true, recipeKey: "bear_cacao" }
  ];

  // Đủ 12 topping gọi thêm
  var TOPPINGS = [
    { id: "tp-1", name: "Trân châu trắng", price: 5000, active: true, recipe: [{ ingId: "ing-tct", qty: 35 }] },
    { id: "tp-2", name: "Trân châu ô long", price: 5000, active: true, recipe: [{ ingId: "ing-tco", qty: 35 }] },
    { id: "tp-3", name: "Trân châu đen", price: 5000, active: true, recipe: [{ ingId: "ing-tcd", qty: 35 }] },
    { id: "tp-4", name: "Hạt nổ củ năng", price: 6000, active: true, recipe: [{ ingId: "ing-hatno", qty: 30 }] },
    { id: "tp-5", name: "Hạt đác", price: 6000, active: true, recipe: [{ ingId: "ing-hatdac", qty: 35 }] },
    { id: "tp-6", name: "Khúc bạch phô mai", price: 7000, active: true, recipe: [{ ingId: "ing-kbpm", qty: 35 }] },
    { id: "tp-7", name: "Khúc bạch tầng", price: 7000, active: true, recipe: [{ ingId: "ing-kbt", qty: 35 }] },
    { id: "tp-8", name: "Pudding sô cô la", price: 7000, active: true, recipe: [{ ingId: "ing-pudding", qty: 40 }] },
    { id: "tp-9", name: "Kem Buôn Mê", price: 8000, active: true, recipe: [{ ingId: "ing-kem", qty: 30 }] },
    { id: "tp-10", name: "Kem phô mai", price: 8000, active: true, recipe: [{ ingId: "ing-kempm", qty: 30 }] },
    { id: "tp-11", name: "Kem trứng", price: 7000, active: true, recipe: [{ ingId: "ing-kemtrung", qty: 30 }] },
    { id: "tp-12", name: "Kem muối", price: 5000, active: true, recipe: [{ ingId: "ing-kem", qty: 25 }] }
  ];

  var INGREDIENTS = [
    { id: "ing-cf", name: "Cà phê phin bột", unit: "g", stock: 5000, minStock: 1000, costPerUnit: 220 },
    { id: "ing-sd", name: "Sữa đặc", unit: "ml", stock: 6000, minStock: 1200, costPerUnit: 55 },
    { id: "ing-st", name: "Sữa tươi không đường", unit: "ml", stock: 12000, minStock: 3000, costPerUnit: 32 },
    { id: "ing-sc", name: "Sữa chua", unit: "ml", stock: 4000, minStock: 1000, costPerUnit: 45 },
    { id: "ing-sg", name: "Sữa Gấu (lon)", unit: "lon", stock: 48, minStock: 12, costPerUnit: 12500 },
    { id: "ing-dua", name: "Nước cốt / nước dừa", unit: "ml", stock: 5000, minStock: 1000, costPerUnit: 40 },
    { id: "ing-tra", name: "Cốt trà đen / ô long", unit: "ml", stock: 10000, minStock: 2000, costPerUnit: 12 },
    { id: "ing-tralai", name: "Cốt trà lài / lục trà", unit: "ml", stock: 10000, minStock: 2000, costPerUnit: 12 },
    { id: "ing-trathai", name: "Cốt trà Thái xanh", unit: "ml", stock: 6000, minStock: 1500, costPerUnit: 15 },
    { id: "ing-botts", name: "Bột sữa / kem béo", unit: "g", stock: 4000, minStock: 800, costPerUnit: 85 },
    { id: "ing-syrup", name: "Syrup / mứt trái cây", unit: "ml", stock: 5000, minStock: 1000, costPerUnit: 65 },
    { id: "ing-matcha", name: "Bột Matcha", unit: "g", stock: 1200, minStock: 250, costPerUnit: 450 },
    { id: "ing-taro", name: "Bột / sốt Khoai môn", unit: "g", stock: 2000, minStock: 400, costPerUnit: 160 },
    { id: "ing-cacao", name: "Bột Cacao / Milo", unit: "g", stock: 2500, minStock: 500, costPerUnit: 180 },
    { id: "ing-oreo", name: "Bánh Oreo vụn", unit: "g", stock: 1500, minStock: 300, costPerUnit: 140 },
    { id: "ing-kem", name: "Kem béo / kem muối", unit: "ml", stock: 3000, minStock: 600, costPerUnit: 75 },
    { id: "ing-kempm", name: "Kem phô mai", unit: "ml", stock: 2500, minStock: 500, costPerUnit: 95 },
    { id: "ing-kemtrung", name: "Kem trứng", unit: "ml", stock: 2000, minStock: 400, costPerUnit: 85 },
    { id: "ing-tct", name: "Trân châu trắng", unit: "g", stock: 2500, minStock: 500, costPerUnit: 60 },
    { id: "ing-tco", name: "Trân châu ô long", unit: "g", stock: 2500, minStock: 500, costPerUnit: 60 },
    { id: "ing-tcd", name: "Trân châu đen", unit: "g", stock: 3000, minStock: 600, costPerUnit: 45 },
    { id: "ing-hatno", name: "Hạt nổ củ năng", unit: "g", stock: 2000, minStock: 400, costPerUnit: 75 },
    { id: "ing-hatdac", name: "Hạt đác rim", unit: "g", stock: 2500, minStock: 500, costPerUnit: 80 },
    { id: "ing-kbpm", name: "Khúc bạch phô mai", unit: "g", stock: 1800, minStock: 400, costPerUnit: 90 },
    { id: "ing-kbt", name: "Khúc bạch tầng", unit: "g", stock: 1800, minStock: 400, costPerUnit: 85 },
    { id: "ing-pudding", name: "Pudding sô cô la", unit: "g", stock: 2000, minStock: 400, costPerUnit: 70 },
    { id: "ing-ly", name: "Ly nhựa + nắp + ống hút", unit: "cái", stock: 800, minStock: 150, costPerUnit: 950 }
  ];

  var RECIPE_TEMPLATES = {
    coffee_black: {
      S: [{ ingId: "ing-cf", qty: 20 }, { ingId: "ing-ly", qty: 1 }],
      M: [{ ingId: "ing-cf", qty: 25 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-cf", qty: 30 }, { ingId: "ing-ly", qty: 1 }]
    },
    coffee_milk: {
      S: [{ ingId: "ing-cf", qty: 20 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-ly", qty: 1 }],
      M: [{ ingId: "ing-cf", qty: 25 }, { ingId: "ing-sd", qty: 35 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-cf", qty: 30 }, { ingId: "ing-sd", qty: 45 }, { ingId: "ing-ly", qty: 1 }]
    },
    bac_xiu: {
      S: [{ ingId: "ing-cf", qty: 12 }, { ingId: "ing-sd", qty: 30 }, { ingId: "ing-st", qty: 70 }, { ingId: "ing-ly", qty: 1 }],
      M: [{ ingId: "ing-cf", qty: 15 }, { ingId: "ing-sd", qty: 40 }, { ingId: "ing-st", qty: 100 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-cf", qty: 20 }, { ingId: "ing-sd", qty: 45 }, { ingId: "ing-st", qty: 130 }, { ingId: "ing-ly", qty: 1 }]
    },
    coffee_cream: {
      S: [{ ingId: "ing-cf", qty: 20 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-kem", qty: 30 }, { ingId: "ing-ly", qty: 1 }],
      M: [{ ingId: "ing-cf", qty: 25 }, { ingId: "ing-sd", qty: 30 }, { ingId: "ing-kem", qty: 40 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-cf", qty: 30 }, { ingId: "ing-sd", qty: 35 }, { ingId: "ing-kem", qty: 50 }, { ingId: "ing-ly", qty: 1 }]
    },
    coffee_egg: {
      S: [{ ingId: "ing-cf", qty: 20 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-kemtrung", qty: 35 }, { ingId: "ing-ly", qty: 1 }],
      M: [{ ingId: "ing-cf", qty: 25 }, { ingId: "ing-sd", qty: 30 }, { ingId: "ing-kemtrung", qty: 45 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-cf", qty: 30 }, { ingId: "ing-sd", qty: 35 }, { ingId: "ing-kemtrung", qty: 55 }, { ingId: "ing-ly", qty: 1 }]
    },
    coffee_cheese: {
      S: [{ ingId: "ing-cf", qty: 20 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-kempm", qty: 35 }, { ingId: "ing-ly", qty: 1 }],
      M: [{ ingId: "ing-cf", qty: 25 }, { ingId: "ing-sd", qty: 30 }, { ingId: "ing-kempm", qty: 45 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-cf", qty: 30 }, { ingId: "ing-sd", qty: 35 }, { ingId: "ing-kempm", qty: 55 }, { ingId: "ing-ly", qty: 1 }]
    },
    coffee_coconut: {
      S: [{ ingId: "ing-cf", qty: 20 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-dua", qty: 50 }, { ingId: "ing-ly", qty: 1 }],
      M: [{ ingId: "ing-cf", qty: 25 }, { ingId: "ing-sd", qty: 30 }, { ingId: "ing-dua", qty: 70 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-cf", qty: 30 }, { ingId: "ing-sd", qty: 35 }, { ingId: "ing-dua", qty: 90 }, { ingId: "ing-ly", qty: 1 }]
    },
    milk_tea: { L: [{ ingId: "ing-tra", qty: 180 }, { ingId: "ing-botts", qty: 25 }, { ingId: "ing-sd", qty: 20 }, { ingId: "ing-ly", qty: 1 }] },
    milk_tea_thai: { L: [{ ingId: "ing-trathai", qty: 180 }, { ingId: "ing-botts", qty: 25 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-ly", qty: 1 }] },
    milk_tea_full: { L: [{ ingId: "ing-tra", qty: 180 }, { ingId: "ing-botts", qty: 25 }, { ingId: "ing-tct", qty: 25 }, { ingId: "ing-tcd", qty: 25 }, { ingId: "ing-pudding", qty: 30 }, { ingId: "ing-ly", qty: 1 }] },
    milk_tea_cheese: { L: [{ ingId: "ing-tra", qty: 180 }, { ingId: "ing-botts", qty: 25 }, { ingId: "ing-kempm", qty: 40 }, { ingId: "ing-kbpm", qty: 30 }, { ingId: "ing-ly", qty: 1 }] },
    milk_tea_fruit: { L: [{ ingId: "ing-tralai", qty: 160 }, { ingId: "ing-botts", qty: 20 }, { ingId: "ing-syrup", qty: 35 }, { ingId: "ing-ly", qty: 1 }] },
    fruit_tea: { L: [{ ingId: "ing-tralai", qty: 180 }, { ingId: "ing-syrup", qty: 40 }, { ingId: "ing-ly", qty: 1 }] },
    fruit_tea_thai: { L: [{ ingId: "ing-trathai", qty: 180 }, { ingId: "ing-syrup", qty: 25 }, { ingId: "ing-ly", qty: 1 }] },
    fruit_tea_dac: { L: [{ ingId: "ing-tralai", qty: 180 }, { ingId: "ing-syrup", qty: 35 }, { ingId: "ing-hatdac", qty: 40 }, { ingId: "ing-ly", qty: 1 }] },
    coconut_drink: {
      M: [{ ingId: "ing-dua", qty: 220 }, { ingId: "ing-tct", qty: 25 }, { ingId: "ing-hatdac", qty: 25 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-dua", qty: 280 }, { ingId: "ing-tct", qty: 30 }, { ingId: "ing-hatdac", qty: 30 }, { ingId: "ing-ly", qty: 1 }]
    },
    yogurt: { M: [{ ingId: "ing-sc", qty: 120 }, { ingId: "ing-sd", qty: 20 }, { ingId: "ing-syrup", qty: 30 }, { ingId: "ing-ly", qty: 1 }] },
    yogurt_dac: { M: [{ ingId: "ing-sc", qty: 120 }, { ingId: "ing-sd", qty: 20 }, { ingId: "ing-hatdac", qty: 40 }, { ingId: "ing-ly", qty: 1 }] },
    matcha: {
      M: [{ ingId: "ing-matcha", qty: 6 }, { ingId: "ing-st", qty: 150 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-matcha", qty: 8 }, { ingId: "ing-st", qty: 200 }, { ingId: "ing-sd", qty: 30 }, { ingId: "ing-ly", qty: 1 }]
    },
    matcha_oreo: {
      M: [{ ingId: "ing-matcha", qty: 6 }, { ingId: "ing-st", qty: 150 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-oreo", qty: 20 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-matcha", qty: 8 }, { ingId: "ing-st", qty: 200 }, { ingId: "ing-sd", qty: 30 }, { ingId: "ing-oreo", qty: 25 }, { ingId: "ing-ly", qty: 1 }]
    },
    matcha_syrup: {
      M: [{ ingId: "ing-matcha", qty: 6 }, { ingId: "ing-st", qty: 140 }, { ingId: "ing-syrup", qty: 30 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-matcha", qty: 8 }, { ingId: "ing-st", qty: 180 }, { ingId: "ing-syrup", qty: 40 }, { ingId: "ing-ly", qty: 1 }]
    },
    taro: {
      M: [{ ingId: "ing-taro", qty: 25 }, { ingId: "ing-st", qty: 150 }, { ingId: "ing-sd", qty: 20 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-taro", qty: 32 }, { ingId: "ing-st", qty: 200 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-ly", qty: 1 }]
    },
    taro_coconut: {
      M: [{ ingId: "ing-taro", qty: 25 }, { ingId: "ing-dua", qty: 100 }, { ingId: "ing-st", qty: 60 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-taro", qty: 32 }, { ingId: "ing-dua", qty: 130 }, { ingId: "ing-st", qty: 80 }, { ingId: "ing-ly", qty: 1 }]
    },
    cacao: {
      M: [{ ingId: "ing-cacao", qty: 20 }, { ingId: "ing-sd", qty: 30 }, { ingId: "ing-st", qty: 120 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-cacao", qty: 26 }, { ingId: "ing-sd", qty: 40 }, { ingId: "ing-st", qty: 160 }, { ingId: "ing-ly", qty: 1 }]
    },
    cacao_oreo: {
      M: [{ ingId: "ing-cacao", qty: 20 }, { ingId: "ing-sd", qty: 30 }, { ingId: "ing-st", qty: 120 }, { ingId: "ing-oreo", qty: 20 }, { ingId: "ing-ly", qty: 1 }],
      L: [{ ingId: "ing-cacao", qty: 26 }, { ingId: "ing-sd", qty: 40 }, { ingId: "ing-st", qty: 160 }, { ingId: "ing-oreo", qty: 25 }, { ingId: "ing-ly", qty: 1 }]
    },
    milo: { L: [{ ingId: "ing-cacao", qty: 35 }, { ingId: "ing-sd", qty: 35 }, { ingId: "ing-st", qty: 140 }, { ingId: "ing-ly", qty: 1 }] },
    bear_matcha: { L: [{ ingId: "ing-matcha", qty: 7 }, { ingId: "ing-sg", qty: 1 }, { ingId: "ing-sd", qty: 20 }, { ingId: "ing-ly", qty: 1 }] },
    bear_coffee: { L: [{ ingId: "ing-cf", qty: 25 }, { ingId: "ing-sg", qty: 1 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-ly", qty: 1 }] },
    bear_taro: { L: [{ ingId: "ing-taro", qty: 28 }, { ingId: "ing-sg", qty: 1 }, { ingId: "ing-sd", qty: 20 }, { ingId: "ing-ly", qty: 1 }] },
    bear_cacao: { L: [{ ingId: "ing-cacao", qty: 22 }, { ingId: "ing-sg", qty: 1 }, { ingId: "ing-sd", qty: 25 }, { ingId: "ing-ly", qty: 1 }] }
  };

  function hashPin(pin) {
    var s = "MORRI:" + String(pin || "");
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return "h_" + (h >>> 0).toString(16);
  }

  function buildInitialMenu() {
    return MENU_ITEMS.map(function (item) {
      var recipes = {};
      var tpl = RECIPE_TEMPLATES[item.recipeKey] || {};
      Object.keys(item.prices).forEach(function (sz) {
        if (tpl[sz]) {
          recipes[sz] = tpl[sz].map(function (r) { return { ingId: r.ingId, qty: r.qty }; });
        } else {
          var fallbackKey = Object.keys(tpl)[0];
          recipes[sz] = fallbackKey ? tpl[fallbackKey].map(function (r) { return { ingId: r.ingId, qty: r.qty }; }) : [{ ingId: "ing-ly", qty: 1 }];
        }
      });
      return {
        id: item.id,
        categoryId: item.categoryId,
        name: item.name,
        prices: Object.assign({}, item.prices),
        bestSeller: !!item.bestSeller,
        active: item.active !== false,
        recipes: recipes
      };
    });
  }

  var DEFAULT_CLOUD_SYNC_URL = "https://script.google.com/macros/s/AKfycbxaC2f-PzI1b4WbIx87QM0gZIHQhTX3I-FP4fCc0y35YGgy9P9ZBDqu43W0loGSNKk8dQ/exec";

  function buildInitialState() {
    return {
      schemaVersion: 4,
      shop: {
        name: "MORRI · COFFEE · TEA · SIGNATURE",
        address: "92 Nguyễn Tài Thành",
        phone: "0357 108 018",
        bankCode: "",
        bankAccount: "",
        bankOwner: "",
        customQrDataUrl: "",
        cloudSyncUrl: DEFAULT_CLOUD_SYNC_URL,
        requireManagerPinForVoid: true,
        openingCash: 1000000,
        managerPerms: [
          "orders",
          "inventory",
          "import_stock",
          "low_stock_view",
          "view_recipes",
          "toggle_menu_status",
          "shift",
          "blind_cash_recon"
        ]
      },
      categories: JSON.parse(JSON.stringify(CATEGORIES)),
      sugarOptions: JSON.parse(JSON.stringify(SUGAR_OPTIONS)),
      iceOptions: JSON.parse(JSON.stringify(ICE_OPTIONS)),
      menu: buildInitialMenu(),
      toppings: JSON.parse(JSON.stringify(TOPPINGS)),
      ingredients: JSON.parse(JSON.stringify(INGREDIENTS)),
      staff: [
        { id: "nv-1", name: "Admin (Chủ quán)", role: "Admin", roleKey: "admin", hourlyRate: 0, pinHash: hashPin("1234"), active: true },
        { id: "nv-2", name: "Quản lý Quầy", role: "Quản lý", roleKey: "manager", hourlyRate: 35000, pinHash: hashPin("2222"), active: true },
        { id: "nv-3", name: "Nhân viên Order", role: "Nhân viên", roleKey: "staff", hourlyRate: 25000, pinHash: hashPin("1111"), active: true }
      ],
      orders: [],
      heldOrders: [],
      stockLogs: [],
      shifts: [],
      cashReconciliations: {},
      currentStaffId: "nv-1",
      nextOrderSeq: 1
    };
  }

  global.MorriData = {
    DEFAULT_CLOUD_SYNC_URL: DEFAULT_CLOUD_SYNC_URL,
    CATEGORIES: CATEGORIES,
    SUGAR_OPTIONS: SUGAR_OPTIONS,
    ICE_OPTIONS: ICE_OPTIONS,
    hashPin: hashPin,
    buildInitialState: buildInitialState
  };
})(window);
