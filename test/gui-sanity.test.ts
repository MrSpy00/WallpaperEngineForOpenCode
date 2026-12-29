import { describe, expect, test } from "bun:test"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import Module from "node:module"
import path from "node:path"

const ROOT = path.resolve(import.meta.dir, "..")
const GUI_DIR = path.resolve(ROOT, "gui")
const JS_FILES = ["compat.js", "constants.js", "shader-bridge.js", "thumb-cache.js", "settings-ui.js", "quick-popover.js", "init.js"]

const VALID_FONT_WEIGHTS = new Set(["regular", "medium", "semibold", "bold"])
const VALID_BUTTON_VARIANTS = new Set(["neutral", "contrast", "primary", "ghost", "ghost-muted", "outline", "danger", "submit"])
const VALID_BADGE_VARIANTS = new Set(["neutral", "accent", "subtle", "warning", "danger", "success"])
const VALID_DIRECTIONS = new Set(["row", "col", "box"])
const VALID_TOKENS = new Set([
  "bg-base", "bg-weak", "bg-strong", "surface-1", "surface-2", "surface-3", "surface-4",
  "surface-hover", "surface-press", "surface-selected", "surface-inverse",
  "text-strong", "text-base", "text-weak", "text-weaker", "text-muted", "text-faint",
  "text-chrome", "text-on-accent", "text-interactive",
  "icon-strong", "icon-base", "icon-weak", "icon-weaker", "icon-on-accent",
  "border-strong", "border-base", "border-weak", "border-focus",
  "accent", "accent-hover", "accent-subtle",
  "status-success", "status-warning", "status-danger",
])

interface MockNode {
  type: string
  props: Record<string, unknown>
  children: unknown[]
}

function makeSignal() {
  const listeners: Array<(...args: unknown[]) => void> = []
  return {
    Connect(fn: (...args: unknown[]) => void) {
      listeners.push(fn)
      return {
        Disconnect() {
          const idx = listeners.indexOf(fn)
          if (idx >= 0) listeners.splice(idx, 1)
        },
      }
    },
    Fire(...args: unknown[]) {
      for (const fn of [...listeners]) fn(...args)
    },
  }
}

function mergeStyleAndProps(args: unknown[]): { props: Record<string, unknown>; children: unknown[] } {
  if (args.length === 0) return { props: {}, children: [] }
  const first = args[0]
  const second = args[1]
  const third = args[2]
  if (Array.isArray(second)) {
    return { props: (first as Record<string, unknown>) || {}, children: second }
  }
  if (second && typeof second === "object" && !Array.isArray(second) && Array.isArray(third)) {
    return {
      props: { ...(first as Record<string, unknown>), ...(second as Record<string, unknown>) },
      children: third,
    }
  }
  if (second && typeof second === "object" && !Array.isArray(second)) {
    return {
      props: { ...(first as Record<string, unknown>), ...(second as Record<string, unknown>) },
      children: [],
    }
  }
  return { props: (first as Record<string, unknown>) || {}, children: [] }
}

function collectControlKeys(node: unknown, seen: Map<string, string>) {
  if (!node) return
  if (Array.isArray(node)) {
    for (const item of node) collectControlKeys(item, seen)
    return
  }
  if (typeof node !== "object") return
  const n = node as MockNode
  if (["slider", "switch", "select", "field", "segmented", "tabs", "settingsList"].includes(n.type)) {
    const key = n.props.key
    expect(typeof key).toBe("string")
    expect((key as string).length).toBeGreaterThan(0)
    const prev = seen.get(key as string)
    if (prev) {
      throw new Error(`Duplicate control key "${key}" on ${n.type} (already used by ${prev})`)
    }
    seen.set(key as string, n.type)
  }
  for (const child of n.children) collectControlKeys(child, seen)
}

function findNode(node: unknown, pred: (n: MockNode) => boolean): MockNode | null {
  if (!node) return null
  if (Array.isArray(node)) {
    for (const c of node) {
      const hit = findNode(c, pred)
      if (hit) return hit
    }
    return null
  }
  if (typeof node !== "object") return null
  const n = node as MockNode
  if (pred(n)) return n
  for (const c of n.children) {
    const hit = findNode(c, pred)
    if (hit) return hit
  }
  return null
}

