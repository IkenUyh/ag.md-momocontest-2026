/*
  Hình minh hoạ cho banner hồ sơ nghi vấn: điện thoại đang mở cuộc trò chuyện,
  một tin nhắn bị đánh dấu nghi vấn, kính lúp soi vào tin đó. Tự vẽ.
*/
export function CaseCheckArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 112" aria-hidden className={className}>
      {/* Bóng đổ dưới điện thoại */}
      <ellipse cx="54" cy="106" rx="34" ry="4" fill="var(--color-brand-strong)" opacity="0.12" />
      {/* Điện thoại */}
      <rect x="22" y="4" width="64" height="100" rx="12" fill="var(--color-brand-strong)" />
      <rect x="26" y="8" width="56" height="92" rx="9" fill="#fff" />
      <rect x="46" y="11" width="16" height="3" rx="1.5" fill="var(--color-hairline)" />
      {/* Tin nhắn người lạ */}
      <rect x="31" y="22" width="36" height="14" rx="6" fill="#eef1f1" />
      <rect x="35" y="27.5" width="22" height="3" rx="1.5" fill="#c3cccb" />
      {/* Tin nhắn nghi vấn */}
      <rect x="31" y="41" width="44" height="22" rx="6" fill="var(--color-check-soft)" />
      <rect x="35" y="46.5" width="30" height="3" rx="1.5" fill="#e0751a" opacity="0.55" />
      <rect x="35" y="53.5" width="20" height="3" rx="1.5" fill="#e0751a" opacity="0.55" />
      {/* Tin nhắn của mình */}
      <rect x="45" y="68" width="32" height="12" rx="6" fill="var(--color-brand-soft)" />
      <rect
        x="50"
        y="72.5"
        width="18"
        height="3"
        rx="1.5"
        fill="var(--color-brand)"
        opacity="0.5"
      />
      {/* Nhãn cảnh báo trên tin nghi vấn */}
      <circle cx="76" cy="41" r="8" fill="#e0751a" />
      <rect x="75" y="36" width="2" height="6" rx="1" fill="#fff" />
      <circle cx="76" cy="45" r="1.2" fill="#fff" />
      {/* Kính lúp */}
      <path
        d="m97.5 80.5 13 13"
        stroke="var(--color-brand-strong)"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <circle
        cx="86"
        cy="69"
        r="16"
        fill="#fff"
        fillOpacity="0.55"
        stroke="var(--color-brand)"
        strokeWidth="6"
      />
      <path
        d="M78 64a9 9 0 0 1 7-5"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}
