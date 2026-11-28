import { UserCircleIcon } from '@phosphor-icons/react'
import { ComingSoon } from '../components/layout/ComingSoon'

/** Trang tạm, đợt làm lại giao diện tiếp theo sẽ thay. */
export default function MePage() {
  return (
    <ComingSoon
      icon={UserCircleIcon}
      title="Tài khoản của tôi"
      description="Sắp có: tài khoản demo và lối vào Chống lừa đảo."
      fallback={{ to: '/about', label: 'Thông tin ứng dụng' }}
    />
  )
}
