import type { NextConfig } from "next";

// Customers' signing pages and the CRM mailbox API: never indexed or cached, no framing, no referrer,
// only this site's own scripts (pdf.js runs from /pdfjs), camera/mic/location off.
const PRIVATE_HEADERS = [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "Cache-Control", value: "no-store, max-age=0" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];
const SIGN_CSP = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "font-src 'self' data:", "connect-src 'self'", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

// /invoiceadmin talks to the invoice API only (browser → API with credentials; no secret on Vercel).
const INVOICE_API_ORIGIN = (process.env.NEXT_PUBLIC_INVOICE_API_ORIGIN || "https://invoice.crm.tevel.space").replace(/\/$/, "");
const ADMIN_CSP = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`, "style-src 'self' 'unsafe-inline'", `img-src 'self' data: ${INVOICE_API_ORIGIN}`,
  "font-src 'self' data:", `connect-src 'self' ${INVOICE_API_ORIGIN}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Friendly spellings for the shareable executive summary page
  // The admin console has its own origin, so scripts on the marketing site cannot act in an admin session.
  // admin.tevel.space serves the console and its assets only; everything else there goes back to www.
  async redirects() {
    const admin = [{ type: "host" as const, value: "admin.tevel.space" }];
    const site = [{ type: "host" as const, value: "www.tevel.space" }];
    return [
      { source: "/", has: admin, destination: "/invoiceadmin", permanent: false },
      { source: "/:path((?!_next/|invoiceadmin|brand/|icon\\.svg|favicon\\.ico).+)", has: admin, destination: "https://www.tevel.space/:path", permanent: false },
      { source: "/invoiceadmin/:path*", has: site, destination: "https://admin.tevel.space/invoiceadmin/:path*", permanent: false },
      ...["/tahles", "/takhles", "/tachlas", "/tachless"].map((source) => ({ source, destination: "/tachles", permanent: true })),
    ];
  },
  async headers() {
    return [
      { source: "/sign/:path*", headers: [...PRIVATE_HEADERS, { key: "Content-Security-Policy", value: SIGN_CSP }] },
      { source: "/api/sign", headers: PRIVATE_HEADERS },
      { source: "/invoiceadmin", headers: [...PRIVATE_HEADERS, { key: "Content-Security-Policy", value: ADMIN_CSP }] },
      { source: "/invoiceadmin/:path*", headers: [...PRIVATE_HEADERS, { key: "Content-Security-Policy", value: ADMIN_CSP }] },
      { source: "/api/relay/:path*", headers: PRIVATE_HEADERS },
    ];
  },
};

export default nextConfig;
