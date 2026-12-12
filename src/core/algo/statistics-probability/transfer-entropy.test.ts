/**
 * transfer-entropy.test.ts - Independent two-pass oracle, nonnegativity,
 * zero-coupling case, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./transfer-entropy";
import type { VisualFrame } from "@/types";

interface Input {
    source: number[];
    target: number[];
}

/** Independent two-pass plug-in transfer entropy. */
function reference(input: Input): number {
    const n = Math.min(input.source.length, input.target.length);
    const total = n - 1;
    if (total <= 0) {
        return 0;
    }
    const triple = new Map<string, number>();
    const pair = new Map<string, number>();
    const single = new Map<string, number>();
    for (let t = 0; t < total; t += 1) {
        const x = (input.source[t] ?? 0) >= 0.5 ? 1 : 0;
        const y0 = (input.target[t] ?? 0) >= 0.5 ? 1 : 0;
        const y1 = (input.target[t + 1] ?? 0) >= 0.5 ? 1 : 0;
        triple.set(`${x}${y0}${y1}`, (triple.get(`${x}${y0}${y1}`) ?? 0) + 1);
        pair.set(`${y0}${y1}`, (pair.get(`${y0}${y1}`) ?? 0) + 1);
        single.set(`${y0}`, (single.get(`${y0}`) ?? 0) + 1);
    }
    let te = 0;
    for (const [key, count] of triple) {
        const [x, y0, y1] = key.split("").map(Number) as [number, number, number];
        const p3 = count / total;
        const pxy = [...triple].reduce((acc, [other, value]) => {
            const [ox, oy] = other.split("").map(Number) as [number, number];
            return ox === x && oy === y0 ? acc + value : acc;
        }, 0) / total;
        const p2 = (pair.get(`${y0}${y1}`) ?? 0) / total;
        const p1 = (single.get(`${y0}`) ?? 0) / total;
        if (p3 > 0 && pxy > 0 && p2 > 0 && p1 > 0) {
            te += p3 * Math.log2(p3 / pxy / (p2 / p1));
        }
    }
    return te;
}

function checkFrames(frames: VisualFrame[], bars: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(bars);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Transfer Entropy", () => {
    it("matches an independent two-pass computation", () => {
        const cases: Input[] = [
            {
                source: [0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0],
                target: [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1],
            },
            {
                source: [1, 0, 0, 1, 0, 1, 1, 1, 0, 0, 1, 0],
                target: [0, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 1],
            },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.source.length - 1);
            const final = frames[frames.length - 1]?.meta;
            expect(Number(final?.["te"])).toBeCloseTo(reference(input), 10);
            expect(Number(final?.["te"])).toBeGreaterThanOrEqual(-1e-12);
        }
    });

    it("is zero when the target carries no information", () => {
        const source = [0, 1, 1, 0, 1, 0, 0, 1, 1, 0];
        const target = source.map(() => 1);
        const frames = [...mod.run({ source, target })];
        checkFrames(frames, source.length - 1);
        expect(Number(frames[frames.length - 1]?.meta["te"])).toBeCloseTo(0, 12);
    });

    it("is directed", () => {
        const input = mod.defaultInput as Input;
        const forward = [...mod.run(input)];
        const backward = [...mod.run({ source: input.target, target: input.source })];
        expect(Number(forward[forward.length - 1]?.meta["te"])).not.toBeCloseTo(
            Number(backward[backward.length - 1]?.meta["te"]),
            6,
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta["te"]);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta["te"]);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
