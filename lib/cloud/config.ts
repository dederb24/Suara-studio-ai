import { authConfigured, authReady } from "@/lib/security/auth";

/** BLOB_LOCAL_DIR hanya untuk pengujian di komputer sendiri. */
export const blobConfigured = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID || process.env.BLOB_LOCAL_DIR);
export const databaseUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || "";

/** Dipakai bila login Google tidak dipasang: cloud dibuka dengan kata sandi aplikasi. */
export const passwordMode = () => !authConfigured() && !!process.env.APP_PASSWORD && (process.env.APP_SECRET?.length ?? 0) >= 32;

export const cloudEnabled = () => blobConfigured() && (passwordMode() || (authReady() && !!databaseUrl()));
