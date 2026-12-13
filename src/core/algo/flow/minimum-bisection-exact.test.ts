/**
 * minimum-bisection-exact.test.ts – Brute-force balanced-cut oracle, frame
 * shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-bisection-exact";

type Edge = [string, string, number];

/** Enumerate every balanced split and keep the cheapest cut. */
function bruteForce(vertices: string[], edges: Edge[]): number {
    const n = vertices.length;
    const half = Math.floor(n / 2);
    let best = Infinity;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let bits = 0;
        for (let i = 0; i < n; i += 1) {
            bits += (mask >> i) & 1;
        }
        if (bits !== half) {
            continue;
        }
        let cut = 0;
        for (const [a, b, w] of edges) {
            const ia = vertices.indexOf(a);
            const ib = vertices.indexOf(b);
            if (((mask >> ia) & 1) !== ((mask >> ib) & 1)) {
                cut += w;
            }
        }
        best = Math.min(best, cut);
    }
    return best;
}

function drain(input: unknown): VisualFrame[] {
    const frames: VisualFrame[] = [];
    let guard = 0;
    for (const frame of mod.run(input)) {
        frames.push(frame);
        guard += 1;
        if (guard > 5000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("Minimum Bisection (Exact)", () => {
    it("matches the brute-force optimum on the default graph", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: Edge[] };
        const expected = bruteForce(input.vertices, input.edges);
        const final = drain(mod.defaultInput).at(-1)!;
        expect(final.meta.best).toBe(expected);
    });

    it("matches the brute-force optimum on a second graph", () => {
        const input = {
            vertices: ["a", "b", "c", "d", "e", "f", "g", "h"],
            edges: [
                ["a", "b", 1],
                ["b", "c", 1],
                ["c", "d", 1],
                ["d", "e", 1],
                ["e", "f", 1],
                ["f", "g", 1],
                ["g", "h", 1],
                ["h", "a", 1],
                ["a", "e", 4],
                ["c", "g", 4],
            ] as Edge[],
        };
        const expected = bruteForce(input.vertices, input.edges);
        const final = drain(input).at(-1)!;
        expect(final.meta.best).toBe(expected);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = drain(mod.defaultInput);
        const used = new Set<number>();
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("graph");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < mod.pseudocode!.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(frames.map((frame) => frame.stepNumber)).toEqual(frames.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = drain(mod.defaultInput);
        const second = drain(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
