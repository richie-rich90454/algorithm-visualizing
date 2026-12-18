/** poker-hand-evaluator.test.ts - Independent hand ranking oracle, ordering, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./poker-hand-evaluator";
import type { VisualFrame } from "@/types";

const RANK_TEXT = "23456789TJQKA";

function rankValue(card: string): number {
    const rank = card.slice(0, -1).replace("10", "T");
    return RANK_TEXT.indexOf(rank) + 2;
}

/** Independent evaluator using a count array. */
function reference(cards: string[]): { category: number; tiebreak: number[] } {
    const ranks = cards.map(rankValue).sort((a, b) => b - a);
    const flush = cards.every((card) => card.slice(-1) === cards[0]!.slice(-1));
    const counts = new Map<number, number>();
    for (const rank of ranks) counts.set(rank, (counts.get(rank) ?? 0) + 1);
    const groups = [...counts.entries()]
        .map(([rank, count]) => ({ rank, count }))
        .sort((a, b) => b.count - a.count || b.rank - a.rank);
    const unique = [...new Set(ranks)].sort((a, b) => b - a);
    let straight = 0;
    if (unique.length === 5) {
        if (unique[0]! - unique[4]! === 4) straight = unique[0]!;
        else if (unique.join(",") === "14,5,4,3,2") straight = 5;
    }
    const [first, second, third] = groups;
    let category = 0;
    if (straight && flush) category = 8;
    else if (first!.count === 4) category = 7;
    else if (first!.count === 3 && second?.count === 2) category = 6;
    else if (flush) category = 5;
    else if (straight) category = 4;
    else if (first!.count === 3) category = 3;
    else if (first!.count === 2 && second?.count === 2) category = 2;
    else if (first!.count === 2) category = 1;

    let tiebreak: number[] = [];
    if (category === 8 || category === 4) tiebreak = [straight];
    else if (category === 7 || category === 6) tiebreak = [first!.rank, second!.rank];
    else if (category === 5 || category === 0) tiebreak = ranks;
    else if (category === 3) tiebreak = [first!.rank, second!.rank, third!.rank];
    else if (category === 2) tiebreak = [first!.rank, second!.rank, third!.rank];
    else if (category === 1)
        tiebreak = [first!.rank, second!.rank, third!.rank, groups[3]?.rank ?? 0];
    return { category, tiebreak };
}

function keyOf(cards: string[]): number[] {
    const frames = [...mod.run({ cards })];
    const meta = frames[frames.length - 1]!.meta;
    return [Number(meta["category"]), ...(meta["tiebreak"] as number[])];
}

function compareKeys(a: number[], b: number[]): number {
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        if (diff !== 0) return diff;
    }
    return 0;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(5);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(1);
        expect(frame.meta["cols"]).toBe(5);
    });
}

describe("Poker Hand Evaluator", () => {
    it("matches an independent evaluator on many hands", () => {
        const hands = [
            ["AS", "KS", "QS", "JS", "10S"],
            ["9H", "9D", "9S", "9C", "KD"],
            ["KS", "KD", "KC", "4H", "4S"],
            ["AH", "JH", "8H", "5H", "2H"],
            ["8C", "7D", "6S", "5H", "4C"],
            ["AS", "2D", "3C", "4H", "5S"],
            ["QD", "QC", "QH", "9S", "2D"],
            ["JD", "JC", "5H", "5S", "AC"],
            ["10D", "10C", "8H", "7S", "3C"],
            ["KD", "9C", "7H", "4S", "2D"],
        ];
        for (const hand of hands) {
            const frames = [...mod.run({ cards: hand })];
            checkFrames(frames);
            const expected = reference(hand);
            const final = frames[frames.length - 1]!.meta;
            expect(final["category"]).toBe(expected.category);
            expect(final["tiebreak"]).toEqual(expected.tiebreak);
        }
    });

    it("orders categories correctly and breaks ties by rank", () => {
        const ordered = [
            ["2C", "4D", "6H", "8S", "JC"],
            ["2C", "2D", "6H", "8S", "JC"],
            ["2C", "2D", "6H", "6S", "JC"],
            ["2C", "2D", "2H", "8S", "JC"],
            ["4C", "5D", "6H", "7S", "8C"],
            ["2C", "4C", "6C", "8C", "JC"],
            ["2C", "2D", "2H", "8S", "8C"],
            ["2C", "2D", "2H", "2S", "JC"],
            ["2C", "3C", "4C", "5C", "6C"],
        ];
        for (let i = 1; i < ordered.length; i += 1) {
            expect(compareKeys(keyOf(ordered[i]!), keyOf(ordered[i - 1]!))).toBeGreaterThan(0);
        }
        expect(
            compareKeys(
                keyOf(["KS", "KD", "KC", "9H", "9S"]),
                keyOf(["KS", "KD", "KC", "4H", "4S"]),
            ),
        ).toBeGreaterThan(0);
    });

    it("treats A-2-3-4-5 as a five-high straight", () => {
        const meta = [...mod.run({ cards: ["AS", "2D", "3C", "4H", "5S"] })].pop()!.meta;
        expect(meta["category"]).toBe(4);
        expect(meta["straight"]).toBe(5);
        expect(meta["tiebreak"]).toEqual([5]);
    });

    it("produces identical frames for the same input", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
