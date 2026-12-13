/**
 * isoelectric-point.test.ts - Independent Henderson-Hasselbalch oracle via the
 * complement of the protonated fraction, monotonicity, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./isoelectric-point";
import type { VisualFrame } from "@/types";

interface Group {
    letter: string;
    pKa: number;
    kind: "acid" | "base";
}

const GROUPS: Group[] = [
    { letter: "Cterm", pKa: 2.34, kind: "acid" },
    { letter: "D", pKa: 3.65, kind: "acid" },
    { letter: "E", pKa: 4.25, kind: "acid" },
    { letter: "H", pKa: 6.0, kind: "base" },
    { letter: "C", pKa: 8.33, kind: "acid" },
    { letter: "Nterm", pKa: 9.69, kind: "base" },
    { letter: "Y", pKa: 10.07, kind: "acid" },
    { letter: "K", pKa: 10.5, kind: "base" },
    { letter: "R", pKa: 12.5, kind: "base" },
];

const sequence = (mod.defaultInput as { sequence: string }).sequence;

function counts(): Map<string, number> {
    const map = new Map<string, number>();
    if (sequence.length > 0) {
        map.set("Nterm", 1);
        map.set("Cterm", 1);
    }
    for (const residue of sequence.toUpperCase()) {
        if (GROUPS.some((group) => group.letter === residue)) map.set(residue, (map.get(residue) ?? 0) + 1);
    }
    return map;
}

/** A base is positive with the protonated fraction; an acid is negative with its complement. */
function oracleCharge(pH: number): number {
    const table = counts();
    let charge = 0;
    for (const group of GROUPS) {
        const count = table.get(group.letter) ?? 0;
        if (count === 0) continue;
        const protonated = 1 / (1 + Math.pow(10, pH - group.pKa));
        charge += group.kind === "base" ? count * protonated : -count * (1 - protonated);
    }
    return charge;
}

function oraclePi(): number {
    let lo = 0;
    let hi = 14;
    for (let i = 0; i < 200 && hi - lo > 1e-12; i += 1) {
        const mid = (lo + hi) / 2;
        if (oracleCharge(mid) > 0) lo = mid;
        else hi = mid;
    }
    return (lo + hi) / 2;
}

function collect(value: unknown): VisualFrame[] {
    return [...mod.run(value)];
}

describe("Isoelectric point", () => {
    it("matches an independent bisection of the charge function", () => {
        const last = collect(mod.defaultInput).at(-1)!;
        expect(last.meta["pi"] as number).toBeCloseTo(oraclePi(), 5);
    });

    it("has almost zero net charge at the reported pI", () => {
        const last = collect(mod.defaultInput).at(-1)!;
        expect(Math.abs(oracleCharge(last.meta["pi"] as number))).toBeLessThan(1e-3);
    });

    it("is strictly decreasing in pH", () => {
        let previous = Infinity;
        for (let pH = 0; pH <= 14; pH += 0.5) {
            const value = oracleCharge(pH);
            expect(value).toBeLessThan(previous);
            previous = value;
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(29);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(JSON.stringify(collect(mod.defaultInput)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
