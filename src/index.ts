import express, { Request, Response } from "express";
import { rpcRouter } from "./rpc/router";
import { rpcError } from "./rpc/handlers";

const app = express();
app.use(express.json());

app.post("/", rpcRouter);

app.use((err: unknown, _req: Request, res: Response, _next: () => void) => {
  if (err) {
    rpcError(res, null, -32600, "Invalid request", 400);
    return;
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Mini Solana Validator running on port ${PORT}`);
});
