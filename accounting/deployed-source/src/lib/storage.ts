import { Storage } from "@google-cloud/storage";

const BUCKET_NAME = process.env.GCS_BUCKET || "aswa-accounting-documents";

const storage = new Storage({
  projectId: process.env.GCP_PROJECT_ID || "aswa-super-app",
});

export const bucket = storage.bucket(BUCKET_NAME);

export function getBankStatementPath(
  bank: string,
  year: number,
  month: string,
  fileName: string
): string {
  return `bank-statements/${bank}/${year}/${month}/${fileName}`;
}
