import { describe, expect, it } from "vitest";
import cluster from "./cluster-vertex-deletion";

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
    [3, 4],
];

/** Independent oracle: try every deletion set by size, keep the first that is a cluster graph. */
function oracle(): number {
    const adjacent = (a: number, b: number): boolean =>
        EDGES.some(([u, v]) => (u === a && v === b) || (u === b && v === a));
    const isCluster = (alive: number[]): boolean => {
        for (const v of alive) {
            const neighbors = alive.filter((x) => x !== v && adjacent(v, x));
            for (let i = 0; i < neighbors.length; i += 1) {
                for (let j = i + 1; j < neighbors.length; j += 1) {
                    if (!adjacent(neighbors[i]!, neighbors[j]!)) return false;
                }
            }
        }
        return true;
    };
    const n = VERTICES.length;
    for (let size = 0; size <= n; size += 1) {
        for (let mask = 0; mask < 1 << n; mask += 1) {
            const removed = VERTICES.filter((_, i) => (mask >> i) & 1);
            if (removed.length !== size) continue;
            const alive = VERTICES.filter((v) => !removed.includes(v));
            if (isCluster(alive)) return size;
        }
    }
    return n;
}

function frames() {
    return [...cluster.run(cluster.defaultInput)];
}

describe("ClusterVertexDeletion", () => {
    it("matches the exhaustive deletion oracle", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        expect(last.meta.minimum).toBe(oracle());
        expect(last.meta.minimum).toBe(1);
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = cluster.pseudocode!.length;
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
        for (let line = 0; line < cluster.pseudocode!.length; line += 1) {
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
