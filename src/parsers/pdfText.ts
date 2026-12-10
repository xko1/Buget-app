import type { PageText } from './types'

/** Minimal shape of pdf.js that we use, so this works with both the browser and Node builds. */
type PdfJs = {
  getDocument: (src: { data: Uint8Array }) => { promise: Promise<PdfDoc>; destroy: () => Promise<void> }
}
type PdfDoc = {
  numPages: number
  getPage: (n: number) => Promise<{
    getTextContent: () => Promise<{ items: object[] }>
  }>
}

/** Extract every text item with its position from a PDF. */
export async function extractPdfText(pdfjs: PdfJs, data: ArrayBuffer | Uint8Array): Promise<PageText[]> {
  const task = pdfjs.getDocument({ data: data instanceof Uint8Array ? data : new Uint8Array(data) })
  try {
    const doc = await task.promise
    const pages: PageText[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent()
      const items = content.items as Array<{ str?: unknown; transform?: number[] }>
      pages.push(
        items
          .filter((i) => typeof i.str === 'string' && Array.isArray(i.transform))
          .map((i) => ({ x: i.transform![4], y: i.transform![5], str: i.str as string })),
      )
    }
    return pages
  } finally {
    await task.destroy()
  }
}
