# Triển khai trên AWS

Frontend và backend chạy trên AWS bằng tài khoản sandbox BTC cấp, vùng `us-east-1` (N. Virginia). Tài khoản có 20$ cho cả máy chủ lẫn gọi model, phải chạy liên tục đến hết 11/12/2026.

## Đường dẫn

- Sản phẩm: https://vi-an-tam.kienhuy-dev.name.vn
- Link hướng dẫn dùng thử (đưa vào hướng dẫn 1 trang A4): https://vi-an-tam.kienhuy-dev.name.vn/?tour=1
- Link dự phòng của CloudFront, chạy song song với link chính: https://d9mogp2662kwg.cloudfront.net
- Trang thông tin bản dựng và nút kiểm tra máy chủ: https://vi-an-tam.kienhuy-dev.name.vn/about
- Kiểm tra backend: https://vi-an-tam.kienhuy-dev.name.vn/api/health, trả `{"status":"ok"}` với HTTP 200

## Kiến trúc

Một máy EC2 `t4g.small` (ARM, 2 GB RAM, thêm 2 GB swap) chạy Docker Compose với ba container:

- `postgres`: PostgreSQL 16, dữ liệu nằm trong Docker volume trên ổ EBS nên khởi động lại máy không mất.
- `backend`: FastAPI kèm module `ai/`, ảnh người dùng đồng ý lưu nằm trong volume `uploads`.
- `web`: nginx phục vụ bản build frontend và chuyển `/api/` sang backend.

CloudFront (distribution `E141GN1R2PJROB`) đứng trước máy EC2 và cấp HTTPS cho cả tên miền riêng `vi-an-tam.kienhuy-dev.name.vn` lẫn `d9mogp2662kwg.cloudfront.net`. Chứng chỉ của tên miền riêng do AWS Certificate Manager (ACM) cấp miễn phí. Frontend và API chạy chung một tên miền nên trình duyệt không chặn CORS. Cổng 80 của máy chỉ mở cho dải IP của CloudFront, gọi thẳng vào IP máy sẽ bị timeout.

Đoạn từ người dùng tới CloudFront luôn là HTTPS. Đoạn từ CloudFront tới EC2 dùng HTTP, vì không xin được chứng chỉ cho tên `ec2-...compute-1.amazonaws.com` của AWS.

Máy gắn instance profile `hackathon-bedrock-ec2` do BTC tạo sẵn, nên backend gọi được Amazon Bedrock mà không cần access key. Tài khoản sandbox không tạo được access key và CloudShell bị chặn, vì vậy mọi thao tác chạy qua giao diện AWS và SSH vào máy.

Các file nằm trong `deploy/`:

- `docker-compose.yml`: ba container và hai volume.
- `backend.Dockerfile`, `web.Dockerfile`, `nginx.conf`: cách dựng image.
- `.env.example`: mẫu biến môi trường. Bản thật là `deploy/.env` trên máy chủ, đã nằm trong `.gitignore`.
- `setup-server.sh`: cài một lần trên máy mới (swap, Docker, múi giờ, deploy key cho GitHub).
- `deploy.sh`: kéo code và dựng lại container, tự chặn sau hạn nộp 03/12.
- `backup-db.sh`: sao lưu Postgres ra `~/backups`, giữ 7 bản.

## Chi phí ước tính

Theo giá niêm yết của `us-east-1`:

- EC2 `t4g.small`: 0,0168$/giờ, khoảng 0,40$/ngày
- Elastic IP: 0,005$/giờ, khoảng 0,12$/ngày
- Ổ gp3 16 GB và bản sao lưu: khoảng 0,05$/ngày
- CloudFront (gói Pay as you go), chứng chỉ ACM, AWS Budgets: khoảng 0$ ở lưu lượng của cuộc thi. Mức miễn phí của CloudFront là 1 TB và 10 triệu request mỗi tháng, tính riêng cho tài khoản.

Tổng khoảng 0,57$/ngày, tức khoảng 9,8$ nếu chạy 17 ngày từ 27/11 đến hết 12/12. Phần còn lại dành cho Bedrock khi kích hoạt dự phòng (`us.amazon.nova-pro-v1:0`). Các model Claude trên Bedrock trả 403 trên tài khoản BTC, còn model chính gọi trực tiếp Google Gemini API bằng tài khoản trả trước riêng của đội nên không trừ vào 20$ AWS.

