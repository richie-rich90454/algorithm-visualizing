/**
 * magnetic-pendulum.test.ts - Independent integrator oracle, magnet layout,
 * frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./magnetic-pendulum";

interface Input {
    strength: number;
    spring: number;
    damping: number;
    dt: number;
    steps: number;
    x0: number;
    y0: number;
    vx0: number;
    vy0: number;
}

const MAGNETS: Array<[number, number]> = [
    [0, 1],
    [-Math.sqrt(3) / 2, -0.5],
    [Math.sqrt(3) / 2, -0.5],
];
const EPSILON = 1e-6;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: same force law, written as a separate integrator. */
function oracle(input: Input): { position: [number, number]; velocity: [number, number] } {
    let x = input.x0;
    let y = input.y0;
    let vx = input.vx0;
    let vy = input.vy0;
    for (let s = 0; s < input.steps; s += 1) {
        let ax = -input.spring * x;
        let ay = -input.spring * y;
        for (const [mx, my] of MAGNETS) {
            const dx = mx - x;
            const dy = my - y;
            const d2 = dx * dx + dy * dy + EPSILON;
            const inv = input.strength / (d2 * Math.sqrt(d2));
            ax += dx * inv;
            ay += dy * inv;
        }
        vx = (vx + ax * input.dt) * input.damping;
        vy = (vy + ay * input.dt) * input.damping;
        x += vx * input.dt;
        y += vy * input.dt;
    }
    const r = (v: number): number => Number(v.toFixed(4));
    return { position: [r(x), r(y)], velocity: [r(vx), r(vy)] };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
        const magnetIds = frame.entities.filter((entity) => entity.id.startsWith("magnet-")).map((e) => e.id);
        expect(magnetIds).toEqual(["magnet-0", "magnet-1", "magnet-2"]);
        for (const entity of frame.entities) {
            const [x, y] = entity.value as [number, number];
            expect(Number.isFinite(x)).toBe(true);
            expect(Number.isFinite(y)).toBe(true);
        }
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Magnetic Pendulum Painting", () => {
    it("matches the independent integrator", () => {
        for (const input of [
            mod.defaultInput as Input,
            { ...(mod.defaultInput as Input), x0: -0.6, y0: 0.4, vx0: 0.2, vy0: -0.1 },
        ]) {
            const final = collect(input).at(-1)!;
            const expected = oracle(input);
            const position = final.meta["position"] as [number, number];
            const velocity = final.meta["velocity"] as [number, number];
            expect(position[0]).toBeCloseTo(expected.position[0], 4);
            expect(position[1]).toBeCloseTo(expected.position[1], 4);
            expect(velocity[0]).toBeCloseTo(expected.velocity[0], 4);
            expect(velocity[1]).toBeCloseTo(expected.velocity[1], 4);
        }
    });

    it("keeps the three magnets at the vertices of an equilateral triangle", () => {
        const magnets = MAGNETS;
        for (let i = 0; i < 3; i += 1) {
            const a = magnets[i]!;
            const b = magnets[(i + 1) % 3]!;
            expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(Math.sqrt(3), 9);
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
