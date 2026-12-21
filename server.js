
const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3000;

app.disable("x-powered-by");
app.use(helmet());

app.use(express.json({ limit: "20kb" }));

// HTTP rate limiting
app.use("/api", rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false
}));

// Only expose public files
app.use(express.static(path.join(__dirname, "public"), {
    dotfiles: "deny",
    index: false
}));

// WebSocket server
const wss = new WebSocket.Server({
    noServer: true,
    maxPayload: 4096
});

let visitorCount = 0;
let nextId = 1;

const visitors = new Map();

// Broadcast visitor count
function broadcastCount() {
    const data = JSON.stringify({
        type: "visitor-count",
        count: visitorCount
    });

    for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(data);
        }
    }
}

// WebSocket upgrade validation
server.on("upgrade", (request, socket, head) => {

    const origin = request.headers.origin;

    if (origin !== `http://localhost:${PORT}` &&
        origin !== `http://127.0.0.1:${PORT}`) {

        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
    }

    if (request.url !== "/ws") {
        socket.destroy();
        return;
    }

    wss.handleUpgrade(request, socket, head, ws => {
        wss.emit("connection", ws, request);
    });
});

// New visitor
wss.on("connection", (ws, request) => {

    const id = nextId++;

    visitors.set(ws, {
        id,
        connectedAt: Date.now(),
        alive: true
    });

    visitorCount++;

    console.log("Visitor connected:", id);

    ws.send(JSON.stringify({
        type: "welcome",
        visitorId: id
    }));

    broadcastCount();

    ws.on("message", message => {

        try {
            const data = JSON.parse(message.toString());

            if (data.type === "ping") {
                ws.send(JSON.stringify({ type: "pong" }));
            }

        } catch {
            ws.close(1007, "Invalid message");
        }
    });

    ws.on("close", () => {

        if (visitors.delete(ws)) {
            visitorCount--;
            console.log("Visitor disconnected:", id);
            broadcastCount();
        }
    });

    ws.on("error", error => {
        console.error("WebSocket error:", error.message);
    });
});

// Heartbeat to remove dead connections
const heartbeat = setInterval(() => {

    for (const ws of wss.clients) {

        const visitor = visitors.get(ws);

        if (!visitor) continue;

        if (!visitor.alive) {
            ws.terminate();
            continue;
        }

        visitor.alive = false;
        ws.ping();
    }

}, 30000);

wss.on("connection", ws => {
    ws.on("pong", () => {
        const visitor = visitors.get(ws);
        if (visitor) visitor.alive = true;
    });
});

// GET parameters
app.get("/api/visitor-info", (req, res) => {

    const { name, page, source } = req.query;

    res.json({
        success: true,
        name: typeof name === "string" ? name.slice(0, 100) : null,
        page: typeof page === "string" ? page.slice(0, 200) : null,
        source: typeof source === "string" ? source.slice(0, 100) : null,
        onlineVisitors: visitorCount,
        timestamp: new Date().toISOString()
    });
});

// Protected HTML page example.
// Connect this to your real login/session middleware.
function requireLogin(req, res, next) {
    if (!req.session?.user) {
        return res.redirect("/");
    }

    next();
}

// Dashboard is not exposed through express.static.
app.get("/dashboard", requireLogin, (req, res) => {
    res.sendFile(
        path.join(__dirname, "private", "dashboard.html")
    );
});

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

server.listen(PORT, () => {
    console.log(`Server running: http://localhost:${PORT}`);
});

process.on("SIGTERM", () => {
    clearInterval(heartbeat);
    wss.close();
    server.close();
});
