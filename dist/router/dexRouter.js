"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DexRouter = void 0;
const sleep_1 = require("../utils/sleep");
class DexRouter {
    async getQuote(inputToken, outputToken, amount) {
        // Simulate 2-3 second delay
        const delay = Math.floor(Math.random() * 1000) + 2000;
        await (0, sleep_1.sleep)(delay);
        // Base price simulation (randomized around 100 for simplicity, or based on amount)
        // Let's assume 1 inputToken = 100 outputToken roughly
        const basePrice = 100;
        const raydiumPrice = basePrice * (1 + (Math.random() * 0.05 - 0.025)); // +/- 2.5%
        const meteoraPrice = basePrice * (1 + (Math.random() * 0.05 - 0.025)); // +/- 2.5%
        const raydiumQuote = {
            dex: 'Raydium',
            price: raydiumPrice,
            amountOut: amount * raydiumPrice
        };
        const meteoraQuote = {
            dex: 'Meteora',
            price: meteoraPrice,
            amountOut: amount * meteoraPrice
        };
        const allQuotes = [raydiumQuote, meteoraQuote];
        const bestQuote = allQuotes.reduce((prev, current) => (prev.amountOut > current.amountOut ? prev : current));
        console.log(`[Router] Routing ${amount} ${inputToken} -> ${outputToken}`);
        console.log(`[Router] Raydium: ${raydiumQuote.amountOut.toFixed(4)}`);
        console.log(`[Router] Meteora: ${meteoraQuote.amountOut.toFixed(4)}`);
        console.log(`[Router] Winner: ${bestQuote.dex}`);
        // Simulate transaction build + confirmation
        const txHash = `MOCK_TX_${Math.random().toString(36).substring(7).toUpperCase()}`;
        return {
            bestQuote,
            allQuotes,
            txHash
        };
    }
}
exports.DexRouter = DexRouter;
