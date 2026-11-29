import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MagnifyingGlassIcon, XIcon } from '@phosphor-icons/react'
import { useSearchParams } from 'react-router-dom'
import { isClientError } from '../api/client'
import { useLookup } from '../api/queries'
import {
  HERO_OVERLAP,
  HeroChip,
  HeroText,
  HeroTitle,
  PageHero,
} from '../components/layout/PageHero'
import { LookupResultCard } from '../components/lookup/LookupResultCard'
import { ScenariosSection } from '../components/lookup/ScenariosSection'
import { Button } from '../components/ui/Button'
import { cn } from '../lib/cn'

export default function LookupPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialQuery = searchParams.get('q') ?? ''
  const [input, setInput] = useState(initialQuery)
  const [localError, setLocalError] = useState<string | null>(null)
  const inputBoxRef = useRef<HTMLDivElement>(null)
  const shakeTimerRef = useRef<number | null>(null)

  const submittedQuery = (searchParams.get('q') ?? '').trim()
  const lookupQuery = useLookup(submittedQuery)

  const isValidationError = isClientError(lookupQuery.error)
  const fieldError =
    localError ??
    (isValidationError && lookupQuery.error instanceof Error ? lookupQuery.error.message : null)

  function replayShake() {
    const el = inputBoxRef.current
    if (!el) return
    el.classList.remove('is-shaking')
    void el.offsetWidth
    el.classList.add('is-shaking')
    if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current)
    shakeTimerRef.current = window.setTimeout(() => {
      el.classList.remove('is-shaking')
      shakeTimerRef.current = null
    }, 320)
  }

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (isValidationError) replayShake()
  }, [isValidationError, lookupQuery.error])

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed) {
      setLocalError('Bạn nhập SĐT, số tài khoản hoặc link cần tra cứu nhé.')
      replayShake()
      return
    }
    setLocalError(null)
    if (trimmed === submittedQuery) {
      void lookupQuery.refetch()
      return
    }
    setSearchParams({ q: trimmed })
  }

  function handleClear() {
    setInput('')
    setLocalError(null)
    if (submittedQuery) setSearchParams({})
  }

  return (
    <div className="flex flex-col pb-4">
      {/* Đầu trang gradient hồng đậm sang tím đậm, kéo lên nằm dưới thanh trên */}
      <PageHero labelledBy="lookup-hero-title">
        <HeroChip />
        <HeroTitle id="lookup-hero-title" script="chuyển tiền">
          Kiểm tra trước khi
        </HeroTitle>
        <HeroText>SĐT, số tài khoản hay đường link.</HeroText>
      </PageHero>

      {/* Thẻ tìm kiếm trắng nổi chồng lên đáy đầu trang */}
      <div className={`${HERO_OVERLAP} px-4`}>
        <form
          onSubmit={handleSubmit}
          noValidate
          className={cn(
            't-input-wrap flex flex-col gap-3 rounded-[24px] bg-surface p-3.5 shadow-raised',
            fieldError && 'is-error',
          )}
        >
          <div>
            <div
              ref={inputBoxRef}
              className={cn(
                't-input flex min-h-tap items-center gap-2 rounded-[10px] border-[1.5px] bg-ground/70 px-3 focus-within:bg-surface',
                fieldError ? 'is-error border-danger' : 'border-hairline focus-within:border-brand',
              )}
            >
              <MagnifyingGlassIcon
                aria-hidden
                className="size-5 shrink-0 text-ink-muted"
                weight="bold"
              />
              <input
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  if (localError) setLocalError(null)
                }}
                placeholder="SĐT, số tài khoản hoặc link..."
                aria-label="Nhập số điện thoại, số tài khoản hoặc đường link"
                aria-invalid={fieldError ? true : undefined}
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-ink placeholder:text-ink-muted focus:outline-none"
              />
              {input.length > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Xóa nội dung tìm kiếm"
                  className="-mr-1.5 grid size-11 shrink-0 place-items-center rounded-full text-ink-muted transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96]"
                >
                  <XIcon aria-hidden className="size-5" weight="bold" />
                </button>
              )}
            </div>

            <p
              role={fieldError ? 'alert' : undefined}
              className={cn(
                't-error-msg mt-1.5 text-sm font-medium text-danger',
                !fieldError && 'sr-only',
              )}
            >
              {fieldError ?? ''}
            </p>
          </div>

          <Button
            type="submit"
            variant="primary"
            block
            loading={lookupQuery.isFetching}
            className="rounded-[12px]"
          >
            Tìm kiếm
          </Button>
        </form>
      </div>

      {/* Kết quả tra cứu + Danh sách chiêu lừa đảo */}
      <div className="mt-4 flex flex-col gap-5 px-4">
        <LookupResultCard
          query={submittedQuery}
          data={lookupQuery.data}
          isLoading={lookupQuery.isPending && lookupQuery.fetchStatus === 'fetching'}
          error={lookupQuery.error}
          isValidationError={isValidationError}
          onRetry={() => void lookupQuery.refetch()}
        />

        <ScenariosSection />
      </div>
    </div>
  )
}
