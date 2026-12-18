import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import profile from "./graph-profile-exact";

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

/** Independent oracle: build the adjacency matrix and scan each row. */
function oracle(): { min: number; orderings: number } {
    const n = VERTICES.length;
    const index = new Map(VERTICES.map((vertex, i) => [vertex, i]));
    const matrix = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [u, v] of EDGES) {
        const i = index.get(u)!;
        const j = index.get(v)!;
        matrix[i]![j] = true;
        matrix[j]![i] = true;
    }
    const permute = (prefix: number[], rest: number[]): number => {
        if (rest.length === 0) {
            let total = 0;
            for (let pos = 0; pos < prefix.length; pos += 1) {
                let width = 0;
                for (let other = pos + 1; other < prefix.length; other += 1) {
                    if (matrix[prefix[pos]!]![prefix[other]!]) width = other - pos;
                }
                total += width;
            }
            return total;
        }
        let best = Number.POSITIVE_INFINITY;
        for (let i = 0; i < rest.length; i += 1) {
            best = Math.min(
                best,
                permute([...prefix, rest[i]!], [...rest.slice(0, i), ...rest.slice(i + 1)]),
            );
        }
        return best;
    };
    let count = 1;
    for (let i = 2; i <= n; i += 1) count *= i;
    return {
        min: permute(
            [],
            VERTICES.map((_, i) => i),
        ),
        orderings: count,
    };
}

let cached: VisualFrame[] | null = null;

function frames(): VisualFrame[] {
    if (cached === null) {
        cached = [...profile.run(profile.defaultInput)];
    }
    return cached;
}

describe("GraphProfileExact", () => {
    it("matches the matrix-scan oracle", () => {
        const expected = oracle();
        const last = frames()[frames().length - 1]!;
        expect(last.meta.bestProfile).toBe(expected.min);
        expect(last.meta.orderings).toBe(expected.orderings);
    });

    it("the reported ordering really has the reported profile", () => {
        const last = frames()[frames().length - 1]!;
        const ordering = last.meta.bestOrdering as string[];
        const position = new Map(ordering.map((vertex, i) => [vertex, i]));
        let total = 0;
        for (let i = 0; i < ordering.length; i += 1) {
            const vertex = ordering[i]!;
            let farthest = i;
            for (const [u, v] of EDGES) {
                if (u === vertex) farthest = Math.max(farthest, position.get(v)!);
                if (v === vertex) farthest = Math.max(farthest, position.get(u)!);
            }
            total += farthest - i;
        }
        expect(total).toBe(last.meta.bestProfile);
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = profile.pseudocode!.length;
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
        for (let line = 0; line < profile.pseudocode!.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = [...profile.run(profile.defaultInput)];
        const second = [...profile.run(profile.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
