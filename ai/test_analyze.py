"""Kiểm tra không gọi mạng: python ai/test_analyze.py"""
import json
import os
import urllib.error
from pathlib import Path

import analyze

example = json.loads((Path(__file__).parent / "schemas/examples/analyze_evidence.cong-an.json").read_text(encoding="utf-8"))
example["current_step"]["name"] = "tên model tự bịa"

os.environ["LLM_FALLBACK_MODEL"] = ""

replies = iter(["không phải JSON", "```json\n" + json.dumps(example) + "\n```"])
analyze.chat = lambda *a, **k: (next(replies), {}, 0)
out = analyze.analyze_evidence(text="xin chào")
assert out["current_step"] == {"index": 4, "total": 5, "name": "Yêu cầu cài app, cung cấp thông tin"}
assert out["next_step_prediction"].startswith("Đòi chuyển tiền vào tài khoản tạm giữ. Ví dụ")
assert out["analysis_source"] == "primary"

# Câu ví dụ chọn theo ngữ cảnh: vụ tiền ảo không bị nhắc câu mẫu về phí hải quan
romance = {**example, "scenario": {"id": "tinh-cam-qua-mang", "name": "x", "confidence": 0.9},
           "current_step": {"index": 3, "total": 5, "name": "x"}, "messages": [], "flagged_sentences": []}
analyze.chat = lambda *a, **k: (json.dumps(romance), {}, 0)
out = analyze.analyze_evidence(text="Anh: Em nạp thêm vào sàn tiền ảo đi, lãi đều mà, rút tiền lúc nào cũng được.")
sample = out["next_step_prediction"].split("Ví dụ họ có thể nói:")[1]  # tên bước có chữ "hải quan"
assert "rút tiền" in sample and "hải quan" not in sample, sample
# Không có ngữ cảnh khớp thì giữ câu mẫu đầu tiên như trước
lines = analyze.SCENARIOS["tinh-cam-qua-mang"]["steps"][3]["sample_lines"]
assert analyze._pick_sample(lines, "") == lines[0]
# Nạn nhân được gọi là "anh" thì không chọn câu gọi "bà"
police = analyze.SCENARIOS["gia-danh-cong-an"]["steps"][1]["sample_lines"]
picked = analyze._pick_sample(police, "Chào anh, tôi là kiểm sát viên. Anh có phải anh H. không?\nĐúng rồi.")
assert "bà" not in picked.lower().split(), picked
# Tóm tắt hồ sơ từ backend: bỏ lời người dùng khi xét xưng hô, bỏ câu dự đoán cũ, "con cái" không phải xưng hô
# (dòng "Kịch bản hiện tại: ... điều tra" từng làm câu "Em ra nhà nghỉ ... phục vụ điều tra" thắng)
summary = ("Kịch bản hiện tại: Giả danh công an điều tra (gia-danh-cong-an, độ tin cậy 0.85)\n"
           "Bước hiện tại: 1/5 - Liên lạc, tự xưng cơ quan chức năng\n"
           "Dự đoán bước tiếp theo đã báo cho người dùng: Ví dụ: “Em ra nhà nghỉ ở một mình, tắt liên lạc”\n"
           "Tin nhắn gần nhất:\n- Đối phương: Chào anh, tôi là kiểm sát viên. Anh có phải anh H. không?\n"
           "- Người dùng: Em không biết gì cả, có việc gì vậy anh?")
police2 = {**example, "scenario": {"id": "gia-danh-cong-an", "name": "x", "confidence": 0.9},
           "current_step": {"index": 2, "total": 5, "name": "x"}, "messages": [], "flagged_sentences": []}
analyze.chat = lambda *a, **k: (json.dumps(police2), {}, 0)
out = analyze.analyze_evidence(text="Kiểm sát viên: Viện đang thụ lý đơn tố cáo anh.\nTôi: Tôi có làm gì đâu?",
                               case_summary=summary)
assert "Tuyệt đối không được kể" in out["next_step_prediction"], out["next_step_prediction"]
# "phải lên làm" không được tính trùng với "phải làm"
assert ("phải", "làm") not in analyze._words("anh sẽ phải lên làm việc")[1]

