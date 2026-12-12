import { useRef, useState, type FormEvent } from 'react'
import Icon from '../../components/Icon'
import { calculateIngredient, ingredientMeasurementUnit, PRICING_UNITS, type PricingUnit, type PurchaseUnit } from '../../utils/advancedPricingCalculator'
import { parsePricingNumber } from '../../utils/pricingCalculator'
import { emptyAdvancedForm, evaluateAdvancedForm, newEquipment, newExpense, newIngredient,
  type AdvancedFormValues, type EquipmentDraft, type ExpenseDraft, type IngredientDraft } from './advancedPricingForm'
import './AdvancedPricingCalculator.css'
import PercentageField from './PercentageField'
import { CalculatorSteps, CalculatorStepActions } from './CalculatorSteps'
import CalculatorFieldHelp from './CalculatorFieldHelp'
import { getAdvancedFieldHelp } from './advancedFieldHelp'
import ProductionTimeUnitField from './ProductionTimeUnitField'
import { calculatorErrors } from './calculatorValidation'
import PricingBreakEven, { BreakEvenExplanation } from './PricingBreakEven'
import { CalculatorDetails, ProductionSummary } from './CalculatorDetails'

const steps = ['Produto', 'Insumos', 'Trabalho', 'Gastos fixos', 'Equipamentos', 'Taxas e lucro'] as const
function stepForField(name: string) {
  if (['productName', 'producedQuantity', 'productionTime', 'timeUnit'].includes(name)) return 0
  if (name.startsWith('ingredients')) return 1
  if (['monthlyPay', 'hoursPerDay', 'daysPerMonth'].includes(name)) return 2
  if (name.startsWith('fixedExpenses')) return 3
  if (name.startsWith('equipment')) return 4
  return 5
}

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 })
const preciseDecimal = new Intl.NumberFormat('pt-BR', { maximumSignificantDigits: 17 })
const money = (value: number) => Number.isFinite(value) ? currency.format(value) : 'R$ —'
const numeric = (value: number) => {
  if (!Number.isFinite(value)) return '—'
  const rounded = Number(value.toFixed(4))
  return ((value > 0 && rounded === 0) || (value < 100 && rounded === 100) ? preciseDecimal : decimal).format(value)
}
const unitOptions = Object.entries(PRICING_UNITS).map(([value, unit]) => ({ value, label: unit.label, dimension: unit.dimension }))
const timeUnitOptions = unitOptions.filter(option => option.dimension === 'time')
const purchaseUnitOptions = [...unitOptions, { value: 'package', label: 'Pacote' }, { value: 'consumption', label: 'Consumo' }]
const variableExpenseHelp = getAdvancedFieldHelp('variableExpenses.value')

type FieldProps = {
  name: string; label: string; value: string; onChange: (value: string) => void
  error?: string; hint?: string; unit?: string; text?: boolean; placeholder?: string
  purchaseUnit?: PurchaseUnit; showHelp?: boolean
}

