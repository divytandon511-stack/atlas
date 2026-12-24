import type { Request, Response, NextFunction } from "express";
export function validateAddress(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const dest = req.body?.destination;
  if (typeof dest !== "string" || !dest.trim() || dest.length > 500)
    return res.sendStatus(400);
  next();
}
