import type { SpritePreview } from "../metadata"
import { create } from "zustand"
import type { MapOptions, SourceSpecification } from "maplibre-gl"
import { maplibreStyleSpec as latest } from "../../../index"
import type { MappedError } from "../definitions"
import type { MapState, ModalTypes } from "../../components/AppToolbar"

export type AppSideView = "layers" | "settings" | "sources" | "codeEditor"

type MapView = {
  zoom: number
  center: {
    lng: number
    lat: number
  }
}

type VectorLayers = {
  [vectorLayerId: string]: {
    [propertyName: string]: {
      [propertyValue: string]: {}
    }
  }
}

type SourceWithLayers = SourceSpecification & {
  layers: string[]
  fields?: Record<string, string[]>
}

type DebugOptions = Partial<MapOptions> & {
  showTileBoundaries: boolean
  showCollisionBoxes: boolean
  showOverdrawInspector: boolean
}

type OpenLayersDebugOptions = {
  debugToolbox: boolean
}

const defaultModalState: Record<ModalTypes, boolean> = {
  settings: false,
  sources: false,
  open: false,
  shortcuts: false,
  export: false,
  debug: false,
  globalState: false,
  codeEditor: false,
}

export type EditorUiState = {
  draftErrors: Record<string, string[]>
  setDraftErrors(id: string, errors: string[]): void
  remoteSaving: boolean
  setRemoteSaving(value: boolean): void
  loadFailed: boolean
  setLoadFailed(failed: boolean): void
  /** 打开地图集本身失败（读取或解析样式失败），编辑器不可进入。 */
  errors: MappedError[]
  infos: string[]
  selectedLayerIndex: number | null
  selectedLayerOriginalId?: string
  sources: { [key: string]: SourceWithLayers }
  sourceNames: Record<string, string>
  geometryTypes: Record<string, string[]>
  vectorLayers: VectorLayers
  spritePreviews: Record<string, SpritePreview>
  fontNames: Record<string, string>
  spec: any
  mapView: MapView
  mapState: MapState
  maplibreGlDebugOptions: DebugOptions
  openlayersDebugOptions: OpenLayersDebugOptions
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
  setModalState: (modalState: Partial<Record<ModalTypes, boolean>>) => void
  setErrors: (errors: MappedError[]) => void
  setInfos: (infos: string[]) => void
  setSources: (sources: { [key: string]: SourceWithLayers }) => void
  setVectorLayers: (vectorLayers: VectorLayers) => void
  setSpec: (spec: any) => void
  setFileHandle: (fileHandle: FileSystemFileHandle | null) => void
  setMaplibreGlDebugOption: (key: keyof DebugOptions, checked: boolean) => void
  setOpenlayersDebugOption: (key: keyof OpenLayersDebugOptions, checked: boolean) => void
}

export const useEditorUiStore = create<EditorUiState>((set) => ({
  draftErrors: {},
  setDraftErrors: (id, errors) =>
    set((state) => {
      const draftErrors = { ...state.draftErrors }
      if (errors.length) draftErrors[id] = errors
      else delete draftErrors[id]
      return { draftErrors }
    }),
  remoteSaving: false,
  setRemoteSaving: (remoteSaving) => set({ remoteSaving }),
  loadFailed: false,
  setLoadFailed: (loadFailed) => set({ loadFailed }),
  errors: [],
  infos: [],
  selectedLayerIndex: 0,
  selectedLayerOriginalId: undefined,
  sources: {},
  sourceNames: {},
  geometryTypes: {},
  vectorLayers: {},
  spec: latest,
  spritePreviews: {},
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
  openlayersDebugOptions: {
    debugToolbox: false,
  },
  isOpen: { ...defaultModalState },
  fileHandle: null,
  // 小屏默认先显示地图，面板通过右上角按钮展开
  panelsVisible: typeof window === "undefined" || window.innerWidth >= 768,
  setPanelsVisible: (panelsVisible) => set({ panelsVisible }),
  activeSideView: "layers",
  setActiveSideView: (view) => set({ activeSideView: view, panelsVisible: true }),
  setSelectedLayer: (index, originalId) =>
    set({
      selectedLayerIndex: index,
      selectedLayerOriginalId: originalId,
    }),
  clearSelectedLayer: () =>
    set({
      selectedLayerIndex: null,
      selectedLayerOriginalId: undefined,
    }),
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
  setModalState: (modalState) =>
    set((state) => {
      const nextState: Record<ModalTypes, boolean> = {
        ...state.isOpen,
        ...modalState,
      }
      return { isOpen: nextState }
    }),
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
  setOpenlayersDebugOption: (key, checked) =>
    set((state) => ({
      openlayersDebugOptions: {
        ...state.openlayersDebugOptions,
        [key]: checked,
      },
    })),
}))
