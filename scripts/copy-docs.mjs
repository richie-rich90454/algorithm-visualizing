import {
    copyFileSync,
    cpSync,
    existsSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import path from "node:path";

const root = process.cwd();
const source = path.join(root, "docs", ".vitepress", "dist");
const target = path.join(root, "dist", "docs");

if (!existsSync(source)) {
    throw new Error(`VitePress output not found at ${source}`);
}

mkdirSync(path.join(root, "dist"), { recursive: true });
rmSync(target, { recursive: true, force: true });
cpSync(source, target, { recursive: true });
copyFileSync(
    path.join(root, "docs", ".vitepress", "sitemap.xml"),
    path.join(root, "dist", "sitemap.xml"),
);

/**
 * VitePress inlines the full page-to-hash map and the site data (including the
 * theme config) into every HTML page. With 3,000+ pages that is over a gigabyte
 * of duplicated bytes, which exceeds the GitHub Pages size limit and times out
 * the deploy. The script is identical on every page, so move it to one shared
 * file that each page loads before its module script.
 *
 * shortcut: post-build rewrite of VitePress internals, revisit when VitePress
 * offers a config option to disable inlining the hash map.
 */
const htmlFiles = readdirSync(target, { recursive: true }).filter((file) =>
    String(file).endsWith(".html"),
);
const SCRIPT = /<script>((?:(?!<\/script>)[\s\S])*?__VP_HASH_MAP__[\s\S]*?)<\/script>/;

let shared = null;
let sample = "";
for (const file of htmlFiles) {
    const html = readFileSync(path.join(target, file), "utf8");
    const match = html.match(SCRIPT);
    if (!match) {
        continue;
    }
    if (shared === null) {
        shared = match[1];
        sample = html;
    } else if (match[1] !== shared) {
        throw new Error(`Inlined VitePress script differs between pages (first seen in ${file})`);
    }
}

if (shared === null) {
    console.error(
        "No HTML page contained the inlined VitePress script; the SCRIPT regex is stale.",
    );
    process.exit(1);
}
const moduleSrc = sample.match(/<script type="module"[^>]*src="([^"]+)"/)?.[1] ?? "";
const assetsPrefix = moduleSrc.replace(/assets\/[^/]*$/, "assets/");
if (!assetsPrefix) {
    throw new Error("Could not determine the docs asset path from the module script");
}
writeFileSync(path.join(target, "assets", "vp-shared.js"), shared);
let rewritten = 0;
for (const file of htmlFiles) {
    const full = path.join(target, file);
    const html = readFileSync(full, "utf8");
    const next = html.replace(SCRIPT, `<script src="${assetsPrefix}vp-shared.js"></script>`);
    if (next !== html) {
        writeFileSync(full, next);
        rewritten += 1;
    } else {
        console.error(`Page was not rewritten: ${file}`);
    }
}
if (rewritten !== htmlFiles.length) {
    console.error(`Rewrote ${rewritten} of ${htmlFiles.length} HTML pages; aborting.`);
    process.exit(1);
}
console.log(`Externalized the shared VitePress script on ${rewritten} pages.`);

console.log(`Copied VitePress site to ${target}`);
