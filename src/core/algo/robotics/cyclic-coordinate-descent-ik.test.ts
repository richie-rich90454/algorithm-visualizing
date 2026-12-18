/**
 * cyclic-coordinate-descent-ik.test.ts - Independent complex-number forward
 * kinematics, monotone error, convergence, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cyclic-coordinate-descent-ik";

interface Input {
    lengths: number[];
    angles: number[];
    target: { x: number; y: number };
    tolerance: number;
    maxIterations: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent FK: accumulate link vectors as complex exponentials. */
function oracleJoints(lengths: number[], anglesDeg: number[]): Array<[number, number]> {
    const joints: Array<[number, number]> = [[0, 0]];
    let phi = 0;
    for (let index = 0; index < lengths.length; index += 1) {
        phi += ((anglesDeg[index] ?? 0) * Math.PI) / 180;
        const [x, y] = joints[index] as [number, number];
        joints.push([
            x + (lengths[index] as number) * Math.cos(phi),
            y + (lengths[index] as number) * Math.sin(phi),
        ]);
    }
    return joints;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.some((entity) => entity.id === "target")).toBe(true);
        expect(frame.edges.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Cyclic coordinate descent IK", () => {
    it("keeps every frame's joints consistent with its angles", () => {
        const input = mod.defaultInput as Input;
        for (const frame of collect()) {
            const angles = frame.meta["angles"] as number[];
            const joints = frame.meta["joints"] as Array<[number, number]>;
            const expected = oracleJoints(input.lengths, angles);
            expected.forEach(([x, y], index) => {
                expect(joints[index]![0]).toBeCloseTo(x, 2);
                expect(joints[index]![1]).toBeCloseTo(y, 2);
            });
        }
    });

    it("never increases the end-effector error", () => {
        const errors = collect().map((frame) => frame.meta["error"] as number);
        for (let index = 1; index < errors.length; index += 1) {
            expect(errors[index]!).toBeLessThanOrEqual(errors[index - 1]! + 1e-3);
        }
    });

    it("converges to a reachable target", () => {
        const input = mod.defaultInput as Input;
        const last = collect().at(-1)!;
        expect(last.meta["converged"]).toBe(true);
        expect(last.meta["finalError"] as number).toBeLessThanOrEqual(input.tolerance);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect());
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
