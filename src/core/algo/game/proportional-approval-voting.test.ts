/**
 * proportional-approval-voting.test.ts - Exact rational oracle over all committees.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./proportional-approval-voting";

interface PavInput {
    candidates?: string[];
    ballots?: number[][];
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

function gcd(a: number, b: number): number {
    return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

function lcm(a: number, b: number): number {
    return Math.abs(a * b) / gcd(a, b);
}

// Exact integer oracle: scale every harmonic number by lcm(1..seats) so the
// comparison uses no floating point at all.
function oracle(ballots: number[][], m: number, seats: number): { best: number; score: number } {
    let scale = 1;
    for (let j = 1; j <= seats; j += 1) scale = lcm(scale, j);
    const approvals = ballots.map((ballot) => {
        const row = new Set(ballot.filter((candidate) => candidate >= 0 && candidate < m));
        return row;
    });
    let best = -1;
    let bestScore = -1;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        let bits = 0;
        for (let candidate = 0; candidate < m; candidate += 1)
            if (mask & (1 << candidate)) bits += 1;
        if (bits !== seats) continue;
        const committee = Array.from({ length: m }, (_, candidate) => candidate).filter(
            (candidate) => (mask & (1 << candidate)) !== 0,
        );
        let score = 0;
        for (const approved of approvals) {
            const t = committee.filter((candidate) => approved.has(candidate)).length;
            for (let j = 1; j <= t; j += 1) score += scale / j;
        }
        if (score > bestScore) {
            bestScore = score;
            best = mask;
        }
    }
    return { best, score: bestScore };
}

describe("Proportional Approval Voting", () => {
    it("matches the exact harmonic oracle", () => {
        const input = mod.defaultInput as PavInput;
        const fs = frames(input);
        shapes(fs);
        const m = 4;
        const seats = input.seats ?? 2;
        const expected = oracle(input.ballots ?? [], m, seats);
        let scale = 1;
        for (let j = 1; j <= seats; j += 1) scale = lcm(scale, j);
        const final = fs[fs.length - 1]?.meta;
        expect(final?.bestScore).toBeCloseTo(expected.score / scale, 9);
        const committee = final?.committee as number[];
        expect(committee.length).toBe(seats);
        const ballots = input.ballots ?? [];
        const achieved = ballots.reduce((sum, ballot) => {
            const t = committee.filter((candidate) => ballot.includes(candidate)).length;
            let local = 0;
            for (let j = 1; j <= t; j += 1) local += scale / j;
            return sum + local;
        }, 0);
        expect(achieved).toBe(expected.score);
    });

    it("reduces to plurality when there is one seat", () => {
        const input: PavInput = {
            candidates: ["A", "B", "C"],
            ballots: [[0], [0], [1], [2], [1]],
            seats: 1,
        };
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta.committee).toEqual([0]);
    });

    it("never lowers the best score as seats are added", () => {
        const base = mod.defaultInput as PavInput;
        let previous = -1;
        for (let seats = 1; seats <= 4; seats += 1) {
            const fs = frames({ ...base, seats });
            const score = fs[fs.length - 1]?.meta.bestScore as number;
            expect(score).toBeGreaterThanOrEqual(previous - 1e-9);
            previous = score;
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
