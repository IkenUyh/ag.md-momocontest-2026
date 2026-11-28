import { MagnifyingGlassIcon } from '@phosphor-icons/react'
import { ComingSoon } from '../components/layout/ComingSoon'

/** Trang tạm cho lối tắt tra cứu trên Trang chủ và Hub Chống lừa đảo. */
export default function LookupPage() {
  return (
    <ComingSoon
      icon={MagnifyingGlassIcon}
      title="Tra cứu nhanh"
      description="Sắp có: tra cứu số điện thoại, số tài khoản và đường link đáng ngờ trước khi chuyển tiền."
      fallback={{ to: '/cases?new=1', label: 'Mở hồ sơ kiểm tra ngay' }}
    />
  )
}
