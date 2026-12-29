// Lazy LRU thumbnail cache for the Library tab.
// Loads compact 160px JPEGs from Server RPC and hands them straight to Rune's native
// off-thread `Images.Load("data:...", { maxSize: 192 })` decoder — zero JS base64 loops,
// bounded concurrency (max 2 in-flight RPCs), automatic LRU VRAM eviction.

const { PLUGIN_ID } = require("./constants");
const { unwrapRpcResponse, scheduleDelay } = require("./compat");

const MAX_CACHE_ENTRIES = 48;
const MAX_QUEUE_ENTRIES = 60;
const MAX_CONCURRENT = 2;
const THUMB_REQUEST_WIDTH = 160;
const THUMB_DECODE_MAX_SIZE = 192;

function createThumbCache(deps) {
  const { caps, onUpdate } = deps;
  const { Images, Server } = caps.services;
  const f = caps.features;

  // Map preserves insertion order for O(1) LRU eviction.
  // Entry: { status: "loading" | "ready" | "failed", imageId: any, error: string | null }
  const entries = new Map();
  const pendingQueue = [];
  const queuedSet = new Set();
  const visibleSet = new Set();
  let inFlight = 0;
  let version = 0;
  let disposed = false;
  let cancelPump = null;
  let cancelBump = null;

  function canUseThumbs() {
    return Boolean(f.rpc && f.imagesLoad && Server && typeof Server.RpcAsync === "function" && Images);
  }

  function touchLru(id, entry) {
    entries.delete(id);
    entries.set(id, entry);
  }

  function evictIfNeeded() {
    while (entries.size > MAX_CACHE_ENTRIES) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) break;
      const old = entries.get(oldestKey);
      entries.delete(oldestKey);
      if (old && old.imageId && typeof Images.Release === "function") {
        try {
          Images.Release(old.imageId);
        } catch (_err) {
          // ignore
        }
      }
    }
  }

  function schedulePump() {
    if (disposed || cancelPump) return;
    cancelPump = scheduleDelay(0, () => {
      cancelPump = null;
      pump();
    });
  }

  function bump() {
    version += 1;
    if (disposed || cancelBump || typeof onUpdate !== "function") return;
    cancelBump = scheduleDelay(0, () => {
      cancelBump = null;
      if (!disposed) onUpdate();
    });
  }

  function pump() {
    if (disposed || !canUseThumbs()) return;
    while (inFlight < MAX_CONCURRENT && pendingQueue.length > 0) {
      const id = pendingQueue.shift();
      queuedSet.delete(id);
      if (!visibleSet.has(id)) continue;
      if (entries.has(id)) continue;

      inFlight += 1;
      entries.set(id, { status: "loading", imageId: null, error: null });
      void loadOne(id);
    }
  }

  async function loadOne(id) {
    try {
      const res = await Server.RpcAsync(PLUGIN_ID, "readAssetBase64", {
        id,
        preview: true,
        thumb: true,
        maxWidth: THUMB_REQUEST_WIDTH,
      });
      if (disposed) return;
      const unwrapped = unwrapRpcResponse(res);
      const body = unwrapped.ok ? unwrapped.data : null;
      if (body && body.ok && body.base64) {
        const mime = body.mime || "image/jpeg";
        const dataUrl = `data:${mime};base64,${body.base64}`;
        const imageId = Images.Load(dataUrl, { maxSize: THUMB_DECODE_MAX_SIZE });
        if (imageId) {
          entries.set(id, { status: "ready", imageId, error: null });
          evictIfNeeded();
          bump();
          return;
        }
      }
      entries.set(id, {
        status: "failed",
        imageId: null,
        error: (body && body.error) || unwrapped.error || "unavailable",
      });
      evictIfNeeded();
    } catch (err) {
      if (!disposed) {
        entries.set(id, {
          status: "failed",
          imageId: null,
          error: err && err.message ? err.message : String(err),
        });
        evictIfNeeded();
      }
    } finally {
      inFlight = Math.max(0, inFlight - 1);
      if (!disposed) pump();
    }
  }

  function needsRpcThumb(item) {
    if (!item || !item.id) return false;
    if (item.kind === "shader" || item.kind === "url") return false;
    if (item.source === "gui-local") return false;
    return true;
  }

  function setVisibleItems(items) {
    if (disposed || !canUseThumbs()) return;
    visibleSet.clear();
    if (!Array.isArray(items)) return;
    let added = false;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!needsRpcThumb(item)) continue;
      const id = item.id;
      visibleSet.add(id);
      const existing = entries.get(id);
      if (existing) {
        touchLru(id, existing);
        continue;
      }
      if (!queuedSet.has(id)) {
        if (pendingQueue.length >= MAX_QUEUE_ENTRIES) {
          const dropped = pendingQueue.shift();
          if (dropped !== undefined) queuedSet.delete(dropped);
        }
        queuedSet.add(id);
        pendingQueue.push(id);
        added = true;
      }
    }
    // Always defer RPC starts out of Rune's synchronous render pass to avoid render-purity faults.
    if (added || pendingQueue.length > 0) schedulePump();
  }

  function getThumb(item) {
    if (!needsRpcThumb(item)) {
      return { status: "none", imageId: null, imageStatus: "none" };
    }
    const entry = entries.get(item.id);
    if (!entry) {
      return { status: "loading", imageId: null, imageStatus: "queued" };
    }
    if (entry.status === "ready" && entry.imageId) {
      let imgStatus = "loading";
      if (f.imagesState) {
        try {
          const st = Images.State(entry.imageId);
          imgStatus = st && st.status ? st.status : "loading";
        } catch (_err) {
          imgStatus = "loaded";
        }
      } else {
        imgStatus = "loaded";
      }
      return { status: imgStatus === "failed" ? "failed" : "ready", imageId: entry.imageId, imageStatus: imgStatus };
    }
    return { status: entry.status, imageId: null, imageStatus: entry.status };
  }

  function versionKey(items) {
    if (!Array.isArray(items) || items.length === 0) return String(version);
    const parts = [String(version)];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!needsRpcThumb(item)) continue;
      const entry = entries.get(item.id);
      if (entry && entry.imageId && f.imagesState) {
        try {
          const st = Images.State(entry.imageId);
          parts.push(st && st.status ? st.status[0] : "l");
        } catch (_err) {
          parts.push("x");
        }
      }
    }
    return parts.join(":");
  }

  function clearFailed() {
    let removed = 0;
    for (const [k, v] of entries.entries()) {
      if (v.status === "failed") {
        entries.delete(k);
        removed += 1;
      }
    }
    if (removed > 0) bump();
  }

  function dispose() {
    disposed = true;
    if (cancelPump) {
      cancelPump();
      cancelPump = null;
    }
    if (cancelBump) {
      cancelBump();
      cancelBump = null;
    }
    pendingQueue.length = 0;
    queuedSet.clear();
    visibleSet.clear();
    for (const v of entries.values()) {
      if (v && v.imageId && Images && typeof Images.Release === "function") {
        try {
          Images.Release(v.imageId);
        } catch (_err) {
          // ignore
        }
      }
    }
    entries.clear();
  }

  return {
    setVisibleItems,
    getThumb,
    versionKey,
    clearFailed,
    dispose,
  };
}

module.exports = { createThumbCache };
