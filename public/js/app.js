/**
 * @file public/js/app.js
 * @copyright 2026 Sergey Sergeev
 * @license Apache-2.0
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import './uiBadges.js'
import './aiModal.js'
import './socketClient.js'

let clientDict = {}

async function loadClientLocale() {
  const lang = document.documentElement.lang || 'en'
  try {
    const res = await fetch(`/locales/${encodeURIComponent(lang)}.json`)
    if (res.ok) {
      clientDict = await res.json()
    }
  } catch {
    // Keep empty dictionary fallback if offline
  }
}

window.t = function translateClient(key, vars = {}) {
  const value = key.split('.').reduce((acc, part) => acc?.[part], clientDict)
  if (typeof value !== 'string') return key
  return value.replace(/\{(\w+)\}/g, (_, name) => (vars[name] !== undefined ? String(vars[name]) : `{${name}}`))
}

async function initApp() {
  await loadClientLocale()

  document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
    const isDark = document.documentElement.classList.toggle('dark')
    localStorage.theme = isDark ? 'dark' : 'light'
  })

  const menuBtn = document.getElementById('brand-menu-btn')
  const dropdown = document.getElementById('brand-dropdown')

  const langBtn = document.getElementById('lang-menu-btn')
  const langDropdown = document.getElementById('lang-dropdown')

  menuBtn?.addEventListener('click', (e) => {
    e.stopPropagation()
    langDropdown?.classList.add('hidden')
    dropdown?.classList.toggle('hidden')
  })

  langBtn?.addEventListener('click', (e) => {
    e.stopPropagation()
    dropdown?.classList.add('hidden')
    langDropdown?.classList.toggle('hidden')
  })

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#brand-menu-wrapper')) {
      dropdown?.classList.add('hidden')
    }
    if (!e.target.closest('#lang-menu-wrapper')) {
      langDropdown?.classList.add('hidden')
    }

    const actionBtn = e.target.closest('[data-action]')
    if (!actionBtn) return

    const { action, id, tab } = actionBtn.dataset

    switch (action) {
      case 'toggle-ai':
        actionBtn.disabled = true
        fetch('/api/toggle-ai', { method: 'POST' })
          .catch(() => {})
          .finally(() => {
            actionBtn.disabled = false
          })
        break
      case 'resend-mail':
        if (id) window.resendMail?.(id, actionBtn)
        break
      case 'open-ai':
        if (id) window.openAiModal?.(id)
        break
      case 'toggle-lock':
        if (id) window.toggleLock?.(id)
        break
      case 'close-ai':
        window.closeAiModal?.()
        break
      case 'switch-ai-tab':
        window.switchAiTab?.(tab)
        break
      case 'copy-ai':
        window.copyAiContent?.()
        break
    }
  })
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp)
} else {
  initApp()
}