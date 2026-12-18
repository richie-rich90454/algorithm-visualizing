/**
 * conflict-serializability.test.ts - Brute-force serial-order oracle, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./conflict-serializability";
import type { VisualFrame } from "@/types";

interface Operation {
    txn: number;
    op: "r" | "w";
    item: string;
}

function permutations<T>(items: T[]): T[][] {
    if (items.length <= 1) return [items];
    const result: T[][] = [];
    items.forEach((item, index) => {
        const rest = [...items.slice(0, index), ...items.slice(index + 1)];
        for (const tail of permutations(rest)) result.push([item, ...tail]);
    });
    return result;
}

/** Enumerate every serial order and keep those conflict equivalent to the schedule. */
function bruteForce(schedule: Operation[]): { serializable: boolean; orders: number[][] } {
    const txns = [...new Set(schedule.map((operation) => operation.txn))];
    const orders = permutations(txns).filter((order) => {
        const position = new Map(order.map((txn, index) => [txn, index]));
        for (let i = 0; i < schedule.length; i += 1) {
            for (let j = i + 1; j < schedule.length; j += 1) {
                const first = schedule[i]!;
                const second = schedule[j]!;
                if (first.item !== second.item || first.txn === second.txn) continue;
                if (first.op !== "w" && second.op !== "w") continue;
                if ((position.get(first.txn) ?? 0) > (position.get(second.txn) ?? 0)) return false;
            }
        }
        return true;
    });
    return { serializable: orders.length > 0, orders };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Conflict serializability", () => {
    it("matches brute-force serial-order enumeration on several schedules", () => {
        const cases: Operation[][] = [
            [
                { txn: 1, op: "r", item: "A" },
                { txn: 2, op: "r", item: "B" },
                { txn: 1, op: "w", item: "A" },
                { txn: 2, op: "w", item: "B" },
                { txn: 3, op: "r", item: "A" },
                { txn: 3, op: "w", item: "B" },
            ],
            [
                { txn: 1, op: "r", item: "A" },
                { txn: 2, op: "w", item: "A" },
                { txn: 2, op: "r", item: "B" },
                { txn: 1, op: "w", item: "B" },
            ],
            [
                { txn: 1, op: "w", item: "A" },
                { txn: 2, op: "r", item: "A" },
                { txn: 2, op: "w", item: "B" },
                { txn: 1, op: "r", item: "B" },
            ],
            [
                { txn: 1, op: "r", item: "A" },
                { txn: 1, op: "w", item: "A" },
                { txn: 2, op: "r", item: "A" },
                { txn: 2, op: "w", item: "A" },
            ],
            [
                { txn: 1, op: "r", item: "A" },
                { txn: 2, op: "r", item: "A" },
                { txn: 3, op: "r", item: "A" },
            ],
            [{ txn: 4, op: "w", item: "Z" }],
        ];
        for (const schedule of cases) {
            const frames = [...mod.run({ schedule })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const expected = bruteForce(schedule);
            expect(Boolean(final?.["serializable"])).toBe(expected.serializable);
            expect(Boolean(final?.["cycle"])).toBe(!expected.serializable);
            if (expected.serializable) {
                const order = final?.["order"] as number[];
                expect(
                    expected.orders.some((candidate) => candidate.join(",") === order.join(",")),
                ).toBe(true);
            } else {
                expect(final?.["order"]).toEqual([]);
            }
        }
    });

    it("references every pseudocode line on the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
