import type { Plugin } from "vite";
import type { Plugin as EsbuildPlugin } from "esbuild";
import { readFile } from "node:fs/promises";

const panelFile =
  /[/\\]@mercurjs[/\\](admin|vendor)[/\\]dist[/\\]index\.js(?:\?|$)/;
function labelNavigation(code: string) {
  return code.replace(
    /(className: "hidden (?:lg:flex|max-lg:flex)",\s*variant: "transparent",\s*)(onClick: \(\) => toggle\("(?:desktop|mobile)"\))/g,
    '$1"aria-label": "Toggle navigation / إظهار أو إخفاء التنقل",\n        $2',
  );
}
export function panelAccessibilityOptimizer(): EsbuildPlugin {
  return {
    name: "hall-panel-accessibility",
    setup(build) {
      build.onLoad({ filter: panelFile }, async ({ path }) => ({
        contents: labelNavigation(await readFile(path, "utf8")),
        loader: "js",
      }));
    },
  };
}

/** Compatibility fix for the two unnamed sidebar buttons in Mercur 2.3.3.
 * Applied to the installed source during dev/build, never by mutating the DOM.
 * Keep the browser accessibility regression test when upgrading Mercur. */
export function panelAccessibility(): Plugin {
  return {
    name: "hall-panel-sidebar-accessibility",
    enforce: "pre",
    transform(code, id) {
      if (!panelFile.test(id)) return;
      const updated = labelNavigation(code);
      return updated === code ? undefined : { code: updated, map: null };
    },
  };
}
