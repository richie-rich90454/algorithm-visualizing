/** yak-shaving.test.ts - Independent post-order oracle, cycle count, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./yak-shaving";
import type { VisualFrame } from "@/types";

interface Input {
    goal: string;
    deps: Record<string, string[]>;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent colored DFS: post-order completion and back-edge count. */
function oracle(input: Input): { order: string[]; cycles: number } {
    const visited = new Set<string>();
    const onStack = new Set<string>();
    const order: string[] = [];
    let cycles = 0;
    const visit = (task: string): void => {
        if (visited.has(task)) return;
        if (onStack.has(task)) {
            cycles += 1;
            return;
        }
        onStack.add(task);
        for (const dep of input.deps[task] ?? []) visit(dep);
        onStack.delete(task);
        visited.add(task);
        order.push(task);
    };
    visit(input.goal);
    return { order, cycles };
}

function taskCount(deps: Record<string, string[]>): number {
    const names = new Set<string>();
    for (const [task, requires] of Object.entries(deps)) {
        names.add(task);
        for (const dep of requires) names.add(dep);
    }
    return names.size;
}

function checkFrames(frames: VisualFrame[], tasks: number): void {
    const lines = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(tasks);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        expect(frame.meta).toBeTypeOf("object");
    });
}

describe("YakShaving", () => {
    it("matches an independent post-order DFS with cycle detection", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            { goal: "a", deps: { a: ["b", "c"], b: ["d"], c: ["d"], d: [] } },
            { goal: "solo", deps: { solo: [] } },
            { goal: "x", deps: { x: ["y"], y: ["z"], z: ["x"] } },
            { goal: "root", deps: { root: ["missing"] } },
        ];
        for (const input of cases) {
            const frames = collect(input);
            checkFrames(frames, taskCount(input.deps));
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = oracle(input);
            expect(last.meta["order"]).toEqual(expected.order);
            expect(last.meta["cycles"]).toBe(expected.cycles);
            expect(last.meta["yaks"]).toBe(expected.order.length);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const frames = collect(mod.defaultInput);
        const referenced = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort(
            (a, b) => a - b,
        );
        expect(referenced).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("never completes a task twice", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1] as VisualFrame;
        const order = last.meta["order"] as string[];
        expect(new Set(order).size).toBe(order.length);
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
