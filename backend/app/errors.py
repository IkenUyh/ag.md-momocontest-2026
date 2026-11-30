"""Định nghĩa AppError và bộ xử lý lỗi toàn cục theo đúng hợp đồng API."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("backend.errors")

# Bảng thông điệp tiếng Việt mặc định khớp docs/api-contract.md
DEFAULT_ERROR_MESSAGES: dict[str, str] = {
    "MISSING_DEVICE_ID": "Thiết bị chưa được nhận diện. Bạn tải lại trang giúp mình nhé.",
    "VALIDATION_ERROR": "Dữ liệu gửi lên chưa hợp lệ. Bạn kiểm tra lại giúp mình nhé.",
    "CASE_EMPTY": "Hồ sơ chưa có bằng chứng nào. Bạn thêm ảnh chụp tin nhắn trước nhé.",
    "CASE_NOT_FOUND": "Không tìm thấy hồ sơ này.",
    "CLUSTER_NOT_FOUND": "Không tìm thấy cụm hồ sơ này.",
    "TRANSFER_NOT_FOUND": "Không tìm thấy giao dịch này.",
    "TRANSFER_FINISHED": "Giao dịch này đã có kết luận rồi.",
    "TRANSFER_ALREADY_SENT": "Đã hết giờ chờ, tiền đã chuyển đi nên không hủy được nữa.",
    "SHARE_NOT_FOUND": "Link này không đúng hoặc đã bị xóa.",
    "SHARE_EXPIRED": "Link này đã hết hạn sau 7 ngày.",
    "FILE_TOO_LARGE": "Ảnh lớn quá 10 MB. Bạn chụp lại hoặc cắt bớt ảnh nhé.",
    "UNSUPPORTED_FILE": "Mình chỉ đọc được ảnh JPG, PNG hoặc WebP.",
    "IMAGE_UNREADABLE": "Ảnh này mình không đọc được. Bạn chụp lại màn hình đoạn chat rồi gửi nhé.",
    "RATE_LIMITED": "Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại nhé.",
    "AI_UNAVAILABLE": "Trợ lý AI đang bận. Bạn thử lại sau ít phút nhé.",
    "AI_TIMEOUT": "Phân tích lâu hơn dự kiến. Bạn thử gửi lại nhé.",
    "INTERNAL_ERROR": "Hệ thống đang gặp sự cố. Bạn thử lại sau ít phút nhé.",
}

_FIELD_VALIDATION_MESSAGES: dict[str, str] = {
    "amount": "Số tiền chưa đúng. Bạn nhập lại giúp mình nhé.",
    "lost_amount": "Số tiền chưa đúng. Bạn nhập lại giúp mình nhé.",
    "title": "Tiêu đề hồ sơ không được để trống và tối đa 80 ký tự.",
    "channel": "Kênh liên lạc chưa đúng. Bạn chọn lại giúp mình nhé.",
    "recipient_name": "Vui lòng nhập tên người nhận.",
    "recipient_account": "Vui lòng nhập số tài khoản người nhận.",
    "answer": "Câu trả lời không được để trống và tối đa 500 ký tự.",
    "kind": "Loại bằng chứng chưa đúng. Bạn chọn lại giúp mình nhé.",
    "content": "Nội dung bằng chứng không được để trống.",
    "outcome": "Quyết định giao dịch chưa hợp lệ. Chỉ nhận 'sent' hoặc 'cancelled'.",
    "status": "Trạng thái xác minh chưa hợp lệ. Chỉ nhận 'unreviewed', 'confirmed_scam' hoặc 'false_positive'.",
    "limit": "Số lượng mỗi trang phải từ 1 đến 100.",
}


class AppError(Exception):
    """Lỗi nghiệp vụ chuẩn hóa trả về dạng {"error": {"code": ..., "message": ...}}."""

    def __init__(self, status_code: int, code: str, message: str | None = None) -> None:
        self.status_code = status_code
        self.code = code
        self.message = message or DEFAULT_ERROR_MESSAGES.get(
            code, DEFAULT_ERROR_MESSAGES["INTERNAL_ERROR"]
        )
        super().__init__(self.code)


def error_payload(code: str, message: str) -> dict[str, dict[str, str]]:
    return {"error": {"code": code, "message": message}}


def _pick_validation_message(errors: list[dict[str, Any]]) -> str:
    for err in errors:
        loc = err.get("loc") or ()
        for part in reversed(loc):
            if isinstance(part, str) and part in _FIELD_VALIDATION_MESSAGES:
                return _FIELD_VALIDATION_MESSAGES[part]
    return DEFAULT_ERROR_MESSAGES["VALIDATION_ERROR"]


def _map_http_status_to_code(status_code: int) -> tuple[str, str]:
    mapping: dict[int, tuple[str, str]] = {
        400: ("VALIDATION_ERROR", DEFAULT_ERROR_MESSAGES["VALIDATION_ERROR"]),
        404: ("CASE_NOT_FOUND", "Không tìm thấy tài nguyên bạn yêu cầu."),
        405: ("VALIDATION_ERROR", "Phương thức gửi yêu cầu chưa được hỗ trợ."),
        413: ("FILE_TOO_LARGE", DEFAULT_ERROR_MESSAGES["FILE_TOO_LARGE"]),
        415: ("UNSUPPORTED_FILE", DEFAULT_ERROR_MESSAGES["UNSUPPORTED_FILE"]),
        422: ("VALIDATION_ERROR", DEFAULT_ERROR_MESSAGES["VALIDATION_ERROR"]),
        429: ("RATE_LIMITED", DEFAULT_ERROR_MESSAGES["RATE_LIMITED"]),
        503: ("AI_UNAVAILABLE", DEFAULT_ERROR_MESSAGES["AI_UNAVAILABLE"]),
        504: ("AI_TIMEOUT", DEFAULT_ERROR_MESSAGES["AI_TIMEOUT"]),
    }
    return mapping.get(
        status_code,
        ("INTERNAL_ERROR", DEFAULT_ERROR_MESSAGES["INTERNAL_ERROR"]),
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Gắn bộ xử lý lỗi toàn cục để mọi phản hồi lỗi đều đúng chuẩn hợp đồng API."""

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=error_payload(exc.code, exc.message),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        # Không ghi nội dung dữ liệu người dùng gửi lên vào log
        message = _pick_validation_message(list(exc.errors()))
        return JSONResponse(
            status_code=422,
            content=error_payload("VALIDATION_ERROR", message),
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        _request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        code, default_message = _map_http_status_to_code(exc.status_code)
        detail = exc.detail
        if isinstance(detail, dict) and "code" in detail and "message" in detail:
            return JSONResponse(
                status_code=exc.status_code,
                content=error_payload(str(detail["code"]), str(detail["message"])),
            )
        return JSONResponse(
            status_code=exc.status_code,
            content=error_payload(code, default_message),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        # Chỉ ghi loại lỗi và đường dẫn, không ghi nội dung tin nhắn hay ảnh
        logger.error("Unhandled %s at %s %s", type(exc).__name__, request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content=error_payload("INTERNAL_ERROR", DEFAULT_ERROR_MESSAGES["INTERNAL_ERROR"]),
        )

