import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import fiducciaMattheyses from "./fiduccia-mattheyses";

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

function cutOf(partition: Record<string, number>, nets: string[][]): number {
    return nets.filter((net) => {
        const sides = new Set(net.map((v) => partition[v] ?? 0));
        return sides.size > 1;
    }).length;
}

function collect(input: unknown): VisualFrame[] {
    return [...fiducciaMattheyses.run(input)];
}

describe("Fiduccia-Mattheyses Bisection", () => {
    it("never increases the cut and keeps the partition balanced", () => {
        const { vertices, nets, partition } = fiducciaMattheyses.defaultInput as {
            vertices: string[];
            nets: string[][];
            partition: Record<string, number>;
        };
        const frames = collect(fiducciaMattheyses.defaultInput);
        const initial = cutOf(partition, nets);
        const last = frames[frames.length - 1];
        const finalCut = last?.meta.cut as number;
        expect(finalCut).toBeLessThanOrEqual(initial);
        expect(finalCut).toBeGreaterThanOrEqual(0);

        const finalPartition: Record<string, number> = {};
        for (const entry of last?.meta.partition as string[]) {
            const [label, side] = entry.split(":");
            finalPartition[label as string] = Number(side);
        }
        expect(cutOf(finalPartition, nets)).toBe(finalCut);
        const sizes = [0, 0];
        for (const v of vertices) {
            sizes[finalPartition[v] ?? 0] = (sizes[finalPartition[v] ?? 0] ?? 0) + 1;
        }
        expect((last?.meta.sizes as number[])[0]).toBe(sizes[0]);
        expect((last?.meta.sizes as number[])[1]).toBe(sizes[1]);
        expect(Math.abs((sizes[0] as number) - (sizes[1] as number))).toBeLessThanOrEqual(
            2 * Math.max(1, Math.round(vertices.length * 0.1)),
        );
    });

    it("computes each initial gain exactly", () => {
        const { vertices, nets, partition } = fiducciaMattheyses.defaultInput as {
            vertices: string[];
            nets: string[][];
            partition: Record<string, number>;
        };
        const frames = collect(fiducciaMattheyses.defaultInput);
        const gainFrame = frames.find((frame) => frame.codeLineNumber === 1);
        const reported = gainFrame?.meta.gains as number[];
        const base = cutOf(partition, nets);
        vertices.forEach((v, i) => {
            const moved = { ...partition, [v]: partition[v] === 0 ? 1 : 0 };
            expect(reported[i]).toBe(base - cutOf(moved, nets));
        });
    });

    it("is never better than the brute-force optimum", () => {
        const { vertices, nets } = fiducciaMattheyses.defaultInput as {
            vertices: string[];
            nets: string[][];
        };
        const n = vertices.length;
        let optimum = Number.POSITIVE_INFINITY;
        for (let mask = 0; mask < 1 << n; mask += 1) {
            const sides = [0, 0];
            for (let i = 0; i < n; i += 1) {
                sides[(mask >> i) & 1] = (sides[(mask >> i) & 1] ?? 0) + 1;
            }
            if (Math.abs((sides[0] as number) - (sides[1] as number)) > 2) {
                continue;
            }
            const partition: Record<string, number> = {};
            vertices.forEach((v, i) => {
                partition[v] = (mask >> i) & 1;
            });
            optimum = Math.min(optimum, cutOf(partition, nets));
        }
        const frames = collect(fiducciaMattheyses.defaultInput);
        expect(frames[frames.length - 1]?.meta.cut as number).toBeGreaterThanOrEqual(optimum);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(fiducciaMattheyses.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(fiducciaMattheyses.pseudocode!.length);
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
        expect(lines.size).toBe(fiducciaMattheyses.pseudocode!.length);
    });

    it("keeps net pins that are not listed in vertices", () => {
        const frames = collect({
            vertices: ["A", "B"],
            nets: [["A", "B", "C"]],
            partition: { A: 0, B: 1, C: 0 },
        });
        const partition = frames[frames.length - 1]?.meta.partition as string[];
        expect(partition.some((entry) => entry.startsWith("C:"))).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const count = collect(fiducciaMattheyses.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(fiducciaMattheyses.defaultInput))).toBe(
            JSON.stringify(collect(fiducciaMattheyses.defaultInput)),
        );
    });
});
