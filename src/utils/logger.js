/**
 * @file src/utils/logger.js
 * @copyright 2026 Sergey Sergeev
 * @license Apache-2.0
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import winston from 'winston'
import { t, getSystemLang } from './i18n.js'

/**
 * Application-wide Winston logger configured with simultaneous colorized console output
 * and size-rotated persistent file logging (`logs/app.log`).
 */
const logger = winston.createLogger({
  level: 'debug',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.printf(({ timestamp, level, message }) => `${timestamp} [${level}]: ${message}`),
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
    }),
    new winston.transports.File({
      filename: 'logs/app.log',
      maxsize: 20 * 1024 * 1024, // 20 MB per log file
      maxFiles: 7, // Keep up to 7 rotated log files (~140 MB max)
      tailable: true,
    }),
  ],
})

/**
 * Logs a localized INFO message resolved from `public/locales/<APP_LANG>.json`.
 *
 * @param {string} key - Dot-separated translation key (e.g. `'logs.mongoConnected'`).
 * @param {Record<string, string|number>} [vars] - Optional interpolation variables.
 */
logger.tInfo = (key, vars) => logger.info(t(getSystemLang(), key, vars))

/**
 * Logs a localized WARN message resolved from `public/locales/<APP_LANG>.json`.
 *
 * @param {string} key - Dot-separated translation key.
 * @param {Record<string, string|number>} [vars] - Optional interpolation variables.
 */
logger.tWarn = (key, vars) => logger.warn(t(getSystemLang(), key, vars))

/**
 * Logs a localized ERROR message resolved from `public/locales/<APP_LANG>.json`.
 *
 * @param {string} key - Dot-separated translation key.
 * @param {Record<string, string|number>} [vars] - Optional interpolation variables.
 */
logger.tError = (key, vars) => logger.error(t(getSystemLang(), key, vars))

/**
 * Writable stream adapter for HTTP request loggers (e.g., Morgan).
 */
logger.stream = {
  write: (message) => logger.info(message.trim()),
}

logger.tInfo('logs.loggerInit')

export default logger
