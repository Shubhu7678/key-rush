import '@testing-library/jest-dom/vitest';

// Tests must never reach a real server: a developer's backend may well be running alongside them.
globalThis.fetch = () => Promise.reject(new Error('No network in tests'));
