import { buildServer } from '../api/server';
import { orderQueue } from '../queue/orderQueue';
import { PrismaClient } from '@prisma/client';

// Mock Redis connection to prevent open handles
jest.mock('../utils/redis', () => ({
    connection: {
        quit: jest.fn(),
        duplicate: jest.fn(() => ({
            on: jest.fn(),
            connect: jest.fn()
        }))
    }
}));

// Mock dependencies
jest.mock('../queue/orderQueue', () => ({
    orderQueue: { add: jest.fn() }
}));

// Mock Prisma
jest.mock('@prisma/client', () => {
    return {
        PrismaClient: jest.fn().mockImplementation(() => ({
            userOrder: { create: jest.fn() }
        }))
    };
});

// Mock WebSocketService to avoid actual WS server start issues during test if any
jest.mock('../ws/websocket', () => {
    return {
        WebSocketService: jest.fn().mockImplementation(() => ({
            handleConnection: jest.fn(),
            registerConnection: jest.fn(),
            broadcastToOrder: jest.fn()
        }))
    };
});

// Mock Worker setup to avoid starting BullMQ worker
jest.mock('../queue/worker', () => ({
    setupWorker: jest.fn()
}));

describe('API Server', () => {
    let app: any;

    let mockPrismaCreate: jest.Mock;

    beforeAll(async () => {
        const { PrismaClient } = require('@prisma/client');
        mockPrismaCreate = jest.fn().mockResolvedValue({ id: 'test-id', status: 'pending' });
        PrismaClient.mockImplementation(() => ({
            userOrder: { create: mockPrismaCreate }
        }));

        app = await buildServer();
    });

    afterAll(async () => {
        await app.close();
    });

    it('should validate order input and return 400 for invalid data', async () => {
        const response = await app.inject({
            method: 'POST',
            url: '/api/orders/execute',
            payload: {
                inputToken: 'SOL',
                outputToken: 'USDC',
                amount: -1 // Invalid
            }
        });

        expect(response.statusCode).toBe(400);
        const body = JSON.parse(response.payload);
        expect(body.error).toBe('Validation Error');
    });

    it('should accept valid order, create DB entry, and add to queue', async () => {
        const payload = {
            inputToken: 'SOL',
            outputToken: 'USDC',
            amount: 1.5
        };

        const response = await app.inject({
            method: 'POST',
            url: '/api/orders/execute',
            payload
        });

        expect(response.statusCode).toBe(200);
        const body = JSON.parse(response.payload);
        expect(body.orderId).toBe('test-id');
        expect(body.message).toContain('Order queued');

        // Verify Prisma call
        expect(mockPrismaCreate).toHaveBeenCalledWith({
            data: {
                side: 'buy',
                inputToken: payload.inputToken,
                outputToken: payload.outputToken,
                amount: payload.amount,
                status: 'pending'
            }
        });

        // Verify Queue add
        expect(orderQueue.add).toHaveBeenCalledWith('execute-order', {
            orderId: 'test-id',
            ...payload
        });
    });
});
