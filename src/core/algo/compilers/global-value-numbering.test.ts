/**
 * global-value-numbering.test.ts - Independent partition-refinement oracle and
 * concrete interpretation before and after replacement, plus frame checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./global-value-numbering";
import type { VisualFrame } from "@/types";

interface Instr {
    def: string;
    op: string;
    args: string[];
}
interface Block {
    succ: number[];
    instrs: Instr[];
}

const input = mod.defaultInput as { blocks: Block[] };
const COMMUTATIVE = new Set(["+", "*", "==", "!=", "min", "max"]);

interface Occurrence {
    key: string;
    def: string;
    op: string;
    args: string[];
}

const occurrences: Occurrence[] = [];
input.blocks.forEach((block, b) =>
    block.instrs.forEach((ins, i) => occurrences.push({ key: `${b}:${i}`, def: ins.def, op: ins.op, args: ins.args })),
);
const defOf = new Map(occurrences.map((o) => [o.def, o] as const));

/** Congruence closure by naive partition refinement - independent of dominance. */
function partition(): Map<string, number> {
    let classIndex = new Map<string, number>();
    for (const o of occurrences) {
        classIndex.set(o.key, 0);
    }
    // start with classes keyed by op
    let signature = new Map<string, string>();
    for (const o of occurrences) {
        signature.set(o.key, o.op);
    }
    for (let round = 0; round < occurrences.length + 2; round += 1) {
        const groupOf = new Map<string, number>();
        const groups = new Map<string, number>();
        for (const o of occurrences) {
            const argClasses = o.args
                .map((a) => {
                    const origin = defOf.get(a);
                    return origin ? signature.get(origin.key) ?? a : `param:${a}`;
                })
                .sort();
            const key = `${o.op}(${argClasses.join(",")})`;
            if (!groups.has(key)) groups.set(key, groups.size);
            groupOf.set(o.key, groups.get(key) as number);
        }
        const next = new Map([...groupOf].map(([k, v]) => [k, String(v)] as const));
        const stable = occurrences.every((o) => next.get(o.key) === signature.get(o.key));
        signature = next;
        classIndex = groupOf;
        if (stable) break;
    }
    return classIndex;
}

function evaluate(useReplacements: boolean, seeds: Map<string, number>): Map<string, number> {
    const env = new Map(seeds);
    const replacements = new Map(
        (drain().at(-1)?.meta["replacements"] as string[]).map((entry) => {
            const [def, leader] = entry.split("->");
            return [def as string, leader as string] as const;
        }),
    );
    for (const block of input.blocks) {
        for (const ins of block.instrs) {
            if (useReplacements && replacements.has(ins.def)) {
                env.set(ins.def, env.get(replacements.get(ins.def) as string) ?? 0);
                continue;
            }
            const args = ins.args.map((a) => env.get(a) ?? 0);
            let value = args[0] ?? 0;
            if (ins.op === "+") value = args.reduce((s, v) => s + v, 0);
            else if (ins.op === "*") value = args.reduce((s, v) => s * v, 1);
            else if (ins.op === "-") value = (args[0] ?? 0) - (args[1] ?? 0);
            else if (ins.op === "==") value = args.every((v) => v === args[0]) ? 1 : 0;
            env.set(ins.def, value);
        }
    }
    return env;
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("Global value numbering", () => {
    it("only replaces expressions in the same equivalence class", () => {
        const classes = partition();
        const replacements = drain().at(-1)?.meta["replacements"] as string[];
        expect(replacements.length).toBeGreaterThan(0);
        for (const entry of replacements) {
            const [def, leader] = entry.split("->") as [string, string];
            const defClass = classes.get(defOf.get(def)?.key ?? "");
            const leaderOrigin = defOf.get(leader);
            const leaderClass = leaderOrigin ? classes.get(leaderOrigin.key) : undefined;
            expect(defClass).toBe(leaderClass);
        }
    });

    it("preserves concrete results across random inputs", () => {
        let seed = 12345;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return (seed % 17) - 8;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const seeds = new Map([
                ["x", next()],
                ["y", next()],
            ]);
            const before = evaluate(false, seeds);
            const after = evaluate(true, seeds);
            for (const name of before.keys()) {
                expect(after.get(name)).toBe(before.get(name));
            }
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        const instructionCount = occurrences.length;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(instructionCount);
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
