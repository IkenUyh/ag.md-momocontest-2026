# Hợp đồng API

Bản nháp ngày 25/11/2026 do Kiến Huy viết, gửi Nguyễn Huy (backend) và Wuang (AI) xem lại. Khi file này khác với prompt hay tin nhắn trong nhóm, file này đúng. Muốn đổi gì thì sửa file này qua pull request rồi báo trong nhóm.

Phần schema phân tích của AI chờ Wuang xác nhận. Lúc viết bản này, `ai/` chưa có schema đầu ra nào của Wuang, nên kiểu `Analysis` bên dưới là hình dạng đề xuất. Khi Wuang chốt tên trường, sửa mục "Phân tích của AI" và `frontend/src/api/types.ts` cùng lúc.

Bản TypeScript của mọi kiểu trong file này nằm ở `frontend/src/api/types.ts`.

## Quy ước đã chốt ngày 24/11

- Tên trường JSON dùng snake_case.
- Ngày giờ là chuỗi ISO 8601 có múi giờ +07:00, ví dụ `2026-11-23T09:12:00+07:00`.
- Không đăng nhập. Mọi request gửi header `X-Device-Id`, là mã UUID ngẫu nhiên FE tạo một lần và lưu trên trình duyệt. BE chỉ trả hồ sơ của mã đó, riêng hồ sơ demo (`is_demo: true`) thì ai cũng thấy.
- Thêm bằng chứng xử lý đồng bộ: request chờ AI phân tích xong rồi mới trả kết quả. FE đặt timeout 60 giây cho request này.
- Ảnh gửi bằng `multipart/form-data`.
- Ở checkpoint 2, mỗi câu hỏi kèm 2–4 câu trả lời gợi ý (`suggested_answers`). Người dùng vẫn gõ tự do được.
- Link chia sẻ cho người thân hết hạn sau 7 ngày.
- `GET /api/ops/cases` công khai và chỉ trả dữ liệu đã che bớt.
- Lỗi trả về dạng `{"error": {"code": "...", "message": "..."}}`. `message` viết bằng tiếng Việt, lời lẽ bình tĩnh, vì FE hiện thẳng lên giao diện.

## Quy ước thêm trong bản nháp này

Các mục dưới chưa ai chốt. Ai thấy không ổn thì ghi vào cuối file, mục "Cần quyết định".

- Mọi đường dẫn bắt đầu bằng `/api`. Biến `VITE_API_BASE_URL` của FE chỉ chứa gốc, ví dụ `http://localhost:8000`.
- Số tiền là số nguyên, đơn vị đồng.
- Mức rủi ro (`RiskLevel`) có ba giá trị: `safe` (An toàn), `check` (Cần kiểm tra), `danger` (Nguy hiểm). FE tự dịch sang chữ hiển thị.
- Trường không có giá trị thì trả `null`, không bỏ trường đi. Mảng rỗng thì trả `[]`.
- Mã hồ sơ, bằng chứng, giao dịch là chuỗi. BE tự chọn định dạng (UUID hay chuỗi ngắn đều được), FE không đọc nghĩa trong mã.
- BE phải bật CORS cho domain FE và cho phép header `X-Device-Id`.
- FastAPI mặc định trả lỗi 422 dạng `{"detail": [...]}`. BE cần thêm exception handler để mọi lỗi, kể cả lỗi kiểm tra dữ liệu, đều về đúng dạng `{error: {code, message}}`.

## Kiểu dữ liệu

### Kênh liên lạc

`Channel` là một trong `zalo`, `messenger`, `sms`, `call`, `other`. Đây chỉ là nhãn dữ liệu, giao diện không dùng logo hay màu của các ứng dụng này.

### Phân tích của AI (chờ Wuang xác nhận)

`Analysis` là kết quả AI trả cho một bằng chứng, và cũng là dạng của phân tích tổng hợp trên cả hồ sơ.

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `messages` | `{sender: "me" \| "other", text, step_index, sent_at}[]` | Các tin nhắn AI đọc ra, theo thứ tự. `step_index` là bước kịch bản (số hoặc `null`), `sent_at` là giờ đọc được trên ảnh (hoặc `null`). BE dùng hai trường này dựng `timeline` |
| `entities` | `{amounts: number[], accounts: string[], links: string[], phones: string[]}` | Số tiền, số tài khoản, link, số điện thoại tìm thấy |
| `scenario` | `{id, name, confidence}` hoặc `null` | Kịch bản lừa đảo khớp nhất. `id` trùng tên file trong `ai/scenarios/`, `confidence` từ 0 đến 1 |
| `current_step` | `{index, total, name}` hoặc `null` | Bước hiện tại trong kịch bản, `index` đếm từ 1 |
| `next_step_prediction` | chuỗi hoặc `null` | Bước kế tiếp lấy từ thư viện kịch bản (không do model viết). `null` khi không rõ bước hiện tại hoặc đã ở bước cuối của kịch bản |
| `flagged_sentences` | `{quote, tactic, explanation}[]` | Câu đáng ngờ trích nguyên văn, tên chiêu thao túng, lời giải thích ngắn |
| `risk_level` | `RiskLevel` | Mức rủi ro |
| `advice` | `string[]` | Lời khuyên, mỗi phần tử một câu |
| `verification_question` | chuỗi hoặc `null` | Câu người dùng có thể hỏi lại người lạ để tự kiểm chứng |
| `link_checks` | `{url, verdict, reason}[]` | Kết quả xét từng link. `verdict` là `safe`, `suspicious`, `dangerous` hoặc `unknown` |
| `analysis_source` | `"primary" \| "fallback"` | Nguồn phân tích: `"primary"` từ model chính, `"fallback"` khi dùng model dự phòng (khi đó `flagged_sentences` trả `[]`) |

Ví dụ:

