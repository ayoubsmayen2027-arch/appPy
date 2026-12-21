
"use strict";

// ========================================
// 1. XSS PROTECTION
// ========================================

function displayUsername() {

    const input = document.getElementById("username");

    const output = document.getElementById("output");

    const username = input.value.trim();

    if (!/^[a-zA-Z0-9_-]{3,20}$/.test(username)) {
        output.textContent = "Invalid username!";
        return;
    }

    // textContent prevents HTML execution.
    output.textContent = "Welcome " + username;
}


// ========================================
// 2. DYNAMIC JAVASCRIPT LOADING
// ========================================

function loadDynamicScript() {

    const script = document.createElement("script");

    script.src = "/dynamic-feature.js";

    script.async = true;

    script.onload = () => {
        console.log("Dynamic script loaded");
    };

    script.onerror = () => {
        console.error("Script loading failed");
    };

    document.body.appendChild(script);
}


// ========================================
// 3. CLOCK / TIMER
// ========================================

function updateClock() {

    const now = new Date();

    document.getElementById("clock").textContent =
        now.toLocaleTimeString();
}

setInterval(updateClock, 1000);

updateClock();


// Countdown example

function countdown(seconds) {

    let remaining = seconds;

    const interval = setInterval(() => {

        console.log("Remaining:", remaining);

        remaining--;

        if (remaining < 0) {
            clearInterval(interval);
            console.log("Finished!");
        }

    }, 1000);
}


// ========================================
// 4. WEB WORKER
// ========================================

let worker;

function startWorker() {

    if (!window.Worker) {
        console.error("Web Workers not supported");
        return;
    }

    worker = new Worker("/worker.js");

    worker.postMessage({
        action: "calculate",
        number: 100000000
    });

    worker.onmessage = function (event) {

        document.getElementById("workerResult").textContent =
            "Result: " + event.data;
    };

    worker.onerror = function (error) {
        console.error("Worker error:", error.message);
    };
}


// ========================================
// 5. LOCAL STORAGE
// ========================================

function saveData() {

    localStorage.setItem("username", "Ayoub");

    sessionStorage.setItem("session_id", "ABC123");

    console.log("Data saved");
}

function readData() {

    const username = localStorage.getItem("username");

    const session = sessionStorage.getItem("session_id");

    document.getElementById("storageResult").textContent =
        `Username: ${username}, Session: ${session}`;
}


// ========================================
// 6. INDEXEDDB
// ========================================

let database;

const request = indexedDB.open("MyDatabase", 1);

request.onupgradeneeded = function (event) {

    database = event.target.result;

    if (!database.objectStoreNames.contains("users")) {

        database.createObjectStore("users", {
            keyPath: "id",
            autoIncrement: true
        });
    }
};

request.onsuccess = function (event) {

    database = event.target.result;

    console.log("IndexedDB connected");
};

request.onerror = function () {

    console.error("IndexedDB error");
};


function saveIndexedDB() {

    if (!database) return;

    const transaction = database.transaction(
        ["users"],
        "readwrite"
    );

    const store = transaction.objectStore("users");

    store.add({
        name: "Ayoub",
        role: "Developer"
    });

    transaction.oncomplete = () => {
        console.log("User saved");
    };
}


function readIndexedDB() {

    if (!database) return;

    const transaction = database.transaction(
        ["users"],
        "readonly"
    );

    const store = transaction.objectStore("users");

    const request = store.getAll();

    request.onsuccess = () => {
        console.table(request.result);
    };
}


// ========================================
// 7. COOKIES
// ========================================

function saveCookie() {

    document.cookie =
        "theme=dark; Max-Age=3600; Path=/; SameSite=Lax; Secure";

}

function readCookie() {

    const cookies = document.cookie.split(";");

    for (const cookie of cookies) {

        const [key, value] = cookie.trim().split("=");

        if (key === "theme") {
            console.log("Theme:", value);
        }
    }
}


// ========================================
// 8. CACHE API
// ========================================

async function saveCache() {

    if (!("caches" in window)) {
        console.error("Cache API unavailable");
        return;
    }

    const cache = await caches.open("my-cache-v1");

    await cache.put(
        "/example",
        new Response("Hello from Cache API")
    );

    const response = await cache.match("/example");

    console.log(await response.text());
}


// ========================================
// 9. SERVICE WORKER
// ========================================

if ("serviceWorker" in navigator) {

    window.addEventListener("load", async () => {

        try {

            await navigator.serviceWorker.register(
                "/service-worker.js"
            );

            console.log("Service Worker registered");

        } catch (error) {

            console.error("Service Worker error:", error);
        }

    });
}

3. Web Worker — worker.js

This executes intensive calculations in another thread without freezing the browser UI.

"use strict";

self.onmessage = function (event) {

    const { action, number } = event.data;

    if (action === "calculate") {

        let result = 0;

        for (let i = 0; i < number; i++) {
            result += i;
        }

        self.postMessage(result);
    }
};

4. Dynamic script — dynamic-feature.js

"use strict";

console.log("Dynamic JavaScript executed!");

const message = document.createElement("p");

message.textContent = "Dynamic script successfully loaded.";

document.body.appendChild(message);

5. Service Worker — service-worker.js

"use strict";

const CACHE_NAME = "application-cache-v1";

const FILES = [
    "/",
    "/index.html",
    "/style.css",
    "/app.js"
];

// Install
self.addEventListener("install", event => {

    event.waitUntil(

        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(FILES))

    );

});

// Activate
self.addEventListener("activate", event => {

    event.waitUntil(

        caches.keys().then(keys => {

            return Promise.all(

                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))

            );

        })

    );

});

// Fetch
self.addEventListener("fetch", event => {

    if (event.request.method !== "GET") return;

    event.respondWith(

        caches.match(event.request).then(cached => {

            return cached || fetch(event.request);

        })

    );

});