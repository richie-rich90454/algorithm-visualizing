import { describe, expect, it } from "vitest";
import zagreb from "./zagreb-index";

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
    [2, 3],
    [3, 0],
    [0, 2],
    [3, 4],
];

/** Independent oracle: degree sums computed directly from the edge list. */
function oracle(): { m1: number; m2: number } {
    const degree = new Map<number, number>(VERTICES.map((v) => [v, 0]));
    for (const [a, b] of EDGES) {
        degree.set(a, (degree.get(a) ?? 0) + 1);
        degree.set(b, (degree.get(b) ?? 0) + 1);
    }
    let m1 = 0;
    for (const value of degree.values()) m1 += value * value;
    let m2 = 0;
    for (const [a, b] of EDGES) m2 += (degree.get(a) as number) * (degree.get(b) as number);
    return { m1, m2 };
}

function frames() {
    return [...zagreb.run(zagreb.defaultInput)];
}

describe("ZagrebIndices", () => {
    it("matches the direct degree oracle", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        const expected = oracle();
        expect(last.meta.m1).toBe(expected.m1);
        expect(last.meta.m2).toBe(expected.m2);
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = zagreb.pseudocode!.length;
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
        for (let line = 0; line < zagreb.pseudocode!.length; line += 1) {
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
