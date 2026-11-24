import {
  ShieldCheckIcon,
  WarningIcon,
  WarningOctagonIcon,
  type Icon as PhIcon,
} from '@phosphor-icons/react'
import type { RiskLevel } from '../../api/types'

type RiskMeta = { label: string; Icon: PhIcon; className: string }

/*
  Mỗi mức rủi ro có ba tín hiệu độc lập: màu, hình biểu tượng (khiên, tam giác, bát giác)
  và chữ. Người mù màu vẫn đọc được qua hình và chữ.
*/
export const RISK_META: Record<RiskLevel, RiskMeta> = {
  safe: { label: 'An toàn', Icon: ShieldCheckIcon, className: 'bg-safe-soft text-safe' },
  check: { label: 'Cần kiểm tra', Icon: WarningIcon, className: 'bg-check-soft text-check' },
  danger: { label: 'Nguy hiểm', Icon: WarningOctagonIcon, className: 'bg-danger-soft text-danger' },
}
