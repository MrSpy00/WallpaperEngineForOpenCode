import { Plugin } from "@opencode/plugin/tui"
import { COMMAND_PREFIX, DISPLAY_NAME, PLUGIN_ID } from "./core/meta.js"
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
      const res = await clientAny.rpc.call({ id: PLUGIN_ID, method, input })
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
  id: PLUGIN_ID,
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
        title: `${DISPLAY_NAME} Preset`,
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
      name: `${COMMAND_PREFIX}-studio`,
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
            <text>{`Commands: /${COMMAND_PREFIX}-next  |  /${COMMAND_PREFIX}-toggle  |  /${COMMAND_PREFIX}-preset`}</text>
          </box>
        )
      },
    })

    // Register Keymap / Slash Commands
    context.keymap.layer(() => ({
      commands: [
        {
          id: `${COMMAND_PREFIX}.studio`,
          title: `${DISPLAY_NAME}: Open Studio`,
          description: `Open ${DISPLAY_NAME} TUI dashboard`,
          group: DISPLAY_NAME,
          palette: true,
          slash: { name: `${COMMAND_PREFIX}-studio` },
          run: () => {
            void refreshFromServer()
            context.ui.router.navigate({ type: "plugin", name: `${COMMAND_PREFIX}-studio` })
          },
        },
        {
          id: `${COMMAND_PREFIX}.next`,
          title: `${DISPLAY_NAME}: Next Wallpaper`,
          group: DISPLAY_NAME,
          palette: true,
          slash: { name: `${COMMAND_PREFIX}-next` },
          run: async () => {
            await cycleWallpaper()
          },
        },
        {
          id: `${COMMAND_PREFIX}.toggle`,
          title: `${DISPLAY_NAME}: Toggle On/Off`,
          group: DISPLAY_NAME,
          palette: true,
          slash: { name: `${COMMAND_PREFIX}-toggle` },
          run: async () => {
            await toggleEnabled()
          },
        },
        {
          id: `${COMMAND_PREFIX}.preset`,
          title: `${DISPLAY_NAME}: Pick Preset`,
          group: DISPLAY_NAME,
          palette: true,
          slash: { name: `${COMMAND_PREFIX}-preset` },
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
          ? `Wallpaper: ${store.config.shaderPreset} ${Math.round(store.config.appearance.opacity * 100)}%`
          : "Wallpaper: off"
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
