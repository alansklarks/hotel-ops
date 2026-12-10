package com.hotel.modules.payments;

import com.hotel.common.enums.PaymentMethod;
import com.hotel.common.enums.PaymentType;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.guests.GuestRepository;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.modules.reservations.ReservationRepository;
import com.hotel.modules.reservations.ReservationService;
import com.hotel.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;

@RestController
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentRepository payments;
    private final PaymentService service;
    private final InvoiceRepository invoices;
    private final InvoiceItemRepository invoiceItems;
    private final InvoiceService invoiceService;
    private final ReservationRepository reservations;
    private final ReservationService reservationService;
    private final GuestRepository guests;
    private final HotelContextService context;
    private final CurrentUser currentUser;

    public record PaymentDto(Long id, Long reservationId, Long stayId, Long guestId, Long invoiceId,
                             Long refundOfId, BigDecimal amount, String currency, String method,
                             String type, String status, String reference, Instant receivedAt) {
        static PaymentDto of(Payment p) {
            return new PaymentDto(p.getId(), p.getReservationId(), p.getStayId(), p.getGuestId(),
                    p.getInvoiceId(), p.getRefundOfId(), p.getAmount(), p.getCurrency(),
                    p.getMethod().name(), p.getType().name(), p.getStatus(), p.getReference(), p.getReceivedAt());
        }
    }

    public record PaymentRequest(Long reservationId, Long stayId, Long guestId, @NotNull BigDecimal amount,
                                 String currency, String method, String type, String reference) {}

    public record InvoiceDto(Long id, String invoiceNumber, Long reservationId, Long stayId, Long guestId,
                             String guestName, String status, String currency, BigDecimal subtotal,
                             BigDecimal taxAmount, BigDecimal discount, BigDecimal totalAmount,
                             Instant issuedAt, List<InvoiceItemDto> items) {}

    public record InvoiceItemDto(String description, int quantity, BigDecimal unitPrice, BigDecimal amount) {}

    // ---- Payments ----
    @GetMapping("/api/v1/payments")
    public List<PaymentDto> listPayments(@RequestParam(required = false) Long reservationId,
                                         @RequestParam(required = false) Long guestId) {
        List<Payment> all = reservationId != null ? payments.findByReservationId(reservationId)
                : guestId != null ? payments.findByGuestId(guestId)
                : payments.findAllByOrderByReceivedAtDesc();
        return all.stream().map(PaymentDto::of).toList();
    }

    @GetMapping("/api/v1/payments/{id}")
    public PaymentDto getPayment(@PathVariable Long id) {
        return PaymentDto.of(payment(id));
    }

    @PostMapping("/api/v1/payments")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST','ACCOUNTANT')")
    public PaymentDto record(@Valid @RequestBody PaymentRequest req) {
        if (req.reservationId() != null) {
            reservations.findById(req.reservationId())
                    .orElseThrow(() -> ApiException.notFound("Reservation", req.reservationId()));
        }
        if (req.guestId() != null) {
            guests.findById(req.guestId()).orElseThrow(() -> ApiException.notFound("Guest", req.guestId()));
        }
        PaymentMethod method = req.method() == null ? PaymentMethod.CASH : PaymentMethod.valueOf(req.method());
        PaymentType type = req.type() == null ? PaymentType.PAYMENT : PaymentType.valueOf(req.type());
        return PaymentDto.of(service.record(req.reservationId(), req.stayId(), req.guestId(), req.amount(),
                req.currency(), method, type, req.reference(), currentUser.username()));
    }

    @PostMapping("/api/v1/payments/{id}/refund")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT')")
    public PaymentDto refund(@PathVariable Long id) {
        return PaymentDto.of(service.refund(id));
    }

    // ---- Invoices ----
    @GetMapping("/api/v1/invoices")
    public List<InvoiceDto> listInvoices() {
        return invoices.findByHotelId(context.currentHotelId()).stream().map(this::toDto).toList();
    }

    @GetMapping("/api/v1/invoices/{id}")
    public InvoiceDto getInvoice(@PathVariable Long id) {
        return toDto(invoice(id));
    }

    @PostMapping("/api/v1/invoices/{id}/pdf")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST','ACCOUNTANT')")
    public ResponseEntity<byte[]> invoicePdf(@PathVariable Long id) {
        byte[] pdf = PdfUtil.invoicePdf(toDto(invoice(id)), context.currentHotel().getName());
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"invoice-" + id + ".pdf\"")
                .body(pdf);
    }

    @GetMapping("/api/v1/invoices/{id}/pdf")
    public ResponseEntity<byte[]> invoicePdfGet(@PathVariable Long id) {
        return invoicePdf(id);
    }

    @PostMapping("/api/v1/reservations/{id}/invoice")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST','ACCOUNTANT')")
    public InvoiceDto generateInvoice(@PathVariable Long id) {
        var res = reservations.findById(id).orElseThrow(() -> ApiException.notFound("Reservation", id));
        return toDto(invoiceService.generateForReservation(res));
    }

    private Payment payment(Long id) {
        return payments.findById(id).orElseThrow(() -> ApiException.notFound("Payment", id));
    }

    private Invoice invoice(Long id) {
        return invoices.findById(id).orElseThrow(() -> ApiException.notFound("Invoice", id));
    }

    private InvoiceDto toDto(Invoice inv) {
        String guestName = inv.getGuestId() == null ? null
                : guests.findById(inv.getGuestId()).map(g -> g.getFirstName() + " " + g.getLastName()).orElse(null);
        List<InvoiceItemDto> items = invoiceItems.findByInvoiceId(inv.getId()).stream()
                .map(i -> new InvoiceItemDto(i.getDescription(), i.getQuantity(), i.getUnitPrice(), i.getAmount()))
                .toList();
        return new InvoiceDto(inv.getId(), inv.getInvoiceNumber(), inv.getReservationId(), inv.getStayId(),
                inv.getGuestId(), guestName, inv.getStatus(), inv.getCurrency(), inv.getSubtotal(),
                inv.getTaxAmount(), inv.getDiscount(), inv.getTotalAmount(), inv.getIssuedAt(), items);
    }
}
