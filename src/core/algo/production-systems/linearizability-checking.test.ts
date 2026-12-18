/**
 * linearizability-checking.test.ts - Exhaustive permutation oracle, reported
 * order validation, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./linearizability-checking";

interface HistoryOp {
    op: "write" | "read";
    value: number;
    start: number;
    end: number;
}

function permutations(values: number[]): number[][] {
    if (values.length <= 1) return [values];
    const out: number[][] = [];
    values.forEach((value, index) => {
        const rest = [...values.slice(0, index), ...values.slice(index + 1)];
        for (const tail of permutations(rest)) out.push([value, ...tail]);
    });
    return out;
}

/** Brute-force every permutation that respects real time. */
function oracle(ops: HistoryOp[]): { linearizable: boolean; order: number[] | null } {
    const n = ops.length;
    for (const perm of permutations([...Array(n).keys()])) {
        let respectsTime = true;
        for (let a = 0; a < n && respectsTime; a += 1) {
            for (let b = a + 1; b < n; b += 1) {
                if (ops[perm[b]!]!.end < ops[perm[a]!]!.start) {
                    respectsTime = false;
                    break;
                }
            }
        }
        if (!respectsTime) continue;
        let register = 0;
        let valid = true;
        for (const index of perm) {
            const op = ops[index]!;
            if (op.op === "read") {
                if (op.value !== register) {
                    valid = false;
                    break;
                }
            } else {
                register = op.value;
            }
        }
        if (valid) return { linearizable: true, order: perm };
    }
    return { linearizable: false, order: null };
}

function validOrder(ops: HistoryOp[], order: number[]): boolean {
    if (order.length !== ops.length) return false;
    if (new Set(order).size !== ops.length) return false;
    for (let a = 0; a < order.length; a += 1) {
        for (let b = a + 1; b < order.length; b += 1) {
            if (ops[order[b]!]!.end < ops[order[a]!]!.start) return false;
        }
    }
    let register = 0;
    for (const index of order) {
        const op = ops[index]!;
        if (op.op === "read") {
            if (op.value !== register) return false;
        } else {
            register = op.value;
        }
    }
    return true;
}

function checkFrames(frames: VisualFrame[], count: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(count + 1);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.entities.every((e) => typeof e.metadata["row"] === "number")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Linearizability checking", () => {
    it("agrees with exhaustive permutation search", () => {
        const cases: HistoryOp[][] = [
            (mod.defaultInput as { history: HistoryOp[] }).history,
            [
                { op: "write", value: 1, start: 0, end: 2 },
                { op: "read", value: 0, start: 3, end: 4 },
            ],
            [
                { op: "write", value: 1, start: 0, end: 2 },
                { op: "write", value: 2, start: 1, end: 3 },
                { op: "read", value: 1, start: 4, end: 5 },
            ],
            [
                { op: "read", value: 0, start: 0, end: 4 },
                { op: "write", value: 1, start: 1, end: 2 },
                { op: "read", value: 1, start: 3, end: 5 },
            ],
        ];
        for (const history of cases) {
            const frames = [...mod.run({ history })];
            checkFrames(frames, history.length);
            const expected = oracle(history);
            const final = frames[frames.length - 1]!.meta;
            expect(final["linearizable"]).toBe(expected.linearizable);
            if (expected.linearizable) {
                const order = String(final["order"] ?? "")
                    .split(" ")
                    .filter(Boolean)
                    .map((token) => Number(token.slice(1)));
                expect(validOrder(history, order)).toBe(true);
            }
        }
    });

    it("references every pseudocode line during the default run", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
