/**
 * parallel-transport-frame.test.ts – Orthonormality, minimal twist, planarity, determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./parallel-transport-frame";

type Vec3 = [number, number, number];

interface FrameData {
    t: Vec3;
    n: Vec3;
    b: Vec3;
}

function frames(input: unknown = mod.defaultInput) {
    return Array.from(mod.run(input));
}

function readFrames(input: unknown = mod.defaultInput): FrameData[] {
    const all = frames(input);
    const last = all[all.length - 1];
    const nodes = (last?.entities ?? []).filter((e) => e.id.startsWith("p-"));
    nodes.sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)));
    return nodes.map((e) => ({
        t: [Number(e.metadata.tx), Number(e.metadata.ty), Number(e.metadata.tz)],
        n: [Number(e.metadata.nx), Number(e.metadata.ny), Number(e.metadata.nz)],
        b: [Number(e.metadata.bx), Number(e.metadata.by), Number(e.metadata.bz)],
    }));
}

function dot(a: Vec3, b: Vec3): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function len(a: Vec3): number {
    return Math.hypot(a[0], a[1], a[2]);
}

/** Rotate v by the shortest rotation that takes unit vector from to unit vector to. */
function rotateBetween(v: Vec3, from: Vec3, to: Vec3): Vec3 {
    const axis = cross(from, to);
    const q: [number, number, number, number] = [axis[0], axis[1], axis[2], 1 + dot(from, to)];
    const norm = Math.hypot(q[0], q[1], q[2], q[3]);
    const w = q[3] / norm;
    const u: Vec3 = [q[0] / norm, q[1] / norm, q[2] / norm];
    const t = cross(u, v);
    const t2: Vec3 = [2 * t[0], 2 * t[1], 2 * t[2]];
    const cross2 = cross(u, t2);
    return [v[0] + w * t2[0] + cross2[0], v[1] + w * t2[1] + cross2[1], v[2] + w * t2[2] + cross2[2]];
}

describe("ParallelTransportFrame", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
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
        const seen = new Set(frames().map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("keeps every frame orthonormal and right-handed", () => {
        for (const f of readFrames()) {
            expect(len(f.t)).toBeCloseTo(1, 9);
            expect(len(f.n)).toBeCloseTo(1, 9);
            expect(len(f.b)).toBeCloseTo(1, 9);
            expect(dot(f.t, f.n)).toBeCloseTo(0, 9);
            expect(dot(f.t, f.b)).toBeCloseTo(0, 9);
            expect(dot(f.n, f.b)).toBeCloseTo(0, 9);
            expect(dot(cross(f.t, f.n), f.b)).toBeCloseTo(1, 9);
        }
    });

    it("moves the normal by the same rotation that moves the tangent", () => {
        const data = readFrames();
        for (let i = 1; i < data.length; i += 1) {
            const prev = data[i - 1] as FrameData;
            const cur = data[i] as FrameData;
            const rotated = rotateBetween(prev.n, prev.t, cur.t);
            for (let k = 0; k < 3; k += 1) {
                expect(cur.n[k]).toBeCloseTo(rotated[k] as number, 9);
            }
        }
    });

    it("keeps the normal fixed on a planar curve", () => {
        const circle: Vec3[] = Array.from({ length: 24 }, (_, i) => {
            const t = (i / 23) * Math.PI * 1.5;
            return [3 * Math.cos(t), 3 * Math.sin(t), 0];
        });
        const data = readFrames({ points: circle });
        for (const f of data) {
            expect(Math.abs(f.n[0])).toBeLessThan(1e-9);
            expect(Math.abs(f.n[1])).toBeLessThan(1e-9);
            expect(Math.abs(Math.abs(f.n[2]) - 1)).toBeLessThan(1e-9);
            expect(Math.abs(f.b[2])).toBeLessThan(1e-9);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
