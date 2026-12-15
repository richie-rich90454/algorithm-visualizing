/** PDB parsing: independent column slicing, centroid, skipped records, and frame shape. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pdb-parsing";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

// Independent oracle: slice the documented columns and fold.
function reference(text: string): { atoms: number; chains: string[]; residues: string[]; centroid: [number, number, number] } {
    let atoms = 0;
    const chains = new Set<string>();
    const residues = new Set<string>();
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const line of text.split(/\r?\n/)) {
        const record = line.slice(0, 6).trim();
        if (record !== "ATOM" && record !== "HETATM") continue;
        atoms += 1;
        chains.add(line.slice(21, 22).trim() || "?");
        residues.add(`${line.slice(21, 22).trim()}:${line.slice(22, 26).trim()}`);
        sx += Number.parseFloat(line.slice(30, 38));
        sy += Number.parseFloat(line.slice(38, 46));
        sz += Number.parseFloat(line.slice(46, 54));
    }
    return { atoms, chains: [...chains], residues: [...residues], centroid: [sx / atoms, sy / atoms, sz / atoms] };
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1]!;
}

describe("PDB Parsing", () => {
    it("agrees with independent column slicing", () => {
        const expected = reference(String((mod.defaultInput as Record<string, unknown>).pdb));
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(last(frames).meta["atoms"]).toBe(expected.atoms);
        expect(last(frames).meta["chains"]).toBe(expected.chains.length);
        expect(last(frames).meta["centroidX"]).toBeCloseTo(expected.centroid[0] ?? 0, 6);
        expect(last(frames).meta["centroidY"]).toBeCloseTo(expected.centroid[1] ?? 0, 6);
        expect(last(frames).meta["centroidZ"]).toBeCloseTo(expected.centroid[2] ?? 0, 6);
    });

    it("counts skipped records and survives short lines", () => {
        const frames = [...mod.run({ pdb: ["HEADER X", "ATOM", "END"].join("\n") })];
        checkFrames(frames);
        expect(last(frames).meta["atoms"]).toBe(1);
        expect(last(frames).meta["skipped"]).toBe(1);
        expect(Number.isFinite(last(frames).meta["centroidX"])).toBe(true);
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
