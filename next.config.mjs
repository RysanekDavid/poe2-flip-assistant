/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // better-sqlite3 is a native addon — must not be bundled by Next/webpack.
  serverExternalPackages: ["better-sqlite3"],
  // public/ is served with max-age=0; item art never changes under its name, so let browsers keep it.
  // "private": the login gate covers these files, so no shared cache may hand them out.
  async headers() {
    return [{ source: "/item-art/:path*", headers: [{ key: "Cache-Control", value: "private, max-age=2592000" }] }];
  },
};

export default nextConfig;
