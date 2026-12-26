# My Library — Wooden Bookshelf (GitHub Pages)

Trang web tĩnh (HTML/CSS/JS) theo phong cách tủ sách gỗ cổ điển để tổng hợp và tra cứu bộ sưu tập sách cá nhân, sẵn sàng deploy lên **GitHub Pages**.

## Cấu trúc thư mục

- `index.html` — Giao diện chính của tủ sách
- `css/style.css` — Hiệu ứng gỗ, kệ sách 3D, bìa sách và card thông tin khi hover
- `js/app.js` — Tìm kiếm, lọc theo danh mục/trạng thái đọc, render kệ sách và modal chi tiết
- `data/books.js` — Danh sách sách hiển thị trên trang
- `books/` — Thư mục chứa file sách của bạn (PDF, EPUB, MOBI...) và ảnh bìa (tùy chọn)
- `scripts/scan_books.py` — Script tự động quét thư mục `books/` để cập nhật `data/books.js` & `data/books.json`

## Cách thêm sách của bạn

### Cách 1: Tự động quét từ thư mục `books/`
1. Chép sách vào thư mục `books/<Danh mục>/<Tên sách> - <Tác giả>.pdf` (hoặc `.epub`, `.mobi`, ...).
2. Nếu có ảnh bìa, đặt cùng tên file cạnh đó (ví dụ `<Tên sách> - <Tác giả>.jpg`).
3. Chạy lệnh:
   ```bash
   python3 scripts/scan_books.py
   ```

### Cách 2: Sửa trực tiếp `data/books.js`
Mở `data/books.js` và chỉnh sửa hoặc thêm object sách mới với các trường: `title`, `author`, `category`, `format`, `status` (`reading` | `completed` | `unread`), `featured`, `rating`, `year`, `cover`, `file`, `url`, `tags`, `description`.

## Deploy lên GitHub Pages
1. Tạo repo mới trên GitHub (ví dụ `library`), sau đó push toàn bộ thư mục này lên nhánh `main`.
2. Vào **Settings → Pages → Source**, chọn **Deploy from a branch** (`main` / `/ (root)`).
3. Truy cập `https://<username>.github.io/library/`.
