/**
 * pagel-lambda-phylogenetic-signal.test.ts – Cholesky-based independent
 * profile-likelihood oracle, grid bounds, scale invariance, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pagel-lambda-phylogenetic-signal";

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
    branchLengths: Record<string, number>;
    trait: Record<string, number>;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function cholesky(a: number[][]): number[][] | null {
    const n = a.length;
    const l = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j <= i; j += 1) {
            let sum = a[i]?.[j] ?? 0;
            for (let k = 0; k < j; k += 1) {
                sum -= (l[i]?.[k] ?? 0) * (l[j]?.[k] ?? 0);
            }
            if (i === j) {
                if (sum <= 0) {
                    return null;
                }
                (l[i] as number[])[j] = Math.sqrt(sum);
            } else {
                (l[i] as number[])[j] = sum / ((l[j]?.[j] as number) ?? 1);
            }
        }
    }
    return l;
}

function solveCholesky(l: number[][], b: number[]): number[] {
    const n = b.length;
    const y = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i += 1) {
        let sum = b[i] as number;
        for (let k = 0; k < i; k += 1) {
            sum -= (l[i]?.[k] ?? 0) * (y[k] as number);
        }
        y[i] = sum / ((l[i]?.[i] as number) ?? 1);
    }
    const x = new Array<number>(n).fill(0);
    for (let i = n - 1; i >= 0; i -= 1) {
        let sum = y[i] as number;
        for (let k = i + 1; k < n; k += 1) {
            sum -= (l[k]?.[i] ?? 0) * (x[k] as number);
        }
        x[i] = sum / ((l[i]?.[i] as number) ?? 1);
    }
    return x;
}

/** Independent oracle: Cholesky solves and the profile likelihood. */
function reference(task: Task): { lambda: number; logLik: number } {
    const children = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            children.get(parent)?.push(id);
        }
    }
    const root = task.ids.find((id) => !task.parentMap[id]) ?? (task.ids[0] as string);
    const parent = new Map<string, string | null>();
    const dist = new Map<string, number>([[root, 0]]);
    const depth = new Map<string, number>([[root, 0]]);
    const queue = [root];
    for (let i = 0; i < queue.length; i += 1) {
        const u = queue[i] as string;
        for (const kid of children.get(u) ?? []) {
            parent.set(kid, u);
            depth.set(kid, (depth.get(u) ?? 0) + 1);
            dist.set(kid, (dist.get(u) ?? 0) + (task.branchLengths[kid] ?? 1));
            queue.push(kid);
        }
    }
    const lca = (u: string, v: string): string => {
        let a = u;
        let b = v;
        while ((depth.get(a) ?? 0) > (depth.get(b) ?? 0)) a = parent.get(a) ?? a;
        while ((depth.get(b) ?? 0) > (depth.get(a) ?? 0)) b = parent.get(b) ?? b;
        while (a !== b) {
            a = parent.get(a) ?? a;
            b = parent.get(b) ?? b;
        }
        return a;
    };
    const tips = task.ids.filter((id) => (children.get(id) ?? []).length === 0);
    const n = tips.length;
    const x = tips.map((id) => task.trait[id] ?? 0);
    const cov = tips.map((u) => tips.map((v) => dist.get(lca(u, v)) ?? 0));
    let best = { lambda: 0, logLik: Number.NEGATIVE_INFINITY };
    for (let gi = 0; gi <= 10; gi += 1) {
        const lambda = gi / 10;
        const scaled = cov.map((row, i) =>
            row.map((value, j) => (i === j ? value : lambda * value)),
        );
        const l = cholesky(scaled);
        if (!l) {
            continue;
        }
        const one = new Array<number>(n).fill(1);
        const z = solveCholesky(l, one);
        const y = solveCholesky(l, x);
        const sumZ = z.reduce((a, b) => a + b, 0);
        const sumY = y.reduce((a, b) => a + b, 0);
        const mean = sumY / sumZ;
        let quad = 0;
        for (let i = 0; i < n; i += 1) {
            quad += ((x[i] as number) - mean) * ((y[i] as number) - mean * (z[i] as number));
        }
        const sigma2 = quad / n;
        if (!(sigma2 > 0)) {
            continue;
        }
        const logDet = 2 * l.reduce((acc, row, i) => acc + Math.log(row[i] as number), 0);
        const logLik = -0.5 * (n * Math.log(2 * Math.PI) + n * Math.log(sigma2) + logDet);
        if (logLik > best.logLik) {
            best = { lambda, logLik };
        }
    }
    return best;
}

describe("Pagel's Lambda", () => {
    it("matches the Cholesky oracle on several traits", () => {
        const cases: Task[] = [
            mod.defaultInput as Task,
            {
                parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
                ids: ["A", "B", "C", "D", "E", "F", "G"],
                branchLengths: { B: 1, C: 4, D: 2, E: 2, F: 2, G: 2 },
                trait: { D: 4.0, E: 1.0, F: 2.5, G: 3.0 },
            },
            {
                parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
                ids: ["A", "B", "C", "D", "E", "F", "G"],
                branchLengths: { B: 1, C: 1, D: 1, E: 1, F: 1, G: 1 },
                trait: { D: 1, E: 1, F: 1, G: 1 },
            },
        ];
        for (const task of cases) {
            const frames = [...mod.run(task)];
            checkFrames(frames);
            const expected = reference(task);
            const final = frames.at(-1);
            expect(final?.meta.bestLambda).toBeCloseTo(expected.lambda, 10);
            if (Number.isFinite(expected.logLik)) {
                expect(final?.meta.bestLogLik as number).toBeCloseTo(expected.logLik, 6);
            }
        }
    });

    it("stays in the unit interval and is scale invariant", () => {
        const task = mod.defaultInput as Task;
        const base = [...mod.run(task)].at(-1)?.meta.bestLambda as number;
        expect(base).toBeGreaterThanOrEqual(0);
        expect(base).toBeLessThanOrEqual(1);
        const scaled: Task = {
            ...task,
            branchLengths: Object.fromEntries(
                Object.entries(task.branchLengths).map(([id, length]) => [id, length * 3]),
            ),
        };
        expect([...mod.run(scaled)].at(-1)?.meta.bestLambda as number).toBeCloseTo(base, 10);
    });

    it("references every pseudocode line", () => {
        const referenced = new Set(
            [...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("handles an empty tree, terminates, and is deterministic", () => {
        checkFrames([...mod.run({ parentMap: {}, ids: [] })]);
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(300);
    });

    it("terminates on a cyclic parent map instead of looping forever", () => {
        const frames = [...mod.run({ parentMap: { A: "B", B: "A" }, ids: ["A", "B"] })];
        expect(frames.length).toBeGreaterThan(0);
        expect(frames.at(-1)?.meta.bestLambda).toBe(0);
    });
});
