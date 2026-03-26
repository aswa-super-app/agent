"use client";

import { useState, useEffect, useRef } from "react";

interface Attachment {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
}

interface AttachmentPanelProps {
  entityType: string;
  entityId: string;
}

const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
};

export function AttachmentPanel({ entityType, entityId }: AttachmentPanelProps) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => {
    fetch(`/api/attachments?entityType=${entityType}&entityId=${entityId}`)
      .then((r) => r.json())
      .then((data) => { setAttachments(Array.isArray(data) ? data : []); setLoading(false); })
      .catch(() => setLoading(false));
  };

  useEffect(() => { load(); }, [entityType, entityId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");

    const formData = new FormData();
    formData.append("entityType", entityType);
    formData.append("entityId", entityId);
    formData.append("file", file);

    const res = await fetch("/api/attachments", { method: "POST", body: formData });
    if (res.ok) {
      load();
    } else {
      const err = await res.json();
      setError(err.error || "Upload failed");
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Remove this attachment?")) return;
    const res = await fetch(`/api/attachments?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setAttachments((prev) => prev.filter((a) => a.id !== id));
    }
  };

  const iconForType = (ct: string) => {
    if (ct.startsWith("image/")) return "🖼";
    if (ct === "application/pdf") return "📄";
    if (ct.includes("spreadsheet") || ct.includes("excel") || ct === "text/csv") return "📊";
    return "📎";
  };

  return (
    <div className="border border-gray-200 rounded-lg bg-gray-50 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-medium text-gray-600 uppercase tracking-wide">Attachments</h4>
        <label className={`px-2.5 py-1 text-xs border border-gray-300 text-gray-700 rounded cursor-pointer hover:bg-white transition-colors ${uploading ? "opacity-50 pointer-events-none" : ""}`}>
          {uploading ? "Uploading…" : "+ Upload"}
          <input ref={fileRef} type="file" className="hidden" onChange={handleUpload} accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xls,.xlsx" />
        </label>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      {loading ? (
        <div className="text-xs text-gray-400">Loading…</div>
      ) : attachments.length === 0 ? (
        <div className="text-xs text-gray-400">No attachments yet.</div>
      ) : (
        <ul className="space-y-1.5">
          {attachments.map((a) => (
            <li key={a.id} className="flex items-center justify-between bg-white rounded border border-gray-100 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-sm">{iconForType(a.contentType)}</span>
                <div className="min-w-0">
                  <div className="text-sm text-gray-900 truncate">{a.fileName}</div>
                  <div className="text-[11px] text-gray-400">{formatSize(a.size)} · {new Date(a.uploadedAt).toLocaleDateString("en-MY")}</div>
                </div>
              </div>
              <button
                onClick={() => handleDelete(a.id)}
                className="text-gray-400 hover:text-red-500 text-xs ml-2 shrink-0"
                title="Remove"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
