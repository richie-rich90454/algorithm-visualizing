/**
 * bsdiff.test.ts - Independent patcher, round-trip property on several pairs,
 * frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bsdiff";

/** Independent patcher: reads the control triples and both byte streams. */
function oracleApply(
    oldBytes: number[],
    ctrl: number[][],
    diff: number[],
    extra: number[],
): number[] {
    const out: number[] = [];
    let oldPos = 0;
    let diffPos = 0;
    let extraPos = 0;
    for (const [x, y, z] of ctrl) {
        for (let k = 0; k < (x ?? 0); k += 1) {
            out.push(((diff[diffPos++] ?? 0) + (oldBytes[oldPos++] ?? 0)) & 0xff);
        }
        for (let k = 0; k < (y ?? 0); k += 1) out.push(extra[extraPos++] ?? 0);
        oldPos += z ?? 0;
    }
    return out;
}

function bytesOf(text: string): number[] {
    return [...text].map((c) => c.charCodeAt(0) & 0xff);
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("bsdiff binary delta", () => {
    it("reconstructs the new bytes through an independent patcher", () => {
        const pairs: Array<[string, string]> = [
            ["the quick brown fox", "the quick red fox jumps"],
            ["same text", "same text"],
            ["", "abc"],
            ["abc", ""],
            ["abcdefghij", "klmnopqrst"],
            ["header: v1\nbody: alpha beta gamma", "header: v2\nbody: alpha delta gamma"],
            ["aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaab"],
        ];
        for (const [oldText, newText] of pairs) {
            const last = collect({ oldText, newText }).at(-1)!;
            const ctrl = last.meta["ctrl"] as number[][];
            const diff = last.meta["diff"] as number[];
            const extra = last.meta["extra"] as number[];
            expect(oracleApply(bytesOf(oldText), ctrl, diff, extra)).toEqual(bytesOf(newText));
            expect(last.meta["roundTrip"]).toBe(true);
        }
    });

    it("works with explicit byte arrays", () => {
        const oldBytes = [0, 1, 2, 3, 4, 5, 250];
        const newBytes = [0, 1, 9, 3, 4, 5, 251, 7];
        const last = collect({ old: oldBytes, new: newBytes }).at(-1)!;
        expect(
            oracleApply(
                oldBytes,
                last.meta["ctrl"] as number[][],
                last.meta["diff"] as number[],
                last.meta["extra"] as number[],
            ),
        ).toEqual(newBytes);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
