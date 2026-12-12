import { useId, useState } from 'react'
import Icon from '../../components/Icon'

export function CalculatorSteps({ steps, current, incompleteSteps, errorSteps = [], resultStep = false, onSelect, label = 'Etapas da calculadora avançada' }: {
  steps: readonly string[]; current: number; incompleteSteps: readonly number[]; errorSteps?: readonly number[]
  resultStep?: boolean; onSelect: (step: number) => void; label?: string
}) {
  const warningId = useId()
  const [visitedSteps, setVisitedSteps] = useState<number[]>([current])
  const highlightedSteps = incompleteSteps.filter(index => current !== index && visitedSteps.includes(index))
  const progressCurrent = resultStep ? steps.length : current
  return (
    <nav className="markup-steps" aria-label={label}>
      <ol className="markup-step-progress" aria-hidden="true">
        {[...steps, 'Resultado'].map((step, index) => <li className={[
          index <= progressCurrent ? 'is-complete' : '',
          errorSteps.includes(index) ? 'has-error' : '',
          errorSteps.includes(index) && index > progressCurrent ? 'is-future' : '',
        ].filter(Boolean).join(' ')} key={step} />)}
      </ol>
      <p className="markup-step-status" role="status">Etapa {current + 1} de {steps.length}: <strong>{steps[current]}</strong></p>
      <p className="markup-step-status markup-step-status-mobile" role="status">
        Etapa {progressCurrent + 1} de {steps.length + 1}: <strong className={resultStep ? 'is-result-step' : ''}>
          {resultStep ? 'Resultado' : steps[current]}
        </strong>
      </p>
      <ol className="markup-step-list">
        {steps.map((label, index) => <li key={label}>
          <button className={`markup-step-button${highlightedSteps.includes(index) ? ' is-incomplete' : ''}`} type="button" data-step={index}
            aria-label={`Etapa ${index + 1}: ${label}`} aria-current={current === index ? 'step' : undefined}
            aria-describedby={highlightedSteps.includes(index) ? warningId : undefined}
            onClick={() => {
              setVisitedSteps(previous => previous.includes(index) ? previous : [...previous, index])
              onSelect(index)
            }}>
            <span className="markup-step-number" aria-hidden="true">{index + 1}</span>
            <span className="markup-step-label">{label}</span>
          </button>
        </li>)}
      </ol>
      <div aria-live="polite">
        {highlightedSteps.length > 0 && <p id={warningId} className="markup-step-warning">Preencha todos os campos obrigatórios</p>}
      </div>
    </nav>
  )
}

export function CalculatorStepActions({ current, count, onBack, onClear, onShowResult }: {
  current: number; count: number; onBack: () => void; onClear: () => void; onShowResult?: () => void
}) {
  const last = current === count - 1
  return <div className="markup-step-actions">
    <div className="markup-step-navigation">
      {current > 0 && <button className="markup-step-back" type="button" onClick={onBack}><Icon name="arrowLeft" /> Voltar</button>}
      {!last && <button className="markup-submit" type="submit"><Icon name="arrowRight" /> Próximo</button>}
      {last && onShowResult && <button className="markup-submit markup-show-result" type="button" onClick={onShowResult}>
        Ver resultado <Icon name="arrowRight" />
      </button>}
    </div>
    <button className="markup-clear" type="button" onClick={onClear}><Icon name="trash" /> Limpar campos</button>
  </div>
}
