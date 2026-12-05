import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { AUTH_COOKIE_NAME } from "../utils/authCookie";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Browsers attach cookies to cross-site requests, so a state-changing request
// that carries the session cookie must come from an allowed origin.
export const csrfProtection = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const origin = req.get("origin");

  if (
    SAFE_METHODS.has(req.method) ||
    !req.cookies?.[AUTH_COOKIE_NAME] ||
    !origin ||
    env.FRONTEND_URL.includes(origin) ||
    origin === `${req.protocol}://${req.get("host")}`
  ) {
    next();
    return;
  }

  res.status(403).json({ success: false, message: "Request origin is not allowed" });
};
