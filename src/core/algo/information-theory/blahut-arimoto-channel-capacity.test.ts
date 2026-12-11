/**
 * blahut-arimoto-channel-capacity.test.ts - Analytic and brute-force checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./blahut-arimoto-channel-capacity";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("channel-capacity");
    });
}

function binaryEntropy(x: number): number {
    if (x <= 0 || x >= 1) return 0;
    return -x * Math.log2(x) - (1 - x) * Math.log2(1 - x);
}

/** Brute-force mutual information maximization over p1 on a 2x2 channel. */
function bruteForceCapacity(channel: number[][]): number {
    let best = 0;
    for (let i = 0; i <= 1000; i += 1) {
        const p = i / 1000;
        const probs = [p, 1 - p];
        const q = [0, 1].map((y) => probs.reduce((sum, px, x) => sum + px * (channel[x]?.[y] ?? 0), 0));
        let mi = 0;
        for (let x = 0; x < 2; x += 1) {
            for (let y = 0; y < 2; y += 1) {
                const w = channel[x]?.[y] ?? 0;
                if (w > 0 && (q[y] ?? 0) > 0) mi += probs[x]! * w * Math.log2(w / (q[y] as number));
            }
        }
        if (mi > best) best = mi;
    }
    return best;
}

describe("Blahut-Arimoto Channel Capacity", () => {
    it("matches the analytic capacity of a binary symmetric channel", () => {
        const frames = [...mod.run({ channel: [[0.9, 0.1], [0.1, 0.9]] })];
        checkFrames(frames);
        const capacity = Number(frames[frames.length - 1]?.meta["capacity"]);
        expect(capacity).toBeCloseTo(1 - binaryEntropy(0.1), 6);
    });

    it("matches a brute-force mutual-information search on an asymmetric channel", () => {
        const channel = [
            [1, 0],
            [0.4, 0.6],
        ];
        const frames = [...mod.run({ channel })];
        const capacity = Number(frames[frames.length - 1]?.meta["capacity"]);
        expect(capacity).toBeCloseTo(bruteForceCapacity(channel), 2);
        expect(capacity).toBeLessThanOrEqual(1 + 1e-9);
        expect(capacity).toBeGreaterThanOrEqual(0);
    });

    it("keeps a valid input distribution and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        const meta = first[first.length - 1]?.meta;
        const p = meta?.["p"] as number[];
        expect(p.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 6);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
