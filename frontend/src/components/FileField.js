import { useRef, useState } from "react";
import { fileUrl } from "@/lib/api";
import { FileText, Upload, X, Loader2, ImageIcon } from "lucide-react";

// Generic uploader + preview list for images/PDFs.
// props: files (array of {id,filename,content_type}), onUpload(file)->Promise, onRemove(id)->Promise, label, testid
export default function FileField({ files = [], onUpload, onRemove, label, testid, compact }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const handle = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    try {
      await onUpload(f);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {label && (
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {files.map((f) => {
          const isImg = (f.content_type || "").startsWith("image/");
          return (
            <div
              key={f.id}
              data-testid={`file-${f.id}`}
              className="group relative h-24 w-24 overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
            >
              <a href={fileUrl(f.id)} target="_blank" rel="noreferrer" className="block h-full w-full">
                {isImg ? (
                  <img src={fileUrl(f.id)} alt={f.filename} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center">
                    <FileText className="h-7 w-7 text-[#0F3875]" />
                    <span className="line-clamp-2 text-[10px] text-slate-500">
                      {f.filename}
                    </span>
                  </div>
                )}
              </a>
              {onRemove && (
                <button
                  type="button"
                  data-testid={`remove-file-${f.id}`}
                  onClick={() => onRemove(f.id)}
                  className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white opacity-0 transition-opacity hover:bg-red-600 group-hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          data-testid={testid || "file-upload-btn"}
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className={`flex ${
            compact ? "h-24 w-24" : "h-24 w-24"
          } flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 bg-white text-slate-500 transition-colors hover:border-[#E5A93C] hover:text-[#0F3875] disabled:opacity-50`}
        >
          {busy ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <>
              <Upload className="h-6 w-6" />
              <span className="text-[11px]">Carregar</span>
            </>
          )}
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf,.pdf"
        className="hidden"
        onChange={handle}
      />
    </div>
  );
}

export { ImageIcon };
