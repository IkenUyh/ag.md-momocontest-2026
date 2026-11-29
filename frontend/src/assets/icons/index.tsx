import type { SVGProps } from 'react'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'viewBox' | 'width' | 'height'>

export function ChuyenTienIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <circle cx="25.5" cy="25.5" r="15.5" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="22.5" cy="22.5" r="15.5" />
        <path d="M15 17.5H29.5M26 14L29.5 17.5L26 21" />
        <path d="M30 27.5H15.5M19 24L15.5 27.5L19 31" />
      </g>
    </svg>
  )
}

export function QuetQrIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <rect x="14" y="14" width="24" height="24" rx="5" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7.5 14.5V11A3.5 3.5 0 0 1 11 7.5H14.5" />
        <path d="M31.5 7.5H35A3.5 3.5 0 0 1 38.5 11V14.5" />
        <path d="M38.5 31.5V35A3.5 3.5 0 0 1 35 38.5H31.5" />
        <path d="M14.5 38.5H11A3.5 3.5 0 0 1 7.5 35V31.5" />
        <rect x="13" y="13" width="8" height="8" rx="2" />
        <rect x="25" y="13" width="8" height="8" rx="2" />
        <rect x="13" y="25" width="8" height="8" rx="2" />
        <path d="M25.5 25.5H28.5M32.5 25.5V28.5M25.5 32.5H32.5" />
      </g>
    </svg>
  )
}

export function HoSoIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M15.5 9.5H29.5A4 4 0 0 1 33.5 13.5V25.5A7.5 7.5 0 1 1 30.3 39.5H15.5A4 4 0 0 1 11.5 35.5V13.5A4 4 0 0 1 15.5 9.5Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21.5 37H13A4 4 0 0 1 9 33V11A4 4 0 0 1 13 7H27A4 4 0 0 1 31 11V19.5" />
        <path d="M14.5 15H25.5M14.5 21.5H21.5" />
        <circle cx="31.5" cy="30.5" r="7.5" />
        <path d="M37 36L41 40" />
      </g>
    </svg>
  )
}

export function BiLuaIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M26 10C30.5 10 35.5 12.2 38.5 13.6C39.8 14.2 40.5 15.4 40.5 16.8V24.5C40.5 33.5 34.2 39.6 27.4 42.3C26.5 42.7 25.5 42.7 24.6 42.3C17.8 39.6 11.5 33.5 11.5 24.5V16.8C11.5 15.4 12.2 14.2 13.5 13.6C16.5 12.2 21.5 10 26 10Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M23 7C27.5 7 32.5 9.2 35.5 10.6C36.8 11.2 37.5 12.4 37.5 13.8V21.5C37.5 30.5 31.2 36.6 24.4 39.3C23.5 39.7 22.5 39.7 21.6 39.3C14.8 36.6 8.5 30.5 8.5 21.5V13.8C8.5 12.4 9.2 11.2 10.5 10.6C13.5 9.2 18.5 7 23 7Z" />
        <path d="M23 16V24.5" />
        <circle cx="23" cy="30.5" r="1.8" fill="currentColor" stroke="none" />
      </g>
    </svg>
  )
}

export function ChongLuaDaoIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M26 10C30.5 10 35.5 12.2 38.5 13.6C39.8 14.2 40.5 15.4 40.5 16.8V24.5C40.5 33.5 34.2 39.6 27.4 42.3C26.5 42.7 25.5 42.7 24.6 42.3C17.8 39.6 11.5 33.5 11.5 24.5V16.8C11.5 15.4 12.2 14.2 13.5 13.6C16.5 12.2 21.5 10 26 10Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M23 7C27.5 7 32.5 9.2 35.5 10.6C36.8 11.2 37.5 12.4 37.5 13.8V21.5C37.5 30.5 31.2 36.6 24.4 39.3C23.5 39.7 22.5 39.7 21.6 39.3C14.8 36.6 8.5 30.5 8.5 21.5V13.8C8.5 12.4 9.2 11.2 10.5 10.6C13.5 9.2 18.5 7 23 7Z" />
        <path d="M16.5 23.5L21 28L30 18.5" />
      </g>
    </svg>
  )
}

