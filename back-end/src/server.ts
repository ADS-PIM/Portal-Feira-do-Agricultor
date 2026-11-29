import app from './app';
import { EventDAO } from './dao/event.dao';
import { startPeriodicTask } from './service/periodicTask';
import { deleteExpiredAdminHistory } from './dao/adminHistory.dao';

const port = process.env.PORT || 8080;

const server = app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});

// Vercel uses the scheduled HTTP route: its processes can be suspended at any time.
if (process.env.VERCEL !== '1') {
    const eventDAO = new EventDAO();
    server.once('close', startPeriodicTask(() => eventDAO.synchronizeStates(), 60_000, 'Error synchronizing event states:'));
    server.once('close', startPeriodicTask(deleteExpiredAdminHistory, 24 * 60 * 60_000, 'Error deleting expired admin history:'));
}
