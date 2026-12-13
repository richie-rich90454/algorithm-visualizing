/** conic-through-5-points.test.ts – residuals and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./conic-through-5-points";

type Pt = [number, number];

function evaluate(coeff: number[], [x, y]: Pt): number {
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = coeff;
    return a * x * x + b * x * y + c * y * y + d * x + e * y + f;
}

const all = () => [...mod.run(mod.defaultInput)];

describe("ConicThrough5Points", () => {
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
        expect(frames.length).toBeLessThan(100);
    });

    it("passes through all five points and the sampled curve", () => {
        const last = all().at(-1)!;
        const coeff = last.meta.coefficients as number[];
        const points = (mod.defaultInput as { points: Pt[] }).points;
        for (const p of points) {
            expect(Math.abs(evaluate(coeff, p))).toBeLessThan(1e-6);
        }
        const samples = last.entities.filter((e) => e.id.startsWith("s-"));
        expect(samples.length).toBeGreaterThan(10);
        for (const s of samples) {
            const [x, y] = s.value as [number, number];
            expect(Math.abs(evaluate(coeff, [x, y]))).toBeLessThan(1e-3);
        }
        expect(String(last.meta.kind)).toBe("ellipse");
    });

    it("is deterministic", () => {
        expect(JSON.stringify(all())).toBe(JSON.stringify(all()));
    });
});
