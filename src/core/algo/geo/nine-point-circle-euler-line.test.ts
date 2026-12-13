/** nine-point-circle-euler-line.test.ts – concyclicity, Euler line, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./nine-point-circle-euler-line";

type Pt = [number, number];

const all = () => [...mod.run(mod.defaultInput)];

describe("NinePointCircleEulerLine", () => {
    it("emits well-formed frames", () => {
        const frames = all();
        expect(frames.length).toBeGreaterThan(0);
        for (const f of frames) {
            expect(Array.isArray(f.entities)).toBe(true);
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.layout).toBe("point");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        }
    });

    it("covers every pseudocode line and terminates", () => {
        const frames = all();
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(used.has(i)).toBe(true);
        expect(frames.length).toBeLessThan(40);
    });

    it("places all nine points on the circle and keeps O, G, H collinear", () => {
        const last = all().at(-1)!;
        const O = last.meta.O as unknown as Pt;
        const H = last.meta.H as unknown as Pt;
        const N = last.meta.N as unknown as Pt;
        const G = last.meta.G as unknown as Pt;
        const r = Number(last.meta.radius);
        const flat = last.meta.ninePoints as unknown as number[];

        expect(N[0]).toBeCloseTo((O[0] + H[0]) / 2, 9);
        expect(N[1]).toBeCloseTo((O[1] + H[1]) / 2, 9);

        for (let i = 0; i < flat.length; i += 2) {
            const d = Math.hypot(flat[i]! - N[0], flat[i + 1]! - N[1]);
            expect(d).toBeCloseTo(r, 6);
        }

        const collinear = (G[0] - O[0]) * (H[1] - O[1]) - (G[1] - O[1]) * (H[0] - O[0]);
        expect(Math.abs(collinear)).toBeLessThan(1e-6);

        const tri = (mod.defaultInput as { triangle: Pt[] }).triangle;
        for (let i = 0; i < 3; i += 1) {
            const A = tri[i]!;
            const B = tri[(i + 1) % 3]!;
            const C = tri[(i + 2) % 3]!;
            const dot = (H[0] - A[0]) * (B[0] - C[0]) + (H[1] - A[1]) * (B[1] - C[1]);
            expect(Math.abs(dot)).toBeLessThan(1e-6);
            expect(Math.hypot(O[0] - A[0], O[1] - A[1])).toBeCloseTo(
                Math.hypot(O[0] - B[0], O[1] - B[1]),
                9,
            );
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(all())).toBe(JSON.stringify(all()));
    });
});
