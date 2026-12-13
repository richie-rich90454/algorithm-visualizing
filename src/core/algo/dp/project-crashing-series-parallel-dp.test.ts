/**
 * project-crashing-series-parallel-dp.test.ts - Exhaustive option-enumeration
 * oracle, plan reconstruction check, frame shape, termination, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./project-crashing-series-parallel-dp";

type Expr =
    | { kind: "activity"; name: string; options: Array<{ duration: number; cost: number }> }
    | { kind: "series" | "parallel"; children: Expr[] };

interface Task {
    project: Expr;
    deadline: number;
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function activities(expr: Expr, out: Array<Extract<Expr, { kind: "activity" }>> = []): Array<Extract<Expr, { kind: "activity" }>> {
    if (expr.kind === "activity") out.push(expr);
    else expr.children.forEach((child) => activities(child, out));
    return out;
}

/** Evaluate a fully chosen project directly from the expression. */
function evaluate(expr: Expr, choice: Map<string, number>): { duration: number; cost: number } {
    if (expr.kind === "activity") {
        const option = expr.options[choice.get(expr.name) ?? 0]!;
        return { duration: option.duration, cost: option.cost };
    }
    const parts = expr.children.map((child) => evaluate(child, choice));
    const cost = parts.reduce((sum, part) => sum + part.cost, 0);
    const duration =
        expr.kind === "series"
            ? parts.reduce((sum, part) => sum + part.duration, 0)
            : Math.max(0, ...parts.map((part) => part.duration));
    return { duration, cost };
}

/** Enumerate every combination of activity options. */
function oracle(task: Task): number {
    const list = activities(task.project);
    let best = Number.POSITIVE_INFINITY;
    const choice = new Map<string, number>();
    const walk = (index: number): void => {
        if (index === list.length) {
            const result = evaluate(task.project, choice);
            if (result.duration <= task.deadline) best = Math.min(best, result.cost);
            return;
        }
        const activity = list[index]!;
        for (let option = 0; option < activity.options.length; option += 1) {
            choice.set(activity.name, option);
            walk(index + 1);
        }
        choice.delete(activity.name);
    };
    walk(0);
    return best;
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(1);
    const used = new Set<number>();
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        const line = frame.codeLineNumber ?? -1;
        expect(line).toBeGreaterThanOrEqual(0);
        expect(line).toBeLessThan(pc.length);
        used.add(line);
    });
    for (let line = 0; line < pc.length; line += 1) expect(used.has(line)).toBe(true);
}

const SIMPLE_SERIES: Expr = {
    kind: "series",
    children: [
        {
            kind: "activity",
            name: "Design",
            options: [
                { duration: 4, cost: 0 },
                { duration: 2, cost: 3 },
            ],
        },
        {
            kind: "parallel",
            children: [
                {
                    kind: "activity",
                    name: "Ship",
                    options: [
                        { duration: 2, cost: 0 },
                        { duration: 1, cost: 4 },
                    ],
                },
                {
                    kind: "activity",
                    name: "Review",
                    options: [
                        { duration: 3, cost: 0 },
                        { duration: 1, cost: 2 },
                    ],
                },
            ],
        },
    ],
};

const NESTED: Expr = {
    kind: "parallel",
    children: [
        {
            kind: "series",
            children: [
                {
                    kind: "activity",
                    name: "P",
                    options: [
                        { duration: 3, cost: 0 },
                        { duration: 1, cost: 2 },
                    ],
                },
                {
                    kind: "activity",
                    name: "Q",
                    options: [
                        { duration: 2, cost: 0 },
                        { duration: 2, cost: 1 },
                    ],
                },
            ],
        },
        {
            kind: "activity",
            name: "R",
            options: [
                { duration: 5, cost: 0 },
                { duration: 3, cost: 2 },
                { duration: 2, cost: 5 },
            ],
        },
    ],
};

const CASES: Task[] = [
    mod.defaultInput as Task,
    { project: SIMPLE_SERIES, deadline: 5 },
    { project: NESTED, deadline: 4 },
    { project: NESTED, deadline: 6 },
];

describe("ProjectCrashingSeriesParallelDP", () => {
    it("matches the exhaustive option oracle", () => {
        for (const task of CASES) {
            const fs = frames(task);
            shape(fs);
            const last = fs[fs.length - 1]!;
            expect(last.meta["answer"]).toBe(oracle(task));
        }
    });

    it("reconstructs a plan that hits the reported cost and duration", () => {
        for (const task of CASES) {
            const fs = frames(task);
            const last = fs[fs.length - 1]!;
            const list = activities(task.project);
            const choice = new Map<string, number>();
            for (const label of last.meta["plan"] as string[]) {
                const match = /^(.+): (\d+)d \$(\d+)$/.exec(label);
                expect(match).not.toBeNull();
                const name = match![1]!;
                const duration = Number(match![2]);
                const cost = Number(match![3]);
                const activity = list.find((entry) => entry.name === name)!;
                const option = activity.options.findIndex((entry) => entry.duration === duration && entry.cost === cost);
                expect(option).toBeGreaterThanOrEqual(0);
                choice.set(name, option);
            }
            const result = evaluate(task.project, choice);
            expect(result.duration).toBe(last.meta["answerDuration"]);
            expect(result.cost).toBe(last.meta["answer"]);
            expect(result.duration).toBeLessThanOrEqual(task.deadline);
        }
    });

    it("is deterministic and terminates", () => {
        expect(frames()).toEqual(frames());
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
