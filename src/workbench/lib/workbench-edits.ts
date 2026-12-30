import isEqual from "lodash.isequal"
import i18n from "../i18n"
import type { StyleSpecificationWithId } from "./definitions"
import { parseImportedStyle } from "./style"
import { StorageConflict, type RecordChange, type RecordClient, type StorageSession } from "./workbench-storage"

type AssociationValue = string | number | boolean | null | AssociationValue[] | { [key: string]: AssociationValue }
type Association = Record<string, AssociationValue>

export type WorkbenchEditAssociation = {
  capture(style: StyleSpecificationWithId): Association
  restore(association: Association | undefined): void
}

export type WorkbenchSaveContext = {
  revisionId: string
  savedVersion?: string
  signal: AbortSignal
}

type Snapshot = {
  documentId: string
  revisionId: string
  style: StyleSpecificationWithId
  validation: "valid" | "invalid"
  association?: Association
  savedVersion?: string
}
type Head = Snapshot & {
  kind: "head"
  dirty: boolean
  savedRevisionId?: string
}
export type EditRevision = Snapshot & {
  kind: "revision"
  parentId?: string
  targetId?: string
  source: "open" | "manual" | "ai" | "undo" | "redo" | "restore"
  createdAt: number
}
export type WorkbenchEdit = Head | EditRevision | {
  kind: "save"
  documentId: string
  revisionId: string
  savedVersion?: string
  createdAt: number
}

export function readEditStyle(value: Snapshot, documentId: string) {
  if (value.documentId !== documentId || value.style.id !== documentId || !value.revisionId)
    throw new Error(i18n.t("Draft does not match the current document"))
  return parseImportedStyle(value.style)
}

type Target = Pick<EditRevision, "revisionId" | "association">
type EditSession = { session: StorageSession; client: RecordClient<WorkbenchEdit> }

export class WorkbenchEdits {
  private head?: Head
  private readonly targets = new WeakMap<StyleSpecificationWithId, Target>()
  private root?: EditRevision
  private pending?: Promise<unknown>
  private conflict = false
  private savedRevisionId?: string

  constructor(
    private readonly storage: EditSession,
    private baseline: StyleSpecificationWithId,
    private savedVersion?: string,
    private readonly association?: WorkbenchEditAssociation,
  ) {}

  open(value: WorkbenchEdit | undefined, draft?: StyleSpecificationWithId) {
    if (value) {
      if (value.kind !== "head") throw new Error(i18n.t("Invalid working draft"))
      const recovered = readEditStyle(value, this.baseline.id)
      if (value.dirty || (isEqual(recovered, this.baseline) && (!this.savedVersion || this.savedVersion === value.savedVersion))) {
        this.head = value
        this.savedVersion = value.savedVersion
        this.savedRevisionId = value.savedRevisionId
        this.storage.session.currentRevisionId = value.revisionId
        this.association?.restore(value.association)
        return recovered
      }
    }
    this.record(this.baseline, "open", "valid")
    if (draft && !isEqual(draft, this.baseline)) this.record(draft, "manual", "valid")
    return draft
  }

  record(
    style: StyleSpecificationWithId,
    source: EditRevision["source"],
    validation: Snapshot["validation"],
    target?: Target,
  ) {
    if (!this.storage.session.isCurrent()) return
    const revisionId = source === "open" && this.savedVersion !== undefined
      ? JSON.stringify(["saved", style.id, this.savedVersion])
      : crypto.randomUUID()
    if (source === "open") this.savedRevisionId = revisionId
    if (target) this.association?.restore(target.association)
    const snapshot: Snapshot = {
      revisionId, documentId: style.id, style, validation,
      savedVersion: this.savedVersion,
      association: target ? target.association : this.association?.capture(style),
    }
    const revision: EditRevision = {
      kind: "revision", ...snapshot, source, createdAt: Date.now(),
      parentId: this.head?.revisionId, targetId: target?.revisionId,
    }
    this.head = { kind: "head", ...snapshot, savedRevisionId: this.savedRevisionId, dirty: !isEqual(style, this.baseline) }
    this.targets.set(style, revision)
    this.storage.session.currentRevisionId = revisionId
    if (source === "open") {
      // Reading an empty document must not create a competing draft on every device.
      this.root = revision
      return
    }
    this.persist({ id: revisionId, value: revision, group: "revisions", expectedVersion: null })
  }

  remember(style: StyleSpecificationWithId) {
    if (!this.head) return
    const { revisionId, association } = this.head
    this.targets.set(style, { revisionId, association })
  }

  target(style: StyleSpecificationWithId) {
    return this.targets.get(style)
  }

  saveContext(): WorkbenchSaveContext {
    if (!this.storage.session.isCurrent() || !this.head || this.conflict ||
      this.storage.session.getSnapshot().phase === "failed")
      throw new Error(i18n.t("Working draft is stale or has a conflict"))
    return { revisionId: this.head.revisionId, savedVersion: this.savedVersion, signal: this.storage.session.signal }
  }

  async ensureRecorded() {
    if (this.root) this.persist()
    // A stalled older batch can leave subsequent writes queued until manual retry.
    await Promise.race([this.pending, this.waitForFailure()])
    if (!this.storage.session.isCurrent() || this.conflict || this.storage.session.getSnapshot().phase === "failed")
      throw new Error(i18n.t("Please sync the current working draft first"))
  }

  private waitForFailure() {
    const { session } = this.storage
    return new Promise<void>(resolve => {
      const unsubscribe = session.subscribe(() => {
        if (session.getSnapshot().phase === "failed" || !session.isCurrent()) {
          unsubscribe()
          resolve()
        }
      })
      void this.pending?.finally(unsubscribe)
    })
  }

  acknowledge(snapshot: StyleSpecificationWithId, revisionId: string, savedVersion?: string) {
    if (!this.head || !this.storage.session.isCurrent()) return
    this.baseline = snapshot
    this.savedVersion = savedVersion
    this.savedRevisionId = revisionId
    // The published snapshot may be an ancestor of the current local draft.
    this.head = {
      ...this.head, savedVersion, savedRevisionId: revisionId,
      dirty: !isEqual(this.head.style, snapshot),
    }
    this.persist({
      id: crypto.randomUUID(), group: "saves", expectedVersion: null,
      value: { kind: "save", documentId: snapshot.id, createdAt: Date.now(), savedVersion, revisionId },
    })
  }

  private persist(event?: RecordChange<WorkbenchEdit>) {
    if (!this.head) return
    const batch: RecordChange<WorkbenchEdit>[] = []
    if (this.root) {
      batch.push({ id: this.root.revisionId, group: "revisions", value: this.root, expectedVersion: null })
      this.root = undefined
    }
    if (event) batch.push(event)
    batch.push({ id: "head", group: "draft", value: this.head })
    // The session serializes writes, tracks the head version and retains failed batches for retry.
    this.pending = this.storage.client.write(batch).catch(error => {
      if (error instanceof StorageConflict) this.conflict = true
    })
  }
}
