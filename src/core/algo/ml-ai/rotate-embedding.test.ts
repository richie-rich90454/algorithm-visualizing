/**
 * rotate-embedding.test.ts - Independent rotation score, margin loss identity,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./rotate-embedding";
import type { VisualFrame } from "@/types";

interface Input {
    entities: string[];
    relations: string[];
    triplets: Array<[string, string, string]>;
    epochs: number;
    lr: number;
    margin: number;
    seed: number;
}

function rotate(x: number, y: number, theta: number): [number, number] {
    return [Math.cos(theta) * x - Math.sin(theta) * y, Math.sin(theta) * x + Math.cos(theta) * y];
}

function checkFrames(frames: VisualFrame[], entities: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(entities);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges.length).toBeLessThanOrEqual(1);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("RotatEEmbedding", () => {
    it("matches an independent rotation score and margin loss on every triplet frame", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.entities.length);

        let checked = 0;
        for (const frame of frames) {
            if (typeof frame.meta["theta"] !== "number" || typeof frame.meta["posScore"] !== "number") continue;
            const theta = Number(frame.meta["theta"]);
            const head = frame.meta["head"] as number[];
            const tail = frame.meta["tail"] as number[];
            if (!Array.isArray(head) || !Array.isArray(tail)) continue;
            const [rx, ry] = rotate(head[0] ?? 0, head[1] ?? 0, theta);
            const expected = ((rx - (tail[0] ?? 0)) ** 2) + ((ry - (tail[1] ?? 0)) ** 2);
            expect(Number(frame.meta["posScore"])).toBeCloseTo(expected, 9);
            checked += 1;

            if (typeof frame.meta["negScore"] === "number" && typeof frame.meta["loss"] === "number") {
                const expectedLoss = Math.max(
                    0,
                    input.margin + Number(frame.meta["posScore"]) - Number(frame.meta["negScore"]),
                );
                expect(Number(frame.meta["loss"])).toBeCloseTo(expectedLoss, 9);
            }
        }
        expect(checked).toBeGreaterThan(0);
    });

    it("reduces the mean positive distance over training", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["finalDistance"])).toBeLessThan(Number(final?.["initialDistance"]));
    });

    it("is deterministic for the same seed", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
