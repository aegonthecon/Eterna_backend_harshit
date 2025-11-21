import { processOrderJob, OrderJobData } from '../queue/worker';
import { WebSocketService } from '../ws/websocket';
import { Job } from 'bullmq';
import { DexRouter } from '../router/dexRouter';

// Mock dependencies
jest.mock('../queue/orderQueue', () => ({
    ORDER_QUEUE_NAME: 'test-queue',
    connection: {}
}));

jest.mock('../ws/websocket');

// Mock Prisma
jest.mock('@prisma/client', () => {
    return {
        PrismaClient: jest.fn().mockImplementation(() => ({
            executionLog: { create: jest.fn() },
            userOrder: { update: jest.fn() }
        }))
    };
});

// Mock Redis connection
jest.mock('../utils/redis', () => ({
    connection: {
        quit: jest.fn(),
        duplicate: jest.fn(() => ({
            on: jest.fn(),
            connect: jest.fn()
        }))
    }
}));

// Mock DexRouter
jest.mock('../router/dexRouter', () => {
    return {
        DexRouter: jest.fn().mockImplementation(() => ({
            getQuote: jest.fn()
        }))
    };
});

describe('Order Worker Processor', () => {
    let mockWsService: jest.Mocked<WebSocketService>;
    let mockJob: Partial<Job<OrderJobData>>;
    let mockPrismaClient: any;
    let mockDexRouter: any;

    beforeEach(() => {
        jest.clearAllMocks();
        mockWsService = new WebSocketService({} as any) as any;
        mockWsService.broadcastToOrder = jest.fn();

        // Get the mock instances
        // Since processOrderJob instantiates them, we need to ensure we can spy on them.
        // The mock factory returns a new object each time.
        // We can spy on the methods of the object returned by the constructor.
        // But we can't easily access the *exact* object created inside the function unless we control the constructor return.

        // Better approach: Make the constructor return a singleton mock object for testing.
        const { PrismaClient } = require('@prisma/client');
        const { DexRouter } = require('../router/dexRouter');

        mockPrismaClient = {
            executionLog: { create: jest.fn() },
            userOrder: { update: jest.fn() }
        };
        PrismaClient.mockImplementation(() => mockPrismaClient);

        mockDexRouter = {
            getQuote: jest.fn()
        };
        DexRouter.mockImplementation(() => mockDexRouter);

        mockJob = {
            data: {
                orderId: 'test-order-id',
                inputToken: 'SOL',
                outputToken: 'USDC',
                amount: 1
            }
        };
    });

    it('should process a job successfully through all stages', async () => {
        // Setup Router Mock
        mockDexRouter.getQuote.mockResolvedValue({
            bestQuote: { dex: 'Meteora', price: 100, amountOut: 100 },
            allQuotes: [],
            txHash: 'mock-tx-hash'
        });

        await processOrderJob(mockJob as Job<OrderJobData>, mockWsService, mockPrismaClient, mockDexRouter);

        // Verify Status Updates
        expect(mockPrismaClient.userOrder.update).toHaveBeenCalledWith({ where: { id: 'test-order-id' }, data: { status: 'routing', errorReason: undefined } });
        expect(mockPrismaClient.userOrder.update).toHaveBeenCalledWith({ where: { id: 'test-order-id' }, data: { status: 'building', errorReason: undefined } });
        expect(mockPrismaClient.userOrder.update).toHaveBeenCalledWith({ where: { id: 'test-order-id' }, data: { status: 'submitted', errorReason: undefined } });
        expect(mockPrismaClient.userOrder.update).toHaveBeenCalledWith({ where: { id: 'test-order-id' }, data: { status: 'confirmed', errorReason: undefined } });

        // Verify WS Broadcasts
        expect(mockWsService.broadcastToOrder).toHaveBeenCalledTimes(4);
        expect(mockWsService.broadcastToOrder).toHaveBeenCalledWith('test-order-id', expect.objectContaining({ status: 'routing' }));
        expect(mockWsService.broadcastToOrder).toHaveBeenCalledWith('test-order-id', expect.objectContaining({ status: 'confirmed' }));

        // Verify Logs
        expect(mockPrismaClient.executionLog.create).toHaveBeenCalledTimes(2);
    });

    it('should handle errors and update status to failed', async () => {
        mockDexRouter.getQuote.mockRejectedValue(new Error('Router Error'));

        await expect(processOrderJob(mockJob as Job<OrderJobData>, mockWsService, mockPrismaClient, mockDexRouter)).rejects.toThrow('Router Error');

        expect(mockPrismaClient.userOrder.update).toHaveBeenCalledWith({
            where: { id: 'test-order-id' },
            data: { status: 'failed', errorReason: 'Router Error' }
        });

        expect(mockWsService.broadcastToOrder).toHaveBeenCalledWith('test-order-id', expect.objectContaining({ status: 'failed', errorReason: 'Router Error' }));
    });
});
