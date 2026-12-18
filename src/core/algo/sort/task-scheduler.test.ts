/**
 * task-scheduler.test.ts – Companion test for Task Scheduler.
 *
 * The oracle is a breadth-first search over (remaining counts, cooldowns),
 * which finds the true minimum number of intervals for small inputs. The
 * module's closed-form answer must agree.
 */

import { describe, expect, it } from "vitest";
import mod from "./task-scheduler";

interface State {
    counts: number[];
    cooldowns: number[];
    time: number;
}

function stateKey(state: State): string {
    return `${state.counts.join(",")}|${state.cooldowns.join(",")}`;
}

function bruteForce(tasks: number[], cooldown: number): number {
    const types = [...new Set(tasks)];
    const initial = types.map((type) => tasks.filter((task) => task === type).length);
    const start: State = { counts: initial, cooldowns: types.map(() => 0), time: 0 };
    const queue: State[] = [start];
    const seen = new Set<string>([stateKey(start)]);

    for (let head = 0; head < queue.length; head += 1) {
        const state = queue[head] as State;
        if (state.counts.every((count) => count === 0)) {
            return state.time;
        }
        const cooled = state.cooldowns.map((value) => Math.max(0, value - 1));
        const next: State[] = [{ counts: state.counts, cooldowns: cooled, time: state.time + 1 }];
        for (let index = 0; index < state.counts.length; index += 1) {
            if ((state.counts[index] ?? 0) > 0 && (state.cooldowns[index] ?? 0) === 0) {
                const counts = [...state.counts];
                counts[index] = (counts[index] ?? 0) - 1;
                const cooldowns = [...cooled];
                cooldowns[index] = cooldown;
                next.push({ counts, cooldowns, time: state.time + 1 });
            }
        }
        for (const candidate of next) {
            const key = stateKey(candidate);
            if (!seen.has(key)) {
                seen.add(key);
                queue.push(candidate);
            }
        }
    }
    return -1;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("Task Scheduler", () => {
    const CASES: { tasks: number[]; cooldown: number }[] = [
        { tasks: [1, 1, 1, 2, 2, 2], cooldown: 2 },
        { tasks: [], cooldown: 2 },
        { tasks: [1], cooldown: 3 },
        { tasks: [1, 1], cooldown: 2 },
        { tasks: [1, 1, 1], cooldown: 0 },
        { tasks: [1, 2, 3], cooldown: 5 },
        { tasks: [1, 1, 2, 2], cooldown: 1 },
        { tasks: [1, 1, 1, 2, 2, 3], cooldown: 2 },
        { tasks: [1, 2, 1, 2, 1], cooldown: 1 },
    ];

    it("agrees with the breadth-first oracle", () => {
        for (const testCase of CASES) {
            const frames = collect(testCase);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(testCase)).toBe(
                bruteForce(testCase.tasks, testCase.cooldown),
            );
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^(task|freq)-\d+$/);
                expect(entity.type).toBe("bar");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty and single-task inputs", () => {
        const inputs: unknown[] = [
            { tasks: [], cooldown: 3 },
            { tasks: [7], cooldown: 0 },
        ];
        for (const input of inputs) {
            let frames = 0;
            for (const frame of mod.run(input)) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
