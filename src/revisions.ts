export class RevisionStore<Style> {
  revisions: Style[]
  currentIdx: number

  constructor(initialRevisions: Style[] = []) {
    this.revisions = initialRevisions
    this.currentIdx = initialRevisions.length - 1
  }

  get latest(): Style | undefined {
    return this.revisions[this.revisions.length - 1]
  }

  get current(): Style | undefined {
    return this.revisions[this.currentIdx]
  }

  addRevision(revision: Style) {
    this.revisions = this.revisions.slice(0, this.currentIdx + 1)
    this.revisions.push(revision)
    this.currentIdx++
  }

  undo() {
    if (this.currentIdx > 0) this.currentIdx--
    return this.current
  }

  redo() {
    if (this.currentIdx < this.revisions.length - 1) this.currentIdx++
    return this.current
  }
}
