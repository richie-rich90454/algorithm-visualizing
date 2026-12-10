/**
 * race-car-dp.test.ts - Breadth-first search oracle, frame shape, termination,
 * and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./race-car-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Shortest instruction sequence found by BFS over (position, speed). */
function bfs(target: number): number {
    const limit = 4 * target + 10;
    const dist = new Map<string, number>([["0,1", 0]]);
    const queue: Array<[number, number]> = [[0, 1]];
    let head = 0;
    while (head < queue.length) {
        const [pos, speed] = queue[head] as [number, number];
        head += 1;
        const d = dist.get(`${pos},${speed}`) ?? 0;
        if (pos === target) return d;
        const options: Array<[number, number]> = [
            [pos + speed, speed * 2],
            [pos, speed > 0 ? -1 : 1],
        ];
        for (const [nextPos, nextSpeed] of options) {
            if (nextPos < 0 || nextPos > limit) continue;
            const key = `${nextPos},${nextSpeed}`;
            if (!dist.has(key)) {
                dist.set(key, d + 1);
                queue.push([nextPos, nextSpeed]);
            }
        }
    }
    return -1;
}

describe("Race Car", () => {
    it("matches the BFS oracle for small targets", () => {
        for (let target = 0; target <= 12; target += 1) {
            const frames = collect({ target });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(bfs(target));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
