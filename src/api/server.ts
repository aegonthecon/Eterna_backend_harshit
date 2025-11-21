import Fastify, { FastifyInstance } from 'fastify';
import websocket from '@fastify/websocket';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { orderQueue } from '../queue/orderQueue';
import { setupWorker } from '../queue/worker';
import { WebSocketService } from '../ws/websocket';
import { DexRouter } from '../router/dexRouter';

const prisma = new PrismaClient();


const OrderSchema = z.object({
    inputToken: z.string(),
    outputToken: z.string(),
    amount: z.number().positive(),
});

export const buildServer = async (): Promise<FastifyInstance> => {
    const server = Fastify({ logger: true });
    const prisma = new PrismaClient();

    await server.register(websocket);

    const wsService = new WebSocketService(server);

    setupWorker(wsService);

    server.register(async function (fastify) {
        fastify.get('/ws', { websocket: true }, (connection, req) => {
            wsService.handleConnection(connection, req);
        });

        fastify.post('/api/orders/execute', async (request, reply) => {
            try {
                const body = OrderSchema.parse(request.body);

                const order = await prisma.userOrder.create({
                    data: {
                        side: 'buy',
                        inputToken: body.inputToken,
                        outputToken: body.outputToken,
                        amount: body.amount,
                        status: 'pending'
                    }
                });

                await orderQueue.add('execute-order', {
                    orderId: order.id,
                    ...body
                });

                return { orderId: order.id, message: `Order queued. Connect to ws://localhost:3000/api/orders/ws/${order.id} for updates.` };

            } catch (error) {
                if (error instanceof z.ZodError) {
                    reply.status(400).send({ error: 'Validation Error', details: (error as any).errors });
                } else {
                    reply.status(500).send({ error: 'Internal Server Error' });
                }
            }
        });
    });


    server.register(async function (fastify) {
        fastify.get('/api/orders/ws/:orderId', { websocket: true }, async (connection, req: any) => {
            const { orderId } = req.params as { orderId: string };
            if (orderId) {
                wsService.registerConnection(orderId, connection);


                try {
                    const order = await prisma.userOrder.findUnique({
                        where: { id: orderId }
                    });

                    if (order) {
                        connection.send(JSON.stringify({
                            orderId: order.id,
                            status: order.status,
                            details: `Current status: ${order.status}`,
                            txHash: order.txHash
                        }));
                    }
                } catch (error) {
                    console.error('Error fetching order status:', error);
                }
            }
        });
    });

    return server;
};

const start = async () => {
    try {
        const server = await buildServer();
        await server.listen({ port: 3000, host: '0.0.0.0' });
        console.log('🚀 Server running on http://localhost:3000');
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
};

if (require.main === module) {
    start();
}

