import { describe, expect, it } from "vitest";
import mod from "./game-chromatic-number";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

/** Independent minimax without color canonicalization. */
function oracleGameChromaticNumber(edges: Array<[string, string]>): number {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const adj = Array.from({ length: n }, () => new Set<number>());
    for (const [u, v] of edges) {
        const i = index.get(u)!;
        const j = index.get(v)!;
        adj[i]!.add(j);
        adj[j]!.add(i);
    }
    const win = (
        colors: number[],
        turn: number,
        k: number,
        memo: Map<string, boolean>,
    ): boolean => {
        if (colors.every((color) => color > 0)) return true;
        const key = `${colors.join(",")}|${turn}|${k}`;
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        const moves: Array<[number, number]> = [];
        for (let v = 0; v < n; v += 1) {
            if (colors[v]! > 0) continue;
            for (let color = 1; color <= k; color += 1) {
                let clash = false;
                for (const w of adj[v]!) if (colors[w] === color) clash = true;
                if (!clash) moves.push([v, color]);
            }
        }
        let result: boolean;
        if (moves.length === 0) result = false;
        else if (turn === 0)
            result = moves.some(([v, c]) => {
                const next = [...colors];
                next[v] = c;
                return win(next, 1, k, memo);
            });
        else
            result = moves.every(([v, c]) => {
                const next = [...colors];
                next[v] = c;
                return win(next, 0, k, memo);
            });
        memo.set(key, result);
        return result;
    };
    for (let k = 1; k <= n; k += 1) {
        if (win(new Array<number>(n).fill(0), 0, k, new Map())) return k;
    }
    return n;
}

describe("Game Chromatic Number", () => {
    it("matches an independent minimax on several small graphs", () => {
        const cases: Array<Array<[string, string]>> = [
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "E"],
                ["E", "A"],
            ],
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
            ],
            [
                ["A", "B"],
                ["A", "C"],
                ["A", "D"],
                ["B", "C"],
                ["B", "D"],
                ["C", "D"],
            ],
            [
                ["A", "B"],
                ["A", "C"],
                ["A", "D"],
            ],
        ];
        for (const edges of cases) {
            const frames = [...mod.run({ edges })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]!.meta;
            expect(meta["gameChromaticNumber"]).toBe(oracleGameChromaticNumber(edges));
        }
    });

    it("replays a proper coloring of the default graph", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta;
        const labels = meta["labels"] as string[];
        const colors = meta["colors"] as number[];
        expect(colors.every((color) => color > 0)).toBe(true);
        for (const [a, b] of input.edges) {
            expect(colors[labels.indexOf(a)]).not.toBe(colors[labels.indexOf(b)]);
        }
        expect(Math.max(...colors)).toBeLessThanOrEqual(meta["gameChromaticNumber"] as number);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
