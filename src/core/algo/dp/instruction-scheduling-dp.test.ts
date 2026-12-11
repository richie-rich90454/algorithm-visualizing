/**
 * instruction-scheduling-dp.test.ts - Exhaustive topological-order
 * enumeration cross-check, frame shape, full pseudocode coverage,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./instruction-scheduling-dp";

interface Job {
    p: number;
    w: number;
}
interface Model {
    jobs: Job[];
    precedences: Array<[number, number]>;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every topological order. */
function brute(model: Model): number {
    const { jobs, precedences } = model;
    const n = jobs.length;
    if (n === 0) {
        return 0;
    }
    const pred = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of precedences) {
        if (a !== b && a >= 0 && b >= 0 && a < n && b < n) {
            pred[b]?.add(a);
        }
    }
    const used = new Array<boolean>(n).fill(false);
    const order: number[] = [];
    let best = Infinity;
    const rec = (elapsed: number, cost: number): void => {
        if (order.length === n) {
            best = Math.min(best, cost);
            return;
        }
        for (let v = 0; v < n; v += 1) {
            if (used[v]) {
                continue;
            }
            let ready = true;
            for (const p of pred[v] ?? []) {
                if (!used[p]) {
                    ready = false;
                    break;
                }
            }
            if (!ready) {
                continue;
            }
            used[v] = true;
            order.push(v);
            const finish = elapsed + (jobs[v]?.p ?? 0);
            rec(finish, cost + (jobs[v]?.w ?? 0) * finish);
            order.pop();
            used[v] = false;
        }
    };
    rec(0, 0);
    return Number.isFinite(best) ? best : -1;
}

function answer(model: Model): number {
    const frames = collect(model);
    const last = frames[frames.length - 1];
    return Number(last?.meta["answer"]);
}

describe("InstructionSchedulingDp", () => {
    const cases: Model[] = [
        mod.defaultInput as Model,
        { jobs: [{ p: 2, w: 3 }, { p: 1, w: 4 }], precedences: [] },
        { jobs: [{ p: 2, w: 3 }, { p: 1, w: 4 }, { p: 3, w: 1 }, { p: 2, w: 2 }], precedences: [[0, 1], [1, 2], [2, 3]] },
        { jobs: [{ p: 2, w: 3 }, { p: 1, w: 4 }, { p: 3, w: 1 }], precedences: [] },
        { jobs: [{ p: 2, w: 3 }, { p: 1, w: 4 }], precedences: [[0, 1], [1, 0]] },
        { jobs: [{ p: 5, w: 2 }], precedences: [] },
        { jobs: [], precedences: [] },
        { jobs: [{ p: 2, w: 2 }, { p: 2, w: 2 }, { p: 2, w: 2 }, { p: 2, w: 2 }], precedences: [[0, 2], [1, 2], [2, 3]] },
    ];

    it("matches exhaustive topological-order enumeration", () => {
        for (const model of cases) {
            expect(answer(model)).toBe(brute(model));
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.trim().length).toBeGreaterThanOrEqual(10);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("references every pseudocode line and stays in range", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const seen = new Set<number>();
        for (const frame of frames) {
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line as number).toBeGreaterThanOrEqual(0);
            expect(line as number).toBeLessThan(lines.length);
            seen.add(line as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("carries all seven education fields", () => {
        const education = mod.education;
        expect(education).toBeDefined();
        for (const field of [
            "intuition",
            "invariants",
            "correctness",
            "complexityRationale",
            "uses",
            "references",
            "workedExample",
        ] as const) {
            const value = education?.[field];
            if (Array.isArray(value)) {
                expect(value.length).toBeGreaterThan(0);
            } else {
                expect(String(value ?? "").trim().length).toBeGreaterThan(0);
            }
        }
    });
});
