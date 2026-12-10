/** nice-treewidth-independent-set-dp.test.ts - Bag DP against exhaustive subset search. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./nice-treewidth-independent-set-dp";

type Edge = [string, string];
interface Input { vertices: string[]; edges: Edge[]; bags: string[][]; parent: Array<number | null> }

function popcount(mask: number): number {
    let count = 0;
    for (let x = mask; x; x &= x - 1) count += 1;
    return count;
}

/** Exhaustively test every vertex subset for independence. */
function brute(input: Input): number {
    const edges = new Set(input.edges.map(([u, v]) => (u < v ? `${u}|${v}` : `${v}|${u}`)));
    const n = input.vertices.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let independent = true;
        for (let i = 0; i < n && independent; i += 1) {
            if (((mask >> i) & 1) === 0) continue;
            for (let j = i + 1; j < n; j += 1) {
                if (((mask >> j) & 1) === 0) continue;
                const u = input.vertices[i] ?? "";
                const v = input.vertices[j] ?? "";
                if (edges.has(u < v ? `${u}|${v}` : `${v}|${u}`)) {
                    independent = false;
                    break;
                }
            }
        }
        if (independent) best = Math.max(best, popcount(mask));
    }
    return best;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[], bags: number): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("tree");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe(bags);
        expect(f.meta).toBeDefined();
    });
}

describe("Treewidth independent set DP", () => {
    it("matches exhaustive subset search", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["A", "B", "C", "D"],
                edges: [["A", "B"], ["A", "C"], ["B", "C"], ["B", "D"], ["C", "D"]],
                bags: [["B", "C"], ["A", "B", "C"], ["B", "C", "D"]],
                parent: [null, 0, 0],
            },
            {
                vertices: ["A", "B", "C"],
                edges: [["A", "B"], ["B", "C"], ["A", "C"]],
                bags: [["A", "B", "C"]],
                parent: [null],
            },
            {
                vertices: ["A", "B", "C", "D", "E"],
                edges: [["A", "B"], ["B", "C"], ["C", "D"], ["D", "E"], ["A", "D"]],
                bags: [["A", "B", "D"], ["B", "C", "D"], ["C", "D", "E"]],
                parent: [null, 0, 1],
            },
        ];
        for (const input of cases) {
            const fs = frames(input);
            shapes(fs, input.bags.length);
            expect(fs[fs.length - 1]?.meta["answer"]).toBe(brute(input));
        }
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode ?? []).length; line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        const g = mod.run(mod.defaultInput);
        for (const _f of g) { /* drain */ }
        expect(g.next().done).toBe(true);
    });
});