```json
{
  "messages": [
    { "sender": "other", "text": "Vụ án đang điều tra bí mật. Tuyệt đối không được kể với người nhà, kể cả con cái." },
    { "sender": "me", "text": "Vậy giờ tôi phải làm gì?" },
    { "sender": "other", "text": "Bà cài ứng dụng theo link này để khai báo: http://bocongan-xacminh.example/khai-bao" }
  ],
  "entities": { "amounts": [], "accounts": [], "links": ["http://bocongan-xacminh.example/khai-bao"], "phones": [] },
  "scenario": { "id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.91 },
  "current_step": { "index": 3, "total": 5, "name": "Đe dọa, ép giữ bí mật" },
  "next_step_prediction": "Kẻ gian sẽ đòi bà chuyển tiền vào một \"tài khoản tạm giữ\" để chứng minh trong sạch.",
  "flagged_sentences": [
    {
      "quote": "Tuyệt đối không được kể với người nhà, kể cả con cái.",
      "tactic": "Cô lập nạn nhân",
      "explanation": "Kẻ gian sợ người nhà phát hiện nên bắt giữ bí mật."
    }
  ],
  "risk_level": "danger",
  "advice": ["Không cài ứng dụng từ link lạ, không đọc mã OTP cho bất kỳ ai."],
  "verification_question": "Anh gửi giấy mời có số công văn, tôi sẽ mang đến công an phường đối chiếu trước đã.",
  "link_checks": [
    {
      "url": "http://bocongan-xacminh.example/khai-bao",
      "verdict": "dangerous",
      "reason": "Tên miền không phải của cơ quan nhà nước (.gov.vn)."
    }
  ]
}
```

### Bằng chứng (`Evidence`)

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | chuỗi | |
| `kind` | `image`, `text`, `link` hoặc `qr` | |
| `created_at` | ISO 8601 | Lúc người dùng thêm bằng chứng |
| `preview` | chuỗi hoặc `null` | Đoạn văn bản ngắn (tối đa 120 ký tự), hoặc URL ảnh khi người dùng đồng ý lưu ảnh. `null` khi là ảnh không được lưu |
| `image_stored` | boolean | Ảnh có được lưu trên máy chủ không |
| `analysis` | `Analysis` | Phân tích riêng cho bằng chứng này |

### Hồ sơ (`Case` và `CaseSummary`)

`CaseSummary` dùng trong danh sách:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | chuỗi | |
| `title` | chuỗi | Người dùng tự đặt, ví dụ "Người tự xưng công an" |
| `channel` | `Channel` | |
| `created_at`, `updated_at` | ISO 8601 | `updated_at` là lúc thêm bằng chứng gần nhất |
| `risk_level` | `RiskLevel` | Mức cao nhất từng gặp trong hồ sơ |
| `scenario` | `{id, name, confidence}` hoặc `null` | |
| `current_step` | `{index, total, name}` hoặc `null` | |
| `evidence_count` | số | |
| `is_demo` | boolean | Hồ sơ demo ai cũng thấy |

`Case` (chi tiết) có mọi trường của `CaseSummary` trừ `evidence_count`, thêm:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `evidence` | `Evidence[]` | Theo thứ tự thêm vào |
| `analysis` | `Analysis` hoặc `null` | Phân tích tổng hợp trên toàn bộ bằng chứng. `null` khi chưa có bằng chứng |
| `timeline` | `TimelineItem[]` | Dòng thời gian gộp từ mọi bằng chứng |
| `predictions` | `Prediction[]` | Danh sách dự đoán bước tiếp theo, mới nhất đứng trước |
| `isolation` | `IsolationAlert` hoặc `null` | Có khi kẻ gian dặn giữ bí mật, cấm báo người nhà |

`IsolationAlert` do luật cứng ở backend tạo (`app/services/isolation.py`), không phải AI:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `reason` | `message`, `answer` hoặc `step` | `message`: tin của kẻ gian hoặc câu AI đánh dấu có lời dặn giữ bí mật. `answer`: câu người dùng trả lời CP2 cho biết bị dặn không kể với ai. `step`: hồ sơ đã tới bước cô lập của kịch bản (bước 3 giả danh công an, bước 5 tình cảm qua mạng, bước 2 bắt cóc online). Xét theo thứ tự này |
| `quote` | chuỗi hoặc `null` | Câu trích (tối đa 200 ký tự), `null` khi `reason` là `step` |
| `step` | `{index, total, name}` hoặc `null` | Bước hiện tại của hồ sơ |

`Prediction`:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `text` | chuỗi | Nội dung bước tiếp theo đã dự đoán |
| `created_at` | ISO 8601 | Thời điểm báo dự đoán |
| `status` | `pending`, `confirmed` hoặc `missed` | Trạng thái đối chiếu với bằng chứng tiếp theo |
| `confirmed_at` | ISO 8601 hoặc `null` | Thời điểm bằng chứng mới xác nhận dự đoán |
| `confirmed_by_evidence_id` | chuỗi hoặc `null` | Mã bằng chứng đã xác nhận dự đoán |

`TimelineItem`:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `evidence_id` | chuỗi | Tin nhắn này lấy từ bằng chứng nào |
| `sender` | `me` hoặc `other` | |
| `text` | chuỗi | |
| `sent_at` | ISO 8601 hoặc `null` | Giờ gửi nếu AI đọc được trên ảnh |
| `step_index` | số hoặc `null` | Tin nhắn thuộc bước nào của kịch bản |
| `flagged` | boolean | Tin nhắn có chứa câu đáng ngờ không |

## Các endpoint

Mọi request đều gửi header `X-Device-Id`. Thiếu header thì BE trả 400 `MISSING_DEVICE_ID`. Các mã lỗi chung (`MISSING_DEVICE_ID`, `RATE_LIMITED`, `INTERNAL_ERROR`) không nhắc lại ở từng endpoint.

### POST /api/cases

Tạo hồ sơ mới, chưa có bằng chứng.

Request:

```json
{ "title": "Người tự xưng công an", "channel": "zalo" }
```

Response 201: một `Case` với `evidence: []`, `analysis: null`, `timeline: []`, `risk_level: "safe"`.

```json
{
  "id": "case-01",
  "title": "Người tự xưng công an",
  "channel": "zalo",
  "created_at": "2026-11-23T09:10:00+07:00",
  "updated_at": "2026-11-23T09:10:00+07:00",
  "risk_level": "safe",
  "scenario": null,
  "current_step": null,
  "is_demo": false,
  "evidence": [],
  "analysis": null,
  "timeline": [],
  "predictions": []
}
```

Lỗi: 422 `VALIDATION_ERROR` khi `title` rỗng hoặc dài quá 80 ký tự, hoặc `channel` sai.

### GET /api/cases

Danh sách hồ sơ của thiết bị này cộng các hồ sơ demo, mới cập nhật đứng trước.

Response 200:

```json
{
  "items": [
    {
      "id": "demo-cong-an",
      "title": "Người tự xưng công an",
      "channel": "zalo",
      "created_at": "2026-11-23T09:10:00+07:00",
      "updated_at": "2026-11-23T10:06:00+07:00",
      "risk_level": "danger",
      "scenario": { "id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.91 },
      "current_step": { "index": 3, "total": 5, "name": "Đe dọa, ép giữ bí mật" },
      "evidence_count": 2,
      "is_demo": true
    }
  ]
}
```

