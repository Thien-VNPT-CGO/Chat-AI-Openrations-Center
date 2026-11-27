# Thiên AI - Operations Center — Gói deploy lên hosting (link public chat AI thật)

Gói này là **mã nguồn độc lập chạy bằng Node.js** (không cần cài thêm thư viện nào).
Deploy lên Render hoặc Railway là có **link public cố định**: khách vào link chat được với AI thật
bằng API key do **admin** cấu hình ở phía server.

## Luật hệ thống (đã cài sẵn trong gói)

- **Người dùng tuyệt đối không nhập API key.** Key chỉ admin nhập trong Cài đặt API (nút ⚙️)
  sau khi đăng nhập admin, hoặc đặt qua biến môi trường `AI_API_KEY`. Key nằm ở server,
  không bao giờ hiển thị cho người dùng.
- **Lượt dùng:** khách được 50 lượt miễn phí/ngày; đăng ký tài khoản được **+20 lượt cộng dồn**
  vào số dư tài khoản; **2 điểm uy tín = 1 lượt**, điểm tự chuyển thành lượt khi dùng.
  Hết lượt → hệ thống chặn chat và hiện bảng giá.
- **Bảng giá điểm uy tín (10 gói):** 50 điểm = 10.000đ · 75 = 15.000đ · 150 = 25.000đ ·
  250 = 35.000đ · 500 = 45.000đ · 650 = 55.000đ · 800 = 65.000đ · 1000 = 80.000đ ·
  2000 = 120.000đ · 5000 = 250.000đ.
- **Mua gói:** bấm Mua → hiện panel thanh toán MoMo **0941615312** kèm **mã QR chứa thông tin đơn**
  (số MoMo, số tiền, nội dung gồm UID + mã đơn). Khách bấm “Đã chuyển khoản / Gửi đơn” →
  đơn ở trạng thái **Chờ duyệt** và gửi tới tài khoản admin. **Chỉ khi admin bấm Duyệt**
  điểm mới cộng vào tài khoản người mua. Admin từ chối thì không cộng.
  *Lưu ý: QR trong gói là QR chứa thông tin đơn dạng văn bản — khách quét để xem thông tin
  và dùng nút Sao chép để chuyển khoản đúng; QR này không tự điền trong app MoMo.
  Nếu có ảnh QR MoMo chính chủ (trong app MoMo → Nhận tiền), hãy nhờ người hỗ trợ kỹ thuật
  gắn ảnh đó vào panel thanh toán để khách quét là MoMo điền sẵn người nhận.*
- **Riêng tư:** cuộc trò chuyện chỉ tài khoản sở hữu mới thấy; **admin xem được tất cả**
  cuộc trò chuyện của mọi tài khoản trong Cài đặt API.
- Tài khoản admin tạo sẵn: tên đăng nhập **`admin`**, mật khẩu do bạn đặt qua biến môi trường
  `ADMIN_PASSWORD` lúc deploy (gói không chứa mật khẩu thật nào).
- Có hiệu ứng chúc mừng khi đăng ký/đăng nhập/gửi đơn, AI gợi ý câu hỏi tiếp,
  và xuất cuộc trò chuyện ra file **.md / .txt / .json** đúng định dạng.

## Chuẩn bị trước khi deploy

1. Giải nén file ZIP này.
2. Chuẩn bị sẵn: (a) mật khẩu admin bạn tự chọn; (b) API key của OpenAI / OpenRouter /
   DeepSeek / Gemini (có thể nhập sau trong Cài đặt API cũng được).

---

## Cách 1 — Deploy lên Render (khuyên dùng)

1. Đăng ký tài khoản miễn phí tại render.com (đăng nhập bằng GitHub hoặc email).
2. Đưa mã nguồn lên GitHub: tạo repository mới trên github.com rồi upload toàn bộ
   các file trong thư mục này (server.js, package.json, thư mục public/, README.md…).
3. Trên Render: bấm **New + → Web Service** → chọn repository vừa tạo.
4. Điền: **Runtime:** Node · **Build Command:** *(để trống hoặc `echo ok`)* ·
   **Start Command:** `npm start`.
5. Mở mục **Environment** → thêm biến môi trường:
   - `ADMIN_PASSWORD` = mật khẩu admin của bạn
   - `AI_API_KEY` = API key của bạn *(có thể bỏ qua, nhập sau trong Cài đặt API)*
   - `AI_BASE_URL` = địa chỉ API tương thích OpenAI, ví dụ:
     OpenAI `https://api.openai.com/v1` · OpenRouter `https://openrouter.ai/api/v1` ·
     DeepSeek `https://api.deepseek.com/v1` ·
     Gemini `https://generativelanguage.googleapis.com/v1beta/openai`
   - `AI_MODEL` = tên model, ví dụ `gpt-4o-mini`
6. Bấm **Create Web Service** và chờ deploy xong. Render cấp link dạng
   `https://ten-web-cua-ban.onrender.com` — **đây là link public gửi cho mọi người vào dùng**.
7. Mở link, bấm ⚙️ Cài đặt API → đăng nhập `admin` + mật khẩu đã đặt → kiểm tra/nhập API key → Lưu.
8. Tự kiểm tra: gửi 1 câu hỏi thật (ví dụ “Bác Hồ mất năm nào?”) — AI phải trả lời đúng nội dung,
   không phải câu mẫu.

## Cách 2 — Deploy lên Railway

1. Đăng ký tài khoản tại railway.app.
2. Bấm **New Project → Deploy from GitHub repo** (đưa mã nguồn lên GitHub như bước 2 ở trên)
   hoặc dùng Railway CLI `railway up` trong thư mục này.
3. Vào **Variables** của service, thêm các biến môi trường giống hệt mục 5 ở phần Render.
4. Railway tự chạy `npm start`. Vào **Settings → Networking → Generate Domain**
   để lấy link public dạng `https://ten-web.up.railway.app`.
5. Đăng nhập admin và cấu hình API key như bước 7 ở trên.

---

## Lưu ý quan trọng

- **Dữ liệu** (tài khoản, điểm, đơn hàng, cuộc trò chuyện) lưu trong file `data/db.json`
  trên server. Trên gói miễn phí của Render/Railway, ổ đĩa có thể bị xóa khi service
  khởi động lại/redeploy → hãy sao lưu file này định kỳ, hoặc nâng cấp gói có ổ đĩa bền
  (Persistent Disk / Volume) và trỏ thư mục `data/` vào đó nếu dùng lâu dài.
- Đừng chia sẻ mật khẩu admin và API key cho người khác. Muốn đổi mật khẩu admin:
  sửa biến môi trường `ADMIN_PASSWORD` rồi deploy lại.
- Nếu AI báo “Admin chưa cấu hình API key” nghĩa là chưa có key ở server:
  đăng nhập admin → Cài đặt API → nhập key → Lưu.
