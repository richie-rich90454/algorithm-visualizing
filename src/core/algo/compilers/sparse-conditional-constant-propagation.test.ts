/**
 * sparse-conditional-constant-propagation.test.ts - Independent naive fixpoint
 * oracle, lattice properties, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./sparse-conditional-constant-propagation";
import type { VisualFrame } from "@/types";

type Lattice = number | null | undefined;

interface Instr {
    op: string;
    def?: string;
    value?: number;
    left?: string;
    right?: number;
    src?: string;
    args?: string[];
    cond?: string;
    cmp?: "<" | ">" | "==";
    other?: number;
}

interface Block {
    succ: number[];
    instrs: Instr[];
}

const input = mod.defaultInput as { blocks: Block[] };
const blocks = input.blocks;
const n = blocks.length;
const preds = blocks.map(() => [] as number[]);
blocks.forEach((block, b) => block.succ.forEach((s) => preds[s]?.push(b)));

function meet(a: Lattice, b: Lattice): Lattice {
    if (a === undefined) return b;
    if (b === undefined) return a;
    if (a === null || b === null) return null;
    return a === b ? a : null;
}

/** Naive round-robin fixpoint: no worklist, no sparsity, just repeat until stable. */
function reference(): { values: Map<string, Lattice>; edges: Set<string>; reachable: Set<number> } {
    const values = new Map<string, Lattice>();
    const edges = new Set<string>();
    const reachable = new Set<number>([0]);
    let changed = true;
    while (changed) {
        changed = false;
        for (let b = 0; b < n; b += 1) {
            if (!reachable.has(b)) continue;
            for (const ins of blocks[b]?.instrs ?? []) {
                let next: Lattice;
                if (ins.op === "const") next = ins.value ?? 0;
                else if (ins.op === "param") next = null;
                else if (ins.op === "copy") next = values.get(ins.src ?? "");
                else if (ins.op === "add") {
                    const l = values.get(ins.left ?? "");
                    next = l === undefined ? undefined : l === null ? null : l + (ins.right ?? 0);
                } else if (ins.op === "phi") {
                    next = undefined;
                    (preds[b] ?? []).forEach((p, i) => {
                        if (edges.has(`${p}->${b}`)) next = meet(next, values.get((ins.args ?? [])[i] ?? ""));
                    });
                } else next = undefined;
                if (ins.def !== undefined && next !== undefined && values.get(ins.def) !== next) {
                    values.set(ins.def, next);
                    changed = true;
                }
                if (ins.op === "br") {
                    const cond = values.get(ins.cond ?? "");
                    if (cond === undefined) continue;
                    const [t, f] = blocks[b]?.succ ?? [];
                    const targets = cond === null ? [t, f] : [((ins.cmp === ">" ? cond > (ins.other ?? 0) : ins.cmp === "==" ? cond === (ins.other ?? 0) : cond < (ins.other ?? 0)) ? t : f)];
                    for (const target of targets) {
                        if (target === undefined) continue;
                        const key = `${b}->${target}`;
                        if (!edges.has(key)) {
                            edges.add(key);
                            reachable.add(target);
                            changed = true;
                        }
                    }
                } else if (ins.op === "jump") {
                    const target = blocks[b]?.succ[0];
                    if (target !== undefined && !edges.has(`${b}->${target}`)) {
                        edges.add(`${b}->${target}`);
                        reachable.add(target);
                        changed = true;
                    }
                }
            }
        }
    }
    return { values, edges, reachable };
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("Sparse conditional constant propagation", () => {
    it("matches an independent naive fixpoint on every variable", () => {
        const oracle = reference();
        const final = drain().at(-1);
        const values = new Map(
            (final?.meta["values"] as string[]).map((entry) => {
                const [name, raw] = entry.split("=");
                const value: Lattice = raw === "undef" ? undefined : raw === "over" ? null : Number(raw);
                return [name as string, value] as const;
            }),
        );
        for (const [name, value] of oracle.values) {
            expect(values.get(name)).toBe(value);
        }
        expect((final?.meta["reachable"] as number[])).toEqual([...oracle.reachable].sort((a, b) => a - b));
        expect((final?.meta["liveEdges"] as string[])).toEqual([...oracle.edges].sort());
    });

    it("keeps the dead branch out and keeps true constants", () => {
        const final = drain().at(-1);
        expect(final?.meta["reachable"]).toEqual([0, 1, 3, 4, 5]);
        expect(final?.meta["constants"]).toEqual(["q=2", "x=1"]);
        const values = final?.meta["values"] as string[];
        expect(values).toContain("w=over");
        expect(values).toContain("y=over");
        expect(values.some((entry) => entry.startsWith("u="))).toBe(false);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(n);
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
