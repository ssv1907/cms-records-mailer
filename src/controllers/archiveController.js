/**
 * @file src/controllers/archiveController.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

import { getPaginatedHistory, getLatestHistory } from '../utils/db.js'
import { sendRecordingEmail, sendAiSummaryEmail } from '../services/mailer.js'
import { recordingsCache } from '../cdrProcessor.js'
import * as healthService from '../services/healthCheck.js'
import logger from '../utils/logger.js'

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
 * Renders the main real-time monitoring dashboard (`views/index.html`).
 * Queries MongoDB for the exact number of records that fit the user's viewport height.
 *
 * @param {import('express').Request} req - Express HTTP request object.
 * @param {import('express').Response} res - Express HTTP response object.
 * @returns {Promise<void>}
 */
export async function renderDashboard(req, res) {
  try {
    const currentServers = healthService.cmsServers || []
    const firstServerUrl = currentServers.at(0)?.url || 'localhost'
    const dashboardLimit = getViewportRows(req, 'vh_rows_dashboard') || 25
    const latestHistory = await getLatestHistory(dashboardLimit)

    res.render('index', {
      recordings: Array.from(recordingsCache.entries()),
      history: latestHistory,
      servers: currentServers,
      config: { baseUrl: firstServerUrl },
    })
  } catch (err) {
    logger.error(`❌ [Route Error] Failed to render dashboard: ${err.message}`)
    res.status(500).send('Internal Server Error')
  }
}

/**
 * Renders the paginated full archive page (`views/archive.html`) with search filtering
 * and viewport-sized database pagination.
 *
 * @param {import('express').Request} req - Express HTTP request object.
 * @param {import('express').Response} res - Express HTTP response object.
 * @returns {Promise<void>}
 */
export async function renderArchive(req, res) {
  try {
    const search = req.query.search || ''
    const page = Math.max(1, parseInt(req.query.page, 10) || 1)
    const vhRows = getViewportRows(req, 'vh_rows_archive')
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || vhRows || 50))

    const archiveData = await getPaginatedHistory({ search, page, limit })
    const currentServers = healthService.cmsServers || []

    res.render('archive', {
      history: archiveData.items,
      servers: currentServers,
      recordings: Array.from(recordingsCache.entries()),
      pagination: {
        baseUrl: '/archive',
        total: archiveData.total,
        currentPage: archiveData.currentPage,
        totalPages: archiveData.totalPages,
        search,
      },
    })
  } catch (err) {
    logger.error(`❌ [Route Archive Error] Failed to render archive view: ${err.message}`)
    res.status(500).send('Internal Server Error')
  }
}

/**
 * Returns AI-generated summary and full transcript metadata for a specific recording ID (JSON).
 *
 * @param {import('express').Request} req - Express HTTP request object.
 * @param {import('express').Response} res - Express HTTP response object.
 * @returns {Promise<void>}
 */
export async function getRecordAiData(req, res) {
  try {
    const dbCollection = global.dbCollection
    if (!dbCollection) return res.status(500).json({ error: 'Database not initialized' })

    const entry = await dbCollection.findOne({ id: req.params.id }, { projection: { _id: 0, id: 1, name: 1, time: 1, duration: 1, aiStatus: 1, summary: 1, transcript: 1, aiError: 1 } })
    if (!entry) return res.status(404).json({ error: 'Recording not found' })

    res.json(entry)
  } catch (err) {
    logger.error(`❌ [API Record AI Error]: ${err.message}`)
    res.status(500).json({ error: err.message })
  }
}

/**
 * Manually triggers re-delivery of a recording notification email (and the AI summary email
 * with attached transcript if AI processing is already completed) and updates status via Socket.IO.
 *
 * @param {import('express').Request} req - Express HTTP request object.
 * @param {import('express').Response} res - Express HTTP response object.
 * @returns {Promise<void>}
 */
export async function resendMail(req, res) {
  const recId = req.params.id

  try {
    const dbCollection = global.dbCollection
    if (!dbCollection) return res.status(500).send('Database not initialized')

    const entry = await dbCollection.findOne({ id: recId })
    if (!entry) return res.status(404).send('Recording not found in archive')

    await broadcastMailStatusUpdate(dbCollection, recId, 'pending')

    const viewUrl = entry.path
    const downloadUrl = `${viewUrl}?download=1`
    const safeRecipient = entry.recipient || ''
    const userName = safeRecipient.includes('@') ? safeRecipient.split('@').at(0) : 'Colleague'
    const ownerMissing = safeRecipient.includes(process.env.SMTP_ADMINS || 'admin')
    const hasAi = ['pending', 'processing', 'done'].includes(entry.aiStatus)

    sendRecordingEmail(safeRecipient, viewUrl, entry.name, ownerMissing, entry.duration, userName, entry.fileSize, downloadUrl, hasAi)
      .then(async () => {
        if (entry.aiStatus === 'done' && entry.summary) {
          await sendAiSummaryEmail(safeRecipient, entry.name, entry.duration, entry.summary, entry.transcript || '')
        }
        logger.info(`🔄 [MAIL RESEND SUCCESS] Email re-delivered for recording: ${recId}`)
        await broadcastMailStatusUpdate(dbCollection, recId, 'success')
      })
      .catch(async (err) => {
        logger.error(`❌ [MAIL RESEND ERROR] Re-delivery failed: ${err.message}`)
        await broadcastMailStatusUpdate(dbCollection, recId, 'failed')
      })

    res.sendStatus(200)
  } catch (err) {
    logger.error(`❌ [API Resend Error] Request handling failed: ${err.message}`)
    res.status(500).send(err.message)
  }
}

/**
 * Toggles the retention lock (`isLocked`) flag for a recording to protect it from 30-day auto-cleanup.
 *
 * @param {import('express').Request} req - Express HTTP request object.
 * @param {import('express').Response} res - Express HTTP response object.
 * @returns {Promise<void>}
 */
export async function toggleRecordLock(req, res) {
  const recId = req.params.id

  try {
    const dbCollection = global.dbCollection
    if (!dbCollection) return res.status(500).send('Database not initialized')

    const entry = await dbCollection.findOne({ id: recId })
    if (!entry) return res.status(404).send('Recording not found')

    const newLockStatus = !entry.isLocked

    await dbCollection.updateOne({ id: recId }, { $set: { isLocked: newLockStatus } })
    logger.info(`🔒 [MongoDB Lock Toggle] Recording ${recId} lock status updated to: ${newLockStatus}`)

    if (global.io) {
      global.io.emit('update_lock_status', { id: recId, isLocked: newLockStatus })
      global.io.emit('update_dashboard_history', await getLatestHistory(10))
    }

    res.sendStatus(200)
  } catch (err) {
    logger.error(`❌ [API Lock Error] Failed to toggle lock status: ${err.message}`)
    res.status(500).send(err.message)
  }
}

/**
 * Persists an updated `mailStatus` in MongoDB and broadcasts real-time updates to dashboard clients.
 *
 * @param {import('mongodb').Collection} dbCollection - MongoDB `history` collection.
 * @param {string} recId - Recording identifier.
 * @param {'pending'|'success'|'failed'} mailStatus - New delivery status.
 * @returns {Promise<void>}
 */
async function broadcastMailStatusUpdate(dbCollection, recId, mailStatus) {
  await dbCollection.updateOne({ id: recId }, { $set: { mailStatus } })

  if (global.io) {
    global.io.emit('update_mail_status', { id: recId, mailStatus })
    global.io.emit('update_dashboard_history', await getLatestHistory(10))
  }
}
