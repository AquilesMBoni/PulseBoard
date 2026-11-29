import { setupServer } from "msw/node";
export const server = setupServer(); // cada teste registra seus próprios handlers
