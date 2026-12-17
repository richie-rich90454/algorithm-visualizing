/**
 * why-provenance.test.ts - Independent cartesian-product oracle for witness
 * sets, plus frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./why-provenance";

type Value = string | number;

interface Tuple {
    id: string;
    values: Value[];
}

interface Atom {
    relation: string;
    vars: string[];
}

interface Task {
    relations: Record<string, Tuple[]>;
    query: { head: string[]; body: Atom[] };
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Independent specification: take the cartesian product of the relations, keep
 * combinations that agree on every shared variable, and group the tuple ids by
 * the projected head. No nested-loop bookkeeping is reused.
 */
function oracle(task: Task): Record<string, string[][]> {
    const result: Map<string, Set<string>> = new Map();
    const env: Record<string, Value> = {};
    const ids: string[] = [];

    const walk = (atomIndex: number): void => {
        if (atomIndex === task.query.body.length) {
            const key = task.query.head.map((variable) => String(env[variable] ?? "")).join("|");
            if (!result.has(key)) result.set(key, new Set());
            result.get(key)!.add([...ids].sort().join(","));
            return;
        }
        const atom = task.query.body[atomIndex] as Atom;
        for (const tuple of task.relations[atom.relation] ?? []) {
            const saved: Record<string, Value | undefined> = {};
            let ok = true;
            for (let position = 0; position < atom.vars.length; position += 1) {
                const variable = atom.vars[position] as string;
                const value = tuple.values[position];
                if (value === undefined) continue;
                saved[variable] = env[variable];
                if (Object.hasOwn(env, variable) && env[variable] !== value) ok = false;
                else env[variable] = value;
            }
            if (ok) {
                ids.push(tuple.id);
                walk(atomIndex + 1);
                ids.pop();
            }
            for (const [variable, value] of Object.entries(saved)) {
                if (value === undefined) delete env[variable];
                else env[variable] = value;
            }
        }
    };

    walk(0);
    return Object.fromEntries(
        [...result.entries()].map(([key, witnesses]) => [
            key,
            [...witnesses].map((witness) => witness.split(",")),
        ]),
    );
}

function normalized(provenance: Record<string, string[][]>): Record<string, string[][]> {
    return Object.fromEntries(
        Object.entries(provenance).map(([key, witnesses]) => [
            key,
            witnesses
                .map((witness) => [...witness].sort())
                .sort((left, right) => left.join(",").localeCompare(right.join(","))),
        ]),
    );
}

function checkFrames(frames: VisualFrame[], task: Task): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    const maxTuples = Math.max(
        ...task.query.body.map((atom) => task.relations[atom.relation]?.length ?? 0),
    );
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(task.query.body.length * maxTuples);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.meta["rows"]).toBe(task.query.body.length);
        expect(frame.meta["cols"]).toBe(maxTuples);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Why-Provenance", () => {
    const input = mod.defaultInput as Task;

    it("matches the independent cartesian-product oracle", () => {
        const frames = collect();
        checkFrames(frames, input);
        const last = frames.at(-1)!;
        expect(normalized(last.meta["provenance"] as Record<string, string[][]>)).toEqual(
            normalized(oracle(input)),
        );
    });

    it("gives one witness per atom for every answer", () => {
        const last = collect().at(-1)!;
        const provenance = last.meta["provenance"] as Record<string, string[][]>;
        for (const witnesses of Object.values(provenance)) {
            for (const witness of witnesses) expect(witness).toHaveLength(input.query.body.length);
        }
    });

    it("handles a single-atom query", () => {
        const task: Task = {
            relations: {
                T: [
                    { id: "t1", values: [5] },
                    { id: "t2", values: [5] },
                    { id: "t3", values: [9] },
                ],
            },
            query: { head: ["A"], body: [{ relation: "T", vars: ["A"] }] },
        };
        const last = collect(task).at(-1)!;
        expect(normalized(last.meta["provenance"] as Record<string, string[][]>)).toEqual(
            normalized(oracle(task)),
        );
        expect((last.meta["provenance"] as Record<string, string[][]>)["5"]).toHaveLength(2);
    });

    it("drops combinations that disagree on a shared variable", () => {
        const task: Task = {
            relations: {
                P: [{ id: "p1", values: [1] }],
                Q: [{ id: "q1", values: [2] }],
            },
            query: {
                head: ["X"],
                body: [
                    { relation: "P", vars: ["X"] },
                    { relation: "Q", vars: ["X"] },
                ],
            },
        };
        const last = collect(task).at(-1)!;
        expect(last.meta["provenance"]).toEqual({});
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input);
        expect([...lines].sort((a, b) => a - b)).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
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
