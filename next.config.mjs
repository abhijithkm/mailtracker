const nextConfig = {
  serverExternalPackages: ["better-sqlite3", "nodemailer"],
  async headers() {
    return [
      {
        source: "/api/t/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, private" },
        ],
      },
    ];
  },
};

export default nextConfig;
