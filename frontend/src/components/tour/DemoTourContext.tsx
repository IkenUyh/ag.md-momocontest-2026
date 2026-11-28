import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { readTourStep, TOUR_STEPS, writeTourStep } from '../../lib/demoTour'
import { DemoTourContext } from './tourContext'

function scrollBehavior(): ScrollBehavior {
  if (typeof window === 'undefined') return 'auto'
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

function initialTourStep(): number | null {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    if (params.get('tour') === '1') return 1
  }
  return readTourStep()
}

export function DemoTourProvider({ children }: { children: ReactNode }) {
  const [step, setStep] = useState<number | null>(initialTourStep)
  const location = useLocation()
  const navigate = useNavigate()
  const cleanupScrollRef = useRef<(() => void) | null>(null)

  const clearPendingScroll = useCallback(() => {
    if (cleanupScrollRef.current) {
      cleanupScrollRef.current()
      cleanupScrollRef.current = null
    }
  }, [])

  const scrollToTarget = useCallback(
    (targetId: string | null) => {
      clearPendingScroll()
      if (typeof window === 'undefined') return
      const behavior = scrollBehavior()

      if (!targetId) {
        window.scrollTo({ top: 0, behavior })
        return
      }

      const scrollEl = (el: HTMLElement) => {
        const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 72)
        window.scrollTo({ top, behavior })
      }

      const existing = document.getElementById(targetId)
      if (existing) {
        const raf = requestAnimationFrame(() => scrollEl(existing))
        cleanupScrollRef.current = () => cancelAnimationFrame(raf)
        return
      }

      const observer = new MutationObserver(() => {
        const found = document.getElementById(targetId)
        if (!found) return
        clearPendingScroll()
        requestAnimationFrame(() => scrollEl(found))
      })
      observer.observe(document.body, { childList: true, subtree: true })
      const timer = window.setTimeout(clearPendingScroll, 5000)
      cleanupScrollRef.current = () => {
        observer.disconnect()
        window.clearTimeout(timer)
      }
    },
    [clearPendingScroll],
  )

  useEffect(() => () => clearPendingScroll(), [clearPendingScroll])

  const goToStep = useCallback(
    (n: number) => {
      const clamped = Math.max(1, Math.min(TOUR_STEPS.length, n))
      const target = TOUR_STEPS[clamped - 1]
      setStep(clamped)
      writeTourStep(clamped)
      const currentUrl = `${location.pathname}${location.search}`
      if (currentUrl !== target.to) {
        navigate(target.to)
      }
      scrollToTarget(target.targetId)
    },
    [location.pathname, location.search, navigate, scrollToTarget],
  )

  const startTour = useCallback(() => {
    goToStep(1)
  }, [goToStep])

  const closeTour = useCallback(() => {
    clearPendingScroll()
    setStep(null)
    writeTourStep(null)
  }, [clearPendingScroll])

  const nextStep = useCallback(() => {
    if (step === null) return
    if (step < TOUR_STEPS.length) goToStep(step + 1)
    else closeTour()
  }, [closeTour, goToStep, step])

  const prevStep = useCallback(() => {
    if (step === null || step <= 1) return
    goToStep(step - 1)
  }, [goToStep, step])

  // Mở app với ?tour=1 sẽ bật thanh hướng dẫn ở bước 1 và chuyển thẳng tới hồ sơ mẫu
  useEffect(() => {
    const searchParams = new URLSearchParams(location.search)
    if (searchParams.get('tour') !== '1') return
    const first = TOUR_STEPS[0]
    writeTourStep(1)
    const id = window.setTimeout(() => {
      setStep(1)
      navigate(first.to, { replace: true })
      scrollToTarget(first.targetId)
    }, 0)
    return () => window.clearTimeout(id)
  }, [location.search, navigate, scrollToTarget])

  const current = step ? (TOUR_STEPS[step - 1] ?? null) : null

  return (
    <DemoTourContext.Provider
      value={{
        step,
        total: TOUR_STEPS.length,
        current,
        startTour,
        goToStep,
        nextStep,
        prevStep,
        closeTour,
      }}
    >
      {children}
    </DemoTourContext.Provider>
  )
}
