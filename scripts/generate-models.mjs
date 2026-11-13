// Generates public/models/<itemId>.glb for every catalog item from its part
// definitions (src/features/editor/catalog/items.ts).
//
//   npm run generate:models
//
// Re-run after changing the catalog. A generated file can be replaced by any
// other GLB with the same name: the 3D view scales models to the catalog size.
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { runnerImport } from 'vite'

// GLTFExporter reads its output through FileReader, which Node doesn't have.
class NodeFileReader {
  result = null
  onloadend = null
  readAsArrayBuffer(blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = buffer
      this.onloadend?.()
    })
  }
}
globalThis.FileReader ??= NodeFileReader

const root = fileURLToPath(new URL('..', import.meta.url))
const outDir = `${root}public/models`

// Load the TypeScript builder through Vite so the `@/` alias resolves.
const { module } = await runnerImport('./src/features/editor/catalog/modelBuilder.ts', {
  configFile: false,
  logLevel: 'warn',
  resolve: { alias: { '@': `${root}src` } },
})

await mkdir(outDir, { recursive: true })
const exporter = new GLTFExporter()
let total = 0
for (const item of module.CATALOG_ITEMS) {
  const object = module.buildFurnitureObject(item)
  const glb = await exporter.parseAsync(object, { binary: true })
  await writeFile(`${outDir}/${item.id}.glb`, Buffer.from(glb))
  total += glb.byteLength
}
console.log(
  `Wrote ${module.CATALOG_ITEMS.length} models to public/models (${(total / 1024).toFixed(0)} KB)`,
)
