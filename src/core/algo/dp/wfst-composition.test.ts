/** wfst-composition.test.ts - Independent path-enumeration oracle. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./wfst-composition";

interface Arc {
    from: number;
    to: number;
    input: string;
    output: string;
    weight: number;
}

interface Wfst {
    states: number;
    start: number;
    finals: number[];
    arcs: Arc[];
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function final(input: unknown): VisualFrame {
    const fs = frames(input);
    return fs[fs.length - 1] as VisualFrame;
}

/** Enumerate paths of a transducer directly, without building a product. */
function paths(machine: Wfst, maxArcs: number): { input: string; output: string; weight: number }[] {
    const results: { input: string; output: string; weight: number }[] = [];
    const visit = (state: number, input: string, output: string, weight: number, depth: number): void => {
        if (machine.finals.includes(state)) {
            results.push({ input, output, weight });
        }
        if (depth === maxArcs) {
            return;
        }
        for (const arc of machine.arcs) {
            if (arc.from === state) {
                visit(arc.to, input + arc.input, output + arc.output, weight + arc.weight, depth + 1);
            }
        }
    };
    visit(machine.start, "", "", 0, 0);
    return results;
}

/** Best total weight over pairs whose intermediate strings agree. */
function oracle(t1: Wfst, t2: Wfst, maxArcs = 5): number {
    let best = Infinity;
    for (const p1 of paths(t1, maxArcs)) {
        for (const p2 of paths(t2, maxArcs)) {
            if (p1.output === p2.input) {
                best = Math.min(best, p1.weight + p2.weight);
            }
        }
    }
    return best;
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("graph");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        const ids = new Set(f.entities.map((e) => e.id));
        f.edges.forEach((e) => {
            expect(ids.has(e.sourceId)).toBe(true);
            expect(ids.has(e.targetId)).toBe(true);
        });
        seen.add(f.codeLineNumber ?? 0);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

const T1: Wfst = {
    states: 3,
    start: 0,
    finals: [2],
    arcs: [
        { from: 0, to: 1, input: "a", output: "x", weight: 1 },
        { from: 1, to: 2, input: "b", output: "y", weight: 2 },
    ],
};

const T2: Wfst = {
    states: 3,
    start: 0,
    finals: [2],
    arcs: [
        { from: 0, to: 1, input: "x", output: "p", weight: 1 },
        { from: 1, to: 2, input: "y", output: "q", weight: 3 },
    ],
};

describe("WFST Composition", () => {
    it("matches the path-enumeration oracle on the default pair", () => {
        const fs = frames({ t1: T1, t2: T2 });
        shapes(fs);
        const f = final({ t1: T1, t2: T2 });
        expect(Number(f.meta["distance"])).toBeCloseTo(oracle(T1, T2), 9);
        expect(Number(f.meta["distance"])).toBe(7);
    });

    it("handles epsilon arcs with the three-state filter", () => {
        const e1: Wfst = {
            states: 3,
            start: 0,
            finals: [2],
            arcs: [
                { from: 0, to: 1, input: "a", output: "", weight: 2 },
                { from: 1, to: 2, input: "b", output: "x", weight: 1 },
            ],
        };
        const e2: Wfst = {
            states: 3,
            start: 0,
            finals: [2],
            arcs: [
                { from: 0, to: 1, input: "", output: "p", weight: 3 },
                { from: 1, to: 2, input: "x", output: "q", weight: 1 },
            ],
        };
        const fs = frames({ t1: e1, t2: e2 });
        shapes(fs);
        const f = final({ t1: e1, t2: e2 });
        expect(Number(f.meta["distance"])).toBeCloseTo(oracle(e1, e2), 9);
    });

    it("reports an unreachable final set as infinite", () => {
        const dead: Wfst = { states: 1, start: 0, finals: [0], arcs: [] };
        const other: Wfst = {
            states: 2,
            start: 0,
            finals: [1],
            arcs: [{ from: 0, to: 1, input: "z", output: "w", weight: 1 }],
        };
        const f = final({ t1: dead, t2: other });
        expect(Number(f.meta["distance"])).toBe(-1);
        expect(f.description).toContain("infinite");
    });

    it("is deterministic and terminates", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(g.next().done).toBe(true);
        expect(count).toBe(first.length);
    });
});
