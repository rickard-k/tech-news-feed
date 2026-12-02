import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

/**
 * Dev-only CORS proxy: GET /feed-proxy?url=<feed url>
 * Most feeds don't send CORS headers, so the browser can't fetch them directly.
 * This only exists in `npm run dev`; a static production build needs another proxy.
 */
function feedProxy(): Plugin {
  return {
    name: 'feed-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/feed-proxy', async (req, res) => {
        const target = new URL(req.url ?? '', 'http://localhost').searchParams.get('url')
        if (!target || !/^https?:\/\//i.test(target)) {
          res.statusCode = 400
          res.end('Missing or invalid ?url=')
          return
        }
        try {
          const upstream = await fetch(target, {
            headers: {
              Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
              // Some sites (e.g. TechCrunch) reject Node's default "node" User-Agent with a 403.
              'User-Agent': 'tech-news-feed/0.1 (RSS reader)',
            },
          })
          res.statusCode = upstream.status
          res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/xml')
          res.end(await upstream.text())
        } catch (error) {
          res.statusCode = 502
          res.end(`Proxy error: ${String(error)}`)
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages serves the site from https://rickard-k.github.io/tech-news-feed/
  // (`vite preview` uses the same path so it matches the deployed site).
  base: command === 'build' || isPreview ? '/tech-news-feed/' : '/',
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    feedProxy(),
  ],
}))
