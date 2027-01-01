import { createSearchStore } from "../place-search"
import { createContext, useContext } from "react"
import { createActiveColorStore, useActiveColorStore } from "./active-color-store"
import type { VectorLayers } from "../layer-fields"
import type { SpritePreview } from "../metadata"
import type { StyleSpecRoot } from "../../../style-spec-types"
import { create, type StateCreator, useStore } from "zustand"
import type { MapOptions, SourceSpecification } from "maplibre-gl"
import latest from "../../../style-spec"
import type { MappedError } from "../definitions"

export type MapState =
  | "map"
  | "inspect"
  | "filter-achromatopsia"
  | "filter-deuteranopia"
  | "filter-protanopia"
  | "filter-tritanopia"

export type AppSideView = "layers" | "sources" | "fonts" | "icons" | "styles" | "codeEditor" | "settings"

type MapView = {
  zoom: number
  center: {
    lng: number
    lat: number
  }
}

export type SourceWithLayers = SourceSpecification & {
  layers: string[]
  fields?: Record<string, string[]>
  metadataLoadFailed?: boolean
}

type DebugOptions = Partial<MapOptions> & {
  showTileBoundaries: boolean
  showCollisionBoxes: boolean
  showOverdrawInspector: boolean
}

const defaultModalState = {
  sources: false,
  open: false,
  shortcuts: false,
  export: false,
  debug: false,
}

export type ModalTypes = keyof typeof defaultModalState

export function isModalType(value: string): value is ModalTypes {
  return Object.hasOwn(defaultModalState, value)
}

export type EditorUiState = {
  draftErrors: Record<string, string[]>
  setDraftErrors(id: string, errors: string[]): void
  remoteSaving: boolean
  setRemoteSaving(value: boolean): void
  openFailed: boolean
  loadFailed: boolean
  recoveryText?: string
  errors: MappedError[]
  infos: string[]
  selectedLayerIndex: number | null
  selectedLayerOriginalId?: string
  sources: { [key: string]: SourceWithLayers }
  sourceNames: Record<string, string>
  geometryTypes: Record<string, string[]>
  vectorLayers: VectorLayers
  spriteSources: { id: string; icons: string[] }[]
  spritePreviews: Record<string, SpritePreview>
  customFonts: string[]
  fontNames: Record<string, string>
  spec: StyleSpecRoot
  mapView: MapView
  mapState: MapState
  maplibreGlDebugOptions: DebugOptions
  isOpen: Record<ModalTypes, boolean>
  fileHandle: FileSystemFileHandle | null
  panelsVisible: boolean
  setPanelsVisible(value: boolean): void
  activeSideView: AppSideView
  setActiveSideView: (view: AppSideView) => void
  setSelectedLayer: (index: number, originalId?: string) => void
  clearSelectedLayer: () => void
  setMapView: (mapView: MapView) => void
  setMapState: (mapState: MapState) => void
  toggleModal: (modalName: ModalTypes) => void
  setModal: (modalName: ModalTypes, value: boolean) => void
  setErrors: (errors: MappedError[]) => void
  setInfos: (infos: string[]) => void
  setSources: (sources: { [key: string]: SourceWithLayers }) => void
  setVectorLayers: (vectorLayers: VectorLayers) => void
  setSpec: (spec: StyleSpecRoot) => void
  setFileHandle: (fileHandle: FileSystemFileHandle | null) => void
  setMaplibreGlDebugOption: (key: keyof DebugOptions, checked: boolean) => void
}

const noLayerSelected = { selectedLayerIndex: null, selectedLayerOriginalId: undefined }

const initialState: StateCreator<EditorUiState> = (set) => ({
  draftErrors: {},
  setDraftErrors: (id, errors) =>
    set((state) => {
      const previous = state.draftErrors[id]
      if (!previous && !errors.length) return state
      if (previous?.length === errors.length && previous.every((message, i) => message === errors[i])) return state
      const draftErrors = { ...state.draftErrors }
      if (errors.length) draftErrors[id] = errors
      else delete draftErrors[id]
      return { draftErrors }
    }),
  remoteSaving: false,
  setRemoteSaving: (remoteSaving) => set({ remoteSaving }),
  openFailed: false,
  loadFailed: false,
  errors: [],
  infos: [],
  selectedLayerIndex: 0,
  selectedLayerOriginalId: undefined,
  sources: {},
  sourceNames: {},
  geometryTypes: {},
  vectorLayers: {},
  spec: latest,
  spriteSources: [],
  spritePreviews: {},
  customFonts: [],
  fontNames: {},
  mapView: {
    zoom: 0,
    center: {
      lng: 0,
      lat: 0,
    },
  },
  mapState: "map",
  maplibreGlDebugOptions: {
    showTileBoundaries: false,
    showCollisionBoxes: false,
    showOverdrawInspector: false,
  },
  isOpen: { ...defaultModalState },
  fileHandle: null,
  panelsVisible: true,
  setPanelsVisible: (panelsVisible) => set({ panelsVisible }),
  activeSideView: "layers",
  setActiveSideView: (view) =>
    set({
      activeSideView: view,
      panelsVisible: true,
      ...(view !== "layers" && noLayerSelected),
    }),
  setSelectedLayer: (index, originalId) =>
    set({
      selectedLayerIndex: index,
      selectedLayerOriginalId: originalId,
    }),
  clearSelectedLayer: () => set(noLayerSelected),
  setMapView: (mapView) => set({ mapView }),
  setMapState: (mapState) => set({ mapState }),
  toggleModal: (modalName) =>
    set((state) => ({
      isOpen: {
        ...state.isOpen,
        [modalName]: !state.isOpen[modalName],
      },
    })),
  setModal: (modalName, value) =>
    set((state) => ({
      isOpen: {
        ...state.isOpen,
        [modalName]: value,
      },
    })),
  setErrors: (errors) => set({ errors }),
  setInfos: (infos) => set({ infos }),
  setSources: (sources) => set({ sources }),
  setVectorLayers: (vectorLayers) => set({ vectorLayers }),
  setSpec: (spec) => set({ spec }),
  setFileHandle: (fileHandle) => set({ fileHandle }),
  setMaplibreGlDebugOption: (key, checked) =>
    set((state) => ({
      maplibreGlDebugOptions: {
        ...state.maplibreGlDebugOptions,
        [key]: checked,
      },
    })),
})

export function createEditorUiStore(colors = createActiveColorStore()) {
  return Object.assign(create<EditorUiState>(initialState), { colors, search: createSearchStore() })
}

export type EditorUiStore = ReturnType<typeof createEditorUiStore>
const defaultStore = createEditorUiStore(useActiveColorStore)
export const EditorUiContext = createContext(defaultStore)

export function useEditorUiApi() {
  return useContext(EditorUiContext)
}

// Components rendered outside the workbench retain the standalone store API.
export const useEditorUiStore = Object.assign(
  function useScopedEditorUi<T>(selector: (state: EditorUiState) => T) {
    return useStore(useEditorUiApi(), selector)
  },
  defaultStore,
)
