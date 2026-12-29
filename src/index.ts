import { Plugin } from "@opencode/plugin"
import { COMMAND_NAME, DISPLAY_NAME, PLUGIN_ID } from "./core/meta.js"
import { WallpaperEngineService } from "./core/service.js"
import { BUILT_IN_SHADERS } from "./core/schema.js"
import { WallpaperRpc } from "./rpc.js"

function extractCommandArgs(prompt: unknown): string {
  if (!prompt || typeof prompt !== "object") return ""
  const p = prompt as Record<string, unknown>
  if (typeof p.text === "string") return p.text.trim()
  if (Array.isArray(p.parts)) {
    return p.parts
      .map((part) => (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string"
        ? (part as { text: string }).text
        : ""))
      .join(" ")
      .trim()
  }
  return ""
}

export default Plugin.define({
  id: PLUGIN_ID,
  async setup(ctx) {
    let emitState: ((payload: Record<string, unknown>) => void) | undefined
    let emitLibrary: ((payload: Record<string, unknown>) => void) | undefined

    const service = new WallpaperEngineService({
      events: {
        onStateChanged: (payload) => emitState?.(payload),
        onLibraryChanged: (payload) => emitLibrary?.(payload),
      },
    })

    const asObj = (v: unknown): Record<string, unknown> =>
      v && typeof v === "object" ? (v as Record<string, unknown>) : {}

    // OpenCode V2 RPC validates outputs strictly as JSON values (rejects explicit `undefined`).
    const toJson = <T>(v: T): Record<string, unknown> => {
      const normalized = JSON.parse(JSON.stringify(v ?? {}))
      return normalized && typeof normalized === "object" && !Array.isArray(normalized)
        ? (normalized as Record<string, unknown>)
        : {}
    }

    const rpcReg = await ctx.rpc.register(WallpaperRpc, {
      getState: async () => toJson(service.getState()),
      updateSettings: async (input) => {
        const i = asObj(input)
        return toJson(service.updateSettings(asObj(i.patch)))
      },
      listWallpapers: async () => toJson(service.listWallpapers()),
      scanLibrary: async () => toJson(service.scanLibrary()),
      selectWallpaper: async (input) => {
        const i = asObj(input)
        return toJson(service.selectWallpaper(typeof i.id === "string" ? i.id : ""))
      },
      nextWallpaper: async (input) => {
        const i = asObj(input)
        const order = i.order === "shuffle" ? "shuffle" : i.order === "sequential" ? "sequential" : undefined
        return toJson(service.nextWallpaper(order, Boolean(i.favoritesOnly)))
      },
      readAssetBase64: async (input) => {
        const i = asObj(input)
        const maxWidth = typeof i.maxWidth === "number" && Number.isFinite(i.maxWidth) ? i.maxWidth : undefined
        return toJson(service.readAssetBase64(
          typeof i.id === "string" ? i.id : "",
          Boolean(i.preview),
          { thumb: Boolean(i.thumb), maxWidth },
        ))
      },
      readVideoFrame: async (input) => {
        const i = asObj(input)
        const lastSeq = typeof i.lastSeq === "number" && Number.isFinite(i.lastSeq) ? i.lastSeq : 0
        return toJson(service.readVideoFrame(typeof i.id === "string" ? i.id : "", lastSeq))
      },
      stopVideo: async () => toJson(service.stopVideo()),
      importLocalFile: async (input) => {
        const i = asObj(input)
        return toJson(service.importLocalFile(
          typeof i.filePath === "string" ? i.filePath : "",
          typeof i.title === "string" ? i.title : undefined,
        ))
      },
      removeImported: async (input) => {
        const i = asObj(input)
        return toJson(service.removeImported(typeof i.id === "string" ? i.id : ""))
      },
      savePreset: async (input) => {
        const i = asObj(input)
        return toJson(service.savePreset(
          typeof i.name === "string" ? i.name : "",
          typeof i.description === "string" ? i.description : "",
        ))
      },
      applyPreset: async (input) => {
        const i = asObj(input)
        return toJson(service.applyPreset(typeof i.id === "string" ? i.id : ""))
      },
      deletePreset: async (input) => {
        const i = asObj(input)
        return toJson(service.deletePreset(typeof i.id === "string" ? i.id : ""))
      },
      exportPreset: async (input) => {
        const i = asObj(input)
        return toJson(service.exportPreset(
          typeof i.name === "string" ? i.name : undefined,
          typeof i.description === "string" ? i.description : undefined,
        ))
      },
      importPreset: async (input) => {
        const i = asObj(input)
        return toJson(service.importPreset(typeof i.json === "string" ? i.json : ""))
      },
    })

    emitState = (payload) => {
      void rpcReg.events.emit("stateChanged", toJson(payload)).catch(() => {})
    }
    emitLibrary = (payload) => {
      void rpcReg.events.emit("libraryChanged", toJson(payload)).catch(() => {})
    }

    const commandReg = await ctx.command.transform((editor) => {
      editor.add({
        name: COMMAND_NAME,
        description: `Manage ${DISPLAY_NAME} (status | toggle | on | off | next | scan | shader <id> | preset <id>).`,
        execute: async ({ prompt }) => {
          const raw = extractCommandArgs(prompt)
          const [action = "status", arg = ""] = raw.split(/\s+/)
          const cmd = action.toLowerCase()

          if (cmd === "toggle") {
            const curr = service.getState().config.enabled
            service.updateSettings({ enabled: !curr })
            return
          }
          if (cmd === "on") {
            service.updateSettings({ enabled: true, paused: false })
            return
          }
          if (cmd === "off") {
            service.updateSettings({ enabled: false })
            return
          }
          if (cmd === "pause") {
            service.updateSettings({ paused: true })
            return
          }
          if (cmd === "resume") {
            service.updateSettings({ paused: false })
            return
          }
          if (cmd === "next") {
            service.nextWallpaper()
            return
          }
          if (cmd === "scan") {
            service.scanLibrary()
            return
          }
          if (cmd === "shader" && arg) {
            const valid = BUILT_IN_SHADERS.some((s) => s.id === arg)
            if (valid) service.selectWallpaper(`shader:${arg}`)
            return
          }
          if (cmd === "preset" && arg) {
            service.applyPreset(arg)
          }
        },
      })
    })

    return async () => {
      service.dispose()
      await commandReg.dispose()
      await rpcReg.dispose()
    }
  },
})
