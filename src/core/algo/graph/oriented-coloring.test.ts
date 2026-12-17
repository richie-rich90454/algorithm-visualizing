/**
 * oriented-coloring.test.ts - Brute-force oriented-chromatic oracle, witness
 * validation, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./oriented-coloring";
import type { VisualFrame } from "@/types";

type Arc = [string, string];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function setup(arcs: Arc[]): { labels: string[]; pairs: Array<[string, string]> } {
    const seen = new Set<string>();
    const pairs: Array<[string, string]> = [];
    const labels = new Set<string>();
    for (const [from, to] of arcs) {
        labels.add(from);
        labels.add(to);
        const key = [from, to].sort().join("|");
        if (from !== to && !seen.has(key)) {
            seen.add(key);
            pairs.push([from, to]);
        }
    }
    return { labels: [...labels].sort(), pairs };
}

function isOrientedColoring(arcs: Arc[], coloring: Record<string, number>): boolean {
    const { pairs } = setup(arcs);
    for (const [a, b] of pairs) {
        if (coloring[a] === undefined || coloring[b] === undefined) return false;
        if (coloring[a] === coloring[b]) return false;
    }
    for (let i = 0; i < pairs.length; i += 1) {
        for (let j = i + 1; j < pairs.length; j += 1) {
            const [a, b] = pairs[i] as [string, string];
            const [c, d] = pairs[j] as [string, string];
            const colorsAB = [coloring[a], coloring[b]].sort().join("|");
            const colorsCD = [coloring[c], coloring[d]].sort().join("|");
            if (colorsAB !== colorsCD) continue;
            const dirAB =
                coloring[a] === Math.min(coloring[a] as number, coloring[b] as number) ? 0 : 1;
            const dirCD =
                coloring[c] === Math.min(coloring[c] as number, coloring[d] as number) ? 0 : 1;
            if (dirAB !== dirCD) return false;
        }
    }
    return true;
}

function bruteForce(arcs: Arc[]): number {
    const { labels } = setup(arcs);
    for (let k = 1; k <= labels.length; k += 1) {
        const total = k ** labels.length;
        for (let code = 0; code < total; code += 1) {
            let rest = code;
            const coloring: Record<string, number> = {};
            for (const label of labels) {
                coloring[label] = (rest % k) + 1;
                rest = Math.floor(rest / k);
            }
            if (isOrientedColoring(arcs, coloring)) return k;
        }
    }
    return labels.length;
}

describe("Oriented Coloring", () => {
    it("matches brute force on several oriented graphs", () => {
        const graphs: Arc[][] = [
            (mod.defaultInput as { arcs: Arc[] }).arcs,
            [
                ["A", "B"],
                ["A", "C"],
                ["B", "C"],
            ],
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "A"],
            ],
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "A"],
                ["A", "C"],
            ],
            [["A", "B"]],
        ];
        for (const arcs of graphs) {
            const frames = collect({ arcs });
            const last = frames.at(-1)!;
            expect(last.meta["bestK"]).toBe(bruteForce(arcs));
            expect(
                isOrientedColoring(arcs, last.meta["assignment"] as Record<string, number>),
            ).toBe(true);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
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
