let DATA = null;
let currentPage = "clean";
const charts = {};

const fmtNum = (n, dec = 0) =>
  Number(n || 0).toLocaleString("th-TH", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const fmtBaht = (n) => `${fmtNum(n, 2)} ฿`;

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
  charts[id] = new Chart(ctx, config);
}

let filtersInitialized = false;

function showErrorState(title, desc) {
  document.getElementById("error-title").textContent = title;
  document.getElementById("error-desc").textContent = desc;
  document.getElementById("state-loading").classList.add("hidden");
  document.getElementById("page-clean").classList.add("hidden");
  document.getElementById("page-dirty").classList.add("hidden");
  document.getElementById("state-error").classList.remove("hidden");
}

async function loadData() {
  const loader = document.getElementById("state-loading");
  document.getElementById("state-error").classList.add("hidden");
  loader.classList.remove("hidden");
  try {
    const res = await fetch("./assets/dashboard_data.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status} (${res.statusText || "Fetch failed"})`);
    DATA = await res.json();
    if (!filtersInitialized) {
      populateFilterOptions();
      filtersInitialized = true;
    }
    renderCleanDashboard();
    renderDirtyDashboard();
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
  const guideModal = document.getElementById("guide-modal");

  document.getElementById("login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const pin = document.getElementById("login-pin").value.trim();
    if (email === "demo@nrmart.co.th" && pin === "nrmart2024") {
      loginModal.classList.add("hidden");
    } else {
      document.getElementById("login-error").classList.remove("hidden");
    }
  });

  document.getElementById("skip-login-btn").addEventListener("click", () => {
    document.getElementById("user-badge").textContent = "โหมดผู้เยี่ยมชม (Guest)";
    loginModal.classList.add("hidden");
  });

  document.getElementById("btn-open-guide").addEventListener("click", () => guideModal.classList.remove("hidden"));
  document.getElementById("close-guide-btn").addEventListener("click", () => guideModal.classList.add("hidden"));

  document.getElementById("tab-clean").addEventListener("click", () => switchPage("clean"));
  document.getElementById("tab-dirty").addEventListener("click", () => switchPage("dirty"));

  document.getElementById("btn-sim-loading").addEventListener("click", () => {
    const loader = document.getElementById("state-loading");
    const view = document.getElementById(currentPage === "clean" ? "page-clean" : "page-dirty");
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

  if (page === "clean") {
    document.body.className = "theme-clean";
    document.getElementById("page-clean").classList.remove("hidden");
    document.getElementById("page-dirty").classList.add("hidden");
    document.getElementById("tab-clean").classList.add("active");
    document.getElementById("tab-dirty").classList.remove("active");
  } else {
    document.body.className = "theme-dirty";
    document.getElementById("page-dirty").classList.remove("hidden");
    document.getElementById("page-clean").classList.add("hidden");
    document.getElementById("tab-dirty").classList.add("active");
    document.getElementById("tab-clean").classList.remove("active");
  }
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
  document.getElementById("btn-export-csv").addEventListener("click", exportFilteredCsv);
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
  const tbody = document.querySelector("#table-products tbody");
  tbody.innerHTML = "";
  const list = DATA.clean.products
    .filter((p) => (catFilter === "ALL" || p.category === catFilter))
    .filter((p) => !q || p.product_name.toLowerCase().includes(q) || p.product_id.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
    .sort((a, b) => b.net - a.net);

  list.forEach((p) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td><code>${p.product_id}</code></td><td>${p.product_name}</td><td>${p.category}</td><td>${fmtNum(p.units)}</td><td>${fmtBaht(p.net)}</td><td>${p.gm_pct !== null ? p.gm_pct.toFixed(1) + "%" : "N/A"}</td>`;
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
  thead.innerHTML = `<tr>${cols.map((c) => `<th>${c}</th>`).join("")}</tr>`;
  tbody.innerHTML = samples.map((row) => `<tr>${cols.map((c) => `<td><code>${row[c] ?? ""}</code></td>`).join("")}</tr>`).join("");
}

document.addEventListener("DOMContentLoaded", init);
