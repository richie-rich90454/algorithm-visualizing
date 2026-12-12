import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./soup-servings";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every serving sequence; the depth is bounded because A always drops. */
function bruteForce(n: number): number {
    const walk = (a: number, b: number): number => {
        if (a <= 0 && b <= 0) return 0.5;
        if (a <= 0) return 1;
        if (b <= 0) return 0;
        return (
            (walk(a - 100, b) + walk(a - 75, b - 25) + walk(a - 50, b - 50) + walk(a - 25, b - 75)) / 4
        );
    };
    return walk(n, n);
}

describe("SoupServings", () => {
    it("yields well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const seen = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("matches exhaustive enumeration of serving sequences", () => {
        for (const n of [25, 50, 75, 100]) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer as number).toBeCloseTo(bruteForce(n), 10);
        }
    });

    it("stays a probability and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        for (const frame of first) {
            const answer = frame.meta.answer;
            if (typeof answer === "number") {
                expect(answer).toBeGreaterThanOrEqual(0);
                expect(answer).toBeLessThanOrEqual(1);
            }
        }
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
