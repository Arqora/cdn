import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    /* config options here */
    reactStrictMode: true,
    // Ensure we don't have conflicting redirects or rewrites blocking our catch-all
};

export default nextConfig;
