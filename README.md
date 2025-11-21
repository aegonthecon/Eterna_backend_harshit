# Solana DEX Engine

Backend system for a Solana DEX routing and order execution engine.

## Tech Stack
- Node.js + TypeScript
- Fastify (HTTP + WebSocket)
- BullMQ + Redis (Queue)
- PostgreSQL + Prisma (DB)
- Jest (Testing)

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start infrastructure (Postgres + Redis):
   ```bash
   docker-compose up -d
   ```

3. Setup Database:
   ```bash
   npx prisma migrate dev --name init
   ```

4. Run Server:
   ```bash
   npm run dev
   ```

## Architecture
- **API**: Fastify server handling HTTP requests.
- **WebSocket**: Streams order status updates.
- **Queue**: BullMQ handles order processing with concurrency limits.
- **Router**: Mock DEX router simulating Raydium/Meteora quotes.

## Design Decisions
- **Market Order**: Chosen for simplicity and speed in execution. Limit orders would require an order book which adds significant complexity.
- **WebSocket**: Used for real-time updates as order execution is asynchronous and multi-step.

## Extensions
- **Limit Orders**: Add a database table for order book and a matching engine.
- **Sniper Orders**: Add a trigger condition (e.g., target price/time) before adding to the execution queue.
