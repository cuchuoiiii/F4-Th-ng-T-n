# ✈️ Hẹn ngày về, Quỳnh Trang! — F4 Thường Tín

Trang web tiễn Quỳnh Trang lên đường sang Nga.

👉 **Link:** https://cuchuoiiii.github.io/F4-Th-ng-T-n/

| Trang | Nội dung |
|---|---|
| [`index.html`](https://cuchuoiiii.github.io/F4-Th-ng-T-n/) | Trải nghiệm kể chuyện 11 màn (bấm "Tiếp theo" / vuốt / phím ← →) |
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
- **Mở thẳng một màn:** thêm `?man=6` (màn 6 là bay trên địa cầu).
- **Lá thư:** sửa trong `story.js` (hàm `LETTER`) và `app.js` (hàm `defaultLetter`).

## Ảnh

- Ảnh nằm trong thư mục `anh-f4/`, danh sách khai báo ở `photos/photos.js`.
- **Ảnh đầu tiên** trong danh sách được in lên tấm vé máy bay.
- Thêm ảnh: chép vào `anh-f4/` (tên file **không dấu, không khoảng trắng**) rồi thêm một dòng vào `photos/photos.js`.
- Ảnh tải lên bằng nút "＋ Thêm ảnh" trên trang chỉ lưu trong trình duyệt của máy đó, không lên GitHub.

## Nhạc nền (tuỳ chọn)

Thêm file `music.mp3` vào thư mục gốc rồi push. Nút 🔈 sẽ tự hiện, nhạc phát khi bấm "Bắt đầu hành trình".

## Ghi chú kỹ thuật

- Web tĩnh thuần HTML/CSS/JS, không cần build.
- Thư viện tải từ CDN: GSAP 3.12.5, globe.gl 2.41.1 (địa cầu 3D), Google Fonts.
- File `.nojekyll` để GitHub Pages phục vụ file y nguyên.
- Chạy thử trên máy: `python3 -m http.server` trong thư mục này rồi mở http://localhost:8000
