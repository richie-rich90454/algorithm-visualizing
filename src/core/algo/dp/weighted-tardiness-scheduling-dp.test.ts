/** weighted-tardiness-scheduling-dp.test.ts - Exhaustive permutation oracle. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./weighted-tardiness-scheduling-dp";

interface Job {
    p: number;
    d: number;
    w: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function permutations(n: number): number[][] {
    const out: number[][] = [];
    const walk = (prefix: number[], used: boolean[]): void => {
        if (prefix.length === n) {
            out.push([...prefix]);
            return;
        }
        for (let i = 0; i < n; i += 1) {
            if (used[i]) continue;
            used[i] = true;
            prefix.push(i);
            walk(prefix, used);
            prefix.pop();
            used[i] = false;
        }
    };
    walk([], new Array<boolean>(n).fill(false));
    return out;
}

function brute(jobs: Job[]): number {
    let best = Number.POSITIVE_INFINITY;
    for (const order of permutations(jobs.length)) {
        let time = 0;
        let cost = 0;
        for (const index of order) {
            const job = jobs[index]!;
            time += job.p;
            cost += job.w * Math.max(0, time - job.d);
        }
        best = Math.min(best, cost);
    }
    return best;
}

function shape(fs: VisualFrame[], n: number): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe(1 << n);
        expect(f.meta).toBeDefined();
    });
    const lines = new Set(fs.map((f) => f.codeLineNumber));
    for (let i = 0; i < pc.length; i += 1) expect(lines.has(i)).toBe(true);
}

const CASES: Job[][] = [
    [
        { p: 3, d: 4, w: 2 },
        { p: 2, d: 6, w: 3 },
        { p: 4, d: 9, w: 1 },
        { p: 1, d: 5, w: 4 },
        { p: 3, d: 12, w: 2 },
    ],
    [
        { p: 2, d: 1, w: 5 },
        { p: 2, d: 1, w: 1 },
    ],
    [
        { p: 2, d: 10, w: 1 },
        { p: 2, d: 10, w: 1 },
        { p: 2, d: 10, w: 1 },
    ],
    [
        { p: 1, d: 2, w: 3 },
        { p: 3, d: 4, w: 2 },
        { p: 2, d: 7, w: 5 },
        { p: 4, d: 5, w: 1 },
        { p: 2, d: 9, w: 4 },
        { p: 1, d: 3, w: 2 },
    ],
];

describe("Weighted Tardiness Scheduling", () => {
    it("matches exhaustive permutations", () => {
        for (const jobs of CASES) {
            const fs = frames({ jobs });
            shape(fs, jobs.length);
            expect(fs[fs.length - 1]!.meta["optimum"]).toBe(brute(jobs));
        }
    });

    it("returns zero when every due date is beyond the total processing time", () => {
        const jobs: Job[] = [
            { p: 3, d: 100, w: 4 },
            { p: 5, d: 100, w: 2 },
            { p: 2, d: 100, w: 9 },
        ];
        const fs = frames({ jobs });
        expect(fs[fs.length - 1]!.meta["optimum"]).toBe(0);
    });

    it("is deterministic and terminates", () => {
        const input = { jobs: CASES[3] };
        const a = frames(input);
        const b = frames(input);
        expect(a[a.length - 1]!.meta["optimum"]).toBe(b[b.length - 1]!.meta["optimum"]);
        const g = mod.run(input);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
