import { extractPdfText } from './pdfText'
import { isCsasStatement, parseCsasStatement } from './csas'
import type { ParsedStatement } from './types'
import { UnsupportedStatementError } from './types'

export * from './types'

/**
 * Read a bank statement file entirely on this device (nothing is uploaded anywhere).
 * Currently supports Česká spořitelna PDF statements.
 */
export async function parseStatementFile(file: File): Promise<ParsedStatement> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!isPdf) {
    throw new UnsupportedStatementError('Only PDF statements from Česká spořitelna can be read for now.')
  }

  // Load the PDF library only when it's needed, so the app starts fast.
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default

  const pages = await extractPdfText(pdfjs, await file.arrayBuffer())
  if (pages.every((p) => p.length === 0)) {
    throw new UnsupportedStatementError('This PDF has no readable text (it may be a scan).')
  }
  if (isCsasStatement(pages)) return parseCsasStatement(pages)
  throw new UnsupportedStatementError('This bank’s statements are not supported yet.')
}
