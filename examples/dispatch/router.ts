import { Router } from "express";
import { createShipment, showShipment } from "./controller";
import { validateAddress } from "./validation";
const router = Router();
router.post("/shipments", validateAddress, createShipment);
router.get("/shipments/:id", showShipment);
export default router;
