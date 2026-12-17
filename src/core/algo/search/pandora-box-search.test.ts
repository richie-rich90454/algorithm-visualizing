/**
 * pandora-box-search.test.ts – Compares the reservation rule with an exact DP.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pandora-box-search";

interface Box {
    cost: number;
    value: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function optimalPayoff(boxes: Box[]): number {
    const n = boxes.length;
    const memo = new Map<string, number>();
    const solve = (mask: number, best: number): number => {
        const key = `${mask}|${best}`;
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        let answer = best;
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) continue;
            const box = boxes[i] as Box;
            answer = Math.max(
                answer,
                -box.cost + solve(mask | (1 << i), Math.max(best, box.value)),
            );
        }
        memo.set(key, answer);
        return answer;
    };
    return solve(0, 0);
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.entities.length).toBeGreaterThan(0);
        for (const entity of frame.entities) expect(entity.type).toBe("cell");
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    }
}

describe("Pandora's Box Search", () => {
    it("matches the exact dynamic-programming optimum on the default", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames, true);
        const boxes = (mod.defaultInput as { boxes: Box[] }).boxes;
        const last = frames[frames.length - 1] as VisualFrame;
        expect(Number(last.meta.payoff)).toBe(optimalPayoff(boxes));
    });

    it("matches the optimum on seeded random instances", () => {
        let seed = 20240517;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 200; trial += 1) {
            const count = 1 + (next() % 7);
            const boxes: Box[] = Array.from({ length: count }, () => ({
                cost: next() % 6,
                value: (next() % 21) - 5,
            }));
            const frames = collect({ boxes });
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(Number(last.meta.payoff)).toBe(optimalPayoff(boxes));
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });
});
