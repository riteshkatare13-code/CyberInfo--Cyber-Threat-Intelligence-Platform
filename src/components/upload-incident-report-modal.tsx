import { useRef, useState } from "react";
import { X, Shield, FileUp, Link2, Loader2, Sparkles, CheckCircle2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createIncidentFromDocumentFn } from "@/lib/incident-functions";
import { cn } from "@/lib/utils";

interface UploadIncidentReportModalProps {
  open: boolean;
  onClose: () => void;
}

const MAX_PDF_MB = 15;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // reader.result is a data URL ("data:application/pdf;base64,XXXX") — strip the prefix.
      const result = reader.result as string;
      const base64 = result.slice(result.indexOf(",") + 1);
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Could not read the selected file."));
    reader.readAsDataURL(file);
  });
}

export function UploadIncidentReportModal({ open, onClose }: UploadIncidentReportModalProps) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"pdf" | "url">("pdf");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successTitle, setSuccessTitle] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const submit = useMutation({
    mutationFn: async () => {
      if (mode === "pdf") {
        if (!file) throw new Error("Choose a PDF file first.");
        if (file.size > MAX_PDF_MB * 1024 * 1024) {
          throw new Error(`That PDF is larger than ${MAX_PDF_MB}MB.`);
        }
        const base64 = await fileToBase64(file);
        return createIncidentFromDocumentFn({ data: { mode: "pdf", filename: file.name, base64 } });
      }
      if (!url.trim()) throw new Error("Enter a URL first.");
      if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(url.trim())) throw new Error("Enter a valid http(s):// URL.");
      return createIncidentFromDocumentFn({ data: { mode: "url", url: url.trim() } });
    },
    onSuccess: (result) => {
      setSuccessTitle(result.incident.title);
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["my-incidents"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      toast.success("Incident created and analyzed", {
        description: `Extracted ${result.extractedChars.toLocaleString()} characters — entities, MITRE mapping, risk and correlation are ready.`,
      });
    },
    onError: (err: Error) => {
      setError(err.message || "Could not process that document.");
    },
  });

  function handleClose() {
    setFile(null);
    setUrl("");
    setError(null);
    setSuccessTitle(null);
    submit.reset();
    onClose();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-border/60 bg-card/90 shadow-2xl">
        <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan/10">
              <Shield className="h-5 w-5 text-cyan" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">Upload Incident Report</h2>
              <p className="text-xs text-muted-foreground">From a PDF report or a URL — analyzed and correlated automatically.</p>
            </div>
          </div>
          <button onClick={handleClose} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          {successTitle ? (
            <div className="flex flex-col items-center py-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-low/15 text-low">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-foreground">Incident created</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                "{successTitle}" has been analyzed — entities, MITRE techniques, risk assessment and similar historical
                incidents are ready to view.
              </p>
              <div className="mt-5 flex gap-3">
                <button
                  onClick={() => {
                    setFile(null);
                    setUrl("");
                    setSuccessTitle(null);
                    submit.reset();
                  }}
                  className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-secondary"
                >
                  Upload another
                </button>
                <button
                  onClick={handleClose}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setMode("pdf")}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all",
                    mode === "pdf"
                      ? "border-cyan bg-cyan/10 text-cyan shadow-[0_0_0_1px] shadow-cyan/40"
                      : "border-input bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  <FileUp className="h-4 w-4" />
                  Upload PDF
                </button>
                <button
                  onClick={() => setMode("url")}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all",
                    mode === "url"
                      ? "border-cyan bg-cyan/10 text-cyan shadow-[0_0_0_1px] shadow-cyan/40"
                      : "border-input bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Link2 className="h-4 w-4" />
                  From URL
                </button>
              </div>

              <div className="mt-5">
                {mode === "pdf" ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const dropped = e.dataTransfer.files?.[0];
                      if (dropped && /\.pdf$/i.test(dropped.name)) {
                        setError(null);
                        setFile(dropped);
                      } else if (dropped) {
                        setError("Only PDF files are accepted.");
                      }
                    }}
                    className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border px-6 py-10 text-center transition-colors hover:border-cyan/40"
                  >
                    <FileUp className="h-8 w-8 text-muted-foreground" />
                    {file ? (
                      <p className="text-sm font-medium text-foreground">{file.name}</p>
                    ) : (
                      <>
                        <p className="text-sm text-foreground">Click to choose, or drag a PDF here</p>
                        <p className="text-xs text-muted-foreground">PDF only, up to {MAX_PDF_MB}MB</p>
                      </>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const picked = e.target.files?.[0] ?? null;
                        if (picked && !/\.pdf$/i.test(picked.name)) {
                          setError("Only PDF files are accepted.");
                          setFile(null);
                          return;
                        }
                        setError(null);
                        setFile(picked);
                      }}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">Report URL</label>
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://vendor.com/advisories/2026-001"
                      className="w-full rounded-lg border border-input bg-secondary px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                    />
                    <p className="text-xs text-muted-foreground">
                      Works well for vendor advisories, threat-intel blog posts, and news articles.
                    </p>
                  </div>
                )}
              </div>

              {error && (
                <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </div>
              )}

              <div className="mt-5 flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-cyan" />
                  Entities, MITRE mapping, risk and correlation run automatically.
                </p>
                <button
                  onClick={() => {
                    setError(null);
                    submit.mutate();
                  }}
                  disabled={submit.isPending || (mode === "pdf" ? !file : !url.trim())}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-50"
                >
                  {submit.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submit.isPending ? "Analyzing..." : "Upload & Analyze"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
