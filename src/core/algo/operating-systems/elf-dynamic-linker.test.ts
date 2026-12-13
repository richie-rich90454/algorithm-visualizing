/**
 * elf-dynamic-linker.test.ts - Independent scope-search oracle, relocation
 * arithmetic, lazy-binding count, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./elf-dynamic-linker";
import type { VisualFrame } from "@/types";

type SymbolKind = "defined" | "weak" | "undefined";

interface Task {
    executable: { name: string; symbols: Array<{ name: string; kind: SymbolKind; value: number }> };
    libraries: Array<{ name: string; symbols: Array<{ name: string; kind: SymbolKind; value: number }> }>;
    relocations: Array<{ symbol: string; kind: "GLOB_DAT" | "JUMP_SLOT" | "PC32"; addend: number; offset: number }>;
    calls: string[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function parseHex(text: string): number {
    const negative = text.startsWith("-");
    const value = Number.parseInt(negative ? text.slice(1) : text, 16);
    return negative ? -value : value;
}

/** Independent oracle: walk the scope keeping the first strong, else first weak. */
function oracleResolve(task: Task): Map<string, { owner: string; address: number; weak: boolean }> {
    const scope = [task.executable, ...task.libraries];
    const result = new Map<string, { owner: string; address: number; weak: boolean }>();
    for (const relocation of task.relocations) {
        let strong: { owner: string; address: number; weak: boolean } | null = null;
        let weak: { owner: string; address: number; weak: boolean } | null = null;
        for (const object of scope) {
            for (const symbol of object.symbols) {
                if (symbol.name !== relocation.symbol) continue;
                if (symbol.kind === "defined" && strong === null) {
                    strong = { owner: object.name, address: symbol.value, weak: false };
                } else if (symbol.kind === "weak" && weak === null) {
                    weak = { owner: object.name, address: symbol.value, weak: true };
                }
            }
            if (strong !== null) break;
        }
        const winner = strong ?? weak;
        if (winner) result.set(relocation.symbol, winner);
    }
    return result;
}

function checkFrames(frames: VisualFrame[], task: Task): void {
    expect(frames.length).toBeGreaterThan(2);
    const expectedEntities = task.relocations.length + 1 + task.libraries.length;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(expectedEntities);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("ELF Dynamic Symbol Resolution", () => {
    const task = mod.defaultInput as Task;

    it("binds each symbol to the first strong definition in scope", () => {
        const final = collect(task).at(-1)!;
        const oracle = oracleResolve(task);
        const reported = new Map(
            (final.meta["resolved"] as string[]).map((entry) => {
                const match = /^(.+)=(.+):(-?0x[0-9a-f]+)(\(weak\))?$/.exec(entry);
                expect(match).not.toBeNull();
                return [
                    match![1] as string,
                    { owner: match![2] as string, address: parseHex(match![3] as string), weak: Boolean(match![4]) },
                ] as const;
            }),
        );
        for (const [symbol, expected] of oracle) {
            expect(reported.get(symbol)).toEqual(expected);
        }
        expect(reported.get("puts")?.owner).toBe("libc.so");
        expect(reported.get("sqrt")?.owner).toBe("libm.so");
        expect(reported.get("helper")?.weak).toBe(true);
    });

    it("computes absolute and PC-relative relocation values", () => {
        const final = collect(task).at(-1)!;
        const oracle = oracleResolve(task);
        for (const relocation of task.relocations) {
            const binding = oracle.get(relocation.symbol)!;
            const expected =
                relocation.kind === "PC32"
                    ? binding.address + relocation.addend - (relocation.offset + 4)
                    : binding.address + relocation.addend;
            const entry = (final.meta["slots"] as string[]).find((slot) => slot.startsWith(`${relocation.symbol}@`))!;
            const value = parseHex(entry.split("=")[1] as string);
            expect(value).toBe(expected);
        }
    });

    it("patches a lazy JUMP_SLOT exactly once across repeated calls", () => {
        const final = collect(task).at(-1)!;
        expect(task.calls.filter((call) => call === "puts")).toHaveLength(2);
        expect(final.meta["patches"]).toBe(1);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(task);
        checkFrames(frames, task);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(task))).toBe(JSON.stringify(collect(task)));
        const generator = mod.run(task);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
