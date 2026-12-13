/**
 * sparsemax-activation.test.ts - Brute-force simplex projection oracle and frame contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./sparsemax-activation";
import type { VisualFrame } from "@/types";

/** Exact projection by enumerating every nonempty support subset. */
function bruteForce(z: number[]): number[] {
    const n = z.length;
    let best: number[] = z.map(() => 0);
    let bestDistance = Infinity;
    for (let mask = 1; mask < 1 << n; mask += 1) {
        const support: number[] = [];
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) {
                support.push(i);
            }
        }
        const sum = support.reduce((acc, i) => acc + (z[i] ?? 0), 0);
        const tau = (sum - 1) / support.length;
        const p = z.map((zi, i) => (support.includes(i) ? zi - tau : 0));
        if (p.some((value) => value < -1e-9)) {
            continue;
        }
        if (z.some((zi, i) => !support.includes(i) && zi - tau > 1e-9)) {
            continue;
        }
        const distance = p.reduce((acc, value, i) => acc + (value - (z[i] ?? 0)) ** 2, 0);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = p;
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Sparsemax Activation", () => {
    it("matches the brute-force simplex projection", () => {
        for (const logits of [
            [2.5, -0.5, 1.2, 0.3, -1.4, 0.8, 1.1],
            [2, 1, 0],
            [1, 1, 1, 1],
            [5, 0, 0, 0],
            [-1, -2, -3],
            [3],
            [0.5, 0.4, 0.3, 0.2, 0.1, 0],
        ]) {
            const frames = [...mod.run({ logits })];
            const final = frames[frames.length - 1]?.meta;
            const probs = final?.["probs"] as number[];
            const expected = bruteForce(logits);
            probs.forEach((value, i) => expect(value).toBeCloseTo(expected[i] ?? 0, 9));
            expect(probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
        }
    });

    it("satisfies the KKT conditions of the projection", () => {
        const frames = [...mod.run({ logits: [2.5, -0.5, 1.2, 0.3, -1.4, 0.8, 1.1] })];
        const final = frames[frames.length - 1]?.meta;
        const probs = final?.["probs"] as number[];
        const tau = Number(final?.["tau"]);
        const logits = [2.5, -0.5, 1.2, 0.3, -1.4, 0.8, 1.1];
        logits.forEach((z, i) => {
            const p = probs[i] ?? 0;
            expect(p).toBeGreaterThanOrEqual(0);
            if (p > 0) {
                expect(z - p).toBeCloseTo(tau, 9);
            } else {
                expect(z).toBeLessThanOrEqual(tau + 1e-9);
            }
        });
    });

    it("keeps only the top coordinate for a dominant logit", () => {
        const frames = [...mod.run({ logits: [10, 0, 0] })];
        const probs = frames[frames.length - 1]?.meta["probs"] as number[];
        expect(probs).toEqual([1, 0, 0]);
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        checkFrames([...generator]);
        expect(generator.next().done).toBe(true);
    });
});