### GET /api/cases/{id}

Chi tiết hồ sơ kèm bằng chứng, phân tích tổng hợp và dòng thời gian.

Response 200: một `Case`. Ví dụ rút gọn (bản đầy đủ xem `frontend/src/api/mocks/data.ts`, hồ sơ `demo-cong-an`):

```json
{
  "id": "demo-cong-an",
  "title": "Người tự xưng công an",
  "channel": "zalo",
  "created_at": "2026-11-23T09:10:00+07:00",
  "updated_at": "2026-11-23T10:06:00+07:00",
  "risk_level": "danger",
  "scenario": { "id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.91 },
  "current_step": { "index": 3, "total": 5, "name": "Đe dọa, ép giữ bí mật" },
  "is_demo": true,
  "evidence": [
    {
      "id": "ev-cong-an-2",
      "kind": "image",
      "created_at": "2026-11-23T10:05:00+07:00",
      "preview": "/mock/chat-cong-an.svg",
      "image_stored": true,
      "analysis": { "...": "một Analysis như ví dụ ở trên" }
    }
  ],
  "analysis": { "...": "Analysis tổng hợp" },
  "timeline": [
    {
      "evidence_id": "ev-cong-an-2",
      "sender": "other",
      "text": "Vụ án đang điều tra bí mật. Tuyệt đối không được kể với người nhà, kể cả con cái.",
      "sent_at": null,
      "step_index": 3,
      "flagged": true
    }
  ],
  "predictions": [
    {
      "text": "Kẻ gian sẽ đòi bà chuyển tiền vào một \"tài khoản tạm giữ\" để chứng minh trong sạch.",
      "created_at": "2026-11-23T10:05:00+07:00",
      "status": "pending",
      "confirmed_at": null,
      "confirmed_by_evidence_id": null
    }
  ]
}
```

Lỗi: 404 `CASE_NOT_FOUND` khi không có hồ sơ, hoặc hồ sơ thuộc thiết bị khác và không phải demo. BE không phân biệt hai trường hợp này, để không lộ là hồ sơ có tồn tại.

### DELETE /api/cases/{id}

Xóa vĩnh viễn một hồ sơ thuộc thiết bị gửi request (`X-Device-Id`), kèm ảnh đã lưu trên đĩa, bằng chứng, link chia sẻ, báo cáo, `predictions` và `case_entities`. Các giao dịch trong `transfers` vẫn được giữ lại nhưng bỏ liên kết tới hồ sơ (`case_id` về `null`).

Response 204: không có body.

Lỗi:

- 404 `CASE_NOT_FOUND` khi không có hồ sơ, hoặc hồ sơ thuộc thiết bị khác và không phải demo.
- 422 `VALIDATION_ERROR` khi gọi xóa hồ sơ demo (`is_demo: true`).

### POST /api/cases/{id}/evidence

Thêm một bằng chứng. Request chờ AI phân tích xong mới trả, FE timeout 60 giây.

Request dùng `multipart/form-data` cho mọi loại bằng chứng, để BE chỉ cần một cách đọc:

| Trường form | Khi nào | Ý nghĩa |
|---|---|---|
| `kind` | luôn có | `image`, `text`, `link` hoặc `qr` |
| `file` | `kind=image` | Ảnh JPEG, PNG hoặc WebP, tối đa 10 MB |
| `store_image` | `kind=image` | `"true"` nếu người dùng đồng ý lưu ảnh, `"false"` nếu không. Khi `"false"`, BE chỉ đưa ảnh cho AI đọc rồi bỏ, không ghi xuống đĩa. Ảnh đã lưu tự xóa sau 30 ngày (`image_stored` về `false`, `preview` về `null`) |
| `content` | `kind` khác `image` | Văn bản dán vào, một link, hoặc nội dung FE giải mã từ mã QR |

Response 200: bằng chứng vừa thêm và hồ sơ đã cập nhật, để FE vẽ lại màn hình hồ sơ mà không phải gọi thêm `GET`.

```json
{
  "evidence": {
    "id": "ev-cong-an-2",
    "kind": "image",
    "created_at": "2026-11-23T10:05:00+07:00",
    "preview": "/mock/chat-cong-an.svg",
    "image_stored": true,
    "analysis": { "...": "Analysis của riêng bằng chứng này" }
  },
  "case": { "...": "Case đầy đủ sau khi gộp bằng chứng mới" }
}
```

Lỗi:

- 404 `CASE_NOT_FOUND`.
- 422 `VALIDATION_ERROR` khi thiếu `kind`, thiếu `file` hoặc `content`, hoặc `content` rỗng.
- 413 `FILE_TOO_LARGE` khi ảnh quá 10 MB.
- 415 `UNSUPPORTED_FILE` khi không phải ảnh JPEG, PNG, WebP.
- 422 `IMAGE_UNREADABLE` khi ảnh bị hỏng, cắt cụt hoặc quá nhỏ nên không đọc được.
- 503 `AI_UNAVAILABLE` khi dịch vụ AI lỗi hoặc hết hạn mức.
- 504 `AI_TIMEOUT` khi AI chạy quá 55 giây. BE nên tự cắt ở 55 giây để kịp trả lỗi tiếng Việt trước khi FE hết 60 giây.

Khi AI lỗi, BE không lưu bằng chứng, để người dùng gửi lại mà không bị trùng.

### POST /api/transfers/check

Bắt đầu kiểm tra một giao dịch trên màn hình chuyển tiền giả lập. Luật cứng xét trước, giao dịch bình thường đi thẳng.

Request:

```json
{
  "amount": 45000000,
  "recipient_name": "TRAN VAN GIA",
  "recipient_account": "0000 1111 2222",
  "note": "chuyen tien xac minh ho so",
  "case_id": null
}
```

`case_id` có thể bỏ hoặc để `null`. Khi người dùng chuyển tiền từ trong một hồ sơ, FE gửi kèm để AI dùng ngữ cảnh hồ sơ. Khi `case_id` để `null` nhưng `recipient_account` trùng số tài khoản trong một hồ sơ của cùng thiết bị, BE tự gắn hồ sơ đó vào giao dịch.

Response 200 có một trong ba dạng, phân biệt bằng `status`.

Đi thẳng:

```json
{ "transfer_id": "tr-01", "status": "pass" }
```

