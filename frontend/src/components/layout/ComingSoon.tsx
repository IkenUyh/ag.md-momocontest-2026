import type { Icon as PhIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { buttonClasses } from '../ui/buttonClasses'
import { EmptyState } from '../ui/EmptyState'

type Props = {
  icon: PhIcon
  title: string
  description: string
  /** Đường thay thế đang dùng được trong lúc chờ */
  fallback: { to: string; label: string }
}

/** Trang tạm cho các tab đang làm, để route không lỗi và người dùng có đường đi tiếp. */
export function ComingSoon({ icon, title, description, fallback }: Props) {
  return (
    <div className="px-4 pt-4">
      <EmptyState
        icon={icon}
        title={title}
        description={description}
        action={
          <Link to={fallback.to} className={buttonClasses({ variant: 'secondary' })}>
            {fallback.label}
          </Link>
        }
      />
    </div>
  )
}
