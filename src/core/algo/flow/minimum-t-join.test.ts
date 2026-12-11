/**
 * minimum-t-join.test.ts – Brute-force oracle and frame checks for Minimum T-Join.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import minimumTJoin from "./minimum-t-join";

type Edge = [string, string, number];
interface Task {
    vertices: string[];
    edges: Edge[];
    terminals: string[];
}

const task = minimumTJoin.defaultInput as Task;

/** Exhaustively search every edge subset for the cheapest one with odd set T. */
function bruteForceTJoin(input: Task): number {
    const target = new Set(input.terminals);
    let best = Infinity;
    for (let mask = 0; mask < 1 << input.edges.length; mask += 1) {
        const degree = new Map<string, number>(input.vertices.map((v) => [v, 0]));
        let weight = 0;
        for (let i = 0; i < input.edges.length; i += 1) {
            if ((mask & (1 << i)) === 0) {
                continue;
            }
            const [a, b, w] = input.edges[i] as Edge;
            degree.set(a, (degree.get(a) ?? 0) + 1);
            degree.set(b, (degree.get(b) ?? 0) + 1);
            weight += w;
        }
        let valid = true;
        for (const v of input.vertices) {
            const odd = (degree.get(v) ?? 0) % 2 === 1;
            if (odd !== target.has(v)) {
                valid = false;
                break;
            }
        }
        if (valid) {
            best = Math.min(best, weight);
        }
    }
    return best;
}

/** Drain the generator into an array, with a hard frame cap for termination. */
function drain(): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of minimumTJoin.run(minimumTJoin.defaultInput)) {
        frames.push(frame);
        if (frames.length > 5000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("MinimumTJoin", () => {
    it("matches the brute-force optimum", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta.feasible).toBe(true);
        expect(final.meta.weight).toBe(bruteForceTJoin(task));
    });

    it("emits well-formed frames with sequential step numbers", () => {
        const frames = drain();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(7);
        });
    });

    it("terminates on the default input", () => {
        expect(() => drain()).not.toThrow();
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
