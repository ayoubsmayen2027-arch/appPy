
const visitorCount = document.getElementById("visitorCount");
const connectionStatus = document.getElementById("connectionStatus");
const visitorId = document.getElementById("visitorId");

let socket;
let reconnectDelay = 1000;
let reconnectTimer;

function connectWebSocket() {

    const protocol = location.protocol === "https:" ? "wss:" : "ws:";

    socket = new WebSocket(
        `${protocol}//${location.host}/ws`
    );

    socket.addEventListener("open", () => {

        connectionStatus.textContent = "Connected ●";
        reconnectDelay = 1000;

    });

    socket.addEventListener("message", event => {

        const data = JSON.parse(event.data);

        if (data.type === "visitor-count") {
            visitorCount.textContent = data.count;
        }

        if (data.type === "welcome") {
            visitorId.textContent = "Your visitor ID: " + data.visitorId;
        }

    });

    socket.addEventListener("close", () => {

        connectionStatus.textContent = "Disconnected";

        reconnectTimer = setTimeout(() => {
            connectWebSocket();
        }, reconnectDelay);

        reconnectDelay = Math.min(reconnectDelay * 2, 30000);

    });

    socket.addEventListener("error", () => {
        socket.close();
    });
}

connectWebSocket();

// GET request with URL parameters
document.getElementById("getBtn").addEventListener("click", async () => {

    const params = new URLSearchParams({
        name: document.getElementById("name").value.trim(),
        page: document.getElementById("page").value.trim(),
        source: document.getElementById("source").value.trim()
    });

    try {

        const response = await fetch(
            `/api/visitor-info?${params.toString()}`
        );

        if (!response.ok) {
            throw new Error("HTTP " + response.status);
        }

        const data = await response.json();

        document.getElementById("getResult").textContent =
            JSON.stringify(data, null, 2);

    } catch (error) {

        document.getElementById("getResult").textContent =
            error.message;
    }
});

window.addEventListener("pagehide", () => {
    clearTimeout(reconnectTimer);

    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.close();
    }
});


const params = new URLSearchParams();

params.set("name", "Ayoub");
params.set("page", "dashboard");
params.set("source", "website");

const response = await fetch(
    "/api/visitor-info?" + params.toString()
);

const result = await response.json();

console.log(result);


function goHome() {
    window.location.href = "/home";
}
var t = new Date()

alert(t);
console.log("hello ");