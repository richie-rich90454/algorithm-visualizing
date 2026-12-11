import { describe, expect, it } from "vitest";
import mod from "./sir-epidemic";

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

function simulate(
    graph: Record<string, string[]>,
    start: string,
    period: number,
): { susceptible: number; infectious: number; recovered: number } {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const health: Record<string, "S" | "I" | "R"> = {};
    const timer: Record<string, number> = {};
    for (const v of labels) {
        health[v] = "S";
        timer[v] = 0;
    }
    health[start] = "I";
    timer[start] = period;
    let tick = 0;
    const infectiousCount = (): number => labels.filter((v) => health[v] === "I").length;
    while (infectiousCount() > 0 && tick < 20) {
        const infectious = labels.filter((v) => health[v] === "I");
        const newly = new Set<string>();
        for (const u of infectious) {
            for (const v of graph[u] ?? []) if (health[v] === "S") newly.add(v);
        }
        for (const v of newly) {
            health[v] = "I";
            timer[v] = period;
        }
        const recovered: string[] = [];
        for (const u of infectious) {
            timer[u] = (timer[u] ?? 1) - 1;
            if ((timer[u] ?? 0) <= 0) recovered.push(u);
        }
        for (const u of recovered) health[u] = "R";
        tick += 1;
    }
    return {
        susceptible: labels.filter((v) => health[v] === "S").length,
        infectious: labels.filter((v) => health[v] === "I").length,
        recovered: labels.filter((v) => health[v] === "R").length,
    };
}

describe("SIR Epidemic on a Graph", () => {
    it("matches an independent simulation", () => {
        const input = mod.defaultInput as {
            graph: Record<string, string[]>;
            start: string;
            infectiousPeriod: number;
        };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        const oracle = simulate(input.graph, input.start, input.infectiousPeriod);
        expect(last.meta.susceptible).toBe(oracle.susceptible);
        expect(last.meta.infectious).toBe(oracle.infectious);
        expect(last.meta.recovered).toBe(oracle.recovered);
    });

    it("keeps susceptible counts non-increasing and recovered counts non-decreasing", () => {
        const frames = collect(mod.defaultInput);
        let previousS = Number.POSITIVE_INFINITY;
        let previousR = -1;
        for (const frame of frames) {
            const s = frame.meta.susceptible as number;
            const r = frame.meta.recovered as number;
            expect(s).toBeLessThanOrEqual(previousS);
            expect(r).toBeGreaterThanOrEqual(previousR);
            previousS = s;
            previousR = r;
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
