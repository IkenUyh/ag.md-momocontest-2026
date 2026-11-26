# ag.md-momocontest-2026

Bài dự thi MoMo Tech Contest 2026. Hệ thống chống lừa đảo cho người dùng ví điện tử, gồm 3 checkpoint dọc hành trình một vụ lừa đảo (hồ sơ nghi vấn, lúc chuyển tiền, giờ vàng sau khi bị lừa), nối với nhau bằng một hồ sơ nghi vấn đi xuyên suốt.

## Cấu trúc

- `frontend/`: giao diện web cho điện thoại (React, Vite, TypeScript, Tailwind CSS).
- `backend/`: API (Python, FastAPI, SQLite).
- `ai/`: module phân tích bằng AI và thư viện kịch bản lừa đảo.
- `docs/`: hợp đồng API, tài liệu deploy.
- `tools/chat-render/`: script dựng file văn bản đoạn chat thành ảnh chụp màn hình giả để làm bộ test.

## Cách chạy

Frontend:

```
cd frontend
cp .env.example .env
npm install
npm run dev
```

Backend và AI: cập nhật sau.

## Công nghệ sử dụng

Cập nhật sau.

## Tài sản có sẵn

Cập nhật sau.

## Thư viện mã nguồn mở

- Playwright (Apache-2.0) và font Roboto qua `@fontsource/roboto` (SIL Open Font License 1.1), dùng trong `tools/chat-render/`.

Phần còn lại cập nhật sau.

## Công cụ AI đã dùng

- Claude Code (model Claude Opus 5.5) dùng để viết `tools/chat-render/`.

Phần còn lại cập nhật sau. Ghi cả model dùng trong sản phẩm và công cụ AI dùng để viết code.

## Nguồn dữ liệu

Cập nhật sau. Ghi nguồn của từng phần bộ test và những thông tin đã che.
