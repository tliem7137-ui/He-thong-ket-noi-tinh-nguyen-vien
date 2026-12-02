# V-Connect — Hệ Thống Kết Nối Tình Nguyện Viên (Fullstack)

Hệ thống Fullstack (**Express REST API + SQL Server + React 19 / Vite**) phục vụ kết nối tình nguyện viên với các đơn vị tổ chức, quản lý chương trình thiện nguyện theo ca, xét duyệt hồ sơ, điểm danh, xác nhận giờ công và cấp giấy chứng nhận điện tử.

---

## 📋 Danh Sách Tài Khoản Mẫu Để Kiểm Thử

Mở **`http://localhost:5173/`** (mặc định hiển thị **Giao diện Khách**). Chọn **"Đăng Nhập"** trên thanh Navbar hoặc truy cập **`/login`**, chọn tab vai trò tương ứng và dùng các tài khoản khởi tạo sẵn từ `server/db.js`:

### 1. 🎓 Tình Nguyện Viên & Điều Phối Viên (Tab: `Tình Nguyện Viên`)

> Lưu ý: **Điều phối viên (`COORDINATOR`)** đăng nhập ở cùng tab **`Tình Nguyện Viên`** và vẫn có thể sử dụng chế độ **Hồ sơ TNV cá nhân**.

| Họ và Tên | Email Đăng Nhập | Mật Khẩu | Vai Trò / Trạng Thái | Dữ Liệu Sẵn Có Để Kiểm Thử |
| :--- | :--- | :---: | :---: | :--- |
| **Nguyễn Văn An** | `nguyenvanan@gmail.com` | `123456` | TNV · **Đang hoạt động** | Đã xác nhận **6 giờ công** (hoàn thành `PRG-2026-004`, có sẵn Giấy chứng nhận `VCN-CERT-2026-005`), đã duyệt `PRG-2026-001` và có ca điểm danh `PRG-2026-002` (265 phút đang chờ Tổ chức xác nhận). |
| **Trần Thị Mai** | `tranmai99@gmail.com` | `123456` | TNV · **Đang hoạt động** | Có đơn đăng ký `PENDING` ở `PRG-2026-001` (dùng kiểm thử luồng Tổ chức duyệt / từ chối / yêu cầu bổ sung `NEEDS_INFO` và TNV gửi bổ sung). |
| **Lê Hoàng Long** | `hoanglong.le@gmail.com` | `123456` | TNV · **Đang hoạt động** | Đã duyệt tham gia `PRG-2026-002` (`ONGOING`) và đang gửi đơn xin làm Điều phối viên (`REQUESTED`) cho Green Life. |
| **Phạm Đức Minh** | `dieuphoivien@greenlife.vn` | `123456` | **Điều phối viên** · **Đang hoạt động** | Điều phối viên hiện trường của Green Life Vietnam. Dùng kiểm thử điểm danh theo ca trên `PRG-2026-002`, đề xuất điều chỉnh giờ và chuyển sang chế độ Hồ sơ TNV cá nhân. |

---

### 2. 🏢 Đơn Vị Tổ Chức (Tab: `Đơn Vị Tổ Chức`)

| Tên Tổ Chức | Email Đăng Nhập | Mật Khẩu | Trạng Thái | Mã Giấy Phép & Dữ Liệu Sẵn Có |
| :--- | :--- | :---: | :---: | :--- |
| **Quỹ Tình Nguyện Xanh (Green Life Vietnam)** | `contact@greenlife.vn` | `123456` | **Đã xác minh** | `GP-892-BNV-2021` · Quận 1, TP. Hồ Chí Minh. Có 3 chiến dịch: `PRG-2026-001` (Vũng Tàu, `OPEN`), `PRG-2026-002` (Cần Giờ, `ONGOING`), `PRG-2026-004` (Viện dưỡng lão Thị Nghè, `COMPLETED`). Dùng kiểm thử duyệt đơn, yêu cầu bổ sung, duyệt Điều phối viên, xác nhận giờ công và đánh giá TNV. |
| **Hội Chữ Thập Đỏ Thanh Niên** | `info@redcrossyouth.org.vn` | `123456` | **Đã xác minh** | `CTD-334-QD-TW` · Quận Cầu Giấy, Hà Nội. Tổ chức chiến dịch hiến máu `PRG-2026-003` (`OPEN`). |
| **Dự án Ánh Sáng Tri Thức Vùng Cao** | `anhsangtrithuc@gmail.com` | `123456` | **Đã xác minh** | `CLB-556-HSV-DHQG` · Quận Thanh Xuân, Hà Nội. Tổ chức đã xác minh, dùng kiểm thử luồng tạo hoạt động mới gửi Admin duyệt. |
| **CLB Kết Nối Trái Tim Đà Nẵng** | `ketnoitraitimdn@gmail.com` | `123456` | **Chờ duyệt** | `DK-8812-UBND-DN` · Quận Hải Châu, Đà Nẵng. Hồ sơ tổ chức chờ Admin xác minh pháp lý (đăng nhập bị chặn với thông báo `account_pending`). |

