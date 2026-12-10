import type { CookieOptions, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

export const AUTH_COOKIE_NAME = "adp_session";

// In production the frontend and API are on different sites, so the browser
// only sends the cookie with SameSite=None, which requires Secure.
const baseCookieOptions = (): CookieOptions => {
  const isProduction = env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/api",
  };
};

export const setAuthCookie = (res: Response, token: string): void => {
  const decoded = jwt.decode(token);
  const expires =
    decoded && typeof decoded !== "string" && decoded.exp
      ? new Date(decoded.exp * 1000)
      : undefined;
  res.cookie(AUTH_COOKIE_NAME, token, { ...baseCookieOptions(), expires });
};

export const clearAuthCookie = (res: Response): void => {
  res.clearCookie(AUTH_COOKIE_NAME, baseCookieOptions());
};
