"""Kiểm thử phân loại lỗi ảnh (UNSUPPORTED_FILE, IMAGE_UNREADABLE, AI_UNAVAILABLE) và ảnh không phải đoạn chat."""

from __future__ import annotations

import io
import json
import urllib.error
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from botocore.exceptions import ClientError
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from ai import analyze as ai_analyze, llm as ai_llm
from app import config, db, main
from app.models import list_evidences_for_case
from image_fixtures import make_heic, make_jpeg, make_png, make_webp


@pytest.fixture()
def env_setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_img_val.db"
    upload_dir = tmp_path / "uploads"

    test_engine = db.build_engine(f"sqlite:///{db_file}")
    test_session_local = sessionmaker(
        bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )

    monkeypatch.setattr(db, "engine", test_engine)
    monkeypatch.setattr(db, "SessionLocal", test_session_local)
    monkeypatch.setattr(main, "SessionLocal", test_session_local)
    monkeypatch.setattr(
        config,
        "settings",
        replace(
            config.settings,
            use_mock_ai=False,
            upload_dir=str(upload_dir),
            frontend_url="http://localhost:5173",
            llm_model="test-model",
            llm_fallback_model="",
        ),
    )
    monkeypatch.setenv("LLM_BASE_URL", "http://127.0.0.1:9")
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    monkeypatch.setenv("LLM_MODEL", "test-model")
    monkeypatch.setenv("LLM_FALLBACK_MODEL", "")

    def _override_get_db():
        session = test_session_local()
        try:
            yield session
        finally:
            session.close()

    main.app.dependency_overrides[db.get_db] = _override_get_db
    db.init_db(test_engine)

    try:
        with TestClient(main.app) as test_client:
            yield test_client, test_session_local, upload_dir
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()


def _create_case(client: TestClient, device_id: str = "dev-img-val") -> str:
    res = client.post(
        "/api/cases",
        headers={"X-Device-Id": device_id},
        json={"title": "Hồ sơ kiểm tra ảnh", "channel": "zalo"},
    )
    assert res.status_code == 201
    return res.json()["id"]


def _post_image(client: TestClient, case_id: str, device_id: str, name: str, data: bytes, ctype: str):
    return client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "image", "store_image": "true"},
        files={"file": (name, data, ctype)},
    )


def test_unsupported_non_image_and_heic_return_415(env_setup) -> None:
    client, session_local, upload_dir = env_setup
    device_id = "dev-img-415"
    case_id = _create_case(client, device_id)

    for fname, data, ctype in [
        ("fake.jpg", b"not an image text content", "image/jpeg"),
        ("photo.heic", make_heic(), "image/heic"),
        ("renamed_heic.jpg", make_heic(), "image/jpeg"),
    ]:
        res = _post_image(client, case_id, device_id, fname, data, ctype)
        assert res.status_code == 415
        assert res.json()["error"]["code"] == "UNSUPPORTED_FILE"

    assert not upload_dir.exists() or list(upload_dir.iterdir()) == []
    with session_local() as session:
        assert list_evidences_for_case(session, case_id) == []


@pytest.mark.parametrize(
    ("fname", "data", "ctype"),
    [
        ("empty.jpg", b"", "image/jpeg"),
        ("trunc.jpg", make_jpeg(64, 64)[:-4], "image/jpeg"),
        ("trunc.png", make_png(64, 64)[:45], "image/png"),
        ("trunc.webp", make_webp(64, 64)[:-3], "image/webp"),
        ("tiny_1x1.png", make_png(1, 1), "image/png"),
        ("tiny_16x16.png", make_png(16, 16), "image/png"),
        ("tiny_16x16.jpg", make_jpeg(16, 16), "image/jpeg"),
        ("tiny_16x16.webp", make_webp(16, 16), "image/webp"),
    ],
)
def test_corrupt_or_too_small_image_returns_422_image_unreadable(
    env_setup, fname: str, data: bytes, ctype: str
) -> None:
    client, session_local, upload_dir = env_setup
    device_id = "dev-img-422"
    case_id = _create_case(client, device_id)

    res = _post_image(client, case_id, device_id, fname, data, ctype)
    assert res.status_code == 422
    body = res.json()["error"]
    assert body["code"] == "IMAGE_UNREADABLE"
    assert "không đọc được" in body["message"]
    assert not upload_dir.exists() or list(upload_dir.iterdir()) == []
    with session_local() as session:
        assert list_evidences_for_case(session, case_id) == []


