let DATA = null;
let currentPage = "clean";
const charts = {};

const fmtNum = (n, dec = 0) =>
  Number(n || 0).toLocaleString("th-TH", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const fmtBaht = (n) => `${fmtNum(n, 2)} ฿`;
const escapeHtml = (val) =>
  String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const QUARTER_MONTHS = {
  Q1: ["2024-01", "2024-02", "2024-03"],
  Q2: ["2024-04", "2024-05", "2024-06"],
  Q3: ["2024-07", "2024-08", "2024-09"],
  Q4: ["2024-10", "2024-11", "2024-12"],
};

const MONTH_NAMES = {
  "2024-01": "ม.ค.", "2024-02": "ก.พ.", "2024-03": "มี.ค.", "2024-04": "เม.ย.",
  "2024-05": "พ.ค.", "2024-06": "มิ.ย.", "2024-07": "ก.ค.", "2024-08": "ส.ค.",
  "2024-09": "ก.ย.", "2024-10": "ต.ค.", "2024-11": "พ.ย.", "2024-12": "ธ.ค.",
};

function makeChart(id, config) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  if (typeof window.Chart === "undefined") {
    const parent = canvas.parentElement;
    if (parent && !parent.querySelector(".chart-fallback")) {
      const note = document.createElement("p");
      note.className = "muted chart-fallback";
      note.textContent = "⚠️ ไม่สามารถโหลดไลบรารีกราฟ (Chart.js) จาก CDN ได้ แต่ข้อมูลตารางและ KPI ด้านบนยังใช้งานได้ปกติ";
      parent.appendChild(note);
    }
    return;
  }
  if (charts[id]) charts[id].destroy();
  const ctx = canvas.getContext("2d");
  const opts = Object.assign({ responsive: true, maintainAspectRatio: false }, config.options || {});
  charts[id] = new Chart(ctx, { ...config, options: opts });
}

let filtersInitialized = false;
let initialLoadMs = 0;

function showErrorState(title, desc) {
  document.getElementById("error-title").textContent = title;
  document.getElementById("error-desc").textContent = desc;
  document.getElementById("state-loading").classList.add("hidden");
  document.getElementById("page-clean").classList.add("hidden");
  document.getElementById("page-dirty").classList.add("hidden");
  document.getElementById("state-error").classList.remove("hidden");
}

