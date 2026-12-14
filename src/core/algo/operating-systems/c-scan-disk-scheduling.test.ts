/**
 * c-scan-disk-scheduling.test.ts - Independent closed-form seek oracle, order
 * and permutation invariants, frame shape, line coverage, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./c-scan-disk-scheduling";
import type { VisualFrame } from "@/types";

interface Input {
    requests: number[];
    head: number;
    diskSize: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle from a closed form of the circular tour length. */
function oracle({ requests, head }: Input): { order: number[]; seek: number } {
    const asc = [...requests].sort((a, b) => a - b);
    const up = asc.filter((r) => r >= head);
    const low = asc.filter((r) => r < head);
    const order = [...up, ...low];
    const lastHigh = up.length > 0 ? (up[up.length - 1] as number) : head;
    const pre = up.length > 0 ? lastHigh - head : 0;
    let seek = pre;
    if (low.length > 0) {
        const wrap = lastHigh + (low[0] as number);
        const after = (low[low.length - 1] as number) - (low[0] as number);
        seek += wrap + after;
    }
    return { order, seek };
}

describe("C-SCAN Disk Scheduling", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent seek oracle and service order", () => {
        const expected = oracle(input);
        const last = collect(input).at(-1)!;
        expect(last.meta["totalSeek"]).toBe(expected.seek);
        expect(last.meta["order"]).toEqual(expected.order);
    });

    it("visits every request exactly once in circular order", () => {
        const last = collect(input).at(-1)!;
        const order = last.meta["order"] as number[];
        expect(order).toHaveLength(input.requests.length);
        expect([...order].sort((a, b) => a - b)).toEqual([...input.requests].sort((a, b) => a - b));
        const firstLow = order.findIndex((value, index) => index > 0 && value < order[index - 1]!);
        if (firstLow >= 0) {
            for (let i = firstLow; i < order.length; i += 1) {
                expect(order[i]!).toBeLessThan(input.head);
            }
        }
    });

    it("handles requests all above or all below the head", () => {
        const above = collect({ requests: [10, 20, 30], head: 5, diskSize: 100 }).at(-1)!;
        expect(above.meta["totalSeek"]).toBe(25);
        expect(above.meta["order"]).toEqual([10, 20, 30]);
        const below = collect({ requests: [10, 20], head: 90, diskSize: 100 }).at(-1)!;
        expect(below.meta["totalSeek"]).toBe(90 + 10 + 10);
        expect(below.meta["order"]).toEqual([10, 20]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.requests.length);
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
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