Hỏi thêm. `question_number` từ 1 đến 3, `suggested_answers` có 2–4 câu:

```json
{
  "transfer_id": "tr-02",
  "status": "question",
  "question_number": 1,
  "question": "Bạn có quen người nhận ngoài đời không, hay chỉ nói chuyện qua mạng hoặc điện thoại?",
  "suggested_answers": [
    "Người thân, tôi đã gọi điện xác nhận",
    "Chỉ quen qua mạng",
    "Người này tự xưng là công an hoặc nhân viên ngân hàng",
    "Tôi không muốn trả lời"
  ]
}
```

Kết luận:

```json
{
  "transfer_id": "tr-02",
  "status": "verdict",
  "verdict": {
    "risk_level": "danger",
    "scenario": { "id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.64 },
    "explanation": "Bạn chỉ quen người nhận qua mạng và đang bị giục chuyển gấp, dặn giữ bí mật. Đây là dấu hiệu hay gặp của lừa đảo giả danh. Bạn nên dừng lại, gọi cho người thân trước khi quyết định.",
    "request_screenshot": true,
    "case_id": "case-07",
    "fallback": false,
    "seen_in_cases": 1,
    "seen_scenarios": [
      {
        "id": "dau-tu-sinh-loi",
        "name": "Lừa đầu tư sinh lời cao",
        "count": 1,
        "furthest_step": { "index": 4, "total": 5, "name": "Đòi nạp thêm mới cho rút" }
      }
    ]
  }
}
```

`seen_scenarios` chia `seen_in_cases` theo kịch bản của các hồ sơ đó (tổng `count` bằng `seen_in_cases`), kèm bước xa nhất từng kịch bản đã tới. Hồ sơ chưa nhận ra kịch bản có `id: null`, `name: "Chưa nhận ra kịch bản"`. Chỉ có tên kịch bản và bước, không có nội dung hồ sơ của người khác. Mảng rỗng khi `seen_in_cases` bằng 0.

Trong `verdict`, `request_screenshot: true` nghĩa là FE xin người dùng ảnh chụp chat rồi gửi vào `POST /api/cases/{case_id}/evidence`. `case_id` là hồ sơ BE tự mở khi giao dịch đáng ngờ, hoặc hồ sơ FE gửi lên, có thể `null`. `seen_in_cases` là số hồ sơ khác trên mọi thiết bị có mức `check` hoặc `danger` chứa cùng số tài khoản nhận. API chỉ trả con số này, không lộ dữ liệu của hồ sơ người khác. Hồ sơ không phải mẫu mà chứa số tài khoản, số điện thoại hoặc tên miền của hồ sơ mẫu (lượt thử dùng dữ liệu mẫu) không được tính ở đây, cũng không hiện ở `GET /api/ops/cases`, `GET /api/ops/clusters` và trang tra cứu, nhưng vẫn nằm trong danh sách hồ sơ của chính thiết bị đó. Khi `seen_in_cases` từ 1 trở lên thì `risk_level` tối thiểu là `check`. `isolation` (`IsolationAlert` hoặc `null`) xét hồ sơ gắn với giao dịch và các câu trả lời CP2; khi có thì `risk_level` cũng tối thiểu là `check`, và FE hiện khối gợi ý gọi người thân trước khi chuyển. Trường `fallback: true` báo kết luận này được tạo từ luật cứng dự phòng khi model AI lỗi hoặc quá giờ.

Dù kết luận là gì, người dùng vẫn tự chọn chuyển hay hủy. Không có trạng thái chặn.

Lỗi: 422 `VALIDATION_ERROR` khi `amount` không phải số nguyên dương hoặc thiếu người nhận. 404 `CASE_NOT_FOUND` khi `case_id` sai. Khi AI lỗi hoặc quá giờ ở lượt kiểm tra, BE trả kết luận `verdict` dùng luật cứng với `fallback: true` thay vì 503 hoặc 504.

### POST /api/transfers/{id}/answer

Gửi câu trả lời cho câu hỏi vừa nhận. `answer` là một câu gợi ý hoặc chữ người dùng tự gõ.

Request:

```json
{ "answer": "Chỉ quen qua mạng" }
```

Response 200: cùng dạng với `POST /api/transfers/check`, tức là câu hỏi tiếp (`question`) hoặc kết luận (`verdict`). Sau câu thứ 3, BE bắt buộc trả `verdict`. Khi AI lỗi hoặc quá giờ, BE trả `verdict` dùng luật cứng với `fallback: true`.

Lỗi: 404 `TRANSFER_NOT_FOUND`. 409 `TRANSFER_FINISHED` khi giao dịch đã có kết luận hoặc đã `pass`. 422 `VALIDATION_ERROR` khi `answer` rỗng hoặc dài quá 500 ký tự.

### GET /api/transfers

Danh sách giao dịch đã kiểm tra của thiết bị gửi header `X-Device-Id`, mới nhất đứng trước, phân trang theo con trỏ `limit` và `cursor`.

Tham số query:

- `limit`: số dòng mỗi trang, từ 1 đến 100, mặc định 20.
- `cursor`: chuỗi con trỏ lấy từ `next_cursor` của trang trước. Bỏ trống ở trang đầu.

Response 200:

```json
{
  "items": [
    {
      "id": "tr-02",
      "created_at": "2026-11-28T17:15:00+07:00",
      "amount": 45000000,
      "recipient_name": "TRAN VAN GIA",
      "recipient_account": "******2222",
      "status": "verdict",
      "risk_level": "danger",
      "scenario": { "id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.64 },
      "case_id": "case-07",
      "outcome": "cancelled"
    }
  ],
  "next_cursor": null
}
```

`recipient_account` luôn được che thành 4 chữ số cuối (`******2222`). `risk_level` và `scenario` lấy từ kết luận nếu giao dịch đã tới bước kết luận, nếu chưa thì là `null`. `outcome` nhận `"sent"`, `"cancelled"`, `"scheduled"` (chuyển chậm, đang chờ) hoặc `null` khi người dùng chưa chọn. `scheduled_at` là giờ tiền đi của giao dịch chuyển chậm, `null` nếu không hẹn. Giao dịch `scheduled` đã qua giờ hẹn được trả về là `"sent"`.

Lỗi: 422 `VALIDATION_ERROR` khi `limit` ngoài khoảng 1 đến 100 hoặc `cursor` không hợp lệ.

### POST /api/transfers/{id}/outcome

Lưu quyết định cuối cùng của người dùng sau khi kiểm tra giao dịch (chuyển hoặc hủy).

