import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rodrigues-rotation";

type Vec3 = [number, number, number];

const input = { vector: [1, 0, 0] as Vec3, axis: [0, 0, 1] as Vec3, angleDeg: 90 };

function collect(): VisualFrame[] {
    return Array.from(mod.run(input));
}

/** Independent oracle: build the axis-angle rotation matrix and multiply. */
function oracle(v: Vec3, axis: Vec3, degrees: number): Vec3 {
    const length = Math.hypot(axis[0], axis[1], axis[2]) || 1;
    const [kx, ky, kz] = [axis[0] / length, axis[1] / length, axis[2] / length];
    const angle = (degrees * Math.PI) / 180;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const one = 1 - c;
    const matrix = [
        [c + one * kx * kx, one * kx * ky - s * kz, one * kx * kz + s * ky],
        [one * ky * kx + s * kz, c + one * ky * ky, one * ky * kz - s * kx],
        [one * kz * kx - s * ky, one * kz * ky + s * kx, c + one * kz * kz],
    ];
    return matrix.map((row) => row[0]! * v[0] + row[1]! * v[1] + row[2]! * v[2]) as Vec3;
}

describe("RodriguesRotation", () => {
    it("matches the rotation-matrix oracle", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const answer = last?.meta["answer"] as number[];
        const expected = oracle(input.vector, input.axis, input.angleDeg);
        answer.forEach((value, index) => expect(value).toBeCloseTo(expected[index]!, 6));
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
        });
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