def test_blank_and_non_chat_images_return_200_with_prompt_advice(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local, _upload_dir = env_setup
    device_id = "dev-img-non-chat"
    case_id = _create_case(client, device_id)

    empty_analysis = {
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
    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (json.dumps(empty_analysis, ensure_ascii=False), {}, 0.1),
    )

    for fname in ("blank.png", "photo_not_chat.png"):
        res = _post_image(client, case_id, device_id, fname, make_png(64, 64), "image/png")
        assert res.status_code == 200
        ev_analysis = res.json()["evidence"]["analysis"]
        assert ev_analysis["risk_level"] == "safe"
        assert any("Ảnh này không giống đoạn chat" in a for a in ev_analysis["advice"])


def test_model_400_on_image_returns_422_without_fallback(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local, upload_dir = env_setup
    device_id = "dev-img-model-400"
    case_id = _create_case(client, device_id)

    monkeypatch.setattr(
        config,
        "settings",
        replace(
            config.settings,
            llm_model="ag/gemini-3.8-flash-low",
            llm_fallback_model="bedrock:us.amazon.nova-pro-v1:0",
        ),
    )

    seen_models: list[str] = []

    def fake_urlopen(req, timeout=55):
        seen_models.append(json.loads(req.data.decode("utf-8"))["model"])
        raise urllib.error.HTTPError(
            req.full_url,
            400,
            "Bad Request",
            {},
            io.BytesIO(b'{"error":{"message":"Unable to decode input image"}}'),
        )

    monkeypatch.setattr(ai_llm.urllib.request, "urlopen", fake_urlopen)

    res1 = _post_image(client, case_id, device_id, "odd.png", make_png(64, 64), "image/png")
    assert res1.status_code == 422
    assert res1.json()["error"]["code"] == "IMAGE_UNREADABLE"
    assert seen_models == ["ag/gemini-3.8-flash-low"]

    # Đường Bedrock ném ValidationException liên quan tới ảnh -> 422 IMAGE_UNREADABLE
    class FakeBedrockClient:
        def converse(self, **_kwargs: Any):
            raise ClientError(
                {
                    "Error": {
                        "Code": "ValidationException",
                        "Message": "The image format is invalid or corrupted.",
                    },
                    "ResponseMetadata": {"HTTPStatusCode": 400},
                },
                "Converse",
            )

    monkeypatch.setattr(
        config,
        "settings",
        replace(
            config.settings,
            llm_model="bedrock:us.amazon.nova-pro-v1:0",
            llm_fallback_model="",
        ),
    )
    monkeypatch.setattr(ai_llm, "_bedrock_client", lambda *_a, **_k: FakeBedrockClient())

    res2 = _post_image(client, case_id, device_id, "odd2.jpg", make_jpeg(64, 64), "image/jpeg")
    assert res2.status_code == 422
    assert res2.json()["error"]["code"] == "IMAGE_UNREADABLE"

    assert not upload_dir.exists() or list(upload_dir.iterdir()) == []
    with session_local() as session:
        assert list_evidences_for_case(session, case_id) == []


def test_oversized_image_returns_413_file_too_large(env_setup) -> None:
    client, session_local, upload_dir = env_setup
    device_id = "dev-img-413"
    case_id = _create_case(client, device_id)

    oversized = make_jpeg(64, 64) + b"\x00" * (10 * 1024 * 1024)
    res = _post_image(client, case_id, device_id, "too_big.jpg", oversized, "image/jpeg")
    assert res.status_code == 413
    assert res.json()["error"]["code"] == "FILE_TOO_LARGE"
    assert not upload_dir.exists() or list(upload_dir.iterdir()) == []
    with session_local() as session:
        assert list_evidences_for_case(session, case_id) == []


def test_real_ai_outage_and_timeout_still_return_503_and_504(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local, _upload_dir = env_setup
    device_id = "dev-img-503"
    case_id = _create_case(client, device_id)

    def raise_503(req, timeout=55):
        raise urllib.error.HTTPError(req.full_url, 503, "Service Unavailable", {}, io.BytesIO(b"{}"))

    monkeypatch.setattr(ai_llm.urllib.request, "urlopen", raise_503)
    res_503 = _post_image(client, case_id, device_id, "ok.png", make_png(64, 64), "image/png")
    assert res_503.status_code == 503
    assert res_503.json()["error"]["code"] == "AI_UNAVAILABLE"

    def raise_conn(req, timeout=55):
        raise urllib.error.URLError("connection refused")

    monkeypatch.setattr(ai_llm.urllib.request, "urlopen", raise_conn)
    res_conn = _post_image(client, case_id, device_id, "ok2.png", make_png(64, 64), "image/png")
    assert res_conn.status_code == 503
    assert res_conn.json()["error"]["code"] == "AI_UNAVAILABLE"

    def raise_timeout(req, timeout=55):
        raise TimeoutError("timed out")

    monkeypatch.setattr(ai_llm.urllib.request, "urlopen", raise_timeout)
    res_504 = _post_image(client, case_id, device_id, "ok3.png", make_png(64, 64), "image/png")
    assert res_504.status_code == 504
    assert res_504.json()["error"]["code"] == "AI_TIMEOUT"
