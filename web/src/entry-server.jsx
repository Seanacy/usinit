import React from 'react'
import { PassThrough } from 'node:stream'
import { renderToPipeableStream } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom/server'
import App from './App'

// Renders one route to an HTML string (waits for lazy pages to load).
export function render(url) {
  return new Promise((resolve, reject) => {
    let html = ''
    const sink = new PassThrough()
    sink.on('data', (c) => { html += c.toString() })
    sink.on('end', () => resolve(html))
    const { pipe, abort } = renderToPipeableStream(
      <StaticRouter location={url}><App /></StaticRouter>,
      {
        onAllReady() { pipe(sink) },
        onShellError: reject,
        onError: (e) => console.warn('  render warning:', e && e.message),
      },
    )
    setTimeout(() => abort(), 15000)
  })
}