function assertColor(val: unknown, where: string) {
  if (val === undefined || val === null) return
  if (typeof val !== "string") return
  if (val.startsWith("#")) return
  if (!VALID_TOKENS.has(val)) {
    throw new Error(`Invalid semantic token "${val}" at ${where}`)
  }
}

const BOOL_LAYOUT_PROPS = [
  "shrink", "wrap", "truncate", "mono", "tabular", "disabled",
  "checked", "pressed", "showLabels", "clearable", "menuTrigger",
]

function assertBoolProps(props: Record<string, unknown>, where: string) {
  for (const key of BOOL_LAYOUT_PROPS) {
    if (props[key] !== undefined && typeof props[key] !== "boolean") {
      throw new Error(`${key} must be a boolean, got ${typeof props[key]} at ${where}`)
    }
  }
}

describe("gui sanity", () => {
  test("plugin.toml follows OpenCode Desktop Contract 1.22 rules and Wallpaper Engine For OpenCode branding", () => {
    const toml = fs.readFileSync(path.join(GUI_DIR, "plugin.toml"), "utf8")
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")) as { name: string; version: string }
    const guiConst = require(path.join(GUI_DIR, "constants.js")) as Record<string, string>
    const idMatch = /^id\s*=\s*"([^"]+)"/m.exec(toml)
    const verMatch = /^version\s*=\s*"([^"]+)"/m.exec(toml)
    expect(idMatch).not.toBeNull()
    expect(idMatch![1]).toMatch(/^[a-z0-9-]+$/)
    expect(idMatch![1]).toBe(guiConst.DESKTOP_PLUGIN_ID)
    expect(pkg.name).toBe(guiConst.PLUGIN_ID)
    expect(verMatch?.[1]).toBe(pkg.version)
    expect(toml).toContain(`name = "${guiConst.DISPLAY_NAME}"`)
    expect(toml).toContain('contract = "1.22"')
    expect(toml).toContain('"shaders"')
    expect(toml).toContain('"server-rpc"')
    expect(toml).toContain('entry = "init.js"')
    expect(toml).toContain('id = "we-geometry"')
    expect(toml).not.toMatch(/aegis[-_. ]?wallpaper/i)
  })

  test("gui/constants.js matches src/core/meta.ts with zero drift", async () => {
    const meta = await import("../src/core/meta.js")
    const guiConst = require(path.join(GUI_DIR, "constants.js")) as Record<string, unknown>
    expect(guiConst.APP_NAME).toBe(meta.APP_NAME)
    expect(guiConst.DISPLAY_NAME).toBe(meta.DISPLAY_NAME)
    expect(guiConst.PLUGIN_ID).toBe(meta.PLUGIN_ID)
    expect(guiConst.DESKTOP_PLUGIN_ID).toBe(meta.DESKTOP_PLUGIN_ID)
    expect(guiConst.SETTINGS_PAGE_ID).toBe(meta.SETTINGS_PAGE_ID)
    expect(guiConst.TITLEBAR_ITEM_ID).toBe(meta.TITLEBAR_ITEM_ID)
    expect(guiConst.PRESET_FORMAT).toBe(meta.PRESET_FORMAT)
    expect(guiConst.PRESET_EXPORT_FILENAME).toBe(meta.PRESET_EXPORT_FILENAME)
    expect(guiConst.STEAM_APP_ID).toBe(meta.STEAM_APP_ID)
    expect(guiConst.TITLEBAR_ANCHOR_KEY).toBe(`plugin-titlebar-${meta.DESKTOP_PLUGIN_ID}.${meta.TITLEBAR_ITEM_ID}`)
  })

  test("all GUI JS files parse cleanly with node --check", () => {
    for (const f of JS_FILES) {
      const full = path.join(GUI_DIR, f)
      const res = spawnSync("node", ["--check", full], { encoding: "utf8" })
      if (res.status !== 0) {
        throw new Error(`Syntax error in ${f}: ${res.stderr}`)
      }
      expect(res.status).toBe(0)
    }
  })

  test("locales en.json and tr.json match keys and use Wallpaper Engine For OpenCode branding", () => {
    const enRaw = fs.readFileSync(path.join(GUI_DIR, "locales/en.json"), "utf8")
    const trRaw = fs.readFileSync(path.join(GUI_DIR, "locales/tr.json"), "utf8")
    expect(enRaw).not.toMatch(/aegis[-_. ]?wallpaper/i)
    expect(trRaw).not.toMatch(/aegis[-_. ]?wallpaper/i)
    const en = JSON.parse(enRaw) as Record<string, string>
    const tr = JSON.parse(trRaw) as Record<string, string>
    expect(Object.keys(en).sort()).toEqual(Object.keys(tr).sort())
    expect(Object.keys(en).length).toBeGreaterThan(100)
    expect(en["nav.brandTitle"]).toBe("Wallpaper Engine For OpenCode")
    expect(tr["nav.brandTitle"]).toBe("Wallpaper Engine For OpenCode")
  })

  test("all SVG icons exist and contain clean vector XML", () => {
    const iconDir = path.join(GUI_DIR, "icons")
    const icons = fs.readdirSync(iconDir).filter((f) => f.endsWith(".svg"))
    expect(icons.length).toBeGreaterThanOrEqual(8)
    for (const icon of icons) {
      const content = fs.readFileSync(path.join(iconDir, icon), "utf8")
      expect(content).toContain("<svg")
      expect(content).toContain("</svg>")
    }
  })

  test("wallpaper.wgsl stays under 64 KiB and defines fs_main using verified Rune prelude", () => {
    const wgslPath = path.join(GUI_DIR, "shaders/wallpaper.wgsl")
    const raw = fs.readFileSync(wgslPath, "utf8")
    expect(Buffer.byteLength(raw, "utf8")).toBeLessThan(65536)
    expect(raw).toContain("fn fs_main(in: RuneShaderIn) -> @location(0) vec4<f32>")
    expect(raw).toContain("rune_sample_srgb")
    expect(raw).toContain("rune_from_srgb")
    expect(raw).toContain("rune_tex0_srgb")
    expect(raw).toContain("rune_tex1_srgb")
    expect(raw).toContain("rune_tex_size")
    expect(raw).toContain("rune_param")
    expect(raw).toContain("awe_vp_size")
    expect(raw).toContain("awe_iso_transform")
    expect(raw).toContain("u_rune.pixel_size")
    expect(raw).toContain("u_rune.scale")
    expect(raw).toContain("awe_mask_sdf")
    expect(raw).toContain("awe_transform_tex_uv")
    expect(raw).not.toMatch(/C:\\Users\\/i)
    expect(raw).not.toMatch(/X:\\mrspy/i)
    expect(raw).not.toMatch(/\b(Aegis|AEGIS)\b/)
  })

  test("enforces strict Contract 1.22/1.23 static invariants across gui/*.js", () => {
    const combined = JS_FILES.map((f) => fs.readFileSync(path.join(GUI_DIR, f), "utf8")).join("\n")

    expect(combined).not.toMatch(/aegis[-_. ]?wallpaper/i)
    expect(combined).not.toMatch(/weight\s*:\s*[^,\n}]*"normal"/)
    expect(combined).not.toMatch(/Toast\.Show\(\{[^}]*variant:\s*"(info|warning)"/)
    expect(combined).not.toContain('"text-danger"')
    expect(combined).not.toContain('"text-accent"')
    expect(combined).toContain("AddTitlebarItem(")
    expect(combined).toContain("unwrapRpcResponse")
    expect(combined).toContain("plugin-titlebar-${DESKTOP_PLUGIN_ID}.${TITLEBAR_ITEM_ID}")
    expect(combined).not.toMatch(/App\.Route\(\)[^;]*\.path\b/)
    expect(combined).toContain('r.kind === "settings"')
    // Ensure cooperative task.* helpers are used instead of bare setInterval/setTimeout in init & bridge
    const initSrc = fs.readFileSync(path.join(GUI_DIR, "init.js"), "utf8")
    const bridgeSrc = fs.readFileSync(path.join(GUI_DIR, "shader-bridge.js"), "utf8")
    expect(initSrc).not.toMatch(/\bsetInterval\(/)
    expect(initSrc).not.toMatch(/\bsetTimeout\(/)
    expect(bridgeSrc).not.toMatch(/\bsetInterval\(/)
    expect(bridgeSrc).not.toMatch(/\bsetTimeout\(/)
    // Ensure synchronous base64ToBytes is never called directly on the UI hot path
    expect(bridgeSrc).not.toMatch(/\bbase64ToBytes\(/)
    expect(bridgeSrc).toContain("Images.Load(dataUrl")
    expect(bridgeSrc).toContain("base64ToBytesAsync(")
  })

  test("constants.base64ToBytes & base64ToBytesAsync match Buffer.from and yield across chunks", async () => {
    const constants = require(path.join(GUI_DIR, "constants.js")) as {
      base64ToBytes: (b64: string) => Uint8Array
      base64ToBytesAsync: (b64: string, yieldFn: () => Promise<void>, chunkGroups?: number) => Promise<Uint8Array>
    }
    const raw = Buffer.alloc(12000)
    for (let i = 0; i < raw.length; i += 1) raw[i] = (i * 37 + 13) & 255
    const b64 = raw.toString("base64")

    const syncBytes = constants.base64ToBytes(b64)
    expect(Buffer.from(syncBytes).equals(raw)).toBe(true)

    const savedBuffer = (globalThis as { Buffer?: unknown }).Buffer
    let yields = 0
    try {
      // Force pure-JS chunked path to verify lookup-table math + cooperative yielding
      ;(globalThis as { Buffer?: unknown }).Buffer = undefined
      const pureSync = constants.base64ToBytes(b64)
      expect(Uint8Array.from(pureSync)).toEqual(Uint8Array.from(raw))

      const pureAsync = await constants.base64ToBytesAsync(b64, async () => { yields += 1 }, 512)
      expect(Uint8Array.from(pureAsync)).toEqual(Uint8Array.from(raw))
      expect(yields).toBeGreaterThan(2)
    } finally {
      ;(globalThis as { Buffer?: unknown }).Buffer = savedBuffer
    }
  })

  test("thumb-cache enforces max concurrency 2, LRU eviction, and uses Images.Load data URLs", async () => {
    const { createThumbCache } = require(path.join(GUI_DIR, "thumb-cache.js")) as {
      createThumbCache: (deps: unknown) => {
        setVisibleItems: (items: Array<Record<string, unknown>>) => void
        getThumb: (item: Record<string, unknown>) => { status: string; imageId: string | null; imageStatus: string }
        dispose: () => void
      }
    }
    let activeRpc = 0
    let maxConcurrent = 0
    let loadSeq = 0
    const loadedUrls: string[] = []
    const released: string[] = []
    const resolvers: Array<() => void> = []

    const caps = {
      features: { rpc: true, imagesLoad: true, imagesState: true },
      services: {
        Server: {
          RpcAsync: () => {
            activeRpc += 1
            if (activeRpc > maxConcurrent) maxConcurrent = activeRpc
            return new Promise((resolve) => {
              resolvers.push(() => {
                activeRpc -= 1
                resolve({
                  ok: true,
                  status: 200,
                  json: { output: { ok: true, mime: "image/jpeg", base64: "AQID" } },
                  text: "",
                  error: null,
                })
              })
            })
          },
        },
        Images: {
          Load: (url: string) => {
            loadedUrls.push(url)
            loadSeq += 1
            return `img-${loadSeq}`
          },
          State: () => ({ status: "loaded", width: 160, height: 90 }),
          Release: (id: string) => { released.push(id) },
        },
      },
    }

    const cache = createThumbCache({ caps, onUpdate: () => {} })
    const items = Array.from({ length: 55 }, (_, i) => ({
      id: `we-ws:${i}`,
      title: `Item ${i}`,
      kind: "we-scene-preview",
      source: "steam-workshop",
    }))
    cache.setVisibleItems(items)
    // Pump is deferred via scheduleDelay(0) to keep Rune render() 100% pure
    expect(maxConcurrent).toBe(0)
    await new Promise((r) => setTimeout(r, 15))
    expect(maxConcurrent).toBe(2)

    while (resolvers.length > 0) {
      const next = resolvers.shift()!
      next()
      await Promise.resolve()
      await Promise.resolve()
    }

    expect(loadedUrls.length).toBe(55)
    expect(loadedUrls[0]).toBe("data:image/jpeg;base64,AQID")
    expect(released.length).toBe(7) // 55 - 48 LRU cap
    expect(cache.getThumb(items[54]).status).toBe("ready")
    cache.dispose()
    expect(released.length).toBe(55)
  })

  test("compat.unwrapRpcResponse handles Contract 1.15+ ServerResponse shapes", () => {
    const compatPath = path.join(GUI_DIR, "compat.js")
    const compat = require(compatPath) as {
      unwrapRpcResponse: (res: unknown) => { ok: boolean; data: unknown; status: number; error: string | null }
    }

    const okWrapped = compat.unwrapRpcResponse({
      ok: true,
      status: 200,
      json: { output: { ok: true, items: [1, 2] } },
      text: "",
      error: null,
    })
    expect(okWrapped.ok).toBe(true)
    expect(okWrapped.status).toBe(200)
    expect(okWrapped.data).toEqual({ ok: true, items: [1, 2] })
    expect(okWrapped.error).toBeNull()

    const textFallback = compat.unwrapRpcResponse({
      ok: true,
      status: 200,
      json: null,
      text: JSON.stringify({ output: { ok: true, count: 236 } }),
      error: null,
    })
    expect(textFallback.ok).toBe(true)
    expect(textFallback.data).toEqual({ ok: true, count: 236 })

    const errResp = compat.unwrapRpcResponse({
      ok: false,
      status: 401,
      json: null,
      text: "",
      error: "Unauthorized",
    })
    expect(errResp.ok).toBe(false)
    expect(errResp.status).toBe(401)
    expect(errResp.error).toBe("Unauthorized")

    const emptyResp = compat.unwrapRpcResponse(null)
    expect(emptyResp.ok).toBe(false)
    expect(emptyResp.status).toBe(0)
  })

  test("runtime Contract 1.22/1.23 simulation renders all 5 settings tabs, popover card, and titlebar pill with zero errors", () => {
    const tr = JSON.parse(fs.readFileSync(path.join(GUI_DIR, "locales/tr.json"), "utf8")) as Record<string, string>
    const popoverCalls: Array<{ op: string; spec?: Record<string, unknown> }> = []
    let popoverOpen = false
    const loggedErrors: string[] = []
    const origError = console.error
    console.error = (...args: unknown[]) => {
      loggedErrors.push(args.map(String).join(" "))
    }

    const mockUi = {
      col(...args: unknown[]): MockNode {
        const { props, children } = mergeStyleAndProps(args)
        assertColor(props.fill, "ui.col.fill")
        assertColor(props.border, "ui.col.border")
        assertBoolProps(props, "ui.col")
        return { type: "col", props, children }
      },
      row(...args: unknown[]): MockNode {
        const { props, children } = mergeStyleAndProps(args)
        assertColor(props.fill, "ui.row.fill")
        assertColor(props.border, "ui.row.border")
        assertBoolProps(props, "ui.row")
        return { type: "row", props, children }
      },
      frame(...args: unknown[]): MockNode {
        const { props, children } = mergeStyleAndProps(args)
        if (props.direction !== undefined && !VALID_DIRECTIONS.has(String(props.direction))) {
          throw new Error(`Invalid ui.frame direction: ${String(props.direction)}`)
        }
        assertColor(props.fill, "ui.frame.fill")
        assertColor(props.border, "ui.frame.border")
        assertBoolProps(props, "ui.frame")
        return { type: "frame", props, children }
      },
      spacer(props: Record<string, unknown> = {}): MockNode {
        return { type: "spacer", props, children: [] }
      },
      divider(props: Record<string, unknown> = {}): MockNode {
        assertColor(props.color, "ui.divider.color")
        return { type: "divider", props, children: [] }
      },
      text(content: string | number, ...rest: unknown[]): MockNode {
        const { props } = mergeStyleAndProps(rest)
        if (props.weight !== undefined && !VALID_FONT_WEIGHTS.has(String(props.weight))) {
          throw new Error(`Invalid FontWeight "${String(props.weight)}" on ui.text("${String(content)}")`)
        }
        assertColor(props.color, "ui.text.color")
        return { type: "text", props: { ...props, content }, children: [] }
      },
      icon(name: string, props: Record<string, unknown> = {}): MockNode {
        if (typeof name !== "string" || name.length === 0) throw new Error("Empty ui.icon name")
        assertColor(props.color, "ui.icon.color")
        return { type: "icon", props: { ...props, name }, children: [] }
      },
      image(props: Record<string, unknown> = {}): MockNode {
        assertColor(props.placeholder, "ui.image.placeholder")
        return { type: "image", props, children: [] }
      },
      button(props: Record<string, unknown>): MockNode {
        if (props.variant !== undefined && !VALID_BUTTON_VARIANTS.has(String(props.variant))) {
          throw new Error(`Invalid ButtonVariant "${String(props.variant)}" on ui.button`)
        }
        return { type: "button", props, children: [] }
      },
      iconButton(props: Record<string, unknown>): MockNode {
        if (!props.label) throw new Error("ui.iconButton requires label")
        if (props.variant !== undefined && !VALID_BUTTON_VARIANTS.has(String(props.variant))) {
          throw new Error(`Invalid ButtonVariant "${String(props.variant)}" on ui.iconButton`)
        }
        return { type: "iconButton", props, children: [] }
      },
      badge(props: Record<string, unknown>): MockNode {
        if (props.variant !== undefined && !VALID_BADGE_VARIANTS.has(String(props.variant))) {
          throw new Error(`Invalid BadgeVariant "${String(props.variant)}" on ui.badge`)
        }
        return { type: "badge", props, children: [] }
      },
      switch(props: Record<string, unknown>): MockNode {
        if (typeof props.checked !== "boolean") throw new Error("ui.switch requires boolean checked")
        return { type: "switch", props, children: [] }
      },
      slider(props: Record<string, unknown>): MockNode {
        if (typeof props.value !== "number" || !Number.isFinite(props.value)) {
          throw new Error(`ui.slider requires finite number value, got ${String(props.value)}`)
        }
        return { type: "slider", props, children: [] }
      },
      select(props: Record<string, unknown>): MockNode {
        if (!Array.isArray(props.options)) throw new Error("ui.select requires options array")
        return { type: "select", props, children: [] }
      },
      segmented(props: Record<string, unknown>): MockNode {
        if (!Array.isArray(props.items)) throw new Error("ui.segmented requires items array")
        for (const item of props.items as Array<Record<string, unknown>>) {
          if (typeof item.id !== "string" || typeof item.label !== "string") {
            throw new Error("ui.segmented item requires id & label")
          }
        }
        return { type: "segmented", props, children: [] }
      },
      tabs(props: Record<string, unknown>): MockNode {
        if (!Array.isArray(props.items)) throw new Error("ui.tabs requires items array")
        for (const item of props.items as Array<Record<string, unknown>>) {
          if (typeof item.id !== "string" || typeof item.label !== "string") {
            throw new Error("ui.tabs item requires id & label")
          }
        }
        return { type: "tabs", props, children: [] }
      },
      field(props: Record<string, unknown>): MockNode {
        if (!props.editor || typeof (props.editor as { Text?: unknown }).Text !== "function") {
          throw new Error("ui.field requires Editor handle")
        }
        return { type: "field", props, children: [] }
      },
      settingsRow(props: Record<string, unknown>, control?: MockNode): MockNode {
        if (typeof props.id !== "string" || typeof props.title !== "string") {
          throw new Error("ui.settingsRow requires id & title")
        }
        return { type: "settingsRow", props, children: control ? [control] : [] }
      },
      settingsList(props: Record<string, unknown>, rows: MockNode[]): MockNode {
        if (!Array.isArray(rows)) throw new Error("ui.settingsList requires rows array")
        return { type: "settingsList", props, children: rows }
      },
    }

    const mockPlugin = {
      defineWindow(setup: (ctx: unknown) => void) {
        return setup
      },
    }

    const origLoad = (Module as unknown as { _load: (request: string, parent: unknown, isMain: boolean) => unknown })._load
    const loadModule = (filePath: string) => {
      const resolved = path.resolve(filePath)
      const src = fs.readFileSync(resolved, "utf8")
      const localMod = { exports: {} as unknown }
      const localRequire = (req: string): unknown => {
        if (req === "@opencode/plugin") return mockPlugin
        if (req === "@opencode/ui") return mockUi
        if (req.startsWith(".")) {
          const base = path.resolve(path.dirname(resolved), req)
          const target = fs.existsSync(base) ? base : `${base}.js`
          return loadModule(target)
        }
        return origLoad.call(Module, req, localMod, false)
      }
      const fn = new Function("require", "module", "exports", "__filename", "__dirname", src)
      fn(localRequire, localMod, localMod.exports, resolved, path.dirname(resolved))
      return localMod.exports
    }

    try {
      const initPath = path.join(GUI_DIR, "init.js")
      const setupFn = loadModule(initPath) as (ctx: unknown) => void

      const registered: {
        popover?: { render: (v: unknown) => MockNode }
        page?: { render: (v: unknown) => MockNode; renderActions: (v: unknown) => MockNode }
        titlebarItem?: {
          id: string
          alwaysInTitlebar?: boolean
          show: () => Record<string, unknown> | null
          run: () => void
        }
        slot?: { render: (v: unknown) => MockNode | null; at: string }
      } = {}

      const disposing = makeSignal()
      const makeStore = (initVal: unknown) => {
        let val = initVal
        return { Get: () => val, Set: (next: unknown) => { val = next } }
      }
      const stores = new Map<string, ReturnType<typeof makeStore>>()
      const services: Record<string, unknown> = {
        Store: {
          Value(name: string, initVal: unknown) {
            if (!stores.has(name)) stores.set(name, makeStore(initVal))
            return stores.get(name)
          },
        },
        Server: {
          RpcAsync: async () => ({ ok: true, status: 200, json: { output: { ok: true, items: [] } }, text: "", error: null }),
        },
        Theme: { IsDark: () => true, Resolve: () => "#101014", Changed: makeSignal() },
        App: {
          Route: () => ({ kind: "settings", settingsPage: "wallpaper-engine" }),
          RouteChanged: makeSignal(),
          VisibilityChanged: makeSignal(),
          ReducedMotion: () => false,
          ReducedMotionChanged: makeSignal(),
        },
        Workspace: {
          PickFileAsync: async () => [],
          PickDirectoryAsync: async () => null,
          SaveFileAsAsync: async () => true,
        },
        System: { CopyText: () => {} },
        Toast: { Show: () => {} },
        I18n: { T: (k: string) => tr[k] ?? k },
        Layout: { OpenSettings: () => {} },
        Popover: {
          Open(spec: Record<string, unknown>) {
            popoverOpen = true
            popoverCalls.push({ op: "Open", spec })
          },
          Toggle(spec: Record<string, unknown>) {
            popoverOpen = !popoverOpen
            popoverCalls.push({ op: "Toggle", spec })
          },
          Close() {
            popoverOpen = false
            popoverCalls.push({ op: "Close" })
          },
          IsOpen() {
            return popoverOpen
          },
        },
        Shaders: {
          Load: () => "sh-1",
          Status: () => "ready",
          Uniforms: () => "u-1",
          SetUniforms: () => true,
          SetWindowShader: () => ({ Withdraw: () => {} }),
          Release: () => {},
          ReleaseUniforms: () => {},
        },
      }

      const ctx = {
        contract: "1.22",
        CreateSignal: makeSignal,
        CreateEditor(initial = "") {
          let txt = initial
          let ver = 0
          return {
            Text: () => txt,
            SetText(next: string) { txt = next; ver += 1 },
            Version: () => ver,
            Changed: makeSignal(),
            Submitted: makeSignal(),
          }
        },
        GetService: (name: string) => services[name] ?? null,
        FocusChanged: makeSignal(),
        Disposing: disposing,
        AddPopover(spec: { render: (v: unknown) => MockNode }) { registered.popover = spec },
        AddSettingsPage(spec: { render: (v: unknown) => MockNode; renderActions: (v: unknown) => MockNode }) { registered.page = spec },
        AddTitlebarItem(spec: {
          id: string
          alwaysInTitlebar?: boolean
          show: () => Record<string, unknown> | null
          run: () => void
        }) { registered.titlebarItem = spec },
        AddSlot(spec: { at: string; render: (v: unknown) => MockNode | null }) { registered.slot = spec },
        AddCommand() {},
      }

      const view = {
        Memo: (_key: string, _ver: string, build: () => MockNode | null) => build(),
        Handler: (fn: (...args: unknown[]) => unknown) => fn,
      }

      setupFn(ctx)

      expect(registered.titlebarItem).toBeDefined()
      expect(registered.titlebarItem!.id).toBe("wallpaper")
      expect(registered.titlebarItem!.alwaysInTitlebar).toBe(true)
      expect(registered.popover).toBeDefined()
      expect(registered.page).toBeDefined()

      // 1. Native TitlebarItem pill -> show() returns metadata & run() calls Popover.Toggle with host key
      const pillShow = registered.titlebarItem!.show()
      expect(pillShow).not.toBeNull()
      expect(pillShow!.label).toBe(tr["pill.label"])
      expect(pillShow!.title).toBe(tr["pill.tooltip"])
      expect(pillShow!.icon).toBe("wallpaper")
      expect(pillShow!.pressed).toBe(false)
      registered.titlebarItem!.run()
      expect(popoverCalls.length).toBe(1)
      expect(popoverCalls[0].op).toBe("Toggle")
      expect(popoverCalls[0].spec?.anchorKey).toBe("plugin-titlebar-wallpaper-engine-for-opencode.wallpaper")
      expect(popoverCalls[0].spec?.triggerKey).toBe("plugin-titlebar-wallpaper-engine-for-opencode.wallpaper")

      // 2. Popover card must use ui.col root with role dialog, explicit width, fill, border, and floating shadow
      const popTree = registered.popover!.render(view)
      expect(popTree.type).toBe("col")
      expect(popTree.props.role).toBe("dialog")
      expect(popTree.props.w).toBe(324)
      expect(popTree.props.fill).toBe("surface-1")
      expect(popTree.props.border).toBe("border-weak")
      expect(popTree.props.shadow).toBe("floating")
      collectControlKeys(popTree, new Map())

      // 3. Settings actions render cleanly
      const actionsTree = registered.page!.renderActions(view)
      expect(actionsTree.type).toBe("row")

      // 4. All 5 Settings tabs render cleanly with unique control keys
      const tabIds = ["library", "appearance", "geometry", "performance", "presets"]
      for (const tabId of tabIds) {
        let tree = registered.page!.render(view)
        const tabsNode = findNode(tree, (n) => n.type === "tabs")
        expect(tabsNode).not.toBeNull()
        ;(tabsNode!.props.onChange as (ev: { value: string }) => void)({ value: tabId })
        tree = registered.page!.render(view)
        const seenKeys = new Map<string, string>()
        collectControlKeys(tree, seenKeys)
        expect(seenKeys.size).toBeGreaterThan(0)
      }

      // 5. Verify custom shader color mode reveals primary & secondary pickers cleanly
      const apTree = registered.page!.render(view)
      const tabsNode2 = findNode(apTree, (n) => n.type === "tabs")!
      ;(tabsNode2.props.onChange as (ev: { value: string }) => void)({ value: "appearance" })
      let appearanceTree = registered.page!.render(view)
      const colModeSeg = findNode(appearanceTree, (n) => n.props.key === "seg-we-shader-colmode")
      expect(colModeSeg).not.toBeNull()
      ;(colModeSeg!.props.onChange as (ev: { value: string }) => void)({ value: "custom" })
      appearanceTree = registered.page!.render(view)
      collectControlKeys(appearanceTree, new Map())
      expect(findNode(appearanceTree, (n) => n.props.key === "ap-pri-hex")).not.toBeNull()
      expect(findNode(appearanceTree, (n) => n.props.key === "ap-sec-hex")).not.toBeNull()

      disposing.Fire()
      expect(loggedErrors).toEqual([])
    } finally {
      console.error = origError
    }
  })
})
