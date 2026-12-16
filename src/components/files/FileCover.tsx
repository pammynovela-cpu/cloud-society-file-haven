import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  File, FileArchive, FileAudio, FileImage, FileSpreadsheet, FileText, FileType, FileVideo,
  Folder, ImageOff, Play, Presentation, type LucideIcon,
} from "lucide-react";
import type { Item } from "@/lib/files/api";
import { coverKind, coverLabel, coverSource, loadCover, type CoverKind } from "@/lib/files/covers";
import { cn } from "@/lib/utils";

const LOOK: Record<CoverKind, { icon: LucideIcon; tone: string; name: string }> = {
  folder: { icon: Folder, tone: "bg-gold-soft text-gold", name: "Pasta" },
  image: { icon: FileImage, tone: "bg-secondary text-muted-foreground", name: "Imagem" },
  pdf: { icon: FileText, tone: "bg-rose-soft text-rose", name: "PDF" },
  video: { icon: FileVideo, tone: "bg-accent text-foreground/70", name: "Vídeo" },
  audio: { icon: FileAudio, tone: "bg-gold-soft text-foreground/70", name: "Áudio" },
  doc: { icon: FileType, tone: "bg-secondary text-foreground/70", name: "Documento" },
  sheet: { icon: FileSpreadsheet, tone: "bg-secondary text-foreground/70", name: "Planilha" },
  slides: { icon: Presentation, tone: "bg-rose-soft text-foreground/70", name: "Apresentação" },
  archive: { icon: FileArchive, tone: "bg-accent text-foreground/70", name: "Compactado" },
  text: { icon: FileText, tone: "bg-secondary text-muted-foreground", name: "Texto" },
  other: { icon: File, tone: "bg-secondary text-muted-foreground", name: "Arquivo" },
};

/** True once the element has come near the viewport, so off-screen files are never fetched. */
function useSeen<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || seen) return;
    if (typeof IntersectionObserver === "undefined") return setSeen(true);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

/**
 * Cover of a file or folder: a real thumbnail for images, PDFs (first page) and videos (a frame),
 * and a type card for everything else. `card` fills a grid tile, `row` is the small list square.
 */
export function FileCover({ item, size }: { item: Item; size: "card" | "row" }) {
  const kind = coverKind(item);
  const source = coverSource(item);
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const [broken, setBroken] = useState(false);
  const cover = useQuery({
    queryKey: ["file-cover", item.owner_id, item.storage_path],
    queryFn: () => loadCover(item),
    enabled: seen && source !== null,
    // Do not cache a transient storage failure forever: covers can recover after a
    // temporary network/session issue. Keep previews scoped to the file owner as well.
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: 2,
  });

  const look = LOOK[kind];
  const Icon = look.icon;
  const label = coverLabel(item);
  const card = size === "card";
  const failed = source !== null && (cover.isError || broken);
  const loading = source !== null && !failed && !cover.data;
  const state = failed ? "error" : loading ? "loading" : cover.data ? "ready" : "none";

  return (
    <span
      ref={ref}
      data-testid="file-cover"
      data-state={state}
      data-kind={kind}
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden",
        card ? "aspect-[4/3] w-full rounded-xl" : "size-10 rounded-lg",
        look.tone,
      )}
    >
      {cover.data && !failed ? (
        <>
          <img
            src={cover.data}
            alt=""
            draggable={false}
            onError={() => setBroken(true)}
            className={cn(
              "absolute inset-0 size-full bg-card",
              kind === "pdf" ? "object-cover object-top" : "object-cover",
            )}
          />
          {kind === "video" ? (
            <span className={cn("relative grid place-items-center rounded-full bg-foreground/60 text-background", card ? "size-10" : "size-5")}>
              <Play className={cn("fill-current", card ? "size-4" : "size-2.5")} />
            </span>
          ) : null}
          {card && kind === "pdf" ? (
            <span className="absolute bottom-2 left-2 rounded-md bg-rose px-1.5 py-0.5 text-[0.65rem] font-semibold tracking-wide text-background">
              PDF
            </span>
          ) : null}
        </>
      ) : (
        <>
          {loading ? <span className="absolute inset-0 animate-pulse bg-foreground/5" aria-hidden="true" /> : null}
          <span className="relative flex flex-col items-center gap-2">
            {failed && card ? <ImageOff className="size-7 opacity-70" /> : <Icon className={card ? "size-9" : "size-5"} />}
            {card && kind !== "folder" ? (
              <span className="max-w-full truncate px-2 text-[0.7rem] font-semibold uppercase tracking-wider text-foreground/70">
                {failed ? "Prévia indisponível" : label || look.name}
              </span>
            ) : null}
          </span>
        </>
      )}
      <span className="sr-only">
        {loading ? "Carregando prévia" : failed ? `${look.name}, prévia indisponível` : look.name}
      </span>
    </span>
  );
}
