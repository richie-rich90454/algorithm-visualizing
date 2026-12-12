/**
 * cascade-correlation.test.ts - Independent forward-pass oracle, error
 * reduction, edge consistency, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cascade-correlation";
import type { VisualFrame } from "@/types";

const X: number[][] = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
];
const Y = [0, 1, 1, 0];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Cascade Correlation", () => {
    it("reports the error of its own final network", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const outW = final["outW"] as number[];
        const outB = Number(final["outB"]);
        const hiddenU = final["hiddenU"] as number[][];
        const hiddenW = final["hiddenW"] as number[];
        const predicted = X.map((x) => {
            let value = outB + outW[0]! * x[0]! + outW[1]! * x[1]!;
            for (let h = 0; h < hiddenU.length; h += 1) {
                const u = hiddenU[h]!;
                value += hiddenW[h]! * Math.tanh(u[0]! * x[0]! + u[1]! * x[1]! + u[2]!);
            }
            return value;
        });
        const mse = predicted.reduce((sum, value, i) => sum + (value - (Y[i] ?? 0)) ** 2, 0) / X.length;
        expect(Number(final["error"])).toBeCloseTo(mse, 10);
    });

    it("reduces the error from its starting network", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const errors = frames.map((frame) => Number(frame.meta["error"])).filter((value) => Number.isFinite(value));
        expect(errors[errors.length - 1]!).toBeLessThan(errors[0]!);
        expect(errors[errors.length - 1]!).toBeLessThan(0.3);
    });

    it("adds at most the configured number of hidden units", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["hidden"])).toBeLessThanOrEqual(2);
        const created = frames.filter((frame) => frame.codeLineNumber === 3);
        expect(created.length).toBeLessThanOrEqual(2);
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
