import { Plugin } from "@opencode/plugin/tui"
import { BUILT_IN_PRESETS, BUILT_IN_SHADERS, createDefaultConfig, type WallpaperConfig } from "./core/schema.js"
import { renderTuiBanner } from "./core/tui-art.js"

interface TuiSnapshot {
  config: WallpaperConfig
  totalItems: number
  steamRoots: number
  ffmpeg: boolean
  rpcOnline: boolean
  error: string | null
}

async function callRpc(
  context: Parameters<Parameters<typeof Plugin.define>[0]["setup"]>[0],
  method: string,
  input: Record<string, unknown> = {},
): Promise<Record<string, unknown> | null> {
  try {
    const clientAny = context.client as unknown as {
      rpc?: { call?: (args: { id: string; method: string; input: Record<string, unknown> }) => Promise<unknown> }
    }
    if (clientAny?.rpc && typeof clientAny.rpc.call === "function") {
      const res = await clientAny.rpc.call({ id: "aegis.wallpaper-engine", method, input })
      if (res && typeof res === "object") {
        const maybeData = (res as { data?: unknown }).data
        const unwrapped = maybeData && typeof maybeData === "object" ? maybeData : res
        const maybeOutput = (unwrapped as { output?: unknown }).output
        return (maybeOutput && typeof maybeOutput === "object" ? maybeOutput : unwrapped) as Record<string, unknown>
      }
    }
  } catch {
    // Fallback below
  }
  return null
}

