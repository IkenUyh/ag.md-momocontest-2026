"""Router công khai tra cứu nhanh số điện thoại, số tài khoản hoặc đường link (miễn X-Device-Id)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.rate_limit import require_lookup_rate_limit
from app.schemas import LookupLinkCheck, LookupResponse
from app.services.cases_service import max_risk
from app.services.clusters import summarize_risky_cases_for_entity
from app.services.link_rules import check_links
from app.services.lookup_service import detect_lookup_entity, mask_lookup_value

router = APIRouter(prefix="/api/lookup", tags=["lookup"])


@router.get("", response_model=LookupResponse, dependencies=[Depends(require_lookup_rate_limit)])
async def lookup_entity(
    q: str = Query(default=""),
    db: Session = Depends(get_db),
) -> LookupResponse:
    """Tra cứu thực thể theo số hồ sơ rủi ro trên toàn hệ thống và kiểm tra link.

    Tính cả hồ sơ mẫu (dữ liệu giả) để khớp với số seen_in_cases mà kết luận CP2 đưa ra,
    tránh cảnh dòng tra cứu báo "chưa thấy" rồi kết luận ngay sau lại báo có hồ sơ.
    """
    kind, entity_kind, value_norm, url_for_check = detect_lookup_entity(q)
    seen_in_cases, scenarios, last_seen_at, risk_level = summarize_risky_cases_for_entity(
        db,
        kind=entity_kind,
        value_norm=value_norm,
        exclude_demo=False,
    )

    link_check: LookupLinkCheck | None = None
    if kind == "link" and url_for_check:
        checks = await check_links([url_for_check])
        if checks:
            raw_check = checks[0]
            verdict = raw_check.get("verdict", "unknown")
            source = raw_check.get("source") or "local_rules"
            link_check = LookupLinkCheck(
                url=raw_check["url"],
                verdict=verdict,
                reason=raw_check.get("reason", ""),
                source=source,
                threat_type=raw_check.get("threat_type"),
            )
            if verdict == "dangerous":
                risk_level = max_risk(risk_level, "danger")
            elif verdict == "suspicious":
                risk_level = max_risk(risk_level, "check")

    return LookupResponse(
        kind=kind,
        normalized=mask_lookup_value(kind, value_norm),
        seen_in_cases=seen_in_cases,
        risk_level=risk_level,  # type: ignore[arg-type]
        scenarios=scenarios,
        last_seen_at=last_seen_at,
        link_check=link_check,
    )