last_step = {**example, "current_step": {"index": 5, "total": 5, "name": "x"}}
analyze.chat = lambda *a, **k: (json.dumps(last_step), {}, 0)
last_out = analyze.analyze_evidence(text="x")
assert last_out["next_step_prediction"] is None
assert any("Đây là bước cuối" in a for a in last_out["advice"])

no_scenario = {**example, "scenario": None, "current_step": {"index": 1, "total": None, "name": None}}
analyze.chat = lambda *a, **k: (json.dumps(no_scenario), {}, 0)
out = analyze.analyze_evidence(text="x")
assert out["current_step"] is None and out["next_step_prediction"] is None

unknown = {**example, "scenario": {"id": "ma-tu-dat", "name": "x", "confidence": 0.5}}
analyze.chat = lambda *a, **k: (json.dumps(unknown), {}, 0)
out = analyze.analyze_evidence(text="x")
assert out["scenario"] is None and out["current_step"] is None and out["risk_level"] == "danger"

analyze.chat = lambda *a, **k: ("{}", {}, 0)
try:
    analyze.analyze_evidence(text="x")
    raise SystemExit("phải ném AIError")
except analyze.AIError:
    pass


def slow(*a, **k):
    raise TimeoutError


analyze.chat = slow
try:
    analyze.analyze_evidence(text="x")
    raise SystemExit("phải ném AITimeout")
except analyze.AITimeout:
    pass

try:
    analyze.analyze_evidence(text="  ")
    raise SystemExit("phải ném ValueError")
except ValueError:
    pass

# Test fallback model khi LLM_FALLBACK_MODEL được đặt
seen_models = []


def fallback_on_error(prompt, image_bytes=None, model=None, timeout=55, **_kwargs):
    seen_models.append((model, timeout))
    if model == "ag/gemini-3.8-flash-low":
        raise urllib.error.URLError("upstream 521")
    return json.dumps(example, ensure_ascii=False), {}, 0.5


analyze.chat = fallback_on_error
out = analyze.analyze_evidence(
    text="xin chào",
    model="ag/gemini-3.8-flash-low",
    fallback_model="bedrock:us.amazon.nova-pro-v1:0",
)
assert [m for m, _ in seen_models] == ["ag/gemini-3.8-flash-low", "bedrock:us.amazon.nova-pro-v1:0"]
assert out["analysis_source"] == "fallback"
assert out["flagged_sentences"] == []
assert out["scenario"]["id"] == "gia-danh-cong-an"
assert out["current_step"]["index"] == 4
assert out["next_step_prediction"] is None
assert out["risk_level"] == "danger"
assert len(out["advice"]) > 0

# Model dự phòng kết luận "safe" thì nâng lên "check" và thêm lời nhắc
safe_example = json.loads(
    (analyze.HERE / "schemas" / "examples" / "analyze_evidence.binh-thuong.json").read_text(encoding="utf-8")
)
assert safe_example["risk_level"] == "safe"


def fallback_says_safe(prompt, image_bytes=None, model=None, timeout=55, **_kwargs):
    if model == "ag/gemini-3.8-flash-low":
        raise urllib.error.URLError("upstream 522")
    return json.dumps(safe_example, ensure_ascii=False), {}, 0.5


analyze.chat = fallback_says_safe
out = analyze.analyze_evidence(
    text="xin chào",
    model="ag/gemini-3.8-flash-low",
    fallback_model="bedrock:us.amazon.nova-pro-v1:0",
)
assert out["analysis_source"] == "fallback"
assert out["risk_level"] == "check"
assert out["advice"][0].startswith("Phân tích dự phòng chưa đủ chắc")
assert out["next_step_prediction"] is None

# Primary timeout -> fallback thành công
seen_models.clear()


def fallback_on_timeout(prompt, image_bytes=None, model=None, timeout=55, **_kwargs):
    seen_models.append(model)
    if model == "ag/gemini-3.8-flash-low":
        raise TimeoutError("timeout")
    return json.dumps(example, ensure_ascii=False), {}, 0.5


analyze.chat = fallback_on_timeout
out = analyze.analyze_evidence(
    text="xin chào",
    model="ag/gemini-3.8-flash-low",
    fallback_model="bedrock:us.amazon.nova-pro-v1:0",
)
assert seen_models == ["ag/gemini-3.8-flash-low", "bedrock:us.amazon.nova-pro-v1:0"]
assert out["analysis_source"] == "fallback"
assert out["flagged_sentences"] == []

