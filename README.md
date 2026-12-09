# Tuan Anh Store
Website bán giày được phát triển bằng Django REST Framework (Backend) và HTML/CSS/JS (Frontend).

## Tính năng

- Hiển thị danh sách sản phẩm theo hãng, lọc theo hãng / mức giá / kích cỡ còn hàng
- Xem chi tiết sản phẩm, chọn kích cỡ, yêu thích, đánh giá & bình luận (dành cho người đã mua)
- Giỏ hàng (chọn sản phẩm thanh toán, cập nhật số lượng, xóa, đồng bộ tài khoản)
- Thanh toán & trừ tồn kho an toàn theo transaction
- Trang quản trị chủ cửa hàng (`HTML/Owner/dashboard.html`) và Django Admin (`/admin/`)

## Cách chạy web trên máy

Mở terminal tại thư mục gốc `Giay-main` và chạy:

```powershell
.\Backend\venv\Scripts\python.exe Backend\manage.py runserver
```

Sau đó mở trình duyệt tại:
- Trang chủ website: `http://127.0.0.1:8000/` (hoặc `http://127.0.0.1:8000/web/`)
- Trang quản trị chủ cửa hàng: `http://127.0.0.1:8000/HTML/Owner/dashboard.html`
- Trang Django Admin: `http://127.0.0.1:8000/admin/`
- API danh sách sản phẩm: `GET http://127.0.0.1:8000/api/products/`
