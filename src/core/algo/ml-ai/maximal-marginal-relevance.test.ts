/** maximal-marginal-relevance.test.ts - Greedy oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./maximal-marginal-relevance";
import type { VisualFrame } from "@/types";

type Point = [number, number];
interface Input {
    items: Point[];
    query: Point;
    k: number;
    lambda: number;
}

function cosine(a: Point, b: Point): number {
    const denominator = Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]);
    return denominator === 0 ? 0 : (a[0] * b[0] + a[1] * b[1]) / denominator;
}

/** Independent greedy MMR with lowest-index tie-breaking. */
function oracle(input: Input): number[] {
    const selected: number[] = [];
    while (selected.length < input.k) {
        let best = -1;
        let bestScore = -Infinity;
        for (let i = 0; i < input.items.length; i += 1) {
            if (selected.includes(i)) {
                continue;
            }
            const relevance = cosine(input.items[i]!, input.query);
            const redundancy = selected.length === 0
                ? 0
                : Math.max(...selected.map((j) => cosine(input.items[i]!, input.items[j]!)));
            const score = input.lambda * relevance - (1 - input.lambda) * redundancy;
            if (score > bestScore) {
                bestScore = score;
                best = i;
            }
        }
        if (best < 0) {
            break;
        }
        selected.push(best);
    }
    return selected;
}

function checkFrames(frames: VisualFrame[], itemCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(itemCount + 1);
        expect(frame.entities.filter((e) => e.type === "node").length).toBe(itemCount + 1);
        expect(frame.entities.some((e) => e.id === "query")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber!);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("MaximalMarginalRelevance", () => {
    it("matches an independent greedy oracle on several settings", () => {
        const base = mod.defaultInput as Input;
        const cases: Input[] = [
            base,
            { ...base, k: 2, lambda: 0 },
            { ...base, k: 4, lambda: 1 },
            { ...base, k: 2, lambda: 0.8 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.items.length);
            const finalSelected = frames[frames.length - 1]?.meta["selected"] as number[];
            expect(finalSelected).toEqual(oracle(input));
        }
    });

    it("reduces redundancy when lambda is small", () => {
        const input = mod.defaultInput as Input;
        const diversified = [...mod.run({ ...input, lambda: 0 })][0]!;
        expect(diversified.meta["lambda"]).toBe(0);
        const frames = [...mod.run({ ...input, lambda: 0 })];
        const selected = frames[frames.length - 1]?.meta["selected"] as number[];
        const pairs = selected.slice(1).map((item) =>
            Math.max(...selected.filter((other) => other !== item).map((other) =>
                cosine(input.items[item]!, input.items[other]!),
            )),
        );
        for (const similarity of pairs) {
            expect(similarity).toBeLessThan(0.99);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => frame.meta["selected"]);
        const second = [...mod.run(input)].map((frame) => frame.meta["selected"]);
        expect(first).toEqual(second);
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
