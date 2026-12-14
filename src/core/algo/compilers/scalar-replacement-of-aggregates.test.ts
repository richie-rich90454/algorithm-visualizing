/**
 * scalar-replacement-of-aggregates.test.ts - Independent aggregate interpreter,
 * exhaustive input agreement, escaping case, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./scalar-replacement-of-aggregates";

type Stmt =
    | { op: "set"; field: string; from: string }
    | { op: "sum"; into: string }
    | { op: "print"; field: string }
    | { op: "escape" };

interface Input {
    statements: Stmt[];
    inputs: { a: number; b: number };
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent reference semantics: keep the aggregate as a plain object. */
function reference(statements: Stmt[], a: number, b: number): number[] {
    const aggregate: Record<string, number> = { x: 0, y: 0 };
    const vars: Record<string, number> = { a, b, t: 0 };
    const output: number[] = [];
    for (const stmt of statements) {
        if (stmt.op === "set") aggregate[stmt.field] = vars[stmt.from] ?? 0;
        else if (stmt.op === "sum") vars[stmt.into] = (aggregate["x"] ?? 0) + (aggregate["y"] ?? 0);
        else if (stmt.op === "print") output.push(aggregate[stmt.field] ?? 0);
    }
    return output;
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    if (allLines) expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Scalar replacement of aggregates", () => {
    it("matches the aggregate interpreter for every small input", () => {
        const input = mod.defaultInput as Input;
        for (let a = 0; a <= 2; a += 1) {
            for (let b = 0; b <= 2; b += 1) {
                const frames = collect({ statements: input.statements, inputs: { a, b } });
                const last = frames.at(-1)!;
                expect(last.meta["output"]).toEqual(reference(input.statements, a, b));
            }
        }
    });

    it("splits the aggregate into one scalar per field", () => {
        const last = collect().at(-1)!;
        expect(last.meta["applied"]).toBe(true);
        expect(last.meta["scalars"]).toEqual(["p_x", "p_y"]);
        expect(last.meta["escaping"]).toBe(false);
    });

    it("refuses to split when a whole-object use escapes", () => {
        const input = mod.defaultInput as Input;
        const statements: Stmt[] = [...input.statements, { op: "escape" }];
        const frames = collect({ statements, inputs: input.inputs });
        const last = frames.at(-1)!;
        expect(last.meta["escaping"]).toBe(true);
        expect(last.meta["applied"]).toBe(false);
        expect(last.meta["scalars"]).toEqual([]);
        checkFrames(frames);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), true);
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
