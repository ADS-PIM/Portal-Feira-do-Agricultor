import { connection } from '../util/connection';
import { BusinessInfo } from '../model/businessInfo';
import { auditedWrite } from './adminHistory.dao';

// Store and read this audit timestamp in UTC, independently of the server/driver timezone.
const timestampForStorage = (date: Date) => date.toISOString().slice(0, 23).replace('T', ' ');
const businessInfoColumns = "id, instagramAccount, whatsappNumber, businessEmail, businessHours, description, DATE_FORMAT(updatedAt, '%Y-%m-%dT%H:%i:%s.%fZ') AS updatedAt";

export type BusinessInfoUpdateData = {
    instagramAccount?: string | null;
    whatsappNumber?: string | null;
    businessEmail?: string | null;
    businessHours?: string;
    description?: string | null;
};

export class BusinessInfoDAO {
    public async register(businessInfo: BusinessInfo): Promise<void> {
        try {
            await auditedWrite(connection, 'business', businessInfo.id, 'create', db => db.query('INSERT INTO businessInfo (id, instagramAccount, whatsappNumber, businessEmail, businessHours, description, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)', [
                businessInfo.id,
                businessInfo.instagramAccount,
                businessInfo.whatsappNumber,
                businessInfo.businessEmail,
                businessInfo.businessHours,
                businessInfo.description,
                timestampForStorage(businessInfo.updatedAt)
            ]));
        } catch (error: any) {
            throw new Error('Error registering business info: ' + error.message)
        }
    }

    public async searchById(id: string): Promise<BusinessInfo | null> {
        try {
            const [rows]: any = await connection.query(`SELECT ${businessInfoColumns} FROM businessInfo where id = ?`, [id])
            if (!rows || rows.length === 0) {
                return null;
            }
            return BusinessInfo.reconstruct({ ...rows[0], updatedAt: new Date(rows[0].updatedAt) });
        } catch (error: any) {
            throw new Error('Error searching business info by id: ' + error.message)
        }
    }

    public async searchFirst(): Promise<BusinessInfo | null> {
        try {
            const [businessInfo]: any = await connection.query(
                `SELECT ${businessInfoColumns} FROM businessInfo LIMIT 1`
            );
            
            if (!businessInfo || businessInfo.length === 0) {
                return null;
            }

            return { ...businessInfo[0], updatedAt: new Date(businessInfo[0].updatedAt) };
        } catch (error: any) {
            throw new Error('Error searching business info: ' + error.message);
        }
    }


    public async update(id: string, data: BusinessInfoUpdateData): Promise<void> {
        const fields: string[] = []
        const values: any[] = []

        if (data.instagramAccount !== undefined) {
            fields.push('instagramAccount = ?'); values.push(data.instagramAccount)
        };

        if (data.whatsappNumber !== undefined) {
            fields.push('whatsappNumber = ?'); values.push(data.whatsappNumber)
        };

        if (data.businessEmail !== undefined) {
            fields.push('businessEmail = ?'); values.push(data.businessEmail)
        };

        if (data.businessHours !== undefined) {
            fields.push('businessHours = ?'); values.push(data.businessHours)
        };

        if (data.description !== undefined) {
            fields.push('description = ?'); values.push(data.description)
        };

        if (fields.length === 0) {
            return;
        }

        fields.push('updatedAt = ?');
        values.push(timestampForStorage(new Date()));

        try {
            await auditedWrite(connection, 'business', id, 'update', db =>
                db.query(`UPDATE businessInfo SET ${fields.join(', ')} WHERE id = ?`, [...values, id]));
        } catch (error: any) {
            throw new Error('Error updating business info : ' + error.message)
        }
    }


    public async delete(id: string): Promise<void> {
        try {
            await auditedWrite(connection, 'business', id, 'delete', db => db.query('DELETE FROM businessInfo WHERE id = ?', [id]));
        } catch (error: any) {
            throw new Error('Error deleting business info: ' + error.message);
        }
    }
}
