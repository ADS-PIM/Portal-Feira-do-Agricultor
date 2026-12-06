import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../../services/api'
import { ApiRequestError } from '../../services/errors'
import Icon from '../../components/Icon'
import ImageDropzone from '../../components/ImageUpload/ImageDropzone'
import ImageCropDialog from '../../components/ImageEditor/ImageCropDialog'
import type { AdjustedImage } from '../../utils/imageCrop'

export default function ProfilePictureUpload({ disabled, currentPhoto, onBusyChange, onPreviewChange, onSaved }: {
    currentPhoto?: string | null
    disabled: boolean
    onBusyChange: (busy: boolean) => void
    onPreviewChange: (url: string | null) => void
    onSaved: (url: string | null) => void
}) {
    const [prepared, setPrepared] = useState<(AdjustedImage<File | string> & { previewUrl: string }) | null>(null)
    const [editingSource, setEditingSource] = useState<File | string | null>(null)
    const file = prepared?.file ?? null
    const adjustableSource = prepared?.source ?? currentPhoto
    const [uploading, setUploading] = useState(false)
    const [removing, setRemoving] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const input = useRef<HTMLInputElement>(null)
    const previewUrl = prepared?.previewUrl

    useEffect(() => {
        if (!previewUrl) return
        onPreviewChange(previewUrl)
        return () => {
            onPreviewChange(null)
            URL.revokeObjectURL(previewUrl)
        }
    }, [onPreviewChange, previewUrl])

    const choosePhoto = (selected?: File) => {
        if (!selected || disabled || uploading || removing || editingSource) return
        setError('')
        setMessage('')
        if (!['image/jpeg', 'image/png'].includes(selected.type) || selected.size === 0 || selected.size > 4 * 1024 * 1024) {
            setError('Selecione uma imagem JPG ou PNG de até 4 MB.')
            return
        }
        setEditingSource(selected)
    }

    async function removePhoto() {
        setRemoving(true)
        onBusyChange(true)
        setError('')
        setMessage('')
        try {
            const result = await apiFetch<{ cleanupPending: boolean }>('admin/me/profile-picture', { method: 'DELETE' })
            onSaved(null)
            setPrepared(null)
            if (input.current) input.current.value = ''
            setMessage(result.cleanupPending
                ? 'Foto removida do perfil. Não foi possível excluir o arquivo do armazenamento.'
                : 'Foto de perfil removida com sucesso.')
        } catch {
            setError('Não foi possível remover a foto de perfil. Tente novamente.')
        } finally {
            setRemoving(false)
            onBusyChange(false)
        }
    }

    async function upload() {
        if (!file) return
        setUploading(true)
        onBusyChange(true)
        setError('')
        setMessage('')
        try {
            const result = await apiFetch<{ profile_picture: string; cleanupPending: boolean }>('admin/me/profile-picture', {
                method: 'POST', headers: { 'Content-Type': file.type }, body: file,
            })
            onSaved(result.profile_picture)
            setPrepared(null)
            if (input.current) input.current.value = ''
            setMessage(result.cleanupPending
                ? 'Foto atualizada. Não foi possível excluir o arquivo anterior do armazenamento.'
                : 'Foto de perfil atualizada com sucesso.')
        } catch (requestError) {
            setError(requestError instanceof ApiRequestError && requestError.status === 413
                ? 'A foto deve ter no máximo 4 MB. A foto anterior foi mantida.'
                : 'Não foi possível enviar a nova foto de perfil. A foto anterior foi mantida. Tente novamente.')
        } finally {
            setUploading(false)
            onBusyChange(false)
        }
    }

    return <div className="account-full-width account-photo-upload">
        <span className="account-photo-label" id="account-photo-label">Foto de perfil</span>
        <div className={`account-photo-card${file ? ' has-selection' : ''}`} role="group" aria-labelledby="account-photo-label" aria-busy={uploading || removing}>
            {prepared && <div className="account-photo-info">
                <strong title={prepared.file.name}>{prepared.file.name}</strong>
            </div>}
            <ImageDropzone title="Arraste sua foto de perfil aqui" hint="JPG ou PNG de até 4 MB"
                disabled={disabled || uploading || removing}
                onBrowse={() => input.current?.click()} onFiles={files => choosePhoto(files[0])} />
            <input ref={input} hidden aria-label="Selecionar foto de perfil" id="account-photo" type="file" accept="image/jpeg,image/png" disabled={disabled}
                onChange={event => {
                    choosePhoto(event.target.files?.[0])
                    event.currentTarget.value = ''
                }} />
            {(prepared || currentPhoto) && <div className="account-photo-actions">
                <div className="account-photo-edit-actions">
                {adjustableSource && <button type="button" className="account-button is-secondary" disabled={disabled}
                    title="Visualizar e ajustar o enquadramento da foto"
                    onClick={() => setEditingSource(adjustableSource)}><Icon name="sliders" />Ajustar foto</button>}
                {currentPhoto && <button type="button" className="account-button is-secondary account-photo-remove" disabled={disabled} onClick={() => void removePhoto()}>
                    <Icon name="trash" />{removing ? 'Removendo...' : file ? 'Remover foto atual' : 'Remover foto'}
                </button>}
                </div>
                {file && <div className="account-photo-save-actions">
                    <button type="button" className="account-button is-secondary account-photo-cancel" disabled={disabled}
                        title="Descartar a nova foto e manter a foto atual"
                        onClick={() => { setPrepared(null); setError(''); setMessage('') }}><Icon name="close" />Cancelar</button>
                    <button type="button" className="account-button account-photo-save" disabled={disabled} onClick={() => void upload()}>
                        <Icon name="check" />{uploading ? 'Salvando...' : 'Salvar foto'}
                    </button>
                </div>}
            </div>}
        </div>
        {error && <p className="account-feedback is-error" role="alert">{error}</p>}
        {message && <p className="account-feedback" role="status">{message}</p>}
        {editingSource && <ImageCropDialog source={editingSource} variant="profile" maxBytes={4 * 1024 * 1024}
            initialAdjustment={prepared?.source === editingSource ? prepared.adjustment : undefined} onCancel={() => setEditingSource(null)}
            onApply={result => {
                setPrepared({ ...result, previewUrl: URL.createObjectURL(result.file) })
                setEditingSource(null)
                setError('')
                setMessage('')
            }} />}
    </div>
}
