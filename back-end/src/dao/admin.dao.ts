import { connection } from '../util/connection';
import { Admin, AdminRole } from '../model/admin';
import { AdminSearchByIdDTO, AdminSearchDTO } from '../dto/admin.dto';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { AdminActionError } from '../model/adminActionError';
import { adminRegistrationDate } from '../util/adminRegistrationDate';
import { auditedWrite, historyActor, historySnapshot, recordAdminAction } from './adminHistory.dao';

// Serialize role and status changes so concurrent requests cannot remove every active super admin.
const lockAdministrators = 'SELECT id, role, active, mustResetPassword, anonymizedAt FROM administrators ORDER BY id FOR UPDATE';

function hasPanelAccess(admin: RowDataPacket | undefined): boolean {
    return Boolean(admin?.active && !admin.mustResetPassword && !admin.anonymizedAt);
}

function adminWriteError(error: unknown): unknown {
    const databaseError = error as { code?: string; sqlMessage?: string } | null;
    if (databaseError?.code === 'ER_DUP_ENTRY' &&
        /for key ['`](?:[^'`]+\.)?administrators_unique['`]/i.test(databaseError.sqlMessage ?? '')) {
        return new AdminActionError(409, 'ADMIN_EMAIL_IN_USE', 'Email already registered');
    }
    return error;
}

export type AdminUpdateData = {
    name?: string;
    email?: string;
    password?: string;
    role?: Admin['role'];
    active?: boolean;
    profile_picture?: string | null;
};

export class AdminDAO {
    constructor(private pool: Pool = connection) {}

    async replaceProfilePicture(id: string, url: string | null): Promise<string | null> {
        const db = await this.pool.getConnection();
        try {
            await db.beginTransaction();
            const [rows] = await db.execute<RowDataPacket[]>(
                'SELECT name, profile_picture, active FROM administrators WHERE id = ? FOR UPDATE', [id]);
            if (!rows[0]?.active) throw new AdminActionError(403, 'ADMIN_DISABLED', 'Account unavailable');
            const previous = rows[0].profile_picture as string | null;
            await db.execute('UPDATE administrators SET profile_picture = ? WHERE id = ?', [url, id]);
            await recordAdminAction(db, 'admin', id, 'update',
                { name: rows[0].name, profile_picture: previous }, { name: rows[0].name, profile_picture: url });
            await db.commit();
            return previous;
        } catch (error) {
            await db.rollback();
            throw error;
        } finally { db.release(); }
    }

    async assertBootstrapAvailable(db?: PoolConnection): Promise<void> {
        const [rows] = await (db ?? this.pool).query<RowDataPacket[]>(
            "SELECT id FROM administrators WHERE role = 'SUPER_ADMIN' AND active = 1 LIMIT 1" + (db ? ' FOR UPDATE' : ''));
        if (rows.length) {
            throw new AdminActionError(409, 'SUPER_ADMIN_EXISTS', 'Active super admin already exists');
        }
    }

    async registerFirstSuperAdmin(admin: Admin): Promise<void> {
        if (admin.role !== AdminRole.SUPER_ADMIN) throw new Error('Expected a super admin');
        const system = { id: 'system:admin:bootstrap', name: 'Sistema (admin:bootstrap)' };
        await historyActor.run(system, () => this.insertAdmin(admin, true));
    }

    public async register(admin: Admin): Promise<void> {
        await this.insertAdmin(admin, false);
    }

    private async insertAdmin(admin: Admin, bootstrap: boolean): Promise<void> {
        try {
            await auditedWrite(this.pool, 'admin', admin.id, 'create', async db => {
                if (bootstrap) {
                    // A migrated database has a stable row to lock even when administrators is empty.
                    const [migrations] = await db.query<RowDataPacket[]>(
                        'SELECT name FROM SequelizeMeta ORDER BY name LIMIT 1 FOR UPDATE');
                    if (!migrations.length) throw new AdminActionError(409, 'MIGRATIONS_REQUIRED', 'Run migrations first');
                    await this.assertBootstrapAvailable(db);
                }
                await db.query(
                    'INSERT INTO administrators (id, name, email, hashPassword, role, active, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [admin.id, admin.name, admin.email, admin.password, admin.role, admin.active, adminRegistrationDate(admin.createdAt)]
                );
            });
        } catch (error) {
            throw adminWriteError(error);
        }
    }

    async searchByEmail(email: string): Promise<Admin | null> {
        try {
            const [admin]: any = await this.pool.query(
                'SELECT id, name, email, hashPassword AS password, role, active, mustResetPassword, anonymizedAt, createdAt, profile_picture FROM administrators WHERE email = ?',
                [email]
            );
            if (admin.length == 0) {
                return null;
            }
            return admin[0];
        } catch (error: any) {
            throw new Error('Error searching admin by email: ' + error.message);
        }
    }

    async searchById(id: string): Promise<Admin | null> {
        try {
            const [admins]: any = await this.pool.query(
                'SELECT id, name, email, hashPassword AS password, role, active, mustResetPassword, anonymizedAt, createdAt, profile_picture FROM administrators WHERE id = ?',
                [id]
            );
            return admins.length === 0 ? null : admins[0];
        } catch (error: any) {
            throw new Error('Error searching admin by id: ' + error.message);
        }
    }

    async searchPublicById(id: string): Promise<AdminSearchByIdDTO | null> {
        try {
            const [admins]: any = await this.pool.query(
                'SELECT id, name, email, role, active, mustResetPassword, anonymizedAt, createdAt, profile_picture FROM administrators WHERE id = ?',
                [id]
            );
            return admins.length === 0 ? null : admins[0];
        } catch (error: any) {
            throw new Error('Error searching admin by id: ' + error.message);
        }
    }

