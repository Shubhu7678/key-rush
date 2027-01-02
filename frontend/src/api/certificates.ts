import { remembered, request } from './request';

export interface CertificateData { code: string; name: string; lessonId: string; seconds: number; wpm: number; accuracy: number; playedAt: string }

export const getCertificates = (token: string, signal?: AbortSignal) => remembered<{ certificates: CertificateData[] }>('/certificates', token, signal);
export const getCertificate = (code: string, signal?: AbortSignal) => request<{ certificate: CertificateData }>(`/certificates/${encodeURIComponent(code)}`, { signal });
export const createCertificate = (token: string, sessionId: string) => request<{ certificate: CertificateData }>('/certificates', { method: 'POST', body: JSON.stringify({ sessionId }) }, token);
