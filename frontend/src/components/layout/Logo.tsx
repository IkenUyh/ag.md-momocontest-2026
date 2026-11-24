import { useId } from 'react'

/*
  Dấu hiệu của ví: tấm khiên hai nửa sáng tối, giữa là dấu tích,
  đặt trên ô trắng bo góc. Tự vẽ, không lấy từ thương hiệu nào.
*/
export function Logo({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#19a593" />
          <stop offset="1" stopColor="#00594f" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="#fff" />
      {/* Nửa trái sáng hơn tạo khối cho tấm khiên */}
      <path
        d="M16 5.5 7.8 8.6v6.7c0 5.2 3.4 9.2 8.2 11.2 4.8-2 8.2-6 8.2-11.2V8.6z"
        fill={`url(#${id}-g)`}
      />
      <path d="M16 5.5 7.8 8.6v6.7c0 5.2 3.4 9.2 8.2 11.2z" fill="#fff" opacity="0.14" />
      <path
        d="m11.9 16.1 2.8 2.8 5.5-5.7"
        fill="none"
        stroke="#fff"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
