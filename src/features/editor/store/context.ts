import { createContext, useContext } from 'react'
import { useStore } from 'zustand'
import type { EditorStore, EditorStoreApi } from '@/features/editor/store/editorStore'

export const EditorStoreContext = createContext<EditorStoreApi | null>(null)

/** The editor store for imperative use in event handlers (`api.getState()`). */
export function useEditorStoreApi(): EditorStoreApi {
  const api = useContext(EditorStoreContext)
  if (!api) throw new Error('useEditorStore must be used inside <EditorStoreProvider>')
  return api
}

/** Subscribes to a slice of editor state. Use `useShallow` for object/array selections. */
export function useEditorStore<T>(selector: (state: EditorStore) => T): T {
  return useStore(useEditorStoreApi(), selector)
}
