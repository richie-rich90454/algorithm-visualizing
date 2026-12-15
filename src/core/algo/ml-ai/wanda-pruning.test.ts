/** wanda-pruning.test.ts - Independent importance and mask checks. */

import { describe, expect, it } from "vitest";
import mod from "./wanda-pruning";
import type { VisualFrame } from "@/types";

interface Input {
    weights: number[][];
    activations: number[][];
    sparsity: number;
}

/** Independent column norms and importances, computed from the definition. */
function reference(input: Input): number[][] {
    const cols = Math.max(...input.weights.map((r) => r.length));
    const norms = Array.from({ length: cols }, (_, c) =>
        Math.sqrt(input.activations.reduce((s, row) => s + (row[c] ?? 0) ** 2, 0)),
    );
    return input.weights.map((row) => Array.from({ length: cols }, (_, c) => Math.abs(row[c] ?? 0) * norms[c]!));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Wanda Pruning", () => {
    it("builds the importance matrix from the definition", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const frame = frames.find((f) => f.codeLineNumber === 2)!;
        const flat = frame.meta["importance"] as number[];
        const cols = expected[0]!.length;
        for (let r = 0; r < expected.length; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                expect(flat[r * cols + c]).toBeCloseTo(expected[r]![c]!, 12);
            }
        }
    });

    it("keeps exactly the top weights of every row", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        const mask = final["mask"] as number[][];
        const importance = reference(input);
        const cols = importance[0]!.length;
        const keep = Math.round(cols * (1 - input.sparsity));
        for (let r = 0; r < importance.length; r += 1) {
            const kept = mask[r]!.map((v, c) => (v ? c : -1)).filter((c) => c >= 0);
            expect(kept.length).toBe(keep);
            const worstKept = Math.min(...kept.map((c) => importance[r]![c]!));
            for (let c = 0; c < cols; c += 1) {
                if (!mask[r]![c]) expect(importance[r]![c]!).toBeLessThanOrEqual(worstKept + 1e-12);
            }
        }
        expect(Number(final["achieved"])).toBeCloseTo(input.sparsity, 12);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const seen = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        const b = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
