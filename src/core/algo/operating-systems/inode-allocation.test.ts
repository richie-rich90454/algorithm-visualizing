/**
 * inode-allocation.test.ts - Independent bitmap simulation, allocation
 * properties, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./inode-allocation";
import type { VisualFrame } from "@/types";

type Op = { op: "create"; name: string } | { op: "delete"; inode: number };

interface Case {
    inodes: number;
    operations: Op[];
}

/** Re-simulate the table with a plain array and first-fit search. */
function reference(testCase: Case): { table: string[]; used: number; peak: number } {
    const table: Array<string | null> = Array.from({ length: testCase.inodes }, () => null);
    let used = 0;
    let peak = 0;
    for (const operation of testCase.operations) {
        if (operation.op === "create") {
            const slot = table.indexOf(null);
            if (slot >= 0) {
                table[slot] = operation.name;
                used += 1;
            }
        } else if (
            operation.inode >= 0 &&
            operation.inode < table.length &&
            table[operation.inode] !== null
        ) {
            table[operation.inode] = null;
            used -= 1;
        }
        peak = Math.max(peak, used);
    }
    return { table: table.map((name) => name ?? "-"), used, peak };
}

function checkFrames(frames: VisualFrame[], inodes: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(inodes);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(1);
        expect(frame.meta["cols"]).toBe(inodes);
        const table = frame.meta["table"] as string[];
        expect(table.filter((name) => name !== "-").length).toBe(Number(frame.meta["used"]));
        expect(Number(frame.meta["used"]) + Number(frame.meta["free"])).toBe(inodes);
    });
}

describe("Inode Allocation", () => {
    const cases: Case[] = [
        {
            inodes: 6,
            operations: [
                { op: "create", name: "a.txt" },
                { op: "create", name: "b.txt" },
                { op: "delete", inode: 0 },
                { op: "create", name: "c.txt" },
                { op: "create", name: "d.txt" },
                { op: "create", name: "e.txt" },
                { op: "create", name: "f.txt" },
                { op: "create", name: "g.txt" },
                { op: "create", name: "h.txt" },
            ],
        },
        {
            inodes: 3,
            operations: [
                { op: "create", name: "x" },
                { op: "create", name: "y" },
                { op: "delete", inode: 1 },
                { op: "create", name: "z" },
                { op: "delete", inode: 9 },
            ],
        },
    ];

    it("matches an independent bitmap simulation", () => {
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.inodes);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(testCase);
            expect(final?.["table"]).toEqual(expected.table);
            expect(final?.["used"]).toBe(expected.used);
            expect(final?.["peak"]).toBe(expected.peak);
        }
    });

    it("allocates the lowest free inode on every successful create", () => {
        const frames = [...mod.run(cases[0]!)];
        for (const frame of frames.filter((item) => item.codeLineNumber === 3)) {
            const changed = frame.entities.findIndex((entity) => entity.state === "comparing");
            expect(changed).toBeGreaterThanOrEqual(0);
            const table = frame.meta["table"] as string[];
            expect(table.slice(0, changed).every((name) => name !== "-")).toBe(true);
        }
    });

    it("rejects creates only when the table is full", () => {
        const testCase = cases[0]!;
        const frames = [...mod.run(testCase)];
        const failures = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(failures.length).toBe(1);
        const full = failures[0]?.meta["table"] as string[];
        expect(full.every((name) => name !== "-")).toBe(true);
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...mod.run(cases[0]!)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(cases[1]!)];
        const second = [...mod.run(cases[1]!)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
