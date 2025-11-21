"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebSocketService = void 0;
const ws_1 = require("ws");
class WebSocketService {
    constructor(server) {
        this.server = server;
        this.connections = new Map();
    }
    handleConnection(connection, req) {
        // In a real app, we might authenticate here or wait for a subscription message
        // For this spec, the connection is upgraded from the POST request, so we might need to handle it differently
        // or we just store the connection if we can map it to the orderId.
        // However, the requirement says "Upgrades SAME HTTP connection to WebSocket".
        // Fastify websocket allows handling this.
        connection.on('message', (message) => {
            // Handle incoming messages if needed
        });
        connection.on('close', () => {
            // Cleanup
        });
    }
    registerConnection(orderId, connection) {
        this.connections.set(orderId, connection);
        connection.on('close', () => {
            this.connections.delete(orderId);
        });
    }
    broadcastToOrder(orderId, update) {
        const connection = this.connections.get(orderId);
        if (connection && connection.readyState === ws_1.WebSocket.OPEN) {
            connection.send(JSON.stringify(update));
        }
    }
}
exports.WebSocketService = WebSocketService;
