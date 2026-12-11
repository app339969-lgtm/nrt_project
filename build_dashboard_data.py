"""Generate compact JSON data for the NR Mart 2-page (Clean vs Unclean) dashboard."""

import csv
import json
import math
import os
from collections import Counter, defaultdict

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(BASE_DIR, "NR_Mart_student", "NR_Mart_student", "data")
CLEAN_DIR = os.path.join(BASE_DIR, "NR_Mart_student", "NR_Mart_student", "data_cleaned")
OUT_PATH = os.path.join(BASE_DIR, "assets", "dashboard_data.json")


def load_csv(directory, filename):
    path = os.path.join(directory, filename)
    with open(path, "r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def build_clean_data():
    branches = {r["branch_code"]: r for r in load_csv(CLEAN_DIR, "branches.csv")}
    products = {r["product_id"]: r for r in load_csv(CLEAN_DIR, "products.csv")}
    customers = {r["customer_id"]: r for r in load_csv(CLEAN_DIR, "customers.csv")}
    orders = {r["order_id"]: r for r in load_csv(CLEAN_DIR, "orders.csv")}
    oitems = load_csv(CLEAN_DIR, "order_items.csv")

    # Order-level aggregation (for exact order counts when category == ALL)
    order_stats = defaultdict(lambda: {"units": 0, "gross": 0.0, "net": 0.0, "cogs": 0.0, "gp": 0.0, "costed_net": 0.0})
    cat_cube = defaultdict(lambda: {"orders": set(), "units": 0, "gross": 0.0, "net": 0.0, "cogs": 0.0, "gp": 0.0, "costed_net": 0.0})
    prod_stats = defaultdict(lambda: {"orders": set(), "units": 0, "net": 0.0, "gp": 0.0, "costed_net": 0.0})

    for it in oitems:
        oid = it["order_id"]
        pid = it["product_id"]
        o = orders[oid]
        p = products[pid]
        qty = int(it["qty"])
        gross = float(it["gross_amount"])
        net = float(it["net_amount"])
        cogs = float(it["cogs"]) if it["cogs"] else None
        gp = float(it["gross_profit"]) if it["gross_profit"] else None

        os_rec = order_stats[oid]
        os_rec["units"] += qty
        os_rec["gross"] += gross
        os_rec["net"] += net
        if gp is not None:
            os_rec["cogs"] += cogs
            os_rec["gp"] += gp
            os_rec["costed_net"] += net

        tier = customers[o["customer_id"]]["member_tier"] if o["customer_id"] in customers else "Non-Member"
        month = o["order_datetime"][:7]
        disc = str(int(float(o["discount_pct"]))) + "%"
        ckey = (month, o["branch_code"], o["channel"], disc, tier, p["category"])
        c_rec = cat_cube[ckey]
        c_rec["orders"].add(oid)
        c_rec["units"] += qty
        c_rec["gross"] += gross
        c_rec["net"] += net
        if gp is not None:
            c_rec["cogs"] += cogs
            c_rec["gp"] += gp
            c_rec["costed_net"] += net

        p_rec = prod_stats[pid]
        p_rec["orders"].add(oid)
        p_rec["units"] += qty
        p_rec["net"] += net
        if gp is not None:
            p_rec["gp"] += gp
            p_rec["costed_net"] += net

    order_cube = defaultdict(lambda: {"orders": 0, "units": 0, "gross": 0.0, "net": 0.0, "cogs": 0.0, "gp": 0.0, "costed_net": 0.0})
    for oid, os_rec in order_stats.items():
        o = orders[oid]
        tier = customers[o["customer_id"]]["member_tier"] if o["customer_id"] in customers else "Non-Member"
        month = o["order_datetime"][:7]
        disc = str(int(float(o["discount_pct"]))) + "%"
        okey = (month, o["branch_code"], o["channel"], disc, tier)
        oc = order_cube[okey]
        oc["orders"] += 1
        oc["units"] += os_rec["units"]
        oc["gross"] += os_rec["gross"]
        oc["net"] += os_rec["net"]
        oc["cogs"] += os_rec["cogs"]
        oc["gp"] += os_rec["gp"]
        oc["costed_net"] += os_rec["costed_net"]

    order_cube_list = [
        {
            "m": k[0], "b": k[1], "ch": k[2], "d": k[3], "t": k[4],
            "o": v["orders"], "u": v["units"],
            "g": round(v["gross"], 2), "n": round(v["net"], 2),
            "c": round(v["cogs"], 2), "gp": round(v["gp"], 2), "cn": round(v["costed_net"], 2),
        }
        for k, v in sorted(order_cube.items())
    ]

    cat_cube_list = [
        {
            "m": k[0], "b": k[1], "ch": k[2], "d": k[3], "t": k[4], "cat": k[5],
            "o": len(v["orders"]), "u": v["units"],
            "g": round(v["gross"], 2), "n": round(v["net"], 2),
            "c": round(v["cogs"], 2), "gp": round(v["gp"], 2), "cn": round(v["costed_net"], 2),
        }
        for k, v in sorted(cat_cube.items())
    ]

    products_list = []
    for pid, p in sorted(products.items()):
        ps = prod_stats[pid]
        gm = round(ps["gp"] / ps["costed_net"] * 100, 2) if ps["costed_net"] > 0 else None
        products_list.append({
            "product_id": pid,
            "product_name": p["product_name"],
            "category": p["category"],
            "size": p["size"],
            "list_price": float(p["list_price"]),
            "cost_price": float(p["cost_price"]) if p["cost_price"] else None,
            "orders": len(ps["orders"]),
            "units": ps["units"],
            "net": round(ps["net"], 2),
            "gp": round(ps["gp"], 2) if p["cost_price"] else None,
            "gm_pct": gm,
        })

    # Customer age & province summaries
    def age_group(age_str):
        if not age_str:
            return "ไม่ระบุ/ผิดปกติ"
        a = int(age_str)
        if a < 25: return "<25 ปี"
        if a < 35: return "25-34 ปี"
        if a < 45: return "35-44 ปี"
        if a < 55: return "45-54 ปี"
        return "55+ ปี"

    cust_spend = defaultdict(lambda: {"orders": 0, "net": 0.0})
    for oid, os_rec in order_stats.items():
        cid = orders[oid]["customer_id"]
        if cid:
            cust_spend[cid]["orders"] += 1
            cust_spend[cid]["net"] += os_rec["net"]

    age_summary = defaultdict(lambda: {"total": 0, "active": 0, "orders": 0, "net": 0.0})
    prov_summary = defaultdict(lambda: {"total": 0, "active": 0, "orders": 0, "net": 0.0})
    for cid, c in customers.items():
        ag = age_group(c["age_2024"])
        pv = c["province"]
        sp = cust_spend.get(cid)
        age_summary[ag]["total"] += 1
        prov_summary[pv]["total"] += 1
        if sp:
            age_summary[ag]["active"] += 1
            age_summary[ag]["orders"] += sp["orders"]
            age_summary[ag]["net"] += sp["net"]
            prov_summary[pv]["active"] += 1
            prov_summary[pv]["orders"] += sp["orders"]
            prov_summary[pv]["net"] += sp["net"]

    # Descriptive statistics & Histograms (Rubric 3.5.2.1 & 3.5.3.1.3)
    def calc_stats(vals):
        s = sorted(vals)
        n = len(s)
        mean = sum(s) / n
        var = sum((x - mean) ** 2 for x in s) / n
        std = math.sqrt(var)
        def pct(p):
            idx = p * (n - 1)
            lo = int(math.floor(idx))
            hi = int(math.ceil(idx))
            return s[lo] + (s[hi] - s[lo]) * (idx - lo)
        q1, med, q3, p95 = pct(0.25), pct(0.50), pct(0.75), pct(0.95)
        iqr = q3 - q1
        upper_fence = q3 + 1.5 * iqr
        outliers = sum(1 for x in s if x > upper_fence)
        return {
            "n": n, "mean": round(mean, 2), "median": round(med, 2), "std": round(std, 2),
            "q1": round(q1, 2), "q3": round(q3, 2), "iqr": round(iqr, 2),
            "min": round(s[0], 2), "max": round(s[-1], 2), "p95": round(p95, 2),
            "upper_fence": round(upper_fence, 2), "outliers_high": outliers,
        }

    order_nets = [rec["net"] for rec in order_stats.values()]
    item_qtys = [int(it["qty"]) for it in oitems]

    net_bins = [(0, 100), (100, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 999999)]
    net_hist_labels = ["0–100", "101–250", "251–500", "501–1,000", "1,001–2,000", ">2,000"]
    net_hist_counts = [
        sum(1 for x in order_nets if (lo <= x <= hi if i == 0 else lo < x <= hi))
        for i, (lo, hi) in enumerate(net_bins)
    ]

    qty_counter = Counter(item_qtys)
    qty_hist_labels = ["1 ชิ้น", "2 ชิ้น", "3 ชิ้น", "4 ชิ้น", "5 ชิ้น", "6+ ชิ้น"]
    qty_hist_counts = [
        qty_counter[1], qty_counter[2], qty_counter[3], qty_counter[4], qty_counter[5],
        sum(v for k, v in qty_counter.items() if k >= 6),
    ]

    # Gender x Age Group Interaction (Rubric 3.5.2.2.4)
    ga_map = defaultdict(lambda: {"total": 0, "active": 0, "orders": 0, "net": 0.0})
    for cid, c in customers.items():
        ag = age_group(c["age_2024"])
        g = c["gender"]
        if g not in ("หญิง", "ชาย") or ag == "ไม่ระบุ/ผิดปกติ":
            continue
        ga_key = (g, ag)
        ga_map[ga_key]["total"] += 1
        sp = cust_spend.get(cid)
        if sp:
            ga_map[ga_key]["active"] += 1
            ga_map[ga_key]["orders"] += sp["orders"]
            ga_map[ga_key]["net"] += sp["net"]

    age_order = ["<25 ปี", "25-34 ปี", "35-44 ปี", "45-54 ปี", "55+ ปี"]
    gender_age = []
    for g in ("หญิง", "ชาย"):
        for ag in age_order:
            rec = ga_map[(g, ag)]
            gender_age.append({
                "gender": g, "age_group": ag,
                "total": rec["total"], "active": rec["active"],
                "orders": rec["orders"], "net": round(rec["net"], 2),
                "avg_per_active": round(rec["net"] / rec["active"], 2) if rec["active"] else 0.0,
            })

    return {
        "branches": list(branches.values()),
        "order_cube": order_cube_list,
        "cat_cube": cat_cube_list,
        "products": products_list,
        "age_summary": [{"group": k, **v, "net": round(v["net"], 2)} for k, v in age_summary.items()],
        "province_summary": [{"province": k, **v, "net": round(v["net"], 2)} for k, v in sorted(prov_summary.items(), key=lambda x: -x[1]["net"])],
        "stats": {
            "order_net": calc_stats(order_nets),
            "item_qty": calc_stats(item_qtys),
            "net_hist": {"labels": net_hist_labels, "counts": net_hist_counts},
            "qty_hist": {"labels": qty_hist_labels, "counts": qty_hist_counts},
        },
        "gender_age": gender_age,
    }


def build_raw_data():
    branches = load_csv(RAW_DIR, "branches.csv")
    customers = load_csv(RAW_DIR, "customers.csv")
    products = load_csv(RAW_DIR, "products.csv")
    orders = load_csv(RAW_DIR, "orders.csv")
    oitems = load_csv(RAW_DIR, "order_items.csv")

    # Sample dirty rows
    be_orders = [o for o in orders if "/2567" in o["order_datetime"] or "/2568" in o["order_datetime"]][:8]
    dec_disc_orders = [o for o in orders if o["discount_pct"].strip() in ("0.05", "0.1", "0.15", "0.2")][:8]
    b06_orders = [o for o in orders if o["branch_code"].strip().upper() == "B06"][:8]
    neg_qty_items = [r for r in oitems if float(r["qty"]) <= 0][:8]
    baht_price_items = [r for r in oitems if "฿" in r["unit_price"]][:8]
    missing_price_items = [r for r in oitems if not r["unit_price"].strip()][:8]

    oid_counts = Counter(o["order_id"].strip() for o in orders)
    dup_oids = {k for k, v in oid_counts.items() if v > 1}
    dup_orders = [o for o in orders if o["order_id"].strip() in dup_oids][:8]

    bad_custs = [
        c for c in customers
        if c["birth_date"].startswith("1900") or any(y in c["birth_date"] for y in ("2026", "2027", "2028", "2029", "2030", "2031"))
    ][:8]

    # Distorted raw branch totals (naive sum without cleaning)
    ord_map = {o["order_id"].strip(): o for o in orders}
    raw_branch_net = Counter()
    raw_gross_naive = 0.0
    for r in oitems:
        oid = r["order_id"].strip()
        o = ord_map.get(oid, {})
        bcode = o.get("branch_code", "UNKNOWN").strip()
        ps = r["unit_price"].strip().replace("฿", "").replace(",", "").replace("บาท", "").strip()
        up = float(ps) if ps else 0.0
        qty = float(r["qty"])
        disc = float(o.get("discount_pct", 0) or 0)
        val = qty * up * (1.0 - disc / 100.0)
        raw_branch_net[bcode] += val
        raw_gross_naive += qty * up

    return {
        "counts": {
            "branches": len(branches),
            "products": len(products),
            "customers": len(customers),
            "orders": len(orders),
            "order_items": len(oitems),
            "naive_gross": round(raw_gross_naive, 2),
        },
        "quality_4d": [
            {
                "dimension": "Completeness (ความครบถ้วน)",
                "severity": "สูง",
                "issues": [
                    {"table": "orders.csv", "field": "customer_id", "count": 2384, "note": "ค่าว่าง 34.11% (ลูกค้าไม่เป็นสมาชิก)"},
                    {"table": "orders.csv", "field": "channel", "count": 210, "note": "ไม่ระบุช่องทางขาย (3.00%)"},
                    {"table": "order_items.csv", "field": "unit_price", "count": 422, "note": "ราคาต่อหน่วยว่าง (2.00%)"},
                    {"table": "customers.csv", "field": "gender", "count": 90, "note": "ไม่ระบุเพศ (5.92%)"},
                    {"table": "products.csv", "field": "cost_price", "count": 2, "note": "P0018 & P0023 ไม่มีต้นทุน (กระทบ 715 รายการ)"},
                ],
            },
            {
                "dimension": "Accuracy (ความถูกต้อง)",
                "severity": "วิกฤต",
                "issues": [
                    {"table": "orders.csv", "field": "discount_pct", "count": 100, "note": "เก็บเป็นทศนิยม 0.05–0.20 แทน 5–20%"},
                    {"table": "order_items.csv", "field": "unit_price", "count": 1123, "note": "ติดสัญลักษณ์ ฿ ทำให้คำนวณตัวเลขตรงๆ ไม่ได้"},
                    {"table": "order_items.csv", "field": "qty", "count": 30, "note": "จำนวนติดลบ (qty < 0)"},
                    {"table": "customers.csv", "field": "birth_date", "count": 15, "note": "ปี 1900 (8 คน) และปีอนาคต 2026–2031 (7 คน)"},
                ],
            },
            {
                "dimension": "Consistency (ความสอดคล้อง)",
                "severity": "วิกฤต",
                "issues": [
                    {"table": "orders.csv", "field": "order_datetime", "count": 1045, "note": "ปี พ.ศ. 2567/2568 ปะปน ค.ศ. และมี 3 รูปแบบวันที่"},
                    {"table": "orders.csv", "field": "order_id", "count": 68, "note": "รหัสบิลซ้ำ 68 คู่ (ข้อมูลสาขา/การชำระเงินขัดแย้ง 8 คู่)"},
                    {"table": "orders.csv", "field": "channel", "count": 12, "note": "เขียนปน 12 รูปแบบ (หน้าร้าน/Store/store, LINE/ไลน์/Line OA)"},
                    {"table": "orders.csv", "field": "branch_code", "count": 12, "note": "รหัสสาขา B06 ไม่มีอยู่จริง และปนตัวพิมพ์เล็ก b01–b05 (50 แถว)"},
                    {"table": "order_items.csv", "field": "product_id", "count": 35, "note": "รหัสสินค้า P0075, P0061, PX001, P0999 ไม่มีในแคตตาล็อก"},
                    {"table": "customers.csv", "field": "province / gender", "count": 25, "note": "จังหวัด 16 รูปแบบ (โคราช/Buriram) และเพศ 8 รูปแบบ"},
                ],
            },
            {
                "dimension": "Timeliness (ความทันเวลา)",
                "severity": "ปานกลาง",
                "issues": [
                    {"table": "orders.csv", "field": "order_datetime", "count": 18, "note": "บิลเกินวันตัดยอด 31 ธ.ค. 2024 (ปี 2025 / พ.ศ. 2568)"},
                    {"table": "customers.csv", "field": "signup_date", "count": 1, "note": "วันที่สมัครสมาชิกปี 2025 เกินวันตัดยอด"},
                ],
            },
        ],
        "before_after": [
            {"table": "branches.csv", "before": 5, "after": 5, "removed": 0, "action": "แปลง branch_code เป็นตัวพิมพ์ใหญ่"},
            {"table": "products.csv", "before": 62, "after": 60, "removed": 2, "action": "ลบรหัสซ้ำ P0006, P0025 และรวมหมวดหมู่เป็น 6 กลุ่ม"},
            {"table": "customers.csv", "before": 1520, "after": 1520, "removed": 0, "action": "รวมเพศ/จังหวัด, แปลง พ.ศ.→ค.ศ., ล้างวันเกิดผิดปกติ 15 ราย"},
            {"table": "orders.csv", "before": 6989, "after": 6891, "removed": 98, "action": "ลบบิลซ้ำ 68, เกินรอบ 18, สาขา B06 12, แก้ส่วนลดทศนิยม 99"},
            {"table": "order_items.csv", "before": 21052, "after": 20899, "removed": 153, "action": "ตัดอ้างอิงเสีย 89+34, qty<=0 30, เติมราคาว่าง 418, ล้าง ฿ 1,123"},
        ],
        "raw_branch_distortion": [
            {"branch_code": k, "net": round(v, 2)}
            for k, v in sorted(raw_branch_net.items(), key=lambda x: -x[1])
        ],
        "anomalies": {
            "ปี พ.ศ. (2567/2568) ใน orders": be_orders,
            "ส่วนลดทศนิยม (0.05–0.20)": dec_disc_orders,
            "รหัสสาขาผี B06": b06_orders,
            "บิลซ้ำ (Duplicate order_id)": dup_orders,
            "จำนวนติดลบ (qty < 0)": neg_qty_items,
            "ราคาติดสัญลักษณ์ ฿": baht_price_items,
            "ราคาต่อหน่วยว่าง (unit_price null)": missing_price_items,
            "วันเกิดผิดปกติ (1900 / 2026+)": bad_custs,
        },
    }


def main():
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    payload = {
        "meta": {
            "project": "NR Mart Executive Dashboard (2024)",
            "cutoff": "2024-12-31 23:59",
            "test_account": {"email": "demo@nrmart.co.th", "pin": "nrmart2024"},
        },
        "clean": build_clean_data(),
        "raw": build_raw_data(),
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    js_path = os.path.join(BASE_DIR, "assets", "dashboard_data.js")
    with open(js_path, "w", encoding="utf-8") as f:
        f.write("window.__NR_MART_DATA__ = ")
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    size_kb = os.path.getsize(OUT_PATH) / 1024
    print(f"Generated {OUT_PATH} & {js_path} ({size_kb:.1f} KB)")
    print(f"  order_cube rows: {len(payload['clean']['order_cube'])}")
    print(f"  cat_cube rows:   {len(payload['clean']['cat_cube'])}")
    print(f"  products rows:   {len(payload['clean']['products'])}")


if __name__ == "__main__":
    main()
