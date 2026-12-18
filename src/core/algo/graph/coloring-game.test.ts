/**
 * coloring-game.test.ts - checks for the maker-breaker coloring game.
 */

import { describe, expect, it } from "vitest";
import module from "./coloring-game";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; state: string }>;
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const C6: Record<string, string[]> = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

function frames(graph: Record<string, string[]> = C6, colors = 2): Frame[] {
    return [...module.run({ graph, colors })] as unknown as Frame[];
}

function lastFrame(graph: Record<string, string[]> = C6, colors = 2): Frame {
    const all = frames(graph, colors);
    return all[all.length - 1] as Frame;
}

/** Independent oracle: plain minimax without memoization. */
function oracleWinner(graph: Record<string, string[]>, k: number): "Alice" | "Bob" {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adjacent: boolean[][] = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => false),
    );
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            adjacent[index.get(u) as number][index.get(v) as number] = true;
            adjacent[index.get(v) as number][index.get(u) as number] = true;
        }
    }
    const mono = (board: number[]): boolean => {
        for (let u = 0; u < n; u += 1) {
            for (let v = u + 1; v < n; v += 1) {
                if (adjacent[u][v] && board[u] >= 0 && board[u] === board[v]) {
                    return true;
                }
            }
        }
        return false;
    };
    const solve = (board: number[], turn: number): boolean => {
        if (mono(board)) {
            return false;
        }
        if (board.every((c) => c >= 0)) {
            return true;
        }
        const next: number[][] = [];
        for (let v = 0; v < n; v += 1) {
            if (board[v] >= 0) {
                continue;
            }
            for (let color = 0; color < k; color += 1) {
                const copy = [...board];
                copy[v] = color;
                next.push(copy);
            }
        }
        return turn === 0 ? next.some((b) => solve(b, 1)) : next.every((b) => solve(b, 0));
    };
    return solve(
        Array.from({ length: n }, () => -1),
        0,
    )
        ? "Alice"
        : "Bob";
}

describe("ColoringGame", () => {
    it("matches the independent minimax oracle", () => {
        expect(lastFrame().meta.winner).toBe(oracleWinner(C6, 2));
        const p4: Record<string, string[]> = { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] };
        expect(lastFrame(p4, 3).meta.winner).toBe(oracleWinner(p4, 3));
        expect(lastFrame(p4, 1).meta.winner).toBe(oracleWinner(p4, 1));
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        const lines = module.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
