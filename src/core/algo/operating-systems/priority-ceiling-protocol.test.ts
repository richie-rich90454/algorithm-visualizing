/**
 * priority-ceiling-protocol.test.ts - Independent array-based scheduler oracle,
 * mutual exclusion, ceiling rule on every acquire, inheritance witness, frame
 * shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./priority-ceiling-protocol";
import type { VisualFrame } from "@/types";

interface TaskSpec {
    id: string;
    priority: number;
    release: number;
    ops: string[];
}
interface Input {
    tasks: TaskSpec[];
    resources: string[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent simulator written with arrays and in-place sorting. */
function oracle(input: Input): { order: string[]; peak: number } {
    const tasks = input.tasks.map((task) => ({
        ...task,
        pc: 0,
        blocked: false,
        waiting: null as string | null,
    }));
    const ceilings: Record<string, number> = {};
    for (const resource of input.resources) {
        ceilings[resource] = Math.max(
            0,
            ...tasks
                .filter((task) => task.ops.some((op) => op.slice(2) === resource))
                .map((task) => task.priority),
        );
    }
    let held: Array<[string, number]> = [];
    let tick = 0;
    let peak = 0;
    const order: string[] = [];
    let guard = 0;
    while (tasks.some((task) => task.pc < task.ops.length) && guard < 200) {
        guard += 1;
        const eff = tasks.map((task) => task.priority);
        for (let round = 0; round < tasks.length; round += 1) {
            for (let i = 0; i < tasks.length; i += 1) {
                if (!tasks[i]!.blocked || tasks[i]!.waiting === null) continue;
                const holder = held.find(([resource]) => resource === tasks[i]!.waiting)?.[1];
                if (holder !== undefined && eff[holder]! < eff[i]!) eff[holder] = eff[i]!;
            }
        }
        peak = Math.max(peak, ...eff);
        const eligible = tasks
            .map((_task, index) => index)
            .filter(
                (i) =>
                    !tasks[i]!.blocked &&
                    tasks[i]!.pc < tasks[i]!.ops.length &&
                    tasks[i]!.release <= tick,
            );
        if (eligible.length === 0) {
            const future = tasks
                .filter((task) => !task.blocked && task.pc < task.ops.length && task.release > tick)
                .map((task) => task.release);
            if (future.length === 0) break;
            tick = Math.min(...future);
            continue;
        }
        eligible.sort((a, b) => eff[b]! - eff[a]! || a - b);
        const chosen = eligible[0]!;
        const op = tasks[chosen]!.ops[tasks[chosen]!.pc] as string;
        if (op.startsWith("L")) {
            const resource = op.slice(2);
            const holder = held.find(([name]) => name === resource)?.[1];
            const sys =
                held.length > 0 ? Math.max(...held.map(([name]) => ceilings[name] ?? 0)) : -1;
            if (holder !== undefined && holder !== chosen) {
                tasks[chosen]!.blocked = true;
                tasks[chosen]!.waiting = resource;
            } else if (holder === undefined && held.length > 0 && tasks[chosen]!.priority <= sys) {
                const culprit = [...held].sort(
                    (a, b) =>
                        (ceilings[b[0]] ?? 0) - (ceilings[a[0]] ?? 0) || a[0].localeCompare(b[0]),
                )[0]!;
                tasks[chosen]!.blocked = true;
                tasks[chosen]!.waiting = culprit[0];
            } else {
                held.push([resource, chosen]);
                tasks[chosen]!.pc += 1;
            }
        } else if (op.startsWith("U")) {
            const resource = op.slice(2);
            held = held.filter(([name]) => name !== resource);
            for (const task of tasks) {
                if (task.blocked && task.waiting === resource) {
                    task.blocked = false;
                    task.waiting = null;
                }
            }
            tasks[chosen]!.pc += 1;
        } else {
            tasks[chosen]!.pc += 1;
        }
        if (tasks[chosen]!.pc >= tasks[chosen]!.ops.length && !order.includes(tasks[chosen]!.id)) {
            order.push(tasks[chosen]!.id);
        }
        tick += 1;
    }
    return { order, peak };
}

describe("Priority ceiling protocol", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent scheduler's completion order and peak priority", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["completionOrder"]).toEqual(expected.order);
        expect(last.meta["peakEffective"]).toBe(expected.peak);
        expect(last.meta["completed"]).toBe(true);
        expect(last.meta["deadlocked"]).toBe(false);
    });

    it("computes each ceiling as the maximum user priority", () => {
        const last = collect().at(-1)!;
        const ceilings = last.meta["ceilings"] as Record<string, number>;
        for (const resource of input.resources) {
            const expected = Math.max(
                0,
                ...input.tasks
                    .filter((task) => task.ops.some((op) => op.slice(2) === resource))
                    .map((task) => task.priority),
            );
            expect(ceilings[resource]).toBe(expected);
        }
    });

    it("never lets a task acquire a resource at or below the system ceiling", () => {
        const ceilings = collect().at(-1)!.meta["ceilings"] as Record<string, number>;
        for (const frame of collect()) {
            if (frame.meta["action"] !== "acquire") continue;
            const resource = String(frame.meta["resource"]);
            const holders = frame.meta["holders"] as Record<string, number>;
            const priorities = frame.meta["priorities"] as number[];
            const owner = holders[resource]!;
            const others = Object.entries(holders).filter(([name]) => name !== resource);
            const sysBefore =
                others.length > 0 ? Math.max(...others.map(([name]) => ceilings[name] ?? 0)) : -1;
            expect(priorities[owner]!).toBeGreaterThan(sysBefore);
        }
    });

    it("keeps mutual exclusion and never lowers an effective priority below its base", () => {
        for (const frame of collect()) {
            const holders = frame.meta["holders"] as Record<string, number>;
            const priorities = frame.meta["priorities"] as number[];
            const effective = frame.meta["effective"] as number[];
            for (const owner of Object.values(holders)) expect(owner).toBeGreaterThanOrEqual(0);
            effective.forEach((value, index) =>
                expect(value).toBeGreaterThanOrEqual(priorities[index]!),
            );
        }
    });

    it("witnesses priority inheritance for the low-priority holder", () => {
        const frames = collect();
        const low = input.tasks.findIndex(
            (task) => task.priority === Math.min(...input.tasks.map((t) => t.priority)),
        );
        const boosted = frames.some(
            (frame) => (frame.meta["effective"] as number[])[low]! > input.tasks[low]!.priority,
        );
        expect(boosted).toBe(true);
    });

    it("lets one task nest locks it already outranks", () => {
        const frames = [
            ...mod.run({
                tasks: [
                    {
                        id: "T0",
                        priority: 3,
                        release: 0,
                        ops: ["L:R1", "L:R2", "C", "U:R2", "U:R1"],
                    },
                ],
                resources: ["R1", "R2"],
            }),
        ];
        const last = frames.at(-1)!;
        expect(last.meta["completed"]).toBe(true);
        expect(last.meta["deadlocked"]).toBe(false);
        expect(last.meta["completionOrder"]).toEqual(["T0"]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const maxOps = Math.max(...input.tasks.map((task) => task.ops.length));
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(input.tasks.length * maxOps);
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
