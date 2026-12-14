/**
 * buchi-game.test.ts - Independent memoryless-strategy oracle, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./buchi-game";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate memoryless strategies and check cycles. */
function oracle(adjacency: Adj, maxVertices: string[], accepting: string[]): string[] {
    const vertices = Object.keys(adjacency).sort();
    const max = new Set(maxVertices);
    const accept = new Set(accepting);
    const strategies = (owned: string[]): Array<Map<string, string>> => {
        const result: Array<Map<string, string>> = [];
        const build = (i: number, current: Map<string, string>): void => {
            if (i === owned.length) {
                result.push(new Map(current));
                return;
            }
            const v = owned[i];
            for (const w of adjacency[v] ?? []) {
                current.set(v, w);
                build(i + 1, current);
            }
            current.delete(v);
        };
        build(0, new Map());
        return result;
    };
    const maxStrategies = strategies(vertices.filter((v) => max.has(v)));
    const minStrategies = strategies(vertices.filter((v) => !max.has(v)));
    const winning = new Set<string>();
    for (const sigma of maxStrategies) {
        for (const start of vertices) {
            let ok = true;
            for (const tau of minStrategies) {
                const nextOf = new Map<string, string>();
                for (const v of vertices) {
                    const choice = max.has(v) ? sigma.get(v) : tau.get(v);
                    if (choice !== undefined) nextOf.set(v, choice);
                }
                if (!nextOf.has(start)) {
                    ok = false;
                    break;
                }
                const seen = new Map<string, number>();
                const path: string[] = [];
                let x = start;
                while (!seen.has(x)) {
                    seen.set(x, path.length);
                    path.push(x);
                    x = nextOf.get(x) as string;
                }
                const cycle = path.slice(seen.get(x) as number);
                if (!cycle.some((v) => accept.has(v))) {
                    ok = false;
                    break;
                }
            }
            if (ok) winning.add(start);
        }
    }
    return [...winning].sort();
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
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

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function randomCase(seed: number): { graph: Adj; max: string[]; accepting: string[] } {
    const rand = lcg(seed);
    const vertices = ["A", "B", "C", "D", "E", "F"];
    const graph: Adj = {};
    for (const u of vertices) {
        const targets = new Set<string>();
        for (const v of vertices) if (u !== v && rand() < 0.3) targets.add(v);
        if (targets.size === 0) targets.add(vertices[Math.floor(rand() * vertices.length)]);
        graph[u] = [...targets].sort();
    }
    const max = vertices.filter(() => rand() < 0.5);
    const accepting = vertices.filter(() => rand() < 0.35);
    return { graph, max, accepting };
}

describe("Büchi Game", () => {
    it("matches an independent memoryless-strategy oracle", () => {
        const cases = [
            mod.defaultInput as { graph: Adj; max: string[]; accepting: string[] },
            randomCase(3),
            randomCase(11),
            randomCase(23),
            { graph: { A: ["B"], B: ["A"] } as Adj, max: ["A"], accepting: [] },
            { graph: { A: ["B"], B: ["A"] } as Adj, max: ["A"], accepting: ["B"] },
            { graph: { A: ["A", "B"], B: ["A"] } as Adj, max: ["A", "B"], accepting: ["B"] },
        ];
        for (const task of cases) {
            const frames = collect(task);
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(last.meta["winning"]).toEqual(oracle(task.graph, task.max, task.accepting));
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
