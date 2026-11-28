import { createContext, useContext } from 'react'
import { TOUR_STEPS, type TourStep } from '../../lib/demoTour'

export type DemoTourContextValue = {
  step: number | null
  total: number
  current: TourStep | null
  startTour: () => void
  goToStep: (n: number) => void
  nextStep: () => void
  prevStep: () => void
  closeTour: () => void
}

export const DemoTourContext = createContext<DemoTourContextValue | null>(null)

const NOOP_TOUR: DemoTourContextValue = {
  step: null,
  total: TOUR_STEPS.length,
  current: null,
  startTour: () => {},
  goToStep: () => {},
  nextStep: () => {},
  prevStep: () => {},
  closeTour: () => {},
}

export function useDemoTour(): DemoTourContextValue {
  return useContext(DemoTourContext) ?? NOOP_TOUR
}