# Primary tốn quá nhiều thời gian (còn < 10s) -> bỏ qua fallback, ném AITimeout
orig_deadline = analyze.DEADLINE
orig_primary_timeout = analyze.PRIMARY_TIMEOUT_WITH_FALLBACK
orig_monotonic = analyze.time.monotonic
ticks = iter([100.0, 100.0, 100.0, 150.0, 150.0])  # tổng 55s -> tại lúc fallback chỉ còn 5s
analyze.time.monotonic = lambda: next(ticks)
seen_models.clear()
try:
    analyze.chat = fallback_on_timeout
    try:
        analyze.analyze_evidence(
            text="xin chào",
            model="ag/gemini-3.8-flash-low",
            fallback_model="bedrock:us.amazon.nova-pro-v1:0",
        )
        raise SystemExit("phải ném AITimeout khi không đủ thời gian dự phòng")
    except analyze.AITimeout:
        pass
    assert seen_models == ["ag/gemini-3.8-flash-low"]
finally:
    analyze.time.monotonic = orig_monotonic
    analyze.DEADLINE = orig_deadline
    analyze.PRIMARY_TIMEOUT_WITH_FALLBACK = orig_primary_timeout

# Cả hai cùng lỗi -> ném AIError
analyze.chat = lambda *a, **k: (_ for _ in ()).throw(urllib.error.URLError("down"))
try:
    analyze.analyze_evidence(
        text="xin chào",
        model="ag/gemini-3.8-flash-low",
        fallback_model="bedrock:us.amazon.nova-pro-v1:0",
    )
    raise SystemExit("phải ném AIError")
except analyze.AIError:
    pass

# Ảnh model từ chối (InvalidImageError) -> ném ImageUnreadable ngay, không retry, không fallback
seen_models.clear()


def reject_image(*_a, **_k):
    seen_models.append(_k.get("model"))
    raise analyze.InvalidImageError("bad image")


analyze.chat = reject_image
try:
    analyze.analyze_evidence(
        image_bytes=b"\x89PNG\r\n\x1a\n",
        model="ag/gemini-3.8-flash-low",
        fallback_model="bedrock:us.amazon.nova-pro-v1:0",
    )
    raise SystemExit("phải ném ImageUnreadable")
except analyze.ImageUnreadable:
    pass
assert seen_models == ["ag/gemini-3.8-flash-low"]

# Ảnh đọc được nhưng không phải đoạn chat -> trả bình thường với lời nhắc
non_chat_reply = {
    "messages": [],
    "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
    "scenario": None,
    "current_step": None,
    "next_step_prediction": None,
    "flagged_sentences": [],
    "risk_level": "safe",
    "advice": [],
    "verification_question": None,
    "link_checks": [],
}
analyze.chat = lambda *a, **k: (json.dumps(non_chat_reply, ensure_ascii=False), {}, 0)
non_chat_out = analyze.analyze_evidence(image_bytes=b"\x89PNG\r\n\x1a\n")
assert non_chat_out["risk_level"] == "safe"
assert any("Ảnh này không giống đoạn chat" in a for a in non_chat_out["advice"])

# Kiểm tra đường gọi thật qua llm.chat -> _chat_raw khi endpoint chính trả HTTP 521, 522 (HTML Cloudflare) và timeout
import io  # noqa: E402
import urllib.request  # noqa: E402
import llm  # noqa: E402

assert analyze.PRIMARY_TIMEOUT_WITH_FALLBACK + analyze.MIN_FALLBACK_SECONDS <= analyze.DEADLINE < 60

