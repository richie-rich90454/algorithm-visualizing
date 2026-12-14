/** Independent line-sum verification, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./magic-hexagon";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

interface Placed {
    row: number;
    col: number;
    value: number;
}

function placedCells(frame: VisualFrame): Placed[] {
    return frame.entities.map((entity) => ({
        row: entity.metadata["row"] as number,
        col: entity.metadata["col"] as number,
        value: entity.value as number,
    }));
}

function lineSums(cells: Placed[]): { label: string; sum: number }[] {
    const groups = new Map<string, Placed[]>();
    for (const cell of cells) {
        for (const [kind, key] of [
            ["row", `${cell.row}`],
            ["col", `${cell.col}`],
            ["diag", `${cell.row + cell.col}`],
        ] as [string, string][]) {
            const id = `${kind}:${key}`;
            groups.set(id, [...(groups.get(id) ?? []), cell]);
        }
    }
    return [...groups.entries()]
        .filter(([, group]) => group.length > 1)
        .map(([label, group]) => ({ label, sum: group.reduce((total, cell) => total + cell.value, 0) }));
}

describe("Magic Hexagon", () => {
    it("produces well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(19);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("fills the hexagon with 1 to 19 and every line sums to 38", () => {
        const final = frames().at(-1) as VisualFrame;
        expect(final.meta["solved"]).toBe(true);
        const cells = placedCells(final);
        expect(cells.length).toBe(19);
        expect([...cells.map((cell) => cell.value)].sort((a, b) => a - b)).toEqual(
            Array.from({ length: 19 }, (_, index) => index + 1),
        );
        const sums = lineSums(cells);
        expect(sums.length).toBe(15);
        sums.forEach((line) => expect(line.sum).toBe(38));
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
