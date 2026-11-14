import React from 'react'
import { renderToPipeableStream } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom/server'
import { HelmetProvider } from 'react-helmet-async'
import { Writable } from 'node:stream'
import App from './App.jsx'
import { services } from './data/services.js'
import { blogs } from './data/blogs.js'
import { legalPages } from './data/legal.js'
import { blogIndex } from './data/blogIndex.js'

// Fail the build if the lightweight blog index drifts from the full articles
for (const [i, b] of blogs.entries()) {
  const idx = blogIndex[i]
  const same = idx && idx.slug === b.slug && idx.title === b.title && idx.excerpt === b.excerpt &&
    idx.category === b.category && idx.readTime === b.readTime && JSON.stringify(idx.services) === JSON.stringify(b.services || [])
  if (!same) throw new Error(`src/data/blogIndex.js is out of sync with blogs.js at "${b.slug}". Update blogIndex.js.`)
}
if (blogIndex.length !== blogs.length) throw new Error('src/data/blogIndex.js has a different number of posts than blogs.js')

// Real last-modified dates for the sitemap (blog posts only; other pages omit lastmod)
export const lastmod = Object.fromEntries(blogs.map((b) => [`/blog/${b.slug}`, b.updated || b.date]))

// Every URL that gets its own pre-rendered HTML file
export const routes = [
  '/',
  '/services',
  ...services.map((s) => `/services/${s.slug}`),
  '/pricing',
  '/portfolio',
  '/courses',
  '/blog',
  ...blogs.map((b) => `/blog/${b.slug}`),
  '/about',
  '/contact',
  '/book-demo',
  '/team',
  ...legalPages.map((p) => p.to),
  '/404',
]

export function render(url) {
  const helmetContext = {}

  return new Promise((resolve, reject) => {
    let html = ''
    const sink = new Writable({
      write(chunk, _enc, cb) {
        html += chunk.toString()
        cb()
      },
      final(cb) {
        resolve({ html, helmet: helmetContext.helmet })
        cb()
      },
    })

    const { pipe } = renderToPipeableStream(
      <React.StrictMode>
        <HelmetProvider context={helmetContext}>
          <StaticRouter location={url}>
            <App />
          </StaticRouter>
        </HelmetProvider>
      </React.StrictMode>,
      {
        // Wait for lazy route chunks so the full page (not the Suspense fallback) is rendered
        onAllReady() {
          pipe(sink)
        },
        onShellError: reject,
        onError: reject,
      },
    )
  })
}
