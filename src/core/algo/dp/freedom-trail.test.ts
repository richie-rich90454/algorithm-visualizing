import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./freedom-trail";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Exhaustively try every matching ring position for each key character. */
function bruteForce(ring: string, key: string): number {
    const size = ring.length;
    const positions = new Map<string, number[]>();
    for (let i = 0; i < size; i += 1) {
        const ch = ring[i] ?? "";
        positions.set(ch, [...(positions.get(ch) ?? []), i]);
    }
    const distance = (from: number, to: number): number => {
        const direct = Math.abs(from - to);
        return Math.min(direct, size - direct);
    };
    let best = Infinity;
    const walk = (index: number, at: number, cost: number): void => {
        if (index === key.length) {
            best = Math.min(best, cost);
            return;
        }
        for (const pos of positions.get(key[index] ?? "") ?? []) {
            walk(index + 1, pos, cost + distance(at, pos) + 1);
        }
    };
    walk(0, 0, 0);
    return key.length === 0 ? 0 : best;
}

describe("FreedomTrail", () => {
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

    it("matches the exhaustive position search", () => {
        const cases = [
            { ring: "godding", key: "gd" },
            { ring: "abc", key: "abc" },
            { ring: "caotmcaata", key: "cat" },
            { ring: "aaaa", key: "aa" },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(bruteForce(input.ring, input.key));
        }
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(5000);
    });
});