export function TraCuuIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <circle cx="24" cy="24" r="13" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="21" cy="21" r="13" />
        <path d="M30.5 30.5L39 39" />
        <path d="M15.5 21.5L19.5 25.5L27 17.5" />
      </g>
    </svg>
  )
}

export function TaiHienIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <rect x="10" y="12" width="32" height="28" rx="5" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <rect x="7" y="9" width="32" height="28" rx="5" />
        <path d="M14 9V37M32 9V37" />
        <path d="M7 16H14M7 23H14M7 30H14M32 16H39M32 23H39M32 30H39" />
        <path d="M20.2 18.5L27.5 23L20.2 27.5Z" />
      </g>
    </svg>
  )
}

export function GiaoDichIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M14 13.5A4 4 0 0 1 18 9.5H34A4 4 0 0 1 38 13.5V40L34 36.5L30 40L26 36.5L22 40L18 36.5L14 40Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 11A4 4 0 0 1 15 7H31A4 4 0 0 1 35 11V37.5L31 34L27 37.5L23 34L19 37.5L15 34L11 37.5Z" />
        <path d="M16.5 15.5H29.5M16.5 21.5H29.5M16.5 27.5H24.5" />
      </g>
    </svg>
  )
}

export function GioiThieuIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <circle cx="26" cy="26" r="16" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="23" cy="23" r="16" />
        <circle cx="23" cy="15.5" r="1.8" fill="currentColor" stroke="none" />
        <path d="M21 21.5H23V31M20.5 31H25.5" />
      </g>
    </svg>
  )
}

export function DocAnhChatIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M18 14.5H25.5A4 4 0 0 1 29.5 18.5V23H33A4 4 0 0 1 37 27V30.5A4 4 0 0 1 33 34.5H25.5A4 4 0 0 1 21.5 30.5V26H18A4 4 0 0 1 14 22V18.5A4 4 0 0 1 18 14.5Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 13.5V10.5A3.5 3.5 0 0 1 10.5 7H13.5" />
        <path d="M32.5 7H35.5A3.5 3.5 0 0 1 39 10.5V13.5" />
        <path d="M39 32.5V35.5A3.5 3.5 0 0 1 35.5 39H32.5" />
        <path d="M13.5 39H10.5A3.5 3.5 0 0 1 7 35.5V32.5" />
        <path d="M19 23.5H14L11.5 25.5V23A3.5 3.5 0 0 1 11.5 20V15.5A3.5 3.5 0 0 1 15 12H23.5A3.5 3.5 0 0 1 27 15.5V17.5" />
        <path d="M22.5 20.5H31A3.5 3.5 0 0 1 34.5 24V28.5A3.5 3.5 0 0 1 34.5 31.5V34L32 32H22.5A3.5 3.5 0 0 1 19 28.5V24A3.5 3.5 0 0 1 22.5 20.5Z" />
      </g>
    </svg>
  )
}

export function HoSoCuaToiIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M13.5 12.5H20L22.5 16H34.5A3 3 0 0 1 37.5 19V23H39A3 3 0 0 1 41.9 26.8L38 38.5H13.5A3 3 0 0 1 10.5 35.5V15.5A3 3 0 0 1 13.5 12.5Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 33V13A3 3 0 0 1 11 10H17.5L20 13.5H32A3 3 0 0 1 35 16.5V20.5" />
        <path d="M8 33L11.5 23A3 3 0 0 1 14.3 20.5H36.8A2.8 2.8 0 0 1 39.5 24.1L36.2 33.8A3 3 0 0 1 33.4 36H11A3 3 0 0 1 8 33Z" />
      </g>
    </svg>
  )
}

