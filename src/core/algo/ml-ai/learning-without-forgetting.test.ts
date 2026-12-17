/** learning-without-forgetting.test.ts - Independent LwF oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./learning-without-forgetting";
import type { VisualFrame } from "@/types";

type Example = { x: [number, number]; y: number };
interface Input {
    oldData: Example[];
    newData: Example[];
    oldSteps: number;
    steps: number;
    learningRate: number;
    lambda: number;
    temperature: number;
}

function softmax(z: number[]): number[] {
    const max = Math.max(...z);
    const e = z.map((value) => Math.exp(value - max));
    const total = e.reduce((sum, value) => sum + value, 0);
    return e.map((value) => value / total);
}

function logits(params: number[], x: [number, number]): number[] {
    return [params[0]! * x[0] + params[1]! * x[1] + params[2]!, params[3]! * x[0] + params[4]! * x[1] + params[5]!];
}

function accuracy(params: number[], data: Example[]): number {
    const correct = data.filter((example) => {
        const z = logits(params, example.x);
        return (z[0]! >= z[1]! ? 0 : 1) === example.y;
    }).length;
    return correct / data.length;
}

/** Independent full-batch softmax training. */
function train(initial: number[], data: Example[], steps: number, lr: number): number[] {
    const params = [...initial];
    for (let step = 0; step < steps; step += 1) {
        const grad = [0, 0, 0, 0, 0, 0];
        for (const example of data) {
            const z = logits(params, example.x);
            const p = softmax(z);
            for (let c = 0; c < 2; c += 1) {
                const g = p[c]! - (example.y === c ? 1 : 0);
                grad[c * 3]! += g * example.x[0];
                grad[c * 3 + 1]! += g * example.x[1];
                grad[c * 3 + 2]! += g;
            }
        }
        for (let i = 0; i < 6; i += 1) {
            params[i] = params[i]! - (lr * grad[i]!) / data.length;
        }
    }
    return params;
}

/** Independent LwF phase with the same loss and gradient. */
function trainWithDistillation(oldParams: number[], data: Example[], steps: number, lr: number, lambda: number, T: number): number[] {
    const params = [...oldParams];
    for (let step = 0; step < steps; step += 1) {
        const grad = [0, 0, 0, 0, 0, 0];
        for (const example of data) {
            const z = logits(params, example.x);
            const p = softmax(z);
            const teacher = softmax(logits(oldParams, example.x).map((value) => value / T));
            const student = softmax(z.map((value) => value / T));
            for (let c = 0; c < 2; c += 1) {
                const gCe = p[c]! - (example.y === c ? 1 : 0);
                const gKd = T * (student[c]! - teacher[c]!);
                grad[c * 3]! += gCe * example.x[0] + lambda * gKd * example.x[0];
                grad[c * 3 + 1]! += gCe * example.x[1] + lambda * gKd * example.x[1];
                grad[c * 3 + 2]! += gCe + lambda * gKd;
            }
        }
        for (let i = 0; i < 6; i += 1) {
            params[i] = params[i]! - (lr * grad[i]!) / data.length;
        }
    }
    return params;
}

function losses(student: number[], oldParams: number[], data: Example[], T: number): { ce: number; kd: number } {
    let ce = 0;
    let kd = 0;
    for (const example of data) {
        const z = logits(student, example.x);
        const p = softmax(z);
        ce += -Math.log(Math.max(1e-12, p[example.y]!));
        const teacher = softmax(logits(oldParams, example.x).map((value) => value / T));
        const studentT = softmax(z.map((value) => value / T));
        for (let c = 0; c < 2; c += 1) {
            kd += T * T * teacher[c]! * (Math.log(Math.max(1e-12, teacher[c]!)) - Math.log(Math.max(1e-12, studentT[c]!)));
        }
    }
    return { ce: ce / data.length, kd: kd / data.length };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber!);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("LearningWithoutForgetting", () => {
    it("matches an independent LwF oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);

        const oldParams = train([0, 0, 0, 0, 0, 0], input.oldData, input.oldSteps, input.learningRate);
        const expectedFinal = trainWithDistillation(oldParams, input.newData, input.steps, input.learningRate, input.lambda, input.temperature);

        const oldFrame = frames.find((frame) => frame.codeLineNumber === 0)!;
        (oldFrame.meta["oldModel"] as number[]).forEach((value, index) => expect(value).toBeCloseTo(oldParams[index]!, 9));

        const final = frames[frames.length - 1]!;
        (final.meta["params"] as number[]).forEach((value, index) => expect(value).toBeCloseTo(expectedFinal[index]!, 6));
        expect(final.meta["oldAccuracy"]).toBeCloseTo(accuracy(expectedFinal, input.oldData), 9);
        expect(final.meta["newAccuracy"]).toBeCloseTo(accuracy(expectedFinal, input.newData), 9);
    });

    it("reports losses and teacher probabilities that match an independent evaluation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const oldParams = frames.find((frame) => frame.codeLineNumber === 0)!.meta["oldModel"] as number[];
        for (const frame of frames.filter((entry) => entry.meta["lambda"] !== undefined && entry.meta["ce"] !== undefined)) {
            const params = frame.meta["params"] as number[];
            const expected = losses(params, oldParams, input.newData, input.temperature);
            expect(frame.meta["ce"] as number).toBeCloseTo(expected.ce, 6);
            expect(frame.meta["kd"] as number).toBeCloseTo(expected.kd, 6);
        }
        const firstTeacherFrame = frames.find((frame) => frame.meta["teacher"] !== undefined)!;
        const expectedTeacher = softmax(logits(oldParams, input.newData[0]!.x).map((value) => value / input.temperature));
        (firstTeacherFrame.meta["teacher"] as number[]).forEach((value, index) => expect(value).toBeCloseTo(expectedTeacher[index]!, 9));
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => frame.meta["params"] ?? frame.meta["oldModel"]);
        const second = [...mod.run(input)].map((frame) => frame.meta["params"] ?? frame.meta["oldModel"]);
        expect(first).toEqual(second);
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
