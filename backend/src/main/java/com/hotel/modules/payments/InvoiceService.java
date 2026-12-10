package com.hotel.modules.payments;

import com.hotel.common.audit.AuditService;
import com.hotel.modules.reservations.Reservation;
import com.hotel.modules.stays.Stay;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;

@Service
@RequiredArgsConstructor
public class InvoiceService {

    private final InvoiceRepository invoices;
    private final InvoiceItemRepository items;
    private final AuditService audit;

    @Transactional
    public Invoice generate(Reservation res, Stay stay, BigDecimal extraCharges, String extraDescription) {
        return invoices.findByReservationId(res.getId()).filter(inv -> stay == null || inv.getStayId() == null
                || stay.getId().equals(inv.getStayId()))
                .orElseGet(() -> create(res, stay, extraCharges, extraDescription));
    }

    @Transactional
    public Invoice generateForReservation(Reservation res) {
        return invoices.findByReservationId(res.getId()).orElseGet(() -> create(res, null, null, null));
    }

    private Invoice create(Reservation res, Stay stay, BigDecimal extraCharges, String extraDescription) {
        long seq = invoices.count() + 1;
        Invoice inv = new Invoice();
        inv.setHotelId(res.getHotelId());
        inv.setReservationId(res.getId());
        inv.setStayId(stay == null ? null : stay.getId());
        inv.setGuestId(res.getGuestId());
        inv.setInvoiceNumber(String.format("INV-%d-%04d", LocalDate.now().getYear(), seq));
        inv.setCurrency(res.getCurrency());
        BigDecimal subtotal = res.getRatePerNight().multiply(BigDecimal.valueOf(res.getNights()));
        BigDecimal extra = extraCharges == null ? BigDecimal.ZERO : extraCharges;
        inv.setSubtotal(subtotal.add(extra));
        inv.setTaxAmount(res.getTaxAmount());
        inv.setDiscount(res.getDiscount());
        inv.setTotalAmount(res.getTotalAmount().add(extra));
        Invoice saved = invoices.save(inv);

        addItem(saved, "Room charge (" + res.getNights() + " night(s))", res.getNights(),
                res.getRatePerNight(), subtotal);
        if (extra.compareTo(BigDecimal.ZERO) != 0) {
            addItem(saved, extraDescription == null ? "Additional charges" : extraDescription, 1, extra, extra);
        }
        if (res.getTaxAmount().compareTo(BigDecimal.ZERO) != 0) {
            addItem(saved, "Taxes", 1, res.getTaxAmount(), res.getTaxAmount());
        }
        if (res.getDiscount().compareTo(BigDecimal.ZERO) != 0) {
            addItem(saved, "Discount", 1, res.getDiscount().negate(), res.getDiscount().negate());
        }
        audit.log("INVOICE_GENERATED", "Invoice", saved.getId(), saved.getInvoiceNumber());
        return saved;
    }

    private void addItem(Invoice inv, String desc, int qty, BigDecimal unit, BigDecimal amount) {
        InvoiceItem item = new InvoiceItem();
        item.setInvoiceId(inv.getId());
        item.setDescription(desc);
        item.setQuantity(qty);
        item.setUnitPrice(unit);
        item.setAmount(amount);
        items.save(item);
    }
}
