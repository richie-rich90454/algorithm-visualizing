/**
 * vector-field-histogram.test.ts - Independent histogram and valley oracle,
 * steering direction, progress, frame shape, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./vector-field-histogram";

interface Point {
    x: number;
    y: number;
}

interface Input {
    start: Point;
    goal: Point;
    obstacles: Point[];
    sectors: number;
    maxRange: number;
    threshold: number;
    speed: number;
    dt: number;
    maxSteps: number;
}

const TAU = Math.PI * 2;

function wrap(angle: number): number {
    let a = angle;
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
}

function histogramAt(robot: Point, input: Input): number[] {
    const raw = new Array<number>(input.sectors).fill(0);
    for (const obstacle of input.obstacles) {
        const dx = obstacle.x - robot.x;
        const dy = obstacle.y - robot.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= input.maxRange) continue;
        const angle = Math.atan2(dy, dx);
        const index =
            Math.floor((((angle % TAU) + TAU) % TAU) / (TAU / input.sectors)) % input.sectors;
        raw[index] = (raw[index] ?? 0) + (1 - distance / input.maxRange) ** 2 * 8;
    }
    const kernel = [1, 2, 3, 2, 1];
    const smooth = new Array<number>(input.sectors).fill(0);
    for (let i = 0; i < input.sectors; i += 1) {
        let sum = 0;
        for (let k = -2; k <= 2; k += 1) {
            sum +=
                (raw[(((i + k) % input.sectors) + input.sectors) % input.sectors] ?? 0) *
                (kernel[k + 2] ?? 0);
        }
        smooth[i] = sum / 9;
    }
    return smooth;
}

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
        expect(frame.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(
            true,
        );
        expect(frame.codeLineNumber).toBeTypeOf("number");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    return used;
}

describe("Vector Field Histogram", () => {
    it("matches an independent histogram and valley selection", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        const decisions = frames.filter((f) => f.codeLineNumber === 3);
        expect(decisions.length).toBeGreaterThan(5);
        for (const frame of decisions) {
            const pose = frame.meta["pose"] as number[];
            const expected = histogramAt({ x: pose[0]!, y: pose[1]! }, input);
            const reported = frame.meta["histogram"] as number[];
            for (let i = 0; i < expected.length; i += 1) {
                expect(reported[i]).toBeCloseTo(expected[i]!, 9);
            }
            const goalAngle = Math.atan2(input.goal.y - pose[1]!, input.goal.x - pose[0]!);
            const center = (index: number): number => wrap((index + 0.5) * (TAU / input.sectors));
            const valleys = expected
                .map((value, index) => ({ value, index }))
                .filter((entry) => entry.value < input.threshold)
                .map((entry) => entry.index);
            const chosen = frame.meta["chosen"] as number;
            if (valleys.length > 0) {
                expect(valleys).toContain(chosen);
                const best = valleys.reduce((b, index) =>
                    Math.abs(wrap(center(index) - goalAngle)) <
                    Math.abs(wrap(center(b) - goalAngle))
                        ? index
                        : b,
                );
                expect(chosen).toBe(best);
            } else {
                const minimum = Math.min(...expected);
                expect(expected[chosen]).toBeCloseTo(minimum, 9);
            }
            expect(frame.meta["chosenAngle"] as number).toBeCloseTo(center(chosen), 9);
            expect(frame.meta["goalAngle"] as number).toBeCloseTo(goalAngle, 9);
        }
    });

    it("moves the robot along the chosen sector", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        let previous: number[] | null = null;
        let checked = 0;
        for (const frame of frames) {
            const pose = frame.meta["pose"] as number[];
            if (frame.codeLineNumber === 4 && previous) {
                const dx = pose[0]! - previous[0]!;
                const dy = pose[1]! - previous[1]!;
                expect(Math.hypot(dx, dy)).toBeCloseTo(input.speed * input.dt, 6);
                expect(Math.atan2(dy, dx)).toBeCloseTo(frame.meta["chosenAngle"] as number, 6);
                checked += 1;
            }
            previous = pose;
        }
        expect(checked).toBeGreaterThan(5);
    });

    it("makes progress toward the goal", () => {
        const frames = collect();
        const last = frames[frames.length - 1]!;
        const first = frames[0]!;
        expect(last.meta["distanceToGoal"] as number).toBeLessThan(
            first.meta["distanceToGoal"] as number,
        );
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
