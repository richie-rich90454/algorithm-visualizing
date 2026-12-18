import { describe, expect, it } from "vitest";
import cochromatic from "./cochromatic-number";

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

/** Independent oracle: enumerate every set partition and keep the smallest valid one. */
function oracle(): number {
    const n = VERTICES.length;
    const adjacent = (a: number, b: number): boolean =>
        EDGES.some(([u, v]) => (u === a && v === b) || (u === b && v === a));
    const good = (block: number[]): boolean => {
        let clique = true;
        let independent = true;
        for (let i = 0; i < block.length; i += 1) {
            for (let j = i + 1; j < block.length; j += 1) {
                if (adjacent(block[i]!, block[j]!)) independent = false;
                else clique = false;
            }
        }
        return clique || independent;
    };
    let best = n;
    const blocks: number[][] = [];
    const rec = (vertex: number): void => {
        if (vertex === n) {
            if (blocks.every(good)) best = Math.min(best, blocks.length);
            return;
        }
        for (const block of blocks) {
            block.push(vertex);
            rec(vertex + 1);
            block.pop();
        }
        blocks.push([vertex]);
        rec(vertex + 1);
        blocks.pop();
    };
    rec(0);
    return best;
}

function frames() {
    return [...cochromatic.run(cochromatic.defaultInput)];
}

describe("CochromaticNumber", () => {
    it("matches the exhaustive partition oracle", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        expect(last.meta.cochromatic).toBe(oracle());
        expect(last.meta.cochromatic).toBe(3);
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = cochromatic.pseudocode!.length;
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
        for (let line = 0; line < cochromatic.pseudocode!.length; line += 1) {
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
