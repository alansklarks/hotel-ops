package com.hotel.modules.payments;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** Minimal single-page PDF writer for invoices (no external iText dependency). */
public final class PdfUtil {

    private PdfUtil() {}

    public static byte[] invoicePdf(PaymentController.InvoiceDto inv, String hotelName) {
        List<String> lines = new ArrayList<>();
        lines.add(hotelName == null ? "Hotel" : hotelName);
        lines.add("INVOICE " + inv.invoiceNumber());
        lines.add("Guest: " + (inv.guestName() == null ? "-" : inv.guestName()));
        lines.add("Issued: " + inv.issuedAt());
        lines.add("");
        for (var item : inv.items()) {
            lines.add(item.description() + "  x" + item.quantity() + "  " + item.amount() + " " + inv.currency());
        }
        lines.add("");
        lines.add("Subtotal: " + inv.subtotal() + " " + inv.currency());
        lines.add("Tax: " + inv.taxAmount() + " " + inv.currency());
        lines.add("Discount: " + inv.discount() + " " + inv.currency());
        lines.add("TOTAL: " + inv.totalAmount() + " " + inv.currency());

        StringBuilder content = new StringBuilder();
        content.append("BT /F1 16 Tf 56 760 Td (").append(esc(lines.get(0))).append(") Tj ET\n");
        content.append("BT /F1 12 Tf 56 720 Td 18 TL\n");
        for (int i = 1; i < lines.size(); i++) {
            content.append("(").append(esc(lines.get(i))).append(") Tj T*\n");
        }
        content.append("ET\n");
        return buildPdf(content.toString());
    }

    private static byte[] buildPdf(String contentString) {
        byte[] stream = contentString.getBytes(StandardCharsets.UTF_8);
        StringBuilder pdf = new StringBuilder();
        List<Integer> offsets = new ArrayList<>();
        pdf.append("%PDF-1.4\n");
        offsets.add(pdf.length());
        pdf.append("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
        offsets.add(pdf.length());
        pdf.append("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
        offsets.add(pdf.length());
        pdf.append("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n");
        offsets.add(pdf.length());
        pdf.append("4 0 obj\n<< /Length ").append(stream.length).append(" >>\nstream\n");
        pdf.append(contentString);
        pdf.append("endstream\nendobj\n");
        offsets.add(pdf.length());
        pdf.append("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
        int xref = pdf.length();
        pdf.append("xref\n0 6\n0000000000 65535 f \n");
        for (int off : offsets) {
            pdf.append(String.format("%010d 00000 n \n", off));
        }
        pdf.append("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n").append(xref).append("\n%%EOF\n");
        return pdf.toString().getBytes(StandardCharsets.UTF_8);
    }

    public static byte[] textPdf(String title, List<String> lines) {
        List<String> all = new ArrayList<>();
        all.add(title);
        all.add("");
        all.addAll(lines);
        StringBuilder content = new StringBuilder();
        content.append("BT /F1 16 Tf 56 760 Td (").append(esc(all.get(0))).append(") Tj ET\n");
        content.append("BT /F1 11 Tf 56 720 Td 16 TL\n");
        for (int i = 1; i < all.size(); i++) {
            content.append("(").append(esc(all.get(i))).append(") Tj T*\n");
        }
        content.append("ET\n");
        return buildPdf(content.toString());
    }

    private static String esc(String s) {
        return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)");
    }
}
