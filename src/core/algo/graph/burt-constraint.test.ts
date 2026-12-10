import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import burtConstraint from "./burt-constraint";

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

/** Independent oracle: build the P matrix first, then evaluate the formula. */
function referenceConstraint(graph: Record<string, string[]>): Record<string, number> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const n = labels.length;
    const index = new Map(labels.map((v, i) => [v, i]));
    const a = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (const [from, targets] of Object.entries(graph)) {
        for (const to of targets) {
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            if (i !== j) {
                a[i]![j] = 1;
                a[j]![i] = 1;
            }
        }
    }
    const p = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        const d = a[i]!.reduce((s, x) => s + x, 0);
        for (let j = 0; j < n; j += 1) {
            p[i]![j] = d === 0 ? 0 : (a[i]![j] as number) / d;
        }
    }
    const result: Record<string, number> = {};
    for (let i = 0; i < n; i += 1) {
        let total = 0;
        for (let j = 0; j < n; j += 1) {
            if (a[i]![j] === 0) {
                continue;
            }
            let indirect = 0;
            for (let q = 0; q < n; q += 1) {
                if (q !== i && q !== j) {
                    indirect += (p[i]![q] as number) * (p[q]![j] as number);
                }
            }
            total += ((p[i]![j] as number) + indirect) ** 2;
        }
        result[labels[i] as string] = total;
    }
    return result;
}

function collect(input: unknown): VisualFrame[] {
    return [...burtConstraint.run(input)];
}

describe("Burt's Constraint", () => {
    it("matches an independent matrix-form oracle", () => {
        const graph = (burtConstraint.defaultInput as { graph: Record<string, string[]> }).graph;
        const expected = referenceConstraint(graph);
        const frames = collect(burtConstraint.defaultInput);
        const last = frames[frames.length - 1];
        const actual = last?.meta.constraints as Record<string, number>;
        for (const [label, value] of Object.entries(expected)) {
            expect(actual[label] as number).toBeCloseTo(value, 9);
        }
    });

    it("reproduces the closed forms for stars, dyads, and isolates", () => {
        const star = collect({ graph: { H: ["A", "B", "C"], A: ["H"], B: ["H"], C: ["H"] } });
        const starConstraints = star[star.length - 1]?.meta.constraints as Record<string, number>;
        expect(starConstraints.H).toBeCloseTo(1 / 3, 12);
        expect(starConstraints.A).toBeCloseTo(1, 12);

        const dyad = collect({ graph: { A: ["B"], B: ["A"] } });
        const dyadConstraints = dyad[dyad.length - 1]?.meta.constraints as Record<string, number>;
        expect(dyadConstraints.A).toBeCloseTo(1, 12);
        expect(dyadConstraints.B).toBeCloseTo(1, 12);

        const isolate = collect({ graph: { A: [] } });
        const isolateConstraints = isolate[isolate.length - 1]?.meta.constraints as Record<
            string,
            number
        >;
        expect(isolateConstraints.A).toBe(0);
    });

    it("reports the average as the mean of the per-vertex constraints", () => {
        const frames = collect(burtConstraint.defaultInput);
        const last = frames[frames.length - 1];
        const values = Object.values(last?.meta.constraints as Record<string, number>);
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        expect(last?.meta.average as number).toBeCloseTo(mean, 12);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(burtConstraint.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(burtConstraint.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(burtConstraint.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(burtConstraint.defaultInput).length;
        expect(count).toBeLessThan(500);
        expect(JSON.stringify(collect(burtConstraint.defaultInput))).toBe(
            JSON.stringify(collect(burtConstraint.defaultInput)),
        );
    });
});
