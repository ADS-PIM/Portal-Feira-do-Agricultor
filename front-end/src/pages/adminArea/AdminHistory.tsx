import { useEffect, useId, useRef, useState } from 'react'
import Icon from '../../components/Icon'
import { apiFetch } from '../../services/api'
import { getUserFacingError } from '../../services/errors'
import { STATE_LABELS } from './eventFormLabels'
import './AdminEvents.css'
import './AdminHistory.css'

const resources = {
    event: 'Evento', business: 'Informações da feira', image: 'Imagem de evento',
    admin: 'Conta administrativa', message: 'Mensagem',
}
const actions = {
    create: { label: 'Criação', icon: 'plus' },
    update: { label: 'Edição', icon: 'edit' },
    delete: { label: 'Exclusão', icon: 'trash' },
    restore: { label: 'Recriação', icon: 'check' },
} as const
const readingAction = { label: 'Leitura', icon: 'eye' } as const
const actionFilters = { ...actions, read: readingAction }
const fields: Record<string, string> = {
    title: 'Título', date: 'Data', startAt: 'Início', endAt: 'Término', description: 'Descrição',
    localAddress: 'Endereço', localLatitude: 'Latitude', localLongitude: 'Longitude', state: 'Situação',
    bannerImage: 'Imagem de capa', businessHours: 'Horário de funcionamento', instagramAccount: 'Instagram',
    whatsappNumber: 'WhatsApp', businessEmail: 'E-mail da feira', imageUrl: 'Endereço da imagem',
    name: 'Nome', email: 'E-mail', role: 'Permissão', active: 'Conta ativa',
    profile_picture: 'Foto de perfil', passwordChanged: 'Senha', isRead: 'Mensagem lida', gallery: 'Galeria do evento',
}
type GalleryPhoto = { id: string; imageUrl: string; description: string | null }
type Snapshot = Record<string, string | number | null | GalleryPhoto[]>
type Entry = {
    id: string
    occurredAt: string
    actorName: string
    action: keyof typeof actions
    resource: keyof typeof resources
    targetLabel: string | null
    beforeValues: Snapshot | null
    afterValues: Snapshot | null
}
type HistoryActor = { id: string; name: string }
type HistoryPage = { entries: Entry[]; nextCursor: string | null; remainingPages: number; actors: HistoryActor[] }
const defaultFilters = { days: '', action: '', actor: '' }
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium' })

function formatValue(field: string, value: Snapshot[string]) {
    if (value === null || value === '') return 'Não informado'
    if (Array.isArray(value)) return <ul className="history-photos">{value.map(photo => (
        <li key={photo.id}>{photo.description && <strong>{photo.description}<br /></strong>}{photo.imageUrl}</li>
    ))}</ul>
    if (field === 'active' || field === 'isRead') return Number(value) ? 'Sim' : 'Não'
    if (field === 'passwordChanged') return 'Senha alterada'
    if (field === 'role') return value === 'SUPER_ADMIN' ? 'Super Admin' : 'Administrador'
    if (field === 'state') return STATE_LABELS[value as keyof typeof STATE_LABELS] ?? value
    if (field === 'date') return String(value).split('-').reverse().join('/')
    if (field === 'businessHours') return String(value).split(/;\s*/).join('\n')
    return value
}

