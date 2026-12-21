/**
 * @file src/routes/webRoutes.js
 * @copyright 2026 Sergey Sergeev
 * @license Apache-2.0
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express'
import rateLimit from 'express-rate-limit'
import { renderDashboard, renderArchive, resendMail, toggleRecordLock, getRecordAiData } from '../controllers/archiveController.js'
import { renderLogin, handleLogin, handleLogout } from '../controllers/authController.js'
import { renderAuditLog } from '../controllers/auditController.js'
import { supportedLangs, SYSTEM_LANG } from '../utils/i18n.js'
import { toggleAiEnabled } from '../services/aiHealthCheck.js'

const router = express.Router()

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
})

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
})

function sessionAuthMiddleware(req, res, next) {
  // --- TEMPORARY AUTH BYPASS ---
  // Keep these two lines active while authentication is disabled during development:
  next()
  return
  // -----------------------------

  if (req.session && req.session.isAdmin) {
    return next()
  }

  res.redirect('/login')
}

router.get('/lang/:code', (req, res) => {
  const code = String(req.params.code || '').toLowerCase()
  const targetLang = supportedLangs.includes(code) ? code : SYSTEM_LANG

  res.cookie('lang', targetLang, {
    maxAge: 365 * 24 * 60 * 60 * 1000,
    path: '/',
    sameSite: 'lax',
  })
  res.redirect(req.get('Referer') || '/')
})

router.get('/login', renderLogin)
router.post('/login', loginLimiter, handleLogin)
router.get('/logout', handleLogout)

router.get('/', sessionAuthMiddleware, renderDashboard)
router.get('/archive', sessionAuthMiddleware, renderArchive)
router.get('/audit', sessionAuthMiddleware, renderAuditLog)

router.get('/api/resend-mail/:id', apiLimiter, sessionAuthMiddleware, resendMail)
router.get('/api/toggle-lock/:id', apiLimiter, sessionAuthMiddleware, toggleRecordLock)
router.get('/api/record-ai/:id', apiLimiter, sessionAuthMiddleware, getRecordAiData)
router.post('/api/toggle-ai', apiLimiter, sessionAuthMiddleware, async (req, res) => {
  const enabled = await toggleAiEnabled(global.io)
  res.json({ enabled })
})

export default router
