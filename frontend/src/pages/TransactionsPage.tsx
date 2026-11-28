import { ReceiptIcon } from '@phosphor-icons/react'
import { ComingSoon } from '../components/layout/ComingSoon'

/** Trang tạm, đợt làm lại giao diện tiếp theo sẽ thay. */
export default function TransactionsPage() {
  return (
    <ComingSoon
      icon={ReceiptIcon}
      title="Lịch sử giao dịch"
      description="Sắp có: các giao dịch đã qua trợ lý kiểm tra, nhóm theo tháng."
      fallback={{ to: '/transfer', label: 'Thử chuyển tiền mẫu' }}
    />
  )
}
