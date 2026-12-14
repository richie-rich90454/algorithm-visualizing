/**
 * davies-bouldin-index.test.ts - Independent centroid/scatter/worst-ratio
 * oracle, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./davies-bouldin-index";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    labels: number[];
}

function dist(p: number[], q: number[]): number {
    return Math.sqrt((p[0]! - q[0]!) ** 2 + (p[1]! - q[1]!) ** 2);
}

/** Independent recomputation of the Davies-Bouldin index. */
function oracle(input: Input): { db: number; scatters: number[]; worst: number[] } {
    const k = Math.max(...input.labels) + 1;
    const centroids = Array.from({ length: k }, (_, c) => {
        const members = input.points.filter((_, i) => input.labels[i] === c);
        const sx = members.reduce((acc, p) => acc + (p[0] ?? 0), 0) / members.length;
        const sy = members.reduce((acc, p) => acc + (p[1] ?? 0), 0) / members.length;
        return [sx, sy];
    });
    const scatters = Array.from({ length: k }, (_, c) => {
        const members = input.points.filter((_, i) => input.labels[i] === c);
        return (
            members.reduce((acc, p) => acc + dist(p, centroids[c] ?? [0, 0]), 0) / members.length
        );
    });
    const worst = Array.from({ length: k }, (_, i) => {
        let best = 0;
        for (let j = 0; j < k; j += 1) {
            if (j === i) continue;
            best = Math.max(
                best,
                ((scatters[i] ?? 0) + (scatters[j] ?? 0)) /
                    dist(centroids[i] ?? [0, 0], centroids[j] ?? [0, 0]),
            );
        }
        return best;
    });
    return { db: worst.reduce((acc, value) => acc + value, 0) / k, scatters, worst };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.every((entity) => typeof entity.metadata["row"] === "number")).toBe(
            true,
        );
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Davies-Bouldin Index", () => {
    it("matches the independent recomputation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const expected = oracle(input);
        expect(Number(final?.["db"])).toBeCloseTo(expected.db, 9);
        const scatters = final?.["scatters"] as number[];
        const worst = final?.["worst"] as number[];
        scatters.forEach((value, i) => {
            expect(value).toBeCloseTo(expected.scatters[i] ?? 0, 9);
            expect(worst[i] ?? 0).toBeCloseTo(expected.worst[i] ?? 0, 9);
        });
    });

    it("keeps the index nonnegative and the scatter finite", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const db = frame.meta["db"];
            if (typeof db === "number") expect(db).toBeGreaterThanOrEqual(0);
            const scatter = frame.meta["scatter"];
            if (typeof scatter === "number") {
                expect(Number.isFinite(scatter)).toBe(true);
                expect(scatter).toBeGreaterThanOrEqual(0);
            }
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
