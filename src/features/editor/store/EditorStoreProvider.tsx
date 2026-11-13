import { useState, type ReactNode } from 'react'
import { EditorStoreContext } from '@/features/editor/store/context'
import { createEditorStore, type EditorStoreApi } from '@/features/editor/store/editorStore'
import type { Project } from '@/types/project'

interface EditorStoreProviderProps {
  project: Project
  children: ReactNode
  /** For tests: supply a pre-built store. */
  store?: EditorStoreApi
  /** Ask for the home's size when an empty project opens. */
  promptSetup?: boolean
}

/** Creates one editor store per mounted project. Key this by project ID. */
export function EditorStoreProvider({
  project,
  children,
  store,
  promptSetup = false,
}: EditorStoreProviderProps) {
  const [api] = useState(() => store ?? createEditorStore(project, { promptSetup }))
  return <EditorStoreContext value={api}>{children}</EditorStoreContext>
}
