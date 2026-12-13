/** correlation-power-analysis.test.ts - Independent S-box and correlation oracle, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./correlation-power-analysis";
import type { VisualFrame } from "@/types";

const TOY_SBOX = Array.from({ length: 256 }, (_, x) => (x * 167 + 13) & 0xff);

function hammingWeight(value: number): number {
    let x = value;
    let count = 0;
    while (x > 0) {
        count += x & 1;
        x >>= 1;
    }
    return count;
}

/** Independent Pearson correlation over two series. */
function correlation(xs: number[], ys: number[]): number {
    const n = Math.min(xs.length, ys.length);
    const mean = (values: number[]) => values.slice(0, n).reduce((a, b) => a + b, 0) / n;
    const mx = mean(xs);
    const my = mean(ys);
    let num = 0;
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < n; i += 1) {
        const a = xs[i]! - mx;
        const b = ys[i]! - my;
        num += a * b;
        dx += a * a;
        dy += b * b;
    }
    return dx === 0 || dy === 0 ? 0 : num / Math.sqrt(dx * dy);
}

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(256);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Correlation Power Analysis", () => {
    it("recovers a key byte from independent toy traces", () => {
        const key = 0x5a;
        const random = lcg(99);
        const plaintexts = Array.from({ length: 48 }, () => Math.floor(random() * 256));
        const traces = plaintexts.map((plaintext) => {
            const signal = hammingWeight(TOY_SBOX[(plaintext ^ key) & 0xff]!);
            return signal + (random() - 0.5) * 0.5;
        });

        const scores = Array.from({ length: 256 }, (_, candidate) =>
            Math.abs(
                correlation(
                    plaintexts.map((plaintext) => hammingWeight(TOY_SBOX[(plaintext ^ candidate) & 0xff]!)),
                    traces,
                ),
            ),
        );
        let oracleBest = 0;
        for (let candidate = 1; candidate < 256; candidate += 1) {
            if (scores[candidate]! > scores[oracleBest]!) oracleBest = candidate;
        }
        expect(oracleBest).toBe(key);

        const frames = [...mod.run({ plaintexts, traces, sbox: TOY_SBOX, secretKey: key })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        expect(final["recovered"]).toBe(key);
        expect(final["correct"]).toBe(true);
        expect(Number(final["correctCorrelation"])).toBeCloseTo(scores[key]!, 10);
    });

    it("recovers the default AES-based key byte", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        expect(final["recovered"]).toBe(43);
        expect(final["correct"]).toBe(true);
    });

    it("produces identical frames for the same input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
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
