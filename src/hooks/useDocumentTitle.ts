import { useEffect } from 'react'
import { APP_NAME, DEFAULT_DOCUMENT_TITLE } from '@/lib/constants'

/** Sets `document.title` to "<title> · SpacePlanner" (or the default title when empty). */
export function useDocumentTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : DEFAULT_DOCUMENT_TITLE
  }, [title])
}
