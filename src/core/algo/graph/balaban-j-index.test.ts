import { describe, expect, it } from "vitest";
import balaban from "./balaban-j-index";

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
    [2, 3],
    [3, 0],
    [0, 2],
    [3, 4],
    [4, 5],
];

/** Independent oracle: Floyd-Warshall distances, then the Balaban formula. */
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
                const through = (dist[i]![k] as number) + (dist[k]![j] as number);
                if (through < (dist[i]![j] as number)) dist[i]![j] = through;
            }
        }
    }
    const s = VERTICES.map((i) => VERTICES.reduce((acc, j) => acc + (dist[i]![j] as number), 0));
    const q = EDGES.length;
    const mu = q - n + 1;
    let sum = 0;
    for (const [a, b] of EDGES) sum += 1 / Math.sqrt(s[a]! * s[b]!);
    return (q / (mu + 1)) * sum;
}

function frames() {
    return [...balaban.run(balaban.defaultInput)];
}

describe("BalabanJIndex", () => {
    it("matches the Floyd-Warshall oracle", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        expect(last.meta.balabanJ as number).toBeCloseTo(oracle(), 6);
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = balaban.pseudocode!.length;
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
        for (let line = 0; line < balaban.pseudocode!.length; line += 1) {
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
