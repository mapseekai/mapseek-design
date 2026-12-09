import './demo.css'
import { useRef, useState, type ChangeEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { setWorkerUrl, type StyleSpecification } from 'maplibre-gl'
import { assertStyleDocument, RevisionStore } from '../src/index'
import { DesignEditor, maplibreWorkerUrl } from '../editor-entry'
import { sampleStyle } from './sample-style'

setWorkerUrl(maplibreWorkerUrl)

function App() {
  const [history] = useState(() => new RevisionStore([sampleStyle]))
  const [style, setStyle] = useState(sampleStyle)
  const [fileError, setFileError] = useState('')
  const currentImport = useRef(0)

  function commitStyle(next: StyleSpecification) {
    history.addRevision(next)
    setStyle(next)
  }

  async function openStyle(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    if (!file) return
    event.currentTarget.value = ''
    const request = ++currentImport.current
    setFileError('')
    try {
      const value: unknown = JSON.parse(await file.text())
      assertStyleDocument(value)
      if (request === currentImport.current) commitStyle(value)
    } catch (error) {
      if (request === currentImport.current) {
        setFileError(error instanceof Error ? error.message : String(error))
      }
    }
  }

  function downloadStyle() {
    const file = new Blob([JSON.stringify(style, null, 2) + '\n'], { type: 'application/json' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = 'style.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return (
    <main>
      <header>
        <h1>Mapseek Design</h1>
        <div className="demo-actions">
          <button type="button" disabled={history.currentIdx <= 0} onClick={() => {
            const next = history.undo()
            if (next) setStyle(next)
          }}>撤销</button>
          <button type="button" disabled={history.currentIdx >= history.revisions.length - 1} onClick={() => {
            const next = history.redo()
            if (next) setStyle(next)
          }}>重做</button>
          <button type="button" onClick={downloadStyle}>下载 JSON</button>
        </div>
      </header>
      <label className="demo-file">打开样式 JSON <input type="file" accept=".json,application/json" onChange={openStyle} /></label>
      {fileError && <p role="alert">{fileError}</p>}
      <DesignEditor style={style} onStyleChange={commitStyle} />
    </main>
  )
}

const root = document.getElementById('root')
if (!root) throw new Error('Missing app root.')
createRoot(root).render(<App />)
