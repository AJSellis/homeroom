/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['@electric-sql/pglite'],
  experimental: { serverActions: { bodySizeLimit: '30mb' } },
  outputFileTracingIncludes: { '/**': ['./lib/db/migrations/**/*'] },
};
export default nextConfig;
