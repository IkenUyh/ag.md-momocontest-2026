import { useId } from 'react'

/*
  Icon của ví: ô vuông bo góc nền hồng, giữa là tấm khiên trắng có dấu tích.
  Tự vẽ, cùng hình với public/icon.svg (favicon và icon cài lên màn hình chính).
*/
export function Logo({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 512 512" aria-hidden className={className}>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5fa8" />
          <stop offset="0.55" stopColor="#d4136f" />
          <stop offset="1" stopColor="#9c0c51" />
        </linearGradient>
        <linearGradient id={`${id}-sh`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#ffe3f0" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#${id}-bg)`} />
      <ellipse cx="150" cy="96" rx="190" ry="110" fill="#fff" opacity="0.1" />
      <path
        d="M256 92 136 136v92c0 82 50 146 120 178 70-32 120-96 120-178v-92z"
        fill={`url(#${id}-sh)`}
      />
      {/* Nửa trái trắng hẳn, nửa phải ngả hồng nhạt, tạo khối cho tấm khiên */}
      <path d="M256 92v314c-70-32-120-96-120-178v-92z" fill="#fff" />
      <path
        d="m196 252 42 42 82-86"
        fill="none"
        stroke="#d4136f"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
