import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import chaid from "./chaid-decision-tree";

const VALID_STATES = new Set([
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

function collect(input: unknown): VisualFrame[] {
    return [...chaid.run(input)];
}

function summary(frames: VisualFrame[]): {
    splits: string[];
    parents: number[];
    rows: string[][];
} {
    const last = frames[frames.length - 1];
    return {
        splits: last?.meta.splits as string[],
        parents: last?.meta.nodeParents as number[],
        rows: last?.meta.nodeRows as string[][],
    };
}

describe("CHAID Decision Tree", () => {
    it("splits on the informative attribute of a noiseless table", () => {
        const rows: Array<Record<string, string>> = [];
        for (const x of ["a", "b"]) {
            for (const z of ["p", "q"]) {
                for (let repeat = 0; repeat < 2; repeat += 1) {
                    rows.push({ x, z, y: x === "a" ? "low" : "high" });
                }
            }
        }
        const frames = collect({ target: "y", rows });
        const { splits, parents, rows: nodeRows } = summary(frames);
        expect(splits[0]).toBe("x");

        // Every leaf is pure: its row set has a single target value.
        const hasChild = new Set(parents.filter((p) => p >= 0));
        nodeRows.forEach((set, i) => {
            if (hasChild.has(i)) {
                return;
            }
            const targets = new Set(
                set.map((row) => row.split(",").find((cell) => cell.startsWith("y="))),
            );
            expect(targets.size).toBe(1);
        });
    });

    it("partitions every parent node's rows among its children", () => {
        const frames = collect(chaid.defaultInput);
        const { parents, rows: nodeRows } = summary(frames);
        expect(parents[0]).toBe(-1);
        const childrenOf = new Map<number, number[]>();
        parents.forEach((parent, child) => {
            if (parent >= 0) {
                const bucket = childrenOf.get(parent) ?? [];
                bucket.push(child);
                childrenOf.set(parent, bucket);
            }
        });
        const inputRows = (chaid.defaultInput as { rows: Array<Record<string, string>> }).rows.map(
            (row) =>
                Object.entries(row)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([key, value]) => `${key}=${value}`)
                    .join(","),
        );
        expect([...(nodeRows[0] ?? [])].sort()).toEqual([...inputRows].sort());
        for (const [parent, children] of childrenOf) {
            const union = children.flatMap((child) => nodeRows[child] ?? []).sort();
            expect(union).toEqual([...(nodeRows[parent] ?? [])].sort());
        }
    });

    it("stops immediately when the target is constant", () => {
        const frames = collect({
            target: "y",
            rows: [
                { x: "a", y: "same" },
                { x: "b", y: "same" },
                { x: "a", y: "same" },
                { x: "b", y: "same" },
            ],
        });
        const { splits } = summary(frames);
        expect(splits).toEqual([]);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(chaid.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(chaid.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(chaid.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(chaid.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(chaid.defaultInput))).toBe(
            JSON.stringify(collect(chaid.defaultInput)),
        );
    });
});
