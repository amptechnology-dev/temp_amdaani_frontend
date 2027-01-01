package com.amdaani.app.posprinter

import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfRenderer
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.print.pdf.PrintedPdfDocument
import com.facebook.react.bridge.Promise
import java.io.File
import java.io.FileOutputStream
import kotlin.concurrent.thread
import kotlin.math.max
import kotlin.math.min

/**
 * Prints an invoice PDF on A4 / A5.
 *
 * The old version copied the PDF bytes straight to the print service. That does no scaling, so
 * anything the PDF draws near its edge falls into the printer's unprintable area (or off the
 * sheet when the PDF page size differs from the selected paper) and is cut off.
 *
 * This version renders every PDF page and redraws it scaled to fit inside a safe margin,
 * centred, on a page that exactly matches the selected paper.
 */
object InvoicePdfPrinter {
    /** Safe margin on every side, in points (1/72 in). 15 pt is about 5.3 mm. Raise it if a printer still clips. */
    private const val SAFE_MARGIN_PT = 15f

    /** Render resolution for the page bitmaps. */
    private const val RENDER_DPI = 200f

    fun print(activity: Activity, path: String, mode: String, promise: Promise) {
        val file = File(path.removePrefix("file://"))
        if (!file.isFile || mode !in listOf("a4", "a5")) {
            promise.reject("INVOICE_PRINT", "Invalid invoice file or paper size")
            return
        }

        // Read page count and shape up front so the paper orientation follows the PDF.
        val pageCount: Int
        val pdfLandscape: Boolean
        try {
            ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                val renderer = PdfRenderer(pfd)
                try {
                    pageCount = renderer.pageCount
                    val first = renderer.openPage(0)
                    pdfLandscape = first.width > first.height
                    first.close()
                } finally {
                    renderer.close()
                }
            }
        } catch (error: Exception) {
            promise.reject("INVOICE_PRINT", error)
            return
        }

        activity.runOnUiThread {
            try {
                val base = if (mode == "a5") PrintAttributes.MediaSize.ISO_A5 else PrintAttributes.MediaSize.ISO_A4
                val media = if (pdfLandscape) base.asLandscape() else base.asPortrait()
                val attributes = PrintAttributes.Builder()
                    .setMediaSize(media)
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build()

                val adapter = object : PrintDocumentAdapter() {
                    private var layoutAttributes: PrintAttributes = attributes

                    override fun onLayout(
                        oldAttributes: PrintAttributes?, newAttributes: PrintAttributes,
                        signal: CancellationSignal, callback: LayoutResultCallback, extras: Bundle?
                    ) {
                        if (signal.isCanceled) {
                            callback.onLayoutCancelled()
                            return
                        }
                        layoutAttributes = newAttributes
                        callback.onLayoutFinished(
                            PrintDocumentInfo.Builder(file.name)
                                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                                .setPageCount(pageCount)
                                .build(),
                            oldAttributes != newAttributes
                        )
                    }

                    override fun onWrite(
                        pages: Array<out PageRange>, destination: ParcelFileDescriptor,
                        signal: CancellationSignal, callback: WriteResultCallback
                    ) {
                        thread(name = "invoice-pdf-print") {
                            var pfd: ParcelFileDescriptor? = null
                            var renderer: PdfRenderer? = null
                            var out: PrintedPdfDocument? = null
                            try {
                                pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
                                renderer = PdfRenderer(pfd)
                                out = PrintedPdfDocument(activity, layoutAttributes)
                                val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)

                                for (i in 0 until renderer.pageCount) {
                                    if (signal.isCanceled) {
                                        callback.onWriteCancelled()
                                        return@thread
                                    }
                                    if (pages.none { i >= it.start && i <= it.end }) continue

                                    val src = renderer.openPage(i)
                                    try {
                                        val outPage = out.startPage(i)
                                        val pageW = outPage.info.pageWidth.toFloat()
                                        val pageH = outPage.info.pageHeight.toFloat()

                                        // Fit the whole source page inside the safe area, centred.
                                        val availW = pageW - 2 * SAFE_MARGIN_PT
                                        val availH = pageH - 2 * SAFE_MARGIN_PT
                                        val scale = min(availW / src.width, availH / src.height)
                                        val drawW = src.width * scale
                                        val drawH = src.height * scale
                                        val left = (pageW - drawW) / 2f
                                        val top = (pageH - drawH) / 2f

                                        val bmpW = max(1, (drawW * RENDER_DPI / 72f).toInt())
                                        val bmpH = max(1, (drawH * RENDER_DPI / 72f).toInt())
                                        val bitmap = Bitmap.createBitmap(bmpW, bmpH, Bitmap.Config.ARGB_8888)
                                        try {
                                            bitmap.eraseColor(Color.WHITE)
                                            src.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
                                            outPage.canvas.drawBitmap(
                                                bitmap, null, RectF(left, top, left + drawW, top + drawH), paint
                                            )
                                        } finally {
                                            bitmap.recycle()
                                        }
                                        out.finishPage(outPage)
                                    } finally {
                                        src.close()
                                    }
                                }

                                out.writeTo(FileOutputStream(destination.fileDescriptor))
                                callback.onWriteFinished(arrayOf(*pages))
                            } catch (error: Exception) {
                                if (signal.isCanceled) callback.onWriteCancelled()
                                else callback.onWriteFailed(error.message)
                            } finally {
                                try { out?.close() } catch (_: Exception) {}
                                try { renderer?.close() } catch (_: Exception) {}
                                try { pfd?.close() } catch (_: Exception) {}
                            }
                        }
                    }

                    override fun onFinish() { promise.resolve(null) }
                }

                val manager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
                manager.print("Invoice ${mode.uppercase()}", adapter, attributes)
            } catch (error: Exception) {
                promise.reject("INVOICE_PRINT", error)
            }
        }
    }
}