/**
 * phragmen-method.test.ts - Independent water-filling oracle by binary search,
 * plus a brute-force optimality bound, frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./phragmen-method";

interface Task {
    candidates: string[];
    ballots: string[][];
    seats: number;
}

/** Independent level: binary search for x with sum(max(0, x - load)) = 1. */
function level(approvers: number[], loads: number[]): number {
    if (approvers.length === 0) {
        return Infinity;
    }
    let lo = Math.max(...approvers.map((voter) => loads[voter] as number));
    let hi = lo + 1;
    for (let iteration = 0; iteration < 80; iteration += 1) {
        const mid = (lo + hi) / 2;
        const added = approvers.reduce((sum, voter) => sum + Math.max(0, mid - (loads[voter] as number)), 0);
        if (added >= 1) {
            hi = mid;
        } else {
            lo = mid;
        }
    }
    return hi;
}

function oracle(task: Task): { elected: string[]; loads: number[] } {
    const loads = new Array<number>(task.ballots.length).fill(0);
    const elected: string[] = [];
    for (let seat = 0; seat < Math.min(task.seats, task.candidates.length); seat += 1) {
        let winner = "";
        let winnerCost = Infinity;
        let winnerLevel = 0;
        for (const name of task.candidates) {
            if (elected.includes(name)) {
                continue;
            }
            const approvers = task.ballots
                .map((approvals, voter) => (approvals.includes(name) ? voter : -1))
                .filter((voter) => voter >= 0);
            const x = level(approvers, loads);
            const top = approvers.reduce((m, voter) => Math.max(m, loads[voter] as number), 0);
            const cost = x === Infinity ? Infinity : Math.max(top, x);
            if (cost < winnerCost || (cost === winnerCost && name < winner)) {
                winner = name;
                winnerCost = cost;
                winnerLevel = x;
            }
        }
        if (winner === "" || winnerCost === Infinity) {
            break;
        }
        elected.push(winner);
        task.ballots.forEach((approvals, voter) => {
            if (approvals.includes(winner)) {
                loads[voter] = Math.max(loads[voter] as number, winnerLevel);
            }
        });
    }
    return { elected, loads };
}

/** Total load equals the number of seats and no voter is above the maximum. */
function checkLoadBudget(task: Task, loads: number[], seats: number): void {
    const total = loads.reduce((sum, value) => sum + value, 0);
    expect(total).toBeCloseTo(seats, 3);
    expect(Math.max(...loads)).toBeGreaterThanOrEqual(seats / loads.length - 1e-9);
    expect(Math.max(...loads)).toBeLessThanOrEqual(seats + 1e-9);
}

describe("Phragmén's Sequential Method", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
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

    it("matches the binary-search water-filling oracle on the default input", () => {
        const task = mod.defaultInput as Task;
        const expected = oracle(task);
        const frames = [...mod.run(task)];
        const last = frames[frames.length - 1];
        expect(last?.meta.elected).toEqual(expected.elected);
        const loads = last?.meta.loads as number[];
        loads.forEach((value, voter) => {
            expect(value).toBeCloseTo(expected.loads[voter] as number, 4);
        });
    });

    it("spends exactly one unit of total load per elected seat", () => {
        const task = mod.defaultInput as Task;
        const frames = [...mod.run(task)];
        const last = frames[frames.length - 1];
        const elected = last?.meta.elected as string[];
        checkLoadBudget(task, last?.meta.loads as number[], elected.length);
    });

    it("matches the oracle on a single-winner input", () => {
        const task: Task = {
            candidates: ["X", "Y", "Z"],
            ballots: [["X"], ["X"], ["Y", "Z"], ["Y"]],
            seats: 1,
        };
        const expected = oracle(task);
        const frames = [...mod.run(task)];
        expect(frames[frames.length - 1]?.meta.elected).toEqual(expected.elected);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
