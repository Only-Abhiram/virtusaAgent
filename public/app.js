const startupView = document.querySelector("#startup");
const loginView = document.querySelector("#login-view");
const chatView = document.querySelector("#chat-view");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const loginSubmit = document.querySelector("#login-submit");
const logoutButton = document.querySelector("#logout-button");
const chatForm = document.querySelector("#chat-form");
const messageInput = document.querySelector("#message-input");
const sendButton = document.querySelector("#send-button");
const welcome = document.querySelector("#welcome");
const messages = document.querySelector("#messages");
const toast = document.querySelector("#toast");

const chatSessionStorageKey = "loan-servicing-chat-session-id";
let isSending = false;
let toastTimeout;

function showView(view) {
  startupView.hidden = true;
  loginView.hidden = view !== "login";
  chatView.hidden = view !== "chat";

  if (view === "chat") {
    window.location.hash = "chat";
    messageInput.focus({ preventScroll: true });
  } else {
    window.history.replaceState(null, "", window.location.pathname);
  }
}

function showLoginError(message) {
  loginError.textContent = message;
  loginError.hidden = false;
}

function showToast(message, isError = false) {
  window.clearTimeout(toastTimeout);
  toast.textContent = message;
  toast.classList.toggle("toast-error", isError);
  toast.hidden = false;
  toastTimeout = window.setTimeout(() => {
    toast.hidden = true;
  }, 4200);
}

async function readJsonResponse(response) {
  const text = await response.text();
  if (!text) return {};

  try {
    return JSON.parse(text);
  } catch {
    throw new Error("The server returned an unreadable response.");
  }
}

async function checkExistingSession() {
  try {
    const response = await fetch("/api/session", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });

    if (response.ok) {
      const session = await readJsonResponse(response);
      if (session.authenticated) {
        showView("chat");
        return;
      }
    } else if (response.status !== 401) {
      throw new Error("The sign-in service is temporarily unavailable.");
    }

    sessionStorage.removeItem(chatSessionStorageKey);
    showView("login");
  } catch (error) {
    showView("login");
    showLoginError(
      error instanceof Error
        ? error.message
        : "Unable to reach the sign-in service. Please try again.",
    );
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.hidden = true;
  loginSubmit.disabled = true;
  loginSubmit.querySelector("span:first-child").textContent = "Signing in...";

  const formData = new FormData(loginForm);
  const credentials = {
    cif: String(formData.get("cif") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim(),
  };

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(credentials),
    });
    const body = await readJsonResponse(response);

    if (!response.ok) {
      throw new Error(body.error ?? "Unable to sign in. Please check your details.");
    }

    sessionStorage.removeItem(chatSessionStorageKey);
    loginForm.reset();
    showView("chat");
  } catch (error) {
    showLoginError(
      error instanceof Error ? error.message : "Unable to sign in. Please try again.",
    );
  } finally {
    loginSubmit.disabled = false;
    loginSubmit.querySelector("span:first-child").textContent = "Continue";
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;
  const label = logoutButton.querySelector("span");
  label.textContent = "Signing out...";

  try {
    const response = await fetch("/api/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    const body = await readJsonResponse(response);

    if (!response.ok && response.status !== 401) {
      throw new Error(body.error ?? "Unable to log out. Please try again.");
    }

    resetConversation();
    showView("login");
    showToast("You have been logged out.");
  } catch (error) {
    showToast(
      error instanceof Error ? error.message : "Unable to log out. Please try again.",
      true,
    );
  } finally {
    logoutButton.disabled = false;
    label.textContent = "Log out";
  }
});

function addMessage(role, text, isError = false) {
  const article = document.createElement("article");
  article.className = `message ${role}${isError ? " message-error" : ""}`;

  const body = document.createElement("div");
  body.className = "message-body";

  const label = document.createElement("span");
  label.className = "message-label";
  label.textContent = role === "assistant" ? "Bharat Bank" : "You";

  const message = document.createElement("p");
  message.className = "message-text";
  message.textContent = text;

  body.append(label, message);
  article.append(body);
  messages.append(article);
  article.scrollIntoView({ behavior: "smooth", block: "nearest" });
  welcome.hidden = true;
  return article;
}

