/**
 * tree-rainbow-domination-dp.test.ts - Exhaustive assignment oracle, witness
 * validation, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-rainbow-domination-dp";
import type { VisualFrame } from "@/types";

interface Input {
    edges: Array<[string, string]>;
    root?: string;
    colors?: number;
}

function popcount(value: number): number {
    let count = 0;
    let x = value;
    while (x > 0) {
        count += x & 1;
        x >>>= 1;
    }
    return count;
}

/** Independent oracle: try every assignment of color subsets. */
function bruteForce(input: Input): number {
    const labels = [...new Set(input.edges.flatMap(([a, b]) => [a, b]))].sort();
    const colors = input.colors ?? 2;
    const full = (1 << colors) - 1;
    const neighbors: Record<string, string[]> = {};
    for (const label of labels) neighbors[label] = [];
    for (const [a, b] of input.edges) {
        neighbors[a]!.push(b);
        neighbors[b]!.push(a);
    }
    const base = full + 1;
    const total = base ** labels.length;
    let best = Number.POSITIVE_INFINITY;
    for (let code = 0; code < total; code += 1) {
        const assignment: Record<string, number> = {};
        let rest = code;
        let cost = 0;
        for (const label of labels) {
            assignment[label] = rest % base;
            cost += popcount(rest % base);
            rest = Math.floor(rest / base);
        }
        if (cost >= best) continue;
        let valid = true;
        for (const label of labels) {
            for (let color = 0; color < colors && valid; color += 1) {
                const bit = 1 << color;
                const covered =
                    ((assignment[label] as number) & bit) !== 0 ||
                    neighbors[label]!.some((other) => ((assignment[other] as number) & bit) !== 0);
                if (!covered) valid = false;
            }
            if (!valid) break;
        }
        if (valid) best = cost;
    }
    return best;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Tree Rainbow Domination DP", () => {
    it("matches brute force on several trees", () => {
        const inputs: Input[] = [
            { edges: [["A", "B"], ["A", "C"], ["B", "D"], ["B", "E"], ["C", "F"]], root: "A", colors: 2 },
            { edges: [["A", "B"], ["B", "C"]], root: "A", colors: 2 },
            { edges: [["R", "X"], ["R", "Y"], ["R", "Z"]], root: "R", colors: 2 },
            { edges: [["A", "B"], ["B", "C"], ["C", "D"], ["D", "E"]], root: "C", colors: 2 },
            { edges: [["A", "B"], ["A", "C"], ["A", "D"]], root: "A", colors: 3 },
        ];
        for (const input of inputs) {
            const last = collect(input).at(-1)!;
            expect(last.meta["cost"]).toBe(bruteForce(input));
        }
    });

    it("returns an assignment that dominates every vertex in every color", () => {
        const input = mod.defaultInput as Input;
        const last = collect().at(-1)!;
        const assignment = last.meta["assignment"] as Record<string, number>;
        const colors = input.colors ?? 2;
        const neighbors: Record<string, string[]> = {};
        for (const [a, b] of input.edges) {
            (neighbors[a] ??= []).push(b);
            (neighbors[b] ??= []).push(a);
        }
        for (const vertex of Object.keys(assignment)) {
            for (let color = 0; color < colors; color += 1) {
                const bit = 1 << color;
                const covered =
                    ((assignment[vertex] as number) & bit) !== 0 ||
                    (neighbors[vertex] ?? []).some((other) => ((assignment[other] as number) & bit) !== 0);
                expect(covered).toBe(true);
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
