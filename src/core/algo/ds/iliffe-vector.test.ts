/**
 * iliffe-vector.test.ts – Independent sparse-matrix oracle, row-pointer
 * invariants, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./iliffe-vector";
import type { VisualFrame } from "@/types";

type Operation = ["set" | "get" | "delete", number, number?, number?];

interface Task {
    operations: Operation[];
}

const input = mod.defaultInput as Task;
const frames = (task: Task = input): VisualFrame[] => [...mod.run(task)];

function oracle(task: Task): { results: string[]; lengths: string } {
    const rows = new Map<number, Array<number | undefined>>();
    const results: string[] = [];
    let maxPointer = -1;
    for (const op of task.operations) {
        const [kind, i, column, written] = op;
        const j = column ?? 0;
        maxPointer = Math.max(maxPointer, i);
        if (kind === "set") {
            const row = rows.get(i) ?? [];
            while (row.length <= j) {
                row.push(undefined);
            }
            row[j] = written ?? 0;
            rows.set(i, row);
        } else if (kind === "delete") {
            rows.delete(i);
        } else {
            const row = rows.get(i);
            if (!row) {
                results.push("empty");
            } else {
                const cell = row[j];
                results.push(cell === undefined ? "unset" : String(cell));
            }
        }
    }
    const lengths: number[] = [];
    for (let index = 0; index <= maxPointer; index += 1) {
        lengths.push(rows.has(index) ? (rows.get(index) as Array<number | undefined>).length : -1);
    }
    return { results, lengths: lengths.join(",") };
}

describe("Iliffe Vector", () => {
    const list = frames();
    const last = list[list.length - 1] as VisualFrame;

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("matches an independent sparse-matrix oracle", () => {
        const expected = oracle(input);
        const observed = list
            .filter((frame) => frame.meta.result !== undefined)
            .map((frame) => String(frame.meta.result));
        expect(observed).toEqual(expected.results);
        expect(String(last.meta.lengths)).toBe(expected.lengths);
    });

    it("keeps one pointer per touched row and reports deleted rows as empty", () => {
        const afterDelete = frames({
            operations: [
                ["set", 0, 0, 4],
                ["set", 2, 1, 6],
                ["delete", 0, 0, 0],
                ["get", 0, 0],
                ["get", 2, 1],
            ],
        });
        const gets = afterDelete
            .filter((frame) => frame.meta.result !== undefined)
            .map((frame) => String(frame.meta.result));
        expect(gets).toEqual(["empty", "6"]);
        const final = afterDelete[afterDelete.length - 1] as VisualFrame;
        expect(String(final.meta.lengths)).toBe("-1,-1,2");
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(list));
        expect(list.length).toBeGreaterThan(1);
    });
});
