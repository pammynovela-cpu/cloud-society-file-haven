// Loaded on demand (dynamic import) the first time a PDF cover is needed, so the PDF reader
// never weighs on pages without PDFs. The worker comes from the same installed package.
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { canvasToBlob } from "./covers";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** Renders the first page as a small image. Scripts and embedded forms in the PDF never run. */
export async function pdfCover(file: Blob, edge: number): Promise<Blob> {
  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    enableXfa: false,
    stopAtErrors: true,
  });
  try {
    const document_ = await task.promise;
    const page = await document_.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: edge / Math.max(base.width, base.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível gerar a prévia.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    return await canvasToBlob(canvas);
  } finally {
    await task.destroy();
  }
}
