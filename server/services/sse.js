/**
 * Server-Sent Events (SSE) Service
 * Enables real-time push updates to connected clients
 */

const clients = new Set();

/**
 * SSE endpoint handler
 * Keeps the connection open and sends events to the client
 */
export function sseHandler(req, res) {
    // Set headers for SSE
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
    });

    // Send initial connection event
    res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);

    // Add client to set
    clients.add(res);
    console.log(`[SSE] Client connected. Total: ${clients.size}`);

    // Remove client on disconnect
    req.on('close', () => {
        clients.delete(res);
        console.log(`[SSE] Client disconnected. Total: ${clients.size}`);
    });
}

/**
 * Broadcast an event to all connected clients
 * @param {Object} data - The event data to send
 */
export function broadcast(data) {
    const message = `data: ${JSON.stringify(data)}\n\n`;
    for (const client of clients) {
        try {
            client.write(message);
        } catch (err) {
            clients.delete(client);
        }
    }
}

/**
 * Get the number of connected clients
 */
export function getClientCount() {
    return clients.size;
}

export default { sseHandler, broadcast, getClientCount };
