/**
 * vfs-path-resolution.test.ts - Independent queue-based resolver oracle,
 * symlink and dot-dot edge cases, cycle bound, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./vfs-path-resolution";
import type { VisualFrame } from "@/types";

interface Input {
    cwd: string;
    path: string;
    entries: Record<string, string>;
    symlinks: Record<string, string>;
    maxLinks: number;
}

const input = mod.defaultInput as Input;

function framesOf(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function parent(path: string): string {
    if (path === "/") return "/";
    const cut = path.lastIndexOf("/");
    return cut <= 0 ? "/" : path.slice(0, cut);
}

function join(directory: string, name: string): string {
    return directory === "/" ? `/${name}` : `${directory}/${name}`;
}

/** Independent resolver that skips empty components inside the loop. */
function oracle(task: Input): { resolved: string | null; entry: string } {
    const absolute = task.path.startsWith("/");
    let current = absolute ? "/" : task.cwd;
    let queue = task.path.split("/");
    let links = 0;
    while (queue.length > 0) {
        const component = queue.shift() as string;
        if (component === "" || component === ".") continue;
        if (component === "..") {
            current = parent(current);
            continue;
        }
        const next = join(current, component);
        const target = task.symlinks[next];
        if (target !== undefined) {
            links += 1;
            if (links > task.maxLinks) return { resolved: null, entry: "error" };
            const parts = target.split("/").filter((part) => part.length > 0);
            if (target.startsWith("/")) current = "/";
            queue = [...parts, ...queue];
            continue;
        }
        current = next;
    }
    return { resolved: current, entry: task.entries[current] ?? "missing" };
}

describe("VFS path resolution", () => {
    it("matches the independent resolver oracle", () => {
        const expected = oracle(input);
        const last = framesOf().at(-1)!;
        expect(last.meta["resolved"]).toBe(expected.resolved);
        expect(last.meta["entry"]).toBe(expected.entry);
        expect(last.meta["entry"]).toBe("file");
    });

    it("resolves a relative path against the working directory", () => {
        const last = framesOf({ ...input, path: "docs/report.txt" }).at(-1)!;
        expect(last.meta["resolved"]).toBe("/home/user/docs/report.txt");
    });

    it("clamps dot-dot at the root", () => {
        const last = framesOf({ ...input, path: "/../../home" }).at(-1)!;
        expect(last.meta["resolved"]).toBe("/home");
    });

    it("resolves a relative symlink target against the link's directory", () => {
        const task: Input = {
            ...input,
            path: "/home/user/shortcut/report.txt",
            symlinks: { "/home/user/shortcut": "docs" },
        };
        expect(framesOf(task).at(-1)?.meta["resolved"]).toBe("/home/user/docs/report.txt");
    });

    it("stops with an error when the symlink bound is exceeded", () => {
        const task: Input = {
            ...input,
            path: "/a",
            symlinks: { "/a": "/b", "/b": "/a" },
            maxLinks: 4,
        };
        const last = framesOf(task).at(-1)!;
        expect(last.meta["error"]).toBe(true);
        expect(last.meta["resolved"]).toBeNull();
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(15);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_unused, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
