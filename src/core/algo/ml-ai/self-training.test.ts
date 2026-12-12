/**
 * self-training.test.ts - Independent reference replay, label preservation,
 * final center consistency, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./self-training";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    labels: number[];
    threshold: number;
    perRound: number;
    maxRounds: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent nearest-centroid replay written from the specification. */
function reference(input: Input): number[] {
    const labels: number[] = input.labels.map((value) => (value > 0 ? 1 : value < 0 ? -1 : 0));
    const center = (cls: number): [number, number] => {
        let sx = 0;
        let sy = 0;
        let n = 0;
        input.points.forEach((pair, index) => {
            if (labels[index] === cls) {
                sx += pair[0] ?? 0;
                sy += pair[1] ?? 0;
                n += 1;
            }
        });
        return n === 0 ? [0, 0] : [sx / n, sy / n];
    };
    for (let round = 0; round < input.maxRounds; round += 1) {
        const pos = center(1);
        const neg = center(-1);
        const candidates = input.points
            .map((pair, index) => {
                if (labels[index] !== 0) {
                    return null;
                }
                const dp = Math.hypot((pair[0] ?? 0) - pos[0], (pair[1] ?? 0) - pos[1]);
                const dn = Math.hypot((pair[0] ?? 0) - neg[0], (pair[1] ?? 0) - neg[1]);
                return { index, confidence: Math.abs(dp - dn), assigned: dp < dn ? 1 : -1 };
            })
            .filter((entry): entry is { index: number; confidence: number; assigned: number } => entry !== null)
            .sort((a, b) => b.confidence - a.confidence || a.index - b.index)
            .filter((entry) => entry.confidence >= input.threshold)
            .slice(0, input.perRound);
        if (candidates.length === 0) {
            break;
        }
        for (const entry of candidates) {
            labels[entry.index] = entry.assigned;
        }
    }
    return labels;
}

describe("Self-Training", () => {
    it("matches an independent nearest-centroid replay", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta["labels"] as number[];
        expect(final).toEqual(reference(input));
    });

    it("never overwrites a true label and grows the labeled set", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const original = input.labels.map((value) => (value > 0 ? 1 : value < 0 ? -1 : 0));
        const final = frames[frames.length - 1]?.meta["labels"] as number[];
        original.forEach((value, index) => {
            if (value !== 0) {
                expect(final[index]).toBe(value);
            }
        });
        let previous = original.filter((value) => value !== 0).length;
        for (const frame of frames) {
            const labelled = Number(frame.meta["labelled"] ?? previous);
            if (frame.meta["phase"] === undefined && frame.meta["labelled"] !== undefined) {
                expect(labelled).toBeGreaterThanOrEqual(previous);
                previous = labelled;
            }
        }
        expect(final.filter((value) => value !== 0).length).toBeGreaterThanOrEqual(original.filter((value) => value !== 0).length);
    });

    it("reports centers that are the means of the final labeled points", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const labels = final?.["labels"] as number[];
        const positive = final?.["positive"] as number[];
        const negative = final?.["negative"] as number[];
        const mean = (cls: number): [number, number] => {
            let sx = 0;
            let sy = 0;
            let n = 0;
            input.points.forEach((pair, index) => {
                if (labels[index] === cls) {
                    sx += pair[0] ?? 0;
                    sy += pair[1] ?? 0;
                    n += 1;
                }
            });
            return n === 0 ? [0, 0] : [sx / n, sy / n];
        };
        const [px, py] = mean(1);
        const [nx, ny] = mean(-1);
        expect(positive[0]).toBeCloseTo(px, 10);
        expect(positive[1]).toBeCloseTo(py, 10);
        expect(negative[0]).toBeCloseTo(nx, 10);
        expect(negative[1]).toBeCloseTo(ny, 10);
    });

    it("recovers the two well-separated clusters", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const labels = frames[frames.length - 1]?.meta["labels"] as number[];
        const truth = input.points.map((pair) => ((pair[0] ?? 0) > 0 ? 1 : -1));
        let correct = 0;
        labels.forEach((value, index) => {
            if (value === truth[index]) {
                correct += 1;
            }
        });
        expect(correct / labels.length).toBeGreaterThanOrEqual(0.8);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