export function ThongBaoIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M15 30C15 22.5 17.5 14 26 14C34.5 14 37 22.5 37 30L39.5 34C40 34.8 39.4 36 38.3 36H13.7C12.6 36 12 34.8 12.5 34Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.5 10.5A2.5 2.5 0 0 1 25.5 10.5" />
        <path d="M12 27.5C12 20 14.5 11.5 23 11.5C31.5 11.5 34 20 34 27.5L36.5 31.5C37 32.3 36.4 33.5 35.3 33.5H10.7C9.6 33.5 9 32.3 9.5 31.5Z" />
        <path d="M19.5 37A4 4 0 0 0 26.5 37" />
      </g>
    </svg>
  )
}

export function HoTroIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <rect x="10" y="24" width="6" height="11" rx="3" />
        <rect x="35" y="24" width="6" height="11" rx="3" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.5 23.5V21A12.5 12.5 0 0 1 35.5 21V23.5" />
        <rect x="7.5" y="21.5" width="6" height="11" rx="3" />
        <rect x="32.5" y="21.5" width="6" height="11" rx="3" />
        <path d="M35.5 32.5V34A5.5 5.5 0 0 1 30 39.5H23.5" />
        <path d="M20.5 39.5H24.5" />
      </g>
    </svg>
  )
}

export function DauTuSinhLoiIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <rect x="11" y="29" width="6" height="11" rx="2" />
        <rect x="20.5" y="23" width="6" height="17" rx="2" />
        <rect x="30" y="17" width="6" height="23" rx="2" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7.5 39.5H40.5" />
        <path d="M8.5 30L18 21.5L24.5 26L38.5 11.5" />
        <path d="M31 11.5H38.5V19" />
      </g>
    </svg>
  )
}

export function GiaDanhCongAnIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M26 10C28 12 31 12.5 34.5 11.5C37.5 10.8 40.5 13.2 40.5 16.5C40.5 18.5 39.5 20 39.5 22C39.5 31 34 38.5 26 42.5C18 38.5 12.5 31 12.5 22C12.5 20 11.5 18.5 11.5 16.5C11.5 13.2 14.5 10.8 17.5 11.5C21 12.5 24 12 26 10Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M23 7C25 9 28 9.5 31.5 8.5C34.5 7.8 37.5 10.2 37.5 13.5C37.5 15.5 36.5 17 36.5 19C36.5 28 31 35.5 23 39.5C15 35.5 9.5 28 9.5 19C9.5 17 8.5 15.5 8.5 13.5C8.5 10.2 11.5 7.8 14.5 8.5C18 9.5 21 9 23 7Z" />
        <path d="M23 16L25.2 20.6L30.2 21.3L26.5 24.8L27.4 29.8L23 27.4L18.6 29.8L19.5 24.8L15.8 21.3L20.8 20.6Z" />
      </g>
    </svg>
  )
}

export function ViecNheLuongCaoIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <rect x="9.5" y="17.5" width="32" height="22" rx="5" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 14V11.5A3 3 0 0 1 21 8.5H27A3 3 0 0 1 30 11.5V14" />
        <rect x="6.5" y="14" width="35" height="24" rx="5" />
        <path d="M6.5 24.5Q24 29.5 41.5 24.5" />
        <path d="M24 25V29" />
      </g>
    </svg>
  )
}

export function HoanTienDonHangAoIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M14.5 12.5H32.5A4 4 0 0 1 36.5 16.5V27A5.5 5.5 0 0 1 36.5 38H14.5A4 4 0 0 1 10.5 34V16.5A4 4 0 0 1 14.5 12.5Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19.5 35H12A4 4 0 0 1 8 31V14A4 4 0 0 1 12 10H30A4 4 0 0 1 34 14V20.5" />
        <path d="M18 10V16.5H24V10" />
        <path d="M13 28H18.5" />
        <path d="M24 24.5H33A5.5 5.5 0 0 1 33 35.5H23" />
        <path d="M26.5 32L22.5 35.5L26.5 39" />
      </g>
    </svg>
  )
}

