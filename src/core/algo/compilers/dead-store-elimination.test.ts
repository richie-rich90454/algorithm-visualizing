/**
 * dead-store-elimination.test.ts - Path-search oracle straight from the
 * definition, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./dead-store-elimination";
import type { VisualFrame } from "@/types";

interface Stmt {
    kind: "store" | "use";
    name: string;
    value?: number;
}
interface Block {
    succ: number[];
    stmts: Stmt[];
}

const input = mod.defaultInput as { blocks: Block[] };
const blocks = input.blocks;

type ScanResult = "read" | "killed" | "fall";

function scan(stmts: Stmt[], variable: string): ScanResult {
    for (const stmt of stmts) {
        if (stmt.name !== variable) continue;
        if (stmt.kind === "use") return "read";
        return "killed";
    }
    return "fall";
}

/** A store is live iff some path reads the variable before overwriting it. */
function isLive(block: number, index: number, variable: string): boolean {
    const rest = (blocks[block]?.stmts ?? []).slice(index + 1);
    const first = scan(rest, variable);
    if (first === "read") return true;
    if (first === "killed") return false;
    const stack = [...(blocks[block]?.succ ?? [])];
    const seen = new Set<number>();
    while (stack.length > 0) {
        const b = stack.pop() as number;
        if (seen.has(b)) continue;
        seen.add(b);
        const result = scan(blocks[b]?.stmts ?? [], variable);
        if (result === "read") return true;
        if (result === "killed") continue;
        stack.push(...(blocks[b]?.succ ?? []));
    }
    return false;
}

function expectedDead(): string[] {
    const dead: string[] = [];
    blocks.forEach((block, b) =>
        block.stmts.forEach((stmt, i) => {
            if (stmt.kind === "store" && !isLive(b, i, stmt.name)) dead.push(`${b}:${i}`);
        }),
    );
    return dead.sort();
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("Dead store elimination", () => {
    it("deletes exactly the stores with no read on any path", () => {
        const final = drain().at(-1);
        expect(final?.meta["deadStores"]).toEqual(expectedDead());
        expect(expectedDead()).toEqual(["1:1", "1:2", "2:0", "3:2"]);
    });

    it("keeps a store that is read before being overwritten", () => {
        const dead = new Set((drain().at(-1)?.meta["deadStores"] as string[]) ?? []);
        expect(dead.has("0:0")).toBe(false);
        expect(dead.has("3:0")).toBe(false);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        const total = blocks.reduce((sum, b) => sum + b.stmts.length, 0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(total);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
