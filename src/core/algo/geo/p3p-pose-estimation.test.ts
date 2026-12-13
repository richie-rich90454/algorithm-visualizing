/**
 * p3p-pose-estimation.test.ts – Reprojection oracle, rotation validity, determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./p3p-pose-estimation";

type Vec3 = [number, number, number];

function frames(input: unknown = mod.defaultInput) {
    return Array.from(mod.run(input));
}

function dot(a: Vec3, b: Vec3): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(a: Vec3): Vec3 {
    const n = Math.hypot(a[0], a[1], a[2]);
    return [a[0] / n, a[1] / n, a[2] / n];
}

function apply(flatRotation: number[], translation: number[], p: Vec3): Vec3 {
    const r: Vec3[] = [
        [flatRotation[0] as number, flatRotation[1] as number, flatRotation[2] as number],
        [flatRotation[3] as number, flatRotation[4] as number, flatRotation[5] as number],
        [flatRotation[6] as number, flatRotation[7] as number, flatRotation[8] as number],
    ];
    return [
        dot(r[0] as Vec3, p) + (translation[0] as number),
        dot(r[1] as Vec3, p) + (translation[1] as number),
        dot(r[2] as Vec3, p) + (translation[2] as number),
    ];
}

function det(flat: number[]): number {
    const m = [
        [flat[0] as number, flat[1] as number, flat[2] as number],
        [flat[3] as number, flat[4] as number, flat[5] as number],
        [flat[6] as number, flat[7] as number, flat[8] as number],
    ];
    return (
        (m[0]?.[0] as number) * ((m[1]?.[1] as number) * (m[2]?.[2] as number) - (m[1]?.[2] as number) * (m[2]?.[1] as number)) -
        (m[0]?.[1] as number) * ((m[1]?.[0] as number) * (m[2]?.[2] as number) - (m[1]?.[2] as number) * (m[2]?.[0] as number)) +
        (m[0]?.[2] as number) * ((m[1]?.[0] as number) * (m[2]?.[1] as number) - (m[1]?.[1] as number) * (m[2]?.[0] as number))
    );
}

describe("P3PPoseEstimation", () => {
    const world: Vec3[] = [
        [-1, 0, 0],
        [2, 0, 0.5],
        [0, 2, -0.5],
    ];
    const c = Math.cos((30 * Math.PI) / 180);
    const s = Math.sin((30 * Math.PI) / 180);
    const rotation: Vec3[] = [
        [c, -s, 0],
        [s, c, 0],
        [0, 0, 1],
    ];
    const translation: Vec3 = [1, 2, 8];
    const bearings: Vec3[] = world.map((p) =>
        normalize([
            dot(rotation[0] as Vec3, p) + translation[0],
            dot(rotation[1] as Vec3, p) + translation[1],
            dot(rotation[2] as Vec3, p) + translation[2],
        ]),
    );
    const input = { world, bearings };

    it("emits well-formed frames and terminates", () => {
        const all = frames(input);
        expect(all.length).toBeGreaterThan(5);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
        });
    });

    it("references every pseudocode line", () => {
        const seen = new Set(frames(input).map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("recovers a pose that reprojects the world points onto their bearings", () => {
        const all = frames(input);
        const last = all[all.length - 1];
        expect(Number(last?.meta.accepted)).toBeGreaterThan(0);
        const flat = last?.meta.bestRotation as number[];
        const t = last?.meta.bestTranslation as number[];
        expect(flat.length).toBe(9);
        expect(t.length).toBe(3);
        for (let i = 0; i < 3; i += 1) {
            const q = normalize(apply(flat, t, world[i] as Vec3));
            const b = bearings[i] as Vec3;
            const err = Math.hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]);
            expect(err).toBeLessThan(1e-6);
        }
        expect(Number(last?.meta.bestReprojection)).toBeLessThan(1e-6);
    });

    it("returns a proper rotation and positive depths", () => {
        const all = frames(input);
        const last = all[all.length - 1];
        const flat = last?.meta.bestRotation as number[];
        expect(det(flat)).toBeCloseTo(1, 9);
        const depths = last?.meta.bestDepths as number[];
        expect(depths.length).toBe(3);
        for (const d of depths) expect(d).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames(input))).toBe(JSON.stringify(frames(input)));
    });
});
