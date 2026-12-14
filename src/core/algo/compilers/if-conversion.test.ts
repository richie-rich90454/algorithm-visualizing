/**
 * if-conversion.test.ts - Independent diamond interpreter as the oracle,
 * semantic equivalence of the predicated sequence, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./if-conversion";
import type { VisualFrame } from "@/types";

interface Stmt {
    target: string;
    op: "set" | "add" | "sub" | "mul";
    operand: string | number;
}

interface Task {
    condition: string;
    thenBlock: Stmt[];
    elseBlock: Stmt[];
    joinBlock: Stmt[];
}

interface Predicated extends Stmt {
    when: "c" | "!c" | "always";
}

type Env = Record<string, number>;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function resolve(operand: string | number, env: Env): number {
    return typeof operand === "number" ? operand : (env[operand] ?? 0);
}

function apply(statement: Stmt, env: Env): void {
    const current = env[statement.target] ?? 0;
    const operand = resolve(statement.operand, env);
    if (statement.op === "set") env[statement.target] = operand;
    else if (statement.op === "add") env[statement.target] = current + operand;
    else if (statement.op === "sub") env[statement.target] = current - operand;
    else env[statement.target] = current * operand;
}

/** Oracle: interpret the original diamond directly. */
function runDiamond(task: Task, env: Env): Env {
    const copy = { ...env };
    if (copy[task.condition]) task.thenBlock.forEach((statement) => apply(statement, copy));
    else task.elseBlock.forEach((statement) => apply(statement, copy));
    task.joinBlock.forEach((statement) => apply(statement, copy));
    return copy;
}

/** Oracle: interpret the predicated sequence reported in the frame metadata. */
function runPredicated(predicated: Predicated[], condition: string, env: Env): Env {
    const copy = { ...env };
    for (const statement of predicated) {
        const guard =
            statement.when === "always" ? true : (statement.when === "c") === Boolean(copy[condition]);
        if (guard) apply(statement, copy);
    }
    return copy;
}

function lastPredicated(frames: VisualFrame[]): Predicated[] {
    const value = frames.at(-1)!.meta["predicated"];
    return value as unknown as Predicated[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
}

describe("If-Conversion", () => {
    const task = mod.defaultInput as Task;

    it("preserves the meaning of the diamond for every guard and environment", () => {
        const predicated = lastPredicated(collect());
        const environments: Env[] = [
            { c: 0, x: 0, y: 0, z: 0 },
            { c: 1, x: 0, y: 0, z: 0 },
            { c: 0, x: 3, y: 5, z: 2 },
            { c: 1, x: 3, y: 5, z: 2 },
            { c: 0, x: -2, y: 7, z: 11 },
            { c: 1, x: -2, y: 7, z: 11 },
        ];
        for (const env of environments) {
            expect(runPredicated(predicated, task.condition, env)).toEqual(runDiamond(task, env));
        }
    });

    it("keeps every original statement exactly once, guarded correctly", () => {
        const predicated = lastPredicated(collect());
        expect(predicated).toHaveLength(task.thenBlock.length + task.elseBlock.length + task.joinBlock.length);
        expect(predicated.filter((statement) => statement.when === "c")).toHaveLength(task.thenBlock.length);
        expect(predicated.filter((statement) => statement.when === "!c")).toHaveLength(task.elseBlock.length);
        expect(predicated.filter((statement) => statement.when === "always")).toHaveLength(task.joinBlock.length);
    });

    it("matches the branch outcome on a custom diamond", () => {
        const custom: Task = {
            condition: "flag",
            thenBlock: [{ target: "v", op: "set", operand: 10 }],
            elseBlock: [{ target: "v", op: "sub", operand: "v" }],
            joinBlock: [{ target: "w", op: "add", operand: "v" }],
        };
        const frames = collect(custom);
        const predicated = lastPredicated(frames);
        for (const flag of [0, 1]) {
            for (const v of [2, 9]) {
                const env: Env = { flag, v, w: 1 };
                expect(runPredicated(predicated, custom.condition, env)).toEqual(runDiamond(custom, env));
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        checkFrames(collect());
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
