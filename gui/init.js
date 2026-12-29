// Wallpaper Engine For OpenCode — OpenCode Desktop GUI entry (Contract 1.22+, CommonJS).

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");
const { detectCapabilities, scheduleDelay, scheduleInterval, safeWarn, unwrapRpcResponse } = require("./compat");
const {
  PLUGIN_ID,
  SETTINGS_PAGE_ID,
  TITLEBAR_ITEM_ID,
  TITLEBAR_ANCHOR_KEY,
  PRESET_FORMAT,
  PRESET_EXPORT_FILENAME,
  DEFAULT_EXPORT_PRESET_NAME,
  BUILT_IN_SHADERS,
  BUILT_IN_PRESETS,
  defaultConfig,
  mergeConfig,
} = require("./constants");
const { createShaderBridge } = require("./shader-bridge");
const { createThumbCache } = require("./thumb-cache");
const { createSettingsUi } = require("./settings-ui");
const { createQuickPopover } = require("./quick-popover");

const TOAST_VARIANT_MAP = {
  default: "default",
  info: "default",
  warning: "default",
  success: "success",
  error: "error",
  loading: "loading",
};

const SECTION_RESET_KEYS = {
  glass: [
    "region", "compositeMode", "opacity", "sidebarOpacity", "blur",
    "textProtection", "scrimOpacity", "scrimColor", "tintColor", "tintStrength",
    "glassSpecular", "settingsYield", "settingsYieldFactor", "crossfadeMs",
  ],
  geometry: [
    "fit", "anchor", "zoom", "aspectScaleX", "aspectScaleY",
    "panX", "panY", "rotationDeg", "flipX", "flipY",
  ],
  shape: [
    "maskShape", "maskRadius", "maskSoftness", "maskInset", "frameBorderGlow",
  ],
  grading: [
    "brightness", "contrast", "saturation", "gamma", "temperature",
    "hueShift", "vignette", "vignetteRadius", "vignetteSoftness",
    "chromaticAberration", "grain", "crtScanlines",
  ],
  shader: [
    "shaderSpeed", "shaderScale", "shaderComplexity",
    "shaderColorMode", "shaderPrimaryColor", "shaderSecondaryColor",
  ],
};

