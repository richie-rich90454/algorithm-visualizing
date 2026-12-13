/** swept-aabb-continuous-collision.test.ts – sampled oracle for the time of impact. */
import { describe, expect, it } from "vitest";
import mod from "./swept-aabb-continuous-collision";

interface Box {
    min: [number, number];
    max: [number, number];
    vel: [number, number];
}

function overlaps(a: Box, b: Box, t: number): boolean {
    for (const k of [0, 1] as const) {
        const a0 = a.min[k] + a.vel[k] * t;
        const a1 = a.max[k] + a.vel[k] * t;
        const b0 = b.min[k] + b.vel[k] * t;
        const b1 = b.max[k] + b.vel[k] * t;
        if (a1 < b0 - 1e-12 || b1 < a0 - 1e-12) return false;
    }
    return true;
}

const all = () => [...mod.run(mod.defaultInput)];

describe("SweptAABBContinuousCollision", () => {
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
        expect(frames.length).toBeLessThan(60);
    });

    it("matches a densely sampled first-contact oracle", () => {
        const input = mod.defaultInput as { a: Box; b: Box; tMax: number };
        const dt = 0.0005;
        let expected: number | null = null;
        for (let t = 0; t <= input.tMax + 1e-12; t += dt) {
            if (overlaps(input.a, input.b, t)) {
                expected = t;
                break;
            }
        }
        const last = all().at(-1)!;
        const toi = last.meta.toi as number | null;
        expect(toi).not.toBeNull();
        expect(expected).not.toBeNull();
        expect(Math.abs(toi - expected!)).toBeLessThan(2 * dt);
        expect(overlaps(input.a, input.b, toi)).toBe(true);
        if (toi > 2 * dt) expect(overlaps(input.a, input.b, toi - 2 * dt)).toBe(false);
    });

    it("reports no collision when the boxes move apart", () => {
        const frames = [
            ...mod.run({
                a: { min: [0, 0], max: [2, 2], vel: [-1, 0] },
                b: { min: [5, 0], max: [7, 2], vel: [1, 0] },
                tMax: 10,
            }),
        ];
        expect(frames.at(-1)!.meta.toi).toBeNull();
    });

    it("is deterministic", () => {
        expect(JSON.stringify(all())).toBe(JSON.stringify(all()));
    });
});