    async countAdministrators(): Promise<{ total: number; active: number }> {
        const [[counts]] = await this.pool.query<RowDataPacket[]>(
            `SELECT COUNT(*) AS total,
                COUNT(CASE WHEN active AND NOT mustResetPassword AND anonymizedAt IS NULL THEN 1 END) AS active
             FROM administrators`,
        );
        return { total: Number(counts.total), active: Number(counts.active) };
    }

    async searchAll(): Promise<AdminSearchDTO[] | null> {
        try {
            const [admins]: any = await this.pool.query(
                "SELECT id, name, email, role, active, mustResetPassword, anonymizedAt, profile_picture, DATE_FORMAT(createdAt, '%Y-%m-%d') AS createdAt FROM administrators ORDER BY createdAt DESC"
            );
            return admins.length === 0 ? [] : admins;
        } catch (error: any) {
            throw new Error('Error searching admins: ' + error.message);
        }
    }

    async reactivate(id: string, actorId: string): Promise<void> {
        return this.update(id, { active: true }, actorId, true);
    }

    async update(id: string, data: AdminUpdateData, actorId: string, requireInactive = false): Promise<void> {
        const fields: string[] = [];
        const values: (string | boolean | null)[] = [];

        if (data.name !== undefined) {
            fields.push('name = ?');
            values.push(data.name);
        }
        if (data.email !== undefined) {
            fields.push('email = ?');
            values.push(data.email);
        }
        if (data.password !== undefined) {
            fields.push('hashPassword = ?');
            values.push(data.password);
        }
        if (data.role !== undefined) {
            fields.push('role = ?');
            values.push(data.role);
        }
        if (data.active !== undefined) {
            fields.push('active = ?');
            values.push(data.active);
        }
        if (data.profile_picture !== undefined) {
            fields.push('profile_picture = ?');
            values.push(data.profile_picture);
        }

        if (fields.length === 0) {
            return;
        }

        const db = await this.pool.getConnection();
        try {
            await db.beginTransaction();
            const [admins] = await db.execute<RowDataPacket[]>(lockAdministrators);
            const actor = admins.find(admin => admin.id === actorId);
            const target = admins.find(admin => admin.id === id);
            const isSelf = actorId === id;
            const isSuper = actor?.role === 'SUPER_ADMIN';
            const allowedFields = isSuper
                ? ['name', 'email', 'role', 'active', 'profile_picture', ...(isSelf ? ['password'] : [])]
                : ['name', 'password', 'profile_picture'];
            if (!hasPanelAccess(actor) || (!isSelf && !isSuper) ||
                Object.keys(data).some(field => !allowedFields.includes(field))) {
                throw new AdminActionError(403, 'ADMIN_UPDATE_FORBIDDEN', 'You cannot update this administrator');
            }
            if (!target) throw new AdminActionError(404, 'ADMIN_NOT_FOUND', 'Admin not found');
            if (target.anonymizedAt) {
                throw new AdminActionError(409, 'ADMIN_ANONYMIZED', 'An anonymized account cannot be recovered or edited');
            }
            if (requireInactive && target.active) {
                throw new AdminActionError(409, 'ADMIN_ALREADY_ACTIVE', 'Administrator is already active');
            }
            if (isSelf && data.active === false) {
                throw new AdminActionError(403, 'ADMIN_SELF_DEACTIVATION_FORBIDDEN', 'You cannot deactivate your own account');
            }
            const isPeerStatusChange = isSuper && typeof data.active === 'boolean' && Object.keys(data).length === 1;
            if (!isSelf && target.role === 'SUPER_ADMIN' && !isPeerStatusChange) {
                throw new AdminActionError(403, 'SUPER_ADMIN_UPDATE_FORBIDDEN', 'Only the status of another SUPER_ADMIN may be changed');
            }
            const removesSuperAdmin = target.role === 'SUPER_ADMIN' && hasPanelAccess(target) &&
                ((data.role !== undefined && data.role !== 'SUPER_ADMIN') || data.active === false);
            if (removesSuperAdmin && !admins.some(admin =>
                admin.id !== id && admin.role === 'SUPER_ADMIN' && hasPanelAccess(admin))) {
                throw new AdminActionError(409, 'LAST_SUPER_ADMIN', 'Another super admin must have access to the panel');
            }
            const revokeSessions = (data.role !== undefined && data.role !== target.role) ||
                (data.active !== undefined && data.active !== Boolean(target.active)) || data.password !== undefined;
            const isReactivation = data.active === true && !target.active;
            if (isReactivation) {
                // Shared with PATCH /:id so legacy clients cannot bypass mandatory recovery.
                fields.push('deactivatedAt = NULL', 'mustResetPassword = 1', 'reactivatedBy = ?', 'reactivatedAt = CURRENT_TIMESTAMP(3)');
                values.push(actorId);
            } else if (data.active === false && target.active) {
                fields.push('deactivatedAt = CURRENT_TIMESTAMP(3)');
            }
            const before = await historySnapshot(db, 'admin', id);
            await db.execute(
                `UPDATE administrators SET ${fields.join(', ')} WHERE id = ?`,
                [...values, id]
            );
            if (revokeSessions) {
                await db.execute('DELETE FROM refresh_tokens WHERE adminId = ?', [id]);
            }
            if (data.active === false || isReactivation) {
                await db.execute('DELETE FROM password_reset_tokens WHERE adminId = ?', [id]);
            }
            await recordAdminAction(db, 'admin', id, 'update', before,
                await historySnapshot(db, 'admin', id), data.password !== undefined);
            await db.commit();
        } catch (error) {
            await db.rollback();
            throw adminWriteError(error);
        } finally {
            db.release();
        }
    }

}
