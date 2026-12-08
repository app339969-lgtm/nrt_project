"""Reproducible data-cleaning pipeline for NR Mart (2024 dataset).

Reads raw CSV files from ./data/ without modifying them and exports
cleaned CSV files to ./data_cleaned/.
"""

import csv
import os
from datetime import datetime

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(BASE_DIR, "data")
OUT_DIR = os.path.join(BASE_DIR, "data_cleaned")
CUTOFF_DT = datetime(2024, 12, 31, 23, 59, 59)

CAT_MAP = {
    "อาหารแห้ง": "อาหารแห้ง",
    "Dry food": "อาหารแห้ง",
    "เครื่องดื่ม": "เครื่องดื่ม",
    "Beverage": "เครื่องดื่ม",
    "ขนมขบเคี้ยว": "ขนมขบเคี้ยว",
    "ขนม": "ขนมขบเคี้ยว",
    "ของใช้ส่วนตัว": "ของใช้ส่วนตัว",
    "Personal care": "ของใช้ส่วนตัว",
    "เครื่องปรุงรส": "เครื่องปรุงรส",
    "เครื่องปรุง": "เครื่องปรุงรส",
    "Seasoning": "เครื่องปรุงรส",
    "ของใช้ในบ้าน": "ของใช้ในบ้าน",
}

GENDER_MAP = {
    "F": "หญิง", "หญิง": "หญิง", "ญ": "หญิง", "female": "หญิง",
    "M": "ชาย", "ชาย": "ชาย", "ช": "ชาย", "male": "ชาย",
    "": "ไม่ระบุ",
}

PROV_MAP = {
    "บุรีรัมย์": "บุรีรัมย์", "จ.บุรีรัมย์": "บุรีรัมย์", "Buriram": "บุรีรัมย์",
    "นครราชสีมา": "นครราชสีมา", "จ.นครราชสีมา": "นครราชสีมา", "โคราช": "นครราชสีมา", "Nakhon Ratchasima": "นครราชสีมา",
    "สุรินทร์": "สุรินทร์", "จ.สุรินทร์": "สุรินทร์", "Surin": "สุรินทร์",
    "ศรีสะเกษ": "ศรีสะเกษ", "จ.ศรีสะเกษ": "ศรีสะเกษ", "Sisaket": "ศรีสะเกษ",
    "ขอนแก่น": "ขอนแก่น", "จ.ขอนแก่น": "ขอนแก่น", "Khon Kaen": "ขอนแก่น",
}

CHANNEL_MAP = {
    "หน้าร้าน": "หน้าร้าน", "Store": "หน้าร้าน", "store": "หน้าร้าน",
    "LINE": "LINE", "line": "LINE", "Line OA": "LINE", "ไลน์": "LINE",
    "Online": "Online", "ONLINE": "Online", "online": "Online", "ออนไลน์": "Online",
    "": "ไม่ระบุ",
}


