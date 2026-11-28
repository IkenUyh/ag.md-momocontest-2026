import { ScanIcon } from '@phosphor-icons/react'
import { ComingSoon } from '../components/layout/ComingSoon'

/** Trang tạm, đợt làm lại giao diện tiếp theo sẽ thay. */
export default function ScanPage() {
  return (
    <ComingSoon
      icon={ScanIcon}
      title="Quét mã QR"
      description="Sắp có: quét mã QR để kiểm tra link hoặc số tài khoản trước khi trả tiền."
      fallback={{ to: '/transfer', label: 'Kiểm tra trước khi chuyển tiền' }}
    />
  )
}
