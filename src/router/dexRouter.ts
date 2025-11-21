import { sleep } from '../utils/sleep';

export interface Quote {
    dex: 'Raydium' | 'Meteora';
    price: number;
    amountOut: number;
}

export interface RoutingResult {
    bestQuote: Quote;
    allQuotes: Quote[];
    txHash: string;
}

export class DexRouter {
    async getQuote(inputToken: string, outputToken: string, amount: number): Promise<RoutingResult> {
        const delay = Math.floor(Math.random() * 1000) + 2000;
        await sleep(delay);

        const basePrice = 100;

        const raydiumPrice = basePrice * (1 + (Math.random() * 0.05 - 0.025));
        const meteoraPrice = basePrice * (1 + (Math.random() * 0.05 - 0.025));

        const raydiumQuote: Quote = {
            dex: 'Raydium',
            price: raydiumPrice,
            amountOut: amount * raydiumPrice
        };

        const meteoraQuote: Quote = {
            dex: 'Meteora',
            price: meteoraPrice,
            amountOut: amount * meteoraPrice
        };

        const allQuotes = [raydiumQuote, meteoraQuote];
        const bestQuote = allQuotes.reduce((prev, current) => (prev.amountOut > current.amountOut ? prev : current));


        const txHash = `MOCK_TX_${Math.random().toString(36).substring(7).toUpperCase()}`;

        return {
            bestQuote,
            allQuotes,
            txHash
        };
    }
}
