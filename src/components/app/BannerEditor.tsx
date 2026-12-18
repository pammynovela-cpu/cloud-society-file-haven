import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, LocateFixed } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { useCurrentUser } from "@/hooks/use-current-user";
import {
  BANNER_ASPECT, BANNER_CENTER, BANNER_MAX_ZOOM, BANNER_MIN_ZOOM, BANNER_OUTPUT_WIDTH,
  clampCenter, clampZoom, dragCenter, sourceRect, visibleFraction, type Point, type Size,
} from "@/lib/files/banner-frame";
import { PROFILE_IMAGE_ACCEPT, saveProfileMedia, validateProfileImage } from "@/lib/files/profile-media";

interface Picked { url: string; element: HTMLImageElement; size: Size }

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("Não foi possível ler esta imagem. Escolha outro arquivo."));
    element.src = url;
  });
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Draws the framed area of the original image into the file that is actually saved. */
async function renderBanner(picked: Picked, zoom: number, center: Point): Promise<Blob> {
  const rect = sourceRect(picked.size, zoom, center);
  const width = Math.max(1, Math.min(BANNER_OUTPUT_WIDTH, Math.round(rect.width)));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.max(1, Math.round(width / BANNER_ASPECT));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Seu navegador não conseguiu preparar a capa. Tente em outro navegador.");
  context.drawImage(picked.element, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
  const webp = await toBlob(canvas, "image/webp", 0.86);
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await toBlob(canvas, "image/jpeg", 0.88);
  if (!jpeg) throw new Error("Seu navegador não conseguiu preparar a capa. Tente em outro navegador.");
  return jpeg;
}

export function BannerEditor({ open, onOpenChange, currentPath }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPath: string | null;
}) {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [zoom, setZoom] = useState(BANNER_MIN_ZOOM);
  const [center, setCenter] = useState<Point>(BANNER_CENTER);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (open) return;
    setPicked((previous) => {
      if (previous) URL.revokeObjectURL(previous.url);
      return null;
    });
    setProblem(null);
  }, [open]);

  async function choose(file: File) {
    const valid = validateProfileImage(file);
    if (!valid.ok) {
      setProblem(valid.error);
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const element = await loadImage(url);
      if (picked) URL.revokeObjectURL(picked.url);
      setPicked({ url, element, size: { width: element.naturalWidth, height: element.naturalHeight } });
      setZoom(BANNER_MIN_ZOOM);
      setCenter(BANNER_CENTER);
      setProblem(null);
    } catch (error) {
      URL.revokeObjectURL(url);
      setProblem(error instanceof Error ? error.message : "Não foi possível ler esta imagem.");
    }
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!picked) throw new Error("Escolha uma imagem primeiro.");
      const blob = await renderBanner(picked, zoom, center);
      return saveProfileMedia("banner", user.id, blob, currentPath);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Banner atualizado.");
      onOpenChange(false);
    },
    onError: (error) => setProblem(error instanceof Error ? error.message : "Não foi possível salvar o banner."),
  });

  const visible = picked ? visibleFraction(picked.size, zoom) : null;
  const shown = visible ? clampCenter(center, visible) : BANNER_CENTER;

  function changeZoom(next: number) {
    if (!picked) return;
    const value = clampZoom(next);
    setZoom(value);
    setCenter((previous) => clampCenter(previous, visibleFraction(picked.size, value)));
  }
  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!picked || save.isPending) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }
  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    const box = frame.current?.getBoundingClientRect();
    if (!state || state.id !== event.pointerId || !box || !visible) return;
    const delta = { x: event.clientX - state.x, y: event.clientY - state.y };
    drag.current = { id: state.id, x: event.clientX, y: event.clientY };
    setCenter((previous) => dragCenter(previous, delta, { width: box.width, height: box.height }, visible));
  }
  function onPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!save.isPending) onOpenChange(next); }}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar banner</DialogTitle>
          <DialogDescription>
            Escolha uma imagem JPG, PNG ou WebP de até 5 MB. Arraste para reposicionar e use o zoom para ajustar o enquadramento.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={fileInput}
          type="file"
          accept={PROFILE_IMAGE_ACCEPT}
          className="hidden"
          aria-label="Imagem do banner"
          onChange={(event) => {
            const selected = event.target.files?.[0];
            if (selected) void choose(selected);
            event.target.value = "";
          }}
        />

        <div
          ref={frame}
          data-testid="banner-frame"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          className={`relative aspect-[3/1] w-full touch-none select-none overflow-hidden rounded-xl border border-border bg-muted ${picked ? "cursor-grab active:cursor-grabbing" : ""}`}
        >
          {picked && visible ? (
            <img
              src={picked.url}
              alt="Prévia do banner"
              draggable={false}
              className="pointer-events-none absolute max-w-none"
              style={{
                width: `${100 / visible.width}%`,
                height: `${100 / visible.height}%`,
                left: `${(-(shown.x - visible.width / 2) / visible.width) * 100}%`,
                top: `${(-(shown.y - visible.height / 2) / visible.height) * 100}%`,
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ImagePlus className="size-6" />
              Escolher imagem
            </button>
          )}
        </div>

        {picked ? (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <label className="flex min-w-0 items-center gap-3 text-sm text-muted-foreground">
              <span className="shrink-0">Zoom</span>
              <Slider
                aria-label="Zoom do banner"
                min={BANNER_MIN_ZOOM}
                max={BANNER_MAX_ZOOM}
                step={0.01}
                value={[zoom]}
                disabled={save.isPending}
                onValueChange={(values) => changeZoom(values[0] ?? BANNER_MIN_ZOOM)}
              />
            </label>
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="outline" size="sm" disabled={save.isPending} onClick={() => setCenter(BANNER_CENTER)}>
                <LocateFixed /> Centralizar
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => fileInput.current?.click()}>
                Trocar imagem
              </Button>
            </div>
          </div>
        ) : null}

        {problem ? <p role="alert" className="text-sm text-destructive">{problem}</p> : null}

        <DialogFooter>
          <Button type="button" variant="outline" disabled={save.isPending} onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="button" disabled={!picked || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? <Loader2 className="animate-spin" /> : null}Salvar banner
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
