/** treiber-stack.test.ts - Independent array replay, retry accounting, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./treiber-stack";
import type { VisualFrame } from "@/types";

interface Op {
    kind: "push" | "pop";
    value: number;
}

const OPS: Op[] = [
    { kind: "push", value: 3 },
    { kind: "push", value: 7 },
    { kind: "pop", value: 0 },
    { kind: "push", value: 1 },
    { kind: "pop", value: 0 },
    { kind: "pop", value: 0 },
    { kind: "push", value: 9 },
];
const CONTENTION = [0, 1, 0, 2, 0, 0, 1];

/** Plain sequential replay of the documented trace, no CAS involved. */
function replay(ops: Op[], contention: number[]): { stack: number[]; results: string[] } {
    const stack: number[] = [];
    const results: string[] = [];
    ops.forEach((op, i) => {
        let attempt = 0;
        for (;;) {
            if (attempt < (contention[i] ?? 0)) {
                stack.push(100 + i * 10 + attempt);
                attempt += 1;
                continue;
            }
            if (op.kind === "push") stack.push(op.value);
            else {
                const value = stack.pop();
                results.push(value === undefined ? "empty" : String(value));
            }
            break;
        }
    });
    return { stack, results };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("treiber-stack", () => {
    it("matches an independent sequential replay of the trace", () => {
        const frames = [
            ...mod.run({
                ops: OPS.map((op) => (op.kind === "push" ? `push ${op.value}` : "pop")),
                contention: CONTENTION,
            }),
        ];
        checkFrames(frames);
        const expected = replay(OPS, CONTENTION);
        const final = frames[frames.length - 1]!.meta;
        expect(final["stack"]).toEqual(expected.stack);
        expect(final["results"]).toEqual(expected.results);
    });

    it("counts one retry for each contended attempt", () => {
        const frames = [...mod.run({ ops: ["push 1", "push 2", "pop"], contention: [0, 3, 1] })];
        const final = frames[frames.length - 1]!.meta;
        expect(final["retries"]).toBe(4);
        const failed = frames.filter((f) => String(f.description).startsWith("CAS failed"));
        expect(failed.length).toBe(4);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        const second = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
