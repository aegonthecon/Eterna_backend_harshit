import { FastifyInstance } from 'fastify';
import { WebSocket } from 'ws';

interface OrderStatusUpdate {
    orderId: string;
    status: string;
    details?: string;
    timestamp?: string;
    txHash?: string | null;
    errorReason?: string;
}

export class WebSocketService {
    private connections: Map<string, WebSocket> = new Map();

    constructor(private server: FastifyInstance) { }

    public handleConnection(connection: WebSocket, req: any) {


        connection.on('message', (message) => {
        });

        connection.on('close', () => {
        });
    }

    public registerConnection(orderId: string, connection: WebSocket) {
        this.connections.set(orderId, connection);

        connection.on('close', () => {
            this.connections.delete(orderId);
        });
    }

    public broadcastToOrder(orderId: string, update: OrderStatusUpdate) {
        const connection = this.connections.get(orderId);
        if (connection && connection.readyState === WebSocket.OPEN) {
            connection.send(JSON.stringify(update));
        }
    }
}
