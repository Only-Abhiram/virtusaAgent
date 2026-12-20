import express from "express";
import handleChat from "./handleChat";

const PORT = process.env.PORT || 3000;

const app = express();

app.use(express.json());

// Demo authentication middleware.
// Replace with actual bank authentication.
app.use((req: any, _res, next) => {
  req.customerId = req.headers["x-customer-id"];
  if (process.env.NODE_ENV === "development"){
    req.customerId = "CUS-123";  
    next();
  }
  else {
    if (!req.customerId) {
      return next(new Error("Unauthenticated"));
    }

    next();
  }

});
app.get("/api/health", (req:any , res:any)=>{
  return res.json({
    message:"Working fine!"
  });
});
app.post("/api/chat", async (req: any, res) => {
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