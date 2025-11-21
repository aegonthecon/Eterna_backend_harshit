import { DexRouter } from '../router/dexRouter';

describe('DexRouter', () => {
    let router: DexRouter;

    beforeEach(() => {
        router = new DexRouter();
    });

    it('should return a valid quote', async () => {
        const result = await router.getQuote('SOL', 'USDC', 1);
        expect(result).toBeDefined();
        expect(result.bestQuote).toBeDefined();
        expect(result.txHash).toContain('MOCK_TX_');
    });

    it('should select the best price', async () => {
        const result = await router.getQuote('SOL', 'USDC', 1);
        const bestPrice = result.bestQuote.amountOut;

        result.allQuotes.forEach(quote => {
            expect(bestPrice).toBeGreaterThanOrEqual(quote.amountOut);
        });
    });

    it('should have quotes from both Raydium and Meteora', async () => {
        const result = await router.getQuote('SOL', 'USDC', 1);
        const dexes = result.allQuotes.map(q => q.dex);
        expect(dexes).toContain('Raydium');
        expect(dexes).toContain('Meteora');
    });
});
