import {
  ArrowsLeftRightIcon,
  CaretRightIcon,
  ChatCircleDotsIcon,
  CheckCircleIcon,
  HourglassMediumIcon,
  ShieldCheckIcon,
  WarningIcon,
  XCircleIcon,
  type Icon as PhIcon,
} from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { useRecordTransferOutcome } from '../../api/queries'
import type { TransferHistoryItem } from '../../api/types'
import { cn } from '../../lib/cn'
import { formatDateTime, formatTransferTime, formatVnd } from '../../lib/format'

type RowMeta = {
  label: string
  circleClass: string
  CircleIcon: PhIcon
  badgeClass: string
  BadgeIcon: PhIcon
  amountClass: string
}

function resolveRowMeta(item: TransferHistoryItem): RowMeta {
  const risky = item.risk_level === 'check' || item.risk_level === 'danger'

  if (item.outcome === 'scheduled') {
    return {
      label: item.scheduled_at
        ? `Chuyển chậm, tiền đi lúc ${formatDateTime(item.scheduled_at)}`
        : 'Chuyển chậm, đang chờ',
      circleClass: 'bg-check-soft text-check',
      CircleIcon: HourglassMediumIcon,
      badgeClass: 'bg-check-soft text-check',
      BadgeIcon: HourglassMediumIcon,
      amountClass: 'text-ink',
    }
  }

  if (item.outcome === 'cancelled' && risky) {
    return {
      label: 'Đã hủy vì nghi lừa đảo',
      circleClass: 'bg-safe-soft text-safe',
      CircleIcon: ShieldCheckIcon,
      badgeClass: 'bg-safe-soft text-safe',
      BadgeIcon: ShieldCheckIcon,
      amountClass: 'text-ink-muted',
    }
  }

  if (item.outcome === 'sent' && risky) {
    return {
      label: 'Vẫn chuyển dù có cảnh báo',
      circleClass: 'bg-danger-soft text-danger',
      CircleIcon: WarningIcon,
      badgeClass: 'bg-danger-soft text-danger',
      BadgeIcon: WarningIcon,
      amountClass: 'text-danger',
    }
  }

  if (item.outcome === 'cancelled') {
    return {
      label: 'Đã hủy giao dịch',
      circleClass: 'bg-ground text-ink-muted',
      CircleIcon: XCircleIcon,
      badgeClass: 'bg-ground text-ink-muted',
      BadgeIcon: XCircleIcon,
      amountClass: 'text-ink-muted',
    }
  }

  if (item.status === 'asking') {
    return {
      label: 'Đang hỏi thêm',
      circleClass: 'bg-check-soft text-check',
      CircleIcon: ChatCircleDotsIcon,
      badgeClass: 'bg-check-soft text-check',
      BadgeIcon: ChatCircleDotsIcon,
      amountClass: 'text-ink',
    }
  }

  if (item.status === 'verdict' && item.outcome === null && risky) {
    return {
      label: 'Chưa chọn quyết định',
      circleClass: 'bg-check-soft text-check',
      CircleIcon: WarningIcon,
      badgeClass: 'bg-check-soft text-check',
      BadgeIcon: WarningIcon,
      amountClass: 'text-ink',
    }
  }

  return {
    label: 'Đã kiểm tra',
    circleClass: 'bg-brand-soft text-brand',
    CircleIcon: ArrowsLeftRightIcon,
    badgeClass: 'bg-brand-soft text-brand-strong',
    BadgeIcon: CheckCircleIcon,
    amountClass: 'text-ink',
  }
}

/** Hủy giao dịch chuyển chậm ngay từ lịch sử, khi người dùng đã rời màn đếm ngược */
function CancelDelayed({ id }: { id: string }) {
  const record = useRecordTransferOutcome()
  return (
    <div className="flex flex-col gap-1 px-4 pb-3.5 pl-[4.25rem]">
      <button
        type="button"
        disabled={record.isPending}
        onClick={() => record.mutate({ id, outcome: 'cancelled' })}
        className="inline-flex min-h-11 items-center self-start rounded-full bg-brand px-4 text-md font-semibold text-on-brand transition-[background-color,scale] duration-150 hover:bg-brand-strong active:scale-[0.97] disabled:opacity-60"
      >
        Hủy, không chuyển nữa
      </button>
      {record.isError && (
        <p role="alert" className="text-xs text-danger">
          {errorMessage(record.error)}
        </p>
      )}
    </div>
  )
}

export function TransactionRow({ item }: { item: TransferHistoryItem }) {
  const meta = resolveRowMeta(item)
  const waiting = item.outcome === 'scheduled'
  const { CircleIcon, BadgeIcon } = meta

  const content = (
    <div className="flex items-start gap-3">
      <span
        aria-hidden
        className={cn(
          'mt-0.5 grid size-10 shrink-0 place-items-center rounded-full',
          meta.circleClass,
        )}
      >
        <CircleIcon className="size-5" weight="duotone" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 text-md leading-snug font-semibold text-ink">
            {item.recipient_name}
          </span>
          <span
            className={cn(
              'shrink-0 text-md leading-snug font-bold whitespace-nowrap tabular-nums',
              meta.amountClass,
              item.outcome === 'cancelled' && 'line-through decoration-1',
            )}
          >
            {/* Giao dịch đã hủy thì tiền chưa rời ví, nên không có dấu trừ */}
            {item.outcome === 'cancelled' ? '' : '-'}
            {formatVnd(item.amount)}
          </span>
        </div>

        <p className="text-xs text-ink-muted tabular-nums">
          {formatTransferTime(item.created_at)} · {item.recipient_account}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium',
              meta.badgeClass,
            )}
          >
            <BadgeIcon aria-hidden className="size-3.5 shrink-0" weight="fill" />
            {meta.label}
          </span>

          {item.case_id && (
            <span className="inline-flex items-center gap-0.5 text-xs font-medium text-info">
              Xem hồ sơ
              <CaretRightIcon aria-hidden className="size-3.5" weight="bold" />
            </span>
          )}
        </div>
      </div>
    </div>
  )

  if (item.case_id) {
    return (
      <li>
        <Link
          to={`/cases/${item.case_id}`}
          className="block min-h-16 px-4 py-3.5 transition-[background-color] duration-150 hover:bg-brand-50/70 active:bg-brand-50"
        >
          {content}
        </Link>
        {waiting && <CancelDelayed id={item.id} />}
      </li>
    )
  }

  return (
    <li>
      <div className="px-4 py-3.5">{content}</div>
      {waiting && <CancelDelayed id={item.id} />}
    </li>
  )
}
