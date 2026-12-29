import { Rpc } from "@opencode/plugin/rpc"
import { PLUGIN_ID } from "./core/meta.js"

const ANY_OBJECT = {
  type: "object",
  additionalProperties: true,
} as const

const EMPTY_OBJECT = {
  type: "object",
  additionalProperties: false,
} as const

export const WallpaperRpc = Rpc.define({
  id: PLUGIN_ID,
  methods: {
    getState: {
      input: EMPTY_OBJECT,
      output: ANY_OBJECT,
    },
    updateSettings: {
      input: {
        type: "object",
        properties: {
          patch: ANY_OBJECT,
        },
        required: ["patch"],
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    listWallpapers: {
      input: EMPTY_OBJECT,
      output: ANY_OBJECT,
    },
    scanLibrary: {
      input: EMPTY_OBJECT,
      output: ANY_OBJECT,
    },
    selectWallpaper: {
      input: {
        type: "object",
        properties: {
          id: { type: "string" },
        },
        required: ["id"],
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    nextWallpaper: {
      input: {
        type: "object",
        properties: {
          order: { type: "string", enum: ["sequential", "shuffle"] },
          favoritesOnly: { type: "boolean" },
        },
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    readAssetBase64: {
      input: {
        type: "object",
        properties: {
          id: { type: "string" },
          preview: { type: "boolean" },
          thumb: { type: "boolean" },
          maxWidth: { type: "number" },
        },
        required: ["id"],
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    readVideoFrame: {
      input: {
        type: "object",
        properties: {
          id: { type: "string" },
          lastSeq: { type: "number" },
        },
        required: ["id"],
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    stopVideo: {
      input: EMPTY_OBJECT,
      output: ANY_OBJECT,
    },
    importLocalFile: {
      input: {
        type: "object",
        properties: {
          filePath: { type: "string" },
          title: { type: "string" },
        },
        required: ["filePath"],
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    removeImported: {
      input: {
        type: "object",
        properties: {
          id: { type: "string" },
        },
        required: ["id"],
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    savePreset: {
      input: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
        },
        required: ["name"],
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    applyPreset: {
      input: {
        type: "object",
        properties: {
          id: { type: "string" },
        },
        required: ["id"],
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    deletePreset: {
      input: {
        type: "object",
        properties: {
          id: { type: "string" },
        },
        required: ["id"],
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    exportPreset: {
      input: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
        },
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
    importPreset: {
      input: {
        type: "object",
        properties: {
          json: { type: "string" },
        },
        required: ["json"],
        additionalProperties: false,
      },
      output: ANY_OBJECT,
    },
  },
  events: {
    stateChanged: {
      schema: ANY_OBJECT,
    },
    libraryChanged: {
      schema: ANY_OBJECT,
    },
  },
})

export type WallpaperRpcDefinition = typeof WallpaperRpc