async function loadData() {
  const t0 = performance.now();
  const loader = document.getElementById("state-loading");
  document.getElementById("state-error").classList.add("hidden");
  loader.classList.remove("hidden");
  try {
    if (window.__NR_MART_DATA__) {
      DATA = window.__NR_MART_DATA__;
    } else {
      const res = await fetch("./assets/dashboard_data.json", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status} (${res.statusText || "Fetch failed"})`);
      DATA = await res.json();
    }
    if (!filtersInitialized) {
      populateFilterOptions();
      filtersInitialized = true;
    }
    renderCleanDashboard();
    renderStatsAndDistributions();
    renderGenderAgeTable();
    renderDirtyDashboard();
    initialLoadMs = performance.now() - t0;
    updatePerfBadge(initialLoadMs, 0);
    loader.classList.add("hidden");
    switchPage(currentPage);
  } catch (err) {
    console.error("Dashboard loadData error:", err);
    showErrorState(
      "เกิดข้อผิดพลาดในการโหลดข้อมูล",
      `รายละเอียด: ${err.message || err} (กด "ลองใหม่อีกครั้ง" เพื่อโหลดใหม่)`
    );
  }
}

async function init() {
  setupModalsAndNav();
  await loadData();
}

function setupModalsAndNav() {
  const loginModal = document.getElementById("login-modal");
  const savedAuth = sessionStorage.getItem("nrmart_auth");
  if (savedAuth === "demo") {
    loginModal.classList.add("hidden");
  } else if (savedAuth === "guest") {
    document.getElementById("user-badge").textContent = "โหมดผู้เยี่ยมชม (Guest)";
    loginModal.classList.add("hidden");
  }

  document.getElementById("login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const pin = document.getElementById("login-pin").value.trim();
    if (email === "demo@nrmart.co.th" && pin === "nrmart2024") {
      sessionStorage.setItem("nrmart_auth", "demo");
      document.getElementById("user-badge").textContent = "บัญชี: กรรมการทดสอบ (demo@nrmart.co.th)";
      loginModal.classList.add("hidden");
    } else {
      document.getElementById("login-error").classList.remove("hidden");
    }
  });

  document.getElementById("skip-login-btn").addEventListener("click", () => {
    sessionStorage.setItem("nrmart_auth", "guest");
    document.getElementById("user-badge").textContent = "โหมดผู้เยี่ยมชม (Guest)";
    loginModal.classList.add("hidden");
  });

  document.getElementById("btn-open-guide").addEventListener("click", () => switchPage("guide"));
  document.getElementById("btn-guide-back-clean").addEventListener("click", () => switchPage("clean"));
  document.getElementById("tab-clean").addEventListener("click", () => switchPage("clean"));
  document.getElementById("tab-dirty").addEventListener("click", () => switchPage("dirty"));

  initGuidePage();
  initPresenterWidget();

  document.getElementById("btn-sim-loading").addEventListener("click", () => {
    const loader = document.getElementById("state-loading");
    const pageId = currentPage === "clean" ? "page-clean" : currentPage === "dirty" ? "page-dirty" : "page-guide";
    const view = document.getElementById(pageId);
    loader.classList.remove("hidden");
    view.classList.add("hidden");
    setTimeout(() => {
      loader.classList.add("hidden");
      view.classList.remove("hidden");
    }, 1000);
  });

  document.getElementById("btn-sim-error").addEventListener("click", () => {
    showErrorState(
      "เกิดข้อผิดพลาดในการเชื่อมต่อข้อมูล (Simulated Error)",
      "นี่คือการจำลองสถานะ Error ตามโจทย์ข้อ 3 (กด \"ลองใหม่อีกครั้ง\" เพื่อกลับสู่หน้าปกติ)"
    );
  });

  document.getElementById("btn-retry-error").addEventListener("click", () => {
    if (!DATA) {
      loadData();
    } else {
      document.getElementById("state-error").classList.add("hidden");
      switchPage(currentPage);
    }
  });
}

function switchPage(page) {
  currentPage = page;
  document.getElementById("state-error").classList.add("hidden");
  document.getElementById("state-loading").classList.add("hidden");

  document.getElementById("page-clean").classList.toggle("hidden", page !== "clean");
  document.getElementById("page-dirty").classList.toggle("hidden", page !== "dirty");
  document.getElementById("page-guide").classList.toggle("hidden", page !== "guide");

  document.getElementById("tab-clean").classList.toggle("active", page === "clean");
  document.getElementById("tab-dirty").classList.toggle("active", page === "dirty");

  document.body.className = page === "dirty" ? "theme-dirty" : "theme-clean";
  updatePresenterWidget();
  requestAnimationFrame(() => {
    Object.values(charts).forEach((c) => {
      if (c && typeof c.resize === "function") c.resize();
    });
  });
}

function populateFilterOptions() {
  const bSel = document.getElementById("f-branch");
  DATA.clean.branches.forEach((b) => {
    const opt = document.createElement("option");
    opt.value = b.branch_code;
    opt.textContent = `${b.branch_code} - ${b.branch_name} (${b.province})`;
    bSel.appendChild(opt);
  });

  const mSel = document.getElementById("f-month");
  Object.entries(MONTH_NAMES).forEach(([ym, label]) => {
    const opt = document.createElement("option");
    opt.value = ym;
    opt.textContent = `${label} 2024 (${ym})`;
    mSel.appendChild(opt);
  });

  const cSel = document.getElementById("f-category");
  const cats = [...new Set(DATA.clean.products.map((p) => p.category))].sort();
  cats.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c;
    opt.textContent = c;
    cSel.appendChild(opt);
  });

  ["f-branch", "f-month", "f-channel", "f-category", "f-discount", "f-tier"].forEach((id) => {
    document.getElementById(id).addEventListener("change", renderCleanDashboard);
  });

  const resetFn = () => {
    ["f-branch", "f-month", "f-channel", "f-category", "f-discount", "f-tier"].forEach((id) => {
      document.getElementById(id).value = "ALL";
    });
    document.getElementById("product-search").value = "";
    renderCleanDashboard();
  };
  document.getElementById("btn-reset-filters").addEventListener("click", resetFn);
  document.getElementById("btn-empty-reset").addEventListener("click", resetFn);
  document.getElementById("product-search").addEventListener("input", renderProductTable);
  document.getElementById("product-sort").addEventListener("change", renderProductTable);
  document.getElementById("btn-export-csv").addEventListener("click", exportFilteredCsv);
}

function updatePerfBadge(initMs, filterMs) {
  const el = document.getElementById("perf-badge");
  if (!el) return;
  el.textContent = `⚡ โหลดแรก (TTI): ${initMs.toFixed(1)} ms | กรองล่าสุด: ${filterMs.toFixed(2)} ms | สถาปัตยกรรม: Pre-aggregated Cube`;
}

function getFilteredRows() {
  const fb = document.getElementById("f-branch").value;
  const fm = document.getElementById("f-month").value;
  const fch = document.getElementById("f-channel").value;
  const fcat = document.getElementById("f-category").value;
  const fd = document.getElementById("f-discount").value;
  const ft = document.getElementById("f-tier").value;

  const source = fcat === "ALL" ? DATA.clean.order_cube : DATA.clean.cat_cube;
  const monthsAllowed = QUARTER_MONTHS[fm] || (fm === "ALL" ? null : [fm]);

  return source.filter((r) => {
    if (fb !== "ALL" && r.b !== fb) return false;
    if (monthsAllowed && !monthsAllowed.includes(r.m)) return false;
    if (fch !== "ALL" && r.ch !== fch) return false;
    if (fcat !== "ALL" && r.cat !== fcat) return false;
    if (fd !== "ALL" && r.d !== fd) return false;
    if (ft !== "ALL" && r.t !== ft) return false;
    return true;
  });
}

function renderCleanDashboard() {
  const tStart = performance.now();
  const rows = getFilteredRows();
  const emptyEl = document.getElementById("clean-empty");
  const contentEl = document.getElementById("clean-content");

  if (!rows.length) {
    emptyEl.classList.remove("hidden");
    contentEl.classList.add("hidden");
    document.getElementById("filter-summary").textContent = "ไม่พบรายการตามตัวกรอง";
    return;
  }
  emptyEl.classList.add("hidden");
  contentEl.classList.remove("hidden");

  const tot = rows.reduce(
    (acc, r) => {
      acc.o += r.o;
      acc.u += r.u;
      acc.g += r.g;
      acc.n += r.n;
      acc.gp += r.gp;
      acc.cn += r.cn;
      return acc;
    },
    { o: 0, u: 0, g: 0, n: 0, gp: 0, cn: 0 }
  );

  const gmPct = tot.cn > 0 ? (tot.gp / tot.cn) * 100 : 0;
  const aov = tot.o > 0 ? tot.n / tot.o : 0;
  const discTotal = tot.g - tot.n;

  document.getElementById("kpi-net").textContent = fmtBaht(tot.n);
  document.getElementById("kpi-gross-sub").textContent = `ยอดก่อนลด ${fmtBaht(tot.g)}`;
  document.getElementById("kpi-gp").textContent = fmtBaht(tot.gp);
  document.getElementById("kpi-gm-sub").textContent = `อัตรากำไรขั้นต้น ${gmPct.toFixed(2)}%`;
  document.getElementById("kpi-orders").textContent = `${fmtNum(tot.o)} บิล`;
  document.getElementById("kpi-units-sub").textContent = `ขายไป ${fmtNum(tot.u)} ชิ้น`;
  document.getElementById("kpi-aov").textContent = fmtBaht(aov);
  document.getElementById("kpi-disc-sub").textContent = `ส่วนลดรวม ${fmtBaht(discTotal)}`;
  document.getElementById("filter-summary").textContent = `กำลังแสดง ${fmtNum(tot.o)} บิล • ยอดสุทธิ ${fmtBaht(tot.n)}`;

  renderBranchChart(rows);
  renderMonthlyChart(rows);
  renderDiscountChart(rows);
  renderChannelChart(rows);
  renderTierTable(rows);
  renderProductTable();
  updatePerfBadge(initialLoadMs, performance.now() - tStart);
}

function renderBranchChart(rows) {
  const bMap = {};
  DATA.clean.branches.forEach((b) => (bMap[b.branch_code] = { label: `${b.branch_code} ${b.branch_name}`, net: 0, gp: 0 }));
  rows.forEach((r) => {
    if (bMap[r.b]) {
      bMap[r.b].net += r.n;
      bMap[r.b].gp += r.gp;
    }
  });
  const vals = Object.values(bMap);
  makeChart("chart-branches", {
    type: "bar",
    data: {
      labels: vals.map((v) => v.label),
      datasets: [
        { label: "ยอดขายสุทธิ (฿)", data: vals.map((v) => v.net), backgroundColor: "#10b981", borderRadius: 6 },
        { label: "กำไรขั้นต้น (฿)", data: vals.map((v) => v.gp), backgroundColor: "#0ea5e9", borderRadius: 6 },
      ],
    },
    options: { responsive: true, plugins: { legend: { position: "bottom" } } },
  });
}

function renderMonthlyChart(rows) {
  const mMap = {};
  Object.keys(MONTH_NAMES).forEach((m) => (mMap[m] = { net: 0, gp: 0 }));
  rows.forEach((r) => {
    if (mMap[r.m]) {
      mMap[r.m].net += r.n;
      mMap[r.m].gp += r.gp;
    }
  });
  const keys = Object.keys(MONTH_NAMES);
  makeChart("chart-monthly", {
    type: "line",
    data: {
      labels: keys.map((k) => MONTH_NAMES[k]),
      datasets: [
        { label: "ยอดขายสุทธิ (฿)", data: keys.map((k) => mMap[k].net), borderColor: "#059669", backgroundColor: "rgba(16,185,129,0.14)", fill: true, tension: 0.3 },
        { label: "กำไรขั้นต้น (฿)", data: keys.map((k) => mMap[k].gp), borderColor: "#0284c7", backgroundColor: "rgba(2,132,199,0.08)", fill: true, tension: 0.3 },
      ],
    },
    options: { responsive: true, plugins: { legend: { position: "bottom" } } },
  });
}

function renderDiscountChart(rows) {
  const tiers = ["0%", "5%", "10%", "15%", "20%"];
  const dMap = {};
  tiers.forEach((t) => (dMap[t] = { o: 0, n: 0, gp: 0, cn: 0 }));
  rows.forEach((r) => {
    if (dMap[r.d]) {
      dMap[r.d].o += r.o;
      dMap[r.d].n += r.n;
      dMap[r.d].gp += r.gp;
      dMap[r.d].cn += r.cn;
    }
  });
  makeChart("chart-discount", {
    type: "bar",
    data: {
      labels: tiers,
      datasets: [
        { label: "AOV (฿/บิล)", data: tiers.map((t) => (dMap[t].o ? dMap[t].n / dMap[t].o : 0)), backgroundColor: "#38bdf8", borderRadius: 6, yAxisID: "y" },
        { label: "GM% (%)", data: tiers.map((t) => (dMap[t].cn ? (dMap[t].gp / dMap[t].cn) * 100 : 0)), type: "line", borderColor: "#059669", backgroundColor: "#059669", borderWidth: 3, yAxisID: "y1" },
      ],
    },
    options: {
      responsive: true,
      plugins: { legend: { position: "bottom" } },
      scales: {
        y: { position: "left", title: { display: true, text: "AOV (บาท)" } },
        y1: { position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "GM (%)" } },
      },
    },
  });
}

function renderChannelChart(rows) {
  const qs = ["Q1", "Q2", "Q3", "Q4"];
  const chs = ["หน้าร้าน", "LINE", "Online", "ไม่ระบุ"];
  const colors = { "หน้าร้าน": "#10b981", LINE: "#0ea5e9", Online: "#6366f1", "ไม่ระบุ": "#94a3b8" };
  const datasets = chs.map((ch) => ({
    label: ch,
    backgroundColor: colors[ch],
    data: qs.map((q) => {
      const ms = QUARTER_MONTHS[q];
      return rows.filter((r) => ms.includes(r.m) && r.ch === ch).reduce((s, r) => s + r.o, 0);
    }),
  }));
  makeChart("chart-channel", {
    type: "bar",
    data: { labels: qs, datasets },
    options: { responsive: true, scales: { x: { stacked: true }, y: { stacked: true } }, plugins: { legend: { position: "bottom" } } },
  });
}

function renderTierTable(rows) {
  const tiers = ["Gold", "Silver", "Bronze", "Non-Member"];
  const tbody = document.querySelector("#table-tiers tbody");
  tbody.innerHTML = "";
  tiers.forEach((t) => {
    const sub = rows.filter((r) => r.t === t);
    const o = sub.reduce((s, r) => s + r.o, 0);
    const n = sub.reduce((s, r) => s + r.n, 0);
    const gp = sub.reduce((s, r) => s + r.gp, 0);
    const tr = document.createElement("tr");
    tr.innerHTML = `<td><strong>${t}</strong></td><td>${fmtNum(o)}</td><td>${fmtBaht(n)}</td><td>${fmtBaht(gp)}</td><td>${fmtBaht(o ? n / o : 0)}</td>`;
    tbody.appendChild(tr);
  });
}

function renderProductTable() {
  const q = document.getElementById("product-search").value.trim().toLowerCase();
  const catFilter = document.getElementById("f-category").value;
  const sortMode = document.getElementById("product-sort")?.value || "net_desc";
  const tbody = document.querySelector("#table-products tbody");
  tbody.innerHTML = "";
  const list = DATA.clean.products
    .filter((p) => (catFilter === "ALL" || p.category === catFilter))
    .filter((p) => !q || p.product_name.toLowerCase().includes(q) || p.product_id.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
    .sort((a, b) => {
      if (sortMode === "gm_desc") return (b.gm_pct ?? -1) - (a.gm_pct ?? -1);
      if (sortMode === "units_desc") return b.units - a.units;
      if (sortMode === "id_asc") return a.product_id.localeCompare(b.product_id);
      return b.net - a.net;
    });

  list.forEach((p) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td><code>${escapeHtml(p.product_id)}</code></td><td>${escapeHtml(p.product_name)}</td><td>${escapeHtml(p.category)}</td><td>${fmtNum(p.units)}</td><td>${fmtBaht(p.net)}</td><td>${p.gm_pct !== null ? p.gm_pct.toFixed(1) + "%" : "N/A"}</td>`;
    tbody.appendChild(tr);
  });
}

