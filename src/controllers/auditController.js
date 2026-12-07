/**
 * @file src/controllers/auditController.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

import { getAuditLog } from '../utils/auditRepository.js'
import * as healthService from '../services/healthCheck.js'
import logger from '../utils/logger.js'

/**
 * Extracts numeric `vh_rows` capacity from request cookies.
 *
 * @param {import('express').Request} req - Express HTTP request object.
 * @returns {number|null} Parsed row budget or null if absent.
 */
/**
 * Extracts numeric viewport row capacity from a page-specific request cookie.
 *
 * @param {import('express').Request} req - Express HTTP request object.
 * @param {string} cookieName - Target cookie key (`vh_rows_dashboard`, `vh_rows_archive`, or `vh_rows_audit`).
 * @returns {number|null} Parsed row budget or null if absent.
 */

function getViewportRows(req, cookieName) {
  const raw = req.headers.cookie
    ?.split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${cookieName}=`))
    ?.split('=')[1]
  const parsed = parseInt(raw || '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

/**
 * Renders the paginated media access audit log view (`views/audit.html`),
 * populated with `audit_log` records sized to the user's viewport height.
 *
 * @param {import('express').Request} req - Express HTTP request object.
 * @param {import('express').Response} res - Express HTTP response object.
 * @returns {Promise<void>}
 */
export async function renderAuditLog(req, res) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1)
    const vhRows = getViewportRows(req, 'vh_rows_audit')
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || vhRows || 50))

    const auditData = await getAuditLog({ page, limit })
    const currentServers = healthService.cmsServers || []

    res.render('audit', {
      logs: auditData.items,
      servers: currentServers,
      pagination: {
        baseUrl: '/audit',
        total: auditData.total,
        currentPage: auditData.currentPage,
        totalPages: auditData.totalPages,
      },
    })
  } catch (err) {
    logger.error(`❌ [Route Audit Error] Failed to render audit log view: ${err.message}`)
    res.status(500).send('Internal Server Error')
  }
}
