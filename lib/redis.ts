import { Redis } from '@upstash/redis'

export const redis = new Redis({
    url: process.env.UPSTASH_REDIS_URL!,
    token: process.env.UPSTASH_REDIS_TOKEN!,
})

// Atomic counter helpers for scan stats
export const scanStats = {
    async incrementCheckIn(eventId: string, stand: string = 'General') {
        const key = `event:${eventId}:stats`;
        await redis.hincrby(key, 'checkIns', 1);
        await redis.hincrby(key, `stand:${stand}:checkIns`, 1);
        await redis.expire(key, 86400 * 7); // 7 days TTL
    },

    async incrementCheckOut(eventId: string, stand: string = 'General') {
        const key = `event:${eventId}:stats`;
        await redis.hincrby(key, 'checkOuts', 1);
        await redis.hincrby(key, `stand:${stand}:checkOuts`, 1);
        await redis.expire(key, 86400 * 7);
    },

    async getStats(eventId: string) {
        const key = `event:${eventId}:stats`;
        const stats = await redis.hgetall(key);
        if (!stats || Object.keys(stats).length === 0) return null;

        const checkIns = parseInt(String(stats.checkIns || '0'));
        const checkOuts = parseInt(String(stats.checkOuts || '0'));

        // Parse stand breakdowns
        const standBreakdown: Record<string, { checkIns: number; checkOuts: number }> = {};
        for (const [k, v] of Object.entries(stats)) {
            if (k.startsWith('stand:')) {
                const parts = k.split(':');
                if (parts.length >= 3) {
                    const standName = parts.slice(1, -1).join(':');
                    const type = parts[parts.length - 1];
                    if (!standBreakdown[standName]) standBreakdown[standName] = { checkIns: 0, checkOuts: 0 };
                    standBreakdown[standName][type === 'checkIns' ? 'checkIns' : 'checkOuts'] = parseInt(v as string);
                }
            }
        }

        return { checkIns, checkOuts, inside: checkIns - checkOuts, standBreakdown };
    },

    async reset(eventId: string) {
        await redis.del(`event:${eventId}:stats`);
    }
};

// Batch publisher for Redis - accumulates messages and flushes periodically
interface BatchedMessage {
    channel: string;
    message: string;
}

class BatchPublisher {
    private buffer: BatchedMessage[] = [];
    private flushInterval: NodeJS.Timeout | null = null;
    private readonly maxBatchSize = 50;
    private readonly flushIntervalMs = 100; // flush every 100ms

    constructor() {
        if (typeof window === 'undefined') {
            this.startFlushTimer();
        }
    }

    private startFlushTimer() {
        this.flushInterval = setInterval(() => this.flush(), this.flushIntervalMs);
        // Don't prevent process exit
        this.flushInterval.unref?.();
    }

    async publish(channel: string, message: string) {
        this.buffer.push({ channel, message });
        if (this.buffer.length >= this.maxBatchSize) {
            await this.flush();
        }
    }

    async flush() {
        if (this.buffer.length === 0) return;

        const toFlush = this.buffer.splice(0, this.maxBatchSize);

        // Use pipeline for batch execution
        const pipeline = redis.pipeline();
        for (const { channel, message } of toFlush) {
            pipeline.publish(channel, message);
        }

        try {
            await pipeline.exec();
        } catch (err) {
            console.error('Batch publish failed:', err);
            // Re-add failed messages to buffer for retry (up to max size)
            this.buffer.unshift(...toFlush);
            if (this.buffer.length > this.maxBatchSize * 2) {
                this.buffer = this.buffer.slice(0, this.maxBatchSize * 2);
            }
        }
    }

    async shutdown() {
        if (this.flushInterval) {
            clearInterval(this.flushInterval);
            this.flushInterval = null;
        }
        await this.flush();
    }
}

// Singleton instance
export const batchPublisher = new BatchPublisher();