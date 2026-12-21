import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: { '@': path.resolve(__dirname, 'src') },
    },
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: ['./tests/setup.ts'],
        fileParallelism: false,
        // the Firestore emulator sometimes interleaves two messages on one stream, which breaks
        // the client's connection (RESOURCE_EXHAUSTED: Received message larger than max)
        retry: 2,
        include: ['tests/integration/**/*.{test,spec}.{ts,tsx,ts}'],
    },
});
