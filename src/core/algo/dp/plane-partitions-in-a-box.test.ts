/**
 * plane-partitions-in-a-box.test.ts - Brute-force enumeration oracle,
 * MacMahon product check, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./plane-partitions-in-a-box";

function bruteCount(a: number, b: number, c: number): number {
    const cells = a * b;
    const grid = new Array<number>(cells).fill(0);
    let count = 0;
    const walk = (index: number): void => {
        if (index === cells) {
            count += 1;
            return;
        }
        const row = Math.floor(index / a);
        const col = index % a;
        const fromLeft = col > 0 ? (grid[index - 1] ?? c) : c;
        const fromUp = row > 0 ? (grid[index - a] ?? c) : c;
        const cap = Math.min(fromLeft, fromUp);
        for (let value = 0; value <= cap; value += 1) {
            grid[index] = value;
            walk(index + 1);
        }
        grid[index] = 0;
    };
    walk(0);
    return count;
}

function macMahon(a: number, b: number, c: number): number {
    let value = 1;
    for (let i = 1; i <= a; i += 1) {
        for (let j = 1; j <= b; j += 1) {
            for (let k = 1; k <= c; k += 1) {
                value = (value * (i + j + k - 1)) / (i + j + k - 2);
            }
        }
    }
    return Math.round(value);
}

function finalAnswer(input: unknown): number {
    const frames = [...mod.run(input)];
    const last = frames[frames.length - 1];
    return Number(last?.meta["answer"]);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges.length).toBe(0);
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

describe("PlanePartitionsInABox", () => {
    it("matches brute force and MacMahon on the default box", () => {
        expect(finalAnswer(mod.defaultInput)).toBe(20);
        expect(bruteCount(2, 2, 2)).toBe(20);
        expect(macMahon(2, 2, 2)).toBe(20);
    });

    it("matches brute force on other small boxes", () => {
        for (const [a, b, c] of [
            [1, 1, 3],
            [2, 2, 3],
            [2, 3, 2],
            [3, 2, 2],
        ] as Array<[number, number, number]>) {
            expect(finalAnswer({ a, b, c })).toBe(bruteCount(a, b, c));
            expect(bruteCount(a, b, c)).toBe(macMahon(a, b, c));
        }
    });

    it("emits well-formed deterministic frames and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });
});