---

### 3. 👑 Quản Trị Viên Hệ Thống (Cổng Riêng Biệt)

Không hiển thị đường dẫn Admin ở Footer để tách biệt khu vực quản trị:
- **Đường dẫn đăng nhập:** `http://localhost:5173/admin/login`
- **Tài khoản tiêu chuẩn:**
  - Email: `admin@vconnect.vn`
  - Mật khẩu: `admin123`
- **Mã khôi phục dự phòng (Emergency Recovery Code):**
  - Nhập `VCADM-2026-RECOVERY` sau khi bấm **"Dùng mã khôi phục dự phòng"** (gợi ý mã demo chỉ hiển thị khi chạy ở chế độ dev).

---

## 🛡️ Cơ Chế Xác Thực & Bảo Mật

1. **Phân tách đường dẫn đăng nhập:**
   - Người dùng (TNV, Điều phối viên & Tổ chức): `http://localhost:5173/login`, đăng ký tại `http://localhost:5173/register`.
   - Quản trị viên: `http://localhost:5173/admin/login`.
   - Phiên đăng nhập sử dụng Bearer token ký HMAC (`AUTH_SECRET`), phân quyền API theo vai trò (`requireAuth`, `requireRole`).
2. **Giới hạn thử đăng nhập (Rate Limiting):**
   - Nhập sai thông tin đăng nhập dưới 5 lần: thông báo sai email hoặc mật khẩu.
   - Nhập sai liên tiếp 5 lần: tạm khóa đăng nhập trong 15 phút (HTTP `429`).
3. **Khôi phục quyền truy cập ("Không thể đăng nhập?"):**
   - Nhập email đã đăng ký → nhập mã xác minh 6 số (mã demo: **`123456`**) để xác minh và đăng nhập lại.
4. **Xác minh OTP khi đăng ký mới:**
   - **Tình nguyện viên:** điền form đăng ký → nhập mã OTP demo **`111111`** → tài khoản được kích hoạt ngay.
   - **Đơn vị Tổ chức:** điền form đăng ký → nhập mã OTP demo **`111111`** → hồ sơ ở trạng thái **Chờ duyệt** để Admin xác minh trước khi đăng nhập.
5. **Đổi mật khẩu:** Người dùng đã đăng nhập có thể đổi mật khẩu trực tiếp tại mục **Hồ Sơ / Thông Tin Tổ Chức** (`POST /api/auth/change-password`).

---

## 🏗️ Kiến Trúc Hệ Thống Fullstack

### 1. Backend REST API (`server/`)
- **Nền tảng:** Node.js + Express 5 tại `http://localhost:5000`.
- **Cơ sở dữ liệu SQL Server:**
  - Kết nối qua `mssql/msnodesqlv8` và **ODBC Driver 17 for SQL Server** (Windows Authentication).
  - Database: **`VOLUNTEER_CONNECTION_SYSTEM`**, tự động khởi tạo database + cấu trúc bảng từ `server/sql/schema.sql` (23 bảng lõi) và `server/sql/experience.sql` (cột/bảng mở rộng), sau đó tự động nạp dữ liệu mẫu khi DB trống.
  - Tự động thử kết nối lần lượt `.\SQLEXPRESS` rồi `.` (`MSSQLSERVER` mặc định), hoặc dùng chuỗi kết nối tùy chỉnh qua biến môi trường `SQL_CONNECTION_STRING`.
