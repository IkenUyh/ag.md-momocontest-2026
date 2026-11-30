"""Đọc cấu hình ứng dụng từ biến môi trường và thiết lập đường dẫn import module ai/."""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass, field
from pathlib import Path

# Đường dẫn thư mục backend/ và thư mục gốc repo
BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent


def ensure_repo_root_in_path() -> Path:
    """Đảm bảo thư mục gốc repo có trong sys.path để import được gói ai/ từ mọi thư mục chạy."""
    repo_root_str = str(REPO_ROOT)
    if repo_root_str not in sys.path:
        sys.path.insert(0, repo_root_str)
    return REPO_ROOT


def _load_dotenv_if_present() -> None:
    """Nạp file .env trong backend/ nếu có (không ghi đè biến môi trường đã đặt sẵn)."""
    env_path = BACKEND_DIR / ".env"
    if not env_path.is_file():
        return
    try:
        from dotenv import load_dotenv

        load_dotenv(dotenv_path=env_path, override=False)
    except ImportError:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value


_load_dotenv_if_present()
ensure_repo_root_in_path()


def _parse_origins(raw: str) -> list[str]:
    origins = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    return origins or ["http://localhost:5173"]


def _parse_bool(raw: str, default: bool = False) -> bool:
    val = raw.strip().lower()
    if not val:
        return default
    return val in {"1", "true", "yes", "on"}


def _parse_int(raw: str, default: int) -> int:
    val = raw.strip()
    if not val:
        return default
    try:
        return int(val)
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    allowed_origins: list[str] = field(default_factory=lambda: ["http://localhost:5173"])
    database_url: str = "sqlite:///./data/app.db"
    frontend_url: str = ""
    llm_api_key: str = ""
    llm_base_url: str = ""
    llm_model: str = ""
    llm_fallback_model: str = ""
    google_safe_browsing_api_key: str = ""
    use_mock_ai: bool = False
    upload_dir: str = "./data/uploads"
    rate_limit_ai_per_minute: int = 20
    rate_limit_lookup_per_minute: int = 30
    rate_limit_write_per_minute: int = 30
    rate_limit_window_seconds: int = 60
    image_retention_days: int = 30
    image_cleanup_interval_seconds: int = 86400
    # Chuyển chậm: tiền nằm chờ bấy nhiêu giây trước khi đi, hủy được trong lúc chờ
    delayed_transfer_seconds: int = 900
    # Chu kỳ quét và chốt giao dịch chuyển chậm quá hạn (giây)
    delayed_transfer_settle_interval_seconds: float = 15

    @property
    def upload_path(self) -> Path:
        path = Path(self.upload_dir)
        if not path.is_absolute():
            path = (BACKEND_DIR / path).resolve()
        return path


def load_settings() -> Settings:
    return Settings(
        allowed_origins=_parse_origins(os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")),
        database_url=os.getenv("DATABASE_URL", "sqlite:///./data/app.db").strip()
        or "sqlite:///./data/app.db",
        frontend_url=os.getenv("FRONTEND_URL", "").strip().rstrip("/"),
        llm_api_key=os.getenv("LLM_API_KEY", "").strip(),
        llm_base_url=os.getenv("LLM_BASE_URL", "").strip(),
        llm_model=os.getenv("LLM_MODEL", "").strip(),
        llm_fallback_model=os.getenv("LLM_FALLBACK_MODEL", "").strip(),
        google_safe_browsing_api_key=os.getenv("GOOGLE_SAFE_BROWSING_API_KEY", "").strip(),
        use_mock_ai=_parse_bool(os.getenv("USE_MOCK_AI", ""), default=False),
        upload_dir=os.getenv("UPLOAD_DIR", "./data/uploads").strip() or "./data/uploads",
        rate_limit_ai_per_minute=_parse_int(os.getenv("RATE_LIMIT_AI_PER_MINUTE", ""), default=20),
        rate_limit_lookup_per_minute=_parse_int(
            os.getenv("RATE_LIMIT_LOOKUP_PER_MINUTE", ""), default=30
        ),
        rate_limit_write_per_minute=_parse_int(
            os.getenv("RATE_LIMIT_WRITE_PER_MINUTE", ""), default=30
        ),
        rate_limit_window_seconds=_parse_int(os.getenv("RATE_LIMIT_WINDOW_SECONDS", ""), default=60),
        image_retention_days=max(
            1, _parse_int(os.getenv("IMAGE_RETENTION_DAYS", ""), default=30)
        ),
        image_cleanup_interval_seconds=max(
            1, _parse_int(os.getenv("IMAGE_CLEANUP_INTERVAL_SECONDS", ""), default=86400)
        ),
        delayed_transfer_seconds=max(
            10, _parse_int(os.getenv("DELAYED_TRANSFER_SECONDS", ""), default=900)
        ),
        delayed_transfer_settle_interval_seconds=max(
            1, _parse_int(os.getenv("DELAYED_TRANSFER_SETTLE_INTERVAL_SECONDS", ""), default=15)
        ),
    )


settings = load_settings()

