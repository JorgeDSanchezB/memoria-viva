/** @type {import('next').NextConfig} */
const destino = process.env.API_PROXY_TARGET || 'http://localhost:3001'

const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${destino}/api/:path*`
      }
    ]
  }
}

export default nextConfig
