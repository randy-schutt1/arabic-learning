// The stand-in database the browser tests use (global-setup.ts), and the test teacher.
export const CLOUD_PORT = Number(process.env.E2E_CLOUD_PORT ?? 3048);
export const CLOUD_URL = `http://localhost:${CLOUD_PORT}`;
export const TEACHER_CODE = 'TestTeacherCode_' + 'k9Z-'.repeat(8); // 48 characters
export const TEACHER_NAME = 'Ustadh Test';
