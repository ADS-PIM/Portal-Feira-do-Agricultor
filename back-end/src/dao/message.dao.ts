import { connection } from '../util/connection';
import { RowDataPacket } from 'mysql2';
import { auditedWrite } from './adminHistory.dao';
import { MessageSearchDTO } from '../dto/message.dto';
import { Message, MessageSubject, propsMessage } from '../model/message';

export class MessageDAO {
    public async create(message: Message): Promise<void> {
        try {
            await connection.query(
                'INSERT INTO message (id, name, email, phone, subject, message, submitDate, title) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    message.id,
                    message.name,
                    message.email,
                    message.phone || null,
                    message.subject.toLowerCase(),
                    message.message,
                    message.submitDate,
                    message.title
                ]
            );
        } catch (error: any) {
            throw new Error('Error creating message: ' + error.message);
        }
    }

    public async countMessages(): Promise<{ total: number; unread: number }> {
        const [[counts]] = await connection.query<RowDataPacket[]>(
            'SELECT COUNT(*) AS total, COUNT(CASE WHEN COALESCE(isRead, 0) = 0 THEN 1 END) AS unread FROM message',
        );
        return { total: Number(counts.total), unread: Number(counts.unread) };
    }

    public async search(): Promise<MessageSearchDTO[]> {
        try {
            const [rows] = await connection.query<(RowDataPacket & MessageSearchDTO)[]>(
                'SELECT id, title, subject, name, email, phone, message, submitDate, isRead FROM message ORDER BY submitDate DESC'
            );
            return rows.map((row) => Object.assign(new MessageSearchDTO(), {
                ...row,
                isRead: Boolean(row.isRead),
            }));
        } catch (error: any) {
            throw new Error('Error retrieving messages: ' + error.message);
        }
    }

    public async searchById(id: string): Promise<propsMessage | null> {
        try {
            const [rows] = await connection.query<(RowDataPacket & propsMessage)[]>(
                'SELECT id, name, email, phone, subject, message, submitDate, title FROM message WHERE id = ?',
                [id]
            );
            if (rows.length === 0) {
                return null;
            }

            return {
                ...rows[0],
                subject: rows[0].subject.toUpperCase() as MessageSubject
            };
        } catch (error: any) {
            throw new Error('Error retrieving message: ' + error.message);
        }
    }

    public async markAsRead(id: string): Promise<boolean> {
        try {
            return await auditedWrite(connection, 'message', id, 'update', async (db, before) => {
                if (!before) return false;
                if (!before.isRead) await db.execute('UPDATE message SET isRead = TRUE WHERE id = ?', [id]);
                return true;
            });
        } catch (error: any) {
            throw new Error('Error marking message as read: ' + error.message);
        }
    }

    public async delete(id: string): Promise<'deleted' | 'unread' | 'notFound'> {
        try {
            return await auditedWrite(connection, 'message', id, 'delete', async (db, before) => {
                if (!before) return 'notFound';
                if (!before.isRead) return 'unread';
                await db.execute('DELETE FROM message WHERE id = ?', [id]);
                return 'deleted';
            });
        } catch (error: any) {
            throw new Error('Error deleting message: ' + error.message);
        }
    }
}
