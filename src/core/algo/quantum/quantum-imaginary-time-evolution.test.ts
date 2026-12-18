/**
 * quantum-imaginary-time-evolution.test.ts - Shifted power iteration reference, norm, monotonic energy.
 */

import { describe, expect, it } from "vitest";
import mod from "./quantum-imaginary-time-evolution";
import type { VisualFrame } from "@/types";

const h = 1;

function applyH(v: number[]): number[] {
    return v.map((x, i) => {
        const zz = (i & 1) === ((i >> 1) & 1) ? 1 : -1;
        return -zz * x - h * v[i ^ 1]! - h * v[i ^ 2]!;
    });
}

/** Independent reference: shifted power iteration converges to the ground state. */
function groundEnergy(): number {
    let w = [1, 0.5, 0.5, 0.2];
    let norm = Math.hypot(...w);
    w = w.map((x) => x / norm);
    const shift = 10;
    for (let it = 0; it < 400; it += 1) {
        const Hw = applyH(w);
        w = w.map((x, i) => shift * x - Hw[i]!);
        norm = Math.hypot(...w);
        w = w.map((x) => x / norm);
    }
    const Hw = applyH(w);
    const num = w.reduce((s, x, i) => s + x * Hw[i]!, 0);
    const den = w.reduce((s, x) => s + x * x, 0);
    return num / den;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (frame.codeLineNumber !== 2) {
            const probabilities = frame.meta["probabilities"] as number[];
            const total = probabilities.reduce((s, p) => s + p, 0);
            expect(total).toBeCloseTo(1, 9);
        }
    });
}

describe("ImaginaryTimeEvolution", () => {
    it("converges to the independently computed ground energy", () => {
        const reference = groundEnergy();
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = Number(frames.at(-1)!.meta["groundEnergy"]);
        expect(final).toBeCloseTo(reference, 2);
    });

    it("never increases the energy", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (let i = 1; i < frames.length; i += 1) {
            expect(Number(frames[i]!.meta["energy"])).toBeLessThanOrEqual(
                Number(frames[i - 1]!.meta["energy"]) + 1e-9,
            );
        }
    });

    it("references every pseudocode line at the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(used.has(i)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
