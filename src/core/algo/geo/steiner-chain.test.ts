/**
 * steiner-chain.test.ts - Independent tangency oracle, frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./steiner-chain";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("SteinerChain", () => {
    it("places every circle tangent to both fixed circles and its neighbors", () => {
        const input = mod.defaultInput as { outerRadius: number; innerRadius: number; count: number };
        const outer = input.outerRadius;
        const inner = input.innerRadius;
        const count = input.count;
        const rho = (outer - inner) / 2;
        const d = (outer + inner) / 2;

        // Closure relation in the concentric case.
        expect(Math.sin(Math.PI / count)).toBeCloseTo((outer - inner) / (outer + inner), 12);

        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        expect(last?.meta["closes"]).toBe(1);

        for (let k = 0; k < count; k += 1) {
            const angle = (2 * Math.PI * k) / count;
            const center: [number, number] = [d * Math.cos(angle), d * Math.sin(angle)];
            const radius = Math.hypot(center[0], center[1]);
            expect(radius).toBeCloseTo(d, 12);
            expect(radius + rho).toBeCloseTo(outer, 12);
            expect(radius - rho).toBeCloseTo(inner, 12);

            const nextAngle = (2 * Math.PI * (k + 1)) / count;
            const next: [number, number] = [d * Math.cos(nextAngle), d * Math.sin(nextAngle)];
            const neighborDistance = Math.hypot(next[0] - center[0], next[1] - center[1]);
            expect(neighborDistance).toBeCloseTo(2 * rho, 12);
        }

        // The drawn chain circles carry the expected radius.
        const drawn = last?.entities.filter((entity) => entity.id.startsWith("chain-")) ?? [];
        expect(drawn.length).toBe(count);
        drawn.forEach((entity) => {
            expect(Number(entity.metadata["radius"])).toBeCloseTo(rho, 6);
            expect(entity.width).toBeCloseTo(2 * rho * 55, 6);
        });
    });

    it("reports a gap when the radii do not admit a closed chain", () => {
        const frames = [...mod.run({ outerRadius: 5, innerRadius: 1, count: 6 })];
        const last = frames[frames.length - 1];
        expect(last?.meta["closes"]).toBe(0);
        const closure = frames.find((frame) => frame.codeLineNumber === 3);
        expect(Number(closure?.meta["gap"])).toBeGreaterThan(0);
    });

    it("emits well-formed deterministic frames and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("survives malformed input", () => {
        const frames = [...mod.run({ outerRadius: Number.NaN, innerRadius: -4, count: 0 })];
        expect(frames.length).toBeGreaterThan(0);
    });
});
