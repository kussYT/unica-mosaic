import path from 'path'
import { fileURLToPath } from 'url'
import { withPayload } from '@payloadcms/next/withPayload'

const dirname = path.dirname(fileURLToPath(import.meta.url))

/** @type {import('next').NextConfig} */
const nextConfig = {
  trailingSlash: true,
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
