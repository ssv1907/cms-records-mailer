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

/**
 * Resolves the page-specific cookie name (`vh_rows_dashboard`, `vh_rows_archive`, or `vh_rows_audit`)
 * so each view preserves its own independent viewport row capacity.
 *
 * @param {string} tbodyId - Active table body DOM element ID.
 * @returns {string} Cookie key name.
 */
function getViewportCookieKey(tbodyId) {
  if (tbodyId === 'archive-table-body') return 'vh_rows_archive'
  if (tbodyId === 'audit-table-body') return 'vh_rows_audit'
  return 'vh_rows_dashboard'
}

/**
 * Measures real DOM geometry (`window.innerHeight`, `tbody`, `footer`, and `<main>` padding)
 * to compute the exact number of rows that fit inside the viewport without scrolling,
 * saves it to a page-specific cookie for DB `.limit(N)` queries, and clips overflow on the dashboard.
 *
 * @param {{isResize?: boolean}} [options]
 * @returns {void}
 */
window.syncTableViewportBudget = function syncTableViewportBudget({ isResize = false } = {}) {
  const tbody = document.getElementById('history-body') || document.getElementById('archive-table-body') || document.getElementById('audit-table-body')
  const footer = document.querySelector('footer')
  if (!tbody || !footer) return

  const rows = Array.from(tbody.querySelectorAll('tr'))
  if (rows.length === 0) return

  // Unhide all rows temporarily to measure true average row height including borders
  const hiddenStates = rows.map((tr) => tr.classList.contains('hidden'))
  rows.forEach((tr) => tr.classList.remove('hidden'))

  const tbodyRect = tbody.getBoundingClientRect()
  const avgRowHeight = tbodyRect.height / rows.length

  rows.forEach((tr, idx) => tr.classList.toggle('hidden', hiddenStates.at(idx)))

  if (avgRowHeight <= 0) return

  const mainEl = tbody.closest('main')
  const bottomGap = mainEl ? parseFloat(getComputedStyle(mainEl).paddingBottom) || 0 : 0
  const footerHeight = footer.getBoundingClientRect().height
  const availableHeight = window.innerHeight - tbodyRect.top - footerHeight - bottomGap

  const fitCount = Math.max(1, Math.floor(availableHeight / avgRowHeight))

  const cookieKey = getViewportCookieKey(tbody.id)
  const prevCookie = document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${cookieKey}=`))
    ?.split('=')
    .at(1)

  document.cookie = `${cookieKey}=${fitCount}; path=/; max-age=31536000; samesite=lax`

  // Clip overflowing rows immediately on dashboard
  if (tbody.id === 'history-body') {
    rows.forEach((tr, idx) => {
      tr.classList.toggle('hidden', idx >= fitCount)
    })
    return
  }

  // On Archive / Audit, reload once if cookie wasn't set or viewport capacity changed
  if (!prevCookie || (isResize && Number(prevCookie) !== fitCount)) {
    window.location.reload()
  }
}
async function initApp() {
  await loadClientLocale()

  const runInitialMeasure = () => setTimeout(() => window.syncTableViewportBudget({ isResize: false }), 120)
  if (document.fonts?.ready) {
    document.fonts.ready.then(runInitialMeasure)
  } else {
    runInitialMeasure()
  }

  let resizeTimer = null
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(() => window.syncTableViewportBudget({ isResize: true }), 250)
  })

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
      case 'toggle-ai': {
        actionBtn.disabled = true
        const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || ''
        fetch('/api/toggle-ai', {
          method: 'POST',
          headers: {
            'x-csrf-token': csrfToken,
          },
        })
          .catch(() => {})
          .finally(() => {
            actionBtn.disabled = false
          })
        break
      }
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