def load_csv(filename):
    path = os.path.join(RAW_DIR, filename)
    with open(path, "r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def write_csv(filename, fieldnames, rows):
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, filename)
    with open(path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def parse_date_ad(value):
    s = (value or "").strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            dt = datetime.strptime(s, fmt)
            if dt.year > 2400:
                dt = dt.replace(year=dt.year - 543)
            return dt
        except ValueError:
            pass
    return None


def parse_order_datetime(value):
    s = (value or "").strip()
    for fmt in ("%Y-%m-%d %H:%M", "%d/%m/%Y %H:%M", "%d-%b-%Y %H:%M"):
        try:
            dt = datetime.strptime(s, fmt)
            if dt.year > 2400:
                dt = dt.replace(year=dt.year - 543)
            return dt
        except ValueError:
            pass
    return None


def parse_price(value):
    s = (value or "").strip().replace("฿", "").replace(",", "").replace("บาท", "").strip()
    return float(s) if s else None


def clean_all():
    # 1. Branches
    branches_raw = load_csv("branches.csv")
    branches = {}
    for row in branches_raw:
        code = row["branch_code"].strip().upper()
        branches[code] = {
            "branch_code": code,
            "branch_name": row["branch_name"].strip(),
            "province": row["province"].strip(),
            "open_date": row["open_date"].strip(),
            "floor_area_sqm": int(float(row["floor_area_sqm"])),
        }
    write_csv(
        "branches.csv",
        ["branch_code", "branch_name", "province", "open_date", "floor_area_sqm"],
        list(branches.values()),
    )

    # 2. Products
    products_raw = load_csv("products.csv")
    products = {}
    for row in products_raw:
        pid = row["product_id"].strip()
        if pid in products:
            continue
        cat_raw = row["category"].strip()
        products[pid] = {
            "product_id": pid,
            "product_name": row["product_name"].strip(),
            "category": CAT_MAP.get(cat_raw, cat_raw),
            "size": row["size"].strip(),
            "list_price": f"{float(row['list_price']):.2f}",
            "cost_price": f"{float(row['cost_price']):.2f}" if row["cost_price"].strip() else "",
        }
    write_csv(
        "products.csv",
        ["product_id", "product_name", "category", "size", "list_price", "cost_price"],
        list(products.values()),
    )

    # 3. Customers
    customers_raw = load_csv("customers.csv")
    customers = {}
    for row in customers_raw:
        cid = row["customer_id"].strip()
        bdt = parse_date_ad(row["birth_date"])
        valid_bdt = bdt if (bdt and 1905 < bdt.year <= 2024) else None
        sdt = parse_date_ad(row["signup_date"])
        valid_sdt = sdt if (sdt and sdt.year <= 2024) else None
        customers[cid] = {
            "customer_id": cid,
            "gender": GENDER_MAP.get(row["gender"].strip(), "ไม่ระบุ"),
            "birth_date": valid_bdt.strftime("%Y-%m-%d") if valid_bdt else "",
            "age_2024": (2024 - valid_bdt.year) if valid_bdt else "",
            "province": PROV_MAP.get(row["province"].strip(), row["province"].strip()),
            "member_tier": row["member_tier"].strip(),
            "signup_date": valid_sdt.strftime("%Y-%m-%d") if valid_sdt else "",
            "phone": row["phone"].strip(),
        }
    write_csv(
        "customers.csv",
        ["customer_id", "gender", "birth_date", "age_2024", "province", "member_tier", "signup_date", "phone"],
        list(customers.values()),
    )

    # 4. Orders
    orders_raw = load_csv("orders.csv")
    orders = {}
    for row in orders_raw:
        oid = row["order_id"].strip()
        if oid in orders:
            continue
        dt = parse_order_datetime(row["order_datetime"])
        if dt is None or dt > CUTOFF_DT:
            continue
        bcode = row["branch_code"].strip().upper()
        if bcode not in branches:
            continue
        cid = row["customer_id"].strip()
        if cid and cid not in customers:
            cid = ""
        disc = float(row["discount_pct"])
        if 0 < disc < 1:
            disc = round(disc * 100, 2)
        orders[oid] = {
            "order_id": oid,
            "order_datetime": dt.strftime("%Y-%m-%d %H:%M"),
            "branch_code": bcode,
            "customer_id": cid,
            "is_member": "1" if cid else "0",
            "channel": CHANNEL_MAP.get(row["channel"].strip(), "ไม่ระบุ"),
            "payment_method": row["payment_method"].strip(),
            "discount_pct": f"{disc:.2f}",
        }
    write_csv(
        "orders.csv",
        ["order_id", "order_datetime", "branch_code", "customer_id", "is_member", "channel", "payment_method", "discount_pct"],
        list(orders.values()),
    )

    # 5. Order Items
    oitems_raw = load_csv("order_items.csv")
    oitems = []
    for row in oitems_raw:
        oid = row["order_id"].strip()
        pid = row["product_id"].strip()
        if oid not in orders or pid not in products:
            continue
        qty = int(float(row["qty"].strip()))
        if qty <= 0:
            continue
        prod = products[pid]
        ord_row = orders[oid]
        up = parse_price(row["unit_price"])
        price_imputed = "0"
        if up is None:
            up = float(prod["list_price"])
            price_imputed = "1"
        disc_pct = float(ord_row["discount_pct"])
        gross = qty * up
        net = gross * (1.0 - disc_pct / 100.0)
        if prod["cost_price"]:
            cogs = qty * float(prod["cost_price"])
            gp = net - cogs
            cogs_str = f"{cogs:.2f}"
            gp_str = f"{gp:.2f}"
        else:
            cogs_str = ""
            gp_str = ""
        oitems.append({
            "line_id": row["line_id"].strip(),
            "order_id": oid,
            "product_id": pid,
            "qty": qty,
            "unit_price": f"{up:.2f}",
            "price_imputed": price_imputed,
            "gross_amount": f"{gross:.2f}",
            "net_amount": f"{net:.2f}",
            "cogs": cogs_str,
            "gross_profit": gp_str,
        })
    write_csv(
        "order_items.csv",
        ["line_id", "order_id", "product_id", "qty", "unit_price", "price_imputed", "gross_amount", "net_amount", "cogs", "gross_profit"],
        oitems,
    )

    print("Data cleaning completed:")
    print(f"  branches.csv:    {len(branches)} rows")
    print(f"  products.csv:    {len(products)} rows")
    print(f"  customers.csv:   {len(customers)} rows")
    print(f"  orders.csv:      {len(orders)} rows")
    print(f"  order_items.csv: {len(oitems)} rows")


if __name__ == "__main__":
    clean_all()
