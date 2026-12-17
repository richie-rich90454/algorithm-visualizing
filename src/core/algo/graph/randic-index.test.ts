import { describe, expect, it } from "vitest";
import randic from "./randic-index";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

const VERTICES = [0, 1, 2, 3, 4];
const EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 0],
    [2, 3],
    [3, 4],
];

/** Independent oracle: recompute degrees from the edge list and sum the terms. */
function oracle(): number {
    const degree = new Map<number, number>(VERTICES.map((v) => [v, 0]));
    for (const [a, b] of EDGES) {
        degree.set(a, (degree.get(a) ?? 0) + 1);
        degree.set(b, (degree.get(b) ?? 0) + 1);
    }
    let total = 0;
    for (const [a, b] of EDGES) {
        total += 1 / Math.sqrt((degree.get(a) as number) * (degree.get(b) as number));
    }
    return total;
}

function frames() {
    return [...randic.run(randic.defaultInput)];
}

describe("RandicIndex", () => {
    it("matches the direct degree oracle", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        expect(last.meta.randic as number).toBeCloseTo(oracle(), 6);
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = randic.pseudocode!.length;
        expect(lines).toBeGreaterThanOrEqual(5);
        expect(lines).toBeLessThanOrEqual(12);
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < randic.pseudocode!.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
