import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import Icon from '../../components/Icon'
import PasswordRequirements from '../../components/PasswordRequirements/PasswordRequirements'
import { getPasswordError } from '../../utils/passwordPolicy'
import { isFullName, FULL_NAME_MESSAGE } from '../../utils/fullName'
import { formatRegistrationDate, registrationTime } from '../../utils/adminRegistrationDate'
import { createAdmin, getAdmins, reactivateAdmin, updateAdmin, type AdminRecord } from '../../services/adminService'
import { AUTH_STATE_CHANGE_EVENT, getAdminId, getAdminProfile } from '../../services/authToken'
import { getUserFacingError } from '../../services/errors'
import './AdminRecordAction.css'
import './AdminAdministrators.css'
import './AdminEvents.css'

type AdminFormState = {
    name: string
    email: string
    password: string
    confirmPassword: string
    role: 'ADMIN' | 'SUPER_ADMIN'
}

const emptyForm: AdminFormState = {
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'ADMIN',
}

const getEmailError = (input: HTMLInputElement) => {
    if (input.validity.valueMissing) return 'Informe o e-mail do administrador.'
    if (!input.validity.valid) return 'Informe um e-mail válido, como nome@exemplo.com.'
    return null
}

const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/).filter(Boolean)
    if (parts.length === 0) return 'A'
    if (parts.length === 1) return parts[0][0]?.toUpperCase() ?? 'A'
    return `${parts[0][0]?.toUpperCase() ?? ''}${parts[1][0]?.toUpperCase() ?? ''}`
}

const getRoleLabel = (role: string) => (
    role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'
)

const statusLabels = {
    active: 'Ativo',
    pending: 'Aguardando nova senha',
    inactive: 'Desativado',
}

function getAdminStatus(admin: AdminRecord): keyof typeof statusLabels {
    if (!admin.active || admin.anonymizedAt) return 'inactive'
    return admin.mustResetPassword ? 'pending' : 'active'
}

function AdminAvatar({ admin }: { admin: Pick<AdminRecord, 'name' | 'profile_picture'> }) {
    const [failed, setFailed] = useState(false)
    const photo = admin.profile_picture?.trim()

    return <span className="admin-managers-avatar">
        {photo && !failed
            ? <img src={photo} alt={`Foto de ${admin.name}`} loading="lazy" onError={() => setFailed(true)} />
            : getInitials(admin.name)}
    </span>
}

function EditIcon() {
    return <Icon name="edit" />
}

