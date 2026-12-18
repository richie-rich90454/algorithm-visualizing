import { describe, expect, it } from "vitest";
import estrada from "./estrada-index";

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
    [4, 0],
];

/** Independent oracle: trace(exp(A)) from the Taylor series sum A^k / k!. */
function oracle(): number {
    const n = VERTICES.length;
    const a = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    for (const [u, v] of EDGES) {
        a[u]![v] = 1;
        a[v]![u] = 1;
    }
    const multiply = (x: number[][], y: number[][]): number[][] => {
        const out = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                let sum = 0;
                for (let k = 0; k < n; k += 1) sum += x[i]![k]! * y[k]![j]!;
                out[i]![j] = sum;
            }
        }
        return out;
    };
    let power: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    let factorial = 1;
    let total = 0;
    for (let k = 0; k <= 80; k += 1) {
        if (k > 0) {
            power = multiply(power, a);
            factorial *= k;
        }
        let trace = 0;
        for (let i = 0; i < n; i += 1) trace += power[i]![i]!;
        total += trace / factorial;
    }
    return total;
}

function frames() {
    return [...estrada.run(estrada.defaultInput)];
}

describe("EstradaIndex", () => {
    it("matches the Taylor-series oracle", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        expect(last.meta.estrada as number).toBeCloseTo(oracle(), 4);
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = estrada.pseudocode!.length;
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
        for (let line = 0; line < estrada.pseudocode!.length; line += 1) {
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
