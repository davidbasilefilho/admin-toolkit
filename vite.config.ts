import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    sortImports: true,
    sortPackageJson: {
      sortScripts: true,
    },
  },
  lint: {
    plugins: ["typescript", "unicorn", "oxc", "import", "promise", "jsdoc", "jsx-a11y", "vitest"],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
});
