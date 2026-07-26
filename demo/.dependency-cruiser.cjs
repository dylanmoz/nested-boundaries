// The complete dependency-cruiser wiring for nested-boundaries: extend the
// cycles-only preset; only the tsconfig location is codebase-specific.
module.exports = {
  extends: "nested-boundaries/dependency-cruiser",
  options: {
    tsConfig: { fileName: "tsconfig.json" },
  },
};
