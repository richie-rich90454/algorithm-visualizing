/**
 * log-polar-transform.test.ts – Round-trip oracle, equal-radius and
 * equal-angle structure, scale shift, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./log-polar-transform";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function placed(input: unknown) {
    const frames = collect(input);
    const last = frames[frames.length - 1]!;
    return last.entities.map((entity) => ({
        index: Number(entity.metadata["index"]),
        x: Number(entity.metadata["x"]),
        y: Number(entity.metadata["y"]),
        r: Number(entity.metadata["r"]),
        theta: Number(entity.metadata["theta"]),
        xi: Number(entity.metadata["xi"]),
    }));
}

describe("LogPolarTransform", () => {
    it("inverts exactly: e^ξ cos θ = x and e^ξ sin θ = y", () => {
        for (const entry of placed(mod.defaultInput)) {
            expect(Math.exp(entry.xi) * Math.cos(entry.theta)).toBeCloseTo(entry.x, 9);
            expect(Math.exp(entry.xi) * Math.sin(entry.theta)).toBeCloseTo(entry.y, 9);
        }
    });

    it("maps equal radii to equal ξ and equal angles to equal θ", () => {
        const entries = placed(mod.defaultInput);
        // Default input: 3 radii × 8 spokes, ordered radius-major.
        for (const offset of [0, 8, 16]) {
            for (let k = 1; k < 8; k += 1) {
                expect(entries[offset + k]!.xi).toBeCloseTo(entries[offset]!.xi, 12);
            }
        }
        for (let k = 0; k < 8; k += 1) {
            expect(entries[k]!.theta).toBeCloseTo(entries[k + 8]!.theta, 12);
            expect(entries[k]!.theta).toBeCloseTo(entries[k + 16]!.theta, 12);
        }
    });

    it("shifts ξ by ln s and keeps θ when the input is scaled by s", () => {
        const s = 3;
        const base = placed(mod.defaultInput);
        const scaled = placed({
            points: (mod.defaultInput as { points: Pt[] }).points.map(
                ([x, y]) => [x * s, y * s] as Pt,
            ),
        });
        base.forEach((entry, index) => {
            expect(scaled[index]!.xi).toBeCloseTo(entry.xi + Math.log(s), 9);
            expect(scaled[index]!.theta).toBeCloseTo(entry.theta, 9);
        });
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const once = collect(mod.defaultInput);
        const twice = collect(mod.defaultInput);
        expect(once).toEqual(twice);
        expect(once[once.length - 1]?.codeLineNumber).toBe(mod.pseudocode!.length - 1);
    });
});
