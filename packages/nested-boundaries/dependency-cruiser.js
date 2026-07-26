// dependency-cruiser resolves `extends` specifiers with package `exports`
// maps disabled (its resolver sets exportsFields: []), so the subpath in
// package.json#exports is invisible to it. This physical file is what
// classic resolution finds for `extends: "nested-boundaries/dependency-cruiser"`.
export { default } from "./dist/dependency-cruiser.js";
