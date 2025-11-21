"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.orderQueue = exports.ORDER_QUEUE_NAME = void 0;
const bullmq_1 = require("bullmq");
const redis_1 = require("../utils/redis");
exports.ORDER_QUEUE_NAME = 'order-queue';
exports.orderQueue = new bullmq_1.Queue(exports.ORDER_QUEUE_NAME, {
    connection: redis_1.connection,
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
