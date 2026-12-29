// Full 5-tab Settings Studio for Wallpaper Engine For OpenCode:
// Library, Appearance & Glass, Geometry & Shapes & FX, Performance, Presets & Backup.
// Strictly follows OpenCode Desktop Contract 1.22/1.23 prop names, FontWeight values,
// unique control keys, and frozen shared style objects.

const { BUILT_IN_SHADERS } = require("./constants");

const TINT_SWATCHES = Object.freeze(["#7c3aed", "#38bdf8", "#10b981", "#f472b6", "#fbbf24", "#64748b"]);
const SCRIM_SWATCHES = Object.freeze(["auto", "#000000", "#0a0616", "#04120c", "#f8fafc"]);
const SHADER_SWATCHES = Object.freeze(["#38bdf8", "#a78bfa", "#34d399", "#f472b6", "#fbbf24", "#fb7185"]);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const PAGE_SIZE = 12;

const SHADER_SWATCH_FILL = Object.freeze({
  aurora: "#134e4a",
  nebula: "#4c1d95",
  matrix: "#064e3b",
  silk: "#1e3a8a",
  synthwave: "#831843",
  bokeh: "#78350f",
  "breathing-mesh": "#312e81",
});

const THUMB_BOX_BASE = Object.freeze({
  direction: "row",
  w: 56,
  h: 34,
  radius: 6,
  border: "border-weak",
  fill: "surface-2",
  align: "center",
  justify: "center",
  shrink: false,
});

// Frozen shared style objects (Contract 1.22 perf hint: decoded once by Rune)
const ROOT_COL = Object.freeze({ w: "full", gap: 16 });
const TAB_COL = Object.freeze({ gap: 12 });
const ACTION_ROW = Object.freeze({ gap: 8, wrap: true, align: "center" });
const COMPACT_ROW = Object.freeze({ gap: 6, wrap: true, align: "center" });
const LIST_COL = Object.freeze({ gap: 6 });
const ITEM_TEXT_COL = Object.freeze({ grow: 1, gap: 2, minW: 0 });
const TITLE_REGULAR = Object.freeze({ size: 13, weight: "regular", color: "text-strong", truncate: true });
const TITLE_SEMIBOLD = Object.freeze({ size: 13, weight: "semibold", color: "text-strong", truncate: true });
const DESC_TEXT = Object.freeze({ size: 11, weight: "regular", color: "text-weak" });
const HINT_TEXT = Object.freeze({ size: 12, weight: "regular", color: "text-weak" });
const DANGER_TEXT = Object.freeze({ size: 12, weight: "regular", color: "status-danger" });
const DROP_FRAME = Object.freeze({
  direction: "row",
  pad: 10,
  gap: 8,
  radius: 8,
  border: "border-weak",
  fill: "surface-1",
  align: "center",
});
const CARD_IDLE = Object.freeze({
  direction: "row",
  pad: 10,
  gap: 8,
  radius: 8,
  border: "border-weak",
  fill: "surface-1",
  align: "center",
});
const CARD_ACTIVE = Object.freeze({
  direction: "row",
  pad: 10,
  gap: 8,
  radius: 8,
  border: "accent",
  fill: "surface-2",
  align: "center",
});

function pct(v) {
  return `${Math.round((v || 0) * 100)}%`;
}

