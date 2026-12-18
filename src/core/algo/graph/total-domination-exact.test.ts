import { describe, expect, it } from "vitest";
import totalDomination from "./total-domination-exact";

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

const VERTICES = ["A", "B", "C", "D", "E", "F"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "A"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["F", "D"],
];

/** Independent oracle: bitmask enumeration over every vertex subset. */
function oracle(): { min: number; optimal: string[][] } {
    const index = new Map(VERTICES.map((vertex, i) => [vertex, i]));
    const neighbors = VERTICES.map(() => 0);
    for (const [u, v] of EDGES) {
        const i = index.get(u)!;
        const j = index.get(v)!;
        neighbors[i] |= 1 << j;
        neighbors[j] |= 1 << i;
    }
    let min = Number.POSITIVE_INFINITY;
    const optimal: string[][] = [];
    for (let mask = 0; mask < 1 << VERTICES.length; mask += 1) {
        const dominatesAll = VERTICES.every((_, v) => (neighbors[v]! & mask) !== 0);
        if (!dominatesAll) continue;
        const size = mask.toString(2).split("1").length - 1;
        if (size < min) {
            min = size;
            optimal.length = 0;
        }
        if (size === min) {
            optimal.push(VERTICES.filter((_, v) => (mask & (1 << v)) !== 0));
        }
    }
    return { min, optimal };
}

function frames() {
    return [...totalDomination.run(totalDomination.defaultInput)];
}

describe("TotalDominationExact", () => {
    it("matches the exhaustive subset oracle", () => {
        const { min, optimal } = oracle();
        const last = frames()[frames().length - 1]!;
        expect(last.meta.totalDominationNumber).toBe(min);
        const reported = (last.meta.optimal as string[]).slice().sort();
        expect(
            optimal.map((set) => set.slice().sort()).some((set) => set.join() === reported.join()),
        ).toBe(true);
    });

    it("reports a set that is genuinely totally dominating", () => {
        const last = frames()[frames().length - 1]!;
        const chosen = new Set(last.meta.optimal as string[]);
        for (const vertex of VERTICES) {
            const dominated = EDGES.some(
                ([u, v]) => (u === vertex && chosen.has(v)) || (v === vertex && chosen.has(u)),
            );
            expect(dominated).toBe(true);
        }
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = totalDomination.pseudocode!.length;
        expect(lines).toBeGreaterThanOrEqual(5);
        expect(lines).toBeLessThanOrEqual(12);
        for (const frame of frames()) {
            expect(frame.entities.length).toBe(VERTICES.length);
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
        for (let line = 0; line < totalDomination.pseudocode!.length; line += 1) {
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