function exportFilteredCsv() {
  const rows = getFilteredRows();
  const header = ["month,branch_code,channel,discount_pct,member_tier,orders,units,gross_amount,net_amount,gross_profit"];
  const lines = rows.map((r) => `${r.m},${r.b},${r.ch},${r.d},${r.t},${r.o},${r.u},${r.g},${r.n},${r.gp}`);
  const blob = new Blob(["\uFEFF" + header.concat(lines).join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "nr_mart_filtered_summary.csv";
  a.click();
}

function renderStatsAndDistributions() {
  const st = DATA.clean.stats;
  if (!st) return;
  const tbody = document.querySelector("#table-desc-stats tbody");
  tbody.innerHTML = "";
  const rows = [
    { label: "ยอดสุทธิต่อบิล (order_net_amount, บาท)", s: st.order_net, unit: " บ." },
    { label: "จำนวนชิ้นต่อรายการ (item_qty, ชิ้น)", s: st.item_qty, unit: " ชิ้น" },
  ];
  rows.forEach(({ label, s, unit }) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escapeHtml(label)}</strong></td>
      <td>${fmtNum(s.n)}</td>
      <td>${fmtNum(s.mean, 2)} ± ${fmtNum(s.std, 2)}${unit}</td>
      <td>${fmtNum(s.median, 2)}${unit}</td>
      <td>${fmtNum(s.q1, 2)} – ${fmtNum(s.q3, 2)} (IQR ${fmtNum(s.iqr, 2)})</td>
      <td>${fmtNum(s.min, 0)} – ${fmtNum(s.max, 0)}</td>
      <td>${fmtNum(s.p95, 2)}${unit}</td>
      <td>${fmtNum(s.outliers_high)} (&gt; ${fmtNum(s.upper_fence, 1)})</td>
    `;
    tbody.appendChild(tr);
  });

  makeChart("chart-hist-net", {
    type: "bar",
    data: {
      labels: st.net_hist.labels,
      datasets: [{ label: "จำนวนบิล (Orders)", data: st.net_hist.counts, backgroundColor: "#10b981", borderRadius: 6 }],
    },
    options: { plugins: { legend: { display: false } }, scales: { x: { title: { display: true, text: "ช่วงยอดขายสุทธิต่อบิล (บาท)" } }, y: { title: { display: true, text: "จำนวนบิล" } } } },
  });

  makeChart("chart-hist-qty", {
    type: "bar",
    data: {
      labels: st.qty_hist.labels,
      datasets: [{ label: "จำนวนรายการ (Line Items)", data: st.qty_hist.counts, backgroundColor: "#0ea5e9", borderRadius: 6 }],
    },
    options: { plugins: { legend: { display: false } }, scales: { x: { title: { display: true, text: "จำนวนชิ้นต่อรายการ" } }, y: { title: { display: true, text: "จำนวนรายการ" } } } },
  });
}

function renderGenderAgeTable() {
  const ga = DATA.clean.gender_age;
  if (!ga) return;
  const tbody = document.querySelector("#table-gender-age tbody");
  tbody.innerHTML = "";
  ga.forEach((r) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${escapeHtml(r.gender)}</td><td>${escapeHtml(r.age_group)}</td><td>${fmtNum(r.active)} / ${fmtNum(r.total)}</td><td>${fmtNum(r.orders)}</td><td>${fmtBaht(r.net)}</td><td>${fmtBaht(r.avg_per_active)}</td>`;
    tbody.appendChild(tr);
  });
}

