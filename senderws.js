const WebSocket = require('ws');

const server = new WebSocket.Server({ port: 8004 });

server.on('connection', (socket) => {
    console.log('Client connected');

    socket.on('message', (message) => {
        console.log('Received:', message.toString());
        socket.send('Message received by server');
    });

    socket.on('close', () => {
        console.log('Client disconnected');
    });

    socket.on('error', (error) => {
        console.error('WebSocket error:', error.message);
    });
});

server.on('listening', () => {
    console.log('WebSocket server is running on port 8084');
});