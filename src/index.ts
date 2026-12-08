import express from "express";
import handleChat from "./handleChat";

const PORT = process.env.PORT || 3000;

const app = express();

app.use(express.json());

// Demo authentication middleware.
// Replace with actual bank authentication.
app.use((req: any, _res, next) => {
  req.customerId = req.headers["x-customer-id"];

  if (!req.customerId) {
    return next(new Error("Unauthenticated"));
  }

  next();
});

app.post("/chat", async (req: any, res) => {
  try {
    const { message, sessionId } = req.body;

    if (!message) {
      return res.status(400).json({
        error: "Message is required"
      });
    }

    const result = await handleChat(
      req.customerId,
      message,
      sessionId
    );

    res.json(result);

  } catch (error: any) {
    res.status(400).json({
      error: error.message
    });
  }
});

app.listen(3000, () => {
  console.log("Server is running on port 3000");
});