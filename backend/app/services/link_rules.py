"""Tầng luật cứng kiểm tra link độc hại cục bộ và qua Google Safe Browsing API v4."""

from __future__ import annotations

import copy
import ipaddress
import logging
import re
from typing import Any
from urllib.parse import urlparse

import httpx

from app import config
from app.rules_loader import load_rules_config
from app.services.cases_service import LINK_VERDICT_ORDER, max_risk
from app.services.masking import dedupe_preserve_order

SAFE_BROWSING_ENDPOINT = "https://safebrowsing.googleapis.com/v4/threatMatches:find"
SAFE_BROWSING_TIMEOUT_SECONDS = 4.0

logger = logging.getLogger("backend.link_rules")

_URL_PATTERN = re.compile(r"(?:https?://|www\.)[^\s<>\"']+", re.IGNORECASE)
_APK_URL_PATTERN = re.compile(r"\.apk(?:$|[/?&#])", re.IGNORECASE)
_LABEL_SPLIT_PATTERN = re.compile(r"[.\-_]+")
_CALL_FORWARDING_PATTERN = re.compile(
    r"\*{1,2}(?:21|61|62|67|004)\*[ \t]*(\+?\d[\d \t.-]{5,18}\d)(?:\*\d{1,3}|\*\*\d{1,2})?#"
)
_TRAILING_PUNCTUATION = ".,;:!?)]}\"'”’"

CALL_FORWARDING_TACTIC = "Chiếm quyền nhận cuộc gọi OTP"
CALL_FORWARDING_EXPLANATION = (
    "Bấm mã này sẽ chuyển hướng cuộc gọi xác thực OTP và cuộc gọi đến sang số điện thoại của kẻ gian."
)
CALL_FORWARDING_ADVICE = (
    "Nếu đã lỡ bấm mã chuyển tiếp cuộc gọi, hãy bấm ngay ##002# trên bàn phím gọi để hủy toàn bộ chuyển tiếp cuộc gọi."
)


def _strip_trailing_punctuation(raw: str) -> str:
    return raw.strip().rstrip(_TRAILING_PUNCTUATION)


def _looks_like_url_or_host(value: str) -> bool:
    if not value or any(ch.isspace() for ch in value):
        return False
    if "://" in value:
        return True
    candidate = value.split("/", 1)[0].split("?", 1)[0].split("#", 1)[0]
    if candidate.startswith("[") and "]" in candidate:
        return True
    host_only = candidate.split(":", 1)[0]
    if "." not in host_only or host_only.startswith(".") or host_only.endswith("."):
        return False
    return any(ch.isalpha() for ch in host_only) or _is_ip_literal(host_only)


def _is_ip_literal(host: str) -> bool:
    clean = host.strip("[]")
    if not clean:
        return False
    try:
        ipaddress.ip_address(clean)
        return True
    except ValueError:
        return False


def _matches_domain(host: str, pattern: str) -> bool:
    target = pattern.strip().lower()
    if not target or not host:
        return False
    if target.startswith("."):
        bare = target.lstrip(".")
        return host == bare or host.endswith(target)
    return host == target or host.endswith(f".{target}")


def extract_urls(
    content: str | None = None,
    *,
    kind: str | None = None,
    existing_links: list[str] | None = None,
) -> list[str]:
    """Trích danh sách URL từ nội dung người dùng gửi và từ entities.links của AI."""
    candidates: list[str] = []
    if content:
        cleaned = content.strip()
        for match in _URL_PATTERN.findall(cleaned):
            url = _strip_trailing_punctuation(match)
            if url:
                candidates.append(url)
        if kind in {"link", "qr"}:
            direct = _strip_trailing_punctuation(cleaned)
            if _looks_like_url_or_host(direct):
                candidates.append(direct)

    for link in existing_links or []:
        if isinstance(link, str):
            trimmed = _strip_trailing_punctuation(link)
            if trimmed:
                candidates.append(trimmed)

    return dedupe_preserve_order(candidates)


