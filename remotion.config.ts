import { Config } from "@remotion/cli/config";

// The video lives in video/; use the automatic JSX runtime like the web app.
Config.setPublicDir("video/public");
Config.setEntryPoint("video/src/index.ts");
Config.overrideWebpackConfig((config) => ({
  ...config,
  module: {
    ...config.module,
    rules: (config.module?.rules ?? []).map((rule) => {
      if (!rule || typeof rule !== "object" || !rule.use) return rule;
      const uses = Array.isArray(rule.use) ? rule.use : [rule.use];
      return {
        ...rule,
        use: uses.map((use) => {
          if (!use || typeof use !== "object" || !("loader" in use) || !String(use.loader).includes("esbuild")) return use;
          const options = (use.options ?? {}) as Record<string, unknown>;
          return { ...use, options: { ...options, jsx: "automatic" } };
        }),
      };
    }),
  },
}));
