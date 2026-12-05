import { AsyncLocalStorage } from 'node:async_hooks'
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { connection } from '../util/connection'

// Set by authentication, using the current database identity (including the name
// before a self-edit). Concurrent requests each have their own actor.
export const historyActor = new AsyncLocalStorage<{ id: string; name: string }>()

// Only these persisted, user-facing values can enter the history. In particular,
// message bodies, sender contact details and authentication data are excluded.
const resources = {
    event: { table: 'events', columns: "title, DATE_FORMAT(date, '%Y-%m-%d') AS date, startAt, endAt, description, localAddress, localLatitude, localLongitude, state, bannerImage" },
    business: { table: 'businessInfo', columns: 'businessHours, description, instagramAccount, whatsappNumber, businessEmail' },
    image: { table: 'images', columns: 'eventId, imageUrl, description' },
    admin: { table: 'administrators', columns: 'name, email, role, active, profile_picture' },
    message: { table: 'message', columns: 'title, isRead' },
} as const

type Resource = keyof typeof resources
type Action = 'create' | 'update' | 'delete' | 'restore'
type HistoryActionFilter = Action | 'read'
type HistoryFilters = { before?: string; days?: '7' | '15'; action?: HistoryActionFilter; actor?: string }
type GalleryPhoto = { id: string; imageUrl: string; description: string | null }
type Snapshot = Record<string, string | number | null | GalleryPhoto[]>

export function isHistoryActionFilter(value: unknown): value is HistoryActionFilter {
    return value === 'create' || value === 'update' || value === 'delete' || value === 'restore' || value === 'read'
}

export async function historySnapshot(db: PoolConnection, resource: Resource, id: string, includeGallery = false): Promise<Snapshot | null> {
    const { table, columns } = resources[resource]
    const [rows] = await db.query<RowDataPacket[]>(`SELECT ${columns} FROM ${table} WHERE id = ? FOR UPDATE`, [id])
    const snapshot = rows[0]
    if (!snapshot) return null
    if (includeGallery && resource === 'event') {
        const [photos] = await db.query<(RowDataPacket & GalleryPhoto)[]>(`
            SELECT id, imageUrl, description FROM images WHERE eventId = ?
              AND LOWER(TRIM(COALESCE(description, ''))) <> 'banner do evento' ORDER BY id FOR UPDATE
        `, [id])
        if (photos.length) snapshot.gallery = photos
    }
    return snapshot
}

export async function recordAdminAction(db: PoolConnection, resource: Resource, id: string, action: Action,
    before: Snapshot | null, after: Snapshot | null, passwordChanged = false) {
    const target = after ?? before
    if (!target) return
    const oldValues: Snapshot = {}
    const newValues: Snapshot = {}
    for (const field of Object.keys(target)) {
        if (before && after && before[field] === after[field]) continue
        if (before) oldValues[field] = before[field]
        if (after) newValues[field] = after[field]
    }
    if (passwordChanged) newValues.passwordChanged = 1
    if (!Object.keys(oldValues).length && !Object.keys(newValues).length) return

    const actor = historyActor.getStore()
    if (!actor) throw new Error('Authenticated administrator required to record this change')
    const label = target.title || target.name || (resource === 'image' ? target.description : null)
    await db.execute(`
        INSERT INTO admin_action_history
            (occurredAt, actorId, actorName, resource, targetId, targetLabel, action, beforeValues, afterValues)
        VALUES (UTC_TIMESTAMP(3), ?, ?, ?, ?, ?, ?, ?, ?)
    `, [actor.id, actor.name, resource, id, label || null, action,
        before ? JSON.stringify(oldValues) : null, after ? JSON.stringify(newValues) : null])
}

export async function auditedWrite<T>(pool: Pool, resource: Resource, id: string, action: Action,
    write: (db: PoolConnection, before: Snapshot | null) => Promise<T>): Promise<T> {
    const db = await pool.getConnection()
    try {
        await db.beginTransaction()
        const before = action === 'create' ? null : await historySnapshot(db, resource, id, action === 'delete')
        const result = await write(db, before)
        const after = await historySnapshot(db, resource, id)
        await recordAdminAction(db, resource, id, action, before, after)
        await db.commit()
        return result
    } catch (error) {
        await db.rollback()
        throw error
    } finally {
        db.release()
    }
}

const pageSize = 10
const retentionCutoff = 'DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 MONTH)'

export async function deleteExpiredAdminHistory(): Promise<number> {
    const batchSize = 500
    let total = 0
    let deleted: number
    do {
        const [result] = await connection.query<ResultSetHeader>(`
            DELETE FROM admin_action_history WHERE occurredAt < ${retentionCutoff}
            ORDER BY occurredAt, id LIMIT ?
        `, [batchSize])
        deleted = result.affectedRows
        total += deleted
    } while (deleted === batchSize)
    return total
}

export async function listAdminHistory({ before, days, action, actor }: HistoryFilters = {}) {
    const conditions = [`occurredAt >= ${retentionCutoff}`]
    const params: (string | number)[] = []
    if (days) {
        conditions.push('occurredAt >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? DAY)')
        params.push(Number(days))
    }
    if (action) {
        conditions.push('action = ?')
        params.push(action === 'read' ? 'update' : action)
        if (action === 'read') conditions.push("resource = 'message'")
        if (action === 'update') conditions.push("resource <> 'message'")
    }
    if (actor) {
        conditions.push('actorId = ?')
        params.push(actor)
    }
    if (before) {
        conditions.push('id < CAST(? AS UNSIGNED)')
        params.push(before)
    }
    const visible = conditions.join(' AND ')
    const [[rows], [actors]] = await Promise.all([
        connection.query<RowDataPacket[]>(`
            SELECT CAST(id AS CHAR) AS id, CONCAT(LEFT(DATE_FORMAT(occurredAt, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS occurredAt,
                actorId, actorName, resource, targetId, targetLabel, action, beforeValues, afterValues,
                (SELECT COUNT(*) FROM admin_action_history WHERE ${visible}) AS remainingCount
            FROM admin_action_history WHERE ${visible}
            ORDER BY admin_action_history.id DESC LIMIT ?
        `, [...params, ...params, pageSize]),
        // Use the last recorded name for each responsible administrator, across all retained actions.
        connection.query<(RowDataPacket & { id: string; name: string })[]>(`
            SELECT history.actorId AS id, history.actorName AS name
            FROM admin_action_history AS history
            JOIN (
                SELECT MAX(id) AS id FROM admin_action_history WHERE occurredAt >= ${retentionCutoff}
                GROUP BY actorId
            ) AS latest ON latest.id = history.id
            ORDER BY name, history.actorId
        `),
    ])
    const remainingPages = Math.ceil(Number(rows[0]?.remainingCount ?? 0) / pageSize)
    const entries = rows.map(({ remainingCount, ...row }) => ({
        ...row,
        beforeValues: typeof row.beforeValues === 'string' ? JSON.parse(row.beforeValues) : row.beforeValues,
        afterValues: typeof row.afterValues === 'string' ? JSON.parse(row.afterValues) : row.afterValues,
    }))
    return { entries, nextCursor: remainingPages > 1 ? rows[pageSize - 1].id : null, remainingPages, actors }
}
