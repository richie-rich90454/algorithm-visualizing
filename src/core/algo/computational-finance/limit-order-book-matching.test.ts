/**
 * limit-order-book-matching.test.ts - Independent matching engine, quantity
 * conservation, uncrossed book, price-time priority, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./limit-order-book-matching";
import type { VisualFrame } from "@/types";

interface Order {
    side: "buy" | "sell";
    price: number;
    quantity: number;
}

interface Resting {
    side: "buy" | "sell";
    price: number;
    quantity: number;
    seq: number;
}

function framesOf(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function aggregate(resting: Resting[], descending: boolean, side: "buy" | "sell"): string[] {
    const totals = new Map<number, number>();
    for (const order of resting) {
        if (order.side !== side) continue;
        totals.set(order.price, (totals.get(order.price) ?? 0) + order.quantity);
    }
    return [...totals.entries()]
        .sort((a, b) => (descending ? b[0] - a[0] : a[0] - b[0]))
        .map(([price, quantity]) => `${price}x${quantity}`);
}

/** Independent engine: a flat resting list with a linear best-order scan. */
function oracle(orders: Order[]): { trades: string[]; asks: string[]; bids: string[] } {
    const resting: Resting[] = [];
    const trades: string[] = [];
    for (let seq = 0; seq < orders.length; seq += 1) {
        const order = orders[seq] as Order;
        let remaining = order.quantity;
        while (remaining > 0) {
            let bestAt = -1;
            for (let index = 0; index < resting.length; index += 1) {
                const candidate = resting[index] as Resting;
                if (candidate.side === order.side) continue;
                if (order.side === "buy" ? candidate.price > order.price : candidate.price < order.price) continue;
                if (bestAt < 0) {
                    bestAt = index;
                    continue;
                }
                const best = resting[bestAt] as Resting;
                const betterPrice = order.side === "buy" ? candidate.price < best.price : candidate.price > best.price;
                const earlierAtSamePrice = candidate.price === best.price && candidate.seq < best.seq;
                if (betterPrice || earlierAtSamePrice) bestAt = index;
            }
            if (bestAt < 0) break;
            const maker = resting[bestAt] as Resting;
            const fill = Math.min(remaining, maker.quantity);
            trades.push(`${order.side} ${fill}@${maker.price} (maker #${maker.seq})`);
            remaining -= fill;
            maker.quantity -= fill;
            if (maker.quantity === 0) resting.splice(bestAt, 1);
        }
        if (remaining > 0) resting.push({ side: order.side, price: order.price, quantity: remaining, seq });
    }
    return { trades, asks: aggregate(resting, false, "sell"), bids: aggregate(resting, true, "buy") };
}

function levelQuantity(levels: string[]): number {
    return levels.reduce((sum, entry) => sum + Number(entry.split("x")[1]), 0);
}

describe("Limit Order Book Matching", () => {
    const input = mod.defaultInput as { orders: Order[] };

    it("matches an independent engine for trades, asks, and bids", () => {
        const expected = oracle(input.orders);
        const last = framesOf(input).at(-1)!;
        expect(last.meta["trades"]).toEqual(expected.trades);
        expect(last.meta["asks"]).toEqual(expected.asks);
        expect(last.meta["bids"]).toEqual(expected.bids);
    });

    it("conserves quantity: every order unit is traded twice or rests", () => {
        const last = framesOf(input).at(-1)!;
        const total = input.orders.reduce((sum, order) => sum + order.quantity, 0);
        const traded = Number(last.meta["tradedQuantity"]);
        const resting = levelQuantity(last.meta["asks"] as string[]) + levelQuantity(last.meta["bids"] as string[]);
        expect(2 * traded + resting).toBe(total);
    });

    it("leaves the book uncrossed at the end", () => {
        const last = framesOf(input).at(-1)!;
        const bid = last.meta["finalBestBid"];
        const ask = last.meta["finalBestAsk"];
        if (typeof bid === "number" && typeof ask === "number") expect(bid).toBeLessThan(ask);
    });

    it("serves the earliest order at equal prices first", () => {
        const orders: Order[] = [
            { side: "sell", price: 100, quantity: 2 },
            { side: "sell", price: 100, quantity: 3 },
            { side: "buy", price: 100, quantity: 1 },
        ];
        const last = framesOf({ orders }).at(-1)!;
        expect(last.meta["trades"]).toEqual(oracle(orders).trades);
        expect((last.meta["trades"] as string[])[0]).toContain("maker #0");
    });

    it("rests a non-crossing order and later fills it", () => {
        const orders: Order[] = [
            { side: "buy", price: 90, quantity: 3 },
            { side: "sell", price: 95, quantity: 2 },
            { side: "sell", price: 88, quantity: 4 },
        ];
        const last = framesOf({ orders }).at(-1)!;
        expect(last.meta["trades"]).toEqual(oracle(orders).trades);
        expect(last.meta["trades"]).toEqual(["sell 3@90 (maker #0)"]);
        expect(last.meta["asks"]).toEqual(["88x1", "95x2"]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = framesOf(input);
        const prices = new Set(input.orders.map((order) => order.price)).size;
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(3 * prices);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(framesOf().length);
        expect(generator.next().done).toBe(true);
    });
});
