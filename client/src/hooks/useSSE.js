import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Custom hook for Server-Sent Events
 * Provides real-time updates from the backend
 */
export function useSSE(onEvent) {
    const [connected, setConnected] = useState(false);
    const eventSourceRef = useRef(null);
    const onEventRef = useRef(onEvent);

    // Keep callback ref current
    useEffect(() => {
        onEventRef.current = onEvent;
    }, [onEvent]);

    useEffect(() => {
        let retryTimeout;

        function connect() {
            const es = new EventSource('/api/events');
            eventSourceRef.current = es;

            es.onopen = () => {
                setConnected(true);
            };

            es.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (onEventRef.current) {
                        onEventRef.current(data);
                    }
                } catch (err) {
                    console.error('[SSE] Parse error:', err);
                }
            };

            es.onerror = () => {
                setConnected(false);
                es.close();
                // Retry after 3 seconds
                retryTimeout = setTimeout(connect, 3000);
            };
        }

        connect();

        return () => {
            clearTimeout(retryTimeout);
            if (eventSourceRef.current) {
                eventSourceRef.current.close();
            }
        };
    }, []);

    return { connected };
}
