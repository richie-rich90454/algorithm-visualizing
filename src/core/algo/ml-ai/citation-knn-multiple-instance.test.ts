/**
 * citation-knn-multiple-instance.test.ts - Independent distance matrix oracle,
 * neighbor sets, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./citation-knn-multiple-instance";
import type { VisualFrame } from "@/types";

type Point = [number, number];

interface Bag {
    points: Point[];
    label: number;
}

interface Input {
    bags: Bag[];
    testBag: Point[];
    k: number;
}

function oracleDistance(left: Point[], right: Point[]): number {
    let best = Infinity;
    for (const a of left) {
        for (const b of right) {
            best = Math.min(best, Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2));
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number(frame.meta["prediction"])).toBeGreaterThanOrEqual(0);
        expect(Number(frame.meta["prediction"])).toBeLessThanOrEqual(1);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Citation-kNN (Multiple-Instance Learning)", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent distance matrix, reference set, and citer set", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const n = input.bags.length;
        const toTest = input.bags.map((bag) => oracleDistance(bag.points, input.testBag));
        const references = toTest
            .map((value, index) => ({ value, index }))
            .sort((a, b) => a.value - b.value || a.index - b.index)
            .slice(0, input.k)
            .map((entry) => entry.index)
            .sort((a, b) => a - b);
        const citers: number[] = [];
        for (let i = 0; i < n; i += 1) {
            const neighbors = [
                { value: oracleDistance(input.bags[i]?.points ?? [], input.testBag), index: -1 },
            ];
            for (let j = 0; j < n; j += 1) {
                if (j !== i) {
                    neighbors.push({
                        value: oracleDistance(
                            input.bags[i]?.points ?? [],
                            input.bags[j]?.points ?? [],
                        ),
                        index: j,
                    });
                }
            }
            neighbors.sort((a, b) => a.value - b.value || a.index - b.index);
            if (neighbors.slice(0, input.k).some((entry) => entry.index === -1)) {
                citers.push(i);
            }
        }
        const final = frames[frames.length - 1];
        const reportedReferences = String(final?.meta["references"])
            .split(",")
            .filter((value) => value.length > 0)
            .map(Number)
            .sort((a, b) => a - b);
        const reportedCiters = String(final?.meta["citers"])
            .split(",")
            .filter((value) => value.length > 0)
            .map(Number)
            .sort((a, b) => a - b);
        expect(reportedReferences).toEqual(references);
        expect(reportedCiters).toEqual(citers);
        const participants = [...new Set([...references, ...citers])];
        const vote = participants.reduce(
            (sum, index) => sum + (input.bags[index]?.label === 1 ? 1 : -1),
            0,
        );
        expect(Number(final?.meta["vote"])).toBe(vote);
        expect(Number(final?.meta["prediction"])).toBe(vote >= 0 ? 1 : 0);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(input)]);
        const second = JSON.stringify([...mod.run(input)]);
        expect(first).toBe(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });

    it("counts a bag that is both a reference and a citer only once in the vote", () => {
        const bags: Bag[] = [
            { points: [[0, 0]], label: 0 },
            { points: [[0.1, 0]], label: 1 },
            { points: [[0.2, 0]], label: 0 },
        ];
        const frames = [...mod.run({ bags, testBag: [[0.05, 0]], k: 1 })];
        const final = frames[frames.length - 1]!;
        expect(String(final.meta["references"]).split(",")).toContain("0");
        expect(String(final.meta["citers"]).split(",")).toContain("0");
        expect(Number(final.meta["vote"])).toBe(0);
    });
});