## Biến môi trường

Chỉ ghi giá trị thật vào `deploy/.env` trên máy chủ. Không commit file này và không dán key vào nhóm chat.

- `PUBLIC_URL`: link sản phẩm, hiện là `https://vi-an-tam.kienhuy-dev.name.vn`, không có dấu `/` ở cuối. Được đưa vào bản build frontend thành `VITE_API_BASE_URL`.
- `ALLOWED_ORIGINS`: các domain được gọi API qua CORS, phân tách bằng dấu phẩy. Hiện gồm cả tên miền riêng và link cloudfront.net, để mở bằng link nào cũng gọi được API.
- `FRONTEND_URL`: domain dùng để ghép link chia sẻ `/share/{token}`, hiện giống `PUBLIC_URL`.
- `POSTGRES_PASSWORD`: mật khẩu Postgres trong Docker. `docker-compose.yml` ghép nó thành `DATABASE_URL` cho backend.
- `USE_MOCK_AI`: `true` để chạy AI giả, `false` để gọi model thật.
- `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_REASONING_EFFORT`: cấu hình model chính theo API tương thích OpenAI. Trên máy chủ đặt `LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `LLM_MODEL=gemini-4-hydrogen` và `LLM_REASONING_EFFORT=low`. Khi URL kết thúc bằng `/v1` hoặc `/openai`, `ai/llm.py` tự ghép `/chat/completions`.
- `LLM_FALLBACK_MODEL`: model dự phòng cho Checkpoint 1 khi model chính lỗi (như HTTP 521, 522) hoặc quá 30 giây, hiện đặt `bedrock:us.amazon.nova-pro-v1:0`. Checkpoint 2 khi lỗi hoặc quá 25 giây tự rơi về luật cứng và từ khóa, Checkpoint 3 rơi về mẫu đơn dựng sẵn.
- `AWS_REGION`: vùng gọi Bedrock, mặc định `us-east-1` (chạy qua IAM instance profile `hackathon-bedrock-ec2`, không cần access key).
- `GOOGLE_SAFE_BROWSING_API_KEY`: tùy chọn.
- `LLM_MASK_PII`, `LLM_MASK_IMAGE_PII`: mặc định `true`. Che số điện thoại và số tài khoản trước khi gửi model, `LLM_MASK_IMAGE_PII` chỉ cho phần ảnh (Tesseract OCR có sẵn trong image backend). `OCR_TIMEOUT_SECONDS` mặc định 8, quá giờ thì gửi ảnh gốc và ghi log `ocr_mask`.
- `RATE_LIMIT_AI_PER_MINUTE`, `RATE_LIMIT_WRITE_PER_MINUTE`, `RATE_LIMIT_WINDOW_SECONDS`: giới hạn tần suất theo IP người dùng, mặc định 20 lượt mỗi 60 giây cho endpoint gọi AI và 30 lượt mỗi 60 giây cho thao tác tạo hồ sơ hoặc link chia sẻ.

`DATABASE_URL` và `UPLOAD_DIR` do `docker-compose.yml` đặt, không cần điền.

## Dựng lần đầu

Làm theo thứ tự. Đăng nhập console bằng user `Hackathon-042` và chọn vùng `us-east-1` ở góc phải trên trước mọi bước.

### 1. Tạo máy EC2

Vào EC2, chọn Launch instances rồi điền:

- Name: `momo-antiscam`
- Application and OS Images: Ubuntu Server 24.04 LTS, kiến trúc `64-bit (Arm)`
- Instance type: `t4g.small`
- Key pair: Create new key pair, loại ED25519, định dạng `.pem`, tên `momo-antiscam`. File tải về để ở `~/.ssh/momo-antiscam.pem` trên máy mình, chạy `chmod 600` và không gửi cho ai.
- Network settings: Create security group, chỉ giữ quy tắc SSH với nguồn là My IP. Bỏ tick hai ô Allow HTTP và Allow HTTPS from the internet. Quy tắc cổng 80 thêm ở bước 3. Nếu IP mạng nhà hay đổi thì để SSH từ Anywhere cũng tạm được, vì Ubuntu trên EC2 chỉ cho đăng nhập bằng file key. Máy hiện tại đang để Anywhere.
- Configure storage: 16 GiB, loại gp3.
- Advanced details:
  - IAM instance profile: `hackathon-bedrock-ec2`
  - Credit specification: Standard. Để Unlimited thì chạy CPU cao lâu sẽ bị tính thêm tiền.
  - Metadata version: V2 only, Metadata response hop limit: 2. Hop limit 2 để container Docker lấy được quyền Bedrock của máy.

Bấm Launch instance. Nếu AWS báo bị chặn loại máy `t4g.small`, đổi sang `t3.small` và chọn Ubuntu bản `64-bit (x86)`.

### 2. Gắn Elastic IP

Vào EC2, Elastic IPs, Allocate Elastic IP address, rồi Associate với máy `momo-antiscam`. Địa chỉ này không đổi khi máy khởi động lại.

Mở trang chi tiết máy và ghi lại Public IPv4 DNS (dạng `ec2-1-2-3-4.compute-1.amazonaws.com`). CloudFront dùng tên này làm origin, vì CloudFront không nhận địa chỉ IP trần.

### 3. Mở cổng 80 cho CloudFront

Vào security group của máy, Edit inbound rules, Add rule:

- Type: HTTP, port 80
- Source: Custom, chọn prefix list `com.amazonaws.global.cloudfront.origin-facing` (mã `pl-3b927c52` ở `us-east-1`). Không chọn bản có chữ `ipv6`, vì máy chỉ có IPv4.

Bấm Add rule để có dòng mới, không sửa dòng SSH có sẵn. Nếu đổi Type của dòng SSH thành HTTP rồi lưu thì sẽ mất quyền SSH vào máy.

Prefix list này chiếm khoảng 55 trong giới hạn 60 quy tắc của security group, vẫn đủ chỗ cho quy tắc SSH.

### 4. Cài máy chủ

Từ máy của mình:

```bash
scp -i ~/.ssh/momo-antiscam.pem deploy/setup-server.sh ubuntu@<Elastic IP>:~
ssh -i ~/.ssh/momo-antiscam.pem ubuntu@<Elastic IP>
bash setup-server.sh
```

Script in ra một khóa công khai. Người quản trị repo thêm khóa đó vào GitHub: repo `ag.md-momocontest-2026`, Settings, Deploy keys, Add deploy key, để trống ô Allow write access. Sau đó đăng xuất SSH, đăng nhập lại và clone:

```bash
git clone git@github.com:IkenUyh/ag.md-momocontest-2026.git ~/app
```

### 5. Tạo CloudFront

Vào CloudFront, Create distribution. Console đi qua 5 bước:

- Choose a plan: chọn Pay as you go rồi bấm Choose pay-as-you-go. Không chọn các gói Flat-rate, kể cả gói Free, vì các gói này tự bật WAF (có thể chặn ảnh bằng chứng 10 MB) và giới hạn một số cài đặt bên dưới.
- Get started: Distribution name là `momo-antiscam`, Distribution type là Single website configuration, để trống ô Route 53 managed domain.
- Specify origin: Origin type là Other, Custom origin là Public IPv4 DNS ở bước 2. Chọn Customize origin settings rồi đặt Protocol là HTTP only, HTTP port 80, Response timeout 60 giây. Mặc định là 30 giây, trong khi phân tích bằng chứng có thể mất gần 60 giây. Chọn Customize cache settings rồi đặt Viewer protocol policy là Redirect HTTP to HTTPS, Allowed HTTP methods là GET, HEAD, Cache policy là `CachingOptimized`. Console tự chọn Origin request policy là `AllViewer`, giữ nguyên được.
- Enable security: chọn Do not enable security protections. WAF tính phí riêng, console ước tính khoảng 14$ cho 10 triệu request mỗi tháng.
- Review and create: kiểm tra lại rồi bấm Create distribution.

Ô Billing ở trang distribution báo Missing permissions vì SCP của BTC chặn phần thanh toán. Bỏ qua, không bấm Fix this.

Sau khi tạo xong, vào tab Behaviors, Create behavior cho API:

- Path pattern: `/api/*`
- Viewer protocol policy: Redirect HTTP to HTTPS
- Allowed HTTP methods: GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE
- Cache policy: `CachingDisabled`
- Origin request policy: `AllViewerExceptHostHeader`, để header `X-Device-Id` và các header khác tới được backend

Thiếu behavior này thì mọi request POST tới API bị CloudFront trả 403, vì behavior mặc định chỉ cho GET và HEAD.

Ghi lại Distribution domain name (dạng `d1234abcd.cloudfront.net`). Đây là link dự phòng, và là link sản phẩm nếu không gắn tên miền riêng. CloudFront mất vài phút để chuyển sang trạng thái Deployed.

### 6. Gắn tên miền riêng

Tên miền `kienhuy-dev.name.vn` mua ở Vietnix, DNS quản lý trong portal Vietnix (Quản lý tên miền, tab Quản lý DNS). Sản phẩm dùng tên miền con `vi-an-tam`, không đụng tới các bản ghi khác của tên miền.

1. Trong distribution, tab General, mục Alternate domain names, bấm Add domain và điền `vi-an-tam.kienhuy-dev.name.vn`.
2. Ở bước Get TLS certificate, không tích Create a wildcard certificate, bấm Create certificate. Console tạo chứng chỉ trong ACM vùng `us-east-1` và hiện một bản ghi CNAME để xác thực.
3. Trong Vietnix, bấm nút dấu cộng màu xanh để thêm hai bản ghi CNAME, TTL 5 phút. Bỏ dấu chấm ở cuối các giá trị AWS hiển thị.
   - Bản ghi xác thực: NAME và CONTENT chép bằng nút copy trên màn hình AWS, dạng `_xxxx.vi-an-tam.kienhuy-dev.name.vn` và `_yyyy.acm-validations.aws`.
   - Bản ghi trỏ tên miền: NAME là `vi-an-tam.kienhuy-dev.name.vn`, CONTENT là `d9mogp2662kwg.cloudfront.net`.

   Mỗi dòng phải bấm nút dấu tích xanh mới được lưu. Nút bút chì chỉ mở chế độ sửa.
4. Bấm Validate certificate rồi chờ ACM chuyển sang Issued. Lần dựng đầu mất khoảng 30 phút. Trang wizard hay đứng yên, nên xem trạng thái ở Certificate Manager, List certificates, rồi quay lại bấm Refresh certificates. Không bấm Create certificate lần nữa, vì sẽ sinh chứng chỉ thứ hai với bản ghi xác thực khác.
5. Khi chứng chỉ đã Issued, chọn nó, bấm Next rồi Add domains. Nút Route domains to CloudFront chỉ dành cho Route 53, bỏ qua.

Kiểm tra từ máy mình:

```bash
dig +short vi-an-tam.kienhuy-dev.name.vn      # phải có d9mogp2662kwg.cloudfront.net.
curl -s https://vi-an-tam.kienhuy-dev.name.vn/api/health
```

Chứng chỉ hết hạn tháng 06/2027, tên miền hết hạn ngày 09/05/2027, đều sau mốc 11/12/2026. Không xóa bản ghi xác thực trên DNS.

### 7. Điền biến môi trường và deploy

Trên máy chủ:

```bash
cd ~/app
cp deploy/.env.example deploy/.env
openssl rand -hex 24   # dán kết quả vào POSTGRES_PASSWORD
nano deploy/.env       # PUBLIC_URL, FRONTEND_URL là https://<tên miền>, ALLOWED_ORIGINS gồm tên miền và link cloudfront.net
chmod 600 deploy/.env
./deploy/deploy.sh
```

Lần đầu nên để `USE_MOCK_AI=true` để kiểm tra luồng trước. Khi đã có key model thì điền `LLM_*`, đổi `USE_MOCK_AI=false` rồi chạy lại `./deploy/deploy.sh`.

### 8. Cảnh báo chi tiêu

Vào Billing and Cost Management, Budgets, Create budget, chọn Customize (advanced), Cost budget:

- Period: Annually. Chọn theo năm để chi phí tháng 11 và tháng 12 cộng dồn vào một budget. Nếu chọn Monthly, budget về 0 vào ngày 01/12.
- Budget amount: 20 USD
- Alert thresholds: ba ngưỡng theo Absolute value với Actual cost là 5, 10 và 15 USD
- Email recipients: email của cả ba thành viên

Dữ liệu chi phí của AWS trễ vài giờ, nên cảnh báo cũng đến chậm tương ứng.

### 9. Sao lưu và theo dõi

- Thêm cron sao lưu Postgres mỗi ngày lúc 03:15 bằng `crontab -e`:

  ```text
  15 3 * * * /home/ubuntu/app/deploy/backup-db.sh >> /home/ubuntu/backups/backup.log 2>&1
  ```

- Trước 23:59 ngày 03/12, tạo một snapshot cho ổ EBS của máy (EC2, Volumes, Create snapshot) để có bản dự phòng của đúng bản đã nộp.
- Đăng ký theo dõi uptime miễn phí (ví dụ UptimeRobot) cho `<link sản phẩm>/api/health`, gửi cảnh báo về email cả đội.

## Deploy lại

Sau khi pull request đã merge vào `main`:

```bash
ssh -i ~/.ssh/momo-antiscam.pem ubuntu@<Elastic IP>
~/app/deploy/deploy.sh
```

Script kéo `main`, dựng lại image với mã commit mới, chạy container và đợi `/api/health` trả 200. Muốn thử một nhánh khác thì chạy `~/app/deploy/deploy.sh ten-nhanh`. Trang `/about` hiện mã commit của bản đang chạy.

Chỉ đổi biến môi trường (ví dụ đổi model hoặc bật `USE_MOCK_AI`) thì không cần dựng lại frontend:

```bash
cd ~/app
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d backend
```

Riêng `PUBLIC_URL` được đưa vào bản build frontend, nên đổi nó thì phải chạy lại `deploy.sh`.

Nếu bước build lỗi, `docker compose` dừng trước khi thay container nên bản cũ vẫn chạy. Nếu bản mới chạy lên mà lỗi, bấm Revert trong pull request vừa merge trên GitHub, merge pull request revert đó vào `main`, rồi chạy lại `deploy.sh`.

## Vận hành

- Xem log: `docker compose -f deploy/docker-compose.yml --env-file deploy/.env logs --tail=100 backend`
- Khởi động lại khi máy treo: `docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d`. Container tự chạy lại khi máy khởi động lại.
- Chi phí AWS chạm mốc 15$: giữ model chính trên Google Gemini API (hoặc đặt `USE_MOCK_AI=true` nếu cần ngắt AI hoàn toàn), rồi khởi động lại container `backend` như trên. Link vẫn chạy.
- Khôi phục dữ liệu từ bản sao lưu: `gunzip -c ~/backups/<file>.sql.gz | docker compose -f deploy/docker-compose.yml --env-file deploy/.env exec -T postgres psql -U momo -d momo_antiscam`
- Migration cột `outcome` trên bảng `transfers`: khi khởi động, `init_db()` kiểm tra cột `outcome` trên `transfers` và tự chạy `ALTER TABLE transfers ADD COLUMN IF NOT EXISTS outcome VARCHAR(16)` trên PostgreSQL (hoặc `ALTER TABLE transfers ADD COLUMN outcome VARCHAR(16)` trên SQLite) nếu cột chưa có. Cột cho phép `NULL` nên dữ liệu cũ giữ nguyên và bản backend trước vẫn chạy bình thường nếu cần hạ phiên bản.
- Rollback khi có sự cố với cột `outcome`: sao lưu trước bằng `./deploy/backup-db.sh`, revert pull request rồi chạy lại `./deploy/deploy.sh` để hạ code về bản cũ trước. Nếu muốn xóa hẳn cột trên PostgreSQL, chạy lệnh dưới (cảnh báo: xóa toàn bộ dữ liệu quyết định chuyển hoặc hủy đã lưu):

  ```bash
  docker compose -f deploy/docker-compose.yml --env-file deploy/.env exec -T postgres psql -U momo -d momo_antiscam -c "ALTER TABLE transfers DROP COLUMN IF EXISTS outcome;"
  ```

  Trên SQLite (từ bản 3.35 trở lên), dùng `ALTER TABLE transfers DROP COLUMN outcome;`.
- Nạp lại bảng thực thể sau khi deploy bản có `case_entities` (chỉ cần chạy một lần trên máy chủ):

  ```bash
  cd ~/app
  docker compose -f deploy/docker-compose.yml --env-file deploy/.env exec backend python -m app.backfill_entities
  ```

  Script quét `analysis_json` của các bằng chứng đã có và số tài khoản nhận từ các giao dịch gắn hồ sơ để điền vào bảng `case_entities`. Script tự bỏ qua thực thể đã tồn tại nên chạy lại nhiều lần vẫn an toàn.

Khi khởi động, backend tự tạo bảng nếu chưa có và nạp 3 hồ sơ demo (`demo-cong-an`, `demo-dau-tu`, `demo-an-toan`) cùng 2 link chia sẻ mẫu, không ghi đè dữ liệu đã có. Hồ sơ demo không nhận thêm bằng chứng, để người dùng thử không làm hỏng dữ liệu mẫu.

Backend giới hạn tần suất theo IP người dùng cho các endpoint gọi AI và các thao tác ghi cơ sở dữ liệu không gọi AI (`POST /api/cases`, `POST /api/cases/{case_id}/share`). CloudFront ghi IP người dùng vào cuối header `X-Forwarded-For`, nginx chuyển nguyên header đó sang backend, và backend đọc phần tử cuối. Vượt ngưỡng thì API trả `429 RATE_LIMITED`.

## Kiểm tra sau khi deploy

Trên máy của mình, chạy `git log -p` và kiểm tra không có key, mật khẩu hay file `.env` nào trong lịch sử commit.

Mở trình duyệt trên điện thoại hoặc ở khổ 360x780 để rà qua các màn chính sau khi dựng lại:

- Kiểm tra `GET /api/health` trả HTTP 200 và mở `/about` để đối chiếu mã commit trùng với mục Bản đang chạy, rồi bấm nút kiểm tra kết nối máy chủ.
- Mở trang chủ `/`: kiểm tra thanh tìm kiếm viên thuốc, hàng nút nhanh, thẻ số dư ví demo có nút ẩn hoặc hiện, lưới tiện ích 4 cột và thanh điều hướng 5 tab với nút Quét QR ở giữa.
- Mở hướng dẫn dùng thử `/?tour=1`: đi đủ 4 bước từ `/cases/demo-cong-an` tới dòng thời gian, chuyển tiền mẫu `/transfer?demo=police` và giờ vàng `/help?case=demo-cong-an`.
- Mở Hub Chống lừa đảo `/an-tam` và chi tiết một kịch bản `/an-tam/kich-ban/gia-danh-cong-an`: kiểm tra dải cuộn ngang 10 kịch bản tải từ `/api/scenarios`, nhãn bước trùng hồ sơ và thẻ Thử thách hôm nay.
- Mở tra cứu nhanh `/lookup`: thử tra `0900 000 001`, `0000 1111 2222` và đường link mẫu để xác nhận ba trạng thái hiển thị cùng danh sách 10 kịch bản bên dưới.
- Mở quét mã QR `/scan` từ nút tròn giữa thanh điều hướng: thử chọn ảnh mã QR VietQR để điền sẵn thông tin sang `/transfer` và thử ảnh QR chứa link để chuyển sang `/lookup`.
- Mở chuyển tiền `/transfer`: kiểm tra bước chọn Ví khác hoặc ngân hàng chung (NH A tới NH F), bước nhập có tra cứu tự động dưới ô tài khoản, trò chuyện bong bóng với Trợ lý Second Look, thẻ kết luận có nút "Báo cáo số tài khoản này" và hai lựa chọn tự quyết.
- Mở lịch sử giao dịch `/transactions`: kiểm tra thẻ tổng quan tháng hiện tại, danh sách nhóm theo tháng và bấm vào một dòng gắn hồ sơ để mở `/cases/:id`.
- Mở `/cases`, `/cases/:id`, `/help`, `/share/demo-share-cong-an`, `/tai-hien`, `/ops`, `/me` và một đường dẫn sai để kiểm tra bố cục thẻ trắng bo tròn, không tràn ngang và đủ nhãn `MẪU MÔ PHỎNG` ở dữ liệu demo.

## Thử trên điện thoại thật

Làm trên hai máy: một Android mở bằng Chrome, một iPhone mở bằng Safari. Tắt Wi-Fi để chạy bằng 4G, vì giám khảo nhiều khả năng cũng mở bằng mạng di động.

1. Mở link sản phẩm. Trang chủ hiện trong vài giây với thanh tìm kiếm, thẻ số dư ví demo (bấm biểu tượng con mắt để ẩn hoặc hiện) và lưới tiện ích. Vào `/cases` rồi kéo xuống để tải lại trang, không bị lỗi 404.
2. Bấm "Xem hồ sơ mẫu" ở trang chủ. Hồ sơ "Người tự xưng công an" hiện mức Nguy hiểm, bước 4/5 và các câu đáng ngờ. Tiếp tục bấm "Xem cách dùng" hoặc mở `/?tour=1` để đi hết 4 bước hướng dẫn.
3. Mở Hub "Chống lừa đảo" (`/an-tam`) từ lưới tiện ích hoặc tab Tôi (`/me`). Lướt ngang các thẻ kịch bản, bấm vào một kịch bản để xem chi tiết từng bước, rồi trả lời một câu trong "Thử thách hôm nay".
4. Bấm vào thanh tìm kiếm ở trang chủ để mở `/lookup`. Tra thử số `0000 1111 2222` hoặc `0900 000 001` để xem kết quả đối chiếu từ các hồ sơ nghi vấn.
5. Chọn ảnh từ thư viện: vào Hồ sơ, Mở hồ sơ mới, đặt tên, chọn loại Ảnh chụp rồi chọn một ảnh chụp màn hình cuộc chat. Ảnh xem trước hiện kèm dung lượng tính bằng KB. Bấm "Gửi cho AI đọc", kết quả về trong khoảng 1 phút. Gửi thêm một ảnh có đánh dấu "Lưu ảnh này vào hồ sơ", ảnh đó hiện trong danh sách bằng chứng.
6. Quét mã QR: bấm nút tròn Quét QR ở giữa thanh điều hướng (`/scan`). Nếu trình duyệt không cấp quyền camera trên máy thử, bấm "Chọn ảnh QR" ở đáy màn hình, chọn một ảnh VietQR để kiểm tra tự điền sang màn chuyển tiền và thử lại trong `/cases/:id` với loại Mã QR.
7. Chuyển tiền 2 bước: vào `/transfer`, bấm mẫu "Chuyển 45 triệu cho người lạ" hoặc chọn ngân hàng chung rồi nhập số tài khoản `0000 1111 2222` để thấy cảnh báo tra cứu tự động bên dưới. Bấm Tiếp tục, trả lời bằng nút gợi ý và có một câu tự gõ trong khung chat bong bóng. Sau tối đa 3 câu phải thấy kết luận cùng hai nút "Hủy giao dịch" và "Tôi vẫn muốn chuyển". Thử thêm mẫu "Trả tiền hàng 150.000 đ", giao dịch này đi thẳng, trợ lý không hỏi.
8. Kiểm tra lịch sử giao dịch (`/transactions`): mở tab Giao dịch dưới thanh điều hướng. Số lượng giao dịch đã kiểm tra, tiền đã giữ lại từ giao dịch cảnh báo đã hủy và các nhóm theo tháng hiện khớp với vừa thao tác.
9. Bấm gọi điện: vào "Tôi vừa bị lừa" (`/help`), bấm "Gọi 1900 0000" và "Gọi 113". Máy mở trình quay số với số đã điền sẵn. Đừng bấm nút gọi thật, nhất là với 113. Số 1900 0000 là số giả lập.
10. Sao chép và chia sẻ: chọn một hồ sơ, bấm "Lập hướng dẫn và đơn tố giác", rồi bấm "Chép đơn" và dán vào ứng dụng ghi chú. Đơn đủ chữ, dấu tiếng Việt đúng. Bấm "Tải về" (Android lưu file `.txt`, iPhone mở file trong Safari để lưu vào ứng dụng Tệp). Bấm "Tạo link cho người thân" rồi "Gửi" hoặc "Chép link" để mở trang `/share/:token` trên máy còn lại và xác nhận không lộ số tài khoản hay số điện thoại.
11. Mở tab Tôi (`/me`) để kiểm tra mục "Tái hiện vụ thật" (`/tai-hien`) và "Đội vận hành chống gian lận" (`/ops`) lọc đúng theo cụm và trạng thái.
12. Vào `/about` (hoặc bấm biểu tượng tai nghe trên thanh đầu trang), mã commit trùng với mục Bản đang chạy bên dưới và nút kiểm tra `/api/health` trả kết quả ổn định.

Lỗi gặp được ghi lại kèm tên máy, trình duyệt và bước đang làm.

## Bản đang chạy

- Commit `e523ddc` (merge pull request #88), gắn tag `v1.0-submit`, bổ sung biến `LLM_REASONING_EFFORT` cho endpoint tương thích OpenAI. Đây là commit duy nhất sau mốc khóa code 01/12 thay đổi code chạy (#92 và #94 bên dưới chỉ sửa dữ liệu): tối 01/12 trammay trả 403 rồi ngừng hẳn, đội chuyển sang Gemini API chính thức và cần biến này để đặt mức suy luận `low`. Deploy sáng 02/12/2026 bằng `./deploy/deploy.sh main`, script báo `OK: /api/health trả 200, bản e523ddc đang chạy`.
- Máy chủ chạy AI thật (`USE_MOCK_AI=false`) trực tiếp trên Gemini API chính thức của Google với `LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `LLM_MODEL=gemini-4-hydrogen`, `LLM_REASONING_EFFORT=low`, `LLM_FALLBACK_MODEL=bedrock:us.amazon.nova-pro-v1:0` và `AWS_REGION=us-east-1`. Image `backend` có `/usr/bin/tesseract`.
- Kiểm tra sau khi deploy:
  - `https://vi-an-tam.kienhuy-dev.name.vn/api/health` trả `{"status":"ok"}` (HTTP 200), trang chủ trả HTTP 200.
  - Gọi trực tiếp `ai.llm.chat` từ trong container `backend` trả JSON hợp lệ trong 0,92 giây (`total_tokens=142` với `reasoning_effort=low`).
  - Chạy `ai.analyze.analyze_evidence` trên ảnh chụp thật `ai/testset/thucte/tt-lua-001.png` trong container `backend`: xong trong 8,06 giây, trả `risk_level=danger` từ model chính (`primary`, không rơi về dự phòng).
- Backend không bật log mức INFO, nên dòng `ocr_mask found=...` khi che thành công không hiện trong `docker compose logs`. Chỉ khi OCR lỗi, quá giờ hoặc thiếu `tesseract` mới có dòng cảnh báo `ocr_mask`.
- Bản đang chạy hiện là merge commit `3d53f39` (pull request #93), deploy lại bằng `./deploy/deploy.sh` lúc 00:19 ngày 03/12/2026, trước hạn nộp. Lần deploy trước đó lúc 00:08 vẫn dựng bản `7ad6b3e` (chỉ có #92), nên phải chạy lại. Sau lần chạy lại đã kiểm tra trên link thật: vụ shipper giả Lạng Sơn hiện "Đã khởi tố 7 bị can", và bản JS của trang Vụ thật có đủ các chỗ sửa của #94. So với `e523ddc`, phần code chỉ khác dữ liệu các vụ trong `frontend/src/data/replay/*.case.json`, qua hai pull request:
  - #92 (`7ad6b3e`): bài Công Luận đã có kết quả vụ giả kiểm sát viên Đà Nẵng (công an giữ khẩn cấp người nhận tiền chiều 26/11/2026), nên nhãn kết thúc đổi từ "Đã trình báo, chưa rõ kết quả" thành "Đã tạm giữ người nhận tiền".
  - #94 (`7dc1b26`): đối chiếu lại cả 9 vụ với bài báo nguồn, sửa 6 vụ có chi tiết sai hoặc bài không nêu. Lớn nhất là vụ shipper giả Lạng Sơn: khởi tố 7 bị can, không phải 8.

  Lời thoại, kết quả chấm của app, backend, module `ai/` và cấu hình không đổi, nên các số đo bên trên vẫn đúng. Commit `3d53f39` chỉ thêm tài liệu so với `7dc1b26`. Trang `/about` hiện mã `3d53f39`, khác tag `v1.0-submit` (`e523ddc`).
- Các commit khác sau `e523ddc` trên `main` chỉ cập nhật tài liệu và file mẫu cấu hình. Từ 03/12, `deploy.sh` tự từ chối chạy.

## Mốc thời gian

- 23:59 ngày 01/12/2026: khóa code. Có ba ngoại lệ: #88 ngày 02/12 đổi cấu hình model, #92 và #94 chỉ sửa dữ liệu các vụ trên trang Vụ thật (xem mục Bản đang chạy). Ngoài ba pull request này không merge thêm code.
- 23:59 ngày 03/12/2026: hạn nộp. Sau mốc này không sửa code và không deploy lại bản đang chạy ở link đã nộp. `deploy.sh` tự từ chối chạy sau mốc này. Máy sập thì chỉ khởi động lại container, không kéo code mới.
- Hết ngày 11/12/2026: link phải chạy liên tục. Giữ máy chạy đến hết 12/12 cho chắc, sau đó mới tắt.
