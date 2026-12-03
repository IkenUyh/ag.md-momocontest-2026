# Second Look (Nhìn lại một lần trước khi chuyển)

Second Look (Nhìn lại một lần trước khi chuyển) là bài dự thi MoMo Tech Contest 2026 của đội ag.md. Đây là hệ thống chống lừa đảo cho người dùng ví điện tử, gồm 3 checkpoint dọc hành trình một vụ lừa đảo (hồ sơ nghi vấn, lúc chuyển tiền, giờ vàng sau khi bị lừa), nối với nhau bằng một hồ sơ nghi vấn đi xuyên suốt.

- Link sản phẩm chính: https://vi-an-tam.kienhuy-dev.name.vn (hướng dẫn dùng thử từng bước: https://vi-an-tam.kienhuy-dev.name.vn/?tour=1)
- Link sản phẩm dự phòng: https://d9mogp2662kwg.cloudfront.net
- Bản đang chạy: `3d53f39` (mã hiện ở trang `/about`). Tag `v1.0-submit` (`e523ddc`) là mốc khóa code. Sau mốc đó chỉ đối chiếu lại dữ liệu 9 vụ thật với bài báo (#92, #94) và sửa tài liệu.

Muốn xem AI phân tích ngay mà không cần chuẩn bị ảnh, bấm "Xem hồ sơ mẫu" trên trang chủ.

## Cấu trúc

- `frontend/`: giao diện web cho điện thoại (React, Vite, TypeScript, Tailwind CSS), các thành phần chia theo luồng trong `frontend/src/components/` gồm `antam/`, `cases/`, `help/`, `layout/`, `lookup/`, `tour/`, `transactions/`, `transfer/` và `ui/`.
- `backend/`: API (Python, FastAPI, PostgreSQL hoặc SQLite).
- `ai/`: module phân tích bằng AI và thư viện kịch bản lừa đảo.
- `deploy/`: cấu hình Docker Compose, Dockerfile, nginx và script triển khai lên máy chủ.
- `docs/`: hợp đồng API, tài liệu deploy.
- `tools/chat-render/`: script dựng file văn bản đoạn chat thành ảnh chụp màn hình giả để làm bộ test.
- `tools/replay/`: script chạy lại các vụ lừa đảo dựa trên tin báo theo từng lượt tin nhắn để kiểm tra phản hồi của hệ thống.

## Cách chạy

Frontend:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

File `.env.example` đặt `VITE_USE_MOCK=true`, nên giao diện chạy bằng dữ liệu giả trên trình duyệt và không cần backend. Để nối backend chạy ở cổng 8000, đặt `VITE_USE_MOCK=false` và `VITE_API_BASE_URL=http://localhost:8000`. Các trang thử nội bộ `/dev/api` và `/dev/ui` chỉ có khi chạy `npm run dev`, bản build không chứa chúng.

Build bản chạy thật (kết quả nằm ở `frontend/dist`), kiểm tra lỗi, chạy unit test và định dạng code:

```bash
npm run build
npm run lint
npm test
npm run format
```

Backend:

```bash
cd backend
cp .env.example .env
uv venv .venv && uv pip install --python .venv/bin/python -r requirements.txt
docker compose up -d
USE_MOCK_AI=true .venv/bin/uvicorn app.main:app --reload --port 8000
```

Nếu không bật Docker Postgres khi chạy thử nhanh, đặt `DATABASE_URL=sqlite:///./data/app.db` trong `backend/.env`. Để nối AI thật, đặt `USE_MOCK_AI=false` cùng `LLM_API_KEY`, `LLM_BASE_URL` và `LLM_MODEL` trong `backend/.env` (có thể đặt thêm `LLM_FALLBACK_MODEL` và `AWS_REGION` nếu dùng model dự phòng trên Amazon Bedrock). Chi tiết chạy kiểm thử xem thêm tại [backend/README.md](backend/README.md).

Kiểm tra backend và thư viện AI từ gốc repo:

```bash
backend/.venv/bin/pytest backend/tests -v
backend/.venv/bin/python ai/test_analyze.py
backend/.venv/bin/python ai/test_llm.py
backend/.venv/bin/python ai/test_pii.py
backend/.venv/bin/python ai/test_pii_image.py
```

Dựng ảnh chat giả phục vụ kiểm thử từ gốc repo:

```bash
npm run render:setup
npm run render -- ai/testset/text ai/testset/images
```

## Công nghệ sử dụng

- Giao diện (frontend): React, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query.
- Máy chủ API (backend): Python 3.12, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2, PostgreSQL qua `psycopg` (hỗ trợ SQLite cho môi trường thử nghiệm), HTTPX.
- Hạ tầng: AWS (EC2 `t4g.small` chạy Docker Compose gồm PostgreSQL 16, backend và nginx, CloudFront cấp HTTPS cho tên miền riêng, chứng chỉ từ AWS Certificate Manager). Cách deploy xem [docs/deploy.md](docs/deploy.md).
- Phân tích AI và luật cứng: mô hình AI đa phương thức đọc ảnh chụp và văn bản tiếng Việt qua giao thức API kiểu OpenAI, có tùy chọn chuyển sang model dự phòng trên Amazon Bedrock qua `botocore`, kiểm tra đầu ra bằng JSON Schema (`jsonschema`), hậu kiểm đối chiếu câu trích chống bịa câu, kết hợp luật cứng phát hiện cú pháp chuyển tiếp cuộc gọi OTP (`**67*`, `**21*`, `**61*`, `**62*`), luật kiểm tra link độc hại cục bộ và Google Safe Browsing v4. Trước khi gửi ảnh cho model, máy chủ dùng Tesseract OCR để tìm và che số điện thoại, số tài khoản trong ảnh.

## Tài sản có sẵn

- Font Be Vietnam Pro (SIL Open Font License 1.1), lấy qua gói `@fontsource/be-vietnam-pro`.
- Bộ icon Phosphor (MIT), lấy qua gói `@phosphor-icons/react`. Dùng cho icon nhỏ trong nội dung (mũi tên, dấu tích, cảnh báo) và nút trên thanh trên.
- Bộ 25 icon SVG tự vẽ trong `frontend/src/assets/icons/` (xem trước ở `preview.html`), do đội giữ bản quyền. Dùng cho ô chức năng, 7 kịch bản lừa đảo đầu tiên và thanh điều hướng dưới.
- Font Roboto (SIL Open Font License 1.1), lấy qua gói `@fontsource/roboto`, chỉ dùng trong `tools/chat-render/` để dựng ảnh chat giả.
- Font Dancing Script (SIL Open Font License 1.1), lấy qua gói `@fontsource/dancing-script`, chỉ dùng cho vài từ nhấn trong tiêu đề lớn.
- Bố cục giao diện tham khảo ứng dụng MoMo. Đội không dùng logo, linh vật hay tài sản thương hiệu của MoMo hoặc ngân hàng. Icon và hình minh họa do đội tự vẽ, gồm icon app `frontend/public/icon.svg`, hình minh họa ở trang chủ và ảnh chat mẫu `frontend/public/mock/chat-cong-an.svg`.

## Thư viện mã nguồn mở

Thư viện phía frontend khai báo trong [frontend/package.json](frontend/package.json):

- `react`, `react-dom` (MIT)
- `react-router-dom` (MIT)
- `@tanstack/react-query` (MIT)
- `@phosphor-icons/react` (MIT), icon nhỏ trong nội dung. Icon ô chức năng, kịch bản và thanh điều hướng là bộ SVG tự vẽ của đội
- `@fontsource/be-vietnam-pro` (SIL Open Font License 1.1)
- `@fontsource/dancing-script` (SIL Open Font License 1.1)
- `jsqr` (Apache-2.0), đọc mã QR trong ảnh ngay trên điện thoại khi trình duyệt không có sẵn `BarcodeDetector`
- Nhóm gói dựng ứng dụng, kiểm tra kiểu và định dạng (`devDependencies`): `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `oxlint`, `prettier`, `@types/node`, `@types/react`, `@types/react-dom` (MIT) và `typescript` (Apache-2.0)

Thư viện phía backend khai báo trong [backend/requirements.txt](backend/requirements.txt):

- `fastapi` (MIT)
- `uvicorn[standard]` (BSD-3-Clause)
- `pydantic` (MIT)
- `sqlalchemy` (MIT)
- `python-multipart` (Apache-2.0)
- `httpx` (BSD-3-Clause)
- `jsonschema` (MIT)
- `botocore` (Apache-2.0), tạo client gọi Amazon Bedrock qua SigV4 và IAM instance profile
- `pytest` (MIT)
- `psycopg[binary]` (LGPL-3.0-only)
- `pillow` (MIT-CMU), vẽ ô che số lên ảnh chụp trước khi gửi model
- Tesseract OCR (Apache-2.0), cài bằng gói `tesseract-ocr` của Debian trong `deploy/backend.Dockerfile`, đọc vị trí các con số trong ảnh

Thư viện của module AI khai báo trong [ai/requirements.txt](ai/requirements.txt):

- `jsonschema` (MIT)
- `botocore` (Apache-2.0)
- `pillow` (MIT-CMU), che số trong ảnh (`ai/pii_image.py`) và dựng ảnh đo trong `ai/bench/`

Thư viện của công cụ dựng ảnh chat giả khai báo trong [tools/chat-render/package.json](tools/chat-render/package.json):

- `playwright` (Apache-2.0)
- `@fontsource/roboto` (SIL Open Font License 1.1)

## Công cụ AI đã dùng

Model chạy trong sản phẩm:

- Model chính: `gemini-4-hydrogen` (đa phương thức, xử lý ảnh chụp màn hình và văn bản tiếng Việt) với mức suy luận `LLM_REASONING_EFFORT=low`, gọi trực tiếp Gemini API chính thức của Google qua endpoint tương thích OpenAI (`https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`, gói trả phí Paid Tier), dùng cho phân tích bằng chứng ở Checkpoint 1, hỏi đáp kiểm tra giao dịch ở Checkpoint 2 và soạn đơn tố giác ở Checkpoint 3. Từ 26/11 đến 30/11/2026, link thật chạy `ag/gemini-3.8-flash-low` qua dịch vụ trung gian `trammay.xyz`. Ngày 01/12, dịch vụ này ngừng phục vụ dòng `gemini-3.x` nên đội chuyển sang `ag/gemini-4-hydrogen-low`, vẫn qua trammay. Tối 01/12 trammay ngừng hẳn, nên sáng 02/12 đội chuyển sang gọi thẳng Gemini API chính thức (bản `e523ddc`, thêm biến `LLM_REASONING_EFFORT`). Mỗi lần đổi model, đội đều đo lại trên cùng bộ kiểm thử trước khi deploy. Trong cả hai lần sự cố, link vẫn chạy nhờ model dự phòng và luật cứng bên dưới.
- Model dự phòng: `us.amazon.nova-pro-v1:0` trên Amazon Bedrock vùng `us-east-1`, gọi qua `botocore` bằng IAM instance profile `hackathon-bedrock-ec2` của máy chủ EC2 (bật bằng `LLM_FALLBACK_MODEL=bedrock:us.amazon.nova-pro-v1:0`, đã đặt sẵn trong `deploy/.env.example`). Ở Checkpoint 1, khi model chính gặp lỗi hoặc quá 30 giây, máy chủ chuyển sang model này. Khi dùng kết quả dự phòng, hệ thống bỏ danh sách câu trích để tránh trích sai, bỏ dự đoán bước tiếp theo và đổi nhãn an toàn thành cần kiểm tra thêm. Ở Checkpoint 2 và 3, khi AI chính lỗi hoặc quá 25 giây, hệ thống chuyển về luật cứng và mẫu dựng sẵn trên máy chủ.
- Đội không tự huấn luyện mô hình. Kịch bản lừa đảo và quy tắc đánh giá được đưa vào prompt rồi kiểm tra cấu trúc đầu ra bằng JSON Schema. Kết quả đo và so sánh với các model khác xem tại [ai/bench/KET_QUA.md](ai/bench/KET_QUA.md).

Công cụ AI hỗ trợ viết code, kiểm thử và tài liệu:

- Claude Code (Anthropic) và Antigravity (Google) được các thành viên sử dụng trong quá trình viết code frontend, backend, module `ai/`, viết kiểm thử tự động, soạn nháp bộ mẫu tự dựng trong `ai/testset/` và biên tập tài liệu kỹ thuật.

## Nguồn dữ liệu

Thư viện kịch bản và dữ liệu mẫu trong app:

- 10 kịch bản lừa đảo trong `ai/scenarios/` tham khảo mô tả chiêu thức từ cảnh báo công khai của Bộ Công an, Cục An toàn thông tin và báo chí chính thống (link tham khảo nằm ở trường `sources` trong từng file JSON). Toàn bộ tên người, số điện thoại (`0900 000 00x`), số tài khoản (`0000 1111 2222`, `0000 4444 5555`, `0000 6666 7777`) và tên miền (`.example`, `.test`) trong dữ liệu demo đều được tạo giả hoàn toàn.

Trang "Vụ thật" (`/tai-hien`) trong `frontend/src/data/replay/*.case.json`:

- Hệ thống dựng lại 9 vụ lừa đảo đã đăng tải trên báo chí, phủ 6 trong 10 kịch bản của thư viện, cùng 1 vụ ngoài thư viện (giả cán bộ địa chính). Mỗi file `.case.json` ghi rõ báo đăng, tiêu đề, ngày đăng, đường dẫn gốc, số tiền thiệt hại, lý do nạn nhân tin và kết quả xử lý theo bài báo. Toàn bộ lời thoại trong các vụ tái hiện do đội tự viết lại dựa trên tóm tắt báo chí (trường `based_on`), mọi tên nhân vật (chẳng hạn `NGUYEN THI GIA`, `TRAN VAN GIA`, anh H.), số điện thoại và số tài khoản đều đã ẩn danh hóa hoặc tạo giả, và lượt nào bài báo không nêu số tiền thì ghi rõ là số giả định.
- Báo Công Luận (ngày 27/11/2026), vụ giả danh kiểm sát viên tại Đà Nẵng (`kiem-sat-vien-da-nang.case.json`), bài "Dùng AI dựng màn kịch giả danh Kiểm sát viên để lừa đảo": https://congluan.vn/dung-ai-dung-man-kich-gia-danh-kiem-sat-vien-de-lua-dao-post369087.html
- VietnamPlus (ngày 06/11/2026), cảnh báo giả danh cán bộ địa chính tại Tuyên Quang (`can-bo-dia-chinh-tuyen-quang.case.json`), bài "Giả danh cán bộ địa chính gọi điện lừa nạn nhân vay tiền trên ứng dụng ngân hàng": https://www.vietnamplus.vn/gia-danh-can-bo-dia-chinh-goi-dien-lua-nan-nhan-vay-tien-tren-ung-dung-ngan-hang-post1146707.vnp
- Bảy vụ còn lại trong `frontend/src/data/replay/*.case.json` trích nguồn trực tiếp trong từng file từ VnExpress, Sức khỏe & Đời sống, Báo Phụ nữ Việt Nam, VnEconomy, Cổng TTĐT Bộ Công an, Công an Nhân dân và Tiền Phong.

Bộ kiểm thử AI (`ai/testset/`):

- `ai/testset/text/`, `ai/testset/full/`, `ai/testset/transfers.json` và `ai/testset/injections/` (12 mẫu kiểm thử chống prompt injection): toàn bộ là dữ liệu tự dựng để đo độ chính xác, khả năng chống tiêm lệnh và thời gian phản hồi của AI (chi tiết tại [ai/testset/README.md](ai/testset/README.md)), không chứa thông tin cá nhân thật.
- `ai/testset/thucte/` (22 mẫu, danh sách nguồn và mục đã che tại [ai/testset/thucte/labels.csv](ai/testset/thucte/labels.csv)): gồm 16 ảnh chụp tin nhắn có thật (`tt-lua-001.png` đến `tt-lua-015.png` và `tt-thuong-001.png`) trích từ các bài báo cảnh báo công khai trên VnExpress, Dân Trí, Tuổi Trẻ, Thanh Niên, Kenh14, GenK, Soha và Giáo dục Thủ đô, phục vụ đánh giá kỹ thuật với toàn bộ tên người, ảnh đại diện, số điện thoại và số tài khoản thật đã được che, cùng 6 ca mập mờ tự dựng (`tt-thuong-002.png` đến `tt-thuong-007.png`) bằng `tools/chat-render` để đo tỷ lệ báo động giả.

## Quyền riêng tư và lưu trữ dữ liệu

- Sản phẩm không yêu cầu đăng nhập. Trình duyệt tự sinh một mã thiết bị ngẫu nhiên gửi qua header `X-Device-Id`, máy chủ chỉ trả danh sách và chi tiết các hồ sơ thuộc mã thiết bị đó cùng các hồ sơ demo công khai.
- Mặc định ảnh chụp màn hình cuộc trò chuyện không được lưu lại. Máy chủ chỉ lưu ảnh lên đĩa khi người dùng đánh dấu vào ô đồng ý lưu ảnh trong lúc thêm bằng chứng. Mọi ảnh người dùng chọn đều được trình duyệt vẽ lại qua `<canvas>` ([frontend/src/lib/image.ts](frontend/src/lib/image.ts)) để xóa sạch siêu dữ liệu EXIF (vị trí GPS, tên máy, thời gian chụp) trước khi tải lên, còn nginx đặt `Referrer-Policy: no-referrer` cùng các header bảo mật (`Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`) nhằm tránh rò rỉ token `/share/:token`.
- Ảnh đã lưu được tự động xóa khỏi đĩa sau 30 ngày nhờ tác vụ nền chạy khi máy chủ khởi động và lặp lại mỗi ngày một lần. Sau khi dọn, bản ghi bằng chứng đặt `image_stored` về `false` và `preview` về `null`.
- Người dùng xóa hồ sơ bất cứ lúc nào từ nút "Xóa hồ sơ" ở trang chi tiết hoặc gọi `DELETE /api/cases/{id}` với `X-Device-Id` của thiết bị chủ hồ sơ. Hệ thống xóa file ảnh trên đĩa cùng bằng chứng, link chia sẻ, báo cáo và dữ liệu phân tích gắn với hồ sơ. Lịch sử kiểm tra giao dịch được giữ lại nhưng bỏ liên kết tới hồ sơ đã xóa. Hồ sơ demo không xóa được.
- Khi người dùng gửi ảnh chụp màn hình, tin nhắn hoặc yêu cầu kiểm tra giao dịch và soạn đơn, dữ liệu phân tích được gửi trực tiếp tới `gemini-4-hydrogen` trên Gemini API chính thức của Google (`generativelanguage.googleapis.com`, gói trả phí Paid Tier nên Google không dùng dữ liệu để huấn luyện mô hình) theo giao thức tương thích OpenAI. Ở Checkpoint 1, khi endpoint chính gặp lỗi hoặc quá 30 giây, máy chủ chuyển sang `us.amazon.nova-pro-v1:0` trên Amazon Bedrock (vùng `us-east-1`) bằng quyền IAM của máy chủ EC2. Ở Checkpoint 2 và Checkpoint 3, khi AI chính lỗi hoặc quá 25 giây, hệ thống tự chuyển về luật cứng và mẫu dựng sẵn ngay trên máy chủ mà không gọi thêm dịch vụ ngoài. Trước khi gửi ra bất kỳ model nào, số điện thoại và số tài khoản trong phần chữ được thay bằng mã như `[SO_TK_1]`, rồi đổi lại số thật khi nhận kết quả ([ai/pii.py](ai/pii.py), tắt bằng `LLM_MASK_PII=false`). Với ảnh chụp màn hình, máy chủ chạy Tesseract OCR ngay trên EC2 để tìm số điện thoại và số tài khoản, kể cả số bị ngắt xuống dòng, rồi phủ ô trắng ghi cùng loại mã trước khi gửi ảnh ra ngoài ([ai/pii_image.py](ai/pii_image.py), tắt riêng bằng `LLM_MASK_IMAGE_PII=false`). OCR có thể đọc sót số viết tay, số chụp mờ hoặc nghiêng. Khi OCR lỗi hay quá 8 giây, ảnh được gửi nguyên và backend ghi cảnh báo để phân tích không bị gián đoạn. Nhật ký lỗi của backend không ghi lại nội dung tin nhắn, HTML lỗi hay ảnh chụp của người dùng.
