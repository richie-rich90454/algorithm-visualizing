/** vicsek-flocking.test.ts - Determinism, bounds, and noise-free alignment. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./vicsek-flocking";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shape(fs: VisualFrame[], steps: number): void {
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
        const ids = new Set(f.entities.map((e) => e.id));
        for (const e of f.edges) {
            expect(ids.has(e.sourceId)).toBe(true);
            expect(ids.has(e.targetId)).toBe(true);
        }
        const order = Number(f.meta["order"]);
        expect(order).toBeGreaterThanOrEqual(0);
        expect(order).toBeLessThanOrEqual(1 + 1e-12);
    });
    if (steps > 0) {
        const lines = new Set(fs.map((f) => f.codeLineNumber));
        for (let i = 0; i < pc.length; i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Vicsek Flocking Model", () => {
    it("keeps particles in the periodic box", () => {
        const fs = frames({ particles: 20, box: 40, radius: 8, speed: 2, noise: 0.5, steps: 8, seed: 2 });
        shape(fs, 8);
        for (const frame of fs) {
            if (frame.codeLineNumber === 4) continue;
            for (const e of frame.entities) {
                const x = Number(e.metadata["x"]);
                const y = Number(e.metadata["y"]);
                expect(x).toBeGreaterThanOrEqual(0);
                expect(x).toBeLessThan(40);
                expect(y).toBeGreaterThanOrEqual(0);
                expect(y).toBeLessThan(40);
            }
        }
    });

    it("aligns without noise in a dense static population", () => {
        const fs = frames({ particles: 40, box: 50, radius: 15, speed: 0, noise: 0, steps: 10, seed: 5 });
        shape(fs, 10);
        const first = Number(fs[0]!.meta["order"]);
        const final = Number(fs[fs.length - 1]!.meta["order"]);
        expect(first).toBeLessThan(0.6);
        expect(final).toBeGreaterThan(0.9);
    });

    it("is deterministic for a fixed seed", () => {
        const input = { particles: 24, box: 60, radius: 10, speed: 1, noise: 0.3, steps: 6, seed: 42 };
        const a = frames(input);
        const b = frames(input);
        const headings = (fs: VisualFrame[]): number[] =>
            fs[fs.length - 1]!.entities.map((e) => Number(e.metadata["heading"]));
        expect(headings(a)).toEqual(headings(b));
        expect(a[a.length - 1]!.meta["order"]).toBe(b[b.length - 1]!.meta["order"]);
    });

    it("terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