Request:

```json
{ "outcome": "cancelled" }
```

`outcome` nhận `"sent"`, `"cancelled"` hoặc `"scheduled"`.

`"scheduled"` là chuyển chậm: tiền chờ `DELAYED_TRANSFER_SECONDS` (mặc định 900 giây, tức 15 phút) rồi mới đi. Kẻ gian thắng nhờ giục chuyển ngay, nên khoảng chờ cho người dùng thời gian gọi người thân và tự kiểm chứng. Trong lúc chờ, gửi `"cancelled"` để hủy hoặc `"sent"` để chuyển ngay. Gửi lại `"scheduled"` không dời giờ hẹn. Không cần tác vụ nền: mỗi lần đọc giao dịch, máy chủ so giờ hẹn với giờ hiện tại.

Response 200: một phần tử giao dịch giống một dòng trong `GET /api/transfers`.

Lỗi: 404 `TRANSFER_NOT_FOUND` khi không có giao dịch hoặc giao dịch thuộc thiết bị khác. 409 `TRANSFER_ALREADY_SENT` khi hủy một giao dịch chuyển chậm đã qua giờ hẹn. 422 `VALIDATION_ERROR` khi `outcome` sai giá trị.

### POST /api/cases/{id}/report

Hướng dẫn giờ vàng và đơn tố giác soạn sẵn từ hồ sơ.

Request (mọi trường đều tùy chọn, body có thể là `{}`):

```json
{ "lost_amount": 45000000, "transferred_at": "2026-11-23T10:30:00+07:00" }
```

Response 200:

```json
{
  "golden_hour_steps": [
    {
      "order": 1,
      "title": "Gọi ngay tổng đài ví để tra soát giao dịch",
      "detail": "Báo số tiền 45.000.000đ, giờ chuyển và tài khoản nhận để ví hỗ trợ tra soát, tạm khóa nếu còn kịp.",
      "contact": "Tổng đài ví (giả lập): 1900 0000"
    },
    {
      "order": 4,
      "title": "Trình báo công an nơi gần nhất",
      "detail": "Mang theo đơn tố giác soạn sẵn bên dưới, giấy tờ tùy thân và điện thoại còn giữ tin nhắn.",
      "contact": "Công an phường, xã nơi bạn ở. Khẩn cấp gọi 113."
    }
  ],
  "complaint_text": "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM\nĐộc lập - Tự do - Hạnh phúc\n\nĐƠN TỐ GIÁC TỘI PHẠM\n...",
  "ops_summary": "Hồ sơ demo-cong-an, kịch bản Giả danh công an điều tra, bước 4/5. Tài khoản nhận 0000 1111 2222. Số tiền 45.000.000đ.",
  "fallback": false
}
```

`contact` có thể vắng mặt. `complaint_text` là văn bản thuần, xuống dòng bằng `\n`, chỗ người dùng tự điền để trong ngoặc vuông như `[Họ và tên]`. Các bước chỉ hướng tới kênh chính thức (ví, ngân hàng, công an), không hứa lấy lại tiền. Trường `fallback: true` báo đơn được ghép từ mẫu cố định do AI lỗi hoặc quá giờ.

Lỗi: 404 `CASE_NOT_FOUND`. 422 `CASE_EMPTY` khi hồ sơ chưa có bằng chứng nào. Khi AI lỗi hoặc quá giờ, BE tự ghép đơn theo mẫu cố định và vẫn trả HTTP 200 với `fallback: true`. FE cho request này timeout 60 giây.

### POST /api/cases/{id}/share

Tạo link tóm tắt gửi người thân, hết hạn sau 7 ngày. Body rỗng.

Response 201:

```json
{
  "token": "k3x9QmP2",
  "url": "https://<domain-fe>/share/k3x9QmP2",
  "expires_at": "2026-11-30T10:30:00+07:00"
}
```

`token` phải đủ dài và ngẫu nhiên để không đoán được (ít nhất 16 ký tự ngẫu nhiên). Lỗi: 404 `CASE_NOT_FOUND`.

### GET /api/share/{token}

Trang tóm tắt cho người thân. Không cần `X-Device-Id` của chủ hồ sơ, ai có link đều xem được.

Response 200. Không có ảnh, không có số tài khoản hay số điện thoại:

```json
{
  "title": "Người tự xưng công an",
  "created_at": "2026-11-23T09:10:00+07:00",
  "expires_at": "2026-11-30T10:30:00+07:00",
  "risk_level": "danger",
  "scenario": { "id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.91 },
  "current_step": { "index": 3, "total": 5, "name": "Đe dọa, ép giữ bí mật" },
  "flagged_sentences": [
    {
      "quote": "Tuyệt đối không được kể với người nhà, kể cả con cái.",
      "tactic": "Cô lập nạn nhân",
      "explanation": "Kẻ gian sợ người nhà phát hiện nên bắt giữ bí mật."
    }
  ],
  "advice": ["Kể ngay với người thân. Kẻ gian dặn giữ bí mật chính vì sợ điều này."],
  "is_demo": true
}
```

Trường `is_demo` cho biết link tạo từ hồ sơ demo. Lỗi: 404 `SHARE_NOT_FOUND`, 410 `SHARE_EXPIRED`.

### GET /api/ops/cases

Danh sách hồ sơ cho đội vận hành chống gian lận, mới cập nhật đứng trước, phân trang theo con trỏ `limit` và `cursor`. Endpoint công khai, chỉ trả dữ liệu đã che, không lọc theo thiết bị. Chỉ gồm hồ sơ có `risk_level` là `check` hoặc `danger`.

Tham số query:

- `limit`: số hồ sơ mỗi trang, từ 1 đến 100, mặc định 30.
- `cursor`: chuỗi con trỏ lấy từ `next_cursor` của trang trước. Bỏ trống ở trang đầu.

Response 200:

```json
{
  "items": [
    {
      "id": "demo-dau-tu",
      "created_at": "2026-11-15T20:30:00+07:00",
      "updated_at": "2026-11-22T21:40:00+07:00",
      "channel": "messenger",
      "risk_level": "danger",
      "scenario": { "id": "dau-tu-sinh-loi", "name": "Lừa đầu tư sinh lời cao", "confidence": 0.95 },
      "current_step": { "index": 4, "total": 5, "name": "Đòi nạp thêm mới cho rút" },
      "evidence_count": 4,
      "masked_accounts": ["******2222"],
      "masked_phones": [],
      "link_domains": ["taichinh-vip.example"],
      "max_amount": 30000000,
      "reported": false,
      "is_demo": true,
      "seen_in_cases": 1,
      "cluster_id": "cum-9155fb18a2"
    }
  ],
  "next_cursor": null
}
```