orig_chat = analyze.chat
orig_urlopen = urllib.request.urlopen
orig_bedrock_client = llm._bedrock_client
orig_base_url = os.environ.get("LLM_BASE_URL")
orig_api_key = os.environ.get("LLM_API_KEY")
try:
    analyze.chat = llm.chat
    os.environ["LLM_BASE_URL"] = "https://trammay.xyz"
    os.environ["LLM_API_KEY"] = "test-key"

    class _FakeBedrock:
        def converse(self, **_kwargs):
            return {
                "output": {"message": {"content": [{"text": json.dumps(example, ensure_ascii=False)}]}},
                "usage": {"inputTokens": 10, "outputTokens": 20, "totalTokens": 30},
            }

    llm._bedrock_client = lambda _region, _timeout: _FakeBedrock()

    for mode in ("521", "522", "timeout"):
        def _fake_urlopen(req, timeout=0, _mode=mode):
            if _mode == "521":
                raise urllib.error.HTTPError(
                    req.full_url, 521, "Web Server Is Down", {}, io.BytesIO(b"<html>521</html>")
                )
            if _mode == "522":
                raise urllib.error.HTTPError(
                    req.full_url, 522, "Connection Timed Out", {}, io.BytesIO(b"<html>522</html>")
                )
            raise TimeoutError("read timed out")

        urllib.request.urlopen = _fake_urlopen
        fb_out = analyze.analyze_evidence(
            text="Anh chuyển gấp tiền xác minh ngay",
            model="ag/gemini-3.8-flash-low",
            fallback_model="bedrock:us.amazon.nova-pro-v1:0",
        )
        assert fb_out["analysis_source"] == "fallback", mode
        assert fb_out["flagged_sentences"] == [], mode
        assert fb_out["next_step_prediction"] is None, mode
finally:
    analyze.chat = orig_chat
    urllib.request.urlopen = orig_urlopen
    llm._bedrock_client = orig_bedrock_client
    if orig_base_url is None:
        os.environ.pop("LLM_BASE_URL", None)
    else:
        os.environ["LLM_BASE_URL"] = orig_base_url
    if orig_api_key is None:
        os.environ.pop("LLM_API_KEY", None)
    else:
        os.environ["LLM_API_KEY"] = orig_api_key

# Hậu kiểm câu trích (quote grounding) trên cả đường chính, đường dự phòng và ảnh
import logging  # noqa: E402
import jsonschema  # noqa: E402

grounding_source = (
    "Đối phương: “Vụ án đang   điều tra\nbí mật.”\n"
    "Tuyệt đối không được kể với người nhà, kể cả con cái."
)
grounding_reply = {
    **example,
    "flagged_sentences": [
        # Khớp nguyên văn
        {
            "quote": "Tuyệt đối không được kể với người nhà, kể cả con cái.",
            "tactic": "Cô lập",
            "explanation": "Giữ nguyên văn.",
        },
        # Lệch viết hoa, khoảng trắng, xuống dòng, ngoặc kép cong và dấu câu hai đầu
        {
            "quote": '  "vụ án đang điều tra bí mật"! ',
            "tactic": "Đe dọa",
            "explanation": "Lệch định dạng.",
        },
        # Câu trích bịa hoàn toàn
        {
            "quote": "BI_MAT_CAU_TRICH_BIA_KHONG_CO_TRONG_NGUON",
            "tactic": "Bịa",
            "explanation": "Không có trong đầu vào.",
        },
        # Câu trích rỗng / chỉ dấu câu
        {
            "quote": " ... ",
            "tactic": "Rỗng",
            "explanation": "Không hợp lệ.",
        },
    ],
}

class _ListHandler(logging.Handler):
    def __init__(self):
        super().__init__()
        self.messages = []

    def emit(self, record):
        self.messages.append(record.getMessage())


