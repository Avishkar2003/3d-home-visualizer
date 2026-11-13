import { useLayoutEffect } from 'react'
import type { AppTheme } from '@/app/theme/resolveTheme'

/** Browser UI colour (mobile address bar etc.); mirrors --background. */
const THEME_COLOR: Record<AppTheme, string> = {
  light: '#ffffff',
  dark: '#0a0a0a',
}

/**
 * Applies the theme to <html> so portals (dialogs, tooltips, toasts) rendered
 * outside the React tree pick up the same tokens. Layout effect = no flash.
 */
export function useDocumentTheme(theme: AppTheme): void {
  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.style.colorScheme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
  }, [theme])
}
