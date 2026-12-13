/**
 * dyck-shortest-path.test.ts - Independent product-graph oracle, Dyck-word
 * validation, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dyck-shortest-path";

type Label = "(" | ")" | ".";
type Edge = [string, Label, number];

interface Input {
    graph: Record<string, Edge[]>;
    start: string;
    target: string;
}

/** Independent Dijkstra over (vertex, depth) states. */
function oracle(input: Input): number {
    const vertices = Object.keys(input.graph);
    const cap = vertices.length;
    const best = new Map<string, number>();
    for (const v of vertices) {
        for (let d = 0; d <= cap; d += 1) best.set(`${v}|${d}`, Infinity);
    }
    best.set(`${input.start}|0`, 0);
    const done = new Set<string>();
    for (;;) {
        let pick = "";
        let pickCost = Infinity;
        for (const [state, cost] of best) {
            if (!done.has(state) && cost < pickCost) {
                pick = state;
                pickCost = cost;
            }
        }
        if (pick === "") break;
        done.add(pick);
        const [v = "", dText = "0"] = pick.split("|");
        const d = Number(dText);
        for (const [u, label, w] of input.graph[v] ?? []) {
            const nd = label === "(" ? d + 1 : label === ")" ? d - 1 : d;
            if (nd < 0 || nd > cap) continue;
            const key = `${u}|${nd}`;
            if (pickCost + w < (best.get(key) ?? Infinity)) best.set(key, pickCost + w);
        }
    }
    return best.get(`${input.target}|0`) ?? Infinity;
}

/** True when the label word never goes negative and ends balanced. */
function isDyck(word: string): boolean {
    let depth = 0;
    for (const ch of word) {
        if (ch === "(") depth += 1;
        else if (ch === ")") {
            depth -= 1;
            if (depth < 0) return false;
        }
    }
    return depth === 0;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomInput(random: () => number): Input {
    const n = 4 + Math.floor(random() * 3);
    const names = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const labels: Label[] = ["(", ")", "."];
    const graph: Record<string, Edge[]> = {};
    names.forEach((name) => {
        graph[name] = [];
    });
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            if (i !== j && random() < 0.4) {
                graph[names[i]!]!.push([
                    names[j]!,
                    labels[Math.floor(random() * labels.length)]!,
                    1 + Math.floor(random() * 5),
                ]);
            }
        }
    }
    return { graph, start: names[0]!, target: names[n - 1]! };
}

function drain(data: unknown): VisualFrame[] {
    return [...mod.run(data)];
}

describe("Dyck Shortest Path", () => {
    it("matches the independent oracle on the default input", () => {
        const expected = oracle(mod.defaultInput as Input);
        const last = drain(mod.defaultInput).at(-1) as VisualFrame;
        expect(last.meta.distance).toBe(expected);
    });

    it("matches the oracle on random labeled graphs", () => {
        const random = seeded(987654321);
        for (let trial = 0; trial < 25; trial += 1) {
            const input = randomInput(random);
            const last = drain(input).at(-1) as VisualFrame;
            expect(last.meta.distance, `trial ${trial}`).toBe(oracle(input));
        }
    });

    it("reports a balanced route whose labels form a Dyck word", () => {
        const last = drain(mod.defaultInput).at(-1) as VisualFrame;
        expect(Number.isFinite(last.meta.distance)).toBe(true);
        expect(isDyck(String(last.meta.pathLabels))).toBe(true);
    });

    it("rejects a route that closes below depth zero", () => {
        const input: Input = {
            graph: { A: [["B", ")", 1]], B: [] },
            start: "A",
            target: "B",
        };
        const last = drain(input).at(-1) as VisualFrame;
        expect(last.meta.distance).toBe(Infinity);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(mod.defaultInput);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(JSON.stringify(drain(mod.defaultInput)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
