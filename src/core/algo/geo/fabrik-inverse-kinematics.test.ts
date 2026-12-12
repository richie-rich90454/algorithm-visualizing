import { describe, expect, it } from "vitest";
import mod from "./fabrik-inverse-kinematics";

interface Point {
    x: number;
    y: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalJoints(input: unknown): Point[] {
    const frames = collect(input);
    const final = frames[frames.length - 1];
    return (final?.entities ?? []).map((entity) => {
        const value = entity.value as number[];
        return { x: value[0] ?? 0, y: value[1] ?? 0 };
    });
}

describe("FabrikInverseKinematics", () => {
    it("preserves segment lengths, fixes the base, and reaches a reachable target", () => {
        const lengths = [40, 40, 40, 40];
        const joints = finalJoints({ lengths, target: { x: 110, y: 70 } });
        expect(joints.length).toBe(lengths.length + 1);
        expect(joints[0]?.x).toBeCloseTo(0, 6);
        expect(joints[0]?.y).toBeCloseTo(0, 6);
        for (let index = 0; index < lengths.length; index += 1) {
            const a = joints[index] ?? { x: 0, y: 0 };
            const b = joints[index + 1] ?? { x: 0, y: 0 };
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(lengths[index] ?? 0, 6);
        }
        const tip = joints[joints.length - 1] ?? { x: 0, y: 0 };
        expect(Math.hypot(tip.x - 110, tip.y - 70)).toBeLessThanOrEqual(0.5 + 1e-9);
    });

    it("stretches toward an unreachable target", () => {
        const joints = finalJoints({ lengths: [10, 10], target: { x: 100, y: 0 } });
        const tip = joints[joints.length - 1] ?? { x: 0, y: 0 };
        expect(tip.x).toBeCloseTo(20, 6);
        expect(tip.y).toBeCloseTo(0, 6);
    });

    it("emits well-formed frames for every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(1);
            expect(frame.edges.length).toBe(frame.entities.length - 1);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line), `missing frame for pseudocode line ${line}`).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.map((frame) => [frame.stepNumber, frame.description])).toEqual(
            second.map((frame) => [frame.stepNumber, frame.description]),
        );
    });
});
