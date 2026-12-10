/**
 * uri-parsing.ts - URI Parsing and Reference Resolution.
 *
 * RFC 3986 splits a URI into five components: scheme, authority (userinfo,
 * host, port), path, query, and fragment. A reference resolves against a base
 * URI by inheriting the components it does not define, merging paths, and
 * removing "." and ".." segments. The same grammar powers browsers, HTTP
 * clients, and link checkers.
 *
 *   Time:  O(n) for n characters
 *   Space: O(n) for the component strings
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Parts {
    scheme?: string;
    authority?: string;
    path: string;
    query?: string;
    fragment?: string;
}

/** RFC 3986 appendix B, the standard decomposition expression. */
const URI_PARTS = /^(([^:/?#]+):)?(\/\/([^/?#]*))?([^?#]*)(\?([^#]*))?(#(.*))?$/;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*$/;

function parseUri(text: string): Parts {
    const match = URI_PARTS.exec(text);
    if (match === null) return { path: text };
    const rawScheme = match[2];
    if (rawScheme !== undefined && !SCHEME.test(rawScheme)) return { path: text };
    const query = match[6] !== undefined ? (match[7] ?? "") : undefined;
    const fragment = match[8] !== undefined ? (match[9] ?? "") : undefined;
    return {
        scheme: rawScheme,
        authority: match[4],
        path: match[5] ?? "",
        query,
        fragment,
    };
}

function splitAuthority(authority: string): { userinfo?: string; host: string; port?: string } {
    let rest = authority;
    let userinfo: string | undefined;
    const at = rest.lastIndexOf("@");
    if (at >= 0) {
        userinfo = rest.slice(0, at);
        rest = rest.slice(at + 1);
    }
    let host = rest;
    let port: string | undefined;
    if (rest.startsWith("[")) {
        const close = rest.indexOf("]");
        if (close >= 0) {
            host = rest.slice(0, close + 1);
            if (rest[close + 1] === ":") port = rest.slice(close + 2);
        }
    } else {
        const colon = rest.lastIndexOf(":");
        if (colon >= 0 && /^[0-9]*$/.test(rest.slice(colon + 1))) {
            host = rest.slice(0, colon);
            port = rest.slice(colon + 1);
        }
    }
    return { userinfo, host, port };
}

function compose(parts: Parts): string {
    let out = parts.scheme !== undefined ? `${parts.scheme}:` : "";
    if (parts.authority !== undefined) out += `//${parts.authority}`;
    out += parts.path;
    if (parts.query !== undefined) out += `?${parts.query}`;
    if (parts.fragment !== undefined) out += `#${parts.fragment}`;
    return out;
}

function mergePaths(base: Parts, refPath: string): string {
    if (base.authority !== undefined && base.path === "") return `/${refPath}`;
    const slash = base.path.lastIndexOf("/");
    return slash >= 0 ? base.path.slice(0, slash + 1) + refPath : refPath;
}

/** RFC 3986 section 5.2.4. */
function removeDots(path: string): string {
    let input = path;
    let output = "";
    while (input.length > 0) {
        if (input.startsWith("../")) {
            input = input.slice(3);
        } else if (input.startsWith("./")) {
            input = input.slice(2);
        } else if (input.startsWith("/./")) {
            input = `/${input.slice(3)}`;
        } else if (input === "/.") {
            input = "/";
        } else if (input.startsWith("/../")) {
            input = `/${input.slice(4)}`;
            output = output.replace(/\/?[^/]*$/, "");
        } else if (input === "/..") {
            input = "/";
            output = output.replace(/\/?[^/]*$/, "");
        } else if (input === "." || input === "..") {
            input = "";
        } else {
            const segment = /^\/?[^/]*/.exec(input)?.[0] ?? input;
            output += segment;
            input = input.slice(segment.length);
        }
    }
    return output;
}

function resolveUri(baseText: string, refText: string): Parts {
    const base = parseUri(baseText);
    const ref = parseUri(refText);
    const target: Parts = { path: "" };
    if (ref.scheme !== undefined) {
        target.scheme = ref.scheme;
        target.authority = ref.authority;
        target.path = removeDots(ref.path);
        target.query = ref.query;
    } else {
        if (ref.authority !== undefined) {
            target.authority = ref.authority;
            target.path = removeDots(ref.path);
            target.query = ref.query;
        } else {
            if (ref.path === "") {
                target.path = base.path;
                target.query = ref.query !== undefined ? ref.query : base.query;
            } else {
                target.path = ref.path.startsWith("/")
                    ? removeDots(ref.path)
                    : removeDots(mergePaths(base, ref.path));
                target.query = ref.query;
            }
            target.authority = base.authority;
        }
        target.scheme = base.scheme;
    }
    target.fragment = ref.fragment;
    return target;
}

function makeText(text: string, start = 0, end = 0): VisualEntity[] {
    return makeCharacters(text).map((entity) => {
        const index = Number(entity.metadata["index"]);
        let state: EntityState = "idle";
        if (index >= start && index < end) state = "comparing";
        else if (index < start) state = "sorted";
        return { ...entity, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { base?: string; ref?: string } | null) ?? {};
    const baseText = typeof task.base === "string" ? task.base : "http://a/b/c/d;p?q";
    const refText = typeof task.ref === "string" ? task.ref : "../g";

    let step = 0;
    const frame = (
        text: string,
        start: number,
        end: number,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, start, end),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta,
    });

    const base = parseUri(baseText);
    const ref = parseUri(refText);
    const target = resolveUri(baseText, refText);
    const resolved = compose(target);

    const baseHash = baseText.indexOf("#");
    yield frame(
        baseText,
        baseHash < 0 ? 0 : baseHash,
        baseHash < 0 ? 0 : baseText.length,
        baseHash < 0 ? "No '#' in the base, so the fragment is undefined." : "Split off the fragment.",
        0,
        { fragment: base.fragment ?? null },
    );
    step += 1;

    const baseQuery = baseText.indexOf("?");
    yield frame(
        baseText,
        baseQuery < 0 ? 0 : baseQuery,
        baseQuery < 0 ? 0 : baseText.length,
        baseQuery < 0 ? "No '?' in the base, so the query is undefined." : `Split off the query "${base.query}".`,
        1,
        { query: base.query ?? null },
    );
    step += 1;

    const schemeMatch = /^[A-Za-z][A-Za-z0-9+.-]*:/.exec(baseText);
    yield frame(
        baseText,
        0,
        schemeMatch?.[0].length ?? 0,
        base.scheme === undefined ? "No scheme in the base." : `Consume the scheme "${base.scheme}:".`,
        2,
        { scheme: base.scheme ?? null },
    );
    step += 1;

    const slashes = baseText.indexOf("//");
    const authorityEnd = slashes < 0 ? -1 : baseText.slice(slashes + 2).search(/[/?#]/);
    const authorityStop = slashes < 0 ? 0 : authorityEnd < 0 ? baseText.length : slashes + 2 + authorityEnd;
    const authority = base.authority !== undefined ? splitAuthority(base.authority) : undefined;
    yield frame(
        baseText,
        slashes < 0 ? 0 : slashes,
        authorityStop,
        authority === undefined
            ? "No authority in the base."
            : `Parse authority: host "${authority.host}"${
                  authority.port !== undefined ? `, port "${authority.port}"` : ""
              }${authority.userinfo !== undefined ? `, userinfo "${authority.userinfo}"` : ""}.`,
        3,
        {
            host: authority?.host ?? null,
            port: authority?.port ?? null,
            userinfo: authority?.userinfo ?? null,
        },
    );
    step += 1;

    const pathStart = slashes < 0 ? (schemeMatch?.[0].length ?? 0) : authorityStop;
    const pathEnd = baseText.search(/[?#]/) < 0 ? baseText.length : baseText.search(/[?#]/);
    yield frame(
        baseText,
        pathStart,
        pathEnd,
        `The remainder is the path "${base.path}".`,
        4,
        { path: base.path },
    );
    step += 1;

    yield frame(
        refText,
        0,
        refText.length,
        `Resolve the reference "${refText}" against the base components.`,
        5,
        { basePath: base.path, refPath: ref.path },
    );
    step += 1;

    yield frame(
        refText,
        0,
        ref.scheme === undefined ? 0 : ref.scheme.length + 1,
        ref.scheme === undefined
            ? `The reference has no scheme, so inherit "${base.scheme ?? ""}".`
            : `The reference defines the scheme "${ref.scheme}", so use it entirely.`,
        6,
        { scheme: ref.scheme ?? base.scheme ?? null },
    );
    step += 1;

    const merged = ref.authority !== undefined ? ref.path : mergePaths(base, ref.path);
    yield frame(
        refText,
        0,
        refText.length,
        ref.authority !== undefined
            ? `The reference has an authority "${ref.authority}", so its path is used as is.`
            : `No authority in the reference: merge base path "${base.path}" with "${ref.path}".`,
        7,
        { merged, authority: ref.authority ?? base.authority ?? null },
    );
    step += 1;

    const cleaned = removeDots(merged);
    yield frame(
        refText,
        0,
        refText.length,
        `Remove dot segments: "${merged}" becomes "${cleaned}".`,
        8,
        { before: merged, after: cleaned },
    );
    step += 1;

    yield frame(
        refText,
        0,
        refText.length,
        ref.path === ""
            ? `The reference path is empty, so keep the query ${ref.query !== undefined ? `"${ref.query}"` : "from the reference or base"}.`
            : "The reference path is non-empty, so its query (possibly undefined) wins.",
        9,
        { query: target.query ?? null },
    );
    step += 1;

    yield frame(
        resolved,
        0,
        resolved.length,
        `Done: "${refText}" resolves to "${resolved}".`,
        10,
        {
            resolved,
            scheme: resolved.length > 0 ? parseUri(resolved).scheme ?? null : null,
            path: parseUri(resolved).path,
        },
    );
}

const module: AlgorithmModule = {
    id: "uri-parsing",
    name: "URI Parsing and Resolution",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { base: "http://a/b/c/d;p?q", ref: "../g" },
    visualType: "text",
    run,
    pseudocode: [
        "split off the fragment at the first '#'",
        "split off the query at the first '?'",
        "if the rest starts with a scheme, consume \"scheme:\"",
        "if it starts with \"//\", parse the authority: userinfo '@' host ':' port",
        "the remainder is the path",
        "for a reference, start from the base URI's components",
        "if the reference has a scheme, use it entirely",
        "otherwise inherit the scheme; use the reference authority or merge paths",
        "remove \".\" and \"..\" segments from the merged path",
        "inherit the base query when the reference path is empty",
        "done: report the parsed components and the resolved target",
    ],
    education: {
        intuition:
            "A URI is a labeled address: scheme, optional authority, path, optional query, optional fragment. Resolution answers the question \"what does this relative link mean from this base?\" by filling each missing piece from the base, splicing the paths at the last slash, and normalizing dot segments.",
        invariants: [
            "Parsing then recomposing a valid URI returns the original text.",
            "An absolute reference (one with a scheme) ignores every base component.",
            "Dot-segment removal never changes the meaning of the path, only its spelling.",
        ],
        correctness:
            "The decomposition regex matches the grammar's five components in order, so each capture is exactly the corresponding substring. The resolution rules are the RFC 3986 algorithm: a defined reference component replaces the base one, a missing one is inherited, and the path merge keeps the base directory. Removing dot segments is the standard rewrite that cancels a segment against its parent. Following the rules in order therefore produces the unique target URI specified by the standard.",
        complexityRationale:
            "Parsing scans the text once with the component regex, resolution copies or concatenates components whose total length is bounded by the inputs, and dot-segment removal walks each path character once. All steps are linear in the input size, and the component strings use linear space.",
        uses: [
            "Resolving relative links in browsers and crawlers",
            "Canonicalizing URLs before caching or comparison",
            "Validating redirects and constructing API endpoints",
        ],
        references: [
            "Berners-Lee, Fielding, and Masinter, RFC 3986: Uniform Resource Identifier (URI): Generic Syntax, 2005",
            "Fielding and Reschke, RFC 7231: HTTP/1.1 Semantics and Content",
        ],
        workedExample:
            'Base http://a/b/c/d;p?q with reference ../g: no scheme or authority in the reference, so merge "/b/c/d;p" up to its last slash with "../g" to get "/b/c/../g", remove the "c/.." pair to get "/b/g", and inherit the authority and scheme. The result is http://a/b/g.',
    },
};

export default module;
