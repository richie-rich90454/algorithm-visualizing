/**
 * yannakakis-join.test.ts - Brute-force join oracle, reducer effect, frame
 * shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./yannakakis-join";
import type { VisualFrame } from "@/types";

interface Relation {
    vars: string[];
    rows: number[][];
}

function checkFrames(frames: VisualFrame[], entityCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(entityCount);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(entityCount);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent oracle: plain nested-loop join with no reduction pass. */
function bruteForce(relations: Relation[]): number[][] {
    let vars: string[] = [];
    let partial: number[][] = [[]];
    for (const relation of relations) {
        const shared = vars.filter((name) => relation.vars.includes(name));
        const newVars = [...vars, ...relation.vars.filter((name) => !vars.includes(name))];
        const next: number[][] = [];
        for (const left of partial) {
            for (const right of relation.rows) {
                const compatible = shared.every(
                    (name) => left[vars.indexOf(name)] === right[relation.vars.indexOf(name)],
                );
                if (!compatible) continue;
                next.push(
                    newVars.map((name) => {
                        const l = vars.indexOf(name);
                        if (l >= 0) return left[l] ?? 0;
                        return right[relation.vars.indexOf(name)] ?? 0;
                    }),
                );
            }
        }
        partial = next;
        vars = newVars;
    }
    return partial;
}

function canonical(rows: number[][]): string[] {
    return rows.map((row) => row.join(",")).sort();
}

function answerOf(relations: Relation[]): number[][] {
    const frames = [...mod.run({ relations })];
    return frames[frames.length - 1]!.meta["answer"] as number[][];
}

describe("YannakakisJoin", () => {
    it("matches the brute-force join on the default chain", () => {
        const relations = (mod.defaultInput as { relations: Relation[] }).relations;
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(
            frames,
            relations.reduce((total, relation) => total + relation.rows.length, 0),
        );
        expect(canonical(answerOf(relations))).toEqual(canonical(bruteForce(relations)));
        expect(answerOf(relations).length).toBe(3);
    });

    it("matches brute force when dangling tuples exist", () => {
        const relations: Relation[] = [
            {
                vars: ["A", "B"],
                rows: [
                    [1, 5],
                    [2, 6],
                    [8, 9],
                ],
            },
            {
                vars: ["B", "C"],
                rows: [
                    [5, 10],
                    [7, 11],
                ],
            },
            {
                vars: ["C", "D"],
                rows: [
                    [10, 1],
                    [11, 2],
                    [12, 3],
                ],
            },
        ];
        expect(canonical(answerOf(relations))).toEqual(canonical(bruteForce(relations)));
    });

    it("empties the answer when relations cannot join", () => {
        const relations: Relation[] = [
            { vars: ["A", "B"], rows: [[1, 1]] },
            { vars: ["B", "C"], rows: [[2, 2]] },
        ];
        expect(answerOf(relations)).toEqual([]);
        expect(bruteForce(relations)).toEqual([]);
    });

    it("deletes at least one tuple during reduction", () => {
        const relations = (mod.defaultInput as { relations: Relation[] }).relations;
        const frames = [...mod.run({ relations })];
        const build = frames[0]!;
        const done = frames[frames.length - 1]!;
        const before = build.meta["kept"] as number[];
        const after = done.meta["kept"] as number[];
        const totalBefore = before.reduce((a, b) => a + b, 0);
        const totalAfter = after.reduce((a, b) => a + b, 0);
        expect(totalAfter).toBeLessThan(totalBefore);
    });

    it("is deterministic across repeated runs", () => {
        const input = { relations: (mod.defaultInput as { relations: Relation[] }).relations };
        expect([...mod.run(input)]).toEqual([...mod.run(input)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
