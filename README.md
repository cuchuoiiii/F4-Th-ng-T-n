# ✈️ Hẹn ngày về, Quỳnh Trang! — F4 Thường Tín

Trang web tiễn Quỳnh Trang lên đường sang Nga.

👉 **Link:** https://cuchuoiiii.github.io/F4-Th-ng-T-n/

| Trang | Nội dung |
|---|---|
| [`index.html`](https://cuchuoiiii.github.io/F4-Th-ng-T-n/) | Trải nghiệm kể chuyện 12 màn, có âm thanh (bấm "Tiếp theo" / vuốt / phím ← →) |
| [`trang-ky-niem.html`](https://cuchuoiiii.github.io/F4-Th-ng-T-n/trang-ky-niem.html) | Trang cuộn đầy đủ: thư viện ảnh, bản đồ bay, lá thư, đếm ngược, tường lời chúc |

## Bật GitHub Pages (làm 1 lần)

1. Vào repo trên GitHub → **Settings** → **Pages**.
2. **Source:** `Deploy from a branch` → **Branch:** `main` / `/ (root)` → **Save**.
3. Đợi 1–2 phút, link ở trên sẽ chạy. Mỗi lần `git push`, trang tự cập nhật sau khoảng 1 phút.

> GitHub Pages miễn phí chỉ dùng được với repo **public**, nên ai có link repo đều xem được ảnh. Chỉ gửi link trong nhóm thôi nhé.

## Tuỳ chỉnh

- **Tên, người gửi, ngày đi, ngày về:** sửa giá trị mặc định ở đầu `story.js` và `app.js` (dòng có `friend: 'Quỳnh Trang'`), hoặc truyền qua link:
  `https://cuchuoiiii.github.io/F4-Th-ng-T-n/?di=2026-12-05&ve=2027-12-05`
  (`ten` = tên, `tu` = người gửi, `di` = ngày đi, `ve` = ngày về)
- **Mở thẳng một màn:** thêm `?man=N`. Thứ tự: 1 khởi động · 2 xuyên không gian · 3 tên · 4 đường hầm ảnh · 5 vòng ảnh 3D · 6 vé máy bay · 7 bay trên địa cầu · 8 Moskva · 9 lá thư · 10 chòm sao F4 · 11 đếm ngược · 12 pháo hoa.
- **Lá thư:** sửa trong `story.js` (hàm `LETTER`) và `app.js` (hàm `defaultLetter`).

## Ảnh

- Ảnh nằm trong thư mục `anh-f4/`, danh sách khai báo ở `photos/photos.js`.
- **Ảnh đầu tiên** trong danh sách được in lên tấm vé máy bay.
- **Ảnh nhóm ở màn cuối** (ảnh ghép từ hạt sáng rồi chảy thành chữ "HẸN NGÀY VỀ"): mở `photos/photos.js`, bỏ dấu `//` ở dòng `window.FINALE_PHOTO = 3;` và đổi số thành vị trí ảnh nhóm (đếm từ 0). Không đặt thì dùng ảnh đầu tiên.
- Thêm ảnh: chép vào `anh-f4/` (tên file **không dấu, không khoảng trắng**) rồi thêm một dòng vào `photos/photos.js`.
- Ảnh tải lên bằng nút "＋ Thêm ảnh" trên trang chỉ lưu trong trình duyệt của máy đó, không lên GitHub.

## Âm thanh

- Có sẵn nhạc nền ambient và hiệu ứng âm thanh tự tạo bằng Web Audio (`audio.js`), không cần file nào. Nút 🔊 góc trên để bật/tắt.
- Muốn dùng bài hát riêng: thêm file `music.mp3` vào thư mục gốc rồi push, trang sẽ phát bài đó thay cho nhạc tự tạo (hiệu ứng âm thanh vẫn giữ).

## Ghi chú kỹ thuật

- Web tĩnh thuần HTML/CSS/JS, không cần build.
- Thư viện tải từ CDN: GSAP 3.12.5, globe.gl 2.41.1 (địa cầu 3D), Google Fonts.
- Nền bầu trời (tinh vân, Ngân Hà, sao lấp lánh, sao băng), chữ hạt sáng, pháo hoa, tuyết: tự vẽ bằng canvas trong `story.js`.
- File `.nojekyll` để GitHub Pages phục vụ file y nguyên.
- Chạy thử trên máy: `python3 -m http.server` trong thư mục này rồi mở http://localhost:8000
