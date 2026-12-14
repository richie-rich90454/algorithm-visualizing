/**
 * generalized-second-price-auction.test.ts - Independent allocation oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./generalized-second-price-auction";

interface AuctionInput {
    bidders?: string[];
    bids?: number[];
    values?: number[];
    clickRates?: number[];
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pseudo = mod.pseudocode ?? [];
    expect(pseudo.length).toBeGreaterThanOrEqual(5);
    expect(pseudo.length).toBeLessThanOrEqual(12);
    const used = new Set<number>();
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber ?? 0).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber ?? 0).toBeLessThan(pseudo.length);
        used.add(frame.codeLineNumber ?? 0);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        frame.entities.forEach((entity) => {
            expect(entity.metadata.row).toBeDefined();
            expect(entity.metadata.col).toBeDefined();
        });
    });
    expect([...used].sort((a, b) => a - b)).toEqual(pseudo.map((_, index) => index));
}

// Independent oracle: repeatedly extract the maximum with an explicit scan.
function oracle(input: AuctionInput): {
    assignment: number[];
    prices: number[];
    utilities: number[];
    revenue: number;
} {
    const bids = input.bids ?? [];
    const values = input.values ?? [];
    const rates = input.clickRates ?? [];
    const pool = bids.map((bid, index) => ({ bid, index }));
    const assignment: number[] = [];
    while (pool.length > 0 && assignment.length < Math.min(bids.length, rates.length)) {
        let best = 0;
        for (let i = 1; i < pool.length; i += 1) {
            const candidate = pool[i];
            const incumbent = pool[best];
            if (!candidate || !incumbent) continue;
            if (
                candidate.bid > incumbent.bid ||
                (candidate.bid === incumbent.bid && candidate.index < incumbent.index)
            )
                best = i;
        }
        const chosen = pool.splice(best, 1)[0];
        if (chosen) assignment.push(chosen.index);
    }
    const sortedBids = [...bids].sort((a, b) => b - a);
    const prices = assignment.map((_, slot) => sortedBids[slot + 1] ?? 0);
    const utilities = bids.map(() => 0);
    assignment.forEach((bidder, slot) => {
        utilities[bidder] = (rates[slot] ?? 0) * ((values[bidder] ?? 0) - (prices[slot] ?? 0));
    });
    const revenue = prices.reduce((sum, price, slot) => sum + price * (rates[slot] ?? 0), 0);
    return { assignment, prices, utilities, revenue };
}

describe("Generalized Second-Price Auction", () => {
    it("matches the scan-based oracle on the default input", () => {
        const input = mod.defaultInput as AuctionInput;
        const fs = frames(input);
        shapes(fs);
        const final = fs[fs.length - 1]?.meta;
        const expected = oracle(input);
        expect(final?.assignment).toEqual(expected.assignment);
        expect(final?.prices).toEqual(expected.prices);
        const gotUtilities = final?.utilities as number[];
        expected.utilities.forEach((utility, index) =>
            expect(gotUtilities[index]).toBeCloseTo(utility, 9),
        );
        expect(final?.revenue).toBeCloseTo(expected.revenue, 9);
        expect(final?.deviations).toBe(1);
    });

    it("assigns slots in nonincreasing bid order on random inputs", () => {
        let seed = 12345;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 30; trial += 1) {
            const n = 2 + Math.floor(random() * 5);
            const bids = Array.from({ length: n }, () => Math.floor(random() * 20));
            const values = bids.map((bid) => bid + Math.floor(random() * 6));
            const clickRates = Array.from({ length: n }, () => Number(random().toFixed(2)));
            const input = { bids, values, clickRates };
            const fs = frames(input);
            shapes(fs);
            const final = fs[fs.length - 1]?.meta;
            const assignment = final?.assignment as number[];
            for (let slot = 1; slot < assignment.length; slot += 1) {
                expect(bids[assignment[slot - 1] ?? 0]).toBeGreaterThanOrEqual(
                    bids[assignment[slot] ?? 0] ?? 0,
                );
            }
            const total = assignment.reduce(
                (sum, bidder, slot) => sum + (clickRates[slot] ?? 0) * (bids[bidder] ?? 0),
                0,
            );
            const alternative = [...bids]
                .sort((a, b) => b - a)
                .reduce((sum, bid, slot) => sum + bid * (clickRates[slot] ?? 0), 0);
            expect(total).toBeCloseTo(alternative, 9);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