function createSettingsUi(deps) {
  const { ui, t, state, actions, caps, editors, thumbCache } = deps;

  let activeTab = "library";
  let libraryFilter = "all";
  let librarySort = "title";
  let libraryPage = 0;
  let lastFilterKey = "";
  let cachedFiltered = [];
  let lastPageItems = [];

  function sliderRow(view, key, label, value, min, max, step, fmt, onUpdate) {
    return ui.settingsRow(
      { key: `row-${key}`, id: key, title: label, description: fmt ? fmt(value) : String(value) },
      ui.slider({
        key: `sl-${key}`,
        w: 220,
        value,
        min,
        max,
        step,
        showValue: false,
        onChange: view.Handler((ev) => {
          const next = ev && typeof ev.numberValue === "number" ? ev.numberValue : value;
          onUpdate(next, Boolean(ev && ev.committed));
        }),
      }),
    );
  }

  function switchRow(view, key, label, desc, checked, onUpdate) {
    const rowProps = { key: `row-${key}`, id: key, title: label };
    if (desc) rowProps.description = desc;
    return ui.settingsRow(
      rowProps,
      ui.switch({
        key: `sw-${key}`,
        checked: Boolean(checked),
        onChange: view.Handler((ev) => {
          onUpdate(Boolean(ev && ev.checked));
        }),
      }),
    );
  }

  function resetSectionRow(view, key, section) {
    return ui.row({ key: `reset-row-${key}`, justify: "end" }, [
      ui.button({
        key: `btn-reset-${key}`,
        text: t("actions.resetSection"),
        size: "small",
        variant: "ghost",
        onPress: view.Handler(() => {
          actions.resetSection(section);
        }),
      }),
    ]);
  }

  function colorRow(view, keyPrefix, currentVal, swatches, editor, allowAuto, onApply) {
    const children = [];
    for (let i = 0; i < swatches.length; i += 1) {
      const hex = swatches[i];
      children.push(
        ui.button({
          key: `${keyPrefix}-sw-${hex.replace("#", "")}`,
          text: hex,
          size: "small",
          variant: currentVal === hex ? "primary" : "neutral",
          onPress: view.Handler(() => {
            if (editor) editor.SetText(hex);
            onApply(hex, true);
          }),
        }),
      );
    }
    children.push(
      ui.field({
        key: `${keyPrefix}-hex`,
        w: 98,
        editor,
        placeholder: allowAuto ? "auto" : "#7c3aed",
        mono: true,
      }),
      ui.button({
        key: `${keyPrefix}-apply`,
        text: t("library.apply"),
        size: "small",
        variant: "outline",
        onPress: view.Handler(() => {
          const val = editor ? editor.Text().trim() : "";
          if (allowAuto && val.toLowerCase() === "auto") {
            onApply("auto", true);
          } else if (HEX_COLOR_RE.test(val)) {
            onApply(val.toLowerCase(), true);
          }
        }),
      }),
    );
    return ui.row(COMPACT_ROW, children);
  }

  function filteredItems() {
    const searchRaw = editors.search ? editors.search.Text() : "";
    const q = searchRaw.trim().toLowerCase();
    const favList = state.config.library.favoriteIds || [];
    const hidList = state.config.library.hiddenIds || [];
    const items = state.items || [];
    const filterKey = `${items.length}:${items.length > 0 ? items[0].id : ""}:${items.length > 0 ? items[items.length - 1].id : ""}|${libraryFilter}|${librarySort}|${q}|${favList.join(",")}|${hidList.join(",")}`;
    if (filterKey === lastFilterKey) return cachedFiltered;

    const favs = new Set(favList);
    const hidden = new Set(hidList);
    const out = items.filter((item) => {
      if (libraryFilter !== "hidden" && hidden.has(item.id)) return false;
      if (libraryFilter === "shader" && item.kind !== "shader") return false;
      if (libraryFilter === "image" && item.kind !== "image" && item.kind !== "url") return false;
      if (libraryFilter === "video" && item.kind !== "video" && item.kind !== "we-video") return false;
      if (libraryFilter === "steam" && String(item.source || "").indexOf("steam-") !== 0) return false;
      if (libraryFilter === "favorites" && !favs.has(item.id)) return false;
      if (libraryFilter === "hidden" && !hidden.has(item.id)) return false;
      if (q && String(item.title || "").toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    if (librarySort === "title-desc") {
      out.sort((a, b) => String(b.title || "").localeCompare(String(a.title || "")));
    } else if (librarySort === "kind") {
      out.sort((a, b) => String(a.kind || "").localeCompare(String(b.kind || "")) || String(a.title || "").localeCompare(String(b.title || "")));
    } else if (librarySort === "source") {
      out.sort((a, b) => String(a.source || "").localeCompare(String(b.source || "")) || String(a.title || "").localeCompare(String(b.title || "")));
    } else if (librarySort === "favorites") {
      out.sort((a, b) => (favs.has(b.id) ? 1 : 0) - (favs.has(a.id) ? 1 : 0) || String(a.title || "").localeCompare(String(b.title || "")));
    } else {
      out.sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
    }
    lastFilterKey = filterKey;
    cachedFiltered = out;
    return out;
  }

  function renderThumbnail(item, isActive) {
    const iconName = item.kind === "shader"
      ? "sparkles"
      : (item.kind === "video" || item.kind === "we-video" ? "play" : "wallpaper");
    const fallbackBox = () => ui.frame(
      THUMB_BOX_BASE,
      { key: `th-${item.id}`, border: isActive ? "accent" : "border-weak" },
      [ui.icon(iconName, { size: 15, color: isActive ? "accent" : "icon-weak" })],
    );

    try {
      if (item.kind === "shader") {
        const slug = String(item.id || "").replace(/^shader:/, "");
        const swatchFill = SHADER_SWATCH_FILL[slug] || "surface-2";
        return ui.frame(
          THUMB_BOX_BASE,
          { key: `th-${item.id}`, fill: swatchFill, border: isActive ? "accent" : "border-weak" },
          [ui.icon(iconName, { size: 16, color: "text-on-accent" })],
        );
      }

      if (item.kind === "url" && item.url && typeof ui.image === "function") {
        return ui.image({
          key: `th-${item.id}`,
          src: item.url,
          w: 56,
          h: 34,
          fit: "cover",
          radius: 6,
          placeholder: "surface-2",
          label: item.title,
        });
      }

      if (thumbCache && typeof ui.image === "function") {
        const th = thumbCache.getThumb(item);
        if (th.status === "ready" && th.imageId) {
          return ui.image({
            key: `th-${item.id}`,
            image: th.imageId,
            w: 56,
            h: 34,
            fit: "cover",
            radius: 6,
            placeholder: "surface-2",
            label: item.title,
          });
        }
      }
    } catch (_err) {
      return fallbackBox();
    }

    return fallbackBox();
  }

  function renderLibraryTab(view) {
    const allFiltered = filteredItems();
    const total = allFiltered.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (libraryPage >= totalPages) libraryPage = totalPages - 1;
    if (libraryPage < 0) libraryPage = 0;
    const start = libraryPage * PAGE_SIZE;
    const pageItems = allFiltered.slice(start, start + PAGE_SIZE);
    lastPageItems = pageItems;
    if (thumbCache && typeof thumbCache.setVisibleItems === "function") {
      thumbCache.setVisibleItems(pageItems);
    }
    const favs = new Set(state.config.library.favoriteIds || []);
    const hidden = new Set(state.config.library.hiddenIds || []);

    const actionBar = ui.row(ACTION_ROW, [
      ui.button({
        key: "lib-scan",
        text: t("library.scanSteam"),
        icon: "refresh",
        size: "small",
        disabled: !caps.features.rpc,
        onPress: view.Handler(() => { void actions.scanLibrary(); }),
      }),
      ui.button({
        key: "lib-import-file",
        text: t("library.importFile"),
        icon: "folder",
        size: "small",
        disabled: !caps.features.filePicker,
        onPress: view.Handler(() => { void actions.pickAndImportFile(); }),
      }),
      ui.button({
        key: "lib-add-folder",
        text: t("library.addFolder"),
        icon: "folder",
        size: "small",
        disabled: !caps.features.dirPicker || !caps.features.rpc,
        onPress: view.Handler(() => { void actions.pickAndAddFolder(); }),
      }),
      ui.spacer(),
      ui.badge({ key: "lib-count", text: `${total} / ${state.items.length} ${t("library.items")}`, variant: "neutral" }),
    ]);

    const a = state.config.appearance;
    const p = state.config.performance;
    const warns = [];
    if (Math.abs((a.zoom || 1) - 1) > 0.02) warns.push(`zoom ${(a.zoom || 1).toFixed(2)}x`);
    if ((a.blur || 0) > 0.5) warns.push(`blur ${Math.round(a.blur || 0)}`);
    if (a.fit && a.fit !== "fill") warns.push(`fit ${a.fit}`);
    if (a.maskShape && a.maskShape !== "none") warns.push(`shape ${a.maskShape}`);
    if ((a.maskInset || 0) > 0.005) warns.push(`inset ${Math.round((a.maskInset || 0) * 100)}%`);
    if ((p.maxImageDimension || 2560) < 2560) warns.push(`max ${p.maxImageDimension}px`);

    const framingBanner = warns.length > 0
      ? ui.frame(
          DROP_FRAME,
          { key: "lib-framing-banner", border: "status-warning" },
          [
            ui.icon("sliders", { size: 14, color: "icon-base" }),
            ui.text(warns.join(" · "), HINT_TEXT),
            ui.spacer(),
            ui.button({
              key: "lib-btn-fit-sharp",
              text: t("actions.fitSharp"),
              size: "small",
              variant: "primary",
              onPress: view.Handler(() => { actions.applyFullSharp(); }),
            }),
          ],
        )
      : null;

    const dropZone = ui.frame(
      DROP_FRAME,
      {
        key: "lib-dropzone",
        onFileDrop: view.Handler((ev) => {
          const paths = ev && Array.isArray(ev.paths) ? ev.paths : [];
          if (paths.length > 0) void actions.importDroppedPaths(paths);
        }),
      },
      [
        ui.icon("layers", { size: 14, color: "icon-weak" }),
        ui.text(t("library.dropHint"), HINT_TEXT),
      ],
    );

    const urlRow = ui.row(ACTION_ROW, [
      ui.field({
        key: "lib-url-input",
        grow: 1,
        editor: editors.url,
        placeholder: t("library.urlPlaceholder"),
        clearable: Boolean(editors.url && editors.url.Text().length > 0),
      }),
      ui.button({
        key: "lib-url-add",
        text: t("library.addUrl"),
        size: "small",
        variant: "neutral",
        onPress: view.Handler(() => {
          const val = editors.url ? editors.url.Text().trim() : "";
          if (val) {
            actions.addUrlItem(val);
            if (editors.url) editors.url.SetText("");
          }
        }),
      }),
    ]);

    const filterRow = ui.row(ACTION_ROW, [
      ui.segmented({
        key: "lib-filter",
        value: libraryFilter,
        showLabels: true,
        items: [
          { id: "all", label: t("filter.all") },
          { id: "shader", label: t("filter.shaders") },
          { id: "image", label: t("filter.images") },
          { id: "video", label: t("filter.videos") },
          { id: "steam", label: t("filter.steam") },
          { id: "favorites", label: t("filter.favorites") },
          { id: "hidden", label: t("filter.hidden") },
        ],
        onChange: view.Handler((ev) => {
          libraryFilter = (ev && ev.value) || "all";
          libraryPage = 0;
          actions.redraw();
        }),
      }),
      ui.select({
        key: "lib-sort",
        w: 132,
        value: librarySort,
        options: [
          { value: "title", label: t("sort.titleAsc") },
          { value: "title-desc", label: t("sort.titleDesc") },
          { value: "kind", label: t("sort.kind") },
          { value: "source", label: t("sort.source") },
          { value: "favorites", label: t("sort.favorites") },
        ],
        onChange: view.Handler((ev) => {
          librarySort = (ev && ev.value) || "title";
          libraryPage = 0;
          actions.redraw();
        }),
      }),
      ui.field({
        key: "lib-search",
        w: 170,
        editor: editors.search,
        placeholder: t("library.search"),
        clearable: Boolean(editors.search && editors.search.Text().length > 0),
      }),
    ]);

    const rows = pageItems.map((item) => {
      const isActive = state.config.activeId === item.id;
      const isFav = favs.has(item.id);
      const isHid = hidden.has(item.id);
      const isRemovable = item.source === "local" || item.source === "gui-local";
      const desc = `${String(item.kind || "").toUpperCase()} / ${item.source}`;
      const rowChildren = [
        renderThumbnail(item, isActive),
        ui.col(ITEM_TEXT_COL, [
          ui.text(item.title, isActive ? TITLE_SEMIBOLD : TITLE_REGULAR),
          ui.text(desc, DESC_TEXT),
        ]),
      ];
      if (isActive) {
        rowChildren.push(ui.badge({ key: `badge-${item.id}`, text: t("library.active"), variant: "accent" }));
      }
      rowChildren.push(
        ui.button({
          key: `fav-${item.id}`,
          text: isFav ? t("library.unfav") : t("library.fav"),
          size: "small",
          variant: "ghost",
          onPress: view.Handler(() => { actions.toggleFavorite(item.id); }),
        }),
        ui.button({
          key: `hid-${item.id}`,
          text: isHid ? t("library.unhide") : t("library.hide"),
          size: "small",
          variant: "ghost",
          onPress: view.Handler(() => { actions.toggleHidden(item.id); }),
        }),
      );
      if (isRemovable) {
        rowChildren.push(
          ui.button({
            key: `rm-${item.id}`,
            text: t("library.remove"),
            size: "small",
            variant: "danger",
            onPress: view.Handler(() => { void actions.removeItem(item); }),
          }),
        );
      }
      rowChildren.push(
        ui.button({
          key: `app-${item.id}`,
          text: t("library.apply"),
          size: "small",
          variant: isActive ? "primary" : "neutral",
          onPress: view.Handler(() => { void actions.selectItem(item); }),
        }),
      );
      return ui.frame(isActive ? CARD_ACTIVE : CARD_IDLE, { key: `item-${item.id}` }, rowChildren);
    });

    const listBody = rows.length > 0
      ? ui.col(LIST_COL, rows)
      : ui.text(t("library.empty"), HINT_TEXT);

    const pager = total > PAGE_SIZE
      ? ui.row(ACTION_ROW, [
          ui.text(
            `${start + 1}-${Math.min(start + PAGE_SIZE, total)} / ${total}`,
            DESC_TEXT,
          ),
          ui.spacer(),
          ui.button({
            key: "lib-prev-page",
            text: t("library.prevPage"),
            size: "small",
            variant: "outline",
            disabled: libraryPage <= 0,
            onPress: view.Handler(() => {
              libraryPage = Math.max(0, libraryPage - 1);
              actions.redraw();
            }),
          }),
          ui.text(`${libraryPage + 1} / ${totalPages}`, DESC_TEXT),
          ui.button({
            key: "lib-next-page",
            text: t("library.nextPage"),
            size: "small",
            variant: "outline",
            disabled: libraryPage >= totalPages - 1,
            onPress: view.Handler(() => {
              libraryPage = Math.min(totalPages - 1, libraryPage + 1);
              actions.redraw();
            }),
          }),
        ])
      : null;

    const quickFrameBar = ui.frame(
      DROP_FRAME,
      { key: "lib-quick-framing", direction: "col", gap: 8 },
      [
        ui.row(ACTION_ROW, [
          ui.segmented({
            key: "lib-qf-fit",
            value: a.fit || "fill",
            showLabels: true,
            items: [
              { id: "fill", label: t("fit.fill") },
              { id: "fit", label: t("fit.fit") },
              { id: "stretch", label: t("fit.stretch") },
              { id: "tile", label: t("fit.tile") },
              { id: "center", label: t("fit.center") },
            ],
            onChange: view.Handler((ev) => {
              actions.patchConfig({ appearance: { fit: (ev && ev.value) || "fill" } }, true, true, false);
            }),
          }),
          ui.spacer(),
          ui.button({
            key: "lib-qf-reset",
            text: t("geometry.resetPos"),
            size: "small",
            variant: "outline",
            onPress: view.Handler(() => {
              actions.patchConfig({
                appearance: { zoom: 1.0, panX: 0, panY: 0, anchor: "center", fit: "fill", aspectScaleX: 1.0, aspectScaleY: 1.0 },
              }, true, true, false);
            }),
          }),
        ]),
        ui.row(ACTION_ROW, [
          ui.text(`${t("geometry.zoom")}: ${(a.zoom || 1).toFixed(2)}x`, DESC_TEXT),
          ui.slider({
            key: "lib-qf-zoom",
            w: 110,
            value: a.zoom,
            min: 0.25,
            max: 4.0,
            step: 0.05,
            showValue: false,
            onChange: view.Handler((ev) => {
              const next = ev && typeof ev.numberValue === "number" ? ev.numberValue : a.zoom;
              const committed = Boolean(ev && ev.committed);
              actions.patchConfig({ appearance: { zoom: next } }, committed, committed, !committed);
            }),
          }),
          ui.text(`X: ${Math.round((a.panX || 0) * 100)}%`, DESC_TEXT),
          ui.slider({
            key: "lib-qf-panx",
            w: 110,
            value: a.panX,
            min: -1.0,
            max: 1.0,
            step: 0.02,
            showValue: false,
            onChange: view.Handler((ev) => {
              const next = ev && typeof ev.numberValue === "number" ? ev.numberValue : a.panX;
              const committed = Boolean(ev && ev.committed);
              actions.patchConfig({ appearance: { panX: next } }, committed, committed, !committed);
            }),
          }),
          ui.text(`Y: ${Math.round((a.panY || 0) * 100)}%`, DESC_TEXT),
          ui.slider({
            key: "lib-qf-pany",
            w: 110,
            value: a.panY,
            min: -1.0,
            max: 1.0,
            step: 0.02,
            showValue: false,
            onChange: view.Handler((ev) => {
              const next = ev && typeof ev.numberValue === "number" ? ev.numberValue : a.panY;
              const committed = Boolean(ev && ev.committed);
              actions.patchConfig({ appearance: { panY: next } }, committed, committed, !committed);
            }),
          }),
        ]),
      ],
    );

    const children = [actionBar];
    if (framingBanner) children.push(framingBanner);
    children.push(quickFrameBar, dropZone, urlRow, filterRow, listBody);
    if (pager) children.push(pager);
    return ui.col(TAB_COL, children);
  }

  function renderAppearanceTab(view) {
    const a = state.config.appearance;
    const updA = (key) => (val, committed) => {
      const isCommit = committed !== false;
      actions.patchConfig({ appearance: { [key]: val } }, isCommit, isCommit, !isCommit);
    };

    const shaderChips = ui.row(COMPACT_ROW, BUILT_IN_SHADERS.map((s) => {
      const active = state.config.activeKind === "shader" && state.config.shaderPreset === s.id;
      return ui.button({
        key: `ap-shader-${s.id}`,
        text: s.name,
        size: "small",
        variant: active ? "primary" : "neutral",
        onPress: view.Handler(() => {
          void actions.selectItem({ id: `shader:${s.id}`, title: s.name, kind: "shader", source: "builtin" });
        }),
      });
    }));

    const shaderSection = [
      ui.settingsRow({ key: "row-we-shader-pick", id: "we-shader-pick", title: t("appearance.activeShader") }, shaderChips),
      sliderRow(view, "we-speed", t("appearance.shaderSpeed"), a.shaderSpeed, 0, 3.0, 0.05, (v) => `${(v || 0).toFixed(2)}x`, updA("shaderSpeed")),
      sliderRow(view, "we-scale", t("appearance.shaderScale"), a.shaderScale, 0.25, 4.0, 0.05, (v) => `${(v || 1).toFixed(2)}x`, updA("shaderScale")),
      sliderRow(view, "we-complexity", t("appearance.shaderComplexity"), a.shaderComplexity, 0.25, 2.0, 0.05, (v) => `${(v || 1).toFixed(2)}x`, updA("shaderComplexity")),
      ui.settingsRow(
        { key: "row-we-shader-colmode", id: "we-shader-colmode", title: t("appearance.shaderColorMode") },
        ui.segmented({
          key: "seg-we-shader-colmode",
          value: a.shaderColorMode || "theme",
          showLabels: true,
          items: [
            { id: "theme", label: t("appearance.colorTheme") },
            { id: "custom", label: t("appearance.colorCustom") },
          ],
          onChange: view.Handler((ev) => { updA("shaderColorMode")((ev && ev.value) || "theme", true); }),
        }),
      ),
    ];

    if (a.shaderColorMode === "custom") {
      shaderSection.push(
        ui.settingsRow(
          { key: "row-we-shader-pri", id: "we-shader-pri", title: t("appearance.shaderPrimaryColor"), description: a.shaderPrimaryColor },
          colorRow(view, "ap-pri", a.shaderPrimaryColor, SHADER_SWATCHES, editors.shaderPrimary, false, updA("shaderPrimaryColor")),
        ),
        ui.settingsRow(
          { key: "row-we-shader-sec", id: "we-shader-sec", title: t("appearance.shaderSecondaryColor"), description: a.shaderSecondaryColor },
          colorRow(view, "ap-sec", a.shaderSecondaryColor, SHADER_SWATCHES, editors.shaderSecondary, false, updA("shaderSecondaryColor")),
        ),
      );
    }

    return ui.col(TAB_COL, [
      ui.settingsList({ key: "list-shaders", title: t("appearance.quickShaders") }, shaderSection),
      resetSectionRow(view, "shader", "shader"),
      ui.settingsList({ key: "list-compositing", title: t("appearance.compositing") }, [
        ui.settingsRow(
          { key: "row-we-region", id: "we-region", title: t("appearance.region") },
          ui.select({
            key: "sel-we-region",
            value: a.region,
            options: [
              { value: "window", label: t("region.window") },
              { value: "content-and-sidebar", label: t("region.contentSidebar") },
              { value: "content", label: t("region.content") },
              { value: "sidebar", label: t("region.sidebar") },
              { value: "timeline", label: t("region.timeline") },
            ],
            onChange: view.Handler((ev) => { updA("region")(ev && ev.value, true); }),
          }),
        ),
        ui.settingsRow(
          { key: "row-we-composite", id: "we-composite", title: t("appearance.compositeMode") },
          ui.select({
            key: "sel-we-composite",
            value: a.compositeMode,
            options: [
              { value: "smart-glass", label: t("composite.smartGlass") },
              { value: "adaptive-readability", label: t("composite.adaptive") },
              { value: "chroma-key", label: t("composite.chromaKey") },
              { value: "soft-blend", label: t("composite.softBlend") },
            ],
            onChange: view.Handler((ev) => { updA("compositeMode")(ev && ev.value, true); }),
          }),
        ),
        sliderRow(view, "we-opacity", t("appearance.opacity"), a.opacity, 0, 1, 0.01, pct, updA("opacity")),
        sliderRow(view, "we-sidebar-opacity", t("appearance.sidebarOpacity"), a.sidebarOpacity, 0, 1, 0.01, pct, updA("sidebarOpacity")),
        sliderRow(view, "we-blur", t("appearance.blur"), a.blur, 0, 24, 0.5, (v) => `${(v || 0).toFixed(1)} px`, updA("blur")),
        sliderRow(view, "we-specular", t("appearance.glassSpecular"), a.glassSpecular, 0, 0.6, 0.01, pct, updA("glassSpecular")),
        sliderRow(view, "we-text-guard", t("appearance.textProtection"), a.textProtection, 0, 1, 0.01, pct, updA("textProtection")),
        sliderRow(view, "we-scrim", t("appearance.scrim"), a.scrimOpacity, 0, 0.9, 0.01, pct, updA("scrimOpacity")),
        ui.settingsRow(
          { key: "row-we-scrim-color", id: "we-scrim-color", title: t("appearance.scrimColor"), description: a.scrimColor },
          colorRow(view, "ap-scrim", a.scrimColor, SCRIM_SWATCHES, editors.scrimColor, true, updA("scrimColor")),
        ),
        sliderRow(view, "we-tint", t("appearance.tintStrength"), a.tintStrength, 0, 0.6, 0.01, pct, updA("tintStrength")),
        ui.settingsRow(
          { key: "row-we-tint-color", id: "we-tint-color", title: t("appearance.tintColor"), description: a.tintColor },
          colorRow(view, "ap-tint", a.tintColor, TINT_SWATCHES, editors.tintColor, false, updA("tintColor")),
        ),
        switchRow(view, "we-yield", t("appearance.settingsYield"), t("appearance.settingsYieldDesc"), a.settingsYield, (v) => updA("settingsYield")(v, true)),
        sliderRow(view, "we-yield-factor", t("appearance.settingsYieldFactor"), a.settingsYieldFactor, 0.1, 1.0, 0.05, pct, updA("settingsYieldFactor")),
        sliderRow(view, "we-crossfade", t("appearance.crossfadeMs"), a.crossfadeMs, 0, 2000, 50, (v) => `${Math.round(v || 0)} ms`, updA("crossfadeMs")),
      ]),
      resetSectionRow(view, "glass", "glass"),
      ui.settingsList({ key: "list-theme-follow", title: t("appearance.themeFollow") }, [
        switchRow(
          view,
          "we-auto-theme",
          t("appearance.autoThemeFollow"),
          t("appearance.autoThemeFollowDesc"),
          state.config.autoThemeFollow,
          (v) => actions.patchConfig({ autoThemeFollow: v }, true, true, false),
        ),
        ui.settingsRow(
          { key: "row-we-dark-wp", id: "we-dark-wp", title: t("appearance.darkWallpaper"), description: state.config.darkWallpaperId },
          ui.button({
            key: "btn-we-dark-wp",
            text: t("appearance.setCurrent"),
            size: "small",
            variant: "neutral",
            onPress: view.Handler(() => actions.setThemeWallpaper("dark")),
          }),
        ),
        ui.settingsRow(
          { key: "row-we-light-wp", id: "we-light-wp", title: t("appearance.lightWallpaper"), description: state.config.lightWallpaperId },
          ui.button({
            key: "btn-we-light-wp",
            text: t("appearance.setCurrent"),
            size: "small",
            variant: "neutral",
            onPress: view.Handler(() => actions.setThemeWallpaper("light")),
          }),
        ),
      ]),
    ]);
  }

  function renderGeometryTab(view) {
    const a = state.config.appearance;
    const updA = (key) => (val, committed) => {
      const isCommit = committed !== false;
      actions.patchConfig({ appearance: { [key]: val } }, isCommit, isCommit, !isCommit);
    };

    const clampPan = (v) => Math.max(-1.0, Math.min(1.0, Math.round(v * 100) / 100));

    const anchorRows = [
      [
        { id: "top-left", label: t("anchor.topLeft") },
        { id: "top", label: t("anchor.top") },
        { id: "top-right", label: t("anchor.topRight") },
      ],
      [
        { id: "left", label: t("anchor.left") },
        { id: "center", label: t("anchor.center") },
        { id: "right", label: t("anchor.right") },
      ],
      [
        { id: "bottom-left", label: t("anchor.bottomLeft") },
        { id: "bottom", label: t("anchor.bottom") },
        { id: "bottom-right", label: t("anchor.bottomRight") },
      ],
    ];

    const focusGrid = ui.col({ key: "geo-focus-grid", gap: 4 }, anchorRows.map((row, ri) =>
      ui.row({ key: `geo-focus-r-${ri}`, gap: 4 }, row.map((cell) =>
        ui.button({
          key: `geo-anc-${cell.id}`,
          text: cell.label,
          size: "small",
          variant: (a.anchor || "center") === cell.id ? "primary" : "neutral",
          onPress: view.Handler(() => { updA("anchor")(cell.id, true); }),
        }),
      )),
    ));

    const zoomPresets = ui.row(COMPACT_ROW, [0.75, 1, 1.25, 1.5, 2, 3].map((z) =>
      ui.button({
        key: `geo-zoom-${z}`,
        text: `${z}x`,
        size: "small",
        variant: Math.abs((a.zoom || 1) - z) < 0.03 ? "primary" : "neutral",
        onPress: view.Handler(() => { updA("zoom")(z, true); }),
      }),
    ));

    const makeNudgeRow = (axisKey, field, curVal) =>
      ui.row(COMPACT_ROW, [-0.1, -0.02, 0, 0.02, 0.1].map((delta) =>
        ui.button({
          key: `geo-nudge-${axisKey}-${delta}`,
          text: delta === 0 ? "0%" : `${delta > 0 ? "+" : ""}${Math.round(delta * 100)}%`,
          size: "small",
          variant: delta === 0 ? "outline" : "neutral",
          onPress: view.Handler(() => {
            updA(field)(delta === 0 ? 0 : clampPan((curVal || 0) + delta), true);
          }),
        }),
      ));

    const rotQuick = ui.row(COMPACT_ROW, [0, 90, 180, -90].map((deg) =>
      ui.button({
        key: `geo-rot-${deg}`,
        text: `${deg}°`,
        size: "small",
        variant: Math.round(a.rotationDeg || 0) === deg ? "primary" : "neutral",
        onPress: view.Handler(() => { updA("rotationDeg")(deg, true); }),
      }),
    ));

    return ui.col(TAB_COL, [
      ui.settingsList({ key: "list-geometry", title: t("geometry.framing") }, [
        ui.settingsRow(
          { key: "row-we-fit", id: "we-fit", title: t("appearance.fit") },
          ui.segmented({
            key: "seg-we-fit",
            value: a.fit,
            showLabels: true,
            items: [
              { id: "fill", label: t("fit.fill") },
              { id: "fit", label: t("fit.fit") },
              { id: "stretch", label: t("fit.stretch") },
              { id: "tile", label: t("fit.tile") },
              { id: "center", label: t("fit.center") },
            ],
            onChange: view.Handler((ev) => { updA("fit")(ev && ev.value, true); }),
          }),
        ),
        ui.settingsRow(
          { key: "row-we-anchor-grid", id: "we-anchor-grid", title: t("geometry.focusGrid") },
          focusGrid,
        ),
        sliderRow(view, "we-zoom", t("geometry.zoom"), a.zoom, 0.25, 4.0, 0.05, (v) => `${(v || 1).toFixed(2)}x`, updA("zoom")),
        ui.settingsRow({ key: "row-we-zoom-quick", id: "we-zoom-quick", title: t("geometry.quickZoom") }, zoomPresets),
        sliderRow(view, "we-panx", t("appearance.panX"), a.panX, -1.0, 1.0, 0.01, (v) => `${Math.round((v || 0) * 100)}%`, updA("panX")),
        ui.settingsRow({ key: "row-we-nudge-x", id: "we-nudge-x", title: t("geometry.nudgeX") }, makeNudgeRow("x", "panX", a.panX)),
        sliderRow(view, "we-pany", t("appearance.panY"), a.panY, -1.0, 1.0, 0.01, (v) => `${Math.round((v || 0) * 100)}%`, updA("panY")),
        ui.settingsRow({ key: "row-we-nudge-y", id: "we-nudge-y", title: t("geometry.nudgeY") }, makeNudgeRow("y", "panY", a.panY)),
        sliderRow(view, "we-scalex", t("geometry.scaleX"), a.aspectScaleX, 0.5, 2.0, 0.02, (v) => `${(v || 1).toFixed(2)}x`, updA("aspectScaleX")),
        sliderRow(view, "we-scaley", t("geometry.scaleY"), a.aspectScaleY, 0.5, 2.0, 0.02, (v) => `${(v || 1).toFixed(2)}x`, updA("aspectScaleY")),
        sliderRow(view, "we-rotation", t("geometry.rotation"), a.rotationDeg, -180, 180, 1, (v) => `${Math.round(v || 0)}°`, updA("rotationDeg")),
        ui.settingsRow({ key: "row-we-rot-quick", id: "we-rot-quick", title: t("geometry.quickAngles") }, rotQuick),
        switchRow(view, "we-flipx", t("geometry.flipX"), null, a.flipX, (v) => updA("flipX")(v, true)),
        switchRow(view, "we-flipy", t("geometry.flipY"), null, a.flipY, (v) => updA("flipY")(v, true)),
      ]),
      resetSectionRow(view, "geometry", "geometry"),
      ui.settingsList({ key: "list-shapes", title: t("shape.section") }, [
        ui.settingsRow(
          { key: "row-we-mask-shape", id: "we-mask-shape", title: t("shape.maskShape") },
          ui.segmented({
            key: "seg-we-mask-shape",
            value: a.maskShape || "none",
            showLabels: true,
            items: [
              { id: "none", label: t("shape.noneShort") },
              { id: "rounded", label: t("shape.roundedShort") },
              { id: "squircle", label: t("shape.squircleShort") },
              { id: "ellipse", label: t("shape.ellipseShort") },
              { id: "diamond", label: t("shape.diamondShort") },
              { id: "band", label: t("shape.bandShort") },
            ],
            onChange: view.Handler((ev) => { updA("maskShape")((ev && ev.value) || "none", true); }),
          }),
        ),
        sliderRow(view, "we-mask-radius", t("shape.maskRadius"), a.maskRadius, 0, 0.5, 0.01, pct, updA("maskRadius")),
        sliderRow(view, "we-mask-soft", t("shape.maskSoftness"), a.maskSoftness, 0.005, 0.35, 0.005, pct, updA("maskSoftness")),
        sliderRow(view, "we-mask-inset", t("shape.maskInset"), a.maskInset, 0, 0.35, 0.005, pct, updA("maskInset")),
        sliderRow(view, "we-frame-glow", t("shape.borderGlow"), a.frameBorderGlow, 0, 1.0, 0.01, pct, updA("frameBorderGlow")),
      ]),
      resetSectionRow(view, "shape", "shape"),
      ui.settingsList({ key: "list-grading", title: t("appearance.grading") }, [
        sliderRow(view, "we-brightness", t("appearance.brightness"), a.brightness, 0.2, 2.0, 0.02, (v) => (v || 1).toFixed(2), updA("brightness")),
        sliderRow(view, "we-contrast", t("appearance.contrast"), a.contrast, 0.4, 2.0, 0.02, (v) => (v || 1).toFixed(2), updA("contrast")),
        sliderRow(view, "we-saturation", t("appearance.saturation"), a.saturation, 0, 2.0, 0.02, (v) => (v || 1).toFixed(2), updA("saturation")),
        sliderRow(view, "we-gamma", t("grading.gamma"), a.gamma, 0.5, 2.0, 0.02, (v) => (v || 1).toFixed(2), updA("gamma")),
        sliderRow(view, "we-temp", t("grading.temperature"), a.temperature, -1, 1, 0.02, (v) => `${v > 0 ? "+" : ""}${Math.round((v || 0) * 100)}`, updA("temperature")),
        sliderRow(view, "we-hue", t("appearance.hueShift"), a.hueShift, -180, 180, 1, (v) => `${Math.round(v || 0)}°`, updA("hueShift")),
        sliderRow(view, "we-vignette", t("appearance.vignette"), a.vignette, 0, 1, 0.01, pct, updA("vignette")),
        sliderRow(view, "we-vig-radius", t("grading.vignetteRadius"), a.vignetteRadius, 0.2, 1.2, 0.02, pct, updA("vignetteRadius")),
        sliderRow(view, "we-vig-soft", t("grading.vignetteSoftness"), a.vignetteSoftness, 0.1, 1.0, 0.02, pct, updA("vignetteSoftness")),
        sliderRow(view, "we-ca", t("grading.chromaticAberration"), a.chromaticAberration, 0, 1.0, 0.01, pct, updA("chromaticAberration")),
        sliderRow(view, "we-grain", t("appearance.grain"), a.grain, 0, 0.25, 0.005, pct, updA("grain")),
        sliderRow(view, "we-crt", t("appearance.crt"), a.crtScanlines, 0, 1, 0.01, pct, updA("crtScanlines")),
      ]),
      resetSectionRow(view, "grading", "grading"),
    ]);
  }

  function renderPerformanceTab(view) {
    const p = state.config.performance;
    const r = state.config.rotation;
    const u = state.config.ui;
    const rt = actions.getRuntime();
    const updP = (key) => (val) => actions.patchConfig({ performance: { [key]: val } }, true, true, false);
    const updR = (key) => (val) => actions.patchConfig({ rotation: { [key]: val } }, true, false, false);
    const updU = (key) => (val) => actions.patchConfig({ ui: { [key]: val } }, true, false, false);

    return ui.col(TAB_COL, [
      ui.settingsList({ key: "list-perf-power", title: t("perf.power") }, [
        switchRow(view, "we-blur-pause", t("perf.pauseOnBlur"), null, p.pauseOnBlur, updP("pauseOnBlur")),
        switchRow(view, "we-hide-pause", t("perf.pauseOnHidden"), null, p.pauseOnHidden, updP("pauseOnHidden")),
        switchRow(view, "we-rm", t("perf.reducedMotion"), null, p.respectReducedMotion, updP("respectReducedMotion")),
        switchRow(view, "we-idle-clock", t("perf.idleStaticClock"), t("perf.idleStaticClockDesc"), p.idleStaticClock, updP("idleStaticClock")),
        ui.settingsRow(
          { key: "row-we-fps", id: "we-fps", title: t("perf.videoFps") },
          ui.segmented({
            key: "seg-we-fps",
            value: String(p.videoFps),
            showLabels: true,
            items: ["15", "24", "30", "60"].map((v) => ({ id: v, label: v })),
            onChange: view.Handler((ev) => updP("videoFps")(Number((ev && ev.value) || 24))),
          }),
        ),
        ui.settingsRow(
          { key: "row-we-max-img", id: "we-max-img", title: t("perf.maxImageDim") },
          ui.segmented({
            key: "seg-we-max-img",
            value: String(p.maxImageDimension),
            showLabels: true,
            items: ["1280", "1920", "2560", "3840"].map((v) => ({ id: v, label: v })),
            onChange: view.Handler((ev) => {
              const nextDim = Number((ev && ev.value) || 2560);
              actions.patchConfig({ performance: { maxImageDimension: nextDim } }, true, true, false);
              if (typeof actions.reloadActiveAsset === "function") actions.reloadActiveAsset();
            }),
          }),
        ),
        ui.settingsRow(
          { key: "row-we-vid-width", id: "we-vid-width", title: t("perf.videoMaxWidth") },
          ui.segmented({
            key: "seg-we-vid-width",
            value: String(p.videoMaxWidth),
            showLabels: true,
            items: ["640", "960", "1280", "1920"].map((v) => ({ id: v, label: v })),
            onChange: view.Handler((ev) => updP("videoMaxWidth")(Number((ev && ev.value) || 1280))),
          }),
        ),
      ]),
      ui.settingsList({ key: "list-perf-ui", title: t("perf.uiSurface") }, [
        switchRow(view, "we-titlebar-pill", t("perf.showPill"), null, u.showTitlebarPill, updU("showTitlebarPill")),
        ui.settingsRow(
          { key: "row-we-pill-style", id: "we-pill-style", title: t("perf.pillStyle") },
          ui.segmented({
            key: "seg-we-pill-style",
            value: u.titlebarPillStyle || "compact",
            showLabels: true,
            items: [
              { id: "compact", label: t("perf.pillCompact") },
              { id: "icon", label: t("perf.pillIcon") },
              { id: "status", label: t("perf.pillStatus") },
            ],
            onChange: view.Handler((ev) => updU("titlebarPillStyle")((ev && ev.value) || "compact")),
          }),
        ),
        switchRow(view, "we-tui-banner", t("perf.tuiHomeBanner"), null, u.tuiHomeBanner, updU("tuiHomeBanner")),
        switchRow(view, "we-tui-badge", t("perf.tuiStatusBadge"), null, u.tuiStatusBadge, updU("tuiStatusBadge")),
      ]),
      ui.settingsList({ key: "list-perf-rotation", title: t("perf.rotation") }, [
        switchRow(view, "we-rot-en", t("perf.rotationEnabled"), null, r.enabled, updR("enabled")),
        ui.settingsRow(
          { key: "row-we-rot-order", id: "we-rot-order", title: t("perf.rotationOrder") },
          ui.segmented({
            key: "seg-we-rot-order",
            value: r.order,
            showLabels: true,
            items: [
              { id: "sequential", label: t("perf.sequential") },
              { id: "shuffle", label: t("perf.shuffle") },
            ],
            onChange: view.Handler((ev) => updR("order")((ev && ev.value) || "sequential")),
          }),
        ),
        sliderRow(
          view,
          "we-rot-int",
          t("perf.rotationInterval"),
          r.intervalMinutes,
          1,
          180,
          1,
          (v) => `${Math.round(v || 30)} min`,
          (v, committed) => actions.patchConfig({ rotation: { intervalMinutes: v } }, committed, false, !committed),
        ),
      ]),
      ui.settingsList({ key: "list-perf-diag", title: t("perf.diagnostics") }, [
        ui.settingsRow(
          { key: "row-we-diag-contract", id: "we-diag-contract", title: t("diag.contractShader") },
          ui.badge({ key: "badge-diag-contract", text: `${caps.features.contract} / ${rt.shaderStatus}`, variant: rt.shaderStatus === "failed" ? "danger" : "neutral" }),
        ),
        ui.settingsRow(
          { key: "row-we-diag-clock", id: "we-diag-clock", title: t("diag.clockMode") },
          ui.text(`${rt.clockActive ? "active" : "idle"} / ${rt.activeMode}`, DESC_TEXT),
        ),
        ui.settingsRow(
          { key: "row-we-diag-rpc", id: "we-diag-rpc", title: t("diag.rpcFfmpeg") },
          ui.text(`${state.rpcOnline ? "online" : (state.lastRpcError ? `offline (${state.lastRpcError})` : "standalone")} / ${state.ffmpegAvailable ? "ready" : "missing"}`, DESC_TEXT),
        ),
        ui.settingsRow(
          { key: "row-we-diag-err", id: "we-diag-err", title: t("diag.lastStatus") },
          ui.text(rt.lastError || "ok", rt.lastError ? DANGER_TEXT : DESC_TEXT),
        ),
      ]),
    ]);
  }

  function renderPresetsTab(view) {
    const presetRows = (state.presets || []).map((p) => {
      const children = [
        ui.col(ITEM_TEXT_COL, [
          ui.text(p.name, TITLE_SEMIBOLD),
          ui.text(p.builtIn ? t("presets.builtIn") : t("presets.custom"), DESC_TEXT),
        ]),
      ];
      if (!p.builtIn) {
        children.push(
          ui.button({
            key: `preset-del-${p.id}`,
            text: t("presets.delete"),
            size: "small",
            variant: "danger",
            onPress: view.Handler(() => { void actions.deletePreset(p.id); }),
          }),
        );
      }
      children.push(
        ui.button({
          key: `preset-app-${p.id}`,
          text: t("presets.apply"),
          size: "small",
          variant: "primary",
          onPress: view.Handler(() => { void actions.applyPreset(p.id); }),
        }),
      );
      return ui.frame(CARD_IDLE, { key: `preset-card-${p.id}` }, children);
    });

    return ui.col(TAB_COL, [
      ui.row(ACTION_ROW, [
        ui.field({
          key: "preset-name-input",
          grow: 1,
          editor: editors.presetName,
          placeholder: t("presets.namePlaceholder"),
          clearable: Boolean(editors.presetName && editors.presetName.Text().length > 0),
        }),
        ui.button({
          key: "preset-save-btn",
          text: t("presets.save"),
          size: "small",
          variant: "primary",
          onPress: view.Handler(() => {
            const val = editors.presetName ? editors.presetName.Text().trim() : "";
            if (val) {
              void actions.savePreset(val);
              if (editors.presetName) editors.presetName.SetText("");
            }
          }),
        }),
        ui.button({ key: "preset-copy-json", text: t("presets.copyJson"), size: "small", variant: "neutral", onPress: view.Handler(() => actions.copyPresetJson()) }),
        ui.button({
          key: "preset-save-file",
          text: t("presets.saveFile"),
          size: "small",
          variant: "neutral",
          disabled: !caps.features.saveFileAs,
          onPress: view.Handler(() => { void actions.savePresetToFile(); }),
        }),
        ui.button({ key: "preset-reset-all", text: t("presets.reset"), size: "small", variant: "danger", onPress: view.Handler(() => actions.resetDefaults()) }),
      ]),
      ui.col(LIST_COL, presetRows),
      ui.row(ACTION_ROW, [
        ui.field({
          key: "preset-import-input",
          grow: 1,
          editor: editors.presetImport,
          placeholder: t("presets.importPlaceholder"),
          mono: true,
        }),
        ui.button({
          key: "preset-import-btn",
          text: t("presets.import"),
          size: "small",
          variant: "neutral",
          onPress: view.Handler(() => {
            const val = editors.presetImport ? editors.presetImport.Text().trim() : "";
            if (val) {
              void actions.importPresetJson(val);
              if (editors.presetImport) editors.presetImport.SetText("");
            }
          }),
        }),
      ]),
    ]);
  }

  function render(view) {
    let body = null;
    if (activeTab === "library") body = renderLibraryTab(view);
    else if (activeTab === "appearance") body = renderAppearanceTab(view);
    else if (activeTab === "geometry") body = renderGeometryTab(view);
    else if (activeTab === "performance") body = renderPerformanceTab(view);
    else body = renderPresetsTab(view);

    return ui.col(ROOT_COL, [
      ui.tabs({
        key: "we-studio-tabs",
        variant: "pill",
        value: activeTab,
        items: [
          { id: "library", label: t("tabs.library") },
          { id: "appearance", label: t("tabs.appearance") },
          { id: "geometry", label: t("tabs.geometry") },
          { id: "performance", label: t("tabs.performance") },
          { id: "presets", label: t("tabs.presets") },
        ],
        onChange: view.Handler((ev) => {
          activeTab = (ev && ev.value) || "library";
          actions.redraw();
        }),
      }),
      body,
    ]);
  }

  function renderActions(view) {
    return ui.row(ACTION_ROW, [
      ui.button({
        key: "we-act-toggle",
        text: state.config.enabled ? t("actions.disable") : t("actions.enable"),
        size: "small",
        variant: "neutral",
        onPress: view.Handler(() => actions.patchConfig({ enabled: !state.config.enabled }, true, true, false)),
      }),
      ui.button({
        key: "we-act-fit-sharp",
        text: t("actions.fitSharp"),
        size: "small",
        variant: "outline",
        onPress: view.Handler(() => { actions.applyFullSharp(); }),
      }),
      ui.button({
        key: "we-act-next",
        text: t("actions.next"),
        size: "small",
        variant: "neutral",
        onPress: view.Handler(() => { void actions.nextWallpaper("sequential"); }),
      }),
      ui.button({
        key: "we-act-reload",
        text: t("actions.reloadShader"),
        size: "small",
        variant: "outline",
        onPress: view.Handler(() => actions.reloadShader()),
      }),
    ]);
  }

  function thumbVersion() {
    if (activeTab !== "library" || !thumbCache || typeof thumbCache.versionKey !== "function") return "";
    return thumbCache.versionKey(lastPageItems);
  }

  return { render, renderActions, thumbVersion };
}

module.exports = { createSettingsUi };
