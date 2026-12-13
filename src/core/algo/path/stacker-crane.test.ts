/**
 * stacker-crane.test.ts - Tour validity, independent cost replay, and an
 * exact permutation optimum for the default instance.
 */

import { describe, expect, it } from "vitest";
import mod from "./stacker-crane";

interface Task {
    nodes: string[];
    travel: number[][];
    tasks: Array<[number, number]>;
}

function floyd(travel: number[][]): number[][] {
    const dist = travel.map((row) => row.slice());
    for (let k = 0; k < dist.length; k += 1) {
        for (let i = 0; i < dist.length; i += 1) {
            for (let j = 0; j < dist.length; j += 1) {
                dist[i]![j] = Math.min(
                    dist[i]?.[j] ?? Infinity,
                    (dist[i]?.[k] ?? Infinity) + (dist[k]?.[j] ?? Infinity),
                );
            }
        }
    }
    return dist;
}

/** Best order of tasks with shortest-path deadheads in between. */
function exactOptimum(task: Task): number {
    const dist = floyd(task.travel);
    let best = Infinity;
    const used = new Array<boolean>(task.tasks.length).fill(false);
    const order: number[] = [];
    const walk = (): void => {
        if (order.length === task.tasks.length) {
            let cost = 0;
            let at = 0;
            for (const index of order) {
                const [from, to] = task.tasks[index] as [number, number];
                cost += dist[at]?.[from] ?? 0;
                cost += task.travel[from]?.[to] ?? 0;
                at = to;
            }
            cost += dist[at]?.[0] ?? 0;
            best = Math.min(best, cost);
            return;
        }
        for (let index = 0; index < task.tasks.length; index += 1) {
            if (used[index]) continue;
            used[index] = true;
            order.push(index);
            walk();
            order.pop();
            used[index] = false;
        }
    };
    walk();
    return best;
}

describe("Stacker Crane Problem", () => {
    const task = mod.defaultInput as Task;
    const frames = [...mod.run(task)];
    const last = frames[frames.length - 1];
    const tour = (last?.meta.tour as number[]) ?? [];

    it("emits well-formed frames and references every pseudocode line", () => {
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("returns a closed tour that services every task", () => {
        expect(tour[0]).toBe(0);
        expect(tour[tour.length - 1]).toBe(0);
        for (const [from, to] of task.tasks) {
            const found = tour.some((node, index) => node === from && tour[index + 1] === to);
            expect(found, `task ${from}→${to}`).toBe(true);
        }
    });

    it("reports a cost equal to the tour's own edge lengths", () => {
        let replay = 0;
        for (let index = 0; index + 1 < tour.length; index += 1) {
            replay += task.travel[tour[index] as number]?.[tour[index + 1] as number] ?? 0;
        }
        expect(replay).toBe(last?.meta.tourCost);
    });

    it("stays between the optimum and twice the optimum", () => {
        const optimum = exactOptimum(task);
        const cost = Number(last?.meta.tourCost);
        expect(cost).toBeGreaterThanOrEqual(optimum);
        expect(cost).toBeLessThanOrEqual(2 * optimum);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(task)]);
        const second = JSON.stringify([...mod.run(task)]);
        expect(first).toBe(second);
        const generator = mod.run(task);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
