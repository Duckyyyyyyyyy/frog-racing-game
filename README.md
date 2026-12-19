# Đua Ếch Đầm Lầy – bản chơi thử 0.1

Game đua ếch 3D chạy trên trình duyệt, viết bằng Three.js 0.160: cưỡi ếch, nhảy tích lực, phóng lưỡi kéo đối thủ, vật phẩm, côn trùng và 7 đối thủ AI, 8 chú ếch mang dáng thú khác (ngựa vằn, sư tử, hươu, hổ, hươu cao cổ, thỏ, trâu, chim) trên 3 đường đua: Đầm Sen Bình Minh, Kênh Dừa Trưa Hè và Suối Nấm Hoàng Hôn (chọn ở menu).

## Cấu trúc

- `src/` mã nguồn (`config.js` chứa toàn bộ thông số theo GDD)
- `index.html` giao diện HUD, menu, màn kết quả
- `dist/` bản đóng gói, được tạo khi build (không đưa lên git)

## Chạy trên máy

```
npm install
npm run build
npx serve dist
```

Sau đó mở địa chỉ mà lệnh `serve` in ra. Có thể dùng bất kỳ web server tĩnh nào cho thư mục `dist/`.

## Deploy

Có sẵn cấu hình cho hai cách:

- **GitHub Pages:** workflow `.github/workflows/deploy-pages.yml` build rồi đưa `dist/` lên Pages. Cần bật Pages với nguồn là "GitHub Actions" (Settings > Pages). Với tài khoản GitHub miễn phí, repo phải ở chế độ công khai.
- **Vercel:** `vercel.json` khai báo lệnh build (`npm run build`) và thư mục xuất (`dist`). Chỉ cần import repo này vào Vercel, repo vẫn có thể để riêng tư.
