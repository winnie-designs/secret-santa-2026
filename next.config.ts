import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The app lives inside the portfolio folder, which has its own lockfile.
  turbopack: { root: __dirname },
  // Lets a second local address act as a separate "guest" browser while testing.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
