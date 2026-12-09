# Test harness (puppeteer + chromium)

Chạy từ thư mục `tests/`:

```bash
npm install puppeteer-core@23 @sparticuz/chromium@131 @fontsource/noto-color-emoji
AWS_LAMBDA_JS_RUNTIME=nodejs22.x node race_test.mjs      # 17 check game Đua
AWS_LAMBDA_JS_RUNTIME=nodejs22.x node regress.mjs        # 10 check tháp 3D + cài đặt đua
AWS_LAMBDA_JS_RUNTIME=nodejs22.x node preview_check.mjs  # kiểm tra server HTTP cổng 8080
AWS_LAMBDA_JS_RUNTIME=nodejs22.x node shots3d.mjs        # chụp ảnh 3D (s1..s4)
AWS_LAMBDA_JS_RUNTIME=nodejs22.x node setshot.mjs        # chụp ảnh tab cài đặt Đua (v1, v2)
```

Cần `index.html` ở thư mục gốc repo.

## Luồng game đua (quan trọng khi sửa test)

1. `pickGame('race')` → `raceReset()` → **phase `lobby`** (xưởng đua, 0 xe)
2. `raceJoin(who)` hoặc comment "tham gia"/"đua" → mới có xe
3. `raceStartCountdown()` (nút ▶ BẮT ĐẦU) → `countdown` → `run` → `finish`
4. Hết 7 s ở `finish` → tự về `lobby`

Người **chưa** `raceJoin` thì `raceTapInput`/`raceAction` không có tác dụng.
