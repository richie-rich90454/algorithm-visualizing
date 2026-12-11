/** sethi-ullman-register-numbering.test.ts - Ershov numbers against an independent recursion. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sethi-ullman-register-numbering";

type Input = { parentMap: Record<string, string | null>; ids: string[] };

/** Independent post-order Ershov-number computation from parent pointers. */
function oracle({ parentMap, ids }: Input): number {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [child, parent] of Object.entries(parentMap)) {
        if (parent) children.get(parent)?.push(child);
    }
    const root = ids.find((id) => !Object.keys(parentMap).includes(id)) ?? ids[0] ?? "";
    const visit = (node: string): number => {
        const kids = children.get(node) ?? [];
        if (kids.length === 0) return 1;
        const values = kids.map(visit).sort((a, b) => b - a);
        const [first = 1, second = 0] = values;
        return first === second ? first + 1 : first;
    };
    return visit(root);
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThanOrEqual(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("tree");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber).toBeDefined();
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.meta).toBeDefined();
    });
}

describe("Sethi-Ullman register numbering", () => {
    it("matches the independent Ershov-number recursion", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            { parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C" }, ids: ["A", "B", "C", "D", "E", "F"] },
            { parentMap: { B: "A", C: "B", D: "C" }, ids: ["A", "B", "C", "D"] },
            { parentMap: {}, ids: ["A"] },
        ];
        for (const input of cases) {
            const fs = frames(input);
            shapes(fs);
            expect(fs[fs.length - 1]?.meta["registers"]).toBe(oracle(input));
        }
    });

    it("reports the expected need for the default expression tree", () => {
        const fs = frames(mod.defaultInput);
        expect(fs[fs.length - 1]?.meta["registers"]).toBe(3);
        const lines = new Set(fs.map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode ?? []).length; line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify(frames(mod.defaultInput));
        const second = JSON.stringify(frames(mod.defaultInput));
        expect(first).toBe(second);
        const g = mod.run(mod.defaultInput);
        for (const _f of g) { /* drain */ }
        expect(g.next().done).toBe(true);
    });
});
