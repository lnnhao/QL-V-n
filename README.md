# Vườn Hoa · P0 Bản thử
Bản này dùng **kho riêng `chauhoa_v2_preview`**, không ghi kho bản cũ `chauhoa` hoặc IndexedDB ảnh cũ. Không dùng dữ liệu thật trong thử nghiệm. Không merge vào bản đang dùng.

## Cách thử
- Mở `ban-do-chau-hoa.html` cùng các tệp JS, icon, manifest, SW trong cùng thư mục. Dùng trên file:// hoặc HTTPS. Khi chạy dưới /test-v2/, SW chỉ quản lý tài nguyên tương đối trong scope đó; cache riêng. PWA offline được thử với localhost, không thay thế PWA cũ.
- Chọn **Mẫu thử** → xem báo cáo 16 chậu giả → **Xác nhận khôi phục vào kho thử**. Chỉ kho thử được thay thế.
- **Tạo nhanh**: hàng/cột, cỡ và khoảng mép ngang/dọc, nhãn tùy chọn → xem bóng mờ → chạm vị trí hoặc kéo → Xác nhận. Xoay hình xem trước nếu cần.
- Chạm chậu để chọn; kéo chậu đã chọn để dời. Chọn nhiều hoặc Khoanh để chọn nhiều theo tâm; chọn chế độ Thay/Thêm/Bớt; kéo một chậu đã chọn. Kéo nền hoặc chậu chưa chọn để cuộn. Hai ngón zoom, hủy lần kéo chưa lưu. **Chuyển tới…** → bật Cuộn bản đồ nếu cần → đặt đích → Xác nhận.
- Sửa / phân loại, Chăm sóc, Xóa mềm. Hoàn tác/Làm lại trong phiên và Thùng rác giữ dữ liệu sau reload. Khôi phục chậu nếu không đè chậu khác.
- Nhập thử sao lưu: xuất **file JSON đầy đủ** từ v1 bằng thao tác người dùng, không truy cập dữ liệu thật trong test. Mở Sao lưu → nạp file/mã → báo số chậu, log, mục lục và lỗi hình học cũ → xác nhận. Nếu file v1 thiếu `media`, không thể khôi phục mục lục ảnh từ mã đó. Chưa có phê duyệt áp dụng dữ liệu thật.
- 9 ô thống kê nguồn cũ chỉ đọc, không tự gán. Khi biết chậu thuộc hạng và màu nào, gán riêng; chỉ tick đối soát nếu đúng ô nguồn cũ. Nhật ký/ảnh cũ hiện theo nguồn và không gán tự động vào từng chậu; nhật ký/ảnh mới gắn tập ID.
- Xuất JSON từ kho thử trước khi nhập lại để giữ các chỉnh sửa v2. Bản gốc ảnh/video không nằm trong kho; chỉ metadata, link và thumbnail. Nếu vượt quota trình duyệt, thao tác thất bại và dữ liệu trước vẫn giữ nguyên. Không có cloud/đăng ký/thu phí.

## Kiểm thử tái lập
`node test-p0.cjs` (Node và Playwright đã cài sẵn ở toolchain Xưởng Web, Chrome channel; không cài mới). Bài test sử dụng context riêng, server localhost tạm thời, dữ liệu giả. Xem `P0-TEST-RESULTS.json`. Không ghi v1, không push, không deploy trong agent xây dựng.

## Giới hạn
Thiết bị thật, GitHub Pages HTTPS trực tiếp, dữ liệu và bản sao lưu thực của chủ vườn cần kiểm thử riêng; mobile mô phỏng không phải thiết bị thật. Kho v2 dùng snapshot localStorage đơn, hỗ trợ atomic từng lần lưu, kiểm tra xung đột và Web Locks nếu hỗ trợ; dung lượng media lớn có thể bị từ chối, không ghi một phần. Phần quản lý khu phức tạp, dàn đều, AI, đồng bộ nhiều người và nghiệp vụ P1/P2 chưa làm. GitHub Pages bản chính phải giữ nguyên; bản thử chỉ phân phối riêng dưới thư mục preview và không coi là phát hành sản phẩm.