export default Plugin.define({
  id: "aegis.wallpaper-engine",
  async setup(context) {
    const [store, updateStore] = context.storage.store<TuiSnapshot>("state", {
      initial: {
        config: createDefaultConfig(),
        totalItems: BUILT_IN_SHADERS.length,
        steamRoots: 0,
        ffmpeg: false,
        rpcOnline: false,
        error: null,
      },
    })

    const refreshFromServer = async () => {
      const res = await callRpc(context, "getState", {})
      if (!res || !res.config) {
        await updateStore((draft) => {
          draft.rpcOnline = false
        })
        return
      }
      const counts = (res.counts ?? {}) as { total?: number }
      const caps = (res.capabilities ?? {}) as { ffmpeg?: boolean; steamRootCount?: number }
      await updateStore((draft) => {
        draft.config = res.config as WallpaperConfig
        draft.totalItems = typeof counts.total === "number" ? counts.total : BUILT_IN_SHADERS.length
        draft.steamRoots = typeof caps.steamRootCount === "number" ? caps.steamRootCount : 0
        draft.ffmpeg = Boolean(caps.ffmpeg)
        draft.rpcOnline = true
        draft.error = null
      })
    }

    const cycleWallpaper = async () => {
      const res = await callRpc(context, "nextWallpaper", { order: store.config.rotation.order })
      if (res && res.config) {
        await updateStore((draft) => {
          draft.config = res.config as WallpaperConfig
          draft.rpcOnline = true
        })
        context.ui.toast.show({
          message: `Wallpaper: ${store.config.activeId}`,
          variant: "success",
        })
        return
      }
      const idx = BUILT_IN_SHADERS.findIndex((s) => s.id === store.config.shaderPreset)
      const next = BUILT_IN_SHADERS[(idx + 1) % BUILT_IN_SHADERS.length]
      await updateStore((draft) => {
        draft.config.activeId = `shader:${next.id}`
        draft.config.activeKind = "shader"
        draft.config.shaderPreset = next.id
      })
      context.ui.toast.show({ message: `Wallpaper shader: ${next.name}`, variant: "info" })
    }

    const toggleEnabled = async () => {
      const nextEnabled = !store.config.enabled
      const res = await callRpc(context, "updateSettings", { patch: { enabled: nextEnabled } })
      if (res && res.config) {
        await updateStore((draft) => {
          draft.config = res.config as WallpaperConfig
          draft.rpcOnline = true
        })
      } else {
        await updateStore((draft) => {
          draft.config.enabled = nextEnabled
        })
      }
      context.ui.toast.show({
        message: `Wallpaper Engine ${nextEnabled ? "enabled" : "disabled"}`,
        variant: nextEnabled ? "success" : "info",
      })
    }

    const openPresetPicker = async () => {
      const chosen = await context.ui.dialog.select<string>({
        title: "aegis wallpaper preset",
        placeholder: "Choose a preset...",
        options: BUILT_IN_PRESETS.map((p) => ({
          title: p.name,
          value: p.id,
          description: p.description,
        })),
      })
      if (!chosen) return
      const res = await callRpc(context, "applyPreset", { id: chosen })
      if (res && res.config) {
        await updateStore((draft) => {
          draft.config = res.config as WallpaperConfig
          draft.rpcOnline = true
        })
      }
      const found = BUILT_IN_PRESETS.find((p) => p.id === chosen)
      context.ui.toast.show({ message: `Preset applied: ${found?.name ?? chosen}`, variant: "success" })
    }

    // Register Studio Route
    const unregisterRoute = context.ui.router.register({
      name: "aegis-wallpaper-studio",
      render: () => {
        const c = store.config
        const banner = renderTuiBanner(c.activeKind, c.shaderPreset, c.activeId, 68, 5)
        return (
          <box flexDirection="column" padding={1} gap={1}>
            <text>{banner}</text>
            <text>
              {`Status: ${c.enabled ? (c.paused ? "PAUSED" : "ENABLED") : "DISABLED"}  |  Active: ${c.activeId}  |  RPC: ${store.rpcOnline ? "ONLINE" : "LOCAL"}`}
            </text>
            <text>
              {`Region: ${c.appearance.region}  |  Mode: ${c.appearance.compositeMode}  |  Opacity: ${Math.round(c.appearance.opacity * 100)}%  |  Blur: ${c.appearance.blur}px`}
            </text>
            <text>
              {`Library: ${store.totalItems} items  |  Steam roots: ${store.steamRoots}  |  ffmpeg: ${store.ffmpeg ? "READY" : "MISSING"}`}
            </text>
            <text>{"Commands: /aegis-wallpaper-next  |  /aegis-wallpaper-toggle  |  /aegis-wallpaper-preset"}</text>
          </box>
        )
      },
    })

    // Register Keymap / Slash Commands
    context.keymap.layer(() => ({
      commands: [
        {
          id: "aegis-wallpaper.studio",
          title: "Wallpaper Engine: Open Studio",
          description: "Open aegis wallpaper engine TUI dashboard",
          group: "aegis wallpaper",
          palette: true,
          slash: { name: "aegis-wallpaper-studio" },
          run: () => {
            void refreshFromServer()
            context.ui.router.navigate({ type: "plugin", name: "aegis-wallpaper-studio" })
          },
        },
        {
          id: "aegis-wallpaper.next",
          title: "Wallpaper Engine: Next Wallpaper",
          group: "aegis wallpaper",
          palette: true,
          slash: { name: "aegis-wallpaper-next" },
          run: async () => {
            await cycleWallpaper()
          },
        },
        {
          id: "aegis-wallpaper.toggle",
          title: "Wallpaper Engine: Toggle On/Off",
          group: "aegis wallpaper",
          palette: true,
          slash: { name: "aegis-wallpaper-toggle" },
          run: async () => {
            await toggleEnabled()
          },
        },
        {
          id: "aegis-wallpaper.preset",
          title: "Wallpaper Engine: Pick Preset",
          group: "aegis wallpaper",
          palette: true,
          slash: { name: "aegis-wallpaper-preset" },
          run: async () => {
            await openPresetPicker()
          },
        },
      ],
    }))

    // Subtle home footer status badge
    const unregisterStatus = context.ui.slot({
      append: "home.footer.status",
      render: () => {
        if (!store.config.ui.tuiStatusBadge) return null
        const label = store.config.enabled
          ? `WP: ${store.config.shaderPreset} ${Math.round(store.config.appearance.opacity * 100)}%`
          : "WP: off"
        return <text>{label}</text>
      },
    })

    // Opt-in ambient banner on home footer only (never intrudes in active coding sessions)
    const unregisterBanner = context.ui.slot({
      append: "home.footer",
      render: () => {
        if (!store.config.enabled || !store.config.ui.tuiHomeBanner) return null
        const banner = renderTuiBanner(store.config.activeKind, store.config.shaderPreset, store.config.activeId, 64, 3)
        return <text>{banner}</text>
      },
    })

    void refreshFromServer()

    return () => {
      unregisterBanner()
      unregisterStatus()
      unregisterRoute()
    }
  },
})
