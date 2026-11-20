import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().email("Informe um e-mail válido").max(254);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Informe sua senha").max(128),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome").max(120),
  email: emailSchema,
  password: z.string().min(8, "A senha deve ter pelo menos 8 caracteres").max(128),
});