function AdvancedField({ name, label, value, onChange, error, hint, unit, text, placeholder, purchaseUnit, showHelp = true }: FieldProps) {
  const id = `advanced-${name}`
  const help = showHelp ? getAdvancedFieldHelp(name, purchaseUnit) : undefined
  const helpButton = help ? <CalculatorFieldHelp label={label} help={help} /> : undefined
  if (unit === '%') return <PercentageField id={id} name={name} label={label} value={value}
    onChange={onChange} error={error} hint={hint} help={helpButton} />
  return (
    <div className="markup-field">
      <div className="markup-field-heading"><label htmlFor={id}>{label}</label>{helpButton}</div>
      <div className={`markup-input-wrap${error ? ' has-error' : ''}`}>
        {unit === 'R$' && <span aria-hidden="true">R$</span>}
        <input id={id} name={name} type="text" inputMode={text ? 'text' : 'decimal'} value={value}
          maxLength={text ? 120 : 20} placeholder={placeholder} aria-invalid={Boolean(error)}
          aria-describedby={[hint && !error && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined}
          onChange={event => onChange(event.currentTarget.value)} />
        {unit && unit !== 'R$' && <span aria-hidden="true">{unit}</span>}
      </div>
      {hint && !error && <p id={`${id}-hint`} className="markup-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="markup-error">{error}</p>}
    </div>
  )
}

function AdvancedSelect({ name, label, value, options, onChange, error }: {
  name: string; label: string; value: string; options: { value: string; label: string }[]
  onChange: (value: string) => void; error?: string
}) {
  const id = `advanced-${name}`
  const help = getAdvancedFieldHelp(name)
  return (
    <div className="markup-field">
      <div className="markup-field-heading"><label htmlFor={id}>{label}</label>{help && <CalculatorFieldHelp label={label} help={help} />}</div>
      <select className="markup-unit-select" id={id} name={name} value={value} onChange={event => onChange(event.currentTarget.value)}
        aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      {error && <p id={`${id}-error`} className="markup-error">{error}</p>}
    </div>
  )
}

function RemoveRow({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return <button className="advanced-remove" type="button" aria-label={label} disabled={disabled} onClick={onClick}><Icon name="trash" /></button>
}

export default function AdvancedPricingCalculator({ onSwitchToBasic }: { onSwitchToBasic: () => void }) {
  const [values, setValues] = useState<AdvancedFormValues>(emptyAdvancedForm)
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({})
  const [isExample, setIsExample] = useState(false)
  const [step, setStep] = useState(0)
  const [showMobileResult, setShowMobileResult] = useState(false)
  const [attemptedSteps, setAttemptedSteps] = useState<number[]>([])
  const formRef = useRef<HTMLFormElement>(null)
  const validation = evaluateAdvancedForm(values)
  const incompleteSteps = [...new Set(validation.missingFields.map(stepForField))]
  const result = validation.result
  const error = (name: string) => touchedFields[name] || attemptedSteps.includes(stepForField(name)) ? validation.errors[name] : undefined
  const currentErrors = Object.keys(validation.errors).filter(name => stepForField(name) === step)
  const errorSteps = [...new Set(Object.keys(validation.errors)
    .filter(name => touchedFields[name] || attemptedSteps.includes(stepForField(name)))
    .map(stepForField))]

  function touchField(event: FormEvent<HTMLFormElement>) {
    const control = event.target
    if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement) {
      const name = control.name || control.closest('.markup-field')?.querySelector<HTMLInputElement>('input[name]')?.name
      if (name) setTouchedFields(previous => previous[name] ? previous : { ...previous, [name]: true })
    }
  }

  function showStep(target: number, fieldName?: string) {
    setStep(target)
    requestAnimationFrame(() => {
      const field = fieldName ? formRef.current?.elements.namedItem(fieldName)
        : formRef.current?.querySelector(`fieldset[data-step="${target}"] legend`)
      if (field instanceof HTMLElement) field.focus()
    })
  }
  function goToStep(target: number) {
    setAttemptedSteps(previous => [...new Set([...previous, step])])
    showStep(target)
  }

  function update<K extends keyof AdvancedFormValues>(name: K, value: AdvancedFormValues[K]) {
    setValues(previous => ({ ...previous, [name]: value }))
    setIsExample(false)
  }
  function updateIngredient(id: string, patch: Partial<IngredientDraft>) {
    update('ingredients', values.ingredients.map(row => {
      if (row.id !== id) return row
      const updated = { ...row, ...patch }
      const unit = ingredientMeasurementUnit(updated)
      if (PRICING_UNITS[unit].dimension !== PRICING_UNITS[updated.usedUnit].dimension) {
        updated.usedUnit = unit
      }
      return updated
    }))
  }
  function updateExpense(group: 'fixedExpenses' | 'variableExpenses', id: string, patch: Partial<ExpenseDraft>) {
    update(group, values[group].map(row => row.id === id ? { ...row, ...patch } : row))
  }
  function updateEquipment(id: string, patch: Partial<EquipmentDraft>) {
    update('equipment', values.equipment.map(row => row.id === id ? { ...row, ...patch } : row))
  }
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step < steps.length - 1) {
      goToStep(step + 1)
      return
    }
    openResult()
  }

  function openResult() {
    if (!validation.result) {
      const name = Object.keys(validation.errors).sort((a, b) => stepForField(a) - stepForField(b))[0]
      const invalidStep = stepForField(name)
      setAttemptedSteps(previous => [...new Set([...previous, invalidStep])])
      showStep(invalidStep, name === 'calculation' ? undefined : name)
      return
    }
    setShowMobileResult(true)
  }

  function backToCalculation() {
    setShowMobileResult(false)
    showStep(steps.length - 1)
  }

  function clear() {
    setValues(emptyAdvancedForm())
    setTouchedFields({})
    setIsExample(false)
    setStep(0)
    setShowMobileResult(false)
    setAttemptedSteps([])
    requestAnimationFrame(() => (formRef.current?.elements.namedItem('productName') as HTMLInputElement)?.focus())
  }
  function baseField(name: 'productName' | 'producedQuantity' | 'productionTime' | 'monthlyPay'
    | 'hoursPerDay' | 'daysPerMonth' | 'monthlyRevenue' | 'profit', label: string, props: Partial<FieldProps> = {}) {
    return <AdvancedField name={name} label={label} value={values[name]} onChange={value => update(name, value)} error={error(name)} {...props} />
  }
  const breakdown = result ? [
    { label: 'Materiais por unidade', amount: result.materialCost, className: 'materials' },
    { label: 'Mão de obra por unidade', amount: result.laborCost, className: 'labor' },
    { label: 'Despesas fixas', amount: result.fixedExpensesAmount, className: 'fixed' },
    { label: 'Despesas variáveis', amount: result.variableExpensesAmount, className: 'variable' },
    { label: 'Lucro desejado', amount: result.profitAmount, className: 'profit' },
  ] : []

  return (
    <div className="advanced-calculator">
      <div className={`markup-layout${showMobileResult ? ' is-mobile-result-active' : ''}`}>
        <section className="markup-form-panel" aria-label="Calculadora avançada">
          <p className="markup-help-intro">
            <strong>Toque em ? para ver explicações e exemplos.</strong>
          </p>
          <CalculatorSteps steps={steps} current={step} incompleteSteps={incompleteSteps} errorSteps={errorSteps}
            resultStep={showMobileResult} onSelect={goToStep} />
          <form ref={formRef} className="markup-form" onSubmit={handleSubmit} onChangeCapture={touchField} onBlurCapture={touchField} noValidate autoComplete="off">
            <fieldset className="markup-field-group" data-step="0" hidden={step !== 0}>
              <legend tabIndex={-1}><Icon name="box" /> 1. Seu produto e a produção</legend>
              <div className="advanced-field-grid">
                {baseField('productName', 'Nome do produto', { text: true, placeholder: 'Ex.: produto personalizado' })}
                {baseField('producedQuantity', 'Quantidade produzida por lote', { placeholder: 'Ex.: 2', hint: 'Conte apenas o que fica pronto para vender.' })}
                <div className="markup-measurement-fields">
                  {baseField('productionTime', 'Tempo total de trabalho no lote', {
                    unit: values.timeUnit === 'minute' ? 'minutos' : 'horas',
                    placeholder: values.timeUnit === 'minute' ? 'Ex.: 30' : 'Ex.: 2',
                  })}
                  <ProductionTimeUnitField id="advanced-timeUnit" value={values.timeUnit} onChange={value => update('timeUnit', value)} />
                </div>
              </div>
            </fieldset>

            <fieldset className="markup-field-group" data-step="1" hidden={step !== 1}>
              <legend tabIndex={-1}><Icon name="seedling" /> 2. Insumos e embalagens</legend>
              <p className="markup-hint advanced-section-hint">Inclua materiais, embalagens e recursos consumidos no lote.</p>
              <div className="advanced-rows">
                {values.ingredients.map((row, index) => {
                  const key = `ingredients.${row.id}`
                  const isPackage = row.purchasedUnit === 'package'
                  const isConsumption = row.purchasedUnit === 'consumption'
                  const measurementUnit = ingredientMeasurementUnit(row)
                  const usedUnitOptions = unitOptions.filter(option => option.dimension === PRICING_UNITS[measurementUnit].dimension)
                  const preview = calculateIngredient({ ...row, purchasedQuantity: parsePricingNumber(row.purchasedQuantity) ?? NaN,
                    purchaseValue: parsePricingNumber(row.purchaseValue) ?? NaN, usedQuantity: parsePricingNumber(row.usedQuantity) ?? NaN })
                  const purchasedQuantityField = <AdvancedField name={`${key}.purchasedQuantity`}
                    label={isPackage ? 'Quantidade de itens no pacote' : isConsumption ? 'Duração total' : 'Quantidade comprada'}
                    value={row.purchasedQuantity} error={error(`${key}.purchasedQuantity`)} purchaseUnit={row.purchasedUnit}
                    unit={PRICING_UNITS[measurementUnit].label} placeholder={isPackage ? 'Ex.: 100' : isConsumption ? 'Ex.: 320' : 'Ex.: 1'}
                    onChange={purchasedQuantity => updateIngredient(row.id, { purchasedQuantity })} />
                  const purchaseValueField = <AdvancedField name={`${key}.purchaseValue`}
                    label={isPackage ? 'Valor do pacote' : isConsumption ? 'Valor pago pelo consumo' : 'Valor total pago na compra'}
                    unit="R$" value={row.purchaseValue} error={error(`${key}.purchaseValue`)} purchaseUnit={row.purchasedUnit}
                    placeholder={isConsumption ? 'Ex.: 125,00' : 'Ex.: 4,80'} onChange={purchaseValue => updateIngredient(row.id, { purchaseValue })} />
                  const purchaseUnitField = <AdvancedSelect name={`${key}.purchasedUnit`} label="Medida da compra" value={row.purchasedUnit}
                    options={purchaseUnitOptions} onChange={purchasedUnit => updateIngredient(row.id, { purchasedUnit: purchasedUnit as PurchaseUnit })} />
                  return (
                    <div className="advanced-item" key={row.id}>
                      <div className="advanced-item-heading"><h3>Insumo {index + 1}</h3><RemoveRow label={`Remover insumo ${index + 1}`} disabled={values.ingredients.length === 1}
                        onClick={() => update('ingredients', values.ingredients.filter(item => item.id !== row.id))} /></div>
                      <AdvancedField name={`${key}.name`} label="Nome do insumo" text value={row.name} error={error(`${key}.name`)}
                        placeholder="Ex.: material principal" onChange={name => updateIngredient(row.id, { name })} />
                      <div className="advanced-field-grid">
                        {isPackage || isConsumption ? <>
                          {purchaseValueField}
                          {purchaseUnitField}
                          {isConsumption ? <div className="markup-measurement-fields">
                            {purchasedQuantityField}
                            <AdvancedSelect name={`${key}.consumptionUnit`} label="Medida da duração" value={row.consumptionUnit} options={timeUnitOptions}
                              onChange={consumptionUnit => updateIngredient(row.id, { consumptionUnit: consumptionUnit as IngredientDraft['consumptionUnit'] })} />
                          </div> : purchasedQuantityField}
                        </> : <>
                          <div className="markup-measurement-fields">{purchasedQuantityField}{purchaseUnitField}</div>
                          {purchaseValueField}
                        </>}
                      </div>
                      <div className="advanced-field-grid markup-measurement-fields">
                        <AdvancedField name={`${key}.usedQuantity`}
                          label={isConsumption ? 'Tempo usado na produção' : 'Quantidade usada na produção'}
                          value={row.usedQuantity} error={error(`${key}.usedQuantity`)} purchaseUnit={row.purchasedUnit}
                          unit={PRICING_UNITS[row.usedUnit].label} placeholder={isPackage ? 'Ex.: 5' : isConsumption ? 'Ex.: 4' : 'Ex.: 500'}
                          onChange={usedQuantity => updateIngredient(row.id, { usedQuantity })} />
                        <AdvancedSelect name={`${key}.usedUnit`} label="Medida usada na produção" value={row.usedUnit} options={usedUnitOptions} error={error(`${key}.usedUnit`)}
                          onChange={usedUnit => updateIngredient(row.id, { usedUnit: usedUnit as PricingUnit })} />
                      </div>
                      <div className="advanced-item-summary">
                        <span>Rende <strong>{preview ? numeric(preview.recipeYield) : '—'}</strong> {preview?.recipeYield === 1 ? 'lote' : 'lotes'}</span>
                        <span>Custo neste lote <strong>{preview ? money(preview.cost) : 'R$ —'}</strong></span>
                      </div>
                    </div>
                  )
                })}
              </div>
              <button className="advanced-add" type="button" onClick={() => update('ingredients', [...values.ingredients, newIngredient()])}><Icon name="plus" /> Adicionar insumo</button>
            </fieldset>

            <fieldset className="markup-field-group" data-step="2" hidden={step !== 2}>
              <legend tabIndex={-1}><Icon name="clock" /> 3. Valor do seu trabalho</legend>
              <div className="advanced-field-grid advanced-work-fields">
                {baseField('monthlyPay', 'Defina seu salario mensal', { unit: 'R$', placeholder: 'Ex.: 1.600,00', hint: 'Pagamento pelo seu trabalho, separado do lucro.' })}
                {baseField('hoursPerDay', 'Horas produtivas por dia', { unit: 'h', placeholder: 'Ex.: 8', hint: 'Desconte pausas e tarefas fora da produção.' })}
                {baseField('daysPerMonth', 'Dias trabalhados no mês', { unit: 'dias', placeholder: 'Ex.: 20' })}
              </div>
            </fieldset>

            <fieldset className="markup-field-group" data-step="3" hidden={step !== 3}>
              <legend tabIndex={-1}><Icon name="store" /> 4. Gastos fixos mensais</legend>
              <p className="markup-hint advanced-section-hint">Inclua apenas a parte das contas usada no negócio.</p>
              {values.fixedExpenses.map((row, index) => (
                <div className="advanced-expense-row" key={row.id}>
                  <AdvancedField name={`fixedExpenses.${row.id}.name`} label={`Gasto fixo ${index + 1}`} text value={row.name} error={error(`fixedExpenses.${row.id}.name`)}
                    placeholder="Ex.: aluguel" onChange={name => updateExpense('fixedExpenses', row.id, { name })} />
                  <AdvancedField name={`fixedExpenses.${row.id}.value`} label="Valor mensal" unit="R$" value={row.value} error={error(`fixedExpenses.${row.id}.value`)}
                    onChange={value => updateExpense('fixedExpenses', row.id, { value })} />
                  <RemoveRow label={`Remover gasto fixo ${index + 1}`} onClick={() => update('fixedExpenses', values.fixedExpenses.filter(item => item.id !== row.id))} />
                </div>
              ))}
              <button className="advanced-add" type="button" onClick={() => update('fixedExpenses', [...values.fixedExpenses, newExpense()])}><Icon name="plus" /> Adicionar gasto fixo</button>
            </fieldset>

            <fieldset className="markup-field-group" data-step="4" hidden={step !== 4}>
              <legend tabIndex={-1}><Icon name="sliders" /> 5. Desgaste dos equipamentos</legend>
              <p className="markup-hint advanced-section-hint">O desgaste mensal dos equipamentos entra nos gastos fixos.</p>
              {values.equipment.map((row, index) => (
                <div className="advanced-item" key={row.id}>
                  <div className="advanced-item-heading"><h3>Equipamento {index + 1}</h3><RemoveRow label={`Remover equipamento ${index + 1}`} onClick={() => update('equipment', values.equipment.filter(item => item.id !== row.id))} /></div>
                  <AdvancedField name={`equipment.${row.id}.name`} label="Nome do equipamento" text value={row.name} error={error(`equipment.${row.id}.name`)}
                    placeholder="Ex.: equipamento de produção" onChange={name => updateEquipment(row.id, { name })} />
                  <div className="advanced-field-grid">
                    <AdvancedField name={`equipment.${row.id}.value`} label="Quanto vale hoje?" unit="R$" value={row.value} error={error(`equipment.${row.id}.value`)}
                      onChange={value => updateEquipment(row.id, { value })} />
                    <AdvancedField name={`equipment.${row.id}.lifeMonths`} label="Quantos meses ainda deve durar?" unit="meses" value={row.lifeMonths} error={error(`equipment.${row.id}.lifeMonths`)}
                      onChange={lifeMonths => updateEquipment(row.id, { lifeMonths })} />
                  </div>
                  <p className="markup-fixed-percentage"><span>Depreciação mensal</span><strong>{money((parsePricingNumber(row.value) ?? NaN) / ((parsePricingNumber(row.lifeMonths) ?? 0) || NaN))}</strong></p>
                </div>
              ))}
              <button className="advanced-add" type="button" onClick={() => update('equipment', [...values.equipment, newEquipment()])}><Icon name="plus" /> Adicionar equipamento</button>
              <p className="markup-hint">Sem equipamentos? Deixe a lista vazia.</p>
            </fieldset>

            <fieldset className="markup-field-group" data-step="5" hidden={step !== 5}>
              <legend tabIndex={-1}><Icon name="percent" /> 6. Faturamento, taxas e lucro</legend>
              {baseField('monthlyRevenue', 'Faturamento médio mensal', { unit: 'R$', placeholder: 'Ex.: 10.000,00', hint: 'Vendas do mês, antes de pagar as contas.' })}
              <div className="markup-fixed-percentage"><span>Gastos fixos com depreciação / mês</span><strong>{money(validation.monthlyFixed)}</strong></div>
              <div className="markup-fixed-percentage"><span>Percentual de gastos fixos sobre as vendas</span><strong>{numeric(validation.fixedPercentage)}%</strong></div>
              <p id="advanced-revenue-effect" className="markup-hint">{validation.monthlyFixed === 0
                ? 'Sem gastos fixos, o faturamento não altera o preço.'
                : 'Os gastos fixos são divididos entre as vendas do mês.'}</p>
              <section className="advanced-variable-expenses" aria-labelledby="advanced-variable-expenses-title">
                <div className="advanced-variable-heading">
                  <h3 id="advanced-variable-expenses-title">Taxas e comissões</h3>
                  {variableExpenseHelp && <CalculatorFieldHelp label="Taxas e comissões" help={variableExpenseHelp} />}
                </div>
                <p className="markup-hint advanced-section-hint">Inclua taxas da maquininha e comissões.</p>
                <div className="advanced-variable-list">
                  {values.variableExpenses.map((row, index) => (
                    <div className="advanced-variable-item" key={row.id} role="group" aria-labelledby={`advanced-variable-${row.id}-title`}>
                      <div className="advanced-variable-item-heading">
                        <h4 id={`advanced-variable-${row.id}-title`}>Despesa variável {index + 1}</h4>
                        <RemoveRow label={`Remover despesa variável ${index + 1}`} onClick={() => update('variableExpenses', values.variableExpenses.filter(item => item.id !== row.id))} />
                      </div>
                      <div className="advanced-variable-fields">
                        <AdvancedField name={`variableExpenses.${row.id}.name`} label="Nome da taxa ou comissão" text value={row.name} error={error(`variableExpenses.${row.id}.name`)} showHelp={false}
                          placeholder="Ex.: taxa da maquininha" onChange={name => updateExpense('variableExpenses', row.id, { name })} />
                        <AdvancedField name={`variableExpenses.${row.id}.value`} label="Percentual sobre a venda" unit="%" value={row.value} error={error(`variableExpenses.${row.id}.value`)} showHelp={false}
                          onChange={value => updateExpense('variableExpenses', row.id, { value })} />
                      </div>
                    </div>
                  ))}
                </div>
                <button className="advanced-add" type="button" onClick={() => update('variableExpenses', [...values.variableExpenses, newExpense()])}><Icon name="plus" /> Adicionar taxa ou comissão</button>
              </section>
              {baseField('profit', 'Lucro desejado sobre a venda', { unit: '%', hint: 'Parte da venda que sobra após todos os custos.' })}
              <div className={`markup-total${Number.isFinite(validation.totalPercentage) && validation.totalPercentage >= 100 ? ' has-error' : ''}`}>
                <span>Gastos fixos % + despesas variáveis % + lucro %</span><strong>{numeric(validation.totalPercentage)}%</strong>
              </div>
              {!(validation.totalPercentage >= 100) && <p className="markup-hint">A soma deve ficar abaixo de 100%.</p>}
            </fieldset>
            {((attemptedSteps.includes(step) && currentErrors.length > 0) || validation.errors.calculation)
              && <p className="markup-error" role="alert">{validation.errors.calculation || calculatorErrors.reviewStep}</p>}
            <CalculatorStepActions current={step} count={steps.length} onBack={() => goToStep(step - 1)}
              onClear={clear} onShowResult={openResult} />
          </form>
        </section>

        <aside className="markup-result-panel" aria-labelledby="advanced-result-title">
          <div className="markup-result-card">
            <button className="markup-step-back markup-mobile-result-back" type="button" onClick={backToCalculation}>
              <Icon name="arrowLeft" /> Voltar ao cálculo
            </button>
            <div className="markup-result-heading"><span className="markup-step">SEU RESULTADO</span>{isExample && <span className="markup-example-badge">Exemplo preenchido</span>}</div>
            <h2 id="advanced-result-title">Preço de venda por unidade</h2>
            <div className="markup-price-area" role="status" aria-live="polite" aria-atomic="true">
              <strong className="markup-price">{result ? money(result.price) : 'R$ —'}</strong>
              <p>{result ? 'Preço atualizado com os custos e percentuais informados.'
                : 'Preencha ou corrija os campos necessários para ver o preço sugerido.'}</p>
            </div>
            <div className="markup-multiplier"><span>Multiplicador markup</span><strong>{result ? `${numeric(result.multiplier)}×` : '—'}</strong></div>
            <div className="markup-multiplier advanced-batch-price"><span>Venda de todo o lote</span><strong>{result ? money(result.batchPrice) : 'R$ —'}</strong></div>
            <PricingBreakEven result={result} titleId="advanced-break-even-title" />
          </div>
          <section className="markup-breakdown" aria-labelledby="advanced-breakdown-title">
            <h3 id="advanced-breakdown-title">Para onde vai cada parte do preço?</h3>
            <p className="markup-hint">Distribuição do valor de uma unidade vendida.</p>
            {result ? <>
              <div className="markup-bar" aria-hidden="true">{breakdown.map(item => <span key={item.className} className={item.className} style={{ width: `${item.amount / result.price * 100}%` }} />)}</div>
              <dl>{breakdown.map(item => <div key={item.className}><dt><span className={`markup-dot ${item.className}`} />{item.label}</dt><dd>{money(item.amount)}</dd></div>)}</dl>
              <div className="markup-breakdown-total"><span>Preço por unidade</span><strong>{money(result.price)}</strong></div>
            </> : <p className="markup-empty">O resultado separa materiais, trabalho, despesas e lucro.</p>}
          </section>
        </aside>

        <div className="markup-details-stack">
          <ProductionSummary rows={[
            ['Custo dos insumos do lote', result ? money(result.recipeCost) : 'R$ —'],
            ['Material por unidade', result ? money(result.materialCost) : 'R$ —'],
            ['Horas produtivas no mês', result ? `${numeric(result.monthlyProductiveHours)} h` : '—'],
            ['Valor da sua hora', result ? money(result.hourlyRate) : 'R$ —'],
            ['Tempo de trabalho por unidade', result ? `${numeric(result.timePerUnit)} h` : '—'],
            ['Mão de obra por unidade', result ? money(result.laborCost) : 'R$ —'],
            ['Depreciação por mês', result ? money(result.monthlyDepreciation) : 'R$ —'],
            ['Gastos fixos com depreciação', result ? money(result.monthlyFixedExpenses) : 'R$ —'],
            ['Percentual de gastos fixos', result ? `${numeric(result.fixedPercentage)}%` : '—'],
            ['Custo-base por unidade', result ? money(result.directCost) : 'R$ —'],
          ]} />
          <CalculatorDetails title="Como chegamos a esse preço">
            <ol className="advanced-formula-steps">
              <li><strong>Rendimento do insumo</strong><span>Quantidade comprada ÷ quantidade usada, após converter as medidas.</span></li>
              <li><strong>Custo do insumo no lote</strong><span>Valor total pago ÷ rendimento.</span></li>
              <li><strong>Custo total do lote</strong><span>Soma dos custos de todos os insumos e embalagens.</span></li>
              <li><strong>Material por unidade</strong><span>Custo total do lote ÷ quantidade produzida.</span></li>
              <li><strong>Horas produtivas mensais</strong><span>Horas produtivas por dia × dias trabalhados.</span></li>
              <li><strong>Valor da hora trabalhada</strong><span>Remuneração mensal ÷ horas produtivas mensais.</span></li>
              <li><strong>Tempo por unidade</strong><span>Tempo de trabalho no lote, em horas, ÷ quantidade produzida.</span></li>
              <li><strong>Mão de obra por unidade</strong><span>Valor da hora × tempo por unidade.</span></li>
              <li><strong>Gastos fixos mensais</strong><span>Soma das contas fixas + depreciação. Cada depreciação = valor atual ÷ meses restantes de uso.</span></li>
              <li><strong>Percentual de gastos fixos</strong><span>Gastos fixos mensais ÷ faturamento médio mensal × 100.</span></li>
              <li><strong>Custo-base por unidade</strong><span>Material por unidade + mão de obra por unidade.</span></li>
              <li><strong>Markup</strong><span>100 ÷ [100 − (gastos fixos % + despesas variáveis % + lucro %)].</span></li>
              <li><strong>Preço de venda sugerido</strong><span>Custo-base por unidade × markup.</span></li>
            </ol>
            <p className="markup-formula">Preço por unidade = (material por unidade + mão de obra por unidade) × 100 ÷ [100 − (gastos fixos % + despesas variáveis % + lucro %)]</p>
          </CalculatorDetails>
          <BreakEvenExplanation result={result} fixedExpensesLabel="Gastos fixos por mês, com depreciação" />
        </div>
      </div>
      <button className="markup-method-switch" type="button" onClick={onSwitchToBasic}>
        <Icon name="calculator" /> Calculadora básica
      </button>
      <p className="markup-disclaimer">Simulação por unidade. Os cálculos mantêm a precisão até a exibição dos valores; ajuste custos, rendimentos e percentuais à realidade do seu negócio.</p>
    </div>
  )
}
