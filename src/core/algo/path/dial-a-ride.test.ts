/**
 * dial-a-ride.test.ts - Independent simulation of the returned route and an
 * exact permutation optimum for the default instance.
 */

import { describe, expect, it } from "vitest";
import mod from "./dial-a-ride";

interface Task {
    nodes: string[];
    travel: number[][];
    requests: Array<[number, number, number, number]>;
    capacity: number;
}

interface Stop {
    node: number;
    request: number;
    kind: "pickup" | "dropoff";
}

function simulate(task: Task, stops: Stop[]): { feasible: boolean; cost: number } {
    let time = 0;
    let load = 0;
    let cost = 0;
    let previous = 0;
    for (const stop of stops) {
        const leg = task.travel[previous]?.[stop.node] ?? Infinity;
        cost += leg;
        time += leg;
        const request = task.requests[stop.request] as [number, number, number, number];
        if (stop.kind === "pickup") {
            time = Math.max(time, request[2]);
            if (time > request[3]) return { feasible: false, cost };
            load += 1;
            if (load > task.capacity) return { feasible: false, cost };
        } else {
            load -= 1;
            if (time > request[3]) return { feasible: false, cost };
        }
        previous = stop.node;
    }
    return { feasible: true, cost };
}

function exactOptimum(task: Task): number {
    const stops: Stop[] = [];
    task.requests.forEach(([pickup, dropoff], request) => {
        stops.push({ node: pickup, request, kind: "pickup" });
        stops.push({ node: dropoff, request, kind: "dropoff" });
    });
    let best = Infinity;
    const used = new Array<boolean>(stops.length).fill(false);
    const current: Stop[] = [];
    const walk = (): void => {
        if (current.length === stops.length) {
            const result = simulate(task, current);
            if (result.feasible) best = Math.min(best, result.cost);
            return;
        }
        for (let index = 0; index < stops.length; index += 1) {
            if (used[index]) continue;
            const stop = stops[index] as Stop;
            if (stop.kind === "dropoff" && !current.some((e) => e.request === stop.request && e.kind === "pickup")) {
                continue;
            }
            used[index] = true;
            current.push(stop);
            walk();
            current.pop();
            used[index] = false;
        }
    };
    walk();
    return best;
}

describe("Dial-a-Ride Insertion", () => {
    const task = mod.defaultInput as Task;
    const frames = [...mod.run(task)];
    const last = frames[frames.length - 1];
    const routeNodes = (last?.meta.route as number[]) ?? [];
    const stops: Stop[] = routeNodes.map((node) => {
        const request = task.requests.findIndex(([pickup, dropoff]) => pickup === node || dropoff === node);
        const kind = task.requests[request]?.[0] === node ? "pickup" : "dropoff";
        return { node, request, kind };
    });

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

    it("returns a feasible route whose cost matches an independent replay", () => {
        const replay = simulate(task, stops);
        expect(replay.feasible).toBe(true);
        expect(last?.meta.cost).toBe(replay.cost);
        expect(stops.length).toBe(4);
    });

    it("is never cheaper than the exact permutation optimum", () => {
        expect(Number(last?.meta.cost)).toBeGreaterThanOrEqual(exactOptimum(task));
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
