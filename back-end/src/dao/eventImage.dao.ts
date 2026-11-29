import { connection } from '../util/connection'
import { EventImageSearchByEventId } from '../dto/eventImage.dto'
import { EventImage } from '../model/eventImage'
import { auditedWrite } from './adminHistory.dao'
import type { RowDataPacket } from 'mysql2/promise'

export type EventImageUpdateData = {
    imageURL?: string;
    description?: string;
}

export class EventImageDAO {
    public async isImageReferenced(url: string): Promise<boolean> {
        const [rows]: any = await connection.query(
            `SELECT 1 FROM events WHERE bannerImage = ?
             UNION ALL SELECT 1 FROM images WHERE imageUrl = ? LIMIT 1`,
            [url, url],
        );
        return rows.length > 0;
    }

    public async create(eventImage: EventImage): Promise <void> {
        try{
            await auditedWrite(connection, 'image', eventImage.id, 'create', db => db.query(
                'INSERT INTO images (id, imageURL, description, eventId) VALUES (?, ?, ?, ?)',
                [eventImage.id, eventImage.imageURL, eventImage.description, eventImage.eventId]))
        } catch (error: any) {
            throw new Error('Error creating image: ' + error.message)
        }
    }

    public async searchById(id: string): Promise<{ id: string; imageURL: string; description: string; eventId: string } | null> {
        try {
            const [rows]: any = await connection.query('SELECT id, imageUrl AS imageURL, description, eventId FROM images WHERE id = ?', [id]);
            if (rows.length === 0) {
                return null;
            }

            return {
                id: rows[0].id,
                imageURL: rows[0].imageURL,
                description: rows[0].description,
                eventId: rows[0].eventId
            };
        } catch (error: any) {
            throw new Error('Error searching image by id: ' + error.message);
        }
    }

    public async update(id: string, data: EventImageUpdateData): Promise<void> {
        const fields: string[] = [];
        const values: string[] = [];

        if (data.imageURL !== undefined) {
            fields.push('imageUrl = ?');
            values.push(data.imageURL);
        }

        if (data.description !== undefined) {
            fields.push('description = ?');
            values.push(data.description);
        }

        if (fields.length === 0) {
            return;
        }

        try {
            await auditedWrite(connection, 'image', id, 'update', db =>
                db.query(`UPDATE images SET ${fields.join(', ')} WHERE id = ?`, [...values, id]));
        } catch (error: any) {
            throw new Error('Error updating image: ' + error.message);
        }
    }

    public async delete(id: string): Promise<void> {
        try {
            await auditedWrite(connection, 'image', id, 'delete', db => db.query('DELETE FROM images WHERE id = ?', [id]));
        } catch (error: any) {
            throw new Error('Error deleting image: ' + error.message);
        }
    }

    public async searchByEventId(eventId: string): Promise<EventImageSearchByEventId[] | null> {
        try {
            const [rows]: any = await connection.query(
                'SELECT id, imageUrl AS imageURL, description FROM images WHERE eventId = ?',
                [eventId]
            );
            return rows.length === 0 ? null : rows;
        } catch (error: any) {
            throw new Error('Error searching images by event id: ' + error.message);
        }
    }

    public async searchGalleryPage(eventId: string, offset: number, limit: number) {
        const galleryFilter = `eventId = ? AND TRIM(imageUrl) <> ''
            AND LOWER(TRIM(COALESCE(description, ''))) <> 'banner do evento'`;
        // The outer event row preserves the count even for an empty or out-of-range page.
        const [rows] = await connection.query<RowDataPacket[]>(`
            SELECT page.*, (SELECT COUNT(*) FROM images WHERE ${galleryFilter}) AS total
            FROM events
            LEFT JOIN (
                SELECT id, imageUrl AS imageURL, COALESCE(description, '') AS description
                FROM images WHERE ${galleryFilter} ORDER BY id LIMIT ? OFFSET ?
            ) AS page ON TRUE
            WHERE events.id = ? ORDER BY page.id
        `, [eventId, eventId, limit, offset, eventId]);
        if (!rows.length) return null;
        return {
            total: Number(rows[0].total),
            images: rows[0].id === null ? [] : rows.map(({ id, imageURL, description }) => ({ id, imageURL, description })),
        };
    }
}
