/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["postgres", "undici", "unpdf", "mammoth"],
  webpack: (config) => {
    config.resolve.alias = { ...config.resolve.alias, canvas: false };
    return config;
  },
  devIndicators: false,
  allowedDevOrigins: ['192.168.10.23'],
};
export default nextConfig;
