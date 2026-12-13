/** Regex-based move/tag oracle, frame shape, coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./pgn-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Count SAN moves independently by stripping the non-move constructs. */
function oracleMoves(pgn: string): number {
    const text = pgn
        .replace(/\[[^\]]*\]/g, " ")
        .replace(/\{[^}]*\}/g, " ")
        .replace(/;[^\n]*/g, " ")
        .replace(/[()]/g, " ");
    return text
        .split(/\s+/)
        .filter(Boolean)
        .filter((token) => !/^\d+\.+$/.test(token) && !/^\$\d+$/.test(token) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token))
        .length;
}

function oracleTags(pgn: string): number {
    return [...pgn.matchAll(/\[(\w+)\s+"([^"]*)"\]/g)].length;
}

function metaOf(pgn: string): Record<string, unknown> {
    const frames = [...mod.run({ pgn })];
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

describe("Chess PGN Parsing", () => {
    it("matches the move and tag counts of the oracle", () => {
        const cases = [
            '[Event "Demo"]\n[White "Alice"]\n[Black "Bob"]\n\n1. e4 {King pawn} e5 2. Nf3 Nc6 $1 3. Bb5 a6 (3... d6) 1/2-1/2',
            "1. e4 e5 1-0",
            "e4 e5 Nf3",
            "",
            '[Event "X"] 1. c4 c5 0-1',
        ];
        for (const pgn of cases) {
            const meta = metaOf(pgn);
            expect(meta["moves"], pgn).toBe(oracleMoves(pgn));
            expect(meta["tags"], pgn).toBe(oracleTags(pgn));
        }
    });

    it("tracks the variation depth", () => {
        expect(metaOf("1. e4 (1. d4 d5) e5")).toMatchObject({ variationDepth: 0 });
    });

    it("does not throw on malformed input", () => {
        expect(() => [...mod.run({ pgn: "1. d4 {unterminated comment" })]).not.toThrow();
        expect(() => [...mod.run({ pgn: '[Event "open' })]).not.toThrow();
        expect(() => [...mod.run({ pgn: ")))" })]).not.toThrow();
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
