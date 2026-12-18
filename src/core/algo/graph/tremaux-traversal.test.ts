import { describe, expect, it } from "vitest";
import tremaux from "./tremaux-traversal";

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

const VERTICES = [0, 1, 2, 3, 4, 5];
const EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 0],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 3],
];

/** Independent oracle: plain BFS reachability from the entrance. */
function reachable(): Set<number> {
    const adjacency = new Map<number, number[]>(VERTICES.map((v) => [v, []]));
    for (const [a, b] of EDGES) {
        adjacency.get(a)!.push(b);
        adjacency.get(b)!.push(a);
    }
    const seen = new Set<number>([0]);
    const queue = [0];
    for (let head = 0; head < queue.length; head += 1) {
        for (const next of adjacency.get(queue[head]!)!) {
            if (!seen.has(next)) {
                seen.add(next);
                queue.push(next);
            }
        }
    }
    return seen;
}

function frames() {
    return [...tremaux.run(tremaux.defaultInput)];
}

describe("TremauxTraversal", () => {
    it("visits exactly the reachable junctions and retires every passage", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        expect(new Set((last.meta.visited as string[]).map(Number))).toEqual(reachable());
        expect(last.meta.reached).toBe(reachable().size);
        const marks = last.meta.marks as Record<string, number>;
        for (const value of Object.values(marks)) {
            expect(value).toBe(2);
        }
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = tremaux.pseudocode!.length;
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
        for (let line = 0; line < tremaux.pseudocode!.length; line += 1) {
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
