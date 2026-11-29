export function startPeriodicTask(task: () => Promise<unknown>, intervalMs: number, errorMessage: string): () => void {
    let running = false;
    const run = async () => {
        if (running) return;
        running = true;
        try {
            await task();
        } catch (error) {
            console.error(errorMessage, error);
        } finally {
            running = false;
        }
    };

    void run();
    const timer = setInterval(() => void run(), intervalMs);
    timer.unref();
    return () => clearInterval(timer);
}