export function TrungThuongIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M14 18.5H37A3 3 0 0 1 40 21.5V22.5A3 3 0 0 1 37.5 25.5V37.5A4 4 0 0 1 33.5 41.5H17.5A4 4 0 0 1 13.5 37.5V25.5A3 3 0 0 1 11 22.5V21.5A3 3 0 0 1 14 18.5Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <rect x="8.5" y="16" width="29" height="7" rx="3" />
        <path d="M11 23V35A4 4 0 0 0 15 39H31A4 4 0 0 0 35 35V23" />
        <path d="M23 16V39" />
        <path d="M23 16C23 11 19 8.5 16.5 10.5C14.5 12 16.5 16 23 16Z" />
        <path d="M23 16C23 11 27 8.5 29.5 10.5C31.5 12 29.5 16 23 16Z" />
      </g>
    </svg>
  )
}

export function MuonTienNguoiQuenIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <circle cx="20" cy="18" r="7" />
        <path d="M9 41C9 34 14.5 29.5 21 29.5S33 34 33 41Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="18" cy="16" r="7" />
        <path d="M6.5 39C6.5 32.5 11.5 27.5 18 27.5S29.5 32.5 29.5 39" />
        <path d="M32 13H41.5M38.5 10L41.5 13L38.5 16" />
        <path d="M41.5 23.5H32M35 20.5L32 23.5L35 26.5" />
      </g>
    </svg>
  )
}

export function TinhCamQuaMangIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g fill="var(--icon-soft, #ccece5)">
        <path d="M18 10.5H34A8 8 0 0 1 42 18.5V28.5A8 8 0 0 1 34 36.5H22.5L15.5 41.7C14.6 42.3 13.5 41.7 13.5 40.6V35.7A8 8 0 0 1 10 29V18.5A8 8 0 0 1 18 10.5Z" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 8H31A8 8 0 0 1 39 16V26A8 8 0 0 1 31 34H19.5L12.5 39.2C11.6 39.8 10.5 39.2 10.5 38.1V33.2A8 8 0 0 1 7 26.5V16A8 8 0 0 1 15 8Z" />
        <path d="M23 28.5C23 28.5 14.5 23.5 14.5 18.2C14.5 15.4 16.8 13.5 19.3 13.5C21 13.5 22.3 14.5 23 15.8C23.7 14.5 25 13.5 26.7 13.5C29.2 13.5 31.5 15.4 31.5 18.2C31.5 23.5 23 28.5 23 28.5Z" />
      </g>
    </svg>
  )
}

export function TabTrangChuIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 10.5L12 4L20 10.5V18.5A2 2 0 0 1 18 20.5H6A2 2 0 0 1 4 18.5Z" />
        <path d="M9.5 20.5V15.5A2.5 2.5 0 0 1 14.5 15.5V20.5" />
      </g>
    </svg>
  )
}

export function TabHoSoIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5.5" y="3.5" width="13" height="17" rx="2.5" />
        <path d="M9 9H15M9 13.5H13.5" />
      </g>
    </svg>
  )
}

export function TabQuetQrIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 8V6A2 2 0 0 1 6 4H8" />
        <path d="M16 4H18A2 2 0 0 1 20 6V8" />
        <path d="M20 16V18A2 2 0 0 1 18 20H16" />
        <path d="M8 20H6A2 2 0 0 1 4 18V16" />
        <path d="M7 12H17" />
      </g>
    </svg>
  )
}

export function TabGiaoDichIcon({
  className,
  'aria-hidden': ariaHidden = true,
  ...rest
}: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 6A2.5 2.5 0 0 1 8.5 3.5H15.5A2.5 2.5 0 0 1 18 6V19.5L15 17.5L12 19.5L9 17.5L6 19.5Z" />
        <path d="M9.5 8.5H14.5M9.5 12.5H14.5" />
      </g>
    </svg>
  )
}

export function TabToiIcon({ className, 'aria-hidden': ariaHidden = true, ...rest }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden={ariaHidden} {...rest}>
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5.5 19.5C5.5 16.2 8.4 14 12 14C15.6 14 18.5 16.2 18.5 19.5" />
      </g>
    </svg>
  )
}
