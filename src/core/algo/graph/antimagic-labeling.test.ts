import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import antimagic from "./antimagic-labeling";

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

const VERTICES = ["A", "B", "C", "D"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "A"],
    ["A", "C"],
];

/** Independent oracle: recursive permutation search with a Set of sums. */
function oracle(): { exists: boolean; first: number[] | null } {
    const labels = EDGES.map((_, i) => i + 1);
    const permute = (rest: number[], prefix: number[]): number[] | null => {
        if (rest.length === 0) {
            const sums = new Map<string, number>(VERTICES.map((v) => [v, 0]));
            EDGES.forEach(([u, v], i) => {
                sums.set(u, sums.get(u)! + prefix[i]!);
                sums.set(v, sums.get(v)! + prefix[i]!);
            });
            const totals = [...sums.values()];
            return new Set(totals).size === totals.length ? [...prefix] : null;
        }
        for (let i = 0; i < rest.length; i += 1) {
            const found = permute(
                [...rest.slice(0, i), ...rest.slice(i + 1)],
                [...prefix, rest[i]!],
            );
            if (found) return found;
        }
        return null;
    };
    const first = permute(labels, []);
    return { exists: first !== null, first };
}

let cached: VisualFrame[] | null = null;

function frames(): VisualFrame[] {
    if (cached === null) {
        cached = [...antimagic.run(antimagic.defaultInput)];
    }
    return cached;
}

describe("AntimagicLabeling", () => {
    it("agrees with the independent permutation oracle", () => {
        const expected = oracle();
        const last = frames()[frames().length - 1]!;
        expect(last.meta.antimagic).toBe(expected.exists);
        if (expected.first) {
            expect(last.meta.labeling).toEqual(expected.first);
        }
    });

    it("returns a genuine labeling with distinct vertex sums", () => {
        const last = frames()[frames().length - 1]!;
        if (!last.meta.antimagic) return;
        const labeling = last.meta.labeling as number[];
        expect([...labeling].sort((a, b) => a - b)).toEqual(EDGES.map((_, i) => i + 1));
        const sums = new Map<string, number>(VERTICES.map((v) => [v, 0]));
        EDGES.forEach(([u, v], i) => {
            sums.set(u, sums.get(u)! + labeling[i]!);
            sums.set(v, sums.get(v)! + labeling[i]!);
        });
        const totals = [...sums.values()];
        expect(new Set(totals).size).toBe(totals.length);
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = antimagic.pseudocode!.length;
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
        for (let line = 0; line < antimagic.pseudocode!.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = [...antimagic.run(antimagic.defaultInput)];
        const second = [...antimagic.run(antimagic.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