Quy tắc che: số tài khoản chỉ giữ 4 số cuối, số điện thoại giữ 4 số đầu và 3 số cuối (`0900 *** 001`), link chỉ giữ tên miền. Không trả tiêu đề hồ sơ, tin nhắn hay ảnh. `masked_accounts`, `masked_phones` và `link_domains` lấy từ bảng thực thể đã chuẩn hóa của từng hồ sơ. `seen_in_cases` là số hồ sơ mức `check` hoặc `danger` cao nhất có chung một thực thể với hồ sơ này, bằng `0` nếu hồ sơ chưa có thực thể nào. `max_amount` là số tiền lớn nhất nhắc tới trong hồ sơ, `null` nếu chưa có. `reported` cho biết người dùng đã tạo báo cáo giờ vàng hay chưa. `is_demo` đánh dấu hồ sơ demo. `cluster_id` là cụm chứa hồ sơ này ở `GET /api/ops/clusters`, `null` nếu hồ sơ không chung thực thể với hồ sơ nào.

Lỗi: 422 `VALIDATION_ERROR` khi `limit` ngoài khoảng 1 đến 100 hoặc `cursor` không hợp lệ.

### GET /api/ops/clusters

Công khai như `/api/ops/cases`. Gom các hồ sơ mức `check` hoặc `danger` thành cụm khi chúng có chung ít nhất một số tài khoản, số điện thoại hoặc tên miền, nối bắc cầu (A chung số điện thoại với B, B chung tài khoản với C thì A, B, C cùng cụm). Kịch bản không dùng để nối, chỉ để mô tả cụm. Chỉ trả cụm từ 2 hồ sơ, cụm lớn đứng trước.

Response `200`:

```json
{
  "items": [
    {
      "id": "cum-9155fb18a2",
      "case_ids": ["ops-mau-tam-giu", "ops-mau-vneid", "demo-cong-an", "demo-dau-tu"],
      "case_count": 4,
      "risk_level": "danger",
      "scenarios": [
        {
          "id": "gia-danh-cong-an",
          "name": "Giả danh công an điều tra",
          "count": 3,
          "furthest_step": { "index": 5, "total": 5, "name": "Đòi chuyển tiền vào tài khoản tạm giữ" }
        },
        {
          "id": "dau-tu-sinh-loi",
          "name": "Lừa đầu tư sinh lời cao",
          "count": 1,
          "furthest_step": { "index": 4, "total": 5, "name": "Đòi nạp thêm mới cho rút" }
        }
      ],
      "shared_accounts": ["******2222"],
      "shared_phones": ["0900 *** 001"],
      "shared_domains": [],
      "total_amount": 90000000,
      "reported_count": 0,
      "first_seen_at": "2026-11-15T20:30:00+07:00",
      "last_seen_at": "2026-11-26T14:21:00+07:00",
      "is_demo": true,
      "review_status": "unreviewed"
    }
  ]
}
```

`shared_*` chỉ gồm thực thể xuất hiện ở từ 2 hồ sơ trong cụm, đã che theo quy tắc trên. `total_amount` cộng số tiền lớn nhất nhắc tới của từng hồ sơ, `null` nếu chưa hồ sơ nào có. `id` đổi khi thành viên cụm đổi. `is_demo` là `true` khi mọi hồ sơ trong cụm đều là demo. `review_status` là trạng thái rà soát của chuyên viên vận hành, nhận một trong ba giá trị `"unreviewed"` (mặc định), `"confirmed_scam"` hoặc `"false_positive"`. Hồ sơ `ops-mau-*` là hồ sơ mẫu của "người dùng khác", chỉ hiện ở trang vận hành, không hiện trong `GET /api/cases`.

### POST /api/ops/clusters/{cluster_id}/review

Cập nhật trạng thái rà soát của chuyên viên vận hành cho một cụm hồ sơ. Endpoint công khai, miễn header `X-Device-Id`, có giới hạn tần suất ghi dữ liệu theo IP.

Request:

```json
{ "status": "confirmed_scam" }
```

`status` nhận `"unreviewed"`, `"confirmed_scam"` hoặc `"false_positive"`.

Response `200`: trả về một `OpsCluster` với `review_status` đã cập nhật.

Lỗi: 404 `CLUSTER_NOT_FOUND` khi không tìm thấy cụm. 422 `VALIDATION_ERROR` khi `status` sai giá trị hoặc gọi cập nhật trên cụm mẫu (`is_demo: true`). 429 `RATE_LIMITED` khi vượt ngưỡng gọi theo IP.

### GET /api/ops/metrics

Công khai như `/api/ops/cases`, trả về sức khỏe vận hành của hệ thống AI cho trang `/ops`. Số liệu gọi AI sống trong bộ nhớ tiến trình backend với ring buffer 200 mẫu độ trễ gần nhất, còn số hồ sơ thật và giao dịch chuyển chậm hủy kịp lấy từ cơ sở dữ liệu. Phản hồi chỉ gồm bộ đếm tổng hợp, không chứa tin nhắn, ảnh hay thông tin cá nhân.

Response `200`:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `started_at` | chuỗi ISO 8601 | Thời điểm tiến trình backend bắt đầu ghi nhận bộ đếm |
| `total_ai_calls` | số nguyên `>= 0` | Tổng lượt gọi AI tại 3 checkpoint từ lúc khởi động |
| `error_or_timeout_rate` | số thực `0..1` | Tỷ lệ lượt gọi AI gặp lỗi hoặc quá giờ |
| `fallback_rate` | số thực `0..1` | Tỷ lệ lượt gọi phải chuyển sang model dự phòng hoặc luật cứng, mẫu cố định |
| `latency_p50_seconds` | số thực hoặc `null` | Độ trễ trung vị tính bằng giây trên tối đa 200 mẫu gần nhất, `null` khi chưa có mẫu |
| `latency_p95_seconds` | số thực hoặc `null` | Độ trễ phân vị thứ 95 tính bằng giây trên tối đa 200 mẫu gần nhất, `null` khi chưa có mẫu |
| `latency_sample_count` | số nguyên `>= 0` | Số mẫu độ trễ hiện có trong ring buffer (tối đa 200) |
| `real_cases_count` | số nguyên `>= 0` | Tổng số hồ sơ thật trong cơ sở dữ liệu (không tính hồ sơ demo và hồ sơ thử dùng thực thể mẫu) |
| `delayed_transfers_cancelled_count` | số nguyên `>= 0` | Tổng số giao dịch chuyển chậm đã được người dùng bấm hủy kịp trước giờ hẹn |
| `by_checkpoint` | `{cp1, cp2, cp3}` | Thống kê chi tiết theo từng checkpoint (`total_calls`, `ok_calls`, `timeout_calls`, `error_calls`, `fallback_calls`, `mock_calls`) |