def evaluate_url_local(url: str, rules_cfg: dict[str, Any] | None = None) -> dict[str, Any]:
    """Đánh giá một URL theo luật cứng cục bộ trước khi tổng hợp kết quả."""
    cfg = rules_cfg if rules_cfg is not None else load_rules_config()
    raw = url.strip()
    lowered = raw.lower()
    parsed = urlparse(raw if "://" in raw else f"http://{raw}")
    host = (parsed.hostname or "").lower().rstrip(".")
    path = (parsed.path or "").lower()

    if path.endswith(".apk") or _APK_URL_PATTERN.search(lowered):
        return {
            "url": raw,
            "verdict": "dangerous",
            "reason": "Link trỏ tới tệp cài đặt .apk ngoài kho ứng dụng, dễ chứa mã độc chiếm quyền điện thoại.",
            "source": "local_rules",
            "threat_type": "APK_MALWARE",
        }

    if _is_ip_literal(host):
        return {
            "url": raw,
            "verdict": "dangerous",
            "reason": "Link dùng địa chỉ IP trần thay cho tên miền chính thức, thường gặp ở trang giả mạo.",
            "source": "local_rules",
            "threat_type": "IP_ADDRESS_URL",
        }

    trusted_domains = [str(d) for d in cfg.get("trusted_official_domains") or []]
    is_official = any(_matches_domain(host, domain) for domain in trusted_domains)

    if not is_official and host:
        host_compact = host.replace("-", "")
        sub_tokens = [str(t).lower() for t in cfg.get("impersonation_substring_tokens") or [] if t]
        label_tokens = {str(t).lower() for t in cfg.get("impersonation_label_tokens") or [] if t}
        host_labels = {part for part in _LABEL_SPLIT_PATTERN.split(host) if part}

        matched_sub = any(tok in host or tok in host_compact for tok in sub_tokens)
        matched_label = bool(label_tokens & host_labels)
        if matched_sub or matched_label:
            return {
                "url": raw,
                "verdict": "dangerous",
                "reason": "Tên miền có dấu hiệu nhái ngân hàng, ví điện tử hoặc cơ quan nhà nước, không thuộc tên miền chính thức.",
                "source": "local_rules",
                "threat_type": "IMPERSONATION",
            }

    shorteners = [str(d) for d in cfg.get("shortener_domains") or []]
    if any(_matches_domain(host, domain) for domain in shorteners):
        return {
            "url": raw,
            "verdict": "suspicious",
            "reason": "Link rút gọn che mất địa chỉ trang đích, cần kiểm tra kỹ trước khi mở.",
            "source": "local_rules",
            "threat_type": "URL_SHORTENER",
        }

    if is_official:
        return {
            "url": raw,
            "verdict": "safe",
            "reason": "Tên miền thuộc danh sách trang chính thức của cơ quan nhà nước, ngân hàng hoặc ví.",
            "source": "local_rules",
            "threat_type": None,
        }

    return {
        "url": raw,
        "verdict": "unknown",
        "reason": "Chưa xác thực được độ tin cậy của trang này. Không nhập mật khẩu hay mã OTP.",
        "source": "local_rules",
        "threat_type": None,
    }


