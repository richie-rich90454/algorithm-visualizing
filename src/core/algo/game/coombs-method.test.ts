/**
 * coombs-method.test.ts - Independent runoff oracle and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./coombs-method";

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
        frame.entities.forEach((entity) => {
            expect(entity.metadata.row).toBeDefined();
            expect(entity.metadata.col).toBeDefined();
        });
    });
}

function allLines(fs: VisualFrame[]): void {
    const pseudo = mod.pseudocode ?? [];
    const used = new Set(fs.map((frame) => frame.codeLineNumber ?? 0));
    expect([...used].sort((a, b) => a - b)).toEqual(pseudo.map((_, index) => index));
}

// Independent oracle: keep the running set as a sorted array and recompute the
// first and last active entry of every ballot from scratch each round.
function oracle(ballots: number[][], m: number): number {
    let running = Array.from({ length: m }, (_, index) => index);
    const voters = ballots.length;
    for (;;) {
        const first = new Array<number>(m).fill(0);
        const last = new Array<number>(m).fill(0);
        for (const ballot of ballots) {
            const ranked = ballot.filter((candidate) => running.includes(candidate));
            const top = ranked[0];
            const bottom = ranked[ranked.length - 1];
            if (top !== undefined) first[top] = (first[top] ?? 0) + 1;
            if (bottom !== undefined) last[bottom] = (last[bottom] ?? 0) + 1;
        }
        let best = -1;
        for (const candidate of running) {
            if (best < 0 || (first[candidate] ?? 0) > (first[best] ?? 0)) best = candidate;
        }
        if (best >= 0 && (first[best] ?? 0) >= Math.floor(voters / 2) + 1) return best;
        if (running.length <= 1) return running[0] ?? -1;
        let victim = running[0] ?? 0;
        for (const candidate of running) {
            if ((last[candidate] ?? 0) > (last[victim] ?? 0)) victim = candidate;
        }
        running = running.filter((candidate) => candidate !== victim);
    }
}

function makeRandom(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1103515245 + 12345) >>> 0;
        return s / 4294967296;
    };
}

describe("Coombs' Method", () => {
    it("matches the independent runoff oracle", () => {
        const defaultInput = mod.defaultInput as { ballots: number[][]; candidates: number };
        const defaultFrames = frames(defaultInput);
        shapes(defaultFrames);
        allLines(defaultFrames);
        expect(defaultFrames[defaultFrames.length - 1]?.meta.winner).toBe(
            oracle(defaultInput.ballots, defaultInput.candidates),
        );

        const rng = makeRandom(919);
        for (let trial = 0; trial < 60; trial += 1) {
            const m = 2 + (trial % 5);
            const voters = 1 + Math.floor(rng() * 7);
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
            expect(fs[fs.length - 1]?.meta.winner, `trial ${trial}`).toBe(oracle(ballots, m));
        }
    });

    it("eliminates one candidate per nonterminal round and terminates", () => {
        const fs = frames(mod.defaultInput);
        let previous = (fs[0]?.meta.active as number[]).length;
        for (const frame of fs) {
            const active = frame.meta.active as number[];
            expect(active.length).toBeLessThanOrEqual(previous);
            previous = active.length;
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
});
