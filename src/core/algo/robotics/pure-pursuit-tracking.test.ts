/**
 * pure-pursuit-tracking.test.ts - Curvature law, lookahead geometry, tracking
 * error, frame shape, pseudocode coverage, determinism, and termination.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pure-pursuit-tracking";

type Point = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function distanceToPolyline(path: Point[], p: Point): number {
    let best = Infinity;
    for (let i = 0; i + 1 < path.length; i += 1) {
        const [ax, ay] = path[i]!;
        const [bx, by] = path[i + 1]!;
        const dx = bx - ax;
        const dy = by - ay;
        const lenSq = dx * dx + dy * dy;
        const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / lenSq));
        best = Math.min(best, Math.hypot(p[0] - (ax + dx * t), p[1] - (ay + dy * t)));
    }
    return best;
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

describe("Pure Pursuit Tracking", () => {
    it("obeys the curvature law k = 2 sin(alpha) / L", () => {
        const frames = collect();
        let checked = 0;
        for (const frame of frames) {
            const alpha = frame.meta["alpha"];
            const curvature = frame.meta["curvature"];
            if (typeof alpha === "number" && typeof curvature === "number") {
                expect(curvature).toBeCloseTo((2 * Math.sin(alpha)) / 70, 9);
                checked += 1;
            }
        }
        expect(checked).toBeGreaterThan(5);
    });

    it("keeps the lookahead target on the path", () => {
        const input = mod.defaultInput as { waypoints: Point[] };
        const frames = collect();
        let checked = 0;
        for (const frame of frames) {
            const target = frame.meta["target"] as number[] | undefined;
            if (!target) continue;
            expect(distanceToPolyline(input.waypoints, [target[0]!, target[1]!])).toBeLessThan(1e-6);
            checked += 1;
        }
        expect(checked).toBeGreaterThan(5);
    });

    it("tracks a gentle path with bounded cross-track error and makes progress", () => {
        const frames = collect();
        const errors = frames
            .map((f) => f.meta["crossTrack"])
            .filter((v): v is number => typeof v === "number");
        expect(errors.length).toBeGreaterThan(5);
        expect(Math.max(...errors)).toBeLessThan(35);
        const last = frames[frames.length - 1]!;
        const first = frames[0]!;
        expect(last.meta["distanceToGoal"] as number).toBeLessThan(
            Math.hypot(450 - 80, 320 - 330),
        );
        expect(first.meta["pathLength"] as number).toBeGreaterThan(300);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const used = shapes(frames);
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
