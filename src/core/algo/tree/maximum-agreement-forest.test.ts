import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import maximumAgreementForest from "./maximum-agreement-forest";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
}

interface Task {
    first: TreeSpec;
    second: TreeSpec;
}

function collect(input: unknown): VisualFrame[] {
    return [...maximumAgreementForest.run(input)];
}

/** Independent oracle: search every set partition of the labels. */
function reference(task: Task): number {
    const ids = task.first.ids;
    const p1 = new Map(Object.entries(task.first.parentMap));
    const p2 = new Map(Object.entries(task.second.parentMap));
    const blocks: string[][] = [];
    let best = Number.POSITIVE_INFINITY;

    const blockAgrees = (block: string[]): boolean => {
        const inside = new Set(block);
        let roots = 0;
        for (const id of block) {
            const a = p1.get(id) ?? null;
            const b = p2.get(id) ?? null;
            const pa = a !== null && inside.has(a) ? a : null;
            const pb = b !== null && inside.has(b) ? b : null;
            if (pa === null) roots += 1;
            if (pa !== pb) return false;
        }
        return roots === 1;
    };

    const recurse = (i: number): void => {
        if (i === ids.length) {
            if (blocks.every(blockAgrees)) best = Math.min(best, blocks.length);
            return;
        }
        const id = ids[i] as string;
        for (const block of blocks) {
            block.push(id);
            recurse(i + 1);
            block.pop();
        }
        blocks.push([id]);
        recurse(i + 1);
        blocks.pop();
    };
    recurse(0);
    return best;
}

function randomTree(ids: string[], rand: () => number): TreeSpec {
    const parentMap: Record<string, string | null> = { [ids[0] as string]: null };
    for (let i = 1; i < ids.length; i += 1) {
        parentMap[ids[i] as string] = ids[rand() % i] as string;
    }
    return { parentMap, ids };
}

describe("Maximum Agreement Forest", () => {
    it("matches the set-partition oracle on random tree pairs", () => {
        let seed = 13579;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 2 + (trial % 5);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const task: Task = { first: randomTree(ids, rand), second: randomTree(ids, rand) };
            expect(collect(task).at(-1)?.meta.maf).toBe(reference(task));
        }
    });

    it("returns one component for identical trees", () => {
        const tree: TreeSpec = { parentMap: { B: "A", C: "A", D: "B" }, ids: ["A", "B", "C", "D"] };
        const task: Task = { first: tree, second: tree };
        expect(reference(task)).toBe(1);
        expect(collect(task).at(-1)?.meta.maf).toBe(1);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(maximumAgreementForest.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(maximumAgreementForest.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(maximumAgreementForest.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(maximumAgreementForest.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(
            JSON.stringify(collect(maximumAgreementForest.defaultInput)),
        );
    });
});
