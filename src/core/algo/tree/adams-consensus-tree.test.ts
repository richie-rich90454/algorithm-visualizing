/** Consensus properties, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./adams-consensus-tree";
import type { VisualFrame } from "@/types";

type TreeInput = { parentMap: Record<string, string | null>; ids: string[] };

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function clustersOf(spec: TreeInput): Set<string> {
    const ids = spec.ids;
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = spec.parentMap[id] ?? null;
        if (parent !== null) children.get(parent)?.push(id);
    }
    const result = new Map<string, Set<string>>();
    const visit = (id: string): Set<string> => {
        const kids = children.get(id) ?? [];
        const set = new Set<string>();
        if (kids.length === 0) set.add(id);
        else for (const child of kids) for (const leaf of visit(child)) set.add(leaf);
        result.set(id, set);
        return set;
    };
    for (const id of ids) if (!result.has(id)) visit(id);
    const out = new Set<string>();
    for (const set of result.values()) if (set.size >= 2) out.add([...set].sort().join(","));
    return out;
}

function consensusClusters(task: unknown): Set<string> {
    const frames = [...mod.run(task)];
    checkFrames(frames, false);
    const meta = frames[frames.length - 1]?.meta["clusters"];
    const list = Array.isArray(meta) ? (meta as string[]) : [];
    return new Set(list.filter((entry) => entry.includes(",")));
}

const T1: TreeInput = {
    parentMap: { r: null, nABCD: "r", nEF: "r", nABC: "nABCD", D: "nABCD", nAB: "nABC", C: "nABC", A: "nAB", B: "nAB", E: "nEF", F: "nEF" },
    ids: ["r", "nABCD", "nEF", "nABC", "D", "nAB", "C", "A", "B", "E", "F"],
};
const T2: TreeInput = {
    parentMap: { r: null, nABCD: "r", nEF: "r", A: "nABCD", nBCD: "nABCD", B: "nBCD", nCD: "nBCD", C: "nCD", D: "nCD", E: "nEF", F: "nEF" },
    ids: ["r", "nABCD", "nEF", "A", "nBCD", "B", "nCD", "C", "D", "E", "F"],
};
const STAR: TreeInput = {
    parentMap: { r: null, A: "r", B: "r", C: "r", D: "r", E: "r", F: "r" },
    ids: ["r", "A", "B", "C", "D", "E", "F"],
};

describe("Adams Consensus Tree", () => {
    it("keeps common clusters and can create new ones", () => {
        const consensus = consensusClusters({ trees: [T1, T2] });
        const common = [...clustersOf(T1)].filter((cluster) => clustersOf(T2).has(cluster));
        for (const cluster of common) expect(consensus.has(cluster)).toBe(true);
        expect(consensus.has("B,C")).toBe(true);
        expect(clustersOf(T1).has("B,C")).toBe(false);
        expect(clustersOf(T2).has("B,C")).toBe(false);
    });

    it("returns the input clusters for a single tree", () => {
        expect(consensusClusters({ trees: [T1] })).toEqual(clustersOf(T1));
        expect(consensusClusters({ trees: [T1, T1] })).toEqual(clustersOf(T1));
    });

    it("reduces to a star when one input is a star", () => {
        expect(consensusClusters({ trees: [T1, STAR] })).toEqual(new Set<string>(["A,B,C,D,E,F"]));
    });

    it("covers every pseudocode line on the default input", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
