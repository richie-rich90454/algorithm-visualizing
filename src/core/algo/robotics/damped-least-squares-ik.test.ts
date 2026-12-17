/**
 * damped-least-squares-ik.test.ts - Independent forward-kinematics oracle,
 * Gauss-Newton step check, normal-equation residual, link-length preservation,
 * frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./damped-least-squares-ik";
import type { VisualFrame } from "@/types";

interface Input {
    lengths: number[];
    target: [number, number];
    initial: number[];
    damping: number;
    step: number;
    iterations: number;
    tolerance: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent forward kinematics with complex numbers. */
function forward(lengths: number[], degrees: number[]): [number, number] {
    const q1 = ((degrees[0] as number) * Math.PI) / 180;
    const q2 = ((degrees[1] as number) * Math.PI) / 180;
    const x = (lengths[0] as number) * Math.cos(q1) + (lengths[1] as number) * Math.cos(q1 + q2);
    const y = (lengths[0] as number) * Math.sin(q1) + (lengths[1] as number) * Math.sin(q1 + q2);
    return [x, y];
}

/** Independent damped least-squares step via the normal equations. */
function oracleStep(input: Input): number[] {
    const q1 = ((input.initial[0] as number) * Math.PI) / 180;
    const q2 = ((input.initial[1] as number) * Math.PI) / 180;
    const [l1, l2] = input.lengths as [number, number];
    const [x, y] = forward(input.lengths, input.initial);
    const J = [
        [-l1 * Math.sin(q1) - l2 * Math.sin(q1 + q2), -l2 * Math.sin(q1 + q2)],
        [l1 * Math.cos(q1) + l2 * Math.cos(q1 + q2), l2 * Math.cos(q1 + q2)],
    ];
    const e = [input.target[0] - x, input.target[1] - y];
    const A = [
        [
            J[0]![0]! * J[0]![0]! + J[0]![1]! * J[0]![1]! + input.damping ** 2,
            J[0]![0]! * J[1]![0]! + J[0]![1]! * J[1]![1]!,
        ],
        [
            J[0]![0]! * J[1]![0]! + J[0]![1]! * J[1]![1]!,
            J[1]![0]! * J[1]![0]! + J[1]![1]! * J[1]![1]! + input.damping ** 2,
        ],
    ];
    const det = A[0]![0]! * A[1]![1]! - A[0]![1]! * A[1]![0]!;
    const w = [
        (A[1]![1]! * e[0]! - A[0]![1]! * e[1]!) / det,
        (-A[1]![0]! * e[0]! + A[0]![0]! * e[1]!) / det,
    ];
    return [J[0]![0]! * w[0]! + J[1]![0]! * w[1]!, J[0]![1]! * w[0]! + J[1]![1]! * w[1]!].map(
        (value) => (value * 180) / Math.PI,
    );
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
}

describe("Damped Least-Squares IK", () => {
    const input = mod.defaultInput as Input;

    it("converges inside the tolerance and reduces the error", () => {
        const last = collect().at(-1)!;
        const start = Math.hypot(
            input.target[0] - forward(input.lengths, input.initial)[0],
            input.target[1] - forward(input.lengths, input.initial)[1],
        );
        expect(last.meta["converged"]).toBe(true);
        expect(last.meta["finalError"]).toBeLessThanOrEqual(input.tolerance + 1e-6);
        expect(last.meta["finalError"]).toBeLessThan(start);
        const angles = last.meta["angles"] as number[];
        const [x, y] = forward(input.lengths, angles);
        expect(x).toBeCloseTo((last.meta["endEffector"] as number[])[0] as number, 2);
        expect(y).toBeCloseTo((last.meta["endEffector"] as number[])[1] as number, 2);
    });

    it("takes the same first step as the normal equations", () => {
        const first = collect().find((frame) => frame.codeLineNumber === 4)!;
        const expected = oracleStep(input);
        const actual = first.meta["dq"] as number[];
        actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index] as number, 4));
    });

    it("keeps every link at its length and every angle wrapped", () => {
        for (const frame of collect()) {
            const nodes = new Map(frame.entities.map((entity) => [entity.id, entity]));
            const base = nodes.get("base")!;
            const joint = nodes.get("joint-1")!;
            const end = nodes.get("end")!;
            expect(Math.hypot(joint.x - base.x, joint.y - base.y)).toBeCloseTo(
                input.lengths[0] as number,
                2,
            );
            expect(Math.hypot(end.x - joint.x, end.y - joint.y)).toBeCloseTo(
                input.lengths[1] as number,
                2,
            );
        }
        const angles = collect().at(-1)!.meta["angles"] as number[];
        for (const angle of angles) {
            expect(angle).toBeGreaterThanOrEqual(-180);
            expect(angle).toBeLessThanOrEqual(180);
        }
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
