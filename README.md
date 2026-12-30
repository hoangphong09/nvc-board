# NVC Board

Trang xem và quản lý thẻ cầu thủ bóng chuyền NVC.

- `/`: xem thẻ, lọc theo vị trí trên sân, theo hạng (UR, SSR, SR, R), xếp theo hạng, chỉ số, tên hoặc số áo. Dấu ? ở mỗi ô vị trí giải thích vị trí đó. Bấm vào thẻ để xem to; đường dẫn `/?the=<mã thẻ>` mở thẳng một thẻ.
- `/chien-thuat`: kéo cầu thủ vào sáu vị trí của đội hình 5-1 (viền xanh là đúng vị trí, viền đỏ là trái vị trí), rồi xem cách di chuyển ở từng vòng xoay. Tab Tấn công: bấm Giao bóng để xem đỡ phát và chạy vị trí (`lib/tactics.ts`). Libero không lên hàng trên: sang vòng 3 và vòng 6, phụ công vừa xuống hàng dưới ra sân cho libero vào thay, ô phụ công hàng trên để trống và trang nhắc người xem thay phụ công mới. Tab Phòng thủ (`?tab=phong-thu`): bấm một người đập bên đối phương để xem cả đội chắn và đỡ (`lib/defense.ts`). Lúc đang chạy ở hai tab này, bấm Tạm dừng để đổi chỗ, vẽ lại đường chạy, chọn người đỡ, người đập, rồi bấm Tiếp tục để chạy theo bản vừa chỉnh; giao lại hoặc đổi vòng thì về bản gốc (`lib/play.ts`). Tab Tuỳ chỉnh (`?tab=tuy-chinh`): tự đặt tối đa sáu người ở bất kỳ đâu, kéo mũi tên để vẽ đường chạy, chọn người đỡ và người đập khi tấn công, chọn tấn công hoặc phòng thủ rồi bấm Bắt đầu (`lib/custom.ts`). Đội hình lưu trong trình duyệt của người xem.
- `/quan-ly`: đăng nhập bằng mật khẩu để thêm, sửa, xóa thẻ và đổi ảnh. Thẻ bị xóa nằm trong thùng rác, khôi phục được cho tới khi xóa hẳn.

## Dữ liệu nằm ở đâu

Trên Vercel, danh sách thẻ (`data/cards.json`) và ảnh (`anh/*`) nằm trong một kho Vercel Blob loại private. Khi chạy trên máy, chúng nằm trong thư mục `.data/`.

Thư mục `seed/` là bộ 27 thẻ ban đầu. `scripts/seed.mjs` chạy trước mỗi lần build và chỉ nạp bộ này khi kho còn trống. Sửa thẻ thì sửa ở `/quan-ly`, không sửa trong `seed/`.

Hình cầu thủ trong vòng tròn ở trang Chiến thuật nằm ở `public/nguoi/` (vẽ riêng, không khung và chữ), khớp với tệp ảnh thẻ trong `lib/portrait.ts`. Thẻ mới hoặc thẻ đổi ảnh chưa có hình riêng thì trang tự cắt từ ảnh thẻ, phía trên chỉ số.

## Chạy trên máy

```bash
npm install
cp .env.example .env.local   # rồi điền ADMIN_PASSWORD, ít nhất 10 ký tự
npm run dev
```

## API

| Lệnh | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/api/cards` | Danh sách thẻ đang dùng (công khai) |
| POST | `/api/cards` | Thêm thẻ |
| PATCH | `/api/cards/:id` | Sửa thẻ, đổi ảnh |
| DELETE | `/api/cards/:id` | Chuyển vào thùng rác; `?vinhvien=1` để xóa hẳn |
| PUT | `/api/cards/:id` | Khôi phục từ thùng rác |

Mọi lệnh ghi đều cần đăng nhập. Biến môi trường: `ADMIN_PASSWORD`, và `BLOB_STORE_ID` hoặc `BLOB_READ_WRITE_TOKEN` (Vercel tự điền khi nối kho).
