/**
 * decision-tree-cost-complexity-pruning.test.ts - Exhaustive pruning oracle,
 * threshold monotonicity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./decision-tree-cost-complexity-pruning";

type Parents = Record<string, string | null>;

function childMap(parents: Parents, ids: string[]): Map<string, string[]> {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parents[id] ?? null;
        if (parent !== null && children.has(parent)) children.get(parent)?.push(id);
    }
    return children;
}

/** Every antichain of nodes that covers the root, i.e. every valid pruning. */
function allCuts(node: string, children: Map<string, string[]>): string[][] {
    const result: string[][] = [[node]];
    const kids = children.get(node) ?? [];
    if (kids.length > 0) {
        let combos: string[][] = [[]];
        for (const kid of kids) {
            const childCuts = allCuts(kid, children);
            const next: string[][] = [];
            for (const combo of combos) {
                for (const cut of childCuts) next.push([...combo, ...cut]);
            }
            combos = next;
        }
        result.push(...combos);
    }
    return result;
}

function bruteMin(
    parents: Parents,
    risk: Record<string, number>,
    ids: string[],
    alpha: number,
): number {
    const children = childMap(parents, ids);
    const root = ids.find((id) => (parents[id] ?? null) === null) as string;
    let best = Number.POSITIVE_INFINITY;
    for (const cut of allCuts(root, children)) {
        const cost = cut.reduce((sum, id) => sum + (risk[id] ?? 0), 0) + alpha * cut.length;
        best = Math.min(best, cost);
    }
    return best;
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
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
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

interface PruningInput {
    ids: string[];
    parentMap: Parents;
    risk: Record<string, number>;
}

function recordedThresholds(
    frames: VisualFrame[],
): Array<{ alpha: number; leaves: string[]; riskSum: number }> {
    return frames
        .filter((frame) => frame.codeLineNumber === 5)
        .map((frame) => ({
            alpha: Number(frame.meta["threshold"]),
            leaves: String(frame.meta["leaves"] ?? "")
                .split(",")
                .filter((id) => id.length > 0),
            riskSum: Number(frame.meta["riskSum"]),
        }));
}

const defaultInput = mod.defaultInput as PruningInput;

describe("Cost-Complexity Tree Pruning", () => {
    it("matches the exhaustive oracle at every threshold", () => {
        const frames = [...mod.run(defaultInput)];
        checkFrames(frames, true);
        const thresholds = recordedThresholds(frames);
        expect(thresholds.length).toBeGreaterThan(0);
        for (const entry of thresholds) {
            const cost = entry.riskSum + entry.alpha * entry.leaves.length;
            expect(cost).toBeCloseTo(
                bruteMin(defaultInput.parentMap, defaultInput.risk, defaultInput.ids, entry.alpha),
                9,
            );
        }
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta["leaves"]).toBe("r");
    });

    it("produces nondecreasing thresholds", () => {
        const thresholds = recordedThresholds([...mod.run(defaultInput)]);
        for (let i = 1; i < thresholds.length; i += 1) {
            expect((thresholds[i] as { alpha: number }).alpha).toBeGreaterThanOrEqual(
                (thresholds[i - 1] as { alpha: number }).alpha - 1e-9,
            );
        }
    });

    it("matches the oracle on generated full binary trees", () => {
        let seed = 173;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 3 + 2 * Math.floor(rand() * 4);
            const ids = ["v0"];
            const parentMap: Parents = { v0: null };
            let leaves = ["v0"];
            while (ids.length < n) {
                const target = leaves[Math.floor(rand() * leaves.length)] as string;
                const first = `v${ids.length}`;
                const second = `v${ids.length + 1}`;
                parentMap[first] = target;
                parentMap[second] = target;
                ids.push(first, second);
                leaves = leaves.filter((id) => id !== target).concat([first, second]);
            }
            const risk: Record<string, number> = {};
            for (const id of ids) risk[id] = Math.floor(rand() * 10);
            const frames = [...mod.run({ ids, parentMap, risk })];
            checkFrames(frames);
            for (const entry of recordedThresholds(frames)) {
                expect(entry.riskSum + entry.alpha * entry.leaves.length).toBeCloseTo(
                    bruteMin(parentMap, risk, ids, entry.alpha),
                    9,
                );
            }
        }
    });

    it("terminates on a cyclic parent map", () => {
        const frames = [
            ...mod.run({
                ids: ["A", "B"],
                parentMap: { A: "B", B: "A" },
                risk: { A: 1, B: 2 },
            }),
        ];
        expect(frames.length).toBeGreaterThan(0);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(defaultInput)]);
        const second = JSON.stringify([...mod.run(defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
