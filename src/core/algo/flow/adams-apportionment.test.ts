/**
 * adams-apportionment.test.ts - Checks against a divisor-based oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import adams from "./adams-apportionment";

const INPUT = adams.defaultInput as { parties: string[]; votes: number[]; seats: number };

/** Every allocation reachable by ceil(votes / d) for some divisor d. */
function divisorOracle(): number[][] {
    const { votes, seats } = INPUT;
    const critical = new Set<number>();
    for (const vote of votes) {
        if (vote <= 0) continue;
        for (let k = 1; k <= seats + votes.length + 2; k += 1) critical.add(vote / k);
    }
    const sorted = [...critical].sort((a, b) => a - b);
    const divisors: number[] = [(sorted[sorted.length - 1] ?? 1) + 1];
    for (let i = 0; i + 1 < sorted.length; i += 1)
        divisors.push(((sorted[i] ?? 0) + (sorted[i + 1] ?? 0)) / 2);
    const seen = new Map<string, number[]>();
    for (const d of divisors) {
        const alloc = votes.map((vote) => (vote > 0 ? Math.ceil(vote / d - 1e-9) : 0));
        if (alloc.reduce((a, b) => a + b, 0) === seats) seen.set(JSON.stringify(alloc), alloc);
    }
    return [...seen.values()];
}

function allFrames(): VisualFrame[] {
    return [...adams.run(adams.defaultInput)];
}

describe("Adams Apportionment", () => {
    it("matches the independent divisor oracle", () => {
        const frames = allFrames();
        const last = frames[frames.length - 1]!;
        const seats = last.meta["seats"] as number[];
        const candidates = divisorOracle();
        expect(candidates.length).toBeGreaterThan(0);
        expect((seats as number[]).reduce((a, b) => a + b, 0)).toBe(INPUT.seats);
        expect(candidates.some((alloc) => JSON.stringify(alloc) === JSON.stringify(seats))).toBe(
            true,
        );
        expect(candidates.length).toBe(1);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = allFrames();
        const lineCount = (adams.pseudocode ?? []).length;
        const seen = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            seen.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(seen.has(line)).toBe(true);
    });

    it("terminates with a finite number of frames", () => {
        let count = 0;
        for (const _ of adams.run(adams.defaultInput)) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(1000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(allFrames())).toBe(JSON.stringify(allFrames()));
    });
});
