import { describe, expect, it } from "vitest";
import mod from "./eternal-domination";

interface FrameLike {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

function collect(input: unknown): FrameLike[] {
    const frames: FrameLike[] = [];
    for (const frame of mod.run(input)) frames.push(frame as FrameLike);
    return frames;
}

function winningCounts(graph: Record<string, string[]>): number[] {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const n = labels.length;
    const index = new Map(labels.map((v, i) => [v, i]));
    const neighbors: number[][] = labels.map((v) =>
        [...new Set(graph[v] ?? [])].map((w) => index.get(w) as number).sort((a, b) => a - b),
    );
    const keyOf = (c: number[]): string => c.join(",");
    const counts: number[] = [];
    for (let k = 1; k <= n; k += 1) {
        const configs: number[][] = [];
        const build = (prefix: number[], last: number): void => {
            if (prefix.length === k) {
                configs.push([...prefix]);
                return;
            }
            for (let v = last; v < n; v += 1) {
                prefix.push(v);
                build(prefix, v);
                prefix.pop();
            }
        };
        build([], 0);
        const moves = labels.map((_, v) => [v, ...neighbors[v]].sort((a, b) => a - b));
        const transitions = new Map<string, number[][]>();
        for (const c of configs) {
            const out: number[][] = [];
            const walk = (i: number, current: number[]): void => {
                if (i === c.length) {
                    out.push([...current].sort((a, b) => a - b));
                    return;
                }
                for (const m of moves[c[i] as number] ?? []) {
                    current.push(m);
                    walk(i + 1, current);
                    current.pop();
                }
            };
            walk(0, []);
            transitions.set(keyOf(c), out);
        }
        let winning = new Set<string>(configs.map(keyOf));
        let changed = true;
        while (changed) {
            changed = false;
            const next = new Set(winning);
            for (const key of winning) {
                for (let attack = 0; attack < n; attack += 1) {
                    const answer = (transitions.get(key) ?? []).some(
                        (t) => t.includes(attack) && winning.has(keyOf(t)),
                    );
                    if (!answer) {
                        next.delete(key);
                        changed = true;
                        break;
                    }
                }
            }
            winning = next;
        }
        counts.push(winning.size);
    }
    return counts;
}

function eternalNumber(graph: Record<string, string[]>): number {
    const counts = winningCounts(graph);
    const first = counts.findIndex((c) => c > 0);
    return first === -1 ? 0 : first + 1;
}

describe("Eternal Domination", () => {
    it("matches an independent fixpoint solver", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        expect(last.meta.guards).toBe(eternalNumber(input.graph));
    });

    it("reports the smallest k: every smaller guard count has no winning placement", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        const k = last.meta.guards as number;
        const counts = winningCounts(input.graph);
        expect(k).toBeGreaterThan(0);
        for (let smaller = 0; smaller < k - 1; smaller += 1) {
            expect(counts[smaller]).toBe(0);
        }
    });

    it("emits well-formed frames and is deterministic", () => {
        const a = collect(mod.defaultInput);
        const b = collect(mod.defaultInput);
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        a.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });
});