- **Nhóm RESTful API chính:**
  - **Hệ thống & Bootstrap:** `GET /api/health`, `GET /api/bootstrap`, `POST /api/system/reset`
  - **Xác thực & Mật khẩu:** `POST /api/auth/login`, `/admin-login`, `/forgot-password`, `/verify-otp`, `/change-password`, `/register-volunteer`, `/register-organization`, `/verify-register-otp`
  - **Chương trình thiện nguyện:** `POST /api/activities`, `PUT /api/activities/:id`, `DELETE /api/activities/:id`, `POST /api/activities/:id/approve` | `/reject` | `/request-edit` | `/publish` | `/toggle-recruiting` | `/start` | `/complete` | `/cancel`
  - **Đăng ký & Xét duyệt TNV:** `POST /api/registrations`, `POST /api/registrations/:id/approve` | `/reject` | `/request-info` | `/supplement` | `/confirm-attendance` | `/cancel`
  - **Điểm danh theo ca & Xác nhận giờ công:** `POST /api/attendance/mark`, `POST /api/attendance-adjustments`, `POST /api/attendance-adjustments/:id/decide`, `POST /api/hour-confirmations/:id/decide`
  - **Nhân sự Điều phối viên:** `POST /api/organization-members/invite`, `/request`, `/:id/respond`
  - **Hồ sơ, Đánh giá & Phản hồi:** `PUT /api/volunteers/:id`, `PUT /api/organizations/:id`, `POST /api/reviews`, `POST /api/evaluations`, `POST /api/feedbacks`, `POST /api/feedbacks/:id/resolve`
  - **Thông báo & Quản trị:** `POST /api/notifications/:id/read`, `/read-all`, `/broadcast`, `/send-activity`, quản lý người dùng (`/api/users/:id/status`, `/role`, `DELETE /api/volunteers/:id`, `/organizations/:id`), tổ chức (`/approve`, `/reject`, `/toggle-lock`), danh mục (`/api/categories`), kỹ năng (`/api/skills`), địa điểm (`/api/locations`), cấu hình (`/api/settings`) và nhật ký kiểm toán (`audit_logs`).

### 2. Frontend (`src/`)
- **Nền tảng:** React 19 + Tailwind CSS v4 + Vite 8 + Lucide Icons tại `http://localhost:5173`.
- **Vite Proxy:** Chuyển tiếp `/api/*` sang `http://localhost:5000`.
- **Trải nghiệm đa vai trò & Responsive:**
  - Trang Khách gồm Hero, Câu chuyện tình nguyện, Quy trình hoạt động, tìm kiếm/lọc chiến dịch (từ khóa, địa điểm, lĩnh vực, trạng thái) và xem chi tiết tổ chức.
  - Dashboard riêng cho **Tình nguyện viên**, **Điều phối viên**, **Đơn vị Tổ chức** và **Quản trị viên** (kèm Nhật ký hệ thống & khôi phục dữ liệu mẫu).
  - Menu Hamburger responsive trên mobile cho cả Khách và mọi vai trò đăng nhập; xuất và in **Giấy chứng nhận giờ công điện tử** kèm mã xác thực.

---

## 🚀 Yêu Cầu Môi Trường & Khởi Chạy

### Yêu cầu trước khi chạy
1. **Node.js** (khuyến nghị bản LTS 20+).
2. **Microsoft SQL Server** đang chạy trên máy (`SQLEXPRESS` hoặc dịch vụ mặc định `MSSQLSERVER`).
3. **ODBC Driver 17 for SQL Server** đã được cài đặt trên Windows.

### Cài đặt & khởi chạy

```bash
# 1. Cài đặt dependencies
npm install

# 2. Khởi chạy đồng thời cả Backend (5000) và Frontend (5173)
npm run dev

# Hoặc chạy riêng từng dịch vụ
npm run server   # Express Backend API tại http://localhost:5000
npm run client   # Vite Frontend tại http://localhost:5173
```

### Tùy chọn biến môi trường (nếu dùng SQL Server khác mặc định)

```powershell
# PowerShell — chỉ cần đặt khi dùng instance/tài khoản SQL Server tùy chỉnh
$env:SQL_CONNECTION_STRING = "Driver={ODBC Driver 17 for SQL Server};Server=.\SQLEXPRESS;Database=VOLUNTEER_CONNECTION_SYSTEM;Trusted_Connection=yes;"
$env:PORT = "5000"
$env:AUTH_SECRET = "your-secret-key"
npm run dev
```

### Kiểm tra build & lint

```bash
npm run build
npx oxlint src server
```
