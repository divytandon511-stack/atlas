import { db } from "./storage";
export function schedule(destination: string) {
  return db.shipment.create({
    data: {
      destination: destination.trim(),
      events: { create: { label: "Scheduled" } },
    },
  });
}
export function lookup(id: string) {
  return db.shipment.findUnique({ where: { id }, include: { events: true } });
}
