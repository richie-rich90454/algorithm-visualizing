/**
 * webster-apportionment.test.ts - Top-priority oracle and divisor interval check.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./webster-apportionment";

interface ApportionmentInput {
    parties?: string[];
    votes?: number[];
    seats?: number;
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

function finalSeats(input: ApportionmentInput): number[] {
    const fs = frames(input);
    return fs[fs.length - 1]?.meta.seats as number[];
}

// Independent oracle: materialize every priority v / (2j+1), sort, take the top.
function oracle(input: ApportionmentInput): number[] {
    const votes = input.votes ?? [];
    const seats = input.seats ?? 0;
    const entries: Array<{ value: number; party: number }> = [];
    votes.forEach((vote, party) => {
        for (let j = 0; j < seats; j += 1) entries.push({ value: vote / (2 * j + 1), party });
    });
    entries.sort((a, b) => b.value - a.value || a.party - b.party);
    const result = votes.map(() => 0);
    for (let i = 0; i < seats; i += 1) {
        const entry = entries[i];
        if (entry) result[entry.party] = (result[entry.party] ?? 0) + 1;
    }
    return result;
}

describe("Webster Apportionment", () => {
    it("matches the top-priority oracle", () => {
        expect(finalSeats(mod.defaultInput as ApportionmentInput)).toEqual(
            oracle(mod.defaultInput as ApportionmentInput),
        );
        let seed = 31;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const parties = Array.from(
                { length: 2 + Math.floor(random() * 4) },
                (_, index) => `P${index}`,
            );
            const votes = parties.map(() => 1 + Math.floor(random() * 300));
            const seats = 1 + Math.floor(random() * 25);
            const input = { parties, votes, seats };
            expect(finalSeats(input), `trial ${trial}`).toEqual(oracle(input));
        }
    });

    it("admits one common divisor that rounds to the allocation", () => {
        const input = mod.defaultInput as ApportionmentInput;
        const votes = input.votes ?? [];
        const seats = finalSeats(input);
        expect(seats.reduce((a, b) => a + b, 0)).toBe(input.seats);
        let lower = 0;
        let upper = Infinity;
        votes.forEach((vote, party) => {
            const held = seats[party] ?? 0;
            lower = Math.max(lower, vote / (held + 0.5));
            if (held > 0) upper = Math.min(upper, vote / (held - 0.5));
        });
        expect(lower).toBeLessThanOrEqual(upper + 1e-9);
    });

    it("breaks ties toward the earlier party", () => {
        expect(finalSeats({ parties: ["A", "B"], votes: [10, 10], seats: 3 })).toEqual([2, 1]);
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
