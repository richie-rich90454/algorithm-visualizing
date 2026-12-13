/**
 * fat-file-allocation.test.ts - Independent allocator model, chain integrity,
 * ownership partition, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./fat-file-allocation";
import type { VisualFrame } from "@/types";

const FREE = -1;
const END = -2;

interface Operation {
    kind: "create" | "delete";
    name: string;
    size: number;
}

interface Input {
    blocks: number;
    operations: string[];
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function parse(operations: string[]): Operation[] {
    return operations.map((entry) => {
        const [head = "", name = "", size = "0"] = entry.split(":");
        return head === "create"
            ? { kind: "create", name, size: Number(size) }
            : { kind: "delete", name, size: 0 };
    });
}

/** Independent model: a free bitmap plus a map from file to its cluster list. */
function oracle({ blocks, operations }: Input): { used: Record<string, number[]>; free: number } {
    const free = new Array<boolean>(blocks).fill(true);
    const used = new Map<string, number[]>();
    for (const operation of parse(operations)) {
        if (operation.kind === "create") {
            if (free.filter(Boolean).length < operation.size) continue;
            const chain: number[] = [];
            for (let k = 0; k < operation.size; k += 1) {
                const cluster = free.indexOf(true);
                free[cluster] = false;
                chain.push(cluster);
            }
            used.set(operation.name, chain);
        } else {
            const chain = used.get(operation.name);
            if (!chain) continue;
            for (const cluster of chain) free[cluster] = true;
            used.delete(operation.name);
        }
    }
    return { used: Object.fromEntries(used), free: free.filter(Boolean).length };
}

describe("File Allocation Table", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent allocator model", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["chains"]).toEqual(expected.used);
        expect(last.meta["free"]).toBe(expected.free);
    });

    it("keeps every chain acyclic and terminated by end-of-chain", () => {
        const last = collect().at(-1)!;
        const fat = last.meta["fat"] as number[];
        const chains = last.meta["chains"] as Record<string, number[]>;
        const claimed = new Set<number>();
        for (const chain of Object.values(chains)) {
            expect(new Set(chain).size).toBe(chain.length);
            for (const cluster of chain) {
                expect(claimed.has(cluster)).toBe(false);
                claimed.add(cluster);
            }
            expect(fat[chain[chain.length - 1]!]).toBe(END);
            for (let i = 0; i + 1 < chain.length; i += 1) {
                expect(fat[chain[i]!]).toBe(chain[i + 1]);
            }
        }
        for (let cluster = 0; cluster < fat.length; cluster += 1) {
            if (!claimed.has(cluster)) expect(fat[cluster]).toBe(FREE);
        }
    });

    it("reuses freed clusters for later files", () => {
        const chains = collect().at(-1)!.meta["chains"] as Record<string, number[]>;
        expect(chains["C"]).toEqual([0, 1, 2, 5]);
        expect(chains["A"]).toBeUndefined();
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const expectedEntities = input.blocks * 2 + input.operations.length;
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(expectedEntities);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
