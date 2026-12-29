// Minimal ambient JSX types for OpenTUI Solid intrinsics when optional peer
// @opentui/solid is not installed in dev-only workspaces.
declare module "@opentui/solid/jsx-runtime" {
  export type Element = unknown
  export function jsx(type: unknown, props: unknown): Element
  export function jsxs(type: unknown, props: unknown): Element
  export namespace JSX {
    interface IntrinsicElements {
      box: Record<string, unknown>
      text: Record<string, unknown>
    }
  }
}

declare module "@opentui/solid/jsx-dev-runtime" {
  export type Element = unknown
  export function jsxDEV(type: unknown, props: unknown): Element
  export namespace JSX {
    interface IntrinsicElements {
      box: Record<string, unknown>
      text: Record<string, unknown>
    }
  }
}