async function streamAssistantMessage(text) {
  const article = addMessage("assistant", "");
  const message = article.querySelector(".message-text");
  message.setAttribute("aria-live", "off");

  const characters = Array.from(text);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    message.textContent = text;
  } else {
    const delay = Math.min(18, Math.max(1, 2200 / characters.length));
    let visibleText = "";
    for (const character of characters) {
      visibleText += character;
      message.textContent = visibleText;
      await new Promise((resolve) => window.setTimeout(resolve, delay));
    }
  }

  message.setAttribute("aria-live", "polite");
}

function addTypingIndicator() {
  const article = document.createElement("article");
  article.className = "message assistant";
  article.setAttribute("aria-label", "Assistant is responding");

  const body = document.createElement("div");
  body.className = "message-body";

  const label = document.createElement("span");
  label.className = "message-label";
  label.textContent = "Bharat Bank";

  const dots = document.createElement("span");
  dots.className = "typing-indicator";
  dots.setAttribute("aria-hidden", "true");
  for (let index = 0; index < 3; index += 1) {
    dots.append(document.createElement("span"));
  }

  body.append(label, dots);
  article.append(body);
  messages.append(article);
  article.scrollIntoView({ behavior: "smooth", block: "nearest" });
  welcome.hidden = true;
  return article;
}

function setSending(sending) {
  isSending = sending;
  messageInput.disabled = sending;
  sendButton.disabled = sending || !messageInput.value.trim();
  sendButton.setAttribute("aria-label", sending ? "Sending message" : "Send message");
}

async function sendMessage(rawMessage) {
  const message = rawMessage.trim();
  if (!message || isSending) return;

  addMessage("user", message);
  messageInput.value = "";
  resizeMessageInput();
  setSending(true);

  const typing = addTypingIndicator();
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const sessionId = sessionStorage.getItem(chatSessionStorageKey);
  if (sessionId) headers["X-Session-Id"] = sessionId;

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      credentials: "same-origin",
      headers,
      body: JSON.stringify({ message }),
    });
    const body = await readJsonResponse(response);
    typing.remove();

    if (response.status === 401) {
      resetConversation();
      showView("login");
      showLoginError("Your session expired. Please sign in again.");
      return;
    }

    if (!response.ok) {
      throw new Error(body.error ?? "The assistant could not process that message.");
    }

    if (typeof body.sessionId === "string" && body.sessionId) {
      sessionStorage.setItem(chatSessionStorageKey, body.sessionId);
    }

    const answer = body.response?.message;
    if (typeof answer !== "string" || !answer) {
      throw new Error("The assistant returned an empty response.");
    }
    await streamAssistantMessage(answer);
  } catch (error) {
    typing.remove();
    addMessage(
      "assistant",
      error instanceof Error ? error.message : "Unable to reach the assistant. Please try again.",
      true,
    );
  } finally {
    setSending(false);
    messageInput.focus({ preventScroll: true });
  }
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void sendMessage(messageInput.value);
});

messageInput.addEventListener("input", () => {
  resizeMessageInput();
  sendButton.disabled = isSending || !messageInput.value.trim();
});

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    void sendMessage(messageInput.value);
  }
});

function resizeMessageInput() {
  messageInput.style.height = "auto";
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 150)}px`;
}

document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => {
    const prompt = button.getAttribute("data-prompt");
    if (prompt) void sendMessage(prompt);
  });
});

function resetConversation() {
  sessionStorage.removeItem(chatSessionStorageKey);
  messages.replaceChildren();
  welcome.hidden = false;
  messageInput.value = "";
  resizeMessageInput();
}

document.querySelector("#new-conversation")?.addEventListener("click", resetConversation);

void checkExistingSession();
