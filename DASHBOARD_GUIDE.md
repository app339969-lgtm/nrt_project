# คู่มือเว็บไซต์แดชบอร์ด NR Mart (Clean vs. Unclean Dashboard)

เว็บไซต์แดชบอร์ดสำหรับผู้บริหารและกรรมการ ออกแบบเป็น **Static Web App** (`HTML + CSS + JavaScript + Chart.js`) ที่ Root ของ `C:\ap` เพื่อให้พร้อมสำหรับทั้งการรันทดสอบบนเครื่อง และนำขึ้น **Vercel** / **GitHub Pages** ได้ทันที

---

## 1. โครงสร้าง 3 หน้าและแนวคิดการออกแบบสี

| หน้า | ธีมและโทนสี | วัตถุประสงค์ |
| :--- | :--- | :--- |
| **หน้าที่ 1: ข้อมูลคลีนแล้ว** (`theme-clean`) | **สว่าง สดใส สะอาดตา** (`#F2FBF8` พื้นหลัง, `#FFFFFF` การ์ด, `#10B981` Emerald, `#0EA5E9` Sky) | แสดง KPI ที่ถูกต้อง (`2,317,441.95` บาท, GM `31.93%`), ตัวกรอง 6 มิติ, กราฟตอบโจทย์ผู้บริหาร 5 ข้อ, ค้นหาสินค้า และ Export CSV |
| **หน้าที่ 2: ข้อมูลดิบยังไม่คลีน** (`theme-dirty`) | **มืดหม่น สกปรก เตือนภัย** (`#12100D` พื้นหลัง, `#1D1A15` การ์ด, `#D97706` Amber, `#EF4444` Alert Red) | แสดงความบิดเบือนของข้อมูลดิบ (`data/*.csv`), ผลตรวจคุณภาพ 4 มิติ, ตาราง Before vs. After และ Dirty Data Inspector ดูแถวที่เสียจริง |
| **หน้าที่ 3: คู่มือการใช้งานโดยละเอียด** (`page-guide`) | **สว่าง สดใส + ตัวการ์ตูน Mascot** | ตัวการ์ตูน **MyNRT Smart PR** (`assets/mynrt_mascot.jpg`) อธิบายการใช้งานแบบ Interactive 6 หัวข้อ พร้อมปุ่มทดสอบสถานะระบบ |

---

## 2. บัญชีทดสอบและ Quick Guide สำหรับกรรมการ

- **บัญชีทดสอบ (Demo Account):**
  - **Email:** `demo@nrmart.co.th`
  - **Password / PIN:** `nrmart2024`
  - *(สามารถกดปุ่ม **เข้าสู่ระบบ (1-Click Demo)** หรือ **ข้ามเข้าดูแดชบอร์ดทันที** ได้)*
- **ฟีเจอร์ตามโจทย์ข้อ 3:**
  - **ภาพรวม KPI & เจาะลึก:** 4 KPI หลัก + 4 กราฟ + ตารางกลุ่มลูกค้าและสินค้า
  - **ตัวกรอง (Multi-filter):** สาขา (`B01`–`B05`), ไตรมาส/เดือน, ช่องทางขาย, หมวดสินค้า, ระดับส่วนลด, ระดับสมาชิก
  - **ค้นหา & ส่งออก:** ช่องค้นหาสินค้าแบบ Real-time และปุ่ม **Export CSV**
  - **สถานะระบบ:** ปุ่มจำลอง `⏳ Loading`, `⚠️ Error` และ `Empty State` (เมื่อกรองเงื่อนไขที่ไม่มีข้อมูล)

---

## 3. ไฟล์ที่เกี่ยวข้อง

- [`index.html`](file:///C:/ap/index.html) — โครงสร้างหน้าเว็บทั้ง 2 หน้าและ Modal
- [`assets/styles.css`](file:///C:/ap/assets/styles.css) — ธีม `.theme-clean` และ `.theme-dirty`
- [`assets/app.js`](file:///C:/ap/assets/app.js) — Logic กรองข้อมูล Real-time, Chart.js, Export CSV
- [`assets/dashboard_data.json`](file:///C:/ap/assets/dashboard_data.json) — ข้อมูลสรุปที่สร้างจาก [`build_dashboard_data.py`](file:///C:/ap/build_dashboard_data.py)
- [`vercel.json`](file:///C:/ap/vercel.json) — ตั้งค่า Static Hosting สำหรับ Vercel

---

## 4. วิธีรันทดสอบบนเครื่อง และนำขึ้น Vercel

### ทดสอบบนเครื่อง (Local)
```powershell
python -m http.server 8080 --directory "C:\ap"
```
จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:8080`

### นำขึ้น Vercel (Auto-Deploy จาก GitHub)
1. ไปที่ [vercel.com](https://vercel.com) → **Add New Project**
2. เลือก Import Repository `app339969-lgtm/nrt_project`
3. คงค่า **Framework Preset:** `Other`, **Root Directory:** `./` (ไม่ต้องตั้งค่า Build Command)
4. กด **Deploy** — เว็บไซต์จะออนไลน์ทันทีและอัปเดตอัตโนมัติทุกครั้งที่ `git push`
