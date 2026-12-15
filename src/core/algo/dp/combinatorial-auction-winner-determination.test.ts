import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./combinatorial-auction-winner-determination";

interface Bid {
    items: number[];
    price: number;
}

const bids: Bid[] = [
    { items: [0, 1], price: 6 },
    { items: [1, 2], price: 7 },
    { items: [0], price: 4 },
    { items: [2, 3], price: 5 },
    { items: [3, 4], price: 8 },
    { items: [0, 2, 4], price: 10 },
    { items: [1, 3], price: 6 },
    { items: [4], price: 3 },
];

/** Independent oracle: try every subset of pairwise disjoint bids. */
function oracle(list: Bid[]): number {
    const used = new Set<number>();
    let best = 0;
    const walk = (index: number, revenue: number): void => {
        if (index === list.length) {
            best = Math.max(best, revenue);
            return;
        }
        walk(index + 1, revenue);
        const bid = list[index];
        if (!bid) return;
        if (bid.items.some((item) => used.has(item))) return;
        for (const item of bid.items) used.add(item);
        walk(index + 1, revenue + bid.price);
        for (const item of bid.items) used.delete(item);
    };
    walk(0, 0);
    return best;
}

function collect(): VisualFrame[] {
    return Array.from(mod.run({ items: 5, bids }));
}

describe("CombinatorialAuctionWinnerDetermination", () => {
    it("matches exhaustive bid-subset search", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta["answer"]).toBe(oracle(bids));
        expect(last?.meta["answer"]).toBe(19);
    });

    it("reports a feasible winner set with the claimed revenue", () => {
        const frames = collect();
        const allocation = frames.find((frame) => Array.isArray(frame.meta["winners"]));
        const winners = allocation?.meta["winners"] as number[] | undefined;
        expect(Array.isArray(winners)).toBe(true);
        const used = new Set<number>();
        let revenue = 0;
        for (const index of winners ?? []) {
            const bid = bids[index];
            expect(bid).toBeDefined();
            if (!bid) continue;
            for (const item of bid.items) {
                expect(used.has(item)).toBe(false);
                used.add(item);
            }
            revenue += bid.price;
        }
        expect(revenue).toBe(allocation?.meta["answer"]);
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
            referenced.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