async def check_google_safe_browsing(
    urls: list[str],
    *,
    api_key: str | None = None,
    timeout_seconds: float = SAFE_BROWSING_TIMEOUT_SECONDS,
    http_client: httpx.AsyncClient | None = None,
) -> dict[str, dict[str, Any]]:
    """Tra cứu danh sách URL trên Google Safe Browsing API v4 với timeout 4 giây."""
    key = (api_key if api_key is not None else config.settings.google_safe_browsing_api_key).strip()
    clean_urls = dedupe_preserve_order([u.strip() for u in urls if u and u.strip()])
    if not key or not clean_urls:
        return {}

    payload = {
        "client": {"clientId": "momocontest-antiscam", "clientVersion": "1.0"},
        "threatInfo": {
            "threatTypes": [
                "MALWARE",
                "SOCIAL_ENGINEERING",
                "UNWANTED_SOFTWARE",
                "POTENTIALLY_HARMFUL_APPLICATION",
            ],
            "platformTypes": ["ANY_PLATFORM"],
            "threatEntryTypes": ["URL"],
            "threatEntries": [{"url": url} for url in clean_urls],
        },
    }

    try:
        if http_client is not None:
            response = await http_client.post(
                SAFE_BROWSING_ENDPOINT,
                params={"key": key},
                json=payload,
                timeout=timeout_seconds,
            )
        else:
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                response = await client.post(
                    SAFE_BROWSING_ENDPOINT,
                    params={"key": key},
                    json=payload,
                    timeout=timeout_seconds,
                )
        response.raise_for_status()
        body = response.json()
    except Exception as exc:  # noqa: BLE001
        logger.warning("Google Safe Browsing lookup skipped (%s)", type(exc).__name__)
        return {}

    results: dict[str, dict[str, Any]] = {}
    for match in body.get("matches") or []:
        matched_url = str(((match.get("threat") or {}).get("url")) or "").strip()
        if matched_url:
            threat_type = str(match.get("threatType") or "").strip() or None
            results[matched_url] = {
                "url": matched_url,
                "verdict": "dangerous",
                "reason": "Google Safe Browsing cảnh báo đường link này có dấu hiệu lừa đảo hoặc mã độc.",
                "source": "google_safe_browsing",
                "threat_type": threat_type,
            }
    return results


def _pick_heavier_link_check(first: dict[str, Any], second: dict[str, Any]) -> dict[str, Any]:
    rank_first = LINK_VERDICT_ORDER.get(first.get("verdict", "unknown"), 0)
    rank_second = LINK_VERDICT_ORDER.get(second.get("verdict", "unknown"), 0)
    if rank_second > rank_first:
        return second
    if rank_second == rank_first and second.get("source") == "google_safe_browsing":
        return second
    return first


async def check_links(
    urls: list[str],
    *,
    api_key: str | None = None,
    rules_cfg: dict[str, Any] | None = None,
    http_client: httpx.AsyncClient | None = None,
) -> list[dict[str, Any]]:
    """Kiểm tra danh sách URL bằng luật cục bộ kết hợp Google Safe Browsing (giữ mức nặng hơn)."""
    clean_urls = dedupe_preserve_order([u.strip() for u in urls if u and u.strip()])
    if not clean_urls:
        return []

    cfg = rules_cfg if rules_cfg is not None else load_rules_config()
    local_results = [evaluate_url_local(url, rules_cfg=cfg) for url in clean_urls]
    gsb_results = await check_google_safe_browsing(
        clean_urls,
        api_key=api_key,
        http_client=http_client,
    )

    merged: list[dict[str, Any]] = []
    for item in local_results:
        gsb_item = gsb_results.get(item["url"])
        merged.append(_pick_heavier_link_check(item, gsb_item) if gsb_item else item)
    return merged


def apply_link_checks_to_analysis(
    analysis: dict[str, Any],
    hard_checks: list[dict[str, str]],
    extracted_urls: list[str] | None = None,
) -> dict[str, Any]:
    """Gộp kết quả luật cứng vào analysis.link_checks và nâng risk_level khi có link xấu."""
    updated = copy.deepcopy(analysis)
    entities = dict(updated.get("entities") or {})
    existing_links = [str(u) for u in (entities.get("links") or []) if isinstance(u, str)]
    entities["links"] = dedupe_preserve_order([*existing_links, *(extracted_urls or [])])
    updated["entities"] = entities

    index_by_url: dict[str, int] = {}
    merged_checks: list[dict[str, str]] = []
    for raw_item in [*(updated.get("link_checks") or []), *hard_checks]:
        if not isinstance(raw_item, dict):
            continue
        url = str(raw_item.get("url") or "").strip()
        if not url:
            continue
        entry = {
            "url": url,
            "verdict": str(raw_item.get("verdict") or "unknown"),
            "reason": str(raw_item.get("reason") or ""),
        }
        if url not in index_by_url:
            index_by_url[url] = len(merged_checks)
            merged_checks.append(entry)
        else:
            pos = index_by_url[url]
            merged_checks[pos] = _pick_heavier_link_check(merged_checks[pos], entry)

    updated["link_checks"] = merged_checks

    risk = str(updated.get("risk_level") or "safe")
    has_dangerous = any(item["verdict"] == "dangerous" for item in merged_checks)
    has_suspicious = any(item["verdict"] == "suspicious" for item in merged_checks)
    if has_dangerous:
        risk = max_risk(risk, "danger")
    elif has_suspicious:
        risk = max_risk(risk, "check")
    updated["risk_level"] = risk

    advice = dedupe_preserve_order([str(a) for a in (updated.get("advice") or []) if isinstance(a, str)])
    if (has_dangerous or has_suspicious) and not advice:
        advice.append(
            "Không mở đường link đáng ngờ, không nhập mã OTP và không cài ứng dụng từ file lạ."
        )
    updated["advice"] = advice

    return updated


