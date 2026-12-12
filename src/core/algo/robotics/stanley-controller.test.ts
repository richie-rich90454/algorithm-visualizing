/**
 * stanley-controller.test.ts - Steering law, cross-track sign, convergence,
 * frame shape, pseudocode coverage, determinism, and termination.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./stanley-controller";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function shapes(frames: VisualFrame[]): Set<number> {
    const code = mod.pseudocode ?? [];
    expect(code.length).toBeGreaterThanOrEqual(5);
    expect(code.length).toBeLessThanOrEqual(12);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        expect(frame.codeLineNumber).toBeTypeOf("number");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    return used;
}

describe("Stanley Controller", () => {
    it("obeys delta = psi + atan(k e / v)", () => {
        const frames = collect();
        let checked = 0;
        for (const frame of frames) {
            const e = frame.meta["crossTrack"];
            const psi = frame.meta["headingError"];
            const delta = frame.meta["steering"];
            if (typeof e === "number" && typeof psi === "number" && typeof delta === "number") {
                expect(delta).toBeCloseTo(
                    Math.max(-0.6, Math.min(0.6, psi + Math.atan((2.5 * e) / 30))),
                    9,
                );
                checked += 1;
            }
        }
        expect(checked).toBeGreaterThan(5);
    });

    it("reports a cross-track sign that points toward the correction", () => {
        const input = { ...(mod.defaultInput as object), speed: 20, maxSteps: 10 } as unknown;
        const frames = collect(input);
        for (const frame of frames) {
            const e = frame.meta["crossTrack"];
            const delta = frame.meta["steering"];
            if (typeof e === "number" && typeof delta === "number" && Math.abs(e) > 1) {
                const lateral = Math.atan((2.5 * e) / 20);
                expect(Math.sign(delta - (frame.meta["headingError"] as number))).toBe(Math.sign(lateral));
            }
        }
    });

    it("converges toward the path and the goal", () => {
        const frames = collect();
        const errors = frames
            .map((f) => f.meta["crossTrack"])
            .filter((v): v is number => typeof v === "number")
            .map(Math.abs);
        expect(errors.length).toBeGreaterThan(10);
        const tail = errors.slice(-10);
        expect(Math.max(...tail)).toBeLessThan(12);
        const last = frames[frames.length - 1]!;
        expect(last.meta["distanceToGoal"] as number).toBeLessThan(60);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const used = shapes(collect());
        const code = mod.pseudocode ?? [];
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
