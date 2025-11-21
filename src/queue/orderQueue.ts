import { Queue } from 'bullmq';
import { connection } from '../utils/redis';

export const ORDER_QUEUE_NAME = 'order-queue';

export const orderQueue = new Queue(ORDER_QUEUE_NAME, {
    connection,
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 1000,
        },
        removeOnComplete: true,
        removeOnFail: false,
    },
});
