/** y-combinator.test.ts - Named-recursion oracle, event trace, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./y-combinator";
import type { VisualFrame } from "@/types";

interface Event {
    kind: "call" | "return";
    n: number;
    depth: number;
    result?: number;
}

/** Oracle: ordinary named recursion, the thing Y is supposed to imitate. */
function namedFactorialEvents(n: number): Event[] {
    const events: Event[] = [];
    const fact = (k: number, depth: number): number => {
        events.push({ kind: "call", n: k, depth });
        const result = k <= 1 ? 1 : k * fact(k - 1, depth + 1);
        events.push({ kind: "return", n: k, depth, result });
        return result;
    };
    fact(n, 1);
    return events;
}

function iterativeFactorial(n: number): number {
    let value = 1;
    for (let k = 2; k <= n; k += 1) value *= k;
    return value;
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThanOrEqual(1);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(frame.entities.length);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < lines.length; i += 1) expect(seen.has(i)).toBe(true);
}

describe("Y Combinator", () => {
    it("computes the same factorial as the iterative oracle", () => {
        for (const n of [0, 1, 2, 5, 7]) {
            const final = drain({ n }).at(-1)!;
            expect(final.meta["value"]).toBe(iterativeFactorial(n));
        }
    });

    it("replays the call and return trace of ordinary recursion", () => {
        const input = { n: 5 };
        const frames = drain(input);
        const trace = frames
            .filter(
                (frame) =>
                    typeof frame.meta["event"] === "string" && frame.meta["event"] !== "base",
            )
            .map((frame) => ({
                kind: frame.meta["event"] === "call" ? "call" : "return",
                n: frame.meta["callN"] as number,
                result: frame.meta["result"] as number | undefined,
            }));
        const oracle = namedFactorialEvents(5).map((event) => ({
            kind: event.kind,
            n: event.n,
            result: event.result,
        }));
        expect(trace).toEqual(oracle);
    });

    it("keeps exactly one stack frame per active call", () => {
        const frames = drain({ n: 6 }).filter((frame) => frame.meta["event"] === "call");
        frames.forEach((frame, index) => {
            expect(frame.meta["depth"]).toBe(index + 1);
            expect((frame.meta["stack"] as number[]).length).toBe(index + 1);
        });
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(
            JSON.stringify(drain(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
