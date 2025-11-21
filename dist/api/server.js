"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildServer = void 0;
const fastify_1 = __importDefault(require("fastify"));
const websocket_1 = __importDefault(require("@fastify/websocket"));
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
const orderQueue_1 = require("../queue/orderQueue");
const worker_1 = require("../queue/worker");
const websocket_2 = require("../ws/websocket");
const prisma = new client_1.PrismaClient();
// Input Validation Schema
const OrderSchema = zod_1.z.object({
    inputToken: zod_1.z.string(),
    outputToken: zod_1.z.string(),
    amount: zod_1.z.number().positive(),
});
const buildServer = async () => {
    const server = (0, fastify_1.default)({ logger: true });
    const prisma = new client_1.PrismaClient();
    await server.register(websocket_1.default);
    const wsService = new websocket_2.WebSocketService(server);
    // Start Worker
    (0, worker_1.setupWorker)(wsService);
    server.register(async function (fastify) {
        fastify.get('/ws', { websocket: true }, (connection, req) => {
            wsService.handleConnection(connection, req);
        });
        fastify.post('/api/orders/execute', async (request, reply) => {
            try {
                const body = OrderSchema.parse(request.body);
                const order = await prisma.userOrder.create({
                    data: {
                        side: 'buy', // Defaulting to buy for now as per spec didn't specify side in input
                        inputToken: body.inputToken,
                        outputToken: body.outputToken,
                        amount: body.amount,
                        status: 'pending'
                    }
                });
                await orderQueue_1.orderQueue.add('execute-order', {
                    orderId: order.id,
                    ...body
                });
                return { orderId: order.id, message: `Order queued. Connect to ws://localhost:3000/api/orders/ws/${order.id} for updates.` };
            }
            catch (error) {
                if (error instanceof zod_1.z.ZodError) {
                    reply.status(400).send({ error: 'Validation Error', details: error.errors });
                }
                else {
                    reply.status(500).send({ error: 'Internal Server Error' });
                }
            }
        });
    });
    // WebSocket specific route for order updates
    server.register(async function (fastify) {
        fastify.get('/api/orders/ws/:orderId', { websocket: true }, async (connection, req) => {
            const { orderId } = req.params;
            if (orderId) {
                wsService.registerConnection(orderId, connection);
                // Send current order status immediately upon connection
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
                }
                catch (error) {
                    console.error('Error fetching order status:', error);
                }
            }
        });
    });
    return server;
};
exports.buildServer = buildServer;
const start = async () => {
    try {
        const server = await (0, exports.buildServer)();
        await server.listen({ port: 3000, host: '0.0.0.0' });
    }
    catch (err) {
        console.error(err);
        process.exit(1);
    }
};
if (require.main === module) {
    start();
}
