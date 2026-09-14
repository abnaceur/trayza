// UI metadata only: building static panels must not boot production services or
// load runtime secrets. Keep these paths aligned with medusa-config.ts.
module.exports = {
  modules: {
    admin_ui: { options: { appDir: "./admin", path: "/dashboard" } },
    vendor_ui: { options: { appDir: "./vendor", path: "/seller", viteDevServerHost: "127.0.0.1", viteDevServerPort: 7101 } },
  },
};
