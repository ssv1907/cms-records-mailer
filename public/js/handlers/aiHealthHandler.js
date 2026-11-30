/**
 * @file public/js/handlers/aiHealthHandler.js
 * @copyright 2026 Sergey Sergeev
 * @license Apache-2.0
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export function handleAiHealthUpdate(state) {
  if (!state) return

  const toggleBtn = document.getElementById('ai-toggle-btn')
  const offBadge = document.getElementById('nav-ai-off-badge')
  const modelsWrap = document.getElementById('nav-ai-models')
  const whisperDot = document.getElementById('nav-whisper-dot')
  const whisperModel = document.getElementById('nav-whisper-model')
  const llamaDot = document.getElementById('nav-llama-dot')
  const llamaModel = document.getElementById('nav-llama-model')

  const isEnabled = Boolean(state.enabled)

  if (toggleBtn) {
    toggleBtn.classList.toggle('opacity-70', !isEnabled)
  }
  if (offBadge) {
    offBadge.classList.toggle('hidden', isEnabled)
    offBadge.classList.toggle('inline-flex', !isEnabled)
  }
  if (modelsWrap) {
    modelsWrap.classList.toggle('hidden', !isEnabled)
    modelsWrap.classList.toggle('inline-flex', isEnabled)
  }

  if (whisperDot && state.whisper) {
    whisperDot.className = `w-1.5 h-1.5 rounded-full ${state.whisper.online ? 'bg-emerald-500' : 'bg-rose-500'}`
  }
  if (whisperModel && state.whisper?.model) {
    whisperModel.textContent = state.whisper.model
  }

  if (llamaDot && state.llama) {
    llamaDot.className = `w-1.5 h-1.5 rounded-full ${state.llama.online ? 'bg-emerald-500' : 'bg-rose-500'}`
  }
  if (llamaModel && state.llama?.model) {
    llamaModel.textContent = state.llama.model
  }
}
