import type { Dispatch, SetStateAction } from 'react'
import type { MarkupInput, ProductionTimeUnit } from '../../utils/pricingCalculator'

type Field = keyof MarkupInput
export type FormValues = Record<Field, string> & { timeUnit: ProductionTimeUnit }

export const exampleValues: FormValues = {
  materialCost: '30,00', productionHours: '2', hourlyRate: '20,00', monthlyFixedExpenses: '1.000,00',
  monthlyRevenue: '10.000,00', variableExpenses: '5', profit: '30', timeUnit: 'hour',
}

export function applyPricingExample(
  setValues: Dispatch<SetStateAction<FormValues>>,
  setTouched: Dispatch<SetStateAction<Partial<Record<Field, boolean>>>>,
  setStep: Dispatch<SetStateAction<number>>,
) {
  setValues(exampleValues)
  setTouched({})
  setStep(0)
}
