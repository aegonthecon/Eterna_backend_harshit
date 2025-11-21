"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupWorker = exports.processOrderJob = void 0;
const bullmq_1 = require("bullmq");
const orderQueue_1 = require("../queue/orderQueue");
const redis_1 = require("../utils/redis");
const dexRouter_1 = require("../router/dexRouter");
const client_1 = require("@prisma/client");
const processOrderJob = async (job, wsService, prisma, router) => {
    const { orderId, inputToken, outputToken, amount } = job.data;
    try {
        // Give user time to connect to WebSocket (5 seconds)
        await sleep(5000);
        // 1. Update status to ROUTING
        await updateStatus(orderId, 'routing', wsService, prisma);
        // 2. Get Quote
        const result = await router.getQuote(inputToken, outputToken, amount);
        await prisma.executionLog.create({
            data: {
                orderId,
                log: `Routing completed. Winner: ${result.bestQuote.dex}, Price: ${result.bestQuote.price}`
            }
        });
        // 3. Update status to BUILDING
        await updateStatus(orderId, 'building', wsService, prisma);
        await sleep(500); // Simulate building time
        // 4. Update status to SUBMITTED
        await updateStatus(orderId, 'submitted', wsService, prisma);
        await prisma.userOrder.update({
            where: { id: orderId },
            data: { txHash: result.txHash }
        });
        await sleep(1000); // Simulate submission time
        // 5. Update status to CONFIRMED
        await updateStatus(orderId, 'confirmed', wsService, prisma);
        await prisma.executionLog.create({
            data: {
                orderId,
                log: `Order confirmed. TxHash: ${result.txHash}`
            }
        });
        return result;
    }
    catch (error) {
        console.error(`Order ${orderId} failed:`, error);
        await updateStatus(orderId, 'failed', wsService, prisma, error.message);
        throw error; // Trigger BullMQ retry
    }
};
exports.processOrderJob = processOrderJob;
const setupWorker = (wsService) => {
    const prisma = new client_1.PrismaClient();
    const router = new dexRouter_1.DexRouter();
    const worker = new bullmq_1.Worker(orderQueue_1.ORDER_QUEUE_NAME, (job) => (0, exports.processOrderJob)(job, wsService, prisma, router), {
        connection: redis_1.connection,
        concurrency: 10,
        limiter: {
            max: 100,
            duration: 60000 // 1 minute
        }
    });
    worker.on('failed', async (job, err) => {
        if (job && job.attemptsMade >= job.opts.attempts) {
            await updateStatus(job.data.orderId, 'failed', wsService, prisma, 'Max retries reached');
        }
    });
    return worker;
};
exports.setupWorker = setupWorker;
async function updateStatus(orderId, status, wsService, prisma, errorReason) {
    await prisma.userOrder.update({
        where: { id: orderId },
        data: { status, errorReason }
    });
    // Define status descriptions
    const statusDescriptions = {
        'pending': 'order received, waiting in queue',
        'routing': 'getting quotes from Raydium & Meteora',
        'building': 'constructing the transaction, handling slippage & wrapped SOL',
        'submitted': 'transaction sent to network, returns a txHash',
        'confirmed': 'execution successful with final price/output',
        'failed': errorReason || 'execution failed'
    };
    wsService.broadcastToOrder(orderId, {
        orderId,
        status,
        details: statusDescriptions[status] || `Order is now ${status}`,
        timestamp: new Date().toISOString()
    });
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
