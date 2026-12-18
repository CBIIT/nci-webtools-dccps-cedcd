import fs from "node:fs";
import path from "node:path";

const dir = path.dirname(new URL(import.meta.url).pathname);
const read = (file) =>
  fs
    .readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
const specs = (source, pattern) => [...source.matchAll(pattern)].map((match) => match[1]);
const staticImports = (source) => specs(source, /^import\s+(?:[^"';]*?from\s+)?["']([^"']+)["']/gm);

function resolve(from, spec) {
  if (/\.s?css$/.test(spec)) return spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : spec;
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(path.dirname(from), spec);
  return [base, `${base}.jsx`, `${base}.js`, `${base}/index.jsx`, `${base}/index.js`].find(
    (file) => fs.existsSync(file) && fs.statSync(file).isFile(),
  );
}

// Every stylesheet the lazy pages import, directly or through their components.
function lazyPageStyles() {
  const mainContent = path.join(dir, "MainContent.jsx");
  const pages = specs(read(mainContent), /lazy\(\(\) => import\("([^"]+)"\)\)/g).map((spec) =>
    resolve(mainContent, spec),
  );
  const seen = new Set();
  const styles = new Set();
  const visit = (file) => {
    if (!file || seen.has(file)) return;
    seen.add(file);
    if (/\.s?css$/.test(file)) return styles.add(file);
    staticImports(read(file)).forEach((spec) => visit(resolve(file, spec)));
  };
  pages.forEach(visit);
  return { pages, styles };
}

test("pageStyles.js imports every stylesheet of the lazily loaded pages", () => {
  const { pages, styles } = lazyPageStyles();
  expect(pages.length).toBeGreaterThan(10);
  const listedFile = path.join(dir, "pageStyles.js");
  const listed = new Set(staticImports(read(listedFile)).map((spec) => resolve(listedFile, spec)));
  const missing = [...styles].filter((style) => !listed.has(style));
  expect(missing).toEqual([]);
});
