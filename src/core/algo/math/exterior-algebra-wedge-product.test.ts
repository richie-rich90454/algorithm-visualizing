/** Minor-based oracle, antisymmetry, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./exterior-algebra-wedge-product";
import type { VisualFrame } from "@/types";

interface Term {
    mask: number;
    c: number;
}

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

/** Linear combination of masks as a coefficient per mask. */
function toVector(terms: Term[]): number[] {
    const out = new Array<number>(1 << 5).fill(0);
    for (const term of terms) {
        out[term.mask] = (out[term.mask] ?? 0) + term.c;
    }
    return out;
}

/**
 * Independent oracle for two vectors: the e{i,j} coefficient of u ^ v is the
 * 2x2 minor u_i v_j - u_j v_i.
 */
function wedgeVectors(u: Term[], v: Term[]): Map<string, number> {
    const a = toVector(u);
    const b = toVector(v);
    const out = new Map<string, number>();
    for (let i = 0; i < 5; i += 1) {
        for (let j = i + 1; j < 5; j += 1) {
            const value = (a[1 << i] ?? 0) * (b[1 << j] ?? 0) - (a[1 << j] ?? 0) * (b[1 << i] ?? 0);
            if (value !== 0) {
                out.set(`e${i + 1}${j + 1}`, value);
            }
        }
    }
    return out;
}

describe("Exterior Algebra Wedge Product", () => {
    it("matches the 2x2 minor oracle", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        const result = last.meta["result"] as Array<{ name: string; coeff: number }>;
        const got = new Map(result.map((term) => [term.name, term.coeff]));
        expect(got).toEqual(wedgeVectors([{ mask: 1, c: 1 }, { mask: 2, c: 2 }], [{ mask: 1, c: 1 }, { mask: 4, c: 1 }]));
    });

    it("produces the hand-computed default product", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const result = (frames[frames.length - 1] as VisualFrame).meta[
            "result"
        ] as Array<{ name: string; coeff: number }>;
        expect(result).toEqual([
            { name: "e12", coeff: -2 },
            { name: "e13", coeff: 1 },
            { name: "e23", coeff: 2 },
        ]);
    });

    it("is antisymmetric on basis vectors", () => {
        const forward = [...mod.run({ dim: 3, u: [{ mask: 1, c: 1 }], v: [{ mask: 2, c: 1 }] })];
        const backward = [...mod.run({ dim: 3, u: [{ mask: 2, c: 1 }], v: [{ mask: 1, c: 1 }] })];
        const f = (forward[forward.length - 1] as VisualFrame).meta["result"] as Array<{
            name: string;
            coeff: number;
        }>;
        const b = (backward[backward.length - 1] as VisualFrame).meta["result"] as Array<{
            name: string;
            coeff: number;
        }>;
        expect(f).toEqual([{ name: "e12", coeff: 1 }]);
        expect(b).toEqual([{ name: "e12", coeff: -1 }]);
    });

    it("vanishes when a blade repeats", () => {
        const frames = [...mod.run({ dim: 3, u: [{ mask: 1, c: 1 }], v: [{ mask: 1, c: 1 }] })];
        expect((frames[frames.length - 1] as VisualFrame).meta["result"]).toEqual([]);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((f) => f.meta)).toEqual(first.map((f) => f.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
