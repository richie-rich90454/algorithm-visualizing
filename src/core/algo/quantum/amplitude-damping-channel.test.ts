/** amplitude-damping-channel.test.ts - Closed-form oracle, positivity, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./amplitude-damping-channel";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("amplitude-damping-channel", () => {
    it("matches the closed form for excited population and coherence", () => {
        const cases = [
            { gamma: 0.2, applications: 6, excited: 0.5, coherence: 0.5 },
            { gamma: 0.5, applications: 4, excited: 0.8, coherence: 0.2 },
            { gamma: 0.1, applications: 10, excited: 0.3, coherence: -0.3 },
            { gamma: 1, applications: 3, excited: 0.6, coherence: 0.1 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const rho = frames[frames.length - 1]!.meta["rho"] as number[];
            const q0 = input.excited;
            const p0 = 1 - q0;
            const c0 = Math.max(-Math.sqrt(p0 * q0), Math.min(Math.sqrt(p0 * q0), input.coherence));
            const expectedQ = Math.pow(1 - input.gamma, input.applications) * q0;
            const expectedC = Math.pow(1 - input.gamma, input.applications / 2) * c0;
            expect(rho[1]).toBeCloseTo(expectedQ, 12);
            expect(rho[0]).toBeCloseTo(1 - expectedQ, 12);
            expect(rho[2]).toBeCloseTo(expectedC, 12);
        }
    });

    it("keeps every state normalized and positive semidefinite", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const [p, q, c] = frame.meta["rho"] as number[];
            expect(p! + q!).toBeCloseTo(1, 12);
            expect(p! * q! - c! * c!).toBeGreaterThanOrEqual(-1e-12);
            const purity = Number(frame.meta["purity"]);
            expect(purity).toBeGreaterThanOrEqual(-1e-12);
            expect(purity).toBeLessThanOrEqual(1 + 1e-12);
        }
    });

    it("never increases the excited population or coherence magnitude", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let previousQ = 1;
        let previousC = 1;
        for (const frame of frames) {
            const [, q, c] = frame.meta["rho"] as number[];
            expect(q!).toBeLessThanOrEqual(previousQ + 1e-12);
            expect(Math.abs(c!)).toBeLessThanOrEqual(previousC + 1e-12);
            previousQ = q!;
            previousC = Math.abs(c!);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        const second = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