```json
{
  "started_at": "2026-11-30T21:00:00+07:00",
  "total_ai_calls": 18,
  "error_or_timeout_rate": 0.0556,
  "fallback_rate": 0.1111,
  "latency_p50_seconds": 1.85,
  "latency_p95_seconds": 6.4,
  "latency_sample_count": 18,
  "real_cases_count": 3,
  "delayed_transfers_cancelled_count": 1,
  "by_checkpoint": {
    "cp1": { "total_calls": 8, "ok_calls": 7, "timeout_calls": 1, "error_calls": 0, "fallback_calls": 1, "mock_calls": 0 },
    "cp2": { "total_calls": 7, "ok_calls": 7, "timeout_calls": 0, "error_calls": 0, "fallback_calls": 0, "mock_calls": 0 },
    "cp3": { "total_calls": 3, "ok_calls": 2, "timeout_calls": 0, "error_calls": 1, "fallback_calls": 1, "mock_calls": 0 }
  }
}
```

### GET /api/scenarios

Danh sách 10 kịch bản lừa đảo đọc từ `ai/scenarios/*.json`. Endpoint công khai, không cần header `X-Device-Id`.

Response `200`:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `items` | `ScenarioInfo[]` | Danh sách kịch bản sắp theo tên file |
| `id` | chuỗi | Mã kịch bản trùng tên file |
| `name` | chuỗi | Tên kịch bản |
| `summary` | chuỗi | Tóm tắt ngắn |
| `steps` | `{index, name, signs}[]` | Các bước của kịch bản, `index` từ 1, kèm danh sách dấu hiệu nhận biết |
| `verification_questions` | `string[]` | Câu gợi ý để người dùng tự kiểm chứng |
| `advice` | `string[]` | Lời khuyên phòng tránh |

```json
{
  "items": [
    {
      "id": "gia-danh-cong-an",
      "name": "Giả danh công an điều tra",
      "summary": "Kẻ gian tự xưng công an, viện kiểm sát hoặc cơ quan thuế...",
      "steps": [
        {
          "index": 1,
          "name": "Liên lạc, tự xưng cơ quan chức năng",
          "signs": ["Gọi hoặc nhắn từ số lạ, tự xưng công an, thuế, viện kiểm sát"]
        }
      ],
      "verification_questions": [
        "Anh gửi giấy mời có số công văn, tôi sẽ mang đến công an phường đối chiếu trước đã."
      ],
      "advice": [
        "Dừng lại và kể ngay với người thân, dù người gọi dặn giữ bí mật."
      ]
    }
  ]
}
```

### GET /api/lookup

Tra cứu nhanh một số điện thoại, số tài khoản hoặc đường link/tên miền. Endpoint công khai, miễn header `X-Device-Id`, có giới hạn tần suất theo IP (mặc định 30 lượt mỗi phút) để chống dò hàng loạt.

Tham số query: `q` (chuỗi cần tra cứu, hệ thống tự nhận diện loại).

Response `200`:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `kind` | `"phone" \| "account" \| "link"` | Loại thực thể hệ thống nhận diện được |
| `normalized` | chuỗi | Giá trị đã chuẩn hóa và che bớt (`0900 *** 001`, `******2222`, hoặc chỉ tên miền) |
| `seen_in_cases` | số nguyên `>= 0` | Số hồ sơ mức `check` hoặc `danger` trên mọi thiết bị chứa thực thể này, tính cả hồ sơ mẫu để khớp với `seen_in_cases` của kết luận chuyển tiền |
| `risk_level` | `RiskLevel` | Mức rủi ro tổng hợp từ các hồ sơ liên quan và kết quả kiểm tra link |
| `scenarios` | `ScenarioCount[]` | Thống kê số hồ sơ theo từng kịch bản và bước xa nhất đã tới |
| `last_seen_at` | `IsoDateTime \| null` | Thời điểm cập nhật gần nhất trong các hồ sơ liên quan |
| `link_check` | `LookupLinkCheck \| null` | Chỉ có khi `kind` là `"link"`, gồm `url`, `verdict`, `reason`, `source` (`"google_safe_browsing"` hoặc `"local_rules"`) và `threat_type` |

```json
{
  "kind": "link",
  "normalized": "malware.testing.google.test",
  "seen_in_cases": 0,
  "risk_level": "danger",
  "scenarios": [],
  "last_seen_at": null,
  "link_check": {
    "url": "http://malware.testing.google.test/testing/malware/",
    "verdict": "dangerous",
    "reason": "Google Safe Browsing cảnh báo đường link này có dấu hiệu lừa đảo hoặc mã độc.",
    "source": "google_safe_browsing",
    "threat_type": "MALWARE"
  }
}
```

Endpoint không trả nội dung hồ sơ, tiêu đề hồ sơ, `case_id` hay `device_id` của người dùng khác.

Lỗi: 422 `VALIDATION_ERROR` khi `q` rỗng hoặc không nhận diện được SĐT, số tài khoản hay đường link hợp lệ. 429 `RATE_LIMITED` khi vượt ngưỡng gọi theo IP.

## Mã lỗi

