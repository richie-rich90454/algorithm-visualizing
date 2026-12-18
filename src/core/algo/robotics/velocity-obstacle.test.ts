/**
 * velocity-obstacle.test.ts - Independent closest-approach oracle, selection
 * optimality, kinematics, progress, frame shape, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./velocity-obstacle";

interface ObstacleState {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function clearance(
    robot: number[],
    velocity: number[],
    obstacles: ObstacleState[],
    robotRadius: number,
    horizon: number,
): number {
    let worst = Infinity;
    for (const obstacle of obstacles) {
        const px = obstacle.x - robot[0]!;
        const py = obstacle.y - robot[1]!;
        const vx = velocity[0]! - obstacle.vx;
        const vy = velocity[1]! - obstacle.vy;
        const speedSq = vx * vx + vy * vy;
        const t = speedSq > 1e-12 ? clamp(-(px * vx + py * vy) / speedSq, 0, horizon) : 0;
        const distance = Math.hypot(px + vx * t, py + vy * t);
        worst = Math.min(worst, distance - (robotRadius + obstacle.radius));
    }
    return worst;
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

describe("Velocity Obstacle Avoidance", () => {
    it("matches the independent closest-approach clearance", () => {
        const frames = collect();
        const evaluations = frames.filter((f) => String(f.description).startsWith("Score"));
        expect(evaluations.length).toBeGreaterThan(10);
        for (const frame of evaluations) {
            const pose = frame.meta["pose"] as number[];
            const obstacles = frame.meta["obstacleState"] as number[][];
            const robotRadius = frame.meta["robotRadius"] as number;
            const horizon = frame.meta["horizon"] as number;
            const desired = frame.meta["desired"] as number[];
            const candidates = frame.meta["candidates"] as number[][];
            expect(candidates.length).toBe(51);
            const obstacleObjects: ObstacleState[] = obstacles.map(([x, y, vx, vy, radius]) => ({
                x: x!,
                y: y!,
                vx: vx!,
                vy: vy!,
                radius: radius!,
            }));
            for (const [vx, vy, gap, safe, cost] of candidates) {
                const expected = clearance(pose, [vx!, vy!], obstacleObjects, robotRadius, horizon);
                expect(gap!).toBeCloseTo(expected, 9);
                expect(safe).toBe(expected >= 0 ? 1 : 0);
                expect(cost!).toBeCloseTo((vx! - desired[0]!) ** 2 + (vy! - desired[1]!) ** 2, 9);
            }
        }
    });

    it("chooses the best safe candidate, or the largest clearance if none", () => {
        const frames = collect();
        const selections = frames.filter((f) => f.meta["chosen"] !== undefined);
        expect(selections.length).toBeGreaterThan(10);
        for (const frame of selections) {
            const candidates = frame.meta["candidates"] as number[][];
            const chosen = frame.meta["chosen"] as number;
            const safe = candidates
                .map((c, i) => ({ i, safe: c[3] === 1, cost: c[4]!, gap: c[2]! }))
                .filter((c) => c.safe);
            if (safe.length > 0) {
                const best = safe.reduce((b, c) => (c.cost < b.cost ? c : b));
                expect(chosen).toBe(best.i);
                expect(frame.meta["chosenSafe"]).toBe(true);
            } else {
                const best = candidates
                    .map((c, i) => ({ i, gap: c[2]! }))
                    .reduce((b, c) => (c.gap > b.gap ? c : b));
                expect(chosen).toBe(best.i);
            }
            const velocity = frame.meta["chosenVelocity"] as number[];
            expect(velocity[0]).toBeCloseTo(candidates[chosen]![0]!, 12);
            expect(velocity[1]).toBeCloseTo(candidates[chosen]![1]!, 12);
        }
    });

    it("moves the robot by chosen velocity times dt", () => {
        const frames = collect();
        const dt = (mod.defaultInput as { dt: number }).dt;
        let previous: number[] | null = null;
        let checked = 0;
        for (const frame of frames) {
            const pose = frame.meta["pose"] as number[];
            if (frame.meta["chosen"] !== undefined && previous) {
                const velocity = frame.meta["chosenVelocity"] as number[];
                expect(pose[0]! - previous[0]!).toBeCloseTo(velocity[0]! * dt, 9);
                expect(pose[1]! - previous[1]!).toBeCloseTo(velocity[1]! * dt, 9);
                checked += 1;
            }
            if (frame.meta["candidates"] !== undefined && frame.meta["chosen"] === undefined)
                previous = pose;
        }
        expect(checked).toBeGreaterThan(10);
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
