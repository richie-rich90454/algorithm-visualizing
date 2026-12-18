import { describe, expect, it } from "vitest";
import szeged from "./szeged-index";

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

/** Independent oracle: Floyd-Warshall distances, then the Szeged definition. */
function oracle(): number {
    const n = VERTICES.length;
    const dist = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : Number.POSITIVE_INFINITY)),
    );
    for (const [a, b] of EDGES) {
        dist[a]![b] = 1;
        dist[b]![a] = 1;
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                if ((dist[i]![k] as number) + (dist[k]![j] as number) < (dist[i]![j] as number)) {
                    dist[i]![j] = (dist[i]![k] as number) + (dist[k]![j] as number);
                }
            }
        }
    }
    let total = 0;
    for (const [a, b] of EDGES) {
        let nearA = 0;
        let nearB = 0;
        for (let x = 0; x < n; x += 1) {
            if ((dist[x]![a] as number) < (dist[x]![b] as number)) nearA += 1;
            else if ((dist[x]![b] as number) < (dist[x]![a] as number)) nearB += 1;
        }
        total += nearA * nearB;
    }
    return total;
}

function frames() {
    return [...szeged.run(szeged.defaultInput)];
}

describe("SzegedIndex", () => {
    it("matches the Floyd-Warshall oracle", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        expect(last.meta.szeged).toBe(oracle());
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = szeged.pseudocode!.length;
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
        for (let line = 0; line < szeged.pseudocode!.length; line += 1) {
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