function HistoryEntry({ entry }: { entry: Entry }) {
    const [isOpen, setIsOpen] = useState(false)
    const [contentHeight, setContentHeight] = useState(0)
    const contentRef = useRef<HTMLDivElement>(null)
    const panelId = useId()
    const { beforeValues, afterValues } = entry
    const changedFields = Object.keys({ ...beforeValues, ...afterValues }).filter(field => field !== 'eventId')
    const isReading = entry.resource === 'message' && entry.action === 'update'
    const action = isReading ? readingAction : actions[entry.action]

    useEffect(() => {
        const content = contentRef.current
        if (!content) return

        setContentHeight(content.offsetHeight)
        const observer = new ResizeObserver(([entry]) => {
            // Measure in CSS pixels so the panel also fits at other page zoom levels.
            setContentHeight(entry.borderBoxSize?.[0]?.blockSize ?? content.offsetHeight)
        })
        observer.observe(content, { box: 'border-box' })
        return () => observer.disconnect()
    }, [])

    return (
        <div className="history-entry" data-action={isReading ? 'read' : entry.action}>
            <button type="button" className="history-entry-toggle" aria-expanded={isOpen} aria-controls={panelId}
                onClick={() => setIsOpen(open => !open)}>
                <span className="history-action-icon"><Icon name={action.icon} /></span>
                <span className="history-entry-text">
                    <strong>{resources[entry.resource]}{entry.targetLabel && ` — ${entry.targetLabel}`}</strong>
                    {entry.action === 'update' && !isReading && changedFields.length > 0 && (
                        <span className="history-changed-fields">{changedFields.map(field => fields[field] ?? field).join(', ')}</span>
                    )}
                    <span className="history-entry-meta">
                        <span className="history-action-label">{action.label}</span>
                        <span>{entry.actorName}</span>
                        <time dateTime={entry.occurredAt}>{dateTime.format(new Date(entry.occurredAt))}</time>
                    </span>
                </span>
                <Icon name="chevronDown" className="history-chevron" />
            </button>
            <div id={panelId} className="history-entry-panel" style={{ height: isOpen ? contentHeight : 0 }} inert={!isOpen}>
                <div ref={contentRef} className="history-entry-detail">
                    {changedFields.map(field => (
                        <div className="history-field" key={field}>
                            <h3>{fields[field] ?? field}</h3>
                            <dl>
                                {beforeValues && field in beforeValues && <div><dt>Antes</dt><dd>{formatValue(field, beforeValues[field])}</dd></div>}
                                {afterValues && field in afterValues && <div className="history-value-after"><dt>Depois</dt><dd>{formatValue(field, afterValues[field])}</dd></div>}
                            </dl>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

export default function AdminHistory() {
    const heading = useRef<HTMLHeadingElement>(null)
    const [filters, setFilters] = useState(defaultFilters)
    const [actors, setActors] = useState<HistoryActor[]>([])
    const [cursors, setCursors] = useState<string[]>([])
    const [page, setPage] = useState<(HistoryPage & { cursors: string[] }) | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const hasFilters = Object.values(filters).some(Boolean)

    useEffect(() => {
        const controller = new AbortController()
        const cursor = cursors.at(-1)
        const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value))
        if (cursor) params.set('before', cursor)
        const query = params.size ? `?${params}` : ''
        apiFetch<HistoryPage>(`admin/history${query}`, { signal: controller.signal, cache: 'no-store' })
            .then(result => {
                if (controller.signal.aborted) return
                // A page can become empty as older records expire.
                if (cursor && !result.entries.length) {
                    setCursors([])
                    return
                }
                setActors(previous => {
                    if (!filters.actor || result.actors.some(actor => actor.id === filters.actor)) return result.actors
                    const selected = previous.find(actor => actor.id === filters.actor)
                    return selected ? [...result.actors, selected] : result.actors
                })
                setPage({ ...result, cursors })
                setLoading(false)
            })
            .catch(cause => {
                if (controller.signal.aborted) return
                setError(getUserFacingError(cause, 'Não foi possível carregar o histórico de ações.'))
                setLoading(false)
            })
        return () => controller.abort()
    }, [cursors, filters])

    function load(nextCursors: string[], focusHeading = true) {
        setLoading(true)
        setError('')
        setCursors(nextCursors)
        if (focusHeading) {
            heading.current?.focus({ preventScroll: true })
            heading.current?.scrollIntoView({ block: 'start' })
        }
    }

    function changeFilters(nextFilters: typeof defaultFilters) {
        setFilters(nextFilters)
        setPage(null)
        load([], false)
    }

    function pagination(position: 'top' | 'bottom') {
        if (!page) return null
        const pageNumber = page.cursors.length + 1
        const totalPages = page.cursors.length + page.remainingPages
        if (totalPages <= 1) return null
        const nextCursor = page.nextCursor
        return <nav className="history-pagination" aria-label={position === 'top' ? 'Paginação do histórico' : 'Paginação no fim do histórico'}>
            <button type="button" aria-label="Página anterior" aria-controls="history-list" disabled={loading || pageNumber === 1}
                onClick={() => load(page.cursors.slice(0, -1))}>Anterior</button>
            <span role={position === 'top' ? 'status' : undefined}>Página {pageNumber} de {totalPages}</span>
            <button type="button" aria-label="Próxima página" aria-controls="history-list" disabled={loading || !nextCursor}
                onClick={() => { if (nextCursor) load([...page.cursors, nextCursor]) }}>Próxima</button>
        </nav>
    }

    return (
        <section className="admin-history" aria-labelledby="history-title">
            <header className="admin-events-heading">
                <h1 id="history-title" ref={heading} tabIndex={-1}>Histórico de ações</h1>
                <p>Ações do último mês. Selecione uma ação para ver os campos alterados.</p>
            </header>
            <div className="admin-events-workspace">
                <div className="admin-events-filters history-filters" role="group" aria-label="Filtros do histórico">
                    <label>
                        Período
                        <select value={filters.days} onChange={event => changeFilters({ ...filters, days: event.target.value })}>
                            <option value="">Último mês</option>
                            <option value="7">Últimos 7 dias</option>
                            <option value="15">Últimos 15 dias</option>
                        </select>
                    </label>
                    <label>
                        Ação
                        <select value={filters.action} onChange={event => changeFilters({ ...filters, action: event.target.value })}>
                            <option value="">Todas as ações</option>
                            {Object.entries(actionFilters).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </label>
                    <label>
                        Responsável
                        <select value={filters.actor} onChange={event => changeFilters({ ...filters, actor: event.target.value })}>
                            <option value="">Todos os responsáveis</option>
                            {actors.map(actor => <option key={actor.id} value={actor.id}>{actor.name}</option>)}
                        </select>
                    </label>
                    <button className="admin-events-clear-filters" type="button" onClick={() => changeFilters(defaultFilters)} disabled={!hasFilters}>
                        Limpar filtros
                    </button>
                </div>
                {pagination('top')}
                <div id="history-list">
                    {loading && <p className="history-state" role="status">Carregando ações…</p>}
                    {!loading && !error && !page?.entries.length && (
                        <p className="history-state" role="status">
                            {hasFilters ? 'Nenhuma ação encontrada com os filtros selecionados.' : 'Nenhuma ação administrativa registrada no último mês.'}
                        </p>
                    )}
                    {error && <><p role="alert">{error}</p><button type="button" className="history-retry" onClick={() => load([...cursors])}>Tentar novamente</button></>}
                    {!loading && !error && page && page.entries.length > 0 && <ol className="history-list">
                        {page.entries.map(entry => <li key={entry.id}><HistoryEntry entry={entry} /></li>)}
                    </ol>}
                </div>
                {pagination('bottom')}
            </div>
        </section>
    )
}
