// Compatibility façade. Category behaviour is now declared in
// `src/categories/`; keep this module so existing imports continue to work.

export { getPersonType, stripWikilink } from "./categories/frontmatter";
export * from "./categories/registry";
export * from "./categories/creation";
export * from "./categories/selectors";
