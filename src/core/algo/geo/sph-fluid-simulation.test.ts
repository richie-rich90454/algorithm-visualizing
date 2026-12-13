/** sph-fluid-simulation.test.ts - Recomputes density from the reported positions. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sph-fluid-simulation";

function poly6(r: number, h: number): number {
    if (r >= h) return 0;
    const q = h * h - r * r;
    return (4 / (Math.PI * h ** 8)) * q * q * q;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("point");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "node")).toBe(true);
        expect(f.meta).toBeDefined();
    });
}

describe("Smoothed Particle Hydrodynamics", () => {
    it("density equals a direct kernel sum over the reported positions", () => {
        const fs = frames(mod.defaultInput);
        shapes(fs);
        for (const f of fs) {
            const line = f.codeLineNumber ?? 0;
            if (line !== 2 && line !== 4) continue;
            const h = Number(f.meta["h"]);
            const positions = f.meta["positions"] as number[];
            const densities = f.meta["densities"] as number[];
            const count = positions.length / 2;
            for (let i = 0; i < count; i += 1) {
                let rho = poly6(0, h);
                for (let j = 0; j < count; j += 1) {
                    if (i === j) continue;
                    const dx = (positions[2 * i] ?? 0) - (positions[2 * j] ?? 0);
                    const dy = (positions[2 * i + 1] ?? 0) - (positions[2 * j + 1] ?? 0);
                    rho += poly6(Math.hypot(dx, dy), h);
                }
                expect(densities[i]).toBeCloseTo(rho, 9);
            }
        }
    });

    it("keeps particles inside the wall box with finite state", () => {
        const fs = frames(mod.defaultInput);
        const final = fs[fs.length - 1];
        const positions = final?.meta["positions"] as number[] | undefined;
        expect(positions).toBeDefined();
        const count = (positions?.length ?? 0) / 2;
        for (let i = 0; i < count; i += 1) {
            const x = positions?.[2 * i] ?? 0;
            const y = positions?.[2 * i + 1] ?? 0;
            expect(Number.isFinite(x)).toBe(true);
            expect(Number.isFinite(y)).toBe(true);
            expect(x).toBeGreaterThanOrEqual(0.5);
            expect(x).toBeLessThanOrEqual(7.5);
            expect(y).toBeGreaterThanOrEqual(0.5);
            expect(y).toBeLessThanOrEqual(5.5);
        }
        expect(Number(final?.meta["kineticEnergy"])).toBeGreaterThanOrEqual(0);
    });

    it("covers every pseudocode line on the default input", () => {
        const seen = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber ?? 0));
        for (let line = 0; line < (mod.pseudocode ?? []).length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const g = mod.run(mod.defaultInput);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
