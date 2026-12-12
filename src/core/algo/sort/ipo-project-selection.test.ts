/** ipo-project-selection.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./ipo-project-selection";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: try every legal investment order for small inputs. */
function oracle(k: number, w: number, profits: number[], capital: number[]): number {
    const n = profits.length;
    const used = new Array<boolean>(n).fill(false);
    let best = w;
    const walk = (round: number, current: number): void => {
        best = Math.max(best, current);
        if (round >= k) return;
        for (let i = 0; i < n; i += 1) {
            if (!used[i] && (capital[i] as number) <= current) {
                used[i] = true;
                walk(round + 1, current + (profits[i] as number));
                used[i] = false;
            }
        }
    };
    walk(0, w);
    return best;
}

function finalResult(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.result ?? -1);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("IpoProjectSelection", () => {
    it("matches the exhaustive oracle on random project sets", () => {
        const rnd = seeded(502);
        for (let t = 0; t < 120; t += 1) {
            const n = Math.floor(rnd() * 7);
            const profits = Array.from({ length: n }, () => Math.floor(rnd() * 10));
            const capital = Array.from({ length: n }, () => Math.floor(rnd() * 9));
            const k = Math.floor(rnd() * 5);
            const w = Math.floor(rnd() * 4);
            const frames = collect({ k, w, profits, capital });
            expect(finalResult(frames)).toBe(oracle(k, w, profits, capital));
        }
    });

    it("never invests in the same project twice and respects k", () => {
        const rnd = seeded(777);
        for (let t = 0; t < 40; t += 1) {
            const n = 2 + Math.floor(rnd() * 6);
            const profits = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 10));
            const capital = Array.from({ length: n }, () => Math.floor(rnd() * 6));
            const k = 1 + Math.floor(rnd() * 3);
            const frames = collect({ k, w: 0, profits, capital });
            const last = frames[frames.length - 1]!;
            const chosen = last.entities.filter((e) => e.state === "sorted");
            expect(chosen.length).toBeLessThanOrEqual(k);
            expect(chosen.length).toBeLessThanOrEqual(n);
        }
    });

    it("handles k = 0, empty lists, and unaffordable projects", () => {
        expect(finalResult(collect({ k: 0, w: 7, profits: [5], capital: [0] }))).toBe(7);
        expect(finalResult(collect({ k: 3, w: 2, profits: [], capital: [] }))).toBe(2);
        expect(finalResult(collect({ k: 3, w: 0, profits: [9], capital: [5] }))).toBe(0);
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("array");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.entities.length).toBeGreaterThan(0);
            for (const e of f.entities) {
                expect(e.type).toBe("bar");
                expect(e.id).toMatch(/^bar-/);
                expect(typeof e.value).toBe("number");
            }
        });
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                labels: f.entities.map((e) => e.label),
                states: f.entities.map((e) => e.state),
                capital: f.meta.capital,
                heapSize: f.meta.heapSize,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});
