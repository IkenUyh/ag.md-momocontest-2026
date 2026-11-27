# Triển khai trên AWS

Frontend và backend chạy trên AWS bằng tài khoản sandbox BTC cấp, vùng `us-east-1` (N. Virginia). Tài khoản có 20$ cho cả máy chủ lẫn gọi model, phải chạy liên tục đến hết 11/12/2026.

## Đường dẫn

- Sản phẩm: `https://vi-an-tam.kienhuy-dev.name.vn`. Tên miền này trỏ CNAME về CloudFront `d9mogp2662kwg.cloudfront.net`, link CloudFront vẫn mở được và dùng làm dự phòng.
- Máy chủ đặt `PUBLIC_URL` và `FRONTEND_URL` theo tên miền riêng, nên link chia sẻ cho người thân cũng dùng tên miền này. `ALLOWED_ORIGINS` có cả hai tên miền.
- Trang thông tin bản dựng và nút kiểm tra máy chủ: `<link sản phẩm>/about`
- Kiểm tra backend: `<link sản phẩm>/api/health`, trả `{"status":"ok"}` với HTTP 200

## Kiến trúc

Một máy EC2 `t4g.small` (ARM, 2 GB RAM, thêm 2 GB swap) chạy Docker Compose với ba container:

- `postgres`: PostgreSQL 16, dữ liệu nằm trong Docker volume trên ổ EBS nên khởi động lại máy không mất.
- `backend`: FastAPI kèm module `ai/`, ảnh người dùng đồng ý lưu nằm trong volume `uploads`.
- `web`: nginx phục vụ bản build frontend và chuyển `/api/` sang backend.

CloudFront đứng trước máy EC2 và cấp HTTPS với tên miền `*.cloudfront.net`. Frontend và API cùng một tên miền, nên trình duyệt không chặn CORS. Cổng 80 của máy chỉ mở cho dải IP của CloudFront.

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
- CloudFront, AWS Budgets: khoảng 0$ ở lưu lượng của cuộc thi

Tổng khoảng 0,57$/ngày, tức khoảng 9,8$ nếu chạy 17 ngày từ 27/11 đến hết 12/12. Phần còn lại dành cho Bedrock. Theo giá Anthropic niêm yết, một lần phân tích ảnh tốn khoảng 0,001$ với Claude Haiku 5.5 và khoảng 0,026$ với Claude Sonnet 5.5. Model qua trammay.xyz không trừ vào 20$.

## Biến môi trường

Chỉ ghi giá trị thật vào `deploy/.env` trên máy chủ. Không commit file này và không dán key vào nhóm chat.

- `PUBLIC_URL`: link CloudFront, không có dấu `/` ở cuối. Được đưa vào bản build frontend thành `VITE_API_BASE_URL`.
- `ALLOWED_ORIGINS`: các domain được gọi API qua CORS, thường giống `PUBLIC_URL`.
- `FRONTEND_URL`: domain dùng để ghép link chia sẻ `/share/{token}`, thường giống `PUBLIC_URL`.
- `POSTGRES_PASSWORD`: mật khẩu Postgres trong Docker. `docker-compose.yml` ghép nó thành `DATABASE_URL` cho backend.
- `USE_MOCK_AI`: `true` để chạy AI giả, `false` để gọi model thật.
- `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`: model AI kiểu API OpenAI (hiện là trammay.xyz).
- `AWS_REGION`: vùng gọi Bedrock, mặc định `us-east-1`.
- `GOOGLE_SAFE_BROWSING_API_KEY`: tùy chọn.
- `RATE_LIMIT_AI_PER_MINUTE`, `RATE_LIMIT_WINDOW_SECONDS`: giới hạn lượt gọi endpoint AI theo IP người dùng, mặc định 20 lượt mỗi 60 giây.

`DATABASE_URL` và `UPLOAD_DIR` do `docker-compose.yml` đặt, không cần điền.

## Dựng lần đầu

Làm theo thứ tự. Đăng nhập console bằng user `Hackathon-042` và chọn vùng `us-east-1` ở góc phải trên trước mọi bước.

### 1. Tạo máy EC2

Vào EC2, chọn Launch instances rồi điền:

- Name: `momo-antiscam`
- Application and OS Images: Ubuntu Server 24.04 LTS, kiến trúc `64-bit (Arm)`
- Instance type: `t4g.small`
- Key pair: Create new key pair, loại ED25519, định dạng `.pem`, tên `momo-antiscam`. File tải về để ở `~/.ssh/momo-antiscam.pem` trên máy mình, chạy `chmod 600` và không gửi cho ai.
- Network settings: Create security group, chỉ giữ quy tắc SSH với nguồn là My IP. Quy tắc cổng 80 thêm ở bước 3.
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
- Source: Custom, chọn prefix list `com.amazonaws.global.cloudfront.origin-facing`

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

Vào CloudFront, Create distribution:

- Nếu console hỏi chọn gói giá, chọn gói miễn phí hoặc trả theo dung lượng dùng. Không chọn gói trả phí hằng tháng.
- Origin domain: Public IPv4 DNS ở bước 2. Protocol: HTTP only, port 80.
- Origin response timeout: 60 giây. Mặc định là 30 giây, trong khi phân tích bằng chứng có thể mất gần 60 giây.
- Default cache behavior: Viewer protocol policy là Redirect HTTP to HTTPS, Allowed HTTP methods là GET, HEAD, Cache policy là `CachingOptimized`.
- Web Application Firewall: chọn không bật. WAF tính phí riêng.

Sau khi tạo xong, vào tab Behaviors, Create behavior cho API:

- Path pattern: `/api/*`
- Viewer protocol policy: Redirect HTTP to HTTPS
- Allowed HTTP methods: GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE
- Cache policy: `CachingDisabled`
- Origin request policy: `AllViewerExceptHostHeader`, để header `X-Device-Id` và các header khác tới được backend

Ghi lại Distribution domain name (dạng `d1234abcd.cloudfront.net`). Đây là link sản phẩm. CloudFront mất vài phút để chuyển sang trạng thái Deployed.

### 6. Điền biến môi trường và deploy

Trên máy chủ:

```bash
cd ~/app
cp deploy/.env.example deploy/.env
openssl rand -hex 24   # dán kết quả vào POSTGRES_PASSWORD
nano deploy/.env       # điền PUBLIC_URL, ALLOWED_ORIGINS, FRONTEND_URL bằng https://<domain CloudFront>
chmod 600 deploy/.env
./deploy/deploy.sh
```

Lần đầu nên để `USE_MOCK_AI=true` để kiểm tra luồng trước. Khi đã có key model thì điền `LLM_*`, đổi `USE_MOCK_AI=false` rồi chạy lại `./deploy/deploy.sh`.

### 7. Cảnh báo chi tiêu

Vào Billing and Cost Management, Budgets, Create budget, chọn Customize (advanced), Cost budget:

- Period: Annually. Chọn theo năm để chi phí tháng 11 và tháng 12 cộng dồn vào một budget. Nếu chọn Monthly, budget về 0 vào ngày 01/12.
- Budget amount: 20 USD
- Alert thresholds: ba ngưỡng theo Absolute value với Actual cost là 5, 10 và 15 USD
- Email recipients: email của cả ba thành viên

Dữ liệu chi phí của AWS trễ vài giờ, nên cảnh báo cũng đến chậm tương ứng.

### 8. Sao lưu và theo dõi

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

## Vận hành

- Xem log: `docker compose -f deploy/docker-compose.yml --env-file deploy/.env logs --tail=100 backend`
- Khởi động lại khi máy treo: `docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d`. Container tự chạy lại khi máy khởi động lại.
- Chi phí chạm mốc 15$: đổi `LLM_*` về trammay.xyz hoặc đặt `USE_MOCK_AI=true`, rồi khởi động lại container `backend` như trên. Link vẫn chạy.
- Khôi phục dữ liệu từ bản sao lưu: `gunzip -c ~/backups/<file>.sql.gz | docker compose -f deploy/docker-compose.yml --env-file deploy/.env exec -T postgres psql -U momo -d momo_antiscam`

Khi khởi động, backend tự tạo bảng nếu chưa có và nạp 3 hồ sơ demo (`demo-cong-an`, `demo-dau-tu`, `demo-an-toan`) cùng 2 link chia sẻ mẫu, không ghi đè dữ liệu đã có. Hồ sơ demo không nhận thêm bằng chứng, để người dùng thử không làm hỏng dữ liệu mẫu.

