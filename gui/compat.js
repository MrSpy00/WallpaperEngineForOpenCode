// Defensive runtime feature detection and cooperative timer helpers
// so future OpenCode Desktop updates degrade gracefully without busy loops.

const { APP_NAME } = require("./constants");

function safeGetService(ctx, name) {
  try {
    if (!ctx || typeof ctx.GetService !== "function") return null;
    return ctx.GetService(name) || null;
  } catch (_err) {
    return null;
  }
}

function detectCapabilities(ctx) {
  const Shaders = safeGetService(ctx, "Shaders");
  const Images = safeGetService(ctx, "Images");
  const Theme = safeGetService(ctx, "Theme");
  const App = safeGetService(ctx, "App");
  const Workspace = safeGetService(ctx, "Workspace");
  const Server = safeGetService(ctx, "Server");
  const Store = safeGetService(ctx, "Store");
  const Layout = safeGetService(ctx, "Layout");
  const Popover = safeGetService(ctx, "Popover");
  const System = safeGetService(ctx, "System");
  const Toast = safeGetService(ctx, "Toast");
  const I18n = safeGetService(ctx, "I18n");

  return {
    services: { Shaders, Images, Theme, App, Workspace, Server, Store, Layout, Popover, System, Toast, I18n },
    features: {
      contract: typeof ctx.contract === "string" ? ctx.contract : "unknown",
      shaders: Boolean(Shaders && typeof Shaders.Load === "function" && typeof Shaders.SetWindowShader === "function"),
      uniforms: Boolean(Shaders && typeof Shaders.Uniforms === "function" && typeof Shaders.SetUniforms === "function"),
      colorFilter: Boolean(Shaders && typeof Shaders.SetWindowFilter === "function"),
      images: Boolean(Images && typeof Images.FromEncoded === "function"),
      imagesLoad: Boolean(Images && typeof Images.Load === "function"),
      imagesState: Boolean(Images && typeof Images.State === "function"),
      imageSurface: Boolean(Images && typeof Images.CreateSurface === "function" && typeof Images.UpdateEncodedAsync === "function"),
      rpc: Boolean(Server && typeof Server.RpcAsync === "function"),
      dataFiles: Boolean(App && typeof App.WriteDataFileAsync === "function" && typeof App.ReadDataBytesAsync === "function"),
      route: Boolean(App && typeof App.Route === "function"),
      visibility: Boolean(App && App.VisibilityChanged && typeof App.VisibilityChanged.Connect === "function"),
      reducedMotion: Boolean(App && typeof App.ReducedMotion === "function"),
      filePicker: Boolean(Workspace && typeof Workspace.PickFileAsync === "function"),
      dirPicker: Boolean(Workspace && typeof Workspace.PickDirectoryAsync === "function"),
      saveFileAs: Boolean(Workspace && typeof Workspace.SaveFileAsAsync === "function"),
      clipboard: Boolean(System && typeof System.CopyText === "function"),
      popover: Boolean(Popover && typeof Popover.Open === "function"),
      popoverToggle: Boolean(Popover && typeof Popover.Toggle === "function"),
      popoverClose: Boolean(Popover && typeof Popover.Close === "function"),
      popoverIsOpen: Boolean(Popover && typeof Popover.IsOpen === "function"),
    },
  };
}

function getTaskApi() {
  if (typeof task !== "undefined" && task && typeof task.delay === "function") {
    return task;
  }
  return null;
}

/**
 * Schedules a one-shot callback on Rune's cooperative `task.delay` when available,
 * falling back to `setTimeout` in standalone Node/Bun tests.
 * Returns a cancel function.
 */
function scheduleDelay(ms, fn) {
  const safeMs = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const t = getTaskApi();
  if (t) {
    let active = true;
    const handle = t.delay(safeMs / 1000, () => {
      if (active) fn();
    });
    return () => {
      active = false;
      if (handle && typeof t.cancel === "function") {
        try { t.cancel(handle); } catch (_err) { /* ignore */ }
      }
    };
  }
  if (typeof setTimeout === "function") {
    const id = setTimeout(fn, safeMs);
    return () => {
      if (typeof clearTimeout === "function") clearTimeout(id);
    };
  }
  return () => {};
}

