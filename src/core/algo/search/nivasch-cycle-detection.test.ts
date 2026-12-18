/** nivasch-cycle-detection.test.ts - Brute-force cycle oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./nivasch-cycle-detection";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function bruteForce(next: number[], start: number): { mu: number; lambda: number } {
    const seen = new Map<number, number>();
    let node = start;
    let position = 0;
    while (!seen.has(node)) {
        seen.set(node, position);
        node = next[node] as number;
        position += 1;
    }
    const mu = seen.get(node) as number;
    return { mu, lambda: position - mu };
}

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("graph");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("node");
            expect(entity.id).toBeTruthy();
        });
    });
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("NivaschStackCycleDetection", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        const last = frames[frames.length - 1]!;
        expect(last.meta.mu).toBe(2);
        expect(last.meta.lambda).toBe(4);
    });

    it("matches a brute-force oracle on random functional graphs", () => {
        const random = seeded(9001);
        for (let trial = 0; trial < 50; trial += 1) {
            const n = 1 + Math.floor(random() * 9);
            const next = Array.from({ length: n }, () => Math.floor(random() * n));
            const start = Math.floor(random() * n);
            const last = collect({ next, start }).at(-1)!;
            const expected = bruteForce(next, start);
            expect(last.meta.mu).toBe(expected.mu);
            expect(last.meta.lambda).toBe(expected.lambda);
        }
    });

    it("handles a self-loop", () => {
        const last = collect({ next: [0], start: 0 }).at(-1)!;
        expect(last.meta.mu).toBe(0);
        expect(last.meta.lambda).toBe(1);
    });

    it("terminates on a strictly ascending chain that fills the stack", () => {
        const next = [1, 2, 3, 4, 5, 6, 7, 8, 9, 9];
        const frames = collect({ next, start: 0 });
        const last = frames.at(-1)!;
        expect(last.meta.mu).toBe(9);
        expect(last.meta.lambda).toBe(1);
        expect(Math.max(...frames.map((frame) => Number(frame.meta.stackSize)))).toBeGreaterThan(5);
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.position)).toEqual(
            second.map((frame) => frame.meta.position),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([
            0, 1, 2, 3, 4, 5, 6, 7, 8,
        ]);
    });
});
