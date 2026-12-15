/**
 * rooted-triples-consensus.test.ts - Independent LCA oracle for every triple,
 * inconsistency detection, frame shape, pseudocode coverage, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./rooted-triples-consensus";

type Triple = [string, string, string];

interface Input {
    leaves: string[];
    triples: Triple[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function parentMapOf(frames: ReturnType<typeof collect>): Map<string, string | null> {
    const last = frames.at(-1);
    const map = new Map<string, string | null>();
    for (const entity of last?.entities ?? []) {
        const id = entity.label;
        const raw = String(entity.metadata["parentId"]);
        map.set(id, raw === "root" ? null : raw.replace(/^node-/, ""));
    }
    return map;
}

function ancestors(parentOf: Map<string, string | null>, id: string): string[] {
    const path: string[] = [];
    let current: string | null = id;
    const guard = new Set<string>();
    while (current !== null && !guard.has(current)) {
        guard.add(current);
        path.push(current);
        current = parentOf.get(current) ?? null;
    }
    return path;
}

function lca(parentOf: Map<string, string | null>, a: string, b: string): string | null {
    const seen = new Set(ancestors(parentOf, a));
    for (const node of ancestors(parentOf, b)) {
        if (seen.has(node)) return node;
    }
    return null;
}

describe("RootedTriplesConsensus", () => {
    it("displays every input triple", () => {
        const input = mod.defaultInput as Input;
        const frames = collect(input);
        const parentOf = parentMapOf(frames);
        for (const [a, b, c] of input.triples) {
            const shared = lca(parentOf, a, b);
            expect(shared).not.toBeNull();
            expect(ancestors(parentOf, a)).toContain(shared as string);
            expect(ancestors(parentOf, b)).toContain(shared as string);
            expect(ancestors(parentOf, c)).not.toContain(shared as string);
        }
        expect(frames.at(-1)?.meta["consistent"]).toBe(true);
    });

    it("detects contradictory triples", () => {
        const input: Input = {
            leaves: ["A", "B", "C"],
            triples: [
                ["A", "B", "C"],
                ["A", "C", "B"],
            ],
        };
        expect(collect(input).at(-1)?.meta["consistent"]).toBe(false);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(200);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
