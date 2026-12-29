// Quick-control popover for instant wallpaper, shape, playback, and glass adjustments.
// NOTE: OpenCode Desktop's `popover_view_impl` does NOT wrap popover content in a card frame;
// the plugin owns the floating card's fixed width, fill, border, radius, and shadow.

const { BUILT_IN_SHADERS } = require("./constants");

const CARD_STYLE = Object.freeze({
  key: "aegis-quick-popover-card",
  role: "dialog",
  w: 324,
  pad: 14,
  gap: 10,
  radius: 10,
  fill: "surface-1",
  border: "border-weak",
  shadow: "floating",
});

const HEADER_ROW = Object.freeze({ align: "center", gap: 8 });
const TITLE_TEXT = Object.freeze({ size: 13, weight: "semibold", color: "text-strong" });
const LABEL_TEXT = Object.freeze({ size: 11, weight: "regular", color: "text-weak" });
const VALUE_TEXT = Object.freeze({ size: 11, weight: "medium", color: "text-strong", tabular: true });
const ACTION_ROW = Object.freeze({ gap: 6 });
const CHIP_ROW = Object.freeze({ gap: 4, wrap: true });
const SLIDER_COL = Object.freeze({ gap: 4 });
const SLIDER_LABEL_ROW = Object.freeze({ align: "center" });

const QUICK_SHAPES = Object.freeze([
  { id: "none", labelKey: "shape.noneShort" },
  { id: "rounded", labelKey: "shape.roundedShort" },
  { id: "squircle", labelKey: "shape.squircleShort" },
  { id: "ellipse", labelKey: "shape.ellipseShort" },
]);

