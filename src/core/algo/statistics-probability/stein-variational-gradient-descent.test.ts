/**
 * stein-variational-gradient-descent.test.ts - Independent SVGD flow oracle,
 * contraction toward the target, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./stein-variational-gradient-descent";
import type { VisualFrame } from "@/types";

interface Input {
    mean: number[];
    sigma: number[];
    stepSize: number;
    iterations: number;
    bandwidth: number;
    seed: number;
    count: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function normalPair(rng: () => number): [number, number] {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    const radius = Math.sqrt(-2 * Math.log(u1));
    const angle = 2 * Math.PI * u2;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
}

/** Independent reimplementation of the particle flow. */
function reference(input: Input): Array<Array<[number, number]>> {
    const rng = makeRng(input.seed);
    const variance = input.sigma.map((s) => Math.max(1e-6, s * s));
    const particles: Array<[number, number]> = [];
    for (let i = 0; i < input.count; i += 1) {
        const [z0, z1] = normalPair(rng);
        particles.push([2 * z0, 2 * z1]);
    }
    const path: Array<Array<[number, number]>> = [];
    const h2 = input.bandwidth * input.bandwidth;
    for (let t = 0; t < input.iterations; t += 1) {
        const scores = particles.map(([x, y]) => [
            ((input.mean[0] ?? 0) - x) / (variance[0] ?? 1),
            ((input.mean[1] ?? 0) - y) / (variance[1] ?? 1),
        ] as [number, number]);
        const kernel = particles.map(([ax, ay]) =>
            particles.map(([bx, by]) => Math.exp(-(((ax - bx) ** 2 + (ay - by) ** 2) / (2 * h2)))),
        );
        const updates: Array<[number, number]> = [];
        for (let i = 0; i < particles.length; i += 1) {
            const [tx, ty] = particles[i] ?? [0, 0];
            let ux = 0;
            let uy = 0;
            for (let j = 0; j < particles.length; j += 1) {
                const [sx, sy] = particles[j] ?? [0, 0];
                const k = kernel[i]?.[j] ?? 0;
                const s = scores[j] ?? [0, 0];
                ux += k * (s[0] ?? 0) - ((sx - tx) / h2) * k;
                uy += k * (s[1] ?? 0) - ((sy - ty) / h2) * k;
            }
            updates.push([ux / particles.length, uy / particles.length]);
        }
        for (let i = 0; i < particles.length; i += 1) {
            const p = particles[i];
            const u = updates[i];
            if (p && u) {
                p[0] += input.stepSize * (u[0] ?? 0);
                p[1] += input.stepSize * (u[1] ?? 0);
            }
        }
        path.push(particles.map(([x, y]) => [x, y] as [number, number]));
    }
    return path;
}

function checkFrames(frames: VisualFrame[], count: number, iterations: number): void {
    expect(frames.length).toBe(3 * iterations + 2);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(count + 1);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? 0);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("Stein Variational Gradient Descent", () => {
    it("matches an independent particle flow", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.count, input.iterations);
        const expected = reference(input);
        for (let t = 0; t < expected.length; t += 1) {
            const move = frames[3 + t * 3];
            const nodes = move?.entities.filter((e) => e.metadata["role"] === "particle") ?? [];
            for (let i = 0; i < expected[t]!.length; i += 1) {
                expect(Number(nodes[i]?.metadata["x0"])).toBeCloseTo(expected[t]![i]![0], 9);
                expect(Number(nodes[i]?.metadata["x1"])).toBeCloseTo(expected[t]![i]![1], 9);
            }
        }
    });

    it("moves the particle mean toward the target and contracts the spread", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const first = frames[0]?.meta;
        const last = frames[frames.length - 1]?.meta;
        const initialDistance = Math.hypot(
            (first?.["particleMean"] as number[])[0]! - (input.mean[0] ?? 0),
            (first?.["particleMean"] as number[])[1]! - (input.mean[1] ?? 0),
        );
        const finalDistance = Math.hypot(
            (last?.["particleMean"] as number[])[0]! - (input.mean[0] ?? 0),
            (last?.["particleMean"] as number[])[1]! - (input.mean[1] ?? 0),
        );
        expect(finalDistance).toBeLessThan(initialDistance);
        expect(Number(last?.["spread"])).toBeLessThan(Number(first?.["spread"]));
    });

    it("is deterministic for a fixed seed and varies with the seed", () => {
        const a = [...mod.run({ seed: 9 })].map((frame) => frame.meta["spread"]);
        const b = [...mod.run({ seed: 9 })].map((frame) => frame.meta["spread"]);
        expect(a).toEqual(b);
        const c = [...mod.run({ seed: 10 })].map((frame) => frame.meta["spread"]);
        expect(c).not.toEqual(a);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
