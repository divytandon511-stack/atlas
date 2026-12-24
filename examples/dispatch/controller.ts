import type { Request, Response } from "express";
import { schedule, lookup } from "./service";
export async function createShipment(req: Request, res: Response) {
  const shipment = await schedule(req.body.destination);
  res.status(201).json(shipment);
}
export async function showShipment(req: Request, res: Response) {
  const shipment = await lookup(String(req.params.id));
  if (!shipment) return res.sendStatus(404);
  res.json(shipment);
}
