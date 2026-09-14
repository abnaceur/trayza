import type { Plugin } from "vite";
/** Static production artifacts are host-independent and share the web session. */
export function panelDeployment(backendUrl?: string): Plugin {
  let enabled = false;
  let base = "/";
  return {
    name: "hall-panel-deployment",
    enforce: "post",
    config(_config, { command }) {
      if (command !== "build" || backendUrl) return;
      enabled = true;
      return { define: { __BACKEND_URL__: "window.__HALL_BACKEND_URL__" } };
    },
    configResolved(config) {
      base = config.base.replace(/\/$/, "");
    },
    transformIndexHtml() {
      if (!enabled) return;
      return [
        {
          tag: "script",
          attrs: { src: `${base}/panel-config.js` },
          injectTo: "head-prepend",
        },
      ];
    },
    generateBundle() {
      if (enabled)
        this.emitFile({
          type: "asset",
          fileName: "panel-config.js",
          source:
            "window.__HALL_BACKEND_URL__ = window.location.origin + '/backend';\n",
        });
    },
  };
}
