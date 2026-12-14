/**
 * nansons-method.test.ts - Pairwise-comparison oracle and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./nansons-method";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pseudo = mod.pseudocode ?? [];
    expect(pseudo.length).toBeGreaterThanOrEqual(5);
    expect(pseudo.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber ?? 0).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber ?? 0).toBeLessThan(pseudo.length);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.meta).toBeDefined();
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        frame.entities.forEach((entity) => {
            expect(entity.metadata.row).toBeDefined();
            expect(entity.metadata.col).toBeDefined();
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        });
    });
}

function allLines(fs: VisualFrame[]): void {
    const pseudo = mod.pseudocode ?? [];
    const used = new Set(fs.map((frame) => frame.codeLineNumber ?? 0));
    expect([...used].sort((a, b) => a - b)).toEqual(pseudo.map((_, index) => index));
}

// Independent oracle: build a pairwise majority matrix, then eliminate every
// candidate whose sum of pairwise wins is below the field average.
function oracle(ballots: number[][], m: number): number[] {
    let active = Array.from({ length: m }, (_, index) => index);
    for (;;) {
        const beat = new Map<string, number>();
        for (const a of active) {
            for (const b of active) {
                if (a === b) continue;
                let count = 0;
                for (const ballot of ballots) {
                    const ra = ballot.indexOf(a);
                    const rb = ballot.indexOf(b);
                    if (ra >= 0 && rb >= 0 && ra < rb) count += 1;
                }
                beat.set(`${a},${b}`, count);
            }
        }
        const scores = active.map((a) =>
            active.filter((b) => b !== a).reduce((sum, b) => sum + (beat.get(`${a},${b}`) ?? 0), 0),
        );
        const average = scores.reduce((sum, score) => sum + score, 0) / active.length;
        const survivors = active.filter((_, index) => (scores[index] ?? 0) >= average);
        if (survivors.length === active.length) return survivors;
        active = survivors;
    }
}

function makeRandom(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1103515245 + 12345) >>> 0;
        return s / 4294967296;
    };
}

describe("Nanson's Method", () => {
    it("matches the pairwise oracle on the default and on random profiles", () => {
        const defaultInput = mod.defaultInput as { ballots: number[][]; candidates: number };
        const defaultFrames = frames(defaultInput);
        shapes(defaultFrames);
        allLines(defaultFrames);
        expect(defaultFrames[defaultFrames.length - 1]?.meta.winners).toEqual(
            oracle(defaultInput.ballots, defaultInput.candidates),
        );

        const rng = makeRandom(4242);
        for (let trial = 0; trial < 60; trial += 1) {
            const m = 2 + (trial % 5);
            const voters = 1 + Math.floor(rng() * 6);
            const ballots = Array.from({ length: voters }, () => {
                const order = Array.from({ length: m }, (_, index) => index);
                for (let i = m - 1; i > 0; i -= 1) {
                    const j = Math.floor(rng() * (i + 1));
                    const tmp = order[i] ?? 0;
                    order[i] = order[j] ?? 0;
                    order[j] = tmp;
                }
                return order;
            });
            const fs = frames({ ballots, candidates: m });
            shapes(fs);
            expect(fs[fs.length - 1]?.meta.winners, `trial ${trial}`).toEqual(oracle(ballots, m));
        }
    });

    it("keeps at least one candidate every round and terminates", () => {
        const fs = frames(mod.defaultInput);
        for (const frame of fs) {
            const active = frame.meta.active as number[];
            expect(active.length).toBeGreaterThan(0);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(fs.length);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });

    it("handles an empty profile without throwing", () => {
        const fs = frames({ ballots: [], candidates: 3 });
        shapes(fs);
        expect(fs[fs.length - 1]?.meta.winners).toEqual([0, 1, 2]);
    });
});
