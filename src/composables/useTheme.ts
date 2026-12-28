import { ref, watchEffect } from 'vue'
import type { ThemeMode } from '../types/midi'
import { readStorage, writeStorage } from './useStorage'

const THEME_KEY = 'pianosense:theme'

const storedTheme = readStorage<ThemeMode>(THEME_KEY, 'dark')
const theme = ref<ThemeMode>(storedTheme === 'light' ? 'light' : 'dark')

export function useTheme() {
  watchEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme.value
    }
    writeStorage(THEME_KEY, theme.value)
  })

  function setTheme(next: ThemeMode): void {
    theme.value = next
  }

  function toggleTheme(): void {
    theme.value = theme.value === 'dark' ? 'light' : 'dark'
  }

  return {
    theme,
    setTheme,
    toggleTheme,
  }
}