| HTTP | `code` | Khi nào | Ví dụ `message` |
|---|---|---|---|
| 400 | `MISSING_DEVICE_ID` | Thiếu header `X-Device-Id` | Thiết bị chưa được nhận diện. Bạn tải lại trang giúp mình nhé. |
| 422 | `VALIDATION_ERROR` | Dữ liệu gửi lên sai | Số tiền chưa đúng. Bạn nhập lại giúp mình nhé. |
| 422 | `CASE_EMPTY` | Tạo báo cáo khi hồ sơ chưa có bằng chứng | Hồ sơ chưa có bằng chứng nào. Bạn thêm ảnh chụp tin nhắn trước nhé. |
| 404 | `CASE_NOT_FOUND` | Không có hồ sơ, hoặc không thuộc thiết bị này | Không tìm thấy hồ sơ này. |
| 404 | `CLUSTER_NOT_FOUND` | Sai mã cụm hồ sơ | Không tìm thấy cụm hồ sơ này. |
| 404 | `TRANSFER_NOT_FOUND` | Sai mã giao dịch | Không tìm thấy giao dịch này. |
| 409 | `TRANSFER_FINISHED` | Trả lời khi giao dịch đã có kết luận | Giao dịch này đã có kết luận rồi. |
| 404 | `SHARE_NOT_FOUND` | Sai mã chia sẻ | Link này không đúng hoặc đã bị xóa. |
| 410 | `SHARE_EXPIRED` | Link quá 7 ngày | Link này đã hết hạn sau 7 ngày. |
| 413 | `FILE_TOO_LARGE` | Ảnh quá 10 MB | Ảnh lớn quá 10 MB. Bạn chụp lại hoặc cắt bớt ảnh nhé. |
| 415 | `UNSUPPORTED_FILE` | Không phải JPEG, PNG, WebP | Mình chỉ đọc được ảnh JPG, PNG hoặc WebP. |
| 422 | `IMAGE_UNREADABLE` | Ảnh hỏng, cắt cụt hoặc quá nhỏ không đọc được | Ảnh này mình không đọc được. Bạn chụp lại màn hình đoạn chat rồi gửi nhé. |
| 429 | `RATE_LIMITED` | Gọi quá nhiều lần | Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại nhé. |
| 503 | `AI_UNAVAILABLE` | Dịch vụ AI lỗi hoặc hết hạn mức | Trợ lý AI đang bận. Bạn thử lại sau ít phút nhé. |
| 504 | `AI_TIMEOUT` | AI chạy quá 55 giây | Phân tích lâu hơn dự kiến. Bạn thử gửi lại nhé. |
| 500 | `INTERNAL_ERROR` | Lỗi khác | Hệ thống đang gặp sự cố. Bạn thử lại sau ít phút nhé. |

FE tự sinh thêm hai mã khi không nhận được phản hồi: `NETWORK_ERROR` (mất mạng) và `TIMEOUT` (quá thời gian chờ). BE không trả hai mã này. Khi BE trả lỗi không đúng dạng, FE hiện câu của `INTERNAL_ERROR`.

## Dữ liệu giả cho frontend

Đặt `VITE_USE_MOCK=true` trong `frontend/.env` thì FE không gọi backend mà dùng `frontend/src/api/mocks/`, độ trễ ngẫu nhiên 600–1500 ms (thêm bằng chứng lâu gấp đôi). Dữ liệu sống trong bộ nhớ, tải lại trang là về ban đầu. Trang thử tạm ở `/dev/api` gọi được mọi hàm.

Dữ liệu giả có:

- Hồ sơ `demo-cong-an`: giả công an, đang ở bước 4/5, 2 bằng chứng.
- Hồ sơ `demo-dau-tu`: lừa đầu tư từ 15/11 đến 22/11, 4 bằng chứng, đang ở bước 4/5.
- Hồ sơ `demo-an-toan`: tin nhắn bình thường, đánh giá an toàn.
- Giao dịch dưới 5.000.000đ không kèm hồ sơ thì đi thẳng.
- Giao dịch từ 5.000.000đ bị hỏi 2 câu rồi kết luận nguy hiểm và tự mở hồ sơ. Chọn "Người thân, tôi đã gọi điện xác nhận" ở câu 1 thì kết luận an toàn ngay.
- Link chia sẻ `demo-share-cong-an` còn hạn, `demo-share-het-han` đã hết hạn.

Mọi tên, số điện thoại, số tài khoản trong dữ liệu giả đều bịa và cố ý trông giả: họ "Giả", số `0900 000 00x`, tài khoản `0000 1111 2222` ở "Ngân hàng Giả Lập", tên miền đuôi `.example`.

## Cần quyết định

Nguyễn Huy:

- Thêm bằng chứng gửi `multipart/form-data` cho mọi loại bằng chứng, gồm cả văn bản, link, QR. Đồng ý không, hay muốn JSON cho loại không phải ảnh?
- Mã QR do FE giải mã trên điện thoại rồi gửi `content`, hay BE nhận ảnh mã QR và tự giải mã?
- Giới hạn ảnh 10 MB và ba định dạng JPEG, PNG, WebP. Ảnh chụp từ iPhone có thể là HEIC, có cần nhận không?
- Ảnh được lưu thì `preview` là URL công khai hay URL có hạn? Ai có URL là xem được ảnh, nên cần đường dẫn khó đoán.
- `url` trong link chia sẻ: BE cần biết domain FE (biến môi trường `FRONTEND_URL`). Nếu không muốn, FE tự ghép từ `token` và BE bỏ trường `url`.
- `reported` và `max_amount` trong danh sách đội vận hành có lưu được không.
- Đã thêm cột `outcome` cùng hai endpoint `GET /api/transfers` và `POST /api/transfers/{id}/outcome` để lưu quyết định chuyển hay hủy.
- Ngưỡng luật cứng cho checkpoint 2 (dữ liệu giả đang dùng 5.000.000đ) và giới hạn tần suất cho `RATE_LIMITED`.
- Thời gian AI tối đa 55 giây phía BE, lỗi AI thì không lưu bằng chứng.

Wuang:

- Xác nhận hoặc sửa tên trường trong `Analysis`. Đây là phần FE dựa vào nhiều nhất.
- `analyze_evidence` phân tích từng bằng chứng riêng, hay nhận cả hồ sơ cũ để ra phân tích tổng hợp? Hợp đồng đang cần cả hai: `Evidence.analysis` cho từng bằng chứng và `Case.analysis` cho cả hồ sơ.
- `timeline` cần `step_index` cho từng tin nhắn và `sent_at` nếu đọc được giờ trên ảnh. AI có trả được không, hay chỉ trả bước của cả bằng chứng?
- `scenario.id` có trùng tên file trong `ai/scenarios/` không, và `current_step.name` lấy nguyên từ file kịch bản.
- `link_checks.verdict` dùng bốn giá trị `safe`, `suspicious`, `dangerous`, `unknown`. Đủ chưa?
- `transfer_check` trả `question_number` và `suggested_answers` (2–4 câu) được không, và ai giữ trạng thái cuộc hỏi giữa các lượt (AI hay BE)?
- Đơn tố giác (`complaint_text`) do AI viết hay ghép từ mẫu cố định? Nguyễn Huy viết `draft_report`, hai người thống nhất với nhau.