def extract_call_forwarding_codes(*texts: str | None) -> list[str]:
    """Trích các cú pháp MMI/USSD chuyển tiếp cuộc gọi (**21*, **67*, **61*, **62*...) kèm SĐT và dấu #."""
    found: list[str] = []
    seen_compact: set[str] = set()
    for text in texts:
        if not isinstance(text, str) or not text:
            continue
        for match in _CALL_FORWARDING_PATTERN.finditer(text):
            digits = re.sub(r"\D", "", match.group(1))
            if not (7 <= len(digits) <= 15):
                continue
            code = match.group(0).strip()
            compact = re.sub(r"[ \t]+", "", code)
            if compact not in seen_compact:
                seen_compact.add(compact)
                found.append(code)
    return found


def apply_call_forwarding_rules_to_analysis(
    analysis: dict[str, Any],
    *,
    cleaned_content: str | None = None,
) -> dict[str, Any]:
    """Phát hiện cú pháp chuyển tiếp cuộc gọi trong bằng chứng hoặc kết quả AI, nâng risk_level và bổ sung cảnh báo."""
    updated = copy.deepcopy(analysis)
    texts_to_scan: list[str | None] = [cleaned_content]

    for msg in updated.get("messages") or []:
        if isinstance(msg, dict):
            texts_to_scan.append(msg.get("text"))

    for fs in updated.get("flagged_sentences") or []:
        if isinstance(fs, dict):
            texts_to_scan.append(fs.get("quote"))

    codes = extract_call_forwarding_codes(*texts_to_scan)
    if not codes:
        return updated

    updated["risk_level"] = max_risk(str(updated.get("risk_level") or "safe"), "danger")

    flagged: list[dict[str, str]] = []
    index_by_quote: dict[str, int] = {}
    for raw_fs in updated.get("flagged_sentences") or []:
        if not isinstance(raw_fs, dict):
            continue
        quote = str(raw_fs.get("quote") or "").strip()
        tactic = str(raw_fs.get("tactic") or "").strip()
        explanation = str(raw_fs.get("explanation") or "").strip()
        if not (quote or tactic or explanation):
            continue
        entry = {"quote": quote, "tactic": tactic, "explanation": explanation}
        if quote:
            norm_quote = " ".join(quote.split()).casefold()
            if norm_quote not in index_by_quote:
                index_by_quote[norm_quote] = len(flagged)
                flagged.append(entry)
        else:
            flagged.append(entry)

    for code in codes:
        norm_code = " ".join(code.split()).casefold()
        rule_entry = {
            "quote": code,
            "tactic": CALL_FORWARDING_TACTIC,
            "explanation": CALL_FORWARDING_EXPLANATION,
        }
        if norm_code in index_by_quote:
            flagged[index_by_quote[norm_code]] = rule_entry
        else:
            index_by_quote[norm_code] = len(flagged)
            flagged.append(rule_entry)

    updated["flagged_sentences"] = flagged

    advice = dedupe_preserve_order(
        [str(a) for a in (updated.get("advice") or []) if isinstance(a, str) and a.strip()]
    )
    if not any("##002#" in item for item in advice):
        advice = [CALL_FORWARDING_ADVICE, *advice]
    updated["advice"] = advice

    return updated