module.exports = plugin.defineWindow((ctx) => {
  const caps = detectCapabilities(ctx);
  const { Store, Server, Theme, App, Workspace, System, Toast, I18n, Popover, Layout } = caps.services;
  const changed = ctx.CreateSignal();

  const t = (key, args) => {
    try {
      if (I18n && typeof I18n.T === "function") return I18n.T(key, args);
    } catch (_err) {
      // ignore
    }
    return key;
  };

  const configStore = Store ? Store.Value("config", defaultConfig()) : null;
  const presetsStore = Store ? Store.Value("presets", []) : null;
  const localLibStore = Store ? Store.Value("localLibrary", []) : null;

  const builtInShaderItems = BUILT_IN_SHADERS.map((s) => ({
    id: `shader:${s.id}`,
    title: s.name,
    kind: "shader",
    source: "builtin",
    tags: ["shader"],
  }));

  const state = {
    config: mergeConfig(defaultConfig(), configStore ? configStore.Get() : {}),
    items: [...builtInShaderItems, ...((localLibStore && localLibStore.Get()) || [])],
    presets: [...BUILT_IN_PRESETS, ...((presetsStore && presetsStore.Get()) || [])],
    rpcOnline: false,
    lastRpcError: null,
    ffmpegAvailable: false,
    revision: 0,
  };

  // Host-owned editors (IME/selection/undo stay native and survive hot reload)
  const editors = {
    search: ctx.CreateEditor(""),
    url: ctx.CreateEditor(""),
    presetName: ctx.CreateEditor(""),
    presetImport: ctx.CreateEditor(""),
    tintColor: ctx.CreateEditor(state.config.appearance.tintColor || "#7c3aed"),
    scrimColor: ctx.CreateEditor(state.config.appearance.scrimColor || "auto"),
    shaderPrimary: ctx.CreateEditor(state.config.appearance.shaderPrimaryColor || "#38bdf8"),
    shaderSecondary: ctx.CreateEditor(state.config.appearance.shaderSecondaryColor || "#a78bfa"),
  };

  function syncColorEditors() {
    const a = state.config.appearance;
    editors.tintColor.SetText(a.tintColor || "#7c3aed");
    editors.scrimColor.SetText(a.scrimColor || "auto");
    editors.shaderPrimary.SetText(a.shaderPrimaryColor || "#38bdf8");
    editors.shaderSecondary.SetText(a.shaderSecondaryColor || "#a78bfa");
  }

  function editorsVersion() {
    return [
      editors.search.Version(),
      editors.url.Version(),
      editors.presetName.Version(),
      editors.presetImport.Version(),
      editors.tintColor.Version(),
      editors.scrimColor.Version(),
      editors.shaderPrimary.Version(),
      editors.shaderSecondary.Version(),
    ].join(":");
  }

  let cancelRotation = null;
  let cancelPendingScan = null;
  let disposed = false;

  function redraw() {
    state.revision += 1;
    changed.Fire();
  }

  function showToast(title, variant) {
    if (Toast && typeof Toast.Show === "function") {
      try {
        const mapped = TOAST_VARIANT_MAP[variant] || "default";
        Toast.Show({ title, variant: mapped });
      } catch (_err) {
        // ignore
      }
    }
  }

  function renderFallback(key, label) {
    return ui.frame(
      { key, direction: "row", pad: 10, gap: 8, radius: 8, border: "border-weak", fill: "surface-1", align: "center" },
      [
        ui.icon("wallpaper", { size: 16, color: "icon-weak" }),
        ui.text(label || t("errors.renderFallback"), { size: 12, weight: "regular", color: "text-weak" }),
      ],
    );
  }

  function safeRender(key, build) {
    try {
      return build();
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      safeWarn(`render error in ${key}: ${msg}`);
      if (key === "pill") return null;
      const shortMsg = msg ? ` — ${msg.slice(0, 120)}` : "";
      return renderFallback(`we-err-${key}`, `${t("errors.renderFallback")} (${key})${shortMsg}`);
    }
  }

  const bridge = createShaderBridge(
    caps,
    () => state.config,
    () => redraw(),
  );

  function persistLocalConfig() {
    if (configStore && typeof configStore.Set === "function") {
      try {
        configStore.Set(state.config);
      } catch (_err) {
        // ignore
      }
    }
  }

  function syncRotationTimer() {
    if (cancelRotation) {
      cancelRotation();
      cancelRotation = null;
    }
    if (!state.config.rotation.enabled) return;
    const ms = Math.max(60_000, Math.round((state.config.rotation.intervalMinutes || 30) * 60_000));
    cancelRotation = scheduleInterval(ms, () => {
      if (!disposed && state.config.enabled && !state.config.paused) {
        void actions.nextWallpaper(state.config.rotation.order);
      }
    });
  }

  async function rpcCall(method, input) {
    if (!caps.features.rpc) {
      state.rpcOnline = false;
      state.lastRpcError = "server-rpc capability unavailable";
      return null;
    }
    const attempts = [undefined, { server: "local" }];
    let lastErr = "rpc request failed";
    for (let i = 0; i < attempts.length; i += 1) {
      try {
        const res = attempts[i]
          ? await Server.RpcAsync(PLUGIN_ID, method, input || {}, attempts[i])
          : await Server.RpcAsync(PLUGIN_ID, method, input || {});
        const unwrapped = unwrapRpcResponse(res);
        if (unwrapped.ok && unwrapped.data && typeof unwrapped.data === "object") {
          state.rpcOnline = true;
          state.lastRpcError = null;
          return unwrapped.data;
        }
        lastErr = unwrapped.error || `HTTP ${unwrapped.status || 0}`;
        // Retry with explicit local server only when window has no active server / 404
        if (unwrapped.status !== 0 && unwrapped.status !== 404) {
          break;
        }
      } catch (err) {
        lastErr = err && err.message ? err.message : String(err);
      }
    }
    state.rpcOnline = false;
    state.lastRpcError = lastErr;
    return null;
  }

  function mergeLibraryItems(serverItems) {
    const localItems = (localLibStore && localLibStore.Get()) || [];
    const seen = new Set(serverItems.map((i) => i.id));
    state.items = [...serverItems, ...localItems.filter((i) => !seen.has(i.id))];
  }

  function buildPresetExportJson() {
    return JSON.stringify(
      {
        format: PRESET_FORMAT,
        schemaVersion: 1,
        name: editors.presetName.Text().trim() || DEFAULT_EXPORT_PRESET_NAME,
        activeKind: state.config.activeKind === "shader" ? "shader" : undefined,
        shaderPreset: state.config.shaderPreset,
        appearance: state.config.appearance,
        performance: state.config.performance,
      },
      null,
      2,
    );
  }

  async function syncFromServer() {
    const st = await rpcCall("getState", {});
    if (st && st.config) {
      state.config = mergeConfig(state.config, st.config);
      persistLocalConfig();
      syncColorEditors();
      if (Array.isArray(st.presets)) state.presets = st.presets;
      if (st.capabilities) state.ffmpegAvailable = Boolean(st.capabilities.ffmpeg);
    }
    const list = await rpcCall("listWallpapers", {});
    if (list && Array.isArray(list.items) && list.items.length > builtInShaderItems.length) {
      mergeLibraryItems(list.items);
    } else if (state.rpcOnline) {
      // Automatically scan Steam Wallpaper Engine library & custom folders on first sync
      const scanned = await rpcCall("scanLibrary", {});
      if (scanned && Array.isArray(scanned.items)) {
        mergeLibraryItems(scanned.items);
      } else if (list && Array.isArray(list.items)) {
        mergeLibraryItems(list.items);
      }
    }
    const activeItem = state.items.find((i) => i.id === state.config.activeId);
    if (activeItem) await bridge.loadAssetForItem(activeItem);
    else bridge.apply(false);
    syncRotationTimer();
    redraw();
  }

  const actions = {
    redraw,
    getRuntime: () => bridge.getRuntime(),
    reloadShader: () => bridge.reloadShader(),
    reloadActiveAsset: () => {
      const activeItem = state.items.find((i) => i.id === state.config.activeId);
      if (activeItem) void bridge.loadAssetForItem(activeItem);
    },
    /**
     * Patches config. When `liveDragOnly` is true (during continuous slider drag),
     * updates in-memory state + GPU uniforms directly with ZERO SQLite/RPC/timer churn.
     */
    patchConfig: (patch, persistRpc, applyShader, liveDragOnly) => {
      state.config = mergeConfig(state.config, patch);
      if (liveDragOnly) {
        bridge.updateUniformsOnly(state.config);
        redraw();
        return;
      }
      persistLocalConfig();
      if (applyShader) bridge.apply(false);
      if (patch && patch.rotation) syncRotationTimer();
      redraw();
      if (persistRpc && caps.features.rpc) {
        void rpcCall("updateSettings", { patch });
      }
    },
    applyFullSharp: () => {
      actions.patchConfig({
        enabled: true,
        appearance: {
          fit: "fill",
          anchor: "center",
          zoom: 1.0,
          aspectScaleX: 1.0,
          aspectScaleY: 1.0,
          panX: 0,
          panY: 0,
          rotationDeg: 0,
          flipX: false,
          flipY: false,
          maskShape: "none",
          maskInset: 0,
          frameBorderGlow: 0,
          blur: 0,
          vignette: 0.15,
        },
        performance: {
          maxImageDimension: 2560,
        },
      }, true, true, false);
      const activeItem = state.items.find((i) => i.id === state.config.activeId);
      if (activeItem) void bridge.loadAssetForItem(activeItem);
      showToast(t("actions.fitSharp"), "success");
    },
    resetSection: (section) => {
      const d = defaultConfig();
      if (section === "all") {
        actions.resetDefaults();
        return;
      }
      const keys = SECTION_RESET_KEYS[section];
      if (!keys) return;
      const appearancePatch = {};
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i];
        appearancePatch[k] = d.appearance[k];
      }
      state.config = mergeConfig(state.config, { appearance: appearancePatch });
      syncColorEditors();
      persistLocalConfig();
      bridge.apply(false);
      redraw();
      if (caps.features.rpc) {
        void rpcCall("updateSettings", { patch: { appearance: appearancePatch } });
      }
      showToast(t("actions.sectionReset"), "success");
    },
    selectItem: async (item) => {
      if (!item) return;
      const patch = {
        enabled: true,
        paused: false,
        activeId: item.id,
        activeKind: item.kind,
      };
      if (item.kind === "shader") {
        patch.shaderPreset = item.id.replace(/^shader:/, "");
      }
      state.config = mergeConfig(state.config, patch);
      persistLocalConfig();
      await bridge.loadAssetForItem(item);
      redraw();
      if (caps.features.rpc && item.source !== "gui-local") {
        void rpcCall("selectWallpaper", { id: item.id });
      }
    },
    setThemeWallpaper: (scheme) => {
      const key = scheme === "light" ? "lightWallpaperId" : "darkWallpaperId";
      actions.patchConfig({ [key]: state.config.activeId }, true, false, false);
      showToast(`${scheme === "light" ? "light" : "dark"}: ${state.config.activeId}`, "success");
    },
    nextWallpaper: async (order) => {
      if (caps.features.rpc) {
        const res = await rpcCall("nextWallpaper", { order: order || state.config.rotation.order });
        if (res && res.ok && res.activeItem) {
          state.config = mergeConfig(state.config, res.config);
          persistLocalConfig();
          await bridge.loadAssetForItem(res.activeItem);
          redraw();
          return;
        }
      }
      const hidden = new Set(state.config.library.hiddenIds || []);
      const pool = state.items.filter((i) => !hidden.has(i.id));
      if (pool.length === 0) return;
      const idx = pool.findIndex((i) => i.id === state.config.activeId);
      const next = order === "shuffle"
        ? pool[Math.floor(Math.random() * pool.length)]
        : pool[(idx + 1) % pool.length];
      await actions.selectItem(next);
    },
    scanLibrary: async () => {
      const res = await rpcCall("scanLibrary", {});
      if (res && Array.isArray(res.items)) {
        mergeLibraryItems(res.items);
        if (thumbCache && typeof thumbCache.clearFailed === "function") thumbCache.clearFailed();
        showToast(`${res.items.length} ${t("library.items")}`, "success");
      } else {
        const reason = state.lastRpcError ? ` (${state.lastRpcError})` : "";
        showToast(`${t("errors.rpcOffline")}${reason}`, "error");
      }
      redraw();
    },
    importDroppedPaths: async (paths) => {
      if (!Array.isArray(paths) || paths.length === 0) return;
      if (!caps.features.rpc) {
        showToast("File drop import requires active server RPC", "default");
        return;
      }
      let firstImported = null;
      let count = 0;
      for (let i = 0; i < paths.length; i += 1) {
        const res = await rpcCall("importLocalFile", { filePath: paths[i] });
        if (res && res.ok && res.item) {
          if (!firstImported) firstImported = res.item;
          count += 1;
        }
      }
      if (count > 0) {
        await actions.scanLibrary();
        if (firstImported) await actions.selectItem(firstImported);
        showToast(`${count} ${t("library.items")}`, "success");
      } else {
        showToast("No supported image or video files found in drop", "error");
      }
    },
    pickAndImportFile: async () => {
      if (!caps.features.filePicker) return;
      try {
        const picked = await Workspace.PickFileAsync({ multiple: false });
        if (!picked || picked.length === 0) return;
        await actions.importDroppedPaths(picked);
      } catch (err) {
        showToast(String(err && err.message ? err.message : err), "error");
      }
    },
    pickAndAddFolder: async () => {
      if (!caps.features.dirPicker) return;
      try {
        const dir = await Workspace.PickDirectoryAsync({});
        if (!dir) return;
        const folders = Array.from(new Set([...(state.config.library.customFolders || []), dir]));
        actions.patchConfig({ library: { customFolders: folders } }, true, false, false);
        if (cancelPendingScan) cancelPendingScan();
        cancelPendingScan = scheduleDelay(250, () => {
          if (!disposed) void actions.scanLibrary();
        });
      } catch (_err) {
        // cancelled
      }
    },
    removeItem: async (item) => {
      if (!item) return;
      if (item.source === "gui-local") {
        const nextLocal = ((localLibStore && localLibStore.Get()) || []).filter((i) => i.id !== item.id);
        if (localLibStore) localLibStore.Set(nextLocal);
        state.items = state.items.filter((i) => i.id !== item.id);
        redraw();
        return;
      }
      if (item.source === "local" && caps.features.rpc) {
        const res = await rpcCall("removeImported", { id: item.id });
        if (res && res.ok) {
          await actions.scanLibrary();
          showToast("Removed imported wallpaper", "success");
        }
      }
    },
    addUrlItem: (url) => {
      if (!/^https?:\/\//i.test(url)) {
        showToast("Only http:// or https:// URLs are supported", "error");
        return;
      }
      const id = `url:${Date.now().toString(36)}`;
      const item = { id, title: url.split("/").pop() || "Web Image", kind: "url", source: "gui-local", url, tags: ["url"] };
      const localItems = [...((localLibStore && localLibStore.Get()) || []), item];
      if (localLibStore) localLibStore.Set(localItems);
      state.items = [...state.items, item];
      void actions.selectItem(item);
    },
    toggleFavorite: (id) => {
      const set = new Set(state.config.library.favoriteIds || []);
      if (set.has(id)) set.delete(id); else set.add(id);
      actions.patchConfig({ library: { favoriteIds: Array.from(set) } }, true, false, false);
    },
    toggleHidden: (id) => {
      const set = new Set(state.config.library.hiddenIds || []);
      if (set.has(id)) set.delete(id); else set.add(id);
      actions.patchConfig({ library: { hiddenIds: Array.from(set) } }, true, false, false);
    },
    savePreset: async (name) => {
      if (caps.features.rpc) {
        const res = await rpcCall("savePreset", { name });
        if (res && res.ok && Array.isArray(res.presets)) {
          state.presets = res.presets;
          showToast(`${name}`, "success");
          redraw();
          return;
        }
      }
      const custom = {
        id: `custom:${Date.now().toString(36)}`,
        name,
        builtIn: false,
        activeKind: state.config.activeKind === "shader" ? "shader" : undefined,
        shaderPreset: state.config.shaderPreset,
        appearance: Object.assign({}, state.config.appearance),
      };
      const saved = [...((presetsStore && presetsStore.Get()) || []), custom];
      if (presetsStore) presetsStore.Set(saved);
      state.presets = [...BUILT_IN_PRESETS, ...saved];
      redraw();
    },
    applyPreset: async (id) => {
      const preset = state.presets.find((p) => p.id === id);
      if (!preset) return;
      const patch = { enabled: true, appearance: preset.appearance };
      if (preset.performance) patch.performance = preset.performance;
      if (preset.shaderPreset) {
        patch.shaderPreset = preset.shaderPreset;
        if (preset.activeKind === "shader") {
          patch.activeKind = "shader";
          patch.activeId = `shader:${preset.shaderPreset}`;
        }
      }
      actions.patchConfig(patch, true, true, false);
      syncColorEditors();
      if (caps.features.rpc) void rpcCall("applyPreset", { id });
      showToast(`${preset.name}`, "success");
    },
    deletePreset: async (id) => {
      if (caps.features.rpc) {
        const res = await rpcCall("deletePreset", { id });
        if (res && res.ok && Array.isArray(res.presets)) {
          state.presets = res.presets;
          redraw();
          return;
        }
      }
      const remaining = ((presetsStore && presetsStore.Get()) || []).filter((p) => p.id !== id);
      if (presetsStore) presetsStore.Set(remaining);
      state.presets = [...BUILT_IN_PRESETS, ...remaining];
      redraw();
    },
    copyPresetJson: () => {
      if (caps.features.clipboard) {
        System.CopyText(buildPresetExportJson());
        showToast("Preset JSON copied to clipboard", "success");
      }
    },
    savePresetToFile: async () => {
      if (!caps.features.saveFileAs) return;
      try {
        const ok = await Workspace.SaveFileAsAsync(PRESET_EXPORT_FILENAME, buildPresetExportJson());
        if (ok) showToast("Preset saved to file", "success");
      } catch (err) {
        showToast(String(err && err.message ? err.message : err), "error");
      }
    },
    importPresetJson: async (jsonText) => {
      if (caps.features.rpc) {
        const res = await rpcCall("importPreset", { json: jsonText });
        if (res && res.ok && Array.isArray(res.presets)) {
          state.presets = res.presets;
          showToast("Preset imported", "success");
          redraw();
          return;
        }
        if (res && res.error) {
          showToast(res.error, "error");
          return;
        }
      }
      try {
        const parsed = JSON.parse(jsonText);
        if (!parsed || typeof parsed !== "object") throw new Error("Invalid preset JSON");
        const p = {
          id: `custom:imp-${Date.now().toString(36)}`,
          name: parsed.name || "imported",
          builtIn: false,
          shaderPreset: parsed.shaderPreset,
          appearance: parsed.appearance || {},
        };
        const saved = [...((presetsStore && presetsStore.Get()) || []), p];
        if (presetsStore) presetsStore.Set(saved);
        state.presets = [...BUILT_IN_PRESETS, ...saved];
        showToast("Preset imported locally", "success");
        redraw();
      } catch (err) {
        showToast(String(err && err.message ? err.message : err), "error");
      }
    },
    resetDefaults: () => {
      state.config = defaultConfig();
      syncColorEditors();
      persistLocalConfig();
      bridge.apply(true);
      syncRotationTimer();
      redraw();
      if (caps.features.rpc) void rpcCall("updateSettings", { patch: defaultConfig() });
    },
  };

  const thumbCache = createThumbCache({ caps, onUpdate: () => redraw() });
  const settingsUi = createSettingsUi({ ui, t, state, actions, caps, editors, thumbCache });
  const quickPopover = createQuickPopover({ ui, t, state, actions, caps });

  // Register Popover
  ctx.AddPopover({
    id: "quick",
    title: t("nav.brandTitle"),
    width: 324,
    render: (view) => view.Memo("quick", `${state.revision}`, () => safeRender("quick", () => quickPopover.renderPopover(view))),
  });

  // Register Settings Page
  ctx.AddSettingsPage({
    id: SETTINGS_PAGE_ID,
    title: t("nav.title"),
    description: t("nav.description"),
    icon: "wallpaper",
    render: (view) => view.Memo(
      "studio",
      `${state.revision}:${editorsVersion()}:${settingsUi.thumbVersion()}`,
      () => safeRender("studio", () => settingsUi.render(view)),
    ),
    renderActions: (view) => view.Memo("studio-actions", `${state.config.enabled}:${state.revision}`, () => safeRender("studio-actions", () => settingsUi.renderActions(view))),
  });

  function isQuickOpen() {
    if (!caps.features.popoverIsOpen) return false;
    try {
      return Boolean(Popover.IsOpen("quick"));
    } catch (_err) {
      return false;
    }
  }

  function pillText(style, enabled, paused) {
    if (style === "icon") return "";
    if (style === "status") {
      if (!enabled) return t("pill.statusOff");
      if (paused) return t("pill.statusPaused");
      return t("pill.statusOn");
    }
    if (!enabled) return t("pill.labelOff");
    if (paused) return t("pill.labelPaused");
    return t("pill.label");
  }

  // Native TitlebarItem anchor key is derived in constants.js from DESKTOP_PLUGIN_ID + TITLEBAR_ITEM_ID.

  function openQuickControls() {
    const anchorSpec = {
      id: "quick",
      anchorKey: TITLEBAR_ANCHOR_KEY,
      triggerKey: TITLEBAR_ANCHOR_KEY,
      side: "bottom",
      align: "end",
      gap: 6,
    };
    if (caps.features.popoverToggle) {
      try {
        Popover.Toggle(anchorSpec);
        return;
      } catch (err) {
        safeWarn(`Popover.Toggle failed: ${err && err.message ? err.message : String(err)}`);
      }
    }
    if (caps.features.popover) {
      try {
        Popover.Open(anchorSpec);
        return;
      } catch (err) {
        safeWarn(`Popover.Open failed: ${err && err.message ? err.message : String(err)}`);
      }
    }
    if (Layout && typeof Layout.OpenSettings === "function") {
      Layout.OpenSettings(SETTINGS_PAGE_ID);
    }
  }

  // Register native TitlebarItem pill (always kept in top titlebar across Top-Tabs & Side-Tabs).
  // Host natively handles hit-testing, no_window_drag, hover expansion, and popover owner tracking.
  if (typeof ctx.AddTitlebarItem === "function") {
    ctx.AddTitlebarItem({
      id: TITLEBAR_ITEM_ID,
      alwaysInTitlebar: true,
      show: () => {
        if (!state.config.ui.showTitlebarPill) return null;
        const open = isQuickOpen();
        const style = state.config.ui.titlebarPillStyle || "compact";
        return {
          label: pillText(style, state.config.enabled, state.config.paused),
          title: t("pill.tooltip"),
          icon: "wallpaper",
          pressed: open,
        };
      },
      run: () => {
        openQuickControls();
      },
    });
  } else {
    ctx.AddSlot({
      id: "titlebar-pill",
      at: "titlebar.end",
      render: (view) => {
        if (!state.config.ui.showTitlebarPill) return null;
        const open = isQuickOpen();
        const style = state.config.ui.titlebarPillStyle || "compact";
        const memoVer = `${state.config.enabled}:${state.config.paused}:${style}:${open}`;
        return view.Memo("pill", memoVer, () => safeRender("pill", () =>
          ui.button({
            key: TITLEBAR_ANCHOR_KEY,
            variant: open ? "neutral" : "ghost",
            size: "small",
            icon: "wallpaper",
            text: pillText(style, state.config.enabled, state.config.paused) || undefined,
            label: t("pill.tooltip"),
            help: t("pill.tooltip"),
            pressed: open,
            menuTrigger: true,
            onPress: view.Handler(() => { openQuickControls(); }),
          }),
        ));
      },
    });
  }

  // Register Palette / Keybind Commands
  ctx.AddCommand({
    id: "toggle",
    title: t("cmd.toggle"),
    run: () => actions.patchConfig({ enabled: !state.config.enabled }, true, true, false),
  });
  ctx.AddCommand({
    id: "pause",
    title: t("cmd.pause"),
    run: () => actions.patchConfig({ paused: !state.config.paused }, true, true, false),
  });
  ctx.AddCommand({
    id: "next",
    title: t("cmd.next"),
    run: () => { void actions.nextWallpaper("sequential"); },
  });
  ctx.AddCommand({
    id: "random",
    title: t("cmd.random"),
    run: () => { void actions.nextWallpaper("shuffle"); },
  });
  ctx.AddCommand({
    id: "open-studio",
    title: t("cmd.openStudio"),
    run: () => {
      if (Layout && typeof Layout.OpenSettings === "function") Layout.OpenSettings(SETTINGS_PAGE_ID);
    },
  });

  // Wire host & editor signals defensively
  const conns = [];
  conns.push(editors.search.Changed.Connect(() => redraw()));
  conns.push(editors.url.Submitted.Connect((text) => {
    const val = (text || "").trim();
    if (val) {
      actions.addUrlItem(val);
      editors.url.SetText("");
    }
  }));
  conns.push(editors.presetName.Submitted.Connect((text) => {
    const val = (text || "").trim();
    if (val) {
      void actions.savePreset(val);
      editors.presetName.SetText("");
    }
  }));

  if (ctx.FocusChanged && typeof ctx.FocusChanged.Connect === "function") {
    conns.push(ctx.FocusChanged.Connect((focused) => bridge.setFocused(focused)));
  }
  if (caps.features.visibility) {
    conns.push(App.VisibilityChanged.Connect((visible) => bridge.setVisible(visible)));
  }
  if (App && App.ReducedMotionChanged && typeof App.ReducedMotionChanged.Connect === "function") {
    conns.push(App.ReducedMotionChanged.Connect((rm) => bridge.setReducedMotion(rm)));
  }
  if (App && App.RouteChanged && typeof App.RouteChanged.Connect === "function") {
    conns.push(App.RouteChanged.Connect(() => bridge.apply(false)));
  }
  if (Theme && Theme.Changed && typeof Theme.Changed.Connect === "function") {
    conns.push(Theme.Changed.Connect(() => {
      if (state.config.autoThemeFollow) {
        const wantId = Theme.IsDark() ? state.config.darkWallpaperId : state.config.lightWallpaperId;
        const target = state.items.find((i) => i.id === wantId);
        if (target && target.id !== state.config.activeId) {
          void actions.selectItem(target);
          return;
        }
      }
      bridge.apply(false);
    }));
  }

  // Initial draw + async Server RPC sync
  bridge.apply(true);
  syncRotationTimer();
  void syncFromServer();

  ctx.Disposing.Connect(() => {
    disposed = true;
    if (cancelRotation) {
      cancelRotation();
      cancelRotation = null;
    }
    if (cancelPendingScan) {
      cancelPendingScan();
      cancelPendingScan = null;
    }
    for (let i = 0; i < conns.length; i += 1) {
      try {
        if (conns[i] && typeof conns[i].Disconnect === "function") conns[i].Disconnect();
      } catch (_err) {
        // ignore
      }
    }
    thumbCache.dispose();
    bridge.dispose();
  });
});
