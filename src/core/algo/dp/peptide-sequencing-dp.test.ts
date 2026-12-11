/** peptide-sequencing-dp.test.ts - Correctness against exhaustive residue paths. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./peptide-sequencing-dp";

interface Peak {
    mass: number;
    intensity: number;
}

interface Residue {
    mass: number;
    code: string;
}

interface Input {
    peaks: Peak[];
    residues: Residue[];
    precursor: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        seen.add(f.codeLineNumber ?? 0);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

function intensityMap(input: Input): Map<number, number> {
    const map = new Map<number, number>();
    for (const peak of input.peaks) map.set(peak.mass, Math.max(map.get(peak.mass) ?? 0, peak.intensity));
    if (!map.has(0)) map.set(0, 0);
    if (!map.has(input.precursor)) map.set(input.precursor, 0);
    return map;
}

/** Enumerate residue sequences up to a small depth and score valid paths. */
function brute(input: Input): number {
    const map = intensityMap(input);
    let best = Number.NEGATIVE_INFINITY;
    const walk = (mass: number, score: number, depth: number): void => {
        if (mass === input.precursor) {
            best = Math.max(best, score);
            return;
        }
        if (depth >= 6 || mass > input.precursor) return;
        for (const residue of input.residues) {
            const next = mass + residue.mass;
            if (!map.has(next)) continue;
            walk(next, score + (map.get(next) ?? 0), depth + 1);
        }
    };
    walk(0, 0, 0);
    return best;
}

describe("Peptide Sequencing DP", () => {
    const input = mod.defaultInput as Input;

    it("matches the exhaustive best-scoring peptide", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["bestScore"]).toBe(brute(input));
    });

    it("reports a peptide whose path score matches the optimum", () => {
        const fs = frames(input);
        const final = fs[fs.length - 1];
        const peptide = String(final?.meta["peptide"]);
        expect(peptide.length).toBeGreaterThan(0);
        const map = intensityMap(input);
        const byCode = new Map(input.residues.map((r) => [r.code, r.mass]));
        let mass = 0;
        let score = 0;
        for (const code of peptide.split("")) {
            mass += byCode.get(code) ?? 0;
            expect(map.has(mass)).toBe(true);
            score += map.get(mass) ?? 0;
        }
        expect(mass).toBe(input.precursor);
        expect(score).toBe(brute(input));
    });

    it("reports no peptide when the precursor is unreachable", () => {
        const fs = frames({ ...input, precursor: 1000 });
        const final = fs[fs.length - 1];
        expect(final?.meta["peptide"]).toBe("none");
        expect(final?.meta["bestScore"]).toBe(0);
    });

    it("terminates cleanly and is deterministic", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
        expect(JSON.stringify(frames(input))).toBe(JSON.stringify(frames(input)));
    });
});