Backend giới hạn các endpoint gọi AI theo IP người dùng. CloudFront ghi IP người dùng vào cuối header `X-Forwarded-For`, nginx chuyển nguyên header đó sang backend, và backend đọc phần tử cuối. Vượt ngưỡng thì API trả `429 RATE_LIMITED`.

## Kiểm tra sau khi deploy

Trên máy của mình, chạy `git log -p` và kiểm tra không có key, mật khẩu hay file `.env` nào trong lịch sử commit.

## Thử trên điện thoại thật

Làm trên hai máy: một Android mở bằng Chrome, một iPhone mở bằng Safari. Tắt Wi-Fi để chạy bằng 4G, vì giám khảo nhiều khả năng cũng mở bằng mạng di động.

1. Mở link sản phẩm. Trang chủ hiện trong vài giây. Vào `/cases` rồi kéo xuống để tải lại trang, không bị lỗi 404.
2. Bấm "Xem hồ sơ mẫu" ở trang chủ. Hồ sơ "Người tự xưng công an" hiện mức Nguy hiểm, bước 3/5 và các câu đáng ngờ.
3. Chọn ảnh từ thư viện: vào Hồ sơ, Mở hồ sơ mới, đặt tên, chọn loại Ảnh chụp rồi chọn một ảnh chụp màn hình cuộc chat. Ảnh xem trước hiện kèm dung lượng tính bằng KB. Bấm "Gửi cho AI đọc", kết quả về trong khoảng 1 phút. Gửi thêm một ảnh có đánh dấu "Lưu ảnh này vào hồ sơ", ảnh đó hiện trong danh sách bằng chứng.
4. Camera quét QR: trong cùng hồ sơ, chọn loại Mã QR rồi bấm "Chọn ảnh có mã QR". Android chọn Máy ảnh, iPhone chọn Chụp ảnh, rồi chụp một mã QR in ra giấy hoặc hiện trên màn hình máy khác. Nội dung mã tự điền vào ô bên dưới. Thử thêm một lần với ảnh QR có sẵn trong thư viện.
5. Chuyển tiền: bấm mẫu "Chuyển 45 triệu cho người lạ" rồi Tiếp tục. Trả lời bằng nút gợi ý, có một câu tự gõ. Sau tối đa 3 câu phải thấy kết luận cùng hai nút "Hủy giao dịch" và "Tôi vẫn muốn chuyển". Thử thêm mẫu "Trả tiền hàng 150.000 đ", giao dịch này đi thẳng, trợ lý không hỏi.
6. Bấm gọi điện: vào "Bị lừa?", bấm "Gọi 1900 0000" và "Gọi 113". Máy mở trình quay số với số đã điền sẵn. Đừng bấm nút gọi thật, nhất là với 113. Số 1900 0000 là số giả lập.
7. Sao chép: chọn một hồ sơ, bấm "Lập hướng dẫn và đơn tố giác", rồi bấm "Chép đơn" và dán vào ứng dụng ghi chú. Đơn đủ chữ, dấu tiếng Việt đúng. Bấm "Tải về": Android lưu file `.txt`, iPhone mở file trong Safari để lưu vào ứng dụng Tệp.
8. Chia sẻ: bấm "Tạo link cho người thân" rồi "Gửi". Bảng chia sẻ của điện thoại hiện ra. Bấm "Chép link" rồi mở link đó trên máy còn lại. Trang tóm tắt mở được và không có số tài khoản hay số điện thoại.
9. Ở dòng cuối trang chủ, bấm "Xem danh sách hồ sơ". Danh sách của đội vận hành hiện ra và các nút lọc chạy đúng.
10. Vào `/about`, mã commit trùng với mục "Bản đang chạy" bên dưới.

Lỗi gặp được ghi lại kèm tên máy, trình duyệt và bước đang làm.

## Mốc thời gian

- 23:59 ngày 01/12/2026: khóa code.
- 23:59 ngày 03/12/2026: hạn nộp. Sau mốc này không sửa code và không deploy lại bản đang chạy ở link đã nộp. `deploy.sh` tự từ chối chạy sau mốc này. Máy sập thì chỉ khởi động lại container, không kéo code mới.
- Hết ngày 11/12/2026: link phải chạy liên tục. Giữ máy chạy đến hết 12/12 cho chắc, sau đó mới tắt.
