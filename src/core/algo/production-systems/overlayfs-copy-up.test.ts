/** overlayfs-copy-up.test.ts - Independent merge oracle, layer invariants, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { runOverlay } from "./overlayfs-copy-up";
import type { VisualFrame } from "@/types";

/** Independent merge rule written from the overlay semantics, not the module. */
function referenceMerge(
    lower: Record<string, string>,
    upper: Record<string, string>,
): Record<string, string> {
    const all = new Set([...Object.keys(lower), ...Object.keys(upper)]);
    for (const path of [...all]) {
        const parts = path.split("/").filter(Boolean);
        let prefix = "";
        for (const part of parts) {
            prefix += `/${part}`;
            all.add(prefix);
        }
    }
    const merged: Record<string, string> = {};
    for (const path of all) {
        const parts = path.split("/").filter(Boolean);
        let hidden = false;
        let prefix = "";
        for (const part of parts) {
            prefix += `/${part}`;
            if (upper[prefix] === "wh") hidden = true;
            if (
                prefix !== path &&
                upper[prefix] !== undefined &&
                upper[prefix] !== "wh" &&
                upper[prefix] !== "dir"
            )
                hidden = true;
        }
        if (hidden) continue;
        if (upper[path] !== undefined && upper[path] !== "wh") {
            merged[path] = upper[path]!;
        } else if (lower[path] !== undefined) {
            merged[path] = lower[path]!;
        } else if ([...all].some((candidate) => candidate.startsWith(`${path}/`))) {
            merged[path] = "dir";
        }
    }
    return merged;
}

function checkFrames(frames: VisualFrame[], universeSize: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(3 * universeSize);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length);
}

describe("OverlayFS copy-up", () => {
    it("never modifies the lower layer", () => {
        const result = runOverlay({});
        expect(result.lower).toEqual({ "/a/f1": "alpha", "/a/f2": "beta", "/b/f3": "gamma" });
    });

    it("matches the independent merge oracle after the operation sequence", () => {
        const result = runOverlay({});
        expect(referenceMerge(result.lower, result.upper)).toEqual(result.merged);
        expect(result.merged["/a/f1"]).toBe("X");
        expect(result.merged["/a/f2"]).toBeUndefined();
        expect(result.merged["/b/f3"]).toBeUndefined();
        expect(result.merged["/b/f4"]).toBe("gamma");
        expect(result.merged["/b/sub"]).toBe("dir");
        expect(result.copyUps).toBe(2);
        expect(result.whiteouts).toBe(2);
    });

    it("hides a deleted lower file behind a whiteout while keeping the original", () => {
        const result = runOverlay({
            steps: [
                { op: "delete", path: "/a/f1" },
                { op: "lookup", path: "/a/f1" },
            ],
        });
        expect(result.lower["/a/f1"]).toBe("alpha");
        expect(result.upper["/a/f1"]).toBe("wh");
        expect(result.merged["/a/f1"]).toBeUndefined();
        expect(referenceMerge(result.lower, result.upper)).toEqual(result.merged);
    });

    it("is deterministic and emits well-formed frames covering every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, (first[0]!.meta["universe"] as string[]).length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]!.meta["done"]).toBe(true);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