/**
 * Schedules a repeating callback using cooperative `task.spawn` + `task.wait`
 * when available, falling back to `setInterval` in standalone Node/Bun tests.
 * Returns a cancel function.
 */
function scheduleInterval(ms, fn) {
  const safeMs = Math.max(16, Number.isFinite(ms) ? ms : 1000);
  const t = getTaskApi();
  if (t && typeof t.spawn === "function" && typeof t.wait === "function") {
    let cancelled = false;
    const handle = t.spawn(async () => {
      const sec = safeMs / 1000;
      while (!cancelled) {
        await t.wait(sec);
        if (cancelled) break;
        try {
          fn();
        } catch (_err) {
          // keep timer loop alive on transient errors
        }
      }
    });
    return () => {
      cancelled = true;
      if (handle && typeof t.cancel === "function") {
        try { t.cancel(handle); } catch (_err) { /* ignore */ }
      }
    };
  }
  if (typeof setInterval === "function") {
    const id = setInterval(() => {
      try {
        fn();
      } catch (_err) {
        // ignore
      }
    }, safeMs);
    return () => {
      if (typeof clearInterval === "function") clearInterval(id);
    };
  }
  return () => {};
}

/**
 * Logs a non-fatal warning outside the current render frame so Rune never trips
 * `surfaces::note_error()` for a recoverable diagnostic message.
 */
function safeWarn(message) {
  const text = String(message || "");
  if (!text) return;
  const run = () => {
    try {
      if (typeof console !== "undefined" && typeof console.warn === "function") {
        console.warn(`[${APP_NAME}] ${text}`);
      }
    } catch (_err) {
      // ignore
    }
  };
  const t = getTaskApi();
  if (t && typeof t.defer === "function") {
    try {
      t.defer(run);
      return;
    } catch (_err) {
      // fall through
    }
  }
  scheduleDelay(0, run);
}

/**
 * Normalizes OpenCode Desktop `Server.RpcAsync` / `Server.RequestAsync` responses.
 * Contract 1.15+ `ServerResponse` returns `{ ok, status, json, text, error }` (NOT `body`).
 * RPC POST handlers wrap successful payloads under `{ output: ... }`.
 */
function unwrapRpcResponse(res) {
  if (!res || typeof res !== "object") {
    return { ok: false, data: null, status: 0, error: "empty rpc response" };
  }
  if (res.ok === false) {
    const status = typeof res.status === "number" ? res.status : 0;
    const errText = res.error || (res.json && (res.json.message || res.json.error)) || `HTTP ${status || "error"}`;
    return { ok: false, data: null, status, error: String(errText) };
  }
  let raw = res.json !== undefined && res.json !== null ? res.json : null;
  if (raw === null && typeof res.text === "string" && res.text.trim().length > 0) {
    try {
      raw = JSON.parse(res.text);
    } catch (_err) {
      raw = null;
    }
  }
  if (raw === null && res.body !== undefined) {
    raw = res.body;
  }
  if (raw === null) {
    raw = res;
  }
  const data = raw && typeof raw === "object" && raw.output && typeof raw.output === "object"
    ? raw.output
    : raw;
  return { ok: true, data, status: typeof res.status === "number" ? res.status : 200, error: null };
}

/**
 * Yields control back to the host event loop so long async operations
 * (like chunked video-frame decoding) never trip Desktop's 250ms watchdog.
 */
function yieldToHost() {
  const t = getTaskApi();
  if (t && typeof t.wait === "function") {
    return t.wait().then(() => undefined);
  }
  return new Promise((resolve) => {
    scheduleDelay(0, resolve);
  });
}

module.exports = {
  detectCapabilities,
  safeGetService,
  scheduleDelay,
  scheduleInterval,
  safeWarn,
  unwrapRpcResponse,
  yieldToHost,
};
