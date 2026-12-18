/**
 * maker-breaker-game.test.ts - Independent minimax oracle on small boards,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./maker-breaker-game";
import type { VisualFrame } from "@/types";

type Pair = [string, string];

function popcount(mask: number): number {
    let count = 0;
    let value = mask;
    while (value) {
        value &= value - 1;
        count += 1;
    }
    return count;
}

function normalize(raw: Pair[]): Pair[] {
    const seen = new Set<string>();
    const out: Pair[] = [];
    for (const [x, y] of raw) {
        if (x === y) continue;
        const key = [x, y].sort().join("-");
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(x < y ? [x, y] : [y, x]);
    }
    return out.sort((a, b) => `${a[0]}-${a[1]}`.localeCompare(`${b[0]}-${b[1]}`));
}

function triangleMasks(edges: Pair[]): number[] {
    const out: number[] = [];
    for (let i = 0; i < edges.length; i += 1) {
        for (let j = i + 1; j < edges.length; j += 1) {
            for (let k = j + 1; k < edges.length; k += 1) {
                const endpoints = new Set<string>();
                for (const index of [i, j, k]) {
                    const edge = edges[index] as Pair;
                    endpoints.add(edge[0]);
                    endpoints.add(edge[1]);
                }
                if (endpoints.size === 3) out.push((1 << i) | (1 << j) | (1 << k));
            }
        }
    }
    return out;
}

function bruteWinner(raw: Pair[]): "maker" | "breaker" {
    const edges = normalize(raw);
    const triangles = triangleMasks(edges);
    const full = (1 << edges.length) - 1;
    const hasTriangle = (mask: number): boolean =>
        triangles.some((triangle) => (mask & triangle) === triangle);
    const rec = (maker: number, breaker: number): boolean => {
        if (hasTriangle(maker)) return true;
        if ((maker | breaker) === full) return false;
        const makerTurn = (popcount(maker) + popcount(breaker)) % 2 === 0;
        for (let index = 0; index < edges.length; index += 1) {
            const bit = 1 << index;
            if ((maker | breaker) & bit) continue;
            const child = makerTurn ? rec(maker | bit, breaker) : rec(maker, breaker | bit);
            if (makerTurn && child) return true;
            if (!makerTurn && !child) return false;
        }
        return !makerTurn;
    };
    return rec(0, 0) ? "maker" : "breaker";
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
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

describe("Maker-Breaker Game (Triangle)", () => {
    it("matches an independent minimax oracle", () => {
        const boards: Pair[][] = [
            (mod.defaultInput as { edges: Pair[] }).edges,
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "A"],
            ],
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "A"],
            ],
            [
                ["A", "B"],
                ["A", "C"],
                ["A", "D"],
                ["B", "C"],
                ["B", "D"],
            ],
        ];
        for (const edges of boards) {
            const frames = collect({ edges });
            checkFrames(frames);
            expect(frames.at(-1)?.meta["winner"]).toBe(bruteWinner(edges));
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

    it("terminates cleanly on an empty board", () => {
        const frames = collect({ edges: [] });
        checkFrames(frames);
        expect(frames.at(-1)?.meta["winner"]).toBe("breaker");
    });
});
