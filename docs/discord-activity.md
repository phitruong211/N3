# Chạy SỔ NHẬT trong Discord (Discord Activity)

Web chạy trong một cửa sổ ngay trong Discord (nút 🚀 Activities ở kênh voice hoặc chat). Lần đầu mở, Discord hỏi quyền "identify"; sau đó người đã liên kết vào thẳng phiên học của mình.

## Cách hoạt động

- Discord mở trang tại `https://<APPLICATION_ID>.discordsays.com/?frame_id=…&instance_id=…`. Discord đứng làm proxy, chuyển mọi request tới host thật theo **URL Mappings**.
- `src/lib/discordActivity.ts` nhận ra Activity qua `frame_id` và `instance_id`, nạp `@discord/embedded-app-sdk` (chỉ khi chạy trong Discord) và gọi `patchUrlMappings` để request API khác origin đi qua proxy của Discord.
- Đăng nhập: SDK `authorize` (scope `identify`) trả mã một lần, rồi `POST /api/v1/auth/discord { code, create }`. Backend đổi mã lấy Discord ID đã xác minh.
  - Discord ID đã liên kết: đăng nhập luôn.
  - Chưa liên kết: màn hình cho chọn **tạo tài khoản mới bằng Discord** (`create: true`) hoặc **đăng nhập email**. Sau khi đăng nhập bằng email, `POST /api/v1/users/me/discord` tự liên kết.
- Discord ID đã xác minh cũng được dùng cho lời nhắc 21h (ghi đè ID gõ tay trong Cài đặt).
- Nút Google bị ẩn trong Activity vì Discord chặn cửa sổ popup.

## Cài đặt

1. **Discord Developer Portal** → New Application.
   - *OAuth2*: chép **Client ID** và **Client Secret**. Thêm một Redirect bất kỳ, ví dụ `https://127.0.0.1` (Discord yêu cầu phải có, Activity không dùng).
   - *Activities → Settings*: bật **Enable Activities**.
   - *Activities → URL Mappings*:

     | Prefix | Target | Khi nào cần |
     |---|---|---|
     | `/` | host frontend, ví dụ `n3-green.vercel.app` | Luôn cần |
     | `/backend` | host backend, ví dụ `api.example.com` | Khi `VITE_API_URL` là URL tuyệt đối (backend khác origin) |
     | `/github` | `raw.githubusercontent.com` | Để trang Nghe tải được danh mục podcast |

2. **Frontend**: build với `VITE_DISCORD_CLIENT_ID=<Client ID>`. Nếu tự host bằng `deploy/nginx.conf`, header `frame-ancestors` đã cho phép Discord nhúng.
3. **Backend**: đặt biến môi trường rồi khởi động lại:
   - `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`
   - Thêm `https://<Client ID>.discordsays.com` vào `CORS_ALLOWED_ORIGINS` (proxy của Discord gửi kèm Origin này).
4. Mở một kênh voice → 🚀 Activities → chọn app. Khi app chưa được Discord duyệt công khai, chỉ thành viên trong mục *App Testers* (Developer Portal) mới thấy.

## Giới hạn

- Tài khoản tạo bằng Discord chỉ đăng nhập được qua Discord (email nội bộ dạng `<discord id>@discord.invalid`, không có mật khẩu). Muốn dùng cả web lẫn Discord thì tạo tài khoản trên web trước, rồi đăng nhập email trong Activity để liên kết.
- Podcast ở host ngoài GitHub sẽ không tải được trong Discord, trừ khi thêm URL Mapping cho host đó.
