/**
 * instruction-list-scheduling.test.ts - Independent rank relaxation and
 * scheduler, precedence and single-issue feasibility, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./instruction-list-scheduling";
import type { VisualFrame } from "@/types";

interface Instr {
    id: string;
    latency: number;
    deps: string[];
}

interface Input {
    instructions: Instr[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent ranks by repeated relaxation to a fixed point. */
function ranks(list: Instr[]): Record<string, number> {
    const latency = new Map(list.map((item) => [item.id, item.latency]));
    const rank: Record<string, number> = {};
    for (const item of list) rank[item.id] = item.latency;
    for (let pass = 0; pass < list.length; pass += 1) {
        let changed = false;
        for (const item of list) {
            for (const dep of item.deps) {
                const candidate = (latency.get(dep) ?? 1) + rank[item.id]!;
                if (candidate > rank[dep]!) {
                    rank[dep] = candidate;
                    changed = true;
                }
            }
        }
        if (!changed) break;
    }
    return rank;
}

/** Independent scheduler: sort the ready set by rank descending, id ascending. */
function oracle(list: Instr[]): { order: string[]; makespan: number; starts: Record<string, number> } {
    const rank = ranks(list);
    const remaining = new Set(list.map((item) => item.id));
    const starts: Record<string, number> = {};
    const finishes: Record<string, number> = {};
    const order: string[] = [];
    let cursor = 0;
    let makespan = 0;
    while (remaining.size > 0) {
        const ready = list
            .filter((item) => remaining.has(item.id) && item.deps.every((dep) => dep in starts))
            .sort((a, b) => (rank[b.id] ?? 0) - (rank[a.id] ?? 0) || a.id.localeCompare(b.id));
        const pick = ready[0] ?? list.filter((item) => remaining.has(item.id)).sort((a, b) => a.id.localeCompare(b.id))[0]!;
        const earliest = pick.deps.reduce((latest, dep) => Math.max(latest, finishes[dep] ?? 0), 0);
        const start = Math.max(earliest, cursor);
        starts[pick.id] = start;
        finishes[pick.id] = start + pick.latency;
        cursor = start + 1;
        makespan = Math.max(makespan, start + pick.latency);
        remaining.delete(pick.id);
        order.push(pick.id);
    }
    return { order, makespan, starts };
}

describe("Instruction list scheduling", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent ranks, order, and makespan", () => {
        const expected = oracle(input.instructions);
        const last = collect().at(-1)!;
        expect(last.meta["order"]).toEqual(expected.order);
        expect(last.meta["makespan"]).toBe(expected.makespan);
        const priorities = last.meta["priorities"] as Record<string, number>;
        for (const [id, value] of Object.entries(ranks(input.instructions))) {
            expect(priorities[id]).toBe(value);
        }
        const starts = last.meta["starts"] as Record<string, number>;
        for (const [id, value] of Object.entries(expected.starts)) expect(starts[id]).toBe(value);
    });

    it("respects precedence and single issue", () => {
        const last = collect().at(-1)!;
        const starts = last.meta["starts"] as Record<string, number>;
        const finishes = last.meta["finishes"] as Record<string, number>;
        for (const item of input.instructions) {
            for (const dep of item.deps) expect(starts[item.id]!).toBeGreaterThanOrEqual(finishes[dep]!);
        }
        const startValues = Object.values(starts);
        expect(new Set(startValues).size).toBe(startValues.length);
        expect(Object.keys(starts).sort()).toEqual(input.instructions.map((item) => item.id).sort());
    });

    it("handles a dependency cycle without hanging", () => {
        const cyclic: Input = {
            instructions: [
                { id: "A", latency: 1, deps: ["B"] },
                { id: "B", latency: 1, deps: ["A"] },
            ],
        };
        const frames = collect(cyclic);
        const last = frames.at(-1)!;
        expect((last.meta["order"] as string[]).sort()).toEqual(["A", "B"]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const horizon = input.instructions.reduce((sum, item) => sum + item.latency, 0);
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(input.instructions.length * horizon);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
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