function createQuickPopover(deps) {
  const { ui, t, state, actions, caps } = deps;
  const { Layout, Popover } = caps.services;

  function sliderBlock(view, key, label, value, min, max, step, fmt, field) {
    return ui.col(SLIDER_COL, [
      ui.row(SLIDER_LABEL_ROW, [
        ui.text(label, LABEL_TEXT),
        ui.spacer(),
        ui.text(fmt(value), VALUE_TEXT),
      ]),
      ui.slider({
        key,
        w: "full",
        value,
        min,
        max,
        step,
        showValue: false,
        onChange: view.Handler((ev) => {
          const next = ev && typeof ev.numberValue === "number" ? ev.numberValue : value;
          const committed = Boolean(ev && ev.committed);
          actions.patchConfig({ appearance: { [field]: next } }, committed, committed, !committed);
        }),
      }),
    ]);
  }

  function renderPopover(view) {
    const c = state.config;
    const a = c.appearance;

    const header = ui.row(HEADER_ROW, [
      ui.icon("wallpaper", { size: 16, color: "icon-base" }),
      ui.text(t("nav.brandTitle"), TITLE_TEXT),
      ui.spacer(),
      ui.switch({
        key: "aegis-qp-enabled",
        checked: Boolean(c.enabled),
        onChange: view.Handler((ev) => actions.patchConfig({ enabled: Boolean(ev && ev.checked) }, true, true, false)),
      }),
    ]);

    const transport = ui.row(ACTION_ROW, [
      ui.button({
        key: "aegis-qp-pause",
        grow: 1,
        text: c.paused ? t("actions.resume") : t("actions.pause"),
        size: "small",
        icon: c.paused ? "play" : "pause",
        onPress: view.Handler(() => actions.patchConfig({ paused: !c.paused }, true, true, false)),
      }),
      ui.button({
        key: "aegis-qp-next",
        grow: 1,
        text: t("actions.next"),
        size: "small",
        icon: "refresh",
        onPress: view.Handler(() => { void actions.nextWallpaper("sequential"); }),
      }),
      ui.button({
        key: "aegis-qp-random",
        grow: 1,
        text: t("actions.random"),
        size: "small",
        icon: "sparkles",
        onPress: view.Handler(() => { void actions.nextWallpaper("shuffle"); }),
      }),
    ]);

    const shapeControl = ui.col(SLIDER_COL, [
      ui.text(t("shape.quickLabel"), LABEL_TEXT),
      ui.segmented({
        key: "aegis-qp-shape",
        w: "full",
        value: a.maskShape || "none",
        showLabels: true,
        items: QUICK_SHAPES.map((s) => ({ id: s.id, label: t(s.labelKey) })),
        onChange: view.Handler((ev) => {
          const shape = (ev && ev.value) || "none";
          actions.patchConfig({ appearance: { maskShape: shape } }, true, true, false);
        }),
      }),
    ]);

    const shaderChips = ui.row(CHIP_ROW, BUILT_IN_SHADERS.map((s) => {
      const active = c.activeKind === "shader" && c.shaderPreset === s.id;
      return ui.button({
        key: `aegis-qp-shader-${s.id}`,
        text: s.name,
        size: "small",
        variant: active ? "primary" : "neutral",
        onPress: view.Handler(() => {
          void actions.selectItem({ id: `shader:${s.id}`, title: s.name, kind: "shader", source: "builtin" });
        }),
      });
    }));

    const studioBtn = ui.button({
      key: "aegis-qp-open-studio",
      w: "full",
      text: t("actions.openStudio"),
      icon: "sliders",
      size: "small",
      variant: "primary",
      onPress: view.Handler(() => {
        if (Popover && typeof Popover.Close === "function") {
          try { Popover.Close(); } catch (_err) { /* ignore */ }
        }
        if (Layout && typeof Layout.OpenSettings === "function") {
          Layout.OpenSettings("wallpaper-engine");
        }
      }),
    });

    const fitQuick = ui.row(ACTION_ROW, [
      ui.segmented({
        key: "aegis-qp-fit",
        grow: 1,
        value: a.fit || "fill",
        showLabels: true,
        items: [
          { id: "fill", label: t("fit.fill") },
          { id: "fit", label: t("fit.fit") },
          { id: "center", label: t("fit.center") },
        ],
        onChange: view.Handler((ev) => {
          actions.patchConfig({ appearance: { fit: (ev && ev.value) || "fill" } }, true, true, false);
        }),
      }),
      ui.button({
        key: "aegis-qp-center",
        text: t("geometry.resetPos"),
        size: "small",
        variant: "outline",
        onPress: view.Handler(() => {
          actions.patchConfig({
            appearance: { zoom: 1.0, panX: 0, panY: 0, anchor: "center", fit: "fill", aspectScaleX: 1.0, aspectScaleY: 1.0 },
          }, true, true, false);
        }),
      }),
    ]);

    return ui.col(CARD_STYLE, { label: t("nav.brandTitle") }, [
      header,
      ui.divider(),
      transport,
      sliderBlock(view, "aegis-qp-opacity", t("appearance.opacity"), a.opacity, 0, 1, 0.01, (v) => `${Math.round((v || 0) * 100)}%`, "opacity"),
      sliderBlock(view, "aegis-qp-blur", t("appearance.blur"), a.blur, 0, 24, 0.5, (v) => `${(v || 0).toFixed(1)} px`, "blur"),
      sliderBlock(view, "aegis-qp-zoom", t("geometry.zoom"), a.zoom, 0.25, 4.0, 0.05, (v) => `${(v || 1).toFixed(2)}x`, "zoom"),
      sliderBlock(view, "aegis-qp-panx", t("appearance.panX"), a.panX, -1.0, 1.0, 0.02, (v) => `${Math.round((v || 0) * 100)}%`, "panX"),
      sliderBlock(view, "aegis-qp-pany", t("appearance.panY"), a.panY, -1.0, 1.0, 0.02, (v) => `${Math.round((v || 0) * 100)}%`, "panY"),
      fitQuick,
      shapeControl,
      shaderChips,
      ui.divider(),
      studioBtn,
    ]);
  }

  return { renderPopover };
}

module.exports = { createQuickPopover };
