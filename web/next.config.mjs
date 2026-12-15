import path from 'path'
import { fileURLToPath } from 'url'
import { withPayload } from '@payloadcms/next/withPayload'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const noStore = { key: 'Cache-Control', value: 'private, no-store, max-age=0' }

/** @type {import('next').NextConfig} */
const nextConfig = {
  trailingSlash: true,
  // Les webhooks Stripe sont enregistrés sans slash. Le 308 automatique les ferait échouer.
  // src/proxy.ts conserve le slash partout ailleurs.
  skipTrailingSlashRedirect: true,
  async headers() {
    const paths = ['/', '/reserver', '/reserver/', '/api/checkout', '/api/checkout/', '/ateliers/:path*', '/reservation/:path*']
    return paths.map((source) => ({ source, headers: [noStore] }))
  },
  agentRules: false,
  outputFileTracingRoot: path.resolve(dirname, '..'),
  turbopack: {
    root: path.resolve(dirname, '..'),
  },
  experimental: {
    globalNotFound: true,
    serverActions: { bodySizeLimit: '32mb' },
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }
    return webpackConfig
  },
}

export default withPayload(nextConfig)