_log_handler = _ListHandler()
analyze.logger.addHandler(_log_handler)
try:
    # 1. Đường model chính với bằng chứng chữ
    analyze.chat = lambda *a, **k: (json.dumps(grounding_reply, ensure_ascii=False), {}, 0)
    grounded_out = analyze.analyze_evidence(text=grounding_source)
    assert [f["quote"] for f in grounded_out["flagged_sentences"]] == [
        "Tuyệt đối không được kể với người nhà, kể cả con cái.",
        '  "vụ án đang điều tra bí mật"! ',
    ], grounded_out["flagged_sentences"]
    jsonschema.validate(grounded_out, analyze.SCHEMA)
    assert any("dropped=2" in msg and "kept=2" in msg for msg in _log_handler.messages), _log_handler.messages
    assert all("BI_MAT_CAU_TRICH_BIA" not in msg and "Vụ án đang" not in msg for msg in _log_handler.messages)

    # 2. Đường model dự phòng với bằng chứng chữ: giữ câu có thật, lọc câu bịa, vẫn không báo safe
    _log_handler.messages.clear()
    fb_grounding_reply = {
        **safe_example,
        "messages": [{"sender": "other", "text": "Chuyển khoản 500k xác minh ngay", "step_index": None, "sent_at": None}],
        "flagged_sentences": [
            {"quote": "CHUYỂN KHOẢN 500K\nXÁC MINH NGAY.", "tactic": "Thúc ép", "explanation": "Có trong văn bản gốc."},
            {"quote": "CAU_TRICH_BIA_DU_PHONG", "tactic": "Bịa", "explanation": "Không có trong văn bản gốc."},
        ],
    }

    def _primary_fail_then_fb(prompt, image_bytes=None, model=None, timeout=55, **_kwargs):
        if model == "ag/gemini-3.8-flash-low":
            raise urllib.error.URLError("upstream down")
        return json.dumps(fb_grounding_reply, ensure_ascii=False), {}, 0.2

    analyze.chat = _primary_fail_then_fb
    fb_grounded_out = analyze.analyze_evidence(
        text="Chuyển khoản 500k xác minh ngay",
        model="ag/gemini-3.8-flash-low",
        fallback_model="bedrock:us.amazon.nova-pro-v1:0",
    )
    assert fb_grounded_out["analysis_source"] == "fallback"
    assert fb_grounded_out["risk_level"] == "check"
    assert [f["quote"] for f in fb_grounded_out["flagged_sentences"]] == [
        "CHUYỂN KHOẢN 500K\nXÁC MINH NGAY.",
    ]
    jsonschema.validate(fb_grounded_out, analyze.SCHEMA)
    assert any("dropped=1" in msg and "kept=1" in msg for msg in _log_handler.messages)
    assert all("CAU_TRICH_BIA_DU_PHONG" not in msg for msg in _log_handler.messages)

    # 3. Bằng chứng ảnh (input_text rỗng): đối chiếu với out["messages"]
    _log_handler.messages.clear()
    img_reply = {
        **example,
        "messages": [
            {"sender": "other", "text": "Anh cài app theo link để nhận hoàn tiền nhé.", "step_index": 4, "sent_at": None}
        ],
        "flagged_sentences": [
            {"quote": "anh cài app theo link để nhận hoàn tiền nhé", "tactic": "Gửi link lạ", "explanation": "Khớp lời thoại."},
            {"quote": "Chuyển 20 triệu vào tài khoản công an", "tactic": "Bịa", "explanation": "Không có trong messages."},
        ],
    }
    analyze.chat = lambda *a, **k: (json.dumps(img_reply, ensure_ascii=False), {}, 0)
    img_grounded_out = analyze.analyze_evidence(image_bytes=b"\x89PNG\r\n\x1a\n")
    assert [f["quote"] for f in img_grounded_out["flagged_sentences"]] == [
        "anh cài app theo link để nhận hoàn tiền nhé",
    ]
    jsonschema.validate(img_grounded_out, analyze.SCHEMA)
finally:
    analyze.logger.removeHandler(_log_handler)

# Kiểm tra tách system_prompt cố định, user_prompt biến thiên, rút gọn schema và bật response_format
captured = []


def _capture_chat(prompt, image_bytes=None, model=None, timeout=55, system_prompt=None, response_format=None):
    captured.append({
        "prompt": prompt,
        "system_prompt": system_prompt,
        "response_format": response_format,
    })
    return json.dumps(safe_example, ensure_ascii=False), {}, 0.1


analyze.chat = _capture_chat
analyze.analyze_evidence(text="Chào anh, chiều nay họp nhé.", case_summary="Hồ sơ A")
analyze.analyze_evidence(text="Mai đi ăn phở không?", case_summary=None)
assert len(captured) == 2
assert captured[0]["system_prompt"] and captured[0]["system_prompt"] == captured[1]["system_prompt"]
assert "additionalProperties" not in captured[0]["system_prompt"]
assert "Chào anh, chiều nay họp nhé." not in captured[0]["system_prompt"]
assert "Tóm tắt hồ sơ trước đó: Hồ sơ A" in captured[0]["prompt"]
assert "Chào anh, chiều nay họp nhé." in captured[0]["prompt"]
assert "Thư viện kịch bản hợp lệ" not in captured[0]["prompt"]
assert captured[0]["response_format"] == {"type": "json_object"}
assert captured[1]["response_format"] == {"type": "json_object"}

print("ok")
