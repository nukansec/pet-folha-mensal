import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Versão gravada na página e comparada com /api/version (UpdateNotice).
  // Fora da Vercel fica "dev" e o aviso não aparece.
  env: {
    NEXT_PUBLIC_BUILD_VERSION: process.env.VERCEL_GIT_COMMIT_SHA || "dev",
  },
};

export default nextConfig;
