import { authReady } from "@/lib/security/auth";

/** BLOB_LOCAL_DIR hanya untuk pengujian di komputer sendiri. */
export const blobConfigured = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID || process.env.BLOB_LOCAL_DIR);
export const databaseUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
export const cloudEnabled = () => authReady() && !!databaseUrl() && blobConfigured();
