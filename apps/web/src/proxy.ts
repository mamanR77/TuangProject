import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

const publicRoutes = ["/login", "/my-qr", "/tamu"];
const scannerRoutes = ["/scan"];
const vendorRoutes = ["/vendor"];
const checkerRoutes = ["/checker"];
const securityRoutes = ["/gate"];
const adminRoutes = ["/dashboard", "/employees", "/shifts", "/meals", "/guests", "/reports", "/orders", "/claims", "/users", "/arrivals"];

export const proxy = auth((req) => {
  const { pathname } = req.nextUrl;
  const session = req.auth;

  if (publicRoutes.some((r) => pathname.startsWith(r))) {
    if (session) {
      const role = session.user.role;
      if (role === "VENDOR") return NextResponse.redirect(new URL("/vendor", req.url));
      if (role === "CHECKER") return NextResponse.redirect(new URL("/checker", req.url));
      if (role === "SCANNER") return NextResponse.redirect(new URL("/scan", req.url));
      if (role === "SECURITY") return NextResponse.redirect(new URL("/gate", req.url));
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  const role = session.user.role;

  if (vendorRoutes.some((r) => pathname.startsWith(r))) {
    if (["VENDOR", "SUPER_ADMIN"].includes(role)) return NextResponse.next();
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  if (checkerRoutes.some((r) => pathname.startsWith(r))) {
    if (["CHECKER", "SUPER_ADMIN", "BS_ADMIN"].includes(role)) return NextResponse.next();
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  if (scannerRoutes.some((r) => pathname.startsWith(r))) {
    if (["SCANNER", "SUPER_ADMIN", "BS_ADMIN"].includes(role)) return NextResponse.next();
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  if (securityRoutes.some((r) => pathname.startsWith(r))) {
    if (["SECURITY", "SUPER_ADMIN", "BS_ADMIN"].includes(role)) return NextResponse.next();
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  if (adminRoutes.some((r) => pathname.startsWith(r))) {
    if (["SUPER_ADMIN", "BS_ADMIN"].includes(role)) return NextResponse.next();
    if (role === "VENDOR") return NextResponse.redirect(new URL("/vendor", req.url));
    if (role === "CHECKER") return NextResponse.redirect(new URL("/checker", req.url));
    if (role === "SCANNER") return NextResponse.redirect(new URL("/scan", req.url));
    if (role === "SECURITY") return NextResponse.redirect(new URL("/gate", req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
