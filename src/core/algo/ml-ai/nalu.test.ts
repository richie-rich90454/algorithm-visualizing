/**
 * nalu.test.ts - Independent forward pass, loss descent, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./nalu";
import type { VisualFrame } from "@/types";

type Point = [number, number];

interface Params {
    wg: number[];
    bg: number;
    wa: number[];
    ba: number;
    wm: number[];
    bm: number;
    ws: number[];
    bs: number;
}

interface Input {
    points: Point[];
    epochs: number;
    learningRate: number;
    seed: number;
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function forward(params: Params, x: Point) {
    const gate = sigmoid(params.wg[0]! * x[0] + params.wg[1]! * x[1] + params.bg);
    const addition = params.wa[0]! * x[0] + params.wa[1]! * x[1] + params.ba;
    const logMagnitude = Math.max(-6, Math.min(6, params.wm[0]! * x[0] + params.wm[1]! * x[1] + params.bm));
    const sign = Math.tanh(params.ws[0]! * x[0] + params.ws[1]! * x[1] + params.bs);
    const multiplication = Math.exp(logMagnitude) * sign;
    return { gate, addition, multiplication, output: gate * addition + (1 - gate) * multiplication };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(5);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("NALU", () => {
    it("shows terms that match an independent forward pass", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        for (const frame of frames) {
            const params = frame.meta["params"] as unknown as Params;
            const probe = frame.meta["probe"] as unknown as Point;
            const target = Number(frame.meta["probeTarget"]);
            const expected = forward(params, probe);
            const values = frame.entities.map((entity) => entity.value as number);
            expect(values[0]).toBeCloseTo(expected.gate, 10);
            expect(values[1]).toBeCloseTo(expected.addition, 10);
            expect(values[2]).toBeCloseTo(expected.multiplication, 10);
            expect(values[3]).toBeCloseTo(expected.output, 10);
            expect(values[4]).toBeCloseTo(target, 10);
        }
    });

    it("recomputes the final batch loss and predictions", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!;
        const params = final.meta["params"] as unknown as Params;
        const predictions = final.meta["predictions"] as number[];
        let loss = 0;
        for (let index = 0; index < input.points.length; index += 1) {
            const [a, b] = input.points[index]!;
            const output = forward(params, [a, b]).output;
            expect(predictions[index]).toBeCloseTo(output, 10);
            loss += 0.5 * (output - (a + b)) ** 2;
        }
        loss /= input.points.length;
        expect(Number(final.meta["loss"])).toBeCloseTo(loss, 10);
    });

    it("drives the loss down", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const initial = Number(frames[0]?.meta["loss"]);
        const final = Number(frames[frames.length - 1]?.meta["loss"]);
        expect(final).toBeLessThan(initial);
    });

    it("is deterministic for a fixed seed", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.description)).toEqual(b.map((frame) => frame.description));
        expect(a[a.length - 1]?.meta["params"]).toEqual(b[b.length - 1]?.meta["params"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
