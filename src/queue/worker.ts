import { Worker, Job } from 'bullmq';
import { ORDER_QUEUE_NAME } from '../queue/orderQueue';
import { connection } from '../utils/redis';
import { DexRouter } from '../router/dexRouter';
import { PrismaClient } from '@prisma/client';
import { WebSocketService } from '../ws/websocket';



export interface OrderJobData {
    orderId: string;
    inputToken: string;
    outputToken: string;
    amount: number;
}

export const processOrderJob = async (job: Job<OrderJobData>, wsService: WebSocketService, prisma: PrismaClient, router: DexRouter) => {
    const { orderId, inputToken, outputToken, amount } = job.data;

    try {
        await updateStatus(orderId, 'pending', wsService, prisma);

        await sleep(2000);

        await updateStatus(orderId, 'routing', wsService, prisma);

        const result = await router.getQuote(inputToken, outputToken, amount);

        await prisma.executionLog.create({
            data: {
                orderId,
                log: `Routing completed. Winner: ${result.bestQuote.dex}, Price: ${result.bestQuote.price}`
            }
        });

        await updateStatus(orderId, 'building', wsService, prisma);
        await sleep(500);


        await prisma.userOrder.update({
            where: { id: orderId },
            data: { txHash: result.txHash }
        });
        await updateStatus(orderId, 'submitted', wsService, prisma, undefined, result.txHash);

        await sleep(1000);

        await updateStatus(orderId, 'confirmed', wsService, prisma, undefined, result.txHash);

        await prisma.executionLog.create({
            data: {
                orderId,
                log: `Order confirmed. TxHash: ${result.txHash}`
            }
        });

        return result;

    } catch (error: any) {
        console.error(`Order ${orderId} failed:`, error);
        await updateStatus(orderId, 'failed', wsService, prisma, error.message);
        throw error;
    }
};

export const setupWorker = (wsService: WebSocketService) => {
    const prisma = new PrismaClient();
    const router = new DexRouter();

    const worker = new Worker<OrderJobData>(
        ORDER_QUEUE_NAME,
        (job) => processOrderJob(job, wsService, prisma, router),
        {
            connection,
            concurrency: 10,
            limiter: {
                max: 100,
                duration: 60000
            }
        }
    );

    worker.on('failed', async (job, err) => {
        if (job && job.attemptsMade >= job.opts.attempts!) {
            await updateStatus(job.data.orderId, 'failed', wsService, prisma, 'Max retries reached');
        }
    });

    return worker;
};

async function updateStatus(orderId: string, status: string, wsService: WebSocketService, prisma: PrismaClient, errorReason?: string, txHash?: string) {
    await prisma.userOrder.update({
        where: { id: orderId },
        data: { status, errorReason }
    });


    const statusDescriptions: Record<string, string> = {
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
        timestamp: new Date().toISOString(),
        ...(txHash && { txHash })
    });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
