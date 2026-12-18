/** flat-combining.test.ts - Independent batch replay, applied-once check, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./flat-combining";
import type { VisualFrame } from "@/types";

interface Event {
    thread?: number;
    op?: string;
    kind?: string;
    value?: number;
}

interface Input {
    threads: number;
    operations: Event[];
}

function reference(input: Input): { stack: number[]; results: string[]; published: number } {
    const pending: { kind: string; value: number }[][] = Array.from(
        { length: input.threads },
        () => [],
    );
    const stack: number[] = [];
    const results: string[] = [];
    let published = 0;
    for (const event of input.operations) {
        const thread = Math.floor(Number(event.thread));
        if (thread < 0 || thread >= input.threads) continue;
        if (event.op === "publish" && (event.kind === "push" || event.kind === "pop")) {
            pending[thread]!.push({
                kind: event.kind,
                value: Math.floor(Number(event.value) || 0),
            });
            published += 1;
        } else if (event.op === "combine") {
            for (let t = 0; t < input.threads; t += 1) {
                for (const item of pending[t]!) {
                    if (item.kind === "push") {
                        stack.push(item.value);
                        results.push(`${t}:push=ok`);
                    } else {
                        const popped = stack.length > 0 ? stack.pop() : "empty";
                        results.push(`${t}:pop=${popped}`);
                    }
                }
                pending[t] = [];
            }
        }
    }
    return { stack, results, published };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.entities.every((e) => Number(e.value) >= 0)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Flat Combining", () => {
    it("matches an independent batched replay", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["stack"]).toEqual(expected.stack);
        expect(final?.["totalApplied"]).toBe(expected.published);
        expect(final?.["totalApplied"]).toBe(expected.results.length);
    });

    it("applies every published operation exactly once", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const total = frames[frames.length - 1]?.meta["totalApplied"];
        expect(total).toBe(6);
    });

    it("drains slots in ascending thread order", () => {
        const frames = [
            ...mod.run({
                threads: 3,
                operations: [
                    { thread: 2, op: "publish", kind: "push", value: 2 },
                    { thread: 0, op: "publish", kind: "push", value: 0 },
                    { thread: 1, op: "publish", kind: "push", value: 1 },
                    { thread: 0, op: "combine" },
                ],
            }),
        ];
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["stack"]).toEqual([0, 1, 2]);
        expect(final?.["results"]).toEqual(["0:push=ok", "1:push=ok", "2:push=ok"]);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
