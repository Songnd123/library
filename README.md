# Tủ Sách Của Tôi (GitHub Pages + Google Sheets)

Trang web tổng hợp sách cá nhân chạy trên GitHub Pages, lấy dữ liệu trực tiếp từ Google Sheet (bao gồm cả ảnh bìa tải lên trong ô).

## Cấu trúc

- `index.html` — Giao diện chính
- `css/style.css` — Giao diện sáng/tối, thẻ sách & hiệu ứng hover phủ mờ
- `js/app.js` — Đọc dữ liệu & ảnh bìa trực tiếp từ Google Sheet (`.xlsx` / `.csv`), tìm kiếm, lọc trạng thái, sắp xếp
- `data/config.js` — Cấu hình link Google Sheet

## Cách cập nhật sách

Mở Google Sheet đã cấu hình trong `data/config.js` và thêm/sửa các cột `title`, `author`, `cover`, `status` (`Đã đọc`, `Đang đọc`, `Chưa đọc`).
