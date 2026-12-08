# Test harness (puppeteer + chromium)

Chạy từ thư mục `tests/`:

```bash
npm init -y
npm install puppeteer-core@23 @sparticuz/chromium@131 @fontsource/noto-color-emoji
AWS_LAMBDA_JS_RUNTIME=nodejs22.x node race_test.mjs    # 14 check cho game Đua Tốc Độ
AWS_LAMBDA_JS_RUNTIME=nodejs22.x node regress.mjs      # 8 check: game tháp cũ + cài đặt đua
AWS_LAMBDA_JS_RUNTIME=nodejs22.x node race_live.mjs    # chạy thật + chụp ảnh (l1..l3)
```

Yêu cầu: file `index.html` ở thư mục gốc repo. Ảnh chụp ghi ra `tests/` (l1_race_live.png,
l2_race_dragon.png, l3_race_end.png).
