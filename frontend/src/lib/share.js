import { toast } from "sonner";

// Robust PDF share: fetch -> File -> native share with graceful fallback.
// On Android/iOS the user-gesture can expire during the fetch, making
// navigator.share throw (e.g. NotAllowedError). We only treat an explicit
// user cancel (AbortError) as a no-op; any other share failure falls back
// to downloading the file so the user always gets the PDF.
export async function sharePdf({ url, filename, title, text, downloadMsg, errorMsg, timeout = 45000 }) {
  let blob;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeout);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error("fetch");
    blob = await res.blob();
  } catch (e) {
    clearTimeout(timer);
    toast.error(timedOut ? "O documento demorou demasiado. Tenta novamente." : (errorMsg || "Não foi possível gerar o documento"));
    return;
  }
  clearTimeout(timer);

  const file = new File([blob], filename, { type: "application/pdf" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return; // user cancelled the share sheet
      // gesture lost / target rejected -> fall through to download fallback
    }
  }

  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
  toast.success(downloadMsg || "Documento transferido");
}
