import { z } from "zod";

export const ticketInputSchema = z.object({
  subject: z.string().trim().min(4).max(180),
  message: z.string().trim().min(10).max(10000)
});

export type TicketInput = z.infer<typeof ticketInputSchema>;
