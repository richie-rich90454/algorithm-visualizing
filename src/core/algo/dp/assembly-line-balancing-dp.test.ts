/**
 * assembly-line-balancing-dp.test.ts – Companion test with a permutation oracle.
 */

import { describe, expect, it } from "vitest";
import mod from "./assembly-line-balancing-dp";

function finalFrame(input: unknown) {
    let last;
    for (const frame of mod.run(input)) {
        last = frame;
    }
    if (!last) throw new Error("no frames");
    return last;
}

function permutations(n: number): number[][] {
    const result: number[][] = [];
    const current: number[] = [];
    const used = new Array<boolean>(n).fill(false);
    const walk = (): void => {
        if (current.length === n) {
            result.push([...current]);
            return;
        }
        for (let i = 0; i < n; i += 1) {
            if (used[i]) continue;
            used[i] = true;
            current.push(i);
            walk();
            current.pop();
            used[i] = false;
        }
    };
    walk();
    return result;
}

describe("AssemblyLineBalancing", () => {
    it("yields well-formed frames", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
        expect(first.value?.layout).toBe("array");
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(8);
        }
    });

    it("matches the best next-fit packing over all topological orders", () => {
        const input = mod.defaultInput as {
            times: number[];
            precedence: Array<[number, number]>;
            cycleTime: number;
        };
        const n = input.times.length;
        let best = Infinity;
        for (const order of permutations(n)) {
            const position = new Array<number>(n);
            order.forEach((task, index) => {
                position[task] = index;
            });
            const topological = input.precedence.every(([from, to]) => position[from] < position[to]);
            if (!topological) continue;
            let stations = 1;
            let load = 0;
            for (const task of order) {
                const duration = input.times[task] as number;
                if (load + duration <= input.cycleTime) {
                    load += duration;
                } else {
                    stations += 1;
                    load = duration;
                }
            }
            best = Math.min(best, stations);
        }
        const last = finalFrame(mod.defaultInput);
        expect(Number(last.meta["stations"])).toBe(best);
        expect(best).toBeGreaterThanOrEqual(Math.ceil(input.times.reduce((a, b) => a + b, 0) / input.cycleTime));
    });

    it("returns a valid station assignment", () => {
        const input = mod.defaultInput as {
            times: number[];
            precedence: Array<[number, number]>;
            cycleTime: number;
        };
        const last = finalFrame(mod.defaultInput);
        const assignment = last.meta["assignment"] as number[];
        expect(assignment.every((s) => s >= 0)).toBe(true);
        for (const [from, to] of input.precedence) {
            expect(assignment[from] as number).toBeLessThanOrEqual(assignment[to] as number);
        }
        const loads = new Map<number, number>();
        assignment.forEach((station, task) => {
            loads.set(station, (loads.get(station) ?? 0) + (input.times[task] as number));
        });
        for (const load of loads.values()) {
            expect(load).toBeLessThanOrEqual(input.cycleTime);
        }
        expect(loads.size).toBe(Number(last.meta["stations"]));
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
        expect(a.length).toBeGreaterThan(0);
    });
});
