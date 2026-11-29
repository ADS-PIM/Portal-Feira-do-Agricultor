import { timingSafeEqual } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { EventDAO } from '../dao/event.dao';
import { deleteExpiredAdminHistory } from '../dao/adminHistory.dao';

const internalRoutes = Router();
const eventDAO = new EventDAO();

function requireCronSecret(missingSecretCode: string): RequestHandler {
    return (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        const secret = process.env.CRON_SECRET;
        if (!secret) return res.status(503).json({ code: missingSecretCode });

        const expected = Buffer.from(`Bearer ${secret}`);
        const received = Buffer.from(req.get('Authorization') ?? '');
        if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
            return res.status(401).json({ code: 'UNAUTHORIZED' });
        }
        next();
    };
}

internalRoutes.get('/event-status', requireCronSecret('EVENT_STATUS_SYNC_NOT_CONFIGURED'), async (_req, res) => {
    try {
        const updated = await eventDAO.synchronizeStates();
        return res.json({ updated });
    } catch (error) {
        console.error('Error synchronizing event states:', error);
        return res.status(500).json({ code: 'EVENT_STATUS_SYNC_FAILED' });
    }
});

internalRoutes.get('/admin-history-cleanup', requireCronSecret('ADMIN_HISTORY_CLEANUP_NOT_CONFIGURED'), async (_req, res) => {
    try {
        return res.json({ deleted: await deleteExpiredAdminHistory() });
    } catch (error) {
        console.error('Error deleting expired admin history:', error);
        return res.status(500).json({ code: 'ADMIN_HISTORY_CLEANUP_FAILED' });
    }
});

export default internalRoutes;