const AdminAdministrators = () => {
    const [currentProfile, setCurrentProfile] = useState(getAdminProfile)
    const canManageAdmins = currentProfile?.role === 'SUPER_ADMIN' && Boolean(currentProfile.active)

    const [admins, setAdmins] = useState<AdminRecord[]>([])
    const [showInactive, setShowInactive] = useState(false)
    const [form, setForm] = useState<AdminFormState>(emptyForm)
    const [emailError, setEmailError] = useState<string | null>(null)
    const [nameTouched, setNameTouched] = useState(false)
    const [confirmationTouched, setConfirmationTouched] = useState(false)
    const [showPassword, setShowPassword] = useState(false)
    const [showConfirmation, setShowConfirmation] = useState(false)
    const confirmationRef = useRef<HTMLInputElement>(null)
    const confirmationError = confirmationTouched && form.password !== form.confirmPassword
        ? 'As senhas não coincidem. Repita a mesma senha.'
        : null
    const [isLoading, setIsLoading] = useState(true)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [updatingStatus, setUpdatingStatus] = useState<string | null>(null)
    const statusRequestInFlight = useRef(false)
    const [pendingDeletion, setPendingDeletion] = useState<AdminRecord | null>(null)
    const [deletionError, setDeletionError] = useState<string | null>(null)
    const deletionDialogRef = useRef<HTMLDialogElement>(null)
    const [editingAdminId, setEditingAdminId] = useState<string | null>(null)
    const nameError = !editingAdminId && nameTouched && !isFullName(form.name) ? FULL_NAME_MESSAGE : null
    const showPasswordRequirements = !editingAdminId && form.password.length > 0
    const showConfirmationRequirements = !editingAdminId && form.confirmPassword.length > 0
    const [error, setError] = useState<string | null>(null)
    const errorRef = useRef<HTMLParagraphElement>(null)
    const [success, setSuccess] = useState<string | null>(null)
    const formPanelRef = useRef<HTMLElement>(null)

    useEffect(() => {
        if (editingAdminId && error) errorRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
    }, [editingAdminId, error])

    useEffect(() => {
        const syncProfile = () => {
            const profile = getAdminProfile()
            setCurrentProfile(profile)
            if (profile?.role !== 'SUPER_ADMIN' || !profile.active) {
                setForm(emptyForm)
                setEditingAdminId(null)
                setPendingDeletion(null)
            }
        }
        window.addEventListener(AUTH_STATE_CHANGE_EVENT, syncProfile)
        return () => window.removeEventListener(AUTH_STATE_CHANGE_EVENT, syncProfile)
    }, [])

    useEffect(() => {
        const dialog = deletionDialogRef.current
        if (pendingDeletion && dialog && !dialog.open) dialog.showModal()
    }, [pendingDeletion])

    const loadAdmins = async () => {
        try {
            setIsLoading(true)
            const data = await getAdmins()
            setAdmins(data)
        } catch (loadingError) {
            setError(`A ação foi concluída, mas não foi possível atualizar a lista de administradores. ${getUserFacingError(loadingError, 'Atualize a página para conferir.')}`)
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        let active = true

        // The initial render is already loading; only update after the request settles.
        void getAdmins()
            .then(data => {
                if (active) setAdmins(data)
            })
            .catch(loadingError => {
                if (active) setError(getUserFacingError(loadingError, 'Não foi possível carregar os administradores.'))
            })
            .finally(() => {
                if (active) setIsLoading(false)
            })

        return () => {
            active = false
        }
    }, [])

    const rows = admins.map(admin => ({ admin, status: getAdminStatus(admin) }))
    const activeAdmins = rows.filter(row => row.status === 'active').length
    const pendingAdmins = rows.filter(row => row.status === 'pending').length
    const inactiveAdmins = rows.length - activeAdmins - pendingAdmins
    const visibleAdmins = rows.filter(row => (row.status === 'inactive') === showInactive)
    const enabledLabel = pendingAdmins ? 'ativos e pendentes' : 'ativos'
    const latestAdmin = [...admins].sort((a, b) => registrationTime(b.createdAt) - registrationTime(a.createdAt))[0]

    const resetPasswordFeedback = () => {
        setNameTouched(false)
        setConfirmationTouched(false)
        setShowPassword(false)
        setShowConfirmation(false)
    }

    const handleFieldChange = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = event.target
        setForm(current => ({ ...current, [name]: value }))
        if (name === 'confirmPassword') setConfirmationTouched(true)
        if (name === 'email' && emailError && event.target instanceof HTMLInputElement) {
            setEmailError(getEmailError(event.target))
        }
        if (error) setError(null)
        if (success) setSuccess(null)
    }

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!canManageAdmins) return

        if (!editingAdminId && !isFullName(form.name)) {
            setNameTouched(true)
            setSuccess(null)
            event.currentTarget.querySelector<HTMLInputElement>('[name="name"]')?.focus()
            return
        }

        if (!form.name.trim() || !form.email.trim()) {
            setError('Preencha nome e e-mail para continuar.')
            return
        }

        if (form.password !== form.confirmPassword) {
            setConfirmationTouched(true)
            setSuccess(null)
            confirmationRef.current?.focus()
            return
        }

        if (form.password || !editingAdminId) {
            const passwordError = getPasswordError(form.password)
            if (passwordError) {
                setError(passwordError)
                return
            }
        }

        try {
            setIsSubmitting(true)
            setError(null)
            setSuccess(null)

            if (editingAdminId) {
                const payload: Partial<AdminRecord> = {
                    name: form.name.trim(),
                    email: form.email.trim(),
                    role: form.role,
                }

                if (form.password.trim()) {
                    payload.password = form.password
                }

                await updateAdmin(editingAdminId, payload)
                setSuccess('Administrador atualizado com sucesso.')
            } else {
                if (!form.password.trim()) {
                    setError('Informe a senha para cadastrar um novo administrador.')
                    return
                }

                await createAdmin({
                    name: form.name.trim(),
                    email: form.email.trim(),
                    password: form.password,
                    role: form.role,
                })
                setSuccess('Administrador cadastrado com sucesso.')
            }

            setForm(emptyForm)
            resetPasswordFeedback()
            setEmailError(null)
            setEditingAdminId(null)
            await loadAdmins()
        } catch (submissionError) {
            setError(getUserFacingError(submissionError, 'Não foi possível salvar o administrador.'))
        } finally {
            setIsSubmitting(false)
        }
    }

    const cancelDeletion = () => {
        if (statusRequestInFlight.current) return
        deletionDialogRef.current?.close()
        setPendingDeletion(null)
    }

    const handleToggleStatus = async (admin: AdminRecord, confirmed = false) => {
        if (!canManageAdmins || updatingStatus || statusRequestInFlight.current) return
        const currentUserId = getAdminId()
        if (admin.id === currentUserId) {
            setError('Você não pode desativar o seu próprio acesso administrativo.')
            return
        }
        if (admin.anonymizedAt) {
            setError('Uma conta anonimizada não pode ser recuperada.')
            return
        }
        if (admin.active && !confirmed) {
            setDeletionError(null)
            setPendingDeletion(admin)
            return
        }

        try {
            statusRequestInFlight.current = true
            setUpdatingStatus(admin.id)
            setDeletionError(null)
            setError(null)
            setSuccess(null)
            if (admin.active) await updateAdmin(admin.id, { active: false })
            else await reactivateAdmin(admin.id)
            setAdmins(current => current.map(item => item.id === admin.id
                ? { ...item, active: !admin.active, mustResetPassword: admin.active ? item.mustResetPassword : true } : item))
            setSuccess(admin.active ? 'Administrador desativado com sucesso.'
                : 'Conta reativada. O administrador deve usar “Esqueci minha senha” e criar uma nova senha para acessar.')
            setPendingDeletion(null)
            await loadAdmins()
        } catch (toggleError) {
            const message = getUserFacingError(toggleError, 'Não foi possível atualizar o status do administrador.')
            if (admin.active) setDeletionError(message)
            else setError(message)
        } finally {
            statusRequestInFlight.current = false
            setUpdatingStatus(null)
        }
    }

    return (
        <section className="admin-managers-page" aria-label="Gerenciamento de administradores">
            <header className="admin-managers-header">
                <h1>Gerenciamento de Administradores</h1>
                <p>Controle as permissões de acesso ao painel da associação</p>
            </header>

            <div className={`admin-managers-workspace${canManageAdmins ? '' : ' is-read-only'}`}>
                <div className="admin-managers-summary">
                    <div className="admin-managers-stat-card">
                        <span className="admin-managers-stat-label">Administradores com acesso</span>
                        <strong>{activeAdmins}</strong>
                        {pendingAdmins > 0 && <small>{pendingAdmins} aguardando nova senha</small>}
                    </div>

                    <div className="admin-managers-stat-card is-compact">
                        <span className="admin-managers-stat-label">Último cadastro administrativo</span>
                        <strong title={latestAdmin?.name}>{latestAdmin ? latestAdmin.name : 'Nenhum registro'}</strong>
                        <small>
                            {latestAdmin ? `Registrado em ${formatRegistrationDate(latestAdmin.createdAt)}` : 'Ainda não há registros'}
                        </small>
                    </div>
                </div>

                <div className={`admin-managers-main-content${canManageAdmins ? '' : ' is-read-only'}`}>
                    <div className="admin-managers-list-panel">
                        <div className="admin-managers-list-heading">
                            <h2>{showInactive ? 'Admins desativados' : `Admins ${enabledLabel}`}</h2>
                            <button
                                type="button"
                                className="admin-managers-status-filter"
                                aria-pressed={showInactive}
                                aria-controls="admin-managers-list"
                                disabled={isLoading || updatingStatus !== null}
                                onClick={() => setShowInactive(current => !current)}
                            >
                                {showInactive ? `Ver ${enabledLabel} (${activeAdmins + pendingAdmins})` : `Ver admins desativados (${inactiveAdmins})`}
                            </button>
                        </div>

                        {error && <p ref={errorRef} className="admin-managers-alert is-error" role="alert">{error}</p>}
                        {success && <p className="admin-managers-alert is-success" role="status">{success}</p>}

                        <div id="admin-managers-list" aria-busy={isLoading}>
                            {isLoading ? (
                                <p className="admin-managers-empty">Carregando administradores...</p>
                            ) : visibleAdmins.length === 0 ? (
                                <p className="admin-managers-empty" role="status">
                                    {showInactive ? 'Nenhum administrador desativado.' : 'Nenhum administrador ativo.'}
                                </p>
                            ) : (
                                <div className="admin-managers-table" role="table" aria-label={`Lista de administradores ${showInactive ? 'desativados' : enabledLabel}`}>
                                    <div className="admin-managers-table-head" role="row">
                                        <span className="admin-managers-column-name" role="columnheader">Nome</span>
                                        <span role="columnheader">E-mail</span>
                                        <span role="columnheader">Cargo</span>
                                        <span className="admin-managers-column-status" role="columnheader">Status</span>
                                        {canManageAdmins && <span className="admin-managers-column-actions" role="columnheader">Ações</span>}
                                    </div>

                                    {visibleAdmins.map(({ admin, status }) => (
                                        <div className="admin-managers-table-row" key={admin.id} role="row">
                                            <div className="admin-managers-person" role="cell">
                                                <AdminAvatar key={admin.profile_picture} admin={admin} />
                                                <span className="admin-managers-name">{admin.name}</span>
                                            </div>

                                            <span className="admin-managers-email" role="cell">{admin.email}</span>
                                            <span className="admin-managers-role" role="cell"><span className={`admin-managers-role-label${admin.role === 'SUPER_ADMIN' ? ' is-super' : ''}`}>{admin.role === 'SUPER_ADMIN' && <Icon name="shieldCheck" />}{getRoleLabel(admin.role)}</span></span>

                                            <span className="admin-managers-status" role="cell">
                                                <span className={`admin-managers-status-badge is-${status}`}>
                                                    {statusLabels[status]}
                                                </span>
                                            </span>

                                            {canManageAdmins && <div className="admin-managers-actions" role="cell">
                                                <button
                                                    type="button"
                                                    className="admin-record-action admin-managers-action-button is-edit is-info"
                                                    disabled={Boolean(admin.anonymizedAt) || (admin.role === 'SUPER_ADMIN' && admin.id !== getAdminId())}
                                                    onClick={() => {
                                                        setEditingAdminId(admin.id)
                                                        setEmailError(null)
                                                        resetPasswordFeedback()
                                                        setForm({
                                                            name: admin.name,
                                                            email: admin.email,
                                                            password: '',
                                                            confirmPassword: '',
                                                            role: admin.role,
                                                        })
                                                        setError(null)
                                                        setSuccess(null)
                                                        requestAnimationFrame(() => {
                                                            const panel = formPanelRef.current
                                                            const list = panel?.previousElementSibling
                                                            if (!panel || !list || panel.getBoundingClientRect().top < list.getBoundingClientRect().bottom) return

                                                            panel.querySelector('h2')?.focus({ preventScroll: true })
                                                            panel.scrollIntoView({
                                                                behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
                                                                block: 'start',
                                                            })
                                                        })
                                                    }}
                                                    aria-label={`Editar ${admin.name}`}
                                                    title={admin.role === 'SUPER_ADMIN' && admin.id !== getAdminId() ? 'Cada Super Admin gerencia a própria conta' : 'Editar'}
                                                >
                                                    <EditIcon />
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`admin-record-action admin-managers-action-button is-toggle ${admin.active ? 'is-delete' : 'is-reactivate is-success'}`}
                                                    disabled={Boolean(admin.anonymizedAt) || admin.id === getAdminId() || updatingStatus !== null}
                                                    onClick={() => handleToggleStatus(admin)}
                                                    aria-label={`${admin.active ? 'Excluir' : 'Reativar'} ${admin.name}`}
                                                    title={admin.anonymizedAt ? 'Conta anonimizada: recuperação indisponível.' : admin.id === getAdminId() ? 'Você não pode excluir a própria conta.' : admin.active ? 'Excluir administrador' : 'Reativar e exigir nova senha'}
                                                >
                                                    {admin.active ? <Icon name="trash" /> : 'Reativar'}
                                                </button>
                                            </div>}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {canManageAdmins && <aside ref={formPanelRef} className="admin-managers-form-panel">
                        <h2 tabIndex={-1}>{editingAdminId ? 'Editar Admin' : 'Cadastrar Novo Admin'}</h2>

                        <form className="admin-managers-form" onSubmit={handleSubmit}>
                            <label>
                                <span>Nome Completo</span>
                                <input
                                    type="text"
                                    name="name"
                                    required
                                    autoComplete="name"
                                    maxLength={255}
                                    value={form.name}
                                    onChange={handleFieldChange}
                                    onBlur={() => setNameTouched(true)}
                                    onInvalid={event => {
                                        if (!editingAdminId) {
                                            event.preventDefault()
                                            setNameTouched(true)
                                            event.currentTarget.focus()
                                        }
                                    }}
                                    aria-invalid={Boolean(nameError)}
                                    aria-describedby={nameError ? 'admin-manager-name-error' : undefined}
                                    placeholder="Nome do Administrador"
                                />
                                {nameError && <small id="admin-manager-name-error" className="admin-managers-field-error" role="alert">{nameError}</small>}
                            </label>

                            <label>
                                <span>E-mail</span>
                                <input
                                    type="email"
                                    name="email"
                                    required
                                    value={form.email}
                                    onChange={handleFieldChange}
                                    onBlur={event => setEmailError(getEmailError(event.currentTarget))}
                                    onInvalid={event => {
                                        event.preventDefault()
                                        setEmailError(getEmailError(event.currentTarget))
                                        event.currentTarget.focus()
                                    }}
                                    aria-invalid={Boolean(emailError)}
                                    aria-describedby={emailError ? 'admin-manager-email-error' : undefined}
                                    placeholder="exemplo@brotandofeiras..."
                                />
                                {emailError && <small id="admin-manager-email-error" className="admin-managers-field-error" role="alert">{emailError}</small>}
                            </label>

                            <label>
                                <span>Cargo / Função</span>
                                <select name="role" value={form.role} onChange={handleFieldChange}>
                                    <option value="ADMIN">Administrador</option>
                                    <option value="SUPER_ADMIN">Super Admin</option>
                                </select>
                            </label>

                            <div className="admin-managers-form-field">
                                <label htmlFor="admin-manager-password">Senha</label>
                                <div className="admin-managers-password-wrapper">
                                    <input
                                        id="admin-manager-password"
                                        type={showPassword ? 'text' : 'password'}
                                        name="password"
                                        autoComplete="new-password"
                                        required={!editingAdminId}
                                        aria-describedby={showPasswordRequirements ? 'admin-manager-password-hint' : undefined}
                                        value={form.password}
                                        onChange={handleFieldChange}
                                        placeholder="Digite uma senha"
                                    />
                                    <button
                                        type="button"
                                        className="admin-managers-toggle-visibility"
                                        onClick={() => setShowPassword(visible => !visible)}
                                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                        aria-pressed={showPassword}
                                        aria-controls="admin-manager-password"
                                    >
                                        <Icon name={showPassword ? 'eye' : 'eyeSlash'} />
                                    </button>
                                </div>
                                {showPasswordRequirements && <PasswordRequirements id="admin-manager-password-hint" password={form.password} />}
                            </div>

                            <div className="admin-managers-form-field">
                                <label htmlFor="admin-manager-confirm-password">Repetir senha</label>
                                <div className="admin-managers-password-wrapper">
                                    <input
                                        ref={confirmationRef}
                                        id="admin-manager-confirm-password"
                                        type={showConfirmation ? 'text' : 'password'}
                                        name="confirmPassword"
                                        autoComplete="new-password"
                                        value={form.confirmPassword}
                                        onChange={handleFieldChange}
                                        aria-invalid={Boolean(confirmationError)}
                                        aria-describedby={[
                                            showConfirmationRequirements && 'admin-manager-confirmation-hint',
                                            confirmationError && 'admin-manager-confirm-password-error',
                                        ].filter(Boolean).join(' ') || undefined}
                                        placeholder="Repita a senha"
                                    />
                                    <button
                                        type="button"
                                        className="admin-managers-toggle-visibility"
                                        onClick={() => setShowConfirmation(visible => !visible)}
                                        aria-label={showConfirmation ? 'Ocultar confirmação de senha' : 'Mostrar confirmação de senha'}
                                        aria-pressed={showConfirmation}
                                        aria-controls="admin-manager-confirm-password"
                                    >
                                        <Icon name={showConfirmation ? 'eye' : 'eyeSlash'} />
                                    </button>
                                </div>
                                {confirmationError && <small id="admin-manager-confirm-password-error" className="admin-managers-field-error" role="alert">{confirmationError}</small>}
                                {showConfirmationRequirements && <PasswordRequirements id="admin-manager-confirmation-hint" password={form.confirmPassword} confirmationFor={form.password} />}
                            </div>

                            <button type="submit" className="admin-managers-submit-button" disabled={isSubmitting}>
                                {isSubmitting ? (editingAdminId ? 'Salvando...' : 'Cadastrando...') : editingAdminId ? 'Salvar Alterações' : 'Cadastrar'}
                            </button>

                            {editingAdminId && (
                                <button
                                    type="button"
                                    className="admin-managers-cancel-button"
                                    onClick={() => {
                                        setEditingAdminId(null)
                                        setForm(emptyForm)
                                        resetPasswordFeedback()
                                        setEmailError(null)
                                        setError(null)
                                        setSuccess(null)
                                    }}
                                >
                                    Cancelar edição
                                </button>
                            )}
                        </form>
                    </aside>}
                </div>
            </div>
            {pendingDeletion && canManageAdmins && <dialog
                ref={deletionDialogRef}
                className="admin-event-modal admin-event-delete-dialog admin-managers-confirmation"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="admin-manager-delete-title"
                aria-describedby="admin-manager-delete-description"
                aria-busy={updatingStatus !== null}
                onCancel={event => {
                    event.preventDefault()
                    cancelDeletion()
                }}
            >
                <span className="admin-event-delete-icon" aria-hidden="true"><Icon name="trash" /></span>
                <h2 id="admin-manager-delete-title">Excluir acesso do administrador?</h2>
                <p id="admin-manager-delete-description">
                    <strong>{pendingDeletion.name}</strong> perderá o acesso ao painel. Os dados e o histórico serão preservados.
                </p>
                {deletionError && <p className="admin-events-alert is-error" role="alert">{deletionError}</p>}
                <footer className="admin-event-delete-actions">
                    <button type="button" className="admin-event-button is-secondary" autoFocus
                        disabled={updatingStatus !== null} onClick={cancelDeletion}>Cancelar</button>
                    <button type="button" className="admin-event-button is-danger"
                        disabled={updatingStatus !== null}
                        onClick={() => void handleToggleStatus(pendingDeletion, true)}>
                        {updatingStatus ? 'Excluindo...' : 'Confirmar exclusão'}
                    </button>
                </footer>
            </dialog>}
        </section>
    )
}

export default AdminAdministrators
