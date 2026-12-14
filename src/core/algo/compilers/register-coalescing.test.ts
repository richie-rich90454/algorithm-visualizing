/**
 * register-coalescing.test.ts - Independent liveness and interference oracle,
 * the independent-set invariant of every coalesced group, the safety of each
 * recorded merge, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./register-coalescing";
import type { VisualFrame } from "@/types";

interface Input {
    registers: number;
    instructions: string[];
}

const input = mod.defaultInput as Input;
const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_]*/g;

interface Parsed {
    def: string | null;
    uses: string[];
    move: string | null;
}

function parse(text: string): Parsed {
    const trimmed = text.trim();
    if (trimmed.startsWith("return")) {
        return { def: null, uses: trimmed.slice(6).match(IDENTIFIER) ?? [], move: null };
    }
    const [left = "", right = ""] = trimmed.split("=");
    const uses = right.match(IDENTIFIER) ?? [];
    const move = uses.length === 1 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(right.trim()) ? uses[0] : null;
    return { def: left.trim() || null, uses, move };
}

function pairKey(a: string, b: string): string {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** Independent backward liveness and interference construction. */
function oracleInterference(instructions: string[]): Set<string> {
    const parsed = instructions.map(parse);
    const live = new Set<string>();
    const edges = new Set<string>();
    for (let index = parsed.length - 1; index >= 0; index -= 1) {
        const ins = parsed[index] as Parsed;
        if (ins.def) {
            for (const name of live) {
                if (name !== ins.def && name !== ins.move) edges.add(pairKey(ins.def, name));
            }
            live.delete(ins.def);
        }
        for (const use of ins.uses) live.add(use);
    }
    return edges;
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

describe("Register Coalescing", () => {
    const edges = oracleInterference(input.instructions);

    it("never puts two interfering variables in one group", () => {
        const last = collect().at(-1)!;
        const groups = (last.meta["groups"] as string[]).map((group) => group.split("|"));
        expect(groups.length).toBeGreaterThan(0);
        for (const group of groups) {
            for (let i = 0; i < group.length; i += 1) {
                for (let j = i + 1; j < group.length; j += 1) {
                    expect(edges.has(pairKey(group[i] as string, group[j] as string))).toBe(false);
                }
            }
        }
    });

    it("only merges pairs that did not interfere", () => {
        const last = collect().at(-1)!;
        const merged = last.meta["merged"] as string[];
        expect(merged.length).toBeGreaterThan(0);
        for (const entry of merged) {
            const [a, b] = entry.split("<-") as [string, string];
            expect(edges.has(pairKey(a, b))).toBe(false);
        }
    });

    it("recomputes interference from liveness", () => {
        const last = collect().at(-1)!;
        const groups = (last.meta["groups"] as string[]).map((group) => group.split("|"));
        const groupOf = new Map<string, string>();
        for (const group of groups) {
            const label = group.join("|");
            for (const member of group) groupOf.set(member, label);
        }
        const observed = new Set(
            (last.meta["interference"] as string[]).map((edge) => {
                const [a, b] = edge.split("-") as [string, string];
                return pairKey(groupOf.get(a) as string, groupOf.get(b) as string);
            }),
        );
        for (const edge of edges) {
            const [a, b] = edge.split("-") as [string, string];
            const groupA = groupOf.get(a) as string;
            const groupB = groupOf.get(b) as string;
            if (groupA === groupB) continue;
            expect(observed.has(pairKey(groupA, groupB)), edge).toBe(true);
        }
    });

    it("emits well-formed graph frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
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
