# Trang Bài giảng: một màn hình, một ý

## Vì sao bản cũ rối (đo trên bản 6a0abdc)

- Ba lớp điều hướng cùng lúc: menu ứng dụng, danh sách 12 bài, dải số 30 bước. Cộng 3 nút công cụ và ô chọn trình độ: hơn 40 thứ bấm được trước khi thấy nội dung.
- Mỗi bài trộn N4 với N3 nên dài tới 30 bước. Người học N4 phải đi qua mẫu N3.
- Màn mở đầu dồn mục tiêu, hình ảnh, bảng 7 thể và lộ trình. Màn mẫu câu lại mở bằng câu hỏi về mẫu trước.
- Sáu màu mẫu câu, khung lồng khung, nhãn nhỏ trên mọi tiêu đề.
- N2 là một giao diện khác hẳn (menu trái, vạch cam, bảng).

## Nguyên tắc

Giáo trình tốt chia nhỏ, dạy một điểm, luyện ngay, rồi chốt. Màn hình cũng vậy: **một màn hình một ý, một nút chính**.
Giáo viên Nhật gạch chân bằng **bút đỏ**. Đó là dấu nhấn duy nhất của trang: nét đỏ son dưới đúng phần mẫu câu trong ví dụ. Không còn màu nào khác, trừ đúng và sai.

## Màn 1: mục lục

Tiêu đề "Bài giảng ngữ pháp", chọn cấp N4 / N3 / N2 (Segmented), danh sách bài theo thứ tự học, cùng kiểu hàng với Thư viện (`lib-route`).
Mỗi hàng: số bài trong ô giấy, tên bài, một dòng phụ (số mẫu, hoặc đang ở đâu, hoặc điểm kiểm tra). Chỉ bài hiện tại mở ra và có nút chính "Bắt đầu học" hoặc "Học tiếp". Bài đạt từ 80% có dấu 済.
Cuối danh sách N3: một hàng "15 cặp hay ra thi".

## Màn 2: bài học (toàn màn hình, ngoài menu ứng dụng)

    ×            Bài 1. Thời điểm và thứ tự            Bảng mẫu
    ━━━━━━━━━━━  ━━━━━━  ─────────  ─────

        〜てから
        Sau khi (nhấn thứ tự)

        ┌─────┐   ┌──────┐
        │ Vて │ + │ てから │
        └─────┘   └──────┘
         thể て

        手を洗ってから食べる。                    (loa)
            ‾‾‾‾‾
        Rửa tay rồi mới ăn.

    ─────────────────────────────────────────────
    Quay lại                                 Tiếp

Trình tự: mở bài → từng cụm tối đa 5 mẫu, mỗi cụm khép lại bằng 2 câu nhớ lại → các cặp dễ nhầm của phần đó, mỗi cặp một màn → bảng kính ngữ nếu có → chốt bài → kiểm tra từng câu → kết quả.
Các thể động từ được chú thích ngay dưới ô ở chỗ dùng, không dồn vào đầu bài.
"Bảng mẫu" mở hộp thoại liệt kê mọi mẫu của bài để nhảy tới hoặc ôn nhanh (có "Che nghĩa").

## Không đổi

Nội dung mẫu câu, điểm đã lưu của người học, đường dẫn `/lessons`, phím ← →.
