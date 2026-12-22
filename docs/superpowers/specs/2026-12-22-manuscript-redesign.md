# Thiết kế lại SỔ NHẬT: "Mỗi ngày viết kín một trang" — 2026-12-22

Trạng thái: đang triển khai trên nhánh làm việc, chưa push.

## 1. Đánh giá bản hiện tại

### Người dùng mới (đi thử thật, chế độ khách)

| Chỗ vướng | Bằng chứng |
|---|---|
| 5 màn hình, 3 lần tự chọn mới tới thẻ đầu tiên | Hôm nay → "Học thêm 20 thẻ" → danh sách Bộ thẻ → hộp Chọn bài → Bắt đầu |
| Nút chính hứa một đằng, đưa đến một nẻo | "Học thêm 20 thẻ" mở trang danh sách, và phần học ở đó không ghi vào lịch ôn |
| Không ai hỏi trình độ | Từ vựng mở đầu bằng 抱く (N3), Ngữ pháp bằng 〜あげく (N2) |
| Lần đầu vào thấy "Chào bạn trở lại" | AuthPage luôn mở tab Đăng nhập; "Học thử" là nút yếu nhất |
| Trang giới thiệu cao 15.555 px, không có ảnh nào của sản phẩm | Ảnh DNA, người đàn ông vest đen; nút học thử nằm sau 2 màn cuộn |

### Chuyên gia UX

- Mọi trang cùng một công thức: tiêu đề serif, vạch vàng, thẻ kem bo góc. Không có gì chỉ SỔ NHẬT mới có.
- Nút xanh đậm lặp 11 lần ở Đề thi, 24 lần ở Luyện nghe: không còn nút nào là chính.
- Kanji: nhãn cấp độ đè lên chữ. Thẻ kana lặp đôi (あなた / あなた). Tiến độ người mới là một bức tường số 0.
- Mobile: bộ lọc chiếm 4 hàng trước khi thấy nội dung; 6 tab chật ở 390 px.
- Tiến độ không có trong menu.

## 2. Ý tưởng khác biệt

Học sinh Nhật tập viết trên **原稿用紙 (genkō yōshi)**: giấy kẻ ô, viết dọc, từ phải sang trái. SỔ NHẬT lấy đúng vật đó làm giao diện.

**Mỗi buổi học là một trang.** Từ sắp học in mờ trong ô như giấy tập tô. Học xong từ nào, từ đó thành mực đậm. Kín trang thì đóng dấu 済. Tiến độ không còn là phần trăm mà là chữ bạn đã viết ra.

**Một nút, một buổi học.** Ôn thẻ đến hạn → học thẻ mới đúng cấp → kiểm tra nhanh → đóng dấu. Người học không phải chọn bộ, chọn bài, chọn chế độ.

## 3. Hệ thiết kế

- **Sáng = giấy bản thảo**: nền xanh trắng nhạt, kẻ ô xanh lục, mực đậm, dấu son. Bỏ nền kem.
- **Tối = 黒板 (bảng đen lớp học Nhật)**: nền xanh bảng, phấn trắng, phấn vàng làm màu nhấn, phấn hồng làm dấu.
- **Đọc sách** (giấy ngà) và **Tương phản cao** giữ nguyên.
- Chữ: Be Vietnam Pro cho toàn bộ tiếng Việt, tiêu đề đậm 600, sát chữ. Chữ Nhật mới là chữ trình diễn: mincho lớn; trong ô bản thảo dùng Klee One (nét bút).
- Bỏ: eyebrow viết hoa giãn chữ trên mỗi tiêu đề, vạch vàng dưới tiêu đề, mũi tên → cuối nhãn nút, thẻ lồng thẻ.
- Mỗi màn hình tối đa một nút `study-button-primary`.
- Sự táo bạo dồn vào trang bản thảo; mọi thứ còn lại yên tĩnh.

Bóng đổ: không, trừ dialog và tờ giấy ở trang Hôm nay. Bo góc: 3 px cho giấy, 8 px cho nút và ô nhập.

## 4. Kiến trúc: module hóa

- `src/modules/registry.ts` là nơi duy nhất khai báo một module (id, đường dẫn, tên, nhóm menu, phím tắt, dữ liệu cần tải, SEO). Router, menu, phím tắt, tiêu đề tab đều suy ra từ đó.
- `src/config/site.ts` là nơi duy nhất để đổi thương hiệu, tắt module, đặt mặc định cho một khách hàng.
- `src/lib/dailySession.ts` là lõi thuần (không React) quyết định hôm nay học gì.

## 5. Không đổi

Thuật toán FSRS, ID thẻ, định dạng tiến độ, đồng bộ, API, dữ liệu nội dung. Mọi trang và chức năng cũ vẫn mở được bằng đường dẫn cũ.
