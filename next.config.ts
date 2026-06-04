import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  allowedDevOrigins: ['acbyte.cn', 'www.acbyte.cn', '119.29.57.221'],
  async rewrites() {
    return [
      {
        source: '/token-usage/:path*',
        destination: '/:path*'
      }
    ];
  }
};

export default nextConfig;
