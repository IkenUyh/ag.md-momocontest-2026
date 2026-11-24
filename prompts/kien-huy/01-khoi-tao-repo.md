# 01. Khởi tạo repo

Hạn: 23:59 ngày 24/11. Đọc `prompts/CONTEXT.md` trước.

## Việc cần làm

Repo đang trống. Dựng khung monorepo để ba người làm song song mà không đụng nhau.

1. Cấu trúc thư mục:
   - `frontend/`: React, Vite, TypeScript. Dùng React Router cho điều hướng và Tailwind CSS cho giao diện. Lint bằng oxlint (có sẵn trong template Vite), định dạng bằng Prettier.
   - `backend/`: chỉ để `README.md` ngắn ghi "Nguyễn Huy phụ trách, FastAPI" và một `.gitkeep`. Không viết code backend.
   - `ai/`: tương tự, ghi "Wuang phụ trách". Tạo sẵn thư mục `ai/scenarios/`.
   - `docs/`: để trống, có `.gitkeep`.
   - `prompts/`: đã có, giữ nguyên.
2. `.gitignore` ở gốc cho Node, Python, `.env`, `.venv`, `__pycache__`, `dist`, `node_modules`, file SQLite (`*.db`, `*.sqlite3`), thư mục của editor và agent (`.idea`, `.vscode`, `.playwright-mcp`, `.vercel`).
3. `README.md` ở gốc, khung có sẵn các mục mà đề yêu cầu: giới thiệu ngắn, cách chạy từng phần, công nghệ sử dụng, tài sản có sẵn, thư viện mã nguồn mở, công cụ AI đã dùng, nguồn dữ liệu. Mục nào chưa có nội dung thì ghi "Cập nhật sau".
4. `CONTRIBUTING.md` ngắn:
   - Nhánh `main` luôn chạy được. Mỗi việc làm trên nhánh riêng: `fe/...`, `be/...`, `ai/...`, `ops/...`.
   - Commit theo dạng `feat(fe): ...`, `fix(be): ...`, `docs: ...`, `chore: ...`.
   - Mở pull request vào `main`, ít nhất một người khác xem qua trước khi merge. Trước 01/12 cho phép tự merge nếu gấp, nhưng phải báo trong nhóm chat.
   - Không commit file `.env` hay API key.
5. Trong `frontend/`: chạy được `npm run dev`, trang chủ hiện dòng chữ tạm "Khung frontend đã chạy". Có `frontend/.env.example` với `VITE_API_BASE_URL=http://localhost:8000` và `VITE_USE_MOCK=true`.

## Không làm

- Không viết giao diện thật, không viết backend hay AI.
- Không thêm thư viện quản lý state lớn (Redux...). Nếu cần gọi API, các prompt sau sẽ dùng TanStack Query.

## Xong khi

- `cd frontend && npm install && npm run dev` chạy được, `npm run build` không lỗi.
- `git status` không có file nào lẽ ra phải bị ignore.
- Báo lại cây thư mục cuối cùng.