function renderDirtyDashboard() {
  const raw = DATA.raw;
  document.getElementById("raw-orders").textContent = `${fmtNum(raw.counts.orders)} บิล`;
  document.getElementById("raw-items").textContent = `${fmtNum(raw.counts.order_items)} รายการ`;
  document.getElementById("raw-naive-gross").textContent = fmtBaht(raw.counts.naive_gross);

  const d4Wrap = document.getElementById("dirty-4d-cards");
  d4Wrap.innerHTML = "";
  raw.quality_4d.forEach((dim) => {
    const div = document.createElement("div");
    div.className = `d4-card sev-${dim.severity}`;
    const itemsHtml = dim.issues.map((it) => `<li><strong>${it.table} (${it.field}):</strong> ${fmtNum(it.count)} — ${it.note}</li>`).join("");
    div.innerHTML = `<div class="d4-head"><strong>${dim.dimension}</strong><span class="d4-badge">ความรุนแรง: ${dim.severity}</span></div><ul class="d4-list">${itemsHtml}</ul>`;
    d4Wrap.appendChild(div);
  });

  const baBody = document.querySelector("#table-before-after tbody");
  baBody.innerHTML = "";
  raw.before_after.forEach((r) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td><code>${r.table}</code></td><td>${fmtNum(r.before)}</td><td>${fmtNum(r.after)}</td><td class="dirty-danger">-${fmtNum(r.removed)}</td><td>${r.action}</td>`;
    baBody.appendChild(tr);
  });

  makeChart("chart-dirty-branches", {
    type: "bar",
    data: {
      labels: raw.raw_branch_distortion.map((x) => x.branch_code),
      datasets: [{
        label: "ยอดขายดิบที่ปนสาขา B06 & b01–b05 (฿)",
        data: raw.raw_branch_distortion.map((x) => x.net),
        backgroundColor: raw.raw_branch_distortion.map((x) => (x.branch_code === "B06" || x.branch_code !== x.branch_code.toUpperCase() ? "#ef4444" : "#d97706")),
        borderRadius: 5,
      }],
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: "#e7e0d3" } } },
      scales: {
        x: { ticks: { color: "#d6c7b2" }, grid: { color: "#332b20" } },
        y: { ticks: { color: "#d6c7b2" }, grid: { color: "#332b20" } },
      },
    },
  });

  const sel = document.getElementById("dirty-anomaly-select");
  Object.keys(raw.anomalies).forEach((k) => {
    const opt = document.createElement("option");
    opt.value = k;
    opt.textContent = k;
    sel.appendChild(opt);
  });
  sel.addEventListener("change", renderDirtySamples);
  renderDirtySamples();
}

function renderDirtySamples() {
  const key = document.getElementById("dirty-anomaly-select").value;
  const samples = DATA.raw.anomalies[key] || [];
  const thead = document.getElementById("dirty-samples-head");
  const tbody = document.getElementById("dirty-samples-body");
  if (!samples.length) {
    thead.innerHTML = "";
    tbody.innerHTML = "<tr><td>ไม่มีตัวอย่าง</td></tr>";
    return;
  }
  const cols = Object.keys(samples[0]);
  thead.innerHTML = `<tr>${cols.map((c) => `<th>${escapeHtml(c)}</th>`).join("")}</tr>`;
  tbody.innerHTML = samples.map((row) => `<tr>${cols.map((c) => `<td><code>${escapeHtml(row[c])}</code></td>`).join("")}</tr>`).join("");
}

const GUIDE_STEPS = [
  {
    tab: "1. บัญชีทดสอบ & เข้าสู่ระบบ",
    speech: "สวัสดีครับ! ผมคือ <strong>MyNRT Smart PR</strong> เริ่มต้นใช้งานง่ายๆ ด้วยบัญชีทดสอบสำหรับกรรมการ หรือกดข้ามเข้าดูแดชบอร์ดได้ทันทีเลยครับ!",
    title: "1. บัญชีทดสอบและการเข้าสู่ระบบ (Demo Login)",
    items: [
      "<strong>URL ระบบ:</strong> <code>https://nrtproject.vercel.app</code> (ตัดยอดข้อมูลถึง 31 ธ.ค. 2024)",
      "<strong>บัญชีทดสอบ (Email):</strong> <code>demo@nrmart.co.th</code>",
      "<strong>รหัสผ่าน (PIN):</strong> <code>nrmart2024</code>",
      "เมื่อเปิดเว็บครั้งแรก สามารถกดปุ่ม <strong>เข้าสู่ระบบ (1-Click Demo)</strong> ได้ทันที หรือกด <strong>ข้ามเข้าดูแดชบอร์ดทันที</strong> เพื่อเข้าสู่โหมดผู้เยี่ยมชม",
    ],
    actions: `<button class="btn btn-sm btn-primary" data-action="go-clean">✨ ไปหน้าที่ 1 (Clean)</button>`,
  },
  {
    tab: "2. หน้าที่ 1: ข้อมูลคลีนแล้ว",
    speech: "หน้าที่ 1 ใช้โทนสีสว่างสดใสสะอาดตา แสดงข้อมูลที่ผ่านการคลีน 100% พร้อม KPI และกราฟตอบคำถามผู้บริหารทั้ง 5 ข้อครับ!",
    title: "2. หน้าที่ 1: แดชบอร์ดข้อมูลคลีนแล้ว (Clean Dashboard)",
    items: [
      "<strong>4 KPI หลักด้านบน:</strong> ยอดขายสุทธิ (<code>2,317,441.95 ฿</code>), กำไรขั้นต้น (<code>726,557.25 ฿</code> / GM <code>31.93%</code>), จำนวนบิลสมบูรณ์ (<code>6,890 บิล</code>), และยอดซื้อเฉลี่ยต่อบิล (AOV <code>336.35 ฿</code>)",
      "<strong>กราฟที่ 1 (สาขา):</strong> เปรียบเทียบยอดขายและกำไรของ <code>B01–B05</code> เห็นชัดว่า <strong>B04 นครราชสีมา</strong> เด่นสุด ส่วน <strong>B03 ประโคนชัย</strong> กำไรต่ำผิดปกติ",
      "<strong>กราฟที่ 2 (ฤดูกาล):</strong> ดูยอดขายและกำไรรายเดือน ม.ค.–ธ.ค. 2024 (พีกใน ม.ค., เม.ย.–พ.ค. และ ธ.ค.)",
      "<strong>กราฟที่ 3 (ส่วนลด) & กราฟที่ 4 (ช่องทาง):</strong> แสดงผลลัพธ์ส่วนลด 0–20% และสัดส่วนช่องทาง หน้าร้าน / LINE / Online รายไตรมาส",
    ],
    actions: `<button class="btn btn-sm btn-primary" data-action="go-clean">✨ เปิดดูหน้าที่ 1</button>`,
  },
  {
    tab: "3. หน้าที่ 2: ข้อมูลดิบยังไม่คลีน",
    speech: "อยากเห็นว่าข้อมูลดิบก่อนคลีนสกปรกแค่ไหน? กดสลับไปหน้าที่ 2 โทนมืดหม่นได้เลยครับ มีตัวอย่างแถวที่เสียจริงให้ส่องด้วย!",
    title: "3. หน้าที่ 2: ห้องตรวจสอบข้อมูลดิบ (Unclean Data Audit)",
    items: [
      "<strong>ธีมสีมืดหม่นเตือนภัย:</strong> ออกแบบให้ต่างจากหน้าแรกชัดเจน เพื่อสื่อว่าข้อมูลดิบยังปนเปื้อนและห้ามใช้ตัดสินใจ",
      "<strong>ผลตรวจคุณภาพข้อมูล 4 มิติ:</strong> สรุปจำนวนปัญหาใน <em>Completeness, Accuracy, Consistency, Timeliness</em>",
      "<strong>ตาราง Before vs. After:</strong> แสดงจำนวนแถวก่อน–หลังคลีนของทุกตาราง และกราฟสาขาบิดเบือนที่มี <code>B06</code> &amp; <code>b01–b05</code>",
      "<strong>Dirty Data Inspector:</strong> เลือกดูตัวอย่างแถวที่เสียจริง เช่น ปี พ.ศ. <code>2567/2568</code>, ส่วนลดทศนิยม <code>0.05–0.20</code>, <code>qty &lt; 0</code> และราคาติด <code>฿</code>",
    ],
    actions: `<button class="btn btn-sm btn-outline" data-action="go-dirty">☣️ เปิดดูหน้าที่ 2 (Unclean)</button>`,
  },
  {
    tab: "4. ตัวกรอง, ค้นหา & Export",
    speech: "ในหน้าที่ 1 คุณสามารถกรองข้อมูลได้พร้อมกันถึง 6 มิติ ค้นหาสินค้าที่ต้องการ และกด Export CSV ออกไปใช้งานต่อได้ทันทีครับ!",
    title: "4. การใช้ตัวกรอง 6 มิติ, ค้นหา และส่งออก CSV",
    items: [
      "<strong>ตัวกรอง 6 มิติ:</strong> เลือกกรองตาม <em>สาขา, ไตรมาส/เดือน, ช่องทางขาย, หมวดสินค้า, ระดับส่วนลด, ระดับสมาชิก</em> โดย KPI และกราฟทั้ง 4 จะอัปเดตทันที",
      "<strong>ค้นหาสินค้าแบบ Real-time:</strong> พิมพ์ชื่อสินค้า รหัส (เช่น <code>P0018</code>) หรือหมวดในช่องค้นหาด้านขวาล่างของหน้าที่ 1",
      "<strong>Export CSV:</strong> กดปุ่ม <code>⬇️ Export CSV (ตามตัวกรอง)</code> เพื่อดาวน์โหลดไฟล์ตารางสรุปที่รองรับภาษาไทย (UTF-8 BOM) เปิดใน Excel ได้เลย",
    ],
    actions: `<button class="btn btn-sm btn-primary" data-action="go-clean">🔎 ลองใช้ตัวกรองในหน้า 1</button>`,
  },
  {
    tab: "5. ทดสอบ Loading / Empty / Error",
    speech: "เพื่อพิสูจน์ว่าเว็บผ่านเกณฑ์โจทย์ข้อ 3 ครบทุกสถานะ กดปุ่มทดสอบ Loading, Empty หรือ Error จากตรงนี้ได้เลยครับ!",
    title: "5. การทดสอบสถานะระบบ (Loading / Empty / Error States)",
    items: [
      "<strong>Loading State:</strong> กดปุ่ม <code>⏳ Loading</code> เพื่อดูแอนิเมชันกำลังโหลดข้อมูล",
      "<strong>Empty State:</strong> ระบบจะแสดงหน้า <em>ไม่พบข้อมูลที่ตรงกับเงื่อนไข</em> อัตโนมัติเมื่อเลือกตัวกรองที่ไม่มีรายการ (เช่น เลือกเงื่อนไขที่ขัดแย้งกัน) พร้อมปุ่มล้างตัวกรอง",
      "<strong>Error State:</strong> กดปุ่ม <code>⚠️ Error</code> เพื่อจำลองสถานะข้อผิดพลาด พร้อมปุ่ม <code>ลองใหม่อีกครั้ง</code> (และรองรับ Error จริงหากเน็ตหลุด)",
    ],
    actions: `
      <button class="btn btn-sm btn-outline" data-action="sim-loading">⏳ ทดสอบ Loading</button>
      <button class="btn btn-sm btn-outline" data-action="sim-error">⚠️ ทดสอบ Error</button>
    `,
  },
  {
    tab: "6. สรุป Insight ผู้บริหาร 5 ข้อ",
    speech: "และนี่คือคำตอบสำคัญ 5 ข้อสำหรับผู้บริหาร NR Mart ที่ได้จากการวิเคราะห์ข้อมูลปี 2024 ครับ!",
    title: "6. สรุปคำตอบผู้บริหารทั้ง 5 ข้อ (Executive Insights)",
    items: [
      "<strong>1. สาขา:</strong> <strong>B04 นครราชสีมา</strong> ดีที่สุด (ยอด <code>667,594 บ.</code>, GM <code>37.68%</code>) | <strong>B03 ประโคนชัย</strong> ควรปรับปรุงเร่งด่วน (GM เหลือ <code>20.14%</code> เพราะลดราคา 81.7% ของบิล)",
      "<strong>2. ฤดูกาล:</strong> พีกใน <strong>ม.ค.</strong> (ของใช้ในบ้าน), <strong>ธ.ค.</strong> (796 บิล), <strong>เม.ย.–พ.ค.</strong> (เครื่องปรุงรส/เครื่องดื่ม) และ <strong>ก.ค.</strong> GM พีกถึง <code>49.38%</code> จากของใช้ส่วนตัว",
      "<strong>3. ส่วนลด:</strong> ส่วนลด <strong>5%</strong> คุ้มค่าสุด (AOV <code>402.97 บ.</code>, GM <code>38.16%</code>) ส่วนลด 15%–20% ไม่คุ้ม (GM ร่วงเหลือ <code>10.44%–15.73%</code>)",
      "<strong>4. ช่องทางขาย:</strong> หน้าร้านลดลงจาก <code>80.2%</code> (Q1) → <code>64.1%</code> (Q4) ขณะที่ <strong>LINE โตกว่า 3 เท่า</strong> จาก <code>7.2%</code> → <code>23.6%</code>",
      "<strong>5. กลุ่มลูกค้า:</strong> รักษาฐาน <strong>Gold</strong> (AOV <code>591.30 บ.</code>) และดึงกลุ่ม <strong>ไม่ใช่สมาชิก</strong> (<code>34.7%</code> ของบิล) เข้าสู่ระบบสมาชิก",
    ],
    actions: `<button class="btn btn-sm btn-primary" data-action="go-clean">📊 ดูกราฟจริงในหน้าที่ 1</button>`,
  },
];

let guideIndex = 0;

function initGuidePage() {
  const topicsEl = document.getElementById("guide-topics");
  topicsEl.innerHTML = "";
  GUIDE_STEPS.forEach((step, idx) => {
    const btn = document.createElement("button");
    btn.className = "topic-btn";
    btn.textContent = step.tab;
    btn.addEventListener("click", () => renderGuideStep(idx));
    topicsEl.appendChild(btn);
  });

  document.getElementById("btn-guide-prev").addEventListener("click", () => {
    renderGuideStep((guideIndex - 1 + GUIDE_STEPS.length) % GUIDE_STEPS.length);
  });
  document.getElementById("btn-guide-next").addEventListener("click", () => {
    renderGuideStep((guideIndex + 1) % GUIDE_STEPS.length);
  });

  document.getElementById("guide-detail").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const act = btn.dataset.action;
    if (act === "go-clean") switchPage("clean");
    else if (act === "go-dirty") switchPage("dirty");
    else if (act === "sim-loading") document.getElementById("btn-sim-loading").click();
    else if (act === "sim-error") document.getElementById("btn-sim-error").click();
  });

  renderGuideStep(0);
}

function renderGuideStep(idx) {
  guideIndex = idx;
  const step = GUIDE_STEPS[idx];
  document.getElementById("mascot-speech").innerHTML = step.speech;
  document.getElementById("guide-step-indicator").textContent = `${idx + 1} / ${GUIDE_STEPS.length}`;

  document.querySelectorAll(".topic-btn").forEach((b, i) => {
    b.classList.toggle("active", i === idx);
  });

  document.getElementById("guide-detail").innerHTML = `
    <h2>${step.title}</h2>
    <ul>${step.items.map((it) => `<li>${it}</li>`).join("")}</ul>
    <div class="guide-actions">${step.actions}</div>
  `;
}

const PRESENTER_SCRIPTS = {
  clean: [
    "<strong>ผู้นำเสนอ (1):</strong> หน้านี้แสดงข้อมูลที่คลีนสมบูรณ์ 6,890 บิล ยอดสุทธิ 2.317 ล้านบาท (GM 31.93%) พร้อมตัวกรอง 6 มิติและคำอธิบาย What→So What→Now What ใต้ทุกกราฟครับ",
    "<strong>ผู้นำเสนอ (2):</strong> จุดสำคัญที่พบคือสาขา B04 นครราชสีมากำไรสูงสุด (37.68%) แต่ B03 ประโคนชัยกำไรต่ำ (20.14%) เพราะลดราคา 81.7% และช่องทาง LINE โตกว่า 3 เท่าใน Q4 ค่ะ",
    "<strong>น้อง MyNRT:</strong> ลองกดตัวกรองด้านบนหรือดูส่วนสถิติเชิงพรรณนา & Data Dictionary ด้านล่างได้เลยครับ ระบบประมวลผลเร็วระดับมิลลิวินาที!",
  ],
  dirty: [
    "<strong>ผู้นำเสนอ (1):</strong> หน้านี้จำลองสภาพข้อมูลดิบจาก POS เก่า 3 ระบบก่อนคลีน จะเห็นบิลซ้ำ 68 คู่, ปี พ.ศ. 2567/2568 และสาขาผี B06 ที่ทำให้ตัวเลขบิดเบือนครับ",
    "<strong>ผู้นำเสนอ (2):</strong> เราตรวจสอบครบ 4 มิติ (Completeness, Accuracy, Consistency, Timeliness) และแก้ไขทศนิยมส่วนลด 0.05–0.20 รวมถึงล้างสัญลักษณ์ ฿ ออกทั้งหมดค่ะ",
    "<strong>น้อง MyNRT:</strong> กดเลือกดูตัวอย่างแถวที่เสียจริงได้ในตาราง Dirty Data Inspector ด้านล่างเลยครับผม!",
  ],
  guide: [
    "<strong>ผู้นำเสนอ (1):</strong> หน้าคู่มือนี้สรุปการใช้งานทุกขั้นตอนสำหรับคณะกรรมการ ตั้งแต่บัญชีทดสอบไปจนถึง 5 Insight หลักครับ",
    "<strong>ผู้นำเสนอ (2):</strong> คณะกรรมการสามารถกดปุ่มทดสอบ Loading / Error หรือคลิกหัวข้อทั้ง 6 เพื่อดูรายละเอียดแต่ละส่วนได้ทันทีค่ะ",
    "<strong>น้อง MyNRT:</strong> ผมและพี่ๆ ทั้งสองคนพร้อมช่วยอธิบายทุกหน้าเลยครับ กดหัวข้อด้านบนเพื่อเปลี่ยนคำอธิบายได้เลย!",
  ],
};

let activeSpeaker = 0;

function initPresenterWidget() {
  const widget = document.getElementById("presenter-widget");
  const toggleBtn = document.getElementById("btn-toggle-widget");
  if (!widget || !toggleBtn) return;

  toggleBtn.addEventListener("click", () => {
    widget.classList.toggle("collapsed");
    toggleBtn.textContent = widget.classList.contains("collapsed") ? "▴" : "▾";
  });

  document.querySelectorAll(".pw-avatar-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeSpeaker = Number(btn.dataset.speaker || 0);
      document.querySelectorAll(".pw-avatar-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      updatePresenterWidget();
    });
  });

  updatePresenterWidget();
}

function updatePresenterWidget() {
  const el = document.getElementById("widget-speech");
  if (!el) return;
  const scripts = PRESENTER_SCRIPTS[currentPage] || PRESENTER_SCRIPTS.clean;
  el.innerHTML = scripts[activeSpeaker] || scripts[0];
}

document.addEventListener("DOMContentLoaded", init);
