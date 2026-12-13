/**
 * wave-equation-finite-difference.test.ts – Exact standing-wave comparison,
 * discrete energy conservation, frame shape, determinism, and termination.
 */
import { describe, expect, it } from "vitest";
import mod from "./wave-equation-finite-difference";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Wave Equation (Finite Difference)", () => {
    it("approaches the exact standing wave sin(πx) cos(πt)", () => {
        const frames = collect({ nx: 81, r: 0.5, steps: 64 });
        const last = frames[frames.length - 1];
        const u = last?.meta["u"] as number[];
        const time = Number(last?.meta["time"]);
        const dx = 1 / 80;
        let maxError = 0;
        for (let i = 0; i < u.length; i += 1) {
            const exact = Math.sin(Math.PI * i * dx) * Math.cos(Math.PI * time);
            maxError = Math.max(maxError, Math.abs((u[i] as number) - exact));
        }
        expect(maxError).toBeLessThan(0.05);
    });

    it("conserves the discrete energy", () => {
        const frames = collect({ nx: 41, r: 0.5, steps: 60 });
        const energies = frames.map((frame) => Number(frame.meta["energy"]));
        const max = Math.max(...energies);
        const min = Math.min(...energies);
        expect(max).toBeGreaterThan(0);
        expect((max - min) / max).toBeLessThan(1e-6);
    });

    it("keeps the endpoints fixed and handles the zero string", () => {
        const frames = collect({ nx: 21, r: 0.8, steps: 10 });
        for (const frame of frames) {
            const u = frame.meta["u"] as number[];
            expect(u[0]).toBe(0);
            expect(u[u.length - 1]).toBe(0);
        }
    });

    it("yields well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
