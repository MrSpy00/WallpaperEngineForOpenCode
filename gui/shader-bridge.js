// Manages Rune WGSL shader lifecycle, live uniform updates, dual-texture crossfade, and video streaming.
// Uses native off-thread `Images.Load("data:...", { maxSize })` for static images & previews so
// JS never runs multi-megabyte base64 loops (eliminating Desktop's 250ms watchdog crash).

const { packUniforms, base64ToBytesAsync } = require("./constants");
const { scheduleInterval, unwrapRpcResponse, yieldToHost } = require("./compat");

function createShaderBridge(caps, getConfig, onStatusChange) {
  const { Shaders, Images, Theme, App, Server } = caps.services;
  const f = caps.features;

  let shaderId = null;
  let uniformIdMain = null;
  let uniformIdSidebar = null;
  const uniformBufMain = new Array(64).fill(0);
  const uniformBufSidebar = new Array(64).fill(0);
  let shaderHandles = [];
  let activeTexId = null;
  let prevTexId = null;
  let videoSurfaceId = null;
  let cancelVideoLoop = null;
  let videoInFlight = false;
  let videoSeq = 0;
  let videoItemId = null;
  let cancelCrossfade = null;
  let cancelImageWatch = null;
  let loadGen = 0;
  let videoReadyGen = -1;
  let crossfadeProgress = 1;
  let lastRegion = null;
  let lastClock = null;
  let disposed = false;

  const runtime = {
    focused: true,
    visible: true,
    reducedMotion: f.reducedMotion ? Boolean(App.ReducedMotion()) : false,
    isSettingsRoute: false,
    isDark: Theme ? Boolean(Theme.IsDark()) : true,
    themeBg: "#0f0f14",
    themeAccent: "#7c3aed",
    texAspect: 16 / 9,
    shaderStatus: "idle",
    activeMode: "shader",
    clockActive: false,
    loadingItemId: null,
    videoFrames: 0,
    lastError: null,
  };

  function readThemeTokens() {
    if (!Theme) return;
    try {
      runtime.isDark = Boolean(Theme.IsDark());
      if (typeof Theme.Resolve === "function") {
        const bg = Theme.Resolve("bg-base");
        if (typeof bg === "string" && bg.startsWith("#")) runtime.themeBg = bg;
        const accent = Theme.Resolve("accent");
        if (typeof accent === "string" && accent.startsWith("#")) runtime.themeAccent = accent;
      }
    } catch (_err) {
      // ignore missing tokens
    }
  }

  function readRoute() {
    if (!f.route) return;
    try {
      const r = App.Route();
      runtime.isSettingsRoute = Boolean(r && r.kind === "settings");
    } catch (_err) {
      runtime.isSettingsRoute = false;
    }
  }

  function shouldAnimateClock(cfg) {
    if (!cfg.enabled || cfg.paused) return false;
    if (cfg.performance.pauseOnBlur && runtime.focused === false) return false;
    if (cfg.performance.pauseOnHidden && runtime.visible === false) return false;
    if (cfg.performance.respectReducedMotion && runtime.reducedMotion === true) return false;
    if (prevTexId && crossfadeProgress < 1) return true;
    if (cfg.activeKind === "shader") return true;
    // Live video wallpapers MUST keep Rune's clock running so updated frames repaint immediately.
    if (cfg.activeKind === "video" || cfg.activeKind === "we-video" || Boolean(videoItemId)) return true;
    return !cfg.performance.idleStaticClock;
  }

  function releaseHandles() {
    for (let i = 0; i < shaderHandles.length; i += 1) {
      try {
        if (shaderHandles[i] && typeof shaderHandles[i].Withdraw === "function") {
          shaderHandles[i].Withdraw();
        }
      } catch (_err) {
        // already withdrawn
      }
    }
    shaderHandles = [];
    lastRegion = null;
    lastClock = null;
  }

  function ensureShaderLoaded() {
    if (!f.shaders) {
      runtime.shaderStatus = "unavailable";
      return false;
    }
    if (!shaderId) {
      try {
        shaderId = Shaders.Load("shaders/wallpaper.wgsl", "fs_main");
      } catch (err) {
        runtime.lastError = String(err && err.message ? err.message : err);
        runtime.shaderStatus = "failed";
        return false;
      }
    }
    if (!shaderId) {
      runtime.shaderStatus = "failed";
      return false;
    }
    if (typeof Shaders.Status === "function") {
      try {
        runtime.shaderStatus = Shaders.Status(shaderId);
      } catch (_err) {
        runtime.shaderStatus = "unknown";
      }
    } else {
      runtime.shaderStatus = "ready";
    }
    if (f.uniforms) {
      if (!uniformIdMain) uniformIdMain = Shaders.Uniforms(new Array(64).fill(0));
      if (!uniformIdSidebar) uniformIdSidebar = Shaders.Uniforms(new Array(64).fill(0));
    }
    return true;
  }

  function buildTargetList(region) {
    if (region === "content-and-sidebar") {
      return [
        { target: "content", isSidebar: false, order: 50 },
        { target: "sidebar", isSidebar: true, order: 50 },
      ];
    }
    if (region === "sidebar") return [{ target: "sidebar", isSidebar: true, order: 50 }];
    if (region === "content") return [{ target: "content", isSidebar: false, order: 50 }];
    if (region === "timeline") return [{ target: "timeline", isSidebar: false, order: 50 }];
    return [{ target: "window", isSidebar: false, order: 50 }];
  }

  function syncUniforms(cfg) {
    const hasTex = Boolean(activeTexId && cfg.activeKind !== "shader");
    runtime.activeMode = hasTex ? cfg.activeKind : "shader";
    const mainArr = packUniforms(cfg, {
      isTexture: hasTex,
      hasCrossfadeTex: Boolean(prevTexId),
      crossfade: crossfadeProgress,
      isSettingsRoute: runtime.isSettingsRoute,
      isSidebar: false,
      focused: runtime.focused,
      visible: runtime.visible,
      reducedMotion: runtime.reducedMotion,
      isDark: runtime.isDark,
      themeBg: runtime.themeBg,
      themeAccent: runtime.themeAccent,
      texAspect: runtime.texAspect,
    }, uniformBufMain);
    const sideArr = packUniforms(cfg, {
      isTexture: hasTex,
      hasCrossfadeTex: Boolean(prevTexId),
      crossfade: crossfadeProgress,
      isSettingsRoute: runtime.isSettingsRoute,
      isSidebar: true,
      focused: runtime.focused,
      visible: runtime.visible,
      reducedMotion: runtime.reducedMotion,
      isDark: runtime.isDark,
      themeBg: runtime.themeBg,
      themeAccent: runtime.themeAccent,
      texAspect: runtime.texAspect,
    }, uniformBufSidebar);

    if (f.uniforms) {
      if (uniformIdMain) Shaders.SetUniforms(uniformIdMain, mainArr, 0);
      if (uniformIdSidebar) Shaders.SetUniforms(uniformIdSidebar, sideArr, 0);
    }
    return { mainArr, sideArr };
  }

  function apply(forceReattach) {
    if (disposed) return;
    readThemeTokens();
    readRoute();
    const cfg = getConfig();
    if (!cfg.enabled) {
      releaseHandles();
      stopVideoLoop();
      runtime.clockActive = false;
      onStatusChange();
      return;
    }

    if (!ensureShaderLoaded()) {
      // Fallback: zero-capability ColorMatrix tint if WGSL shaders unavailable
      if (f.colorFilter && shaderHandles.length === 0) {
        try {
          const h = Shaders.SetWindowFilter("content", {
            brightness: cfg.appearance.brightness,
            contrast: cfg.appearance.contrast,
            saturate: cfg.appearance.saturation,
          }, 10);
          if (h) shaderHandles.push(h);
        } catch (_err) {
          // ignore
        }
      }
      onStatusChange();
      return;
    }

    const wantClock = shouldAnimateClock(cfg);
    runtime.clockActive = wantClock;
    const { mainArr, sideArr } = syncUniforms(cfg);

    const regionKey = cfg.appearance.region;
    const texKey = `${activeTexId || ""}:${prevTexId || ""}`;
    const needReattach = forceReattach || lastRegion !== regionKey || lastClock !== wantClock || shaderHandles.length === 0;
    if (needReattach || texKey !== lastTexKey) {
      releaseHandles();
      lastTexKey = texKey;
      lastRegion = regionKey;
      lastClock = wantClock;

      const textures = [];
      if (activeTexId && cfg.activeKind !== "shader") {
        textures.push({ image: activeTexId, fit: "stretch" });
        if (prevTexId) textures.push({ image: prevTexId, fit: "stretch" });
      }

      const targets = buildTargetList(regionKey);
      for (let i = 0; i < targets.length; i += 1) {
        const t = targets[i];
        const spec = {
          shader: shaderId,
          clock: wantClock,
          pending: "unshaded",
          order: t.order,
        };
        if (f.uniforms) {
          spec.uniformId = t.isSidebar ? uniformIdSidebar : uniformIdMain;
        } else {
          spec.uniforms = t.isSidebar ? sideArr : mainArr;
        }
        if (textures.length > 0) {
          spec.textures = textures;
        }
        try {
          const handle = Shaders.SetWindowShader(t.target, spec);
          if (handle) shaderHandles.push(handle);
        } catch (err) {
          runtime.lastError = String(err && err.message ? err.message : err);
        }
      }
    }
    onStatusChange();
  }

  let lastTexKey = "";

  function updateUniformsOnly(cfg) {
    if (disposed) return;
    const targetCfg = cfg || getConfig();
    if (!targetCfg.enabled) return;
    syncUniforms(targetCfg);
  }

  function startCrossfade(durationMs) {
    if (cancelCrossfade) {
      cancelCrossfade();
      cancelCrossfade = null;
    }
    if (!prevTexId || durationMs <= 0 || runtime.reducedMotion) {
      crossfadeProgress = 1;
      releasePrevTex();
      return;
    }
    crossfadeProgress = 0;
    const startedAt = Date.now();
    cancelCrossfade = scheduleInterval(33, () => {
      if (disposed) {
        if (cancelCrossfade) {
          cancelCrossfade();
          cancelCrossfade = null;
        }
        return;
      }
      const p = Math.min(1, (Date.now() - startedAt) / durationMs);
      crossfadeProgress = p;
      syncUniforms(getConfig());
      if (p >= 1) {
        if (cancelCrossfade) {
          cancelCrossfade();
          cancelCrossfade = null;
        }
        releasePrevTex();
        apply(true);
      }
    });
  }

  function releasePrevTex() {
    if (prevTexId && prevTexId !== videoSurfaceId && Images && typeof Images.Release === "function") {
      try {
        Images.Release(prevTexId);
      } catch (_err) {
        // ignore
      }
    }
    prevTexId = null;
  }

  function setTextureHandle(nextId) {
    if (!nextId) return;
    if (activeTexId && activeTexId !== nextId) {
      releasePrevTex();
      prevTexId = activeTexId;
    }
    activeTexId = nextId;
    startCrossfade(getConfig().appearance.crossfadeMs || 0);
    apply(true);
  }

  function stopImageWatch() {
    if (cancelImageWatch) {
      cancelImageWatch();
      cancelImageWatch = null;
    }
  }

  function applyTexAspect(st) {
    if (st && typeof st.width === "number" && typeof st.height === "number" && st.width > 0 && st.height > 0) {
      runtime.texAspect = st.width / st.height;
    }
  }

  /**
   * Waits for an off-thread `Images.Load` handle to reach `"loaded"` before binding it
   * into `SetWindowShader`, so the previous wallpaper remains visible with zero blank flash.
   */
  function attachLoadedImage(id, gen, keepVideoLoop, isLiveVideoFrame) {
    if (!id || disposed || gen !== loadGen) return;
    if (!isLiveVideoFrame && keepVideoLoop && videoReadyGen === gen) return;
    stopImageWatch();

    if (!f.imagesState) {
      runtime.loadingItemId = null;
      runtime.lastError = null;
      if (!keepVideoLoop) stopVideoLoop();
      setTextureHandle(id);
      return;
    }

    const inspect = () => {
      if (disposed || gen !== loadGen) {
        stopImageWatch();
        return true;
      }
      let st = null;
      try {
        st = Images.State(id);
      } catch (_err) {
        st = { status: "loaded" };
      }
      if (!st || st.status === "loaded") {
        stopImageWatch();
        if (!isLiveVideoFrame && keepVideoLoop && videoReadyGen === gen) return true;
        applyTexAspect(st);
        runtime.loadingItemId = null;
        runtime.lastError = null;
        if (!keepVideoLoop) stopVideoLoop();
        setTextureHandle(id);
        return true;
      }
      if (st.status === "failed") {
        stopImageWatch();
        runtime.loadingItemId = null;
        runtime.lastError = st.error || "image decode failed";
        onStatusChange();
        return true;
      }
      return false;
    };

    if (inspect()) return;

    let ticks = 0;
    const maxTicks = 375; // ~15s at 40ms
    cancelImageWatch = scheduleInterval(40, () => {
      ticks += 1;
      if (inspect()) return;
      if (ticks >= maxTicks) {
        stopImageWatch();
        if (gen === loadGen) {
          runtime.loadingItemId = null;
          runtime.lastError = "image decode timeout";
          onStatusChange();
        }
      }
    });
  }

  function loadImageFromDataUrl(dataUrl, gen, keepVideoLoop) {
    if (!f.imagesLoad || !dataUrl) return false;
    try {
      const maxSize = (getConfig().performance && getConfig().performance.maxImageDimension) || 1920;
      const id = Images.Load(dataUrl, { maxSize });
      if (!id) return false;
      attachLoadedImage(id, gen, keepVideoLoop);
      return true;
    } catch (err) {
      runtime.lastError = String(err && err.message ? err.message : err);
      return false;
    }
  }

  async function loadImageFromBytesAsync(bytes, gen, keepVideoLoop) {
    if (!f.images || !bytes || bytes.length === 0 || disposed || gen !== loadGen) return false;
    try {
      const id = Images.FromEncoded(bytes);
      if (!id) return false;
      attachLoadedImage(id, gen, keepVideoLoop);
      return true;
    } catch (err) {
      runtime.lastError = String(err && err.message ? err.message : err);
      return false;
    }
  }

  async function fetchAndAttachAsset(item, preferPreview, gen, keepVideoLoop) {
    if (!f.rpc || disposed || gen !== loadGen) return false;
    try {
      const maxWidth = (getConfig().performance && getConfig().performance.maxImageDimension) || 1920;
      const res = await Server.RpcAsync("aegis.wallpaper-engine", "readAssetBase64", {
        id: item.id,
        preview: Boolean(preferPreview),
        maxWidth,
      });
      if (disposed || gen !== loadGen) return false;
      const unwrapped = unwrapRpcResponse(res);
      const body = unwrapped.ok ? unwrapped.data : null;
      if (body && body.ok && body.base64) {
        applyTexAspect(body);
        const mime = body.mime || "image/jpeg";
        // Preferred fast path: native Rust base64 decode & downscale off the UI thread (0ms JS loop).
        if (f.imagesLoad) {
          const dataUrl = `data:${mime};base64,${body.base64}`;
          if (loadImageFromDataUrl(dataUrl, gen, keepVideoLoop)) {
            return true;
          }
        }
        // Fallback path for older contracts without Images.Load: chunked async decode.
        const bytes = await base64ToBytesAsync(body.base64, yieldToHost, 4096);
        if (disposed || gen !== loadGen) return false;
        if (await loadImageFromBytesAsync(bytes, gen, keepVideoLoop)) {
          return true;
        }
      }
      runtime.lastError = (body && body.error) || unwrapped.error || "failed to read asset";
    } catch (err) {
      runtime.lastError = String(err && err.message ? err.message : err);
    }
    return false;
  }

  async function loadAssetForItem(item) {
    loadGen += 1;
    const gen = loadGen;
    stopImageWatch();

    if (!item || item.kind === "shader") {
      stopVideoLoop();
      runtime.loadingItemId = null;
      if (activeTexId && activeTexId !== videoSurfaceId && Images && typeof Images.Release === "function") {
        try { Images.Release(activeTexId); } catch (_err) { /* ignore */ }
      }
      releasePrevTex();
      activeTexId = null;
      runtime.lastError = null;
      apply(true);
      return;
    }

    runtime.loadingItemId = item.id;
    onStatusChange();

    // Standalone local image stored inside PluginDataDir
    if (item.dataFile && f.dataFiles) {
      try {
        const bytes = await App.ReadDataBytesAsync(item.dataFile);
        if (disposed || gen !== loadGen) return;
        if (bytes && await loadImageFromBytesAsync(bytes, gen, false)) {
          return;
        }
      } catch (_err) {
        // fall through to RPC
      }
    }

    // Direct URL image
    if (item.kind === "url" && item.url && f.imagesLoad) {
      try {
        const maxSize = (getConfig().performance && getConfig().performance.maxImageDimension) || 1920;
        const id = Images.Load(item.url, { maxSize });
        if (id) {
          attachLoadedImage(id, gen, false);
          return;
        }
      } catch (err) {
        runtime.lastError = String(err && err.message ? err.message : err);
      }
    }

    if (item.kind === "video" || item.kind === "we-video") {
      // Show crisp preview instantly while ffmpeg warms up the first frame
      if (f.rpc && f.imagesLoad) {
        void fetchAndAttachAsset(item, true, gen, true);
      }
      startVideoLoop(item.id, gen);
      return;
    }

    const ok = await fetchAndAttachAsset(item, item.kind === "we-scene-preview", gen, false);
    if (!ok && gen === loadGen) {
      runtime.loadingItemId = null;
      onStatusChange();
    }
  }

  function stopVideoLoop() {
    if (cancelVideoLoop) {
      cancelVideoLoop();
      cancelVideoLoop = null;
    }
    videoInFlight = false;
    videoItemId = null;
    videoSeq = 0;
    if (f.rpc) {
      try {
        Server.RpcAsync("aegis.wallpaper-engine", "stopVideo", {}).catch(() => {});
      } catch (_err) {
        // ignore
      }
    }
  }

  function startVideoLoop(itemId, gen) {
    if (!f.rpc || !f.imageSurface) {
      runtime.loadingItemId = null;
      runtime.lastError = "Video streaming requires Server RPC + Images surface API.";
      onStatusChange();
      return;
    }
    if (cancelVideoLoop && videoItemId === itemId) return;
    stopVideoLoop();
    videoItemId = itemId;
    videoSeq = 0;
    runtime.videoFrames = 0;
    let firstFrameSwapped = false;
    let surfaceBroken = false;

    if (!videoSurfaceId) {
      try {
        const w = getConfig().performance.videoMaxWidth || 1280;
        const h = Math.round((w * 9) / 16);
        videoSurfaceId = Images.CreateSurface(w, h);
      } catch (err) {
        videoSurfaceId = null;
        runtime.lastError = String(err && err.message ? err.message : err);
      }
    }

    const tickMs = Math.max(16, Math.round(1000 / Math.max(5, getConfig().performance.videoFps || 24)));
    cancelVideoLoop = scheduleInterval(tickMs, () => {
      if (disposed || videoInFlight || !videoItemId) return;
      const cfg = getConfig();
      if (!cfg.enabled || cfg.paused) return;
      if (cfg.performance.pauseOnBlur && !runtime.focused) return;
      if (cfg.performance.pauseOnHidden && !runtime.visible) return;
      videoInFlight = true;
      const activeId = videoItemId;
      void (async () => {
        try {
          const res = await Server.RpcAsync("aegis.wallpaper-engine", "readVideoFrame", {
            id: activeId,
            lastSeq: videoSeq,
          });
          if (disposed || activeId !== videoItemId) return;
          const unwrapped = unwrapRpcResponse(res);
          const body = unwrapped.ok ? unwrapped.data : null;
          if (!unwrapped.ok && unwrapped.error) {
            runtime.lastError = unwrapped.error;
            return;
          }
          if (body && body.ffmpegMissing) {
            runtime.lastError = body.error || "ffmpeg not installed";
            stopVideoLoop();
            if (body.fallbackPreview && body.fallbackPreview.base64) {
              const mime = body.fallbackPreview.mime || "image/jpeg";
              if (f.imagesLoad) {
                loadImageFromDataUrl(`data:${mime};base64,${body.fallbackPreview.base64}`, gen, false);
              } else {
                const bytes = await base64ToBytesAsync(body.fallbackPreview.base64, yieldToHost, 4096);
                await loadImageFromBytesAsync(bytes, gen, false);
              }
            }
            onStatusChange();
            return;
          }
          if (body && body.ok && body.base64) {
            applyTexAspect(body);
            videoSeq = body.seq || videoSeq + 1;
            let ok = false;
            if (videoSurfaceId && !surfaceBroken) {
              try {
                const bytes = await base64ToBytesAsync(body.base64, yieldToHost, 4096);
                if (disposed || activeId !== videoItemId) return;
                ok = Boolean(await Images.UpdateEncodedAsync(videoSurfaceId, bytes));
                if (!ok) surfaceBroken = true;
              } catch (err) {
                surfaceBroken = true;
                runtime.lastError = String(err && err.message ? err.message : err);
              }
            }
            if (ok && activeId === videoItemId) {
              runtime.videoFrames += 1;
              if (!firstFrameSwapped) {
                firstFrameSwapped = true;
                videoReadyGen = gen;
                stopImageWatch();
                runtime.loadingItemId = null;
                runtime.lastError = null;
                if (f.imagesState) {
                  try { applyTexAspect(Images.State(videoSurfaceId)); } catch (_err) { /* ignore */ }
                }
                setTextureHandle(videoSurfaceId);
                apply(true);
              } else if (lastClock !== true) {
                apply(true);
              }
            } else if (surfaceBroken && f.imagesLoad && activeId === videoItemId) {
              // Fallback: decode live JPEG frame off-thread via Images.Load and swap cleanly.
              const mime = body.mime || "image/jpeg";
              const dataUrl = `data:${mime};base64,${body.base64}`;
              const frameId = Images.Load(dataUrl, { maxSize: getConfig().performance.videoMaxWidth || 1280 });
              if (frameId) {
                runtime.videoFrames += 1;
                runtime.loadingItemId = null;
                runtime.lastError = null;
                attachLoadedImage(frameId, gen, true, true);
                videoReadyGen = gen;
              }
            }
          }
        } catch (err) {
          runtime.lastError = String(err && err.message ? err.message : err);
        } finally {
          videoInFlight = false;
        }
      })();
    });
  }

  function setFocused(v) {
    runtime.focused = Boolean(v);
    apply(false);
  }

  function setVisible(v) {
    runtime.visible = Boolean(v);
    apply(false);
  }

  function setReducedMotion(v) {
    runtime.reducedMotion = Boolean(v);
    apply(false);
  }

  function reloadShader() {
    releaseHandles();
    if (shaderId && Shaders && typeof Shaders.Release === "function") {
      try { Shaders.Release(shaderId); } catch (_err) { /* ignore */ }
    }
    shaderId = null;
    apply(true);
  }

  function getRuntime() {
    return Object.assign({}, runtime);
  }

  function dispose() {
    disposed = true;
    loadGen += 1;
    stopImageWatch();
    stopVideoLoop();
    if (cancelCrossfade) {
      cancelCrossfade();
      cancelCrossfade = null;
    }
    releaseHandles();
    releasePrevTex();
    if (activeTexId && Images && typeof Images.Release === "function") {
      try { Images.Release(activeTexId); } catch (_err) { /* ignore */ }
    }
    if (videoSurfaceId && videoSurfaceId !== activeTexId && Images && typeof Images.Release === "function") {
      try { Images.Release(videoSurfaceId); } catch (_err) { /* ignore */ }
    }
    if (Shaders) {
      if (uniformIdMain && typeof Shaders.ReleaseUniforms === "function") {
        try { Shaders.ReleaseUniforms(uniformIdMain); } catch (_err) { /* ignore */ }
      }
      if (uniformIdSidebar && typeof Shaders.ReleaseUniforms === "function") {
        try { Shaders.ReleaseUniforms(uniformIdSidebar); } catch (_err) { /* ignore */ }
      }
      if (shaderId && typeof Shaders.Release === "function") {
        try { Shaders.Release(shaderId); } catch (_err) { /* ignore */ }
      }
    }
  }

  return {
    apply,
    syncUniforms,
    updateUniformsOnly,
    loadAssetForItem,
    setFocused,
    setVisible,
    setReducedMotion,
    reloadShader,
    stopVideoLoop,
    getRuntime,
    dispose,
  };
}

module.exports = { createShaderBridge };
