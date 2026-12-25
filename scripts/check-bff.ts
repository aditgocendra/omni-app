import { Glob } from "bun";
import { existsSync, readFileSync } from "node:fs";

interface PatternRule {
  name: string;
  regex: RegExp;
}

const commentLine = /^\s*(\/\/|\*|\/\*|<!--)/;
const violations: string[] = [];

const addViolation = (
  filePath: string,
  lineNumber: number,
  ruleName: string,
  snippet: string,
): void => {
  const loc = lineNumber > 0 ? `${filePath}:${lineNumber}` : filePath;
  violations.push(`${loc} [${ruleName}] -> ${snippet.trim()}`);
};

const scanLines = (
  filePath: string,
  content: string,
  startLine: number,
  rules: PatternRule[],
): void => {
  const lines = content.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (commentLine.test(line)) return;
    for (const rule of rules) {
      if (rule.regex.test(line)) {
        addViolation(filePath, startLine + index, rule.name, line);
      }
    }
  });
};

const extractScriptBlocks = (
  svelteSource: string,
): Array<{ content: string; startLine: number }> => {
  const blocks: Array<{ content: string; startLine: number }> = [];
  const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(svelteSource)) !== null) {
    const fullMatch = match[0];
    const openTagEnd = fullMatch.indexOf(">") + 1;
    const prefix = svelteSource.slice(0, match.index + openTagEnd);
    const startLine = prefix.split(/\r?\n/).length;
    blocks.push({ content: match[1], startLine });
  }
  return blocks;
};

const scanGlobs = async (
  patterns: string[],
  rules: PatternRule[],
  scriptsOnlyForSvelte = false,
): Promise<void> => {
  for (const pattern of patterns) {
    const glob = new Glob(pattern);
    for await (const rawPath of glob.scan(".")) {
      const filePath = rawPath.replaceAll("\\", "/");
      const source = readFileSync(rawPath, "utf8");

      if (scriptsOnlyForSvelte && filePath.endsWith(".svelte")) {
        for (const block of extractScriptBlocks(source)) {
          scanLines(filePath, block.content, block.startLine, rules);
        }
      } else {
        scanLines(filePath, source, 1, rules);
      }
    }
  }
};

// 1. Forbidden files & legacy directories
const forbiddenPaths = [
  "src/routes/api/[...path]/+server.ts",
  "src/lib/server/env.ts",
  "src/lib/types/api.ts",
  "src/lib/data",
  "src/lib/stores",
  "src/lib/constants",
];

for (const target of forbiddenPaths) {
  if (existsSync(target)) {
    addViolation(target, 0, "Forbidden/retired path exists", target);
  }
}

const remoteGlob = new Glob("src/**/*.remote.ts");
for await (const rawPath of remoteGlob.scan(".")) {
  const filePath = rawPath.replaceAll("\\", "/");
  addViolation(
    filePath,
    0,
    "Remote Functions (*.remote.ts) forbidden",
    filePath,
  );
}

// 2. Browser -> b-app BFF boundary
await scanGlobs(
  [
    "src/**/*.svelte",
    "src/lib/api/**/*.ts",
    "src/routes/**/+page.ts",
    "src/routes/**/+layout.ts",
  ],
  [
    {
      name: "Direct Hono /api/v1 call from browser",
      regex: /\/api\/v1\b/,
    },
    {
      name: "Server env var leaked to browser",
      regex: /\b(?:B_APP_URL|BACKEND_URL)\b/,
    },
    {
      name: "Private env import in browser code",
      regex:
        /['"](?:\$app\/env\/private|\$env\/(?:dynamic|static)\/private)['"]/,
    },
    {
      name: "Server module import in browser code",
      regex: /['"](?:#|\$)lib\/server\//,
    },
    {
      name: "Direct backend host URL in browser",
      regex: /https?:\/\/(?:localhost|127\.0\.0\.1|b-app)(?::\d+)?\b/,
    },
  ],
  true,
);

// 3. Global TypeScript, SvelteKit 3 & Clean Code rules
await scanGlobs(
  ["src/**/*.ts", "src/**/*.svelte"],
  [
    {
      name: "eslint-disable is forbidden",
      regex: /\beslint-disable\b/,
    },
    {
      name: "Explicit 'any' type is forbidden",
      regex:
        /(?::\s*any\b|\bas\s+any\b|\bArray<any>|\bRecord<[^,>]+,\s*any>|<any>)/,
    },
    {
      name: "Retired src/lib/data import",
      regex: /['"](?:#|\$)lib\/data(?:\/|['"])/,
    },
    {
      name: "Use @lucide/svelte instead of lucide-svelte",
      regex: /from\s+['"]lucide-svelte(?:\/[^'"]*)?['"]/,
    },
    {
      name: "Import ActionResult/SubmitFunction from $app/forms (SvelteKit 3)",
      regex:
        /import\s+[^;]*\b(?:ActionResult|SubmitFunction)\b[^;]*from\s+['"]@sveltejs\/kit['"]/,
    },
    {
      name: "Use refreshAll instead of invalidateAll (SvelteKit 3)",
      regex: /\binvalidateAll\b/,
    },
  ],
  true,
);

// 4. API route (+server.ts) rule: avoid deprecated json() helper
await scanGlobs(
  ["src/routes/api/**/+server.ts"],
  [
    {
      name: "Use Response.json() instead of deprecated json() from @sveltejs/kit",
      regex: /import\s+\{[^}]*\bjson\b[^}]*\}\s+from\s+['"]@sveltejs\/kit['"]/,
    },
  ],
);

// 5. +page.server.ts rule: prevent inline duplicated validation helpers
await scanGlobs(
  ["src/routes/**/+page.server.ts"],
  [
    {
      name: "Extract validation helper to src/lib/server/validation/",
      regex:
        /\b(?:function|const|let)\s+(?:isRecord|parseJson|toTrimmedString|toFiniteNumber|isUuid|toPositiveInteger|parseBoolean|readNonEmptyFormString)\b/,
    },
  ],
);

// 6. vite.config.ts rule: no experimental flag
if (existsSync("vite.config.ts")) {
  scanLines("vite.config.ts", readFileSync("vite.config.ts", "utf8"), 1, [
    {
      name: "experimental flag in vite.config.ts is forbidden",
      regex: /\bexperimental\s*:/,
    },
  ]);
}

if (violations.length > 0) {
  console.error("omni-app architecture check failed:\n");
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  console.error(
    "\nFix: route browser requests via +page.server.ts (load/actions) or src/routes/api/**/+server.ts -> #lib/server/services/*.service.ts.",
  );
  process.exit(1);
}

console.log("omni-app BFF & architecture check passed.");
